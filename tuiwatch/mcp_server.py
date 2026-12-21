"""MCP-Server (Model Context Protocol) für TUIWatch — ab 0.119.0.

Ein Endpunkt `/mcp` im normalen Webserver, Transport „Streamable HTTP“ in der
einfachsten Form: jede Anfrage ist ein JSON-RPC-POST, die Antwort kommt als
`application/json` (die Spezifikation erlaubt das statt eines SSE-Streams).
Zustandslos, keine Sitzungs-ID, kein GET-Stream — genug für LiteLLM
(`transport: http`), Claude Desktop/Code und andere Clients.

Absicherung, bewusst getrennt vom Login der Oberfläche:
- Schalter `enable_mcp` (Standard aus); aus = der Endpunkt antwortet mit 404.
- Eigenes Token `mcp_token` (verschlüsselt gespeichert, mindestens 16 Zeichen),
  als `Authorization: Bearer …` oder `X-API-Key: …`. Fehlversuche laufen in
  dieselbe Sperre wie der Login.
- Browser-Anfragen von fremden Seiten (Origin ≠ eigener Host) werden abgelehnt.
- Standardmäßig nur lesende Werkzeuge; Aktionen (prüfen, Wunschpreis,
  pausieren, Packliste abhaken, Reiseführer/Klimatabelle/Regionenvergleich
  speichern, gespeicherte Suchen und Messreihen anlegen, umbenennen, löschen)
  nur mit `mcp_allow_actions`.
"""
from __future__ import annotations

import json
import math
import secrets
import time
from datetime import date, datetime
from urllib.parse import urlparse

from flask import Blueprint, Response, jsonify, request

import app as A

bp = Blueprint('mcp_server', __name__)

PROTOCOL_VERSIONS = ('2025-06-18', '2025-03-26', '2024-11-05')
MAX_BODY = 256 * 1024
MIN_TOKEN_LEN = 16

INSTRUCTIONS = (
    "TUIWatch verfolgt Preise von TUI-Reiseangeboten und verwaltet gebuchte Reisen. "
    "Preise sind pro Person in Euro, total_price ist der Gesamtpreis aller Reisenden. "
    "Zuerst list_offers aufrufen, Details und Preisverlauf dann mit get_offer. "
    "Gebuchte Reisen („Meine Reisen“) mit list_trips und get_trip. "
    "Packliste der nächsten Reise mit get_packing_list, abhaken mit check_packing_items. "
    "Gespeicherte Reiseführer und Klimatabellen: erst list_travel_guides, dann "
    "get_travel_guide bzw. get_climate_table. Selbst geschriebene speichern "
    "save_travel_guide und save_climate_table (ID neuer Ziele über find_destination), "
    "Regionenvergleiche save_region_comparison — sofern Aktionen erlaubt sind. "
    "Neue Hotels: find_destination, dann search_hotels; verfolgen mit track_offer, "
    "ein bestimmtes Zimmer über get_rooms und set_room. "
    "Messreihen (Preisbarometer): gespeicherte Suchen mit list_searches, anlegen mit "
    "save_search, umbenennen rename_search, löschen delete_search bzw. delete_series. "
    "Bei Fragen zu fehlenden Preisen zuerst get_problems und get_api_status.")


# ── Hilfen ────────────────────────────────────────────────────────────────────

def _iso(ts) -> str | None:
    try:
        return datetime.fromtimestamp(int(ts)).isoformat(timespec='minutes') if ts else None
    except (TypeError, ValueError, OSError):
        return None


def _offer_summary(o: dict) -> dict:
    return {
        'id': o['id'],
        'name': o.get('label') or o.get('hotel') or f"Angebot #{o['id']}",
        'hotel': o.get('hotel') or '',
        'location': o.get('location') or '', 'region': o.get('region') or '',
        'country': o.get('country') or '',
        'details': o.get('details') or '', 'nights': o.get('nights'),
        'return_date': o.get('return_date') or '',
        'travellers': o.get('travellers_count'),
        'departure_airport': o.get('dep_airport') or '',
        'price_per_person': o.get('price'), 'total_price': o.get('total_price'),
        'available': o.get('available'),
        'target_price': o.get('target_price'), 'booked_price': o.get('booked_price'),
        'booked_room_differs': o.get('booked_room_differs'),
        'min_price': o.get('min_price'), 'max_price': o.get('max_price'),
        'avg30_price': o.get('avg30_price'), 'delta_last_check': o.get('delta'),
        'trend': o.get('trend'),
        'paused': o.get('paused'), 'archived': o.get('archived'),
        'history_only': o.get('history_only'),
        'list': _offer_list(o), 'foreign_list': o.get('foreign_list') or '',
        'last_checked': _iso(o.get('last_ts')), 'last_check_ok': o.get('ok'),
        'tags': o.get('tags') or [], 'url': o.get('url'),
    }


def _offer_list(o: dict) -> str:
    """In welcher Liste der Oberfläche das Angebot steht (Ziele von move_offer).
    Abgelaufene Preisverlauf-Angebote sind intern archiviert, stehen aber im Preisverlauf."""
    if o.get('history_only'):
        return 'preisverlauf'
    if o.get('archived'):
        return 'archiv'
    return 'fuer_andere' if o.get('foreign_list') else 'angebote'


def _find_offer(offer_id) -> dict | None:
    try:
        oid = int(offer_id)
    except (TypeError, ValueError):
        return None
    return next((o for o in A._collect_offers() if o['id'] == oid), None)


def _price_history(offer_id: int, points: int) -> list:
    with A.db() as con:
        rows = con.execute(
            'SELECT ts, price FROM price_history WHERE offer_id=? AND ok=1 '
            'AND price IS NOT NULL ORDER BY ts', (offer_id,)).fetchall()
    if len(rows) > points:
        step = len(rows) / points
        picked = [rows[int(i * step)] for i in range(points - 1)] + [rows[-1]]
    else:
        picked = rows
    return [{'time': _iso(r['ts']), 'price': r['price']} for r in picked]


class ToolError(Exception):
    """Fehler, den das Modell sehen soll (isError im Ergebnis, kein Protokollfehler)."""


# ── Werkzeuge ─────────────────────────────────────────────────────────────────

def t_list_offers(args: dict):
    inc_arch = bool(args.get('include_archived', False))
    offers = [o for o in A._collect_offers() if inc_arch or not o.get('archived')]
    return {'count': len(offers), 'offers': [_offer_summary(o) for o in offers]}


def t_get_offer(args: dict):
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    points = max(5, min(int(args.get('history_points') or 60), 500))
    out = _offer_summary(o)
    out.update({
        'room': o.get('room') or '', 'cancellation': o.get('cancellation'),
        'stars': o.get('stars'), 'rating': o.get('rating'),
        'rating_count': o.get('rating_count'),
        'flight_outbound': o.get('flight_out') or '', 'flight_return': o.get('flight_ret') or '',
        'old_price': o.get('old_price'), 'discount': o.get('discount'),
        'last_booked': o.get('last_booked') or '',
        'final_payment_date': o.get('final_payment_date') or '',
        'note': o.get('note') or '',
        'price_history': _price_history(o['id'], points),
    })
    return out


# Datenschutz: an das KI-Modell gehen nur Reisedaten, nichts zu Personen. Keine
# Namen, keine Geburtsdaten, keine Sonderwünsche (Freitext) und keine
# Buchungsnummer (mit Namen zusammen der Schlüssel zur Buchung bei TUI).
# Deshalb eine Liste ERLAUBTER Felder statt einer Sperrliste — ein neues
# Parser-Feld gelangt so nicht versehentlich nach außen.
_TRIPS_COLS = ('SELECT id, booking_date, title, destination, hotel, start_date, '
               'end_date, nights, travellers, total_price, package_price, meal FROM trips ')
_TRIP_DETAIL_KEYS = ('buchungsdatum', 'reisezeitraum', 'naechte', 'reiseziel', 'zimmertyp',
                     'verpflegung', 'gesamtpreis', 'paketpreis', 'paketpreis_netto',
                     'extras_summe', 'rabatte_summe', 'preis_pro_nacht', 'preis_pro_person_nacht',
                     'preis_pro_nacht_paket', 'preis_pro_person_nacht_paket', 'rabatte',
                     'zahlungsart', 'anzahlung', 'restzahlung', 'extras_direkt_summe',
                     'gesamtkosten')
_FLIGHT_KEYS = ('datum', 'typ', 'abflug_zeit', 'ankunft_zeit', 'dauer', 'von', 'nach',
                'flugnummer')
_EXTRA_KEYS = ('typ', 'code', 'teilnehmer', 'anzahl', 'gewicht', 'plaetze', 'preis')


def _pick(d, keys) -> dict:
    return {k: d[k] for k in keys if isinstance(d, dict) and k in d}


def _trip_details(data: dict) -> dict:
    """Aus dem geparsten TUI-PDF nur die freigegebenen Felder (siehe oben)."""
    out = _pick(data, _TRIP_DETAIL_KEYS)
    hotel = data.get('hotel')
    if isinstance(hotel, dict):
        out['hotel'] = _pick(hotel, ('name', 'code'))
    out['fluege'] = [_pick(f, _FLIGHT_KEYS) for f in (data.get('fluege') or [])
                     if isinstance(f, dict)]
    out['extras'] = [_pick(e, _EXTRA_KEYS) for e in (data.get('extras') or [])
                     if isinstance(e, dict)]
    # ohne Freitext `details` (könnte Namen enthalten)
    out['extras_direkt'] = [_pick(e, _EXTRA_KEYS) for e in (data.get('extras_direkt') or [])
                            if isinstance(e, dict)]
    # Reisende nur als Anzahl und Preis je Person — ohne Namen und Geburtsdatum
    reisende = [x for x in (data.get('reisende') or []) if isinstance(x, dict)]
    out['reisende_anzahl'] = len(reisende) or None
    out['preis_je_reisendem'] = [x.get('preis') for x in reisende if x.get('preis')]
    return out
_TRIPS_UPCOMING_SQL = (_TRIPS_COLS + 'WHERE end_date >= ? OR end_date IS NULL '
                       'ORDER BY start_date ASC LIMIT ?')
_TRIPS_ALL_SQL = _TRIPS_COLS + 'ORDER BY start_date DESC LIMIT ?'


def t_list_trips(args: dict):
    """„Meine Reisen“: bevorstehende (Standard) oder alle gebuchten Reisen."""
    include_past = bool(args.get('include_past', False))
    limit = max(1, min(int(args.get('limit') or 50), 200))
    today = date.today().isoformat()
    # Zwei feste Abfragen statt eines per Bedingung zusammengesetzten Texts (CodeQL)
    sql = _TRIPS_ALL_SQL if include_past else _TRIPS_UPCOMING_SQL
    with A.db() as con:
        rows = con.execute(sql, (today, limit) if not include_past else (limit,)).fetchall()
    trips = []
    for t in (dict(x) for x in rows):
        if t.get('start_date'):
            try:
                t['days_until'] = (date.fromisoformat(t['start_date']) - date.today()).days
            except ValueError:
                pass
        t['own_share'] = (round((t['total_price'] or 0) / (t['travellers'] or 1), 2)
                          if t.get('total_price') else None)
        trips.append(t)
    return {'count': len(trips),
            'nights_sum': sum(t.get('nights') or 0 for t in trips),
            'total_sum': round(sum(t.get('total_price') or 0 for t in trips), 2),
            'own_sum': round(sum(t.get('own_share') or 0 for t in trips), 2),
            'trips': trips}


def t_get_trip(args: dict):
    """Alle Daten einer gebuchten Reise: aus dem TUI-PDF erkannte Felder (Flüge,
    Hotel, Reisende, Zahlungen …), Flugzeiten-Abgleich, offene Packliste."""
    try:
        tid = int(args.get('trip_id'))
    except (TypeError, ValueError):
        raise ToolError('trip_id fehlt oder ist keine Zahl')
    with A.db() as con:
        row = con.execute('SELECT * FROM trips WHERE id=?', (tid,)).fetchone()
        if not row:
            raise ToolError('Reise nicht gefunden')
        packing = con.execute(
            'SELECT category, label, checked FROM trip_packing_items WHERE trip_id=? '
            'ORDER BY id', (tid,)).fetchall()
        atts = con.execute('SELECT orig_name FROM trip_attachments WHERE trip_id=? '
                           'ORDER BY id', (tid,)).fetchall()
        checks = A.flight_watch.flight_checks_for(con, tid)
    trip = {k: row[k] for k in ('id', 'booking_date', 'title', 'destination',
                                'hotel', 'start_date', 'end_date', 'nights', 'travellers',
                                'total_price', 'package_price', 'net_per_night', 'meal')}
    trip['details'] = _trip_details(A._json_loads_safe(row['data'] or '{}', {}))
    trip['flight_schedule_checks'] = checks
    open_items = [f"{p['category']}: {p['label']}" for p in packing if not p['checked']]
    trip['packing'] = {'total': len(packing), 'open': len(open_items),
                       'open_items': open_items[:100]}
    trip['attachments'] = [a['orig_name'] for a in atts]
    return trip


# ── Packliste ─────────────────────────────────────────────────────────────────
# Jede Reise hat ihre eigene Packliste. Ohne trip_id gilt immer die nächste
# Reise (Abreise heute oder später), damit das Modell nicht versehentlich eine
# alte oder spätere Liste abhakt.

_PACKING_TRIP_COLS = 'SELECT id, title, destination, hotel, start_date, packing_seeded FROM trips '


def _packing_trip(con, args: dict):
    raw = args.get('trip_id')
    if raw is None:
        row = con.execute(_PACKING_TRIP_COLS + 'WHERE start_date >= ? ORDER BY start_date ASC '
                          'LIMIT 1', (date.today().isoformat(),)).fetchone()
        if not row:
            raise ToolError('Keine bevorstehende Reise gefunden')
    else:
        try:
            tid = int(raw)
        except (TypeError, ValueError):
            raise ToolError('trip_id ist keine Zahl')
        row = con.execute(_PACKING_TRIP_COLS + 'WHERE id=?', (tid,)).fetchone()
        if not row:
            raise ToolError('Reise nicht gefunden')
    if not row['packing_seeded']:
        import trips_routes
        trips_routes.seed_packing(con, row['id'])
    return row


def _packing_payload(con, trip) -> dict:
    items = [dict(r) for r in con.execute(
        'SELECT id, category, label, checked FROM trip_packing_items WHERE trip_id=? '
        'ORDER BY id', (trip['id'],)).fetchall()]
    for i in items:
        i['checked'] = bool(i['checked'])
    return {'trip_id': trip['id'],
            'trip': trip['destination'] or trip['title'] or trip['hotel'] or '',
            'start_date': trip['start_date'],
            'total': len(items), 'open': sum(1 for i in items if not i['checked']),
            'items': items}


def t_get_packing_list(args: dict):
    with A.db() as con:
        out = _packing_payload(con, _packing_trip(con, args))
    if args.get('only_open', False):
        out['items'] = [i for i in out['items'] if not i['checked']]
    return out


def _match_packing(items: list, wanted: str) -> list:
    """Bezeichnung → passende Einträge: erst genau (auch „Kategorie: Bezeichnung“),
    sonst als Teilwort."""
    w = wanted.strip().casefold()
    exact = [i for i in items if i['label'].casefold() == w
             or f"{i['category']}: {i['label']}".casefold() == w]
    return exact or [i for i in items if w in i['label'].casefold()]


def t_check_packing_items(args: dict):
    checked = bool(args.get('checked', True))
    ids = args.get('item_ids') or []
    labels = args.get('labels') or []
    if not isinstance(ids, list) or not isinstance(labels, list) or not (ids or labels):
        raise ToolError('item_ids oder labels angeben')
    if len(ids) + len(labels) > 100:
        raise ToolError('Höchstens 100 Einträge auf einmal')
    with A.db() as con:
        trip = _packing_trip(con, args)
        items = _packing_payload(con, trip)['items']
        by_id = {i['id']: i for i in items}
        hit, not_found, ambiguous = {}, [], []
        for raw in ids:
            try:
                i = by_id.get(int(raw))
            except (TypeError, ValueError):
                i = None
            if i:
                hit[i['id']] = i
            else:
                not_found.append(raw)
        for lab in labels:
            found = _match_packing(items, str(lab)) if str(lab).strip() else []
            if len(found) == 1:
                hit[found[0]['id']] = found[0]
            elif not found:
                not_found.append(lab)
            else:
                ambiguous.append({'label': lab, 'candidates': [
                    {'id': f['id'], 'category': f['category'], 'label': f['label']}
                    for f in found[:10]]})
        con.executemany('UPDATE trip_packing_items SET checked=? WHERE id=? AND trip_id=?',
                        [(1 if checked else 0, iid, trip['id']) for iid in hit])
        left = con.execute('SELECT COUNT(*) c FROM trip_packing_items WHERE trip_id=? '
                           'AND checked=0', (trip['id'],)).fetchone()['c']
    A.log.info("MCP: Packliste Reise #%d: %d Einträge %s", trip['id'], len(hit),
               "abgehakt" if checked else "wieder offen")
    return {'trip_id': trip['id'], 'checked': checked,
            'changed': [f"{i['category']}: {i['label']}" for i in hit.values()],
            'not_found': not_found, 'ambiguous': ambiguous, 'open_left': left}


def t_next_trip(args: dict):
    return {'next_trip': A._next_trip()}


def t_get_status(args: dict):
    offers = A._collect_offers()
    last = max((o.get('last_ts') or 0 for o in offers), default=0)
    return {'version': A.APP_VERSION,
            'active_offers': sum(1 for o in offers if not o.get('archived') and not o.get('paused')),
            'paused_offers': sum(1 for o in offers if o.get('paused') and not o.get('archived')),
            'archived_offers': sum(1 for o in offers if o.get('archived')),
            'last_price_check': _iso(last),
            'running_tasks': A.busy_labels()}


def t_get_problems(args: dict):
    """Offene Störungen (Angebot nicht verfügbar, Abruf-Fehler in Folge …)."""
    import issues
    with A.db() as con:
        rows = con.execute('SELECT * FROM issues ORDER BY muted, streak DESC, '
                           'last_ts DESC').fetchall()
        items = [issues._row(r, con) for r in rows]
    return {'summary': issues.summary(), 'problems': [
        {'kind': i['kind_label'], 'title': i['title'], 'detail': i['detail'],
         'severity': i['severity'], 'failures_in_a_row': i['streak'],
         'since': _iso(i['first_ts']), 'last': _iso(i['last_ts']),
         'muted': bool(i['muted'])} for i in items]}


def t_get_api_status(args: dict):
    """Letzter Selbsttest der TUI-Schnittstellen (ohne neuen anzustoßen)."""
    with A._health_lock:
        st = dict(A._health_state)
    return {'ok': st.get('ok'), 'checked': _iso(st.get('ts')), 'running': bool(st.get('running')),
            'checks': [{'name': c.get('name'), 'ok': c.get('ok'), 'critical': c.get('critical'),
                        'note': c.get('note') or c.get('detail') or ''}
                       for c in (st.get('checks') or []) if isinstance(c, dict)]}


_FLIGHT_ROWS_MAX = 80


def t_search_flights(args: dict):
    """Abflüge zu einem Ziel an den eingeschalteten Flughäfen (Flugpläne)."""
    import all_flights_routes
    q = str(args.get('destination') or '').strip()
    if len(q) < 2:
        raise ToolError('destination: mindestens 2 Zeichen (Stadt, Land oder IATA-Code)')
    out = all_flights_routes.search_all(q, str(args.get('date_from') or '').strip(),
                                        str(args.get('date_till') or '').strip())
    if out is None:
        raise ToolError('Kein Flugplan eingeschaltet (Einstellungen → Zusatzmodule)')
    names = {'str': 'Stuttgart', 'fra': 'Frankfurt', 'muc': 'München', 'fkb': 'Karlsruhe/Baden-Baden', 'vie': 'Wien'}
    result = {}
    for k, v in out.items():
        rows = (v or {}).get('rows') or []
        result[names.get(k, k)] = ({'error': True} if (v or {}).get('error')
                                   else {'count': len(rows), 'flights': rows[:_FLIGHT_ROWS_MAX],
                                         'truncated': len(rows) > _FLIGHT_ROWS_MAX})
    return result


def t_list_flight_destinations(args: dict):
    import all_flights_routes
    out = all_flights_routes.destinations_all()
    if out is None:
        raise ToolError('Kein Flugplan eingeschaltet (Einstellungen → Zusatzmodule)')
    q = str(args.get('filter') or '').strip().lower()
    if q:
        out = [d for d in out if q in (d.get('name') or '').lower()
               or q in (d.get('country') or '').lower() or q == (d.get('code') or '').lower()]
    return {'count': len(out), 'destinations': out[:300]}


# Kommentare zu öffentlichen Links tragen Name und IP des Schreibenden — keine
# Personendaten an das KI-Modell, diese Meldungen fallen deshalb ganz heraus.
_NOTIFY_HIDDEN_TAGS = ('share_comment',)


def t_get_notifications(args: dict):
    limit = max(1, min(int(args.get('limit') or 30), 200))
    with A.db() as con:
        rows = con.execute(
            'SELECT ts, channel, title, message, tag, ok FROM notify_log '
            'ORDER BY id DESC LIMIT 400').fetchall()
    items = []
    seen = set()
    for r in rows:
        if (r['tag'] or '') in _NOTIFY_HIDDEN_TAGS or (r['tag'] or '').startswith('share_comment'):
            continue
        key = (r['ts'], r['title'], r['message'])       # HA + Telegram = eine Meldung
        if key in seen:
            continue
        seen.add(key)
        items.append({'time': _iso(r['ts']), 'title': r['title'] or '', 'message': r['message'] or ''})
        if len(items) >= limit:
            break
    return {'notifications': items}


def t_get_price_calendar(args: dict):
    import price_calendar
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    cal = price_calendar._calendar_payload(o['id'])
    if cal.get('status') != 'done':
        return {'offer_id': o['id'], 'status': cal.get('status'),
                'hint': 'Noch kein Preiskalender abgerufen (in der Oberfläche starten).'}
    days = [{'date': d.get('date'), 'price': d.get('price')}
            for d in (cal.get('days') or []) if d.get('date')]
    keep = ('cheapest_date', 'cheapest_price', 'priciest_date', 'priciest_price')
    return {'offer_id': o['id'], 'fetched': _iso(cal.get('ts')),
            **{k: cal.get(k) for k in keep if k in cal},
            'current_price_per_person': o.get('price'), 'days': days[:200]}


def t_get_market_trend(args: dict):
    data = A.market_trend_payload()
    region = str(args.get('region') or '').strip().lower()
    if region:
        data['by_region'] = [r for r in data.get('by_region') or []
                             if region in str(r.get('region') or '').lower()]
    return data


def t_get_promo_codes(args: dict):
    return A._aktionscodes_payload()


def t_list_travel_guides(args: dict):
    """Gespeicherte Reiseführer und Klimatabellen, je Reiseziel ein Eintrag."""
    out: dict = {}
    with A.db() as con:
        for key, rows in (
                ('guide_created', con.execute('SELECT giata, label, ts FROM guide')),
                ('climate_created', con.execute('SELECT giata, label, ts FROM climate'))):
            for r in rows:
                d = out.setdefault(r['giata'], {
                    'destination_id': r['giata'], 'destination': r['label'],
                    'guide_created': None, 'climate_created': None})
                d[key] = _iso(r['ts'])
    items = sorted(out.values(), key=lambda d: d['destination'].casefold())
    return {'count': len(items), 'destinations': items}


def _stored_destination(load, args: dict, missing: str) -> dict:
    """Gespeicherten Eintrag lesen, nie per KI erzeugen (das kostet Geld)."""
    try:
        giata = int(args.get('destination_id'))
    except (TypeError, ValueError):
        raise ToolError('destination_id fehlt oder ist keine Zahl')
    got = load(giata)
    if not got:
        raise ToolError(missing)
    return {'destination_id': giata, 'destination': got['label'], 'created': _iso(got['ts']),
            'model': got['model'], **got['data']}


def t_get_travel_guide(args: dict):
    import ai_routes
    return _stored_destination(ai_routes._guide_load, args,
                               'Für dieses Ziel ist kein Reiseführer gespeichert')


def t_get_climate_table(args: dict):
    import ai_routes
    return _stored_destination(ai_routes._climate_load, args,
                               'Für dieses Ziel ist keine Klimatabelle gespeichert')


# ── Selbst geschriebene Inhalte speichern (0.131.0) ───────────────────────────
# Der KI-Client liefert den fertigen Inhalt, TUIWatch prüft nur die Form und ruft
# selbst keine KI auf. Geprüft wird streng: was hier durchrutscht, zeigen später
# Oberfläche, E-Mail und Share-Links ungeprüft an.

def _text(v, what: str, limit: int, *, required: bool = True) -> str:
    if v is None and not required:
        return ''
    if not isinstance(v, str):
        raise ToolError(f'{what}: Text erwartet')
    v = v.strip()
    if required and not v:
        raise ToolError(f'{what} ist leer')
    if len(v) > limit:
        raise ToolError(f'{what} ist zu lang (höchstens {limit} Zeichen)')
    return v


def _items(v, what: str, low: int, high: int) -> list:
    if not isinstance(v, list) or not low <= len(v) <= high:
        raise ToolError(f'{what}: Liste mit {low} bis {high} Einträgen erwartet')
    return v


def _object(v, what: str) -> dict:
    if not isinstance(v, dict):
        raise ToolError(f'{what}: Objekt erwartet')
    return v


def _number(v, what: str, low: float, high: float, *, whole: bool = False):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) \
            or not low <= v <= high or (whole and v != int(v)):
        raise ToolError(f'{what}: {"ganze " if whole else ""}Zahl von {low} bis {high} erwartet')
    return int(v) if whole else v


def _model_name(args: dict) -> str:
    name = _text(args.get('model'), 'model', 60, required=False)
    return f'{name} (MCP)' if name else 'MCP'


def t_find_destination(args: dict):
    import offers_routes
    q = _text(args.get('query'), 'query', 100)
    if len(q) < 2:
        raise ToolError('query braucht mindestens zwei Zeichen')
    if not offers_routes._dest_index:
        if not offers_routes._dest_index_building:
            A._spawn(offers_routes._build_dest_index)
        raise ToolError('Der Reiseziel-Index wird gerade aufgebaut, bitte in einigen Minuten erneut versuchen')
    items = [{'destination_id': int(i['giata']), 'destination': i.get('label') or '',
              'path': i.get('path') or ''}
             for i in offers_routes._search_dest_index(q)]
    return {'count': len(items), 'destinations': items}


def _save_destination(table: str, args: dict, data: dict) -> dict:
    """`table` kommt nur aus den beiden Aufrufern unten. Der Name des Ziels stammt
    immer aus TUIWatch, nie vom Client — eine vertippte ID fiele sonst nicht auf."""
    import ai_routes
    import offers_routes
    load, other, sql = {
        'guide': (ai_routes._guide_load, ai_routes._climate_load,
                  'INSERT OR REPLACE INTO guide (giata, label, ts, model, data) VALUES (?,?,?,?,?)'),
        'climate': (ai_routes._climate_load, ai_routes._guide_load,
                    'INSERT OR REPLACE INTO climate (giata, label, ts, model, data) VALUES (?,?,?,?,?)'),
    }[table]
    giata = _number(args.get('destination_id'), 'destination_id', 1, 2**53, whole=True)
    model = _model_name(args)
    old = load(giata)
    if old and args.get('replace') is not True:
        raise ToolError(f"Für {old['label']} ist schon etwas gespeichert. Zum Überschreiben "
                        'replace=true setzen; die alte Fassung geht dabei verloren')
    label = (old or other(giata) or {}).get('label') or next(
        (i.get('label') for i in offers_routes._dest_index if str(i.get('giata')) == str(giata)), '')
    if not label:
        raise ToolError('Unbekannte destination_id, bitte mit find_destination nachschlagen')
    with A.db() as con:
        con.execute(sql, (giata, label, int(time.time()), model,
                          json.dumps(data, ensure_ascii=False)))
    A.log.info("MCP: %s für Ziel %d %s", 'Reiseführer' if table == 'guide' else 'Klimatabelle',
               giata, 'überschrieben' if old else 'gespeichert')
    return {'destination_id': giata, 'destination': label, 'replaced': bool(old)}


def t_save_travel_guide(args: dict):
    sections = []
    for n, raw in enumerate(_items(args.get('sections'), 'sections', 5, 30), 1):
        sec, where = _object(raw, f'Abschnitt {n}'), f'Abschnitt {n}'
        points = []
        for k, raw_p in enumerate(_items(sec.get('punkte'), f'{where}, punkte', 1, 60), 1):
            p, at = _object(raw_p, f'{where}, Punkt {k}'), f'{where}, Punkt {k}'
            if not isinstance(p.get('volatil', False), bool):
                raise ToolError(f'{at}, volatil: true oder false erwartet')
            points.append({'label': _text(p.get('label'), f'{at}, label', 200, required=False),
                           'text': _text(p.get('text'), f'{at}, text', 3000),
                           'volatil': p.get('volatil', False)})
        sections.append({'titel': _text(sec.get('titel'), f'{where}, titel', 200),
                         'einleitung': _text(sec.get('einleitung'), f'{where}, einleitung', 3000,
                                             required=False),
                         'punkte': points})
    summary = [_text(t, f'zusammenfassung {n}', 1000) for n, t in
               enumerate(_items(args.get('zusammenfassung'), 'zusammenfassung', 1, 15), 1)]
    return _save_destination('guide', args, {'sections': sections, 'zusammenfassung': summary})


def t_edit_travel_guide(args: dict):
    """Eine Textstelle ersetzen. Datum und Modell bleiben: Eine korrigierte Zeile
    macht den übrigen Reiseführer nicht neuer."""
    giata = _number(args.get('destination_id'), 'destination_id', 1, 2**53, whole=True)
    old, new = args.get('old_text'), args.get('new_text')
    if not isinstance(old, str) or not isinstance(new, str) or not old or old == new:
        raise ToolError('old_text und new_text: zwei verschiedene Texte erwartet, old_text nicht leer')
    with A.db() as con:
        row = con.execute('SELECT label, data FROM guide WHERE giata=?', (giata,)).fetchone()
    if not row:
        raise ToolError('Für dieses Ziel ist kein Reiseführer gespeichert')
    found = 0

    def swap(v):
        nonlocal found
        if isinstance(v, dict):
            return {k: swap(x) for k, x in v.items()}
        if isinstance(v, list):
            return [swap(x) for x in v]
        if isinstance(v, str) and old in v:
            found += v.count(old)
            return _text(v.replace(old, new), 'Der geänderte Text', 3000)
        return v

    data = swap(json.loads(row['data']))
    if found != 1:
        raise ToolError(f'old_text kommt {found}-mal vor, muss aber genau einmal vorkommen: '
                        + ('mehr vom umgebenden Text mitnehmen' if found else 'wörtlich aus get_travel_guide übernehmen'))
    with A.db() as con:
        # `data` in der Bedingung: Eine gleichzeitige Änderung ginge sonst verloren.
        done = con.execute('UPDATE guide SET data=? WHERE giata=? AND data=?',
                           (json.dumps(data, ensure_ascii=False), giata, row['data'])).rowcount
    if not done:
        raise ToolError('Der Reiseführer wurde gleichzeitig geändert, bitte erneut versuchen')
    A.log.info("MCP: Textstelle im Reiseführer für Ziel %d geändert", giata)
    return {'destination_id': giata, 'destination': row['label'], 'changed': True}


def t_save_climate_table(args: dict):
    months = []
    for n, raw in enumerate(_items(args.get('months'), 'months', 12, 12), 1):
        m, at = _object(raw, f'Monat {n}'), f'Monat {n}'
        months.append({
            'monat': _number(m.get('monat'), f'{at}, monat', 1, 12, whole=True),
            'temp_tag': _number(m.get('temp_tag'), f'{at}, temp_tag', -60, 60),
            'temp_nacht': _number(m.get('temp_nacht'), f'{at}, temp_nacht', -60, 60),
            'wasser': _number(m.get('wasser'), f'{at}, wasser', -2, 40),
            'sonnenstunden': _number(m.get('sonnenstunden'), f'{at}, sonnenstunden', 0, 24),
            'regentage': _number(m.get('regentage'), f'{at}, regentage', 0, 31, whole=True),
            'hinweis': _text(m.get('hinweis'), f'{at}, hinweis', 200, required=False)})
    if len({m['monat'] for m in months}) != 12:
        raise ToolError('months: jeder Monat von 1 bis 12 muss genau einmal vorkommen')
    months.sort(key=lambda m: m['monat'])
    best = sorted({_number(b, 'beste_monate', 1, 12, whole=True)
                   for b in _items(args.get('beste_monate'), 'beste_monate', 1, 12)})
    return _save_destination('climate', args, {
        'months': months, 'beste_monate': best,
        'zusammenfassung': _text(args.get('zusammenfassung'), 'zusammenfassung', 3000)})


def t_save_region_comparison(args: dict):
    import ai_routes
    names = [_text(d, 'destinations', 100) for d in
             _items(args.get('destinations'), 'destinations', 2, 5)]
    if len({n.casefold() for n in names}) != len(names):
        raise ToolError('destinations: jedes Ziel nur einmal nennen')
    month = ai_routes._MONTHS_DE[_number(args.get('month'), 'month', 1, 12, whole=True) - 1]
    text = _text(args.get('text'), 'text', 60000)
    # Den Standard-Prompt mitspeichern: ohne ihn gehen im KI-Verlauf weder
    # „Wiederholen“ noch Folgefragen.
    prompt = ai_routes._region_compare_prompt(
        [{'label': n} for n in names], month,
        A._prompt_instructions('region_compare', ai_routes._DEFAULT_REGION_COMPARE_INSTRUCTIONS))
    title = ' · '.join(names + [month])
    aid = ai_routes._save_ai_analysis('region_compare', title, _model_name(args), text, {}, prompt)
    A.log.info("MCP: Regionenvergleich #%d gespeichert", aid)
    return {'id': aid, 'title': title, 'hint': 'In TUIWatch im KI-Verlauf zu finden'}


def t_check_offer(args: dict):
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    if o.get('archived'):
        raise ToolError('Archivierte Angebote lassen sich nicht mehr prüfen')
    A._spawn(A.check_offer, o['id'])
    A.log.info("MCP: Preis-Check für Angebot #%d angestoßen", o['id'])
    return {'started': True, 'offer_id': o['id'],
            'hint': 'Der Check läuft im Hintergrund; das Ergebnis in ~1 Minute mit get_offer abfragen.'}


def t_set_target_price(args: dict):
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    raw = args.get('price')
    try:
        price = float(raw) if raw not in (None, '', 0) else None
    except (TypeError, ValueError):
        raise ToolError('price muss eine Zahl sein (oder null zum Entfernen)')
    if price is not None and not (1 <= price <= 100000):
        raise ToolError('price außerhalb des sinnvollen Bereichs')
    with A.db() as con:
        con.execute('UPDATE offers SET target_price=? WHERE id=?', (price, o['id']))
    A.log.info("MCP: Wunschpreis #%d %s", o['id'],
               f"gesetzt: {price:.0f} €" if price else "entfernt")
    if price:
        A._log_event(o['id'], 'target', f"Wunschpreis {A._eur(price)}")
    return {'offer_id': o['id'], 'target_price': price}


def t_pause_offer(args: dict):
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    paused = bool(args.get('paused', True))
    with A.db() as con:
        con.execute('UPDATE offers SET paused=? WHERE id=?', (1 if paused else 0, o['id']))
    A.log.info("MCP: Angebot #%d %s", o['id'], "pausiert" if paused else "fortgesetzt")
    A._spawn(A.push_ha_sensors)
    return {'offer_id': o['id'], 'paused': paused}


# Ziel → Felder für offers_routes.update_offer, so wie die Oberfläche sie schickt.
_MOVE = {
    'angebote':     {'archived': False, 'history_only': False, 'foreign_list': ''},
    'preisverlauf': {'archived': False, 'history_only': True},
    'archiv':       {'archived': True, 'history_only': False},
    'fuer_andere':  {'archived': False, 'history_only': False},
}


def t_move_offer(args: dict):
    import offers_routes
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    target = str(args.get('target') or '')
    if target not in _MOVE:
        raise ToolError('target muss angebote, preisverlauf, archiv oder fuer_andere sein')
    data = dict(_MOVE[target])
    if target == 'fuer_andere':
        name = A.normalize_foreign_list(args.get('list_name')) or o.get('foreign_list') \
            or A.FOREIGN_LIST_DEFAULT
        data['foreign_list'] = name
    # Abgelaufene Reisen archiviert _auto_archive_expired sofort wieder; nur
    # Preisverlauf (bleibt intern archiviert, wird so angezeigt) und Archiv halten.
    if (o.get('return_date') or '9999') < date.today().isoformat() \
            and target in ('angebote', 'fuer_andere'):
        raise ToolError('Die Reise ist schon vorbei; abgelaufene Angebote gehen nur nach '
                        'preisverlauf oder archiv')
    if data['archived'] is False and not o.get('archived'):
        data.pop('archived')        # nicht archiviert: kein „Reaktivieren" (hebt Pause auf)
    payload, status = offers_routes.update_offer(o['id'], data)
    if status != 200:
        raise ToolError(f"Verschieben fehlgeschlagen: {payload.get('error')}")
    A.log.info("MCP: Angebot #%d → %s", o['id'], target)
    return _offer_summary(_find_offer(o['id']))


def t_set_tags(args: dict):
    import offers_routes
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    tags = args.get('tags')
    if not isinstance(tags, list) or any(not isinstance(t, str) or len(t) > 40 for t in tags):
        raise ToolError('tags muss eine Liste von Texten (je höchstens 40 Zeichen) sein')
    offers_routes.update_offer(o['id'], {'tags': tags})
    A.log.info("MCP: Tags für Angebot #%d gesetzt", o['id'])
    return {'offer_id': o['id'], 'tags': _find_offer(o['id'])['tags']}


def t_delete_offer(args: dict):
    import offers_routes
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    # Löschen ist endgültig: der Name muss mitkommen, damit eine verwechselte ID
    # nicht still das falsche Angebot samt Verlauf entfernt.
    norm = lambda v: ' '.join(str(v or '').split()).casefold()
    name = _offer_summary(o)['name']
    if norm(args.get('confirm_name')) not in {norm(name), norm(o.get('hotel'))} - {''}:
        raise ToolError(f'confirm_name passt nicht; Angebot #{o["id"]} heißt „{name}“')
    offers_routes.delete_offer(o['id'])
    A.log.info("MCP: Angebot #%d gelöscht (%s)", o['id'], name)
    return {'deleted': o['id'], 'name': name}


# ── Suche, Tracken, Zimmer ──────────────────────────────────────────────────
# Lage-Filter der Suchmaske (TUI-locationAttributes), als lesbare Namen.
_LOCATIONS = {'direkt_am_strand': 9, 'sandstrand': 11, 'strand_unter_500m': 10,
              'meerseite': 37, 'ruhig': 14, 'ausserhalb': 12}
_BOARDS = ['AI', 'FB', 'HB', 'BB', 'AO']
_BRANDS = ['RIU', 'ROBINSON', 'TUI MAGIC LIFE', 'TUI BLUE', 'TUI KIDS CLUB', 'TIME TO SMILE',
           'TUI SUNEO', 'Grupotel', 'Atlantica']
_HIT_KEYS = ('giata', 'name', 'stars', 'recommendation', 'reviews', 'location', 'region',
             'price', 'old_price', 'board', 'nights', 'date', 'coupon', 'tracked', 'offer_url')


def _status_error(payload: dict, status: int, what: str):
    if status == 200:
        return
    err, note = payload.get('error') or '', payload.get('note') or ''
    if err == 'cooldown':
        raise ToolError(f"Zu schnell hintereinander; in {payload.get('retry_after')} s erneut versuchen")
    raise ToolError(f"{what} fehlgeschlagen: {err or 'Fehler'}" + (f" ({note})" if note else ''))


def t_search_hotels(args: dict):
    import offers_routes
    sources = [k for k in ('destination_id', 'url', 'similar_to_offer_id') if args.get(k)]
    if len(sources) != 1:
        raise ToolError('Genau eins angeben: destination_id, url oder similar_to_offer_id')
    loc = args.get('location') or []
    if any(x not in _LOCATIONS for x in loc):
        raise ToolError('location erlaubt nur: ' + ', '.join(_LOCATIONS))
    data = {k: args[k] for k in ('boards', 'airlines', 'brands', 'min_stars', 'min_recommend',
                                 'max_price', 'direct', 'adults_only', 'transfer_included',
                                 'operator_tui', 'offset') if k in args}
    data['location'] = [_LOCATIONS[x] for x in loc]
    if args.get('destination_id'):
        if not (args.get('start') and args.get('end')):
            raise ToolError('Mit destination_id sind start und end (JJJJ-MM-TT) Pflicht')
        data.update(region=args['destination_id'], start=args['start'], end=args['end'],
                    duration='exact' if args.get('exact_nights') else (args.get('nights') or 7),
                    travellers=args.get('travellers') or 2, airports=args.get('airports') or [])
    elif args.get('url'):
        data['url'] = args['url']
    else:
        data['offer_id'] = args['similar_to_offer_id']
    payload, status = offers_routes.run_search(data, 'search:mcp')
    _status_error(payload, status, 'Suche')
    offset = int(args.get('offset') or 0)
    nxt = offset + payload['fetched']
    return {'total': payload['total'], 'matched': payload['matched'],
            'criteria': payload['criteria'],
            'next_offset': nxt if payload['fetched'] and nxt < (payload['total'] or 0) else None,
            'hotels': [{k: r.get(k) for k in _HIT_KEYS} for r in payload['results']]}


def t_track_offer(args: dict):
    import offers_routes
    tags = args.get('tags') or []
    if not isinstance(tags, list) or any(not isinstance(t, str) or len(t) > 40 for t in tags):
        raise ToolError('tags muss eine Liste von Texten (je höchstens 40 Zeichen) sein')
    payload, status = offers_routes.add_offer({
        'url': _text(args.get('offer_url'), 'offer_url', 2000),
        'label': _text(args.get('name'), 'name', 200, required=False),
        'history_only': bool(args.get('history_only')), 'tags': tags,
        'start': bool(args.get('start_check', True))})
    if status == 409:
        raise ToolError('Dieses Angebot wird bereits verfolgt')
    _status_error(payload, status, 'Anlegen')
    A.log.info("MCP: Angebot #%d angelegt", payload['id'])
    return {'offer_id': payload['id'], 'check_started': payload['started'],
            'hint': 'Zimmer wählen: get_rooms, dann set_room (startet die Prüfung).'
                    if not payload['started'] else
                    'Erste Prüfung läuft; Ergebnis in ~1 Minute mit get_offer abfragen.'}


def t_get_rooms(args: dict):
    import offers_routes
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    payload, status = offers_routes.get_rooms(o['id'])
    _status_error(payload, status, 'Zimmerabfrage')
    if not payload.get('ok'):
        raise ToolError(payload.get('note') or 'Keine Zimmer gefunden')
    return {'offer_id': o['id'], 'current_room': payload.get('current') or None,
            'rooms': [{k: r.get(k) for k in ('code', 'name', 'board', 'price')}
                      for r in payload.get('rooms') or []]}


def t_set_room(args: dict):
    import offers_routes
    o = _find_offer(args.get('offer_id'))
    if not o:
        raise ToolError('Angebot nicht gefunden')
    code = str(args.get('code') or '').strip()
    payload, status = offers_routes.set_room(o['id'], code, _text(args.get('name'), 'name', 200, required=False))
    if status == 409:
        raise ToolError('Dieses Zimmer wird bereits als eigenes Angebot verfolgt')
    _status_error(payload, status, 'Zimmerwahl')
    return {'offer_id': o['id'], 'room': code or 'günstigstes (automatisch)', 'check_started': True}


# ── Gespeicherte Suchen und Messreihen ──────────────────────────────────────
# Jede gespeicherte Suche mit Ziel ist zugleich eine Messreihe des Preisbarometers
# (Schlüssel = ihr Name, abgelaufene Zeiträume laufen als „Name · Saison JJJJ“ weiter).

def _searches() -> list:
    with A.db() as con:
        rows = con.execute('SELECT id, name, payload, watch FROM saved_searches '
                           'ORDER BY name COLLATE NOCASE').fetchall()
    out = []
    for r in rows:
        try:
            p = json.loads(r['payload']) or {}
        except (TypeError, ValueError):
            p = {}
        out.append((r, p))
    return out


def _find_search(sid):
    try:
        sid = int(sid)
    except (TypeError, ValueError):
        sid = None
    hit = next(((r, p) for r, p in _searches() if r['id'] == sid), None)
    if not hit:
        raise ToolError('Gespeicherte Suche nicht gefunden (IDs aus list_searches)')
    return hit


def t_list_searches(args: dict):
    import market_basket
    out = []
    for r, p in _searches():
        dest = p.get('dest') or {}
        try:
            series = market_basket._season(r['name'], p)[0] if dest.get('giata') else None
        except (TypeError, ValueError, AttributeError):
            series = None
        out.append({'id': r['id'], 'name': r['name'], 'destination': dest.get('label') or '',
                    'destination_id': dest.get('giata'), 'start': p.get('vom') or '',
                    'end': p.get('bis') or '', 'nights': p.get('dur'),
                    'exact_nights': bool(p.get('exact')), 'travellers': p.get('trav'),
                    'airport': p.get('airport') or '', 'boards': p.get('boards') or [],
                    'price_alert': bool(r['watch']), 'series': series})
    return {'count': len(out), 'searches': out}


def _iso_date(v, what: str) -> date:
    try:
        return date.fromisoformat(_text(v, what, 10))
    except ValueError:
        raise ToolError(f'{what}: Datum JJJJ-MM-TT erwartet') from None


def t_save_search(args: dict):
    import offers_routes
    import watch
    name = _text(args.get('name'), 'name', 80)
    giata = _number(args.get('destination_id'), 'destination_id', 1, 2**53, whole=True)
    if not offers_routes._dest_index:
        raise ToolError('Der Reiseziel-Index wird gerade aufgebaut; erst find_destination aufrufen')
    label = next((i.get('label') for i in offers_routes._dest_index
                  if str(i.get('giata')) == str(giata)), '')
    if not label:
        raise ToolError('Unbekannte destination_id, bitte mit find_destination nachschlagen')
    start, end = _iso_date(args.get('start'), 'start'), _iso_date(args.get('end'), 'end')
    if end <= start:
        raise ToolError('end muss nach start liegen')
    nights = _number(args.get('nights', 7), 'nights', 1, 30, whole=True)
    trav = _number(args.get('travellers', 2), 'travellers', 1, 9, whole=True)
    airport = _text(args.get('airport'), 'airport', 4, required=False).upper()
    for key, allowed in (('boards', _BOARDS), ('location', _LOCATIONS), ('brands', _BRANDS)):
        if any(x not in allowed for x in args.get(key) or []):
            raise ToolError(f'{key} erlaubt nur: ' + ', '.join(allowed))
    if any(r['name'] == name for r, _ in _searches()) and args.get('replace') is not True:
        raise ToolError(f'Eine Suche „{name}“ gibt es schon. Zum Überschreiben replace=true '
                        'setzen (ihre Messreihe läuft dann mit den neuen Filtern weiter)')
    payload = {
        'dest': {'giata': giata, 'label': label}, 'airport': airport,
        'vom': start.isoformat(), 'bis': end.isoformat(), 'dur': nights,
        'exact': bool(args.get('exact_nights')), 'trav': trav,
        'tui': args.get('operator_tui', True) is not False, 'direct': bool(args.get('direct')),
        'adults_only': bool(args.get('adults_only')),
        'transfer_included': bool(args.get('transfer_included')),
        'boards': list(args.get('boards') or []),
        'location': [_LOCATIONS[x] for x in args.get('location') or []],
        'brands': list(args.get('brands') or []), 'airlines': [],
        'stars': _number(args['min_stars'], 'min_stars', 0, 5) if 'min_stars' in args else '',
        'rec': _number(args['min_recommend'], 'min_recommend', 0, 100) if 'min_recommend' in args else '',
        'max_price': '', 'qual_off': False}
    sid = watch.save_search(name, payload)
    A.log.info("MCP: Suche „%s“ (#%d) gespeichert", name, sid)
    return {'search_id': sid, 'name': name, 'destination': label,
            'hint': 'Die Messreihe beginnt mit dem nächsten Barometer-Lauf (einmal täglich).'}


def t_rename_search(args: dict):
    import watch
    r, _ = _find_search(args.get('search_id'))
    new = _text(args.get('new_name'), 'new_name', 80)
    try:
        old, moved = watch.rename_search(r['id'], new)
    except ValueError as e:
        raise ToolError(str(e)) from None
    A.log.info("MCP: Suche #%d umbenannt: „%s“ → „%s“", r['id'], old, new)
    return {'search_id': r['id'], 'old_name': old, 'name': new, 'series_moved': moved}


def t_delete_search(args: dict):
    import market_basket
    import watch
    r, _ = _find_search(args.get('search_id'))
    norm = lambda v: ' '.join(str(v or '').split()).casefold()
    if norm(args.get('confirm_name')) != norm(r['name']):
        raise ToolError(f'confirm_name passt nicht; Suche #{r["id"]} heißt „{r["name"]}“')
    watch.delete_search(r['id'])
    deleted = []
    if args.get('delete_series'):
        with A.db() as con:
            keys = market_basket.series_keys(con, r['name'])
        deleted = [market_basket.delete_series(k)['region'] for k in keys]
    A.log.info("MCP: Suche #%d „%s“ gelöscht, %d Messreihen", r['id'], r['name'], len(deleted))
    return {'deleted': r['id'], 'name': r['name'], 'series_deleted': deleted}


def t_delete_series(args: dict):
    import market_basket
    key = _text(args.get('series'), 'series', 200)
    with A.db() as con:
        known = con.execute('SELECT 1 FROM basket_snapshots WHERE basket=? UNION '
                            'SELECT 1 FROM basket_moves WHERE basket=? UNION '
                            'SELECT 1 FROM basket_levels WHERE basket=?', (key,) * 3).fetchone()
    if not known:
        raise ToolError('Keine Messdaten unter diesem Namen; die genauen Namen stehen in '
                        'get_market_trend unter basket.by_region[].region')
    res = market_basket.delete_series(key, bool(args.get('purge_troughs')))
    A.log.info("MCP: Messreihe „%s“ gelöscht", key)
    return res


_ID = {'type': 'integer', 'description': 'ID des Angebots (aus list_offers)'}
_DEST_ID = {'type': 'integer', 'description': 'ID des Reiseziels (aus list_travel_guides)'}
_WRITE_DEST_ID = {'type': 'integer',
                  'description': 'ID des Reiseziels (aus list_travel_guides oder find_destination)'}
_REPLACE = {'type': 'boolean', 'default': False,
            'description': 'Vorhandenes überschreiben; die alte Fassung geht verloren'}
_MODEL = {'type': 'string', 'description': 'Name deines Modells, z. B. „Claude“; wird als Urheber angezeigt'}
_STR = {'type': 'string'}
_NUM = {'type': 'number'}
TOOLS = [
    {'name': 'list_offers', 'handler': t_list_offers, 'write': False,
     'description': 'Alle verfolgten TUI-Angebote mit aktuellem Preis, Wunschpreis, '
                    'Tiefst-/Höchstpreis, Trend und Status.',
     'inputSchema': {'type': 'object', 'properties': {
         'include_archived': {'type': 'boolean', 'description': 'Archivierte (vergangene) Angebote mitliefern', 'default': False}},
         'additionalProperties': False}},
    {'name': 'get_offer', 'handler': t_get_offer, 'write': False,
     'description': 'Details eines Angebots inklusive Flügen, Zimmer, Bewertung und Preisverlauf.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID,
         'history_points': {'type': 'integer', 'description': 'Max. Punkte im Preisverlauf (5-500)', 'default': 60}},
         'required': ['offer_id'], 'additionalProperties': False}},
    {'name': 'search_hotels', 'handler': t_search_hotels, 'write': False,
     'description': 'Live-Hotelsuche bei TUI mit den Filtern der Suchmaske. Genau eine Quelle: '
                    'destination_id (aus find_destination, dann start/end Pflicht), eine TUI-Such-URL '
                    'oder similar_to_offer_id (gleiche Region und Reisedaten wie ein verfolgtes '
                    'Angebot). Bis zu 50 Hotels je Seite; weitere mit offset=next_offset. '
                    'tracked=true heißt: wird schon verfolgt. Preise pro Person.',
     'inputSchema': {'type': 'object', 'properties': {
         'destination_id': {'type': 'integer', 'description': 'Region/Ziel aus find_destination'},
         'url': {'type': 'string', 'description': 'TUI-Such- oder Regions-URL'},
         'similar_to_offer_id': {'type': 'integer'},
         'start': {'type': 'string', 'description': 'Frühester Abflug, JJJJ-MM-TT'},
         'end': {'type': 'string', 'description': 'Späteste Rückkehr, JJJJ-MM-TT'},
         'nights': {'type': 'integer', 'default': 7},
         'exact_nights': {'type': 'boolean', 'description': 'Reisedauer = genau der Zeitraum start–end'},
         'travellers': {'type': 'integer', 'default': 2, 'description': 'Erwachsene'},
         'airports': {'type': 'array', 'items': {'type': 'string'}, 'description': 'z. B. ["STR"]'},
         'boards': {'type': 'array', 'items': {'type': 'string', 'enum': _BOARDS},
                    'description': 'AI=Alles inkl., FB=Vollpension, HB=Halbpension, BB=Frühstück, AO=ohne'},
         'min_stars': {'type': 'number'}, 'min_recommend': {'type': 'number', 'description': 'HolidayCheck-Weiterempfehlung in %'},
         'max_price': {'type': 'number', 'description': 'Höchstpreis pro Person'},
         'location': {'type': 'array', 'items': {'type': 'string', 'enum': list(_LOCATIONS)}},
         'brands': {'type': 'array', 'items': {'type': 'string', 'enum': _BRANDS}},
         'airlines': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Airline-Codes'},
         'direct': {'type': 'boolean', 'description': 'Nur Direktflüge'},
         'adults_only': {'type': 'boolean'}, 'transfer_included': {'type': 'boolean'},
         'operator_tui': {'type': 'boolean', 'default': True, 'description': 'Nur Veranstalter TUI'},
         'offset': {'type': 'integer', 'default': 0}},
         'additionalProperties': False}},
    {'name': 'get_rooms', 'handler': t_get_rooms, 'write': False,
     'description': 'Wählbare Zimmer eines verfolgten Angebots mit Preis pro Person, live bei TUI '
                    'abgefragt (kann warten, wenn gerade eine Preisprüfung läuft).',
     'inputSchema': {'type': 'object', 'properties': {'offer_id': _ID},
                     'required': ['offer_id'], 'additionalProperties': False}},
    {'name': 'list_trips', 'handler': t_list_trips, 'write': False,
     'description': 'Gebuchte Reisen aus „Meine Reisen“ (Ziel, Hotel, Zeitraum, Preis, Reisende, '
                    'Tage bis Abreise) mit Summen. Standard: nur laufende und kommende Reisen.',
     'inputSchema': {'type': 'object', 'properties': {
         'include_past': {'type': 'boolean', 'description': 'Auch vergangene Reisen', 'default': False},
         'limit': {'type': 'integer', 'default': 50}}, 'additionalProperties': False}},
    {'name': 'get_trip', 'handler': t_get_trip, 'write': False,
     'description': 'Daten einer gebuchten Reise: Flüge mit Zeiten, Hotel, Zimmer, Verpflegung, '
                    'Anzahl Reisende und Preise, Zahlungen/Fristen, Abgleich mit dem Flughafen-Flugplan, '
                    'offene Punkte der Packliste. Enthält keine Personendaten.',
     'inputSchema': {'type': 'object', 'properties': {
         'trip_id': {'type': 'integer', 'description': 'ID der Reise (aus list_trips)'}},
         'required': ['trip_id'], 'additionalProperties': False}},
    {'name': 'get_packing_list', 'handler': t_get_packing_list, 'write': False,
     'description': 'Packliste einer Reise mit IDs, Kategorie und Haken. Ohne trip_id die '
                    'nächste bevorstehende Reise (jede Reise hat ihre eigene Liste).',
     'inputSchema': {'type': 'object', 'properties': {
         'trip_id': {'type': 'integer', 'description': 'Optional, sonst die nächste Reise'},
         'only_open': {'type': 'boolean', 'description': 'Nur noch nicht abgehakte Einträge', 'default': False}},
         'additionalProperties': False}},
    {'name': 'next_trip', 'handler': t_next_trip, 'write': False,
     'description': 'Die nächste gebuchte Reise mit Abflugzeitpunkt.',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'get_status', 'handler': t_get_status, 'write': False,
     'description': 'Zustand von TUIWatch: Version, Anzahl Angebote, letzte Preisprüfung, laufende Aufgaben.',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'get_problems', 'handler': t_get_problems, 'write': False,
     'description': 'Offene Störungen: Angebot nicht mehr verfügbar, Abruf schlägt wiederholt fehl, '
                    'Messreihe oder Suchabo gestört — mit Schwere, Anzahl Fehlversuche und Zeitraum.',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'get_api_status', 'handler': t_get_api_status, 'write': False,
     'description': 'Letzter Selbsttest der TUI-Schnittstellen: erreichbar ja/nein, welche Einzelprüfung '
                    'scheitert, wann geprüft. Erklärt z. B., warum keine neuen Preise kommen.',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'search_flights', 'handler': t_search_flights, 'write': False,
     'description': 'Abflüge zu einem Ziel laut Flugplan der eingeschalteten Heimatflughäfen '
                    '(Stuttgart, Frankfurt, München, Karlsruhe) mit Wochentagen, Zeiten, Airline.',
     'inputSchema': {'type': 'object', 'properties': {
         'destination': {'type': 'string', 'description': 'Ziel: Stadt, Land oder IATA-Code, z. B. Heraklion oder HER'},
         'date_from': {'type': 'string', 'description': 'Optional, JJJJ-MM-TT'},
         'date_till': {'type': 'string', 'description': 'Optional, JJJJ-MM-TT'}},
         'required': ['destination'], 'additionalProperties': False}},
    {'name': 'list_flight_destinations', 'handler': t_list_flight_destinations, 'write': False,
     'description': 'Alle Ziele, die ab den eingeschalteten Heimatflughäfen angeflogen werden.',
     'inputSchema': {'type': 'object', 'properties': {
         'filter': {'type': 'string', 'description': 'Optional: Teil von Name/Land oder IATA-Code'}},
         'additionalProperties': False}},
    {'name': 'get_notifications', 'handler': t_get_notifications, 'write': False,
     'description': 'Zuletzt gesendete Benachrichtigungen: Preisänderungen, Wunschpreis erreicht, '
                    'günstigerer Termin, Flugzeiten geändert usw., neueste zuerst.',
     'inputSchema': {'type': 'object', 'properties': {
         'limit': {'type': 'integer', 'default': 30}}, 'additionalProperties': False}},
    {'name': 'get_price_calendar', 'handler': t_get_price_calendar, 'write': False,
     'description': 'Preiskalender eines Angebots: Preis pro Person je Abreisetag rund um den '
                    'gebuchten Termin, günstigster und teuerster Tag.',
     'inputSchema': {'type': 'object', 'properties': {'offer_id': _ID},
                     'required': ['offer_id'], 'additionalProperties': False}},
    {'name': 'get_market_trend', 'handler': t_get_market_trend, 'write': False,
     'description': 'Markttrend (14 Tage) und Preisindex, global und je Region, dazu Preisbarometer '
                    'mit Buchungsampel (jetzt buchen oder warten).',
     'inputSchema': {'type': 'object', 'properties': {
         'region': {'type': 'string', 'description': 'Optional: nur Regionen, die das enthalten'}},
         'additionalProperties': False}},
    {'name': 'get_promo_codes', 'handler': t_get_promo_codes, 'write': False,
     'description': 'Aktuelle TUI-Aktionscodes (Gutscheine) mit Wert und Bedingungen.',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'list_travel_guides', 'handler': t_list_travel_guides, 'write': False,
     'description': 'Reiseziele mit gespeichertem Reiseführer und/oder gespeicherter Klimatabelle, '
                    'jeweils mit Erstellungsdatum (null = nicht vorhanden).',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'get_travel_guide', 'handler': t_get_travel_guide, 'write': False,
     'description': 'Vollständiger gespeicherter Reiseführer eines Ziels: zusammenfassung und sections '
                    'mit titel, einleitung und punkte (label, text). volatil = kann sich kurzfristig '
                    'ändern. Texte enthalten teils Markdown-Links auf Quellen; Marker wie [7] ohne '
                    'Link beim Übernehmen weglassen. KI-generiert.',
     'inputSchema': {'type': 'object', 'properties': {'destination_id': _DEST_ID},
                     'required': ['destination_id'], 'additionalProperties': False}},
    {'name': 'get_climate_table', 'handler': t_get_climate_table, 'write': False,
     'description': 'Gespeicherte Klimatabelle eines Ziels: je Monat (1-12) Tag-, Nacht- und '
                    'Wassertemperatur in °C (wasser 0 = kein Badeziel), Sonnenstunden pro Tag, '
                    'Regentage, Hinweis; dazu beste_monate und zusammenfassung. Langjährige '
                    'Mittelwerte, KI-generiert.',
     'inputSchema': {'type': 'object', 'properties': {'destination_id': _DEST_ID},
                     'required': ['destination_id'], 'additionalProperties': False}},
    {'name': 'find_destination', 'handler': t_find_destination, 'write': False,
     'description': 'Reiseziele (Länder, Regionen, Inseln) nach Namen suchen und ihre destination_id '
                    'erhalten. path = übergeordnete Regionen.',
     'inputSchema': {'type': 'object', 'properties': {'query': _STR},
                     'required': ['query'], 'additionalProperties': False}},
    {'name': 'save_travel_guide', 'handler': t_save_travel_guide, 'write': True,
     'description': 'Einen von dir geschriebenen Reiseführer (deutsch) vollständig speichern, sofort '
                    'gültig. Aktuelle Angaben vorher recherchieren. Aufbau wie get_travel_guide; '
                    'übliche Abschnitte: Allgemeine Informationen, Einreise, Klima, Gesundheit, Geld, '
                    'Mobilität, Internet & Kommunikation, Informationsfreiheit & digitaler Alltag, '
                    'Sicherheit, LGBTQ-Reisende, Kultur & Etikette, Don\'t Dos, Insider-Tipps, '
                    'Praktische Informationen, Nützliche Wörter (20, label = Landessprache). Zum '
                    'Überarbeiten erst get_travel_guide lesen, dann alles mit replace=true senden; '
                    'einzelne Korrekturen mit edit_travel_guide.',
     'inputSchema': {'type': 'object', 'properties': {
         'destination_id': _WRITE_DEST_ID,
         'sections': {'type': 'array', 'minItems': 5, 'maxItems': 30, 'items': {
             'type': 'object', 'properties': {
                 'titel': _STR, 'einleitung': _STR,
                 'punkte': {'type': 'array', 'minItems': 1, 'maxItems': 60, 'items': {
                     'type': 'object', 'properties': {
                         'label': {'type': 'string', 'description': 'Bezeichnung, darf leer sein'},
                         'text': _STR,
                         'volatil': {'type': 'boolean', 'default': False,
                                     'description': 'Kann sich kurzfristig ändern (Einreise, Kurs, Preise)'}},
                     'required': ['text']}}},
             'required': ['titel', 'punkte']}},
         'zusammenfassung': {'type': 'array', 'minItems': 1, 'maxItems': 15, 'items': _STR},
         'replace': _REPLACE, 'model': _MODEL},
         'required': ['destination_id', 'sections', 'zusammenfassung'], 'additionalProperties': False}},
    {'name': 'edit_travel_guide', 'handler': t_edit_travel_guide, 'write': True,
     'description': 'Eine Textstelle in einem gespeicherten Reiseführer ersetzen, sofort gültig; alles '
                    'andere bleibt. Für Korrekturen statt save_travel_guide. old_text wörtlich aus '
                    'get_travel_guide übernehmen, innerhalb eines einzelnen Textes und so lang, dass es '
                    'im ganzen Reiseführer nur einmal vorkommt.',
     'inputSchema': {'type': 'object', 'properties': {
         'destination_id': _DEST_ID, 'old_text': _STR, 'new_text': _STR},
         'required': ['destination_id', 'old_text', 'new_text'], 'additionalProperties': False}},
    {'name': 'save_climate_table', 'handler': t_save_climate_table, 'write': True,
     'description': 'Eine von dir zusammengestellte Klimatabelle speichern, sofort gültig: alle zwölf '
                    'Monate, langjährige Mittelwerte aus recherchierten Quellen, keine Vorhersage. '
                    'Temperaturen in °C, wasser 0 = kein Badeziel, sonnenstunden pro Tag, regentage '
                    'im Monat, hinweis höchstens acht Wörter oder leer.',
     'inputSchema': {'type': 'object', 'properties': {
         'destination_id': _WRITE_DEST_ID,
         'months': {'type': 'array', 'minItems': 12, 'maxItems': 12, 'items': {
             'type': 'object', 'properties': {
                 'monat': {'type': 'integer', 'minimum': 1, 'maximum': 12},
                 'temp_tag': _NUM, 'temp_nacht': _NUM, 'wasser': _NUM, 'sonnenstunden': _NUM,
                 'regentage': {'type': 'integer'}, 'hinweis': _STR},
             'required': ['monat', 'temp_tag', 'temp_nacht', 'wasser', 'sonnenstunden', 'regentage']}},
         'beste_monate': {'type': 'array', 'minItems': 1, 'maxItems': 12, 'items': {'type': 'integer'}},
         'zusammenfassung': {'type': 'string', 'description': 'Zwei bis drei Sätze'},
         'replace': _REPLACE, 'model': _MODEL},
         'required': ['destination_id', 'months', 'beste_monate', 'zusammenfassung'],
         'additionalProperties': False}},
    {'name': 'save_region_comparison', 'handler': t_save_region_comparison, 'write': True,
     'description': 'Einen von dir geschriebenen Vergleich von 2 bis 5 Reisezielen für einen Reisemonat '
                    'im KI-Verlauf speichern (immer als neuer Eintrag). text ist Markdown auf Deutsch '
                    'mit Vergleichstabelle und Fazit; übliche Kriterien: Wetter im Monat, Sicherheit, '
                    'Preisniveau, beste Reisezeit, Strand/Natur, Eignung für Familien und Nachtleben.',
     'inputSchema': {'type': 'object', 'properties': {
         'destinations': {'type': 'array', 'minItems': 2, 'maxItems': 5, 'items': _STR},
         'month': {'type': 'integer', 'minimum': 1, 'maximum': 12},
         'text': _STR, 'model': _MODEL},
         'required': ['destinations', 'month', 'text'], 'additionalProperties': False}},
    {'name': 'check_offer', 'handler': t_check_offer, 'write': True,
     'description': 'Preis eines Angebots jetzt neu abfragen (läuft im Hintergrund).',
     'inputSchema': {'type': 'object', 'properties': {'offer_id': _ID},
                     'required': ['offer_id'], 'additionalProperties': False}},
    {'name': 'set_target_price', 'handler': t_set_target_price, 'write': True,
     'description': 'Wunschpreis (pro Person, Euro) setzen; null entfernt ihn. Bei Erreichen meldet TUIWatch sich.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID, 'price': {'type': ['number', 'null']}},
         'required': ['offer_id', 'price'], 'additionalProperties': False}},
    {'name': 'check_packing_items', 'handler': t_check_packing_items, 'write': True,
     'description': 'Einträge der Packliste abhaken (oder mit checked=false wieder öffnen). '
                    'Per ID aus get_packing_list oder per Bezeichnung (genau, sonst Teilwort). '
                    'Ohne trip_id gilt die nächste Reise. Mehrdeutige Bezeichnungen werden '
                    'nicht geändert, sondern mit Kandidaten zurückgemeldet.',
     'inputSchema': {'type': 'object', 'properties': {
         'item_ids': {'type': 'array', 'items': {'type': 'integer'}},
         'labels': {'type': 'array', 'items': {'type': 'string'},
                    'description': 'z. B. ["Sonnencreme", "Reisepass"]'},
         'checked': {'type': 'boolean', 'default': True},
         'trip_id': {'type': 'integer', 'description': 'Optional, sonst die nächste Reise'}},
         'additionalProperties': False}},
    {'name': 'pause_offer', 'handler': t_pause_offer, 'write': True,
     'description': 'Angebot pausieren (keine Preisprüfungen mehr) oder mit paused=false fortsetzen.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID, 'paused': {'type': 'boolean', 'default': True}},
         'required': ['offer_id'], 'additionalProperties': False}},
    {'name': 'move_offer', 'handler': t_move_offer, 'write': True,
     'description': 'Angebot in eine Liste der Oberfläche verschieben: angebote (normal verfolgt, '
                    'mit Benachrichtigungen), preisverlauf (nur Messreihe, 1× am Tag, keine '
                    'Benachrichtigungen), archiv (gebuchte/erledigte Reisen, keine Preisprüfung) '
                    'oder fuer_andere (Liste für andere Personen, Benachrichtigungen aus; '
                    'list_name wählt oder legt die Liste an). Die aktuelle Liste steht in '
                    'list_offers unter list/foreign_list. Abgelaufene Reisen nur nach '
                    'preisverlauf oder archiv.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID,
         'target': {'type': 'string', 'enum': list(_MOVE)},
         'list_name': {'type': 'string', 'description': 'Nur bei fuer_andere: Name der Liste, '
                       'z. B. „Eltern“; ohne Angabe die bisherige bzw. „Für andere“'}},
         'required': ['offer_id', 'target'], 'additionalProperties': False}},
    {'name': 'set_tags', 'handler': t_set_tags, 'write': True,
     'description': 'Tags eines Angebots setzen. Ersetzt die bisherigen Tags komplett: zum '
                    'Ergänzen die vorhandenen (aus list_offers) mitschicken, [] entfernt alle.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID,
         'tags': {'type': 'array', 'items': {'type': 'string'}, 'description': 'z. B. ["Strand", "Familie"]'}},
         'required': ['offer_id', 'tags'], 'additionalProperties': False}},
    {'name': 'track_offer', 'handler': t_track_offer, 'write': True,
     'description': 'Treffer aus search_hotels als Angebot verfolgen (offer_url des Treffers). '
                    'history_only=true legt es direkt in den Preisverlauf. Soll ein bestimmtes '
                    'Zimmer verfolgt werden: start_check=false, dann get_rooms und set_room.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_url': {'type': 'string', 'description': 'offer_url aus search_hotels'},
         'name': {'type': 'string', 'description': 'Eigener Name; leer = Hotelname'},
         'history_only': {'type': 'boolean', 'default': False},
         'tags': {'type': 'array', 'items': {'type': 'string'},
                  'description': 'Üblich: die region des Treffers, z. B. ["Gran Canaria"]'},
         'start_check': {'type': 'boolean', 'default': True}},
         'required': ['offer_url'], 'additionalProperties': False}},
    {'name': 'set_room', 'handler': t_set_room, 'write': True,
     'description': 'Zimmer eines Angebots festlegen (code aus get_rooms); leerer code = '
                    'immer das günstigste Zimmer. Startet die Preisprüfung.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID, 'code': {'type': 'string'},
         'name': {'type': 'string', 'description': 'Zimmername aus get_rooms (für den Verlauf)'}},
         'required': ['offer_id', 'code'], 'additionalProperties': False}},
    {'name': 'delete_offer', 'handler': t_delete_offer, 'write': True,
     'description': 'Angebot endgültig löschen, samt Preisverlauf und Preiskalender (nicht '
                    'rückgängig zu machen). Nur auf ausdrücklichen Wunsch des Nutzers. '
                    'confirm_name muss der Name (oder Hotelname) aus list_offers sein.',
     'inputSchema': {'type': 'object', 'properties': {
         'offer_id': _ID, 'confirm_name': {'type': 'string'}},
         'required': ['offer_id', 'confirm_name'], 'additionalProperties': False}},
    {'name': 'list_searches', 'handler': t_list_searches, 'write': False,
     'description': 'Gespeicherte Suchen mit Ziel, Zeitraum und Filtern. Jede ist zugleich eine '
                    'Messreihe des Preisbarometers; series ist ihr aktueller Name dort (nach Ablauf '
                    'des Zeitraums automatisch „Name · Saison JJJJ“ im Folgejahr).',
     'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False}},
    {'name': 'save_search', 'handler': t_save_search, 'write': True,
     'description': 'Suche speichern und damit eine Messreihe anlegen (läuft täglich, jedes Jahr '
                    'weiter). Für eine Messreihe einen Zeitraum von etwa einem Monat wählen, kein '
                    'festes Datum. destination_id aus find_destination.',
     'inputSchema': {'type': 'object', 'properties': {
         'name': {'type': 'string', 'description': 'Name, z. B. „Mallorca Mai“'},
         'destination_id': {'type': 'integer', 'description': 'Region/Ziel aus find_destination'},
         'start': {'type': 'string', 'description': 'Frühester Abflug, JJJJ-MM-TT'},
         'end': {'type': 'string', 'description': 'Späteste Rückkehr, JJJJ-MM-TT'},
         'nights': {'type': 'integer', 'default': 7},
         'exact_nights': {'type': 'boolean', 'description': 'Reisedauer = genau der Zeitraum start–end'},
         'travellers': {'type': 'integer', 'default': 2, 'description': 'Erwachsene'},
         'airport': {'type': 'string', 'description': 'Ein Abflughafen, z. B. STR; leer = alle'},
         'boards': {'type': 'array', 'items': {'type': 'string', 'enum': _BOARDS}},
         'min_stars': {'type': 'number'}, 'min_recommend': {'type': 'number'},
         'location': {'type': 'array', 'items': {'type': 'string', 'enum': list(_LOCATIONS)}},
         'brands': {'type': 'array', 'items': {'type': 'string', 'enum': _BRANDS}},
         'direct': {'type': 'boolean'}, 'adults_only': {'type': 'boolean'},
         'transfer_included': {'type': 'boolean'},
         'operator_tui': {'type': 'boolean', 'default': True},
         'replace': _REPLACE},
         'required': ['name', 'destination_id', 'start', 'end'], 'additionalProperties': False}},
    {'name': 'rename_search', 'handler': t_rename_search, 'write': True,
     'description': 'Gespeicherte Suche umbenennen; ihre Messreihe samt Folgesaisons zieht mit.',
     'inputSchema': {'type': 'object', 'properties': {
         'search_id': {'type': 'integer', 'description': 'ID aus list_searches'},
         'new_name': {'type': 'string'}},
         'required': ['search_id', 'new_name'], 'additionalProperties': False}},
    {'name': 'delete_search', 'handler': t_delete_search, 'write': True,
     'description': 'Gespeicherte Suche löschen; die Messreihe misst danach nicht mehr. Ihre Daten '
                    'bleiben als abgeschlossener Verlauf stehen, außer delete_series=true. Nur auf '
                    'ausdrücklichen Wunsch; confirm_name = Name aus list_searches.',
     'inputSchema': {'type': 'object', 'properties': {
         'search_id': {'type': 'integer', 'description': 'ID aus list_searches'},
         'confirm_name': {'type': 'string'},
         'delete_series': {'type': 'boolean', 'default': False,
                           'description': 'Messdaten aller Saisons mitlöschen'}},
         'required': ['search_id', 'confirm_name'], 'additionalProperties': False}},
    {'name': 'delete_series', 'handler': t_delete_series, 'write': True,
     'description': 'Messdaten einer Messreihe löschen (Name aus get_market_trend, '
                    'basket.by_region[].region). Reihen aus Angeboten laufen im Folgejahr nur '
                    'weiter, solange es Daten zum Monat gibt: alle Jahre dieses Monats löschen '
                    'beendet die Fortsetzung. Ein noch verfolgtes Angebot oder eine gespeicherte '
                    'Suche misst weiter, dafür delete_offer bzw. delete_search. Der Tiefpunkt '
                    'bleibt im Archiv, außer purge_troughs=true. Nur auf ausdrücklichen Wunsch.',
     'inputSchema': {'type': 'object', 'properties': {
         'series': {'type': 'string'},
         'purge_troughs': {'type': 'boolean', 'default': False}},
         'required': ['series'], 'additionalProperties': False}},
]


def _actions_allowed() -> bool:
    return bool(A.load_config().get('mcp_allow_actions', False))


def _visible_tools() -> list:
    allow = _actions_allowed()
    return [t for t in TOOLS if allow or not t['write']]


# ── JSON-RPC ──────────────────────────────────────────────────────────────────

def _err(mid, code: int, message: str) -> dict:
    return {'jsonrpc': '2.0', 'id': mid, 'error': {'code': code, 'message': message}}


def _ok(mid, result: dict) -> dict:
    return {'jsonrpc': '2.0', 'id': mid, 'result': result}


def _short(v, n: int = 80):
    """Argument fürs MCP-Protokoll kürzen: lange Texte (Reiseführer, URLs) abschneiden."""
    if isinstance(v, str):
        return v if len(v) <= n else v[:n] + '…'
    if isinstance(v, list):
        return [_short(x, n) for x in v[:10]] + (['…'] if len(v) > 10 else [])
    if isinstance(v, dict):
        return {str(k)[:40]: _short(x, n) for k, x in list(v.items())[:20]}
    return v


def _log_call(tool: dict, args: dict, ok: bool, note: str = '') -> None:
    """Werkzeugaufruf in mcp_log festhalten (Reiter „MCP"); Fehler hier stören den Aufruf nie."""
    try:
        with A.db() as con:
            con.execute('INSERT INTO mcp_log (ts, tool, write, args, ok, note) VALUES (?,?,?,?,?,?)',
                        (int(time.time()), tool['name'], 1 if tool['write'] else 0,
                         json.dumps(_short(args), ensure_ascii=False, default=str)[:1000],
                         1 if ok else 0, note[:300]))
            con.execute('DELETE FROM mcp_log WHERE id NOT IN '
                        '(SELECT id FROM mcp_log ORDER BY id DESC LIMIT 500)')
    except Exception as e:                       # noqa: BLE001
        A.log.warning("mcp_log nicht beschreibbar: %s", type(e).__name__)


def _handle(msg) -> dict | None:
    """Eine JSON-RPC-Nachricht. None = Benachrichtigung, keine Antwort."""
    if not isinstance(msg, dict) or msg.get('jsonrpc') != '2.0' or 'method' not in msg:
        return _err(msg.get('id') if isinstance(msg, dict) else None, -32600, 'Invalid Request')
    mid = msg.get('id')
    method = msg.get('method')
    params = msg.get('params') or {}
    if mid is None:                               # Benachrichtigung (initialized, cancelled …)
        return None
    if not isinstance(params, dict):
        return _err(mid, -32602, 'Invalid params')
    if method == 'initialize':
        asked = params.get('protocolVersion')
        client = params.get('clientInfo') if isinstance(params.get('clientInfo'), dict) else {}
        A.log.info("MCP: Verbindung von %s (%s)", A.log_safe(A.get_client_ip(request)),
                   A.log_safe(client.get('name') or '?', 60))
        return _ok(mid, {
            'protocolVersion': asked if asked in PROTOCOL_VERSIONS else PROTOCOL_VERSIONS[0],
            'capabilities': {'tools': {'listChanged': False}},
            'serverInfo': {'name': 'tuiwatch', 'title': 'TUIWatch', 'version': A.APP_VERSION},
            'instructions': INSTRUCTIONS})
    if method == 'ping':
        return _ok(mid, {})
    if method == 'tools/list':
        return _ok(mid, {'tools': [
            {'name': t['name'], 'description': t['description'],
             'inputSchema': t['inputSchema'],
             'annotations': {'readOnlyHint': not t['write']}}
            for t in _visible_tools()]})
    if method == 'tools/call':
        name = params.get('name')
        args = params.get('arguments') or {}
        tool = next((t for t in _visible_tools() if t['name'] == name), None)
        if tool is None or not isinstance(args, dict):
            return _err(mid, -32602, 'Unknown tool or invalid arguments')
        # Nur Zahlen/Wahrheitswerte als Argumente ins Log, kein Freitext
        shown = ', '.join(f'{k}={v}' for k, v in args.items()
                          if isinstance(k, str) and k.isidentifier()
                          and (v is None or isinstance(v, (bool, int, float))))
        A.log.info("MCP: %s(%s) von %s", tool['name'], shown, A.log_safe(A.get_client_ip(request)))
        try:
            data = tool['handler'](args)
        except ToolError as e:
            # Feste Texte aus diesem Modul, keine fremden Ausnahmen
            _log_call(tool, args, False, e.args[0])
            return _ok(mid, {'content': [{'type': 'text', 'text': e.args[0]}], 'isError': True})
        except Exception as e:                   # noqa: BLE001
            A.log.warning("MCP-Werkzeug %s fehlgeschlagen: %s", name, type(e).__name__)
            _log_call(tool, args, False, 'Interner Fehler')
            return _ok(mid, {'content': [{'type': 'text', 'text': 'Interner Fehler'}],
                             'isError': True})
        _log_call(tool, args, True)
        return _ok(mid, {'content': [{'type': 'text',
                                      'text': json.dumps(data, ensure_ascii=False, default=str)}],
                         'structuredContent': data})
    return _err(mid, -32601, 'Method not found')


# ── HTTP ──────────────────────────────────────────────────────────────────────

def _auth_error():
    cfg = A.load_config()
    if not cfg.get('enable_mcp', False):
        return Response('Not Found', 404)
    token = str(cfg.get('mcp_token') or '').strip()
    if len(token) < MIN_TOKEN_LEN:
        return jsonify({'error': 'mcp_token_missing'}), 503
    origin = request.headers.get('Origin')
    if origin and urlparse(origin).netloc != request.host:
        return jsonify({'error': 'forbidden_origin'}), 403
    ip = A.get_client_ip(request)
    auth = request.headers.get('Authorization') or ''
    given = auth[7:].strip() if auth.lower().startswith('bearer ') else \
        (request.headers.get('X-API-Key') or '').strip()
    # Gültiges Token zuerst und unabhängig von einer IP-Sperre annehmen: die Sperre
    # soll Raten bremsen, und ein zufälliges 64-Zeichen-Token ist nicht zu raten.
    # Andersherum sperrte jeder mit derselben Absender-IP (z. B. ein anderer
    # Container im selben Docker-Netz) den echten Client gleich mit aus.
    if given and secrets.compare_digest(given, token):
        return None
    if A.is_rate_limited(ip):
        A.log.warning("MCP: Anfrage von gesperrter IP %s abgewiesen (zu viele falsche Tokens)",
                      A.log_safe(ip))
        return jsonify({'error': 'rate_limited'}), 429
    if given:
        # Nur ein FALSCHES Token zählt als Fehlversuch. Ganz ohne Token ist es
        # eher ein Erreichbarkeits- oder Health-Check als ein Rateversuch.
        A.record_failed_attempt(ip)
        A.log.warning("MCP: Anfrage mit falschem Token abgelehnt (IP %s)", A.log_safe(ip))
    else:
        A.log.info("MCP: Anfrage ohne Token abgelehnt (IP %s)", A.log_safe(ip))
    resp = jsonify({'error': 'unauthorized'})
    resp.status_code = 401
    resp.headers['WWW-Authenticate'] = 'Bearer'
    return resp


@bp.route('/api/mcp/status', methods=['GET'])
def api_mcp_status():
    """Für den Einstellungsdialog: an/aus und ob ein Token gesetzt ist (nie das Token)."""
    if (err := A._require_api()):
        return err
    cfg = A.load_config()
    return jsonify({'enabled': bool(cfg.get('enable_mcp', False)),
                    'token_set': len(str(cfg.get('mcp_token') or '')) >= MIN_TOKEN_LEN,
                    'actions': bool(cfg.get('mcp_allow_actions', False))})


@bp.route('/api/mcp/log', methods=['GET'])
def api_mcp_log():
    """Reiter „MCP" in Meldungen & Fehler: letzte Werkzeugaufrufe, neueste zuerst."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        rows = con.execute('SELECT ts, tool, write, args, ok, note FROM mcp_log '
                           'ORDER BY id DESC LIMIT 200').fetchall()
    return jsonify({'items': [dict(r) for r in rows]})


@bp.route('/api/mcp/token', methods=['POST'])
def api_mcp_token():
    """Neues Token erzeugen, sofort (verschlüsselt) speichern und genau diese eine
    Mal zurückgeben. Ein vorhandenes Token wird damit ungültig. Schaltet den
    MCP-Server gleich mit ein — wer ein Token erzeugt, will ihn nutzen."""
    if (err := A._require_api()):
        return err
    if not A.settings_store.crypto_ready():
        return jsonify({'error': 'crypto_unavailable'}), 400
    token = secrets.token_hex(32)
    try:
        A.settings_store.save({'mcp_token': token, 'enable_mcp': True})
    except OSError:
        return jsonify({'error': 'write_failed'}), 500
    A._settings_changed()
    A.log.info("MCP: neues Token erzeugt, das bisherige ist ungültig")
    return jsonify({'token': token})


@bp.route('/mcp', methods=['POST', 'GET', 'DELETE'])
def mcp_endpoint():
    if (err := _auth_error()):
        return err
    if request.method != 'POST':
        # Kein serverseitiger SSE-Stream, keine Sitzungen (zustandsloser Server)
        return Response(status=405, headers={'Allow': 'POST'})
    if (request.content_length or 0) > MAX_BODY:
        return jsonify(_err(None, -32600, 'Request too large')), 413
    try:
        body = json.loads(request.get_data(cache=False, as_text=True) or 'null')
    except ValueError:
        return jsonify(_err(None, -32700, 'Parse error')), 400
    if isinstance(body, list):                    # Batch (Protokoll 2025-03-26)
        replies = [r for r in (_handle(m) for m in body[:50]) if r is not None]
        return (jsonify(replies), 200) if replies else Response(status=202)
    reply = _handle(body)
    return (jsonify(reply), 200) if reply is not None else Response(status=202)
