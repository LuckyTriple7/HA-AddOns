"""Flask-Blueprint: Backup & Restore (ZIP mit Datenbank-Kopie + Reise-PDFs) inkl.
automatischem Wochen-Backup — ausgelagert aus app.py (Backlog #12, Wartbarkeit).

Geteilte Primitiven laufen über `import app as A` mit spätem Attribut-Zugriff
(monkeypatch-sicher, kein Import-Zyklus — Registrierung am Ende von app.py).
BACKUP_DIR bleibt bewusst in app.py (Tests patchen m.BACKUP_DIR).
"""
import io
import json
import os
import re
import sqlite3
import tempfile
import time
import zipfile
import zlib
from datetime import datetime
from pathlib import Path

from flask import Blueprint, jsonify, make_response, request

import atomic_io

import app as A

bp = Blueprint('backup', __name__)

_DB_MEMBER = 'tuiwatch.db'     # Name der Datenbank-Kopie im Backup-ZIP

# Nur noch für das Einspielen alter JSON-Backups (bis 0.122.1).
_BACKUP_META_KEYS = (
    'travel_dna', 'ai_usage_totals', 'ai_usage_today', 'ai_usage_month',
    'custom_prompt_advisor_enabled', 'custom_prompt_advisor_text',
    'custom_prompt_compare_enabled', 'custom_prompt_compare_text',
    'custom_prompt_summary_enabled', 'custom_prompt_summary_text',
    'custom_prompt_daytrip_enabled', 'custom_prompt_daytrip_text',
    'custom_prompt_region_compare_enabled', 'custom_prompt_region_compare_text',
    'custom_prompt_climate_enabled', 'custom_prompt_climate_text',
    'custom_prompt_guide_enabled', 'custom_prompt_guide_text',
    'ai_provider_active', 'packing_template',
)

# Verdichtete Barometer-Historie: Tabelle → gesicherte Spalten. Nur diese festen Namen
# gelangen in die SQL-Texte, nie etwas aus der Backup-Datei.
_BASKET_HISTORY = {
    'basket_levels': ('ts', 'day', 'basket', 'days_to_dep', 'n_hotels', 'p25', 'p50', 'p75'),
    'basket_troughs': ('ts', 'basket', 'region_giata', 'region', 'first_day', 'last_day',
                       'n_days', 'first_dte', 'last_dte', 'trough_day', 'trough_dte',
                       'trough_index', 'end_index', 'gain_pct', 'trough_p50',
                       'edge_start', 'censored'),
}


def _build_backup_zip(key_passphrase: str = '') -> bytes:
    """Baut das vollständige Backup-ZIP: tuiwatch.db (Kopie der kompletten Datenbank),
    settings.json und die Reise-PDFs unter trips/ und attachments/. Genutzt vom
    Download-Endpoint und vom automatischen Backup.

    Mit `key_passphrase` wandert zusätzlich der Schlüssel für die geheimen Felder
    mit ins Archiv — mit genau dieser Passphrase verpackt (scrypt + Fernet, siehe
    settings.export_key). Ohne ihn sind Tokens und Passwörter aus settings.json auf
    einem anderen System nicht lesbar."""
    buf = io.BytesIO()
    with tempfile.TemporaryDirectory(prefix='tuiwatch-', ignore_cleanup_errors=True) as tmp, \
            zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        copy = os.path.join(tmp, _DB_MEMBER)
        # VACUUM INTO liest einen festen Stand und ist damit auch während eines
        # Preis-Checks konsistent; die Datei selbst zu kopieren wäre es nicht (WAL).
        con = A.db()
        try:
            con.execute('VACUUM INTO ?', (copy,))
        finally:
            con.close()
        z.write(copy, _DB_MEMBER)
        # Einstellungen mitnehmen; der Schlüssel dazu nur, wenn oben eine
        # Passphrase übergeben wurde. Ohne ihn stehen Tokens und Passwörter im
        # Backup zwar verschlüsselt, sind auf einer frischen Installation aber
        # auch nicht mehr zu entschlüsseln und müssen neu eingetragen werden.
        sp = Path(A.SETTINGS_PATH)
        if sp.is_file():
            z.write(str(sp), 'settings.json')
        # Der Schlüssel geht nur auf ausdrücklichen Wunsch mit und nie im Klartext:
        # ohne die Passphrase ist die Datei wertlos. Das automatische Backup ruft
        # ohne Passphrase auf und bleibt damit wie bisher schlüsselfrei.
        if key_passphrase:
            z.writestr('settings.key.json', A.settings_store.export_key(key_passphrase))
        for folder, names in zip(('trips', 'attachments'), _pdf_names(copy)):
            for name in sorted(names):
                p = A._trip_pdf_path(name)
                if p and p.exists():
                    z.write(str(p), f'{folder}/{p.name}')
    return buf.getvalue()


def _pdf_names(path: str) -> tuple[set, set]:
    """Dateinamen der Reise-PDFs und der Anhänge, auf die eine Datenbankdatei verweist."""
    con = sqlite3.connect(path)
    try:
        return ({n for (n,) in con.execute('SELECT pdf_name FROM trips') if n},
                {n for (n,) in con.execute('SELECT filename FROM trip_attachments') if n})
    finally:
        con.close()


def _backup_response(data: bytes):
    resp = make_response(data)
    resp.headers['Content-Type'] = 'application/zip'
    resp.headers['Content-Disposition'] = (
        f'attachment; filename="tuiwatch-backup-{datetime.now().strftime("%Y%m%d")}.zip"')
    return resp


@bp.route('/api/backup', methods=['GET'])
def api_backup():
    """Vollständiges Backup als ZIP herunterladen (ohne Schlüssel)."""
    if (err := A._require_api()):
        return err
    return _backup_response(_build_backup_zip())


@bp.route('/api/backup', methods=['POST'])
def api_backup_with_key():
    """Backup inklusive verpacktem Schlüssel.

    Bewusst ein eigener POST-Endpunkt statt eines Parameters am GET: eine
    Passphrase hat in einer URL nichts verloren (Proxy-Logs, Browser-Verlauf).
    Und weil der Schlüssel das Add-on verlässt, gilt dieselbe Passwort-Bestätigung
    wie bei /api/settings/key/export.
    """
    if (err := A._require_api()):
        return err
    body = request.get_json(silent=True) or {}
    if (gate := A._key_gate_check(body.get('password'))):
        return gate
    try:
        data = _build_backup_zip(str(body.get('passphrase') or ''))
    except ValueError as e:
        return A._key_error(e)
    A.log.info("Backup mit verpacktem Schlüssel erzeugt")
    return _backup_response(data)


# Obergrenzen für ein hochgeladenes Restore-Archiv. `MAX_CONTENT_LENGTH` begrenzt
# nur die **komprimierte** Uploadgröße — ein stark komprimiertes ZIP im erlaubten
# Rahmen kann sich beim Entpacken auf ein Vielfaches aufblähen und den Add-on-
# Container über den Speicher abschießen. Die Werte sind großzügig gegenüber einem
# echten Backup und trotzdem eine harte Schranke.
_RESTORE_MAX_UPLOAD_BYTES = 128 * 1024 * 1024   # das ZIP selbst, samt aller Reise-PDFs
_RESTORE_MAX_MEMBERS = 2000                     # Dateien im Archiv
_RESTORE_MAX_TOTAL_BYTES = 256 * 1024 * 1024    # entpackt, über alle Mitglieder
# data.json ist rund doppelt so groß wie die Datenbank: mit den früheren 32 MB ließ sich
# schon das eigene Backup einer 16-MB-Datenbank nicht mehr einspielen.
_RESTORE_MAX_JSON_BYTES = 192 * 1024 * 1024     # data.json bzw. settings.json einzeln
_RESTORE_MAX_KEY_BYTES = 64 * 1024              # settings.key.json (real: wenige hundert Byte)
_RESTORE_MAX_DB_BYTES = 2 * 1024 * 1024 * 1024  # tuiwatch.db; landet auf der Platte, nicht im RAM


def _zip_member_bytes(zf: zipfile.ZipFile, info: zipfile.ZipInfo, limit: int,
                      budget: list):
    """Ein ZIP-Mitglied lesen, begrenzt auf `limit` Bytes und auf das verbleibende
    Gesamtbudget. Rückgabe `(blob, grund)`:

    - `(bytes, None)` — gelesen, `budget` ist um die gelesene Menge verringert.
    - `(None, 'member')` — nur diese Datei sprengt ihr Einzel-Limit. Der Aufrufer
      überspringt sie; der Rest der Wiederherstellung bleibt brauchbar.
    - `(None, 'total')` — das Gesamtbudget ist erschöpft. Dann stimmt etwas mit dem
      Archiv als Ganzem nicht und der Aufrufer bricht ab. Welche der beiden Grenzen
      zuerst gegriffen hat, entscheidet `limit <= budget[0]`.
    - `(None, 'unreadable')` — defektes Mitglied, wird übersprungen.

    `info.file_size` wird bewusst **nicht** als Prüfung benutzt: der Wert steht im
    Archiv-Header und ist damit vom Hochladenden gesetzt. Stattdessen wird hart
    `cap + 1` Bytes gelesen und bei Überlänge verworfen — was tatsächlich im
    Speicher landet, ist so unabhängig von den Angaben im Archiv gedeckelt.

    `budget` ist eine Ein-Element-Liste mit den noch erlaubten Gesamt-Bytes. Ohne
    diese Summe könnte ein Archiv das Einzel-Limit beliebig oft ausschöpfen."""
    cap = max(min(limit, budget[0]), 0)
    try:
        with zf.open(info) as fh:
            blob = fh.read(cap + 1)
    except (zipfile.BadZipFile, OSError, EOFError, ValueError) as e:
        A.log.warning("Wiederherstellung: %s nicht lesbar (%s)", info.filename, e)
        return None, 'unreadable'
    if len(blob) > cap:
        return None, ('member' if limit <= budget[0] else 'total')
    budget[0] -= len(blob)
    return blob, None


AUTO_BACKUP_INTERVAL = 7 * 86400   # wöchentlich
_SAFETY_BACKUPS_KEEP = 5           # Sicherungen, die vor einem Restore entstehen


def _write_backup(prefix: str, keep: int) -> str:
    """Schreibt ein Backup-ZIP nach A.BACKUP_DIR und behält nur die letzten `keep`
    mit demselben `prefix`. Rückgabe: Dateiname."""
    base = Path(A.BACKUP_DIR)
    base.mkdir(parents=True, exist_ok=True)
    target = base / f"{prefix}-{datetime.now():%Y%m%d-%H%M%S}.zip"
    target.write_bytes(_build_backup_zip())
    keep = max(1, keep)
    # Rotation: nur eigene, exakt passende Backup-Dateien anfassen
    own = re.compile(re.escape(prefix) + r'-\d{8}-\d{6}\.zip')
    old = sorted(p for p in base.glob(f'{prefix}-*.zip') if own.fullmatch(p.name))
    for p in old[:-keep]:
        try:
            p.unlink()
        except OSError as e:
            A.log.warning("Altes Backup %s nicht löschbar: %s", p.name, e)
    A.log.info("Backup geschrieben: %s (%d behalten)", target.name, min(len(old), keep))
    return target.name


def _run_auto_backup(keep: int) -> None:
    """Wochen-Backup. So überlebt die Historie (Angebote, Reisen, Suchen) auch eine
    Neuinstallation des Add-ons — /addon_config wird dabei nicht gelöscht."""
    _write_backup('tuiwatch-backup', keep)


def _maybe_auto_backup() -> None:
    """Legt höchstens 1×/Woche ein Backup unter /addon_config/backups ab (falls aktiviert).
    War das Add-on am Stichtag aus, wird beim nächsten Poll nachgeholt."""
    cfg = A.load_config()
    if not cfg.get('auto_backup', True):
        return
    try:
        last = int(A._meta_get('last_auto_backup', 0) or 0)
    except (TypeError, ValueError):
        last = 0
    if time.time() - last < AUTO_BACKUP_INTERVAL:
        return
    try:
        keep = int(cfg.get('auto_backup_keep', 5) or 5)
    except (TypeError, ValueError):
        keep = 5
    try:
        _run_auto_backup(keep)
        A._meta_set('last_auto_backup', str(int(time.time())))
    except Exception as e:
        A.log.error("Auto-Backup fehlgeschlagen: %s", e)


def _restore_offer(con, it: dict, ocols: set, existing_urls: set) -> str:
    """Ein Angebot aus dem Backup einspielen (nicht-destruktiv, Upsert per URL).
    Rückgabe: 'added' | 'skipped'; bei 'added' werden Verlauf & Marker mitgeschrieben."""
    def _price(v):
        try:
            return float(v) if v not in (None, '', 0) else None
        except (TypeError, ValueError):
            return None
    url = (it.get('url') or '').strip()
    if not A._valid_tui_url(url) or url in existing_urls:
        return 'skipped'
    # Werte NUR aus der festen Spalten-Whitelist übernehmen (Spaltennamen sind Code-
    # Konstanten, nie aus den Daten), sicherheitskritische Felder bereinigen.
    row = {c: it.get(c) for c in A._OFFER_RESTORE_COLS if c in ocols}
    row['url'] = url
    row['label'] = (it.get('label') or '').strip()
    row['hotel'] = (it.get('hotel') or A.hotel_from_url(url) or '')
    if 'target_price' in row:
        row['target_price'] = _price(it.get('target_price'))
    if 'booked_price' in row:
        row['booked_price'] = _price(it.get('booked_price'))
    if 'image_url' in row:
        img = (it.get('image_url') or '').strip()
        row['image_url'] = img if A._valid_img_url(img) else ''
    row['paused'] = 1 if it.get('paused') else 0
    row['archived'] = 1 if it.get('archived') else 0
    for flag in ('history_only', 'notify_muted', 'notify_calendar_muted'):
        if flag in row:
            row[flag] = 1 if it.get(flag) else 0
    # Zuordnung zu einer „Fuer andere“-Liste. Schema-Invariante:
    # is_foreign=1 <=> foreign_list<>'' (siehe app.py). Laengen wie beim Anlegen
    # ueber die Oberflaeche kappen, damit ein manipuliertes Backup keine
    # ellenlangen Listennamen in die Datenbank schreibt.
    if 'foreign_list' in row:
        flist = str(it.get('foreign_list') or '').strip()[:A.FOREIGN_LIST_MAXLEN]
        row['foreign_list'] = flist
        if 'foreign_icon' in row:
            row['foreign_icon'] = (str(it.get('foreign_icon') or '').strip()
                                   [:A.FOREIGN_ICON_MAXLEN] if flist else '')
        if 'is_foreign' in row:
            row['is_foreign'] = 1 if flist else 0
    elif 'is_foreign' in row:
        row['is_foreign'] = 1 if it.get('is_foreign') else 0
    row['created'] = int(it.get('created') or time.time())
    # Spaltenliste ausschließlich aus der Konstante (feste Reihenfolge, keine Nutzerdaten)
    cols = [c for c in A._OFFER_RESTORE_COLS if c in row]
    try:
        cur = con.execute(
            f"INSERT INTO offers ({', '.join(cols)}) VALUES ({', '.join('?' for _ in cols)})",
            [row[c] for c in cols])
    except sqlite3.IntegrityError:
        return 'skipped'
    oid = cur.lastrowid
    existing_urls.add(url)
    for h in (it.get('history') or []):
        if not isinstance(h, dict):
            continue
        # Preis-Split und vac_ok kommen erst ab Backup-Version 8 mit; ältere
        # Backups liefern dort schlicht None, was der Spalten-Semantik entspricht
        # („nicht erhoben" bzw. „unbekannt").
        con.execute(
            'INSERT INTO price_history (offer_id, ts, price, old_price, discount, '
            'available, ok, note, price_hotel, price_flight_out, price_flight_ret, '
            'vac_ok) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            (oid, int(h.get('ts') or 0), h.get('price'), h.get('old_price'),
             h.get('discount'), h.get('available'),
             1 if h.get('ok') else 0, (h.get('note') or ''),
             h.get('price_hotel'), h.get('price_flight_out'), h.get('price_flight_ret'),
             h.get('vac_ok')))
    for e in (it.get('events') or []):
        if not isinstance(e, dict) or not e.get('type'):
            continue
        con.execute('INSERT INTO offer_events (offer_id, ts, type, text) VALUES (?,?,?,?)',
                    (oid, int(e.get('ts') or 0), str(e.get('type')), (e.get('text') or '')))
    for c in (it.get('calendar_history') or []):
        if not isinstance(c, dict) or not c.get('travel_date') or c.get('price') is None:
            continue
        con.execute(
            'INSERT INTO calendar_history (offer_id, travel_date, ts, price) VALUES (?,?,?,?)',
            (oid, str(c['travel_date']), int(c.get('ts') or 0), c['price']))
    # Die Historie kommt hier direkt aus dem Backup, an _store_calendar_snapshot()
    # vorbei — offers.calendar_last_move_ts muss deshalb neu gerechnet werden,
    # sonst bliebe das Kalender-Signal fuer wiederhergestellte Angebote stumm.
    A._recalc_last_move_ts(con, oid)
    A._stats_cache_drop(oid)           # Zeilen kamen am Poller vorbei dazu
    return oid


def _prepare_db(path: str, scratch: str) -> int:
    """Hochgeladene Datenbankdatei prüfen und auf den heutigen Schema-Stand bringen,
    bevor irgendetwas an der laufenden Datenbank geschieht. Wirft ValueError oder
    sqlite3.Error, wenn die Datei kein brauchbares TUIWatch-Backup ist.
    Rückgabe: Zahl der verworfenen Angebote (unzulässige Adresse)."""
    con = sqlite3.connect(path)
    try:
        con.execute('PRAGMA trusted_schema=OFF')
        if con.execute('PRAGMA quick_check(1)').fetchone()[0] != 'ok':
            raise ValueError('quick_check')
        # TUIWatch legt weder Trigger noch Views oder virtuelle Tabellen an; in einer
        # fremden Datei wären sie Code, der bei jedem späteren Schreiben mitliefe.
        schema = con.execute('SELECT type, name, sql FROM sqlite_master').fetchall()
        if any(t in ('trigger', 'view') or re.match(r'\s*CREATE\s+VIRTUAL', sql or '', re.I)
               for t, _, sql in schema):
            raise ValueError('schema')
        if not {'offers', 'price_history', 'trips'} <= {n for t, n, _ in schema if t == 'table'}:
            raise ValueError('tables')
    finally:
        con.close()
    A.init_db(path)
    # Vergleich mit einer frisch angelegten Datenbank: fehlt danach noch eine Spalte,
    # liefen Abfragen nach dem Einspielen ins Leere.
    A.init_db(scratch)
    ref, con = A.db(scratch), A.db(path)
    try:
        for (table,) in ref.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
            if not set(A._table_columns(ref, table)) <= set(A._table_columns(con, table)):
                raise ValueError('columns')
        # Dieselben Adress-Prüfungen wie beim Anlegen: diese Felder ruft der Server ab
        # bzw. bindet sie als Bild ein.
        rows = con.execute('SELECT id, url, image_url FROM offers').fetchall()
        bad = [(r['id'],) for r in rows if not A._valid_tui_url(r['url'])]
        with con:
            con.executemany('DELETE FROM offers WHERE id=?', bad)
            con.executemany("UPDATE offers SET image_url='' WHERE id=?",
                            [(r['id'],) for r in rows
                             if r['image_url'] and not A._valid_img_url(r['image_url'])])
        return len(bad)
    finally:
        ref.close()
        con.close()


def _offer_jobs_running() -> bool:
    """Läuft gerade ein Abruf, der sein Ergebnis unter einer Angebots-Nummer ablegt?
    Nach dem Tausch der Datenbank kann dieselbe Nummer ein anderes Hotel meinen.
    Aufrufer hält `A._checking_lock`."""
    states = (A._compare_state, A._calendar_state, A._nights_state, A._check24_state)
    return bool(A._checking) or any(
        v.get('status') == 'running' for st in states for v in list(st.values()))


def _replace_db(zf: zipfile.ZipFile, pdfs: dict, att_pdfs: dict):
    """Ersetzt die laufende Datenbank durch die Kopie aus dem Archiv.
    Rückgabe `(ergebnis, None)` oder `(None, fehler_antwort)`; im Fehlerfall ist die
    laufende Datenbank unverändert."""
    busy = (jsonify({'error': 'busy'}), 409)
    with A._checking_lock:
        if _offer_jobs_running():
            return None, busy
    with tempfile.TemporaryDirectory(prefix='tuiwatch-', ignore_cleanup_errors=True) as tmp:
        path = os.path.join(tmp, _DB_MEMBER)
        try:
            left = _RESTORE_MAX_DB_BYTES
            with zf.open(_DB_MEMBER) as src, open(path, 'wb') as out:
                while chunk := src.read(1024 * 1024):
                    left -= len(chunk)
                    if left < 0:
                        A.log.warning("Wiederherstellung abgelehnt: Datenbank über %d Bytes",
                                      _RESTORE_MAX_DB_BYTES)
                        return None, (jsonify({'error': 'too_large'}), 413)
                    out.write(chunk)
            dropped = _prepare_db(path, os.path.join(tmp, 'leer.db'))
        except (zipfile.BadZipFile, zlib.error, EOFError, ValueError, sqlite3.Error) as e:
            A.log.warning("Wiederherstellung abgelehnt: Datenbank im Backup unbrauchbar (%s)", e)
            return None, (jsonify({'error': 'invalid'}), 400)
        try:
            safety = _write_backup('tuiwatch-vor-restore', _SAFETY_BACKUPS_KEEP)
        except (OSError, sqlite3.Error) as e:
            A.log.error("Wiederherstellung abgebrochen: aktueller Stand nicht sicherbar (%s)", e)
            return None, (jsonify({'error': 'safety_backup'}), 500)
        # Die Sperre hält neue Preis-Checks an, bis der Tausch durch ist. Die
        # backup-API schreibt alles in einer Transaktion: ganz oder gar nicht.
        src, dst = sqlite3.connect(path), sqlite3.connect(A.DB_PATH, timeout=15)
        try:
            with A._checking_lock:
                if _offer_jobs_running():
                    return None, busy
                src.backup(dst)
        except sqlite3.Error as e:
            A.log.error("Wiederherstellung fehlgeschlagen, Datenbank unverändert: %s", e)
            return None, (jsonify({'error': 'failed'}), 500)
        finally:
            src.close()
            dst.close()
        Path(A.TRIPS_DIR).mkdir(parents=True, exist_ok=True)
        for names, blobs in zip(_pdf_names(path), (pdfs, att_pdfs)):
            for name in names & blobs.keys():
                p = A._trip_pdf_path(name)
                if p:
                    p.write_bytes(blobs[name])
    # Alles, was im Speicher an Angebots-Nummern oder alten Messwerten hängt.
    for cache in (A._compare_state, A._calendar_state, A._nights_state, A._check24_state,
                  A._cheaper_notified, A._fail_notified, A._vac_notified,
                  A._booking_score_cache, A._region_outlook_cache, A._calendar_outlook_cache):
        cache.clear()
    A._stats_cache_drop()
    A.market_basket._invalidate_curve()
    with A.db() as con:
        offers_n = con.execute('SELECT COUNT(*) FROM offers').fetchone()[0]
        trips_n = con.execute('SELECT COUNT(*) FROM trips').fetchone()[0]
    A._spawn(A.push_ha_sensors)
    A.log.info("Wiederherstellung: Datenbank ersetzt — %d Angebote, %d Reisen, %d verworfen; "
               "vorheriger Stand in %s", offers_n, trips_n, dropped, safety)
    return {'replaced': True, 'added': offers_n, 'trips': trips_n, 'skipped': dropped,
            'safety_backup': safety}, None


def _restore_key_and_settings(key_raw: bytes | None, settings_raw: bytes | None) -> dict:
    """Schlüssel und settings.json aus dem Archiv übernehmen; Passwort-Bestätigungen
    hat der Aufrufer bereits geprüft. Rückgabe: Felder für die Antwort."""
    # Schlüssel zuerst: erst mit ihm sind die geheimen Felder aus settings.json
    # überhaupt lesbar. Ohne Passphrase bleibt er im Archiv liegen — ohne sie ist
    # er ohnehin nicht zu öffnen.
    key_restored, key_error = False, ''
    if key_raw:
        passphrase = request.form.get('passphrase') or ''
        if not passphrase:
            key_error = 'passphrase_missing'
            A.log.warning("Wiederherstellung: Schlüssel im Archiv, aber keine Passphrase angegeben")
        else:
            try:
                readable = A.settings_store.import_key(
                    key_raw, passphrase, overwrite=request.form.get('replace_key') == '1')
                key_restored = True
                A.log.info("Wiederherstellung: Schlüssel übernommen — %d Zugangsdaten lesbar",
                           readable)
            except ValueError as e:
                # Feste Literale statt str(e): aus einer Ausnahme darf kein Text
                # nach außen gehen (wie in app._key_error).
                code = e.args[0] if e.args else ''
                key_error = (code if code in ('wrong_passphrase', 'invalid_file', 'exists',
                                              'crypto_unavailable') else 'invalid')
                A.log.warning("Wiederherstellung: Schlüssel nicht übernommen (%s)", key_error)
            except OSError as e:
                key_error = 'write_failed'
                A.log.warning("Wiederherstellung: Schlüssel nicht schreibbar: %s", e)

    # Einstellungen: standardmäßig nicht-destruktiv, eine vorhandene settings.json
    # bleibt stehen. Bis 0.113.6 war das eine Sackgasse — `migrate()` legt die Datei
    # beim allerersten Start an, also existierte sie auf einer frischen Installation
    # immer und der Restore sprang still darüber hinweg. Deshalb jetzt: der
    # Übersprung wird gemeldet (Log + `options_skipped`), und mit
    # `replace_settings=1` lässt er sich gezielt überstimmen.
    settings_restored, settings_skipped = False, False
    if settings_raw:
        replace = request.form.get('replace_settings') == '1'
        if A.settings_store.exists() and not replace:
            settings_skipped = True
            A.log.warning("Wiederherstellung: Einstellungen NICHT übernommen — es liegt bereits "
                          "eine settings.json (Wiederholung mit „Einstellungen ersetzen“)")
        else:
            try:
                json.loads(settings_raw.decode('utf-8'))   # muss valides JSON sein
                # atomar wie settings._write(); ein Abbruch hier darf keine halbe
                # settings.json hinterlassen
                atomic_io.write_bytes(A.SETTINGS_PATH, settings_raw, mode=0o600)
                A.settings_store.reset_cache()
                A._settings_changed()
                settings_restored = True
                A.log.info("Wiederherstellung: Einstellungen aus dem Backup übernommen")
            except (ValueError, UnicodeDecodeError, OSError) as e:
                A.log.warning("Einstellungen aus dem Backup nicht übernommen: %s", e)
    return {'options_restored': settings_restored,
            'options_skipped': settings_skipped,
            'key_in_archive': bool(key_raw),
            'key_restored': key_restored,
            'key_error': key_error}


@bp.route('/api/restore', methods=['POST'])
def api_restore():
    """Wiederherstellung aus einem Backup.

    - ZIP mit Datenbank-Kopie: **ersetzt** den kompletten Stand, der bisherige wird
      vorher gesichert. Verlangt `db=replace`, sonst kommt 409 `confirm_replace`.
      `db=keep` lässt die Datenbank stehen — damit laufen die Rückfragen zu Schlüssel
      und Einstellungen, ohne ein zweites Mal zu ersetzen.
    - ZIP mit data.json (bis 0.122.1) oder reines JSON: nicht-destruktiv, Bestehendes
      bleibt, Fehlendes wird ergänzt (Upsert per URL / Buchungsnummer / Name)."""
    if (err := A._require_api()):
        return err
    # Der allgemeine Upload-Deckel gilt einer einzelnen PDF, hier kommen alle auf einmal.
    request.max_content_length = _RESTORE_MAX_UPLOAD_BYTES
    up = request.files.get('file')
    raw = up.read() if up is not None else None
    pdfs: dict[str, bytes] = {}
    att_pdfs: dict[str, bytes] = {}
    settings_raw: bytes | None = None
    key_raw: bytes | None = None
    data = None
    if raw:
        if raw[:2] == b'PK':                       # ZIP-Archiv
            budget = [_RESTORE_MAX_TOTAL_BYTES]
            try:
                zf = zipfile.ZipFile(io.BytesIO(raw))
                members = [i for i in zf.infolist() if not i.is_dir()]
                if len(members) > _RESTORE_MAX_MEMBERS:
                    A.log.warning("Wiederherstellung abgelehnt: %d Dateien im Archiv "
                                  "(erlaubt: %d)", len(members), _RESTORE_MAX_MEMBERS)
                    return jsonify({'error': 'too_large'}), 413
                db_copy = _DB_MEMBER in zf.namelist()
                if db_copy:
                    if request.form.get('db') not in ('replace', 'keep'):
                        return jsonify({'error': 'confirm_replace'}), 409
                else:
                    blob, why = _zip_member_bytes(zf, zf.getinfo('data.json'),
                                                  _RESTORE_MAX_JSON_BYTES, budget)
                    if blob is None:
                        A.log.warning("Wiederherstellung abgelehnt: data.json zu groß (%s)", why)
                        return jsonify({'error': 'too_large'}), 413
                    data = json.loads(blob.decode('utf-8'))
            except (zipfile.BadZipFile, KeyError, ValueError, UnicodeDecodeError):
                return jsonify({'error': 'invalid'}), 400
            for info in members:
                name = info.filename
                if name.startswith('trips/') or name.startswith('attachments/'):
                    base = Path(name).name
                    if not base.lower().endswith('.pdf'):
                        continue
                    blob, why = _zip_member_bytes(zf, info, A.MAX_PDF_BYTES, budget)
                elif name == 'settings.json':
                    blob, why = _zip_member_bytes(zf, info, _RESTORE_MAX_JSON_BYTES, budget)
                elif name == 'settings.key.json':
                    # Die Exportdatei ist wenige hundert Byte gross; alles darueber
                    # ist keine Schluesseldatei und wird gar nicht erst gelesen.
                    blob, why = _zip_member_bytes(zf, info, _RESTORE_MAX_KEY_BYTES, budget)
                else:
                    continue
                if why == 'total':
                    # Nicht nur diese Datei ist zu groß, das Archiv sprengt insgesamt
                    # den Rahmen. Weiterlesen hieße, dem Archiv beim Vollaufen des
                    # Speichers zuzusehen — hier ist Schluss.
                    A.log.warning("Wiederherstellung abgelehnt: entpackter Inhalt über "
                                  "%d Bytes (bei %s)", _RESTORE_MAX_TOTAL_BYTES, name)
                    return jsonify({'error': 'too_large'}), 413
                if blob is None:
                    # Einzelne zu große oder defekte Datei: überspringen statt das
                    # ganze Backup zu verwerfen — der Rest ist weiterhin brauchbar.
                    A.log.warning("Wiederherstellung: %s übersprungen (%s)", name, why)
                    continue
                if name == 'settings.json':
                    settings_raw = blob
                elif name == 'settings.key.json':
                    key_raw = blob
                elif name.startswith('trips/'):
                    pdfs[Path(name).name] = blob
                else:
                    att_pdfs[Path(name).name] = blob
            # Ein Schluessel im Archiv ueberschreibt gleich den lokalen: dafuer gilt
            # dieselbe Passwort-Bestaetigung wie bei /api/settings/key/import, und
            # zwar hier — bevor irgendetwas in die Datenbank geschrieben wurde.
            if key_raw and (gate := A._key_gate_check(request.form.get('password'))):
                return gate
            # Vorhandene Einstellungen ersetzen heißt auch: verschlüsselte Tokens
            # samt Zieladressen austauschen — damit ließe sich die Bindung
            # Adresse ↔ Geheimnis (settings.save) umgehen. Deshalb dasselbe Tor.
            if (settings_raw and request.form.get('replace_settings') == '1'
                    and (gate := A._key_gate_check(request.form.get('password')))):
                return gate
            if db_copy:
                result: dict = {'added': 0, 'skipped': 0}
                if request.form.get('db') == 'replace':
                    result, failed = _replace_db(zf, pdfs, att_pdfs)
                    if failed:
                        return failed
                return jsonify({**result, **_restore_key_and_settings(key_raw, settings_raw)})
        else:                                       # hochgeladene JSON-Datei
            try:
                data = json.loads(raw.decode('utf-8'))
            except (ValueError, UnicodeDecodeError):
                return jsonify({'error': 'invalid'}), 400
    else:
        data = request.get_json(silent=True)

    if isinstance(data, list):                      # ganz altes Format = reine Angebotsliste
        data = {'offers': data}
    if not isinstance(data, dict) or not isinstance(data.get('offers', []), list):
        return jsonify({'error': 'invalid'}), 400

    offers = data.get('offers') or []
    trips = data.get('trips') or []
    searches = data.get('saved_searches') or []
    trip_attachments = data.get('trip_attachments') or []
    packing_items = data.get('trip_packing_items') or []
    ai_analyses = data.get('ai_analyses') or []
    meta = data.get('meta') or {}
    price_moves = data.get('price_moves') or []
    basket_moves = data.get('basket_moves') or []   # erst ab Backup-Version 7 nutzbar
    climate = data.get('climate') or []             # erst ab Backup-Version 8
    guide = data.get('guide') or []
    shares = data.get('shares') or []
    share_comments = data.get('share_comments') or []
    aktionscodes = data.get('aktionscodes') or []   # erst ab Backup-Version 9
    added, skipped, new_ids = 0, 0, []
    trips_n, searches_n, attachments_n, packing_n, ai_n, settings_n, moves_n = 0, 0, 0, 0, 0, 0, 0
    basket_n = shares_n = comments_n = aktion_n = 0
    climate_n = {'climate': 0, 'guide': 0}
    with A.db() as con:
        ocols = set(A._table_columns(con, 'offers'))
        existing_urls = {r['url'] for r in con.execute('SELECT url FROM offers').fetchall()}
        for it in offers:
            if not isinstance(it, dict):
                skipped += 1
                continue
            res = _restore_offer(con, it, ocols, existing_urls)
            if res == 'skipped':
                skipped += 1
            else:
                added += 1
                if not it.get('archived'):
                    new_ids.append(res)             # archivierte nicht sofort prüfen
        # Position der Reise im Backup -> ihre ID in dieser Datenbank. Anhänge und
        # Packlisten hängen daran; ohne diese Zuordnung wären sie nur über die
        # Buchungsnummer zu finden und Reisen ohne Nummer gingen leer aus.
        trip_id_by_ref: dict[int, int] = {}
        if isinstance(trips, list) and trips:
            Path(A.TRIPS_DIR).mkdir(parents=True, exist_ok=True)
            for ref, t in enumerate(trips):
                if not isinstance(t, dict):
                    continue
                pdf_name = (t.get('pdf_name') or '').strip()
                if pdf_name and pdf_name in pdfs:
                    p = A._trip_pdf_path(pdf_name)
                    if p:
                        p.write_bytes(pdfs[pdf_name])
                vals = [int(t.get(c) or time.time()) if c == 'created' else t.get(c)
                        for c in A._TRIP_COLUMNS]
                booking = (t.get('booking_code') or '').strip()
                ex = (con.execute('SELECT id FROM trips WHERE booking_code=?', (booking,)).fetchone()
                      if booking else None)
                if ex:
                    con.execute('UPDATE trips SET '
                                + ', '.join(f'{c}=?' for c in A._TRIP_COLUMNS)
                                + ' WHERE id=?', vals + [ex['id']])
                    trip_id_by_ref[ref] = ex['id']
                    trips_n += 1
                    continue
                try:
                    cur = con.execute(
                        f"INSERT INTO trips ({', '.join(A._TRIP_COLUMNS)}) "
                        f"VALUES ({', '.join('?' for _ in A._TRIP_COLUMNS)})", vals)
                    trip_id_by_ref[ref] = cur.lastrowid
                    trips_n += 1
                except sqlite3.IntegrityError:
                    pass

        def _trip_id_for(row: dict):
            """Reise zu einem Anhang/Packlisten-Eintrag finden: erst über die
            Position im selben Backup (ab Version 8, funktioniert auch ohne
            Buchungsnummer), sonst über die Buchungsnummer wie in älteren
            Backups."""
            ref = row.get('trip_ref')
            if isinstance(ref, int) and ref in trip_id_by_ref:
                return trip_id_by_ref[ref]
            booking = (row.get('booking_code') or '').strip()
            if not booking:
                return None
            hit = con.execute('SELECT id FROM trips WHERE booking_code=?',
                              (booking,)).fetchone()
            return hit['id'] if hit else None
        if isinstance(trip_attachments, list) and trip_attachments:
            Path(A.TRIPS_DIR).mkdir(parents=True, exist_ok=True)
            for a in trip_attachments:
                if not isinstance(a, dict):
                    continue
                filename = (a.get('filename') or '').strip()
                orig_name = (a.get('orig_name') or '').strip()
                if not filename or not orig_name:
                    continue
                trip_id = _trip_id_for(a)
                if trip_id is None:
                    continue
                exists = con.execute(
                    'SELECT id FROM trip_attachments WHERE trip_id=? AND filename=?',
                    (trip_id, filename)).fetchone()
                if exists:
                    continue
                if filename in att_pdfs:
                    p = A._trip_pdf_path(filename)
                    if p:
                        p.write_bytes(att_pdfs[filename])
                con.execute(
                    'INSERT INTO trip_attachments (trip_id, filename, orig_name, created) '
                    'VALUES (?,?,?,?)',
                    (trip_id, filename, orig_name, int(a.get('created') or time.time())))
                attachments_n += 1
        if isinstance(packing_items, list) and packing_items:
            for pi in packing_items:
                if not isinstance(pi, dict):
                    continue
                category = (pi.get('category') or '').strip()
                label = (pi.get('label') or '').strip()
                if not category or not label:
                    continue
                trip_id = _trip_id_for(pi)
                if trip_id is None:
                    continue
                exists = con.execute(
                    'SELECT id FROM trip_packing_items WHERE trip_id=? AND category=? AND label=?',
                    (trip_id, category, label)).fetchone()
                if exists:
                    continue
                con.execute(
                    'INSERT INTO trip_packing_items (trip_id, category, label, checked, created) '
                    'VALUES (?,?,?,?,?)',
                    (trip_id, category, label, 1 if pi.get('checked') else 0, int(time.time())))
                con.execute('UPDATE trips SET packing_seeded=1 WHERE id=?', (trip_id,))
                packing_n += 1
        if isinstance(searches, list):
            for s in searches:
                if not isinstance(s, dict):
                    continue
                name = (s.get('name') or '').strip()
                if not name:
                    continue
                payload = s.get('payload')
                if not isinstance(payload, str):
                    payload = json.dumps(payload or {}, ensure_ascii=False)
                ts = int(s.get('ts') or time.time())
                watch = 1 if s.get('watch') else 0
                max_price = s.get('max_price')
                try:
                    max_price = float(max_price) if max_price not in (None, '') else None
                except (TypeError, ValueError):
                    max_price = None
                seen = s.get('seen') if isinstance(s.get('seen'), str) else '{}'
                try:
                    check_hours = int(s.get('check_hours') or 0) or None
                except (TypeError, ValueError):
                    check_hours = None
                hits = s.get('hits') if isinstance(s.get('hits'), str) else '[]'
                last_checked = s.get('last_checked')
                ex = con.execute('SELECT id, watch FROM saved_searches WHERE name=?',
                                 (name,)).fetchone()
                if ex:
                    con.execute('UPDATE saved_searches SET payload=?, ts=? WHERE id=?',
                                (payload, ts, ex['id']))
                    # Ein hier bereits laufendes Abo bleibt unangetastet: `seen` aus
                    # einem älteren Backup würde sonst schon gemeldete Hotels erneut
                    # melden. Nur ein lokal abgeschaltetes Abo nimmt die Einstellung
                    # aus dem Backup an — sonst wäre das Abo nach einem Restore auf
                    # einer frischen Installation stillschweigend aus.
                    if not ex['watch'] and watch:
                        con.execute('UPDATE saved_searches SET watch=?, max_price=?, '
                                    'last_checked=?, seen=?, hits=?, check_hours=? WHERE id=?',
                                    (watch, max_price, last_checked, seen, hits, check_hours,
                                     ex['id']))
                else:
                    con.execute('INSERT INTO saved_searches (name, payload, ts, watch, '
                                'max_price, last_checked, seen, hits, check_hours) '
                                'VALUES (?,?,?,?,?,?,?,?,?)',
                                (name, payload, ts, watch, max_price, last_checked, seen, hits,
                                 check_hours))
                    searches_n += 1
        if isinstance(ai_analyses, list) and ai_analyses:
            for a in ai_analyses:
                if not isinstance(a, dict):
                    continue
                kind = (a.get('kind') or '').strip()
                title = (a.get('title') or '').strip()
                ts = a.get('ts')
                if not kind or not title or ts is None:
                    continue
                exists = con.execute(
                    'SELECT id FROM ai_analyses WHERE kind=? AND title=? AND ts=?',
                    (kind, title, ts)).fetchone()
                if exists:
                    continue
                # Die offer_id aus dem Backup ist wertlos (IDs werden neu vergeben);
                # die mitgesicherte URL ist der Schlüssel. Findet sich das Angebot
                # hier nicht, bleibt der Eintrag ohne Zuordnung erhalten statt
                # verworfen zu werden — der Text ist auch allein noch etwas wert.
                offer_url = (a.get('offer_url') or '').strip()
                offer_row = (con.execute('SELECT id FROM offers WHERE url=?',
                                         (offer_url,)).fetchone() if offer_url else None)
                con.execute(
                    'INSERT INTO ai_analyses (kind, title, model, summary, usage, ts, prompt, '
                    'conversation, offer_id) VALUES (?,?,?,?,?,?,?,?,?)',
                    (kind, title, a.get('model'), a.get('summary'), a.get('usage'), ts,
                     a.get('prompt') or '', a.get('conversation') or '',
                     offer_row['id'] if offer_row else None))
                ai_n += 1
            con.execute('DELETE FROM ai_analyses WHERE id NOT IN '
                        '(SELECT id FROM ai_analyses ORDER BY id DESC LIMIT ?)', (A._AI_HISTORY_MAX,))
        if isinstance(price_moves, list) and price_moves:
            # Markttrend-Datenpunkte sind an keine offer_id gebunden (kein natürlicher
            # Fremdschlüssel für ein Upsert) — Dedup daher über den vollen Wertesatz,
            # damit ein wiederholtes Einspielen desselben Backups nichts verdoppelt.
            existing_moves = {
                (r['ts'], r['region'], r['country'], r['months_out'], r['pct_change'])
                for r in con.execute(
                    'SELECT ts, region, country, months_out, pct_change FROM price_moves'
                ).fetchall()}
            for pm in price_moves:
                if not isinstance(pm, dict) or pm.get('pct_change') is None:
                    continue
                key = (int(pm.get('ts') or 0), pm.get('region') or '', pm.get('country') or '',
                       pm.get('months_out'), pm.get('pct_change'))
                if key in existing_moves:
                    continue
                con.execute(
                    'INSERT INTO price_moves (ts, region, country, months_out, pct_change) '
                    'VALUES (?,?,?,?,?)', key)
                existing_moves.add(key)
                moves_n += 1
            A._link_price_moves(con)
        if isinstance(basket_moves, list) and basket_moves:
            # (basket, day) ist eindeutig — vorhandene Tage bleiben unangetastet
            # (nicht-destruktiv wie der übrige Restore), fehlende kommen dazu.
            # Backup-Version 6 schlüsselte noch nach `region` (Preisbarometer je Region,
            # konstante Vorlaufzeit). Diese Werte haben eine andere Preisbasis und
            # dürfen nicht mit den heutigen verkettet werden — sie werden ignoriert.
            existing_days = {(r['basket'], r['day']) for r in con.execute(
                'SELECT basket, day FROM basket_moves').fetchall()}
            skipped_v6 = 0
            for bm in basket_moves:
                if not isinstance(bm, dict) or bm.get('pct_median') is None:
                    continue
                if 'basket' not in bm:
                    skipped_v6 += 1
                    continue
                key = (bm.get('basket') or '', bm.get('day') or '')
                if not key[1] or key in existing_days:
                    continue
                con.execute(
                    'INSERT INTO basket_moves (ts, day, basket, prev_day, gap_days, '
                    'pct_median, n_matched, n_total, days_to_dep) VALUES (?,?,?,?,?,?,?,?,?)',
                    (int(bm.get('ts') or 0), key[1], key[0], bm.get('prev_day') or '',
                     bm.get('gap_days') or 1, bm['pct_median'],
                     int(bm.get('n_matched') or 0), int(bm.get('n_total') or 0),
                     bm.get('days_to_dep')))
                existing_days.add(key)
                basket_n += 1
            if skipped_v6:
                A.log.info("Wiederherstellung: %d Barometer-Tage aus einem älteren "
                           "Backup übersprungen (andere Preisbasis)", skipped_v6)
        # Preisniveaus/Tiefpunkte: OR IGNORE lässt vorhandene Zeilen stehen (beide
        # Tabellen haben einen UNIQUE-Index) und überspringt Zeilen ohne Pflichtfeld.
        for table, cols in _BASKET_HISTORY.items():
            for row in (data.get(table) or []):
                if isinstance(row, dict):
                    con.execute(
                        f"INSERT OR IGNORE INTO {table} ({', '.join(cols)}) "
                        f"VALUES ({', '.join('?' for _ in cols)})",
                        [row.get(c) for c in cols])
        # Klimatabellen/Reiseführer: je Reiseziel ein Datensatz. Nicht-destruktiv —
        # ein lokal vorhandener (womöglich frischerer) Eintrag bleibt stehen.
        for table, rows in (('climate', climate), ('guide', guide)):
            if not isinstance(rows, list):
                continue
            for row in rows:
                if not isinstance(row, dict) or row.get('giata') is None or not row.get('data'):
                    continue
                try:
                    giata = int(row['giata'])
                except (TypeError, ValueError):
                    continue
                if con.execute(f'SELECT 1 FROM {table} WHERE giata=?', (giata,)).fetchone():
                    continue
                con.execute(
                    f'INSERT INTO {table} (giata, label, ts, model, data, usage) '
                    'VALUES (?,?,?,?,?,?)',
                    (giata, row.get('label') or '', int(row.get('ts') or 0),
                     row.get('model') or '', str(row['data']),
                     # aeltere Backups kennen die Spalte nicht -- dann bleibt sie leer
                     str(row.get('usage') or '')))
                climate_n[table] += 1
        # Share-Links: der Token steckt in bereits verschickten Links und lässt sich
        # nicht neu erzeugen — ein vorhandener Token bleibt deshalb unangetastet.
        if isinstance(shares, list):
            for sh in shares:
                if not isinstance(sh, dict):
                    continue
                token = (sh.get('token') or '').strip()
                if not token or not sh.get('payload'):
                    continue
                if con.execute('SELECT 1 FROM shares WHERE token=?', (token,)).fetchone():
                    continue
                con.execute(
                    'INSERT INTO shares (token, title, note, payload, created_ts, expires_ts, '
                    'views, last_view_ts, comments_seen_ts, comments_enabled) '
                    'VALUES (?,?,?,?,?,?,?,?,?,?)',
                    (token, sh.get('title') or '', sh.get('note') or '', str(sh['payload']),
                     int(sh.get('created_ts') or 0), int(sh.get('expires_ts') or 0),
                     int(sh.get('views') or 0), sh.get('last_view_ts'),
                     int(sh.get('comments_seen_ts') or 0),
                     0 if sh.get('comments_enabled') == 0 else 1))
                shares_n += 1
        # Kommentare nur zu Links, die es hier gibt — sonst wären sie unerreichbar.
        # Dedup über (token, ts, text): fremde Beiträge haben keine stabile eigene ID.
        if isinstance(share_comments, list) and share_comments:
            known_tokens = {r['token'] for r in con.execute(
                'SELECT token FROM shares').fetchall()}
            existing_comments = {(r['token'], r['ts'], r['text']) for r in con.execute(
                'SELECT token, ts, text FROM share_comments').fetchall()}
            for cm in share_comments:
                if not isinstance(cm, dict):
                    continue
                token = (cm.get('token') or '').strip()
                text = cm.get('text') or ''
                if not token or not text or token not in known_tokens:
                    continue
                key = (token, int(cm.get('ts') or 0), text)
                if key in existing_comments:
                    continue
                con.execute(
                    'INSERT INTO share_comments (token, author, text, ts, ip) '
                    'VALUES (?,?,?,?,?)',
                    (token, cm.get('author') or '', text, key[1], cm.get('ip') or ''))
                existing_comments.add(key)
                comments_n += 1
        # Aktionscode-Zeitraeume: Dedup ueber (ckey, start_ts) — dieselbe Aktion wird
        # nicht doppelt eingetragen, laufende Zeitraeume hier bleiben unberuehrt.
        if isinstance(aktionscodes, list) and aktionscodes:
            known_ak = {(r['ckey'], r['start_ts']) for r in con.execute(
                'SELECT ckey, start_ts FROM aktionscode_history').fetchall()}
            for ak in aktionscodes:
                if not isinstance(ak, dict):
                    continue
                ckey = (ak.get('ckey') or '').strip()
                try:
                    start_ts = int(ak.get('start_ts') or 0)
                except (TypeError, ValueError):
                    continue
                if not ckey or not start_ts or (ckey, start_ts) in known_ak:
                    continue
                try:
                    last_seen = int(ak.get('last_seen') or start_ts)
                except (TypeError, ValueError):
                    last_seen = start_ts
                end_ts = ak.get('end_ts')
                try:
                    end_ts = int(end_ts) if end_ts is not None else None
                except (TypeError, ValueError):
                    end_ts = None
                con.execute('INSERT INTO aktionscode_history (ckey, code, value, kind, '
                            'start_ts, last_seen, end_ts, booking_until, travel_period) '
                            'VALUES (?,?,?,?,?,?,?,?,?)',
                            (ckey, ak.get('code') or '', ak.get('value'), ak.get('kind') or '',
                             start_ts, last_seen, end_ts, ak.get('booking_until') or '',
                             ak.get('travel_period') or ''))
                known_ak.add((ckey, start_ts))
                aktion_n += 1
        if isinstance(meta, dict):
            # Nicht-destruktiv wie der Rest des Restores: nur setzen, wenn lokal noch
            # nichts hinterlegt ist — laufende Zaehler/Einstellungen werden nie mit
            # (moeglicherweise aelteren) Backup-Werten ueberschrieben.
            for k in _BACKUP_META_KEYS:
                if k not in meta:
                    continue
                if con.execute('SELECT 1 FROM meta WHERE key=?', (k,)).fetchone():
                    continue
                con.execute('INSERT INTO meta (key, value) VALUES (?,?)', (k, str(meta[k])))
                settings_n += 1
    key_and_settings = _restore_key_and_settings(key_raw, settings_raw)

    for oid in new_ids:
        A._spawn(A.check_offer, oid)
    A.log.info("Wiederherstellung: %d Angebote (+%d übersprungen), %d Reisen, %d Suchen, "
             "%d Reise-Anhänge, %d Packliste-Items, %d KI-Verlauf, %d KI-Einstellungen, "
             "%d Markttrend-Datenpunkte, %d Barometer-Tage, %d Klimatabellen, "
             "%d Reiseführer, %d Share-Links, %d Kommentare, %d Aktionscode-Zeiträume",
             added, skipped, trips_n, searches_n, attachments_n, packing_n, ai_n, settings_n,
             moves_n, basket_n, climate_n['climate'], climate_n['guide'], shares_n, comments_n,
             aktion_n)
    return jsonify({'added': added, 'skipped': skipped, 'trips': trips_n, 'searches': searches_n,
                    'attachments': attachments_n, 'packing_items': packing_n,
                    'ai_history': ai_n, 'settings': settings_n, 'market_trend': moves_n,
                    'market_basket': basket_n, 'climate': climate_n['climate'],
                    'guide': climate_n['guide'], 'shares': shares_n, 'share_comments': comments_n,
                    'aktionscodes': aktion_n, **key_and_settings})

