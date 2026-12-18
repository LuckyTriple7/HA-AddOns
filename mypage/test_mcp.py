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
    h = {'Authorization': 'Bearer ' + (TOKEN if token is None else token),
         'User-Agent': 'Pruefprogramm/1', **headers}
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
    check(w[0]['origin'] == {'ip': '127.0.0.1', 'agent': 'Pruefprogramm/1'}, 'Herkunft: Adresse und Programm')
    check('origin' not in tool('list_pending_changes')[0][0], 'Herkunft geht nicht an das KI-Modell')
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
    # Zwei wartende Korrekturen am selben Text duerfen einander nicht aufheben
    app.save_site({**app.load_site(), 'posts': [{**app.load_site()['posts'][0], 'text_de': 'Eins\nab Ulm und Rom\nDrei Drei'}]})

    def swap(a, b, field='text_de'):
        return tool('replace_text', kind='post', id=pid, field=field, old_text=a, new_text=b)
    swap('Ulm', 'Bonn')
    swap('Eins', '/uploads/stelle.webp')
    w = waiting()
    check(w[0]['changes'] == [{'field': 'text_de', 'old': 'ab Ulm und Rom', 'new': 'ab Bonn und Rom'}],
          'Textstelle: Freigabe zeigt die ganze Zeile')
    check('stelle.webp' in app._reference_blob(app.load_site()), 'Bild in wartender Textstelle gilt als verwendet')
    check([adm.post('/api/mcp/pending/' + c['id'], **ing).status_code for c in w] == [200, 200]
          and app.load_site()['posts'][0]['text_de'] == '/uploads/stelle.webp\nab Bonn und Rom\nDrei Drei',
          'beide Textstellen uebernommen, Rest unveraendert')
    check('2 times' in swap('Drei', 'x')[1] and '0 times' in swap('Ulm', 'x')[1] and swap('', 'x')[1]
          and swap('a', 'b', 'tags')[1] and swap('a', 'b', 'id')[1] and not waiting(),
          'mehrdeutige, fehlende und leere Stelle abgelehnt')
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
    site = app.load_site()
    app.save_site({**site, 'projects': [{'id': 'alt1', 'title': 'Alt'}]})
    check(tool('list_content', kind='project')[0][0].get('published') is True, 'altes Projekt ohne Status gilt als oeffentlich')
    app.save_site(site)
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

    print('Reiseblog')
    res, err = tool('save_content', kind='trip', fields={
        'name': 'Kreta 2026', 'travel_start': '2026-09-01', 'settings': {'langs': ['de', 'en'], 'length': 'kurz'}})
    tid = res and res['id']
    check(not err and not res['adjusted'], f'Reise angelegt {err}')
    data = app.load_travel()
    data['trips'][0]['settings']['weather_entity'] = 'weather.geheim'
    app.save_travel(data)
    check(tool('travel_interview')[0]['trips'][0]['id'] == tid, 'Interview nennt die Reisen')
    iv, err = tool('travel_interview', trip=tid)
    check(not err and iv['next_day'] == {'day_number': 1, 'date': '2026-09-01'} and len(iv['steps']) == 8,
          f'Interview: erster Tag und acht Schritte {err}')
    check('weather.geheim' not in json.dumps(iv), 'Wetter-Entitaet bleibt hier')
    check(iv['report_rules']['words'] == 350 and 'JSON' not in iv['report_rules']['rules'], 'Schreibregeln der Reise')
    # Jedes Feld und jede Auswahl, die das Interview nennt, muss auch gespeichert werden.
    def fill(node, key=''):
        if isinstance(node, dict):
            return {k: fill(v, k) for k, v in node.items()}
        if isinstance(node, list) and isinstance(node[0], dict):
            return [fill(node[0])]
        if isinstance(node, list):
            return node[-1]
        return (True if key == 'mention' else '09:30' if 'time' in key and key != 'travel_time'
                else 4 if 'rating' in key or node.startswith(('number', 'whole', 'Eintritt', 'Fahrzeit')) or node == 'km'
                else 'Text')
    day = {}
    for s in iv['steps'][1:7]:
        day.update(fill(s['fields']))
    day.update(trip=tid, **iv['next_day'],
               article={'de': {'title': 'Ankunft', 'teaser': 'T', 'body': '## A\n\nB'},
                        'en': {'title': 'Arrival', 'teaser': 'T', 'body': 'C'}, 'tags': ['Meer']})
    res, err = tool('save_content', kind='travel_day', fields=day)
    did = res and res['id']
    check(not err and not res['adjusted'] and not res['published'], f'Reisetag vollstaendig gespeichert, Entwurf {err}')
    addr = '/reiseblog/kreta-2026/tag-1'
    check(res and res['address'].endswith(addr), 'Adresse des Tages')
    site = app.load_site()
    site['design']['travel_enabled'] = True
    app.save_site(site)
    check(pub.get(addr).status_code == 404, 'Entwurf oeffentlich nicht erreichbar')
    check(tool('travel_interview', trip=tid)[0]['next_day'] == {'day_number': 2, 'date': '2026-09-02'}, 'naechster Tag')
    res, err = tool('save_content', kind='travel_day', id=did, fields={
        'published': True, 'article': {'de': {'title': 'Neu'}}, 'weather': {'wind': 'stark'}})
    got, _ = tool('get_content', kind='travel_day', id=did)
    check(not err and got['article']['de'] == {'title': 'Neu', 'teaser': 'T', 'body': '## A\n\nB'}
          and got['article']['en']['title'] == 'Arrival' and got['weather']['condition'] and got['meals'],
          f'Teilaenderung laesst den Rest des Tages stehen {err}')
    check(pub.get(addr).status_code == 200, 'Tag veroeffentlicht')
    for bad, path in (({'experiences': [{'type': 'Tauchen'}]}, 'experiences[0].type'),
                      ({'meals': [{'essen': 'x'}]}, 'meals[0].essen'), ({'date': '1.9.2026'}, 'date'),
                      ({'date': ''}, 'date'), ({'personal': {'overall_rating': 9}}, 'personal.overall_rating')):
        check(path in tool('save_content', kind='travel_day', id=did, fields=bad)[1], f'{path} abgelehnt')
    check('already has' in tool('save_content', kind='travel_day', fields={
        'trip': tid, 'day_number': 1, 'date': '2026-09-01'})[1], 'Reisetag nicht doppelt')
    check('no trip' in tool('save_content', kind='travel_day', fields={
        'trip': '../x', 'day_number': 1, 'date': '2026-09-01'})[1], 'unbekannte Reise abgelehnt')
    tool('save_content', kind='trip', id=tid, fields={'settings': {'humor': True}})
    s = app.load_travel()['trips'][0]
    check(s['settings']['weather_entity'] == 'weather.geheim' and s['settings']['length'] == 'kurz' and s['days'],
          'Reise aendern laesst Tage und uebrige Vorgaben stehen')
    res, err = tool('save_content', kind='trip', id=tid, fields={'recap': {'de': {'title': 'R', 'body': 'Schoen'}}})
    res, err = tool('save_content', kind='trip', id=tid, fields={'recap_published': True})
    s = app.load_travel()['trips'][0]
    check(not err and s['recap']['de']['body'] == 'Schoen' and s['recap_published'] and s['days'], f'Rueckblick {err}')
    app.SUPERVISOR_TOKEN, old_get = 'x', app.http.get
    app.http.get = lambda *a, **k: type('R', (), {'status_code': 200, 'raise_for_status': lambda self: None, 'json': lambda self: {
        'state': 'sunny', 'attributes': {'temperature': 23.6, 'wind_speed': 10}}})()
    w, err = tool('travel_weather', trip=tid, date=app.date.today().isoformat())
    app.SUPERVISOR_TOKEN, app.http.get = '', old_get
    check(w == {'condition': 'sonnig', 'wind': 'leicht', 'temperature': 24}, f'Wetter aus Home Assistant {err}')
    check('date is not' in tool('travel_weather', trip=tid, date='2026-01-01&entity=x')[1], 'Datum geprueft')
    adm.post('/api/mcp/settings', json={'review': True}, **ing)
    tool('save_content', kind='travel_day', fields={'trip': tid, 'day_number': 2, 'date': '2026-09-02'})
    w = waiting()
    check(w[0]['title'] == 'Kreta 2026 · 2', 'wartender Tag nennt Reise und Tag')
    check(adm.post('/api/mcp/pending/' + w[0]['id'], **ing).status_code == 200
          and len(app.load_travel()['trips'][0]['days']) == 2, 'Tag uebernommen')
    adm.post('/api/mcp/settings', json={'review': False}, **ing)
    check('still has days' in tool('delete_content', kind='trip', id=tid)[1], 'Reise mit Tagen geschuetzt')
    for d in tool('list_content', kind='travel_day')[0]:
        tool('delete_content', kind='travel_day', id=d['id'])
    check(tool('delete_content', kind='trip', id=tid)[0] == {'ok': True} and not app.load_travel()['trips'],
          'Tage und leere Reise geloescht')

    print('Betrieb')
    res, err = tool('update_site_part', part='design', values={'maintenance': True, 'maintenance_text_de': 'Gleich zurueck'})
    check(not err and not res['adjusted'] and 'Gleich zurueck' in pub.get('/').get_data(as_text=True), f'Wartungsmodus an {err}')
    tool('update_site_part', part='design', values={'maintenance': False})
    res, err = tool('update_site_part', part='sections', values={'album_seconds': 6})
    check(not err and app.load_site()['album_seconds'] == 6, f'ganze Zahl fuer Kommazahl-Feld ({err})')
    for bad in (True, '6'):
        check('must be of type' in tool('update_site_part', part='sections', values={'album_seconds': bad})[1],
              f'album_seconds {bad!r} abgelehnt')
    check('Gleich zurueck' not in pub.get('/').get_data(as_text=True), 'Wartungsmodus aus')
    for key in ('registration_enabled', 'newsletter_enabled', 'public_url', 'visit_archive'):
        check('unknown key' in tool('update_site_part', part='design', values={key: True})[1], f'{key} gesperrt')
    res, err = tool('update_site_part', part='redirects', values={'redirects': [{'from': '/alt', 'to': '/neu'}]})
    check(not err and not res['adjusted'] and pub.get('/alt').status_code in (301, 308), f'Weiterleitung {err}')
    tool('update_site_part', part='sections', values={'poll': {
        'question_de': 'Tee?', 'options': [{'label_de': 'Ja'}, {'label_de': 'Nein'}]}})
    check(len(app.load_site()['sections']['poll']['options']) == 2, 'Umfrage')
    for kind, field in (('project', 'title'), ('page', 'title_de'), ('album', 'title_de'), ('form', 'title_de'),
                        ('library_category', 'name_de'), ('library_entry', 'title_de')):
        for n in 'AB':
            tool('save_content', kind=kind, fields={field: n})
        ids = [e['id'] for e in tool('list_content', kind=kind)[0]]
        res, err = tool('reorder_content', kind=kind, ids=ids[::-1])
        check(not err and [e['id'] for e in tool('list_content', kind=kind)[0]] == ids[::-1], f'{kind} sortiert {err}')
        check('exactly once' in tool('reorder_content', kind=kind, ids=ids[:1])[1], f'{kind}: unvollstaendige Liste abgelehnt')
        for i in ids:
            tool('delete_content', kind=kind, id=i)
    pub.get('/gibtsnicht-xyz', environ_base={'REMOTE_ADDR': '93.184.216.34'}, headers={'User-Agent': 'Mozilla/5.0 Firefox/130'})
    reps = {r: tool('site_report', report=r) for r in ('health', 'seo', 'broken_links', 'versions', 'backups')}
    check(not any(e for _, e in reps.values()), f'Berichte {[e for _, e in reps.values()]}')
    check('93.184' not in json.dumps(reps) and reps['broken_links'][0]['links'], 'Fehlende Adressen ohne Besucher-IP')
    check(tool('create_backup')[0]['ok'] and tool('site_report', report='backups')[0]['backups'], 'Backup')
    def states(kind='site'):
        return [v for v in tool('site_report', report='versions')[0]['versions'] if v['kind'] == kind]
    own = [v['name'] for v in states() if not v['ai']]
    before = {v['name'] for v in states()}
    for n in range(3):
        tool('update_site_part', part='profile', values={'tagline_de': f'Stand {n}'})
    fresh = [v['name'] for v in states() if v['name'] not in before]
    lines = [json.loads((app.REVISIONS_DIR / f).read_text(encoding='utf-8'))['profile']['tagline_de'] for f in fresh]
    check(len(fresh) == 3 and lines[:2] == ['Stand 1', 'Stand 0'], 'vor jeder KI-Aenderung ein eigener Stand')
    app._rotate_revisions(1, 'site', True)
    check(own and [v['name'] for v in states() if not v['ai']] == own, 'Staende des Admins werden nicht verdraengt')
    res, _ = tool('save_content', kind='trip', fields={'name': 'Probe'})
    tool('save_content', kind='trip', id=res['id'], fields={'name': 'Verhunzt'})
    ver = states('travel')[0]['name']
    check(adm.post(f'/api/revisions/{ver}/restore', **ing).status_code == 200
          and app.load_travel()['trips'][0]['name'] == 'Probe', 'Reiseblog aus dem Admin zurueckgeholt')
    tool('delete_content', kind='trip', id=res['id'])
    tool('update_site_part', part='profile', values={'tagline_de': 'Verklickt'})
    ver = states()[0]['name']
    check('no such version' in tool('restore_version', version='../site.json')[1], 'fremder Stand abgelehnt')
    adm.post('/api/mcp/settings', json={'review': True}, **ing)
    tool('restore_version', version=ver)
    ids = [e['id'] for e in tool('list_content', kind='post')[0]]
    check(waiting()[0]['target'] == ver and app.load_site()['profile']['tagline_de'] == 'Verklickt', 'Zurueckholen wartet')
    check(adm.post('/api/mcp/pending/' + waiting()[0]['id'], **ing).status_code == 200
          and app.load_site()['profile']['tagline_de'] != 'Verklickt', 'frueherer Stand zurueck')
    adm.post('/api/mcp/settings', json={'review': False}, **ing)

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
    every += [tool('get_site_part', part=p) for p in ('profile', 'design', 'sections', 'library', 'redirects')]
    every += [tool('site_report', report=r) for r in ('health', 'seo', 'versions')]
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
