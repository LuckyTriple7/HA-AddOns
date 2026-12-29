#!/usr/bin/env python3
"""TUIWatch — Reisepreis-Tracker als Home-Assistant-Add-on.

Verfolgt den Preis konkreter TUI-Angebots-URLs über die Zeit: rendert die Seite
periodisch mit Headless-Chromium (siehe scraper.py), speichert jeden Messpunkt in
SQLite und zeigt Verlauf + Hoch/Runter-Anzeige in einer Weboberfläche.
"""
import csv
import hashlib
import html as htmllib
import io
import gc
import ipaddress
import json
import logging
import os
import re
import secrets
import signal
import smtplib
import sqlite3
import threading
import time
import zipfile
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import make_msgid, formatdate
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

import anthropic
import requests as http
import urllib3.util.connection

import atomic_io
import settings as settings_store
import twofa
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from flask import (Flask, Response, jsonify, make_response, redirect, render_template,
                   request, send_file, url_for)
from waitress import serve
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.utils import safe_join

from scraper import (HOTEL_CHAINS, _giata_from_url, _valid_img_url, api_healthcheck,
                     build_destination_index,
                     duration_from_url, fetch_airlines, fetch_airports,
                     fetch_calendar, fetch_destinations, fetch_giata_image_urls,
                     fetch_hotel_image,
                     fetch_price, fetch_rooms, fetch_search, fetch_search_params,
                     hotel_from_url, is_single_room, region_giata_from_breadcrumb,
                     room_code_from_url, transfer_included_from_url, travellers_from_url,
                     with_duration, with_room_code, with_transfer_included, with_travellers,
                     without_room_code)
import scraper
import check24_client
import trippilot_questions
from aktionscodes import fetch_aktionscodes
import nextcloud
from nextcloud import fetch_contacts
from packliste import PACKING_TEMPLATE, default_packing_rows
from tripparser import (_clean_text, _fmt_eur, _parse_eur, apply_derived_fields,
                        check_fields, extract_pdf_text, parse_tui_pdf, parse_tui_text)

logging.basicConfig(format='[%(levelname)s] [%(asctime)s] %(message)s',
                    level=logging.INFO, datefmt='%Y-%m-%d %H:%M:%S', force=True)
log = logging.getLogger(__name__)
logging.getLogger('werkzeug').setLevel(logging.ERROR)

# ── In-App Log-Buffer (für Konsole im UI) ──────────────────────────────────────
# 2000 statt der ursprünglichen 200 Zeilen: ein einziger Barometer-Lauf schreibt bei
# vielen gespeicherten Suchen schon über hundert Zeilen (je Ergebnisseite eine), ein
# Poll-Zyklus über alle Angebote ebenfalls. Mit 200 war der interessante Teil raus,
# bevor man nachsehen konnte. ~150 Bytes je Zeile → gut 300 KB, das ist vertretbar.
_log_buffer: deque = deque(maxlen=2000)
# Warnungen/Fehler separat (fürs ⚠-Panel im UI): der INFO-lastige Hauptpuffer
# rotiert sie sonst schnell raus — stille Fehlpfade waren live mehrfach nur mit
# Log-Wühlen diagnostizierbar.
_warn_buffer: deque = deque(maxlen=500)


class _BufferHandler(logging.Handler):
    _fmt = logging.Formatter('[%(levelname)s] [%(asctime)s] %(message)s',
                             datefmt='%Y-%m-%d %H:%M:%S')

    def emit(self, record):
        try:
            entry = {'ts': int(record.created * 1000),
                     'level': record.levelname,
                     'msg': self._fmt.format(record)}
            _log_buffer.append(entry)
            if record.levelno >= logging.WARNING:
                _warn_buffer.append(entry)
        except Exception:
            pass


logging.getLogger().addHandler(_BufferHandler())

APP_VERSION = "0.150.0.1"  # muss mit config.yaml/version bei jedem Bump mitgezogen werden

# ── Pfade / Flask ──────────────────────────────────────────────────────────────
_BASE = os.environ.get('TUIWATCH_BASE', '/app')
_DATA = os.environ.get('TUIWATCH_DATA', '/data')
CONFIG_PATH = _DATA + '/options.json'   # Home Assistant: Login-Notzugang
# Alles Weitere pflegt der Nutzer selbst (settings.json + settings.key)
settings_store.init(_DATA)
twofa.init(_DATA)
SETTINGS_PATH = settings_store.path()
SESSIONS_PATH = _DATA + '/sessions.json'
DB_PATH = _DATA + '/tuiwatch.db'
TRIPS_DIR = _DATA + '/trips'   # dauerhaft gespeicherte Reise-PDFs

POLL_INTERVAL_DEFAULT = 21600  # 6h — Reisepreise ändern sich langsam
MIN_POLL_INTERVAL = 600        # nie öfter als alle 10 min (Bot-Schutz/Fairness)
HISTORY_ONLY_HOUR = 9   # fixer Tages-Slot für Preisverlauf-Angebote (lokale Zeit)
HISTORY_ONLY_SPREAD_MIN = 60  # Streuung in Minuten ab HISTORY_ONLY_HOUR (kein Burst um Punkt 9)
POLL_GAP_DEFAULT = 10   # s Pause zwischen zwei Angebots-Checks im Poller (Bot-Schutz/Fairness)
POLL_GAP_JITTER = 5     # + 0..5 s Zufall, damit die Abrufe kein exaktes Taktmuster ergeben
MAX_PDF_BYTES = 16 * 1024 * 1024  # 16 MB Upload-Limit für Reise-PDFs

# „Für andere"-Listen: frei benannte Sammlungen für Angebote, die nicht für den
# Nutzer selbst sind. Der Name steht direkt am Angebot (offers.foreign_list) —
# dadurch wandert er ohne Zusatztabelle durch Backup/Restore. Eine Liste ohne
# Angebote existiert folglich nicht.
FOREIGN_LIST_DEFAULT = 'Für andere'  # Name für Bestand aus der Ein-Listen-Zeit
FOREIGN_LIST_MAXLEN = 40
# Symbol der Liste, ebenfalls am Angebot (offers.foreign_icon). Leer = 👥.
# Ein Emoji kann aus mehreren Codepoints bestehen (Familie, Hautton, Flagge),
# deshalb 12 Zeichen statt 1 — es wird nur angezeigt, nie ausgewertet.
FOREIGN_ICON_DEFAULT = '👥'
FOREIGN_ICON_MAXLEN = 12

app = Flask(__name__, template_folder=_BASE + '/templates',
            static_folder=_BASE + '/static')
app.config['MAX_CONTENT_LENGTH'] = MAX_PDF_BYTES


def _ingress_override() -> str:
    """TUIWATCH_TRUST_INGRESS als 'on', 'off' oder '' (nicht gesetzt)."""
    value = os.environ.get('TUIWATCH_TRUST_INGRESS', '').strip().lower()
    if value in ('1', 'true', 'yes', 'on'):
        return 'on'
    if value in ('0', 'false', 'no', 'off'):
        return 'off'
    return ''


def _trust_ingress_header() -> bool:
    """Darf `X-Ingress-Path` überhaupt geglaubt werden?

    Der Header kommt vom Client und ist damit fälschbar; `_auth_ok` behandelt
    einen daraus gesetzten SCRIPT_NAME als "vom Ingress bereits
    authentifiziert". Ohne Supervisor (eigener Docker-Host) gilt er gar nicht.
    Im Add-on gilt er nur, wenn die Verbindung vom Supervisor selbst kommt
    (SUPERVISOR_IP, geprüft in `_IngressMiddleware`) -- Port 17794 liegt auch
    im LAN, und bis 0.121.9 genügte dort ein `curl -H "X-Ingress-Path: /x"`.

    TUIWATCH_TRUST_INGRESS=1 glaubt den Header von jedem Absender (eigener
    Reverse-Proxy, der ihn selbst setzt und den Zugang davor absichert),
    TUIWATCH_TRUST_INGRESS=0 schaltet ihn auch im Add-on ab.
    """
    override = _ingress_override()
    if override:
        return override == 'on'
    return bool(os.environ.get('SUPERVISOR_TOKEN', ''))


TRUST_INGRESS = _trust_ingress_header()
# Absender echter Ingress-Anfragen im Add-on: nur der Supervisor.
SUPERVISOR_IP = '172.30.32.2'
INGRESS_ANY_PEER = _ingress_override() == 'on'


class _IngressMiddleware:
    """Setzt SCRIPT_NAME aus dem HA-Supervisor-Header, damit url_for() hinter
    dem Ingress-Proxy korrekte URLs erzeugt."""

    def __init__(self, wsgi_app):
        self._app = wsgi_app

    def __call__(self, environ, start_response):
        prefix = environ.pop('HTTP_X_INGRESS_PATH', '').rstrip('/')
        # Vor ProxyFix: REMOTE_ADDR ist hier noch der echte Absender.
        if not TRUST_INGRESS or not (
                INGRESS_ANY_PEER or environ.get('REMOTE_ADDR') == SUPERVISOR_IP):
            prefix = ''
        if prefix:
            environ['SCRIPT_NAME'] = prefix
            path = environ.get('PATH_INFO', '')
            if path.startswith(prefix):
                environ['PATH_INFO'] = path[len(prefix):] or '/'
        return self._app(environ, start_response)


# Nur das Protokoll übernehmen (für das Secure-Flag der Cookies). x_for bleibt
# aus: remote_addr ist der echte Absender, get_client_ip wertet Forwarding-Header
# selbst und nur von eigenen Proxys aus. x_host/x_prefix aus, weil beides
# Client-Header wären, die URL-Aufbau und Pfadpräfix verändern könnten.
app.wsgi_app = _IngressMiddleware(ProxyFix(app.wsgi_app, x_for=0, x_proto=1,
                                           x_host=0, x_prefix=0))

# ── State ──────────────────────────────────────────────────────────────────────
sessions: dict[str, float] = {}
_scrape_lock = threading.Lock()      # nur ein Chromium gleichzeitig
_checking: set[int] = set()          # offer_ids, die gerade geprüft werden
_checking_lock = threading.Lock()
_busy: dict[str, int] = {}           # laufende Hintergrund-Aufgaben: Label → Zähler
_busy_lock = threading.Lock()
_compare_state: dict[int, dict] = {}  # offer_id → transienter Status {running|error}
_compare_lock = threading.Lock()
_calendar_state: dict[int, dict] = {}  # offer_id → transienter Status {running|error}
_calendar_lock = threading.Lock()
_nights_state: dict[int, dict] = {}    # offer_id → transienter Status {running|error}
_nights_lock = threading.Lock()
_check24_state: dict[int, dict] = {}   # offer_id → transienter Status {running|error}
_check24_lock = threading.Lock()       # schützt _check24_state
_check24_scrape_lock = threading.Lock()  # serialisiert Check24-Abrufe (eigenes Chromium je Aufruf)
_aktion_state: dict = {}               # transienter Status des Aktionscode-Abrufs {running|error|ts}
_aktion_lock = threading.Lock()
_cheaper_notified: dict[int, str] = {}  # Dedup für Günstigerer-Termin-Alarm
_fail_notified: set[int] = set()        # offer_ids mit aktivem Ausverkauft-/Fehler-Alarm
_vac_notified: set[int] = set()         # offer_ids mit aktivem Nicht-bestätigt-Alarm (vacancy-check)
ERROR_ALARM_STREAK = 3                   # ab so vielen Fehlversuchen in Folge melden
_health_state: dict = {}                 # letzter API-Selbsttest {ok, ts, checks, running}
_health_lock = threading.Lock()
_health_done = threading.Event()         # signalisiert das Ende eines laufenden Selbsttests
_tui_call_lock = threading.Lock()        # schützt den TUI-API-Zähler (meta-Key 'tui_call_count')
_ai_summary_cache: dict = {}              # giata/Name → {summary, ts} — spart wiederholte API-Calls
_AI_SUMMARY_TTL = 24 * 3600
_booking_score_cache: dict = {}           # offer_id → {result, usage, ts}
_ai_cache_lock = threading.Lock()         # schützt _ai_summary_cache/_booking_score_cache — ohne Lock
                                           # können zwei parallele Requests (threaded=True) fürs gleiche
                                           # Angebot je einen bezahlten KI-Call auslösen statt Cache-Hit
_region_outlook_cache: dict = {}          # region → {result, usage, ts}
_calendar_outlook_cache: dict = {}        # offer_id → {summary, usage, ts}
_BOOKING_SCORE_TTL = 6 * 3600             # kürzer als Hotel-Fazit: Preisdaten ändern sich häufiger
_CALENDAR_FRESH_SECONDS = 7 * 86400       # Preiskalender für den Buchungsscore ab diesem Alter neu abrufen
_AI_MODELS = ('claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-1')
_GEMINI_MODELS = ('gemini-3.1-pro', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash')
# Aus der Auswahl genommene Modelle → Nachfolger. Greift für die gespeicherte
# Einstellung und für KI-Verlaufseinträge (Wiederholen/Folgefrage), die noch den
# alten Namen tragen — ohne die Umleitung fiele ein altes Gemini-Modell aus
# _GEMINI_MODELS heraus und landete im Dispatcher beim Claude-Zweig.
# gemini-2.5-flash gibt Google nur noch Bestandsnutzern frei, 3.5-flash ist teurer
# als 3.8-flash; claude-fable-5 hat claude-fable-5-1 als Nachfolger (gleicher Preis).
# Opus und Sonnet laufen auf 5.6 (gleiche Preise wie 5.5), Haiku auf 5.5 (deutlich
# günstiger als 4.5).
_MODEL_SUCCESSOR = {
    'claude-fable-5': 'claude-fable-5-1',
    'claude-opus-5': 'claude-opus-5-6',
    'claude-opus-5-5': 'claude-opus-5-6',
    'claude-sonnet-5': 'claude-sonnet-5-6',
    'claude-sonnet-5-5': 'claude-sonnet-5-6',
    'claude-haiku-4-5': 'claude-haiku-5-5',
    'gemini-3.5-flash': 'gemini-3.8-flash',
    'gemini-2.5-flash': 'gemini-3.8-flash',
}
# Perplexity-Auswahl = die Presets der Agent API, nicht mehr die Sonar-Modelle.
# Von denen existiert dort nur noch `perplexity/sonar`; sonar-pro,
# sonar-reasoning-pro und sonar-deep-research lehnt die API mit
# „model ... is not supported" ab. Perplexity benennt die Presets selbst als
# Nachfolge (siehe _PERPLEXITY_PRESET_FOR_SONAR) und weist für sie in eigenen
# Benchmarks bessere Ergebnisse aus, für die Deep-Research-Stufe zudem
# niedrigere Kosten je Anfrage.
# Das `pplx-`-Präfix ist unsere Kennung, gesendet wird nur der Teil dahinter:
# ohne Präfix stünde in Nutzungsstatistik und KI-Verlauf ein nichtssagendes
# „low"/„high" in der Modellspalte, und `_provider_for_model` müsste solche
# Allerweltsnamen sicher einem Anbieter zuordnen.
_PERPLEXITY_MODELS = ('pplx-fast', 'pplx-low', 'pplx-medium', 'pplx-high', 'pplx-xhigh')

# Umzug bestehender Konfigurationen: die Zuordnung stammt aus Perplexitys
# Migrations-Tabelle (Sonar Chat Completions -> Agent API preset), damit eine
# eingestellte Gründlichkeit erhalten bleibt statt auf den Standard zu fallen.
_PERPLEXITY_PRESET_FOR_SONAR = {
    'sonar': 'pplx-fast',
    'sonar-pro': 'pplx-low',
    'sonar-reasoning-pro': 'pplx-medium',
    'sonar-deep-research': 'pplx-high',
}
_api_down_notified = False                # ob aktuell ein API-Ausfall gemeldet ist

# einfache Login-Drossel
_failed_attempts: dict[str, list[float]] = defaultdict(list)
_blocked_ips: dict[str, float] = {}
RATE_LIMIT_MAX, RATE_LIMIT_WINDOW, RATE_LIMIT_BLOCK = 5, 600, 900

# Cooldowns für scraping-lastige Routen (check-now/search/searches-check) — schützt
# TUIs Server vor wiederholtem Klicken/Skript-Aufrufen, die die eigene IP dort blocken
# könnten. Kein Fehlversuchs-Zähler wie oben, nur ein simpler Zeitstempel pro Key.
_route_cooldowns: dict[str, float] = {}


@contextmanager
def busy(label: str):
    """Markiert eine laufende Hintergrund-Aufgabe. Das UI färbt das Logo, solange
    mindestens ein Label offen ist (siehe `busy_labels`, /api/offers). Zähler statt
    Set, weil dieselbe Aufgabe doppelt laufen kann — etwa ein Preis-Check aus dem
    Poller und gleichzeitig einer aus der Oberfläche."""
    with _busy_lock:
        _busy[label] = _busy.get(label, 0) + 1
    try:
        yield
    finally:
        with _busy_lock:
            if _busy.get(label, 0) > 1:
                _busy[label] -= 1
            else:
                _busy.pop(label, None)


def busy_labels() -> list[str]:
    """Klartext-Labels der gerade laufenden Hintergrund-Aufgaben (für den Tooltip).

    Einzelne Preis-Checks kommen aus `_checking` statt aus einem eigenen `busy`-Label
    in check_offer: so sind alle Aufrufwege (Poller, „Jetzt prüfen", „Alle prüfen",
    Erstabfrage nach dem Tracken) ohne Zusatzcode abgedeckt. Läuft gerade der
    Poller-Block, hat der bereits sein eigenes „Preis-Checks (n)"-Label — dann wird
    nichts doppelt gemeldet."""
    with _busy_lock:
        labels = set(_busy)
    with _checking_lock:
        n = len(_checking)
    if n and not any(x.startswith('Preis-Check') for x in labels):
        labels.add('Preis-Check' if n == 1 else f'Preis-Checks ({n})')
    return sorted(labels)


def _cooldown_remaining(key: str, seconds: int) -> int:
    """0 und setzt den Zeitstempel, wenn `key` zuletzt vor mehr als `seconds` ausgelöst
    wurde — sonst verbleibende Sekunden (>0), ohne den Zeitstempel zu berühren."""
    now = time.time()
    remaining = seconds - (now - _route_cooldowns.get(key, 0))
    if remaining > 0:
        return int(remaining) + 1
    _route_cooldowns[key] = now
    return 0


def _cooldown_peek(key: str, seconds: int) -> int:
    """Wie `_cooldown_remaining`, aber rein lesend — setzt/verändert den Zeitstempel
    nicht. Für den HA-Sensor, der den Cooldown nur anzeigen, nicht auslösen soll."""
    remaining = seconds - (time.time() - _route_cooldowns.get(key, 0))
    return int(remaining) + 1 if remaining > 0 else 0


def _push_cooldown_sensor() -> None:
    """Meldet HA einen Binär-Sensor: 'on', solange der globale 'Jetzt prüfen'-Cooldown
    (60s, `/api/check-now`) aktiv ist. Läuft per Timer, damit der Sensor auch beim
    Ablauf des Cooldowns von selbst auf 'off' geht, nicht erst beim nächsten Klick."""
    if not _ha_enabled():
        return
    remaining = _cooldown_peek('check_now', 60)
    attrs = {'friendly_name': 'TUIWatch Cooldown aktiv', 'icon': 'mdi:timer-sand',
             'retry_after': remaining}
    try:
        _ha_post('states/binary_sensor.tuiwatch_cooldown_active',
                 {'state': 'on' if remaining else 'off', 'attributes': attrs})
    except Exception as e:
        log.warning("HA-Cooldown-Sensor aktualisieren fehlgeschlagen: %s", e)


# ── Config & Sessions ──────────────────────────────────────────────────────────

_merged_cache: dict | None = None
_merged_stamp: tuple | None = None


def load_options() -> dict:
    """Rohe Add-on-Optionen (Home Assistant schreibt sie, Standalone mountet sie)."""
    try:
        with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {}   # normal vor dem ersten Schreiben durch den HA-Supervisor
    except Exception as e:
        log.warning("options.json nicht lesbar (%s): %s", CONFIG_PATH, e)
        return {}


def load_config() -> dict:
    """Wirksame Einstellungen: Standardwerte < options.json < settings.json.

    options.json liefert nur noch den Login-Notzugang (username/password/
    session_hours) und – solange nicht migriert – die alten Werte. Alles, was
    in der Oberfläche gepflegt wird, steht in settings.json und gewinnt.

    Wird sehr oft aufgerufen (jede Route, jeder Worker), deshalb ein Cache über
    die Änderungszeit beider Dateien statt eines Lesevorgangs je Aufruf.
    """
    global _merged_cache, _merged_stamp
    try:
        o_mtime = os.path.getmtime(CONFIG_PATH)
    except OSError:
        o_mtime = -1.0
    try:
        s_mtime = os.path.getmtime(SETTINGS_PATH)
    except OSError:
        s_mtime = -1.0
    stamp = (o_mtime, s_mtime)
    if _merged_cache is None or stamp != _merged_stamp:
        merged = {k: spec[1] for k, spec in settings_store.FIELDS.items()}
        merged.update(load_options())
        merged.update(settings_store.load())
        _merged_cache, _merged_stamp = merged, stamp
    return _merged_cache


def _settings_changed() -> None:
    """Zusammengeführte Sicht verwerfen — nach Speichern oder Restore."""
    global _merged_cache, _merged_stamp
    _merged_cache, _merged_stamp = None, None
    _apply_ipv4_pref()
    _apply_thp_pref()


_PR_SET_THP_DISABLE = 41
_PR_GET_THP_DISABLE = 42


def _prctl(*args) -> int | None:
    try:
        import ctypes
        return ctypes.CDLL('libc.so.6', use_errno=True).prctl(*args, 0, 0, 0)
    except (OSError, AttributeError):
        return None


def _apply_thp_pref() -> None:
    """Einstellung `memory_thp_disable`: große 2-MB-Speicherseiten (Transparent
    Huge Pages) für diesen Prozess abschalten.

    Gemessen (Speicher-Tab, 0.115.0): Python belegte 134 MB, der Container stand bei
    730 MB, davon 372 MB in großen Seiten. Der Aufräumer gibt alle 5 Minuten freie
    4-KB-Stücke zurück — liegt so ein Stück in einer 2-MB-Seite, bleibt die Seite
    trotzdem ganz angerechnet, bis der Kernel sie irgendwann zerlegt (in der Anzeige
    die Lücke zwischen `active_anon` und `anon`, „nicht zugeordnet"). Dazu fasst
    khugepaged im Hintergrund kleine Seiten wieder zu großen zusammen. Ergebnis: die
    Anzeige wächst stetig, obwohl Python nicht mehr braucht.

    Gilt nur für TUIWatch (und von ihm gestartete Prozesse), wirkt ohne Neustart für
    alles, was ab jetzt angelegt wird; schon vorhandene große Seiten verschwinden
    erst nach und nach — sauber ab dem nächsten Start."""
    want_off = bool(load_config().get('memory_thp_disable', True))
    if _prctl(_PR_GET_THP_DISABLE, 0) == (1 if want_off else 0):
        return
    if _prctl(_PR_SET_THP_DISABLE, 1 if want_off else 0) == 0:
        log.info("Große Speicherseiten (THP) für TUIWatch %s", "abgeschaltet" if want_off else "erlaubt")


def _thp_disabled() -> bool | None:
    r = _prctl(_PR_GET_THP_DISABLE, 0)
    return None if r is None or r < 0 else bool(r)


# Ausgangslage merken: `force_ipv4` aus soll den vom System erkannten Wert
# wiederherstellen, nicht blind True setzen (in einem Container ohne IPv6-Stack
# steht hier bereits False).
_HAS_IPV6_DEFAULT = urllib3.util.connection.HAS_IPV6


def _apply_ipv4_pref() -> None:
    """Einstellung `force_ipv4` auf die HTTP-Schicht anwenden.

    Hat ein Server einen AAAA-Eintrag, der ins Leere zeigt (falsch gepflegter DNS
    oder kein IPv6-Routing), probiert requests zuerst IPv6 und läuft in den vollen
    Zeitüberschreitungs-Fehler, obwohl IPv4 sofort antworten würde — im Log sichtbar
    als `ConnectTimeout ... (connect timeout=20)` bei einem Server, der im Browser
    normal erreichbar ist. urllib3 wählt die Adressfamilie über `HAS_IPV6`; steht das
    auf False, fragt getaddrinfo nur noch A-Einträge ab. Gilt prozessweit für alle
    ausgehenden Aufrufe (TUI-API, Nextcloud, KI, Telegram) und wirkt ohne Neustart,
    da diese Funktion nach jedem Speichern läuft.
    """
    want_v4_only = bool(load_config().get('force_ipv4', False))
    urllib3.util.connection.HAS_IPV6 = False if want_v4_only else _HAS_IPV6_DEFAULT


def _verbose() -> bool:
    return bool(load_config().get('verbose_log', False))


# scraper.py kennt die Einstellungen nicht (es laeuft auch als eigenes Skript und in
# den Parsing-Tests). Statt den Wert einmal hineinzureichen, haengt hier eine
# Funktion — so wirkt ein Umschalten in der Oberflaeche sofort, ohne Neustart.
scraper.browser_fallback_enabled = lambda: bool(
    load_config().get('browser_fallback', True))


def save_sessions() -> None:
    try:
        now = time.time()
        # atomar: ein harter Stop (SIGTERM -> os._exit) mitten im Schreiben
        # liesse sonst eine abgeschnittene Datei zurueck -> alle Logins weg
        atomic_io.write_json(SESSIONS_PATH,
                             {k: v for k, v in sessions.items() if v > now})
    except Exception as e:
        log.warning("Sessions konnten nicht gespeichert werden: %s", e)


def load_sessions() -> None:
    global sessions
    try:
        with open(SESSIONS_PATH) as f:
            data = json.load(f)
        now = time.time()
        sessions = {k: v for k, v in data.items() if v > now}
    except FileNotFoundError:
        pass
    except Exception as e:
        log.warning("Sessions konnten nicht geladen werden: %s", e)


def create_session(hours: int) -> str:
    token = secrets.token_hex(32)
    sessions[token] = time.time() + hours * 3600
    save_sessions()
    return token


def is_valid_session(token: str | None) -> bool:
    if not token or token not in sessions:
        return False
    if time.time() > sessions[token]:
        del sessions[token]
        return False
    return True


def touch_session(token: str, hours: int) -> None:
    """Verlängert eine aktive Session bei Nutzung (sliding expiry) — sonst läuft
    sie exakt session_hours nach dem Login ab, auch bei durchgehender Nutzung
    (Ursache für unerwartete Logouts trotz aktivem Tab). Schreibt die
    Sessions-Datei nur, wenn seit der letzten Verlängerung schon >1h vergangen
    ist (spart Disk-I/O bei jedem Request)."""
    if token not in sessions:
        return
    new_exp = time.time() + hours * 3600
    if new_exp - sessions[token] > 3600:
        sessions[token] = new_exp
        save_sessions()


def _is_valid_ip(value: str) -> bool:
    """Syntaktisch gültige IP-Adresse? Header-Inhalte sind Fremdeingaben — nur
    geprüfte Literale dürfen weiter (in Log, Datenbank, Anzeige)."""
    try:
        ipaddress.ip_address(value)
        return True
    except ValueError:
        return False


def _is_internal_ip(value: str) -> bool:
    """Private/lokale Adresse? (Docker-Bridge 172.30.32.1, 192.168.…, ::1 …)"""
    try:
        addr = ipaddress.ip_address(value)
    except ValueError:
        return True   # kein gültiges Literal → als unbrauchbar behandeln
    return (addr.is_private or addr.is_loopback or addr.is_link_local
            or addr.is_reserved or addr.is_unspecified)


def log_safe(value, limit: int = 120) -> str:
    """Fremdeingabe fürs Log entschärfen: keine Zeilenumbrüche/Steuerzeichen
    (sonst lassen sich zusätzliche Log-Zeilen unterschieben), gekappte Länge."""
    text = re.sub(r'[\x00-\x1f\x7f]', ' ', str(value))
    return text[:limit] + ('…' if len(text) > limit else '')


def _trusted_proxy_nets() -> list:
    """Netze der eigenen Reverse-Proxys aus der Einstellung `trusted_proxies`."""
    nets = []
    for part in re.split(r'[,\s]+', str(load_config().get('trusted_proxies') or '')):
        if part:
            try:
                nets.append(ipaddress.ip_network(part, strict=False))
            except ValueError:
                continue
    return nets


def _in_nets(value: str, nets: list) -> bool:
    try:
        addr = ipaddress.ip_address(value)
    except ValueError:
        return False
    return any(addr in n for n in nets)


# waitress entfernt X-Forwarded-For/-Proto von sich aus, solange kein eigenes
# `trusted_proxy` gesetzt ist (gemessen) — dann kam die Kette nie an, und das
# Secure-Flag hinter einem Proxy griff nie. `trusted_proxy` selbst wäre keine
# Lösung: waitress schriebe dann REMOTE_ADDR um und bräuchte die genaue Zahl der
# Proxy-Ebenen. Deshalb Header durchreichen und in get_client_ip entscheiden.
_WAITRESS_PROXY_KW = {'clear_untrusted_proxy_headers': False}


def _peer_addr(req) -> str:
    """Absender der TCP-Verbindung — nie aus einem Header."""
    return req.remote_addr or 'unknown'


def get_client_ip(req) -> str:
    """Beste bekannte Client-Adresse — für Login-Sperre, Share-Kommentare, Log.

    Forwarding-Header (X-Forwarded-For, X-Real-IP) kann jeder mitschicken. Sie
    zählen deshalb nur, wenn die Verbindung von einem eigenen Reverse-Proxy
    kommt (Einstellung `trusted_proxies`). Dann wird die X-Forwarded-For-Kette
    von rechts gelesen — dort hängt jeder Proxy den Absender an, links kann der
    Client beliebiges vorgeben — und der erste Eintrag, der kein eigener Proxy
    ist, ist der Client. Hinter Cloudflare dessen Netze mit eintragen.
    Ohne Eintrag gilt immer der direkte Absender: mit wechselnden gefälschten
    Headern landete sonst jeder Loginversuch in einer neuen Sperr-Schublade.
    Zurück kommt nur ein geprüftes IP-Literal oder `remote_addr`.
    """
    peer = _peer_addr(req)
    nets = _trusted_proxy_nets()
    if not nets or not _in_nets(peer, nets):
        return peer
    chain = [p.strip() for p in (req.headers.get('X-Forwarded-For') or '').split(',')]
    chain = [p for p in chain if p and _is_valid_ip(p)]
    # X-Real-IP setzt der letzte Proxy auf seinen Absender — gehört ans Ende der Kette
    real = (req.headers.get('X-Real-IP') or '').strip()
    if real and _is_valid_ip(real) and (not chain or chain[-1] != real):
        chain.append(real)
    for val in reversed(chain):
        if not _in_nets(val, nets):
            return val
    # Ganzer Weg aus eigenen Proxys (z. B. Cloudflare-Netze eingetragen): dann
    # darf der Kopf des vordersten Proxys gelten.
    cf = (req.headers.get('CF-Connecting-IP') or '').strip()
    if cf and _is_valid_ip(cf):
        return cf
    return peer


def is_rate_limited(ip: str) -> bool:
    now = time.time()
    if ip in _blocked_ips:
        if now < _blocked_ips[ip]:
            return True
        del _blocked_ips[ip]
    _failed_attempts[ip] = [t for t in _failed_attempts[ip] if now - t < RATE_LIMIT_WINDOW]
    return False


def record_failed_attempt(ip: str) -> None:
    now = time.time()
    _failed_attempts[ip] = [t for t in _failed_attempts[ip] if now - t < RATE_LIMIT_WINDOW]
    _failed_attempts[ip].append(now)
    if len(_failed_attempts[ip]) >= RATE_LIMIT_MAX:
        _blocked_ips[ip] = now + RATE_LIMIT_BLOCK
        log.warning("IP '%s' für %d min gesperrt (zu viele Fehlversuche)", ip, RATE_LIMIT_BLOCK // 60)


def clear_failed_attempts(ip: str) -> None:
    _failed_attempts.pop(ip, None)
    _blocked_ips.pop(ip, None)


def _json_loads_safe(text, default):
    """json.loads mit Fallback statt Crash — für Felder, die die App selbst per
    json.dumps geschrieben hat (also normalerweise valide sind), aber theoretisch
    durch DB-Korruption/manuelle Eingriffe kaputt sein könnten. Loggt eine Warnung,
    damit sowas nicht stillschweigend untergeht."""
    try:
        return json.loads(text)
    except (ValueError, TypeError) as e:
        log.warning("Kaputtes JSON in DB-Feld ignoriert: %s", e)
        return default


def normalize_foreign_list(raw) -> str:
    """Listenname für „Für andere": eine Zeile, getrimmt, gekappt.

    Leerstring bedeutet „steht in keiner Liste" (Angebot ist für den Nutzer
    selbst) — der Name ist zugleich die Identität der Liste.
    """
    name = re.sub(r'\s+', ' ', str(raw or '')).strip()
    return name[:FOREIGN_LIST_MAXLEN]


def normalize_foreign_icon(raw) -> str:
    """Symbol einer „Für andere"-Liste. Leerstring = Standardsymbol 👥."""
    return re.sub(r'\s+', '', str(raw or ''))[:FOREIGN_ICON_MAXLEN]


# ── Datenbank ──────────────────────────────────────────────────────────────────

def db(path: str | None = None) -> sqlite3.Connection:
    con = sqlite3.connect(path or DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    # SQLite erzwingt FOREIGN KEY nur, wenn das Pragma je Verbindung gesetzt ist —
    # ohne das waren die ON-DELETE-CASCADE-Regeln der Kindtabellen (price_history,
    # offer_events, calendar_history …) reine Dokumentation. Muss vor der ersten
    # Anweisung kommen: innerhalb einer Transaktion ist das Pragma wirkungslos.
    # Die Löschpfade räumen ihre Kindzeilen weiterhin selbst auf; der Cascade ist
    # das Netz für Pfade, die eine Tabelle vergessen, und gegen Waisen bei einem
    # abgebrochenen Löschvorgang.
    con.execute('PRAGMA foreign_keys=ON')
    # WAL (einmalig in init_db dauerhaft in der Datei gesetzt) trennt Leser und
    # Schreiber; synchronous ist dagegen eine Verbindungs-Eigenschaft und muss hier
    # stehen. NORMAL ist unter WAL der empfohlene Wert: gegen einen Absturz der
    # Anwendung weiterhin sicher, nur ein Stromausfall im falschen Moment kann die
    # letzten Transaktionen kosten — dafuer entfaellt ein fsync pro Commit, was bei
    # den Schreib-Schueben eines Scraper-Laufs deutlich spuerbar ist.
    con.execute('PRAGMA synchronous=NORMAL')
    return con


def init_db(path: str | None = None) -> None:
    """Schema anlegen bzw. migrieren. `path`: andere Datei als die laufende Datenbank
    (der Restore bringt ein Backup so auf den heutigen Stand, bevor er es einspielt)."""
    backfill_last_move = False
    with db(path) as con:
        # Ohne WAL laeuft SQLite im Rollback-Journal: jeder Schreibvorgang sperrt die
        # ganze Datei, ein Scraper-Lauf blockiert also die Weboberflaeche ("database is
        # locked", sobald die 15 s Timeout aus db() nicht reichen). WAL laesst Leser
        # waehrend eines Schreibvorgangs weiterlesen. Der Modus steht im Datei-Header,
        # gilt also fuer alle spaeteren Verbindungen; das Setzen hier ist idempotent.
        # Faellt die Datenbank je auf ein Netzlaufwerk (Locking ueber SMB/NFS kann kein
        # gemeinsames Shared Memory), scheitert der Wechsel — dann bleibt es beim
        # bisherigen Journal, statt den Start zu verhindern.
        try:
            mode = con.execute('PRAGMA journal_mode=WAL').fetchone()[0]
            if str(mode).lower() != 'wal':
                log.warning("SQLite-WAL nicht aktiv (Journal-Modus: %s)", mode)
        except sqlite3.Error as e:
            log.warning("SQLite-WAL konnte nicht gesetzt werden: %s", type(e).__name__)
        con.execute('''CREATE TABLE IF NOT EXISTS offers (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            url         TEXT UNIQUE NOT NULL,
            label       TEXT DEFAULT '',
            hotel       TEXT DEFAULT '',
            details     TEXT DEFAULT '',
            room        TEXT DEFAULT '',
            dep_airport TEXT DEFAULT '',
            flight_out  TEXT DEFAULT '',
            flight_ret  TEXT DEFAULT '',
            location    TEXT DEFAULT '',
            city        TEXT DEFAULT '',
            region      TEXT DEFAULT '',
            country     TEXT DEFAULT '',
            pdf_url     TEXT DEFAULT '',
            cancellation TEXT DEFAULT '',
            stars        REAL,
            rating       REAL,
            rating_count INTEGER,
            recommendation INTEGER,
            total_price  REAL,
            travellers_count INTEGER,
            paused       INTEGER DEFAULT 0,
            archived     INTEGER DEFAULT 0,
            history_only INTEGER DEFAULT 0,
            return_date  TEXT DEFAULT '',
            target_price REAL,
            board            TEXT DEFAULT '',
            check24_hotel_id TEXT DEFAULT '',
            check24_area_id  TEXT DEFAULT '',
            check24_link     TEXT DEFAULT '',
            notify_muted          INTEGER NOT NULL DEFAULT 0,
            notify_calendar_muted INTEGER NOT NULL DEFAULT 0,
            -- Angebot ist nicht für den Nutzer selbst, sondern ein Vorschlag für
            -- andere (siehe Teilen-Funktion): rutscht in der Liste ans Ende und
            -- wird dort eingeklappt gezeigt. `is_foreign` statt `foreign`, weil
            -- FOREIGN ein SQL-Schlüsselwort ist.
            is_foreign            INTEGER NOT NULL DEFAULT 0,
            -- Name der „Für andere"-Liste, in der das Angebot steht (leer = keine).
            -- Mehrere Listen mit frei wählbaren Namen sind möglich; es gilt
            -- immer is_foreign=1 <=> foreign_list<>''.
            foreign_list          TEXT NOT NULL DEFAULT '',
            -- Symbol der Liste (leer = 👥). Steht wie der Name an jedem Angebot
            -- der Liste und wird für alle Mitglieder gemeinsam geändert.
            foreign_icon          TEXT NOT NULL DEFAULT '',
            created     INTEGER NOT NULL
        )''')
        con.execute('''CREATE TABLE IF NOT EXISTS price_history (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            offer_id  INTEGER NOT NULL,
            ts        INTEGER NOT NULL,
            price     REAL,
            old_price REAL,
            discount  INTEGER,
            available INTEGER,
            ok        INTEGER NOT NULL DEFAULT 0,
            note      TEXT DEFAULT '',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        con.execute('CREATE INDEX IF NOT EXISTS idx_hist_offer ON price_history(offer_id, ts)')
        # Globaler Markttrend: Preisänderungen je Check, bewusst NICHT an offer_id
        # gebunden (kein FK) — überlebt daher das Löschen des zugehörigen Angebots.
        con.execute('''CREATE TABLE IF NOT EXISTS price_moves (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            ts         INTEGER NOT NULL,
            region     TEXT DEFAULT '',
            country    TEXT DEFAULT '',
            months_out INTEGER,
            pct_change REAL NOT NULL
        )''')
        con.execute('CREATE INDEX IF NOT EXISTS idx_moves_ts ON price_moves(ts)')
        con.execute('CREATE INDEX IF NOT EXISTS idx_moves_region ON price_moves(region, months_out, ts)')
        # Herkunft eines Datenpunkts, damit der Trend erst je Angebot verketten und dann
        # über die Angebote mitteln kann. Weiterhin ohne FK: die Zeile bleibt, wenn das
        # Angebot gelöscht wird.
        if 'offer_ref' not in {r['name'] for r in con.execute('PRAGMA table_info(price_moves)')}:
            con.execute('ALTER TABLE price_moves ADD COLUMN offer_ref INTEGER')
        con.execute('''CREATE TABLE IF NOT EXISTS compare_cache (
            offer_id INTEGER PRIMARY KEY,
            ts       INTEGER NOT NULL,
            base     INTEGER,
            rows     TEXT NOT NULL DEFAULT '[]',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        con.execute('''CREATE TABLE IF NOT EXISTS calendar_cache (
            offer_id INTEGER PRIMARY KEY,
            ts       INTEGER NOT NULL,
            data     TEXT NOT NULL DEFAULT '{}',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        # Delta-codierte Preishistorie je Reisedatum (nicht je Angebots-Poll wie
        # price_history): eine Zeile nur wenn sich der Preis für dieses (offer_id,
        # travel_date) seit dem letzten Snapshot geändert hat, siehe
        # _store_calendar_snapshot() — sonst würde die Tabelle bei 400-700+ Tagen je
        # Kalender explodieren.
        con.execute('''CREATE TABLE IF NOT EXISTS calendar_history (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            offer_id    INTEGER NOT NULL,
            travel_date TEXT NOT NULL,
            ts          INTEGER NOT NULL,
            price       INTEGER NOT NULL,
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        con.execute('CREATE INDEX IF NOT EXISTS idx_calhist_offer_date '
                    'ON calendar_history(offer_id, travel_date, ts)')
        con.execute('''CREATE TABLE IF NOT EXISTS nights_cache (
            offer_id INTEGER PRIMARY KEY,
            ts       INTEGER NOT NULL,
            base     INTEGER,
            span     INTEGER,
            rows     TEXT NOT NULL DEFAULT '[]',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        # Gecachtes Ergebnis des Check24-Preisvergleichs (siehe check24_client.py) —
        # ein Eintrag je Angebot, analog zu compare_cache/nights_cache.
        con.execute('''CREATE TABLE IF NOT EXISTS check24_cache (
            offer_id  INTEGER PRIMARY KEY,
            ts        INTEGER NOT NULL,
            query     TEXT NOT NULL DEFAULT '{}',
            tui_price REAL,
            rows      TEXT NOT NULL DEFAULT '[]',
            offer_url TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        c24cols = {r['name'] for r in con.execute('PRAGMA table_info(check24_cache)').fetchall()}
        if 'offer_url' not in c24cols:
            con.execute("ALTER TABLE check24_cache ADD COLUMN offer_url TEXT NOT NULL DEFAULT ''")
        # Merkt den zuletzt gemeldeten Günstigerer-Termin (Datum+Preis), damit der
        # Alarm Neustarts übersteht und nur bei einem WIRKLICH neuen Tiefstwert kommt.
        con.execute('''CREATE TABLE IF NOT EXISTS cheaper_state (
            offer_id INTEGER PRIMARY KEY,
            cdate    TEXT,
            cprice   REAL,
            ts       INTEGER NOT NULL,
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        # Merkt den zuletzt gemeldeten Tiefstwert unter dem gebuchten Preis (Dedup für
        # den „günstiger als gebucht"-Alarm, neustart-fest).
        con.execute('''CREATE TABLE IF NOT EXISTS booked_state (
            offer_id INTEGER PRIMARY KEY,
            price    REAL,
            ts       INTEGER NOT NULL,
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        # Ereignisse je Angebot (für Marker im Verlauf-Diagramm): Zimmerwechsel,
        # gebuchter Preis, Wunschpreis, Zurücksetzen …
        con.execute('''CREATE TABLE IF NOT EXISTS offer_events (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            offer_id INTEGER NOT NULL,
            ts       INTEGER NOT NULL,
            type     TEXT NOT NULL,
            text     TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
        )''')
        # Kleiner Schlüssel-Wert-Speicher (z. B. letzter Digest-Versand, ISO-Woche).
        con.execute('''CREATE TABLE IF NOT EXISTS meta (
            key   TEXT PRIMARY KEY,
            value TEXT
        )''')
        # Gesehene TUI-Aktionscodes (Dedup für den „neuer Aktionscode"-Alarm, neustart-fest).
        # ckey = Art|Wert (z. B. "myTUI|300"); active=0, wenn die Aktion aktuell weg ist.
        con.execute('''CREATE TABLE IF NOT EXISTS aktionscode_state (
            ckey       TEXT PRIMARY KEY,
            code       TEXT,
            value      INTEGER,
            kind       TEXT,
            active     INTEGER NOT NULL DEFAULT 1,
            first_seen INTEGER NOT NULL,
            last_seen  INTEGER NOT NULL
        )''')
        # Historie der Aktionen: je Zeitraum eine Zeile ("300 € vom 10.08. bis 17.08.").
        # start_ts = erstmals gesehen, last_seen = zuletzt gesehen, end_ts = gesetzt,
        # sobald der Code weg ist (NULL = laeuft noch). Ein wiederkehrender Code
        # bekommt eine neue Zeile, damit vergangene Aktionen erhalten bleiben.
        con.execute('''CREATE TABLE IF NOT EXISTS aktionscode_history (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            ckey          TEXT NOT NULL,
            code          TEXT NOT NULL DEFAULT '',
            value         INTEGER,
            kind          TEXT NOT NULL DEFAULT '',
            start_ts      INTEGER NOT NULL,
            last_seen     INTEGER NOT NULL,
            end_ts        INTEGER,
            booking_until TEXT NOT NULL DEFAULT '',
            travel_period TEXT NOT NULL DEFAULT ''
        )''')
        con.execute('CREATE INDEX IF NOT EXISTS idx_akhist_ckey '
                    'ON aktionscode_history(ckey, end_ts)')
        con.execute('CREATE INDEX IF NOT EXISTS idx_akhist_start '
                    'ON aktionscode_history(start_ts)')
        # Einmalige Uebernahme aus aktionscode_state: bis 0.113.29 gab es nur den
        # letzten Zeitraum je Code. Der geht so wenigstens nicht verloren.
        if not con.execute('SELECT 1 FROM aktionscode_history LIMIT 1').fetchone():
            con.execute("""INSERT INTO aktionscode_history
                    (ckey, code, value, kind, start_ts, last_seen, end_ts)
                 SELECT ckey, COALESCE(code, ''), value, COALESCE(kind, ''),
                        first_seen, last_seen,
                        CASE WHEN active=1 THEN NULL ELSE last_seen END
                   FROM aktionscode_state""")
        # Gespeicherte Suchen (Favoriten) — in der DB statt im Browser, damit sie
        # geräteübergreifend verfügbar sind. payload = JSON der Sucheingaben.
        con.execute('''CREATE TABLE IF NOT EXISTS saved_searches (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            name    TEXT NOT NULL,
            payload TEXT NOT NULL DEFAULT '{}',
            ts      INTEGER NOT NULL,
            watch        INTEGER DEFAULT 0,
            max_price    REAL,
            last_checked INTEGER,
            seen         TEXT DEFAULT '{}',
            hits         TEXT DEFAULT '[]'
        )''')
        # Migration: Suchabo-Spalten in bestehenden DBs nachrüsten (watch = „diese Suche
        # beobachten", max_price = Schwellenpreis, seen = gemeldete Hotels {giata: preis},
        # hits = letzte Treffer unter der Schwelle fürs UI)
        scols = {r['name'] for r in con.execute('PRAGMA table_info(saved_searches)').fetchall()}
        if 'watch' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN watch INTEGER DEFAULT 0")
        if 'max_price' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN max_price REAL")
        if 'last_checked' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN last_checked INTEGER")
        if 'seen' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN seen TEXT DEFAULT '{}'")
        if 'hits' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN hits TEXT DEFAULT '[]'")
        # check_hours = eigenes Prüfintervall des Abos in Stunden (NULL = allgemein)
        if 'check_hours' not in scols:
            con.execute("ALTER TABLE saved_searches ADD COLUMN check_hours INTEGER")
        # Verlauf der KI-Fazits/-Vergleiche (dauerhaft, unabhängig vom 24h-Cache in
        # _ai_summary_cache) — damit frühere Analysen später wieder einsehbar sind.
        con.execute('''CREATE TABLE IF NOT EXISTS ai_analyses (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            kind    TEXT NOT NULL,
            title   TEXT NOT NULL,
            model   TEXT NOT NULL DEFAULT '',
            summary TEXT NOT NULL,
            usage   TEXT DEFAULT '{}',
            ts      INTEGER NOT NULL
        )''')
        acols = {r['name'] for r in con.execute('PRAGMA table_info(ai_analyses)').fetchall()}
        if 'prompt' not in acols:
            con.execute("ALTER TABLE ai_analyses ADD COLUMN prompt TEXT NOT NULL DEFAULT ''")
        if 'offer_id' not in acols:
            # verknüpft Buchungsscores mit dem Angebot → Score-Verlauf je Angebot
            con.execute("ALTER TABLE ai_analyses ADD COLUMN offer_id INTEGER")
        if 'conversation' not in acols:
            # komplette Turn-Historie (JSON-Array [{role, content}, ...]) für
            # Folgefragen (siehe ai_routes.py::api_ai_history_followup) — leer bei
            # Einträgen ohne Folgefrage, wird dann aus prompt+summary rekonstruiert
            con.execute("ALTER TABLE ai_analyses ADD COLUMN conversation TEXT NOT NULL DEFAULT ''")
        # Reisen-Datenbank: gebuchte Reisen (PDF-Import). data = komplettes Parse-JSON,
        # pdf_name = Dateiname im TRIPS_DIR (dauerhaft gespeichert).
        con.execute('''CREATE TABLE IF NOT EXISTS trips (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            booking_code  TEXT UNIQUE,
            booking_date  TEXT,
            title         TEXT,
            destination   TEXT,
            hotel         TEXT,
            hotel_code    TEXT,
            start_date    TEXT,
            end_date      TEXT,
            nights        INTEGER,
            travellers    INTEGER,
            total_price   REAL,
            package_price REAL,
            net_per_night REAL,
            meal          TEXT,
            data          TEXT NOT NULL DEFAULT '{}',
            pdf_name      TEXT,
            orig_name     TEXT,
            created       INTEGER NOT NULL
        )''')
        # Zusätzliche PDFs zu einer Reise (z. B. Reiseplan) — reine Ablage, kein Parsing.
        con.execute('''CREATE TABLE IF NOT EXISTS trip_attachments (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            trip_id     INTEGER NOT NULL,
            filename    TEXT NOT NULL,
            orig_name   TEXT NOT NULL,
            created     INTEGER NOT NULL
        )''')
        # Verlauf gesendeter Benachrichtigungen (HA/Telegram) — „kam die Meldung an?"
        # ohne HA-Log; wird auf die letzten 500 Einträge beschnitten.
        con.execute('''CREATE TABLE IF NOT EXISTS notify_log (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            ts      INTEGER NOT NULL,
            channel TEXT NOT NULL,
            title   TEXT,
            message TEXT,
            tag     TEXT,
            ok      INTEGER NOT NULL DEFAULT 1
        )''')
        # Aufrufe von MCP-Werkzeugen (Reiter „MCP" in Meldungen & Fehler): was hat
        # eine KI gelesen oder geändert? Auf die letzten 500 beschnitten.
        con.execute('''CREATE TABLE IF NOT EXISTS mcp_log (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            ts      INTEGER NOT NULL,
            tool    TEXT NOT NULL,
            write   INTEGER NOT NULL DEFAULT 0,
            args    TEXT,
            ok      INTEGER NOT NULL DEFAULT 1,
            note    TEXT
        )''')
        # Packliste je Reise — Vorlage aus packliste.py wird beim ersten Öffnen einmalig
        # eingespielt (trips.packing_seeded), danach frei editierbar/löschbar/ergänzbar.
        # Reihenfolge ergibt sich aus der (monoton steigenden) id — keine separate
        # sort_order-Spalte nötig, seedet/hängt neue Items in Einfügereihenfolge an.
        con.execute('''CREATE TABLE IF NOT EXISTS trip_packing_items (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            trip_id     INTEGER NOT NULL,
            category    TEXT NOT NULL,
            label       TEXT NOT NULL,
            checked     INTEGER NOT NULL DEFAULT 0,
            created     INTEGER NOT NULL
        )''')
        # Migration: net_per_night in bestehenden trips-Tabellen nachrüsten
        tcols = {r['name'] for r in con.execute('PRAGMA table_info(trips)').fetchall()}
        if 'net_per_night' not in tcols:
            con.execute("ALTER TABLE trips ADD COLUMN net_per_night REAL")
        if 'packing_seeded' not in tcols:
            con.execute("ALTER TABLE trips ADD COLUMN packing_seeded INTEGER DEFAULT 0")
        # Migration: fehlende Spalten in bestehenden DBs nachrüsten
        ocols = {r['name'] for r in con.execute('PRAGMA table_info(offers)').fetchall()}
        for col in ('hotel', 'details', 'room', 'dep_airport', 'flight_out',
                    'flight_ret', 'cancellation', 'location', 'city', 'region',
                    'country', 'pdf_url', 'return_date', 'image_url',
                    'booking_code', 'room_booking_code', 'tags', 'board',
                    'check24_hotel_id', 'check24_area_id', 'check24_link'):
            if col not in ocols:
                con.execute(f"ALTER TABLE offers ADD COLUMN {col} TEXT DEFAULT ''")
        for col in ('target_price', 'booked_price', 'stars', 'rating', 'total_price'):
            if col not in ocols:
                con.execute(f"ALTER TABLE offers ADD COLUMN {col} REAL")
        for col in ('rating_count', 'recommendation', 'travellers_count',
                    'paused', 'archived', 'history_only'):
            if col not in ocols:
                con.execute(f"ALTER TABLE offers ADD COLUMN {col} INTEGER")
        if 'calendar_seen_ts' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN calendar_seen_ts INTEGER NOT NULL DEFAULT 0")
        # Zeitpunkt der letzten echten Kalender-Bewegung, mitgeschrieben von
        # _store_calendar_snapshot(). Ersetzt den Scan ueber die ganze
        # calendar_history, den /api/offers alle 5 s ausloeste (43 von 68 ms).
        # Beim Nachruesten einmalig aus der vorhandenen Historie fuellen — danach
        # laeuft der teure Weg nur noch nach Restore/Zuruecksetzen.
        if 'calendar_last_move_ts' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN calendar_last_move_ts "
                        "INTEGER NOT NULL DEFAULT 0")
            backfill_last_move = True
        # Kalender-Fehlerzähler: der Preiskalender läuft auch für archivierte Angebote
        # weiter (Langzeitkurve je Hotel/Zimmer). Fällt ein Hotel aus dem TUI-Inventar,
        # scheitert der Abruf dauerhaft — nach CALENDAR_MAX_FAILS Fehlschlägen in Folge
        # wird er für dieses Angebot pausiert, statt täglich ins Leere zu laufen.
        if 'calendar_fails' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN calendar_fails INTEGER NOT NULL DEFAULT 0")
        if 'calendar_paused' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN calendar_paused INTEGER NOT NULL DEFAULT 0")
        if 'notify_muted' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN notify_muted INTEGER NOT NULL DEFAULT 0")
        if 'notify_calendar_muted' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN notify_calendar_muted INTEGER NOT NULL DEFAULT 0")
        if 'is_foreign' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN is_foreign INTEGER NOT NULL DEFAULT 0")
        if 'foreign_list' not in ocols:
            # Vor v0.82.0 gab es nur eine namenlose Liste — deren Angebote
            # bekommen den bisherigen Anzeigenamen, damit nichts verschwindet.
            con.execute("ALTER TABLE offers ADD COLUMN foreign_list TEXT NOT NULL DEFAULT ''")
            con.execute("UPDATE offers SET foreign_list=? WHERE is_foreign=1",
                        (FOREIGN_LIST_DEFAULT,))
        if 'foreign_icon' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN foreign_icon TEXT NOT NULL DEFAULT ''")
        # vacancy-check (v0.69.0): Gepäck/Zahlungskonditionen einmalig je Angebot,
        # "zuletzt gebucht" je Poll aktualisiert
        # Flugvarianten (v0.91.0): alle Offers eines Abrufs als JSON + optional
        # fixierte Variante (Schlüssel aus scraper._flight_key)
        for col in ('luggage', 'last_booked', 'final_payment_date',
                    'errata', 'flight_segments', 'hotel_supplier', 'flight_flags',
                    'flight_options', 'flight_pin'):
            if col not in ocols:
                con.execute(f"ALTER TABLE offers ADD COLUMN {col} TEXT DEFAULT ''")
        # Zimmer, für das der gebuchte Preis gilt (v0.149.0) — die Differenz zum
        # gebuchten Preis ist nur bei gleichem Zimmer aussagekräftig.
        if 'booked_room' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN booked_room TEXT DEFAULT ''")
            _backfill_booked_room(con)
        if 'deposit_pct' not in ocols:
            con.execute("ALTER TABLE offers ADD COLUMN deposit_pct REAL")
        hcols = {r['name'] for r in con.execute('PRAGMA table_info(price_history)').fetchall()}
        if 'available' not in hcols:
            con.execute("ALTER TABLE price_history ADD COLUMN available INTEGER")
        # Preis-Aufschlüsselung Hotel/Hinflug/Rückflug + Live-Bestätigungsstatus
        # aus dem vacancy-check (v0.69.0). vac_ok: NULL=unbekannt, 1=OK, 0=FAILED.
        for col in ('price_hotel', 'price_flight_out', 'price_flight_ret'):
            if col not in hcols:
                con.execute(f"ALTER TABLE price_history ADD COLUMN {col} REAL")
        if 'vac_ok' not in hcols:
            con.execute("ALTER TABLE price_history ADD COLUMN vac_ok INTEGER")
        # Backfill: Hotelname aus der URL für Einträge ohne Namen
        for r in con.execute("SELECT id, url FROM offers WHERE hotel='' OR hotel IS NULL").fetchall():
            name = hotel_from_url(r['url'])
            if name:
                con.execute('UPDATE offers SET hotel=? WHERE id=?', (name, r['id']))
        # Einmaliger Backfill des Markttrends aus der vorhandenen Preishistorie (sonst
        # bräuchte der Trend erst wieder Tage/Wochen, um genug neue Datenpunkte zu sammeln)
        if not con.execute("SELECT 1 FROM meta WHERE key='price_moves_backfilled'").fetchone():
            _backfill_price_moves(con)
            con.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('price_moves_backfilled','1')")
        if not con.execute("SELECT 1 FROM meta WHERE key='price_moves_linked'").fetchone():
            _link_price_moves(con)
            con.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('price_moves_linked','1')")
        # Klimatabellen je Reiseziel (KI-generiert). Dauerhaft gespeichert, nicht als
        # Cache mit Ablaufdatum: Klima-Normalwerte ändern sich nicht von Woche zu
        # Woche, ein erneuter KI-Aufruf brächte nur Kosten und minimal andere Zahlen.
        # Aufgefrischt wird nur auf ausdrücklichen Wunsch (Knopf im Klima-Fenster).
        con.execute('''CREATE TABLE IF NOT EXISTS climate (
            giata   INTEGER PRIMARY KEY,
            label   TEXT NOT NULL DEFAULT '',
            ts      INTEGER NOT NULL,
            model   TEXT DEFAULT '',
            data    TEXT NOT NULL
        )''')
        # Reiseführer je Reiseziel (KI-generiert): Einreise, Gesundheit, Geld, Kultur,
        # Insider-Tipps. Wie die Klimatabelle dauerhaft gespeichert und mit demselben
        # Schlüssel (Region-giataId) — der Reiseführer zeigt die Klimatabelle mit an,
        # beides muss also über denselben Schlüssel zusammenfinden. Anders als beim
        # Klima veralten hier einzelne Angaben (Einreise, Wechselkurs); sie sind in den
        # Daten als `volatil` markiert, aufgefrischt wird auf Knopfdruck.
        con.execute('''CREATE TABLE IF NOT EXISTS guide (
            giata   INTEGER PRIMARY KEY,
            label   TEXT NOT NULL DEFAULT '',
            ts      INTEGER NOT NULL,
            model   TEXT DEFAULT '',
            data    TEXT NOT NULL
        )''')
        # `usage`: Tokenzahlen und tatsaechliche Kosten des EINEN Aufrufs, der diese
        # Tabelle bzw. diesen Reisefuehrer erzeugt hat. Beide werden nur einmal
        # erstellt und danach jahrelang aus der Datenbank gelesen — ohne diese Spalte
        # waere hinterher nicht mehr feststellbar, was das Ergebnis gekostet hat.
        for _t in ('climate', 'guide'):
            if 'usage' not in {r['name'] for r in
                               con.execute(f'PRAGMA table_info({_t})').fetchall()}:
                con.execute(f"ALTER TABLE {_t} ADD COLUMN usage TEXT NOT NULL DEFAULT ''")
        # Öffentliche Angebots-Seiten (Share-Links, siehe share_routes.py). `payload`
        # ist ein beim Anlegen eingefrorener JSON-Snapshot — die öffentliche Seite
        # liest ausschließlich diese Spalte und nie die Live-Tabellen, damit kein
        # nicht geteiltes Angebot durchsickern kann.
        con.execute('''CREATE TABLE IF NOT EXISTS shares (
            token        TEXT PRIMARY KEY,
            title        TEXT NOT NULL DEFAULT '',
            note         TEXT NOT NULL DEFAULT '',
            payload      TEXT NOT NULL,
            created_ts   INTEGER NOT NULL,
            expires_ts   INTEGER NOT NULL,
            views        INTEGER NOT NULL DEFAULT 0,
            last_view_ts INTEGER,
            -- Zeitpunkt, zu dem der Besitzer die Kommentare zuletzt geöffnet hat.
            -- Alles Neuere lässt den Kommentar-Knopf in der Übersicht grün leuchten.
            comments_seen_ts INTEGER NOT NULL DEFAULT 0,
            -- Kommentarfeld auf der öffentlichen Seite (je Link abschaltbar).
            -- Aus = bestehende Kommentare bleiben sichtbar, nur schreiben geht nicht.
            comments_enabled INTEGER NOT NULL DEFAULT 1
        )''')
        # Kommentare der Empfänger auf der öffentlichen Seite. Bewusst ohne
        # Fremdschlüssel: die Tabelle wird beim Widerrufen/Ablaufen des Links
        # explizit mit aufgeräumt (share_routes), so bleibt das Löschen sichtbar.
        con.execute('''CREATE TABLE IF NOT EXISTS share_comments (
            id     INTEGER PRIMARY KEY AUTOINCREMENT,
            token  TEXT NOT NULL,
            author TEXT NOT NULL DEFAULT '',
            text   TEXT NOT NULL,
            ts     INTEGER NOT NULL,
            -- Absender-IP (hinter Cloudflare CF-Connecting-IP): die Seite ist
            -- öffentlich beschreibbar, bei Missbrauch soll sichtbar sein, woher.
            ip     TEXT NOT NULL DEFAULT ''
        )''')
        con.execute('CREATE INDEX IF NOT EXISTS idx_share_comments '
                    'ON share_comments(token, ts)')
        ccols = {r['name'] for r in con.execute(
            'PRAGMA table_info(share_comments)').fetchall()}
        if 'ip' not in ccols:
            con.execute("ALTER TABLE share_comments ADD COLUMN ip TEXT NOT NULL DEFAULT ''")
        shcols = {r['name'] for r in con.execute('PRAGMA table_info(shares)').fetchall()}
        if 'comments_seen_ts' not in shcols:
            con.execute('ALTER TABLE shares ADD COLUMN comments_seen_ts '
                        'INTEGER NOT NULL DEFAULT 0')
        if 'comments_enabled' not in shcols:
            con.execute('ALTER TABLE shares ADD COLUMN comments_enabled '
                        'INTEGER NOT NULL DEFAULT 1')
        # Preisbarometer (tägliche Regionssuche) — Schema liegt im eigenen Modul,
        # das erst am Dateiende importiert wird; zur Laufzeit von init_db() ist es da.
        market_basket.init_basket_db(con)
        # Kalender-Monatstrend — dito, Schema liegt im price_calendar-Modul.
        price_calendar.init_month_db(con)
        # Störungsliste (wiederkehrende Leerläufe) — dito, Schema im issues-Modul.
        issues.init_issues_db(con)
        # Flugzeiten-Wächter für gebuchte Reisen — dito, Schema im flight_watch-Modul.
        flight_watch.init_db(con)
        if backfill_last_move:
            price_calendar._recalc_last_move_ts(con)
    Path(TRIPS_DIR).mkdir(parents=True, exist_ok=True)
    _db_optimize('Start')
    log.info("Datenbank bereit: %s", path or DB_PATH)


# Wie oft `PRAGMA optimize` laeuft. Sechs Stunden sind bewusst grosszuegig: der
# Befehl analysiert nur Tabellen, deren Inhalt sich seit der letzten Analyse
# deutlich veraendert hat, und ist auf einer ruhigen Datenbank ein Nichts.
DB_OPTIMIZE_INTERVAL = 6 * 3600


def _db_optimize(reason: str = '') -> None:
    """`PRAGMA optimize` — laesst SQLite seine Statistiken auffrischen, wo noetig.

    Ohne Statistiken schaetzt der Planer die Selektivitaet von Indizes, und das
    kostet messbar: ein einmaliges ANALYZE brachte `/api/offers` auf einer
    16,6-MB-Testdatenbank von 68 auf 56,5 ms. `analysis_limit` deckelt, wie viele
    Indexzeilen dabei angefasst werden — ohne den Deckel kann ANALYZE auf grossen
    Tabellen lange laufen und dabei schreiben."""
    try:
        with db() as con:
            con.execute('PRAGMA analysis_limit=400')
            con.execute('PRAGMA optimize')
    except sqlite3.Error as e:
        log.warning("PRAGMA optimize fehlgeschlagen%s: %s",
                    f" ({reason})" if reason else '', type(e).__name__)


def _db_optimize_worker() -> None:
    """Haelt die Statistiken frisch, solange das Add-on laeuft: neue Preiszeilen
    kommen laufend dazu, und der Planer soll nicht mit dem Bild vom Start weiter
    arbeiten."""
    while True:
        time.sleep(DB_OPTIMIZE_INTERVAL)
        _db_optimize('periodisch')


def _last_two_prices(con, offer_id: int) -> list:
    rows = con.execute(
        'SELECT price FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
        'ORDER BY ts DESC LIMIT 2', (offer_id,)).fetchall()
    return [r['price'] for r in rows]


def _trend_for(con, offer_id: int) -> dict | None:
    """Grobe Tendenz aus dem Preisverlauf: vergleicht den Mittelwert der älteren mit der
    jüngeren Hälfte der letzten Messpunkte. Rückgabe {dir:'up'|'down'|'flat', pct} oder
    None bei zu wenigen Daten (kein Hellsehen, nur ein Hinweis aus der eigenen History)."""
    rows = con.execute(
        'SELECT price FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
        'ORDER BY ts DESC LIMIT 12', (offer_id,)).fetchall()
    return _trend_from_prices([r['price'] for r in rows])


def _trend_from_prices(newest_first: list) -> dict | None:
    """Dieselbe Rechnung, aber auf einer schon geholten Preisliste (neueste zuerst) —
    `_collect_offers` holt die letzten Messpunkte aller Angebote in EINEM Query und
    braucht dafür keinen zweiten Weg in die Datenbank."""
    prices = list(newest_first)[::-1]           # ältester → neuester
    if len(prices) < 4:
        return None
    half = len(prices) // 2
    old = prices[:half]
    new = prices[half:]
    a = sum(old) / len(old)
    b = sum(new) / len(new)
    if not a:
        return None
    pct = (b - a) / a * 100
    direction = 'down' if pct <= -2 else ('up' if pct >= 2 else 'flat')
    return {'dir': direction, 'pct': round(pct, 1)}


# ── Globaler Markttrend (destinationsübergreifend, überlebt Angebots-Löschung) ──
# Anders als `_trend_for` (ein Angebot, absolute Preise) wird hier die prozentuale
# Änderung JEDES Angebots zu seinem eigenen Vorpreis erfasst und in `price_moves`
# abgelegt (kein FK zu offers). So sind die Werte über verschiedene Hotels hinweg
# vergleichbar (ein 900€- und ein 3000€-Hotel verzerren sich nicht gegenseitig) und
# die Tabelle bleibt bestehen, wenn das erzeugende Angebot gelöscht wird.

MARKET_TREND_MIN_SAMPLES = 6
MARKET_TREND_DEFAULT_THRESHOLD = 1.0  # % kumulierte Bewegung im Fenster, ab der es nicht mehr "flat" ist


def _market_trend_threshold() -> float:
    """Schwelle (%) für den Markttrend, konfigurierbar über `market_trend_threshold`
    in den Add-on-Einstellungen (sonst Standardwert)."""
    try:
        return float(load_config().get('market_trend_threshold', MARKET_TREND_DEFAULT_THRESHOLD))
    except (TypeError, ValueError):
        return MARKET_TREND_DEFAULT_THRESHOLD


def _months_out(return_date: str, nights: int | None, ts: int) -> int | None:
    """Grobe Schätzung, wie viele Monate vor Abreise ein Check stattfand. Es gibt kein
    persistiertes Abreisedatum, daher: Abreise ≈ Rückreisedatum − Reisedauer (Dauer aus
    dem `duration=`-URL-Parameter). None, wenn `return_date`/`nights` fehlen, das Datum
    nicht parsebar ist, oder die Abreise schon in der Vergangenheit liegt."""
    if not return_date or not nights:
        return None
    try:
        ret = date.fromisoformat(return_date[:10])
    except ValueError:
        return None
    dep = ret - timedelta(days=nights)
    days = (dep - datetime.fromtimestamp(ts).date()).days
    if days < 0:
        return None
    return round(days / 30.44)


def _room_key(room: str) -> str:
    """Vergleichsschlüssel eines Zimmers: der TUI-Code in Klammern am Ende
    („Twin Room … (DZM1)“ → „DZM1“), sonst der Name — TUI ändert Namen gelegentlich."""
    room = (room or '').strip()
    m = re.search(r'\(([A-Za-z0-9-]+)\)$', room)
    return m.group(1) if m else room


def booked_room_differs(offer) -> bool:
    """True, wenn gerade ein anderes Zimmer verfolgt wird als gebucht wurde — dann ist
    „aktueller Preis − gebuchter Preis“ ein Vergleich zweier Zimmer, keine Ersparnis.
    Ohne gespeichertes Buchungszimmer (Altbestand) gilt der Vergleich weiter."""
    o = dict(offer)  # dict oder sqlite3.Row
    booked, room = _room_key(o.get('booked_room') or ''), _room_key(o.get('room') or '')
    return bool(booked and room and booked != room)


def _backfill_booked_room(con) -> None:
    """Einmalig beim Nachrüsten von `booked_room`: das Zimmer, das zur Buchung verfolgt
    wurde. Gab es danach einen Zimmerwechsel, steht das alte Zimmer im ersten
    'room_auto'-Ereignis („Zimmer gewechselt: ALT → NEU“), sonst ist es das aktuelle."""
    for o in con.execute("SELECT id, room FROM offers WHERE booked_price IS NOT NULL "
                         "AND booked_price != 0").fetchall():
        bts = con.execute("SELECT MAX(ts) AS t FROM offer_events WHERE offer_id=? "
                          "AND type='booked'", (o['id'],)).fetchone()['t'] or 0
        ev = con.execute("SELECT text FROM offer_events WHERE offer_id=? AND type='room_auto' "
                         "AND ts>=? ORDER BY ts LIMIT 1", (o['id'], bts)).fetchone()
        m = re.match(r'Zimmer gewechselt: (.+) → ', ev['text']) if ev else None
        con.execute("UPDATE offers SET booked_room=? WHERE id=?",
                    (m.group(1) if m else (o['room'] or ''), o['id']))


def _backfill_price_moves(con) -> None:
    """Einmaliger Backfill von `price_moves` aus der vorhandenen `price_history` beim
    ersten Start nach diesem Feature. Nutzt je Angebot dessen AKTUELLES region/country/
    return_date + Dauer als Näherung für alle historischen Punkte (pro Check wurden diese
    Werte bisher nicht mitgeschrieben) — für die meisten Angebote (feste Such-URL) eine
    brauchbare Annahme."""
    offers = con.execute('SELECT id, url, region, country, return_date FROM offers').fetchall()
    for o in offers:
        nights = duration_from_url(o['url'])
        rows = con.execute(
            'SELECT ts, price FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
            'ORDER BY ts ASC', (o['id'],)).fetchall()
        room_change_ts = {r['ts'] for r in con.execute(
            "SELECT ts FROM offer_events WHERE offer_id=? AND type IN ('room','room_auto')",
            (o['id'],)).fetchall()}
        prev = None
        for r in rows:
            # Preisschritt über einen Zimmerwechsel hinweg ist kein Marktsignal, sondern
            # nur ein anderer Zimmertyp/-preis -> Zählung an dieser Stelle neu beginnen.
            # `>=` statt `>` an der unteren Grenze: ts ist nur sekundengenau, ein
            # schneller Zimmerwechsel kann dieselbe Sekunde wie der vorherige Check haben.
            room_changed = prev and any(prev['ts'] <= rc <= r['ts'] for rc in room_change_ts)
            if prev and prev['price'] and not room_changed:
                pct = (r['price'] - prev['price']) / prev['price'] * 100
                months_out = _months_out(o['return_date'], nights, r['ts'])
                con.execute(
                    'INSERT INTO price_moves (ts, region, country, months_out, pct_change, '
                    'offer_ref) VALUES (?,?,?,?,?,?)',
                    (r['ts'], o['region'] or '', o['country'] or '', months_out, pct, o['id']))
            prev = r


def _link_price_moves(con) -> None:
    """Datenpunkten ohne `offer_ref` ihr Angebot zuordnen — einmalig für Altdaten und
    nach jedem Restore (dort sind die Angebots-IDs neu vergeben). Der Schlüssel ist der
    Zeitstempel: Datenpunkt und Verlaufszeile entstehen mit demselben `ts`. Punkte
    gelöschter Angebote bleiben ohne Zuordnung."""
    con.execute('CREATE INDEX IF NOT EXISTS tmp_hist_ts ON price_history(ts)')
    con.execute(
        'UPDATE price_moves SET offer_ref=(SELECT h.offer_id FROM price_history h '
        "JOIN offers o ON o.id=h.offer_id WHERE h.ts=price_moves.ts "
        "AND COALESCE(o.region,'')=COALESCE(price_moves.region,'') LIMIT 1) "
        'WHERE offer_ref IS NULL')
    con.execute('DROP INDEX tmp_hist_ts')


def _daily_market_moves(rows) -> list:
    """Datenpunkte zu einer Marktbewegung je Tag verdichten: [(Tag, Prozent)].

    Erst je Angebot verketten (mehrere Checks am Tag), dann über die Angebote mitteln.
    Alles in eine einzige Kette zu hängen, addierte die Angebote auf: fünf Angebote mit
    je −3 % ergaben −14 % statt −3 %. Punkte ohne bekanntes Angebot zählen je Region
    als eines."""
    by_day: dict[str, dict] = defaultdict(lambda: defaultdict(list))
    for r in rows:
        day = datetime.fromtimestamp(r['ts']).strftime('%Y-%m-%d')
        who = r['offer_ref'] if r['offer_ref'] is not None else ('region', r['region'])
        by_day[day][who].append(r['pct_change'])
    return [(day, sum(_compound_pct(v) for v in offers.values()) / len(offers))
            for day, offers in sorted(by_day.items())]


def _offers_in(rows) -> int:
    """Wie viele Angebote hinter den Datenpunkten stehen — gezählt wie oben."""
    return len({r['offer_ref'] if r['offer_ref'] is not None else ('region', r['region'])
                for r in rows})


def _compound_pct(values: list) -> float:
    """Kumulierte %-Bewegung (Zinseszins-Verkettung) statt Mittelwert — sonst verwässern
    viele 0%-Checks (Preis unverändert seit letztem Poll) einen echten, aber seltenen
    Anstieg im Schnitt fast auf null."""
    c = 1.0
    for p in values:
        c *= (1 + p / 100)
    return (c - 1) * 100


def _market_moves_query(region: str | None, months_out: int | None,
                         cutoff: int | None = None) -> tuple[str, list]:
    """Fester Query-Text (keine laufzeitabhängige String-Verkettung — CodeQL stuft
    dynamisch aus Bedingungen zusammengesetzte SQL-Strings pauschal als riskant ein,
    selbst wenn nur Werte parametrisiert werden). Jeder Filter ist ein `(? IS NULL OR
    spalte=?)`-Paar; nicht gesetzte Filter (`None`) sind dadurch automatisch No-ops,
    ohne die Query je nach Aufrufer unterschiedlich zusammenzubauen."""
    q = ('SELECT ts, pct_change, offer_ref, region FROM price_moves '
         'WHERE (? IS NULL OR ts>=?) AND (? IS NULL OR region=?) '
         'AND (? IS NULL OR months_out=?) ORDER BY ts ASC')
    params = [cutoff, cutoff, region, region, months_out, months_out]
    return q, params


def _market_trend(con, *, region: str | None = None, months_out: int | None = None,
                   window_days: int = 14) -> dict | None:
    """Marktweiter Preistrend über alle geprüften Angebote (optional nach Destination/
    Vorlaufzeit gefiltert), aus den in `price_moves` gesammelten Prozent-Änderungen der
    letzten `window_days` Tage. None bei zu wenigen Datenpunkten (kein Hellsehen)."""
    cutoff = int(time.time()) - window_days * 86400
    q, params = _market_moves_query(region, months_out, cutoff)
    rows = con.execute(q, params).fetchall()
    if len(rows) < MARKET_TREND_MIN_SAMPLES:
        return None
    deadband = _market_trend_threshold()
    daily = _daily_market_moves(rows)
    cum_pct = _compound_pct([p for _, p in daily])
    direction = ('down' if cum_pct <= -deadband
                 else ('up' if cum_pct >= deadband else 'flat'))
    # Tages-Streak: aufeinanderfolgende jüngste Tage, deren KUMULIERTE Tagesbewegung
    # noch zur Gesamtrichtung passt (bzw. bei 'flat' nahe Null bleibt)
    streak = 0
    for _, day_pct in reversed(daily):
        same_sign = ((direction == 'up' and day_pct > 0)
                     or (direction == 'down' and day_pct < 0)
                     or (direction == 'flat' and abs(day_pct) < deadband))
        if not same_sign:
            break
        streak += 1
    return {'dir': direction, 'pct': round(cum_pct, 1), 'days': streak, 'n': len(rows),
            'offers': _offers_in(rows)}


def _market_index(con, *, region: str | None = None,
                   months_out: int | None = None) -> dict | None:
    """Preisindex seit Beginn der Aufzeichnung (Basis 100) — im Unterschied zu
    `_market_trend` kein rollierendes Zeitfenster, sondern die komplette Historie.
    Fängt langsame Bewegungen ab, die außerhalb eines 14-Tage-Fensters liegen (z. B.
    ein Anstieg über mehrere Wochen mit ruhigen Phasen dazwischen). None bei zu
    wenigen Datenpunkten."""
    q, params = _market_moves_query(region, months_out)
    rows = con.execute(q, params).fetchall()
    if len(rows) < MARKET_TREND_MIN_SAMPLES:
        return None
    pct = _compound_pct([p for _, p in _daily_market_moves(rows)])
    return {'index': round(100 + pct, 1), 'pct': round(pct, 1),
            'since': rows[0]['ts'], 'n': len(rows), 'offers': _offers_in(rows)}


# ── Home-Assistant-Sensoren ────────────────────────────────────────────────────

SUPERVISOR_TOKEN = os.environ.get('SUPERVISOR_TOKEN', '')
HA_BASE = 'http://supervisor/core/api'


def _ha_external_base(raw: str) -> str:
    """Adresse aus der Einstellung `ha_url` auf die REST-Basis bringen:
    nur http/https, Pfad und Query verworfen, `/api` angehängt. Leer = ungültig.
    Ein mit eingetragenes `/api` am Ende stört so nicht."""
    try:
        p = urlparse((raw or '').strip())
    except ValueError:
        return ''
    if p.scheme not in ('http', 'https') or not p.hostname:
        return ''
    return f'{p.scheme}://{p.netloc}/api'


def _ha_api() -> tuple[str, dict] | None:
    """(REST-Basis, Header) für Home Assistant — oder None ohne Verbindung.

    Als Add-on immer über den Supervisor. Außerhalb (eigener Docker-Host) über
    die Einstellungen `ha_url` + `ha_token` (langlebiges Zugriffstoken). Der
    externe Token schaltet ausschließlich diese Aufrufe frei — die Ingress-
    Anmeldung (`_trust_ingress_header`) hängt weiter nur am echten SUPERVISOR_TOKEN,
    sonst wäre der fälschbare X-Ingress-Path-Header ein Login-Bypass."""
    if SUPERVISOR_TOKEN:
        return HA_BASE, {'Authorization': f'Bearer {SUPERVISOR_TOKEN}'}
    cfg = load_config()
    base = _ha_external_base(cfg.get('ha_url') or '')
    token = (cfg.get('ha_token') or '').strip()
    if base and token:
        return base, {'Authorization': f'Bearer {token}'}
    return None


def _ha_post(path: str, payload: dict) -> None:
    """POST an die HA-REST-API (`path` ohne führenden Schrägstrich). Wirft bei
    Netzfehlern wie `http.post` — die Aufrufer loggen selbst mit eigenem Text."""
    conn = _ha_api()
    if not conn:
        return
    base, headers = conn
    http.post(f'{base}/{path}', headers=headers, timeout=10, json=payload,
              allow_redirects=False)


def _ha_enabled() -> bool:
    return _ha_api() is not None and bool(load_config().get('ha_sensors', True))


def _slug(s: str) -> str:
    s = (s or '').lower()
    s = (s.replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue')
          .replace('ß', 'ss'))
    s = re.sub(r'[^a-z0-9]+', '_', s).strip('_')
    return s or 'angebot'


def _entity_ids() -> dict[int, str]:
    """offer_id → entity_id: sensor.tuiwatch_<hotelslug>, bei gleichem Hotel _2/_3 …"""
    with db() as con:
        offers = con.execute('SELECT id, hotel, url FROM offers ORDER BY id').fetchall()
    counts: dict[str, int] = {}
    mapping: dict[int, str] = {}
    for o in offers:
        base = 'tuiwatch_' + _slug(o['hotel'] or hotel_from_url(o['url']) or f"angebot_{o['id']}")
        counts[base] = counts.get(base, 0) + 1
        n = counts[base]
        mapping[o['id']] = 'sensor.' + (base if n == 1 else f'{base}_{n}')
    return mapping


_ha_last_mapping: dict[int, str] | None = None   # Entity-Zuordnung des letzten Vollabgleichs


def push_ha_sensors(only: int | None = None) -> None:
    """Meldet je Angebot einen Sensor an HA: Wert=Preis (€) bzw. 'unknown' (kein
    Preis ermittelbar — 'unavailable' wäre in HA-Konvention für einen kaputten/
    nicht erreichbaren Sensor reserviert, hier ist der Sensor selbst ja da),
    Attribut 'description' = Reise-Eckdaten. Räumt verwaiste Sensoren auf.

    `only=<offer_id>` (nach einem einzelnen Preis-Check): nur dieser Sensor plus
    Übersicht, ohne Waisen-Abgleich — sonst liefe im Poller über N Angebote
    jeder Check einmal über alle Sensoren (O(N²) Queries + HTTP-Calls). Hat sich
    die Entity-Zuordnung seit dem letzten Vollabgleich geändert (z. B. Hotelname
    erstmals ermittelt → neue entity_id), läuft trotzdem der volle Abgleich."""
    global _ha_last_mapping
    conn = _ha_api()
    if not conn or not _ha_enabled():
        return
    base, headers = conn
    mapping = _entity_ids()
    full = only is None or mapping != _ha_last_mapping
    targets = mapping if full else {only: mapping[only]} if only in mapping else {}
    try:
        with db() as con:
            for oid, eid in targets.items():
                o = con.execute('SELECT * FROM offers WHERE id=?', (oid,)).fetchone()
                last = con.execute('SELECT * FROM price_history WHERE offer_id=? '
                                   'ORDER BY ts DESC LIMIT 1', (oid,)).fetchone()
                stats = con.execute(
                    'SELECT MIN(price) mn, MAX(price) mx, AVG(price) av '
                    'FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL',
                    (oid,)).fetchone()
                ok = bool(last and last['ok'] and last['price'] is not None)
                state = int(round(last['price'])) if ok else 'unknown'
                attrs = {
                    'friendly_name': o['label'] or o['hotel'] or f'TUI-Angebot #{oid}',
                    'icon': 'mdi:airplane-clock',
                    'description': o['details'] or '',
                    'hotel': o['hotel'] or '',
                    'room': o['room'] or '',
                    'departure_airport': o['dep_airport'] or '',
                    'flight_outbound': o['flight_out'] or '',
                    'flight_return': o['flight_ret'] or '',
                    'url': o['url'],
                }
                if o['location']:
                    attrs['location'] = o['location']
                    attrs['region'] = o['region'] or ''
                    attrs['country'] = o['country'] or ''
                if o['pdf_url']:
                    attrs['hotel_pdf'] = o['pdf_url']
                if o['total_price'] is not None:
                    attrs['total_price'] = int(round(o['total_price']))
                if o['travellers_count']:
                    attrs['travellers'] = o['travellers_count']
                if o['cancellation']:
                    attrs['cancellation'] = o['cancellation']
                if o['stars'] is not None:
                    attrs['stars'] = o['stars']
                if o['rating'] is not None:
                    attrs['rating'] = o['rating']
                    attrs['rating_count'] = o['rating_count']
                    attrs['recommendation'] = o['recommendation']
                if last and last['available'] is not None:
                    attrs['available'] = bool(last['available'])
                if o['target_price']:
                    attrs['target_price'] = int(round(o['target_price']))
                if o['booked_price']:
                    attrs['booked_price'] = int(round(o['booked_price']))
                    if ok and last['price'] is not None and not booked_room_differs(o):
                        attrs['booked_diff'] = int(round(last['price'] - o['booked_price']))
                if o['image_url']:
                    attrs['image'] = o['image_url']
                if o['booking_code']:
                    attrs['booking_code'] = o['booking_code']
                if o['room_booking_code']:
                    attrs['room_booking_code'] = o['room_booking_code']
                if ok:
                    attrs['unit_of_measurement'] = '€'
                    if last['old_price']:
                        attrs['old_price'] = int(round(last['old_price']))
                    if last['discount']:
                        attrs['discount'] = last['discount']
                    if stats and stats['mn'] is not None:
                        attrs['min_price'] = int(round(stats['mn']))
                        attrs['max_price'] = int(round(stats['mx']))
                        attrs['avg_price'] = int(round(stats['av']))
                        s30 = con.execute(
                            'SELECT AVG(price) av, COUNT(*) c FROM price_history '
                            'WHERE offer_id=? AND ok=1 AND price IS NOT NULL AND ts>=?',
                            (oid, int(time.time()) - 30 * 86400)).fetchone()
                        if s30['c'] >= 2 and s30['av']:
                            attrs['avg_price_30d'] = int(round(s30['av']))
                if last and last['ts']:
                    attrs['last_checked'] = datetime.fromtimestamp(last['ts']).isoformat()
                http.post(f'{base}/states/{eid}', headers=headers, timeout=10, allow_redirects=False,
                          json={'state': state, 'attributes': attrs})
        # Übersichts-Sensor (günstigstes Angebot, Anzahl unter Wunschpreis …)
        summary_eid = 'sensor.tuiwatch_uebersicht'
        ov = _collect_offers()
        active = [o for o in ov if not o.get('archived')]
        ok_offers = [o for o in active if o.get('ok') and o.get('price') is not None]
        s_attrs = {'friendly_name': 'TUIWatch Übersicht', 'icon': 'mdi:airplane-clock',
                   'total_offers': len(active),
                   'archived_offers': sum(1 for o in ov if o.get('archived')),
                   'paused_offers': sum(1 for o in active if o.get('paused'))}
        if ok_offers:
            cheapest = min(ok_offers, key=lambda o: o['price'])
            s_attrs['unit_of_measurement'] = '€'
            s_attrs['cheapest_offer'] = cheapest.get('label') or cheapest.get('hotel') or ''
            s_attrs['cheapest_price'] = int(round(cheapest['price']))
            s_attrs['cheapest_location'] = cheapest.get('location') or ''
            s_attrs['offers_below_target'] = sum(
                1 for o in ok_offers if o.get('target_price') and o['price'] <= o['target_price'])
            s_state = int(round(cheapest['price']))
        else:
            s_state = 'unknown'
        http.post(f'{base}/states/{summary_eid}', headers=headers, timeout=10, allow_redirects=False,
                  json={'state': s_state, 'attributes': s_attrs})
        if not full:
            return

        # Verwaiste tuiwatch-Sensoren entfernen (z. B. nach Löschen/Umbenennen)
        valid = set(mapping.values()) | {summary_eid}
        states = http.get(f'{base}/states', headers=headers, timeout=10,
                          allow_redirects=False).json()
        for st in states:
            ent = st.get('entity_id', '')
            if ent.startswith('sensor.tuiwatch_') and ent not in valid:
                http.delete(f'{base}/states/{ent}', headers=headers, timeout=10,
                            allow_redirects=False)
        _ha_last_mapping = mapping
    except Exception as e:
        log.warning("HA-Sensoren aktualisieren fehlgeschlagen: %s", e)


# ── Benachrichtigungen (HA + Telegram) ─────────────────────────────────────────

def _log_notification(channel: str, title: str, message: str, tag: str, ok: bool) -> None:
    """Protokolliert eine gesendete (oder fehlgeschlagene) Benachrichtigung im
    Verlauf (notify_log) fürs 🔔-Panel im UI. Behält die letzten 500 Einträge."""
    try:
        with db() as con:
            con.execute('INSERT INTO notify_log (ts, channel, title, message, tag, ok) '
                        'VALUES (?,?,?,?,?,?)',
                        (int(time.time()), channel, title, message, tag, 1 if ok else 0))
            con.execute('DELETE FROM notify_log WHERE id NOT IN '
                        '(SELECT id FROM notify_log ORDER BY id DESC LIMIT 500)')
    except Exception as e:
        log.warning("notify_log nicht beschreibbar: %s", e)


def _notify_ha(title: str, message: str, tag: str, muted: bool = False) -> None:
    """`muted=True` (Angebot/Kalender stummgeschaltet) überspringt den eigentlichen
    HA-Versand, protokolliert die Meldung aber trotzdem in notify_log — das
    🔔-Panel im UI soll Preisänderungen unabhängig von der Stummschaltung zeigen."""
    if muted:
        _log_notification('ha', title, message, tag, True)
        return
    cfg = load_config()
    if not (_ha_api() and cfg.get('notify_ha', True)):
        return
    ok = True
    try:
        _ha_post('services/persistent_notification/create',
                 {'title': title, 'message': message, 'notification_id': f'tuiwatch_{tag}'})
    except Exception as e:
        ok = False
        log.error("HA-Benachrichtigung fehlgeschlagen: %s", e)
    # Zusätzlich an frei wählbare notify.*-Dienste (z. B. mobile_app_… für
    # Companion-Push), kommagetrennt; "notify."-Präfix darf mit angegeben werden.
    for svc in (cfg.get('ha_notify_service') or '').split(','):
        svc = svc.strip().removeprefix('notify.')
        if not svc:
            continue
        try:
            _ha_post(f'services/notify/{svc}',
                     {'title': title, 'message': message})
        except Exception as e:
            ok = False
            log.error("HA-Notify-Dienst %s fehlgeschlagen: %s", svc, e)
    _log_notification('ha', title, message, tag, ok)


def _notify_telegram(text: str, muted: bool = False) -> None:
    """Siehe _notify_ha — `muted=True` protokolliert nur, sendet aber nicht."""
    if muted:
        _log_notification('telegram', '', text, '', True)
        return
    cfg = load_config()
    token = (cfg.get('telegram_bot_token') or '').strip()
    chat = (cfg.get('telegram_chat_id') or '').strip()
    if not (token and chat):
        return
    ok = True
    try:
        http.post(f'https://api.telegram.org/bot{token}/sendMessage', timeout=10,
                  json={'chat_id': chat, 'text': text, 'parse_mode': 'HTML',
                        'disable_web_page_preview': True})
    except Exception as e:
        ok = False
        # Nur den Typ: die Ausnahme enthält die URL samt Bot-Token, und der
        # Log-Puffer ist über /api/logs in der Oberfläche lesbar.
        log.error("Telegram-Benachrichtigung fehlgeschlagen: %s", type(e).__name__)
    _log_notification('telegram', '', text, '', ok)


def _eur(v) -> str:
    try:
        return f"{int(round(v)):,}".replace(',', '.') + ' €'
    except Exception:
        return '–'


# ── E-Mail (SMTP, Muster wie MyPage) ────────────────────────────────────────────

def smtp_configured() -> bool:
    return bool((load_config().get('smtp_host') or '').strip())


def nc_configured() -> bool:
    cfg = load_config()
    return bool((cfg.get('nc_addressbook_url') or '').strip()
                and (cfg.get('nc_user') or '').strip())


def nc_notes_configured() -> bool:
    cfg = load_config()
    return all((cfg.get(k) or '').strip()
               for k in ('nc_notes_url', 'nc_user', 'nc_app_password'))


def smtp_probe() -> tuple[bool, str]:
    """Verbindet sich einmal mit dem Mailserver, ohne eine Mail zu schicken — für den
    Selbsttest. Geprüft wird genau das, woran der Versand sonst scheitert: Erreichbar-
    keit des Hosts, STARTTLS/SSL und, falls hinterlegt, die Anmeldung.

    Rückgabe (ok, Detailtext) — wirft nie."""
    cfg = load_config()
    host = (cfg.get('smtp_host') or '').strip()
    if not host:
        return False, 'nicht konfiguriert'
    port = int(cfg.get('smtp_port') or 587)
    user = (cfg.get('smtp_user') or '').strip()
    password = (cfg.get('smtp_password') or '').strip()
    use_tls = bool(cfg.get('smtp_tls', True))
    mode = 'STARTTLS' if use_tls else 'SSL'
    try:
        if use_tls:
            with smtplib.SMTP(host, port, timeout=20) as s:
                s.ehlo(); s.starttls(); s.ehlo()
                if user and password:
                    s.login(user, password)
                s.noop()
        else:
            with smtplib.SMTP_SSL(host, port, timeout=20) as s:
                if user and password:
                    s.login(user, password)
                s.noop()
    except smtplib.SMTPAuthenticationError:
        return False, f'{host}:{port} — Anmeldung abgelehnt'
    except Exception as e:
        return False, f'{host}:{port} — {type(e).__name__}'
    return True, f'{host}:{port} ({mode}{", angemeldet" if user and password else ""})'


def send_email(subject: str, html_body: str, to: str) -> None:
    """Verschickt eine HTML-Mail. Wirft bei Fehler (Aufrufer fängt ab)."""
    cfg = load_config()
    host = (cfg.get('smtp_host') or '').strip()
    port = int(cfg.get('smtp_port') or 587)
    user = (cfg.get('smtp_user') or '').strip()
    password = (cfg.get('smtp_password') or '').strip()
    use_tls = bool(cfg.get('smtp_tls', True))
    sender = (cfg.get('smtp_from') or user or f'tuiwatch@{host}').strip()
    to = (to or '').strip()
    if not host:
        raise RuntimeError('SMTP nicht konfiguriert')
    if not to:
        raise RuntimeError('Kein Empfänger')
    msg = MIMEMultipart('alternative')
    msg['Subject'] = subject
    msg['From'] = sender
    msg['To'] = to
    msg['Date'] = formatdate(localtime=True)
    msg['Message-ID'] = make_msgid(domain=host)
    msg.attach(MIMEText(html_body, 'html', 'utf-8'))
    if use_tls:
        with smtplib.SMTP(host, port, timeout=20) as s:
            s.ehlo(); s.starttls(); s.ehlo()
            if user and password:
                s.login(user, password)
            s.sendmail(sender, [to], msg.as_string())
    else:
        with smtplib.SMTP_SSL(host, port, timeout=20) as s:
            if user and password:
                s.login(user, password)
            s.sendmail(sender, [to], msg.as_string())
    log.info("E-Mail an %s gesendet (%s)", to, sender)


def _email_html_offers(offers: list[dict]) -> str:
    """Baut eine optisch ansprechende HTML-Mail mit allen Angeboten (Inline-Styles)."""
    def esc(s):
        return (str(s or '')).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

    cards = []
    for o in offers:
        price = _eur(o['price']) if o.get('price') is not None else '–'
        stars = '★' * int(round(o['stars'])) if o.get('stars') else ''
        # Delta
        delta = ''
        if o.get('delta') is not None and o['delta'] != 0:
            up = o['delta'] > 0
            delta = (f'<span style="color:{"#cf222e" if up else "#1a7f37"};font-weight:700">'
                     f'{"▲ +" if up else "▼ "}{_eur(abs(o["delta"]))}</span>')
        sub = []
        if o.get('old_price') and o.get('price') and o['old_price'] > o['price']:
            sub.append(f'<span style="text-decoration:line-through;color:#888">{_eur(o["old_price"])}</span>'
                       + (f' −{o["discount"]}%' if o.get('discount') else ''))
        rating_html = ''
        if o.get('rating') is not None:
            rating = (f'HolidayCheck {str(o["rating"]).replace(".", ",")}/6'
                      + (f' · {o["recommendation"]}%' if o.get('recommendation') is not None else ''))
            hc_q = quote(f"site:holidaycheck.de {o.get('hotel') or o.get('label') or ''} "
                         f"{o.get('region') or o.get('country') or ''}".strip())
            rating_html = (f'<a href="https://www.google.com/search?q={hc_q}" '
                           f'style="color:#777;text-decoration:none">{esc(rating)} ↗</a>')
        flights = ''
        if o.get('flight_out') or o.get('flight_ret'):
            fl = []
            if o.get('flight_out'):
                fl.append(f'<div>✈ <b>Hin:</b> {esc(o["flight_out"])}</div>')
            if o.get('flight_ret'):
                fl.append(f'<div>✈ <b>Rück:</b> {esc(o["flight_ret"])}</div>')
            flights = (f'<div style="font-size:13px;color:#444;margin-top:6px">'
                       f'{"".join(fl)}</div>')
        total = ''
        if o.get('travellers_count') and o['travellers_count'] > 1 and o.get('total_price'):
            total = f'<div style="font-size:13px;color:#444">Gesamt {_eur(o["total_price"])} · {o["travellers_count"]} Reisende</div>'
        avail = ''
        if o.get('available') is True:
            avail = '<span style="color:#1a7f37;font-weight:600">✓ verfügbar</span>'
        elif o.get('available') is False:
            avail = '<span style="color:#cf222e;font-weight:600">✗ nicht verfügbar</span>'
        canc = f' · {esc(o["cancellation"])}' if o.get('cancellation') else ''
        codeparts = []
        if o.get('booking_code'):
            codeparts.append(f'Buchungscode <b>{esc(o["booking_code"])}</b>')
        if o.get('room_booking_code'):
            codeparts.append(f'Zimmer {esc(o["room_booking_code"])}')
        if o.get('giata'):
            giata_url = ('https://hg15.giatamedia.com/index2.php?uid=782&com=sc&gid='
                         f'{esc(o["giata"])}&frame=0&from=ks&catlang[]=de')
            codeparts.append(f'<a href="{giata_url}" style="color:#0b65d8;text-decoration:none">'
                              f'GIATA {esc(o["giata"])} ↗</a>')
        codes = ' · '.join(codeparts)
        title = esc(o.get('label') or o.get('hotel') or f"Angebot #{o['id']}")
        links = (f'<a href="{esc(o["url"])}" style="color:#0b65d8;text-decoration:none;font-weight:600">'
                 f'Auf tui.com ansehen ↗</a>')
        if o.get('pdf_url'):
            links += (f' &nbsp;·&nbsp; <a href="{esc(o["pdf_url"])}" '
                      f'style="color:#0b65d8;text-decoration:none">Hotel-PDF</a>')
        cards.append(
            '<tr><td style="padding:0 0 14px">'
            '<table width="100%" cellpadding="0" cellspacing="0" style="background:#fff;'
            'border:1px solid #e2e6ea;border-radius:10px;border-collapse:separate">'
            '<tr><td style="padding:14px 16px">'
            f'<div style="font-size:17px;font-weight:700;color:#10243e">{title} '
            f'<span style="color:#d29922">{stars}</span></div>'
            + (f'<div style="font-size:13px;color:#0b65d8">📍 {esc(o["location"])}</div>' if o.get('location') else '')
            + (f'<div style="font-size:13px;color:#555;margin-top:3px">{esc(o["details"])}</div>' if o.get('details') else '')
            + (f'<div style="font-size:12px;color:#777;margin-top:3px">{rating_html}</div>' if rating_html else '')
            + flights
            + '<div style="margin-top:10px">'
            f'<span style="font-size:24px;font-weight:800;color:#10243e">{price}</span>'
            ' <span style="font-size:12px;color:#777">pro Person</span> '
            f'&nbsp;{delta}</div>'
            + (f'<div style="font-size:13px;color:#777">{"".join(sub)}</div>' if sub else '')
            + total
            + (f'<div style="font-size:13px;margin-top:6px">{avail}{canc}</div>' if (avail or canc) else '')
            + (f'<div style="font-size:12px;color:#777;margin-top:6px">🧾 {codes}</div>' if codes else '')
            + f'<div style="margin-top:10px;font-size:14px">{links}</div>'
            '</td></tr></table></td></tr>'
        )
    now = datetime.now().strftime('%d.%m.%Y %H:%M')
    return (
        '<div style="background:#eef2f8;padding:20px 0;font-family:-apple-system,Segoe UI,Roboto,sans-serif">'
        '<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">'
        '<table width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%">'
        '<tr><td style="padding:0 16px 16px">'
        '<div style="font-size:22px;font-weight:800;color:#0b65d8">✈ TUIWatch</div>'
        f'<div style="font-size:13px;color:#666">Deine verfolgten Reisepreise · Stand {now}</div>'
        '</td></tr>'
        f'<tr><td style="padding:0 16px"><table width="100%" cellpadding="0" cellspacing="0">{"".join(cards)}</table></td></tr>'
        '<tr><td style="padding:10px 16px 0;font-size:11px;color:#99a">Generiert von '
        '<a href="https://github.com/LuckyTriple7/HA-AddOns" style="color:#0b65d8;text-decoration:none">TUIWatch</a>'
        ', einer App für Home Assistant · '
        '<a href="https://github.com/LuckyTriple7/HA-AddOns" style="color:#0b65d8;text-decoration:none">github.com/LuckyTriple7/HA-AddOns</a>'
        '</td></tr>'
        '</table></td></tr></table></div>'
    )


def _notify_startup() -> None:
    """Kurze Telegram-Statusmeldung beim Start (nur wenn Telegram konfiguriert ist)."""
    cfg = load_config()
    if not ((cfg.get('telegram_bot_token') or '').strip()
            and (cfg.get('telegram_chat_id') or '').strip()):
        return
    try:
        with db() as con:
            n = con.execute('SELECT COUNT(*) c FROM offers').fetchone()['c']
    except Exception as e:
        log.warning("Startup-Meldung: Angebotszahl nicht lesbar: %s", e)
        n = 0
    word = 'Reise' if n == 1 else 'Reisen'
    _notify_telegram(f"✈️ <b>TUIWatch gestartet</b> (v{APP_VERSION})\n{n} {word} geladen")


def _maybe_notify(offer: dict, prev_price: float | None, new_price: float | None,
                  target: float | None, room_switch: str = '') -> None:
    """Schickt Benachrichtigungen bei Preisänderung und erreichtem Wunschpreis.

    `room_switch` (Text aus `_room_change_text`) hängt an der Meldung, wenn der Preis
    beim selben Check auch deshalb springt, weil das bisher günstigste Zimmer weg ist
    — ohne diesen Zusatz liest sich die Meldung wie eine reine Preiserhöhung."""
    if new_price is None:
        return
    cfg = load_config()
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{offer['id']}"
    url = offer.get('url', '')
    muted = bool(offer.get('notify_muted'))
    # Zimmernamen kommen von TUI und können &/< enthalten — für Telegram (parse_mode
    # HTML) deshalb escapen; die Klartext-Meldung an HA nimmt den Namen unverändert.
    room_line = f"\n🛏️ {room_switch}" if room_switch else ''
    room_line_tg = f"\n🛏️ {htmllib.escape(room_switch)}" if room_switch else ''

    # 1) Wunschpreis erreicht (nur beim Übergang über die Schwelle)
    if target and new_price <= target and (prev_price is None or prev_price > target):
        title = f"🎯 Wunschpreis erreicht: {name}"
        msg = f"{name}\nWunschpreis {_eur(target)} erreicht — jetzt {_eur(new_price)}{room_line}\n{url}"
        log.info("🎯 Wunschpreis erreicht (#%d %s): %s ≤ %s → Benachrichtigung",
                 offer['id'], name, _eur(new_price), _eur(target))
        _notify_ha(title, msg, f"target_{offer['id']}", muted=muted)
        _notify_telegram(f"🎯 <b>Wunschpreis erreicht</b>\n{name}\nJetzt <b>{_eur(new_price)}</b> "
                         f"(Ziel {_eur(target)}){room_line_tg}\n{url}", muted=muted)
        return  # nicht zusätzlich die Änderungsmeldung senden

    # 2) Preisänderung
    if cfg.get('notify_price_change', True) and prev_price is not None and new_price != prev_price:
        diff = new_price - prev_price
        if diff < 0:
            title = f"📉 Preis gefallen: {name}"
            arrow = f"▼ {_eur(abs(diff))}"
        else:
            title = f"📈 Preis gestiegen: {name}"
            arrow = f"▲ {_eur(diff)}"
        msg = f"{name}\n{_eur(prev_price)} → {_eur(new_price)} ({arrow}){room_line}\n{url}"
        log.info("Benachrichtigung (#%d %s): %s → %s gesendet", offer['id'], name,
                 _eur(prev_price), _eur(new_price))
        _notify_ha(title, msg, f"change_{offer['id']}", muted=muted)
        _notify_telegram(f"{'📉' if diff<0 else '📈'} <b>{name}</b>\n"
                         f"{_eur(prev_price)} → <b>{_eur(new_price)}</b> ({arrow})"
                         f"{room_line_tg}\n{url}", muted=muted)


def _check_cheaper_date(offer: dict, current_price: float,
                        force_refresh: bool = False, notify: bool = True) -> None:
    """Meldet, wenn ein anderer Abreisetag deutlich günstiger ist als der getrackte
    Preis. Nutzt für den Kalender-Abruf dieselbe TTL wie der Buchungsscore-Pfad
    (_CALENDAR_FRESH_SECONDS, ~7 Tage): ist der Cache noch frisch, wird NICHT neu
    abgerufen (bis zu 6 teure HTTP-Requests je Check), sondern der vorhandene
    Snapshot aus calendar_cache für die Benachrichtigungslogik weiterverwendet — die
    'günstigerer Termin'-Prüfung bleibt dadurch bei JEDEM Preis-Check aktiv, nur der
    teure Kalender-Abruf selbst wird gedrosselt.

    `force_refresh=True` ignoriert die TTL und holt den Kalender immer frisch (für
    history_only-Angebote, die ohnehin nur 1×/Tag geprüft werden — siehe check_offer).
    `notify=False` speichert Kalender-Cache/-History weiterhin, überspringt aber den
    Kalender-Trend-Alarm und den 'günstigerer Termin'-Alarm am Ende dieser Funktion;
    der günstigste Termin wird dabei still als Dedup-Stand in `cheaper_state` gemerkt."""
    cfg = load_config()
    oid = offer['id']
    with db() as con:
        cached = con.execute('SELECT ts, data FROM calendar_cache WHERE offer_id=?',
                             (oid,)).fetchone()
    cal = None
    if not force_refresh and cached and time.time() - cached['ts'] < _CALENDAR_FRESH_SECONDS:
        try:
            cal = json.loads(cached['data'])
        except (ValueError, TypeError):
            cal = None
    if cal is None:
        cal = fetch_calendar(offer['url'], verbose=_verbose())
        if not cal or not cal.get('ok'):
            return
        try:
            with db() as con:
                changed = _store_calendar_snapshot(con, oid, cal)
            if notify:
                _check_calendar_trend_alert(oid, changed)
        except Exception as e:
            log.warning("Kalender-Cache #%d nicht aktualisiert: %s", oid, e)
    if not cal.get('ok'):
        return
    cd, cp = cal.get('cheapest_date'), cal.get('cheapest_price')
    if not cd or cp is None:
        return
    if not notify:
        # Stiller Stand als Dedup-Basis: nach einem Zimmerwechsel meldet der nächste
        # Check nur einen NEUEN Tiefstwert, nicht den schon bekannten Kalender.
        with db() as con:
            con.execute('INSERT OR REPLACE INTO cheaper_state (offer_id, cdate, cprice, ts) '
                        'VALUES (?,?,?,?)', (oid, cd, cp, int(time.time())))
        return
    min_diff = max(1, int(cfg.get('cheaper_date_min_diff', 50) or 0))
    diff = current_price - cp
    if cd == cal.get('tracked_date') or diff < min_diff:
        return
    # Persistenter Dedup: nur melden, wenn es ein WIRKLICH neuer Tiefstwert ist —
    # also ein anderer Abreisetag ODER (gleicher Tag) ein nochmals tieferer Preis.
    # Reine Schwankungen nach oben und Wiederholungen über Neustarts lösen nichts aus.
    with db() as con:
        prev = con.execute('SELECT cdate, cprice FROM cheaper_state WHERE offer_id=?',
                           (oid,)).fetchone()
    if prev and prev['cdate'] == cd and prev['cprice'] is not None and cp >= prev['cprice']:
        return  # selber Termin, kein neuer Tiefstpreis
    with db() as con:
        con.execute('INSERT OR REPLACE INTO cheaper_state (offer_id, cdate, cprice, ts) '
                    'VALUES (?,?,?,?)', (oid, cd, cp, int(time.time())))
    _cheaper_notified[oid] = f"{cd}:{cp}"
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{offer['id']}"
    d_de = '.'.join(reversed(cd.split('-')))  # YYYY-MM-DD → DD.MM.YYYY
    muted = bool(offer.get('notify_muted'))
    log.info("💡 Günstigerer Termin (#%d %s): %s am %s (%s günstiger) → Benachrichtigung",
             offer['id'], name, _eur(cp), d_de, _eur(diff))
    _notify_ha(f"💡 Günstigerer Termin: {name}",
               f"{name}\nAm {d_de} nur {_eur(cp)} — {_eur(diff)} günstiger als dein "
               f"Termin ({_eur(current_price)})\n{offer.get('url','')}",
               f"cheaper_{offer['id']}", muted=muted)
    _notify_telegram(f"💡 <b>Günstigerer Termin</b>\n{name}\nAm {d_de}: <b>{_eur(cp)}</b> "
                     f"({_eur(diff)} günstiger als {_eur(current_price)})\n{offer.get('url','')}", muted=muted)


def _check_booked_drop(offer: dict, current_price: float) -> None:
    """Meldet, wenn der aktuelle Preis deutlich UNTER den gebuchten Preis gefallen ist
    (Umbuchen könnte sich lohnen). Persistenter Dedup über `booked_state`: erst wieder bei
    einem neuen Tiefstwert. Gated durch `notify_booked_drop`."""
    cfg = load_config()
    if not cfg.get('notify_booked_drop', True):
        return
    booked = offer.get('booked_price')
    if not booked or booked_room_differs(offer):
        return
    min_diff = max(1, int(cfg.get('booked_drop_min_diff', 50) or 0))
    diff = booked - current_price          # >0 = günstiger als gebucht
    if diff < min_diff:
        return
    oid = offer['id']
    with db() as con:
        prev = con.execute('SELECT price FROM booked_state WHERE offer_id=?',
                           (oid,)).fetchone()
    if prev and prev['price'] is not None and current_price >= prev['price']:
        return  # kein neuer Tiefstwert seit der letzten Meldung
    with db() as con:
        con.execute('INSERT OR REPLACE INTO booked_state (offer_id, price, ts) '
                    'VALUES (?,?,?)', (oid, current_price, int(time.time())))
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    muted = bool(offer.get('notify_muted'))
    log.info("💰 Günstiger als gebucht (#%d %s): %s statt %s (%s gespart) → Benachrichtigung",
             oid, name, _eur(current_price), _eur(booked), _eur(diff))
    _notify_ha(f"💰 Günstiger als gebucht: {name}",
               f"{name}\nJetzt {_eur(current_price)} — {_eur(diff)} günstiger als dein "
               f"gebuchter Preis ({_eur(booked)}). Umbuchen könnte sich lohnen.\n"
               f"{offer.get('url','')}", f"booked_{oid}", muted=muted)
    _notify_telegram(f"💰 <b>Günstiger als gebucht: {name}</b>\nJetzt <b>{_eur(current_price)}</b> "
                     f"({_eur(diff)} unter deinem gebuchten Preis {_eur(booked)})\n"
                     f"{offer.get('url','')}", muted=muted)


def _error_streak(oid: int) -> int:
    """Anzahl aufeinanderfolgender Fehlschläge (neuester zuerst, bricht beim ersten
    ok=1 ab) — Basis für Auto-Pause und Fehler-Alarm."""
    with db() as con:
        rows = con.execute('SELECT ok FROM price_history WHERE offer_id=? ORDER BY ts DESC '
                           'LIMIT ?', (oid, ERROR_ALARM_STREAK)).fetchall()
    streak = 0
    for r in rows:
        if r['ok'] == 0:
            streak += 1
        else:
            break
    return streak


def _auto_pause_on_error_streak(offer: dict, streak: int) -> None:
    """Pausiert ein Angebot automatisch nach ERROR_ALARM_STREAK Fehlschlägen in Folge —
    keine sinnlosen Wiederholversuche auf eine tote URL/dauerhaft ausgebuchtes Hotel.
    Gilt für alle Angebotstypen (auch history_only), unabhängig von notify_errors."""
    if streak < ERROR_ALARM_STREAK or offer.get('paused'):
        return
    oid = offer['id']
    with db() as con:
        con.execute('UPDATE offers SET paused=1 WHERE id=?', (oid,))
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    log.warning("⏸ Angebot #%d (%s) automatisch pausiert: %d× kein Ergebnis in Folge",
                oid, name, streak)
    _log_event(oid, 'pause', f"Automatisch pausiert nach {streak}× fehlgeschlagenem Abruf")


def _check_error_alarm(offer: dict) -> None:
    """Meldet, wenn ein Angebot ERROR_ALARM_STREAK-mal in Folge kein Ergebnis lieferte,
    und pausiert es dabei automatisch (siehe _auto_pause_on_error_streak)."""
    oid = offer['id']
    streak = _error_streak(oid)
    _auto_pause_on_error_streak(offer, streak)
    # In die Störungsliste (⚠ im Kopf) unabhängig von notify_errors: die Liste ist
    # die Übersicht „was läuft hier ins Leere", nicht ein Benachrichtigungskanal.
    if streak >= ERROR_ALARM_STREAK:
        name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
        issues.report('offer', oid, name,
                      f"{streak}× in Folge kein Preis/Angebot — evtl. ausgebucht oder "
                      f"die URL ist veraltet.")
    if not load_config().get('notify_errors', True):
        return
    if streak < ERROR_ALARM_STREAK or oid in _fail_notified:
        return
    _fail_notified.add(oid)
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    log.warning("⚠ Ausverkauft-/Fehler-Alarm (#%d %s): %d× kein Ergebnis → Benachrichtigung",
                oid, name, streak)
    _notify_ha(f"⚠ Kein Angebot: {name}",
               f"{name}\nSeit {streak} Prüfungen kein Preis/Angebot — evtl. ausgebucht "
               f"oder die URL ist veraltet. Wurde automatisch pausiert.\n{offer.get('url','')}",
               f"error_{oid}")
    _notify_telegram(f"⚠ <b>Kein Angebot mehr: {name}</b>\nSeit {streak} Prüfungen kein "
                     f"Preis — evtl. ausgebucht oder URL veraltet. Wurde automatisch "
                     f"pausiert.\n{offer.get('url','')}")


def _clear_error_alarm(offer: dict) -> None:
    """Entwarnung, wenn ein zuvor gemeldetes Angebot wieder Ergebnisse liefert."""
    oid = offer['id']
    # Der Eintrag in der Störungsliste geht immer weg — er entsteht auch dann, wenn
    # gar nicht benachrichtigt wurde (notify_errors aus), `_fail_notified` also leer ist.
    issues.clear('offer', oid)
    if oid not in _fail_notified:
        return
    _fail_notified.discard(oid)
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    log.info("✅ Entwarnung (#%d %s): wieder verfügbar → Benachrichtigung", oid, name)
    _notify_ha(f"✅ Wieder verfügbar: {name}",
               f"{name} liefert wieder einen Preis.\n{offer.get('url','')}", f"error_{oid}")
    _notify_telegram(f"✅ <b>Wieder verfügbar: {name}</b>")


def _check_vacancy_alarm(offer: dict, vac_status: str, prev_vac_ok) -> None:
    """Alarm beim Übergang „live bestätigt" → „nicht mehr bestätigt" (vacancy-check).
    Bewusst nur der Übergang 1→0: ein FAILED ohne vorheriges OK kann auch
    Payload-/API-Drift sein und wäre als Ausverkauft-Meldung falscher Alarm."""
    oid = offer['id']
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    if vac_status == 'OK':
        if oid in _vac_notified:
            _vac_notified.discard(oid)
            log.info("✅ Entwarnung (#%d %s): Buchbarkeit wieder bestätigt", oid, name)
            _notify_ha(f"✅ Wieder buchbar: {name}",
                       f"{name} wird vom Buchungssystem wieder bestätigt.\n{offer.get('url','')}",
                       f"vacancy_{oid}", muted=bool(offer.get('notify_muted')))
            _notify_telegram(f"✅ <b>Wieder buchbar: {name}</b>",
                             muted=bool(offer.get('notify_muted')))
        return
    if vac_status != 'FAILED' or prev_vac_ok != 1:
        return
    if not load_config().get('notify_unavailable', True) or oid in _vac_notified:
        return
    _vac_notified.add(oid)
    log.warning("⚠ Buchbarkeits-Alarm (#%d %s): vacancy-check meldet FAILED", oid, name)
    _notify_ha(f"⚠ Nicht mehr buchbar? {name}",
               f"{name}\nDas Buchungssystem bestätigt dieses Angebot nicht mehr "
               f"(vorher bestätigt) — evtl. ausgebucht.\n{offer.get('url','')}",
               f"vacancy_{oid}", muted=bool(offer.get('notify_muted')))
    _notify_telegram(f"⚠ <b>Nicht mehr buchbar? {name}</b>\nDas Buchungssystem bestätigt "
                     f"dieses Angebot nicht mehr (vorher bestätigt) — evtl. ausgebucht.\n"
                     f"{offer.get('url','')}", muted=bool(offer.get('notify_muted')))


def _flight_seg_lines(segs) -> list[str]:
    """Kompakte, vergleichbare Textzeilen je Flugsegment (inkl. Buchungsklasse —
    ein Klassenwechsel erklärt oft einen Preissprung und soll mit auffallen)."""
    out = []
    for s in segs or []:
        t1, t2 = (s.get('start') or '')[11:16], (s.get('end') or '')[11:16]
        cls = f" Kl. {s['cls']}" if s.get('cls') else ''
        out.append(f"{s.get('dep', '?')}→{s.get('arr', '?')} {t1}–{t2} "
                   f"{s.get('airline', '')}{s.get('number', '')}{cls}")
    return out


def _check_booking_changes(offer: dict, res: dict, notify: bool = True) -> None:
    """Speichert die vom Buchungssystem bestätigten Details (Flugsegmente,
    Veranstalter-Hinweise/Errata, Kontingent-Quelle) am Angebot und meldet
    Änderungen gegenüber dem letzten Poll (`notify_booking_changes`).
    Erstbefüllung meldet nichts — nur echte Übergänge alt→neu."""
    oid = offer['id']
    updates: dict = {}
    msgs: list[str] = []

    segs = res.get('flight_segments')
    if segs is not None and (segs.get('out') or segs.get('ret')):
        new_json = json.dumps(segs, ensure_ascii=False, sort_keys=True)
        old_raw = offer.get('flight_segments') or ''
        if old_raw and old_raw != new_json:
            old = _json_loads_safe(old_raw, {})
            for key, label in (('out', 'Hinflug'), ('ret', 'Rückflug')):
                o_l, n_l = _flight_seg_lines(old.get(key)), _flight_seg_lines(segs.get(key))
                if o_l != n_l:
                    msgs.append(f"{label} geändert:\nvorher: " + " / ".join(o_l)
                                + "\njetzt: " + " / ".join(n_l))
        if old_raw != new_json:
            updates['flight_segments'] = new_json

    err = res.get('errata')
    if err is not None:
        new_json = json.dumps(err, ensure_ascii=False)
        old_raw = offer.get('errata') or ''
        if old_raw and old_raw != new_json:
            msgs.append("Veranstalter-Hinweise (Errata) haben sich geändert — "
                        "nachlesen per Rechtsklick auf den Preis.")
        if old_raw != new_json:
            updates['errata'] = new_json

    sup = res.get('hotel_supplier')
    if sup is not None and sup != (offer.get('hotel_supplier') or ''):
        updates['hotel_supplier'] = sup

    flags = res.get('flight_flags')
    if flags is not None:
        flags_json = json.dumps(flags, sort_keys=True)
        if flags_json != (offer.get('flight_flags') or ''):
            updates['flight_flags'] = flags_json

    if updates:
        with db() as con:
            for k, v in updates.items():
                con.execute(f'UPDATE offers SET {k}=? WHERE id=?', (v, oid))
    if not msgs:
        return
    name = offer.get('label') or offer.get('hotel') or f"Angebot #{oid}"
    for m in msgs:
        _log_event(oid, 'booking', m.split('\n')[0])
    if (not notify or offer.get('history_only')
            or not load_config().get('notify_booking_changes', True)):
        return
    text = "\n".join(msgs)
    log.warning("✈ Buchungsdetails geändert (#%d %s): %s", oid, name,
                " · ".join(m.split('\n')[0] for m in msgs))
    _notify_ha(f"✈ Buchungsdetails geändert: {name}",
               f"{name}\n{text}\n{offer.get('url', '')}", f"booking_{oid}",
               muted=bool(offer.get('notify_muted')))
    _notify_telegram(f"✈ <b>Buchungsdetails geändert: {name}</b>\n{text}",
                     muted=bool(offer.get('notify_muted')))


def _meta_get(key: str, default=None):
    with db() as con:
        row = con.execute('SELECT value FROM meta WHERE key=?', (key,)).fetchone()
    return row['value'] if row else default


def _meta_set(key: str, value: str) -> None:
    with db() as con:
        con.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?,?)', (key, str(value)))


def _record_tui_call() -> int:
    """Zählt einen TUI-API-Aufruf für den Footer-Zähler. Aufgerufen aus
    scraper._count_call() bei jedem requests.get/post gegen die TUI-APIs (per
    Lazy-Import, um den Modul-Zyklus mit app.py zu vermeiden — siehe dort).
    Tages-Reset ohne eigenen Cronjob: der Bucket trägt den heutigen Datums-
    Schlüssel, ein Aufruf an einem neuen Tag verwirft den alten Stand einfach
    (gleiches Muster wie `_record_ai_usage_bucket` in ai_routes.py)."""
    today = time.strftime('%Y-%m-%d')
    with _tui_call_lock:
        try:
            stored = json.loads(_meta_get('tui_call_count') or '{}')
        except (TypeError, ValueError):
            stored = {}
        if stored.get('date') != today:
            stored = {'date': today, 'count': 0}
        stored['count'] += 1
        _meta_set('tui_call_count', json.dumps(stored))
        return stored['count']


def _tui_call_count_today() -> int:
    """Heutiger Stand des TUI-API-Zählers, 0 nach Datumswechsel (siehe
    `_record_tui_call`) — auch wenn seit Mitternacht noch kein neuer Aufruf
    den Bucket zurückgesetzt hat."""
    try:
        stored = json.loads(_meta_get('tui_call_count') or '{}')
    except (TypeError, ValueError):
        stored = {}
    return stored.get('count', 0) if stored.get('date') == time.strftime('%Y-%m-%d') else 0


def _prompt_instructions(feature: str, default: str) -> str:
    """Effektiver Instruktions-Textblock für ein anpassbares KI-Feature
    ('advisor'/'compare'): Custom-Text aus `meta`, falls Checkbox aktiv UND
    Text nicht leer — sonst die Standard-Vorlage."""
    if _meta_get(f'custom_prompt_{feature}_enabled') != '1':
        return default
    return (_meta_get(f'custom_prompt_{feature}_text') or '').strip() or default


def _log_event(offer_id: int, type_: str, text: str, ts: int | None = None) -> None:
    """Speichert ein Ereignis (für Marker im Verlauf-Diagramm und Hinweiszeilen im
    Verlauf). `ts` explizit setzen, wenn das Ereignis zu einem konkreten Messpunkt
    gehört — sonst landet es Sekunden nach diesem und die Verlaufstabelle ordnete
    es dem nächsten (späteren) Messpunkt zu."""
    try:
        with db() as con:
            con.execute('INSERT INTO offer_events (offer_id, ts, type, text) VALUES (?,?,?,?)',
                        (offer_id, int(ts if ts is not None else time.time()), type_, text))
    except Exception as e:
        log.warning("Event #%d (%s) nicht gespeichert: %s", offer_id, type_, e)


def _room_change_text(offer: dict, res: dict) -> str:
    """Ereignistext, wenn ein Abruf einen ANDEREN Zimmertyp liefert als zuletzt
    gespeichert — leerer String, wenn nicht.

    Das passiert ohne Zutun: Ein Angebot ohne fixiertes Zimmer verfolgt immer das
    **günstigste** Zimmer. Ist das ausgebucht, rückt das nächstteurere nach — der
    Preis springt, obwohl sich am Markt nichts bewegt hat. Bisher stand dieser
    Wechsel nirgends, der Sprung sah aus wie eine reine Preiserhöhung.

    Bei der Erstbefüllung (vorher kein Zimmer gespeichert) wird bewusst nichts
    gemeldet, ebenso bei fehlgeschlagenem Abruf (dann steht in `res` kein Zimmer)."""
    if not res.get('ok'):
        return ''
    old_room = (offer.get('room') or '').strip()
    new_room = (res.get('room') or '').strip()
    if not old_room or not new_room or old_room == new_room:
        return ''
    return f"Zimmer gewechselt: {old_room} → {new_room}"


def _check_api_alarm(res: dict) -> None:
    """Meldet, wenn ein KRITISCHER TUI-Endpunkt im Selbsttest ausfällt (TUI hat evtl. die
    API geändert) — und gibt Entwarnung, sobald wieder alles läuft. Zustand persistent."""
    global _api_down_notified
    if not load_config().get('notify_api_errors', True):
        return
    bad = [c['name'] for c in res.get('checks', []) if c.get('critical') and not c['ok']]
    was_down = _meta_get('api_down') == '1'
    if bad and not was_down:
        _api_down_notified = True
        _meta_set('api_down', '1')
        names = ', '.join(bad)
        log.warning("⚠ API-Alarm: kritische Endpunkte gestört: %s → Benachrichtigung", names)
        _notify_ha("⚠ TUIWatch: TUI-API gestört",
                   f"Kritische TUI-Endpunkte antworten nicht: {names}.\nPreisprüfungen "
                   f"schlagen vermutlich fehl — evtl. hat TUI die API geändert.", "api")
        _notify_telegram(f"⚠ <b>TUI-API gestört</b>\nKritische Endpunkte: {names}\n"
                         f"Preisprüfungen schlagen vermutlich fehl.")
    elif not bad and was_down:
        _api_down_notified = False
        _meta_set('api_down', '0')
        log.info("✅ API-Entwarnung: alle Endpunkte wieder OK → Benachrichtigung")
        _notify_ha("✅ TUIWatch: TUI-API wieder OK",
                   "Alle kritischen TUI-Endpunkte antworten wieder.", "api")
        _notify_telegram("✅ <b>TUI-API wieder OK</b>")


# ── Scraping-Worker ────────────────────────────────────────────────────────────

def check_offer(offer_id: int) -> None:
    """Prüft ein Angebot (Playwright) und speichert einen Messpunkt."""
    with _checking_lock:
        if offer_id in _checking:
            return
        _checking.add(offer_id)
    try:
        with db() as con:
            offer = con.execute('SELECT * FROM offers WHERE id=?', (offer_id,)).fetchone()
            prev_row = con.execute(
                'SELECT ts, price FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
                'ORDER BY ts DESC LIMIT 1', (offer_id,)).fetchone()
            prev_vac = con.execute(
                'SELECT vac_ok FROM price_history WHERE offer_id=? AND vac_ok IS NOT NULL '
                'ORDER BY ts DESC LIMIT 1', (offer_id,)).fetchone()
            # Zimmerwechsel seit dem letzten Preis-Check? Dann macht dessen Preisschritt
            # keine Marktbewegung, sondern nur einen anderen Zimmertyp/-preis sichtbar —
            # für den Markttrend (`price_moves`) muss die Zählung neu beginnen. `>=`
            # statt `>`: ts ist nur sekundengenau, ein schneller Zimmerwechsel direkt
            # nach dem ersten Check (typisch: Tracken → sofort Zimmerauswahl-Dialog)
            # landet oft in derselben Sekunde wie der vorherige Preis-Check.
            #
            # Nur `type='room'` (von Hand gewähltes Zimmer): der AUTOMATISCHE Wechsel
            # (`room_auto`, günstigstes Zimmer ausgebucht) hängt genau am Zeitstempel
            # seines eigenen Messpunkts und wird dort direkt über `room_switch`
            # berücksichtigt — mit `>=` würde er sonst auch noch den nächsten,
            # regulären Preisschritt aus dem Markttrend werfen.
            manual_room = bool(prev_row) and bool(con.execute(
                "SELECT 1 FROM offer_events WHERE offer_id=? AND type='room' AND ts>=? LIMIT 1",
                (offer_id, prev_row['ts'])).fetchone())
            room_changed = manual_room
        if not offer:
            return
        offer = dict(offer)
        if offer.get('archived'):
            log.info("Angebot #%d ist archiviert – keine Live-Abfrage", offer_id)
            return
        prev_price = prev_row['price'] if prev_row else None
        url = offer['url']
        name = offer.get('label') or offer.get('hotel') or hotel_from_url(url) or f"#{offer_id}"
        log.info("Prüfe Angebot #%d: %s …", offer_id, name)

        # bis zu 2 Versuche (gegen sporadische Timeouts/Bot-Drosselung)
        # Gepäck + Zahlungskonditionen sind quasi-statisch → nur holen, solange
        # sie am Angebot noch fehlen (je 1–2 zusätzliche Requests)
        need_extras = not (offer.get('luggage') and offer.get('deposit_pct'))
        res = {}
        for attempt in (1, 2):
            with _scrape_lock:
                res = fetch_price(url, extras=need_extras,
                                  flight_pin=offer.get('flight_pin') or '',
                                  verbose=_verbose())
            if res.get('ok'):
                break
            if res.get('detail'):
                log.error("Angebot #%d (%s) Versuch %d: %s", offer_id, name, attempt, res['detail'])
            if attempt == 1:
                time.sleep(3)

        ts = int(time.time())
        # Zimmerwechsel ohne Zutun (günstigstes Zimmer ausgebucht → nächstes rückt
        # nach): als Ereignis festhalten und den Preisschritt aus dem Markttrend
        # heraushalten — er zeigt einen anderen Zimmertyp, keine Marktbewegung.
        room_switch = _room_change_text(offer, res)
        if room_switch:
            room_changed = True
        avail = res.get('available')
        vac_status = res.get('vac_status') or ''
        vac_ok = None if not vac_status else (1 if vac_status == 'OK' else 0)
        with db() as con:
            con.execute(
                'INSERT INTO price_history (offer_id, ts, price, old_price, discount, available, ok, note, '
                'price_hotel, price_flight_out, price_flight_ret, vac_ok) '
                'VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                (offer_id, ts, res.get('price'), res.get('old_price'), res.get('discount'),
                 (1 if avail else 0) if avail is not None else None,
                 1 if res.get('ok') else 0, res.get('note', ''),
                 res.get('price_hotel'), res.get('price_flight_out'),
                 res.get('price_flight_ret'), vac_ok))
            for col in ('hotel', 'details', 'room', 'board', 'dep_airport', 'flight_out',
                        'flight_ret', 'location', 'city', 'region', 'country',
                        'pdf_url', 'cancellation', 'stars', 'rating',
                        'rating_count', 'recommendation', 'total_price',
                        'travellers_count', 'return_date',
                        'booking_code', 'room_booking_code',
                        'last_booked', 'deposit_pct', 'final_payment_date'):
                if res.get(col) is not None and res.get(col) != '':
                    con.execute(f'UPDATE offers SET {col}=? WHERE id=?', (res[col], offer_id))
            if res.get('luggage'):
                con.execute('UPDATE offers SET luggage=? WHERE id=?',
                            (json.dumps(res['luggage'], ensure_ascii=False), offer_id))
            # Flugvarianten je Abruf ersetzen (nicht mergen) — verschwundene Varianten
            # sollen auch aus der Anzeige verschwinden. Nur der API-Pfad liefert sie;
            # beim Browser-Fallback bleibt der letzte Stand stehen.
            if res.get('flight_options') is not None:
                con.execute('UPDATE offers SET flight_options=? WHERE id=?',
                            (json.dumps(res['flight_options'], ensure_ascii=False), offer_id))
            if res.get('ok') and res.get('price') is not None and prev_price and not room_changed:
                pct = (res['price'] - prev_price) / prev_price * 100
                region = res.get('region') or offer.get('region') or ''
                country = res.get('country') or offer.get('country') or ''
                ret_date = res.get('return_date') or offer.get('return_date') or ''
                months_out = _months_out(ret_date, duration_from_url(url), ts)
                con.execute(
                    'INSERT INTO price_moves (ts, region, country, months_out, pct_change, '
                    'offer_ref) VALUES (?,?,?,?,?,?)',
                    (ts, region, country, months_out, pct, offer_id))

        if room_switch:
            # Zeitstempel des Messpunkts, damit der Hinweis in der Verlaufstabelle
            # genau an dem Preis hängt, der durch den Wechsel entstanden ist.
            _log_event(offer_id, 'room_auto', room_switch, ts=ts)
            log.info("Angebot #%d (%s): %s", offer_id, name, room_switch)

        if res.get('ok') and res.get('flight_pin_missed') and offer.get('flight_pin'):
            # Fixierte Flugvariante ist aus dem Angebot verschwunden → Fixierung lösen
            # (sonst würde bei jedem Poll erneut gemeldet) und wieder günstigster Flug.
            with db() as con:
                con.execute("UPDATE offers SET flight_pin='' WHERE id=?", (offer_id,))
            _log_event(offer_id, 'flight',
                       'Fixierter Flug nicht mehr im Angebot → wieder günstigster Flug')
            log.warning("Angebot #%d (%s): fixierte Flugvariante entfallen → "
                        "Fixierung gelöst", offer_id, name)

        if res.get('ok'):
            # Bestätigte Buchungsdetails speichern + Änderungen melden (Flugzeiten,
            # Errata, Kontingent, Badges) — Erstbefüllung bleibt still
            try:
                _check_booking_changes(offer, res, notify=not manual_room)
            except Exception as e:
                log.warning("Buchungsdetail-Vergleich #%d fehlgeschlagen: %s", offer_id, e)
            extra = []
            if res.get('travellers_count') and res['travellers_count'] > 1 and res.get('total_price'):
                extra.append(f"Gesamt {res['total_price']:.0f} €")
            if res.get('available') is not None:
                extra.append('verfügbar' if res['available'] else 'nicht verfügbar')
            log.info("Angebot #%d (%s): %.0f € pro Person%s [%s]", offer_id, name, res['price'],
                     (' · ' + ' · '.join(extra)) if extra else '', res.get('source', '?'))
            if prev_price is not None and res['price'] != prev_price:
                log.info("Angebot #%d (%s): Preis %s → %.0f € (%+.0f €)", offer_id, name,
                         f"{prev_price:.0f}", res['price'], res['price'] - prev_price)
            if offer.get('history_only'):
                # Nur Verlauf/Kalender pflegen, keine Benachrichtigungen — siehe
                # _check_cheaper_date (force_refresh sorgt für tägliche Kalenderdaten,
                # da history_only-Angebote ohnehin nur 1×/Tag geprüft werden).
                if res.get('price'):
                    _check_cheaper_date(offer, res['price'], force_refresh=True, notify=False)
            elif manual_room:
                # Zimmer gerade von Hand gewechselt: der vorige Preis, der Kalender und
                # der Verfügbarkeitsstatus gehören zu einem anderen Zimmer. Keine
                # Preis-/Termin-/„wieder verfügbar“-Meldungen, nur den Stand still
                # nachziehen; ab dem nächsten Check wird normal gemeldet.
                log.info("Angebot #%d (%s): Zimmer von Hand gewechselt — keine "
                         "Benachrichtigung für diesen Check", offer_id, name)
                _fail_notified.discard(offer_id)
                _vac_notified.discard(offer_id)
                _clear_error_alarm(offer)
                if res.get('price'):
                    _check_cheaper_date(offer, res['price'], force_refresh=True, notify=False)
            else:
                _maybe_notify(offer, prev_price, res.get('price'), offer.get('target_price'),
                              room_switch=room_switch)
                _clear_error_alarm(offer)
                _check_vacancy_alarm(offer, vac_status,
                                     prev_vac['vac_ok'] if prev_vac else None)
                if load_config().get('notify_cheaper_date', True) and res.get('price'):
                    # Preis geändert? Dann Kalender sofort neu abrufen statt bis zu
                    # 7 Tage auf den nächsten TTL-Ablauf zu warten (siehe
                    # _check_cheaper_date) — Kalender soll mit dem aktuellen Preis
                    # Schritt halten, nicht tagealt hinterherhinken.
                    price_changed = prev_price is not None and res['price'] != prev_price
                    _check_cheaper_date(offer, res['price'], force_refresh=price_changed)
                if res.get('price') and offer.get('booked_price'):
                    _check_booked_drop(offer, res['price'])
            # Hotelbild einmalig nachladen (nur wenn noch keins vorhanden)
            if not offer.get('image_url'):
                try:
                    with _scrape_lock:
                        img = fetch_hotel_image(url, verbose=_verbose())
                    if img:
                        with db() as con:
                            con.execute('UPDATE offers SET image_url=? WHERE id=?',
                                        (img, offer_id))
                        log.info("Angebot #%d: Hotelbild gespeichert", offer_id)
                except Exception as e:
                    log.warning("Hotelbild #%d nicht abrufbar: %s", offer_id, e)
        elif (res.get('note') or '').startswith('Kein Angebot'):
            # kein Crash, sondern ausgebucht/kein Treffer im Zeitraum → gelb
            log.warning("Angebot #%d (%s): kein Angebot im Zeitraum", offer_id, name)
            if offer.get('history_only'):
                _auto_pause_on_error_streak(offer, _error_streak(offer_id))
            else:
                _check_error_alarm(offer)
        else:
            # echter Abruf-Fehler → rot (Detail steht ggf. schon oben im Log)
            log.error("Angebot #%d (%s): Abruf fehlgeschlagen – %s", offer_id, name, res.get('note'))
            if offer.get('history_only'):
                _auto_pause_on_error_streak(offer, _error_streak(offer_id))
            else:
                _check_error_alarm(offer)
    except Exception as e:
        log.error("check_offer(#%d) Fehler: %s", offer_id, e)
    finally:
        with _checking_lock:
            _checking.discard(offer_id)
    push_ha_sensors(only=offer_id)


def check_all(reason: str = '') -> None:
    with db() as con:
        ids = [r['id'] for r in con.execute(
            'SELECT id FROM offers WHERE COALESCE(paused,0)=0 '
            'AND COALESCE(archived,0)=0 ORDER BY id').fetchall()]
    if ids:
        log.info("Prüfe %d Angebot(e)%s", len(ids), f' ({reason})' if reason else '')
    for oid in ids:
        check_offer(oid)


# ── Pro-Person-Vergleich (on-demand, nicht persistiert) ─────────────────────────

def _run_compare(offer_id: int) -> None:
    """Ruft dasselbe Angebot live für die aktuelle Reisendenzahl und für 2 Personen
    ab (bei aktuell=2: 2 ↔ 1) und speichert das Ergebnis in compare_cache (DB),
    damit es erhalten bleibt und nicht bei jedem Öffnen neu abgefragt wird."""
    try:
        with db() as con:
            offer = con.execute('SELECT url FROM offers WHERE id=?', (offer_id,)).fetchone()
        if not offer:
            with _compare_lock:
                _compare_state[offer_id] = {'status': 'error', 'note': 'Angebot nicht gefunden'}
            return
        url = offer['url']
        base = travellers_from_url(url)
        counts = sorted({base, 2} if base != 2 else {2, 1})
        rows = []
        for n in counts:
            target = with_travellers(url, n)
            with _scrape_lock:
                res = fetch_price(target, check_availability=False, verbose=_verbose())
            if not res.get('ok'):
                # Fallback: fester Zimmercode kann eine andere Belegung verhindern
                with _scrape_lock:
                    res = fetch_price(without_room_code(target),
                                      check_availability=False, verbose=_verbose())
            price = res.get('price')
            rows.append({
                'travellers': n,
                'ok': bool(res.get('ok') and price is not None),
                'price': price,
                'total': round(price * n) if price is not None else None,
                'is_base': n == base,
                'note': '' if res.get('ok') else 'nicht abrufbar',
            })
        with db() as con:
            con.execute('INSERT OR REPLACE INTO compare_cache (offer_id, ts, base, rows) '
                        'VALUES (?,?,?,?)',
                        (offer_id, int(time.time()), base, json.dumps(rows)))
        with _compare_lock:
            _compare_state.pop(offer_id, None)
        log.info("Vergleich #%d fertig: %s", offer_id,
                 ', '.join(f"{r['travellers']}P={r['price']}" for r in rows))
    except Exception as e:
        log.error("Vergleich #%d Fehler: %s", offer_id, e)
        with _compare_lock:
            _compare_state[offer_id] = {'status': 'error', 'note': 'Vergleich fehlgeschlagen'}


def _compare_payload(offer_id: int) -> dict:
    """Aktueller Vergleichszustand: laufend / Fehler / gespeichertes Ergebnis / leer."""
    with _compare_lock:
        st = dict(_compare_state.get(offer_id) or {})
    if st.get('status') == 'running':
        return {'status': 'running', 'rows': []}
    with db() as con:
        row = con.execute('SELECT ts, base, rows FROM compare_cache WHERE offer_id=?',
                          (offer_id,)).fetchone()
    if row:
        out = {'status': 'done', 'ts': row['ts'], 'base': row['base'],
               'rows': _json_loads_safe(row['rows'], [])}
    else:
        out = {'status': 'idle', 'rows': []}
    if st.get('status') == 'error':
        out['error'] = st.get('note', 'Vergleich fehlgeschlagen')
    return out


# ── Nächte-Vergleich (on-demand, gespeichert) ───────────────────────────────────

NIGHTS_SPAN_MAX = 7  # max. Spanne ±N (begrenzt die Anzahl Live-Abfragen pro Lauf)


def _run_nights(offer_id: int, span: int) -> None:
    """Ruft dasselbe Angebot live für benachbarte Reisedauern ab (Basis ±span Nächte)
    und speichert das Ergebnis in nights_cache. So sieht man, ob eine Nacht kürzer/
    länger deutlich günstiger ist (pro Person und pro Nacht). Manche Dauern liefern
    kein Angebot (nicht an jedem Tag gibt es Flüge)."""
    try:
        with db() as con:
            offer = con.execute('SELECT url FROM offers WHERE id=?', (offer_id,)).fetchone()
        if not offer:
            with _nights_lock:
                _nights_state[offer_id] = {'status': 'error', 'note': 'Angebot nicht gefunden'}
            return
        url = offer['url']
        base = duration_from_url(url)
        if not base:
            with _nights_lock:
                _nights_state[offer_id] = {'status': 'error', 'note': 'Reisedauer unbekannt'}
            return
        travellers = travellers_from_url(url)
        # Basis + ±span Nächte, nie unter 2 Nächten, dedupliziert + sortiert
        nights_set = {base}
        for d in range(1, span + 1):
            if base - d >= 2:
                nights_set.add(base - d)
            nights_set.add(base + d)
        order = sorted(nights_set)
        total = len(order)
        with _nights_lock:
            _nights_state[offer_id] = {'status': 'running', 'done': 0, 'total': total}
        rows = []
        for i, n in enumerate(order):
            with _scrape_lock:
                res = fetch_price(with_duration(url, n),
                                  check_availability=False, verbose=_verbose())
            if not res.get('ok'):
                # Fallback: fester Zimmercode kann eine andere Dauer verhindern
                with _scrape_lock:
                    res = fetch_price(without_room_code(with_duration(url, n)),
                                      check_availability=False, verbose=_verbose())
            price = res.get('price')
            ok = bool(res.get('ok') and price is not None)
            note = '' if ok else 'nicht abrufbar'
            # TUI liefert bei nicht buchbarer Dauer das nächstliegende Angebot (z. B.
            # immer das 7-Nächte-Paket). Nur akzeptieren, wenn die tatsächliche Dauer
            # der angefragten entspricht — sonst gibt es für n kein Angebot.
            actual = res.get('nights_num')
            if ok and actual is not None and actual != n:
                ok = False
                price = None
                note = 'nicht abrufbar'
            rows.append({
                'nights': n,
                'ok': ok,
                'price': price,
                'per_night': round(price / n) if ok and n else None,
                'total': round(price * travellers) if ok else None,
                'is_base': n == base,
                'note': note,
            })
            with _nights_lock:
                _nights_state[offer_id] = {'status': 'running', 'done': i + 1,
                                           'total': total}
        with db() as con:
            con.execute('INSERT OR REPLACE INTO nights_cache (offer_id, ts, base, span, rows) '
                        'VALUES (?,?,?,?,?)',
                        (offer_id, int(time.time()), base, span, json.dumps(rows)))
        with _nights_lock:
            _nights_state.pop(offer_id, None)
        log.info("Nächte-Vergleich #%d fertig (Basis %d N, ±%d): %s", offer_id, base, span,
                 ', '.join(f"{r['nights']}N={r['price']}" for r in rows if r['ok']) or 'keine Treffer')
    except Exception as e:
        log.error("Nächte-Vergleich #%d Fehler: %s", offer_id, e)
        with _nights_lock:
            _nights_state[offer_id] = {'status': 'error', 'note': 'Nächte-Vergleich fehlgeschlagen'}


def _nights_payload(offer_id: int) -> dict:
    """Aktueller Zustand: laufend / Fehler / gespeichertes Ergebnis / leer."""
    with _nights_lock:
        st = dict(_nights_state.get(offer_id) or {})
    if st.get('status') == 'running':
        return {'status': 'running', 'rows': [],
                'done': st.get('done', 0), 'total': st.get('total', 0)}
    with db() as con:
        row = con.execute('SELECT ts, base, span, rows FROM nights_cache WHERE offer_id=?',
                          (offer_id,)).fetchone()
    if row:
        out = {'status': 'done', 'ts': row['ts'], 'base': row['base'],
               'span': row['span'], 'rows': _json_loads_safe(row['rows'], [])}
    else:
        out = {'status': 'idle', 'rows': []}
    if st.get('status') == 'error':
        out['error'] = st.get('note', 'Nächte-Vergleich fehlgeschlagen')
    return out


# ── Check24-Vergleich (on-demand, gespeichert) ──────────────────────────────────

def _run_check24_compare(offer_id: int) -> None:
    """Ruft den gepinnten Check24-Hotel-Link live ab (Playwright, siehe
    check24_client.py) und speichert das Ergebnis in check24_cache (DB). Läuft im
    Hintergrund-Thread, analog zu _run_compare()/_run_nights()."""
    try:
        with db() as con:
            o = con.execute(
                'SELECT url, check24_hotel_id, room, board, details, dep_airport, flight_out, return_date'
                ' FROM offers WHERE id=?', (offer_id,)).fetchone()
            last = con.execute(
                'SELECT price FROM price_history WHERE offer_id=? ORDER BY ts DESC LIMIT 1',
                (offer_id,)).fetchone()
        tui_price = last['price'] if last else None
        if not o:
            with _check24_lock:
                _check24_state[offer_id] = {'status': 'error', 'note': 'Angebot nicht gefunden'}
            return
        if not o['check24_hotel_id']:
            with _check24_lock:
                _check24_state[offer_id] = {'status': 'error', 'note': 'Kein Check24-Hotel verknüpft'}
            return
        q = {k: v[0] for k, v in parse_qs(urlparse(o['url']).query).items()}
        # URL-Parameter startDate/endDate/departureAirports sind das (ggf. flexible)
        # Such-Zeitfenster, NICHT das tatsächlich gebuchte Datum -- bei einer
        # mehrmonatigen Flex-Suche kommen so absurde Check24-Anfragen raus (z.B.
        # 20.07.-17.10. statt der echten 7 Nächte ab 06.12.). Die echten Werte
        # stehen in flight_out, details ("... Nächte ab DD.MM.YYYY") und
        # return_date/dep_airport. Check24 rechnet ab dem Abflugtag, details nennt
        # aber den Anreisetag im Hotel: bei Nachtflug wäre es eine Nacht zu wenig.
        m = (re.search(r'(\d{1,2}\.\d{2}\.\d{4})', o['flight_out'] or '')
             or re.search(r'ab (\d{2}\.\d{2}\.\d{4})', o['details'] or ''))
        departure_date = (_iso_date(m.group(1)) if m else None) or q.get('startDate', '')
        return_date = o['return_date'] or q.get('endDate', '')
        am = re.search(r'\(([A-Z]{3})\)', o['dep_airport'] or '')
        airport = am.group(1) if am else (q.get('departureAirports', '') or '').split(',')[0]
        query = {'departure_date': departure_date, 'return_date': return_date,
                 'airport': airport, 'room_hint': o['room'] or '', 'board_hint': o['board'] or ''}
        res = None
        for attempt in range(2):
            with _check24_scrape_lock:
                res = check24_client.fetch_offers(
                    o['check24_hotel_id'], departure_date, return_date,
                    airport, room_hint=o['room'] or '', board_hint=o['board'] or '',
                    verbose=_verbose())
            if res is not None:
                break
            time.sleep(3)
        if res is None:
            with _check24_lock:
                _check24_state[offer_id] = {'status': 'error', 'note': 'Check24 nicht erreichbar'}
            return
        with db() as con:
            con.execute('INSERT OR REPLACE INTO check24_cache (offer_id, ts, query, tui_price, rows, offer_url) '
                        'VALUES (?,?,?,?,?,?)',
                        (offer_id, int(time.time()), json.dumps(query, ensure_ascii=False),
                         tui_price, json.dumps(res.get('rows', [])), res.get('offer_url', '')))
        with _check24_lock:
            _check24_state.pop(offer_id, None)
        log.info("Check24-Vergleich #%d fertig: %d Angebot(e), Hinweis=%s",
                 offer_id, len(res.get('rows', [])), res.get('note') or '-')
    except Exception as e:
        log.error("Check24-Vergleich #%d Fehler: %s", offer_id, e)
        with _check24_lock:
            _check24_state[offer_id] = {'status': 'error', 'note': 'Check24-Vergleich fehlgeschlagen'}


def _check24_payload(offer_id: int) -> dict:
    """Aktueller Zustand: laufend / Fehler / gespeichertes Ergebnis / leer."""
    with _check24_lock:
        st = dict(_check24_state.get(offer_id) or {})
    if st.get('status') == 'running':
        return {'status': 'running', 'rows': []}
    with db() as con:
        row = con.execute('SELECT ts, query, tui_price, rows, offer_url FROM check24_cache WHERE offer_id=?',
                          (offer_id,)).fetchone()
    if row:
        out = {'status': 'done', 'ts': row['ts'], 'query': _json_loads_safe(row['query'], {}),
               'tui_price': row['tui_price'], 'rows': _json_loads_safe(row['rows'], []),
               'offer_url': row['offer_url'] or ''}
    else:
        out = {'status': 'idle', 'rows': []}
    if st.get('status') == 'error':
        out['error'] = st.get('note', 'Check24-Vergleich fehlgeschlagen')
    return out


# ── TUI-Aktionscodes (öffentlich, ohne Login) ───────────────────────────────────

def _store_aktionscodes(codes: list, ts: int, info: dict | None = None) -> list:
    """Codes (nach Wert+Art) in aktionscode_state ablegen und die **neu erschienenen**
    zurückgeben. „Neu" = vorher nicht aktiv — deckt den täglichen Datumswechsel im Code ab
    und meldet erneut, wenn eine beendete Aktion später wiederkommt. Ohne Netz testbar.

    Parallel wächst `aktionscode_history`: je Aktionszeitraum eine Zeile mit Beginn,
    letztem Sichtungszeitpunkt und Ende — so bleibt „300 € vom 10.08. bis 17.08."
    erhalten, auch wenn dieselbe Aktion später mit neuem Datum wiederkommt."""
    info = info or {}
    keys_now, new = set(), []
    with db() as con:
        for c in codes:
            key = f"{c.get('kind', '')}|{c.get('value')}"
            keys_now.add(key)
            row = con.execute('SELECT active FROM aktionscode_state WHERE ckey=?',
                              (key,)).fetchone()
            if row is None:
                con.execute('INSERT INTO aktionscode_state (ckey, code, value, kind, active, '
                            'first_seen, last_seen) VALUES (?,?,?,?,1,?,?)',
                            (key, c.get('code') or '', c.get('value'), c.get('kind') or '', ts, ts))
                new.append(c)
            elif not row['active']:
                con.execute('UPDATE aktionscode_state SET code=?, active=1, last_seen=? '
                            'WHERE ckey=?', (c.get('code') or '', ts, key))
                new.append(c)
            else:
                con.execute('UPDATE aktionscode_state SET code=?, last_seen=? WHERE ckey=?',
                            (c.get('code') or '', ts, key))
            # Historie: laufenden Zeitraum verlängern oder einen neuen beginnen
            open_row = con.execute('SELECT id FROM aktionscode_history WHERE ckey=? '
                                   'AND end_ts IS NULL ORDER BY start_ts DESC LIMIT 1',
                                   (key,)).fetchone()
            if open_row is None:
                con.execute('INSERT INTO aktionscode_history (ckey, code, value, kind, '
                            'start_ts, last_seen, booking_until, travel_period) '
                            'VALUES (?,?,?,?,?,?,?,?)',
                            (key, c.get('code') or '', c.get('value'), c.get('kind') or '',
                             ts, ts, info.get('booking_until') or '',
                             info.get('travel_period') or ''))
            else:
                con.execute('UPDATE aktionscode_history SET code=?, last_seen=?, '
                            'booking_until=COALESCE(NULLIF(?, \'\'), booking_until), '
                            'travel_period=COALESCE(NULLIF(?, \'\'), travel_period) '
                            'WHERE id=?',
                            (c.get('code') or '', ts, info.get('booking_until') or '',
                             info.get('travel_period') or '', open_row['id']))
        # nicht mehr vorhandene Aktionen inaktiv setzen → später erneut meldbar
        for r in con.execute('SELECT ckey FROM aktionscode_state WHERE active=1').fetchall():
            if r['ckey'] not in keys_now:
                con.execute('UPDATE aktionscode_state SET active=0 WHERE ckey=?', (r['ckey'],))
        # ... und den zugehörigen Zeitraum in der Historie abschließen
        con.execute('UPDATE aktionscode_history SET end_ts=last_seen WHERE end_ts IS NULL '
                    'AND ckey NOT IN (SELECT ckey FROM aktionscode_state WHERE active=1)')
    return new


def _aktionscodes_history(limit: int = 60) -> list:
    """Vergangene und laufende Aktionszeiträume, neueste zuerst.
    running=True, solange der Code aktuell noch angezeigt wird."""
    with db() as con:
        rows = con.execute('SELECT code, value, kind, start_ts, last_seen, end_ts, '
                           'booking_until, travel_period FROM aktionscode_history '
                           'ORDER BY start_ts DESC, id DESC LIMIT ?',
                           (max(1, min(500, int(limit or 60))),)).fetchall()
    return [{'code': r['code'], 'value': r['value'], 'kind': r['kind'],
             'start_ts': r['start_ts'], 'last_seen': r['last_seen'],
             'end_ts': r['end_ts'], 'running': r['end_ts'] is None,
             'booking_until': r['booking_until'], 'travel_period': r['travel_period']}
            for r in rows]


def _push_aktionscodes_sensor(codes: list, info: dict) -> None:
    """Meldet HA einen Binär-Sensor: 'on', solange aktuell TUI-Aktionscodes verfügbar
    sind (Codes als Liste in den Attributen), sonst 'off'."""
    if not _ha_enabled():
        return
    attrs = {
        'friendly_name': 'TUIWatch Aktionscodes', 'icon': 'mdi:ticket-percent',
        'device_class': 'occupancy',
        'count': len(codes),
        'coupons': [{'code': c.get('code') or '', 'value': c.get('value'),
                     'kind': c.get('kind') or ''} for c in codes],
    }
    if info.get('booking_until'):
        attrs['booking_until'] = info['booking_until']
    if info.get('travel_period'):
        attrs['travel_period'] = info['travel_period']
    try:
        _ha_post('states/binary_sensor.tuiwatch_aktionscodes',
                 {'state': 'on' if codes else 'off', 'attributes': attrs})
    except Exception as e:
        log.warning("HA-Aktionscode-Sensor aktualisieren fehlgeschlagen: %s", e)


def _notify_aktionscodes(new: list, info: dict) -> None:
    lines = [f"• {c.get('value')} € — Code {c.get('code')}"
             + (f" ({c['kind']})" if c.get('kind') else '') for c in new]
    extra = []
    if info.get('booking_until'):
        extra.append(f"buchbar bis {info['booking_until']}")
    if info.get('travel_period'):
        extra.append(f"Reisezeitraum {info['travel_period']}")
    body = "\n".join(lines) + ("\n" + " · ".join(extra) if extra else "")
    head = f"{len(new)} neue TUI-Aktionscodes" if len(new) != 1 else "Neuer TUI-Aktionscode"
    _notify_ha(f"🎟 {head}", body, "aktionscodes")
    _notify_telegram(f"🎟 <b>{head}</b>\n{body}")


def _run_aktionscodes() -> None:
    """Aktionscodes abrufen, speichern, neue melden. Läuft im Hintergrund-Thread."""
    with _aktion_lock:
        if _aktion_state.get('running'):
            return
        _aktion_state.clear()
        _aktion_state['running'] = True
    try:
        res = fetch_aktionscodes(verbose=_verbose())
    except Exception as e:
        res = {'ok': False, 'error': f'{type(e).__name__}: {e}'}
    ts = int(time.time())
    _meta_set('aktion_checked', str(ts))
    if not res.get('ok'):
        log.warning("Aktionscode-Abruf fehlgeschlagen: %s", res.get('error'))
        with _aktion_lock:
            _aktion_state.clear()
            _aktion_state.update({'error': res.get('error') or 'Abruf fehlgeschlagen', 'ts': ts})
        return
    cfg = load_config()
    try:
        min_val = int(cfg.get('aktionscode_min', 0) or 0)
    except (TypeError, ValueError):
        min_val = 0
    codes = [c for c in (res.get('codes') or []) if (c.get('value') or 0) >= min_val]
    info = {'booking_until': res.get('booking_until', ''),
            'travel_period': res.get('travel_period', '')}
    _meta_set('aktion_last', json.dumps({'ts': ts, 'codes': codes, **info}, ensure_ascii=False))
    _push_aktionscodes_sensor(codes, info)
    new = _store_aktionscodes(codes, ts, info)
    if new and cfg.get('notify_aktionscodes', True):
        try:
            _notify_aktionscodes(new, info)
        except Exception as e:
            log.error("Aktionscode-Benachrichtigung fehlgeschlagen: %s", e)
    log.info("Aktionscode-Abruf: %d Codes, %d neu", len(codes), len(new))
    with _aktion_lock:
        _aktion_state.clear()
        _aktion_state['ts'] = ts


def _push_aktionscodes_sensor_from_cache() -> None:
    """Sensor aus dem letzten gespeicherten Abruf erneut an HA melden (kein Netz-Fetch).
    Ein HA-Neustart (nicht der des Add-ons) wirft den Sensor aus HAs State-Machine —
    erst ein erneutes Setzen bringt ihn zurück. Läuft daher per Timer alle 2 Minuten,
    nicht nur einmalig beim Add-on-Start."""
    try:
        last = json.loads(_meta_get('aktion_last', '') or '{}')
    except Exception:
        return
    if not last:
        return
    info = {'booking_until': last.get('booking_until', ''),
            'travel_period': last.get('travel_period', '')}
    _push_aktionscodes_sensor(last.get('codes') or [], info)


def _maybe_check_aktionscodes() -> None:
    """Aktionscodes höchstens alle `aktionscode_interval` Sekunden prüfen (Standard 6 h)."""
    with _aktion_lock:
        if _aktion_state.get('running'):
            return
    try:
        interval = int(load_config().get('aktionscode_interval', 21600) or 21600)
    except (TypeError, ValueError):
        interval = 21600
    try:
        last = int(_meta_get('aktion_checked', 0) or 0)
    except (TypeError, ValueError):
        last = 0
    if time.time() - last >= max(1800, interval):
        _run_aktionscodes()


def _aktionscodes_payload() -> dict:
    with _aktion_lock:
        st = dict(_aktion_state)
    try:
        last = json.loads(_meta_get('aktion_last', '') or '{}')
    except Exception:
        last = {}
    return {
        'running': bool(st.get('running')),
        'error': st.get('error'),
        'ts': last.get('ts') or (int(_meta_get('aktion_checked', 0) or 0) or None),
        'codes': last.get('codes') or [],
        'booking_until': last.get('booking_until', ''),
        'travel_period': last.get('travel_period', ''),
        'history': _aktionscodes_history(),
    }


@app.route('/api/aktionscodes', methods=['GET'])
def api_aktionscodes_get():
    if (err := _require_api()):
        return err
    return jsonify(_aktionscodes_payload())


@app.route('/api/aktionscodes', methods=['POST'])
def api_aktionscodes_check():
    if (err := _require_api()):
        return err
    with _aktion_lock:
        if _aktion_state.get('running'):
            return jsonify({'started': True, 'already': True})
    _spawn(_run_aktionscodes)
    return jsonify({'started': True})


def _history_only_wait_seconds(oid: int, last_ts: int, now: int) -> int:
    """Sekunden bis zum nächsten fixen Preisverlauf-Check: täglich um HISTORY_ONLY_HOUR
    Uhr (lokale Zeit) + ein individueller, stabiler Offset je Angebot (oid % Spread) —
    verteilt die Checks über HISTORY_ONLY_SPREAD_MIN Minuten statt alle exakt zur
    selben Sekunde auszulösen. <=0 bedeutet: jetzt fällig."""
    dt = datetime.fromtimestamp(now)
    slot = dt.replace(hour=HISTORY_ONLY_HOUR, minute=0, second=0, microsecond=0) \
        + timedelta(minutes=oid % HISTORY_ONLY_SPREAD_MIN)
    slot_ts = int(slot.timestamp())
    if last_ts >= slot_ts:
        slot_ts += 86400  # heutiger Slot wurde schon geprüft → morgiger Slot
    return slot_ts - now


def _poll_gap() -> int:
    """Sekunden Pause zwischen zwei aufeinanderfolgenden Hintergrund-Abrufen
    (Angebote im Poller, Suchabos). `poll_gap: 0` schaltet die Pause ab."""
    raw = load_config().get('poll_gap')
    if raw is None or raw == '':
        return POLL_GAP_DEFAULT
    try:
        return max(0, int(raw))
    except (TypeError, ValueError):
        return POLL_GAP_DEFAULT


def _chromium_leftovers() -> list[tuple[int, float]]:
    """Chromium-Prozesse, die zu einem beendeten Fallback-Abruf gehoeren.

    Erkannt werden ausschliesslich Prozesse mit unserem Marker in der Kommandozeile
    (`scraper.BROWSER_MARKER`) — fremde Browser im selben Namensraum bleiben
    unangetastet. Der Marker steht nur an dem Chromium, das `_fetch_price_browser`
    selbst startet; seine Kindprozesse (Renderer, GPU) erben die Kommandozeile
    nicht, sie sterben aber mit dem Elternprozess.
    """
    out = []
    for pid in os.listdir('/proc'):
        if not pid.isdigit() or int(pid) == os.getpid():
            continue
        try:
            with open(f'/proc/{pid}/cmdline', 'rb') as f:
                cmd = f.read().decode('utf-8', 'replace')
            if scraper.BROWSER_MARKER not in cmd:
                continue
            rss = 0
            with open(f'/proc/{pid}/status', encoding='utf-8') as f:
                for line in f:
                    if line.startswith('VmRSS:'):
                        rss = int(line.split()[1])
                        break
        except (OSError, ValueError, IndexError):
            continue
        out.append((int(pid), round(rss / 1024, 1)))
    return out


def _reap_orphan_chromium() -> int:
    """Haengengebliebene Fallback-Browser beenden; gibt die Anzahl zurueck.

    `_fetch_price_browser` schliesst den Browser im `finally`. Bleibt der Aufruf
    aber im Netz haengen oder stirbt der Thread darunter weg, ueberlebt Chromium
    bis zum Neustart des Add-ons — mit mehreren hundert MB, die niemand mehr
    benutzt. Genau das sieht man dann als "das Add-on braucht 800 MB", auch wenn
    der Fallback laengst abgeschaltet ist.

    Laeuft gerade ein Abruf, wird nichts angefasst.
    """
    if scraper.browser_busy():
        return 0
    leftovers = _chromium_leftovers()
    if not leftovers:
        return 0
    freed = round(sum(mb for _, mb in leftovers), 1)
    log.warning("Aufraeumen: %d haengengebliebene(r) Fallback-Browser (%.1f MB) werden beendet",
                len(leftovers), freed)
    for pid, _mb in leftovers:
        try:
            os.kill(pid, signal.SIGTERM)
        except OSError:
            pass
    time.sleep(3)
    for pid, _mb in leftovers:
        try:
            os.kill(pid, 0)          # noch da? dann hart beenden
            os.kill(pid, signal.SIGKILL)
            log.warning("Fallback-Browser %d reagierte nicht auf SIGTERM — SIGKILL", pid)
        except OSError:
            pass
    return len(leftovers)


# Kein Netz: so lange warten, bevor die Runde neu bewertet wird. Kurz genug, dass
# der Betrieb nach einer Stoerung von selbst wieder anlaeuft, lang genug, dass die
# Pruefung nicht selbst zur Last wird.
NET_RETRY_INTERVAL = 300

_net_state = {'online': True, 'since': 0.0, 'logged': 0.0}


def _net_ok() -> bool:
    """Liegt eine Internetverbindung an? Ergebnis wird protokolliert, aber nicht
    bei jeder Runde neu: der Ausfall steht einmal im Log und danach hoechstens
    stuendlich, die Rueckkehr wieder einmal. Sonst waere das Log nach einer Nacht
    ohne Leitung nur noch dieselbe Zeile."""
    now = time.time()
    ok = scraper.internet_reachable()
    if ok:
        if not _net_state['online']:
            mins = max(1, int((now - _net_state['since']) / 60))
            log.info("Internetverbindung wieder da (nach %d min) — Pruefungen laufen weiter",
                     mins)
        _net_state.update(online=True, since=0.0, logged=0.0)
        return True
    if _net_state['online']:
        log.warning("Keine Internetverbindung — Preisprüfungen, Suchabos und Kalender "
                    "pausieren, naechster Versuch in %d min", NET_RETRY_INTERVAL // 60)
        _net_state.update(online=False, since=now, logged=now)
    elif now - _net_state['logged'] >= 3600:
        mins = max(1, int((now - _net_state['since']) / 60))
        log.warning("Immer noch keine Internetverbindung (seit %d min)", mins)
        _net_state['logged'] = now
    return False


def _poll_worker() -> None:
    """Prüft Angebote fälligkeitsbasiert: ein Angebot wird erst wieder abgefragt,
    wenn seit seinem letzten Check (auch über Neustarts hinweg) das Intervall
    verstrichen ist. So löst ein Add-on-Neustart keine sofortige Komplettabfrage aus.
    Preisverlauf-Angebote (history_only) folgen stattdessen einem festen, gestreuten
    Tages-Slot (siehe _history_only_wait_seconds)."""
    log.info("Preis-Poller gestartet")
    time.sleep(5)  # kurzer Vorlauf, damit der Webserver zuerst hochkommt
    while True:
        interval = max(MIN_POLL_INTERVAL,
                       int(load_config().get('poll_interval', POLL_INTERVAL_DEFAULT)))
        next_in = interval
        try:
            now = int(time.time())
            # Reihenfolge wie gehabt (Selbsttest zuerst, VOR den Preisprüfungen); die
            # Labels landen über busy_labels()/api_offers im Logo-Tooltip. Die Funktionen
            # werden hier bei jedem Durchlauf frisch aus den Globals geholt, damit
            # spätere Neubindungen (watch/backup/digest) und Test-Patches greifen.
            # Einmal je Runde nachsehen, ob ueberhaupt eine Leitung anliegt. Ohne
            # Netz lief bisher jeder Schritt in seine eigenen Timeouts, jedes
            # faellige Angebot zweimal, und am Ende stand ein Fehlversuch im
            # Verlauf, der nichts ueber den Preis aussagt. Rein oertliche Schritte
            # (Backup, Preisbarometer) laufen weiter — die brauchen kein Netz.
            online = _net_ok()
            for _label, _step, _needs_net in (
                    ('Selbsttest', _maybe_periodic_health, True),
                    ('Zusammenfassung', _maybe_send_digest, True),
                    ('Aktionscodes', _maybe_check_aktionscodes, True),
                    ('Backup', _maybe_auto_backup, False),
                    ('Aufraeumen', _reap_orphan_chromium, False),
                    ('Suchabos', _maybe_check_watches, True),
                    ('Preiskalender', _maybe_refresh_calendars, True),
                    ('Flugzeiten', flight_watch.maybe_check_flights, True),
                    ('Preisbarometer', market_basket.maybe_run_baskets, False)):
                if _needs_net and not online:
                    continue
                # Wieviel Speicher kostet welcher Schritt? Der Hoechststand des
                # Prozesses (VmHWM) sagt nur, DASS es eine Spitze gab. Waechst ein
                # Schritt spuerbar, steht er hier mit Namen im Log — sonst muesste
                # man beim naechsten Mal wieder raten.
                _rss_before = _rss_mb()
                with busy(_label):
                    _step()
                _grew = _rss_mb() - _rss_before
                if _grew >= 50:
                    log.info("Schritt %s: +%.0f MB (Speicher %.0f → %.0f MB)",
                             _label, _grew, _rss_before, _rss_before + _grew)
            # Nach den Abrufen einer Runde: eingesammelten Muell zurueckgeben. Ohne
            # das behaelt glibc die Arenen, und die Speicheranzeige des Add-ons
            # bleibt auf dem Stand der groessten Runde stehen.
            _trim_once()
            _auto_archive_expired()
            share_routes.cleanup_expired()  # abgelaufene öffentliche Links entsorgen
            with db() as con:
                offers = [(r['id'], bool(r['history_only'])) for r in con.execute(
                    'SELECT id, history_only FROM offers WHERE COALESCE(paused,0)=0 '
                    'AND COALESCE(archived,0)=0 ORDER BY id').fetchall()]
                last_map = {r['offer_id']: r['m'] for r in con.execute(
                    'SELECT offer_id, MAX(ts) m FROM price_history GROUP BY offer_id').fetchall()}
            due = []
            for oid, history_only in offers:
                last_ts = last_map.get(oid) or 0
                if history_only:
                    wait = _history_only_wait_seconds(oid, last_ts, now)
                    if wait <= 0:
                        due.append(oid)
                    else:
                        next_in = min(next_in, wait)
                    continue
                age = now - last_ts
                if age >= interval:
                    due.append(oid)
                else:
                    next_in = min(next_in, interval - age)
            if due and not online:
                log.info("%d faellige(s) Angebot(e) warten auf die Internetverbindung",
                         len(due))
                time.sleep(NET_RETRY_INTERVAL)
                continue
            if due:
                gap = _poll_gap()
                log.info("Prüfe %d fällige(s) Angebot(e), %d s Abstand", len(due), gap)
                # busy um den ganzen Block, nicht je Angebot: sonst blinkt das
                # Logo-Signal während der poll_gap-Pausen im Sekundentakt an/aus.
                with busy(f'Preis-Checks ({len(due)})'):
                    for i, oid in enumerate(due):
                        check_offer(oid)
                        # Pause nur zwischen zwei Angeboten (nicht nach dem letzten) und
                        # nur hier im Poller — „Jetzt prüfen" aus der UI bleibt sofortig.
                        if gap and i < len(due) - 1:
                            time.sleep(gap + secrets.randbelow(POLL_GAP_JITTER + 1))
                continue  # danach sofort neu bewerten, was als Nächstes fällig ist
        except Exception as e:
            log.error("Poll-Fehler: %s", e)
            next_in = interval
        time.sleep(max(30, min(next_in, interval)))


CALENDAR_ARCHIVED_INTERVAL = 3 * 86400   # Kalender-Takt für archivierte Angebote


def _maybe_refresh_calendars() -> None:
    """Hält Preiskalender aktuell: 1×/Tag je aktivem Angebot. Da beim Tracken der
    Kalender ohnehin sofort mitabgerufen wird (Erstabruf in _check_cheaper_date),
    betrifft das praktisch alle Angebote — der calendar_cache-Join ist nur Guard
    für Sonderfälle (z. B. notify_cheaper_date deaktiviert). Macht
    calendar_history dichter → Trend-Ansicht und das Kalender-Bewegungs-Signal
    im Buchungsscore werden aussagekräftiger; ergänzt den Sofort-Refresh bei
    Preisänderung. Max. 10 je Poll-Zyklus (je ~3 HTTP-Requests), älteste zuerst.
    Abschaltbar über calendar_daily_refresh.

    **Pausierte Angebote laufen weiter.** Die Pause gilt nur der Preisprüfung der
    konkreten Reise — typischer Fall ist die Auto-Pause wenige Tage vor Abreise,
    wenn TUI den Termin nicht mehr anbietet. Der Kalender fragt ohnehin ab HEUTE
    nach vorn (siehe unten), liefert also weiter Preise für andere Abreisetage;
    ohne ihn klaffte zwischen Pause und Archivierung eine Lücke im Verlauf. Tote
    Hotels stoppt weiterhin der eigene Fehlerzähler (`calendar_paused`).

    **Archivierte Angebote laufen weiter** (`calendar_archived_refresh`): Der Preis
    des abgelaufenen Angebots wird zwar zu Recht nicht mehr abgefragt, der Kalender
    beschreibt aber Hotel, Zimmer, Verpflegung und Dauer — und der Abruf schaut
    ohnehin immer ab HEUTE nach vorn (`fetch_calendar` setzt das Suchfenster selbst,
    das alte Reisedatum der URL geht nicht ein). Damit entsteht über Jahre eine
    Preisreihe für dasselbe Produkt, die mit dem Archivieren sonst abrisse.

    Zwei getrennte Abfragen statt einer: aktive Angebote haben immer Vorrang und
    bekommen das volle Kontingent. Archivierte sammeln sich über die Jahre an und
    würden bei einem gemeinsamen `LIMIT` sonst irgendwann die aktiven verdrängen.
    Sie laufen zudem in größerem Abstand — für eine Langzeitkurve reicht das
    reichlich und spart die Hälfte der Abrufe."""
    if not load_config().get('calendar_daily_refresh', True):
        return
    now = int(time.time())
    with db() as con:
        rows = con.execute(
            'SELECT c.offer_id FROM calendar_cache c JOIN offers o ON o.id = c.offer_id '
            'WHERE COALESCE(o.archived,0)=0 '
            'AND COALESCE(o.calendar_paused,0)=0 AND c.ts<=? '
            'ORDER BY c.ts LIMIT 10', (now - 86400,)).fetchall()
        rest = 10 - len(rows)
        arch = con.execute(
            'SELECT c.offer_id FROM calendar_cache c JOIN offers o ON o.id = c.offer_id '
            'WHERE COALESCE(o.archived,0)=1 AND COALESCE(o.calendar_paused,0)=0 AND c.ts<=? '
            'ORDER BY c.ts LIMIT ?',
            (now - CALENDAR_ARCHIVED_INTERVAL, max(0, rest))).fetchall() \
            if rest > 0 and load_config().get('calendar_archived_refresh', True) else []
    for r in rows:
        log.info("Täglicher Kalender-Refresh: Angebot #%d", r['offer_id'])
        _run_calendar(r['offer_id'])
    for r in arch:
        log.info("Kalender-Refresh (archiviert, Langzeitverlauf): Angebot #%d", r['offer_id'])
        _run_calendar(r['offer_id'])


def _maybe_periodic_health() -> None:
    """Führt den API-Selbsttest höchstens 1×/Tag aus (am Anfang eines Poll-Zyklus,
    also noch vor den Preisprüfungen). So ist die Footer-Ampel stets aktuell und ein
    API-Ausfall wird gemeldet, bevor die Preisabfragen daran scheitern."""
    with _health_lock:
        last = _health_state.get('ts', 0)
        running = _health_state.get('running')
    if running:
        return
    if time.time() - (last or 0) >= 86400:
        _run_healthcheck()


def _push_health_sensor(res: dict) -> None:
    """Meldet HA einen Binär-Sensor: 'on', solange alle kritischen TUI-Endpunkte im
    letzten Selbsttest erreichbar waren, sonst 'off'."""
    if not _ha_enabled():
        return
    bad = [c['name'] for c in (res.get('checks') or []) if c.get('critical') and not c.get('ok')]
    attrs = {
        'friendly_name': 'TUIWatch API verfügbar', 'icon': 'mdi:api',
        'device_class': 'connectivity',
        'failing': bad,
    }
    if res.get('ts'):
        attrs['checked_at'] = datetime.fromtimestamp(res['ts']).isoformat()
    try:
        _ha_post('states/binary_sensor.tuiwatch_api_available',
                 {'state': 'off' if bad else 'on', 'attributes': attrs})
    except Exception as e:
        log.warning("HA-API-Sensor aktualisieren fehlgeschlagen: %s", e)


def _push_health_sensor_from_cache() -> None:
    """Sensor aus dem letzten Selbsttest erneut an HA melden (kein neuer Netz-Check) —
    überlebt einen HA-Neustart wie der Coupon-Sensor (siehe
    `_push_aktionscodes_sensor_from_cache`)."""
    with _health_lock:
        res = dict(_health_state)
    if not res or res.get('running'):
        return
    _push_health_sensor(res)


# Home Assistant verwirft einen State, dessen Attribute serialisiert 16384 Bytes
# überschreiten — der Sensor stünde dann still auf dem alten Wert, ohne dass im
# Add-on etwas schiefliefe. Mit Reserve für den POST-Rahmen deshalb 14000.
_HA_ATTR_LIMIT = 14000
# Reihenfolge, in der bei Platznot geopfert wird: zuerst die Listen, die mit der
# Zahl der Messreihen/Regionen wachsen, zuletzt die feste Kurve (7 Einträge).
_HA_ATTR_DROP_ORDER = ('baskets', 'by_region', 'booking_curve')


def _compact_region(r: dict) -> dict:
    """Eine Region bzw. Messreihe auf wenige Skalare eindampfen.

    Der Attributbaum enthielt früher je Zeile die vollständigen `trend`- und
    `index`-Objekte (und seit dem Tiefpunkt-Archiv zusätzlich `signal`, `level` und
    `trough`) — bei einem Dutzend Messreihen sprengte das HAs Größengrenze. Für
    Automatisierungen und Vorlagen zählen ohnehin nur Richtung, Prozent und Index;
    die vollständigen Daten stehen unter `/api/market-trend` und
    `/api/market-basket`."""
    t, i, s = r.get('trend') or {}, r.get('index') or {}, r.get('signal') or {}
    out = {'region': r.get('region')}
    if t:
        out.update(pct=t.get('pct'), dir=t.get('dir'), days=t.get('days'))
    if i:
        out['index'] = i.get('index')
    if s.get('ampel'):
        out.update(ampel=s['ampel'], days_to_dep=s.get('days_to_dep'))
    return out


def _fit_ha_attrs(attrs: dict) -> None:
    """Attribute unter HAs Größengrenze bringen, notfalls durch Weglassen.

    Lieber eine gemeldete Lücke als ein Sensor, der ohne Fehlermeldung auf einem
    alten Stand einfriert. Was weggelassen wurde, steht in `truncated` und im Log —
    sonst suchte man das fehlende Attribut in der falschen Ecke."""
    def size():
        return len(json.dumps(attrs, default=str, ensure_ascii=False).encode('utf-8'))

    dropped = []
    for key in _HA_ATTR_DROP_ORDER:
        if size() <= _HA_ATTR_LIMIT:
            break
        if attrs.pop(key, None) is not None:
            dropped.append(key)
    if dropped:
        attrs['truncated'] = dropped
        log.warning("Markttrend-Sensor: Attribute zu groß für Home Assistant "
                    "(Grenze %d Bytes) — weggelassen: %s", _HA_ATTR_LIMIT,
                    ", ".join(dropped))


def _push_market_trend_sensor() -> None:
    """Meldet HA einen Sensor mit dem marktweiten Preistrend — State = kumulierte
    %-Bewegung der letzten 14 Tage, oder 'unknown' bei zu wenigen Daten (NIE
    'unavailable' — das wäre HA-Konvention für einen kaputten Sensor, hier ist der
    Sensor selbst ja da). Attribute ergänzen den Index seit Aufzeichnungsbeginn
    (`_market_index`), der auch langsame, über Wochen verteilte Bewegungen zeigt.
    Als Quelle hat die Messreihe Vorrang (`market_basket`: die gespeicherten Suchen,
    täglich neu ausgeführt — hunderte Hotels für die eigenen Reisetermine statt nur
    der eigenen Angebote); erst wenn der noch keine zwei Tagesbewegungen gesammelt
    hat, greift der angebotsbasierte Trend. Das Attribut
    `source` sagt, welche Quelle den State gerade liefert — beide Werte stehen
    zusätzlich unter `offers`/`basket` im Attributbaum.
    Berechnung und POST sind bewusst GETRENNT abgesichert: bricht die Berechnung bei
    einer ungewöhnlichen Datenkonstellation (z. B. einzelne Region mit Sonderfällen)
    mit einer Exception ab, soll das NICHT den ganzen Refresh-Zyklus killen und die
    Entity dadurch bei HA verwaisen lassen — lieber mit 'unknown' posten und den
    Fehler loggen, als stillschweigend gar nicht zu posten."""
    if not _ha_enabled():
        return
    state, attrs = 'unknown', {'friendly_name': 'TUIWatch Markttrend', 'icon': 'mdi:chart-line',
                                'unit_of_measurement': '%'}
    try:
        with db() as con:
            glob_trend = _market_trend(con)
            glob_index = _market_index(con)
            regions = [r['region'] for r in con.execute(
                "SELECT DISTINCT region FROM price_moves WHERE region!=''").fetchall()]
            by_region = []
            for r in sorted(regions):
                t, i = _market_trend(con, region=r), _market_index(con, region=r)
                if t or i:
                    by_region.append({'region': r, 'trend': t, 'index': i})
        basket = market_basket.basket_payload()
        bt, bi = basket['global']['trend'], basket['global']['index']
        attrs['by_region'] = [_compact_region(r) for r in by_region]
        attrs['offers'] = {'trend': glob_trend, 'index': glob_index}
        attrs['basket'] = {'trend': bt, 'index': bi, 'last_day': basket['last_day']}
        attrs['baskets'] = [_compact_region(r) for r in basket['by_region']]
        src_trend, src_index = (bt, bi) if bt else (glob_trend, glob_index)
        attrs['source'] = 'basket' if bt else 'offers'
        if src_trend:
            attrs.update(direction=src_trend['dir'], days=src_trend['days'],
                         samples=src_trend['n'])
            if src_trend.get('hotels'):
                attrs['hotels'] = src_trend['hotels']
        if src_index:
            attrs.update(index=src_index['index'], index_pct=src_index['pct'],
                         index_since=datetime.fromtimestamp(src_index['since']).isoformat())
        state = src_trend['pct'] if src_trend else 'unknown'
        # Buchungszeitpunkt-Ampel (Booking-Kurve). Der State bleibt bewusst die
        # 14-Tage-Bewegung — die Ampel ist eine ANDERE Aussage („jetzt buchen?")
        # und gehört deshalb in die Attribute, nicht in den Zustandswert.
        _booking_attrs(attrs, basket)
        _fit_ha_attrs(attrs)
    except Exception as e:
        log.warning("Markttrend-Berechnung fehlgeschlagen (poste trotzdem 'unknown'): %s: %s",
                     type(e).__name__, e)
    try:
        _ha_post('states/sensor.tuiwatch_markttrend',
                 {'state': state, 'attributes': attrs})
    except Exception as e:
        log.warning("HA-Markttrend-Sensor aktualisieren fehlgeschlagen: %s", e)


def _booking_attrs(attrs: dict, basket: dict) -> None:
    """Ampel-Attribute für den Markttrend-Sensor aus dem Barometer-Stand.

    Als Kopfzahl dient die Messreihe mit dem KLEINSTEN Vorlauf — das ist die
    Entscheidung, die am dringendsten ansteht. Für „melde, wenn ein Ziel auf grün
    springt" reicht `booking_green`; die Ampel je Messreihe steht kompakt in
    `baskets`. Die vollständigen Komponenten (Rohwerte, Gewichte, Datenbasis) sind
    absichtlich NICHT im Sensor — sie sprengten HAs Attributgrenze und gehören in
    die Oberfläche bzw. an `/api/booking-window`."""
    b = basket.get('booking') or {}
    # Der typische Tiefpunkt hängt nicht an der Ampel: er kommt aus abgeschlossenen
    # Messreihen und steht auch dann zur Verfügung, wenn gerade keine laufende Reihe
    # eine Empfehlung hergibt.
    tr = basket.get('troughs') or {}
    if tr.get('ready'):
        attrs.update(trough_median_days=tr['median_dte'], trough_p25_days=tr['p25_dte'],
                     trough_p75_days=tr['p75_dte'], trough_samples=tr['n'],
                     trough_median_gain=tr['median_gain'])
    if not b.get('enabled'):
        return
    attrs['booking_curve'] = [{'window': x['label'], 'pct': x['pct']}
                              for x in b.get('curve', []) if x.get('rate') is not None]
    sigs = [dict(r['signal'], region=r['region'])
            for r in basket.get('by_region', []) if (r.get('signal') or {}).get('ampel')]
    attrs['booking_green'] = [s['region'] for s in sigs if s['ampel'] == 'green']
    if not sigs:
        return
    lead = min(sigs, key=lambda s: (s['days_to_dep'] is None, s['days_to_dep']))
    exp = (lead.get('components') or {}).get('expected') or {}
    attrs.update(booking_ampel=lead['ampel'], booking_score=lead['score'],
                 booking_region=lead['region'], booking_days_to_dep=lead['days_to_dep'],
                 booking_expected_pct=exp.get('pct'))


def _flight_healthchecks() -> list[dict]:
    """Nicht-kritische Zusatz-Checks für die aktivierten Flugpläne — bewusst
    getrennt von api_healthcheck() (scraper.py): die dortigen Endpunkte
    gehören alle zum Kern-Tracking (Preis/Suche/Reiseziele), Flugpläne sind
    Opt-in-Zusatzfeatures und sollen den Gesamtstatus nicht auf 'kritisch
    kaputt' ziehen, wenn z. B. nur die Drittseiten-Zielliste mal ausfällt."""
    cfg = load_config()
    checks: list[dict] = []

    def add(name, ok, detail):
        checks.append({'name': name, 'ok': bool(ok), 'detail': detail, 'critical': False})

    if cfg.get('enable_str_flights', False):
        import str_flights_client
        try:
            rows = str_flights_client.list_destinations(verbose=_verbose())
            add('STR-Flugplan-API', rows is not None,
                f'{len(rows)} Ziele' if rows is not None else 'kein Ergebnis')
        except Exception as e:
            add('STR-Flugplan-API', False, type(e).__name__)

    if cfg.get('enable_fra_flights', False):
        import fra_flights_client
        try:
            res = fra_flights_client.search_flights('PMI', verbose=_verbose())
            n = len((res or {}).get('rows') or [])
            add('FRA-Flugplan-API', res is not None,
                f'{n} Flüge (PMI)' if res is not None else 'kein Ergebnis')
        except Exception as e:
            add('FRA-Flugplan-API', False, type(e).__name__)
        import fra_board_client
        try:
            dest = fra_board_client.list_destinations(verbose=_verbose())
            add('FRA-Zielliste (Drittseite)', dest is not None,
                f'{len(dest)} Ziele' if dest is not None else 'kein Ergebnis')
        except Exception as e:
            add('FRA-Zielliste (Drittseite)', False, type(e).__name__)

    if cfg.get('enable_muc_flights', False):
        import muc_flights_client
        try:
            rows = muc_flights_client.list_destinations(verbose=_verbose())
            add('MUC-Flugplan-PDF', rows is not None,
                f'{len(rows)} Ziele' if rows is not None else 'kein Ergebnis')
        except Exception as e:
            add('MUC-Flugplan-PDF', False, type(e).__name__)

    if cfg.get('enable_fkb_flights', False):
        import fkb_flights_client
        try:
            rows = fkb_flights_client.list_destinations(verbose=_verbose())
            add('FKB-Saisonflugplan', rows is not None,
                f'{len(rows)} Ziele' if rows is not None else 'kein Ergebnis')
        except Exception as e:
            add('FKB-Saisonflugplan', False, type(e).__name__)

    if cfg.get('enable_vie_flights', False):
        import vie_flights_client
        try:
            rows = vie_flights_client.list_destinations(verbose=_verbose())
            add('VIE-Flugtafel', rows is not None,
                f'{len(rows)} Ziele' if rows is not None else 'kein Ergebnis')
        except Exception as e:
            add('VIE-Flugtafel', False, type(e).__name__)

    return checks


def _integration_healthchecks() -> list[dict]:
    """Selbsttest für die angebundenen Fremddienste: Mailserver und Nextcloud-
    Adressbuch, dazu der Check24-Vergleich. Nur wenn konfiguriert — wer keine Mail verschickt, soll dafür keine
    Zeile im API-Status sehen.

    Wie die Flugplan-Checks bewusst nicht `critical`: fällt der Mailserver aus, ist
    die Preisverfolgung selbst nicht kaputt, und der HA-Sensor
    `binary_sensor.tuiwatch_api_available` (der nur auf kritische Checks schaut)
    darf davon nicht auf 'off' gehen. Sichtbar wird der Ausfall trotzdem: die Ampel
    im Fuß der Seite zeigt ihn als Hinweis.

    Es wird nichts verschickt und nichts geschrieben — nur verbunden und gelesen."""
    checks: list[dict] = []
    if smtp_configured():
        try:
            ok, detail = smtp_probe()
        except Exception as e:                      # noqa: BLE001 — Diagnose-Beiwerk
            ok, detail = False, type(e).__name__
        checks.append({'name': 'Mailserver (SMTP)', 'ok': ok, 'detail': detail,
                       'critical': False})
    if nc_configured():
        cfg = load_config()
        try:
            ok, detail = nextcloud.check_addressbook(
                (cfg.get('nc_addressbook_url') or '').strip(),
                (cfg.get('nc_user') or '').strip(),
                (cfg.get('nc_app_password') or '').strip(),
                verbose=_verbose())
        except Exception as e:                      # noqa: BLE001
            ok, detail = False, type(e).__name__
        checks.append({'name': 'Nextcloud-Adressbuch', 'ok': ok, 'detail': detail,
                       'critical': False})
    if load_config().get('enable_check24_compare', False):
        for name, probe in (('Check24-Hotelsuche', check24_client.check_search),
                            ('Check24-Preise', check24_client.check_offers)):
            try:
                with _check24_scrape_lock:
                    ok, detail = probe()
            except Exception as e:                  # noqa: BLE001
                ok, detail = False, type(e).__name__
            checks.append({'name': name, 'ok': ok, 'detail': detail, 'critical': False})
    return checks


def _run_healthcheck(wait: bool = False) -> dict:
    """Führt den API-Selbsttest aus und legt das Ergebnis in _health_state ab.
    Läuft bereits einer, liefert `wait=False` sofort den alten Stand; `wait=True`
    (Knopf „Erneut prüfen") wartet dessen Ergebnis ab, damit der Benutzer nie ein
    veraltetes Teilergebnis als Antwort auf einen ausdrücklichen Test bekommt."""
    with _health_lock:
        busy = bool(_health_state.get('running'))
        if not busy:
            _health_state['running'] = True
            _health_done.clear()
    if busy:
        if wait:
            _health_done.wait(timeout=300)
        with _health_lock:
            return dict(_health_state)
    try:
        try:
            res = api_healthcheck(verbose=_verbose())
        except Exception as e:
            log.error("API-Selbsttest fehlgeschlagen: %s", e)
            res = {'ok': False, 'ts': int(time.time()), 'checks': [],
                   'note': 'Selbsttest fehlgeschlagen'}
        try:
            res['checks'] = list(res.get('checks') or []) + _flight_healthchecks()
        except Exception as e:
            log.error("Flugplan-Selbsttest fehlgeschlagen: %s", e)
        # eigener try: ein Fehler in den Flugplan-Checks darf die Mail-/Adressbuch-
        # Checks nicht mit verschlucken (und umgekehrt)
        try:
            res['checks'] = list(res.get('checks') or []) + _integration_healthchecks()
        except Exception as e:
            log.error("Dienste-Selbsttest fehlgeschlagen: %s", e)
        with _health_lock:
            _health_state.clear()
            _health_state.update(res)
    finally:
        # ohne dieses finally bliebe nach einem Fehler `running` stehen — jeder
        # weitere Selbsttest (auch der Knopf) hätte dann nur noch den alten Stand
        # zurückgegeben, ohne je wieder zu prüfen
        with _health_lock:
            _health_state.pop('running', None)
        _health_done.set()
    bad = [c['name'] for c in res.get('checks', []) if not c['ok']]
    if bad:
        log.warning("API-Selbsttest: Probleme bei %s", ', '.join(bad))
    else:
        log.info("API-Selbsttest: alle Endpunkte OK")
    try:
        _check_api_alarm(res)
    except Exception as e:
        log.error("API-Alarm-Prüfung fehlgeschlagen: %s", e)
    _push_health_sensor(res)
    return res


def _week_change(con, offer_id: int, current: float, days: int = 7):
    """Preisänderung des Angebots über die letzten `days` Tage (current − ältester Preis
    im Fenster). None, wenn im Fenster kein Vergleichswert vorliegt."""
    if current is None:
        return None
    since = int(time.time()) - days * 86400
    row = con.execute(
        'SELECT price FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
        'AND ts>=? ORDER BY ts ASC LIMIT 1', (offer_id, since)).fetchone()
    if not row or row['price'] is None:
        return None
    return current - row['price']


def _ai_digest_summary(offers, drops, rises, lows, under, trips, akc) -> str | None:
    """Kurze KI-Zusammenfassung des Wochenüberblicks als Fließtext (2-4 Sätze).
    Best effort: liefert None bei fehlendem Key oder jedem Fehler — blockiert den
    Versand nie. Läuft aus dem Poll-Hintergrund-Thread, daher `_ai_request` (kein
    Flask-App-Context nötig) statt `_ai_call`."""
    api_key, model = _ai_config('digest')
    if not api_key:
        return None

    def nm(o):
        return o.get('label') or o.get('hotel') or f"Angebot #{o['id']}"

    lines = [f"{len(offers)} aktive Reise(n) beobachtet."]
    if trips:
        lines.append("Bevorstehende Reisen: " + "; ".join(
            f"{t['destination']} in {t['days_until']} Tagen" for t in trips[:5]))
    if under:
        lines.append("Unter Wunschpreis: " + "; ".join(
            f"{nm(o)} {_eur(o['price'])} (Ziel {_eur(o['target_price'])})" for o in under[:8]))
    if lows:
        lines.append("Neuer Tiefstwert: " + "; ".join(
            f"{nm(o)} {_eur(o['price'])}" for o in lows[:8]))
    if drops:
        lines.append("Größte Rückgänge (7 Tage): " + "; ".join(
            f"{nm(o)} {_eur(o['price'])} ({_eur(o['_wk'])})" for o in drops[:8]))
    if rises:
        lines.append("Gestiegen (7 Tage): " + "; ".join(
            f"{nm(o)} {_eur(o['price'])} (+{_eur(abs(o['_wk']))})" for o in rises[:5]))
    if akc:
        lines.append("Aktuelle TUI-Aktionscodes: " + "; ".join(
            f"{c.get('value')} € {c.get('code')}" for c in akc))
    if len(lines) == 1:
        return None  # nichts Nennenswertes außer der reinen Zählung

    prompt = (
        "Fasse folgenden wöchentlichen Reisepreis-Überblick in 2-4 knappen Sätzen "
        "auf Deutsch zusammen, sprich den Nutzer dabei mit „Du“ an (informell, nicht "
        "„Sie“) — für jemanden, der die Details gleich darunter noch in Listenform "
        "sieht. Hebe das Wichtigste hervor (größte Ersparnis, dringendste "
        "Gelegenheit); keine Wiederholung aller Einzelwerte, kein Fließtext-Vorspann "
        "wie 'Hier ist eine Zusammenfassung'.\n\n"
        + "\n".join(lines)
    )
    try:
        text, usage, code = _ai_request(api_key, model, prompt, max_tokens=500,
                                        log_ctx="Wochenüberblick", use_web_search=False)
        if code or not text:
            return None
        usage['estimated_usd'] = _ai_call_cost(model, usage)
        _record_ai_usage(model, usage)
        return text
    except Exception as e:
        log.warning("KI-Zusammenfassung für Wochenüberblick fehlgeschlagen: %s", e)
        return None


def _spawn(fn, *args) -> None:
    threading.Thread(target=fn, args=args, daemon=True).start()


# ── Auth-Helfer ────────────────────────────────────────────────────────────────

def _is_ingress() -> bool:
    return bool(request.script_root)


def _auth_ok(req) -> bool:
    if _is_ingress():
        return True  # HA Ingress authentifiziert selbst
    return is_valid_session(req.cookies.get('session'))


def _require_api():
    return None if _auth_ok(request) else (jsonify({'error': 'unauthorized'}), 401)


@app.before_request
def _rss_mark():
    request.environ['tuiwatch.rss_mb'] = _rss_mb()


@app.after_request
def _rss_spike(resp):
    """Welche Anfrage treibt den Speicher hoch? Die Pruefrunde loggt ihre Schritte
    schon mit Namen; Spitzen von fast 2 GB kamen aber auch ohne solche Zeile vor —
    also aus der Oberflaeche. Geloggt wird die Routen-Vorlage, nicht die URL."""
    before = request.environ.get('tuiwatch.rss_mb')
    if before is not None:
        grew = _rss_mb() - before
        if grew >= 100:
            rule = request.url_rule.rule if request.url_rule else '?'
            log.info("Anfrage %s %s: +%.0f MB (Speicher %.0f → %.0f MB)",
                     request.method, rule, grew, before, before + grew)
    return resp


@app.after_request
def _slide_session(resp):
    """Sliding-Session: aktive Nutzung verlängert Ablauf & Cookie, statt exakt
    session_hours nach dem Login abzulaufen (siehe touch_session)."""
    if not _is_ingress():
        token = request.cookies.get('session')
        if token and is_valid_session(token):
            hours = int(load_config().get('session_hours', 24))
            touch_session(token, hours)
            resp.set_cookie('session', token, httponly=True, samesite='Lax', secure=request.is_secure,
                            max_age=hours * 3600)
    return resp


# ── Routen: Seiten ─────────────────────────────────────────────────────────────

@app.route('/health')
def health():
    return 'OK', 200


def db_file_size() -> int:
    """Groesse der Datenbankdatei in Bytes, inklusive WAL: die noch nicht
    eingecheckten Seiten liegen daneben in `-wal` und gehoeren zum belegten Platz
    dazu — ohne sie schwankte die Anzeige je nach Checkpoint-Zeitpunkt."""
    gesamt = 0
    for suffix in ('', '-wal'):
        try:
            gesamt += os.path.getsize(DB_PATH + suffix)
        except OSError:
            pass
    return gesamt


@app.route('/api/dbsize', methods=['GET'])
def api_dbsize():
    """Größe der SQLite-Datei für die Footer-Anzeige."""
    if (err := _require_api()):
        return err
    return jsonify({'bytes': db_file_size()})


@app.route('/api/settings', methods=['GET'])
def api_settings_get():
    """Feldbeschreibung + wirksame Werte für den Einstellungen-Dialog.

    Geheime Felder kommen nur als „gesetzt: ja/nein" zurück, nie im Klartext.
    """
    if (err := _require_api()):
        return err
    # Ohne HA-Verbindung (weder Supervisor noch ha_url+ha_token) sind die HA-Felder
    # wirkungslos — dann gar nicht erst zeigen. Die Felder für die externe
    # Verbindung nur außerhalb des Add-ons: dort spricht TUIWatch den Supervisor.
    return jsonify(settings_store.public_view(load_config(), ha=_ha_api() is not None,
                                              supervisor=bool(SUPERVISOR_TOKEN)))


@app.route('/api/settings/ha-test', methods=['POST'])
def api_settings_ha_test():
    """Prüft die gespeicherte HA-Verbindung mit GET /api/config. Antwortet nur
    mit festen Fehlercodes, nie mit Ausnahmetext (CodeQL: information exposure).
    Getestet wird bewusst der gespeicherte Stand, keine Adresse aus dem Request —
    sonst könnte der Endpunkt beliebige Ziele im Netz abfragen (SSRF)."""
    if (err := _require_api()):
        return err
    mode = 'supervisor' if SUPERVISOR_TOKEN else 'external'
    conn = _ha_api()
    if not conn:
        # Genau sagen, was fehlt — eine Adresse ohne http(s):// sah vorher aus
        # wie „nichts eingetragen".
        cfg = load_config()
        raw_url = (cfg.get('ha_url') or '').strip()
        if not raw_url:
            error = 'no_url'
        elif not _ha_external_base(raw_url):
            error = 'bad_url'
        elif not (cfg.get('ha_token') or '').strip():
            error = 'no_token'
        else:
            error = 'not_configured'
        return jsonify({'ok': False, 'mode': mode, 'error': error})
    base, headers = conn
    try:
        r = http.get(f'{base}/config', headers=headers, timeout=10, allow_redirects=False)
    except http.exceptions.RequestException as e:
        log.warning("HA-Verbindungstest: nicht erreichbar (%s)", type(e).__name__)
        return jsonify({'ok': False, 'mode': mode, 'error': 'unreachable'})
    if r.status_code in (401, 403):
        return jsonify({'ok': False, 'mode': mode, 'error': 'auth'})
    if r.status_code != 200:
        log.warning("HA-Verbindungstest: HTTP %s", r.status_code)
        return jsonify({'ok': False, 'mode': mode, 'error': 'bad_response',
                        'status': int(r.status_code)})
    try:
        info = r.json()
    except ValueError:
        return jsonify({'ok': False, 'mode': mode, 'error': 'bad_response',
                        'status': 200})
    if not isinstance(info, dict):
        info = {}
    # Zusätzlich eine sichtbare Probe in HA: bestätigt auch, dass das Token
    # Dienste aufrufen darf (GET /config allein prüft nur das Lesen). Immer an
    # dieselbe ID, damit wiederholtes Testen nicht stapelt.
    notified = True
    try:
        n = http.post(f'{base}/services/persistent_notification/create', headers=headers,
                      timeout=10, allow_redirects=False, json={
                          'title': 'TUIWatch',
                          'message': 'Verbindungstest erfolgreich — TUIWatch kann '
                                     'Home Assistant erreichen und Benachrichtigungen senden.',
                          'notification_id': 'tuiwatch_verbindungstest'})
        notified = n.status_code < 400
    except http.exceptions.RequestException as e:
        log.warning("HA-Verbindungstest: Benachrichtigung fehlgeschlagen (%s)",
                    type(e).__name__)
        notified = False
    return jsonify({'ok': True, 'mode': mode, 'notified': notified,
                    'version': str(info.get('version') or '')[:40],
                    'location': str(info.get('location_name') or '')[:100]})


@app.route('/api/settings', methods=['POST'])
def api_settings_save():
    if (err := _require_api()):
        return err
    body = request.get_json(silent=True) or {}
    values = body.get('values')
    clear = body.get('clear') or []
    if not isinstance(values, dict) or not isinstance(clear, list):
        return jsonify({'error': 'invalid'}), 400
    clear = [k for k in clear if isinstance(k, str) and k in settings_store.FIELDS]
    try:
        changed = settings_store.save(values, clear)
    except OSError as e:
        log.warning("Einstellungen konnten nicht geschrieben werden: %s", e)
        return jsonify({'error': 'write failed'}), 500
    _settings_changed()
    if 'ai_provider' in changed:
        # Die Wahl im Footer-Umschalter hat sonst Vorrang (siehe
        # ai_routes._ai_active_provider) — wer den Anbieter hier ausdrücklich
        # ändert, erwartet, dass er ab sofort gilt.
        _meta_set('ai_provider_active', '')
    restart = any(k in settings_store.RESTART_KEYS for k in changed)
    # Wegen geänderter Adresse verworfene Geheimnisse (siehe settings.save)
    cleared = sorted({s for _u, s in settings_store.BOUND_SECRETS
                      if s in changed and not values.get(s)})
    if changed:
        # Nur Namen normaler Felder ins Log, aus der festen Feldliste statt aus
        # der Anfrage abgeleitet; Zugangsdaten nur als Anzahl (CodeQL: clear-text
        # logging of sensitive information)
        # Zugangsdaten nur als fester Satz — nichts, was aus ihren Namen oder ihrer
        # Anzahl abgeleitet ist, landet im Log.
        plain = [k for k in settings_store.FIELDS
                 if k in changed and k not in settings_store.SECRET_KEYS]
        if plain:
            log.info("Einstellungen geändert: %s", ', '.join(plain))
        if len(plain) != len(changed):
            log.info("Zugangsdaten geändert")
    return jsonify({'ok': True, 'changed': sorted(changed), 'restart': restart,
                    'cleared': cleared, 'ui': _ui_flags(load_config())})


# Schlüssel-Export ist die einzige Stelle, an der ein Geheimnis TUIWatch
# verlässt. Deshalb: Passwort erneut abfragen, Fehlversuche bremsen, und die
# Datei verlässt das Add-on nur mit einer Passphrase verpackt.
_key_gate: dict = {'fails': 0, 'until': 0.0}
_KEY_GATE_MAX = 5
_KEY_GATE_LOCK_S = 300


def _login_password(cfg: dict | None = None) -> str:
    """Login-Passwort mit demselben Standard wie /login — das Passwort-Tor für
    Schlüssel und Restore darf nicht von einem anderen Default ausgehen."""
    return str((cfg or load_config()).get('password', 'secret'))


def _key_gate_check(password: str):
    """None = freigegeben, sonst die fertige Fehlerantwort."""
    now = time.time()
    if _key_gate['until'] > now:
        return jsonify({'error': 'locked', 'retry_after': int(_key_gate['until'] - now)}), 429
    if not secrets.compare_digest(str(password or ''), _login_password()):
        _key_gate['fails'] += 1
        if _key_gate['fails'] >= _KEY_GATE_MAX:
            _key_gate['until'] = now + _KEY_GATE_LOCK_S
            _key_gate['fails'] = 0
        log.warning("Schlüssel-Zugriff abgelehnt (falsches Passwort)")
        return jsonify({'error': 'auth'}), 403
    _key_gate['fails'] = 0
    return None


def _key_error(exc: ValueError):
    """Fehlercode der Schlüssel-Funktionen in eine feste Antwort übersetzen.

    Bewusst eine Kette fester Zeichenketten statt `str(exc)`: aus einer
    Ausnahme darf nie Text nach außen gehen (CodeQL: information exposure
    through an exception). Der Code der Ausnahme wird nur verglichen, geantwortet
    wird ausschließlich mit hier stehenden Literalen.
    """
    code = exc.args[0] if exc.args else ''
    if code == 'passphrase_short':
        return jsonify({'error': 'passphrase_short'}), 400
    if code == 'wrong_passphrase':
        return jsonify({'error': 'wrong_passphrase'}), 400
    if code == 'invalid_file':
        return jsonify({'error': 'invalid_file'}), 400
    if code == 'no_key':
        return jsonify({'error': 'no_key'}), 400
    if code == 'exists':
        return jsonify({'error': 'exists'}), 400
    if code == 'crypto_unavailable':
        return jsonify({'error': 'crypto_unavailable'}), 400
    return jsonify({'error': 'invalid'}), 400


@app.route('/api/settings/key', methods=['GET'])
def api_settings_key_state():
    if (err := _require_api()):
        return err
    return jsonify({'key': settings_store.key_exists(),
                    'min_len': settings_store.KEY_PASSPHRASE_MIN})


@app.route('/api/settings/key/export', methods=['POST'])
def api_settings_key_export():
    if (err := _require_api()):
        return err
    body = request.get_json(silent=True) or {}
    if (gate := _key_gate_check(body.get('password'))):
        return gate
    try:
        data = settings_store.export_key(str(body.get('passphrase') or ''))
    except ValueError as e:
        return _key_error(e)
    log.info("Schlüssel exportiert (mit Passphrase verpackt)")
    return Response(data, mimetype='application/json', headers={
        'Content-Disposition': 'attachment; filename="tuiwatch-settings-key.json"',
        'Cache-Control': 'no-store'})


@app.route('/api/settings/key/import', methods=['POST'])
def api_settings_key_import():
    if (err := _require_api()):
        return err
    f = request.files.get('file')
    if not f or not f.filename:
        return jsonify({'error': 'no file'}), 400
    if (gate := _key_gate_check(request.form.get('password'))):
        return gate
    data = f.read(64 * 1024)   # die Exportdatei ist wenige hundert Byte groß
    try:
        readable = settings_store.import_key(
            data, request.form.get('passphrase') or '',
            overwrite=request.form.get('overwrite') == '1')
    except ValueError as e:
        return _key_error(e)
    except OSError as e:
        log.warning("Schlüssel konnte nicht geschrieben werden: %s", e)
        return jsonify({'error': 'write failed'}), 500
    _settings_changed()
    log.info("Schlüssel eingespielt — %d Zugangsdaten wieder lesbar", readable)
    return jsonify({'ok': True, 'readable': readable})


@app.route('/api/tui-calls', methods=['GET'])
def api_tui_calls():
    """Heutige TUI-API-Aufrufe für die Footer-Anzeige — Reset um 0 Uhr
    (siehe _tui_call_count_today)."""
    if (err := _require_api()):
        return err
    return jsonify({'count': _tui_call_count_today(), 'date': time.strftime('%Y-%m-%d')})


_giata_images_cache: dict = {}  # giata → {'ts': float, 'images': [...]}
_GIATA_IMAGES_TTL = 3600


@app.route('/api/giata_images/<giata>', methods=['GET'])
def api_giata_images(giata):
    """Bilder-URLs von der öffentlichen GIATA-Hotelseite für die Foto-Galerie —
    nur Links (i.giatamedia.com), Bilder werden nicht heruntergeladen/gespeichert."""
    if (err := _require_api()):
        return err
    # GIATA-IDs sind rein numerisch; alles andere ginge roh in die ausgehende
    # Anfrage und als neuer Schlüssel in den Cache.
    if not (giata.isdigit() and len(giata) <= 12):
        return jsonify({'images': []}), 400
    cached = _giata_images_cache.get(giata)
    if cached and time.time() - cached['ts'] < _GIATA_IMAGES_TTL:
        return jsonify({'images': cached['images']})
    images = fetch_giata_image_urls(giata)
    _giata_images_cache[giata] = {'ts': time.time(), 'images': images}
    return jsonify({'images': images})


@app.route('/api/ai/usage', methods=['GET'])
def api_ai_usage():
    """Aufsummierte KI-Kosten (heute/Monat/gesamt) für die Footer-Anzeige — ohne
    selbst einen KI-Aufruf auszulösen."""
    if (err := _require_api()):
        return err
    return jsonify(_ai_usage_totals())


@app.route('/api/ai/usage', methods=['DELETE'])
def api_ai_usage_reset():
    """KI-Kostenzähler auf null setzen (heute, Monat und gesamt).

    Betrifft ausschließlich die drei Zähler-Buckets in `meta`. Der KI-Verlauf und
    die je Ergebnis gespeicherten Einzelkosten bleiben unangetastet — die Zähler
    sind eine reine Aufsummierung und lassen sich daraus nicht rekonstruieren,
    das Zurücksetzen ist also endgültig.

    Geschrieben wird '{}' statt die Zeile zu löschen: `_ai_usage_calc` liest
    daraus sauber Nullen, und ein fehlender Schlüssel verhält sich damit genauso
    wie ein geleerter.
    """
    if (err := _require_api()):
        return err
    for key in ('ai_usage_totals', 'ai_usage_today', 'ai_usage_month'):
        _meta_set(key, '{}')
    log.info("KI-Kostenzähler zurückgesetzt (heute, Monat, gesamt)")
    return jsonify(_ai_usage_totals())


# ── PWA (installierbar) ──────────────────────────────────────────────────────────

@app.route('/manifest.json')
def manifest():
    root = request.script_root or ''
    resp = jsonify({
        'name': 'TUIWatch – Reisepreis-Tracker', 'short_name': 'TUIWatch',
        'lang': 'de', 'start_url': root + '/', 'scope': root + '/',
        'display': 'standalone', 'background_color': '#0d1117', 'theme_color': '#0d1117',
        'icons': [
            {'src': root + '/icon-192.png', 'sizes': '192x192', 'type': 'image/png',
             'purpose': 'any maskable'},
            {'src': root + '/icon-512.png', 'sizes': '512x512', 'type': 'image/png',
             'purpose': 'any maskable'},
        ],
    })
    resp.headers['Cache-Control'] = 'no-cache'
    return resp


_SW_JS = """const C='tuiwatch-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>self.clients.claim());
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET') return;
  var u=new URL(e.request.url);
  // API-Antworten nie cachen: sie unterscheiden sich pro Aufruf, und bei
  // abgelaufener Cloudflare-Access-Sitzung kommt statt Daten ein Redirect auf
  // den Login zurueck. Aus dem Cache wuerden dann veraltete Daten ausgeliefert,
  // statt dass die Oberflaeche den Ablauf bemerkt und neu laedt.
  if(u.origin!==self.location.origin||u.pathname.indexOf('/api/')!==-1) return;
  e.respondWith(fetch(e.request).then(r=>{
    try{ if(r&&r.ok){ const c=r.clone(); caches.open(C).then(x=>x.put(e.request,c)); } }catch(_){ }
    return r;
  }).catch(()=>caches.match(e.request)));
});
"""


@app.route('/sw.js')
def service_worker():
    resp = make_response(_SW_JS)
    resp.headers['Content-Type'] = 'application/javascript'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp


@app.route('/icon-192.png')
def icon_192():
    return send_file(_BASE + '/icon-192.png')


@app.route('/icon-512.png')
def icon_512():
    return send_file(_BASE + '/icon-512.png')


@app.route('/login', methods=['GET', 'POST'])
def login():
    cfg = load_config()
    if _is_ingress() or is_valid_session(request.cookies.get('session')):
        return redirect(url_for('index'))
    error = None
    step = 'password'
    remember_days = _twofa_remember_days(cfg)

    def _grant(ip):
        clear_failed_attempts(ip)
        hours = int(cfg.get('session_hours', 24))
        token = create_session(hours)
        resp = make_response(redirect(url_for('index')))
        resp.set_cookie('session', token, httponly=True, samesite='Lax', secure=request.is_secure,
                        max_age=hours * 3600)
        resp.delete_cookie(twofa.PENDING_COOKIE)
        return resp

    if request.method == 'POST':
        ip = get_client_ip(request)
        if is_rate_limited(ip):
            error = 'Zu viele Fehlversuche. Bitte 15 Minuten warten.'
        elif request.form.get('step') == 'code':
            # Schritt 2: nur mit gültiger Vormerkung aus Schritt 1 (Passwort)
            pre = request.cookies.get(twofa.PENDING_COOKIE)
            if not twofa.pending_valid(pre):
                return redirect(url_for('login'))
            if twofa.check_code(request.form.get('code', '')):
                twofa.pending_drop(pre)
                resp = _grant(ip)
                if remember_days and request.form.get('remember_device'):
                    resp.set_cookie(twofa.TRUST_COOKIE, twofa.trust_device(),
                                    httponly=True, samesite='Lax', secure=request.is_secure,
                                    max_age=remember_days * 86400)
                log.info("Anmeldung mit Zwei-Faktor-Code")
                return resp
            record_failed_attempt(ip)
            log.warning("Zwei-Faktor-Code falsch (IP %s)", log_safe(ip))
            error = 'Ungültiger Code.'
            step = 'code'
        elif (secrets.compare_digest(request.form.get('username', ''),
                                     str(cfg.get('username', 'admin')))
              and secrets.compare_digest(request.form.get('password', ''),
                                         _login_password(cfg))):
            if _twofa_required() and not twofa.device_trusted(
                    request.cookies.get(twofa.TRUST_COOKIE), remember_days):
                resp = make_response(render_template(
                    'login.html', error=None, step='code', remember_days=remember_days,
                    script_root=request.script_root))
                resp.set_cookie(twofa.PENDING_COOKIE, twofa.pending_new(), httponly=True,
                                samesite='Lax', secure=request.is_secure, max_age=twofa.PENDING_TTL)
                return resp
            return _grant(ip)
        else:
            record_failed_attempt(ip)
            error = 'Ungültige Anmeldedaten.'
    return make_response(render_template('login.html', error=error, step=step,
                                         remember_days=remember_days,
                                         script_root=request.script_root))


def _twofa_bypassed() -> bool:
    """Notzugang: Add-on-Option `twofa_reset` (HA → Add-on → Konfiguration)
    überspringt die Zwei-Faktor-Abfrage, solange sie an ist — für den Fall, dass
    Handy und Backup-Codes weg sind. Sie löscht bewusst nichts: nach dem Login
    lässt sich die 2FA in den Einstellungen abschalten oder neu einrichten."""
    return bool(load_options().get('twofa_reset'))


def _twofa_required() -> bool:
    if not twofa.enabled():
        return False
    if _twofa_bypassed():
        log.warning("Zwei-Faktor-Abfrage übersprungen: Add-on-Option twofa_reset ist an "
                    "— nach dem Login wieder ausschalten")
        return False
    return True


def _twofa_remember_days(cfg: dict | None = None) -> int:
    try:
        days = int((cfg or load_config()).get('twofa_remember_days', 30))
    except (TypeError, ValueError):
        days = 30
    return max(0, min(days, twofa.MAX_TRUST_DAYS))


# ── Zwei-Faktor-Anmeldung einrichten (Einstellungen → Anmeldung) ──────────────
# Die Routen hängen an der normalen API-Anmeldung, also auch über Ingress
# erreichbar — dort hat HA angemeldet. Abschalten verlangt einen gültigen Code,
# damit eine offen gelassene Sitzung allein die 2FA nicht entfernen kann.

@app.route('/api/connection-info', methods=['GET'])
def api_connection_info():
    """Was TUIWatch über die aktuelle Verbindung sieht — als Hilfe für die
    Einstellung „Eigene Reverse-Proxys“. Nur geprüfte IP-Literale gehen zurück."""
    if (err := _require_api()):
        return err
    peer = _peer_addr(request)
    chain = [p.strip() for p in (request.headers.get('X-Forwarded-For') or '').split(',')]
    chain = [p for p in chain if p and _is_valid_ip(p)][:10]
    nets = _trusted_proxy_nets()
    trusted = bool(nets) and _in_nets(peer, nets)
    suggestion = ''
    if chain and not trusted and _is_valid_ip(peer):
        addr = ipaddress.ip_address(peer)
        if addr.version == 4 and addr in ipaddress.ip_network('172.16.0.0/12'):
            # Docker-Netz: Container-IPs wechseln, das Netz bleibt → /16
            suggestion = str(ipaddress.ip_network(f'{peer}/16', strict=False))
        else:
            suggestion = peer
    return jsonify({'peer': peer, 'forwarded': chain, 'detected': get_client_ip(request),
                    'trusted': trusted, 'suggestion': suggestion,
                    'ingress': _is_ingress()})


@app.route('/api/2fa', methods=['GET'])
def api_2fa_status():
    if (err := _require_api()):
        return err
    return jsonify(dict(twofa.status(_twofa_remember_days()), ingress=_is_ingress(),
                        remember_days=_twofa_remember_days(), bypassed=_twofa_bypassed()))


@app.route('/api/2fa/setup', methods=['POST'])
def api_2fa_setup():
    if (err := _require_api()):
        return err
    if twofa.enabled():
        return jsonify({'error': 'already_enabled'}), 400
    secret = twofa.start_setup()
    account = str(load_config().get('username', 'admin'))[:64]
    uri = twofa.otpauth_uri(secret, account)
    return jsonify({'secret': secret, 'uri': uri, 'qr': twofa.qr_svg(uri)})


@app.route('/api/2fa/enable', methods=['POST'])
def api_2fa_enable():
    if (err := _require_api()):
        return err
    codes = twofa.confirm_setup((request.get_json(silent=True) or {}).get('code', ''))
    if codes is None:
        return jsonify({'error': 'bad_code'}), 400
    log.info("Zwei-Faktor-Anmeldung aktiviert")
    return jsonify({'ok': True, 'backup_codes': codes})


@app.route('/api/2fa/disable', methods=['POST'])
def api_2fa_disable():
    if (err := _require_api()):
        return err
    if not twofa.enabled():
        return jsonify({'ok': True})
    # Kaputte twofa.json: kein Code kann mehr passen — Abschalten ohne Code, sonst
    # käme man aus dem fail-closed-Zustand nicht mehr heraus.
    if not twofa.corrupt() and not twofa.check_code(
            (request.get_json(silent=True) or {}).get('code', '')):
        return jsonify({'error': 'bad_code'}), 400
    twofa.disable()
    log.info("Zwei-Faktor-Anmeldung deaktiviert")
    return jsonify({'ok': True})


@app.route('/api/2fa/forget-devices', methods=['POST'])
def api_2fa_forget_devices():
    if (err := _require_api()):
        return err
    twofa.forget_devices()
    log.info("Gemerkte Geräte der Zwei-Faktor-Anmeldung vergessen")
    return jsonify({'ok': True})


@app.route('/logout')
def logout():
    token = request.cookies.get('session')
    if token in sessions:
        del sessions[token]
        save_sessions()
    resp = make_response(redirect('/login'))
    resp.delete_cookie('session')
    return resp


def _ui_flags(cfg: dict) -> dict:
    """Einstellungen, die die Hauptseite beim Aufbau als `G` übernimmt. Dieselbe
    Quelle für den Seitenaufbau und für die Antwort auf „Speichern" — so zieht
    die Seite nach dem Speichern ohne Neuladen nach."""
    return {
        'iv': int(cfg.get('poll_interval', POLL_INTERVAL_DEFAULT)),
        # jeder konfigurierte Anbieter zählt — bis 0.117.2 fehlte Perplexity hier,
        # mit nur einem Perplexity-Key blieben alle KI-Knöpfe ausgeblendet
        'ai': bool(ai_routes._configured_ai_providers(cfg)),
        'homeLoc': (cfg.get('trippilot_home_location') or '').strip(),
        'check24': bool(cfg.get('enable_check24_compare', False)),
        'strFlights': bool(cfg.get('enable_str_flights', False)),
        'fraFlights': bool(cfg.get('enable_fra_flights', False)),
        'mucFlights': bool(cfg.get('enable_muc_flights', False)),
        'fkbFlights': bool(cfg.get('enable_fkb_flights', False)),
        'vieFlights': bool(cfg.get('enable_vie_flights', False)),
        'share': bool(cfg.get('enable_public_share', False)),
        'notes': nc_notes_configured(),
    }


@app.route('/')
def index():
    if not _auth_ok(request):
        return redirect(url_for('login'))
    ui = _ui_flags(load_config())
    return make_response(render_template(
        'index.html', script_root=request.script_root,
        poll_interval=ui['iv'], ai_enabled=ui['ai'],
        trippilot_home_location=ui['homeLoc'],
        is_ingress=_is_ingress(),
        check24_enabled=ui['check24'], str_flights_enabled=ui['strFlights'],
        fra_flights_enabled=ui['fraFlights'], muc_flights_enabled=ui['mucFlights'],
        fkb_flights_enabled=ui['fkbFlights'], vie_flights_enabled=ui['vieFlights'],
        share_enabled=ui['share'],
        notes_enabled=ui['notes'],
        hotel_chains=HOTEL_CHAINS, app_version=APP_VERSION))


# ── Routen: API ────────────────────────────────────────────────────────────────

def _auto_archive_expired() -> int:
    """Archiviert Angebote automatisch, deren Rückreisedatum in der Vergangenheit
    liegt. Solche Reisen lassen sich nicht mehr live abfragen — sie bleiben aber als
    Verlauf/Überblick erhalten. Gibt die Anzahl neu archivierter Angebote zurück."""
    today = time.strftime('%Y-%m-%d')
    with db() as con:
        rows = con.execute(
            "SELECT id, COALESCE(label,'') l, COALESCE(hotel,'') h FROM offers "
            "WHERE COALESCE(archived,0)=0 AND return_date IS NOT NULL "
            "AND return_date != '' AND return_date < ?", (today,)).fetchall()
        if rows:
            con.execute(
                "UPDATE offers SET archived=1 WHERE COALESCE(archived,0)=0 "
                "AND return_date IS NOT NULL AND return_date != '' AND return_date < ?",
                (today,))
    for r in rows:
        log.info("Angebot #%d (%s) automatisch archiviert (Reise abgelaufen)",
                 r['id'], r['l'] or r['h'] or f"#{r['id']}")
    return len(rows)


_OFFER_NIGHTS_RE = re.compile(r'^(\d+)\s*Nächte')


def _offer_nights(details: str) -> int | None:
    """Nächte-Anzahl aus dem 'details'-Text ('10 Nächte ab 18.09.2025 · ...') —
    kein eigenes DB-Feld, der Scraper schreibt sie nur als führenden Textteil.
    None, wenn nicht erkennbar (z. B. bei history_only-Altdaten)."""
    m = _OFFER_NIGHTS_RE.match((details or '').strip())
    return int(m.group(1)) if m else None


# Wie viele Messpunkte je Angebot fuer Delta und Trend geholt werden. 12 ist der
# Bedarf von `_trend_from_prices`; die zwei Werte fuers Delta stecken darin.
_RECENT_PRICES = 12

# Gesamtstatistik je Angebot (min/max/Schnitt/Anzahl ueber die GANZE Historie),
# zwischengespeichert unter dem Zeitstempel der letzten Messzeile.
#
# Das ist der einzige Teil von `/api/offers`, dessen Aufwand mit der Historie
# waechst: die uebrigen Abfragen holen ueber `idx_hist_offer` nur die letzten
# Zeilen (zusammen 0,8 ms bei 20 Angeboten), die Statistik las jedes Mal alle
# 58.000 Zeilen (14 ms) — und das alle 5 s, obwohl sich zwischen zwei Pruefrunden
# nichts daran aendert. Sobald eine neue Zeile dazukommt, aendert sich auch die
# letzte Messzeile, und der Eintrag wird neu berechnet.
_stats_cache: dict[int, tuple] = {}


def _offer_price_stats(con, offer_id: int, last_ts) -> dict:
    """Gesamtstatistik eines Angebots, aus dem Cache wenn seit der letzten
    Messzeile nichts passiert ist."""
    hit = _stats_cache.get(offer_id)
    if hit and hit[0] == last_ts:
        return hit[1]
    row = con.execute(
        'SELECT MIN(price) mn, MAX(price) mx, AVG(price) av, COUNT(*) c '
        'FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL',
        (offer_id,)).fetchone()
    stats = {'mn': row['mn'], 'mx': row['mx'], 'av': row['av'], 'c': row['c']}
    _stats_cache[offer_id] = (last_ts, stats)
    return stats


def _stats_cache_drop(offer_id: int | None = None) -> None:
    """Cache-Eintrag verwerfen — nach dem Zuruecksetzen eines Angebots oder einem
    Restore, wo Zeilen verschwinden bzw. dazukommen, ohne dass sich zwingend die
    letzte Messzeile aendert."""
    if offer_id is None:
        _stats_cache.clear()
    else:
        _stats_cache.pop(offer_id, None)


def _avg30_all(con, cutoff: int) -> dict:
    """30-Tage-Schnitt je Angebot in EINER Abfrage: {offer_id: (schnitt, anzahl)}.

    Ueber `ts` eingegrenzt, damit traegt `idx_hist_offer` — der Aufwand haengt
    weder an der Angebotszahl noch an der Laenge der Historie, sondern nur an den
    letzten 30 Tagen."""
    return {r['offer_id']: (r['av'], r['c']) for r in con.execute(
        'SELECT offer_id, AVG(price) av, COUNT(*) c FROM price_history '
        'WHERE ok=1 AND price IS NOT NULL AND ts>=? GROUP BY offer_id',
        (cutoff,)).fetchall()}


def _collect_offers() -> list[dict]:
    """Baut die Angebotsliste (mit letztem Preis, Delta, Statistik) — genutzt von
    der API, dem E-Mail-Versand und dem Übersichts-Sensor."""
    _auto_archive_expired()
    out = []
    with db() as con:
        offers = con.execute('SELECT * FROM offers ORDER BY id').fetchall()
        # Kalender-Bewegungen fuer ALLE Angebote in einem Query — frueher lief hier
        # je Angebot ein _calendar_moves(), das saemtliche calendar_history-Zeilen
        # nach Python holte, obwohl davon nur max(ts) gebraucht wird.
        cal_last_moves = _calendar_last_move_ts(con)
        # 30-Tage-Schnitt fuer alle Angebote in einem Query, siehe _avg30_all().
        s30_all = _avg30_all(con, int(time.time()) - 30 * 86400)
        for o in offers:
            last = con.execute(
                'SELECT * FROM price_history WHERE offer_id=? ORDER BY ts DESC LIMIT 1',
                (o['id'],)).fetchone()
            # Die letzten Messpunkte (neueste zuerst) decken beides ab: die zwei
            # Werte fuer das Delta und die zwoelf fuer den Trend — frueher zwei
            # getrennte Abfragen.
            recent = [r['price'] for r in con.execute(
                'SELECT price FROM price_history WHERE offer_id=? AND ok=1 '
                'AND price IS NOT NULL ORDER BY ts DESC LIMIT ?',
                (o['id'], _RECENT_PRICES)).fetchall()]
            prices = recent[:2]
            delta = None
            if len(prices) == 2:
                delta = prices[0] - prices[1]
            last_ok_price = prices[0] if prices else None
            stats = _offer_price_stats(con, o['id'], last['ts'] if last else None)
            # 30-Tage-Schnitt: ordnet den aktuellen Preis ein („8 % unter Ø 30 T")
            s30_av, s30_c = s30_all.get(o['id'], (None, 0))
            avg30 = round(s30_av) if s30_c >= 2 and s30_av else None
            cur_price = last['price'] if last else None
            vs_avg30 = None
            if avg30 and cur_price is not None and s30_av:
                vs_avg30 = round((cur_price - s30_av) / s30_av * 100, 1)
            trend = _trend_from_prices(recent)
            checking = o['id'] in _checking
            # Nur echte Bewegungen (>=2 bekannte Preise je Reisedatum) zaehlen als
            # Aenderung, nicht der allererste Kalender-Abruf (reine Baseline).
            last_move_ts = cal_last_moves.get(o['id'], 0)
            calendar_alert = bool(last_move_ts and last_move_ts > (o['calendar_seen_ts'] or 0))
            avail = None
            if last and last['available'] is not None:
                avail = bool(last['available'])
            out.append({
                'id': o['id'], 'url': o['url'], 'label': o['label'],
                'hotel': o['hotel'], 'details': o['details'], 'room': o['room'],
                'nights': _offer_nights(o['details']),
                'dep_airport': o['dep_airport'],
                'flight_out': o['flight_out'], 'flight_ret': o['flight_ret'],
                'location': o['location'], 'city': o['city'],
                'region': o['region'], 'country': o['country'],
                'pdf_url': o['pdf_url'], 'image_url': o['image_url'] or '',
                'booking_code': o['booking_code'] or '',
                'room_booking_code': o['room_booking_code'] or '',
                'giata': _giata_from_url(o['url']),
                'total_price': o['total_price'],
                'travellers_count': o['travellers_count'],
                'paused': bool(o['paused']),
                'archived': bool(o['archived']),
                'notify_muted': bool(o['notify_muted']),
                'notify_calendar_muted': bool(o['notify_calendar_muted']),
                'is_foreign': bool(o['is_foreign']),
                'foreign_list': (o['foreign_list'] or '') if o['is_foreign'] else '',
                'foreign_icon': (o['foreign_icon'] or '') if o['is_foreign'] else '',
                'history_only': bool(o['history_only']),
                'return_date': o['return_date'] or '',
                'tags': (_json_loads_safe(o['tags'], []) if o['tags'] else []),
                'cancellation': o['cancellation'], 'stars': o['stars'],
                'rating': o['rating'], 'rating_count': o['rating_count'],
                'recommendation': o['recommendation'],
                'target_price': o['target_price'],
                'booked_price': o['booked_price'],
                'booked_room': o['booked_room'] or '',
                'booked_room_differs': booked_room_differs(o),
                'price': last['price'] if last else None,
                'last_ok_price': last_ok_price,
                'old_price': last['old_price'] if last else None,
                'discount': last['discount'] if last else None,
                'available': avail,
                # vacancy-check: Live-Bestätigung + Preis-Split des letzten Polls
                'vac_ok': (None if not last or last['vac_ok'] is None
                           else bool(last['vac_ok'])),
                'price_hotel': last['price_hotel'] if last else None,
                'price_flight_out': last['price_flight_out'] if last else None,
                'price_flight_ret': last['price_flight_ret'] if last else None,
                'luggage': (_json_loads_safe(o['luggage'], None) if o['luggage'] else None),
                'flight_options': (_json_loads_safe(o['flight_options'], [])
                                   if o['flight_options'] else []),
                'flight_pin': o['flight_pin'] or '',
                'last_booked': o['last_booked'] or '',
                'deposit_pct': o['deposit_pct'],
                'final_payment_date': o['final_payment_date'] or '',
                'errata': (_json_loads_safe(o['errata'], []) if o['errata'] else []),
                'flight_segments': (_json_loads_safe(o['flight_segments'], None)
                                    if o['flight_segments'] else None),
                'hotel_supplier': o['hotel_supplier'] or '',
                'flight_flags': (_json_loads_safe(o['flight_flags'], None)
                                 if o['flight_flags'] else None),
                'ok': bool(last['ok']) if last else None,
                'note': last['note'] if last else '',
                'last_ts': last['ts'] if last else None,
                'delta': delta,
                'min_price': stats['mn'], 'max_price': stats['mx'],
                'avg_price': round(stats['av']) if stats['av'] is not None else None,
                'samples': stats['c'],
                'avg30_price': avg30, 'vs_avg30': vs_avg30,
                'trend': trend,
                'checking': checking,
                'calendar_alert': calendar_alert,
                'calendar_paused': bool(o['calendar_paused']),
                'comparable': not is_single_room(f"{o['room']} {o['details']}"),
                'board': o['board'] or '',
                'check24_linked': bool(o['check24_hotel_id']),
            })
        # Buchungszeitpunkt-Ampel aus dem Preisbarometer (Booking-Kurve). Bewusst
        # EIN Aufruf für die ganze Liste statt je Angebot: die Liste wird alle 5 s
        # gepollt, `market_basket` cacht Kurve und Signale entsprechend und geht für
        # die Region-Zuordnung nur an den `meta`-Cache, nie ins Netz.
        signals = market_basket.offer_signals(con, offers)
    for row in out:
        row['booking'] = signals.get(row['id'])
    return out


@app.route('/api/busy', methods=['GET'])
def api_busy():
    """Nur die laufenden Hintergrund-Aufgaben — **ohne jeden Datenbankzugriff**.

    Genau das ist der Zweck: direkt nach dem Start hält der Poller die SQLite-Datei,
    und `/api/offers` wartet dann mehrere Sekunden auf seine erste Antwort. Die
    Oberfläche stünde so lange leer da. Dieser Endpunkt liest ausschließlich
    In-Memory-Zustand und antwortet auch dann sofort, wenn die DB gerade gesperrt
    ist — damit der Startbildschirm sagen kann, WORAUF gewartet wird."""
    if (err := _require_api()):
        return err
    return jsonify({'busy': busy_labels()})


@app.route('/api/healthcheck', methods=['GET', 'POST'])
def api_healthcheck_route():
    """GET: letztes Selbsttest-Ergebnis (oder noch leer). POST: neuen Selbsttest
    starten und auf das Ergebnis warten."""
    if (err := _require_api()):
        return err
    if request.method == 'POST':
        return jsonify(_run_healthcheck(wait=True))
    with _health_lock:
        st = dict(_health_state)
    return jsonify(st)


@app.route('/api/market-trend')
def api_market_trend():
    """Marktweiter Preistrend über alle geprüften Angebote: ein rollierendes 14-Tage-
    Fenster (`trend`, reagiert auf aktuelle Bewegung) sowie ein Index seit Beginn der
    Aufzeichnung (`index`, Basis 100 — fängt auch langsame Bewegungen über mehrere
    Wochen), jeweils global und aufgeschlüsselt nach Destination.
    `basket` ergänzt dieselben Kennzahlen aus dem täglichen Preisbarometer
    (`market_basket`) — gleiche Datenform, aber auf Basis aller Hotels einer Region
    statt nur der eigenen getrackten Angebote."""
    if (err := _require_api()):
        return err
    return jsonify(market_trend_payload())


def market_trend_payload() -> dict:
    """Daten für /api/market-trend — auch vom MCP-Server genutzt."""
    with db() as con:
        regions = [r['region'] for r in con.execute(
            "SELECT DISTINCT region FROM price_moves WHERE region!=''").fetchall()]
        glob = {'trend': _market_trend(con), 'index': _market_index(con)}
        by_region = []
        for r in sorted(regions):
            t, i = _market_trend(con, region=r), _market_index(con, region=r)
            if t or i:
                by_region.append({'region': r, 'trend': t, 'index': i})
    return {'global': glob, 'by_region': by_region,
            'basket': market_basket.basket_payload()}


@app.route('/api/market-trend/recompute', methods=['POST'])
def api_market_trend_recompute():
    """Markttrend komplett neu aus `price_history`/`offer_events` aufbauen — z. B.
    nachdem ein Zimmerwechsel-Preissprung fälschlich mitgezählt wurde (vor einer
    Korrektur an der Berechnungslogik) oder um eine spätere Fehlerbehebung rückwirkend
    auf die bereits gesammelten Daten anzuwenden, ohne sie komplett zu verlieren."""
    if (err := _require_api()):
        return err
    with db() as con:
        con.execute('DELETE FROM price_moves')
        _backfill_price_moves(con)
        n = con.execute('SELECT COUNT(*) c FROM price_moves').fetchone()['c']
    log.info("Markttrend neu berechnet: %d Datenpunkte", n)
    return jsonify({'recomputed': n})


@app.route('/api/market-trend/region', methods=['DELETE'])
def api_market_trend_region_delete():
    """Markttrend-Daten EINER Destination löschen — Neustart der Aufzeichnung für
    diese Region (z. B. nach verfälschten Datenpunkten), die übrigen Regionen
    bleiben unberührt. Hinweis: ein späteres „Neu berechnen" baut ALLE Regionen
    aus dem Preisverlauf neu auf und stellt die Punkte damit wieder her."""
    if (err := _require_api()):
        return err
    region = ((request.get_json(silent=True) or {}).get('region') or '').strip()
    if not region:
        return jsonify({'error': 'invalid'}), 400
    with db() as con:
        n = con.execute('DELETE FROM price_moves WHERE region=?', (region,)).rowcount
    log.info("Markttrend-Daten für Region „%s“ gelöscht: %d Datenpunkte", region, n)
    return jsonify({'deleted': n, 'region': region})


@app.route('/api/digest', methods=['POST'])
def api_digest():
    """Verschickt den Wochenüberblick sofort (Test/Sofortversand)."""
    if (err := _require_api()):
        return err
    sent = send_digest_now()
    if sent:
        return jsonify({'sent': True})
    return jsonify({'sent': False, 'note': 'Nichts zu berichten oder kein Kanal '
                    '(Telegram/SMTP) konfiguriert.'})


def _sched_next(ts: int, now: int) -> int:
    """Normiert einen errechneten Fälligkeitszeitpunkt für den Zeitplan: alles, was
    bereits erreicht ist, wird zu 0 („beim nächsten Durchlauf"). Ohne das stünde für
    nie gelaufene Aufgaben (letzter Lauf = 0) ein Zeitstempel von 1970 im Payload."""
    return 0 if ts <= now else int(ts)


def _next_prices_task(now: int, interval: int) -> dict:
    """Nächster fälliger Preis-Check über alle aktiven Angebote (inkl. der festen
    Tages-Slots der Preisverlauf-Angebote)."""
    with db() as con:
        offers = [(r['id'], bool(r['history_only']),
                   r['label'] or r['hotel'] or f"#{r['id']}") for r in con.execute(
            'SELECT id, history_only, label, hotel FROM offers '
            'WHERE COALESCE(paused,0)=0 AND COALESCE(archived,0)=0 ORDER BY id').fetchall()]
        last_map = {r['offer_id']: r['m'] for r in con.execute(
            'SELECT offer_id, MAX(ts) m FROM price_history GROUP BY offer_id').fetchall()}
    if not offers:
        return {'next': None, 'note': 'keine aktiven Angebote'}
    nxt, nxt_name, due_now = None, '', 0
    for oid, history_only, name in offers:
        last_ts = last_map.get(oid) or 0
        if history_only:
            ts = now + max(0, _history_only_wait_seconds(oid, last_ts, now))
        else:
            ts = last_ts + interval
        if ts <= now:
            due_now += 1
        if nxt is None or ts < nxt:
            nxt, nxt_name = ts, name
    note = f'{len(offers)} aktiv'
    note += f' · {due_now} fällig' if due_now else f' · als Nächstes: {nxt_name}'
    return {'next': _sched_next(nxt, now), 'note': note}


def _schedule_overview() -> dict:
    """Wann laufen die Hintergrund-Aufgaben das nächste Mal? Alle Zeiten sind
    Frühestens-Angaben: der Poll-Worker schläft zwischen zwei Durchläufen und startet
    fällige Aufgaben erst beim nächsten Aufwachen (siehe `_poll_worker`).

    Konvention je Eintrag: `next` = Zeitstempel, 0 = beim nächsten Durchlauf fällig,
    None = nichts geplant; `disabled` = in den Optionen abgeschaltet."""
    now = int(time.time())
    cfg = load_config()
    try:
        interval = max(MIN_POLL_INTERVAL, int(cfg.get('poll_interval', POLL_INTERVAL_DEFAULT)
                                              or POLL_INTERVAL_DEFAULT))
    except (TypeError, ValueError):
        interval = POLL_INTERVAL_DEFAULT
    tasks = [dict(key='prices', label='Preis-Checks', **_next_prices_task(now, interval))]

    # Suchabos — je Abo im eigenen Takt oder 1×/Intervall, mindestens stündlich
    # (siehe watch._maybe_check_watches)
    with db() as con:
        wrows = con.execute(
            'SELECT last_checked, check_hours FROM saved_searches '
            'WHERE COALESCE(watch,0)=1').fetchall()
    wnext = min(((r['last_checked'] or 0) + watch._watch_interval(r['check_hours'], interval)
                 for r in wrows), default=None)
    tasks.append({'key': 'watches', 'label': 'Suchabos',
                  'next': _sched_next(wnext, now) if wrows else None,
                  'note': f"{len(wrows)} beobachtete Suche(n)" if wrows
                          else 'keine beobachtete Suche'})

    # Preiskalender — 1×/Tag je Angebot, max. 10 Angebote je Durchlauf
    if cfg.get('calendar_daily_refresh', True):
        with db() as con:
            row = con.execute(
                'SELECT COUNT(*) n, MIN(c.ts) m FROM calendar_cache c JOIN offers o '
                'ON o.id = c.offer_id WHERE COALESCE(o.paused,0)=0 '
                'AND COALESCE(o.archived,0)=0').fetchone()
        tasks.append({'key': 'calendar', 'label': 'Preiskalender',
                      'next': _sched_next((row['m'] or 0) + 86400, now) if row['n'] else None,
                      'note': f"{row['n']} Kalender · max. 10 je Durchlauf" if row['n']
                              else 'noch kein Kalender abgerufen'})
    else:
        tasks.append({'key': 'calendar', 'label': 'Preiskalender', 'next': None,
                      'disabled': True, 'note': 'täglicher Refresh abgeschaltet'})

    tasks.append(dict(key='basket', label='Preisbarometer', **market_basket.schedule_info()))

    # Aktionscodes — eigener Takt (aktionscode_interval), mindestens 30 min
    try:
        ak_interval = max(1800, int(cfg.get('aktionscode_interval', 21600) or 21600))
    except (TypeError, ValueError):
        ak_interval = 21600
    try:
        ak_last = int(_meta_get('aktion_checked', 0) or 0)
    except (TypeError, ValueError):
        ak_last = 0
    tasks.append({'key': 'aktion', 'label': 'Aktionscodes', 'last': ak_last or None,
                  'next': _sched_next(ak_last + ak_interval, now),
                  'note': f'alle {_dur(ak_interval)}'})

    # Flugpläne — STR/FRA-Zielliste/MUC, je eigener Warm-Poller mit eigenem
    # Takt (_str_/_fra_board_/_muc_/_fkb_/_vie_flights_worker), nur
    # aktive Flughäfen zählen mit.
    import str_flights_client
    import fra_board_client
    import muc_flights_client
    import fkb_flights_client
    import vie_flights_client
    flight_srcs = []
    if cfg.get('enable_str_flights', False):
        flight_srcs.append(('STR', str_flights_client.last_fetch_ts(), str_flights_client.CACHE_TTL))
    if cfg.get('enable_fra_flights', False):
        flight_srcs.append(('FRA-Zielliste', fra_board_client.last_fetch_ts(),
                            fra_board_client.REFRESH_INTERVAL))
    if cfg.get('enable_muc_flights', False):
        muc_last = muc_flights_client.status().get('checked_ts') or 0
        flight_srcs.append(('MUC', muc_last, muc_flights_client.CHECK_INTERVAL))
    if cfg.get('enable_fkb_flights', False):
        flight_srcs.append(('FKB', fkb_flights_client.last_fetch_ts(), fkb_flights_client.CACHE_TTL))
    if cfg.get('enable_vie_flights', False):
        flight_srcs.append(('VIE', vie_flights_client.last_fetch_ts(), vie_flights_client.REFRESH_INTERVAL))
    if flight_srcs:
        soonest = min((last or 0) + interval for _, last, interval in flight_srcs)
        note = '/'.join(name for name, _, _ in flight_srcs) + ' aktiv'
        tasks.append({'key': 'flights', 'label': 'Flugpläne', 'next': _sched_next(soonest, now),
                      'note': note})
    else:
        tasks.append({'key': 'flights', 'label': 'Flugpläne', 'next': None, 'disabled': True,
                      'note': 'kein Flughafen aktiviert'})

    # API-Selbsttest — 1×/Tag
    with _health_lock:
        hc_last = int(_health_state.get('ts') or 0)
    tasks.append({'key': 'health', 'label': 'API-Selbsttest', 'last': hc_last or None,
                  'next': _sched_next(hc_last + 86400, now), 'note': 'täglich'})

    # Auto-Backup — wöchentlich nach /addon_config
    if cfg.get('auto_backup', True):
        try:
            bk_last = int(_meta_get('last_auto_backup', 0) or 0)
        except (TypeError, ValueError):
            bk_last = 0
        tasks.append({'key': 'backup', 'label': 'Backup', 'last': bk_last or None,
                      'next': _sched_next(bk_last + backup_routes.AUTO_BACKUP_INTERVAL, now),
                      'note': 'wöchentlich'})
    else:
        tasks.append({'key': 'backup', 'label': 'Backup', 'next': None, 'disabled': True,
                      'note': 'Auto-Backup abgeschaltet'})

    tasks.append(dict(key='digest', label='Zusammenfassung', **_digest_schedule(cfg)))

    # 0 (= sofort fällig) vor allen datierten Einträgen, „nichts geplant" ans Ende
    tasks.sort(key=lambda t: (t.get('next') is None, t.get('next') or 0))
    return {'now': now, 'poll_interval': interval, 'poll_gap': _poll_gap(),
            'busy': busy_labels(), 'tasks': tasks}


def _digest_schedule(cfg: dict) -> dict:
    """Nächster Wochenüberblick (siehe digest._maybe_send_digest): fester Wochentag,
    höchstens 1×/ISO-Woche, verpasste Wochen werden noch in derselben Woche nachgeholt."""
    if not cfg.get('digest_enabled'):
        return {'next': None, 'disabled': True, 'note': 'nicht aktiviert'}
    try:
        target = min(7, max(1, int(cfg.get('digest_weekday', 1) or 1)))
    except (TypeError, ValueError):
        target = 1
    today = date.today()
    y, w, _ = today.isocalendar()
    days = ('Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag')
    note = f'wöchentlich, {days[target - 1]}'
    if _meta_get('last_digest') == f'{y}-W{w:02d}':   # diese Woche schon raus
        d = today + timedelta(days=(7 - today.isoweekday()) + target)
    elif today.isoweekday() >= target:                # überfällig oder heute dran
        return {'next': 0, 'note': note}
    else:
        d = today + timedelta(days=target - today.isoweekday())
    return {'next': int(datetime(d.year, d.month, d.day).timestamp()), 'note': note}


def _dur(seconds: int) -> str:
    """Kurze Dauer in Klartext („6 h", „45 min") für die Zeitplan-Notizen."""
    if seconds >= 86400:
        return f'{round(seconds / 86400)} Tage' if seconds >= 172800 else '1 Tag'
    if seconds >= 3600:
        h = seconds / 3600
        return f'{h:.0f} h' if abs(h - round(h)) < 0.05 else f'{h:.1f} h'
    return f'{max(1, round(seconds / 60))} min'


@app.route('/api/schedule', methods=['GET'])
def api_schedule():
    """Zeitplan der Hintergrund-Aufgaben (Rechtsklick aufs Logo)."""
    if (err := _require_api()):
        return err
    return jsonify(_schedule_overview())


@app.route('/api/console')
def api_console():
    """Live-Ticker für das Overlay-Panel (Doppelklick aufs Logo), älteste zuerst.
    Standardmäßig nur die letzten `limit` Zeilen: das Panel pollt im 2-Sekunden-Takt
    und baut seinen Inhalt jedes Mal komplett neu auf — den vollen 2000-Zeilen-Puffer
    zu übertragen und zu rendern würde den Browser unnötig beschäftigen. Wer im
    ganzen Log suchen will, nimmt `/api/logs` (Konsolen-Tab unter „Meldungen &
    Fehler", mit Text- und Stufenfilter)."""
    if (err := _require_api()):
        return err
    try:
        limit = max(50, min(_log_buffer.maxlen, int(request.args.get('limit', 300))))
    except (TypeError, ValueError):
        limit = 300
    return jsonify({'lines': list(_log_buffer)[-limit:], 'total': len(_log_buffer)})


@app.route('/api/notifications', methods=['GET'])
def api_notifications():
    """Verlauf der gesendeten Benachrichtigungen (HA/Telegram), neueste zuerst."""
    if (err := _require_api()):
        return err
    with db() as con:
        rows = con.execute(
            'SELECT ts, channel, title, message, tag, ok FROM notify_log '
            'ORDER BY id DESC LIMIT 200').fetchall()
    return jsonify({'items': [dict(r) for r in rows]})


@app.route('/api/errors', methods=['GET'])
def api_errors():
    """Letzte Warnungen/Fehler aus dem In-Memory-Puffer (seit Add-on-Start),
    neueste zuerst — Diagnose ohne HA-Log."""
    if (err := _require_api()):
        return err
    return jsonify({'items': list(reversed(_warn_buffer))})


def _read_kv(path: str) -> dict:
    """Zeilen der Form "schluessel wert" (cgroup memory.stat, /proc/meminfo) lesen.
    Fehlt die Datei — anderer Kernel, cgroup v1, kein Container —, kommt ein leeres
    Ergebnis zurueck; die Anzeige laesst die Zeile dann einfach weg."""
    out: dict = {}
    try:
        with open(path, encoding='utf-8') as f:
            for line in f:
                parts = line.split()
                if len(parts) >= 2 and parts[1].isdigit():
                    out[parts[0].rstrip(':')] = int(parts[1])
    except OSError:
        pass
    return out


def _process_table() -> list[dict]:
    """Alle Prozesse dieses Containers mit ihrem RSS, groesster zuerst.

    Der Add-on-Container hat einen eigenen PID-Namensraum: hier steht genau das,
    was Home Assistant als Speicher des Add-ons ausweist — TUIWatch selbst und
    jedes Chromium, das der Browser-Fallback gestartet hat."""
    rows = []
    for pid in os.listdir('/proc'):
        if not pid.isdigit():
            continue
        name, rss, threads = '', 0, 0
        try:
            with open(f'/proc/{pid}/status', encoding='utf-8') as f:
                for line in f:
                    if line.startswith('Name:'):
                        name = line.split(None, 1)[1].strip()
                    elif line.startswith('VmRSS:'):
                        rss = int(line.split()[1])
                    elif line.startswith('Threads:'):
                        threads = int(line.split()[1])
                        break          # steht in /proc/<pid>/status nach VmRSS
        except (OSError, ValueError, IndexError):
            continue                   # Prozess ist zwischendurch beendet worden
        if not name:
            continue
        rows.append({'pid': int(pid), 'name': name,
                     'rss_mb': round(rss / 1024, 1), 'threads': threads})
    rows.sort(key=lambda r: r['rss_mb'], reverse=True)
    return rows


def _cgroup_view(cg: dict, current: int | None) -> dict:
    """Die Posten hinter dem Wert, den Home Assistant anzeigt — vollstaendig.

    `memory.current` ist die Summe. Zeigt man nur `anon`, `file` und `slab`, bleibt
    ein Rest ohne Erklaerung stehen; genau der laesst dann an ein Leck denken. Der
    Rest sind Kernel-Strukturen des Containers: Seitentabellen (bei vielen Threads
    und vielen Speicher-Arenen nicht wenig), Thread-Stacks im Kernel, Sockets — und
    `shmem`, also alles, was im Container in eine tmpfs geschrieben wurde
    (/dev/shm, /tmp), denn das liegt im Speicher, nicht auf der Platte.
    """
    mb = lambda v: round(v / 1048576, 1) if v else (0.0 if v == 0 else None)  # noqa: E731
    # `sock` (Netzwerkpuffer) und `zswap` stecken laut Kernel-Doku weder in anon,
    # file noch kernel — ohne sie blieben 483 MB „nicht zugeordnet" (0.113.31).
    known = sum(cg.get(k, 0) for k in ('anon', 'file', 'kernel', 'sock', 'zswap'))
    # `kernel` fehlt auf aelteren Kerneln; dann bleibt slab der beste Ersatz.
    if 'kernel' not in cg:
        known = sum(cg.get(k, 0) for k in ('anon', 'file', 'slab', 'sock', 'zswap'))
    return {
        'current_mb': mb(current),
        'anon_mb': mb(cg.get('anon')),
        'file_mb': mb(cg.get('file')),
        'slab_mb': mb(cg.get('slab')),
        'kernel_mb': mb(cg.get('kernel')),
        'pagetables_mb': mb(cg.get('pagetables')),
        'kernel_stack_mb': mb(cg.get('kernel_stack')),
        'shmem_mb': mb(cg.get('shmem')),
        'sock_mb': mb(cg.get('sock')),
        'zswap_mb': mb(cg.get('zswap')),
        'other_mb': (round(max(0, current - known) / 1048576, 1)
                     if current and known else None),
    }


_TCP_STATES = {'01': 'ESTABLISHED', '02': 'SYN_SENT', '03': 'SYN_RECV',
               '04': 'FIN_WAIT1', '05': 'FIN_WAIT2', '06': 'TIME_WAIT',
               '07': 'CLOSE', '08': 'CLOSE_WAIT', '09': 'LAST_ACK',
               '0A': 'LISTEN', '0B': 'CLOSING'}


def _hex_addr(s: str) -> str:
    """"0100007F:1F90" aus /proc/net/tcp → "127.0.0.1:8080" (IPv4 und IPv6,
    beide in Host-Byte-Reihenfolge je 32-Bit-Wort abgelegt)."""
    ip_hex, port_hex = s.split(':')
    raw = b''.join(bytes.fromhex(ip_hex[i:i + 8])[::-1] for i in range(0, len(ip_hex), 8))
    ip = ipaddress.ip_address(raw)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return f'{ip}:{int(port_hex, 16)}'


def _socket_table() -> dict:
    """Alle Sockets im Netz-Namensraum des Containers, groesste Warteschlange zuerst.

    `sock` in memory.stat ist Speicher in Netzwerkpuffern — Daten, die gesendet
    werden sollen, aber nicht abfliessen (tx), oder angekommen sind, aber nie
    gelesen werden (rx). Die Warteschlangen zeigen, welche Verbindung das ist."""
    rows, states = [], {}
    for proto in ('tcp', 'tcp6', 'udp', 'udp6'):
        try:
            with open(f'/proc/self/net/{proto}', encoding='utf-8') as f:
                next(f, None)
                for line in f:
                    p = line.split()
                    if len(p) < 5:
                        continue
                    tx, rx = (int(x, 16) for x in p[4].split(':'))
                    st = _TCP_STATES.get(p[3], p[3]) if proto.startswith('tcp') else 'UDP'
                    states[st] = states.get(st, 0) + 1
                    if tx or rx:
                        rows.append({'proto': proto, 'state': st,
                                     'local': _hex_addr(p[1]), 'remote': _hex_addr(p[2]),
                                     'tx_kb': round(tx / 1024, 1),
                                     'rx_kb': round(rx / 1024, 1)})
        except (OSError, ValueError):
            continue
    rows.sort(key=lambda r: r['tx_kb'] + r['rx_kb'], reverse=True)
    sockstat = []
    for name in ('sockstat', 'sockstat6'):
        try:
            with open(f'/proc/self/net/{name}', encoding='utf-8') as f:
                sockstat += [ln.strip() for ln in f if ln.strip()]
        except OSError:
            pass
    return {'states': states, 'queued': rows[:15], 'sockstat': sockstat}


def _rss_mb() -> float:
    """Eigener Speicher in MB (VmRSS aus /proc/self/status)."""
    return round(_read_kv('/proc/self/status').get('VmRSS', 0) / 1024, 1)


def _malloc_trim() -> bool:
    """Freigegebenen Speicher aus den glibc-Arenen ans Betriebssystem zurueckgeben.

    Python gibt freigewordene Bloecke an seinen Allocator zurueck, der sie in den
    Arenen der C-Bibliothek behaelt — fuer das Betriebssystem bleibt der Speicher
    damit belegt. Bei vielen Threads (waitress 32 + Share-Server 8 + Hintergrund)
    legt glibc viele solcher Arenen an; nach einer Runde grosser JSON-Antworten
    steht die Anzeige dauerhaft hoch, obwohl Python die Daten laengst losgelassen
    hat. `malloc_trim(0)` gibt die zusammenhaengenden freien Teile zurueck.

    Gibt es nur mit glibc (Debian-Basis des Add-ons); auf musl fehlt die Funktion,
    dann passiert schlicht nichts."""
    try:
        import ctypes
        libc = ctypes.CDLL('libc.so.6')
        libc.malloc_trim(0)
        return True
    except Exception:
        return False


@app.route('/api/memory/trim', methods=['POST'])
def api_memory_trim():
    """Aufraeumen von Hand: Python-Muell einsammeln, dann die Arenen zurueckgeben.
    Antwortet mit dem Vorher/Nachher, damit sichtbar wird, ob es etwas gebracht hat."""
    if (err := _require_api()):
        return err
    before = _rss_mb()
    freed = _trim_once(auto=False)
    after = round(before - freed, 1)
    log.info("Speicher freigegeben: %.1f MB → %.1f MB (%.1f MB zurueckgegeben)",
             before, after, freed)
    return jsonify({'ok': True, 'before_mb': before, 'after_mb': after,
                    'freed_mb': freed})


@app.route('/api/memory', methods=['GET'])
def api_memory():
    """Woher der Speicherverbrauch kommt, den Home Assistant beim Add-on anzeigt.

    Home Assistant liest den Wert aus der cgroup des Containers. Darin steckt
    dreierlei, das sich sehr unterschiedlich anfuehlt:
      * `anon` — echter Heap: Python selbst, geladene Bibliotheken, ein laufendes
        Chromium. Nur das ist wirklich belegt.
      * `file` — Dateicache (SQLite-Datenbank, Logs). Zaehlt mit, ist aber jederzeit
        rueckholbar; der Kernel gibt ihn unter Druck von selbst wieder her.
      * Rest — Kernel-Strukturen, Sockets, Stacks.
    Ohne diese Aufteilung sieht ein grosser Dateicache aus wie ein Speicherleck."""
    if (err := _require_api()):
        return err
    st = _read_kv('/proc/self/status')
    cg = _read_kv('/sys/fs/cgroup/memory.stat')
    def _num(path: str):
        try:
            with open(path, encoding='utf-8') as f:
                v = f.read().strip()
            return int(v) if v.isdigit() else None
        except OSError:
            return None
    procs = _process_table()
    # Chromium ueber ALLE Prozesse zaehlen, nicht nur ueber die angezeigten:
    # die Renderer-Kinder liegen einzeln oft weit unter den groessten Prozessen.
    chromium = [p for p in procs if 'chrom' in p['name'].lower()]
    procs = procs[:15]
    leftovers = [] if scraper.browser_busy() else _chromium_leftovers()
    return jsonify({
        'self': {'rss_mb': round(st.get('VmRSS', 0) / 1024, 1),
                 # VmHWM: hoechster Stand seit dem Start. Liegt er weit ueber dem
                 # aktuellen Wert, gab es eine einmalige Spitze (PDF-Import,
                 # Kalender-Runde); liegt er gleichauf, waechst der Bedarf stetig.
                 'peak_mb': round(st.get('VmHWM', 0) / 1024, 1),
                 'threads': st.get('Threads', 0)},
        'cgroup': _cgroup_view(cg, _num('/sys/fs/cgroup/memory.current')),
        # Alles aus memory.stat ab 1 MB, roh: damit nie wieder ein Posten
        # unsichtbar bleibt, den die Aufteilung oben nicht kennt.
        'cgroup_raw': {k: round(v / 1048576, 1) for k, v in sorted(cg.items())
                       if v >= 1048576 and not k.startswith(('pg', 'thp', 'work'))},
        'sockets': _socket_table(),
        'processes': procs,
        'chromium': {'count': len(chromium),
                     'rss_mb': round(sum(p['rss_mb'] for p in chromium), 1),
                     'busy': scraper.browser_busy(),
                     'leftover_count': len(leftovers),
                     'leftover_mb': round(sum(mb for _, mb in leftovers), 1)},
        'browser_fallback': bool(load_config().get('browser_fallback', True)),
        'malloc_arena_max': os.environ.get('MALLOC_ARENA_MAX') or '',
        'pythonmalloc': os.environ.get('PYTHONMALLOC') or '',
        'thp_disabled': _thp_disabled(),
        'trim': {'ts': _trim_state['ts'], 'freed_mb': _trim_state['freed_mb'],
                 'auto': _trim_state['auto'], 'every_s': MEMORY_TRIM_INTERVAL},
        'log_buffer': len(_log_buffer),
    })


@app.route('/api/memory/reap', methods=['POST'])
def api_memory_reap():
    """Haengengebliebene Fallback-Browser von Hand beenden (Knopf im Speicher-Tab).
    Derselbe Aufraeumer laeuft ohnehin bei jeder Poll-Runde mit."""
    if (err := _require_api()):
        return err
    if scraper.browser_busy():
        return jsonify({'ok': False, 'killed': 0,
                        'error': 'Gerade laeuft ein Abruf ueber den Browser'}), 409
    return jsonify({'ok': True, 'killed': _reap_orphan_chromium()})


def _mallinfo_mb() -> dict | None:
    """Was der malloc der C-Bibliothek gerade belegt und was er frei, aber
    festhaelt. `fordblks` gross = Speicher ist frei, nur zerstueckelt (malloc_trim
    kommt nicht heran); `uordblks` gross = wirklich in Benutzung."""
    try:
        import ctypes

        class _MI2(ctypes.Structure):
            _fields_ = [(n, ctypes.c_size_t) for n in (
                'arena', 'ordblks', 'smblks', 'hblks', 'hblkhd', 'usmblks',
                'fsmblks', 'uordblks', 'fordblks', 'keepcost')]
        libc = ctypes.CDLL('libc.so.6')
        libc.mallinfo2.restype = _MI2
        mi = libc.mallinfo2()
        mb = lambda v: round(v / 1048576, 1)  # noqa: E731
        return {'heap_mb': mb(mi.arena), 'used_mb': mb(mi.uordblks),
                'free_mb': mb(mi.fordblks), 'mmap_mb': mb(mi.hblkhd)}
    except Exception:
        return None


def _pymalloc_mb() -> dict | None:
    """Pythons eigener Kleinobjekt-Allocator (pymalloc) — liegt ausserhalb von
    malloc in eigenen 1-MB-Arenen. Eine Arena geht erst ans System zurueck, wenn
    sie ganz leer ist; ein einziges ueberlebendes Objekt haelt sie fest.
    `sys._debugmallocstats()` schreibt nur auf den C-stderr, deshalb kurz umleiten."""
    import tempfile
    try:
        with tempfile.TemporaryFile(mode='w+b') as tmp:
            sys.stderr.flush()
            saved = os.dup(2)
            try:
                os.dup2(tmp.fileno(), 2)
                sys._debugmallocstats()
            finally:
                os.dup2(saved, 2)
                os.close(saved)
            tmp.seek(0)
            text = tmp.read().decode('utf-8', 'replace')
    except Exception:
        return None
    # Zeilen wie "# bytes in allocated blocks = 1,485,424" und
    # "20 unused pools * 16384 bytes = 327,680"; das erste "Total" ist die
    # Summe aller Arenen.
    vals: dict = {}
    for line in text.splitlines():
        k, sep, v = line.rpartition('=')
        if not sep:
            continue
        k = k.strip().lstrip('#').strip()
        if 'unused pools' in k:
            k = 'unused pools'
        try:
            vals.setdefault(k, int(v.strip().replace(',', '')))
        except ValueError:
            pass
    if 'Total' not in vals:
        return None
    mb = lambda v: round((v or 0) / 1048576, 1)  # noqa: E731
    per_arena = vals['Total'] / max(1, vals.get('arenas allocated current', 1))
    return {'arenas_mb': mb(vals['Total']),
            'peak_mb': mb(vals.get('arenas highwater mark', 0) * per_arena),
            'used_mb': mb(vals.get('bytes in allocated blocks')),
            'free_mb': mb((vals.get('bytes in available blocks') or 0)
                          + (vals.get('unused pools') or 0))}


_DEEP_SKIP = (type(os), type(_mallinfo_mb), type(print), type)


def _deep_size(obj, seen: set, budget: list) -> int:
    """Groesse eines Objekts samt allem, was es erreicht (ohne Module, Funktionen,
    Klassen). `seen` gilt ueber alle Aufrufe hinweg, damit Geteiltes nur einmal
    zaehlt; `budget` begrenzt die Zahl besuchter Objekte."""
    total, stack = 0, [obj]
    while stack and budget[0] > 0:
        o = stack.pop()
        if id(o) in seen or isinstance(o, _DEEP_SKIP):
            continue
        seen.add(id(o))
        budget[0] -= 1
        try:
            total += sys.getsizeof(o)
        except Exception:
            continue
        if isinstance(o, (str, bytes, bytearray, int, float, bool)) or o is None:
            continue
        stack.extend(gc.get_referents(o))
    return total


@app.route('/api/memory/analyze', methods=['GET'])
def api_memory_analyze():
    """Wer haelt den Speicher? Auf Knopfdruck, weil es ein paar Sekunden dauert.

    Beantwortet zwei Fragen, zwischen denen RSS und cgroup nicht unterscheiden:
      * belegt oder nur zerstueckelt? (malloc und pymalloc: benutzt vs. frei gehalten)
      * wenn belegt: welche Variable in welchem Modul? (tiefe Groesse der
        Modul-Globals, groesste zuerst) und welche Objekttypen in welcher Zahl."""
    if (err := _require_api()):
        return err
    t0 = time.time()
    gc.collect()
    base = os.path.normcase(os.path.dirname(os.path.abspath(__file__)))
    seen: set = set()
    budget = [3_000_000]
    holders = []
    for mname, mod in list(sys.modules.items()):
        f = os.path.normcase(os.path.abspath(getattr(mod, '__file__', None) or '/'))
        if (not f.startswith(base) or 'site-packages' in f
                or mname.startswith('tests')):
            continue
        for gname, val in list(vars(mod).items()):
            if gname.startswith('__') or isinstance(val, _DEEP_SKIP):
                continue
            size = _deep_size(val, seen, budget)
            if size >= 1048576:
                holders.append({'name': f'{mname}.{gname}',
                                'mb': round(size / 1048576, 1),
                                'len': len(val) if hasattr(val, '__len__') else None})
    holders.sort(key=lambda h: h['mb'], reverse=True)
    del seen
    types: dict = {}
    for o in gc.get_objects():
        t = type(o).__name__
        c = types.get(t)
        if c is None:
            types[t] = [1, sys.getsizeof(o)]
        else:
            c[0] += 1
            c[1] += sys.getsizeof(o)
    top_types = sorted(types.items(), key=lambda kv: kv[1][1], reverse=True)[:12]
    result = {
        'rss_mb': _rss_mb(),
        'malloc': _mallinfo_mb(),
        'pymalloc': _pymalloc_mb(),
        'pythonmalloc': os.environ.get('PYTHONMALLOC') or '',
        'holders': holders[:20],
        'holders_truncated': budget[0] <= 0,
        'types': [{'name': n, 'count': c, 'mb': round(s / 1048576, 1)}
                  for n, (c, s) in top_types],
        'gc_objects': sum(c for c, _ in types.values()),
        'seconds': round(time.time() - t0, 1),
    }
    del types
    _trim_once(auto=False)      # die Analyse selbst legt Zwischenspeicher an
    return jsonify(result)


@app.route('/api/logs', methods=['GET'])
def api_logs():
    """Komplettes Add-on-Log seit Start (alle Stufen) aus `_log_buffer`, neueste
    zuerst — die Konsole im UI. `?level=` filtert auf eine Mindeststufe, `?q=`
    auf einen Textausschnitt; beides serverseitig, damit die Antwort bei 2000
    Zeilen nicht unnötig groß wird.
    Zweck ist Selbstdiagnose ohne Umweg über das HA-Log: das Add-on-Log ist dort
    zwar vollständiger, aber ohne Filter und nur außerhalb des Ingress erreichbar."""
    if (err := _require_api()):
        return err
    order = {'DEBUG': 10, 'INFO': 20, 'WARNING': 30, 'ERROR': 40, 'CRITICAL': 50}
    want = order.get((request.args.get('level') or '').strip().upper(), 0)
    q = (request.args.get('q') or '').strip().lower()
    items = [it for it in reversed(_log_buffer)
             if order.get(it['level'], 0) >= want
             and (not q or q in it['msg'].lower())]
    return jsonify({'items': items, 'total': len(_log_buffer),
                    'capacity': _log_buffer.maxlen})


# Läuft app.py als Skript (run.sh: `python3 app.py`), heißt DIESES Modul
# '__main__' — `import app` in den Blueprint-Modulen würde app.py dann ein
# ZWEITES Mal ausführen (Doppel-Initialisierung + Zirkular-Crash beim
# register_blueprint, live in 0.48.2 passiert). Alias registrieren, damit
# '__main__' und 'app' dasselbe Modul-Objekt sind; unter pytest (Import als
# 'app') ist der Alias ein No-Op.
import sys  # noqa: E402
sys.modules.setdefault('app', sys.modules[__name__])

import ai_client  # noqa: E402
_ai_request = ai_client._ai_request
_ai_request_messages = ai_client._ai_request_messages
_ai_request_anthropic = ai_client._ai_request_anthropic
_ai_request_anthropic_messages = ai_client._ai_request_anthropic_messages
_GEMINI_REFUSAL_REASONS = ai_client._GEMINI_REFUSAL_REASONS
_gemini_sanitize_schema = ai_client._gemini_sanitize_schema
_GEMINI_THINKING_TOKEN_RESERVE = ai_client._GEMINI_THINKING_TOKEN_RESERVE
_ai_request_gemini = ai_client._ai_request_gemini
_ai_request_gemini_messages = ai_client._ai_request_gemini_messages
_ai_request_perplexity = ai_client._ai_request_perplexity
_ai_request_perplexity_messages = ai_client._ai_request_perplexity_messages
_ai_call = ai_client._ai_call
_ai_call_messages = ai_client._ai_call_messages

import price_calendar  # noqa: E402
app.register_blueprint(price_calendar.bp)
_store_calendar_snapshot = price_calendar._store_calendar_snapshot
_MONTH_NAMES_DE = price_calendar._MONTH_NAMES_DE
_month_name_de = price_calendar._month_name_de
_format_month_list_de = price_calendar._format_month_list_de
_check_calendar_trend_alert = price_calendar._check_calendar_trend_alert
_run_calendar = price_calendar._run_calendar
_calendar_moves = price_calendar._calendar_moves
_calendar_last_move_ts = price_calendar._calendar_last_move_ts
_recalc_last_move_ts = price_calendar._recalc_last_move_ts
_calendar_top_moves = price_calendar._calendar_top_moves
_calendar_date_history = price_calendar._calendar_date_history
_calendar_moves_since = price_calendar._calendar_moves_since
_calendar_payload = price_calendar._calendar_payload
api_calendar_start = price_calendar.api_calendar_start
api_calendar_get = price_calendar.api_calendar_get
api_calendar_day_history = price_calendar.api_calendar_day_history

import watch  # noqa: E402
app.register_blueprint(watch.bp)
_search_from_fav_payload = watch._search_from_fav_payload
_esc_html = watch._esc_html
_notify_search_watch = watch._notify_search_watch
_check_search_watch = watch._check_search_watch
_maybe_check_watches = watch._maybe_check_watches
api_searches = watch.api_searches
api_searches_delete = watch.api_searches_delete
api_searches_patch = watch.api_searches_patch
api_searches_check = watch.api_searches_check

import ai_routes  # noqa: E402
app.register_blueprint(ai_routes.bp)
_contacts_cache = ai_routes._contacts_cache
_airports_cache = ai_routes._airports_cache
_dest_cache = ai_routes._dest_cache
_AI_SECTIONS = ai_routes._AI_SECTIONS
_CUSTOM_PROMPT_MAX_LEN = ai_routes._CUSTOM_PROMPT_MAX_LEN
_DEFAULT_ADVISOR_INSTRUCTIONS = ai_routes._DEFAULT_ADVISOR_INSTRUCTIONS
_ADVISOR_SAFETY_TRAILER = ai_routes._ADVISOR_SAFETY_TRAILER
_DEFAULT_COMPARE_INSTRUCTIONS = ai_routes._DEFAULT_COMPARE_INSTRUCTIONS
_DEFAULT_SUMMARY_INSTRUCTIONS = ai_routes._DEFAULT_SUMMARY_INSTRUCTIONS
_DAYTRIP_REGION_VALUE = ai_routes._DAYTRIP_REGION_VALUE
_is_daytrip = ai_routes._is_daytrip
_region_values = ai_routes._region_values
_DEFAULT_DAYTRIP_INSTRUCTIONS = ai_routes._DEFAULT_DAYTRIP_INSTRUCTIONS
_DEFAULT_REGION_COMPARE_INSTRUCTIONS = ai_routes._DEFAULT_REGION_COMPARE_INSTRUCTIONS
_PROMPT_FEATURES = ai_routes._PROMPT_FEATURES
_hotel_fact_lines = ai_routes._hotel_fact_lines
_AI_PRICING = ai_routes._AI_PRICING
_ai_call_cost = ai_routes._ai_call_cost
_ai_usage_calc = ai_routes._ai_usage_calc
_ai_usage_period_calc = ai_routes._ai_usage_period_calc
_ai_usage_totals = ai_routes._ai_usage_totals
_record_ai_usage_bucket = ai_routes._record_ai_usage_bucket
_record_ai_usage = ai_routes._record_ai_usage
_AI_HISTORY_MAX = ai_routes._AI_HISTORY_MAX
_save_ai_analysis = ai_routes._save_ai_analysis
_ai_active_provider = ai_routes._ai_active_provider
_ai_config = ai_routes._ai_config
_ai_config_for = ai_routes._ai_config_for
_AI_TAG_VOCAB = ai_routes._AI_TAG_VOCAB
_AI_TAG_SCHEMA = ai_routes._AI_TAG_SCHEMA
_ai_auto_tags = ai_routes._ai_auto_tags
api_ai_auto_tags = ai_routes.api_ai_auto_tags
_BOOKING_SCORE_SCHEMA = ai_routes._BOOKING_SCORE_SCHEMA
_BOOKING_SCORE_INSTRUCTIONS = ai_routes._BOOKING_SCORE_INSTRUCTIONS
_calendar_seasonal_summary = ai_routes._calendar_seasonal_summary
_offer_booking_facts = ai_routes._offer_booking_facts
_calendar_outlook_facts = ai_routes._calendar_outlook_facts
_CALENDAR_OUTLOOK_INSTRUCTIONS = ai_routes._CALENDAR_OUTLOOK_INSTRUCTIONS
_calendar_outlook_prompt = ai_routes._calendar_outlook_prompt
_booking_score_prompt = ai_routes._booking_score_prompt
_region_outlook_prompt = ai_routes._region_outlook_prompt
_hotel_summary_prompt = ai_routes._hotel_summary_prompt
api_ai_hotel_summary = ai_routes.api_ai_hotel_summary
_ai_score_request = ai_routes._ai_score_request
api_ai_calendar_outlook = ai_routes.api_ai_calendar_outlook
api_ai_booking_score = ai_routes.api_ai_booking_score
api_ai_region_outlook = ai_routes.api_ai_region_outlook
api_ai_ask = ai_routes.api_ai_ask
api_ai_prompt_settings = ai_routes.api_ai_prompt_settings
api_ai_provider = ai_routes.api_ai_provider
_advisor_fields = ai_routes._advisor_fields
_advisor_list_fields = ai_routes._advisor_list_fields
_advisor_text_fields = ai_routes._advisor_text_fields
_advisor_labels = ai_routes._advisor_labels
_advisor_prompt = ai_routes._advisor_prompt
_advisor_dna_scores = ai_routes._advisor_dna_scores
_advisor_dna_update = ai_routes._advisor_dna_update
_advisor_dna_table = ai_routes._advisor_dna_table
api_ai_travel_advisor = ai_routes.api_ai_travel_advisor
_compare_prompt = ai_routes._compare_prompt
api_ai_hotel_compare = ai_routes.api_ai_hotel_compare
_ai_md_to_html = ai_routes._ai_md_to_html
api_ai_email = ai_routes.api_ai_email
api_ai_history = ai_routes.api_ai_history
api_ai_history_get = ai_routes.api_ai_history_get
api_ai_history_delete = ai_routes.api_ai_history_delete
_AI_RETRY_MARKDOWN_CONFIG = ai_routes._AI_RETRY_MARKDOWN_CONFIG
api_ai_history_repeat = ai_routes.api_ai_history_repeat

def _table_columns(con, table: str) -> list:
    return [r['name'] for r in con.execute(f'PRAGMA table_info({table})').fetchall()]


# ── Automatisches Backup (nach /config = addon_config) ─────────────────────────

BACKUP_DIR = os.environ.get('TUIWATCH_BACKUP_DIR', '/config/backups')




# ── Reisen-Datenbank (gebuchte Reisen via PDF-Import) ───────────────────────────

def _parse_eur_num(s):
    """'1.736,00' -> 1736.0 ; None bei leer/0 (für saubere Statistik-Summen)."""
    v = _parse_eur(s)
    return v if v else None


def _iso_date(de: str):
    """'14.01.2027' -> '2027-01-14' (sortierbar); None bei Fehler."""
    if not de:
        return None
    try:
        return datetime.strptime(de.strip(), '%d.%m.%Y').strftime('%Y-%m-%d')
    except (ValueError, AttributeError):
        return None


def _trip_pdf_path(pdf_name: str):
    """Sicheren Pfad zur Reise-PDF im TRIPS_DIR liefern (Path-Traversal-Schutz).
    Gibt None zurück, wenn der Name unzulässig ist oder aus dem TRIPS_DIR ausbräche."""
    if not pdf_name:
        return None
    name = Path(pdf_name).name
    if not re.fullmatch(r'[A-Za-z0-9._-]{1,120}', name):
        return None
    joined = safe_join(str(TRIPS_DIR), name)
    return Path(joined) if joined is not None else None


def _trip_title(data: dict) -> str:
    """'Gran Canaria 2026' o. Ä. aus Reiseziel/Hotel + Reisejahr."""
    ziel = (data.get('reiseziel') or data.get('hotel', {}).get('name') or 'Reise').strip()
    von = (data.get('reisezeitraum') or {}).get('von') or ''
    jahr = von[-4:] if len(von) >= 4 else ''
    return f"{ziel} {jahr}".strip()


# Erlaubte Spalten der trips-Tabelle (feste Whitelist, exakte Insert-/Update-Reihenfolge).
# Bewusst als Konstante, damit CodeQL sieht: die SQL-Struktur stammt aus Code, nicht aus
# Daten. Bleibt in app.py: Backup/Restore UND trips_routes nutzen sie.
_TRIP_COLUMNS = (
    'booking_code', 'booking_date', 'title', 'destination', 'hotel', 'hotel_code',
    'start_date', 'end_date', 'nights', 'travellers', 'total_price', 'package_price',
    'net_per_night', 'meal', 'data', 'pdf_name', 'orig_name', 'created',
)


def _trip_departure(row) -> tuple[datetime | None, bool]:
    """Abflug-Datetime einer Reise: Hinflug-Zeit aus data.fluege, sonst 00:00 des
    Reisebeginns. Rückgabe (datetime|None, has_time)."""
    try:
        data = json.loads(row['data'] or '{}')
    except (json.JSONDecodeError, TypeError):
        data = {}
    dep_time = next((f.get('abflug_zeit') for f in data.get('fluege') or []
                      if f.get('typ') == 'Hinflug'), None)
    try:
        return (datetime.fromisoformat(f"{row['start_date']}T{dep_time or '00:00'}:00"),
                dep_time is not None)
    except ValueError:
        return None, False


def _next_trip() -> dict | None:
    """Nächste bevorstehende Reise (Abflug in der Zukunft) fürs Header-Countdown."""
    today = date.today().isoformat()
    with db() as con:
        rows = con.execute(
            'SELECT id, destination, hotel, start_date, data FROM trips '
            'WHERE start_date >= ? ORDER BY start_date ASC LIMIT 5', (today,)).fetchall()
    now = datetime.now()
    for r in rows:
        dep_dt, has_time = _trip_departure(r)
        if dep_dt and dep_dt >= now:
            return {'destination': r['destination'] or r['hotel'] or '',
                    'departure': dep_dt.isoformat(), 'has_time': has_time}
    return None


def _upcoming_trips(limit: int = 10) -> list[dict]:
    """Alle bevorstehenden Reisen (Abflug in der Zukunft), sortiert nach Startdatum —
    für den Wochen-Digest (Header zeigt nur die nächste, hier alle künftigen)."""
    today = date.today().isoformat()
    with db() as con:
        rows = con.execute(
            'SELECT destination, hotel, start_date, end_date, nights, data FROM trips '
            'WHERE start_date >= ? ORDER BY start_date ASC LIMIT ?', (today, limit)).fetchall()
    now = datetime.now()
    out = []
    for r in rows:
        dep_dt, has_time = _trip_departure(r)
        if not dep_dt or dep_dt < now:
            continue
        out.append({
            'destination': r['destination'] or r['hotel'] or '',
            'hotel': r['hotel'] or '', 'start_date': r['start_date'],
            'end_date': r['end_date'], 'nights': r['nights'],
            'departure': dep_dt.isoformat(), 'has_time': has_time,
            'days_until': (dep_dt.date() - date.today()).days,
        })
    return out




import offers_routes  # noqa: E402
app.register_blueprint(offers_routes.bp)
api_offers = offers_routes.api_offers
_normalize_tags = offers_routes._normalize_tags
_valid_tui_url = offers_routes._valid_tui_url
api_add_offer = offers_routes.api_add_offer
api_start_offer = offers_routes.api_start_offer
api_delete_offer = offers_routes.api_delete_offer
api_update_offer = offers_routes.api_update_offer
api_history = offers_routes.api_history
api_history_csv = offers_routes.api_history_csv
api_check_one = offers_routes.api_check_one
api_reset_offer = offers_routes.api_reset_offer
api_check_now = offers_routes.api_check_now
api_email = offers_routes.api_email
_OFFER_RESTORE_COLS = offers_routes._OFFER_RESTORE_COLS
api_compare_start = offers_routes.api_compare_start
api_compare_get = offers_routes.api_compare_get
api_nights_start = offers_routes.api_nights_start
api_nights_get = offers_routes.api_nights_get
api_search = offers_routes.api_search
_DEST_INDEX_TTL = offers_routes._DEST_INDEX_TTL
_dest_index_lock = offers_routes._dest_index_lock
_dest_index_building = offers_routes._dest_index_building
_load_dest_index = offers_routes._load_dest_index
_build_dest_index = offers_routes._build_dest_index
_ensure_dest_index = offers_routes._ensure_dest_index
_search_dest_index = offers_routes._search_dest_index
api_destinations = offers_routes.api_destinations
api_destinations_search = offers_routes.api_destinations_search
api_destinations_reindex = offers_routes.api_destinations_reindex
api_airports = offers_routes.api_airports
api_contacts = offers_routes.api_contacts
api_airlines = offers_routes.api_airlines
api_rooms_get = offers_routes.api_rooms_get
api_rooms_set = offers_routes.api_rooms_set

# Route-Module (Blueprints) — erst hier importieren: sie greifen per
# `import app as A` auf die oben definierten Primitiven zu.
import trips_routes  # noqa: E402
import backup_routes  # noqa: E402
import check24_routes  # noqa: E402
import str_flights_routes  # noqa: E402
import fra_flights_routes  # noqa: E402
import muc_flights_routes  # noqa: E402
import fkb_flights_routes  # noqa: E402
import vie_flights_routes  # noqa: E402
import all_flights_routes  # noqa: E402
import market_basket  # noqa: E402
import stats_routes  # noqa: E402
import share_routes  # noqa: E402
import issues  # noqa: E402
import maintenance  # noqa: E402
import flight_watch  # noqa: E402
app.register_blueprint(issues.bp)
app.register_blueprint(flight_watch.bp)
app.register_blueprint(stats_routes.bp)
app.register_blueprint(trips_routes.bp)
app.register_blueprint(backup_routes.bp)
import mcp_server  # noqa: E402  — MCP-Endpunkt /mcp (enable_mcp)
app.register_blueprint(mcp_server.bp)
app.register_blueprint(check24_routes.bp)
app.register_blueprint(maintenance.bp)
app.register_blueprint(str_flights_routes.bp)
app.register_blueprint(fra_flights_routes.bp)
app.register_blueprint(muc_flights_routes.bp)
app.register_blueprint(fkb_flights_routes.bp)
app.register_blueprint(vie_flights_routes.bp)
app.register_blueprint(all_flights_routes.bp)
app.register_blueprint(market_basket.bp)
import season_dashboard  # noqa: E402
app.register_blueprint(season_dashboard.bp)
# Nur die Admin-Routen (/api/shares…) hängen an der geschützten App. Die
# öffentliche Seite lebt in share_routes.share_app auf einem eigenen Port, siehe
# _start_public_server() — bewusst KEIN Blueprint hier.
app.register_blueprint(share_routes.bp)

# Preisbarometer: `init_db` und der Poll-Worker greifen oben schon auf
# `market_basket` zu — beides läuft erst zur Laufzeit, da ist der Import hier durch.
basket_trend = market_basket.basket_trend
basket_index = market_basket.basket_index
basket_payload = market_basket.basket_payload
run_baskets = market_basket.run_baskets
run_basket = market_basket.run_basket
maybe_run_baskets = market_basket.maybe_run_baskets

# Rückwärtskompatible Re-Exports: der Poller (oben) und die Tests sprechen die
# Auto-Backup-Funktionen weiter über den app-Namespace an (monkeypatch-Ziel).
_run_auto_backup = backup_routes._run_auto_backup
_maybe_auto_backup = backup_routes._maybe_auto_backup
import digest  # noqa: E402
_build_digest = digest._build_digest
send_digest_now = digest.send_digest_now
_maybe_send_digest = digest._maybe_send_digest

# ── Start ──────────────────────────────────────────────────────────────────────

def _aktionscodes_sensor_worker() -> None:
    """Meldet den Coupon-Sensor alle 2 Minuten erneut aus dem Cache an HA — ein
    HA-Neustart wirft den Sensor aus HAs State-Machine, das Add-on selbst läuft
    dabei aber weiter und merkt davon nichts. Ohne diesen Timer bliebe der Sensor
    bis zum nächsten Live-Abruf (Stunden) bzw. Add-on-Neustart verschwunden."""
    while True:
        try:
            _push_aktionscodes_sensor_from_cache()
        except Exception as e:
            log.warning("Coupon-Sensor-Refresh fehlgeschlagen: %s", e)
        time.sleep(120)


def _health_sensor_worker() -> None:
    """Wie `_aktionscodes_sensor_worker`, aber für den API-Verfügbar-Sensor: meldet
    das letzte Selbsttest-Ergebnis alle 2 Minuten erneut, damit er einen HA-Neustart
    übersteht, obwohl der Selbsttest selbst nur ~1×/Tag läuft."""
    while True:
        try:
            _push_health_sensor_from_cache()
        except Exception as e:
            log.warning("API-Sensor-Refresh fehlgeschlagen: %s", e)
        time.sleep(120)


# Wie oft freigewordener Speicher ans Betriebssystem zurueckgegeben wird.
# Bewusst NICHT an die Pruefrunde gehaengt: die laeuft je nach Einstellung nur alle
# paar Stunden (Standard 6, oft 12), und der Speicher waechst nicht nur dort — jede
# Seite der Oberflaeche, jede KI-Antwort und jeder Kalenderabruf laeuft in einem
# waitress-Thread mit eigener Arena. Bis zur naechsten Runde stand die Anzeige
# deshalb hoch, obwohl Python die Daten laengst losgelassen hatte.
MEMORY_TRIM_INTERVAL = 300
MEMORY_TRIM_STARTUP_S = 900      # Startphase: die ersten 15 Minuten …
MEMORY_TRIM_STARTUP_TICK = 60    # … jede Minute aufraeumen

# Letztes Aufraeumen, fuer die Anzeige im Speicher-Tab: ohne das laesst sich von
# aussen nicht unterscheiden, ob der Aufraeumer laeuft und nichts findet oder ob
# er gar nicht laeuft.
_trim_state: dict = {'ts': 0.0, 'freed_mb': 0.0, 'auto': False}


def _trim_once(auto: bool = True) -> float:
    """Einmal aufraeumen: Python-Muell einsammeln, freie Arenen zurueckgeben.
    Belegte Daten bleiben liegen — `malloc_trim` fasst nur an, was der Allocator
    ohnehin nicht mehr benutzt. Gibt die zurueckgegebenen MB an."""
    before = _rss_mb()
    gc.collect()
    _malloc_trim()
    freed = round(before - _rss_mb(), 1)
    _trim_state.update(ts=time.time(), freed_mb=freed, auto=auto)
    return freed


def _memory_janitor() -> None:
    """Raeumt alle `MEMORY_TRIM_INTERVAL` Sekunden auf, in der Startphase jede Minute.

    Beim Start laufen Reiseziel-Index, Selbsttest und vier Flugplan-Worker
    gleichzeitig an und treiben den Speicher auf weit ueber 1 GB. Enden sie nach
    der ersten Runde, stand der freie Speicher bis zur naechsten fuenf Minuten
    herum (gemessen: ~1 GB, den „Speicher freigeben" sofort zurueckgab). Deshalb
    in den ersten `MEMORY_TRIM_STARTUP_S` Sekunden im Minutentakt.

    Geloggt wird nur, wenn es sich lohnt (ab 50 MB): sonst stuende alle fuenf
    Minuten dieselbe Zeile im Log."""
    started = time.time()
    time.sleep(60)          # erst hochlaufen lassen
    while True:
        try:
            before = _rss_mb()
            freed = _trim_once(auto=True)
            if freed >= 50:
                log.info("Speicher zurueckgegeben: %.0f MB (%.0f → %.0f MB)",
                         freed, before, before - freed)
        except Exception as e:
            log.warning("Speicher-Aufraeumer: %s", e)
        time.sleep(MEMORY_TRIM_STARTUP_TICK
                   if time.time() - started < MEMORY_TRIM_STARTUP_S
                   else MEMORY_TRIM_INTERVAL)


def _cooldown_sensor_worker() -> None:
    """Meldet den Cooldown-Sensor alle 5 Sekunden an HA — kurzes Intervall, weil der
    Cooldown selbst nur 60s dauert und sowohl den HA-Neustart überstehen als auch
    beim Ablauf zeitnah von selbst auf 'off' gehen soll."""
    while True:
        try:
            _push_cooldown_sensor()
        except Exception as e:
            log.warning("Cooldown-Sensor-Refresh fehlgeschlagen: %s", e)
        time.sleep(5)


def _market_trend_sensor_worker() -> None:
    """Meldet den Markttrend-Sensor alle 2 Minuten neu — die zugrunde liegenden Daten
    ändern sich zwar langsam (neue Punkte nur je Poll-Intervall pro Angebot), aber
    states-API-Sensoren wie dieser überleben einen HA-Core-Neustart NICHT von selbst
    (verschwinden aus der State Machine, bis neu gepostet wird). Wie bei
    `_health_sensor_worker`/`_aktionscodes_sensor_worker` hält das kurze Intervall
    das Zeitfenster klein, in dem der Sensor nach einem HA-Neustart 'nicht verfügbar'
    statt seines letzten Werts zeigt."""
    while True:
        try:
            _push_market_trend_sensor()
        except Exception as e:
            log.warning("Markttrend-Sensor-Refresh fehlgeschlagen: %s", e)
        time.sleep(120)


def _muc_flights_worker() -> None:
    """Hält den Münchner Saison-Flugplan aktuell (nur bei `enable_muc_flights`).

    Das PDF wird täglich neu erzeugt (Feld „Datenstand"), die Adresse enthält
    einen Hash und kann sich dabei ändern. Geprüft wird deshalb mehrmals täglich,
    ob Adresse oder Dateigröße abweichen — heruntergeladen und geparst (~15 s)
    wird nur dann. Der erste Lauf direkt nach dem Start wärmt den Speicher vor,
    damit die erste Suche im Fenster nicht auf das Parsen warten muss."""
    import muc_flights_client
    # Den ersten Lauf nach dem Start macht _startup_sequence (nacheinander statt
    # gleichzeitig mit den anderen Start-Jobs) — die Schleife wartet deshalb zuerst.
    while True:
        time.sleep(muc_flights_client.CHECK_INTERVAL)
        try:
            if bool(load_config().get('enable_muc_flights', False)):
                _refresh_muc_flights()
        except Exception as e:
            log.warning("MUC-Flugplan-Aktualisierung fehlgeschlagen: %s", e)


def _refresh_muc_flights() -> None:
    import muc_flights_client
    muc_flights_client.refresh(verbose=_verbose())


def _str_flights_worker() -> None:
    """Hält den Stuttgarter Flugplan-Cache warm (nur bei `enable_str_flights`) —
    analog zu `_muc_flights_worker`, damit die erste Suche im Fenster nicht auf
    den Erstabruf wartet und die Zeitplan-Übersicht einen echten Termin zeigt
    (vorher lief der Cache rein lazy beim ersten Request an, ohne eigenen
    Poller — tauchte deshalb auch nicht unter „Nächste Läufe" auf)."""
    import str_flights_client
    while True:                       # erster Lauf: _startup_sequence
        time.sleep(str_flights_client.CACHE_TTL)
        try:
            if bool(load_config().get('enable_str_flights', False)):
                _refresh_str_flights()
        except Exception as e:
            log.warning("STR-Flugplan-Aktualisierung fehlgeschlagen: %s", e)


def _refresh_str_flights() -> None:
    import str_flights_client
    str_flights_client.list_destinations(verbose=_verbose())


def _fkb_flights_worker() -> None:
    """Hält den Saisonflugplan von Karlsruhe/Baden-Baden warm (nur bei
    `enable_fkb_flights`) — analog zu `_str_flights_worker`."""
    import fkb_flights_client
    while True:                       # erster Lauf: _startup_sequence
        time.sleep(fkb_flights_client.CACHE_TTL)
        try:
            if bool(load_config().get('enable_fkb_flights', False)):
                _refresh_fkb_flights()
        except Exception as e:
            log.warning("FKB-Flugplan-Aktualisierung fehlgeschlagen: %s", e)


def _refresh_fkb_flights() -> None:
    import fkb_flights_client
    fkb_flights_client.list_destinations(verbose=_verbose())


def _vie_flights_worker() -> None:
    """Sammelt die Wiener Abflug-/Ankunftstafel (nur bei `enable_vie_flights`) —
    analog zu `_fra_board_worker`. Anders als bei den Saisonplänen ist das
    Pflicht, nicht nur Vorwärmen: jeder verpasste Tag fehlt im Wochenraster."""
    import vie_flights_client
    while True:                       # erster Lauf: _startup_sequence
        time.sleep(vie_flights_client.REFRESH_INTERVAL)
        try:
            if bool(load_config().get('enable_vie_flights', False)):
                _refresh_vie_flights()
        except Exception as e:
            log.warning("VIE-Tafel-Aktualisierung fehlgeschlagen: %s", e)


def _refresh_vie_flights() -> None:
    import vie_flights_client
    vie_flights_client.refresh(verbose=_verbose())


def _fra_board_worker() -> None:
    """Hält die genäherte FRA-Zielliste warm (nur bei `enable_fra_flights`) —
    analog zu `_muc_flights_worker`. Betrifft nur die Übersichtstabelle
    (fra_board_client.py); die gezielte FRA-Suche läuft weiter direkt über
    fra_flights_client.py, ohne eigenen Warm-Poller (Anfragen sind dort immer
    ziel-gefiltert, kein teurer Gesamtabruf zum Vorwärmen)."""
    import fra_board_client
    while True:                       # erster Lauf: _startup_sequence
        time.sleep(fra_board_client.REFRESH_INTERVAL)
        try:
            if bool(load_config().get('enable_fra_flights', False)):
                _refresh_fra_board()
        except Exception as e:
            log.warning("FRA-Board-Aktualisierung fehlgeschlagen: %s", e)


def _refresh_fra_board() -> None:
    import fra_board_client
    fra_board_client.refresh(verbose=_verbose())


# ── Start-Ablauf ───────────────────────────────────────────────────────────────
# Bis 0.117.5 liefen die Start-Jobs alle gleichzeitig los (je eigener Thread):
# Reiseziel-Index, Selbsttest, vier Flugplan-Abrufe, dazu die erste Prüfrunde.
# Das trieb den Speicher auf über 1,4 GB, von dem nach dem Start ~1 GB frei
# herumstand. Jetzt nacheinander, nach jedem Job wird aufgeräumt, und erst danach
# starten Preis-Poller und Flugplan-Schleifen. Den Stand zeigt die Oberfläche
# als Banner (/api/startup, ohne Datenbankzugriff).

_startup_lock = threading.Lock()
_startup_state: dict = {'active': False, 'started': 0.0, 'finished': 0.0, 'jobs': []}


def _startup_jobs() -> list:
    """(Beschriftung, Funktion, aktiv) in Ausführungsreihenfolge. Die Funktionen
    werden über die Globals geholt, damit Test-Patches greifen."""
    cfg = load_config()
    g = globals()
    return [
        ('HA-Sensoren melden', lambda: g['push_ha_sensors'](), True),
        ('Startmeldung senden', lambda: g['_notify_startup'](), True),
        ('API-Selbsttest', lambda: g['_run_healthcheck'](), True),
        ('Reiseziel-Index', lambda: g['_ensure_dest_index'](), True),
        ('Flugplan Stuttgart', lambda: g['_refresh_str_flights'](),
         bool(cfg.get('enable_str_flights', False))),
        ('Flugplan Frankfurt', lambda: g['_refresh_fra_board'](),
         bool(cfg.get('enable_fra_flights', False))),
        ('Flugplan München', lambda: g['_refresh_muc_flights'](),
         bool(cfg.get('enable_muc_flights', False))),
        ('Flugplan Karlsruhe', lambda: g['_refresh_fkb_flights'](),
         bool(cfg.get('enable_fkb_flights', False))),
        ('Flugplan Wien', lambda: g['_refresh_vie_flights'](),
         bool(cfg.get('enable_vie_flights', False))),
    ]


def _startup_set(i: int, **kw) -> None:
    with _startup_lock:
        _startup_state['jobs'][i].update(kw)


def _startup_sequence(after=()) -> None:
    """Start-Jobs nacheinander, danach die Dauer-Threads aus `after` starten."""
    jobs = _startup_jobs()
    with _startup_lock:
        _startup_state.update(active=True, started=time.time(), finished=0.0, jobs=[
            {'label': label, 'state': 'wait' if on else 'skip', 'secs': None}
            for label, _fn, on in jobs])
    try:
        for i, (label, fn, on) in enumerate(jobs):
            if not on:
                continue
            _startup_set(i, state='run', since=time.time())
            t0 = time.time()
            try:
                fn()
                state = 'done'
            except Exception as e:
                log.warning("Start-Job „%s“ fehlgeschlagen: %s", label, type(e).__name__)
                state = 'error'
            _startup_set(i, state=state, secs=round(time.time() - t0, 1))
            try:
                _trim_once(auto=True)      # vor dem nächsten Job zurückgeben
            except Exception:
                pass
    finally:
        for target in after:
            threading.Thread(target=target, daemon=True).start()
        with _startup_lock:
            _startup_state.update(active=False, finished=time.time())
        log.info("Start abgeschlossen nach %.0f s (Speicher %.0f MB)",
                 _startup_state['finished'] - _startup_state['started'], _rss_mb())


@app.route('/api/startup', methods=['GET'])
def api_startup():
    """Stand des Start-Ablaufs fürs Banner — wie /api/busy ohne Datenbankzugriff."""
    if (err := _require_api()):
        return err
    with _startup_lock:
        st = {'active': _startup_state['active'],
              'jobs': [{'label': j['label'], 'state': j['state'], 'secs': j['secs'],
                        'running_s': (round(time.time() - j['since'])
                                      if j['state'] == 'run' and j.get('since') else None)}
                       for j in _startup_state['jobs']]}
    return jsonify(st)


def _handle_sigterm(signum, frame) -> None:
    """Sauberer Exit bei SIGTERM (HA-Supervisor-Stop/Update) — ohne eigenen Handler
    würde Python den Default-Handler laufen lassen (exit 143), worüber sich der
    Supervisor beschwert ("should trap SIGTERM ... exit with code 0"). Alle
    Hintergrund-Threads sind daemon=True (siehe main()), ein harter os._exit(0)
    ist daher sicher: DB-Schreibzugriffe committen bereits pro `with db() as con:`-Block
    (SQLite ist ueber sein Journal abbruchsicher), und alle Dateischreibzugriffe
    laufen ueber `atomic_io` — sie landen per `os.replace` im Ziel oder gar nicht,
    nie halb. Ein Kill mitten im Schreiben kostet hoechstens eine verwaiste
    `.tmp-*.new`-Datei, nie die Zieldatei."""
    log.info("SIGTERM empfangen, beende sauber…")
    os._exit(0)


def _start_public_server() -> None:
    """Zweiter Webserver für die öffentlichen Angebots-Seiten (share_routes).

    Bewusst ein eigener Port: so lässt sich im Reverse-Proxy ausschließlich die
    öffentliche Seite freigeben, während Port 17794 (Login, API, Ingress) hinter
    Cloudflare/HA bleibt. Ohne `enable_public_share` wird der Port gar nicht erst
    gebunden."""
    cfg = load_config()
    if not cfg.get('enable_public_share', False):
        return
    port = int(cfg.get('public_port') or 17796)
    log.info("Öffentliche Angebots-Seiten aktiv auf Port %d (nur /s/<token>)", port)
    # Proxy-Header ungefiltert durchreichen (siehe _WAITRESS_PROXY_KW); welcher
    # Absender ihnen trauen darf, entscheidet get_client_ip anhand trusted_proxies.
    threading.Thread(
        target=lambda: serve(share_routes.share_app, host='0.0.0.0', port=port,
                             threads=8, **_WAITRESS_PROXY_KW),
        daemon=True).start()


def main() -> None:
    signal.signal(signal.SIGTERM, _handle_sigterm)
    init_db()
    load_sessions()
    # Einmalig: bisherige Add-on-Optionen in die eigene settings.json übernehmen
    settings_store.migrate(load_options())
    _settings_changed()
    # /config/trippilot einrichten: eigene questions.json bleibt unangetastet,
    # questions.default.json/README werden auf den Auslieferungsstand gebracht
    trippilot_questions.ensure_user_copy()
    # Sensoren, Startmeldung, Selbsttest, Reiseziel-Index und Flugpläne laufen
    # nacheinander (siehe _startup_sequence); erst danach Preis-Poller und die
    # Flugplan-Schleifen, deren erster Lauf damit schon erledigt ist.
    _spawn(_startup_sequence, (_poll_worker, _muc_flights_worker, _str_flights_worker,
                               _fra_board_worker, _fkb_flights_worker, _vie_flights_worker))
    threading.Thread(target=_aktionscodes_sensor_worker, daemon=True).start()
    threading.Thread(target=_health_sensor_worker, daemon=True).start()
    threading.Thread(target=_cooldown_sensor_worker, daemon=True).start()
    threading.Thread(target=_memory_janitor, daemon=True).start()
    threading.Thread(target=_db_optimize_worker, daemon=True).start()
    threading.Thread(target=maintenance.compact_worker, daemon=True).start()
    threading.Thread(target=_market_trend_sensor_worker, daemon=True).start()
    _start_public_server()
    port = int(os.environ.get('TUIWATCH_PORT', '17794'))
    log.info("TUIWatch startet auf Port %d", port)
    # Werkzeugs Dev-Server (app.run) verzoegert unter Last durch die Hintergrund-
    # Worker (Poller, Aktionscodes, Health, ...) neue Verbindungen spuerbar —
    # der externe cert_expiry-Sensor lief deshalb wiederholt in Timeouts.
    # waitress bedient eingehende Requests ueber einen eigenen Thread-Pool,
    # unabhaengig von der Auslastung der Hintergrund-Threads.
    # threads=8 reichte nicht: _scrape_lock/_check24_scrape_lock serialisieren
    # fetch_price ueber Poller UND manuelle UI-Aktionen (Zimmer-/Naechte-Vergleich)
    # hinweg, mehrere gleichzeitige Lock-Waits konnten alle Threads belegen und
    # neue Verbindungen (inkl. Docker-HEALTHCHECK) blockieren.
    serve(app, host='0.0.0.0', port=port, threads=32, **_WAITRESS_PROXY_KW)


if __name__ == '__main__':
    main()
