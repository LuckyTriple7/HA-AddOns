"""LiteLLM als KI-Anbieter: Modellliste, Chat-Aufruf, Perplexity-Weiterleitung.

LiteLLM ist ein Proxy vor vielen KI-Anbietern. TUIWatch spricht ihn auf zwei
Wegen an:

1. **Eigene Modelle** über die OpenAI-kompatible Schnittstelle
   `/v1/chat/completions`. Welche Modelle es gibt, liefert `/v1/model/info` —
   gefiltert auf das, was der virtuelle Key darf. So steuert der Nutzer zentral
   in LiteLLM, welche Modelle TUIWatch überhaupt anbietet. Intern tragen diese
   Modelle das Präfix `litellm/` (z. B. `litellm/qwen3.7-flash`), damit der
   Dispatcher sie sicher von den direkt angesprochenen Anbietern trennt und
   Nutzungsstatistik/KI-Verlauf zeigen, woher eine Antwort kam.

2. **Perplexity** über einen Pass-Through-Eintrag in der LiteLLM-Konfiguration
   (`/perplexity` → `https://api.perplexity.ai`). Die Agent API wird dabei 1:1
   durchgereicht — Hintergrund-Lauf, Abfrage per `GET /v1/agent/<id>`, Quellen
   und die von Perplexity gemeldeten Kosten bleiben wie beim direkten Zugang.
   Der LiteLLM-Key geht dort im Header `x-litellm-api-key` mit: den
   `Authorization`-Header setzt LiteLLM selbst auf den echten Perplexity-Key.

Mit jeder Anfrage gehen zwei Steuer-Header mit, die das Setup des Nutzers
auswertet: `x-caveman-style: off` (ein LiteLLM-Plugin, das Antworten global
kürzt — das zerschösse KI-Fazit und JSON-Antworten) und, abschaltbar,
`x-headroom-bypass: true` (Kompression älterer Nachrichten; trifft nur
Folgefragen, deren Verlauf sonst zusammengestaucht würde). Fremde LiteLLM-
Installationen ignorieren unbekannte Header schlicht.
"""
from __future__ import annotations

import logging
import threading
import time

import requests

log = logging.getLogger('tuiwatch')

PREFIX = 'litellm/'
_HTTP_TIMEOUT_LIST = 15
# Ein Chat-Aufruf mit Websuche kann bei gründlichen Modellen dauern; die Routen
# laufen ohnehin als Hintergrund-Auftrag (siehe ai_routes.ai_async).
_HTTP_TIMEOUT_CHAT = 300
_MODELS_TTL = 600
_MODELS_ERR_TTL = 60

_models_lock = threading.Lock()
_models_cache: dict = {'key': None, 'ts': 0.0, 'models': [], 'error': None}


def base_url(cfg: dict) -> str:
    """Basis-URL ohne abschließenden Schrägstrich, '' wenn nicht (gültig) gesetzt.

    Nur http/https: die Adresse stammt aus den Einstellungen des Admins, ein
    `file://` o. Ä. hätte trotzdem nichts in einem HTTP-Client verloren."""
    url = (cfg.get('litellm_url') or '').strip().rstrip('/')
    if not url.lower().startswith(('http://', 'https://')):
        return ''
    # Wer die OpenAI-Basis mit /v1 einträgt (so steht sie in vielen Anleitungen),
    # soll nicht bei /v1/v1/chat/completions landen.
    if url.lower().endswith('/v1'):
        url = url[:-3]
    return url


def api_key(cfg: dict) -> str:
    return (cfg.get('litellm_api_key') or '').strip()


def configured(cfg: dict) -> bool:
    return bool(base_url(cfg) and api_key(cfg))


def perplexity_via_litellm(cfg: dict) -> bool:
    return bool(cfg.get('perplexity_via_litellm')) and configured(cfg)


def control_headers(cfg: dict) -> dict:
    headers = {'x-caveman-style': 'off'}
    if cfg.get('litellm_bypass_headroom', True):
        headers['x-headroom-bypass'] = 'true'
    return headers


def perplexity_endpoint(cfg: dict) -> str:
    return base_url(cfg) + '/perplexity/v1/agent'


def perplexity_headers(cfg: dict) -> dict:
    return {'x-litellm-api-key': api_key(cfg), 'Content-Type': 'application/json',
            **control_headers(cfg)}


def is_litellm_model(model: str | None) -> bool:
    return isinstance(model, str) and model.startswith(PREFIX) and len(model) > len(PREFIX)


def strip_prefix(model: str) -> str:
    return model[len(PREFIX):] if is_litellm_model(model) else model


# ── Modellliste ──────────────────────────────────────────────────────────────

def _parse_model_info(data) -> list[dict]:
    """`/v1/model/info` → [{id, name, web_search, schema}], je Modellname einmal.

    Ein Modellname kann in LiteLLM mehrere Deployments haben (Lastverteilung);
    für die Auswahl zählt der Name. Nur Chat-Modelle — Bild-, Audio- und
    Embedding-Modelle können mit einem Text-Prompt nichts anfangen. Fehlt `mode`
    (selbst angelegte Modelle ohne Eintrag in LiteLLMs Preisliste), wird das
    Modell trotzdem angeboten: lieber eins zu viel als ein fehlendes Chat-Modell.
    Fähigkeiten bleiben `None`, wenn LiteLLM sie nicht kennt — „unbekannt“ ist
    etwas anderes als „kann es nicht“."""
    rows = data.get('data') if isinstance(data, dict) else None
    out, seen = [], set()
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        name = str(row.get('model_name') or '').strip()
        if not name or name in seen:
            continue
        info = row.get('model_info') if isinstance(row.get('model_info'), dict) else {}
        mode = info.get('mode')
        if mode not in (None, '', 'chat', 'responses'):
            continue
        seen.add(name)
        ws, rs = info.get('supports_web_search'), info.get('supports_response_schema')
        out.append({'id': PREFIX + name, 'name': name,
                    'web_search': ws if isinstance(ws, bool) else None,
                    'schema': rs if isinstance(rs, bool) else None})
    out.sort(key=lambda m: m['name'].lower())
    return out


def _parse_models(data) -> list[dict]:
    """Rückfall `/v1/models` (nur Namen, keine Fähigkeiten)."""
    rows = data.get('data') if isinstance(data, dict) else None
    names = sorted({str(r.get('id')).strip() for r in rows or []
                    if isinstance(r, dict) and r.get('id')}, key=str.lower)
    return [{'id': PREFIX + n, 'name': n, 'web_search': None, 'schema': None} for n in names]


def list_models(cfg: dict, *, force: bool = False) -> tuple[list[dict], str | None]:
    """Freigegebene Modelle des Keys, 10 Minuten zwischengespeichert.

    Rückgabe `(modelle, fehler)`; `fehler` ist ein kurzer Code für die Oberfläche
    ('not_configured', 'unreachable', 'unauthorized', 'failed'). Bei einem Fehler
    bleibt eine früher geladene Liste stehen — ein kurzer Ausfall von LiteLLM soll
    die Auswahl in den Einstellungen nicht leeren."""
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
    headers = {'Authorization': f'Bearer {api_key(cfg)}'}
    base = base_url(cfg)
    for path, parse in (('/v1/model/info', _parse_model_info), ('/v1/models', _parse_models)):
        try:
            resp = requests.get(base + path, headers=headers, timeout=_HTTP_TIMEOUT_LIST)
        except requests.RequestException as e:
            log.warning("LiteLLM-Modellliste nicht erreichbar (%s): %s", path, e)
            return [], 'unreachable'
        if resp.status_code in (401, 403):
            # /model/info kann je nach LiteLLM-Rechten gesperrt sein, /models
            # darf jeder gültige Key — also erst beim zweiten Versuch aufgeben.
            if path == '/v1/models':
                log.warning("LiteLLM lehnt den Key ab (HTTP %s)", resp.status_code)
                return [], 'unauthorized'
            continue
        if resp.status_code >= 400:
            log.warning("LiteLLM-Modellliste (%s): HTTP %s", path, resp.status_code)
            continue
        try:
            models = parse(resp.json())
        except ValueError:
            log.warning("LiteLLM-Modellliste (%s): kein gültiges JSON", path)
            continue
        return models, None
    return [], 'failed'


def model_caps(cfg: dict, model: str) -> dict:
    """Fähigkeiten eines `litellm/…`-Modells aus der zwischengespeicherten Liste;
    unbekannt → beide `None`. Lädt die Liste nach, falls sie abgelaufen ist."""
    models, _err = list_models(cfg)
    for m in models:
        if m['id'] == model:
            return m
    return {'id': model, 'name': strip_prefix(model), 'web_search': None, 'schema': None}


def reset_cache() -> None:
    with _models_lock:
        _models_cache.update(key=None, ts=0.0, models=[], error=None)


# ── Chat-Aufruf ──────────────────────────────────────────────────────────────

def _search_context_size(max_searches: int) -> str:
    """`ai_max_web_searches` auf die drei Stufen von LiteLLM abbilden.

    LiteLLM übersetzt `search_context_size` bei Claude in `max_uses` (low=1,
    medium=5, high=10), bei Gemini in die Google-Suche ohne Grenze. Eine genaue
    Zahl lässt sich über diese Schnittstelle nicht durchreichen — es zählt die
    nächstliegende Stufe nach oben, damit niemand weniger Recherche bekommt als
    eingestellt (ab 6 also „high“)."""
    if max_searches <= 1:
        return 'low'
    if max_searches <= 5:
        return 'medium'
    return 'high'


def _error_detail(resp) -> str:
    try:
        body = (resp.text or '').strip()
    except (ValueError, UnicodeDecodeError, OSError):
        return ''
    return (body[:600] + '…') if len(body) > 600 else body


def _reported_cost(resp) -> float | None:
    raw = resp.headers.get('x-litellm-response-cost') if resp is not None else None
    try:
        cost = float(raw)
    except (TypeError, ValueError):
        return None
    if cost != cost or cost < 0:      # NaN/negativ → unbrauchbar
        return None
    return cost


def _citation_urls(message: dict) -> list:
    """Quellen-URLs aus `message.annotations` (`url_citation`), in Lieferreihenfolge.

    So liefern sie u. a. die Perplexity-Sonar-Modelle über OpenRouter: ohne
    Textpositionen (`start_index`/`end_index` sind 0), aber in der Reihenfolge der
    Nummern im Text — `[1]` ist die erste URL. Wie bei der Agent API zählt die
    Position, eine falsche Zuordnung wäre schlimmer als gar keine; doppelte URLs
    bleiben deshalb stehen, statt die Nummerierung zu verschieben."""
    urls = []
    for a in message.get('annotations') or []:
        if not isinstance(a, dict) or a.get('type') != 'url_citation':
            continue
        c = a.get('url_citation') if isinstance(a.get('url_citation'), dict) else a
        url = c.get('url') if isinstance(c, dict) else None
        urls.append(url if isinstance(url, str) and url.startswith(('http://', 'https://')) else None)
    return urls


def chat(cfg: dict, model: str, messages: list[dict], *, max_tokens: int, log_ctx: str,
         use_web_search: bool = True, output_schema: dict | None = None,
         max_searches: int = 12, linkify=None):
    """Ein Aufruf an `/v1/chat/completions`. Rückgabe wie alle `_ai_request_*`:
    `(text, usage, error_code)`.

    - Websuche über `web_search_options`, nur wenn das Modell sie laut LiteLLM
      kann oder es das nicht weiß. Lehnt LiteLLM den Parameter trotzdem ab, wird
      einmal ohne wiederholt — eine Antwort ohne Recherche ist besser als keine,
      steht aber im Log.
    - Structured Output über `response_format` (JSON-Schema).
    - Der Antwort-Cache von LiteLLM wird übergangen (`no-cache`/`no-store`):
      „Neu prüfen“ und Wiederholen sollen wirklich neu fragen, nicht eine
      gespeicherte Antwort zurückbekommen.
    - Quellen-Nummern wie `[3]` werden über `linkify(text, urls)` anklickbar,
      wenn die Antwort Quellen mitbringt (nur bei Fließtext — in einem
      JSON-String könnte ein eingesetzter Link die Struktur zerlegen).
    - Kosten liefert LiteLLM im Header `x-litellm-response-cost` — die echte
      Zahl inkl. Websuche, ohne eigene Preistabelle für fremde Modelle."""
    name = strip_prefix(model)
    caps = model_caps(cfg, model)
    payload = {
        'model': name,
        'messages': [{'role': m.get('role'), 'content': m.get('content')} for m in messages],
        'max_tokens': max_tokens,
        'cache': {'no-cache': True, 'no-store': True},
    }
    want_search = bool(use_web_search) and caps.get('web_search') is not False
    if use_web_search and not want_search:
        log.info("KI-Anfrage (%s): %s kann laut LiteLLM keine Websuche — läuft ohne",
                 log_ctx, name)
    if want_search:
        payload['web_search_options'] = {'search_context_size': _search_context_size(max_searches)}
    if output_schema is not None:
        payload['response_format'] = {'type': 'json_schema',
                                      'json_schema': {'name': 'tuiwatch_result',
                                                      'schema': output_schema,
                                                      'strict': False}}
    headers = {'Authorization': f'Bearer {api_key(cfg)}', 'Content-Type': 'application/json',
               **control_headers(cfg)}
    url = base_url(cfg) + '/v1/chat/completions'

    def _post(body):
        return requests.post(url, headers=headers, json=body, timeout=_HTTP_TIMEOUT_CHAT)

    try:
        resp = _post(payload)
        if (resp.status_code == 400 and 'web_search_options' in payload
                and 'web_search' in (_error_detail(resp) or '').lower()):
            log.warning("KI-Anfrage (%s): %s lehnt die Websuche ab — wiederhole ohne. "
                        "Antwort: %s", log_ctx, name, _error_detail(resp))
            payload = {k: v for k, v in payload.items() if k != 'web_search_options'}
            resp = _post(payload)
    except requests.RequestException as e:
        log.warning("KI-Anfrage fehlgeschlagen (%s): %s", log_ctx, e)
        return None, None, 'failed'
    if resp.status_code >= 400:
        log.warning("KI-Anfrage fehlgeschlagen (%s): LiteLLM HTTP %s — %s",
                    log_ctx, resp.status_code, _error_detail(resp))
        return None, None, 'failed'
    try:
        data = resp.json()
    except ValueError:
        log.error("KI-Antwort (%s) kein gültiges JSON", log_ctx)
        return None, None, 'failed'
    choices = data.get('choices') if isinstance(data, dict) else None
    if not choices or not isinstance(choices[0], dict):
        log.error("KI-Antwort (%s) ohne choices", log_ctx)
        return None, None, 'failed'
    choice = choices[0]
    finish = choice.get('finish_reason')
    message = choice.get('message') if isinstance(choice.get('message'), dict) else {}
    if finish == 'content_filter' or message.get('refusal'):
        return None, None, 'refused'
    content = message.get('content')
    if isinstance(content, list):          # manche Anbieter liefern Teile statt String
        content = ''.join(p.get('text') or '' for p in content if isinstance(p, dict))
    text = (content or '').strip()
    if finish == 'length':
        log.warning("KI-Antwort (%s) am Token-Limit abgeschnitten (max_tokens, "
                    "%d Zeichen erhalten)", log_ctx, len(text))
    if not text:
        log.warning("KI-Antwort (%s) leer: finish_reason=%s", log_ctx, finish)
        return None, None, 'empty'
    if linkify is not None and output_schema is None:
        urls = _citation_urls(message)
        if urls:
            text = linkify(text, urls)
    u = data.get('usage') if isinstance(data.get('usage'), dict) else {}
    details = u.get('prompt_tokens_details') if isinstance(u.get('prompt_tokens_details'), dict) else {}
    server_tools = u.get('server_tool_use') if isinstance(u.get('server_tool_use'), dict) else {}
    cached = int(details.get('cached_tokens') or 0)
    usage = {'input_tokens': max(int(u.get('prompt_tokens') or 0) - cached, 0),
             'output_tokens': int(u.get('completion_tokens') or 0),
             'cache_creation_input_tokens': int(u.get('cache_creation_input_tokens') or 0),
             'cache_read_input_tokens': cached,
             'web_search_requests': int(server_tools.get('web_search_requests') or 0)}
    cost = _reported_cost(resp)
    if cost is not None:
        usage['cost_usd'] = cost
    else:
        # Ohne Header bleibt der Aufruf in der Kostenanzeige bei 0 — schätzen
        # ginge nur mit einer Preistabelle für beliebige fremde Modelle.
        log.info("KI-Anfrage (%s): LiteLLM hat keine Kosten gemeldet", log_ctx)
    return text, usage, None
