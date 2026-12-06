"""LiteLLM als zweiter KI-Anbieter für die Textfunktionen.

LiteLLM ist ein Proxy vor vielen KI-Anbietern (Claude, GPT, Gemini, Mistral …).
MyPage spricht ihn über die OpenAI-kompatible Schnittstelle
`/v1/chat/completions` an. Welche Modelle es gibt, liefert `/v1/model/info` —
gefiltert auf das, was der virtuelle Key darf. So bestimmt der Nutzer zentral in
LiteLLM, welche Modelle MyPage überhaupt anbietet.

Intern tragen diese Modelle das Präfix `litellm/` (z. B. `litellm/claude-sonnet`).
Daran erkennt der Dispatcher in app.py, wohin ein Aufruf geht, und der
Verbrauch im KI-Tab zeigt, woher eine Antwort kam.

Text läuft über `/v1/chat/completions`, Bilder über `/v1/images/generations`
(neu) und `/v1/images/edits` (mit Vorlagenbild). Welche Modelle wofür taugen,
sagt LiteLLM selbst über `model_info.mode` — ein Chat-Modell wie Haiku taucht
in der Bildauswahl gar nicht erst auf.

Mit jeder Anfrage gehen zwei Steuer-Header mit, die das Setup des Nutzers
auswertet: `x-caveman-style: off` (ein LiteLLM-Plugin kürzt Antworten global —
das zerschösse Artikel und JSON-Antworten), immer. `x-headroom-bypass: true`
(Kompression älterer Nachrichten) nur, wenn `litellm_bypass_headroom` an ist —
Standard aus, denn MyPage schickt keine Gesprächsverläufe, Headroom hat dort
nichts zu kürzen. Fremde LiteLLM-Installationen ignorieren unbekannte Header.
"""
from __future__ import annotations

import base64
import ipaddress
import json
import logging
import re
import socket
import threading
import time
from urllib.parse import urlsplit

import requests

log = logging.getLogger('mypage')

PREFIX = 'litellm/'
# LiteLLM-Modellnamen sind frei wählbar und dürfen Schrägstriche, Doppelpunkte
# und Großbuchstaben enthalten (`openrouter/perplexity/sonar`). Sie landen nur im
# JSON-Körper, nie in einer URL — trotzdem kein beliebiger Text.
MODEL_RE = re.compile(r'^litellm/[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,127}$')

_HTTP_TIMEOUT_LIST = 15
_HTTP_TIMEOUT_CHAT = 180          # wie GEMINI_TEXT_TIMEOUT_MS: zwei Sprachen dauern
_HTTP_TIMEOUT_IMAGE = 180
_IMAGE_MAX_BYTES = 25 * 1024 * 1024
CHAT_MODES = (None, '', 'chat', 'responses')
IMAGE_MODES = ('image_generation', 'image_edit')
# Rückfall ohne `mode` (Liste nur über /v1/models): am Namen raten. Lieber ein
# Bildmodell zu wenig in der Bildauswahl als ein Chat-Modell zu viel.
_IMAGE_NAME_HINTS = ('image', 'banana', 'dall-e', 'dalle', 'imagen', 'flux', 'kontext',
                     'recraft', 'stable-diffusion', 'sdxl')
# Ohne Angabe setzen manche Anbieter (Anthropic) eine knappe Vorgabe — ein
# langer Artikel in zwei Sprachen liefe dann ins Limit.
_MAX_TOKENS = 8192
# Gemini denkt ohne Vorgabe frei und verbraucht dabei die Token-Grenze mit: die Antwort
# kam leer mit finish_reason=length, bezahlt wurde trotzdem. LiteLLM übersetzt
# reasoning_effort bei Gemini in ein Denkbudget (low = 1024 Tokens). Nur Gemini: bei
# Anthropic schaltet derselbe Parameter das Nachdenken erst ein.
_REASONING = {'off': 'none', 'low': 'low', 'medium': 'medium', 'high': 'high'}   # 'auto' = nichts senden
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
    h = {'Authorization': f'Bearer {api_key(cfg)}', 'x-caveman-style': 'off'}
    if cfg.get('litellm_bypass_headroom'):
        h['x-headroom-bypass'] = 'true'
    return h


# ── Modellliste ──────────────────────────────────────────────────────────────

def _caps(info: dict, key: str):
    v = info.get(key)
    return v if isinstance(v, bool) else None


def _parse_model_info(data) -> list[dict]:
    """`/v1/model/info` → [{id, name, mode, provider, vision, schema}], je Name einmal.

    Behalten werden Chat- und Bildmodelle; fehlt `mode` (selbst angelegte
    Modelle), zählt das Modell als Chat-Modell. Fähigkeiten bleiben `None`, wenn
    LiteLLM sie nicht kennt — „unbekannt“ ist etwas anderes als „kann es nicht“.
    `provider` (z. B. 'gemini') entscheidet bei Bildern, wie das
    Seitenverhältnis übergeben wird."""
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
        mode = info.get('mode')
        if mode not in CHAT_MODES and mode not in IMAGE_MODES:
            continue
        seen.add(name)
        params = row.get('litellm_params') if isinstance(row.get('litellm_params'), dict) else {}
        target = str(params.get('model') or '')
        provider = str(info.get('litellm_provider') or (target.split('/', 1)[0] if '/' in target
                                                       else '')).lower()
        out.append({'id': mid, 'name': name,
                    'mode': 'chat' if mode in CHAT_MODES else mode,
                    'provider': provider,
                    'vision': _caps(info, 'supports_vision'),
                    'schema': _caps(info, 'supports_response_schema')})
    out.sort(key=lambda m: m['name'].lower())
    return out


def _parse_models(data) -> list[dict]:
    """Rückfall `/v1/models` (nur Namen, keine Fähigkeiten)."""
    rows = data.get('data') if isinstance(data, dict) else None
    names = sorted({str(r.get('id')).strip() for r in rows or []
                    if isinstance(r, dict) and r.get('id')}, key=str.lower)
    return [{'id': PREFIX + n, 'name': n,
             'mode': ('image_generation' if any(h in n.lower() for h in _IMAGE_NAME_HINTS)
                      else 'chat'),
             'provider': '', 'vision': None, 'schema': None}
            for n in names if MODEL_RE.match(PREFIX + n)]


def list_models(cfg: dict, *, force: bool = False) -> tuple[list[dict], str | None]:
    """Freigegebene Chat-Modelle des Keys (für die Textfunktionen)."""
    models, err = _all_models(cfg, force=force)
    return [m for m in models if m['mode'] == 'chat'], err


def list_image_models(cfg: dict) -> tuple[list[dict], str | None]:
    """Freigegebene Bildmodelle des Keys (`image_generation` und `image_edit`)."""
    models, err = _all_models(cfg)
    return [m for m in models if m['mode'] in IMAGE_MODES], err


def _all_models(cfg: dict, *, force: bool = False) -> tuple[list[dict], str | None]:
    """Alle freigegebenen Modelle des Keys, 10 Minuten zwischengespeichert.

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
    models, _err = _all_models(cfg)
    for m in models:
        if m['id'] == model:
            return m
    return {'id': model, 'name': strip_prefix(model), 'mode': None, 'provider': '',
            'vision': None, 'schema': None}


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
         max_tokens: int = _MAX_TOKENS, reasoning: str = 'low',
         image: tuple[bytes, str] | None = None, log_ctx: str = 'KI',
         web_search: bool = False, sources: list | None = None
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
      Zahl, ohne eigene Preistabelle für fremde Modelle.
    - `web_search`: Websuche über `web_search_options` (bei Gemini = Google-Suche).
      Dann ohne response_format — Suche und JSON-Modus vertragen sich nicht bei
      jedem Modell —, das Schema steht im Prompt. Gefundene Quellen landen in
      `sources`, wenn LiteLLM sie als url_citation mitliefert."""
    if not configured(cfg):
        return None, None, 'failed', 'LiteLLM nicht eingerichtet'
    name = strip_prefix(model)
    caps = model_caps(cfg, model) if schema is not None else {}
    native_schema = schema is not None and caps.get('schema') is not False and not web_search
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
        'cache': {'no-cache': True, 'no-store': True},
    }
    if max_tokens:              # 0 = Vorgabe des Anbieters
        payload['max_tokens'] = max_tokens
    # shortcut: am Namen erkannt; ein Gemini-Modell unter fremdem Alias denkt weiter frei
    if _REASONING.get(reasoning) and 'gemini' in name.lower():
        payload['reasoning_effort'] = _REASONING[reasoning]
    if web_search:
        payload['web_search_options'] = {'search_context_size': 'medium'}
    if native_schema:
        payload['response_format'] = {'type': 'json_schema',
                                      'json_schema': {'name': 'mypage_result',
                                                      'schema': schema, 'strict': False}}
    elif schema is not None and not web_search:
        payload['response_format'] = {'type': 'json_object'}
    headers = {**_headers(cfg), 'Content-Type': 'application/json'}
    endpoint = base_url(cfg) + '/v1/chat/completions'

    def _post(body):
        return requests.post(endpoint, headers=headers, json=body, timeout=_HTTP_TIMEOUT_CHAT)

    try:
        resp = _post(payload)
        if resp.status_code == 400:
            detail = _error_detail(resp).lower()
            if web_search and 'web_search' in detail:
                # Ohne Suche wären die Ergebnisse erfunden — bewusst kein Rückfall
                log.warning("%s: %s kann nicht im Netz suchen", log_ctx, name)
                return None, None, 'failed', 'web_search'
            retry = dict(payload)
            if 'response_format' in detail or 'json_schema' in detail:
                log.warning("%s: %s lehnt response_format ab — wiederhole mit Schema im Prompt",
                            log_ctx, name)
                retry.pop('response_format', None)
                if schema is not None and native_schema:
                    retry['messages'] = [{'role': 'system',
                                          'content': system + _schema_hint(schema)},
                                         {'role': 'user', 'content': user}]
            elif 'reasoning' in detail and 'reasoning_effort' in payload:
                log.warning("%s: %s lehnt reasoning_effort ab — wiederhole ohne", log_ctx, name)
                retry.pop('reasoning_effort', None)
            elif 'max_tokens' in detail and 'max_tokens' in payload:
                log.warning("%s: %s lehnt max_tokens=%d ab — wiederhole ohne",
                            log_ctx, name, payload['max_tokens'])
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
    if sources is not None:
        for a in message.get('annotations') or []:
            uc = a.get('url_citation') if isinstance(a, dict) else None
            if isinstance(uc, dict) and uc.get('url'):
                sources.append({'url': str(uc['url'])[:500], 'title': str(uc.get('title') or '')[:200]})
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


# ── Bilder ───────────────────────────────────────────────────────────────────

# Seitenverhältnis → OpenAI-`size`. LiteLLM rechnet `size` bei Gemini selbst in
# ein Seitenverhältnis um (1792x1024 → 16:9), OpenAI-Modelle verstehen es direkt.
# Gemini-Modelle bekommen bei der Neuerzeugung zusätzlich `aspect_ratio`, das
# alle zehn Verhältnisse kennt — `size` deckt nicht jedes davon sauber ab.
RATIO_SIZES = {'1:1': '1024x1024', '16:9': '1792x1024', '9:16': '1024x1792',
               '3:2': '1536x1024', '2:3': '1024x1536', '4:3': '1024x768',
               '3:4': '768x1024', '21:9': '1792x768'}
_RATIO_PROVIDERS = ('gemini', 'vertex_ai', 'vertex_ai_beta', 'google')
# Woran eine inhaltliche Absage im Fehlertext zu erkennen ist. Hier hilft nur
# eine andere Beschreibung, kein neuer Versuch — deshalb ein eigener Code.
_REFUSAL_HINTS = ('safety', 'content policy', 'content_policy', 'moderation', 'blocked',
                  'prohibited', 'responsible ai', 'violat')


def _sniff_mime(data: bytes) -> str:
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if data[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'image/webp'
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return 'image/gif'
    return ''


def _resolve(host: str) -> list[str]:
    """Alle IP-Adressen eines Hostnamens (eigene Funktion, damit Tests sie ersetzen können)."""
    return [ai[4][0] for ai in socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)]


def _url_is_public(url: str) -> bool:
    """True nur, wenn der Host ausschließlich auf öffentliche Adressen zeigt.

    Schützt davor, dass ein manipulierter Proxy den Server Adressen im LAN,
    localhost oder den HA-Supervisor abrufen lässt (SSRF).
    shortcut: zwischen Prüfung und Abruf wird neu aufgelöst (DNS-Rebinding bleibt
    theoretisch möglich); bei Bedarf auf die geprüfte IP pinnen.
    """
    host = urlsplit(url).hostname
    if not host:
        return False
    try:
        ips = _resolve(host)
    except (OSError, UnicodeError):
        return False
    try:
        return bool(ips) and all(ipaddress.ip_address(ip.split('%')[0]).is_global
                                 for ip in ips)
    except ValueError:
        return False


def _image_from_response(resp) -> tuple[bytes | None, str]:
    """Erstes Bild aus `data[]` — als `b64_json` oder, bei manchen Anbietern, als
    `url`. Eine URL wird nur über https geholt und nur bis zur Größengrenze;
    sie stammt aus der Antwort des eingerichteten Proxys, nicht vom Browser."""
    try:
        body = resp.json()
    except ValueError:
        return None, 'JSON'
    rows = body.get('data') if isinstance(body, dict) else None
    first = rows[0] if isinstance(rows, list) and rows and isinstance(rows[0], dict) else {}
    b64 = first.get('b64_json')
    if isinstance(b64, str) and b64:
        # vor dem Dekodieren prüfen: 4 Zeichen base64 = 3 Byte
        if len(b64) > (_IMAGE_MAX_BYTES // 3 + 1) * 4:
            return None, 'zu groß'
        try:
            data = base64.b64decode(b64, validate=False)
        except (ValueError, TypeError):
            return None, 'base64'
        return (data, '') if data else (None, 'leer')
    url = first.get('url')
    if isinstance(url, str) and url.startswith('https://'):
        if not _url_is_public(url):
            return None, 'interne Adresse'
        try:
            # ohne Weiterleitungen: ein Redirect könnte auf eine interne Adresse zeigen
            r = requests.get(url, timeout=_HTTP_TIMEOUT_LIST, stream=True,
                             allow_redirects=False)
            r.raise_for_status()
            if r.status_code != 200:
                return None, f'HTTP {r.status_code}'
            data = r.raw.read(_IMAGE_MAX_BYTES + 1, decode_content=True)
        except (requests.RequestException, OSError) as e:
            return None, type(e).__name__
        if len(data) > _IMAGE_MAX_BYTES:
            return None, 'zu groß'
        return data, ''
    return None, 'kein Bild'


def generate_image(cfg: dict, model: str, *, prompt: str, ratio: str,
                   ref: tuple[bytes, str] | None = None, log_ctx: str = 'KI-Bild'
                   ) -> tuple[bytes | None, str, str, str, float | None]:
    """Ein Bild über LiteLLM. Rückgabe `(daten, mime, fehlercode, erläuterung, kosten)`.

    Ohne Vorlage → `/v1/images/generations` (JSON), mit Vorlage →
    `/v1/images/edits` (multipart). `response_format` wird bewusst nicht
    gesetzt: gpt-image lehnt es ab und liefert ohnehin Base64, andere liefern
    dann eine URL — `_image_from_response` kann beides.

    Lehnt ein Anbieter den Größen-Parameter ab, wird einmal ohne ihn
    wiederholt: ein Bild im falschen Format ist besser als keins, und MyPage
    schneidet für Logos ohnehin selbst zu. Codes wie bei Gemini:
    'refused', 'empty', 'model_missing', 'failed'."""
    if not configured(cfg):
        return None, '', 'failed', 'LiteLLM nicht eingerichtet', None
    name = strip_prefix(model)
    caps = model_caps(cfg, model)
    size = RATIO_SIZES.get(ratio, '1024x1024')
    auth = _headers(cfg)
    base = base_url(cfg)
    try:
        if ref is None:
            body = {'model': name, 'prompt': prompt, 'n': 1}
            if caps.get('provider') in _RATIO_PROVIDERS:
                body['aspect_ratio'] = ratio
            else:
                body['size'] = size

            def _send(b):
                return requests.post(base + '/v1/images/generations', json=b,
                                     headers={**auth, 'Content-Type': 'application/json'},
                                     timeout=_HTTP_TIMEOUT_IMAGE)
            resp = _send(body)
            low = _error_detail(resp).lower() if resp.status_code == 400 else ''
            if low and any(k in low for k in ('size', 'aspect_ratio', 'unsupported param')):
                log.warning("%s: %s lehnt die Größenangabe ab — wiederhole ohne", log_ctx, name)
                resp = _send({k: v for k, v in body.items() if k not in ('size', 'aspect_ratio')})
        else:
            ext = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
                   'image/gif': 'gif'}.get(ref[1], 'png')

            def _send(with_size):
                form = {'model': name, 'prompt': prompt, 'n': '1'}
                if with_size:
                    form['size'] = size
                return requests.post(base + '/v1/images/edits', data=form,
                                     files={'image': (f'vorlage.{ext}', ref[0], ref[1])},
                                     headers=auth, timeout=_HTTP_TIMEOUT_IMAGE)
            resp = _send(True)
            low = _error_detail(resp).lower() if resp.status_code == 400 else ''
            if low and 'size' in low:
                log.warning("%s: %s lehnt die Größenangabe ab — wiederhole ohne", log_ctx, name)
                resp = _send(False)
    except requests.RequestException as e:
        log.warning("%s fehlgeschlagen (%s): %s", log_ctx, model, type(e).__name__)
        return None, '', 'failed', type(e).__name__, None
    cost = _reported_cost(resp)
    if resp.status_code >= 400:
        detail = _error_detail(resp)
        low = detail.lower()
        log.warning("%s fehlgeschlagen (%s): LiteLLM HTTP %s — %s",
                    log_ctx, model, resp.status_code, detail)
        if any(h in low for h in _REFUSAL_HINTS):
            return None, '', 'refused', detail[:300], cost
        # Unbekanntes Modell oder eins, das gar keine Bilder kann (ein Chat-Modell
        # über eine alte Einstellung): beides ist „falsch eingestellt“, nicht kaputt.
        missing = resp.status_code == 404 or (resp.status_code == 400 and (
            'invalid model' in low or 'no deployments' in low or 'not found' in low
            or 'not support' in low or 'does not support' in low))
        return (None, '', 'model_missing' if missing else 'failed',
                f'HTTP {resp.status_code}', cost)
    data, why = _image_from_response(resp)
    if data is None:
        log.warning("%s (%s): Antwort ohne verwertbares Bild (%s)", log_ctx, model, why)
        return None, '', 'empty', why, cost
    mime = _sniff_mime(data)
    if not mime:
        log.warning("%s (%s): Antwort ist kein bekanntes Bildformat", log_ctx, model)
        return None, '', 'empty', 'Format', cost
    return data, mime, '', '', cost
