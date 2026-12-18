"""Kombinierte Flugziel-Suche über alle fünf Flugpläne (STR/FRA/MUC/FKB/VIE) —
eigenständiges Blueprint neben str_/fra_/muc_/fkb_/vie_flights_routes.py.

Bewusst **kein** vereinheitlichtes Datenmodell: die Flugpläne bleiben so
unterschiedlich wie in ihren eigenen Clients (STR/MUC/FKB: Saisonstrecken mit
Wochentagsraster, FRA: Einzelflüge je Datum) — eine gemeinsame Row-Form würde
das verbiegen (siehe fra_flights_client.py-Kommentar). Diese Route ruft nur
alle parallel ab und reicht ihre jeweils eigene Antwortform unverändert
unter `str`/`fra`/`muc`/`fkb`/`vie` durch; das Frontend rendert jede Sektion mit den
bestehenden render*Flights()-Funktionen der Einzelpläne.

Nur Abflüge (Ziel-Perspektive „wohin komme ich von hier") — für Ankünfte
bleiben die Einzelpläne da, ein kombinierter Filter für beide Richtungen über
vier Flughäfen wäre unübersichtlich.
"""
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import requests
from flask import Blueprint, jsonify, request

from scraper import USER_AGENT

import app as A
import str_flights_client
import fra_flights_client
import fra_board_client
import muc_flights_client
import fkb_flights_client
import vie_flights_client

bp = Blueprint('all_flights_routes', __name__)

# `/api/flights/destinations` (Übersichtstabelle) mischt eine weitere, andere
# Quelle mit ein: fra_board_client.py (Drittseiten-Tagesbord, nur genähert).
# `/api/flights/search` (gezielte Suche) bleibt bei den offiziellen
# Quellen — fra_board_client wird dort bewusst NICHT verwendet.


def _enabled_sources() -> dict:
    cfg = A.load_config()
    return {
        'str': bool(cfg.get('enable_str_flights', False)),
        'fra': bool(cfg.get('enable_fra_flights', False)),
        'muc': bool(cfg.get('enable_muc_flights', False)),
        'fkb': bool(cfg.get('enable_fkb_flights', False)),
        'vie': bool(cfg.get('enable_vie_flights', False)),
    }


@bp.route('/api/flights/search', methods=['GET'])
def api_flights_search():
    if (err := A._require_api()):
        return err
    q = (request.args.get('q') or '').strip()
    if len(q) < 2:
        return jsonify({'error': 'bad_request'}), 400
    out = search_all(q, (request.args.get('from') or '').strip(),
                     (request.args.get('till') or '').strip())
    if out is None:
        return jsonify({'error': 'disabled'}), 404
    return jsonify(out)


def search_all(q: str, date_from: str = '', date_till: str = '') -> dict | None:
    """Abflüge zu `q` an allen eingeschalteten Flughäfen — None, wenn keiner an
    ist. Auch vom MCP-Server genutzt (mcp_server.search_flights)."""
    cfg = A.load_config()
    enabled = {
        'str': bool(cfg.get('enable_str_flights', False)),
        'fra': bool(cfg.get('enable_fra_flights', False)),
        'muc': bool(cfg.get('enable_muc_flights', False)),
        'fkb': bool(cfg.get('enable_fkb_flights', False)),
        'vie': bool(cfg.get('enable_vie_flights', False)),
    }
    if not any(enabled.values()):
        return None
    verbose = A._verbose()

    # Parallel statt nacheinander: die Quellen sind unabhängig (Azure-API,
    # JSON, PDF-Parse-Cache, WordPress-AJAX) und blockieren sich sonst
    # gegenseitig — v. a. MUC kann beim ersten Aufruf ~15 s für den PDF-Import
    # brauchen.
    with ThreadPoolExecutor(max_workers=5) as ex:
        jobs = {}
        if enabled['str']:
            jobs['str'] = ex.submit(str_flights_client.search_connections, q,
                                    flight_type='Departure', date_from=date_from,
                                    date_till=date_till, verbose=verbose)
        if enabled['fra']:
            jobs['fra'] = ex.submit(fra_flights_client.search_flights, q,
                                    flight_type='departures', date_from=date_from,
                                    date_till=date_till, verbose=verbose)
        if enabled['muc']:
            jobs['muc'] = ex.submit(muc_flights_client.search, q,
                                    direction='departure', date_from=date_from,
                                    date_till=date_till, verbose=verbose)
        if enabled['fkb']:
            jobs['fkb'] = ex.submit(fkb_flights_client.search, q,
                                    direction='departure', date_from=date_from,
                                    date_till=date_till, verbose=verbose)
        if enabled['vie']:
            jobs['vie'] = ex.submit(vie_flights_client.search, q,
                                    direction='departure', date_from=date_from,
                                    date_till=date_till, verbose=verbose)
        results = {k: f.result() for k, f in jobs.items()}

    out = {}
    for k in ('str', 'fra', 'muc', 'fkb', 'vie'):
        if not enabled[k]:
            continue
        res = results.get(k)
        if res is None:
            out[k] = {'error': True}
        elif k == 'str':
            out[k] = {'rows': res}  # search_connections liefert nackte Liste
        else:
            out[k] = res            # search_flights/search liefern schon dict
    return out


@bp.route('/api/flights/destinations', methods=['GET'])
def api_flights_destinations():
    """Gesamtliste aller tatsächlich angeflogenen Ziele — für die
    Flugziel-Tabelle im Auswahldialog (Zeile anklicken = Suche).

    **STR + MUC + FKB vollständig**: alle drei halten die komplette Saison im
    Speicher-Cache (Azure-API, PDF bzw. WordPress-AJAX), eine Gesamtliste ist da
    ein billiger Cache-Scan. **FRA nur genähert**: die offizielle Flug-API liefert keine
    Gesamtliste (123.289 Abflüge auf 4.854 Seiten ohne Zielfilter, siehe
    SCRAPING_FRA.md) — stattdessen liest fra_board_client.py das Tagesbord
    einer Drittseite und akkumuliert über ein rollierendes Fenster (siehe
    dortige Kommentare zu den Grenzen). Für die gezielte Suche
    (`/api/flights/search`) bleibt weiter die offizielle FRA-API zuständig,
    unverändert."""
    if (err := A._require_api()):
        return err
    out = destinations_all()
    if out is None:
        return jsonify({'error': 'disabled'}), 404
    return jsonify({'destinations': out})


def destinations_all() -> list | None:
    """Alle angeflogenen Ziele der eingeschalteten Flughäfen, zusammengeführt
    über den IATA-Code — None, wenn keiner an ist."""
    cfg = A.load_config()
    enabled_str = bool(cfg.get('enable_str_flights', False))
    enabled_fra = bool(cfg.get('enable_fra_flights', False))
    enabled_muc = bool(cfg.get('enable_muc_flights', False))
    enabled_fkb = bool(cfg.get('enable_fkb_flights', False))
    enabled_vie = bool(cfg.get('enable_vie_flights', False))
    if not (enabled_str or enabled_fra or enabled_muc or enabled_fkb or enabled_vie):
        return None
    verbose = A._verbose()

    with ThreadPoolExecutor(max_workers=5) as ex:
        jobs = {}
        if enabled_str:
            jobs['str'] = ex.submit(str_flights_client.list_destinations, verbose=verbose)
        if enabled_fra:
            jobs['fra'] = ex.submit(fra_board_client.list_destinations, verbose=verbose)
        if enabled_muc:
            jobs['muc'] = ex.submit(muc_flights_client.list_destinations, verbose=verbose)
        if enabled_fkb:
            jobs['fkb'] = ex.submit(fkb_flights_client.list_destinations, verbose=verbose)
        if enabled_vie:
            jobs['vie'] = ex.submit(vie_flights_client.list_destinations, verbose=verbose)
        results = {k: f.result() for k, f in jobs.items()}

    # Über den IATA-Code zusammenführen (global eindeutig) — ein Ziel, das
    # von mehreren Flughäfen angeflogen wird, taucht nur einmal auf, mit allen
    # Flughäfen in `airports`. Der FKB-Saisonplan nennt kein Land; leer
    # gelassene Felder füllen sich hier aus den anderen Quellen.
    merged: dict[str, dict] = {}
    for src, rows in results.items():
        if rows is None:
            continue
        for d in rows:
            entry = merged.setdefault(d['code'], {'code': d['code'], 'name': d['name'],
                                                   'country': d['country'], 'airports': []})
            if not entry['name']:
                entry['name'] = d['name']
            if not entry['country']:
                entry['country'] = d['country']
            entry['airports'].append(src)
    return sorted(merged.values(), key=lambda d: d['name'])


# ── Sitzplan-Link (aeroLOPA) ─────────────────────────────────────────────────
# aeroLOPA hat je Airline und Typ eine Seite: /os-32n. Fliegt die Airline den Typ
# in mehreren Kabinenversionen, heißen die Seiten /os-320-1, -2 …, und /os-320
# gibt 404. Dasselbe bei ICAO-Codes (FRA liefert A20N), die aeroLOPA nur zum Teil
# umleitet. Deshalb wird die Seite vorher abgefragt; ohne Treffer bleibt die
# Airline-Seite, die alle Versionen auflistet. Fehlt die Airline bei aeroLOPA ganz
# (z. B. TUIfly Deutschland X3), kommt ihre Seite bei seatmaps.com; deren Pfade
# tragen den Namen (`/airlines/x3-tui-fly-de/`), deshalb aus der Airline-Liste.
# Antwort als JSON statt Redirect: eine Weiterleitung auf ein Ziel aus
# Anfrage-Werten ist ein CodeQL-Open-Redirect.

_SEATMAP_BASE = 'https://www.aerolopa.com/'
_AIRLINE_RE = re.compile(r'[A-Z0-9]{2}')
_TYPE_RE = re.compile(r'[A-Z0-9]{3,4}')
_SEATMAP_TTL = 86400
_seatmap_lock = threading.Lock()
_seatmap_cache: dict[tuple, tuple[float, str]] = {}
_SEATMAPS_COM = 'https://seatmaps.com'
_SEATMAPS_PATH_RE = re.compile(r'href="(/airlines/([a-z0-9]{2})-[a-z0-9-]+/)"')
_seatmaps_index: tuple[float, dict] = (0.0, {})


def _seatmaps_airline(airline: str) -> str:
    """Airline-Seite bei seatmaps.com oder ''. Die Liste aller Airlines (eine
    Seite, ~775 Einträge) wird einen Tag gemerkt; ein Fehlschlag nicht."""
    global _seatmaps_index
    with _seatmap_lock:
        ts, index = _seatmaps_index
    if time.time() - ts >= _SEATMAP_TTL:
        resp = requests.get(_SEATMAPS_COM + '/airlines/', headers={'User-Agent': USER_AGENT},
                            timeout=15)
        resp.raise_for_status()
        index = {}
        for path, code in _SEATMAPS_PATH_RE.findall(resp.text):
            index.setdefault(code.upper(), path)
        with _seatmap_lock:
            _seatmaps_index = (time.time(), index)
    path = index.get(airline)
    return _SEATMAPS_COM + path if path else ''


def _aerolopa_page(path: str) -> str:
    """URL der Seite, wenn sie existiert (nach aeroLOPAs eigenen Umleitungen,
    z. B. 73h → 738), sonst ''. Body wird nicht geladen."""
    resp = requests.get(_SEATMAP_BASE + path, headers={'User-Agent': USER_AGENT},
                        timeout=10, stream=True)
    resp.close()
    if resp.status_code != 200:
        return ''
    return resp.url if resp.url.startswith(_SEATMAP_BASE) else _SEATMAP_BASE + path


def seatmap_url(airline: str, ac_type: str) -> str:
    """Beste Sitzplan-Seite für Airline + Typ: aeroLOPA-Typ-Seite, sonst
    aeroLOPA-Airline-Seite, sonst Airline-Seite bei seatmaps.com, sonst ''.
    Ohne Typ (STR/MUC/FKB) gleich die Airline-Seite. Einen Tag gecacht;
    Netzfehler werden nicht gecacht."""
    key = (airline, ac_type)
    with _seatmap_lock:
        hit = _seatmap_cache.get(key)
        if hit and time.time() - hit[0] < _SEATMAP_TTL:
            return hit[1]
    try:
        url = ((ac_type and _aerolopa_page(f'{airline}-{ac_type}'.lower()))
               or _aerolopa_page(airline.lower())
               or _seatmaps_airline(airline))
    except requests.RequestException:
        return _SEATMAP_BASE + airline.lower()
    with _seatmap_lock:
        _seatmap_cache[key] = (time.time(), url)
    return url


_FN_RE = re.compile(r'[A-Z0-9]{2}\d{1,4}[A-Z]?')


@bp.route('/api/aircraft', methods=['GET'])
def api_aircraft():
    """Flugzeugtyp zu bis zu 8 Flugnummern (`fn=X32168,EW2262`), für die Spalte
    Flugzeug bei STR/MUC. Vier parallel, damit airportinfo.live nicht geflutet wird."""
    if (err := A._require_api()):
        return err
    fns = [f for f in dict.fromkeys((request.args.get('fn') or '').upper().split(','))
           if _FN_RE.fullmatch(f)][:8]
    with ThreadPoolExecutor(max_workers=4) as ex:
        found = ex.map(lambda f: str_flights_client.lookup_aircraft(f, verbose=A._verbose()), fns)
        return jsonify(dict(zip(fns, found)))


@bp.route('/api/seatmap', methods=['GET'])
def api_seatmap():
    if (err := A._require_api()):
        return err
    airline = (request.args.get('al') or '').strip().upper()
    ac_type = (request.args.get('type') or '').strip().upper()
    if not (_AIRLINE_RE.fullmatch(airline) and (not ac_type or _TYPE_RE.fullmatch(ac_type))):
        return jsonify({'error': 'bad_request'}), 400
    # Ohne Typ (STR/MUC/FKB) über die Flugnummer nachschlagen; lookup_aircraft prüft sie selbst.
    fn = (request.args.get('fn') or '').strip()
    if not ac_type and fn:
        ac_type = str_flights_client.lookup_aircraft(fn, verbose=A._verbose()).get('aircraft_icao', '')
    return jsonify({'url': seatmap_url(airline, ac_type)})
