"""KI-Provider-Client (Anthropic + Gemini + Perplexity + LiteLLM): Dispatcher, Requests,
Structured Output, Websuche — ausgelagert aus app.py (Backlog #12, 2. Tranche).
Geteilte Primitiven über `import app as A` (spät gebunden, monkeypatch-
sicher); anthropic/genai sind dieselben Modul-Objekte wie in app.py —
Test-Patches auf app_mod.genai.Client wirken daher auch hier. Perplexity hat
kein offizielles Python-SDK — reiner REST-Aufruf über `requests` (bereits
Add-on-Abhängigkeit) gegen die Agent API (`/v1/agent`).
"""
import logging
import re
import time

from flask import jsonify

import anthropic
import requests
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types

import app as A
import litellm_client

_PERPLEXITY_API_URL = "https://api.perplexity.ai/v1/agent"
# Endzustände eines Laufs (docs.perplexity.ai). Alles andere ('queued',
# 'in_progress') heißt: weiter warten.
_PERPLEXITY_DONE = ('completed', 'failed', 'cancelled', 'incomplete')
# Zeitlimit einer **einzelnen** HTTP-Anfrage. Im Hintergrund-Modus antwortet die
# API sofort mit der Lauf-ID, und jede Abfrage danach ist ebenfalls kurz — die
# eigentliche Wartezeit steckt zwischen den Abfragen, nicht in einer offenen
# Verbindung. Deshalb darf das hier knapp sein, unabhängig davon, wie lange die
# Recherche insgesamt dauert.
_PERPLEXITY_HTTP_TIMEOUT = 30
_PERPLEXITY_POLL_INTERVAL = 3
_PERPLEXITY_CITATION_RE = re.compile(r'\[(\d+)\](?!\()')
# Die Agent API setzt Quellenverweise in Formen in den Fliesstext, die Sonar
# nicht kannte — unbehandelt bleiben sie als sinnloser Rest stehen:
#   cite[36][web:AP2QHPgnj4BqitwjUF7EcRM3]
# Die Kennung hinter `web:` ist dabei in aller Regel **keine** Zahl, sondern
# eine opake ID, die sich gegen unsere positionsbasierte Quellenliste nicht
# auflösen lässt. Solche Marker werden entfernt.
#
# `cite` samt aller unmittelbar folgenden Klammergruppen zählt als EIN Marker.
# Sonst bliebe von `cite[36][web:…]` nach dem Entfernen des web-Teils ein
# einsames `cite[36]` stehen — die 36 ist eine interne Nummer, die zu unserer
# Quellenliste meist gar nicht passt.
_PERPLEXITY_CITE_RE = re.compile(r'\bcite(?:\[[^\]\s]*\])+')
# Dieselben Marker kommen auch ohne das vorangestellte `cite` vor.
_PERPLEXITY_WEB_MARKER_RE = re.compile(r'\[web:[^\]\s]*\]')


def _perplexity_output_text(data: dict):
    """Antworttext aus dem typisierten `output`-Array der Agent API.

    Das rohe JSON hat kein `output_text` — das ist eine Bequemlichkeit der SDKs,
    und wir sprechen die API direkt per `requests` an. Der Text steckt im
    `message`-Schritt, dessen `content` ein Array von Teilen (`output_text`) ist
    und nicht wie bei Sonar ein String; ein blanker String wird trotzdem
    akzeptiert, das kostet nichts und deckt schlichtere Antworten mit ab.

    Rückgabe `None` heißt „kein message-Schritt gefunden" (unerwartete Struktur,
    der Aufrufer meldet 'failed'), `''` heißt „Schritt da, aber leer" ('empty') —
    diese beiden Fälle dürfen nicht zusammenfallen."""
    for item in (data.get('output') or []):
        if not isinstance(item, dict) or item.get('type') != 'message':
            continue
        content = item.get('content')
        if isinstance(content, str):
            return content
        return ''.join(p.get('text') or '' for p in (content or [])
                       if isinstance(p, dict) and p.get('type') in ('output_text', 'text'))
    return None


def _perplexity_citation_urls(data: dict) -> list:
    """Quellenliste einer Agent-API-Antwort, 1-basiert indiziert.

    Die Quellen stehen nicht mehr in den Top-Level-Feldern `search_results`/
    `citations` (so war es bei Sonar), sondern in den `search_results`-Schritten
    des `output`-Arrays. Eine mehrstufige Recherche kann mehrere davon enthalten
    — alle werden zusammengeführt.

    Die Zitat-Marker im Text zählen gegen die `id` eines Treffers, nicht gegen
    seine Position. Solange die IDs lückenlos bei 1 beginnen, ist beides dasselbe;
    fehlt eine ID oder klafft eine Lücke, wird an den IDs ausgerichtet und die
    Lücke bleibt leer (`None`) — ein Link auf die falsche Quelle wäre schlimmer
    als gar keiner. Liefert kein Treffer eine ID, bleibt nur die Reihenfolge."""
    by_id = {}
    positional = []
    for item in (data.get('output') or []):
        if not isinstance(item, dict) or item.get('type') != 'search_results':
            continue
        for r in (item.get('results') or []):
            if not isinstance(r, dict) or not r.get('url'):
                continue
            positional.append(r['url'])
            n = r.get('id')
            if isinstance(n, int) and not isinstance(n, bool) and n >= 1:
                by_id.setdefault(n, r['url'])
    if not by_id:
        return positional
    return [by_id.get(n) for n in range(1, max(by_id) + 1)]


def _perplexity_strip_markers(text: str) -> str:
    """Entfernt Perplexitys Maschinen-Marker (`cite[16][19]`, `[web:AP2Q…]`) aus
    einem Text, ohne etwas zu verlinken.

    Gedacht für **Structured Output**: dort ist `text` ein JSON-String, den ein
    Aufrufer erst noch parst. Links einzusetzen wäre dort riskant (eine URL mit
    Anführungszeichen zerlegte das JSON), reines Löschen dagegen kann die
    Struktur nicht beschädigen — es fallen nur Zeichen innerhalb von
    String-Werten weg.

    Läuft bewusst **immer**, auch wenn die Antwort gar keine Quellen mitgeliefert
    hat. Genau daran scheiterte es vorher: die Verlinkung hing an einer
    Quellenliste, und ohne sie blieben die Marker unangetastet im Text stehen."""
    if not text:
        return text
    text = _PERPLEXITY_CITE_RE.sub('', text)
    text = _PERPLEXITY_WEB_MARKER_RE.sub('', text)
    return _perplexity_tidy_spacing(text)


def _perplexity_tidy_spacing(text: str) -> str:
    """Leerzeichen einziehen, die durch das Entfernen von Markern entstehen."""
    text = re.sub(r' {2,}', ' ', text)
    text = re.sub(r' +([.,;:!?])', r'\1', text)
    return re.sub(r'[ \t]+$', '', text, flags=re.M)


def _perplexity_linkify_citations(text: str, urls: list | None, *, log_ctx: str = '') -> str:
    """Ersetzt Perplexitys nackte Zitat-Marker `[1]`/`[5]` im Fließtext durch
    Markdown-Links `[1](url)` auf die zugehörige Quelle — macht sie im Frontend
    (aiMdLite/aiInline) anklickbar statt als toter Text stehen zu bleiben.
    `urls` ist die 1-basierte Liste aus `_perplexity_citation_urls`; Lücken darin
    (`None`) gelten wie eine fehlende Quelle. `(?!\\()` verhindert
    Doppel-Verlinkung, falls im Text ausnahmsweise schon `[n](url)` steht.

    Zahlen ohne passende Quelle bleiben unverändert stehen — Perplexity nummeriert
    bei vielen Suchanfragen gegen eine größere interne Quellenmenge, als es in der
    Antwort zurückgibt (typisch bei Vergleichen über mehrere Ziele: `[9]` ist
    verlinkt, `[58]` nicht). Geraten wird dort nichts; ein Link auf die falsche
    Quelle wäre schlimmer als gar keiner. Das Ausmaß landet im Log, sonst wäre
    nicht zu unterscheiden, ob die Verlinkung ausfällt oder die Liste zu kurz ist."""
    missing = set()

    def _marker_sub(m):
        """Einen Marker durch seine Links ersetzen — oder ersatzlos streichen.

        Verlinkt wird nur, was sich auflösen lässt: eine reine Zahl innerhalb der
        Quellenliste. Alles andere (opake `web:`-Kennungen, Nummern jenseits der
        gelieferten Quellen) fällt weg. Anders als bei einer nackten `[3]`, die
        stehen bleibt, ist hier nichts zu retten: `cite[36][web:AP2Q…]` ist
        erkennbar ein Maschinen-Artefakt und in keinem Fall gewollter Fließtext."""
        out = []
        for raw in re.findall(r'\[([^\]]*)\]', m.group(0)):
            key = raw[4:] if raw.startswith('web:') else raw
            if not key.isdigit():
                continue
            n = int(key)
            if urls and 1 <= n <= len(urls) and urls[n - 1]:
                out.append(f'[{n}]({urls[n - 1]})')
            else:
                missing.add(n)
        return ''.join(out)

    # Immer laufen lassen, auch ohne Quellenliste — sonst blieben die Marker stehen.
    text = _PERPLEXITY_CITE_RE.sub(_marker_sub, text)
    text = _PERPLEXITY_WEB_MARKER_RE.sub(_marker_sub, text)
    text = _perplexity_tidy_spacing(text)
    if not urls:
        if missing:
            A.log.info("Perplexity (%s): %d web-Marker ohne Quelle entfernt",
                       log_ctx or 'KI-Antwort', len(missing))
        return text

    def _sub(m):
        n = int(m.group(1))
        if 1 <= n <= len(urls) and urls[n - 1]:
            return f'[{n}]({urls[n - 1]})'
        missing.add(n)
        return m.group(0)

    out = _PERPLEXITY_CITATION_RE.sub(_sub, text)
    if missing:
        A.log.info("Perplexity (%s): %d Zitat-Nummern ohne Quelle (höchste: %d, "
                   "geliefert wurden %d) — bleiben unverlinkt",
                   log_ctx or 'KI-Antwort', len(missing), max(missing), len(urls))
    return out


def _ai_provider_name(model: str) -> str:
    if litellm_client.is_litellm_model(model):
        return 'LiteLLM'
    if model in A._GEMINI_MODELS:
        return 'Gemini'
    if model in A._PERPLEXITY_MODELS:
        return 'Perplexity'
    return 'Claude'


def _ai_logged(call, model: str, log_ctx: str, use_web_search: bool, schema: bool, turns: int):
    """Einen KI-Aufruf mit Start- und Ergebniszeile ins Log schreiben.

    Ohne diese Zeilen stand bei einem hängenden oder still gescheiterten Aufruf
    nichts im Log — man war auf die Browser-Konsole angewiesen. Jetzt sieht man
    je Aufruf: Funktion, Anbieter, Modell, ob Websuche/JSON-Schema angefordert
    war, Dauer, Tokens, Kosten und das Ergebnis. Prompt- und Antworttext kommen
    bewusst nicht ins Log (Umfang, und sie können Reisedaten enthalten)."""
    provider = _ai_provider_name(model)
    extras = [x for x, on in (('Websuche', use_web_search), ('JSON-Schema', schema)) if on]
    if turns > 1:
        extras.append(f'{turns} Nachrichten')
    A.log.info("KI-Aufruf %s → %s %s%s", log_ctx, provider, model,
               f" ({', '.join(extras)})" if extras else '')
    t0 = time.monotonic()
    try:
        text, usage, code = call()
    except Exception as e:
        A.log.error("KI-Aufruf %s → %s: Ausnahme nach %.1f s: %s: %s", log_ctx, provider,
                    time.monotonic() - t0, type(e).__name__, e)
        raise
    dur = time.monotonic() - t0
    if code:
        A.log.warning("KI-Aufruf %s → %s: fehlgeschlagen (%s) nach %.1f s — Details in der "
                      "Zeile davor", log_ctx, provider, code, dur)
    else:
        u = usage or {}
        cost = u.get('cost_usd')
        A.log.info("KI-Aufruf %s → %s: OK nach %.1f s, %s/%s Tokens%s%s, %d Zeichen",
                   log_ctx, provider, dur, u.get('input_tokens', 0), u.get('output_tokens', 0),
                   f", {u['web_search_requests']} Websuchen" if u.get('web_search_requests') else '',
                   f", {cost:.4f} $" if isinstance(cost, (int, float)) else '',
                   len(text or ''))
    return text, usage, code


def _ai_request(api_key: str, model: str, prompt: str, *, max_tokens: int,
                log_ctx: str, use_web_search: bool = True, output_schema: dict | None = None):
    """Provider-Dispatcher: leitet anhand des Modellnamens (siehe `_AI_MODELS`/
    `A._GEMINI_MODELS`/`A._PERPLEXITY_MODELS`) an die passende `_ai_request_*`-
    Funktion weiter — alle drei mit identischer Rückgabe-Signatur (text, usage,
    error_code); error_code ist None bei Erfolg, sonst 'failed' / 'refused' /
    'empty'. `usage` = {input_tokens, output_tokens, cache_creation_input_tokens,
    cache_read_input_tokens, web_search_requests}. Mit `output_schema` antwortet
    das Modell als validiertes JSON nach diesem Schema (structured outputs) —
    `text` ist dann der JSON-String. Dispatcht bewusst direkt zu den Einzel-
    Prompt-Funktionen (nicht über `_ai_request_messages`) — Tests/Aufrufer
    patchen teils gezielt `_ai_request_anthropic`/`_ai_request_gemini`/
    `_ai_request_perplexity`, das muss auf diesem Pfad weiterhin greifen."""
    model = A._MODEL_SUCCESSOR.get(model, model)
    return _ai_logged(lambda: _ai_request_dispatch(api_key, model, prompt, max_tokens=max_tokens,
                                                   log_ctx=log_ctx, use_web_search=use_web_search,
                                                   output_schema=output_schema),
                      model, log_ctx, use_web_search, output_schema is not None, 1)


def _ai_request_dispatch(api_key: str, model: str, prompt: str, *, max_tokens: int,
                         log_ctx: str, use_web_search: bool, output_schema: dict | None):
    if litellm_client.is_litellm_model(model):
        return _ai_request_litellm_messages(api_key, model, [{"role": "user", "content": prompt}],
                                            max_tokens=max_tokens, log_ctx=log_ctx,
                                            use_web_search=use_web_search,
                                            output_schema=output_schema)
    if model in A._GEMINI_MODELS:
        return A._ai_request_gemini(api_key, model, prompt, max_tokens=max_tokens,
                                  log_ctx=log_ctx, use_web_search=use_web_search,
                                  output_schema=output_schema)
    if model in A._PERPLEXITY_MODELS:
        return A._ai_request_perplexity(api_key, model, prompt, max_tokens=max_tokens,
                                      log_ctx=log_ctx, use_web_search=use_web_search,
                                      output_schema=output_schema)
    return A._ai_request_anthropic(api_key, model, prompt, max_tokens=max_tokens,
                                 log_ctx=log_ctx, use_web_search=use_web_search,
                                 output_schema=output_schema)


def _ai_request_messages(api_key: str, model: str, messages: list[dict], *, max_tokens: int,
                         log_ctx: str, use_web_search: bool = True,
                         output_schema: dict | None = None):
    """Wie `_ai_request`, aber mit vollständiger Konversation (`messages` =
    `[{"role": "user"|"assistant", "content": str}, ...]`) statt nur einem
    einzelnen Prompt — für Folgefragen zu einem bestehenden KI-Verlaufseintrag
    (siehe `ai_routes.py::api_ai_history_followup`). Alle drei Provider
    unterstützen Mehrfach-Turn-Konversationen; Rollen-Namen sind provider-
    übergreifend einheitlich 'user'/'assistant' (Gemini erwartet intern 'model'
    statt 'assistant' — die Umbenennung passiert in `_ai_request_gemini_messages`,
    nicht hier, damit Aufrufer sich nicht um Provider-Eigenheiten kümmern müssen)."""
    model = A._MODEL_SUCCESSOR.get(model, model)
    return _ai_logged(lambda: _ai_request_messages_dispatch(
                          api_key, model, messages, max_tokens=max_tokens, log_ctx=log_ctx,
                          use_web_search=use_web_search, output_schema=output_schema),
                      model, log_ctx, use_web_search, output_schema is not None, len(messages))


def _ai_request_messages_dispatch(api_key: str, model: str, messages: list[dict], *,
                                  max_tokens: int, log_ctx: str, use_web_search: bool,
                                  output_schema: dict | None):
    if litellm_client.is_litellm_model(model):
        return _ai_request_litellm_messages(api_key, model, messages, max_tokens=max_tokens,
                                            log_ctx=log_ctx, use_web_search=use_web_search,
                                            output_schema=output_schema)
    if model in A._GEMINI_MODELS:
        return A._ai_request_gemini_messages(api_key, model, messages, max_tokens=max_tokens,
                                           log_ctx=log_ctx, use_web_search=use_web_search,
                                           output_schema=output_schema)
    if model in A._PERPLEXITY_MODELS:
        return A._ai_request_perplexity_messages(api_key, model, messages, max_tokens=max_tokens,
                                               log_ctx=log_ctx, use_web_search=use_web_search,
                                               output_schema=output_schema)
    return A._ai_request_anthropic_messages(api_key, model, messages, max_tokens=max_tokens,
                                          log_ctx=log_ctx, use_web_search=use_web_search,
                                          output_schema=output_schema)


def _ai_request_litellm_messages(api_key: str, model: str, messages: list[dict], *,
                                 max_tokens: int, log_ctx: str, use_web_search: bool = True,
                                 output_schema: dict | None = None):
    """LiteLLM-Variante (Modelle mit Präfix `litellm/`) — Rückgabe wie
    `_ai_request_anthropic_messages`. `api_key` bleibt in der Signatur, damit der
    Dispatcher einheitlich bleibt; maßgeblich sind URL und Key aus den
    Einstellungen (siehe litellm_client)."""
    cfg = A.load_config()
    val = cfg.get('ai_max_web_searches')
    try:
        max_searches = int(val) if val is not None else 12
    except (TypeError, ValueError):
        max_searches = 12
    return litellm_client.chat(cfg, model, messages, max_tokens=max_tokens, log_ctx=log_ctx,
                               use_web_search=use_web_search, output_schema=output_schema,
                               max_searches=max_searches,
                               linkify=lambda text, urls: _perplexity_linkify_citations(
                                   text, urls, log_ctx=log_ctx))


def _perplexity_timeout() -> int:
    """Wie lange insgesamt auf das Ergebnis eines Laufs gewartet wird, in Sekunden
    (Option `perplexity_timeout`).

    Das ist seit der Umstellung auf Hintergrund-Läufe **keine** Socket-Grenze
    mehr, sondern eine Gesamtfrist über alle Abfragen hinweg: die frühere feste
    Grenze von 90 s stammte aus der Sonar-Zeit, als eine Anfrage ein einzelner
    Chat-Completion-Aufruf war. Eine Agent-API-Stufe fährt eine mehrstufige
    Recherche und braucht laut Perplexity bei den gründlichen Stufen Minuten.

    Bewusst eine Option und kein fester Wert: wie lange ein Lauf braucht, hängt
    an Stufe und Frage, und ein Zeitlimit, das man nicht hochsetzen kann, macht
    die gründlichen Stufen unbenutzbar."""
    try:
        val = int(A.load_config().get('perplexity_timeout') or 300)
    except (TypeError, ValueError):
        return 300
    return min(max(val, 60), 900)


def _perplexity_await_run(data, headers: dict, *, log_ctx: str):
    """Auf das Ende eines Hintergrund-Laufs warten und die fertige Antwort liefern
    (oder `None`, wenn er scheitert bzw. die Gesamtfrist reißt).

    Startet die API den Lauf, kommt sofort eine Antwort mit `id` und einem
    Zwischenstatus zurück; das Ergebnis wird danach über `GET /v1/agent/<id>`
    abgeholt. Kommt gleich ein Endzustand (kurze Läufe), wird gar nicht erst
    abgefragt.

    Bewusst nur Wartezeit begrenzen, nicht die einzelne Verbindung: genau daran
    scheiterte die vorige Fassung: die Recherche lief weiter, während unser
    Socket-Timeout zuschlug, und wir warfen ein bereits bezahltes Ergebnis weg."""
    if not isinstance(data, dict):
        return None
    if data.get('status') in _PERPLEXITY_DONE:
        return data
    run_id = data.get('id')
    if not run_id:
        # Kein Endzustand und keine ID: daraus lässt sich nichts mehr abholen.
        A.log.error("KI-Antwort (%s): Lauf ohne id, status=%s", log_ctx, data.get('status'))
        return None
    url = f"{_PERPLEXITY_API_URL}/{run_id}"
    deadline = time.monotonic() + _perplexity_timeout()
    while True:
        if time.monotonic() >= deadline:
            A.log.warning("KI-Anfrage (%s) nach %d s noch nicht fertig (Lauf %s, "
                          "zuletzt status=%s) — abgebrochen. Zeitlimit steht in den "
                          "Einstellungen unter „Perplexity: Zeitlimit je Anfrage\".",
                          log_ctx, _perplexity_timeout(), run_id, data.get('status'))
            return None
        time.sleep(min(_PERPLEXITY_POLL_INTERVAL, max(deadline - time.monotonic(), 0)))
        try:
            resp = requests.get(url, headers=headers, timeout=_PERPLEXITY_HTTP_TIMEOUT)
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as e:
            # Ein einzelner Fehlschlag beendet den Lauf nicht — er läuft bei
            # Perplexity weiter, und die nächste Abfrage kann ihn wieder erreichen.
            # Erst die Gesamtfrist oben bricht ab.
            A.log.info("KI-Abfrage (%s) fehlgeschlagen, wird wiederholt: %s", log_ctx, e)
            continue
        except ValueError as e:
            A.log.error("KI-Abfrage (%s) kein gültiges JSON: %s", log_ctx, e)
            return None
        if not isinstance(data, dict):
            return None
        if data.get('status') in _PERPLEXITY_DONE:
            return data


def _perplexity_error_detail(exc: requests.RequestException) -> str:
    """Antwortkoerper eines fehlgeschlagenen Perplexity-Aufrufs, gekuerzt, als
    Anhang fuer die Log-Zeile.

    Ohne ihn steht bei einem 400 nur „Bad Request for url: ..." im Log — welches
    Feld die API beanstandet, sagt allein der Koerper. Der Koerper enthaelt nur
    die Fehlerbeschreibung der API (kein Schluessel; der steckt im Header), er
    darf daher ins Log."""
    resp = getattr(exc, 'response', None)
    if resp is None:
        return ''
    try:
        body = (resp.text or '').strip()
    except (ValueError, UnicodeDecodeError, OSError):
        return ''
    if not body:
        return ''
    return ' — Antwort: ' + (body[:800] + '…' if len(body) > 800 else body)


def _perplexity_reported_cost(usage_obj: dict, *, log_ctx: str = ''):
    """Tatsaechliche Kosten dieses Aufrufs in USD aus `usage.cost.total_cost`,
    oder `None`, wenn die Antwort keine brauchbare Zahl liefert.

    `total_cost` deckt laut Doku Ein-/Ausgabe-Token, Cache UND Tool-Aufrufe ab
    (im Beispiel dort: 0.00409 + 0.01316 + 0.00045 + 0.0025 = 0.0202) — es ist
    also der volle Aufruf inklusive Suchgebuehr und nicht nur der Token-Anteil.
    Perplexity garantiert das Feld nirgends fuer jedes Modell, deshalb ist es
    optional behandelt statt vorausgesetzt.

    Eine andere Waehrung als USD wird verworfen statt umgerechnet: die gesamte
    Kostenanzeige ist in USD, ein ungepruefter Zahlenwert waere schlicht falsch."""
    cost = usage_obj.get('cost')
    if not isinstance(cost, dict):
        return None
    currency = cost.get('currency')
    if currency is not None and str(currency).upper() != 'USD':
        A.log.warning("Perplexity (%s) meldet Kosten in %s statt USD — "
                      "Schaetzung wird beibehalten", log_ctx or 'KI-Antwort', currency)
        return None
    total = cost.get('total_cost')
    if isinstance(total, bool) or not isinstance(total, (int, float)):
        return None
    if total < 0:
        return None
    return float(total)


def _ai_request_perplexity(api_key: str, model: str, prompt: str, *, max_tokens: int,
                           log_ctx: str, use_web_search: bool = True,
                           output_schema: dict | None = None):
    """Einzel-Prompt-Kurzform von `_ai_request_perplexity_messages` — siehe dort."""
    return _ai_request_perplexity_messages(api_key, model, [{"role": "user", "content": prompt}],
                                          max_tokens=max_tokens, log_ctx=log_ctx,
                                          use_web_search=use_web_search, output_schema=output_schema)


def _ai_request_perplexity_messages(api_key: str, model: str, messages: list[dict], *,
                                    max_tokens: int, log_ctx: str, use_web_search: bool = True,
                                    output_schema: dict | None = None):
    """Perplexity-Variante von `_ai_request_anthropic_messages` — gleiche Rückgabe-
    Signatur (text, usage, error_code), siehe `A._ai_request_messages`. Spricht die
    Agent API (`/v1/agent`) an; die alte Sonar-Chat-Completions-API wird laut
    docs.perplexity.ai nur noch bis 27.09.2026 unterstützt.

    Gesendet wird ein `preset` (fast/low/medium/high/xhigh), nicht ein `model`.
    Die Sonar-Modelle gibt es in der Agent API bis auf `perplexity/sonar` nicht
    mehr — sie werden mit „model ... is not supported" abgelehnt. Die Presets
    sind Perplexitys eigener Nachfolgepfad dafür (Zuordnung in
    `A._PERPLEXITY_PRESET_FOR_SONAR`); ein Preset bündelt Modell, Systemprompt
    und Suchparameter, und welches Modell dahinter läuft, pflegt Perplexity.

    Unser rollenbasiertes `messages`-Schema ('user'/'assistant') geht 1:1 ins
    `input`-Array, nur mit `type: message` je Eintrag — keine Umwandlung wie bei
    Gemini. Mitgeschickte Felder überschreiben die Voreinstellung des Presets;
    `tools` ist die Ausnahme, dort wird je Werkzeug zusammengeführt statt ersetzt.

    Genau deshalb hat `use_web_search=False` hier **keine** Wirkung — wie schon
    zu Sonar-Zeiten: ein Preset bringt die Websuche mit, und das Weglassen des
    Tools nimmt sie ihm nicht, weil Tools gemergt und nicht ersetzt werden. Ein
    dokumentierter Schalter dafür existiert nicht. Der Parameter bleibt in der
    Signatur, weil Claude und Gemini ihn brauchen.

    `search_context_size` wird explizit auf 'low' gepinnt statt dem Preset-Default
    zu überlassen: das hält die Suchgebühr auf der günstigsten Stufe. Für die
    Kostenanzeige ist das nicht mehr entscheidend — die Agent API meldet die
    tatsächlichen Kosten mit (siehe `_perplexity_reported_cost`) —, für die
    Rechnung beim Anbieter schon.

    Der Lauf wird als **Hintergrund-Lauf** gestartet (`background: true`) und das
    Ergebnis danach abgefragt, statt eine Verbindung minutenlang offen zu halten.
    Perplexity empfiehlt das ausdrücklich für Läufe „die Minuten dauern", und es
    macht die Sache unabhängig von jedem Zwischen-Timeout: eine einzelne Anfrage
    ist immer kurz, gewartet wird zwischen den Abfragen."""
    payload = {
        "preset": model.removeprefix('pplx-'),
        "input": [{"type": "message", "role": m.get("role"), "content": m.get("content")}
                  for m in messages],
        "max_output_tokens": max_tokens,
        "tools": [{"type": "web_search", "search_context_size": "low"}],
        "background": True,
    }
    if output_schema is not None:
        payload["response_format"] = {"type": "json_schema",
                                      "json_schema": {"name": "tuiwatch_result",
                                                      "schema": output_schema}}
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    try:
        resp = requests.post(_PERPLEXITY_API_URL, headers=headers, json=payload,
                             timeout=_PERPLEXITY_HTTP_TIMEOUT)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as e:
        A.log.warning("KI-Anfrage fehlgeschlagen (%s): %s%s", log_ctx, e,
                      _perplexity_error_detail(e))
        return None, None, 'failed'
    except ValueError as e:
        A.log.error("KI-Antwort (%s) kein gültiges JSON: %s", log_ctx, e)
        return None, None, 'failed'
    data = _perplexity_await_run(data, headers, log_ctx=log_ctx)
    if data is None:
        return None, None, 'failed'
    if not isinstance(data, dict):
        A.log.error("KI-Antwort (%s) unerwartete Struktur: %s statt Objekt",
                    log_ctx, type(data).__name__)
        return None, None, 'failed'
    status = data.get('status')
    text = _perplexity_output_text(data)
    if text is None:
        # Kein `message`-Schritt im `output`-Array: entweder ein API-Fehler mit
        # status=failed oder eine Struktur, die wir nicht kennen. Beides ist für
        # den Aufrufer dasselbe — nur der Log unterscheidet die Fälle.
        A.log.error("KI-Antwort (%s) ohne message-Schritt: status=%s, error=%s",
                    log_ctx, status, (data.get('error') or {}) if
                    isinstance(data.get('error'), dict) else data.get('error'))
        return None, None, 'failed'
    text = text.strip()
    truncated = status == 'incomplete'
    if truncated:
        A.log.warning("KI-Antwort (%s) am Token-Limit abgeschnitten (max_output_tokens=%d, "
                    "%d Zeichen erhalten) — die Antwort ist unvollstaendig",
                    log_ctx, max_tokens, len(text))
    if not text:
        A.log.warning("KI-Antwort (%s) leer: status=%s", log_ctx, status)
        return None, None, 'empty'
    u = data.get('usage') or {}
    tools = u.get('tool_calls_details') or {}
    if output_schema is None:
        # Nur bei Freitext verlinken — bei Structured Output ist `text` ein
        # JSON-String, den ein Aufrufer parst; Markdown-Syntax würde ihn zerstören.
        text = _perplexity_linkify_citations(text, _perplexity_citation_urls(data),
                                             log_ctx=log_ctx)
    else:
        # Bei Structured Output werden die Marker hier schon aus dem Rohtext
        # entfernt — verlinkt wird erst nach dem Parsen. Das muss an dieser Stelle
        # passieren und nicht erst beim Anzeigen: die Anzeige-Helfer sahen die
        # Marker nur, wenn die Antwort auch Quellen mitbrachte, und ohne Quellen
        # blieb „cite[16][19]" mitten im Reiseführer stehen.
        text = _perplexity_strip_markers(text)
    # Die Cache-Zähler bleiben bewusst 0: Perplexity meldet gecachte Eingabe-Token
    # in `input_tokens_details`, zählt sie aber bereits in `input_tokens` mit —
    # durchgereicht würden sie in `_ai_call_cost` ein zweites Mal berechnet.
    usage = {'input_tokens': u.get('input_tokens', 0) or 0,
             'output_tokens': u.get('output_tokens', 0) or 0,
             'cache_creation_input_tokens': 0, 'cache_read_input_tokens': 0,
             'web_search_requests': (tools.get('web_search', 0) or 0)
             if isinstance(tools, dict) else 0}
    # Die Agent API rechnet den Aufruf selbst ab und liefert das Ergebnis mit —
    # `total_cost` enthaelt neben den Token- auch die Tool-/Suchkosten. Damit
    # ersetzt eine gemeldete Zahl unsere Schaetzung aus Preistabelle plus
    # pauschaler Request-Gebuehr (siehe `ai_routes.py::_ai_call_cost`). Fehlt das
    # Feld oder ist es unbrauchbar, bleibt es bei der Schaetzung — deshalb hier
    # streng pruefen und im Zweifel gar nichts setzen.
    reported = _perplexity_reported_cost(u, log_ctx=log_ctx)
    if reported is not None:
        usage['cost_usd'] = reported
    # Quellen-URLs durchreichen: bei Structured Output stecken Perplexitys nackte
    # Marker („[7][11]") in den JSON-Strings und lassen sich erst nach dem Parsen
    # verlinken — ohne die Liste bliebe dort toter Text stehen.
    if output_schema is not None:
        srcs = _perplexity_citation_urls(data)
        if srcs:
            usage['citation_urls'] = srcs
    # Abgeschnittene Antworten sind auf den ersten Blick nicht als solche zu
    # erkennen — sie hoeren einfach mittendrin auf. Das Kennzeichen wandert mit,
    # damit die Oberflaeche darauf hinweisen kann.
    if truncated:
        usage['truncated'] = True
    return text, usage, None


def _ai_request_anthropic(api_key: str, model: str, prompt: str, *, max_tokens: int,
                          log_ctx: str, use_web_search: bool = True,
                          output_schema: dict | None = None):
    """Einzel-Prompt-Kurzform von `_ai_request_anthropic_messages` — siehe dort."""
    return _ai_request_anthropic_messages(api_key, model, [{"role": "user", "content": prompt}],
                                         max_tokens=max_tokens, log_ctx=log_ctx,
                                         use_web_search=use_web_search, output_schema=output_schema)


def _ai_request_anthropic_messages(api_key: str, model: str, messages: list[dict], *,
                                   max_tokens: int, log_ctx: str, use_web_search: bool = True,
                                   output_schema: dict | None = None):
    """Reiner Claude-Aufruf ohne Flask-Abhängigkeit (kein jsonify) — nutzbar sowohl
    aus Request-Handlern als auch aus Hintergrund-Threads (z. B. Wochenüberblick),
    die keinen Flask-App-Context haben. Rückgabe-Signatur siehe `A._ai_request_messages`.
    Claudes `messages`-Format entspricht bereits 1:1 unserem provider-übergreifenden
    Rollen-Schema ('user'/'assistant') — keine Umwandlung nötig."""
    kwargs = {}
    if use_web_search:
        # allowed_callers=["direct"]: Haiku unterstützt kein programmatic tool
        # calling — ohne das Flag lehnt die API web_search auf diesem Modell ab.
        val = A.load_config().get('ai_max_web_searches')
        try:
            max_uses = int(val) if val is not None else 12
        except (TypeError, ValueError):
            max_uses = 12
        max_uses = max(1, min(max_uses, 50))
        kwargs['tools'] = [{"type": "web_search_20260209", "name": "web_search",
                            "allowed_callers": ["direct"], "max_uses": max_uses}]
    if output_schema is not None:
        kwargs['output_config'] = {'format': {'type': 'json_schema', 'schema': output_schema}}
    try:
        client = anthropic.Anthropic(api_key=api_key)
        resp = client.messages.create(
            model=model, max_tokens=max_tokens, messages=messages, **kwargs,
        )
    except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
        A.log.warning("KI-Anfrage fehlgeschlagen (%s): %s", log_ctx, e)
        return None, None, 'failed'
    if resp.stop_reason == 'refusal':
        return None, None, 'refused'
    if resp.stop_reason == 'schema_enforcement_failed':
        # Ab Claude 5.6: 200 OK, aber das JSON passt nicht zum Schema (evtl. abgeschnitten)
        A.log.warning("KI-Antwort (%s) passt nicht zum JSON-Schema, verworfen", log_ctx)
        return None, None, 'failed'
    text = "\n\n".join(b.text for b in resp.content if b.type == 'text').strip()
    if resp.stop_reason == 'max_tokens':
        # Antwort abgeschnitten — bei Structured Output ist das JSON dann meist
        # unvollständig und der Aufrufer scheitert still beim Parsen. Loggen,
        # sonst ist der Fehler von außen nicht diagnostizierbar (nur 200 OK im Log).
        A.log.warning("KI-Antwort (%s) am Token-Limit abgeschnitten (max_tokens, "
                    "%d Zeichen erhalten)", log_ctx, len(text))
    if not text:
        A.log.warning("KI-Antwort (%s) leer: stop_reason=%s", log_ctx, resp.stop_reason)
        return None, None, 'empty'
    u = resp.usage
    server_tool_use = getattr(u, 'server_tool_use', None)
    usage = {'input_tokens': u.input_tokens, 'output_tokens': u.output_tokens,
             'cache_creation_input_tokens': getattr(u, 'cache_creation_input_tokens', 0) or 0,
             'cache_read_input_tokens': getattr(u, 'cache_read_input_tokens', 0) or 0,
             'web_search_requests': getattr(server_tool_use, 'web_search_requests', 0) or 0}
    return text, usage, None


_GEMINI_REFUSAL_REASONS = {
    genai_types.FinishReason.SAFETY, genai_types.FinishReason.PROHIBITED_CONTENT,
    genai_types.FinishReason.BLOCKLIST, genai_types.FinishReason.RECITATION,
    genai_types.FinishReason.SPII, genai_types.FinishReason.IMAGE_SAFETY,
    genai_types.FinishReason.IMAGE_PROHIBITED_CONTENT,
}


def _gemini_sanitize_schema(schema):
    """Entfernt `additionalProperties`/`additional_properties` rekursiv aus einem
    JSON-Schema-Dict. Der Python-SDK-Typ `genai.types.Schema` akzeptiert dieses
    Feld zwar lokal (Pydantic-Alias), die echte Gemini-REST-API lehnt es aber mit
    400 INVALID_ARGUMENT ab ("Unknown name additional_properties") — in der
    Praxis per Live-Aufruf bestätigt, nicht nur Doku/SDK-Vermutung."""
    if isinstance(schema, dict):
        return {k: _gemini_sanitize_schema(v) for k, v in schema.items()
                if k not in ('additionalProperties', 'additional_properties')}
    if isinstance(schema, list):
        return [_gemini_sanitize_schema(v) for v in schema]
    return schema


_GEMINI_THINKING_TOKEN_RESERVE = 2048


def _ai_request_gemini(api_key: str, model: str, prompt: str, *, max_tokens: int,
                       log_ctx: str, use_web_search: bool = True,
                       output_schema: dict | None = None):
    """Einzel-Prompt-Kurzform von `_ai_request_gemini_messages` — siehe dort."""
    return _ai_request_gemini_messages(api_key, model, [{"role": "user", "content": prompt}],
                                      max_tokens=max_tokens, log_ctx=log_ctx,
                                      use_web_search=use_web_search, output_schema=output_schema)


def _ai_request_gemini_messages(api_key: str, model: str, messages: list[dict], *,
                                max_tokens: int, log_ctx: str, use_web_search: bool = True,
                                output_schema: dict | None = None):
    """Gemini-Variante von `_ai_request_anthropic_messages` — gleiche Rückgabe-
    Signatur (text, usage, error_code), siehe `A._ai_request_messages`. Gemini
    erwartet für den Assistenten-Turn intern die Rolle 'model' statt unserem
    provider-übergreifenden 'assistant' — die Umbenennung passiert hier, Aufrufer
    bleiben provider-agnostisch. `output_schema` wird vor der Übergabe als
    `response_schema` von `additionalProperties` bereinigt (siehe
    `_gemini_sanitize_schema`) — Gemini kennt dieses JSON-Schema-Feld nicht.
    Websuche über Google-Search-Grounding — kennt kein `max_uses`-Äquivalent,
    `ai_max_web_searches` wirkt daher nur bei Anthropic.

    `max_output_tokens` teilt sich bei Gemini das Budget mit den intern
    generierten „Thinking"-Tokens (anders als bei Anthropic, wo Thinking hier
    nicht genutzt wird) — bei knappen `max_tokens`-Werten (z. B. 300 für
    Auto-Tags, 500 für den Wochenüberblick) frisst das Thinking das komplette
    Budget auf, sodass die eigentliche Antwort leer oder mitten im Satz
    abgeschnitten zurückkommt, ohne dass ein Fehler auftritt (live beobachtet:
    Auto-Tags ohne Fehler aber ohne Tags, Wochenüberblick-Text bricht ab).
    Reserve draufschlagen, damit für die eigentliche Antwort immer genug
    Budget übrig bleibt.

    Gemini lehnt Tool-Use (Websuche) zusammen mit `response_mime_type: application/json`
    kategorisch ab ("Tool use with a response mime type ... is unsupported", live per
    400 INVALID_ARGUMENT bestätigt) — anders als Anthropic, das beides kombinieren kann.
    Bei gleichzeitiger Anfrage hat das Schema Vorrang (Aufrufer verlassen sich auf
    parsebares JSON), Websuche wird für diesen Aufruf stillschweigend übersprungen."""
    cfg_kwargs = {'max_output_tokens': max_tokens + _GEMINI_THINKING_TOKEN_RESERVE}
    if use_web_search and output_schema is not None:
        A.log.info("Gemini (%s): Websuche + Structured Output nicht kombinierbar — "
                 "Websuche für diesen Aufruf übersprungen", log_ctx)
        use_web_search = False
    if use_web_search:
        cfg_kwargs['tools'] = [genai_types.Tool(google_search=genai_types.GoogleSearch())]
    if output_schema is not None:
        cfg_kwargs['response_mime_type'] = 'application/json'
        cfg_kwargs['response_schema'] = _gemini_sanitize_schema(output_schema)
    contents = [genai_types.Content(role=('model' if m['role'] == 'assistant' else 'user'),
                                    parts=[genai_types.Part(text=m['content'])])
               for m in messages]
    try:
        # google-genai 3.x nutzt standardmäßig API v1; Preview-Modelle und
        # Google-Suche-Tool laufen sicher nur unter v1beta, daher fest dort bleiben.
        client = genai.Client(api_key=api_key,
                              http_options=genai_types.HttpOptions(api_version='v1beta'))
        resp = client.models.generate_content(
            model=model, contents=contents,
            config=genai_types.GenerateContentConfig(**cfg_kwargs),
        )
        candidates = resp.candidates or []
        if candidates and candidates[0].finish_reason in _GEMINI_REFUSAL_REASONS:
            return None, None, 'refused'
        text = (resp.text or '').strip()
        u = resp.usage_metadata
    except genai_errors.APIError as e:
        A.log.warning("KI-Anfrage fehlgeschlagen (%s): %s", log_ctx, e)
        return None, None, 'failed'
    except Exception as e:
        # Absichtlich breit: auch SDK-interne Fehler (z. B. im Automatic-Function-
        # Calling-Loop bei aktivierter Websuche, oder beim Antwort-Parsing) dürfen
        # nicht bis zu Flask unabgefangen durchschlagen — sonst kommt beim Aufrufer
        # eine HTML-Fehlerseite statt JSON an (Frontend meldet dann nur generisch
        # "fehlgeschlagen", live beobachtet: 200 OK von Google, danach Absturz).
        A.log.error("KI-Anfrage (%s) unerwartet fehlgeschlagen: %s: %s",
                 log_ctx, type(e).__name__, e)
        return None, None, 'failed'
    if not text:
        fr = candidates[0].finish_reason if candidates else None
        A.log.warning("KI-Antwort (%s) leer: finish_reason=%s", log_ctx, fr)
        return None, None, 'empty'
    web_searches = 0
    try:
        web_searches = len(candidates[0].grounding_metadata.web_search_queries or [])
    except (AttributeError, IndexError, TypeError):
        pass
    usage = {'input_tokens': (getattr(u, 'prompt_token_count', 0) or 0),
             'output_tokens': (getattr(u, 'candidates_token_count', 0) or 0),
             'cache_creation_input_tokens': 0,
             'cache_read_input_tokens': (getattr(u, 'cached_content_token_count', 0) or 0),
             'web_search_requests': web_searches}
    return text, usage, None


def _ai_call(api_key: str, model: str, prompt: str, *, max_tokens: int, log_ctx: str,
             use_web_search: bool = True):
    """Flask-Route-Wrapper um `A._ai_request`: gleiche Erfolgs-Rückgabe (text, usage,
    None), Fehler als (None, None, (jsonify(...), status)) — für Endpunkte, die
    innerhalb eines Request-Handlers laufen. Ruft bewusst direkt `A._ai_request`
    auf (nicht über `_ai_call_messages`) — Tests/Aufrufer patchen teils gezielt
    `_ai_request`, das muss auf diesem Pfad weiterhin greifen."""
    text, usage, code = A._ai_request(api_key, model, prompt, max_tokens=max_tokens,
                                    log_ctx=log_ctx, use_web_search=use_web_search)
    if code == 'failed':
        return None, None, (jsonify({'error': 'ai_failed'}), 502)
    if code == 'refused':
        return None, None, (jsonify({'error': 'ai_refused'}), 502)
    if code == 'empty':
        return None, None, (jsonify({'error': 'ai_empty'}), 502)
    return text, usage, None


def _ai_call_messages(api_key: str, model: str, messages: list[dict], *, max_tokens: int,
                      log_ctx: str, use_web_search: bool = True):
    """Wie `_ai_call`, aber mit vollständiger Konversation statt nur einem Prompt
    — für `/api/ai/history/<id>/followup`."""
    text, usage, code = A._ai_request_messages(api_key, model, messages, max_tokens=max_tokens,
                                             log_ctx=log_ctx, use_web_search=use_web_search)
    if code == 'failed':
        return None, None, (jsonify({'error': 'ai_failed'}), 502)
    if code == 'refused':
        return None, None, (jsonify({'error': 'ai_refused'}), 502)
    if code == 'empty':
        return None, None, (jsonify({'error': 'ai_empty'}), 502)
    return text, usage, None

