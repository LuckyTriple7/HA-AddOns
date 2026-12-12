"""Der JSON-Export, den TUIWatch bis 0.122.1 schrieb. Solche Backups müssen einspielbar
bleiben; die Tests erzeugen sie hiermit. Eingefroren, neue Tabellen gehören nicht hinein."""
import io
import json
import zipfile
from datetime import datetime
from pathlib import Path

_HISTORY_COLS = ('ts', 'price', 'old_price', 'discount', 'available', 'ok', 'note',
                 'price_hotel', 'price_flight_out', 'price_flight_ret', 'vac_ok')
_EVENT_COLS = ('ts', 'type', 'text')
_SEARCH_BACKUP_COLS = ('name', 'payload', 'ts', 'watch', 'max_price', 'last_checked',
                       'seen', 'hits', 'check_hours')


def legacy_zip(A, key_passphrase: str = '') -> bytes:
    """Backup-ZIP mit data.json (Formatversion 10), `A` ist das app-Modul."""
    import backup_routes
    with A.db() as con:
        ocols = [c for c in A._table_columns(con, 'offers') if c != 'id']
        offers = []
        for r in con.execute('SELECT * FROM offers ORDER BY id').fetchall():
            o = {c: r[c] for c in ocols}
            oid = r['id']
            o['history'] = [{c: h[c] for c in _HISTORY_COLS} for h in con.execute(
                f"SELECT {', '.join(_HISTORY_COLS)} "
                'FROM price_history WHERE offer_id=? ORDER BY ts', (oid,)).fetchall()]
            o['events'] = [{c: e[c] for c in _EVENT_COLS} for e in con.execute(
                'SELECT ts, type, text FROM offer_events WHERE offer_id=? ORDER BY ts',
                (oid,)).fetchall()]
            o['calendar_history'] = [{'travel_date': h['travel_date'], 'ts': h['ts'],
                                      'price': h['price']} for h in con.execute(
                'SELECT travel_date, ts, price FROM calendar_history '
                'WHERE offer_id=? ORDER BY travel_date, ts', (oid,)).fetchall()]
            offers.append(o)
        trip_rows = con.execute(
            f"SELECT id, {', '.join(A._TRIP_COLUMNS)} FROM trips ORDER BY id").fetchall()
        trips = [{c: t[c] for c in A._TRIP_COLUMNS} for t in trip_rows]
        booking_by_id = {t['id']: (t['booking_code'] or None) for t in trip_rows}
        # Ein Suchabo ist mehr als Name und Suchparameter: `watch` (beobachten?),
        # `max_price` (Schwelle), `seen` (bereits gemeldete Hotels) und `hits` (letzte
        # Treffer) fehlten im Backup — nach einem Restore war das Abo aus und die
        # Schwelle weg, ohne dass es jemandem auffiel.
        searches = [{c: s[c] for c in _SEARCH_BACKUP_COLS} for s in con.execute(
            f"SELECT {', '.join(_SEARCH_BACKUP_COLS)} FROM saved_searches "
            'ORDER BY id').fetchall()]
        # Anhänge und Packliste hängen an einer Trip-ID, die den Restore nicht
        # überlebt. Bisher lief die Zuordnung allein über `booking_code` — Reisen
        # ohne Buchungsnummer (Handanlage, Import ohne Nummer) verloren dabei
        # kommentarlos ihre Anhänge und Packlisten. Zusätzlich wandert deshalb
        # `trip_ref` mit: die Position der Reise in der `trips`-Liste desselben
        # Backups. Der Restore baut daraus eine Zuordnung auf die neu vergebenen
        # IDs, `booking_code` bleibt als Rückfallweg für ältere Backups.
        trip_ref_by_id = {t['id']: i for i, t in enumerate(trip_rows)}
        attachments = []
        for a in con.execute(
                'SELECT trip_id, filename, orig_name, created '
                'FROM trip_attachments ORDER BY id').fetchall():
            row = dict(a)
            row['trip_ref'] = trip_ref_by_id.get(row.pop('trip_id'))
            row['booking_code'] = booking_by_id.get(a['trip_id'])
            if row['trip_ref'] is None:
                continue                      # Waise: Reise gibt es nicht (mehr)
            attachments.append(row)
        packing_items = []
        for pi in con.execute(
                'SELECT trip_id, category, label, checked '
                'FROM trip_packing_items ORDER BY id').fetchall():
            row = dict(pi)
            row['trip_ref'] = trip_ref_by_id.get(row.pop('trip_id'))
            row['booking_code'] = booking_by_id.get(pi['trip_id'])
            if row['trip_ref'] is None:
                continue
            packing_items.append(row)
        # `offer_id` als URL mitsichern: die ID wird beim Restore neu vergeben, die
        # URL ist der Schlüssel, über den Angebote ohnehin wiedererkannt werden.
        # Ohne sie verlor der Buchungsscore-Verlauf seine Zuordnung zum Angebot.
        ai_analyses = [dict(r) for r in con.execute(
            'SELECT ai_analyses.kind, ai_analyses.title, ai_analyses.model, '
            'ai_analyses.summary, ai_analyses.usage, ai_analyses.ts, ai_analyses.prompt, '
            'ai_analyses.conversation, offers.url AS offer_url '
            'FROM ai_analyses LEFT JOIN offers ON offers.id = ai_analyses.offer_id '
            'ORDER BY ai_analyses.id').fetchall()]
        meta_rows = con.execute(
            f"SELECT key, value FROM meta WHERE key IN ({','.join('?' for _ in backup_routes._BACKUP_META_KEYS)})",
            backup_routes._BACKUP_META_KEYS).fetchall()
        meta = {r['key']: r['value'] for r in meta_rows}
        # Markttrend-Datenpunkte: bewusst NICHT an offer_id gebunden, daher hier separat
        # (nicht je Angebot) gesichert — überlebt so auch ein Restore ohne die
        # ursprünglichen Angebote.
        price_moves = [{'ts': r['ts'], 'region': r['region'], 'country': r['country'],
                         'months_out': r['months_out'], 'pct_change': r['pct_change']}
                        for r in con.execute(
                            'SELECT ts, region, country, months_out, pct_change '
                            'FROM price_moves ORDER BY ts').fetchall()]
        # Barometer-Tagesbewegungen (Markttrend je gespeicherter Suche): nur die
        # verdichteten Werte, nicht die Roh-Snapshots — die sind groß, werden ohnehin
        # nach 120 Tagen verworfen und entstehen täglich neu. Der Index seit
        # Aufzeichnungsbeginn hängt dagegen allein an diesen Zeilen, deshalb gehören
        # sie ins Backup.
        basket_moves = [dict(r) for r in con.execute(
            'SELECT ts, day, basket, prev_day, gap_days, pct_median, n_matched, n_total, '
            'days_to_dep FROM basket_moves ORDER BY day').fetchall()]
        # Preisniveaus und Tiefpunkte: die Historie, aus der der Vergleich der
        # Reisejahre entsteht — nach Jahren nicht wiederbeschaffbar.
        basket_levels, basket_troughs = ([dict(r) for r in con.execute(
            f"SELECT {', '.join(cols)} FROM {table} ORDER BY basket").fetchall()]
            for table, cols in backup_routes._BASKET_HISTORY.items())
        # Klimatabellen und Reiseführer sind KI-Ergebnisse, die je Reiseziel einmal
        # erzeugt und dann dauerhaft behalten werden — sie neu zu erzeugen kostet
        # bares Geld beim KI-Anbieter. Sie gehören damit zu den Nutzdaten, nicht zum
        # Cache (anders als calendar_cache/compare_cache/nights_cache, die sich beim
        # nächsten Abruf von selbst wieder füllen).
        # `usage` mit sichern: sonst waere nach einer Wiederherstellung nicht mehr
        # feststellbar, was die einmal erzeugte Tabelle gekostet hat.
        climate = [dict(r) for r in con.execute(
            'SELECT giata, label, ts, model, data, usage FROM climate ORDER BY giata').fetchall()]
        guide = [dict(r) for r in con.execute(
            'SELECT giata, label, ts, model, data, usage FROM guide ORDER BY giata').fetchall()]
        # Öffentliche Angebots-Links samt Besucherkommentaren: nicht rekonstruierbar
        # (der Token steckt in bereits verschickten Links) und fremde Beiträge.
        shares = [dict(r) for r in con.execute(
            'SELECT token, title, note, payload, created_ts, expires_ts, views, '
            'last_view_ts, comments_seen_ts, comments_enabled FROM shares '
            'ORDER BY created_ts').fetchall()]
        share_comments = [dict(r) for r in con.execute(
            'SELECT token, author, text, ts, ip FROM share_comments ORDER BY id').fetchall()]
        # Aktionscode-Historie: eigene Beobachtung ueber Monate, laesst sich nicht
        # nachtraeglich beschaffen — tui.com zeigt nur, was gerade laeuft.
        aktionscodes = [dict(r) for r in con.execute(
            'SELECT ckey, code, value, kind, start_ts, last_seen, end_ts, booking_until, '
            'travel_period FROM aktionscode_history ORDER BY start_ts').fetchall()]
    data = {'tuiwatch_backup': 10, 'created': datetime.now().isoformat(),
            'offers': offers, 'trips': trips, 'saved_searches': searches,
            'trip_attachments': attachments, 'trip_packing_items': packing_items,
            'ai_analyses': ai_analyses, 'meta': meta, 'price_moves': price_moves,
            'basket_moves': basket_moves, 'basket_levels': basket_levels,
            'basket_troughs': basket_troughs, 'climate': climate, 'guide': guide,
            'shares': shares, 'share_comments': share_comments,
            'aktionscodes': aktionscodes}

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('data.json', json.dumps(data, ensure_ascii=False, indent=2))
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
        seen = set()
        for t in trips:
            name = (t.get('pdf_name') or '').strip()
            if not name or name in seen:
                continue
            seen.add(name)
            p = A._trip_pdf_path(name)
            if p and p.exists():
                z.write(str(p), f'trips/{Path(name).name}')
        seen_att = set()
        for a in attachments:
            name = (a.get('filename') or '').strip()
            if not name or name in seen_att:
                continue
            seen_att.add(name)
            p = A._trip_pdf_path(name)
            if p and p.exists():
                z.write(str(p), f'attachments/{Path(name).name}')
    return buf.getvalue()
