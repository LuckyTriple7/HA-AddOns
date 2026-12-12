#!/usr/bin/env python3
"""MCP-Schnittstelle: Zugang, Protokoll, Schreiben über die Admin-API, Datenschutz.

Aufruf: python test_mcp.py — keine externe Test-Bibliothek noetig.
"""
import io
import json
import os
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent.resolve()
TMP = Path(tempfile.mkdtemp(prefix='mypage-mcp-'))
os.environ['MYPAGE_BASE'] = str(HERE)
os.environ['MYPAGE_DATA'] = str(TMP)
os.environ['MYPAGE_OPTIONS'] = str(TMP)
(TMP / 'options.json').write_text(json.dumps({
    'username': 'pruefer', 'password': 'pruefwort', 'session_hours': 1}), encoding='utf-8')
sys.path.insert(0, str(HERE))
import app  # noqa: E402

FAILS: list[str] = []
TOKEN = ''


def check(cond, msg):
    print(('  ok   ' if cond else '  FEHL ') + msg)
    if not cond:
        FAILS.append(msg)


def rpc(method, params=None, token=None, **headers):
    h = {'Authorization': 'Bearer ' + (TOKEN if token is None else token), **headers}
    return app.admin_app.test_client().post('/mcp', headers=h, json={
        'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}})


def tool(name, /, **args):
    """(Ergebnis, Fehlertext) eines Werkzeugaufrufs."""
    res = rpc('tools/call', {'name': name, 'arguments': args}).get_json()['result']
    text = res['content'][0]['text']
    return (None, text) if res.get('isError') else (json.loads(text), '')


def main():
    global TOKEN
    adm = app.admin_app.test_client()

    print('Zugang')
    check(rpc('ping', token='').status_code == 401, 'ohne erzeugtes Token geschlossen')
    check(adm.post('/api/mcp/token').status_code == 401, 'Token nur fuer angemeldete Admins')
    # Ueber den Ingress-Weg: dort hat Home Assistant schon angemeldet.
    ing = {'headers': {'X-Ingress-Path': '/x'}, 'environ_base': {'REMOTE_ADDR': '172.30.32.2'}}
    old = adm.post('/api/mcp/token', **ing).get_json()['token']
    TOKEN = adm.post('/api/mcp/token', **ing).get_json()['token']
    check(rpc('ping', token=old).status_code == 401, 'neues Token macht das alte ungueltig')
    check(rpc('ping').get_json()['result'] == {}, 'gueltiges Token')
    check(TOKEN not in (TMP / 'mcp.json').read_text(encoding='utf-8'), 'gespeichert wird nur der Hash')
    check(rpc('ping', Origin='https://boese.invalid').status_code == 403, 'fremde Herkunft abgewiesen')
    raw = app.admin_app.test_client()
    check(raw.get('/api/users', headers={'mypage.mcp': '1', 'Mypage-Mcp': '1',
                                         'Authorization': 'Bearer ' + TOKEN}).status_code == 401,
          'Token und Kopfzeilen oeffnen die uebrige Admin-API nicht')

    print('Protokoll')
    r = rpc('initialize', {'protocolVersion': '2025-06-18'}).get_json()['result']
    check(r['protocolVersion'] == '2025-06-18' and 'tools' in r['capabilities'], 'initialize')
    r = rpc('server/discover', **{'MCP-Protocol-Version': '2026-07-28'})
    check(r.status_code == 400 and not r.data, 'neuere Fassung: 400 ohne Rumpf (Rueckfall)')
    r = app.admin_app.test_client().post('/mcp', headers={'Authorization': 'Bearer ' + TOKEN},
                                         json={'jsonrpc': '2.0', 'method': 'notifications/initialized'})
    check(r.status_code == 202 and not r.data, 'Benachrichtigung: 202')
    check(rpc('gibtsnicht').get_json()['error']['code'] == -32601, 'unbekannte Methode')
    check(rpc('tools/call', {'name': '__init__'}).get_json()['error']['code'] == -32602, 'unbekanntes Werkzeug')
    for t in rpc('tools/list').get_json()['result']['tools']:
        check(hasattr(app._mcp, '_t_' + t['name']), f'Werkzeug {t["name"]} vorhanden')

    print('Freigabe')
    pub = app.public_app.test_client()

    def waiting():
        return adm.get('/api/mcp', **ing).get_json()['pending']
    res, _ = tool('save_content', kind='post', fields={'title_de': 'Wartet', 'image': '/uploads/wartet.webp'})
    check(res.get('pending') and not app.load_site()['posts'], 'ab Werk wartet eine Aenderung')
    check('wartet.webp' in app._reference_blob(app.load_site()), 'Bild einer wartenden Aenderung gilt als verwendet')
    w = waiting()
    check(len(w) == 1 and w[0]['create'] and w[0]['title'] == 'Wartet', 'steht im Admin-Panel')
    cid = '/api/mcp/pending/' + w[0]['id']
    check(app.admin_app.test_client().post(cid, headers={'Authorization': 'Bearer ' + TOKEN}).status_code == 401,
          'das KI-Programm kann sich nicht selbst freigeben')
    check(adm.post(cid, **ing).status_code == 200 and len(app.load_site()['posts']) == 1 and not waiting(),
          'uebernommen')
    check(adm.post(cid, **ing).status_code == 409 and len(app.load_site()['posts']) == 1, 'nicht doppelt')
    pid = app.load_site()['posts'][0]['id']
    tool('save_content', kind='post', id=pid, fields={'title_de': 'Anders'})
    check(waiting()[0]['changes'] == [{'field': 'title_de', 'old': 'Wartet', 'new': 'Anders'}], 'bisher und neu')
    adm.delete('/api/mcp/pending/' + waiting()[0]['id'], **ing)
    check(not waiting() and app.load_site()['posts'][0]['title_de'] == 'Wartet', 'verworfen')
    check('type' in tool('save_content', kind='post', id=pid, fields={'published': 'ja'})[1] and not waiting(),
          'Fehlerhaftes wird gar nicht erst vorgemerkt')
    res, _ = tool('update_site_part', part='profile', values={'tagline_de': 'X'})
    check(tool('withdraw_change', change_id=res['change_id'])[0] == {'ok': True} and not waiting(), 'zurueckgezogen')
    tool('delete_content', kind='post', id=pid)
    tool('save_content', kind='post', id=pid, fields={'title_de': 'Zu spaet'})
    w = waiting()
    check([adm.post('/api/mcp/pending/' + c['id'], **ing).status_code for c in w] == [200, 409]
          and len(waiting()) == 1, 'Aenderung an inzwischen geloeschtem Beitrag bleibt stehen')
    adm.delete('/api/mcp/pending/' + w[1]['id'], **ing)
    check(adm.post('/api/mcp/settings', json={'review': 'false'}, **ing).status_code == 400, 'Schalter nur ja/nein')
    adm.post('/api/mcp/settings', json={'review': False}, **ing)
    TOKEN = adm.post('/api/mcp/token', **ing).get_json()['token']
    check(adm.get('/api/mcp', **ing).get_json()['review'] is False, 'Schalter bleibt bei neuem Token')

    print('Inhalte')
    titles = {'library_category': {'name_de': 'Anleitungen'}, 'project': {'title': 'Projekt'}}
    for kind in ('post', 'page', 'project', 'library_entry', 'library_category', 'album', 'form'):
        res, err = tool('save_content', kind=kind, fields=titles.get(kind, {'title_de': 'Neu ' + kind}))
        check(not err and res['id'], f'{kind} angelegt {err}')
        check(not any(res.get(k) for k in ('published', 'visible', 'enabled')), f'{kind} ist nicht sichtbar')
        got, err = tool('get_content', kind=kind, id=res['id'])
        check(not err and got['id'] == res['id'], f'{kind} lesbar')
        check(len(tool('list_content', kind=kind)[0]) == 1, f'{kind} in der Liste')
        if kind != 'post':
            check(tool('delete_content', kind=kind, id=res['id'])[0] == {'ok': True}
                  and tool('list_content', kind=kind)[0] == [], f'{kind} geloescht')
    pid = tool('list_content', kind='post')[0][0]['id']
    check(pub.get('/blog/' + pid).status_code == 404, 'Entwurf oeffentlich nicht erreichbar')
    tool('save_content', kind='post', id=pid, fields={'text_de': 'Langer Text', 'tags': ['a', 'b']})
    res, _ = tool('save_content', kind='post', id=pid, fields={'published': True})
    got, _ = tool('get_content', kind='post', id=pid)
    check(res['published'] and got['title_de'] == 'Neu post' and got['text_de'] == 'Langer Text'
          and got['tags'] == ['a', 'b'], 'Aendern laesst uebrige Felder stehen')
    check(pub.get('/blog/' + pid).status_code == 200, 'veroeffentlicht')
    res, _ = tool('save_content', kind='post', id=pid, fields={'text_de': 'x' * 30001})
    check(res['adjusted'] == ['text_de'], 'gekuerzter Text wird gemeldet')
    check('type' in tool('save_content', kind='post', id=pid, fields={'published': 'false'})[1],
          '"false" als Text abgelehnt statt veroeffentlicht')
    check('unknown field' in tool('save_content', kind='post', id=pid, fields={'titel': 'x'})[1], 'falsches Feld')
    check('no post' in tool('delete_content', kind='post', id='../profile')[1], 'fremde Kennung abgelehnt')
    check('checks' in tool('check_post_seo', id=pid)[0], 'SEO-Ampel')
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda i: tool('save_content', kind='post', fields={'title_de': f'P{i}'}), range(12)))
    check(len(tool('list_content', kind='post')[0]) == 13, 'gleichzeitige Aufrufe verlieren nichts')

    print('Mehrere Instanzen')
    site = app.load_site()
    site['design']['public_url'] = 'https://mein-verein.example'
    app.save_site(site)
    tools = rpc('tools/list').get_json()['result']['tools']
    check(all(t['description'].startswith('[Website: mein-verein.example]') for t in tools), 'Werkzeuge nennen die Website')
    check(adm.get('/api/mcp', **ing).get_json()['name'] == 'mypage_mein_verein_example_mcp', 'Name je Website')
    for bad in ('javascript:1', 'http://x/$(rm)', 'http://x/" ; ls'):
        check(adm.post('/api/mcp/settings', json={'upload_base': bad}, **ing).status_code == 400, f'Upload-Adresse {bad} abgelehnt')
    adm.post('/api/mcp/settings', json={'upload_base': 'http://10.0.0.5:17761/'}, **ing)
    check(tool('create_upload_link')[0]['upload_url'].startswith('http://10.0.0.5:17761/mcp/upload/'), 'Upload-Adresse wirkt')
    check(adm.get('/api/mcp', **ing).get_json()['review'] is False, 'Schalter davon unberuehrt')
    adm.post('/api/mcp/settings', json={'upload_base': ''}, **ing)

    print('Dateien')
    def send(name, data):
        path = tool('create_upload_link')[0]['upload_url'].split('localhost', 1)[1]
        c = app.admin_app.test_client()
        r = c.post(path, data={'file': (io.BytesIO(data), name)})
        again = c.post(path, data={'file': (io.BytesIO(data), name)})
        return r.status_code, r.get_json(), again.status_code
    code, pdf, again = send('Anleitung.PDF', b'%PDF-1.4 test')
    check(code == 200 and pdf['name'].endswith('.pdf') and again == 403, 'PDF ueber Einmal-Adresse')
    check(send('seite.html', b'<b>')[0] == 400, 'andere Dateiarten abgelehnt')
    res, err = tool('save_content', kind='library_entry', fields={
        'title_de': 'Anleitung', 'pdf_mode': 'upload', 'pdf': pdf['name'], 'visible': True})
    check(not err and not res['adjusted'], f'Bibliothek-Eintrag mit PDF {err}')
    r = pub.get('/bibliothek/anleitung.pdf')
    check(r.status_code == 200 and r.data.startswith(b'%PDF-'), 'PDF oeffentlich abrufbar')
    r.close()
    check('in_use' in tool('delete_media', name=pdf['name'])[1], 'eingebundenes PDF geschuetzt')
    if app._HAS_PIL:
        buf = io.BytesIO()
        exif = app.Image.Exif()
        exif[0x010F] = 'Kamerahersteller'
        app.Image.new('RGB', (40, 30)).save(buf, 'JPEG', exif=exif)
        code, img, _ = send('Max Mustermann.jpg', buf.getvalue())
        check(code == 200 and 'exif' not in img, 'Bild hochgeladen, keine Aufnahmedaten in der Antwort')
        check(tool('update_image', url=img['url'], alt_de='Hund', alt_en='Dog', tags=['tier'])[0], 'Alternativtext')
        media = tool('list_media', type='image')[0]
        check(media['files'][0]['alt_de'] == 'Hund' and 'Mustermann' not in json.dumps(media),
              'Medienliste ohne Herkunftsnamen')
        check(tool('delete_media', name=img['url'])[0] == {'ok': True}, 'unbenutztes Bild geloescht')

    print('Startseite und Datenschutz')
    site = app.load_site()
    site['profile'].update(name='GEHEIM', email='GEHEIM@example.com')
    site['sections']['team'] = [{'name': 'GEHEIM'}]
    site['legal']['impressum_de'] = 'GEHEIM'
    app.save_site(site)
    res, err = tool('update_site_part', part='profile', values={'tagline_de': 'Hallo'})
    check(not err and app.load_site()['profile']['name'] == 'GEHEIM', 'Profil: Name bleibt')
    check('unknown key' in tool('update_site_part', part='profile', values={'email': 'x'})[1], 'E-Mail gesperrt')
    res, err = tool('update_site_part', part='sections', values={
        'faq': [{'q_de': 'Frage?', 'a_de': 'Antwort'}], 'hidden_sections': ['news']})
    check(not err and res['adjusted'] == [] and app.load_site()['sections']['team'], f'Abschnitte {err}')
    res, _ = tool('update_site_part', part='sections', values={'links': [{'title_de': 'x', 'url': 'javascript:1'}]})
    check(res['adjusted'] == ['links'], 'verworfener Link wird gemeldet')
    tool('update_site_part', part='library', values={'label_de': 'Wissen'})
    tool('update_site_part', part='library', values={'nav': False})
    check(tool('get_site_part', part='library', keys=['label_de'])[0] == {'label_de': 'Wissen'},
          'Bibliothek: Teilaenderung laesst den Rest stehen')
    check('type' in tool('update_site_part', part='design', values={'blog_enabled': 'false'})[1], 'Typ geprueft')
    every = [tool('site_overview'), tool('visitor_stats')]
    every += [tool('get_site_part', part=p) for p in ('profile', 'design', 'sections', 'library')]
    check(not any(e for _, e in every) and 'GEHEIM' not in json.dumps(every), 'keine gesperrten Felder in den Antworten')
    log = [a['detail'] for a in adm.get('/api/audit', **ing).get_json()['audit'] if a['action'] == 'mcp']
    check(any(d.startswith('save_content post') for d in log) and not any('list_' in d for d in log),
          'Aenderungen stehen im Admin-Protokoll')

    adm.delete('/api/mcp/token', **ing)
    check(rpc('ping').status_code == 401 and rpc('ping', token='').status_code == 401, 'Zugang geschlossen')
    return 1 if FAILS else 0


if __name__ == '__main__':
    try:
        rc = main()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    print('\nalle Tests bestanden' if rc == 0 else f'\n{len(FAILS)} FEHLER')
    sys.exit(rc)
