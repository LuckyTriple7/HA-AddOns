"""Backup als Datenbank-Kopie: Export, Ersetzen des kompletten Stands, Ablehnung
unbrauchbarer Dateien. Alte JSON-Backups prüfen die übrigen Backup-Tests."""
import io
import os
import sqlite3
import zipfile

import pytest

pytest.importorskip("flask")

from test_backup_completeness import ING, _URL, _fill, _make_app, source  # noqa: E402,F401


@pytest.fixture
def target(source, tmp_path, monkeypatch):   # noqa: F811
    """`source` gesichert, dann dieselbe App auf einer zweiten, eigenen Datenbank."""
    _fill(source)
    blob = source.app.test_client().get("/api/backup", headers=ING).data
    dump = _dump(source.DB_PATH)
    m = _make_app(tmp_path, monkeypatch, "ziel")
    monkeypatch.setattr(m, "BACKUP_DIR", str(tmp_path / "sicherung"))
    monkeypatch.setattr(m, "push_ha_sensors", lambda *a, **k: None)
    with m.db() as con:
        con.execute("INSERT INTO offers (id, url, label, created) VALUES (77,?,?,1)",
                    (_URL + "&x=1", "Nur hier"))
    return m, blob, dump


def _dump(path):
    con = sqlite3.connect(path)
    try:
        return {t: con.execute(f'SELECT * FROM "{t}"').fetchall() for (t,) in con.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    finally:
        con.close()


def _post(m, blob, **fields):
    return m.app.test_client().post(
        "/api/restore", headers=ING, data={"file": (io.BytesIO(blob), "b.zip"), **fields},
        content_type="multipart/form-data")


def _zip_db(path) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.write(str(path), "tuiwatch.db")
    return buf.getvalue()


def _changed_copy(blob, tmp_path, *sql) -> bytes:
    path = tmp_path / "geaendert.db"
    path.write_bytes(zipfile.ZipFile(io.BytesIO(blob)).read("tuiwatch.db"))
    con = sqlite3.connect(path)
    for s in sql:
        con.execute(s)
    con.commit()
    con.close()
    return _zip_db(path)


def test_replaces_everything_and_saves_the_old_state(target, tmp_path):
    m, blob, dump = target
    r = _post(m, blob, db="replace")
    assert r.status_code == 200, r.data
    d = r.get_json()
    assert d["replaced"] and d["added"] == 1 and d["trips"] == 1 and d["skipped"] == 0
    assert _dump(m.DB_PATH) == dump                       # jede Tabelle, jede Spalte, jede ID
    assert m.db().execute("PRAGMA journal_mode").fetchone()[0] == "wal"

    c = m.app.test_client()
    trip = c.get("/api/trips", headers=ING).get_json()["trips"][0]["id"]
    assert c.get(f"/api/trips/{trip}/pdf", headers=ING).status_code == 200
    att = c.get(f"/api/trips/{trip}", headers=ING).get_json()["attachments"][0]["id"]
    assert c.get(f"/api/trips/{trip}/attachments/{att}", headers=ING).status_code == 200

    # Die Sicherung enthält den Stand davor und lässt sich ihrerseits einspielen
    safety = tmp_path / "sicherung" / d["safety_backup"]
    assert _post(m, safety.read_bytes(), db="replace").status_code == 200
    with m.db() as con:
        assert [o["label"] for o in con.execute("SELECT label FROM offers")] == ["Nur hier"]


def test_needs_confirmation_and_keep_leaves_data_alone(target, tmp_path):
    m, blob, _ = target
    before = _dump(m.DB_PATH)
    r = _post(m, blob)
    assert r.status_code == 409 and r.get_json()["error"] == "confirm_replace"
    r = _post(m, blob, db="keep")
    assert r.status_code == 200 and "replaced" not in r.get_json()
    assert _dump(m.DB_PATH) == before
    assert not (tmp_path / "sicherung").exists()


@pytest.mark.parametrize("case", ["muell", "fremd", "trigger", "spalte_fehlt", "zu_gross"])
def test_unusable_database_changes_nothing(target, tmp_path, monkeypatch, case):
    m, blob, _ = target
    before = _dump(m.DB_PATH)
    if case == "muell":
        (tmp_path / "x").write_bytes(b"kein sqlite" * 500)
        bad = _zip_db(tmp_path / "x")
    elif case == "fremd":
        con = sqlite3.connect(tmp_path / "x")
        con.execute("CREATE TABLE notizen (id INTEGER)")
        con.commit()
        con.close()
        bad = _zip_db(tmp_path / "x")
    elif case == "trigger":
        bad = _changed_copy(blob, tmp_path, "CREATE TRIGGER t AFTER INSERT ON offers "
                                            "BEGIN DELETE FROM trips; END")
    elif case == "spalte_fehlt":
        bad = _changed_copy(blob, tmp_path, "ALTER TABLE price_history RENAME COLUMN price TO preis")
    else:
        bad = blob
        import backup_routes
        monkeypatch.setattr(backup_routes, "_RESTORE_MAX_DB_BYTES", 1000)
    r = _post(m, bad, db="replace")
    assert r.status_code == (413 if case == "zu_gross" else 400), r.data
    assert _dump(m.DB_PATH) == before


def test_older_schema_is_migrated(target, tmp_path):
    m, blob, _ = target
    old = _changed_copy(blob, tmp_path, "ALTER TABLE price_history DROP COLUMN vac_ok",
                        "DROP TABLE basket_levels")
    assert _post(m, old, db="replace").status_code == 200
    with m.db() as con:
        assert con.execute("SELECT price, vac_ok FROM price_history").fetchone()["price"] == 900.0
        assert con.execute("SELECT COUNT(*) FROM basket_levels").fetchone()[0] == 0


def test_foreign_addresses_are_dropped(target, tmp_path):
    m, blob, _ = target
    bad = _changed_copy(
        blob, tmp_path, "UPDATE offers SET image_url='http://127.0.0.1/x.png'",
        "INSERT INTO offers (url, created) VALUES ('http://192.168.1.1/admin', 1)")
    assert _post(m, bad, db="replace").get_json()["skipped"] == 1
    with m.db() as con:
        assert [tuple(o) for o in con.execute("SELECT url, image_url FROM offers")] == [(_URL, "")]


def test_waits_for_running_price_check(target):
    m, blob, _ = target
    before = _dump(m.DB_PATH)
    m._checking.add(77)
    r = _post(m, blob, db="replace")
    assert r.status_code == 409 and r.get_json()["error"] == "busy"
    assert _dump(m.DB_PATH) == before


def test_aborts_when_old_state_cannot_be_saved(target, tmp_path, monkeypatch):
    m, blob, _ = target
    before = _dump(m.DB_PATH)
    (tmp_path / "datei").write_text("x")
    monkeypatch.setattr(m, "BACKUP_DIR", str(tmp_path / "datei" / "unterordner"))
    r = _post(m, blob, db="replace")
    assert r.status_code == 500 and r.get_json()["error"] == "safety_backup"
    assert _dump(m.DB_PATH) == before


def test_backup_contains_wal_content(source):   # noqa: F811
    """Frisch geschriebene Zeilen stehen zuerst nur in der WAL-Datei."""
    _fill(source)
    assert os.path.getsize(source.DB_PATH + "-wal") > 0
    blob = source.app.test_client().get("/api/backup", headers=ING).data
    names = zipfile.ZipFile(io.BytesIO(blob)).namelist()
    assert "tuiwatch.db" in names and "data.json" not in names
    assert any(n.startswith("trips/") for n in names)
    assert any(n.startswith("attachments/") for n in names)
