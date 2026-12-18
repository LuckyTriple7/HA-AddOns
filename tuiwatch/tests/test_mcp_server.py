"""MCP-Server unter /mcp (0.119.0)."""
import importlib
import json
import os
import time

import pytest

pytest.importorskip("flask")

TOKEN = "t" * 32
AUTH = {"Authorization": "Bearer " + TOKEN}


@pytest.fixture
def m(tmp_path, monkeypatch):
    monkeypatch.setenv("TUIWATCH_DATA", str(tmp_path))
    monkeypatch.setenv("TUIWATCH_BASE", os.path.dirname(os.path.dirname(__file__)))
    try:
        mod = importlib.import_module("app")
    except Exception as exc:                     # pragma: no cover
        pytest.skip(f"app nicht importierbar: {exc}")
    importlib.reload(mod)
    mod.DB_PATH = str(tmp_path / "tuiwatch.db")
    mod.init_db()
    cfg = {"enable_mcp": True, "mcp_token": TOKEN, "mcp_allow_actions": False}
    mod._real_load_config = mod.load_config
    monkeypatch.setattr(mod, "load_config", lambda: cfg)
    monkeypatch.setattr(mod, "_spawn", lambda *a, **k: None)
    mod._failed_attempts.clear()
    mod._blocked_ips.clear()
    mod._cfg = cfg
    return mod


def rpc(c, method, params=None, mid=1, headers=AUTH):
    body = {"jsonrpc": "2.0", "method": method}
    if mid is not None:
        body["id"] = mid
    if params is not None:
        body["params"] = params
    return c.post("/mcp", data=json.dumps(body), content_type="application/json",
                  headers=headers)


def call(c, name, args=None):
    r = rpc(c, "tools/call", {"name": name, "arguments": args or {}})
    return r.get_json()["result"]


def _add_offer(m):
    with m.db() as con:
        cur = con.execute("INSERT INTO offers (url, label, hotel, created) VALUES (?,?,?,?)",
                          ("https://www.tui.com/x/1/", "Kreta", "Hotel Test", 1750000000))
        oid = cur.lastrowid
        con.execute("INSERT INTO price_history (offer_id, ts, price, ok) VALUES (?,?,?,1)",
                    (oid, int(time.time()) - 3600, 999.0))
    return oid


def test_disabled_and_auth(m):
    c = m.app.test_client()
    m._cfg["enable_mcp"] = False
    assert rpc(c, "ping").status_code == 404
    m._cfg["enable_mcp"] = True
    m._cfg["mcp_token"] = "kurz"
    assert rpc(c, "ping").status_code == 503
    m._cfg["mcp_token"] = TOKEN
    assert rpc(c, "ping", headers={"Authorization": "Bearer falsch"}).status_code == 401
    assert rpc(c, "ping", headers={}).status_code == 401
    assert rpc(c, "ping", headers={"X-API-Key": TOKEN}).status_code == 200
    r = rpc(c, "ping", headers=dict(AUTH, Origin="https://boese.example"))
    assert r.status_code == 403


def test_initialize_and_notification(m):
    c = m.app.test_client()
    d = rpc(c, "initialize", {"protocolVersion": "2025-03-26", "capabilities": {},
                              "clientInfo": {"name": "t", "version": "1"}}).get_json()
    assert d["result"]["protocolVersion"] == "2025-03-26"
    assert d["result"]["capabilities"]["tools"] is not None
    assert rpc(c, "notifications/initialized", mid=None).status_code == 202
    assert c.get("/mcp", headers=AUTH).status_code == 405
    assert rpc(c, "gibtsnicht").get_json()["error"]["code"] == -32601


def test_tools_readonly_by_default(m):
    c = m.app.test_client()
    names = {t["name"] for t in rpc(c, "tools/list").get_json()["result"]["tools"]}
    assert {"list_offers", "get_offer", "list_trips", "get_trip", "next_trip"} <= names
    assert "set_target_price" not in names
    r = rpc(c, "tools/call", {"name": "set_target_price",
                              "arguments": {"offer_id": 1, "price": 500}}).get_json()
    assert r["error"]["code"] == -32602
    m._cfg["mcp_allow_actions"] = True
    names = {t["name"] for t in rpc(c, "tools/list").get_json()["result"]["tools"]}
    assert {"check_offer", "set_target_price", "pause_offer"} <= names


def test_offer_tools(m):
    oid = _add_offer(m)
    c = m.app.test_client()
    res = call(c, "list_offers")
    assert res["structuredContent"]["count"] == 1
    assert res["structuredContent"]["offers"][0]["name"] == "Kreta"
    det = call(c, "get_offer", {"offer_id": oid})["structuredContent"]
    assert det["price_history"][-1]["price"] == 999.0
    miss = call(c, "get_offer", {"offer_id": 4711})
    assert miss["isError"] is True
    m._cfg["mcp_allow_actions"] = True
    assert call(c, "set_target_price", {"offer_id": oid, "price": 850})["structuredContent"]["target_price"] == 850
    with m.db() as con:
        assert con.execute("SELECT target_price FROM offers WHERE id=?", (oid,)).fetchone()[0] == 850
    call(c, "pause_offer", {"offer_id": oid, "paused": True})
    with m.db() as con:
        assert con.execute("SELECT paused FROM offers WHERE id=?", (oid,)).fetchone()[0] == 1


def test_trip_tools(m):
    with m.db() as con:
        cur = con.execute(
            "INSERT INTO trips (booking_code, destination, hotel, start_date, end_date, nights, "
            "travellers, total_price, data, created) VALUES (?,?,?,?,?,?,?,?,?,?)",
            ("B123", "Kreta", "Hotel Test", "2099-06-01", "2099-06-08", 7, 2, 2400.0,
             json.dumps({"hinflug": "STR 06:45"}), 1))
        tid = cur.lastrowid
        con.execute("INSERT INTO trips (booking_code, destination, start_date, end_date, data, created) "
                    "VALUES ('ALT', 'Mallorca', '2020-05-01', '2020-05-08', '{}', 1)")
    c = m.app.test_client()
    up = call(c, "list_trips")["structuredContent"]
    assert up["count"] == 1 and up["trips"][0]["own_share"] == 1200.0
    assert call(c, "list_trips", {"include_past": True})["structuredContent"]["count"] == 2
    det = call(c, "get_trip", {"trip_id": tid})["structuredContent"]
    assert "booking_code" not in det and "packing" in det


def test_trip_details_contain_no_personal_data(m, caplog):
    data = {"buchungsnummer": "TUI-GEHEIM-99", "reiseziel": "Kreta",
            "hotel": {"name": "Hotel Test", "code": "HER123"},
            "reisende": [{"name": "Erika Mustermann", "geburtsdatum": "01.02.1980", "preis": "1.200,00"},
                         {"name": "Max Mustermann", "geburtsdatum": "03.04.1978", "preis": "1.200,00"}],
            "sonderwuensche": ["Zimmer neben Familie Mustermann"],
            "fluege": [{"datum": "01.06.2099", "typ": "Hinflug", "abflug_zeit": "06:45",
                        "von": "Stuttgart", "nach": "Heraklion", "flugnummer": "X3 2150",
                        "passagier": "Erika Mustermann"}],
            "gesamtpreis": "2.400,00", "anzahlung": {"betrag": "480,00", "faelligkeit": "01.02.2099"}}
    with m.db() as con:
        tid = con.execute(
            "INSERT INTO trips (booking_code, destination, hotel, start_date, end_date, data, created) "
            "VALUES ('TUI-GEHEIM-99', 'Kreta', 'Hotel Test', '2099-06-01', '2099-06-08', ?, 1)",
            (json.dumps(data),)).lastrowid
    c = m.app.test_client()
    with caplog.at_level("INFO"):
        det = call(c, "get_trip", {"trip_id": tid})
        lst = call(c, "list_trips", {"include_past": True})
    text = json.dumps(det) + json.dumps(lst)
    for secret in ("Mustermann", "Erika", "1980", "TUI-GEHEIM", "Familie"):
        assert secret not in text, secret
    d = det["structuredContent"]["details"]
    assert d["reisende_anzahl"] == 2 and d["hotel"]["name"] == "Hotel Test"
    assert d["fluege"][0]["abflug_zeit"] == "06:45" and d["anzahlung"]["betrag"] == "480,00"
    assert "MCP: get_trip(trip_id=%d)" % tid in caplog.text


def test_token_generated_once_and_hidden(m, monkeypatch, tmp_path):
    if not m.settings_store.crypto_ready():
        pytest.skip("cryptography fehlt")
    monkeypatch.setattr(m, "load_config", m._real_load_config)   # echte Einstellungen
    m.settings_store.init(str(tmp_path))
    ING = {"X-Ingress-Path": "/test"}
    c = m.app.test_client()
    assert c.post("/api/mcp/token").status_code == 401
    tok = c.post("/api/mcp/token", headers=ING).get_json()["token"]
    assert len(tok) == 64
    st = c.get("/api/mcp/status", headers=ING).get_json()
    assert st == {"enabled": True, "token_set": True, "actions": False}
    keys = {i["key"] for g in c.get("/api/settings", headers=ING).get_json()["groups"]
            for i in g["items"]}
    assert "mcp_token" not in keys and "enable_mcp" in keys
    assert tok not in c.get("/api/settings", headers=ING).get_data(as_text=True)
    assert rpc(c, "ping", headers={"Authorization": "Bearer " + tok}).status_code == 200
    tok2 = c.post("/api/mcp/token", headers=ING).get_json()["token"]
    assert rpc(c, "ping", headers={"Authorization": "Bearer " + tok}).status_code == 401
    assert rpc(c, "ping", headers={"Authorization": "Bearer " + tok2}).status_code == 200


# ── Erweiterung 0.120.0 ───────────────────────────────────────────────────────

def test_new_tools_listed(m):
    names = {t["name"] for t in rpc(m.app.test_client(), "tools/list").get_json()["result"]["tools"]}
    assert {"get_problems", "get_api_status", "search_flights", "list_flight_destinations",
            "get_notifications", "get_price_calendar", "get_market_trend",
            "get_promo_codes"} <= names


def test_problems_and_api_status(m):
    import issues
    issues.report("offer", "7", "Hotel Test", "Kein Angebot im Zeitraum")
    c = m.app.test_client()
    p = call(c, "get_problems")["structuredContent"]
    assert p["problems"][0]["title"] == "Hotel Test" and p["problems"][0]["kind"] == "Angebot"
    m._health_state.update(ok=False, ts=int(time.time()), checks=[
        {"name": "Preis-API", "ok": False, "detail": "HTTP 503", "critical": True}])
    s = call(c, "get_api_status")["structuredContent"]
    assert s["ok"] is False and s["checks"][0]["note"] == "HTTP 503"


def test_notifications_hide_share_comments(m):
    with m.db() as con:
        con.execute("INSERT INTO notify_log (ts, channel, title, message, tag, ok) VALUES "
                    "(1000, 'ha', 'Preis gesunken', 'Kreta jetzt 899 €', 'price_1', 1)")
        con.execute("INSERT INTO notify_log (ts, channel, title, message, tag, ok) VALUES "
                    "(1000, 'telegram', 'Preis gesunken', 'Kreta jetzt 899 €', 'price_1', 1)")
        con.execute("INSERT INTO notify_log (ts, channel, title, message, tag, ok) VALUES "
                    "(1001, 'ha', 'Kommentar', 'Erika (93.184.216.34): super', 'share_comment', 1)")
    n = call(m.app.test_client(), "get_notifications")["structuredContent"]["notifications"]
    assert len(n) == 1 and n[0]["title"] == "Preis gesunken"
    assert "Erika" not in json.dumps(n)


def test_flights_tools(m, monkeypatch):
    import all_flights_routes as afr
    c = m.app.test_client()
    monkeypatch.setattr(afr, "search_all", lambda q, a="", b="": None)
    assert call(c, "search_flights", {"destination": "HER"})["isError"] is True
    monkeypatch.setattr(afr, "search_all", lambda q, a="", b="": {
        "str": {"rows": [{"to": "HER", "time": "06:45"}] * 100}, "muc": {"error": True}})
    r = call(c, "search_flights", {"destination": "HER"})["structuredContent"]
    assert r["Stuttgart"]["count"] == 100 and len(r["Stuttgart"]["flights"]) == 80
    assert r["Stuttgart"]["truncated"] is True and r["München"] == {"error": True}
    monkeypatch.setattr(afr, "destinations_all", lambda: [
        {"code": "HER", "name": "Heraklion", "country": "Griechenland", "airports": ["str"]},
        {"code": "PMI", "name": "Palma", "country": "Spanien", "airports": ["str"]}])
    d = call(c, "list_flight_destinations", {"filter": "griech"})["structuredContent"]
    assert d["count"] == 1 and d["destinations"][0]["code"] == "HER"


def test_calendar_market_promo(m):
    oid = _add_offer(m)
    c = m.app.test_client()
    cal = call(c, "get_price_calendar", {"offer_id": oid})["structuredContent"]
    assert cal["status"] == "idle"
    assert "global" in call(c, "get_market_trend")["structuredContent"]
    assert "codes" in call(c, "get_promo_codes")["structuredContent"]


def test_missing_token_does_not_lock_out_and_valid_token_always_wins(m):
    c = m.app.test_client()
    for _ in range(10):                          # Erreichbarkeits-Tests ohne Token
        assert rpc(c, "ping", headers={}).status_code == 401
    assert rpc(c, "ping").status_code == 200     # nicht gesperrt
    for _ in range(10):                          # echtes Raten sperrt die IP …
        rpc(c, "ping", headers={"Authorization": "Bearer falsch"})
    assert rpc(c, "ping", headers={"Authorization": "Bearer falsch"}).status_code == 429
    assert rpc(c, "ping").status_code == 200     # … das richtige Token gilt trotzdem


def test_packing_list_next_trip_and_check(m):
    with m.db() as con:
        later = con.execute(
            "INSERT INTO trips (booking_code, destination, start_date, end_date, data, created) "
            "VALUES ('L', 'Mallorca', '2099-09-01', '2099-09-08', '{}', 1)").lastrowid
        nxt = con.execute(
            "INSERT INTO trips (booking_code, destination, start_date, end_date, data, created) "
            "VALUES ('N', 'Kreta', '2099-06-01', '2099-06-08', '{}', 1)").lastrowid
        con.execute("INSERT INTO trips (booking_code, destination, start_date, end_date, data, created) "
                    "VALUES ('A', 'Alt', '2020-05-01', '2020-05-08', '{}', 1)")
    c = m.app.test_client()
    pl = call(c, "get_packing_list")["structuredContent"]
    assert pl["trip_id"] == nxt and pl["total"] > 0 and pl["open"] == pl["total"]
    assert "check_packing_items" not in {t["name"] for t in rpc(c, "tools/list").get_json()["result"]["tools"]}
    m._cfg["mcp_allow_actions"] = True
    first = pl["items"][0]
    res = call(c, "check_packing_items", {"item_ids": [first["id"]], "labels": ["gibtsnicht"]})["structuredContent"]
    assert res["trip_id"] == nxt and len(res["changed"]) == 1 and res["not_found"] == ["gibtsnicht"]
    assert res["open_left"] == pl["total"] - 1
    # Bezeichnung (ohne Groß/Klein) trifft genau den Eintrag
    second = pl["items"][1]
    res = call(c, "check_packing_items", {"labels": [second["label"].upper()]})["structuredContent"]
    assert res["changed"] == [f"{second['category']}: {second['label']}"]
    # Andere Reise bleibt unberührt, ID einer fremden Reise zählt als nicht gefunden
    other = call(c, "get_packing_list", {"trip_id": later})["structuredContent"]
    assert other["open"] == other["total"]
    res = call(c, "check_packing_items", {"trip_id": later, "item_ids": [first["id"]]})["structuredContent"]
    assert res["changed"] == [] and res["not_found"] == [first["id"]]
    # Wieder öffnen
    call(c, "check_packing_items", {"item_ids": [first["id"]], "checked": False})
    assert call(c, "get_packing_list", {"only_open": True})["structuredContent"]["open"] == pl["total"] - 1


def test_travel_guides_and_climate(m):
    guide = {"sections": [{"titel": "Geld", "einleitung": "", "punkte": []}], "zusammenfassung": ["x"]}
    climate = {"months": [{"monat": 1, "temp_tag": 19}], "beste_monate": [5], "zusammenfassung": "mild"}
    with m.db() as con:
        for giata, label in ((1, "Madeira"), (2, "Algarve")):
            con.execute("INSERT INTO climate (giata, label, ts, model, data) VALUES (?,?,?,?,?)",
                        (giata, label, 1750000000, "m", json.dumps(climate)))
        con.execute("INSERT INTO guide (giata, label, ts, model, data) VALUES (?,?,?,?,?)",
                    (1, "Madeira", 1750000000, "m", json.dumps(guide)))
    c = m.app.test_client()
    dests = call(c, "list_travel_guides")["structuredContent"]["destinations"]
    assert [d["destination"] for d in dests] == ["Algarve", "Madeira"]
    assert dests[0]["guide_created"] is None and dests[1]["guide_created"]
    got = call(c, "get_travel_guide", {"destination_id": 1})["structuredContent"]
    assert got["destination"] == "Madeira" and got["sections"] == guide["sections"]
    assert call(c, "get_climate_table", {"destination_id": 2})["structuredContent"]["months"] == climate["months"]
    assert call(c, "get_travel_guide", {"destination_id": 2})["isError"] is True
    assert call(c, "get_climate_table")["isError"] is True


# ── Selbst geschriebene Inhalte speichern (0.131.0) ───────────────────────────

def _guide(n=5, **extra):
    return dict({"destination_id": 7, "model": "Claude", "zusammenfassung": ["kurz"],
                 "sections": [{"titel": f"T{i}", "punkte": [{"text": "x", "volatil": True}]}
                              for i in range(n)]}, **extra)


def _climate(**extra):
    return dict({"destination_id": 7, "beste_monate": [6, 5], "zusammenfassung": "mild", "months": [
        {"monat": i, "temp_tag": 20.5, "temp_nacht": 10, "wasser": 18, "sonnenstunden": 7,
         "regentage": 3} for i in range(12, 0, -1)]}, **extra)


def test_save_guide_and_climate(m, monkeypatch):
    import offers_routes
    c = m.app.test_client()
    assert rpc(c, "tools/call", {"name": "save_travel_guide", "arguments": _guide()}
               ).get_json()["error"]["code"] == -32602          # Aktionen nicht erlaubt
    m._cfg["mcp_allow_actions"] = True
    monkeypatch.setattr(offers_routes, "_dest_index", [])
    assert call(c, "find_destination", {"query": "kor"})["isError"] is True
    assert call(c, "save_travel_guide", _guide())["isError"] is True      # Ziel unbekannt
    monkeypatch.setattr(offers_routes, "_dest_index",
                        [{"giata": "7", "label": "Korfu", "path": "Griechenland"}])
    assert call(c, "find_destination", {"query": "kor"})["structuredContent"]["destinations"] == [
        {"destination_id": 7, "destination": "Korfu", "path": "Griechenland"}]
    assert call(c, "save_travel_guide", _guide())["structuredContent"] == {
        "destination_id": 7, "destination": "Korfu", "replaced": False}
    got = call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"]
    assert got["model"] == "Claude (MCP)"
    assert got["sections"][0] == {"titel": "T0", "einleitung": "",
                                  "punkte": [{"label": "", "text": "x", "volatil": True}]}
    # Überschreiben nur ausdrücklich
    assert call(c, "save_travel_guide", _guide(6))["isError"] is True
    assert len(call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"]["sections"]) == 5
    assert call(c, "save_travel_guide", _guide(6, replace=True))["structuredContent"]["replaced"] is True
    assert len(call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"]["sections"]) == 6
    call(c, "save_climate_table", _climate())
    clim = call(c, "get_climate_table", {"destination_id": 7})["structuredContent"]
    assert [x["monat"] for x in clim["months"]] == list(range(1, 13))
    assert clim["beste_monate"] == [5, 6] and clim["months"][0]["hinweis"] == ""


def test_save_rejects_bad_content(m, monkeypatch):
    import offers_routes
    monkeypatch.setattr(offers_routes, "_dest_index", [{"giata": 7, "label": "Korfu", "path": ""}])
    m._cfg["mcp_allow_actions"] = True
    c = m.app.test_client()
    dup, bad_temp, flag = _climate(), _climate(), _climate()
    dup["months"][0]["monat"] = 1
    bad_temp["months"][0]["temp_tag"] = "20"
    flag["months"][0]["regentage"] = True
    for args in (dup, bad_temp, flag, _climate(months=_climate()["months"][:11]),
                 _climate(months=["x"] * 12), _climate(beste_monate=[13]), _climate(destination_id="x")):
        res = call(c, "save_climate_table", args)
        assert res["isError"] is True and "Interner Fehler" not in res["content"][0]["text"]
    for args in (_guide(4), _guide(sections=["x"] * 5), _guide(zusammenfassung=[1]),
                 _guide(sections=[{"titel": "T", "punkte": [{"text": " "}]}] * 5)):
        res = call(c, "save_travel_guide", args)
        assert res["isError"] is True and "Interner Fehler" not in res["content"][0]["text"]
    assert call(c, "list_travel_guides")["structuredContent"]["count"] == 0


def test_edit_travel_guide(m):
    m._cfg["mcp_allow_actions"] = True
    c = m.app.test_client()
    data = {"sections": [{"titel": "Flug", "einleitung": "", "punkte": [
        {"label": "Ab", "text": "ab Ulm und Rom", "volatil": True}, {"label": "Rom", "text": "Rom"}]}],
        "zusammenfassung": ["kurz"]}
    with m.db() as con:
        con.execute("INSERT INTO guide (giata, label, ts, model, data) VALUES (?,?,?,?,?)",
                    (7, "Korfu", 1750000000, "m", json.dumps(data)))

    def edit(old, new, dest=7):
        return call(c, "edit_travel_guide", {"destination_id": dest, "old_text": old, "new_text": new})
    before = call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"]
    for bad in (("Rom", "x"), ("Wien", "x"), ("", "x"), ("kurz", "kurz"), ("kurz", " "),
                ("kurz", "x" * 3001), ("kurz", None), ("kurz", "x", 8)):
        res = edit(*bad)
        assert res["isError"] is True and "Interner Fehler" not in res["content"][0]["text"]
    assert call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"] == before
    assert edit("Ulm und", "Ulm, Bonn und")["structuredContent"] == {
        "destination_id": 7, "destination": "Korfu", "changed": True}
    before["sections"][0]["punkte"][0]["text"] = "ab Ulm, Bonn und Rom"
    assert call(c, "get_travel_guide", {"destination_id": 7})["structuredContent"] == before


def test_save_region_comparison(m):
    m._cfg["mcp_allow_actions"] = True
    c = m.app.test_client()
    args = {"destinations": ["Korfu", "Madeira"], "month": 6, "text": "| a | b |", "model": "Claude"}
    res = call(c, "save_region_comparison", args)["structuredContent"]
    assert res["title"] == "Korfu · Madeira · Juni"
    with m.db() as con:
        row = con.execute("SELECT * FROM ai_analyses WHERE id=?", (res["id"],)).fetchone()
    assert row["kind"] == "region_compare" and row["summary"] == "| a | b |"
    assert row["model"] == "Claude (MCP)" and "Korfu" in row["prompt"]
    # „Claude (MCP)“ ist nur ein Name: Folgefragen brauchen ein echtes Modell
    import ai_routes
    assert ai_routes._ai_model_label(row["model"]) == "Claude (MCP)"
    key, model = ai_routes._followup_config(row["model"])
    assert (key, model) == ai_routes._ai_config("compare") and "MCP" not in model
    for bad in ({"destinations": ["Korfu"]}, {"destinations": ["Korfu", "korfu"]},
                {"month": 13}, {"text": ""}):
        assert call(c, "save_region_comparison", dict(args, **bad))["isError"] is True


def test_move_offer_and_set_tags(m):
    oid = _add_offer(m)
    c = m.app.test_client()
    names = {t["name"] for t in rpc(c, "tools/list").get_json()["result"]["tools"]}
    assert "move_offer" not in names and "set_tags" not in names   # nur mit Aktionen
    m._cfg["mcp_allow_actions"] = True
    st = lambda: call(c, "list_offers", {"include_archived": True})["structuredContent"]["offers"][0]
    assert st()["list"] == "angebote"
    call(c, "move_offer", {"offer_id": oid, "target": "preisverlauf"})
    assert st()["list"] == "preisverlauf"
    call(c, "move_offer", {"offer_id": oid, "target": "fuer_andere", "list_name": "Eltern"})
    assert (st()["list"], st()["foreign_list"]) == ("fuer_andere", "Eltern")
    call(c, "move_offer", {"offer_id": oid, "target": "archiv"})
    assert st()["list"] == "archiv"
    call(c, "move_offer", {"offer_id": oid, "target": "angebote"})
    assert (st()["list"], st()["foreign_list"]) == ("angebote", "")
    assert call(c, "move_offer", {"offer_id": oid, "target": "papierkorb"})["isError"] is True
    # Abgelaufene Reise: nur Preisverlauf/Archiv halten
    with m.db() as con:
        con.execute("UPDATE offers SET return_date='2020-01-01' WHERE id=?", (oid,))
    assert call(c, "move_offer", {"offer_id": oid, "target": "angebote"})["isError"] is True
    call(c, "move_offer", {"offer_id": oid, "target": "preisverlauf"})
    assert st()["list"] == "preisverlauf"
    res = call(c, "set_tags", {"offer_id": oid, "tags": ["Strand", " Strand ", "Familie"]})
    assert res["structuredContent"]["tags"] == ["Strand", "Familie"]
    assert call(c, "set_tags", {"offer_id": oid, "tags": "Strand"})["isError"] is True


def test_delete_offer_needs_name(m):
    oid = _add_offer(m)
    c = m.app.test_client()
    m._cfg["mcp_allow_actions"] = True
    assert call(c, "delete_offer", {"offer_id": oid, "confirm_name": "Rhodos"})["isError"] is True
    assert call(c, "delete_offer", {"offer_id": oid, "confirm_name": ""})["isError"] is True
    res = call(c, "delete_offer", {"offer_id": oid, "confirm_name": " kreta "})["structuredContent"]
    assert res["deleted"] == oid
    with m.db() as con:
        assert con.execute("SELECT COUNT(*) FROM offers").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM price_history").fetchone()[0] == 0


def test_search_track_and_room(m, monkeypatch):
    seen = {}

    def fake_search(**kw):
        seen.update(kw)
        return {"ok": True, "total": 120, "results": [
            {"giata": 2781, "name": "Riu Papayas", "stars": 4, "recommendation": 90, "price": 1500,
             "region": "Gran Canaria", "image": "https://x/y.jpg",
             "offer_url": "https://www.tui.com/pauschalreisen/suchen/angebote/riu-papayas/2781/offer/?travellers=1"},
            {"giata": 1, "name": "Billig", "stars": 2, "price": 500, "offer_url": "https://www.tui.com/a/1/"}]}
    monkeypatch.setattr(m, "fetch_search_params", fake_search)
    monkeypatch.setattr(m, "fetch_rooms", lambda url, verbose=False: {
        "ok": True, "rooms": [{"code": "DZX1", "name": "Doppelzimmer", "board": "AI", "price": 1500, "url": url}]})
    c = m.app.test_client()
    # Suche ist lesend und auch ohne „Aktionen erlauben" sichtbar
    res = call(c, "search_hotels", {"destination_id": 128, "start": "2099-05-01", "end": "2099-05-30",
                                    "nights": 10, "travellers": 1, "airports": ["STR"], "boards": ["AI"],
                                    "min_stars": 4, "location": ["direkt_am_strand"], "brands": ["RIU"]})
    out = res["structuredContent"]
    assert [h["name"] for h in out["hotels"]] == ["Riu Papayas"]          # Sterne-Nachfilter
    assert "image" not in out["hotels"][0] and out["next_offset"] == 2
    assert seen["region"] == 128 and seen["location"] == [9] and seen["brands"] == ["RIU"]
    assert seen["min_category"] == 4 and seen["boards"] == ["AI"] and seen["airports"] == ["STR"]
    assert call(c, "search_hotels", {"destination_id": 128})["isError"] is True      # ohne Daten
    assert call(c, "search_hotels", {"url": "https://www.tui.com/x/", "similar_to_offer_id": 1})["isError"] is True
    m._cfg["mcp_allow_actions"] = True
    url = out["hotels"][0]["offer_url"]
    tr = call(c, "track_offer", {"offer_url": url, "tags": ["Gran Canaria"], "start_check": False})
    oid = tr["structuredContent"]["offer_id"]
    assert tr["structuredContent"]["check_started"] is False
    assert call(c, "track_offer", {"offer_url": url})["isError"] is True               # doppelt
    rooms = call(c, "get_rooms", {"offer_id": oid})["structuredContent"]["rooms"]
    assert rooms == [{"code": "DZX1", "name": "Doppelzimmer", "board": "AI", "price": 1500}]
    call(c, "set_room", {"offer_id": oid, "code": "DZX1", "name": "Doppelzimmer"})
    with m.db() as con:
        row = con.execute("SELECT url, tags FROM offers WHERE id=?", (oid,)).fetchone()
    assert "roomTypeOpCodes=DZX1" in row["url"] and "Gran Canaria" in row["tags"]
    assert call(c, "set_room", {"offer_id": oid, "code": "DZ X1"})["isError"] is True


def test_mcp_log_records_calls(m):
    oid = _add_offer(m)
    c = m.app.test_client()
    call(c, "list_offers")
    call(c, "get_offer", {"offer_id": 4711})                          # Fehler
    m._cfg["mcp_allow_actions"] = True
    call(c, "set_tags", {"offer_id": oid, "tags": ["x" * 200]})       # Fehler, langes Argument
    call(c, "set_tags", {"offer_id": oid, "tags": ["Strand"]})
    items = c.get("/api/mcp/log", headers={"X-Ingress-Path": "/test"}).get_json()["items"]
    assert [i["tool"] for i in items] == ["set_tags", "set_tags", "get_offer", "list_offers"]
    assert items[0]["write"] == 1 and items[0]["ok"] == 1 and "Strand" in items[0]["args"]
    assert items[1]["ok"] == 0 and items[1]["note"] and len(items[1]["args"]) < 200
    assert items[2]["ok"] == 0 and items[3]["write"] == 0


def test_saved_search_tools(m, monkeypatch):
    """Anlegen, Umbenennen (Messreihe zieht mit), Löschen samt Messdaten."""
    import offers_routes
    monkeypatch.setattr(offers_routes, "_dest_index", [{"giata": 133, "label": "Mallorca", "path": ""}])
    c = m.app.test_client()
    assert "save_search" not in {t["name"] for t in rpc(c, "tools/list").get_json()["result"]["tools"]}
    m._cfg["mcp_allow_actions"] = True
    base = {"name": "Mallorca Mai", "destination_id": 133, "start": "2027-05-01",
            "end": "2027-05-31", "travellers": 1, "airport": "str", "boards": ["AI"]}
    assert call(c, "save_search", dict(base, destination_id=999))["isError"] is True
    assert call(c, "save_search", dict(base, end="2027-04-01"))["isError"] is True
    assert call(c, "save_search", dict(base, boards=["XX"]))["isError"] is True
    sid = call(c, "save_search", base)["structuredContent"]["search_id"]
    assert call(c, "save_search", base)["isError"] is True            # Name belegt
    assert call(c, "save_search", dict(base, replace=True))["structuredContent"]["search_id"] == sid
    s = call(c, "list_searches")["structuredContent"]["searches"][0]
    assert (s["destination"], s["airport"], s["boards"], s["series"]) == ("Mallorca", "STR", ["AI"], "Mallorca Mai")
    with m.db() as con:
        for key in ("Mallorca Mai", "Mallorca Mai · Saison 2026", "Mallorca Maier"):
            con.execute("INSERT INTO basket_levels (ts, day, basket, n_hotels) VALUES (0,'2026-12-01',?,5)", (key,))
    res = call(c, "rename_search", {"search_id": sid, "new_name": "Mallorca Mai/Juni"})["structuredContent"]
    assert res["series_moved"] == 2
    with m.db() as con:
        keys = {r[0] for r in con.execute("SELECT basket FROM basket_levels")}
    assert keys == {"Mallorca Mai/Juni", "Mallorca Mai/Juni · Saison 2026", "Mallorca Maier"}
    assert call(c, "delete_search", {"search_id": sid, "confirm_name": "Mallorca Mai"})["isError"] is True
    res = call(c, "delete_search", {"search_id": sid, "confirm_name": "mallorca mai/juni",
                                    "delete_series": True})["structuredContent"]
    assert len(res["series_deleted"]) == 2
    assert call(c, "list_searches")["structuredContent"]["count"] == 0
    assert call(c, "delete_series", {"series": "Gibt es nicht"})["isError"] is True
    assert call(c, "delete_series", {"series": "Mallorca Maier"})["structuredContent"]["levels"] == 1
