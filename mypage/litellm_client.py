"""LiteLLM als zweiter KI-Anbieter für die Textfunktionen.

LiteLLM ist ein Proxy vor vielen KI-Anbietern (Claude, GPT, Gemini, Mistral …).
MyPage spricht ihn über die OpenAI-kompatible Schnittstelle
`/v1/chat/completions` an. Welche Modelle es gibt, liefert `/v1/model/info` —
gefiltert auf das, was der virtuelle Key darf. So bestimmt der Nutzer zentral in
LiteLLM, welche Modelle MyPage überhaupt anbietet.

Intern tragen diese Modelle das Präfix `litellm/` (z. B. `litellm/claude-sonnet`).
Daran erkennt der Dispatcher in app.py, wohin ein Aufruf geht, und der
Verbrauch im KI-Tab zeigt, woher eine Antwort kam. Die Bilderzeugung bleibt bei
Gemini: dort hängen Seitenverhältnis, Vorlagenbilder und die WebP-Pipeline an
der Gemini-API.

Mit jeder Anfrage gehen zwei Steuer-Header mit, die das Setup des Nutzers
auswertet: `x-caveman-style: off` (ein LiteLLM-Plugin kürzt Antworten global —
das zerschösse Artikel und JSON-Antworten) und `x-headroom-bypass: true`
(Kompression älterer Nachrichten). Fremde LiteLLM-Installationen ignorieren
unbekannte Header schlicht.
"""
from __future__ import annotations

import base64
import json
import logging
import re
import threading
import time

import requests

log = logging.getLogger('mypage')

PREFIX = 'litellm/'
# LiteLLM-Modellnamen sind frei wählbar und dürfen Schrägstriche, Doppelpunkte
# und Großbuchstaben enthalten (`openrouter/perplexity/sonar`). Sie landen nur im
# JSON-Körper, nie in einer URL — trotzdem kein beliebiger Text.
MODEL_RE = re.compile(r'^litellm/[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,127}$')

_HTTP_TIMEOUT_LIST = 15
_HTTP_TIMEOUT_CHAT = 180          # wie GEMINI_TEXT_TIMEOUT_MS: zwei Sprachen dauern
# Ohne Angabe setzen manche Anbieter (Anthropic) eine knappe Vorgabe — ein
# langer Artikel in zwei Sprachen liefe dann ins Limit.
_MAX_TOKENS = 8192
_MODELS_TTL = 600
_MODELS_ERR_TTL = 60

_models_lock = threading.Lock()
_models_cache: dict = {'key': None, 'ts': 0.0, 'models': [], 'error': None}


def base_url(cfg: dict) -> str:
    """Basis-URL ohne abschließenden Schrägstrich, '' wenn nicht (gültig) gesetzt."""
    url = (cfg.get('litellm_url') or '').strip().rstrip('/')
    if not url.lower().startswith(('http://', 'https://')):
        return ''
    # Wer die OpenAI-Basis mit /v1 einträgt, soll nicht bei /v1/v1/… landen
    if url.lower().endswith('/v1'):
        url = url[:-3]
    return url


def api_key(cfg: dict) -> str:
    return (cfg.get('litellm_api_key') or '').strip()


def configured(cfg: dict) -> bool:
    return bool(base_url(cfg) and api_key(cfg))


def is_litellm_model(model) -> bool:
    return isinstance(model, str) and bool(MODEL_RE.match(model))


def strip_prefix(model: str) -> str:
    return model[len(PREFIX):] if is_litellm_model(model) else model


def _headers(cfg: dict) -> dict:
    return {'Authorization': f'Bearer {api_key(cfg)}',
            'x-caveman-style': 'off', 'x-headroom-bypass': 'true'}


# ── Modellliste ──────────────────────────────────────────────────────────────

def _caps(info: dict, key: str):
    v = info.get(key)
    return v if isinstance(v, bool) else None


def _parse_model_info(data) -> list[dict]:
    """`/v1/model/info` → [{id, name, vision, schema}], je Modellname einmal.

    Nur Chat-Modelle; fehlt `mode` (selbst angelegte Modelle), wird das Modell
    trotzdem angeboten. Fähigkeiten bleiben `None`, wenn LiteLLM sie nicht kennt —
    „unbekannt“ ist etwas anderes als „kann es nicht“."""
    rows = data.get('data') if isinstance(data, dict) else None
    out, seen = [], set()
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        name = str(row.get('model_name') or '').strip()
        mid = PREFIX + name
        if not name or name in seen or not MODEL_RE.match(mid):
            continue
        info = row.get('model_info') if isinstance(row.get('model_info'), dict) else {}
        if info.get('mode') not in (None, '', 'chat', 'responses'):
            continue
        seen.add(name)
        out.append({'id': mid, 'name': name,
                    'vision': _caps(info, 'supports_vision'),
                    'schema': _caps(info, 'supports_response_schema')})
    out.sort(key=lambda m: m['name'].lower())
    return out


def _parse_models(data) -> list[dict]:
    """Rückfall `/v1/models` (nur Namen, keine Fähigkeiten)."""
    rows = data.get('data') if isinstance(data, dict) else None
    names = sorted({str(r.get('id')).strip() for r in rows or []
                    if isinstance(r, dict) and r.get('id')}, key=str.lower)
    return [{'id': PREFIX + n, 'name': n, 'vision': None, 'schema': None}
            for n in names if MODEL_RE.match(PREFIX + n)]


def list_models(cfg: dict, *, force: bool = False) -> tuple[list[dict], str | None]:
    """Freigegebene Modelle des Keys, 10 Minuten zwischengespeichert.

    Rückgabe `(modelle, fehler)` mit `fehler` in 'not_configured', 'unreachable',
    'unauthorized', 'failed'. Bei einem Fehler bleibt eine früher geladene Liste
    stehen — ein kurzer Ausfall soll die Auswahl im Admin nicht leeren."""
    if not configured(cfg):
        return [], 'not_configured'
    cache_key = (base_url(cfg), api_key(cfg))
    now = time.monotonic()
    with _models_lock:
        c = _models_cache
        if not force and c['key'] == cache_key:
            ttl = _MODELS_ERR_TTL if c['error'] else _MODELS_TTL
            if now - c['ts'] < ttl:
                return list(c['models']), c['error']
    models, error = _fetch_models(cfg)
    with _models_lock:
        if error and _models_cache['key'] == cache_key and _models_cache['models']:
            models = _models_cache['models']
        _models_cache.update(key=cache_key, ts=time.monotonic(), models=models, error=error)
    return list(models), error


def _fetch_models(cfg: dict) -> tuple[list[dict], str | None]:
    headers = _headers(cfg)
    base = base_url(cfg)
    for path, parse in (('/v1/model/info', _parse_model_info), ('/v1/models', _parse_models)):
        try:
            resp = requests.get(base + path, headers=headers, timeout=_HTTP_TIMEOUT_LIST)
        except requests.RequestException as e:
            log.warning("LiteLLM-Modellliste nicht erreichbar (%s): %s", path, type(e).__name__)
            return [], 'unreachable'
        if resp.status_code in (401, 403):
            # /model/info kann je nach Rechten gesperrt sein, /models darf jeder
            # gültige Key — also erst beim zweiten Versuch aufgeben.
            if path == '/v1/models':
                log.warning("LiteLLM lehnt den Key ab (HTTP %s)", resp.status_code)
                return [], 'unauthorized'
            continue
        if resp.status_code >= 400:
            log.warning("LiteLLM-Modellliste (%s): HTTP %s", path, resp.status_code)
            continue
        try:
            return parse(resp.json()), None
        except ValueError:
            log.warning("LiteLLM-Modellliste (%s): kein gültiges JSON", path)
    return [], 'failed'


def model_caps(cfg: dict, model: str) -> dict:
    models, _err = list_models(cfg)
    for m in models:
        if m['id'] == model:
            return m
    return {'id': model, 'name': strip_prefix(model), 'vision': None, 'schema': None}


def reset_cache() -> None:
    with _models_lock:
        _models_cache.update(key=None, ts=0.0, models=[], error=None)


# ── Chat-Aufruf ──────────────────────────────────────────────────────────────

def _error_detail(resp) -> str:
    try:
        body = (resp.text or '').strip()
    except (ValueError, UnicodeDecodeError, OSError):
        return ''
    return (body[:400] + '…') if len(body) > 400 else body


def _reported_cost(resp) -> float | None:
    raw = resp.headers.get('x-litellm-response-cost') if resp is not None else None
    try:
        cost = float(raw)
    except (TypeError, ValueError):
        return None
    if cost != cost or cost < 0:      # NaN/negativ → unbrauchbar
        return None
    return cost


_FENCE_RE = re.compile(r'^```[a-zA-Z]*\s*|\s*```$')


def parse_json_text(text: str):
    """JSON aus einer Modellantwort lesen — auch mit ```json-Zaun oder Vorrede.

    Modelle ohne echten Structured Output halten sich an „antworte nur mit JSON“
    meist, aber nicht immer. Gelesen wird deshalb vom ersten `{` bis zur
    letzten `}`; was dann immer noch kein Objekt ist, gilt als leer."""
    t = _FENCE_RE.sub('', (text or '').strip())
    try:
        return json.loads(t)
    except ValueError:
        pass
    a, b = t.find('{'), t.rfind('}')
    if a < 0 or b <= a:
        raise ValueError('no json object')
    return json.loads(t[a:b + 1])


def _schema_hint(schema: dict) -> str:
    return ("\n\nAntworte ausschließlich mit einem JSON-Objekt nach diesem JSON-Schema, "
            "ohne Markdown-Zaun und ohne Text davor oder danach:\n"
            + json.dumps(schema, ensure_ascii=False))


def chat(cfg: dict, model: str, *, system: str, prompt: str, schema: dict | None = None,
         image: tuple[bytes, str] | None = None, log_ctx: str = 'KI'
         ) -> tuple[str | None, dict | None, str, str]:
    """Ein Aufruf an `/v1/chat/completions`.

    Rückgabe `(text, usage, fehlercode, erläuterung)` — die Codes wie bei den
    Gemini-Aufrufen in app.py ('refused', 'empty', 'model_missing', 'failed').
    `usage` = {'in', 'out', 'cost'} (cost = None, wenn LiteLLM keine meldet).

    - Structured Output über `response_format` (JSON-Schema). Kennt LiteLLM das
      Modell als „kann kein Schema“, geht das Schema gleich in die
      Systemanweisung; lehnt der Anbieter es erst beim Aufruf ab, wird einmal so
      wiederholt. Die Antwort parst der Aufrufer mit `parse_json_text`.
    - `image` = (Bytes, MIME) als data-URL — für Alternativtexte.
    - Der Antwort-Cache von LiteLLM wird übergangen: „Nochmal“ soll wirklich neu
      schreiben, nicht dieselbe gespeicherte Antwort liefern.
    - Kosten liefert LiteLLM im Header `x-litellm-response-cost` — die echte
      Zahl, ohne eigene Preistabelle für fremde Modelle."""
    if not configured(cfg):
        return None, None, 'failed', 'LiteLLM nicht eingerichtet'
    name = strip_prefix(model)
    caps = model_caps(cfg, model) if schema is not None else {}
    native_schema = schema is not None and caps.get('schema') is not False
    sys_text = system + (_schema_hint(schema) if schema is not None and not native_schema else '')
    if image is not None:
        url = f'data:{image[1]};base64,' + base64.b64encode(image[0]).decode('ascii')
        user = [{'type': 'text', 'text': prompt},
                {'type': 'image_url', 'image_url': {'url': url}}]
    else:
        user = prompt
    payload = {
        'model': name,
        'messages': [{'role': 'system', 'content': sys_text},
                     {'role': 'user', 'content': user}],
        'max_tokens': _MAX_TOKENS,
        'cache': {'no-cache': True, 'no-store': True},
    }
    if native_schema:
        payload['response_format'] = {'type': 'json_schema',
                                      'json_schema': {'name': 'mypage_result',
                                                      'schema': schema, 'strict': False}}
    elif schema is not None:
        payload['response_format'] = {'type': 'json_object'}
    headers = {**_headers(cfg), 'Content-Type': 'application/json'}
    endpoint = base_url(cfg) + '/v1/chat/completions'

    def _post(body):
        return requests.post(endpoint, headers=headers, json=body, timeout=_HTTP_TIMEOUT_CHAT)

    try:
        resp = _post(payload)
        if resp.status_code == 400:
            detail = _error_detail(resp).lower()
            retry = dict(payload)
            if 'response_format' in detail or 'json_schema' in detail:
                log.warning("%s: %s lehnt response_format ab — wiederhole mit Schema im Prompt",
                            log_ctx, name)
                retry.pop('response_format', None)
                if schema is not None and native_schema:
                    retry['messages'] = [{'role': 'system',
                                          'content': system + _schema_hint(schema)},
                                         {'role': 'user', 'content': user}]
            elif 'max_tokens' in detail:
                log.warning("%s: %s lehnt max_tokens=%d ab — wiederhole ohne",
                            log_ctx, name, _MAX_TOKENS)
                retry.pop('max_tokens', None)
            if retry != payload:
                resp = _post(retry)
    except requests.RequestException as e:
        log.warning("%s fehlgeschlagen (%s): %s", log_ctx, model, type(e).__name__)
        return None, None, 'failed', type(e).__name__
    if resp.status_code >= 400:
        detail = _error_detail(resp)
        log.warning("%s fehlgeschlagen (%s): LiteLLM HTTP %s — %s",
                    log_ctx, model, resp.status_code, detail)
        low = detail.lower()
        missing = resp.status_code == 404 or (
            resp.status_code == 400 and 'model' in low
            and ('invalid model' in low or 'not found' in low or 'no deployments' in low))
        return None, None, ('model_missing' if missing else 'failed'), f'HTTP {resp.status_code}'
    try:
        data = resp.json()
    except ValueError:
        log.error("%s (%s): Antwort kein gültiges JSON", log_ctx, model)
        return None, None, 'failed', 'JSON'
    choices = data.get('choices') if isinstance(data, dict) else None
    if not choices or not isinstance(choices[0], dict):
        log.error("%s (%s): Antwort ohne choices", log_ctx, model)
        return None, None, 'failed', 'no choices'
    choice = choices[0]
    finish = str(choice.get('finish_reason') or '')
    message = choice.get('message') if isinstance(choice.get('message'), dict) else {}
    u = data.get('usage') if isinstance(data.get('usage'), dict) else {}
    usage = {'in': int(u.get('prompt_tokens') or 0), 'out': int(u.get('completion_tokens') or 0),
             'cost': _reported_cost(resp)}
    if finish == 'content_filter' or message.get('refusal'):
        return None, usage, 'refused', finish or 'refusal'
    content = message.get('content')
    if isinstance(content, list):          # manche Anbieter liefern Teile statt String
        content = ''.join(p.get('text') or '' for p in content if isinstance(p, dict))
    text = (content or '').strip()
    if finish == 'length':
        log.warning("%s (%s): Antwort am Token-Limit abgeschnitten (%d Zeichen)",
                    log_ctx, model, len(text))
    if not text:
        log.warning("%s (%s): Antwort leer, finish_reason=%s", log_ctx, model, finish or '?')
        return None, usage, 'empty', finish
    return text, usage, '', finish
