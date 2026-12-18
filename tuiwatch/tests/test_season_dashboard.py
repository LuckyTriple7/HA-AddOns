"""Saison-Dashboard, Folgesaison der Messreihen und der gemittelte Markttrend."""
import importlib
import io
import json
import time
import zipfile
from datetime import date, timedelta

import pytest

from legacy_backup import legacy_zip   # noqa: E402

pytest.importorskip("flask")

ING = {"X-Ingress-Path": "/test"}
URL = "https://www.tui.com/pauschalreisen/suchen/angebote/Hotel/{}/offer/?duration=7&n={}"


@pytest.fixture
def m(tmp_path, monkeypatch):
    monkeypatch.setenv("TUIWATCH_DATA", str(tmp_path))
    monkeypatch.setenv("TUIWATCH_BASE", str(tmp_path))
    mod = importlib.import_module("app")
    importlib.reload(mod)
    mod.DB_PATH = str(tmp_path / "tuiwatch.db")
    mod.init_db()
    return mod


@pytest.fixture
def mb(m):
    return importlib.import_module("market_basket")


@pytest.fixture
def sd(m):
    return importlib.import_module("season_dashboard")


def _iso(offset):
    return (date.today() + timedelta(days=offset)).isoformat()


def _offer(m, giata=1, ret="", archived=0, region="Kreta"):
    with m.db() as con:
        n = con.execute("SELECT COUNT(*) c FROM offers").fetchone()["c"]     # url ist UNIQUE
        return con.execute(
            "INSERT INTO offers (url, hotel, region, return_date, archived, created) "
            "VALUES (?,?,?,?,?,?)",
            (URL.format(giata, n), f"Hotel {giata}", region, ret, archived, 1)).lastrowid


def _search(m, name, vom, bis, **kw):
    with m.db() as con:
        con.execute("INSERT INTO saved_searches (name, payload, ts) VALUES (?,?,?)",
                    (name, json.dumps({"dest": {"giata": 7, "label": "X"}, "vom": vom,
                                       "bis": bis, "dur": 7, **kw}), 1))


def _calendar(m, oid, price_of):
    """Kalender über die nächsten zwölf vollen Monate, fünf Termine je Monat."""
    y, mo = date.today().year, date.today().month
    days = []
    for _ in range(12):
        mo += 1
        if mo > 12:
            y, mo = y + 1, 1
        days += [{"date": f"{y}-{mo:02d}-{d:02d}", "price": price_of(mo)}
                 for d in (1, 8, 15, 22, 28)]
    with m.db() as con:
        m._store_calendar_snapshot(con, oid, {"ok": True, "days": days})


# ── Dashboard ─────────────────────────────────────────────────────────────────

def test_cheapest_and_priciest_month(m, sd):
    oid = _offer(m)
    _calendar(m, oid, lambda mo: {1: 700, 8: 1500}.get(mo, 1000))
    d = sd.dashboard_payload()
    h = d["hotels"][0]
    assert h["cheapest"][5:] == "01" and h["priciest"][5:] == "08"
    assert d["overall"]["cheapest"]["cal"] == 1 and d["overall"]["priciest"]["cal"] == 8


def test_archived_hotel_counts_and_past_months_come_from_history(m, sd):
    oid = _offer(m, archived=1)
    _calendar(m, oid, lambda mo: 1000)
    past = date.today().replace(day=1) - timedelta(days=40)
    with m.db() as con:
        for price in (900, 800):        # zuletzt beobachteter Preis zählt
            con.execute("INSERT INTO calendar_history (offer_id, travel_date, ts, price) "
                        "VALUES (?,?,?,?)", (oid, past.isoformat(), 1, price))
    h = sd.dashboard_payload()["hotels"][0]
    assert h["archived"] is True
    assert h["months"][0] == {"month": past.isoformat()[:7], "avg": 800, "min": 800,
                              "max": 800, "dates": 1, "past": True}


def test_sold_out_future_dates_are_ignored(m, sd):
    oid = _offer(m)
    _calendar(m, oid, lambda mo: 1000)
    with m.db() as con:
        con.execute("INSERT INTO calendar_history (offer_id, travel_date, ts, price) "
                    "VALUES (?,?,?,?)", (oid, _iso(45), 1, 1))
    assert all(x["min"] == 1000 for x in sd.dashboard_payload()["hotels"][0]["months"])


def test_overall_counts_a_hotel_once(m, sd):
    """Zwei Angebote desselben Hotels dürfen ein anderes nicht überstimmen."""
    for giata, cheap in ((1, 2), (1, 2), (2, 3)):
        _calendar(m, _offer(m, giata), lambda mo, c=cheap: 500 if mo == c else 1000)
    o = sd.dashboard_payload()["overall"]
    prof = {p["cal"]: p["pct"] for p in o["profile"]}
    assert o["hotels"] == 2 and prof[2] == prof[3]


def test_overall_per_region(m, sd):
    """Diagramm und Kacheln folgen der Regionsauswahl; Unterregionen zählen zur Hauptregion."""
    _calendar(m, _offer(m, 1, region="Gran Canaria"), lambda mo: 500 if mo == 5 else 1000)
    _calendar(m, _offer(m, 2, region="Malediven: Nord Male Atoll"), lambda mo: 500 if mo == 9 else 1000)
    d = sd.dashboard_payload()
    assert set(d["overall_by_region"]) == {"Gran Canaria", "Malediven"}
    assert d["overall_by_region"]["Gran Canaria"]["cheapest"]["cal"] == 5
    assert d["overall_by_region"]["Malediven"]["cheapest"]["cal"] == 9


def test_index_chains_weighted_moves(m, sd):
    oid = _offer(m)
    with m.db() as con:
        for day, month, pct, den in (("2026-01-01", "2026-05", 10, 100),
                                     ("2026-01-01", "2026-06", 0, 300),
                                     ("2026-01-02", "2026-05", -2, 100)):
            con.execute("INSERT INTO calendar_month_moves (offer_id, ts, day, month, pct, "
                        "n_days, n_changed, sum_prev) VALUES (?,1,?,?,?,1,1,?)",
                        (oid, day, month, pct, den))
        pts = sd.offer_index(con, oid)
    assert [p["index"] for p in pts] == [102.5, 100.45]


def test_routes(m):
    c = m.app.test_client()
    assert c.get("/api/season-dashboard", headers=ING).get_json()["hotels"] == []
    assert c.get("/api/season-dashboard/1/index", headers=ING).get_json() == {"points": []}


# ── Folgesaison ───────────────────────────────────────────────────────────────

def test_expired_search_continues_next_year(m, mb):
    _search(m, "Mai", "2020-05-01", "2020-05-31")
    t = mb._basket_targets()[0]
    year = int(t["payload"]["vom"][:4])
    assert t["key"] == f"Mai · Saison {year}" and t["rolled"] is True
    assert t["payload"]["vom"] == f"{year}-05-01" and t["payload"]["bis"] == f"{year}-05-31"
    assert t["payload"]["bis"] >= date.today().isoformat() > f"{year - 1}-05-31"


def test_narrow_window_keeps_weekday(m, mb):
    _, p = mb._season("S", {"vom": "2020-05-02", "bis": "2020-05-09", "dur": 7})
    vom, bis = date.fromisoformat(p["vom"]), date.fromisoformat(p["bis"])
    assert vom.weekday() == date(2020, 5, 2).weekday() and (bis - vom).days == 7
    assert abs((vom - date(vom.year, 5, 2)).days) <= 3


def test_leap_day_window(mb):
    assert mb._add_years(date(2024, 2, 29), 1) == date(2025, 2, 28)


def test_rolled_series_never_displace_current_ones(m, mb, monkeypatch):
    _search(m, "Alt", "2020-05-01", "2020-05-31")
    _search(m, "Neu", _iso(30), _iso(60))
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_max_regions": 1})
    assert [t["key"] for t in mb._basket_targets()] == ["Neu"]


@pytest.mark.parametrize("nights", ["7 Nächte", "11 Nächte"])     # 11: Reihe von vor 0.124.0
def test_archived_offer_continues_only_if_it_was_measured(m, mb, nights):
    ret = date.today() - timedelta(days=60)
    _offer(m, 11, ret=ret.isoformat(), archived=1)
    m._meta_set("basket_region_map", json.dumps({"11": 5}))
    assert mb._basket_targets() == []
    dep = ret - timedelta(days=7)
    with m.db() as con:
        con.execute("INSERT INTO basket_levels (ts, day, basket, n_hotels) VALUES (1,?,?,9)",
                    (_iso(-70), mb._offer_key("Kreta", dep).replace("7 Nächte", nights)))
    t = mb._basket_targets()
    assert [x["key"] for x in t] == [mb._offer_key("Kreta", mb._add_years(dep, 1))]
    with m.db() as con:
        assert mb._active_keys(con) == {t[0]["key"]}


def test_offer_series_switch(m, mb, monkeypatch):
    """Aus = nur gespeicherte Suchen messen; Angebots-Reihen gelten als abgeschlossen."""
    _search(m, "Suche", _iso(30), _iso(60))
    _offer(m, 11, ret=_iso(120))
    m._meta_set("basket_region_map", json.dumps({"11": 5}))
    assert len(mb._basket_targets()) == 2
    monkeypatch.setattr(m, "load_config", lambda: {"market_basket_offer_series": False})
    assert [t["key"] for t in mb._basket_targets()] == ["Suche"]
    with m.db() as con:
        assert mb._active_keys(con) == {"Suche"}


def test_muted_series_stays_muted_next_season(m, mb):
    import issues
    _search(m, "Mai", "2020-05-01", "2020-05-31")
    issues.report("basket", "Mai", "Mai")
    with m.db() as con:
        con.execute("UPDATE issues SET muted=1")
    assert mb._basket_targets() == [] and mb._basket_targets() == []


def test_empty_next_season_is_no_issue(m, mb, monkeypatch):
    import issues
    monkeypatch.setattr(mb, "_fetch_basket", lambda p: [])
    _search(m, "Mai", "2020-05-01", "2020-05-31")
    mb.run_basket(mb._basket_targets()[0])
    assert issues.summary()["n"] == 0


def test_seasons_are_grouped_by_series(m, mb):
    with m.db() as con:
        for day, key in (("2026-11-01", "Mai"), ("2027-11-01", "Mai · Saison 2028"),
                         ("2026-11-01", "Kreta (Mai 2027, 7 Nächte)"),
                         ("2027-11-01", "Kreta (Mai 2028, 7 Nächte)")):
            con.execute("INSERT INTO basket_levels (ts, day, basket, days_to_dep, n_hotels, "
                        "p50) VALUES (1,?,?,190,20,900)", (day, key))
        got = {s["name"]: [x["year"] for x in s["seasons"]] for s in mb.seasons_payload(con)}
    assert got == {"Mai": [2027, 2028], "Kreta (Mai, 7 Nächte)": [2027, 2028]}


# ── Markttrend: Mittel über Angebote, keine Summe ─────────────────────────────

def test_market_trend_averages_offers(m):
    now = int(time.time())
    with m.db() as con:
        for oid in range(5):
            for k, pct in enumerate((-3.0, 0.0)):
                con.execute("INSERT INTO price_moves (ts, region, pct_change, offer_ref) "
                            "VALUES (?,?,?,?)", (now - k, "Kreta", pct, oid))
        assert m._market_trend(con)["pct"] == -3.0
        assert m._market_index(con)["index"] == 97.0


def test_old_moves_are_linked_by_timestamp(m):
    a, b = _offer(m, 1), _offer(m, 2)
    with m.db() as con:
        for oid, ts in ((a, 100), (b, 200)):
            con.execute("INSERT INTO price_history (offer_id, ts, price, ok) VALUES (?,?,1,1)",
                        (oid, ts))
        for ts in (100, 200, 300):
            con.execute("INSERT INTO price_moves (ts, region, pct_change) VALUES (?,?,1)",
                        (ts, "Kreta"))
        m._link_price_moves(con)
        refs = [r["offer_ref"] for r in con.execute("SELECT offer_ref FROM price_moves ORDER BY ts")]
    assert refs == [a, b, None]


# ── Backup ────────────────────────────────────────────────────────────────────

def test_backup_keeps_basket_history(m):
    with m.db() as con:
        con.execute("INSERT INTO basket_levels (ts, day, basket, days_to_dep, n_hotels, p50) "
                    "VALUES (1,'2026-01-01','Mai',120,20,900)")
        con.execute("INSERT INTO basket_moves (ts, day, basket, pct_median, n_matched, n_total, "
                    "days_to_dep) VALUES (1,'2026-01-01','Mai',1,10,20,120)")
        con.execute("INSERT INTO basket_troughs (ts, basket, first_day, last_day, n_days, "
                    "trough_day) VALUES (1,'Mai','2026-01-01','2026-02-01',30,'2026-01-09')")
    c = m.app.test_client()
    blob = legacy_zip(m)
    assert json.loads(zipfile.ZipFile(io.BytesIO(blob)).read("data.json"))["basket_levels"]
    with m.db() as con:
        for t in ("basket_levels", "basket_moves", "basket_troughs"):
            con.execute(f"DELETE FROM {t}")
    for _ in range(2):      # wiederholtes Einspielen verdoppelt nichts
        r = c.post("/api/restore", headers=ING, data={"file": (io.BytesIO(blob), "b.zip")},
                   content_type="multipart/form-data")
        assert r.status_code == 200
    with m.db() as con:
        assert con.execute("SELECT days_to_dep d FROM basket_moves").fetchone()["d"] == 120
        for t in ("basket_levels", "basket_moves", "basket_troughs"):
            assert con.execute(f"SELECT COUNT(*) c FROM {t}").fetchone()["c"] == 1
