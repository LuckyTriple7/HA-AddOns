"""Tests für den Nextcloud-CardDAV-Kontaktabruf (ohne Netz).

`parse_carddav_response`/`_unfold`/`_parse_vcard` sind rein und ohne Netz testbar;
`fetch_contacts` wird gegen ein gemocktes `requests.request` geprüft. Am Ende ein
Test für die `/api/contacts`-Route inkl. Cache.
"""
import importlib
import json

import pytest

import nextcloud

pytest.importorskip("flask")

ING = {"X-Ingress-Path": "/test"}

# Zeile 1 endet bewusst mit einem Leerzeichen vor dem Fold (RFC 6350 §3.2: das
# Leerzeichen der Fortsetzungszeile ist ein reiner Einfüge-Marker, kein Original-
# Inhalt) — Unfold muss "Maria Elisabeth Langer-Mustermann" ergeben, nicht
# "Maria ElisabethLanger-Mustermann".
_VCARD_1 = (
    "BEGIN:VCARD\r\n"
    "VERSION:3.0\r\n"
    "FN:Maria Elisabeth \r\n"
    " Langer-Mustermann\r\n"
    "EMAIL;TYPE=HOME:maria@example.com\r\n"
    "END:VCARD\r\n"
)
_VCARD_2 = (
    "BEGIN:VCARD\r\n"
    "VERSION:3.0\r\n"
    "FN:Peter Beispiel\r\n"
    "EMAIL;TYPE=HOME:peter.privat@example.com\r\n"
    "EMAIL;TYPE=WORK:peter.arbeit@example.com\r\n"
    "END:VCARD\r\n"
)

_MULTISTATUS = f"""<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">
  <d:response>
    <d:href>/remote.php/dav/addressbooks/users/gerald/contacts/1.vcf</d:href>
    <d:propstat>
      <d:prop>
        <d:getetag>"etag1"</d:getetag>
        <c:address-data>{_VCARD_1}</c:address-data>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/remote.php/dav/addressbooks/users/gerald/contacts/2.vcf</d:href>
    <d:propstat>
      <d:prop>
        <d:getetag>"etag2"</d:getetag>
        <c:address-data>{_VCARD_2}</c:address-data>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>
""".encode("utf-8")


def test_unfold_removes_only_fold_marker():
    assert nextcloud._unfold("FN:Maria Elisabeth \r\n Langer-Mustermann") == \
        "FN:Maria Elisabeth Langer-Mustermann"


def test_parse_vcard_single_email():
    contacts = nextcloud._parse_vcard(_VCARD_1)
    assert contacts == [{"name": "Maria Elisabeth Langer-Mustermann",
                         "email": "maria@example.com"}]


def test_parse_vcard_multiple_emails():
    contacts = nextcloud._parse_vcard(_VCARD_2)
    assert contacts == [
        {"name": "Peter Beispiel", "email": "peter.privat@example.com"},
        {"name": "Peter Beispiel", "email": "peter.arbeit@example.com"},
    ]


def test_parse_carddav_response_sorted_by_name():
    contacts = nextcloud.parse_carddav_response(_MULTISTATUS)
    assert [c["name"] for c in contacts] == [
        "Maria Elisabeth Langer-Mustermann", "Peter Beispiel", "Peter Beispiel"]
    assert {c["email"] for c in contacts} == {
        "maria@example.com", "peter.privat@example.com", "peter.arbeit@example.com"}


def test_fetch_contacts_ok(monkeypatch):
    calls = {}

    class _Resp:
        status_code = 207
        content = _MULTISTATUS

    def fake_request(method, url, **kw):
        calls["method"] = method
        calls["url"] = url
        calls["auth"] = kw.get("auth")
        return _Resp()

    monkeypatch.setattr(nextcloud.requests, "request", fake_request)
    contacts = nextcloud.fetch_contacts("https://nc.example.com/.../contacts/",
                                        "gerald", "app-pw", verbose=True)
    assert len(contacts) == 3
    assert calls["method"] == "REPORT"
    assert calls["auth"] == ("gerald", "app-pw")


def test_fetch_contacts_http_error_returns_empty(monkeypatch):
    class _Resp:
        status_code = 401
        content = b""

    monkeypatch.setattr(nextcloud.requests, "request", lambda *a, **k: _Resp())
    assert nextcloud.fetch_contacts("https://nc.example.com/x/", "gerald", "wrong") == []


def test_fetch_contacts_network_error_returns_empty(monkeypatch):
    def boom(*a, **k):
        raise ConnectionError("nope")
    monkeypatch.setattr(nextcloud.requests, "request", boom)
    assert nextcloud.fetch_contacts("https://nc.example.com/x/", "gerald", "pw") == []


def test_fetch_contacts_without_config_returns_empty():
    assert nextcloud.fetch_contacts("", "", "") == []


@pytest.fixture
def app_mod(tmp_path, monkeypatch):
    monkeypatch.setenv("TUIWATCH_DATA", str(tmp_path))
    monkeypatch.setenv("TUIWATCH_BASE", str(tmp_path))
    try:
        m = importlib.import_module("app")
    except Exception as exc:
        pytest.skip(f"app nicht importierbar: {exc}")
    importlib.reload(m)
    m.DB_PATH = str(tmp_path / "tuiwatch.db")
    m.init_db()
    m._contacts_cache = []
    return m


def test_api_contacts_unconfigured(app_mod, monkeypatch):
    monkeypatch.setattr(app_mod, "load_config", lambda: {})
    c = app_mod.app.test_client()
    r = c.get("/api/contacts", headers=ING)
    assert r.status_code == 200
    assert r.get_json() == {"configured": False, "contacts": []}


def test_api_contacts_cached(app_mod, monkeypatch):
    monkeypatch.setattr(app_mod, "load_config", lambda: {
        "nc_addressbook_url": "https://nc.example.com/x/", "nc_user": "gerald",
        "nc_app_password": "pw"})
    calls = []
    monkeypatch.setattr(app_mod, "fetch_contacts", lambda *a, **k: calls.append(1) or
                        [{"name": "Peter", "email": "peter@example.com"}])
    c = app_mod.app.test_client()
    r1 = c.get("/api/contacts", headers=ING).get_json()
    assert r1 == {"configured": True, "contacts": [{"name": "Peter", "email": "peter@example.com"}]}
    r2 = c.get("/api/contacts", headers=ING).get_json()
    assert r2 == r1
    assert len(calls) == 1   # zweiter Aufruf kam aus dem Cache

    c.get("/api/contacts?refresh=1", headers=ING)
    assert len(calls) == 2   # ?refresh=1 erzwingt Neuladen

    assert c.get("/api/contacts").status_code == 401   # ohne Ingress: Auth nötig


# ── Notizen (WebDAV) ────────────────────────────────────────────────────────

class _Dav:
    """Kleiner WebDAV-Ersatz: Ordner muss existieren, If-None-Match: * wird beachtet."""
    def __init__(self, folder_exists=True, parent_exists=True):
        self.folder, self.parent, self.files = folder_exists, parent_exists, {}

    def __call__(self, method, url, auth=None, data=None, headers=None, **kw):
        assert auth == ("gerald", "pw") and kw["allow_redirects"] is False
        if method == "MKCOL":
            self.folder = self.parent
            code = 201 if self.parent else 409
        elif not self.folder:
            code = 404
        elif url in self.files and (headers or {}).get("If-None-Match") == "*":
            code = 412
        else:
            self.files[url] = data.decode("utf-8")
            code = 201
        return type("R", (), {"status_code": code})()


_NOTES = "https://nc.example.com/remote.php/dav/files/g/Obsidian/Reisen/TUIWatch"


def test_save_note_creates_folder_and_never_overwrites(monkeypatch):
    dav = _Dav(folder_exists=False)
    monkeypatch.setattr(nextcloud.requests, "request", dav)
    ok, name = nextcloud.save_note(_NOTES + "/", "gerald", "pw", "Fazit: A/B [x]", "eins")
    assert (ok, name) == (True, "Fazit A B x.md")
    ok, second = nextcloud.save_note(_NOTES, "gerald", "pw", "Fazit: A/B [x]", "zwei")
    assert ok and second != name
    assert sorted(dav.files.values()) == ["eins", "zwei"]
    assert all(u.startswith(_NOTES + "/Fazit%20A%20B%20x") for u in dav.files)


def test_save_note_reports_missing_parent_and_bad_login(monkeypatch):
    monkeypatch.setattr(nextcloud.requests, "request", _Dav(False, parent_exists=False))
    assert nextcloud.save_note(_NOTES, "gerald", "pw", "x", "y") == (
        False, "Ordner nicht gefunden (HTTP 409)")
    monkeypatch.setattr(nextcloud.requests, "request",
                        lambda *a, **k: type("R", (), {"status_code": 401})())
    assert nextcloud.save_note(_NOTES, "gerald", "pw", "x", "y")[0] is False
    assert nextcloud.save_note("file:///etc", "gerald", "pw", "x", "y")[0] is False


def test_note_route_exports_answer_and_followups_without_prompt(app_mod, monkeypatch):
    c = app_mod.app.test_client()
    with app_mod.db() as con:
        aid = con.execute(
            "INSERT INTO ai_analyses (kind,title,model,summary,ts,prompt,conversation) "
            "VALUES ('compare','A vs. B','claude-opus-5-5','zuletzt',1790000000,'GEHEIMER PROMPT',?)",
            (json.dumps([{"role": "user", "content": "GEHEIMER PROMPT"},
                         {"role": "assistant", "content": "Antwort"},
                         {"role": "user", "content": "Und der Pool?"},
                         {"role": "assistant", "content": "zuletzt"}]),)).lastrowid
    monkeypatch.setattr(app_mod, "load_config", lambda: {})
    assert c.post(f"/api/ai/history/{aid}/note", headers=ING).get_json()["error"] == "not_configured"

    dav = _Dav()
    monkeypatch.setattr(nextcloud.requests, "request", dav)
    monkeypatch.setattr(app_mod, "load_config", lambda: {
        "nc_notes_url": _NOTES, "nc_user": "gerald", "nc_app_password": "pw"})
    d = c.post(f"/api/ai/history/{aid}/note", headers=ING).get_json()
    assert d["saved"] and d["name"].endswith(" Vergleich A vs. B.md")
    md, = dav.files.values()
    assert md.startswith("---\ncreated: ") and 'modell: "Claude (claude-opus-5-5)"' in md
    assert "# Vergleich: A vs. B\n\nAntwort\n\n## Frage\n\nUnd der Pool?\n\nzuletzt\n" in md
    assert "GEHEIMER PROMPT" not in md
    assert c.post("/api/ai/history/99999/note", headers=ING).status_code == 404


def test_notes_url_keeps_password_only_on_same_server(app_mod):
    st = app_mod.settings_store
    if not st.crypto_ready():
        pytest.skip("cryptography fehlt")
    st.save({"nc_addressbook_url": "https://nc.example.com/x/", "nc_app_password": "pw"})
    st.save({"nc_notes_url": _NOTES})
    assert st.load()["nc_app_password"] == "pw"
    assert "nc_app_password" in st.save({"nc_notes_url": "https://boese.example/x"})
    assert not st.load().get("nc_app_password")


def test_destination_note_route(app_mod, monkeypatch):
    c = app_mod.app.test_client()
    with app_mod.db() as con:
        for table in ("climate", "guide"):
            con.execute(f"INSERT INTO {table} (giata,label,ts,model,data) "
                        "VALUES (133,'Mallorca',1790000000,'claude-opus-5-5','{}')")
    dav = _Dav()
    monkeypatch.setattr(nextcloud.requests, "request", dav)
    monkeypatch.setattr(app_mod, "load_config", lambda: {
        "nc_notes_url": _NOTES, "nc_user": "gerald", "nc_app_password": "pw"})
    body = {"markdown": "# Klimatabelle Mallorca\n"}
    d = c.post("/api/climate/133/note", headers=ING, json=body).get_json()
    assert d["name"].endswith(" Klimatabelle Mallorca.md")
    d = c.post("/api/guide/133/note", headers=ING, json=body).get_json()
    assert d["name"].endswith(" Reiseführer Mallorca.md")
    assert all('modell: "Claude (claude-opus-5-5)"' in t for t in dav.files.values())
    assert c.post("/api/guide/1/note", headers=ING, json=body).status_code == 404
    assert c.post("/api/guide/133/note", headers=ING, json={}).status_code == 400
    assert c.post("/api/trips/133/note", headers=ING, json=body).status_code in (404, 405)
