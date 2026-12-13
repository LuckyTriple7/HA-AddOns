"""Prüft Links zu fremden Websites, die in den Inhalten stehen.

Läuft nur auf Knopfdruck. Jede Adresse wird einmal abgerufen, je Website
nacheinander, der Inhalt der Zielseite wird nicht gelesen. Adressen im eigenen
Netz werden nie aufgerufen, auch nicht über eine Weiterleitung dorthin.
"""
import html
import ipaddress
import re
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit

import requests

UA = 'Mozilla/5.0 (compatible; MyPage-Linkcheck/1.0)'
TIMEOUT = (6, 12)
MAX_HOPS = 6
PLACES_MAX = 5
_URL_RE = re.compile(r'https?://[^\s<>"\'`\\\[\]{}|]+', re.I)

_lock = threading.Lock()
_state: dict = {'running': False, 'done': 0, 'total': 0, 'at': 0, 'rows': []}


def _strings(val):
    if isinstance(val, str):
        yield val
    elif isinstance(val, dict):
        for v in val.values():
            yield from _strings(v)
    elif isinstance(val, list):
        for v in val:
            yield from _strings(v)


def find_urls(val) -> set[str]:
    """Alle http(s)-Adressen in einem Teilbaum, ohne Sprungmarke und Satzzeichen am Ende."""
    out = set()
    for s in _strings(val):
        for url in _URL_RE.findall(html.unescape(s)):
            # `[Text](https://…)` endet auf `)`, `…/Foo_(Bar)` gehört dagegen zur Adresse
            while url and (url[-1] in '.,;:!?*_~' or (url[-1] == ')' and url.count(')') > url.count('('))):
                url = url[:-1]
            url = url.split('#')[0]
            try:
                if urlsplit(url).hostname:
                    out.add(url)
            except ValueError:
                continue
    return out


def _is_public(host: str) -> bool:
    # shortcut: requests löst den Namen danach selbst noch einmal auf; reicht, solange nur der
    # Admin Links einträgt und das Ergebnis kein Seiteninhalt ist.
    infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    return bool(infos) and all(ipaddress.ip_address(i[4][0].split('%')[0]).is_global for i in infos)


def check(url: str) -> tuple[str, str]:
    """(Zustand, Einzelheit). Zustand: ok, dead, error, blocked oder local."""
    for _ in range(MAX_HOPS):
        try:
            parts = urlsplit(url)
            if parts.scheme not in ('http', 'https') or not parts.hostname:
                return 'error', 'redirect'
            if not _is_public(parts.hostname):
                return 'local', ''
            with requests.get(url, headers={'User-Agent': UA, 'Accept': '*/*'}, timeout=TIMEOUT,
                              stream=True, allow_redirects=False) as r:
                code, target = r.status_code, r.headers.get('Location')
        except (socket.gaierror, UnicodeError):
            return 'error', 'dns'
        except requests.exceptions.SSLError:
            return 'error', 'tls'
        except requests.exceptions.Timeout:
            return 'error', 'timeout'
        except (requests.exceptions.RequestException, ValueError, OSError):
            return 'error', 'connect'
        if code in (301, 302, 303, 307, 308) and target:
            url = urljoin(url, target)
            continue
        if code < 400:
            return 'ok', ''
        if code in (404, 410):
            return 'dead', str(code)
        if code >= 500 and code != 999:
            return 'error', str(code)
        return 'blocked', str(code)      # 401, 403, 429, 999 …: Seite lebt, lässt Prüfer nicht herein
    return 'error', 'redirect'


def _check_host(items: list) -> None:
    for n, (url, places) in enumerate(items):
        if n:
            time.sleep(0.3)
        try:
            state, detail = check(url)
            if state == 'error' and detail in ('timeout', 'connect', '502', '503', '504'):
                time.sleep(1)
                state, detail = check(url)
        except Exception as e:      # eine Adresse darf den Lauf nicht beenden
            state, detail = 'error', type(e).__name__
        with _lock:
            _state['done'] += 1
            if state != 'ok':
                _state['rows'].append({'url': url, 'state': state, 'detail': detail,
                                       'n': len(places), 'places': places[:PLACES_MAX]})


def _run(hosts: list) -> None:
    try:
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(_check_host, hosts))
    finally:
        with _lock:
            order = ('dead', 'error', 'blocked', 'local')
            _state['rows'].sort(key=lambda r: (order.index(r['state']), r['url']))
            _state.update(running=False, at=int(time.time()))


def start(entities: list, is_own) -> bool:
    """Prüfung im Hintergrund starten; `False`, wenn schon eine läuft.

    `entities` = [(Ort als dict, Teilbaum)], `is_own(host)` = gehört zur eigenen Website.
    """
    found: dict = {}
    for place, obj in entities:
        for url in find_urls(obj):
            if not is_own(urlsplit(url).netloc.lower()):
                found.setdefault(url, []).append(place)
    hosts: dict = {}
    for url, places in found.items():
        hosts.setdefault(urlsplit(url).hostname, []).append((url, places))
    with _lock:
        if _state['running']:
            return False
        _state.update(running=True, done=0, total=len(found), at=0, rows=[])
    threading.Thread(target=_run, args=(list(hosts.values()),), daemon=True).start()
    return True


def status() -> dict:
    with _lock:
        return {**_state, 'rows': list(_state['rows'])}
