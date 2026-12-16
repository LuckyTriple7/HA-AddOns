"""Tests für vie_flights_client.py (Wiener Abflug-/Ankunftstafel, gesammelt).

Die Einträge haben die Form der echten Tafel (out.json/inc.json, siehe
SCRAPING_VIE.md), gekürzt auf die genutzten Felder. Netzwerk wird gemockt.
Geprüft: Wochentagsraster aus mehreren Abrufen, gestrichene Flüge, die Ankünfte
unter dem Listennamen "departure", das rollierende Fenster und Fail-Soft.
"""
from datetime import date, timedelta

import pytest

import vie_flights_client as vie


@pytest.fixture(autouse=True)
def _reset_state(tmp_path, monkeypatch):
    monkeypatch.setattr(vie, "_STATE_PATH", str(tmp_path / "vie.json"))
    vie._obs = {}
    vie._loaded = False
    vie._last_fetch_ts = 0.0
    yield


def _flight(fn, day, hhmm, code="PMI", status="PLN", key="destinations"):
    return {"fn": fn, "schedule": f"{day}T{hhmm}:00.000", "status": {"code": status},
            "airline": {"name": "Austrian", "iataCode": "OS"},
            "aircraft": {"type": "320", "description": "Airbus 320"},
            key: [{"name": "Palma de Mallorca Airport", "nameDE": "Palma de Mallorca",
                   "iataCode": code, "city": {"country": {"nameDE": "Spanien"}}}]}


class _Resp:
    status_code = 200

    def __init__(self, data):
        self._d = data

    def json(self):
        return self._d


def _serve(monkeypatch, out, inc=()):
    def get(url, **kw):
        # Ankünfte liegen live ebenfalls unter "departure"
        flights = out if url.endswith("out.json") else list(inc)
        return _Resp({"monitor": {"type": "x", "departure": flights}})
    monkeypatch.setattr(vie.requests, "get", get)


def _day(offset):
    return (date.today() + timedelta(days=offset)).isoformat()


def test_weekday_grid_accumulates_over_refreshes(monkeypatch):
    d1, d2 = _day(-7), _day(-5)
    _serve(monkeypatch, [_flight("OS 381", d1, "06:30")])
    assert vie.refresh()
    _serve(monkeypatch, [_flight("OS 381", d2, "06:30"), _flight("FR 1", d2, "07:00", status="CNX")],
           [_flight("OS 382", d2, "11:10", key="origins")])
    assert vie.refresh()
    res = vie.search("palma")
    dep = [r for r in res["rows"] if r["direction"] == "departure"]
    assert len(dep) == 1                                   # gestrichener FR 1 fehlt
    r = dep[0]
    wd = {date.fromisoformat(d).weekday() for d in (d1, d2)}
    assert r["weekdays_short"] == ", ".join(vie._WEEKDAYS[i] for i in sorted(wd))
    assert (r["date_from"], r["date_till"]) == (d1, d2)
    assert (r["departure"], r["arrival"], r["country"]) == ("06:30", "", "Spanien")
    arr = [r for r in res["rows"] if r["direction"] == "arrival"]
    assert arr[0]["arrival"] == "11:10" and arr[0]["flight_no"] == "OS 382"
    assert res["since"] == d1
    assert vie.list_destinations() == [{"code": "PMI", "name": "Palma de Mallorca", "country": "Spanien"}]


def test_rolling_window_expires_and_persists(monkeypatch):
    _serve(monkeypatch, [_flight("OS 1", _day(-30), "06:00", code="AYT"),
                         _flight("OS 2", _day(0), "08:00")])
    assert vie.refresh()
    assert [r["airport_code"] for r in vie.search("")["rows"]] == ["PMI"]
    vie._obs, vie._loaded = {}, False                      # Neustart: von Platte laden
    vie._ensure_loaded()
    assert len(vie._obs) == 1


def test_fail_soft_keeps_old_state(monkeypatch):
    _serve(monkeypatch, [_flight("OS 2", _day(0), "08:00")])
    assert vie.refresh()
    vie._last_fetch_ts = 0.0                               # abgelaufen

    def boom(*a, **kw):
        raise OSError("down")
    monkeypatch.setattr(vie.requests, "get", boom)
    assert vie.refresh() is False
    assert vie.search("PMI")["total"] == 1


def test_none_when_never_loaded(monkeypatch):
    monkeypatch.setattr(vie.requests, "get", lambda *a, **kw: (_ for _ in ()).throw(OSError()))
    assert vie.search("x") is None
    assert vie.list_destinations() is None
