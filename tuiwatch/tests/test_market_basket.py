"""Tests für den Markttrend aus dem täglichen Preisbarometer (`market_basket`).

Kein Netz: `fetch_search_params` wird gemonkeypatcht. Der Fokus liegt auf den
Stellen, an denen die Rechnung falsch werden KANN — Matched Pairs statt
Durchschnittsvergleich, Median statt Mittelwert, Board-/Nächte-Wechsel als
Nicht-Signal, und die Verkettung erst auf Tagesebene.
"""
import importlib
import json
import time
from datetime import date, timedelta

import pytest

from legacy_backup import legacy_zip   # noqa: E402

pytest.importorskip("flask")


@pytest.fixture
def m(tmp_path, monkeypatch):
    monkeypatch.setenv("TUIWATCH_DATA", str(tmp_path))
    monkeypatch.setenv("TUIWATCH_BASE", str(tmp_path))
    try:
        mod = importlib.import_module("app")
    except Exception as exc:
        pytest.skip(f"app nicht importierbar: {exc}")
    importlib.reload(mod)
    mod.DB_PATH = str(tmp_path / "tuiwatch.db")
    mod.init_db()
    return mod


@pytest.fixture
def mb(m):
    return importlib.import_module("market_basket")


def _day(offset: int) -> str:
    return (date.today() + timedelta(days=offset)).isoformat()


def _snap(m, region, day, hotels):
    """hotels: [(giata, preis, board, naechte)] — Snapshot direkt in die DB legen."""
    with m.db() as con:
        con.executemany(
            "INSERT INTO basket_snapshots (ts, day, basket, region_giata, giata, price, "
            "board, nights, dep_date) VALUES (?,?,?,?,?,?,?,?,?)",
            [(int(time.time()), day, region, 1, str(g), p, b, n, "2027-01-01")
             for g, p, b, n in hotels])


def _move(m, mb, region, day):
    with m.db() as con:
        return mb._compute_move(con, region, day)


# ── Tagesbewegung: Matched Pairs, Median, Board-/Nächte-Guard ──────────────────

def test_move_caps_outliers(m, mb):
    # 12 Hotels, elf mit +2 %, eines mit einem absurden Ausreißer (+400 %).
    old = [(i, 1000.0, "AI", 7) for i in range(12)]
    new = [(i, 1020.0, "AI", 7) for i in range(11)] + [(11, 5000.0, "AI", 7)]
    _snap(m, "Kanaren", _day(-1), old)
    _snap(m, "Kanaren", _day(0), new)
    mv = _move(m, mb, "Kanaren", _day(0))
    assert mv is not None
    assert mv["n_matched"] == 12
    # Der Ausreißer zählt höchstens 15 % — ungekappt läge der Mittelwert bei ~35 %.
    assert mv["pct"] == pytest.approx((11 * 2 + 15) / 12, abs=0.01)


def test_index_follows_market_when_few_hotels_change(m, mb):
    """Täglich wird ein anderes Fünftel der Hotels 5 % teurer: nach zehn Tagen jedes
    zweimal, also +10,25 %. Der Median der Hotels war dabei jeden Tag 0."""
    prices = {i: 1000.0 for i in range(20)}
    _snap(m, "Kanaren", _day(-10), [(i, p, "AI", 7) for i, p in prices.items()])
    for k in range(10):
        for i in range(k % 5, 20, 5):
            prices[i] *= 1.05
        _snap(m, "Kanaren", _day(-9 + k), [(i, p, "AI", 7) for i, p in prices.items()])
        _move(m, mb, "Kanaren", _day(-9 + k))
    with m.db() as con:
        assert mb.basket_index(con, basket="Kanaren")["pct"] == pytest.approx(10.3, abs=0.3)


def test_existing_days_are_recomputed_once(m, mb):
    """Update von 0.124.0: Tage mit vorhandenen Snapshots bekommen den neuen Wert, ältere
    behalten ihren Median; die Tiefpunkte ziehen mit."""
    _snap(m, "K", _day(-1), [(i, 1000.0, "AI", 7) for i in range(10)])
    _snap(m, "K", _day(0), [(i, 900.0 if i < 4 else 1000.0, "AI", 7) for i in range(10)])
    with m.db() as con:
        for d, p, med in ((_day(-1), _day(-2), 1.0), (_day(0), _day(-1), 0.0)):
            con.execute("INSERT INTO basket_moves (ts, day, basket, prev_day, pct_median, "
                        "n_matched, n_total) VALUES (1,?,'K',?,?,10,10)", (d, p, med))
        con.execute("DELETE FROM meta WHERE key='basket_mean_backfill'")
        mb.init_basket_db(con)
        rows = [tuple(r) for r in con.execute(
            "SELECT pct_median, pct FROM basket_moves ORDER BY day")]
        assert rows == [(1.0, None), (0.0, pytest.approx(-4.0))]
        assert con.execute("SELECT trough_day FROM basket_troughs").fetchone()[0] == _day(0)


def test_move_ignores_hotels_missing_in_one_snapshot(m, mb):
    """Neu hinzugekommene und verschwundene Hotels dürfen nicht als Preisbewegung
    zählen — sonst misst der Trend die Zusammensetzung der Messreihe."""
    _snap(m, "Kanaren", _day(-1),
          [(i, 1000.0, "AI", 7) for i in range(12)] + [(90, 300.0, "AI", 7)])
    _snap(m, "Kanaren", _day(0),
          [(i, 1000.0, "AI", 7) for i in range(12)] + [(91, 4000.0, "AI", 7)])
    mv = _move(m, mb, "Kanaren", _day(0))
    assert mv["n_matched"] == 12          # 90 und 91 fliegen raus
    assert mv["n_total"] == 13            # im Snapshot stehen sie trotzdem
    assert mv["pct"] == pytest.approx(0.0, abs=0.01)


def test_move_skips_board_and_nights_changes(m, mb):
    """Wechselt die Verpflegung oder die Dauer, ist der Preissprung ein anderer
    Angebotstyp und kein Marktsignal."""
    _snap(m, "Kanaren", _day(-1), [(i, 1000.0, "HP", 7) for i in range(12)])
    _snap(m, "Kanaren", _day(0),
          [(i, 1000.0, "HP", 7) for i in range(10)]
          + [(10, 1400.0, "AI", 7), (11, 1400.0, "HP", 10)])
    mv = _move(m, mb, "Kanaren", _day(0))
    assert mv["n_matched"] == 10
    assert mv["pct"] == pytest.approx(0.0, abs=0.01)


def test_move_needs_minimum_matched_hotels(m, mb):
    _snap(m, "Kanaren", _day(-1), [(i, 1000.0, "AI", 7) for i in range(4)])
    _snap(m, "Kanaren", _day(0), [(i, 1100.0, "AI", 7) for i in range(4)])
    assert _move(m, mb, "Kanaren", _day(0)) is None    # unter dem harten Boden von 5


def test_min_matched_scales_with_basket_size(m, mb):
    """Eine feste Schwelle von 10 war für stark gefilterte Suchen zu streng: bei 12
    Treffern hätte ein Verpflegungswechsel bei zweien den Tag dauerhaft
    durchfallen lassen. Große Messreihen bleiben streng."""
    assert mb._min_matched(400) == mb.BASKET_MIN_MATCHED      # gedeckelt
    assert mb._min_matched(20) == mb.BASKET_MIN_MATCHED       # 60 % = 12, gedeckelt
    assert mb._min_matched(14) == 8                           # 60 %
    assert mb._min_matched(12) == 7                           # 60 %
    assert mb._min_matched(4) == mb.BASKET_MIN_MATCHED_FLOOR  # harter Boden


def test_small_basket_still_yields_a_move(m, mb):
    """Preisbarometer mit 12 Hotels (enge Filter): zwei fallen durch den Board-Wechsel
    raus, die restlichen zehn müssen trotzdem einen Tageswert ergeben."""
    _snap(m, "Lanzarote 2027", _day(-1), [(i, 1000.0, "AI", 7) for i in range(1, 13)])
    _snap(m, "Lanzarote 2027", _day(0),
          [(i, 980.0, "AI", 7) for i in range(1, 11)]
          + [(11, 1500.0, "HP", 7), (12, 1500.0, "AI", 10)])
    mv = _move(m, mb, "Lanzarote 2027", _day(0))
    assert mv is not None and mv["n_matched"] == 10
    assert mv["pct"] == pytest.approx(-2.0, abs=0.01)


def test_min_matched_follows_the_smaller_snapshot(m, mb):
    """Schrumpft die Messreihe (Saisonende), darf die Schwelle nicht am größeren
    Vortag hängen bleiben."""
    _snap(m, "Klein", _day(-1), [(i, 1000.0, "AI", 7) for i in range(1, 41)])
    _snap(m, "Klein", _day(0), [(i, 950.0, "AI", 7) for i in range(1, 9)])
    mv = _move(m, mb, "Klein", _day(0))
    assert mv is not None and mv["n_matched"] == 8


def test_move_skipped_after_long_gap(m, mb):
    """War das Add-on eine Weile aus, ist der Sprung über die Lücke keine
    Tagesbewegung — die Kette beginnt neu."""
    _snap(m, "Kanaren", _day(-30), [(i, 1000.0, "AI", 7) for i in range(12)])
    _snap(m, "Kanaren", _day(0), [(i, 1200.0, "AI", 7) for i in range(12)])
    assert _move(m, mb, "Kanaren", _day(0)) is None


def test_first_snapshot_has_no_move(m, mb):
    _snap(m, "Kanaren", _day(0), [(i, 1000.0, "AI", 7) for i in range(12)])
    assert _move(m, mb, "Kanaren", _day(0)) is None


# ── Trend und Index über mehrere Tage ──────────────────────────────────────────

def _write_moves(m, region, values, *, start=-3):
    with m.db() as con:
        for k, pct in enumerate(values):
            con.execute(
                "INSERT INTO basket_moves (ts, day, basket, prev_day, gap_days, "
                "pct_median, n_matched, n_total) VALUES (?,?,?,?,?,?,?,?)",
                (int(time.time()), _day(start + k), region, _day(start + k - 1), 1,
                 pct, 50, 60))


def test_trend_chains_daily_values(m, mb):
    _write_moves(m, "Kanaren", [-1.0, -1.0, -1.0])
    with m.db() as con:
        t = mb.basket_trend(con, basket="Kanaren")
    assert t["dir"] == "down"
    # Verkettung, nicht Summe: 0.99^3 - 1 = -2.97 %
    assert t["pct"] == pytest.approx(-3.0, abs=0.1)
    assert t["days"] == 3
    assert t["hotels"] == 50


def test_trend_needs_two_days(m, mb):
    _write_moves(m, "Kanaren", [-5.0])
    with m.db() as con:
        assert mb.basket_trend(con, basket="Kanaren") is None


def test_global_weights_regions_by_hotel_count(m, mb):
    """Zwei Regionen am selben Tag: die mit mehr verglichenen Hotels soll den
    Gesamtwert stärker prägen."""
    with m.db() as con:
        for region, pct, n in (("Gross", 2.0, 180), ("Klein", -2.0, 20)):
            for k in range(2):
                con.execute(
                    "INSERT INTO basket_moves (ts, day, basket, prev_day, gap_days, "
                    "pct_median, n_matched, n_total) VALUES (?,?,?,?,?,?,?,?)",
                    (int(time.time()), _day(-1 + k), region, _day(-2 + k), 1, pct, n, n))
        t = mb.basket_trend(con)
    # gewichteter Tageswert: (2*180 + (-2)*20) / 200 = +1.6 % je Tag
    assert t["dir"] == "up"
    assert t["pct"] == pytest.approx(3.2, abs=0.1)


def test_index_covers_full_history(m, mb):
    _write_moves(m, "Kanaren", [1.0] * 5, start=-40)
    with m.db() as con:
        assert mb.basket_trend(con, basket="Kanaren") is None   # außerhalb 14 Tage
        i = mb.basket_index(con, basket="Kanaren")
    assert i["index"] == pytest.approx(105.1, abs=0.1)


# ── Kompletter Lauf ────────────────────────────────────────────────────────────

def _target(key="Mai auf Teneriffa", giata=135, vom="2027-05-01", bis="2027-05-31"):
    """Messreihen-Ziel, wie `_basket_targets` es liefert."""
    return {"key": key, "giata": giata, "source": "search", "period": "Mai 2027",
            "payload": {"dest": {"giata": giata, "label": "Teneriffa"},
                        "vom": vom, "bis": bis, "dur": 7}}


def _fake_search(m, monkeypatch, per_page, calls=None, total=None):
    """`fetch_search_params` durch eine seitenweise Antwort ersetzen — die Messreihe
    ruft sie über `watch._search_from_fav_payload` auf, also greift der Patch auch
    für den Payload-Pfad."""
    def _f(*, region, offset=0, **kw):
        if calls is not None:
            calls.append(dict(kw, region=region, offset=offset))
        rows = per_page.get(offset, [])
        return {"ok": True, "results": rows,
                "total": total if total is not None else len(rows)}
    monkeypatch.setattr(m, "fetch_search_params", _f)


def _pages(n, size=50, start_giata=1):
    """n Hotels in Seiten à `size` aufteilen, wie die Such-API sie liefert."""
    rows = [{"giata": start_giata + i, "price": 900.0 + i, "board": "AI", "nights": 7,
             "date": "2027-01-01"} for i in range(n)]
    return {k * size: rows[k * size:(k + 1) * size] for k in range((n + size - 1) // size)}


def test_fetch_pages_whole_result_beyond_four_pages(m, mb, monkeypatch):
    """Die Such-API sortiert nach Preis aufsteigend — ein fester Seiten-Deckel
    erfasste stets nur die günstigsten N Hotels, deren Randbelegung täglich
    wechselt. Große Ergebnisse (Teneriffa 259, Algarve 287) müssen daher komplett
    abgeholt werden."""
    calls = []
    _fake_search(m, monkeypatch, _pages(259), calls, total=259)
    rows = mb._fetch_basket(_target()["payload"])
    assert len(rows) == 259
    assert [c["offset"] for c in calls] == [0, 50, 100, 150, 200, 250]


def test_fetch_stops_at_reported_total(m, mb, monkeypatch):
    """Volle letzte Seite: ohne die `total`-Prüfung liefe eine überflüssige
    Anfrage hinterher."""
    calls = []
    _fake_search(m, monkeypatch, _pages(100), calls, total=100)
    assert len(mb._fetch_basket(_target()["payload"])) == 100
    assert [c["offset"] for c in calls] == [0, 50]


def test_fetch_uses_the_searches_own_dates(m, mb, monkeypatch):
    """Die Messreihe reicht die Termine der gespeicherten Suche unverändert an die
    Such-API durch — kein aus einer Vorlaufzeit berechnetes Datum."""
    calls = []
    _fake_search(m, monkeypatch, {0: []}, calls, total=0)
    mb._fetch_basket(_target(vom="2027-05-01", bis="2027-05-31")["payload"])
    assert calls[0]["start"] == "2027-05-01"
    assert calls[0]["end"] == "2027-05-31"
    assert calls[0]["region"] == 135


def test_run_basket_stores_snapshot_and_pages(m, mb, monkeypatch):
    page0 = [{"giata": i, "price": 900 + i, "board": "AI", "nights": 7,
              "date": "2027-01-01"} for i in range(1, 51)]
    page1 = [{"giata": 100 + i, "price": 1500 + i, "board": "AI", "nights": 7,
              "date": "2027-01-01"} for i in range(10)]
    _fake_search(m, monkeypatch, {0: page0, 50: page1}, total=60)
    res = mb.run_basket(_target())
    assert res["hotels"] == 60
    assert res["move"] is None          # erster Tag, kein Vorgänger
    with m.db() as con:
        n = con.execute("SELECT COUNT(*) c FROM basket_snapshots").fetchone()["c"]
    assert n == 60


def test_run_basket_second_day_yields_move(m, mb, monkeypatch):
    _snap(m, "Mai auf Teneriffa", _day(-1), [(i, 1000.0, "AI", 7) for i in range(1, 13)])
    rows = [{"giata": i, "price": 950.0, "board": "AI", "nights": 7,
             "date": "2027-05-04"} for i in range(1, 13)]
    _fake_search(m, monkeypatch, {0: rows})
    res = mb.run_basket(_target())
    assert res["move"]["pct"] == pytest.approx(-5.0, abs=0.01)


def test_rerun_same_day_replaces_snapshot(m, mb, monkeypatch):
    rows = [{"giata": i, "price": 1000.0, "board": "AI", "nights": 7,
             "date": "2027-05-04"} for i in range(1, 13)]
    _fake_search(m, monkeypatch, {0: rows})
    mb.run_basket(_target())
    mb.run_basket(_target())
    with m.db() as con:
        n = con.execute("SELECT COUNT(*) c FROM basket_snapshots").fetchone()["c"]
    assert n == 12          # nicht 24


# ── Messreihen kommen aus den gespeicherten Suchen, mit deren echten Terminen ───

def _save_search(m, name, giata, label, vom="2027-05-01", bis="2027-05-31", dur=7):
    with m.db() as con:
        con.execute("INSERT INTO saved_searches (name, payload, ts) VALUES (?,?,?)",
                    (name, json.dumps({"dest": {"giata": giata, "label": label},
                                       "vom": vom, "bis": bis, "dur": dur}),
                     int(time.time())))


def test_target_keeps_real_travel_dates(m, mb):
    """Kern der Sache: die Messreihe sucht mit dem Termin der gespeicherten Suche,
    nicht mit einer konstanten Vorlaufzeit. Wer im Mai Urlaub plant, dem hilft ein
    täglich weiterwanderndes Datum nicht."""
    _save_search(m, "Mai auf Teneriffa", 135, "Teneriffa", vom="2027-05-01", bis="2027-05-31")
    targets = mb._basket_targets()
    assert len(targets) == 1
    t = targets[0]
    assert t["key"] == "Mai auf Teneriffa"
    assert t["payload"]["vom"] == "2027-05-01" and t["payload"]["bis"] == "2027-05-31"
    assert t["period"] == "01.05.2027 – 31.05.2027"
    assert t["source"] == "search"


def test_two_searches_same_region_are_two_baskets(m, mb):
    """Gleiche Region, verschiedene Termine = verschiedene Märkte."""
    _save_search(m, "Teneriffa Mai", 135, "Teneriffa", vom="2027-05-01", bis="2027-05-31")
    _save_search(m, "Teneriffa Oktober", 135, "Teneriffa", vom="2027-10-01", bis="2027-10-31")
    assert [t["key"] for t in mb._basket_targets()] == ["Teneriffa Mai", "Teneriffa Oktober"]


def test_expired_search_continues_under_its_own_key(m, mb):
    """Nach Ablauf läuft die Folgesaison weiter — hinter den aktuellen Suchen und
    unter eigenem Schlüssel, damit die Reisejahre getrennt bleiben."""
    _save_search(m, "Vorbei", 135, "Teneriffa", vom="2020-05-01", bis="2020-05-31")
    _save_search(m, "Aktuell", 128, "Gran Canaria", vom="2027-05-01", bis="2027-05-31")
    keys = [t["key"] for t in mb._basket_targets()]
    assert keys[0] == "Aktuell" and keys[1].startswith("Vorbei · Saison ")
    assert len(keys) == 2


def _add_offer(m, giata, region, return_date, nights=7):
    with m.db() as con:
        con.execute("INSERT INTO offers (url, hotel, region, return_date, created) "
                    "VALUES (?,?,?,?,?)",
                    (f"https://x.invalid/angebote/Hotel/{giata}/?duration={nights}", "H",
                     region, return_date, int(time.time())))


def test_offer_target_uses_offer_departure_month(m, mb, monkeypatch):
    """Ohne gespeicherte Suche kommt der Termin aus dem Angebot selbst (Abreise =
    Rückreise minus Dauer), gesucht wird der ganze Abreisemonat."""
    monkeypatch.setattr(m, "region_giata_from_breadcrumb", lambda g: 135)
    _add_offer(m, 2781, "Teneriffa", "2027-05-15", nights=7)
    targets = mb._basket_targets()
    assert len(targets) == 1
    t = targets[0]
    assert t["key"] == "Teneriffa (Mai 2027, 7 Nächte)"
    assert t["payload"]["vom"] == "2027-05-01"
    # Ende = Monatsletzter + Dauer, weil `endDate` die späteste Rückreise meint
    assert t["payload"]["bis"] == "2027-06-07"
    assert t["period"] == "Abreise 01.05. – 31.05.2027"
    assert t["source"] == "offer"


def test_offers_in_same_month_share_one_basket(m, mb, monkeypatch):
    """Fünf Gran-Canaria-Angebote mit Abreise am 3., 7. und 31. Mai sowie 7. und
    14. Juni ergaben früher fünf Messreihen à ~220 Hotels und je fünf Seiten —
    25 Abrufe täglich für praktisch denselben Markt. Jetzt einer je Monat."""
    monkeypatch.setattr(m, "region_giata_from_breadcrumb", lambda g: 128)
    for giata, ret in ((1, "2027-05-14"), (2, "2027-05-18"), (3, "2027-06-11"),
                       (4, "2027-06-18"), (5, "2027-06-25")):
        _add_offer(m, giata, "Gran Canaria", ret, nights=11)
    keys = [t["key"] for t in mb._basket_targets()]
    assert keys == ["Gran Canaria (Mai 2027, 7 Nächte)",
                    "Gran Canaria (Juni 2027, 7 Nächte)"]


def test_offer_series_always_measure_one_week(m, mb, monkeypatch):
    """4, 7 und 14 Nächte im selben Monat ergeben EINE Reihe mit 7 Nächten. Der
    Abreisemonat richtet sich weiter nach der echten Dauer des Angebots."""
    monkeypatch.setattr(m, "region_giata_from_breadcrumb", lambda g: 128)
    _add_offer(m, 1, "Gran Canaria", "2027-05-14", nights=4)
    _add_offer(m, 2, "Gran Canaria", "2027-05-18", nights=7)
    _add_offer(m, 3, "Gran Canaria", "2027-06-10", nights=14)     # Abreise 27.05.
    targets = mb._basket_targets()
    assert [t["key"] for t in targets] == ["Gran Canaria (Mai 2027, 7 Nächte)"]
    assert targets[0]["payload"]["dur"] == 7
    with m.db() as con:
        for o in con.execute("SELECT url, region, return_date FROM offers").fetchall():
            assert mb.basket_key_for_offer(con, *o) == targets[0]["key"]


def test_old_single_date_offer_keys_are_cleaned_up(m, mb):
    """Die Einzeltermin-Schlüssel der Vorversion haben kein Ziel mehr — ohne
    Aufräumen stünden sie bis zum Ablauf der Aufbewahrung als „sammelt noch" in
    der UI."""
    _snap(m, "Gran Canaria (Abreise 07.05.2027)", _day(0), [(1, 900.0, "AI", 7)])
    _snap(m, "Gran Canaria (Mai 2027, 11 Nächte)", _day(0), [(1, 900.0, "AI", 7)])
    with m.db() as con:
        con.execute("DELETE FROM meta WHERE key='basket_offer_keys_bundled'")
        mb.init_basket_db(con)
        keys = [r["basket"] for r in con.execute(
            "SELECT DISTINCT basket FROM basket_snapshots").fetchall()]
    assert keys == ["Gran Canaria (Mai 2027, 11 Nächte)"]


def test_current_month_window_does_not_start_in_the_past(m, mb, monkeypatch):
    """Läuft der Abreisemonat schon, beginnt das Suchfenster heute — ein Zeitraum
    in der Vergangenheit liefert nichts."""
    monkeypatch.setattr(m, "region_giata_from_breadcrumb", lambda g: 128)
    today = date.today()
    # Abreise heute: jeder spätere Tag läge am Monatsende schon im Folgemonat.
    ret = (today + timedelta(days=1)).isoformat()
    _add_offer(m, 1, "Gran Canaria", ret, nights=1)
    targets = mb._basket_targets()
    assert targets[0]["payload"]["vom"] == today.isoformat()


def test_max_regions_is_configurable_and_warns(m, mb, monkeypatch, caplog):
    """Über dem Deckel abgeschnittene Messreihen müssen im Log stehen — sonst landet
    eine neu angelegte Suche nie im Preisbarometer, ohne dass es jemand merkt."""
    for k in range(5):
        _save_search(m, f"S{k}", 100 + k, f"Region {k}")
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_max_regions": 3})
    with caplog.at_level("WARNING"):
        targets = mb._basket_targets()
    assert [t["key"] for t in targets] == ["S0", "S1", "S2"]
    assert "S3" in caplog.text and "S4" in caplog.text


def test_max_regions_default_and_clamp(m, mb, monkeypatch):
    monkeypatch.setattr(m, "load_config", lambda: {})
    assert mb._max_regions() == mb.BASKET_MAX_REGIONS_DEFAULT
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_max_regions": 999})
    assert mb._max_regions() == 100
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_max_regions": 0})
    assert mb._max_regions() == 1
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_max_regions": "viele"})
    assert mb._max_regions() == mb.BASKET_MAX_REGIONS_DEFAULT


def test_disabled_option_skips_run(m, mb, monkeypatch):
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_enabled": False})
    called = []
    monkeypatch.setattr(mb, "run_baskets", lambda **kw: called.append(1))
    mb.maybe_run_baskets()
    assert not called


def test_lead_days_is_clamped(m, mb, monkeypatch):
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_lead_days": 5000})
    assert mb._lead_days() == 365
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_lead_days": "quatsch"})
    assert mb._lead_days() == mb.BASKET_LEAD_DAYS_DEFAULT


def test_prune_keeps_moves(m, mb):
    _snap(m, "Kanaren", _day(-mb.BASKET_RETENTION_DAYS - 5),
          [(i, 1000.0, "AI", 7) for i in range(3)])
    _write_moves(m, "Kanaren", [1.0, 1.0])
    with m.db() as con:
        mb._prune(con)
        snaps = con.execute("SELECT COUNT(*) c FROM basket_snapshots").fetchone()["c"]
        moves = con.execute("SELECT COUNT(*) c FROM basket_moves").fetchone()["c"]
    assert snaps == 0 and moves == 2


# ── API ────────────────────────────────────────────────────────────────────────

def _client(m, monkeypatch):
    monkeypatch.setattr(m, "_auth_ok", lambda req: True)
    m.app.config["TESTING"] = True
    return m.app.test_client()


def test_market_trend_endpoint_includes_basket(m, mb, monkeypatch):
    _write_moves(m, "Kanaren", [-1.0, -1.0])
    c = _client(m, monkeypatch)
    d = c.get("/api/market-trend").get_json()
    assert d["basket"]["global"]["trend"]["dir"] == "down"
    assert [r["region"] for r in d["basket"]["by_region"]] == ["Kanaren"]


def test_wochenueberblick_prefers_basket(m, mb):
    """Der Digest nimmt die Messreihe, sobald der genug Tage hat — der schmalere
    Angebots-Trend ist nur Rückfallebene."""
    digest = importlib.import_module("digest")
    _write_moves(m, "Kanaren", [-1.0, -1.0])
    with m.db() as con:
        sec = digest._market_section(con)
    assert sec["src"] == "basket"
    assert sec["global"]["dir"] == "down"
    assert sec["regions"][0][0] == "Kanaren"
    assert digest._market_line(sec["global"]).startswith("▼ gefallen")


def test_wochenueberblick_falls_back_to_offers(m, mb):
    digest = importlib.import_module("digest")
    now = int(time.time())
    with m.db() as con:
        for k in range(8):
            con.execute("INSERT INTO price_moves (ts, region, country, months_out, "
                        "pct_change) VALUES (?,?,?,?,?)",
                        (now - k * 3600, "Kanaren", "Spanien", 3, 1.0))
        sec = digest._market_section(con)
    assert sec["src"] == "offers"
    assert sec["global"]["dir"] == "up"


def test_backup_roundtrip_keeps_basket_moves(m, mb, monkeypatch):
    """Der Index seit Aufzeichnungsbeginn hängt allein an `basket_moves` — die
    Zeilen müssen ein Backup/Restore überleben, sonst beginnt er nach einem Umzug
    wieder bei 100."""
    import io
    import json
    import zipfile
    _write_moves(m, "Kanaren", [-1.0, -1.0])
    c = _client(m, monkeypatch)
    blob = legacy_zip(m)
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        data = json.loads(z.read("data.json"))
    assert len(data["basket_moves"]) == 2
    with m.db() as con:
        con.execute("DELETE FROM basket_moves")
    r = c.post("/api/restore", data={"file": (io.BytesIO(blob), "backup.zip")},
               content_type="multipart/form-data").get_json()
    assert r["market_basket"] == 2
    with m.db() as con:
        assert mb.basket_trend(con, basket="Kanaren")["dir"] == "down"


def test_progress_counts_only_pending_baskets(m, mb, monkeypatch):
    """Der Fortschritt muss die tatsächlich anstehende Arbeit zeigen. Schon heute
    erledigte Messreihen werden vorab aussortiert — sonst bliebe der Balken bei
    „1 von 3" stehen, weil zwei übersprungen wurden."""
    for k in range(3):
        _save_search(m, f"S{k}", 100 + k, f"Region {k}")
    _snap(m, "S0", _day(0), [(1, 1000.0, "AI", 7)])   # S0 heute schon gelaufen
    _snap(m, "S1", _day(0), [(1, 1000.0, "AI", 7)])
    rows = [{"giata": i, "price": 1000.0, "board": "AI", "nights": 7,
             "date": "2027-05-04"} for i in range(1, 13)]
    _fake_search(m, monkeypatch, {0: rows})
    mb.run_baskets()
    assert mb._progress["total"] == 1          # nur S2 stand noch aus
    assert mb._progress["done"] == 1
    assert mb._progress["hotels"] == 12
    assert mb._progress["current"] == ""       # am Ende zurückgesetzt


def test_progress_endpoint_is_cheap(m, mb, monkeypatch):
    """Die UI pollt diesen Endpunkt sekündlich — er darf die Messreihen NICHT neu
    ermitteln (das kann Breadcrumb-Abrufe auslösen)."""
    monkeypatch.setattr(mb, "_basket_targets", lambda: pytest.fail(
        "/progress darf _basket_targets nicht aufrufen"))
    c = _client(m, monkeypatch)
    d = c.get("/api/market-basket/progress").get_json()
    assert d["running"] is False and "progress" in d


def test_basket_region_delete(m, mb, monkeypatch):
    _snap(m, "Kanaren", _day(0), [(i, 1000.0, "AI", 7) for i in range(3)])
    _write_moves(m, "Kanaren", [1.0, 1.0])
    c = _client(m, monkeypatch)
    d = c.delete("/api/market-basket/region", json={"region": "Kanaren"}).get_json()
    assert d["snapshots"] == 3 and d["moves"] == 2
