"""Tests für den Sitzplan-Link (all_flights_routes.seatmap_url / /api/seatmap).

aeroLOPA wird gemockt. Geprüft: Typ-Seite vor Airline-Seite vor Airline-Liste,
aeroLOPAs eigene Umleitung (73h → 738), Cache, Netzfehler und die Eingabeprüfung.
"""
import importlib

import pytest

pytest.importorskip("flask")

ING = {"X-Ingress-Path": "/test"}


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
def af(m):
    import all_flights_routes as af
    af._seatmap_cache.clear()
    af._seatmaps_index = (0.0, {})
    return af


class _Resp:
    def __init__(self, url, status, text=""):
        self.url, self.status_code, self.text = url, status, text

    def close(self):
        pass

    def raise_for_status(self):
        if self.status_code != 200:
            raise af_requests.HTTPError(self.status_code)


import requests as af_requests  # noqa: E402

# Ausschnitt der echten seatmaps.com-Airline-Liste
_SEATMAPS_LIST = ('<a href="/airlines/x3-tui-fly-de/">TUI fly</a>'
                  '<a href="/airlines/de-condor/">Condor</a>')


def _site(monkeypatch, af, pages, calls):
    """pages: Pfad → Ziel-URL nach Umleitung; alles andere 404."""
    def get(url, **kw):
        calls.append(url)
        if url == af._SEATMAPS_COM + "/airlines/":
            return _Resp(url, 200, _SEATMAPS_LIST)
        path = url.removeprefix(af._SEATMAP_BASE)
        return _Resp(pages[path], 200) if path in pages else _Resp(url, 404)
    monkeypatch.setattr(af.requests, "get", get)


def test_type_page_then_airline_then_list(monkeypatch, af):
    base = af._SEATMAP_BASE
    calls = []
    _site(monkeypatch, af, {"fr-73h": base + "fr-738", "os": base + "os", "fr": base + "fr"}, calls)
    assert af.seatmap_url("FR", "73H") == base + "fr-738"      # aeroLOPA-Umleitung übernommen
    assert af.seatmap_url("OS", "320") == base + "os"          # mehrere Versionen → Airline-Seite
    assert af.seatmap_url("X3", "73H") == "https://seatmaps.com/airlines/x3-tui-fly-de/"  # nur bei seatmaps
    assert af.seatmap_url("ZZ", "320") == ""                    # nirgends bekannt
    n = len(calls)
    assert af.seatmap_url("FR", "") == base + "fr"             # ohne Typ: nur Airline-Seite
    assert calls[n:] == [base + "fr"]
    n = len(calls)
    assert af.seatmap_url("OS", "320") == base + "os" and len(calls) == n   # aus dem Cache


def test_network_error_not_cached(monkeypatch, af):
    def boom(*a, **kw):
        raise af.requests.ConnectionError("down")
    monkeypatch.setattr(af.requests, "get", boom)
    assert af.seatmap_url("OS", "32N") == af._SEATMAP_BASE + "os"
    assert not af._seatmap_cache


def test_route_validates_codes(monkeypatch, m, af):
    _site(monkeypatch, af, {"os-32n": af._SEATMAP_BASE + "os-32n"}, [])
    c = m.app.test_client()
    assert c.get("/api/seatmap?al=os&type=32n", headers=ING).get_json() == {
        "url": af._SEATMAP_BASE + "os-32n"}
    assert c.get("/api/seatmap?al=OS", headers=ING).status_code == 200   # Typ optional
    for q in ("al=O&type=320", "al=OS&type=32", "al=OS&type=../x", "al=O/&type=320", ""):
        assert c.get("/api/seatmap?" + q, headers=ING).status_code == 400


def test_route_type_from_flight_number(monkeypatch, m, af):
    """Ohne Typ, aber mit Flugnummer: Typ über lookup_aircraft (STR/MUC/FKB)."""
    _site(monkeypatch, af, {"de-a21n": af._SEATMAP_BASE + "de-a21n"}, [])
    seen = []
    monkeypatch.setattr(af.str_flights_client, "lookup_aircraft",
                        lambda fn, **kw: seen.append(fn) or {"aircraft_icao": "A21N"})
    c = m.app.test_client()
    assert c.get("/api/seatmap?al=DE&fn=DE1480", headers=ING).get_json() == {
        "url": af._SEATMAP_BASE + "de-a21n"}
    assert seen == ["DE1480"]
    c.get("/api/seatmap?al=DE&type=320&fn=DE1480", headers=ING)   # Typ bekannt: kein Nachschlagen
    assert seen == ["DE1480"]


def test_aircraft_batch(monkeypatch, m, af):
    """Spalte Flugzeug: Sammelabruf, doppelte und ungültige Nummern fallen raus, höchstens 8."""
    seen = []
    monkeypatch.setattr(af.str_flights_client, "lookup_aircraft",
                        lambda fn, **kw: seen.append(fn) or ({"aircraft": "Boeing 737-86J", "aircraft_icao": "B738"}
                                                             if fn == "X32168" else {}))
    c = m.app.test_client()
    got = c.get("/api/aircraft?fn=x32168,X32168,DE1480,../x", headers=ING).get_json()
    assert got == {"X32168": {"aircraft": "Boeing 737-86J", "aircraft_icao": "B738"}, "DE1480": {}}
    assert sorted(seen) == ["DE1480", "X32168"]
    many = ",".join(f"EW{i}" for i in range(1, 20))
    assert len(c.get("/api/aircraft?fn=" + many, headers=ING).get_json()) == 8
