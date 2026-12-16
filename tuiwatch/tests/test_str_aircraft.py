"""Tests für str_flights_client.lookup_aircraft (Flugzeugtyp über airportinfo.live).

Der Satz stammt so von der echten Flugseite (16.12.2026). Netzwerk wird gemockt.
"""
import str_flights_client as strc


class _Resp:
    def __init__(self, text, status=200):
        self.text, self.status_code = text, status


def _mock(monkeypatch, resp):
    calls = []
    strc._aircraft_cache.clear()

    def fake_get(url, **kw):
        calls.append(url)
        return resp
    monkeypatch.setattr(strc.requests, "get", fake_get)
    return calls


def test_typ_aus_flugseite(monkeypatch):
    calls = _mock(monkeypatch, _Resp(
        "<p>… Beim Flugzeugtyp handelt es sich um eine Boeing 737-86J B738 von TUI fly. …</p>"))
    assert strc.lookup_aircraft("X32168") == {"aircraft": "Boeing 737-86J", "aircraft_icao": "B738"}
    assert calls == ["https://airportinfo.live/de/flug/x32168"]
    strc.lookup_aircraft("x32168")          # zweiter Aufruf aus dem Cache
    assert len(calls) == 1


def test_kein_typ_und_fehler_sind_leer(monkeypatch):
    _mock(monkeypatch, _Resp("<p>Kein Satz zum Flugzeug</p>"))
    assert strc.lookup_aircraft("DE1480") == {}
    _mock(monkeypatch, _Resp("", status=403))
    assert strc.lookup_aircraft("EW2262") == {}
    assert strc.lookup_aircraft("../etc") == {}   # nur echte Flugnummern in die URL


def test_parse_varianten():
    p = strc._parse_aircraft
    assert p("um ein Airbus A320-214 A320 von Eurowings.") == {}   # ohne Satzanfang: nichts
    assert p("Beim Flugzeugtyp handelt es sich um ein Airbus A320-214 A320 von EW.") == {
        "aircraft": "Airbus A320-214", "aircraft_icao": "A320"}
    assert p("Beim Flugzeugtyp handelt es sich um einen Embraer 195 E195 von X.")["aircraft_icao"] == "E195"
    assert p("Beim Flugzeugtyp handelt es sich um eine <b>x</b> B738 von X.") == {}
    assert p("Beim Flugzeugtyp handelt es sich um eine Boeing b738 von X.") == {}
    assert p("Beim Flugzeugtyp handelt es sich um ein" + " -" * 50000) == {}       # kein Hänger
