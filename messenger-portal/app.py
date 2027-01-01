#!/usr/bin/env python3
import hmac
import ipaddress
import json
import logging
import os
import secrets
import signal
import socket
import subprocess
import tempfile
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from flask import (Flask, render_template, request, redirect,
                   url_for, make_response, abort, jsonify, send_from_directory)
from werkzeug.middleware.proxy_fix import ProxyFix

import addon_hosts
import status_mirror
import status_queue

logging.basicConfig(format='[%(levelname)s] [%(asctime)s] %(message)s', level=logging.INFO, datefmt='%Y-%m-%d %H:%M:%S', force=True)
log = logging.getLogger(__name__)
# Werkzeug HTTP-Access-Logs unterdrücken – nginx übernimmt das
logging.getLogger('werkzeug').setLevel(logging.ERROR)

# In-App Console: Log-Buffer (max 300 Einträge)
from collections import deque
_log_buffer: deque = deque(maxlen=300)

class _BufferHandler(logging.Handler):
    _fmt = logging.Formatter('[%(levelname)s] [%(asctime)s] %(message)s', datefmt='%Y-%m-%d %H:%M:%S')
    def emit(self, record):
        try:
            _log_buffer.append({'ts': int(record.created * 1000), 'level': record.levelname, 'msg': self._fmt.format(record)})
        except Exception:
            pass

_buf_h = _BufferHandler()
_buf_h.setLevel(logging.DEBUG)
_root = logging.getLogger()
_root.setLevel(logging.DEBUG)
for _h in _root.handlers:
    if _h.level == logging.NOTSET:
        _h.setLevel(logging.INFO)
_root.addHandler(_buf_h)

app = Flask(__name__,
            template_folder='/app/templates',
            static_folder='/app/static')


class _IngressMiddleware:
    """Reads HA Supervisor X-Ingress-Path and sets WSGI SCRIPT_NAME so that
    Flask's url_for() generates correct URLs behind the Ingress proxy."""
    def __init__(self, wsgi_app):
        self._app = wsgi_app

    def __call__(self, environ, start_response):
        prefix = environ.get('HTTP_X_INGRESS_PATH', '').rstrip('/')
        if prefix:
            environ['SCRIPT_NAME'] = prefix
            path = environ.get('PATH_INFO', '')
            if path.startswith(prefix):
                environ['PATH_INFO'] = path[len(prefix):] or '/'
        return self._app(environ, start_response)


app.wsgi_app = _IngressMiddleware(ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1))

CONFIG_PATH   = '/data/options.json'
SESSIONS_PATH = '/data/sessions.json'
READSTATE_PATH = '/data/read_state.json'
LOCALES_PATH  = '/app/locales'

_config_cache = None
_config_mtime = 0.0
sessions: dict[str, float] = {}


def save_sessions() -> None:
    try:
        now = time.time()
        with open(SESSIONS_PATH, 'w') as f:
            json.dump({k: v for k, v in sessions.items() if v > now}, f)
    except Exception as e:
        log.warning("Sessions konnten nicht gespeichert werden: %s", e)


def load_sessions() -> None:
    global sessions
    try:
        with open(SESSIONS_PATH) as f:
            data = json.load(f)
        now = time.time()
        sessions = {k: v for k, v in data.items() if v > now}
        if sessions:
            log.info("Sessions geladen: %d aktive Session(s)", len(sessions))
    except FileNotFoundError:
        pass
    except Exception as e:
        log.warning("Sessions konnten nicht geladen werden: %s", e)


load_sessions()

# ── Geräteübergreifender Gelesen-Stand ────────────────────────────────────────
# Ohne das lag der Stand nur im localStorage des jeweiligen Browsers: eine auf
# dem Handy gelesene Nachricht blieb am Desktop weiter als "neu" markiert.
# Gespeichert wird die Kennung der zuletzt gesehenen Nachricht (Zeitstempel +
# Chat, so wie das Add-on sie meldet) - nicht die Uhrzeit des Klicks. Die
# Zeitstempel kommen bei Signal von der Uhr des Absenders; gegen die Portal-
# Uhr verglichen blieb der Punkt stehen, sobald dessen Handy vorging.
# Dazu die laufende Nummer (seq) des Add-ons: die Differenz zur aktuellen ist
# die Zahl ungelesener Nachrichten. Frueheres Format (str = nur Kennung,
# int = Klickzeit in ms) wird weiter verstanden.
read_state: dict[str, dict | int | str] = {}


def load_read_state() -> None:
    global read_state
    try:
        with open(READSTATE_PATH) as f:
            data = json.load(f)
        read_state = {str(k).lower(): (v if isinstance(v, (str, dict)) else int(v))
                      for k, v in data.items()
                      if isinstance(v, (int, float, str, dict))}
    except FileNotFoundError:
        pass
    except Exception as e:
        log.warning("Gelesen-Stand konnte nicht geladen werden: %s", e)


def msg_key(last: dict | None) -> str:
    """Kennung einer Nachricht aus /api/last-received, '' wenn keine da ist."""
    if not last or not last.get('timestamp'):
        return ''
    return f"{last.get('timestamp')}|{last.get('chatId') or ''}"


def _seq(value) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def has_unread(last: dict | None, seen) -> bool:
    key = msg_key(last)
    if not key:
        return False
    if isinstance(seen, dict):
        seen = seen.get('key') or ''
    if isinstance(seen, str):
        return key != seen
    try:
        return int(last['timestamp']) > int(seen or 0)
    except (TypeError, ValueError):
        return True


def unread_count(last: dict | None, seen) -> int | None:
    """Zahl ungelesener Nachrichten; None, wenn das Add-on nicht mitzaehlt
    (aeltere Version) - dann zeigt die Seite wie frueher nur den Punkt."""
    if not has_unread(last, seen):
        return 0
    now = _seq((last or {}).get('seq'))
    if now is None:
        return None
    before = _seq(seen.get('seq')) if isinstance(seen, dict) else None
    # Ohne gemerkten Stand oder nach zurueckgesetztem Zaehler ist sicher nur
    # die letzte Nachricht neu.
    if before is None or now <= before:
        return 1
    return now - before


def save_read_state() -> None:
    try:
        with open(READSTATE_PATH, 'w') as f:
            json.dump(read_state, f)
    except Exception as e:
        log.warning("Gelesen-Stand konnte nicht gespeichert werden: %s", e)


load_read_state()

# ── Rate limiting ─────────────────────────────────────────────────────────────
_failed_attempts: dict[str, list[float]] = defaultdict(list)
_blocked_ips:     dict[str, float]       = {}
RATE_LIMIT_MAX    = 5
RATE_LIMIT_WINDOW = 10 * 60   # 10-min-Fenster für Fehlversuche
RATE_LIMIT_BLOCK  = 15 * 60   # 15 min Sperre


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
    _failed_attempts[ip].append(now)
    recent = [t for t in _failed_attempts[ip] if now - t < RATE_LIMIT_WINDOW]
    _failed_attempts[ip] = recent
    if len(recent) >= RATE_LIMIT_MAX:
        _blocked_ips[ip] = now + RATE_LIMIT_BLOCK
        log.warning("IP '%s' für %d Minuten gesperrt (zu viele fehlgeschlagene Logins)", ip, RATE_LIMIT_BLOCK // 60)


def clear_failed_attempts(ip: str) -> None:
    _failed_attempts.pop(ip, None)
    _blocked_ips.pop(ip, None)

ICON_SVG: dict[str, str] = {
    'whatsapp': (
        '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099'
        '-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644'
        '.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059'
        '-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198'
        '-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916'
        '-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0'
        '-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875'
        ' 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694'
        '.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248'
        '-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403'
        'h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648'
        '-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888'
        '-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c'
        '-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 '
        '0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 '
        '5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554'
        ' 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>'
    ),
    'telegram': (
        '<path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 '
        '12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321'
        '.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 '
        '1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065'
        '-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78'
        '-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014'
        '-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 '
        '3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752'
        '-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524'
        ' 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>'
    ),
    'signal': (
        '<path d="M12 2C6.477 2 2 6.477 2 12c0 2.022.609 3.901 1.654 5.464'
        'L2.15 22l4.697-1.413A9.965 9.965 0 0 0 12 22c5.523 0 10-4.477 '
        '10-10S17.523 2 12 2z"/>'
    ),
    # Logo von Open Grind, gemeinfrei (CC0 1.0)
    'opengrind': (
        '<g transform="translate(-1.8 -1.8) scale(.0276)"><path d="M487 316C4'
        '91 344 487 511 487 520C486 529 486 547 477 549C460 553 450 530 434 5'
        '13C410 489 370 475 353 469C320 458 215 418 204 412C196 407 189 402 1'
        '81 388C174 378 168 349 165 326C163 302 160 259 160 252C160 248 161 2'
        '42 166 232C170 224 175 219 182 214C195 204 211 192 216 189C220 186 2'
        '26 184 234 184C296 188 423 202 446 224C469 246 483 288 487 316Z"/><p'
        'ath d="M256 522C259 566 264 588 274 603C283 617 285 638 277 661C266 '
        '691 257 700 250 700C244 700 240 687 237 674C234 662 207 540 204 528C'
        '201 516 191 473 192 448C193 428 223 439 228 445C240 456 254 478 256 '
        '522Z"/><path d="M296 665L280 705C275 718 267 747 271 758C276 772 310'
        ' 798 351 821C388 843 438 852 461 856C482 858 489 841 489 793C489 687'
        ' 491 639 485 631C475 619 456 622 428 647C400 671 367 667 351 662C337'
        ' 658 327 650 315 648C306 646 299 659 296 665Z"/><path d="M513 316C50'
        '9 344 512 511 513 520C513 529 514 547 522 549C539 553 549 530 566 51'
        '3C590 489 630 475 646 469C680 458 784 418 795 412C803 407 810 402 81'
        '9 388C825 378 831 349 834 326C837 302 839 259 839 252C839 248 838 24'
        '2 833 232C829 224 824 219 818 214C804 204 788 192 783 189C779 186 77'
        '4 184 766 184C704 188 577 202 553 224C530 246 517 288 513 316Z"/><pa'
        'th d="M743 522C741 566 735 588 726 603C716 617 714 638 723 661C733 6'
        '91 742 700 749 700C756 700 759 687 762 674C765 662 792 540 795 528C7'
        '99 516 809 473 807 448C806 428 776 439 772 445C760 456 746 478 743 5'
        '22Z"/><path d="M703 665L719 705C724 718 732 747 728 758C723 772 690 '
        '798 649 821C611 843 561 852 538 856C518 858 510 841 510 793C510 687 '
        '509 639 515 631C525 619 544 622 571 647C599 671 632 667 649 662C662 '
        '658 673 650 684 648C693 646 701 659 703 665Z"/></g>'
    ),
}


def load_config() -> dict:
    global _config_cache, _config_mtime
    try:
        mtime = os.path.getmtime(CONFIG_PATH)
        if mtime != _config_mtime:
            with open(CONFIG_PATH, 'r') as f:
                _config_cache = json.load(f)
            _config_mtime = mtime
    except Exception:
        pass
    return _config_cache or {}


SUPPORTED_LANGS = ('de', 'en', 'es')
# Feste Dateipfade je Sprache: der Pfad stammt so nie aus dem Request-Wert.
_LOCALE_FILES = {code: f'{LOCALES_PATH}/{code}.json' for code in SUPPORTED_LANGS}


def load_translations(lang: str) -> dict:
    path = _LOCALE_FILES.get(lang, _LOCALE_FILES['en'])
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def detect_language(req) -> str:
    lang = req.cookies.get('lang')
    if lang in SUPPORTED_LANGS:
        return lang
    accept = req.headers.get('Accept-Language', '')[:5].lower()
    for code in ('de', 'es'):
        if code in accept:
            return code
    return 'en'


def create_session(hours: int) -> tuple[str, float]:
    token = secrets.token_hex(32)
    expires = time.time() + hours * 3600
    sessions[token] = expires
    save_sessions()
    return token, expires


def is_valid_session(token: str | None) -> bool:
    if not token or token not in sessions:
        return False
    if time.time() > sessions[token]:
        del sessions[token]
        return False
    return True


def is_ingress() -> bool:
    """True when the request arrives via HA Supervisor Ingress (auth handled by HA)."""
    return bool(request.environ.get('HTTP_X_INGRESS_PATH'))


def trusted_proxies() -> list:
    """Netze aus der Option trusted_proxies. Nur von dort werden
    Weiterleitungs-Kopfzeilen als Auskunft ueber den echten Aufrufer geglaubt.
    Ein Praefix der Laenge 0 wuerde jedem vertrauen und wird uebergangen."""
    nets = []
    raw = str(load_config().get('trusted_proxies') or '')
    for part in raw.replace(',', ' ').split():
        try:
            net = ipaddress.ip_network(part, strict=False)
        except ValueError:
            continue
        if net.prefixlen:
            nets.append(net)
    return nets


def _parse_ip(value: str):
    try:
        return ipaddress.ip_address(value.strip())
    except ValueError:
        return None


def get_client_ip(req) -> str:
    """Adresse fuer die Anmeldesperre.

    remote_addr ist die Gegenstelle des Portal-nginx (ProxyFix, aus
    $remote_addr) und nicht faelschbar. CF-Connecting-IP und X-Forwarded-For
    setzt dagegen der Aufrufer: wer sie ungeprueft nimmt, laesst sich die
    Sperre mit einer neuen Kopfzeile je Versuch umgehen. Geglaubt werden sie
    deshalb nur, wenn die Gegenstelle ein eingetragener Proxy ist."""
    peer = req.remote_addr or 'unknown'
    nets = trusted_proxies()
    peer_ip = _parse_ip(peer)
    if not nets or peer_ip is None or not any(peer_ip in n for n in nets):
        return peer
    cf = _parse_ip(req.headers.get('CF-Connecting-IP', ''))
    if cf is not None:
        return str(cf)
    # Von rechts nach links: der erste Eintrag, der kein eigener Proxy ist
    for hop in reversed(req.headers.get('X-Forwarded-For', '').split(',')):
        ip = _parse_ip(hop)
        if ip is None:
            break
        if not any(ip in n for n in nets):
            return str(ip)
    return peer


_gateway_cache: str = ''


def get_internal_host() -> str:
    """Notnagel-Ziel: der HA-Host. Nur noch relevant, wenn die Supervisor-API
    keinen Container-Hostnamen liefert (siehe messenger_host)."""
    global _gateway_cache
    configured = load_config().get('internal_host', '').strip()
    if configured:
        return configured
    if _gateway_cache:
        return _gateway_cache
    _gateway_cache = '172.30.32.2'
    try:
        out = subprocess.check_output(['ip', 'route', 'show', 'default'],
                                      text=True, stderr=subprocess.DEVNULL)
        for token, value in zip(out.split(), out.split()[1:]):
            if token == 'via':
                _gateway_cache = value
                break
    except Exception:
        pass
    return _gateway_cache


def messenger_host(m: dict) -> str:
    """Zielhost eines Messenger-Add-ons.

    Container-Hostname aus der Supervisor-API zuerst — der funktioniert auch
    ohne veroeffentlichten Host-Port. Ein ausdruecklich gesetzter
    internal_host hat weiterhin Vorrang.
    """
    override = load_config().get('internal_host', '').strip()
    return addon_hosts.resolve_host(m.get('icon', ''), get_internal_host(), override)


def check_port(host: str, port: int, timeout: float = 2.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except Exception:
        return False


def fetch_last_received(host: str, port: int, timeout: float = 2.0) -> dict | None:
    try:
        url = f'http://{host}:{port}/api/last-received'
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            data = json.loads(resp.read())
            return data if data else None
    except Exception:
        return None


# Add-on-Status-Werte, die eine echte, nutzbare Messenger-Verbindung bedeuten
# ('authenticated' bei WhatsApp heisst nur "QR gescannt" — noch nicht sendebereit)
ADDON_STATUS_OK = {'connected', 'linked', 'ready'}


# Der Selbsttest der Add-ons laeuft dort ohnehin nur alle paar Stunden — die
# Statusabfrage des Portals kommt aber alle paar Sekunden. Deshalb gemerkt:
# Ergebnis 5 Minuten, "kennt die Route nicht" 30 Minuten.
_selfcheck_cache: dict[str, tuple[float, dict | None]] = {}
SELFCHECK_TTL_OK = 300.0
SELFCHECK_TTL_NONE = 1800.0


def fetch_selfcheck(host: str, port: int, timeout: float = 2.0) -> dict | None:
    """Liest /api/selfcheck des Add-ons: prueft dessen Innereien gegen Umbauten
    beim Anbieter. None, wenn das Add-on die Route nicht kennt — dann gibt es zu
    dieser Frage schlicht keine Aussage, was kein Fehler ist."""
    key = f'{host}:{port}'
    hit = _selfcheck_cache.get(key)
    if hit and (time.time() - hit[0]) < (SELFCHECK_TTL_NONE if hit[1] is None else SELFCHECK_TTL_OK):
        return hit[1]
    try:
        url = f'http://{host}:{port}/api/selfcheck'
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            data = json.loads(resp.read())
            data = data if isinstance(data, dict) and 'ok' in data else None
    except Exception:
        data = None
    _selfcheck_cache[key] = (time.time(), data)
    return data


def fetch_addon_status(host: str, port: int, timeout: float = 2.0) -> dict | None:
    """Liest /api/status des Messenger-Add-ons. None, wenn es die Route nicht gibt."""
    try:
        url = f'http://{host}:{port}/api/status'
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            data = json.loads(resp.read())
            return data if isinstance(data, dict) else None
    except Exception:
        return None


ONLINE_EVENT_WINDOW_S = 15 * 60


def fetch_online_events(host: str, port: int, timeout: float = 2.0) -> tuple:
    """Online-Meldungen der WhatsApp-Glocke aus den letzten 15 Minuten und die
    Kontakte, deren Glocke gerade an ist. Leer, wenn das Add-on die Route nicht
    kennt (aeltere Version)."""
    since = int((time.time() - ONLINE_EVENT_WINDOW_S) * 1000)
    try:
        url = f'http://{host}:{port}/api/presence-watch?since={since}'
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            data = json.loads(resp.read())
    except Exception:
        return [], []
    if not isinstance(data, dict):
        return [], []
    watching = [str(w.get('name') or w.get('id') or '') for w in (data.get('watching') or [])
                if isinstance(w, dict)]
    if not watching and isinstance(data.get('ids'), list):
        watching = [str(i).split('@')[0] for i in data['ids']]
    out = []
    for e in data.get('events') or []:
        if isinstance(e, dict) and isinstance(e.get('ts'), (int, float)):
            at = e.get('at')
            out.append({'id': str(e.get('id') or ''), 'name': str(e.get('name') or ''), 'ts': int(e['ts']),
                        'at': int(at) if isinstance(at, (int, float)) else None})
    return out, watching


def fetch_messenger_status(host: str, m: dict) -> dict:
    port      = m['port']
    reachable = check_port(host, port)
    last      = fetch_last_received(host, port) if reachable else None
    api       = fetch_addon_status(host, port) if reachable else None
    name      = m.get('name', m['icon'])

    addon_status = str((api or {}).get('status') or '')
    detail       = str((api or {}).get('error') or '')

    if not reachable:
        state = 'offline'
    elif api is None:
        # Add-on ohne /api/status: offener Port bleibt das einzige Signal
        state = 'online'
    elif addon_status.lower() in ADDON_STATUS_OK:
        state = 'online'
    else:
        state = 'degraded'

    # Verbunden heisst noch nicht, dass alles funktioniert: der Selbsttest des
    # Add-ons meldet, wenn der Anbieter etwas umgebaut hat. Das ist ein eigener
    # Zustand — die Verbindung steht ja, nur ein Teil arbeitet nicht mehr.
    health = fetch_selfcheck(host, port) if state == 'online' else None
    if health and health.get('ok') is False:
        state = 'warn'
        betroffen = [x.get('feature') for x in
                     (health.get('broken') or []) + (health.get('changed') or []) if x.get('feature')]
        betroffen = list(dict.fromkeys(betroffen))
        if not detail:
            detail = ', '.join(betroffen)
        log.warning('Selbsttest %s:%s meldet Aenderungen beim Anbieter: %s',
                    name, port, ', '.join(betroffen) or '?')

    watch = (fetch_online_events(host, port)
             if state in ('online', 'warn') and m['icon'].lower() == 'whatsapp' else ([], []))

    if state == 'online':
        preview = (last or {}).get('preview', '')
        log.debug('Poll %s %s:%s — online last="%s"', name, host, port, preview[:60] if preview else '—')
    elif state == 'degraded':
        log.warning('Poll %s %s:%s — erreichbar, aber nicht verbunden (status=%s error=%s)',
                    name, host, port, addon_status or '?', detail or '—')
    else:
        log.debug('Poll %s %s:%s — nicht erreichbar', name, host, port)

    return {
        'icon':          m['icon'].lower(),
        'name':          name,
        'reachable':     reachable,
        'state':         state,
        'addon_status':  addon_status,
        'detail':        detail,
        'last_received': last,
        'online_events': watch[0],
        'watching':      watch[1],
        'health':        None if health is None else {
            'ok': bool(health.get('ok')),
            'checked': health.get('checked'),
            'checked_shape': health.get('checkedShape'),
            'ts': health.get('ts'),
            'affected': [x.get('feature') for x in
                         (health.get('broken') or []) + (health.get('changed') or []) if x.get('feature')],
        },
    }


def enrich_messengers(messengers: list) -> list:
    result = []
    for m in messengers:
        icon_key = str(m.get('icon', '')).lower()
        result.append({
            **m,
            'icon': icon_key,   # zugleich data-m in der Oberflaeche, daran haengt die Farbe (portal.css)
            'svg': ICON_SVG.get(icon_key, ICON_SVG.get('signal', '')),
        })
    return result


def _same(given, expected) -> bool:
    """Vergleich ohne Laufzeitunterschied je nach Position des ersten Fehlers."""
    return hmac.compare_digest(str(given or '').encode('utf-8'),
                               str(expected or '').encode('utf-8'))


@app.after_request
def _no_store(resp):
    # Seiten und Antworten hinter der Anmeldung gehoeren in keinen Cache.
    # Die Symbole unter /static/ duerfen, manifest und sw setzen selbst.
    if request.endpoint != 'static' and 'Cache-Control' not in resp.headers:
        resp.headers['Cache-Control'] = 'no-store'
    return resp


@app.route('/favicon.ico')
def favicon():
    return send_from_directory('/app/static', 'icon-192.png', mimetype='image/png')


@app.route('/manifest.json')
def manifest():
    resp = send_from_directory('/app/static', 'manifest.json',
                               mimetype='application/manifest+json')
    resp.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    resp.headers['Pragma']        = 'no-cache'
    resp.headers['Expires']       = '0'
    return resp


@app.route('/sw.js')
def sw():
    resp = send_from_directory('/app/static', 'sw.js',
                               mimetype='application/javascript')
    resp.headers['Cache-Control']        = 'no-cache, no-store, must-revalidate'
    resp.headers['Pragma']               = 'no-cache'
    resp.headers['Expires']              = '0'
    resp.headers['Service-Worker-Allowed'] = '/'
    return resp


@app.route('/health')
def health():
    return 'ok', 200


@app.route('/api/logs')
def api_logs():
    # Der Puffer enthaelt die Statuszeilen der Messenger samt Vorschau der
    # letzten Nachricht - die Konsole braucht dieselbe Anmeldung wie die Seite,
    # auf der sie angezeigt wird.
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return '', 401
    since = int(request.args.get('since', 0))
    entries = [e for e in _log_buffer if e['ts'] > since]
    return jsonify(entries)


@app.route('/status')
def status():
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return '', 401
    config = load_config()
    messengers = [m for m in config.get('messengers', [])
                  if m.get('enabled', True) and m.get('icon') and m.get('port')]
    with ThreadPoolExecutor(max_workers=len(messengers) or 1) as ex:
        result = list(ex.map(lambda m: fetch_messenger_status(messenger_host(m), m),
                             messengers))
    for r in result:
        r['msg_key']  = msg_key(r.get('last_received'))
        r['has_new']  = has_unread(r.get('last_received'), read_state.get(r['icon']))
        r['unread']   = unread_count(r.get('last_received'), read_state.get(r['icon']))
        # Neuere Add-ons melden ihren echten Ungelesen-Stand (sinkt auch beim
        # Lesen am Handy oder im Messenger) - der hat Vorrang vor der Zaehlung
        live = _seq((r.get('last_received') or {}).get('unread'))
        if live is not None:
            r['has_new'] = live > 0
            r['unread']  = live
            r['unread_live'] = True
        # Ohne Auskunft steht bei Open Grind "–" statt einer 0, die wie "nichts Neues" aussaehe
        r['no_count'] = r['icon'] not in status_queue.TARGETS and live is None
    return jsonify(result)


@app.route('/api/mark-read', methods=['POST'])
def api_mark_read():
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return '', 401
    icon = (request.form.get('icon') or '').strip().lower()
    messenger = next((m for m in load_config().get('messengers', [])
                      if str(m.get('icon', '')).lower() == icon and m.get('port')), None)
    if not icon or messenger is None:
        return '', 400
    # Gelesen ist, was das Add-on gerade als letzte Nachricht meldet - so zaehlt
    # auch, was waehrend des Lesens im Messenger noch hereinkam.
    last = fetch_last_received(messenger_host(messenger), messenger['port'])
    key = msg_key(last)
    if key:
        entry = {'key': key, 'seq': _seq(last.get('seq'))}
        if read_state.get(icon) != entry:
            read_state[icon] = entry
            save_read_state()
    return jsonify({'icon': icon, 'seen': key})


def _authed() -> bool:
    return is_ingress() or is_valid_session(request.cookies.get('mp_session'))


def _page(template: str, **extra):
    """Seite mit Leiste und Menue: Sprache, Texte und Spiegel-Ziele gehoeren auf jede."""
    lang = detect_language(request)
    icons = {str(m.get('icon', '')).lower() for m in load_config().get('messengers', [])
             if m.get('enabled', True)}
    mirror_targets = [i for i in status_mirror.TARGETS if i in icons] if 'whatsapp' in icons else []
    return render_template(template, t=load_translations(lang), lang=lang,
                           has_messengers=bool(icons), mirror_targets=mirror_targets,
                           ingress_mode=is_ingress(), **extra)


def _share_messengers(photos: bool = False) -> list:
    """Eingeschaltete Messenger, die Nachrichten annehmen koennen, mit Symbol,
    Farbe und Proxy-Pfad. Open Grind hat keine Sende-API; mit photos=True steht
    es dabei, nimmt aber nur Dateien fuer seinen Foto-Ordner an."""
    wanted = status_queue.TARGETS + (('opengrind',) if photos else ())
    return [
        {'icon': m['icon'], 'name': m.get('name') or m['icon'], 'svg': m['svg'],
         'proxy': f"{request.script_root}/proxy/{m['icon']}/",
         'photos': m['icon'] == 'opengrind'}
        for m in enrich_messengers(
            [m for m in load_config().get('messengers', [])
             if m.get('enabled', True) and m.get('port')
             and str(m.get('icon') or '').lower() in wanted])
    ]


# ── Status-Ablage ─────────────────────────────────────────────────────────────
@app.route('/status-queue')
def status_queue_page():
    if not _authed():
        return redirect(url_for('login'))
    return _page('status_queue.html',
                 messengers=_share_messengers())


@app.route('/api/status-queue')
def api_status_queue():
    if not _authed():
        return '', 401
    return _no_store(jsonify({'items': status_queue.list_items()}))


@app.route('/api/status-queue/upload', methods=['POST'])
def api_status_queue_upload():
    if not _authed():
        return '', 401
    f = request.files.get('file')
    mime = (f.mimetype or '') if f else ''
    if not f or not (mime.startswith('image/') or mime.startswith('video/')):
        return jsonify({'error': 'unsupported'}), 400
    fd, tmp = tempfile.mkstemp(prefix='sq-', dir='/tmp')
    os.close(fd)
    f.save(tmp)
    try:
        item = status_queue.add_upload(tmp, mime, request.form.get('caption', ''))
    except ValueError as e:
        code = 'too_many' if str(e) == 'too_many' else 'unsupported'
        return jsonify({'error': code}), 400
    return jsonify({'item': item})


@app.route('/api/status-queue/text', methods=['POST'])
def api_status_queue_text():
    if not _authed():
        return '', 401
    data = request.get_json(silent=True) or {}
    try:
        item = status_queue.add_text(str(data.get('text') or ''), str(data.get('color') or ''))
    except ValueError as e:
        code = 'too_many' if str(e) == 'too_many' else 'empty'
        return jsonify({'error': code}), 400
    return jsonify({'item': item})


@app.route('/api/status-queue/reorder', methods=['POST'])
def api_status_queue_reorder():
    if not _authed():
        return '', 401
    data = request.get_json(silent=True) or {}
    ids = data.get('ids')
    if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
        return '', 400
    status_queue.reorder(ids[:status_queue.MAX_ITEMS])
    return jsonify({'ok': True})


@app.route('/api/status-queue/<item_id>', methods=['POST'])
def api_status_queue_update(item_id: str):
    if not _authed():
        return '', 401
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return '', 400
    item = status_queue.update(item_id, data)
    if item is None:
        return jsonify({'error': 'busy'}), 409
    return jsonify({'item': item})


@app.route('/api/status-queue/<item_id>/post', methods=['POST'])
def api_status_queue_post(item_id: str):
    if not _authed():
        return '', 401
    data = request.get_json(silent=True) or {}
    item = status_queue.post_now(item_id, bool(data.get('onlyFailed')))
    if item is None:
        return jsonify({'error': 'busy'}), 409
    return jsonify({'item': item})


@app.route('/api/status-queue/<item_id>/delete', methods=['POST'])
def api_status_queue_delete(item_id: str):
    if not _authed():
        return '', 401
    if not status_queue.delete(item_id):
        return jsonify({'error': 'busy'}), 409
    return jsonify({'ok': True})


@app.route('/api/status-queue/<item_id>/<which>')
def api_status_queue_media(item_id: str, which: str):
    if not _authed():
        return '', 401
    if which not in ('thumb', 'file'):
        abort(404)
    p = status_queue.file_path(item_id, which)
    if not p or not os.path.exists(p):
        abort(404)
    resp = send_from_directory(status_queue.QUEUE_DIR, os.path.basename(p), max_age=0)
    resp.headers['Cache-Control'] = 'private, no-store'
    return resp


@app.route('/api/status-mirror', methods=['GET', 'POST'])
def api_status_mirror():
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return '', 401
    if request.method == 'POST':
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return '', 400
        status_mirror.set_settings(data)
    return jsonify(status_mirror.info())


@app.route('/proxy-offline')
def proxy_offline():
    name = request.headers.get('X-Messenger-Name', 'Messenger')
    icon = request.headers.get('X-Messenger-Icon', '')
    lang = detect_language(request)
    t    = load_translations(lang)
    return render_template('proxy_offline.html', name=name, icon=icon, t=t, lang=lang), 502


@app.route('/auth-check')
def auth_check():
    """Called internally by nginx to validate the session cookie."""
    if is_ingress():
        return '', 200
    if is_valid_session(request.cookies.get('mp_session')):
        return '', 200
    return '', 401


@app.route('/')
def index():
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return redirect(url_for('login'))
    config = load_config()
    messengers = enrich_messengers(
        [m for m in config.get('messengers', []) if m.get('enabled', True)]
    )
    return _page('index.html', messengers=messengers,
                 poll_interval=max(5, int(config.get('poll_interval', 30))))


@app.route('/share')
def share():
    """Zielseite fuer "Teilen"/"Senden an": Messenger waehlen, Chat waehlen,
    senden. Der geteilte Inhalt liegt im Browser (siehe sw.js); gesendet wird
    ueber die ohnehin durchgereichten Messenger-APIs unter /proxy/<icon>/."""
    if not is_ingress() and not is_valid_session(request.cookies.get('mp_session')):
        return redirect(url_for('login'))
    return _page('share.html', messengers=_share_messengers(photos=True))


@app.route('/share-target', methods=['GET', 'POST'])
def share_target():
    """Notnagel, falls der Service Worker den POST nicht abfaengt (noch nicht
    aktiv): Text geht als Query an /share weiter, Dateien lassen sich auf
    diesem Weg nicht halten — die Seite sagt das dann."""
    if request.method == 'GET':
        return redirect(url_for('share'))
    args = {k: request.form.get(k, '')[:4000] for k in ('title', 'text', 'url')
            if request.form.get(k)}
    if any(f.filename for f in request.files.getlist('files')):
        args['lost'] = '1'
    return redirect(url_for('share', **args), code=303)


@app.route('/login', methods=['GET', 'POST'])
def login():
    if is_ingress():
        return redirect(url_for('index'))
    config = load_config()
    lang = detect_language(request)
    t = load_translations(lang)
    error = None

    if is_valid_session(request.cookies.get('mp_session')):
        return redirect(url_for('index'))

    ip = get_client_ip(request)

    if request.method == 'POST':
        if is_rate_limited(ip):
            log.warning("Login blockiert (Rate Limit): ip='%s'", ip)
            error = t.get('error_locked', 'Too many failed attempts. Please try again later.')
        elif (_same(request.form.get('username'), config.get('username')) and
                _same(request.form.get('password'), config.get('password'))):
            clear_failed_attempts(ip)
            log.info("Login erfolgreich: ip='%s' user='%s'", ip, config.get('username'))
            hours = int(config.get('session_hours', 24))
            token, expires = create_session(hours)
            resp = make_response(redirect(url_for('index')))
            resp.set_cookie(
                'mp_session', token,
                expires=datetime.fromtimestamp(expires, tz=timezone.utc),
                httponly=True, samesite='Lax', secure=request.is_secure,
            )
            return resp
        else:
            record_failed_attempt(ip)
            log.warning("Login fehlgeschlagen: ip='%s' user='%s'",
                        ip, request.form.get('username', '?'))
            error = t.get('error_credentials', 'Invalid credentials.')

    return render_template('login.html', t=t, lang=lang, error=error)


@app.route('/logout')
def logout():
    if is_ingress():
        return redirect(url_for('index'))
    token = request.cookies.get('mp_session')
    if token in sessions:
        del sessions[token]
        save_sessions()
    # out=1: die Login-Seite leert daraufhin die Browser-Caches des Portals
    resp = make_response(redirect(url_for('login', out=1)))
    resp.delete_cookie('mp_session')
    return resp


@app.route('/set-lang/<lang>')
def set_lang(lang: str):
    if lang not in SUPPORTED_LANGS:
        abort(400)
    cookie_lang = 'en' if lang == 'en' else 'es' if lang == 'es' else 'de'
    resp = make_response(redirect(url_for('index')))
    resp.set_cookie('lang', cookie_lang, max_age=365 * 24 * 3600, samesite='Lax',
                    secure=request.is_secure)
    return resp


def _handle_sigterm(signum, frame) -> None:
    """Sauberer Exit bei SIGTERM (HA-Supervisor-Stop/Update) — ohne eigenen Handler
    würde Python den Default-Handler laufen lassen (exit 143), worüber sich der
    Supervisor beschwert ("should trap SIGTERM ... exit with code 0"). Einziger
    Hintergrund-Thread ist der Status-Spiegel, der seinen Stand nach jeder
    Meldung atomar schreibt; Sessions werden bei jeder Änderung bereits synchron
    über save_sessions() persistiert — ein harter os._exit(0) ist daher sicher."""
    log.info("SIGTERM empfangen, beende sauber…")
    os._exit(0)


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, _handle_sigterm)
    if load_config().get('password') == 'secret':
        log.warning("Das Passwort steht noch auf der Voreinstellung 'secret' - "
                    "bitte in der Add-on-Konfiguration aendern")
    status_mirror.start(load_config,
                        lambda m: f"http://{messenger_host(m)}:{m['port']}/")
    status_queue.start(load_config,
                       lambda m: f"http://{messenger_host(m)}:{m['port']}/")
    # Flask läuft intern auf 5000; nginx lauscht auf 17770 und proxyt dorthin
    app.run(host='127.0.0.1', port=5000, debug=False)
