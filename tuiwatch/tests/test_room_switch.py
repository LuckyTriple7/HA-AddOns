"""Automatischer Zimmerwechsel: günstigstes Zimmer ausgebucht → nächstteureres.

Ein Angebot ohne fixiertes Zimmer verfolgt immer das günstigste. Ist das weg,
springt der Preis, ohne dass sich am Markt etwas bewegt hat. Der Wechsel wird als
`offer_events`-Eintrag (type='room_auto') am Zeitstempel des Messpunkts festgehalten —
daraus baut das Frontend die Hinweiszeile im Verlauf — und der Preisschritt bleibt
aus dem Markttrend (`price_moves`) heraus.
"""
import importlib
import time
from datetime import date, timedelta

import pytest

# Rückreise immer in der Zukunft, sonst zählt die Reise nicht mehr zum Markttrend
RETURN_DATE = (date.today() + timedelta(days=60)).isoformat()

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
    mod.TRIPS_DIR = str(tmp_path / "trips")
    mod.init_db()
    mod._ha, mod._tg = [], []
    monkeypatch.setattr(mod, "_notify_ha",
                        lambda title, msg, tag, muted=False: mod._ha.append((title, msg)))
    monkeypatch.setattr(mod, "_notify_telegram",
                        lambda text, muted=False: mod._tg.append(text))
    monkeypatch.setattr(mod, "fetch_hotel_image", lambda url, **k: "")
    monkeypatch.setattr(mod, "fetch_calendar", lambda *a, **k: None)
    return mod


def _add_offer(m, url="https://example.invalid/r?duration=7"):
    with m.db() as con:
        cur = con.execute("INSERT INTO offers (url, hotel, created) VALUES (?,?,?)",
                          (url, "Myrina Beach", int(time.time())))
        return cur.lastrowid


def _events(m, oid, type_="room_auto"):
    with m.db() as con:
        return [r["text"] for r in con.execute(
            "SELECT text FROM offer_events WHERE offer_id=? AND type=? ORDER BY ts",
            (oid, type_)).fetchall()]


# ── Reine Erkennung ────────────────────────────────────────────────────────────

def test_detects_changed_room(m):
    txt = m._room_change_text({"room": "Doppelzimmer"},
                              {"ok": True, "room": "Executive Double room side sea view"})
    assert txt == "Zimmer gewechselt: Doppelzimmer → Executive Double room side sea view"


def test_no_event_without_real_change(m):
    same = {"ok": True, "room": "Doppelzimmer"}
    assert m._room_change_text({"room": "Doppelzimmer"}, same) == ""
    assert m._room_change_text({"room": " Doppelzimmer "}, same) == ""   # nur Leerraum
    # Erstbefüllung (vorher nichts gespeichert) meldet nicht
    assert m._room_change_text({"room": ""}, same) == ""
    assert m._room_change_text({}, same) == ""
    # Abruf ohne Zimmerangabe oder fehlgeschlagen ebenfalls nicht
    assert m._room_change_text({"room": "Doppelzimmer"}, {"ok": True, "room": ""}) == ""
    assert m._room_change_text({"room": "Doppelzimmer"},
                               {"ok": False, "room": "Suite"}) == ""


# ── Zusammenspiel mit check_offer ──────────────────────────────────────────────

def test_check_offer_logs_room_switch_at_measurement_ts(m, monkeypatch):
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1759, "room": "Doppelzimmer", "region": "Griechenland"})
    m.check_offer(oid)
    assert _events(m, oid) == []          # Erstbefüllung ist still

    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 2221, "room": "Executive Double room side sea view",
        "region": "Griechenland"})
    m.check_offer(oid)

    assert _events(m, oid) == [
        "Zimmer gewechselt: Doppelzimmer → Executive Double room side sea view"]
    with m.db() as con:
        ev_ts = con.execute("SELECT ts FROM offer_events WHERE offer_id=?", (oid,)).fetchone()["ts"]
        last_ts = con.execute("SELECT MAX(ts) AS t FROM price_history WHERE offer_id=?",
                              (oid,)).fetchone()["t"]
        room = con.execute("SELECT room FROM offers WHERE id=?", (oid,)).fetchone()["room"]
    # Ereignis hängt exakt am Messpunkt — sonst ordnete die Verlaufstabelle den
    # Hinweis dem nächsten (späteren) Preis zu.
    assert ev_ts == last_ts
    assert room == "Executive Double room side sea view"


def test_room_switch_keeps_price_jump_out_of_market_trend(m, monkeypatch):
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1759, "room": "Doppelzimmer",
        "region": "Griechenland", "country": "Griechenland", "return_date": RETURN_DATE})
    m.check_offer(oid)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 2221, "room": "Executive Double room side sea view",
        "region": "Griechenland", "country": "Griechenland", "return_date": RETURN_DATE})
    m.check_offer(oid)
    with m.db() as con:
        moves = con.execute("SELECT COUNT(*) AS n FROM price_moves").fetchone()["n"]
    assert moves == 0        # +26 % waren nur ein anderer Zimmertyp

    # Der nächste Check im selben Zimmer zählt wieder normal mit
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 2300, "room": "Executive Double room side sea view",
        "region": "Griechenland", "country": "Griechenland", "return_date": RETURN_DATE})
    m.check_offer(oid)
    with m.db() as con:
        moves = con.execute("SELECT COUNT(*) AS n FROM price_moves").fetchone()["n"]
    assert moves == 1


def test_notification_mentions_room_switch(m, monkeypatch):
    """Die Preismeldung muss den Zimmerwechsel nennen — sonst liest sie sich wie
    eine reine Preiserhöhung (Bugreport: +444 €, weil die günstigen Zimmer weg waren)."""
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1759, "room": "Doppelzimmer"})
    m.check_offer(oid)
    m._ha.clear(); m._tg.clear()

    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 2221, "room": "Executive Double room side sea view"})
    m.check_offer(oid)

    assert len(m._ha) == 1 and len(m._tg) == 1
    ha_title, ha_msg = m._ha[0]
    assert "Preis gestiegen" in ha_title
    assert "Zimmer gewechselt: Doppelzimmer → Executive Double room side sea view" in ha_msg
    assert "Zimmer gewechselt: Doppelzimmer → Executive Double room side sea view" in m._tg[0]


def test_notification_without_room_switch_unchanged(m, monkeypatch):
    """Ohne Wechsel bleibt die Meldung wie bisher — keine leere Zusatzzeile."""
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1759, "room": "Doppelzimmer"})
    m.check_offer(oid)
    m._ha.clear(); m._tg.clear()
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1800, "room": "Doppelzimmer"})
    m.check_offer(oid)

    assert "Zimmer" not in m._ha[0][1] and "Zimmer" not in m._tg[0]
    assert m._ha[0][1].count("\n") == 2       # Name, Preiszeile, URL


def test_telegram_escapes_room_names(m, monkeypatch):
    """Zimmernamen kommen von TUI; `&`/`<` dürfen Telegrams HTML-Modus nicht
    zerlegen (die Meldung käme sonst gar nicht an)."""
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 900, "room": "Standard"})
    m.check_offer(oid)
    m._tg.clear()
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1000, "room": "Suite <Deluxe> & Terrasse"})
    m.check_offer(oid)

    assert "Suite &lt;Deluxe&gt; &amp; Terrasse" in m._tg[0]
    assert "<Deluxe>" not in m._tg[0]


def test_history_api_delivers_event_for_the_table(m, monkeypatch):
    """Die Hinweiszeile im Verlauf baut das Frontend aus `events` — die Route muss
    den Zimmerwechsel also mitliefern."""
    oid = _add_offer(m)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 1759, "room": "Doppelzimmer"})
    m.check_offer(oid)
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": 2221, "room": "Suite"})
    m.check_offer(oid)

    m.app.config["TESTING"] = True
    monkeypatch.setattr(m, "_require_api", lambda: None)
    with m.app.test_client() as c:
        data = c.get(f"/api/history/{oid}").get_json()
    rooms = [e for e in data["events"] if e["type"] == "room_auto"]
    assert len(rooms) == 1 and rooms[0]["text"].endswith("→ Suite")
    # Zuordnung im Frontend: jüngster Messpunkt, der nicht nach dem Ereignis liegt
    # — hier der zweite (gleicher Zeitstempel), also die Zeile mit dem Preissprung.
    hist = data["history"]
    assert hist[0]["ts"] <= rooms[0]["ts"] == hist[1]["ts"]


# ── Von Hand gewechseltes Zimmer + gebuchter Preis ─────────────────────────────

def _price(m, monkeypatch, price, room):
    monkeypatch.setattr(m, "fetch_price", lambda url, **k: {
        "ok": True, "price": price, "room": room, "vac_status": "OK"})


def test_manual_room_switch_sends_no_notification(m, monkeypatch):
    """Bugreport: Angebot nicht mehr verfügbar → anderes Zimmer gewählt → „Preis
    gefallen“ und „Wieder verfügbar“ kamen, obwohl nur das Zimmer gewechselt hat."""
    import offers_routes
    oid = _add_offer(m)
    with m.db() as con:
        con.execute("UPDATE offers SET target_price=2050 WHERE id=?", (oid,))
    _price(m, monkeypatch, 2108, "Double Sea View Premium (DZM3)")
    m.check_offer(oid)
    m._fail_notified.add(oid)          # vorher als „kein Angebot“ gemeldet
    m._ha.clear(); m._tg.clear()

    monkeypatch.setattr(m, "_spawn", lambda *a, **k: None)
    offers_routes.set_room(oid, "DZM1", "Twin Room")
    with m.db() as con:   # Checks liegen in echt Minuten auseinander, nicht in einer Sekunde
        con.execute("UPDATE price_history SET ts=ts-10 WHERE offer_id=?", (oid,))
        con.execute("UPDATE offer_events SET ts=ts-5 WHERE offer_id=?", (oid,))
    _price(m, monkeypatch, 2007, "Twin Room (DZM1)")
    m.check_offer(oid)
    assert m._ha == [] and m._tg == []
    assert oid not in m._fail_notified

    # Ab dem nächsten Check wird wieder normal gemeldet
    _price(m, monkeypatch, 1990, "Twin Room (DZM1)")
    m.check_offer(oid)
    assert len(m._ha) == 1 and "Preis gefallen" in m._ha[0][0]


def test_booked_diff_only_for_booked_room(m, monkeypatch):
    import offers_routes
    oid = _add_offer(m)
    _price(m, monkeypatch, 2108, "Double Sea View Premium (DZM3)")
    m.check_offer(oid)
    offers_routes.update_offer(oid, {"booked_price": 2108})
    with m.db() as con:
        o = dict(con.execute("SELECT * FROM offers WHERE id=?", (oid,)).fetchone())
    assert o["booked_room"] == "Double Sea View Premium (DZM3)"
    assert not m.booked_room_differs(o)

    # gleicher Code, leicht anderer Name → weiterhin vergleichbar
    o["room"] = "Double Sea-View Premium (DZM3)"
    assert not m.booked_room_differs(o)
    o["room"] = "Twin Room (DZM1)"
    assert m.booked_room_differs(o)
    # Altbestand ohne Buchungszimmer: Vergleich bleibt wie bisher
    o["booked_room"] = ""
    assert not m.booked_room_differs(o)

    # Kein „günstiger als gebucht“ für ein billigeres anderes Zimmer
    o["booked_room"] = "Double Sea View Premium (DZM3)"
    m._ha.clear()
    m._check_booked_drop(o, 1500)
    assert m._ha == []
    o["booked_room"] = "Twin Room (DZM1)"      # neu gebucht im verfolgten Zimmer
    m._check_booked_drop(o, 1500)
    assert len(m._ha) == 1 and "Günstiger als gebucht" in m._ha[0][0]

    # Buchung entfernt → Buchungszimmer weg
    offers_routes.update_offer(oid, {"booked_price": None})
    with m.db() as con:
        assert con.execute("SELECT booked_room FROM offers WHERE id=?", (oid,)).fetchone()[0] == ""


def test_backfill_booked_room_from_room_event(m):
    oid = _add_offer(m)
    with m.db() as con:
        con.execute("UPDATE offers SET booked_price=2108, room='Twin Room (DZM1)' "
                    "WHERE id=?", (oid,))
        con.execute("INSERT INTO offer_events (offer_id, ts, type, text) VALUES (?,?,?,?)",
                    (oid, 100, "booked", "Gebucht für 2.108 €"))
        con.execute("INSERT INTO offer_events (offer_id, ts, type, text) VALUES (?,?,?,?)",
                    (oid, 200, "room_auto",
                     "Zimmer gewechselt: Double Sea View Premium (DZM3) → Twin Room (DZM1)"))
        m._backfill_booked_room(con)
        br = con.execute("SELECT booked_room FROM offers WHERE id=?", (oid,)).fetchone()[0]
    assert br == "Double Sea View Premium (DZM3)"
