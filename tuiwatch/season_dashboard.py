"""Saison-Dashboard: welcher Reisemonat ist günstig, welcher teuer — je Hotel und über
alle beobachteten Hotels, plus Jahresvergleich der Barometer-Messreihen.

Es holt nichts Neues: die Preise liegen längst in `calendar_cache` (buchbare Termine)
und `calendar_history` (abgereiste Termine, auch von archivierten Angeboten). Dieses
Modul rechnet sie nur auf Reisemonate zusammen.
"""
from collections import defaultdict
from datetime import date

from flask import Blueprint, jsonify

import app as A
import market_basket

bp = Blueprint('season_dashboard', __name__)

MIN_DATES = 3       # Reisetage, ab denen ein Monat als günstigster/teuerster zählen darf
MIN_MONTHS = 6      # so viele Kalendermonate braucht ein Hotel für den Gesamtvergleich


def _month_prices(con) -> dict:
    """{Angebot: {Reisemonat: {Reisetag: Preis}}} — für abgereiste Tage der zuletzt
    beobachtete Preis, für künftige der aktuelle Stand. Künftige Tage kommen bewusst
    nicht aus der Historie: dort stehen auch Termine, die längst ausgebucht sind."""
    today = date.today().isoformat()
    out: dict = defaultdict(lambda: defaultdict(dict))
    for r in con.execute(
            'SELECT offer_id, travel_date, price, MAX(id) FROM calendar_history '
            'WHERE travel_date<? GROUP BY offer_id, travel_date', (today,)).fetchall():
        out[r['offer_id']][r['travel_date'][:7]][r['travel_date']] = r['price']
    for r in con.execute('SELECT offer_id, data FROM calendar_cache').fetchall():
        for d in A._json_loads_safe(r['data'], {}).get('days') or []:
            if d.get('price') is not None and (d.get('date') or '') >= today:
                out[r['offer_id']][d['date'][:7]][d['date']] = d['price']
    return out


def _extremes(months: list, key: str) -> tuple:
    """(günstigster, teuerster) Eintrag unter den belastbaren Monaten. Bei weniger als
    zwei Monaten gibt es nichts zu vergleichen."""
    ok = [m for m in months if m['dates'] >= MIN_DATES]
    if len(ok) < 2:
        return None, None
    return min(ok, key=lambda m: m[key]), max(ok, key=lambda m: m[key])


def _profile(months: list) -> list:
    """Jahresprofil eines Hotels: je Kalendermonat (1–12) der Durchschnittspreis über
    alle beobachteten Reisejahre und dessen Abstand zum Jahresmittel in Prozent. Das
    Jahresmittel ist das Mittel der Monate, nicht der Tage — sonst zöge ein Monat mit
    vielen Abflügen es zu sich."""
    by_cal: dict = defaultdict(list)
    for m in months:
        if m['dates'] >= MIN_DATES:
            by_cal[int(m['month'][5:])].append(m)
    if not by_cal:
        return []
    avg = {c: sum(m['avg'] for m in ms) / len(ms) for c, ms in by_cal.items()}
    mean = sum(avg.values()) / len(avg)
    return [{'cal': c, 'avg': round(avg[c]), 'years': len(by_cal[c]),
             'pct': round((avg[c] / mean - 1) * 100, 1)} for c in sorted(avg)]


def _overall(hotels: list) -> dict:
    """Jahresprofil über alle Hotels. Gemittelt werden Prozentabstände, keine Euro:
    sonst entschiede das teuerste Hotel. Mehrere Angebote desselben Hotels zählen
    zusammen einmal. Ein Monat kommt nur in die Wertung, wenn mindestens die Hälfte der
    Hotels ihn abdeckt — sonst gewänne der Monat, den nur ein Ausreißer anbietet."""
    by_hotel: dict = defaultdict(lambda: defaultdict(list))
    for h in hotels:
        if len(h['profile']) >= MIN_MONTHS:
            for p in h['profile']:
                by_hotel[h['giata'] or f"#{h['id']}"][p['cal']].append(p['pct'])
    by_cal: dict = defaultdict(list)
    for months in by_hotel.values():
        for cal, vals in months.items():
            by_cal[cal].append(sum(vals) / len(vals))
    prof = [{'cal': c, 'pct': round(sum(v) / len(v), 1), 'hotels': len(v)}
            for c, v in sorted(by_cal.items())]
    ok = [p for p in prof if p['hotels'] * 2 >= len(by_hotel)]
    usable = len(ok) >= 2
    return {'profile': prof, 'hotels': len(by_hotel),
            'cheapest': min(ok, key=lambda p: p['pct']) if usable else None,
            'priciest': max(ok, key=lambda p: p['pct']) if usable else None}


def _region(region: str) -> str:
    """Wie `seaRegion` im Frontend: „Malediven: Nord Male Atoll“ zählt zu „Malediven“."""
    return (region or '').split(':')[0].strip() or 'Ohne Region'


def dashboard_payload() -> dict:
    this_month = date.today().isoformat()[:7]
    with A.db() as con:
        prices = _month_prices(con)
        offers = con.execute(
            "SELECT id, url, COALESCE(label,'') label, COALESCE(hotel,'') hotel, "
            "COALESCE(region,'') region, COALESCE(room,'') room, "
            'COALESCE(archived,0) archived FROM offers').fetchall()
        series = market_basket.seasons_payload(con)
    hotels = []
    for o in offers:
        if not prices.get(o['id']):
            continue
        months = []
        for ym, days in sorted(prices[o['id']].items()):
            vals = list(days.values())
            months.append({'month': ym, 'avg': round(sum(vals) / len(vals)),
                           'min': min(vals), 'max': max(vals), 'dates': len(vals),
                           'past': ym < this_month})
        cheap, dear = _extremes([m for m in months if not m['past']], 'avg')
        hotels.append({
            'id': o['id'], 'name': o['label'] or o['hotel'] or f"Angebot #{o['id']}",
            'giata': A._giata_from_url(o['url']), 'region': o['region'], 'room': o['room'],
            'nights': A.duration_from_url(o['url']), 'archived': bool(o['archived']),
            'months': months, 'profile': _profile(months),
            'cheapest': cheap['month'] if cheap else None,
            'priciest': dear['month'] if dear else None})
    hotels.sort(key=lambda h: (h['archived'], h['name'].lower()))
    regions = defaultdict(list)
    for h in hotels:
        regions[_region(h['region'])].append(h)
    return {'hotels': hotels, 'overall': _overall(hotels),
            'overall_by_region': {r: _overall(hs) for r, hs in regions.items()},
            'series': series,
            'min_dates': MIN_DATES, 'min_months': MIN_MONTHS}


def offer_index(con, offer_id: int) -> list:
    """Preisentwicklung eines Hotels über die Beobachtungszeit: Index (Start = 100) aus
    den Monatsbewegungen, je Tag nach Preissumme gewichtet — also die Bewegung des
    ganzen Kalenders, nicht eines einzelnen Reisemonats."""
    level, out = 100.0, []
    for r in con.execute(
            'SELECT day, SUM(pct*sum_prev)/SUM(sum_prev) pct FROM calendar_month_moves '
            'WHERE offer_id=? AND sum_prev>0 GROUP BY day ORDER BY day', (offer_id,)).fetchall():
        level *= 1 + r['pct'] / 100
        out.append({'day': r['day'], 'index': round(level, 2)})
    return out


@bp.route('/api/season-dashboard')
def api_season_dashboard():
    if (err := A._require_api()):
        return err
    return jsonify(dashboard_payload())


@bp.route('/api/season-dashboard/<int:offer_id>/index')
def api_season_dashboard_index(offer_id: int):
    if (err := A._require_api()):
        return err
    with A.db() as con:
        return jsonify({'points': offer_index(con, offer_id)})
