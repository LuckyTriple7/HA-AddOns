#!/usr/bin/env python3
"""Rauchtest über alle Routen von MyPage.

Aufruf: python test_routes.py — keine externe Test-Bibliothek noetig.
Laeuft ausserdem bei jeder Aenderung am Code in der CI
(`.github/workflows/test-mypage.yml`); ins Add-on-Image wandert er nicht.

Warum es das gibt: `app.py` ist auf ueber 300 Routen gewachsen, geprueft wurde
davon bisher keine einzige. Ein vertippter Vorlagenwert oder ein umbenanntes
Feld faellt damit erst dem Betreiber der Website auf. Dieser Test ruft jede
Route mit GET auf und verlangt nur eines: **kein 500er**. Das ist wenig, faengt
aber genau die Klasse Fehler, die eine Seite unbenutzbar macht.

Was er ausdruecklich NICHT prueft: ob der Inhalt stimmt. Dafuer braucht es
Tests je Funktion; dieser hier ist das Netz darunter.
"""
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).parent.resolve()
TMP = Path(tempfile.mkdtemp(prefix='mypage-routes-'))

# Muss VOR dem Import von app gesetzt sein: das Modul legt beim Laden seine
# Verzeichnisse an und liest die Optionen.
os.environ['MYPAGE_BASE'] = str(HERE)
os.environ['MYPAGE_DATA'] = str(TMP)
os.environ['MYPAGE_OPTIONS'] = str(TMP)
(TMP / 'options.json').write_text(json.dumps({
    'username': 'pruefer', 'password': 'pruefwort', 'session_hours': 1,
}), encoding='utf-8')

sys.path.insert(0, str(HERE))
import app  # noqa: E402  (Reihenfolge ist Absicht, siehe oben)

FAILS: list[str] = []

# Ein Versuch mehr als die Schwelle — danach muss die Sperre stehen.
RATE_LIMIT_PEER_TEST = 25


def check(cond, msg):
    if cond:
        print(f'  ok   {msg}')
    else:
        print(f'  FEHL {msg}')
        FAILS.append(msg)


# ── Testdaten ────────────────────────────────────────────────────────────────
# Ohne Inhalte antworten die Detailrouten mit 404 und pruefen damit nichts.
# Die Kennungen sind fest, damit sie unten in die Platzhalter passen.

POST_ID = 'aaaaaaaaaaaa'
PROJECT_ID = 'bbbbbbbbbbbb'
FORM_ID = 'cccccccccccc'
LIB_ID = 'dddddddddddd'
PAGE_ID = 'eeeeeeeeeeee'
ALBUM_ID = 'ffffffffffff'
TRIP_ID = '111111111111'
DAY_ID = '222222222222'


def seed():
    site = json.loads(json.dumps(app.DEFAULT_SITE))
    site['profile']['name'] = 'Pruefstand'
    site['design']['public_url'] = 'https://beispiel.invalid'
    site['design']['travel_enabled'] = True
    site['design']['comments_enabled'] = True
    site['posts'] = [{
        'id': POST_ID, 'date': '2026-01-02', 'title_de': 'Testbeitrag',
        'title_en': 'Test post', 'text_de': 'Text mit **Fett**.', 'text_en': 'Text.',
        'tags': ['test'], 'published': True, 'members_only': False,
        'image': '', 'video': '', 'gallery': [], 'meta_de': '', 'meta_en': '',
    }]
    site['pages'] = [{
        'id': PAGE_ID, 'slug': 'testseite', 'visible': True, 'nav': True,
        'title_de': 'Testseite', 'title_en': 'Test page',
        'body_de': 'Inhalt', 'body_en': 'Content', 'meta_de': '', 'meta_en': '',
        'members_only': False,
    }]
    site['projects'] = [{
        'id': PROJECT_ID, 'title': 'Testprojekt', 'desc_de': 'Kurz', 'desc_en': 'Short',
        'long_de': 'Lang genug fuer eine Detailseite.', 'long_en': 'Long enough.',
        'published': True, 'tags': [], 'url': '', 'repo': '',
    }]
    site['forms'] = [{
        'id': FORM_ID, 'slug': 'testformular', 'title_de': 'Testformular',
        'title_en': 'Test form', 'visible': True, 'nav': False, 'notify': False,
        'fields': [{'id': 'f1', 'type': 'text', 'label_de': 'Name', 'label_en': 'Name',
                    'required': True}],
    }]
    site['albums'] = [{
        'id': ALBUM_ID, 'title_de': 'Testalbum', 'title_en': 'Test album',
        'images': [], 'visible': True,
    }]
    site['library']['entries'] = [{
        'id': LIB_ID, 'slug': 'testeintrag', 'visible': True,
        'title_de': 'Testeintrag', 'title_en': 'Test entry',
        'summary_de': 'Kurz', 'summary_en': 'Short',
        'body_de': 'Inhalt', 'body_en': 'Content', 'tags': ['test'],
        'updated': '2026-01-02', 'pdf_mode': '',
    }]
    app.save_site(site)

    travel = {'trips': [{
        'id': TRIP_ID, 'slug': 'testreise', 'name': 'Testreise',
        'destination': 'Nirgendwo', 'travel_start': '2026-01-01',
        'travel_end': '2026-01-03', 'days': [{
            'id': DAY_ID, 'slug': 'tag-1', 'day_number': 1, 'date': '2026-01-01',
            'published': True, 'location': 'Nirgendwo', 'photos': [],
            'article': {'de': {'title': 'Tag 1', 'teaser': 'Kurz', 'body': 'Text'},
                        'en': {'title': 'Day 1', 'teaser': 'Short', 'body': 'Text'}},
        }],
    }]}
    (TMP / 'travel.json').write_text(json.dumps(travel), encoding='utf-8')


# Platzhalter der Routen mit Werten fuellen, die es tatsaechlich gibt.
VALUES = {
    'pid': POST_ID, 'eid': LIB_ID, 'fid': FORM_ID, 'tid': TRIP_ID, 'did': DAY_ID,
    'cid': 'zzzzzzzzzzzz', 'uid': 'zzzzzzzzzzzz', 'mid': 'zzzzzzzzzzzz',
    'sid': 'zzzzzzzzzzzz', 'aid': ALBUM_ID, 'gid': 'zzzzzzzzzzzz',
    'slug': 'testseite', 'tslug': 'testreise', 'dslug': 'tag-1',
    'cat': 'test', 'tag': 'test', 'lang': 'de', 'name': 'nichts.webp',
    'filename': 'nichts.webp', 'token': 'x' * 32, 'key': 'test',
    'game': 'kniffel', 'kind': 'post', 'ident': POST_ID, 'code': 'de',
    'path': 'nichts.txt', 'q': 'test', 'ts': '1',
}

# Routen, die nach draussen telefonieren oder absichtlich lange laufen. Sie
# gehoeren nicht in einen Rauchtest: er soll in Sekunden durchlaufen und auch
# ohne Netz dasselbe Ergebnis liefern.
SKIP_SUBSTRINGS = (
    '/api/github',          # GitHub-API
    '/api/geoip',           # Datensatz herunterladen
    '/api/ai/',             # Gemini
    '/api/translate',       # Uebersetzungsdienst
    '/api/indexnow',        # Suchmaschinen anpingen
    '/api/backup',          # ZIP ueber den ganzen Datenbestand
    '/api/export',          # statischer Export
    '/api/travel/ha/',      # Home-Assistant-Supervisor
    '/api/library/entries/<eid>/pdf',
)
# `/health` steht hier bewusst NICHT: Als Teilzeichenkette haette es zugleich
# `/api/health` mit ausgeschlossen — und ausgerechnet die Zustandsanzeige waere
# dann ungeprueft geblieben, ohne dass es jemandem auffaellt.


def build_url(rule) -> str | None:
    """Konkrete Adresse aus einer Regel — None, wenn ein Platzhalter fehlt."""
    url = rule.rule
    for arg in rule.arguments:
        val = VALUES.get(arg)
        if val is None:
            return None
        url = url.replace(f'<{arg}>', val)
        for conv in ('string', 'int', 'path', 'float'):
            url = url.replace(f'<{conv}:{arg}>', val)
    return None if '<' in url else url


def routes_of(flask_app):
    """(geprueft, uebersprungen, ohne GET) — die zweite Zahl ist die ehrliche."""
    out, skipped, no_get = [], [], 0
    for rule in flask_app.url_map.iter_rules():
        if rule.endpoint == 'static':
            continue
        if 'GET' not in (rule.methods or set()):
            no_get += 1
            continue
        if any(s in rule.rule for s in SKIP_SUBSTRINGS):
            skipped.append(rule.rule + '  (spricht nach draussen)')
            continue
        url = build_url(rule)
        if url:
            out.append((rule.rule, url))
        else:
            missing = [a for a in rule.arguments if a not in VALUES]
            skipped.append(rule.rule + f'  (kein Wert fuer {", ".join(missing)})')
    return sorted(set(out)), sorted(set(skipped)), no_get


def run(label, client, urls):
    """Jede Adresse aufrufen. Durchgefallen ist nur, was 5xx liefert oder wirft."""
    print(f'\n{label}: {len(urls)} Routen')
    bad = []
    for rule, url in urls:
        try:
            resp = client.get(url)
            code = resp.status_code
        except Exception as e:      # noqa: BLE001 — genau das ist der Fund
            bad.append(f'{rule} -> Ausnahme: {type(e).__name__}: {e}')
            continue
        if code >= 500:
            bad.append(f'{rule} -> HTTP {code}')
    for b in bad:
        print(f'  FEHL {b}')
        FAILS.append(f'{label}: {b}')
    check(not bad, f'{label}: kein Serverfehler auf {len(urls)} Routen')
    return len(urls)


def main():
    seed()
    pub = app.public_app.test_client()
    adm = app.admin_app.test_client()

    # Anmeldung ueber den echten Weg — damit deckt der Test zugleich ab, dass
    # der Login ueberhaupt funktioniert.
    r = adm.post('/login', data={'username': 'pruefer', 'password': 'pruefwort'})
    check(r.status_code in (200, 302), 'Anmeldung am Admin moeglich')

    pub_urls, pub_skip, pub_nog = routes_of(app.public_app)
    adm_urls, adm_skip, adm_nog = routes_of(app.admin_app)
    n_pub = run('oeffentlich', pub, pub_urls)
    n_adm = run('Admin', adm, adm_urls)

    # Ein paar Adressen, die es nicht gibt: muessen 404 sein, nicht 500.
    for url in ('/gibtsnicht', '/blog/xxxxxxxxxxxx', '/seite/gibtsnicht',
                '/bibliothek/gibtsnicht', '/reiseblog/x/y'):
        check(pub.get(url).status_code == 404, f'unbekannte Adresse {url} -> 404')

    check_single_language(pub)

    # Profilbild-Form „auto": quadratisch → abgerundet, breit → unbeschnitten.
    # Ein breites Logo im Quadrat verlor bis 0.12.3 links und rechts die Hälfte.
    if app._HAS_PIL:
        from PIL import Image
        Image.new('RGB', (600, 200)).save(app.UPLOADS_DIR / 'breit.png')
        Image.new('RGB', (300, 300)).save(app.UPLOADS_DIR / 'quadrat.png')
        d = {'avatar_shape': 'auto'}
        check(app.avatar_class(d, '/uploads/breit.png') == 'free', 'auto: breites Bild unbeschnitten')
        check(app.avatar_class(d, 'uploads/quadrat.png') == 'rounded', 'auto: quadratisches Bild abgerundet')
        check(app.avatar_class(d, 'https://example.com/x.png') == 'rounded auto',
              'auto: fremdes Bild entscheidet der Browser')
        check(app.avatar_class({'avatar_shape': 'rounded'}, '/uploads/breit.png') == 'rounded',
              'feste Form bleibt fest')
        check(app.avatar_class(d, '/uploads/../options.json') == 'rounded auto',
              'auto: kein Zugriff außerhalb von uploads')
        site = app.load_site()
        site['profile']['avatar'] = '/uploads/breit.png'
        site['design']['avatar_shape'] = 'auto'
        app.save_site(site)
        html = app.public_app.test_client().get('/').get_data(as_text=True)
        check('class="avatar free"' in html, 'Startseite: breites Profilbild mit Klasse free')

        # Responsive Bilder: kleinere Fassungen über ?w=, gerechnet beim Abruf
        # und im Bild-Zwischenspeicher abgelegt (nie als eigene Uploads).
        Image.new('RGBA', (1600, 900), (10, 20, 30, 128)).save(app.UPLOADS_DIR / 'gross.png')
        Image.new('RGB', (400, 300)).save(app.UPLOADS_DIR / 'klein.png')
        with app.public_app.test_request_context('/'):
            ss = str(app.img_srcset('/uploads/gross.png', '100vw'))
            check('/uploads/gross.png?w=480 480w' in ss and '?w=960 960w' in ss
                  and '/uploads/gross.png 1600w' in ss and 'sizes="100vw"' in ss,
                  f'srcset mit 480/960/Original ({ss})')
            check(str(app.img_srcset('/uploads/klein.png')) == '', 'kleines Bild ohne srcset')
            check(str(app.img_srcset('https://example.com/x.png')) == '', 'fremdes Bild ohne srcset')
            md = app.render_md('![x](/uploads/gross.png)')
            check('srcset="/uploads/gross.png?w=480 480w' in md, 'srcset im Markdown')
        with app.public_app.test_request_context('/', headers={'X-MyPage-Export': '1'}):
            check(str(app.img_srcset('/uploads/gross.png')) == '', 'statischer Export ohne srcset')
        check('srcset="/uploads/breit.png?w=480 480w, /uploads/breit.png 600w"' in html,
              'Startseite: Profilbild mit srcset')
        r = pub.get('/uploads/gross.png?w=480')
        check(r.status_code == 200 and r.mimetype == 'image/webp', f'Fassung 480 ausgeliefert ({r.status_code})')
        import io as _io
        with Image.open(_io.BytesIO(r.data)) as im:
            check(im.size == (480, 270) and im.mode == 'RGBA',
                  f'480 px breit, Seitenverhältnis und Transparenz erhalten ({im.size}, {im.mode})')
        r.close()
        cache = [f.name for f in app.WM_CACHE_DIR.glob('gross-w480*.webp')]
        check(len(cache) == 1, f'Fassung im Zwischenspeicher ({cache})')
        orph, _b = app._unused_wm_cache()
        check(not any(f.name in cache for f in orph), 'Fassung gilt nicht als verwaist')
        r = pub.get('/uploads/gross.png?w=123')
        check(r.status_code == 200 and r.mimetype == 'image/png', 'freie Breite → Original')
        r.close()
        r = pub.get('/uploads/klein.png?w=480')
        check(r.status_code == 200 and r.mimetype == 'image/png', 'kein Hochrechnen kleiner Bilder')
        r.close()
        Image.new('RGB', (1200, 800), (200, 200, 200)).save(app.UPLOADS_DIR / 'bild-ai.png')
        r = pub.get('/uploads/bild-ai.png?w=480')
        with Image.open(_io.BytesIO(r.data)) as im:
            # Ganze Ecke statt eines Punktes: welcher Punkt Schrift trägt, hängt an
            # der installierten Schriftart.
            lo, hi = im.convert('L').crop((380, 295, 480, 320)).getextrema()
            check(r.mimetype == 'image/webp' and im.size == (480, 320) and hi - lo > 40,
                  'KI-Bild: verkleinert und weiter gekennzeichnet')
        r.close()
        # Vorschau im Admin: Reisetage und Bibliothek verweisen auf /img/.
        adm_img = app.admin_app.test_client()
        check(adm_img.get('/img/klein.png').status_code == 401, 'Admin: /img/ nur angemeldet')
        r = adm_img.get('/img/klein.png', headers={'X-Ingress-Path': '/x'},
                        environ_base={'REMOTE_ADDR': '172.30.32.2'})
        check(r.status_code == 200 and r.mimetype.startswith('image/'), f'Admin: /img/ für die Vorschau ({r.status_code})')
        r.close()
        check(app._wm_cache_forget('gross.png') >= 1 and not list(app.WM_CACHE_DIR.glob('gross-w480*')),
              'Ersetzen/Löschen räumt die Fassungen mit weg')

    # schema.org: Startseite als @graph (Betrieb mit Öffnungszeiten, Leistungen,
    # Terminen, FAQ), Brotkrumen auf den Unterseiten, dateModified am Beitrag.
    import re as _re
    def _lds(html):
        return [json.loads(x) for x in _re.findall(
            r'<script type="application/ld\+json">(.*?)</script>', html, _re.S)]
    site = app.load_site()
    site['design'].update({'entity_type': 'localbusiness', 'allow_indexing': True,
                           'site_title': 'Pruefbetrieb'})
    site['sections']['location'] = {'name': 'Laden', 'address': 'Musterstraße 1, 12345 Musterstadt',
                                    'hours_de': 'Mo–Fr 9–17 Uhr\nSa 10–14 Uhr\nSo geschlossen',
                                    'hours_en': '', 'area_de': 'Musterstadt und 30 km Umkreis',
                                    'area_en': '', 'lat': '52.520000', 'lng': '13.405000',
                                    'show_map': False}
    site['sections']['services'] = [
        {'icon': '', 'title_de': 'Webseiten', 'title_en': 'Websites', 'desc_de': 'Mit WordPress.',
         'desc_en': '', 'price': 'ab 990 €'},
        {'icon': '', 'title_de': 'Support', 'title_en': '', 'desc_de': '', 'desc_en': '', 'price': '75 €/h'}]
    site['sections']['events'] = [
        {'date': '2099-05-01 19:00', 'title_de': 'Tag der offenen Tür', 'title_en': '',
         'location': '', 'url': ''},
        {'date': '2099-06-01', 'title_de': 'Stadtfest', 'title_en': '',
         'location': 'Marktplatz, 12345 Musterstadt', 'url': 'https://example.com/fest'},
        {'date': '2001-01-01', 'title_de': 'Vorbei', 'title_en': '', 'location': 'X', 'url': ''},
        {'date': 'irgendwann', 'title_de': 'Unklar', 'title_en': '', 'location': 'X', 'url': ''}]
    site['sections']['faq'] = [{'q_de': 'Parken?', 'q_en': '', 'a_de': 'Ja, **hinter** dem Haus.', 'a_en': ''}]
    app.save_site(site)
    home = pub.get('/').get_data(as_text=True)
    check('Musterstadt und 30 km Umkreis</div>' in home, 'Einsatzgebiet steht im Standort-Kasten')
    check('class="svc-grid"' in home, 'Angebote: Kacheln als Standard')
    _ing = dict(headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    for lay, marker in (('list', 'class="svc-list"'), ('accordion', 'class="svc-acc-grid"')):
        r = adm.post('/api/sections', json={'services_layout': lay}, **_ing)
        h = pub.get('/').get_data(as_text=True)
        check(r.status_code == 200 and marker in h and 'class="svc-grid"' not in h, f'Angebote als {lay}')
    h = pub.get('/').get_data(as_text=True)
    check('<details class="svc-acc" style="order:' in h and 'svc-acc-plain' in h,
          'Aufklappbar: ohne Beschreibung kein Aufklapp-Element')
    adm.post('/api/sections', json={'services_layout': 'quatsch'}, **_ing)
    for sent, want in ((8, 8.0), ('', 8.0), (0, 2.0), (99, 30.0), ('4.5', 4.5)):
        adm.post('/api/sections', json={'album_seconds': sent}, **_ing)
        got = app.load_site().get('album_seconds')
        check(got == want, f'Diashow-Tempo {sent!r} → {want} ({got})')
    check('class="nav-drop"' not in h, 'Aufklappmenü: ab Werk aus')
    for hrs in (1, 8):
        adm.post('/api/preview-link', json={'hours': hrs}, **_ing)
    pl = adm.get('/api/preview-link', **_ing).get_json()['links']
    tok = pl[0]['url'].split('=', 1)[1]
    check(len(pl) == 2 and pl[0]['expires'] > pl[1]['expires'] and app.preview_token_hours(tok) == 8
          and adm.get('/api/preview-link').status_code == 401, 'Vorschau-Links: bleiben sichtbar, neuester zuerst')
    adm.post('/api/preview-link/revoke', json={}, **_ing)
    check(adm.get('/api/preview-link', **_ing).get_json()['links'] == [] and app.preview_token_hours(tok) is None,
          'Vorschau-Links: Zurückziehen leert die Liste und sperrt')
    old_projects = app.load_site().get('projects', [])
    site = app.load_site()
    site['projects'] = [{'id': 'navdetail', 'title': 'Mit Seite', 'long_de': 'Text'},
                        {'id': 'navrepo', 'title': 'Nur Repo', 'repo_url': 'https://github.com/a/b'},
                        {'id': 'navdraft', 'title': 'Entwurf', 'long_de': 'x', 'published': False}]
    app.save_site(site)
    adm.post('/api/sections', json={'services_nav_menu': True, 'projects_nav_menu': True}, **_ing)
    h = pub.get('/').get_data(as_text=True)
    nav = h.split('<nav class="site-nav"', 1)[1].split('</nav>', 1)[0]
    check(nav.count('class="nav-drop"') == 2 and '<a href="/p/navdetail">' in nav
          and '<a href="https://github.com/a/b" target="_blank"' in nav and 'Entwurf' not in nav,
          'Aufklappmenü: Projekte mit Detailseite bzw. Repo, ohne Entwürfe')
    check('href="#angebot-1"' in nav and h.count('id="angebot-1"') == 1, 'Aufklappmenü: Angebot hat ein Sprungziel')
    site = app.load_site()
    saved = {k: json.loads(json.dumps(site.get(k))) for k in ('albums', 'posts', 'library')}
    blog_on, lib_on = site['design'].get('blog_enabled'), site['design'].get('library_enabled')
    site['design']['blog_enabled'] = site['design']['library_enabled'] = True
    site['albums'] = [{'id': 'a1', 'title_de': 'Geheim', 'images': ['/uploads/x.webp'], 'members_only': True},
                      {'id': 'a2', 'title_de': 'Ostsee', 'images': ['/uploads/y.webp']}]
    site['posts'] = [{'id': f'post{i:02d}', 'title_de': f'Beitrag {i}', 'date': f'2026-01-{i:02d}', 'published': True}
                     for i in range(1, 18)] + [{'id': 'postx', 'title_de': 'Geplant', 'date': '2999-01-01', 'published': True}]
    app._library(site)['categories'] = [{'id': 'k1', 'name_de': 'Klimatabellen'}]
    app._library(site)['entries'] = [{'id': 'e1', 'slug': 'kreta', 'title_de': 'Kreta', 'visible': True},
                                     {'id': 'e3', 'slug': 'kreta-klima', 'title_de': 'Kreta', 'visible': True, 'cat': 'k1'},
                                     {'id': 'e2', 'slug': 'weg', 'title_de': 'Versteckt', 'visible': False}]
    app.save_site(site)
    adm.post('/api/sections', json={'photos_nav_menu': True, 'blog_nav_menu': True}, **_ing)
    adm.post('/api/library/settings', json={'nav': True, 'nav_menu': True}, **_ing)
    h = pub.get('/').get_data(as_text=True)
    nav = h.split('<nav class="site-nav"', 1)[1].split('</nav>', 1)[0]
    check('<a href="/bereich">🔒 Geheim</a><a href="#album-2">Ostsee</a>' in nav and h.count('id="album-2"') == 1,
          'Aufklappmenü: Alben, gesperrtes führt zur Anmeldung')
    check('/blog/post17"' in nav and '/blog/post03"' in nav and '/blog/post02"' not in nav
          and 'Geplant' not in nav and '<a href="/blog">' in nav, 'Aufklappmenü: 15 neueste Beiträge, keine geplanten')
    check('<a href="/bibliothek/kreta">Kreta</a><a href="/bibliothek/kreta-klima">Kreta <small>Klimatabellen</small></a>'
          '<a href="/bibliothek">' in nav and 'Versteckt' not in nav,
          'Aufklappmenü: Bibliothek mit Kategorie, ohne versteckte Einträge')
    check('class="nav-sub"><a href="/reiseblog/' not in nav, 'Aufklappmenü: Reisen ab Werk aus')
    adm.post('/api/sections', json={'travel_nav_menu': True}, **_ing)
    nav = pub.get('/').get_data(as_text=True).split('<nav class="site-nav"', 1)[1].split('</nav>', 1)[0]
    check('<a href="#reiseblog">Reisen</a><div class="nav-sub"><a href="/reiseblog/testreise">' in nav
          and '<a href="/reiseblog">' in nav, 'Aufklappmenü: Reisen und Link zur Übersicht')
    site = app.load_site()
    for k, v in saved.items():
        site[k] = v
    site['design']['blog_enabled'], site['design']['library_enabled'] = blog_on, lib_on
    site['photos_nav_menu'] = site['blog_nav_menu'] = site['travel_nav_menu'] = False
    site['projects'] = old_projects
    site['services_nav_menu'] = site['projects_nav_menu'] = False
    app.save_site(site)
    # Symbole: Lucide als Inline-SVG, Emoji bleibt Text, Unbekanntes fällt weg
    check(len(app.LUCIDE) > 1000, f'Lucide-Symbole geladen ({len(app.LUCIDE)})')
    check(app.clean_icon_field('lu:cloud') == 'lu:cloud' and app.clean_icon_field('lu:gibtsnicht') == ''
          and app.clean_icon_field('🛠') == '🛠', 'Symbolfeld: Lucide geprüft, Emoji bleibt')
    check(app._clean_icon('Shield-Check') == 'lu:shield-check' and app._clean_icon('Web') == ''
          and app._clean_icon('☁️') == '☁️', 'KI-Symbol: Lucide-Name erkannt, Wörter verworfen')
    check('<svg class="lu"' in str(app.icon_html('lu:cloud')) and str(app.icon_html('<b>')) == '&lt;b&gt;',
          'icon_html: SVG bzw. escapter Text')
    r = adm.post('/api/sections', json={
        'services': [{'icon': 'lu:monitor', 'title_de': 'Webdesign'}, {'icon': 'lu:<script>', 'title_de': 'X'}],
        'facts': [{'value': '24/7', 'label_de': 'Support', 'icon': 'lu:headset'}],
        'team': [{'name': 'Kim', 'icon': 'lu:user'}]}, **_ing)
    st = app.load_site()['sections']
    check(r.status_code == 200 and st['services'][0]['icon'] == 'lu:monitor' and st['services'][1]['icon'] == ''
          and st['facts'][0]['icon'] == 'lu:headset' and st['team'][0]['icon'] == 'lu:user',
          'Symbole werden gespeichert, ungültige verworfen')
    h = pub.get('/').get_data(as_text=True)
    check(h.count('<svg class="lu"') >= 2 and 'team-ph-icon' in h and '.lu { color: var(--accent); }' in h,
          'Seite: Lucide inline, Team-Symbol ohne Foto, Akzentfarbe an')
    check(adm.get('/lucide/sprite.svg').status_code == 401 and adm.get('/lucide/sprite.svg', **_ing).status_code == 200
          and adm.get('/lucide/LICENSE', **_ing).status_code == 404, 'Sprite nur angemeldet, nur die zwei Dateien')
    check(app.load_site().get('services_layout') == 'accordion', 'unbekannte Darstellung wird ignoriert')
    site = app.load_site()
    ld = _lds(home)
    g = ld[0].get('@graph') if ld else None
    check(bool(g), 'Startseite: JSON-LD als @graph')
    if g:
        main = g[0]
        check(main['@type'] == 'LocalBusiness' and main['address'].get('postalCode') == '12345'
              and main['address'].get('addressCountry') == 'DE', 'LocalBusiness mit zerlegter Adresse')
        oh = main.get('openingHoursSpecification') or []
        check([(x['dayOfWeek'], x['opens'], x['closes']) for x in oh] ==
              [(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], '09:00', '17:00'),
               (['Saturday'], '10:00', '14:00')], f'Öffnungszeiten als Spezifikation ({oh})')
        check('openingHours' not in main, 'kein Freitext mehr in openingHours')
        offers = main.get('makesOffer') or []
        check(len(offers) == 2 and offers[0]['priceSpecification'] ==
              {'@type': 'PriceSpecification', 'minPrice': '990', 'priceCurrency': 'EUR'}
              and 'priceSpecification' not in offers[1], 'Leistungen: Preis nur, wenn eindeutig')
        check(main.get('areaServed') == 'Musterstadt und 30 km Umkreis'
              and all(o['itemOffered'].get('areaServed') == main.get('areaServed') for o in offers),
              'Einsatzgebiet am Betrieb und an jedem Angebot')
        evs = [x for x in g if x['@type'] == 'Event']
        check([e['name'] for e in evs] == ['Tag der offenen Tür', 'Stadtfest'],
              f'nur kommende, lesbare Termine ({[e["name"] for e in evs]})')
        if len(evs) == 2:
            check(evs[0]['startDate'] == '2099-05-01T19:00'
                  and evs[0]['location']['address'].get('streetAddress') == 'Musterstraße 1',
                  'Termin ohne Ort: Adresse des Betriebs')
            check(evs[1]['location']['address'].get('postalCode') == '12345'
                  and evs[1]['url'] == 'https://example.com/fest', 'Termin mit eigenem Ort und Link')
        faq = [x for x in g if x['@type'] == 'FAQPage']
        check(faq and faq[0]['mainEntity'][0]['acceptedAnswer']['text'] == 'Ja, hinter dem Haus.',
              'FAQ als Klartext')
    site['sections']['location']['hours_de'] = 'Mo–Fr 9–17 Uhr, außer in den Ferien'
    site['hidden_sections'] = ['faq', 'events']
    app.save_site(site)
    top = (_lds(pub.get('/').get_data(as_text=True)) or [{}])[0]
    g = top.get('@graph') or [top]
    check(g[0].get('@type') == 'LocalBusiness' and 'openingHoursSpecification' not in g[0],
          'unklare Öffnungszeiten werden weggelassen')
    check(not any(x['@type'] in ('Event', 'FAQPage') for x in g), 'ausgeblendete Abschnitte nicht im JSON-LD')
    site['design']['allow_indexing'] = False
    app.save_site(site)
    ld = _lds(pub.get('/').get_data(as_text=True))
    check(ld and '@graph' not in ld[0] and 'makesOffer' not in ld[0],
          'ohne Indexierung nur das Hauptobjekt')
    check(not any(x.get('@type') == 'BreadcrumbList' for x in _lds(pub.get(f'/blog/{POST_ID}').get_data(as_text=True))),
          'ohne Indexierung keine Brotkrumen')
    site['design']['allow_indexing'] = True
    app.save_site(site)
    bc = [x for x in _lds(pub.get(f'/blog/{POST_ID}').get_data(as_text=True)) if x.get('@type') == 'BreadcrumbList']
    check(bc and [i['name'] for i in bc[0]['itemListElement']] == ['Pruefbetrieb', 'Blog', 'Testbeitrag']
          and bc[0]['itemListElement'][1]['item'] == 'https://beispiel.invalid/blog'
          and 'item' not in bc[0]['itemListElement'][2], 'Brotkrumen am Beitrag')
    bc = [x for x in _lds(pub.get('/reiseblog/testreise').get_data(as_text=True)) if x.get('@type') == 'BreadcrumbList']
    check(bc and len(bc[0]['itemListElement']) == 3, 'Brotkrumen an der Reise')
    # dateModified: nur nach echter Inhaltsänderung
    post = next(p for p in app.load_site()['posts'] if p['id'] == POST_ID)
    ingress = dict(headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    rr = app.admin_app.test_client().put(f'/api/posts/{POST_ID}', json=dict(post), **ingress)
    check(rr.status_code == 200, f'Beitrag speichern ({rr.status_code})')
    check('updated' not in next(p for p in app.load_site()['posts'] if p['id'] == POST_ID),
          'Speichern ohne Änderung setzt kein Änderungsdatum')
    app.admin_app.test_client().put(f'/api/posts/{POST_ID}', json=dict(post, text_de='Neuer Text.'), **ingress)
    upd = next(p for p in app.load_site()['posts'] if p['id'] == POST_ID).get('updated')
    check(upd == app.date.today().isoformat(), f'Inhaltsänderung setzt updated ({upd})')
    bp = [x for x in _lds(pub.get(f'/blog/{POST_ID}').get_data(as_text=True)) if x.get('@type') == 'BlogPosting']
    check(upd and bp and bp[0].get('dateModified') == upd, 'BlogPosting mit dateModified')

    # SEO-Ampel je Beitrag
    def _lv(res, cid):
        return next((c['level'] for c in res if c['id'] == cid), None)
    long_text = '## Teil eins\n\n' + ('Wort ' * 320) + '\n\n![Ein Bild](/uploads/gross.png)'
    good = {'title_de': 'Ein ordentlicher Beitragstitel', 'meta_de': 'x' * 120,
            'text_de': long_text, 'image': '/uploads/quadrat.png', 'gallery': []}
    ck = app.seo_check_post(good, alts={'quadrat.png': {'de': 'Quadrat', 'en': ''}})
    check(list(ck) == ['de'] and app.seo_level(ck) == 'good',
          f'guter Beitrag: alles grün, Englisch ohne Inhalt nicht geprüft ({ck})')
    ck = app.seo_check_post({'title_de': '', 'text_de': 'kurz', 'title_en': 'x' * 70,
                             'text_en': '# Doppelt\n\n' + 'word ' * 200, 'image': '',
                             'gallery': ['/uploads/ohne.png']}, alts={})
    de, en = ck['de'], ck['en']
    check(_lv(de, 'title') == 'bad' and _lv(de, 'words') == 'bad' and app.seo_level(ck) == 'bad',
          'fehlender Titel und kaum Text: rot')
    check(_lv(de, 'desc_auto') == 'warn' and _lv(de, 'image') == 'warn' and _lv(de, 'alts') == 'warn',
          'ohne Beschreibung, Titelbild und Alternativtext: gelb')
    check(_lv(en, 'title_long') == 'warn' and _lv(en, 'h1') == 'warn' and _lv(en, 'words') == 'warn'
          and _lv(en, 'headings') is None, 'Englisch: langer Titel, # im Text, 200 Wörter')
    ck = app.seo_check_post({'title_de': 'Titel lang genug hier', 'text_de': 'Wort ' * 400,
                             'meta_de': 'kurz', 'image': '', 'gallery': []}, alts={})
    check(_lv(ck['de'], 'headings') == 'warn' and _lv(ck['de'], 'desc_short') == 'warn'
          and _lv(ck['de'], 'alts') is None, 'langer Text ohne ## gelb, ohne Bilder keine Alt-Prüfung')
    ck = app.seo_check_post({'title_de': 'Titel lang genug hier', 'image': '', 'gallery': [],
                             'text_de': '## Echt\n\n```bash\n# Kommentar\nls\n```\n\n' + 'Wort ' * 400}, alts={})
    check(_lv(ck['de'], 'h1') is None and _lv(ck['de'], 'headings') == 'good',
          '# im Codeblock gilt nicht als Überschrift')
    ing2 = dict(headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    ac = app.admin_app.test_client()
    r = ac.post('/api/seo/post-check', json={'title_de': 'Hallo', 'text_de': 'kurz'}, **ing2)
    check(r.status_code == 200 and r.get_json()['level'] == 'bad', 'Route: Editor-Prüfung')
    r = ac.get('/api/seo/posts', **ing2)
    check(r.status_code == 200 and r.get_json().get(POST_ID) in ('good', 'warn', 'bad'),
          f'Route: Stufe je Beitrag ({r.get_json()})')
    check(app.admin_app.test_client().get('/api/seo/posts').status_code == 401, 'SEO-Routen nur angemeldet')

    # Abschnitt „Über uns“: Speichern bereinigt, Startseite zeigt ihn oben,
    # Knopf-Ziel nur aus erlaubten Formen, Zielgruppen in schema.org.
    for u, ok in (('#kontakt', True), ('/leistungen', True), ('https://example.com', True),
                  ('tel:+49301234', True), ('mailto:a@b.de', True), ('//evil.example', False),
                  ('/\\evil.example', False), ('javascript:alert(1)', False), ('#a b', False)):
        check(bool(app.about_cta_url(u)) == ok, f'Knopf-Ziel {u!r} {"erlaubt" if ok else "abgelehnt"}')
    check(app.merge_section_order(['news', 'faq'])[0] == 'about', 'alte Reihenfolge: Über uns vorn')
    check(app.merge_section_order(['news', 'about'])[:2] == ['news', 'about'], 'verschobenes Über uns bleibt')
    hl = [{'icon': '🤝', 'title_de': f'Stärke {i}', 'title_en': '', 'text_de': 'Satz.', 'text_en': ''}
          for i in range(8)] + [{'title_de': '', 'text_de': 'ohne Titel'}]
    r = ac.post('/api/sections', json={'about': {
        'lead_de': 'Wir betreuen Ihre IT.', 'text_de': 'Erster Absatz.\n\nZweiter Absatz.',
        'image': '', 'image_pos': 'quer', 'highlights': hl,
        'audience_de': 'Unternehmen, Vereine; Unternehmen', 'cta_label_de': 'Schreiben Sie uns',
        'cta_url': '//evil.example'}}, **ing2)
    check(r.status_code == 200, f'Über uns speichern ({r.status_code})')
    ab = app.load_site()['sections'].get('about') or {}
    check(len(ab.get('highlights', [])) == 6 and ab.get('image_pos') == 'right' and ab.get('cta_url') == '',
          'Über uns bereinigt: sechs Stärken, Bildlage, fremdes Knopf-Ziel verworfen')
    home = pub.get('/').get_data(as_text=True)
    check('id="ueber-uns"' in home and 'Wir betreuen Ihre IT.' in home and '<p>Zweiter Absatz.</p>' in home,
          'Startseite zeigt Über uns mit Absätzen')
    check(home.count('class="chip"') == 2 and 'href="#kontakt">Schreiben Sie uns' in home,
          'Zielgruppen ohne Doppelte, Knopf springt zum Kontakt')
    check(home.find('id="ueber-uns"') < home.find('class="section-title" id="services"'),
          'Über uns steht vor den Leistungen')
    ld0 = (_lds(home) or [{}])[0]
    offers = ((ld0.get('@graph') or [ld0])[0].get('makesOffer')) or []
    check(offers and [a['audienceType'] for a in offers[0]['itemOffered'].get('audience', [])]
          == ['Unternehmen', 'Vereine'], 'schema.org: Zielgruppen an den Leistungen')
    site = app.load_site()
    site['hidden_sections'] = ['about']
    app.save_site(site)
    home = pub.get('/').get_data(as_text=True)
    check('id="ueber-uns"' not in home and 'audience' not in home.split('application/ld+json')[1][:4000],
          'ausgeblendet: weder auf der Seite noch in schema.org')
    site['hidden_sections'] = []
    app.save_site(site)

    hc = {r['id']: r for r in app.health_checks()}
    check(hc['ai']['level'] == 'off', 'Systemzustand: ohne KI-Zugang „nicht eingerichtet“')
    check(hc['weasy']['level'] == 'off' and hc['weasy']['detail'] in ('', 'missing'),
          'Systemzustand: PDF-Erzeugung ungenutzt, je nach Installation bereit oder fehlend')
    # Hilfe ohne KI-Anbieter: passende Doku-Abschnitte statt einer Antwort
    r = ac.post('/api/help/ask', json={'q': 'Wie richte ich eine Weiterleitung ein?'}, **ing2)
    d = r.get_json() or {}
    check(r.status_code == 200 and d.get('ai') is False and d.get('sections')
          and all(x.get('title') and x.get('text') for x in d['sections']),
          f'Hilfe ohne KI liefert Doku-Abschnitte ({[x.get("title") for x in d.get("sections", [])][:2]})')

    # Ohne Anmeldung darf keine Admin-API Daten herausgeben.
    anon = app.admin_app.test_client()
    for url in ('/api/site', '/api/health', '/api/stats/notfound', '/api/uploads/list'):
        code = anon.get(url).status_code
        check(code in (401, 302), f'ohne Anmeldung {url} -> {code}')
    # Schreibende Admin-Routen ebenso — /api/uploads/cleanup war bis 0.11.28 die
    # einzige ohne Pruefung und loeschte Dateien fuer jeden, der sie aufrief.
    for url in ('/api/uploads/cleanup', '/api/log/clear', '/api/stats/notfound/clear'):
        code = anon.post(url, json={}).status_code
        check(code in (401, 302), f'ohne Anmeldung POST {url} -> {code}')

    # Hinter dem HA-Ingress meldet Home Assistant den Benutzer an, MyPage laesst
    # solche Anfragen ohne eigene Sitzung durch. Bis 0.11.28 genuegte dafuer die
    # Kopfzeile X-Ingress-Path allein — ein curl gegen Port 17761 bekam damit
    # vollen Admin-Zugriff. Diese Pruefungen halten den Fall fest: Nur die
    # tatsaechliche Absenderadresse aus dem Supervisor-Netz zaehlt.
    ing = {'X-Ingress-Path': '/x'}
    check(anon.get('/api/site', headers=ing).status_code == 401,
          'Ingress-Kopfzeile allein oeffnet den Admin nicht')
    check(anon.get('/api/site', headers={**ing, 'X-Forwarded-For': '172.30.32.2'}
                   ).status_code == 401,
          'gefaelschtes X-Forwarded-For hebelt die Ingress-Pruefung nicht aus')
    check(anon.get('/api/site', headers=ing,
                   environ_base={'REMOTE_ADDR': '172.30.34.9'}).status_code == 401,
          'Adresse neben dem Supervisor-Netz gilt nicht als Ingress')
    # Im selben Docker-Netz, aber nicht der Supervisor: das Gateway (Reverse
    # Proxy im Host-Netz, HA Core) und andere Add-ons. Bis 0.30.0 kamen beide
    # mit der Kopfzeile ohne Anmeldung durch.
    for addr, wer in (('172.30.32.1', 'Docker-Gateway'), ('172.30.33.5', 'anderes Add-on')):
        check(anon.get('/api/site', headers=ing,
                       environ_base={'REMOTE_ADDR': addr}).status_code == 401,
              f'{wer} ({addr}) gilt nicht als Ingress')
    check(anon.get('/api/site', headers=ing,
                   environ_base={'REMOTE_ADDR': '172.30.32.2'}).status_code == 200,
          'echter Ingress (Absender im Supervisor-Netz) kommt weiterhin durch')
    check(anon.get('/api/site',
                   environ_base={'REMOTE_ADDR': '172.30.32.2'}).status_code == 401,
          'Supervisor-Adresse ohne Ingress-Kopfzeile reicht nicht')

    # Besucheradresse: Kopfzeilen nur von einem Zwischenglied. Direkt erreichbar
    # konnte sich sonst jeder eine Adresse aussuchen — und die Login-Sperre
    # zaehlt je Adresse, war also durch Weiterdrehen der Kopfzeile wirkungslos.
    with app.public_app.test_request_context('/', headers={'X-Real-IP': '8.8.8.8'},
                                             environ_base={'REMOTE_ADDR': '45.33.12.9'}):
        from flask import request as rq
        check(app.get_client_ip(rq) == '45.33.12.9',
              'direkte Verbindung: gefaelschtes X-Real-IP wird nicht uebernommen')
    with app.public_app.test_request_context('/', headers={'X-Real-IP': '8.8.8.8'},
                                             environ_base={'REMOTE_ADDR': '172.30.32.1'}):
        from flask import request as rq
        check(app.get_client_ip(rq) == '8.8.8.8',
              'hinter dem Proxy zaehlt die gemeldete Adresse weiterhin')

    # Die Meldung steht in einer Datei: auch nach einem Neustart (frische
    # Prozess-Variablen) muss der erste echte Besucher sie loeschen.
    app.health_note('client_ip', 'alt')
    app._last_ip_warning, app._ip_note_maybe = 0.0, True
    app._clear_ip_warning()
    check('client_ip' not in app.health_notes(),
          'alte Besucher-Adressen-Meldung verschwindet auch nach einem Neustart')

    # Direktaufruf ueber die IP-Adresse ist kein Proxy-Fehler
    for host, hdr, want in (('192.168.1.5:17760', {}, False), ('[fd00::1]:17760', {}, False),
                            ('meine-domain.de', {}, True),
                            ('192.168.1.5', {'X-Forwarded-For': '192.168.1.9'}, True)):
        app.health_note('client_ip', ok=True)
        app._last_ip_warning = 0.0
        app.public_app.test_client().get('/', headers={'Host': host, **hdr},
                                         environ_base={'REMOTE_ADDR': '172.18.0.1'})
        check(('client_ip' in app.health_notes()) is want, f'Besucher-Adresse: Aufruf ueber {host} {hdr}')
    app.health_note('client_ip', ok=True)

    # Titel der Startseite: eigenes Feld vor Seitentitel, leere Sprache nimmt die andere
    def home(q=''):
        return app.public_app.test_client().get('/' + q).get_data(as_text=True)
    before = home().split('<title>')[1].split('</title>')[0]
    adm.post('/api/design', json={'meta_title_de': 'Titel & Ort'}, **_ing)
    check('<title>Titel &amp; Ort</title>' in home('?lang=en'), 'eigener Titel der Startseite')
    adm.post('/api/design', json={'meta_title_de': ''}, **_ing)
    check(f'<title>{before}</title>' in home(), 'ohne eigenen Titel bleibt der Seitentitel')

    # Wartungsmodus mit geplantem Ende
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)

    def maint(**kw):
        return adm.post('/api/design', json=kw, **_ing).status_code
    check(maint(maintenance=True, maintenance_until=(now - timedelta(hours=1)).isoformat()) == 400
          and maint(maintenance=True, maintenance_until='morgen') == 400
          and not app.load_site()['design']['maintenance'], 'Ende in der Vergangenheit oder Unsinn abgelehnt')
    maint(maintenance=True, maintenance_until=(now + timedelta(hours=2)).astimezone(
        timezone(timedelta(hours=5))).isoformat())
    r = app.public_app.test_client().get('/')
    check(r.status_code == 503 and 7000 < int(r.headers['Retry-After']) <= 7200,
          'Wartung laeuft bis zum geplanten Ende, Zeitzone beachtet')
    maint(meta_title_de='')
    check(app.load_site()['design']['maintenance_until'], 'anderes Speichern laesst das geplante Ende stehen')
    site = app.load_site()
    site['design']['maintenance_until'] = (now - timedelta(seconds=1)).isoformat()
    app.save_site(site)
    check(app.public_app.test_client().get('/').status_code == 200
          and not app.load_site()['design']['maintenance'], 'nach dem geplanten Ende ist die Website online')
    maint(maintenance=True, maintenance_until='')
    check(app.public_app.test_client().get('/').status_code == 503, 'ohne Ende bleibt die Wartung an')
    maint(maintenance=False)

    # Zweite Sperre auf die Verbindung selbst: Sie greift auch dann, wenn die
    # gemeldete Adresse jedes Mal eine andere ist.
    peer = {'REMOTE_ADDR': '198.51.100.7'}
    blocked_at = 0
    for i in range(RATE_LIMIT_PEER_TEST):
        r = app.admin_app.test_client().post(
            '/login', data={'username': 'pruefer', 'password': 'falsch'},
            headers={'X-Real-IP': f'45.33.{i}.9'}, environ_base=peer)
        if 'Fehlversuche' in r.get_data(as_text=True) and not blocked_at:
            blocked_at = i + 1
    check(0 < blocked_at <= app.RATE_LIMIT_PEER_MAX + 1,
          f'wechselnde Adressen laufen in die Verbindungssperre (Versuch {blocked_at})')

    check_bot_guard()
    check_shared_state()

    # Die Abdeckung offen ausweisen. Ein Rauchtest, der verschweigt, was er
    # nicht anfasst, wiegt in falscher Sicherheit.
    skipped = pub_skip + adm_skip
    print(f'\nAbdeckung: {n_pub + n_adm} Routen mit GET geprueft, '
          f'{len(skipped)} uebersprungen, {pub_nog + adm_nog} ohne GET '
          f'(POST/PUT/DELETE — hier nicht getestet)')
    for line in skipped:
        print(f'  uebersprungen: {line}')
    print(f'\n{len(FAILS)} Fehler')
    return 1 if FAILS else 0


def check_single_language(pub):
    """Ohne Übersetzung darf keine Sprachvariante gemeldet werden (Dubletten bei Google)."""
    url = 'https://beispiel.invalid/bibliothek/testeintrag'

    def seo():
        html = pub.get('/bibliothek/testeintrag?lang=en').get_data(as_text=True)
        xml = pub.get('/sitemap.xml').get_data(as_text=True)
        block = next(b for b in xml.split('<url>') if f'<loc>{url}</loc>' in b)
        return html, block

    html, block = seo()
    check(f'rel="canonical" href="{url}?lang=en"' in html and 'hreflang="en"' in html
          and 'hreflang="en"' in block, 'zweisprachiger Eintrag meldet beide Sprachen')

    site = app.load_site()
    before = json.loads(json.dumps(site))
    entry = site['library']['entries'][0]
    for body_en, label in (('', 'fehlende'), (entry['body_de'], 'kopierte')):
        entry['body_en'] = body_en
        app.save_site(site)
        html, block = seo()
        check(f'rel="canonical" href="{url}"' in html and 'hreflang' not in html
              and 'hreflang' not in block, f'{label} Übersetzung: nur die Originaladresse')
    app.save_site(before)


def check_bot_guard():
    """Bot-Abwehr: ab Werk aus, sperrt Scanner und lässt alle anderen durch."""
    print('\nBot-Abwehr:')
    ff = 'Mozilla/5.0 Firefox/130'

    def get(path, ip='93.184.216.34', ua=ff):
        return app.public_app.test_client().get(
            path, headers={'User-Agent': ua}, environ_base={'REMOTE_ADDR': ip})

    def switch(**values):
        app.settings_store.save(values)
        app._settings_changed()

    attacks = [f'/{n}.php' for n in 'abcdef']
    codes = [get(p).status_code for p in attacks] + [get('/', ua='GPTBot/1.2').status_code]
    check(codes == [404] * 6 + [200] and get('/.env').data and not app._scan_blocked,
          f'ab Werk aus ({codes})')

    switch(block_scanners=True, block_ai_bots=True, block_ru_cn_search=True)
    check(get('/.env', ip='93.184.216.1').data == b'', 'Angriff bekommt ein leeres 404')
    check(get('/shop').data and get('/wp-content/uploads/a.jpg').data
          and get('/.well-known/security.txt').data, 'harmlose Fehlgriffe behalten die Fehlerseite')
    for _ in range(8):
        get('/immer-gleich.php', ip='93.184.216.2')
    check(get('/', ip='93.184.216.2').status_code == 200, 'derselbe Pfad zaehlt nur einmal')
    for p in attacks[:4]:
        get(p)
    check(get('/').status_code == 200, 'vier Pfade sperren noch nicht')
    get(attacks[4])
    r = get('/')
    check(r.status_code == 403 and r.data == b'' and r.headers['Cache-Control'] == 'no-store',
          'nach fuenf Pfaden ist die Adresse gesperrt')
    check(get('/', ip='93.184.216.3').status_code == 200, 'andere Adressen bleiben frei')
    check(get('/', ua='Mozilla/5.0 (compatible; Googlebot/2.1)').status_code == 200,
          'Suchmaschine trotz Sperre frei')
    for p in attacks:
        get(p, ip='192.168.1.5')
        get(p, ip='66.249.66.1', ua='Mozilla/5.0 (compatible; Googlebot/2.1)')
    check(list(app._scan_blocked) == ['93.184.216.34'], 'Heimnetz und Googlebot nie gesperrt')
    app._scan_blocked['93.184.216.34'] = 1
    check(get('/').status_code == 200, 'Sperre laeuft ab')

    for ua, code in (('Mozilla/5.0; compatible; GPTBot/1.2', 403), ('ClaudeBot/1.0', 403),
                     ('Mozilla/5.0 (compatible; YandexImages/3.0; +http://yandex.com/bots)', 403),
                     ('Mozilla/5.0 (compatible; Baiduspider/2.0)', 403),
                     ('Mozilla/5.0 (Linux; Android 14) YandexSearch/24.1 YaBrowser', 200),
                     ('Mozilla/5.0 (compatible; bingbot/2.0)', 200), ('DuckDuckBot/1.1', 200),
                     ('Mozilla/5.0 (compatible; GoogleOther)', 200),
                     ('facebookexternalhit/1.1', 200), ('', 403), (' ', 403)):
        got = get('/', ua=ua).status_code
        check(got == code, f'{ua[:60] or "ohne Kennung"}: {got}')
    check(get('/', ip='192.168.1.5', ua='').status_code == 200
          and get('/', ip='100.101.102.103', ua='').status_code == 200,
          'ohne Kennung aus Heimnetz und Tailscale frei')
    check(not app._is_public_ip('100.64.0.1') and not app._is_public_ip('100.127.255.254')
          and app._is_public_ip('100.63.0.1') and app._is_public_ip('100.128.0.1')
          and app._is_public_ip('2003:c0::1'), 'nur 100.64.0.0/10 gehoert zu Tailscale')
    app._last_ip_warning = 0.0
    app.public_app.test_client().get('/', base_url='https://beispiel.invalid', headers={
        'User-Agent': ff, 'X-Real-IP': '100.101.102.103', 'X-Forwarded-For': '100.101.102.103'},
        environ_base={'REMOTE_ADDR': '172.30.32.1'})
    check(app._last_ip_warning == 0.0, 'Tailscale-Aufruf meldet keinen falschen Proxy-Fehler')
    r = app.public_app.test_client().get('/', base_url='https://beispiel.invalid', headers={
        'User-Agent': ff, 'X-Forwarded-For': 'unsinn'}, environ_base={'REMOTE_ADDR': '172.30.32.1'})
    check(r.status_code == 200 and app._last_ip_warning > 0, 'Unsinn in X-Forwarded-For: Warnung statt Fehler')
    txt = get('/robots.txt', ua='GPTBot/1.2').get_data(as_text=True)
    deny, rest = txt.split('Disallow: /\n\n')
    check('User-agent: GPTBot\n' in deny and 'User-agent: Yandex\n' in deny
          and rest.startswith('User-agent: *\nAllow: /'), 'robots.txt nennt die Abgewiesenen')
    switch(block_scanners=False, block_ai_bots=False, block_ru_cn_search=False)
    check(get('/', ua='').status_code == 200, 'ohne Schalter kommt auch ein Aufruf ohne Kennung durch')
    check(get('/robots.txt').get_data(as_text=True).startswith('User-agent: *\nAllow: /'),
          'robots.txt ohne Schalter unveraendert')


def check_shared_state():
    """Puffer, Sperren und Einmal-Codes — Logik ohne eigene Route.

    Seit 0.30.2 schreiben Seiten-, Beitrags- und 404-Aufrufe erst gesammelt in
    `_traffic_flush`; ein Fehler beim Zusammenfuehren zaehlt still falsch.
    """
    import threading
    import time
    from collections import defaultdict
    print('\nGemeinsamer Zustand:')

    class Req:
        def __init__(self, path, ip):
            self.path = path
            self.headers = {'User-Agent': 'Mozilla/5.0 Firefox'}
            self.environ = {'REMOTE_ADDR': ip}
            self.remote_addr = ip
            self.access_route = [ip]
            self.cookies = {}
            self.args = {}

    app._traffic_flush()
    before = app.load_stats()
    total0 = before.get('total', 0)
    post0 = before.get('posts', {}).get('puffer-test', 0)
    for i in range(3):
        app.record_notfound(Req('/puffer-test-404', f'8.8.4.{i}'))
    for i in range(2):
        app.count_visit(Req('/', f'8.8.8.{i}'))
    shown = [app.bump_post_view('puffer-test', Req('/blog/x', '8.8.8.8')) for _ in range(2)]
    check(shown == [post0 + 1, post0 + 2], f'Beitragsaufrufe sofort sichtbar ({shown})')
    app._traffic_flush()
    after = app.load_stats()
    e = after.get('notfound', {}).get('/puffer-test-404', {})
    check(e.get('n') == 3, f'404 gepuffert und zusammengefuehrt (n={e.get("n")})')
    check(after.get('total', 0) - total0 == 2,
          f'Seitenaufrufe gepuffert ({after.get("total", 0) - total0} statt 2)')
    check(after.get('posts', {}).get('puffer-test') == post0 + 2, 'Beitragsaufrufe geschrieben')

    for tool in ('Google-InspectionTool/1.0;', 'GoogleOther'):
        req = Req('/', '66.249.66.161')
        req.headers['User-Agent'] = f'Mozilla/5.0 (compatible; {tool})'
        app.count_visit(req)
    app._traffic_flush()
    stats = app.load_stats()
    check(stats.get('total', 0) == after.get('total', 0)
          and all(e['bot'] for e in stats['log'][-2:]), 'Google-Werkzeuge zaehlen als Bot')
    app.record_notfound(Req('/puffer-test-404', '8.8.4.9'))
    app._traffic_flush()
    e = app.load_stats()['notfound']['/puffer-test-404']
    check(e.get('n') == 4 and e.get('ips', [None])[0] == '8.8.4.9',
          'zweiter Durchgang addiert, neueste Adresse vorne')

    sec = app._new_totp_secret()
    code = app._totp_at(sec, time.time())
    check(app.totp_verify(sec, code) and not app.totp_verify(sec, code),
          '2FA-Code gilt nur einmal')

    d = defaultdict(list)
    for i in range(app._HITS_SWEEP_AT + 200):
        app._hits(d, f'1.2.{i}', 3600)
    check(len(d) == 0, f'Sperrliste behaelt keine leeren Eintraege ({len(d)})')

    # Benutzer: parallele Journal-Eintraege duerfen sich nicht ueberschreiben
    saved = app.load_users()
    ids = [f'sperrtest{i:02d}' for i in range(12)]
    app.save_users(saved + [{'id': u, 'email': f'{u}@example.org', 'journal': []} for u in ids])

    def journal(uid):
        for _ in range(10):
            app.log_user_event(uid, 'test')
    ts = [threading.Thread(target=journal, args=(u,)) for u in ids]
    [t.start() for t in ts]
    [t.join() for t in ts]
    lens = [len(u.get('journal', [])) for u in app.load_users() if u['id'] in ids]
    check(lens == [10] * len(ids), f'parallele Journal-Eintraege vollstaendig ({lens})')
    app.save_users(saved)

    # Upload: kein lesbares Bild -> abgelehnt statt Original (mit EXIF) abzulegen
    import io as _io2
    ing3 = dict(headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    vorher = set(os.listdir(app.UPLOADS_DIR))
    r = app.admin_app.test_client().post(
        '/api/upload', data={'file': (_io2.BytesIO(b'kein bild'), 'x.jpg')},
        content_type='multipart/form-data', **ing3)
    check(r.status_code == 400 and set(os.listdir(app.UPLOADS_DIR)) == vorher,
          f'kaputtes Bild abgelehnt, nichts gespeichert ({r.status_code})')

    # Seiten-Assistent: Vorschau schreibt nichts, Übernehmen füllt nur Leeres
    ing4 = dict(headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    ac = app.admin_app.test_client()
    s = app.load_site()
    s['sections'].update(about={}, services=[])
    app.save_site(s)
    vorher = Path(app.SITE_PATH).read_text(encoding='utf-8')
    ans = {'audience': 'club', 'goals': ['events', 'bogus'], 'title': 'Neuer Name',
           'skills': ['Turnen'], 'offers': ['Kinderturnen', 'Yoga'],
           'style': {'mode': 'light', 'accent': '#123456', 'font': 'evil', 'layout': 'list'},
           'ai': {'about': {'lead_de': 'Wir turnen.', 'text_de': '<script>x</script>Text'}}}
    r = ac.post('/api/setup/preview', json=ans, **ing4)
    html = (r.get_json() or {}).get('html', '')
    check(r.status_code == 200 and 'Wir turnen.' in html and '<script>x' not in html,
          f'Assistent: Vorschau zeigt den Entwurf ({r.status_code})')
    check(Path(app.SITE_PATH).read_text(encoding='utf-8') == vorher, 'Assistent: Vorschau speichert nichts')
    stands = lambda: [x for x in app.list_revisions() if x['ai']]
    n_rev = len(stands())
    r = ac.post('/api/setup/apply', json=ans, **ing4)
    check(len(stands()) == n_rev + 1, 'Assistent: eigener frueherer Stand')
    s = app.load_site()
    check(r.status_code == 200 and s['design']['entity_type'] == 'organization'
          and 'events' not in s['hidden_sections'] and 'countdown' not in s['hidden_sections']
          and 'blog' in s['hidden_sections'], 'Assistent: Abschnitte nach Zielgruppe und Zielen')
    check(s['profile']['name'] == 'Pruefstand' and s['design']['layout'] == 'list'
          and s['design']['font'] != 'evil', 'Assistent: vorhandener Name bleibt, Stil geprüft übernommen')

    # Schriften: Dateien vorhanden, Überschriften-Schrift geprüft und ausgeliefert
    check(all((app.FONTS_DIR / fn).is_file() for _, _, files in app.WEB_FONTS.values() for _, fn in files),
          'Schriften: alle Dateien liegen bei')
    check(app.HEADING_SELECTOR not in app.font_css({'font': 'inter'})[1]
          and app.font_css({'font': 'inter', 'heading_font': 'inter'}) == app.font_css({'font': 'inter'}),
          'Schriften: ohne eigene Überschriften-Schrift bleibt alles wie bisher')
    ac.post('/api/design', json={'font': 'atkinson', 'heading_font': 'caveat'}, **ing4)
    ac.post('/api/design', json={'heading_font': 'evil'}, **ing4)
    html = app.public_app.test_client().get('/').get_data(as_text=True)
    check(app.load_site()['design']['heading_font'] == 'caveat'
          and app.HEADING_SELECTOR + "{font-family:'Caveat', cursive;}" in html
          and "--font: 'Atkinson Hyperlegible', sans-serif" in html,
          'Schriften: Überschriften-Schrift auf der Website, ungültige abgelehnt')
    # Aufrufe am Proxy vorbei sind kein Proxyfehler
    def vorbei(host, **kopf):
        with app.public_app.test_request_context('/', base_url=f'http://{host}', headers=kopf):
            return app._called_by_ip(app.request)
    check(vorbei('localhost:17102') and vorbei('server.local:17760') and not vorbei('seite.example')
          and not vorbei('localhost', **{'X-Forwarded-For': '10.0.0.1'}),
          'Besucher-Adresse: direkte Aufrufe auf dem Server melden keinen Proxyfehler')
    warte = app.logging.getLogger('waitress.queue')
    satz = lambda n: warte.filter(app.logging.LogRecord('waitress.queue', 30, '', 0, 'Task queue depth is %d', (n,), None))
    check(not satz(1) and satz(8), 'Warteschlange: kurze Wartezeit wird nicht gemeldet, ein Stau schon')

    # Linkprüfung: Adressen sauber herauslösen, eigenes Netz nie aufrufen
    lc = app.linkcheck
    check(lc.find_urls({'a': ['[x](https://a.example/b), <https://c.example/d?x=1&amp;y=2> und https://e.example/F_(G).',
                              '![](/uploads/x.webp) https://a.example/b#teil']})
          == {'https://a.example/b', 'https://c.example/d?x=1&y=2', 'https://e.example/F_(G)'},
          'Linkprüfung: Adressen aus Markdown')

    class Antwort:
        def __init__(self, code, ziel=None):
            self.status_code, self.headers = code, {'Location': ziel} if ziel else {}
        __enter__ = lambda s: s
        __exit__ = lambda s, *a: None
    web = {'https://ok.example/': Antwort(200), 'https://weg.example/': Antwort(404),
           'https://zu.example/': Antwort(403), 'https://um.example/': Antwort(302, '/neu'),
           'https://um.example/neu': Antwort(200), 'https://falle.example/': Antwort(301, 'http://intern.example/geheim')}
    besucht = []
    orig_lc = (lc.requests.get, lc.socket.getaddrinfo)
    lc.requests.get = lambda url, **kw: besucht.append(url) or web[url]
    lc.socket.getaddrinfo = lambda host, *a, **kw: [(0, 0, 0, '', ('192.168.1.5' if 'intern' in host else '93.184.216.34', 0))]
    try:
        check([lc.check(f'https://{h}.example/')[0] for h in ('ok', 'weg', 'zu', 'um', 'falle')]
              == ['ok', 'dead', 'blocked', 'ok', 'local'] and not any('intern' in u for u in besucht),
              'Linkprüfung: Zustände richtig, kein Aufruf ins eigene Netz')
        s = app.load_site()
        s['posts'][0]['text_de'] += ' [alt](https://weg.example/)'
        app.save_site(s)
        ac.post('/api/linkcheck', **ing4)
        for _ in range(100):
            d = ac.get('/api/linkcheck', **ing4).get_json()
            if not d['running']:
                break
            lc.time.sleep(0.1)
        weg = [r for r in d['rows'] if r['url'] == 'https://weg.example/']
        check(weg and weg[0]['state'] == 'dead' and weg[0]['places'][0]['id'] == s['posts'][0]['id'],
              'Linkprüfung: Fundstelle am Eintrag')
    finally:
        lc.requests.get, lc.socket.getaddrinfo = orig_lc
    # Akzentfarbe: in beiden Modi lesbar, abschaltbar; Sprunglink zeigt auf den Inhalt
    for farbe in ('#58a6ff', '#ffff00', '#000000', '#ffffff', '#2563eb', '#808080'):
        (dunkel, auf_d), (hell, auf_h) = re.findall(r'--accent:(#\w{6});--on-accent:(#\w{6})',
                                                    app.accent_css({'accent': farbe}))
        k = lambda a, b: app._contrast(app._rgb(a), app._rgb(b))
        check(min(k(dunkel, '#1c2230'), k(hell, '#f0f2f5'), k(dunkel, auf_d), k(hell, auf_h)) >= 4.4,
              f'Kontrast: {farbe} wird lesbar ({dunkel}, {hell})')
    check(app.accent_css({'accent': '#58a6ff', 'accent_auto': False}) == '', 'Kontrast: abschaltbar')
    check('href="#inhalt"' in html and 'id="inhalt"' in html and '--on-accent:' in html,
          'Kontrast: Farben und Sprunglink auf der Website')
    s = app.load_site()
    check([x['title_de'] for x in s['sections']['services']] == ['Kinderturnen', 'Yoga']
          and s['sections']['about']['lead_de'] == 'Wir turnen.', 'Assistent: leere Abschnitte gefüllt')
    ac.post('/api/setup/apply', json=dict(ans, offers=['Anders'], ai={}), **ing4)
    check([x['title_de'] for x in app.load_site()['sections']['services']] == ['Kinderturnen', 'Yoga'],
          'Assistent: zweiter Lauf überschreibt keine Texte')
    check(ac.post('/api/setup/ai', json=ans, **ing4).status_code == 400, 'Assistent: KI ohne Schlüssel abgelehnt')

    # Verbessern-Modus: Prüfliste, nichts ausblenden, Ersetzen nur nach Annahme
    s = app.load_site()
    s['hidden_sections'] = [k for k in app.SECTION_KEYS if k not in ('about', 'services', 'projects')]
    s['projects'] = []
    s['profile']['tagline_de'] = 'IT-Lösungen, Webdesign und IT-Service für Unternehmen und Vereine'
    s['sections']['about'] = {'lead_de': 'Wir bieten IT-Lösungen, Webdesign und IT-Service für Unternehmen und Vereine.',
                              'text_de': 'Alt.', 'image': '/uploads/bild.png'}
    s['sections']['services'] = [{'title_de': f'A{i}', 'title_en': '', 'desc_de': '', 'desc_en': '',
                                  'icon': '', 'price': ''} for i in range(8)]
    app.save_site(s)
    imp = {'improve': True, 'audience': 'business', 'offers': ['KI-Automatisierung', 'a1'],
           'ai': {'about': {'lead_de': 'Neu.', 'text_de': 'Neuer Text.'}}}
    ids = {f['id'] for f in ac.post('/api/setup/preview', json=imp, **ing4).get_json()['findings']}
    check({'projects_empty', 'dup_text', 'many_services', 'services_nodesc', 'no_cta'} <= ids,
          f'Assistent: Prüfliste findet die typischen Punkte ({sorted(ids)})')
    n_rev = len(stands())
    ac.post('/api/setup/apply', json=imp, **ing4)
    check(len(stands()) == n_rev + 1, 'Assistent: eigener Stand auch direkt nach dem vorigen')
    s = app.load_site()
    check(s['sections']['about']['lead_de'].startswith('Wir bieten') and 'projects' not in s['hidden_sections'],
          'Assistent verbessern: ohne Annahme bleibt der Text, nichts wird ausgeblendet')
    check([x['title_de'] for x in s['sections']['services']][-1] == 'KI-Automatisierung'
          and len(s['sections']['services']) == 9, 'Assistent verbessern: neue Angebote angehängt, Dubletten nicht')
    ac.post('/api/setup/apply', json=dict(imp, offers=[], replace=['about'], fixes=['projects_empty']), **ing4)
    s = app.load_site()
    check(s['sections']['about']['lead_de'] == 'Neu.' and s['sections']['about']['image'] == '/uploads/bild.png'
          and 'projects' in s['hidden_sections'], 'Assistent verbessern: angenommener Text ersetzt, Bild bleibt, Projekte aus')
    # Beispielinhalte: nur Vorschau, abschaltbar, nie gespeichert
    s = app.load_site()
    s['sections']['faq'] = []
    app.save_site(s)
    smp = {'improve': True, 'goals': ['questions']}
    h_on = ac.post('/api/setup/preview', json=smp, **ing4).get_json()['html']
    h_off = ac.post('/api/setup/preview', json=dict(smp, samples=False), **ing4).get_json()['html']
    ac.post('/api/setup/apply', json=smp, **ing4)
    check('Beispielfrage' in h_on and 'Beispielfrage' not in h_off and app.load_site()['sections']['faq'] == [],
          'Beispielinhalte: in der Vorschau, abschaltbar, nicht gespeichert')
    s = app.load_site()
    s['albums'], s['projects'] = [], []
    s['hidden_sections'] = [k for k in s['hidden_sections'] if k not in ('photos', 'projects')]
    s['design']['projects_enabled'] = True
    app.save_site(s)
    h = ac.post('/api/setup/preview', json={'improve': True}, **ing4).get_json()['html']
    s = app.load_site()
    check('Beispielalbum 1' in h and 'data:image/svg+xml' in h and 'Beispielprojekt 1' in h
          and s['albums'] == [] and s['projects'] == [], 'Beispielinhalte: Fotos und Projekte, nicht gespeichert')
    h = ac.post('/api/setup/preview', json={'improve': True, 'goals': ['photos', 'knowledge'],
                                            'audience': 'business'}, **ing4).get_json()['html']
    s = app.load_site()
    vis = ac.post('/api/setup/preview', json={'improve': True, 'goals': ['photos', 'knowledge']}, **ing4).get_json()['visible']
    check({'videos', 'downloads'} <= set(vis) and 'Beispielvideo 1' in h and 'Beispiel: Preisliste' in h
          and s['sections']['videos'] == [] and s['sections']['downloads'] == [],
          'Beispielinhalte: Videos und Downloads, nicht gespeichert')
    s['hidden_sections'] = [k for k in s['hidden_sections'] if k != 'partners']
    s['sections']['partners'] = []
    app.save_site(s)
    h = ac.post('/api/setup/preview', json={'improve': True}, **ing4).get_json()['html']
    check('alt="Beispielpartner 1"' in h and app.load_site()['sections']['partners'] == [],
          'Beispielinhalte: Partnerlogos, nicht gespeichert')
    s = app.load_site()
    posts_vorher, lib_vorher = s['posts'], s['library']['entries']
    s['posts'], s['library']['entries'] = [], []
    s['hidden_sections'] = [k for k in s['hidden_sections'] if k not in ('blog', 'library')]
    app.save_site(s)
    h = ac.post('/api/setup/preview', json={'improve': True}, **ing4).get_json()['html']
    s = app.load_site()
    check('Beispielbeitrag 1' in h and 'Beispieleintrag 1' in h and s['posts'] == [] and s['library']['entries'] == [],
          'Beispielinhalte: Blog und Bibliothek, nicht gespeichert')
    s['design']['blog_enabled'] = False
    app.save_site(s)
    h = ac.post('/api/setup/preview', json={'improve': True}, **ing4).get_json()['html']
    check('Beispielbeitrag 1' not in h, 'Beispielinhalte: abgeschalteter Blog bleibt ohne Beispiele')
    s['design']['blog_enabled'] = True
    s['posts'], s['library']['entries'] = posts_vorher, lib_vorher
    app.save_site(s)

    # Vorschau bettet eigene Bilder ein (Logo fehlte über Ingress / nicht erreichbare Domain)
    from PIL import Image as _Im
    _Im.new('RGB', (1200, 400), (10, 120, 200)).save(app.UPLOADS_DIR / 'logo-vorschau.png')
    s = app.load_site()
    s['profile']['avatar'] = '/uploads/logo-vorschau.png'
    s['design']['entity_type'] = 'localbusiness'
    s['sections']['location'] = {'hours_de': 'Mo-Fr 9-17'}
    app.save_site(s)
    d = ac.post('/api/setup/preview', json={'improve': True, 'audience': 'business'}, **ing4).get_json()
    check('data:image/webp;base64,' in d['html'] and 'src="/uploads/logo-vorschau.png"' not in d['html']
          and 'srcset=' not in d['html'], 'Vorschau: Logo eingebettet, unabhängig von der öffentlichen Adresse')
    check('no_location' not in {f['id'] for f in d['findings']}, 'Prüfliste: Standort mit nur Öffnungszeiten zählt')
    s['profile']['avatar'] = ''
    app.save_site(s)

    # Angebote zu Gruppen: nichts geht verloren, Dubletten/ungueltige Nummern zaehlen nicht
    its = [{'title': f'L{i}', 'notes': '', 'price': f'{i} EUR', 'icon': ''} for i in range(1, 9)]
    grp = app.setup_wizard._group_merge(its, [
        {'title_de': 'Web', 'members': [1, 2, 3, 99]},
        {'title_de': 'Netz', 'members': [3, 4]},          # 3 schon vergeben
        {'title_de': 'Solo', 'members': [5], 'icon': 'lu:globe'},
        {'title_de': '', 'members': [6]},                  # ohne Titel verworfen
        'kaputt'])
    check([g['title_de'] for g in grp] == ['Web', 'Netz', 'Solo', 'L6', 'L7', 'L8']
          and grp[0]['price'] == '' and grp[2]['price'] == '5 EUR' and grp[3]['price'] == '6 EUR',
          'Angebotsgruppen: Zuordnung verlustfrei, Preis nur bei Einzelgruppe')

    # KI-Weg mit simulierter Antwort: Verbessern + Gruppieren ueber die Route
    calls, prompts = [], {}
    def fake_ai(*, model, system, prompt, schema, log_ctx, search=False):
        calls.append(log_ctx)
        prompts[log_ctx] = prompt
        prompts['model:' + log_ctx] = model
        prompts['search:' + log_ctx] = search
        if log_ctx == 'KI-Marktanalyse':
            return {'summary': 'Drei Anbieter.', 'competitors': [
                        {'name': 'IT Muster', 'url': 'https://it-muster.example', 'place': 'Calw',
                         'services': ['Netzwerk', 'Support'], 'prices': '80 €/h', 'note': ''},
                        {'name': 'Böse', 'url': 'javascript:alert(1)', 'services': 'kein Array'},
                        {'name': '', 'url': 'https://leer.example'}],
                    'compare': [{'service': 'Webdesign', 'offered_by': '2 von 3', 'price_range': 'ab 900 €', 'note': ''}],
                    'gaps': ['Datenrettung'], 'usps': ['KI-Automatisierung'],
                    'items': [{'priority': 'low', 'title': 'B', 'text': 't'}, {'priority': 'hoch', 'title': 'A', 'text': 't'}],
                    '_sources': [{'url': 'https://q.example/1', 'title': 'Q'}, {'url': 'https://q.example/1', 'title': 'doppelt'},
                                 {'url': 'ftp://x', 'title': 'nein'}]}, '', ''
        if log_ctx == 'KI-Seitenanalyse':
            return {'summary': 'Solide.', 'items': [
                {'priority': 'low', 'title': 'C', 'text': 't', 'where': 'x', 'fix': 'hero'},
                {'priority': 'hoch', 'title': 'A', 'text': 't', 'where': 'x'},
                {'priority': 'quatsch', 'title': 'B', 'text': 't', 'where': 'x', 'fix': 'blog'}]}, '', ''
        if log_ctx == 'KI-Kopfbereich':
            return {'tagline_de': 'IT mit 20 Jahren Erfahrung', 'tagline_en': 'IT with 20 years',
                    'bio_de': 'Kurz.', 'bio_en': 'Short.'}, '', ''
        if log_ctx == 'KI-Angebotsgruppen':
            return {'groups': [{'title_de': 'Alles', 'title_en': 'All', 'desc_de': 'd', 'desc_en': 'd',
                                'icon': 'globe', 'members': list(range(1, 9))}]}, '', ''
        return {'lead_de': 'Lead', 'lead_en': 'Lead', 'text_de': 'T', 'text_en': 'T',
                'highlights': [], 'audience_de': '', 'audience_en': ''}, '', ''
    orig = (app._ai_call, app.ai_text_enabled, app.gemini_text_enabled)
    app._ai_call, app.ai_text_enabled, app.gemini_text_enabled = fake_ai, (lambda: True), (lambda: True)
    try:
        s = app.load_site()
        s['sections']['services'] = [{'title_de': f'A{i}', 'title_en': '', 'desc_de': '', 'desc_en': '',
                                      'icon': '', 'price': ''} for i in range(8)]
        app.save_site(s)
        r = ac.post('/api/setup/ai', json={'improve': True, 'group': True, 'skills': ['Hardware'],
                                           'me': '20 Jahre Erfahrung'}, **ing4)
        d = r.get_json() or {}
        check(r.status_code == 200 and calls == ['KI-Über-uns', 'KI-Angebotsgruppen', 'KI-Kopfbereich']
              and d['hero']['tagline_de'] == 'IT mit 20 Jahren Erfahrung'
              and [x['title_de'] for x in d.get('services', [])] == ['Alles'] and d['about']['lead_de'] == 'Lead',
              f'Assistent: KI verbessert Texte und fasst Angebote zusammen ({r.status_code}, {calls})')
        check('20 Jahre Erfahrung' in prompts.get('KI-Über-uns', '') and 'Lead' in prompts.get('KI-Kopfbereich', ''),
              'Assistent: Angaben über sich fließen in die Texte, Kopfbereich kennt die neue Einleitung')
        tag_vorher = app.load_site()['profile']['tagline_de']
        ac.post('/api/setup/apply', json={'improve': True, 'ai': {'hero': d['hero']}}, **ing4)
        check(app.load_site()['profile']['tagline_de'] == tag_vorher, 'Kopfbereich: ohne Annahme bleibt die Zeile')
        ac.post('/api/setup/apply', json={'improve': True, 'replace': ['hero'], 'ai': {'hero': d['hero']}}, **ing4)
        pr = app.load_site()['profile']
        check(pr['tagline_de'] == 'IT mit 20 Jahren Erfahrung' and pr['bio_de'] == 'Kurz.',
              'Kopfbereich: angenommener Vorschlag ersetzt Zeile und Kurztext')
        r = ac.post('/api/setup/analyze', json={'improve': True, 'me': '20 Jahre Erfahrung'}, **ing4)
        d = r.get_json() or {}
        check(r.status_code == 200 and [x['title'] for x in d['items']] == ['A', 'B', 'C']
              and d['items'][1]['priority'] == 'mittel' and 'A0' in prompts['KI-Seitenanalyse']
              and '20 Jahre Erfahrung' in prompts['KI-Seitenanalyse'], 'Assistent: KI-Analyse sortiert, Seite + Angaben im Prompt')
        check([x['fix'] for x in d['items']] == ['', '', 'hero']
              and 'ohne Inhalt (für Besucher unsichtbar' in prompts['KI-Seitenanalyse'],
              'Analyse: Beheben nur für Textblöcke, leere Abschnitte als unsichtbar gemeldet')
        s = app.load_site()
        s['sections'].update(timeline=[{'year': '2000', 'title_de': 'Technikerin', 'text_de': 'Chef Max Muster'}],
                             skills=['Python'])
        s['hidden_sections'] = [k for k in s.get('hidden_sections') or [] if k not in ('timeline', 'skills')]
        s['members_sections'] = []
        snap = app.setup_wizard._setup_snapshot(s)
        check('Werdegang: 2000 Technikerin' in snap and 'Fähigkeiten: Python' in snap and 'Muster' not in snap,
              'Analyse: kennt Werdegang und Fähigkeiten, aber keine Freitexte daraus')
        s['members_sections'], s['hidden_sections'] = ['timeline'], s['hidden_sections'] + ['skills']
        snap = app.setup_wizard._setup_snapshot(s)
        check('Technikerin' not in snap and 'Python' not in snap, 'Analyse: Mitglieder- und ausgeblendete Abschnitte bleiben draußen')
        calls.clear()
        r = ac.post('/api/setup/ai', json={'improve': True, 'only': 'hero', 'hint': 'Erfahrung nennen'}, **ing4)
        check(r.status_code == 200 and calls == ['KI-Kopfbereich'] and (r.get_json() or {}).get('hero')
              and (r.get_json() or {}).get('about') is None,
              f'Beheben: nur der betroffene Block wird neu geschrieben ({calls})')
        calls.clear()
        r = ac.post('/api/setup/ai', json={'improve': True, 'only': 'about', 'hint': 'kürzer bitte'}, **ing4)
        check(r.status_code == 200 and calls == ['KI-Über-uns'] and 'kürzer bitte' in prompts['KI-Über-uns'],
              'Neu vorschlagen: Wunsch landet im Prompt')
        lst = ac.get('/api/setup/analyses', **ing4).get_json()['analyses']
        check(lst and lst[0]['id'] == d['id'] and lst[0]['me'] == '20 Jahre Erfahrung'
              and [x['title'] for x in lst[0]['items']] == ['A', 'B', 'C'], 'Analyse automatisch gespeichert')
        import io as _io, zipfile as _zf
        buf = _io.BytesIO()
        app.write_backup_zip(buf)
        check('setup_analyses.json' in _zf.ZipFile(buf).namelist(), 'Analysen sind im Backup')
        check(ac.delete(f"/api/setup/analyses/{d['id']}", **ing4).status_code == 200
              and not any(x['id'] == d['id'] for x in ac.get('/api/setup/analyses', **ing4).get_json()['analyses'])
              and ac.delete('/api/setup/analyses/gibtsnicht', **ing4).status_code == 404, 'Analyse löschen')
        r = ac.post('/api/ai/settings', json={'setup_model': 'gemini-billig-1'}, **ing4)
        ac.post('/api/setup/analyze', json={'improve': True}, **ing4)
        check(r.status_code == 200 and prompts['model:KI-Seitenanalyse'] == 'gemini-billig-1',
              f"Assistent: eigenes Modell aus den KI-Einstellungen ({prompts['model:KI-Seitenanalyse']})")
        ac.post('/api/ai/settings', json={'setup_model': ''}, **ing4)
        # Grenzen aus dem Reiter KI: begrenzt gespeichert, Stundenlimit greift
        ac.post('/api/ai/settings', json={'max_tokens': 999999, 'thinking': 'high', 'text_per_hour': 0,
                                          'image_per_hour': 'x'}, **ing4)
        st = ac.get('/api/ai/status', **ing4).get_json()
        check(st['max_tokens'] == 65536 and st['thinking'] == 'high' and st['text_max'] == 1
              and st['image_max'] == app.AI_IMAGE_MAX_PER_HOUR, f'KI-Grenzen begrenzt gespeichert ({st["max_tokens"]}, {st["text_max"]})')
        app._ai_text_times.clear()
        codes = [ac.post('/api/setup/analyze', json={'improve': True}, **ing4).status_code for _ in range(2)]
        check(codes == [200, 429], f'Stundenlimit aus der Einstellung ({codes})')
        app._ai_text_times.clear()
        # Marktanalyse: nur mit Ort und Angeboten, mit Websuche, Links nur http(s)
        ac.post('/api/ai/settings', json={'text_per_hour': 60}, **ing4)
        check(ac.post('/api/market/analyze', json={'place': ''}, **ing4).status_code == 400, 'Marktanalyse: ohne Ort abgelehnt')
        r = ac.post('/api/market/analyze', json={'place': '75378 Bad Liebenzell', 'radius': 500}, **ing4)
        d = r.get_json() or {}
        check(r.status_code == 200 and d['radius'] == 100 and prompts['search:KI-Marktanalyse'] is True
              and '100 km' in prompts['KI-Marktanalyse'] and 'A0' in prompts['KI-Marktanalyse'],
              f'Marktanalyse: mit Websuche, Umkreis begrenzt ({r.status_code})')
        check([c['name'] for c in d['competitors']] == ['IT Muster', 'Böse'] and d['competitors'][1]['url'] == ''
              and d['competitors'][1]['services'] == [] and [x['title'] for x in d['items']] == ['A', 'B']
              and [x['url'] for x in d['sources']] == ['https://q.example/1'],
              'Marktanalyse: Links nur http(s), Quellen ohne Doppelte, Empfehlungen sortiert')
        lst = ac.get('/api/market/analyses', **ing4).get_json()['analyses']
        buf = _io.BytesIO()
        app.write_backup_zip(buf)
        check(lst and lst[0]['id'] == d['id'] and 'market_analyses.json' in _zf.ZipFile(buf).namelist()
              and ac.delete(f"/api/market/analyses/{d['id']}", **ing4).status_code == 200
              and ac.delete('/api/market/analyses/x', **ing4).status_code == 404,
              'Marktanalyse: gespeichert, im Backup, löschbar')
        ac.post('/api/ai/settings', json={'market_model': 'gemini-stark-1'}, **ing4)
        ac.post('/api/market/analyze', json={'place': 'Calw'}, **ing4)
        check(prompts['model:KI-Marktanalyse'] == 'gemini-stark-1', 'Marktanalyse: eigenes Modell')
        ac.post('/api/ai/settings', json={'market_model': ''}, **ing4)
        app._ai_text_times.clear()
    finally:
        app._ai_call, app.ai_text_enabled, app.gemini_text_enabled = orig
        s0 = app.load_site()
        for k in ('max_tokens', 'thinking', 'text_per_hour', 'image_per_hour'):
            s0.get('ai', {}).pop(k, None)
        app.save_site(s0)

    # Gemini direkt: Antwortlänge + Denkstufe gehen mit; lehnt das Modell die Stufe ab, ohne wiederholen
    if not app._HAS_GENAI:
        print('  --   Gemini direkt: google-genai fehlt, übersprungen')
    else:
        from google.genai import errors as _gerr
        seen = []
        class _FakeModels:
            def __init__(self, fail_first):
                self.fail_first = fail_first
            def generate_content(self, *, model, contents, config):
                seen.append(config)
                if self.fail_first and len(seen) == 1:
                    raise _gerr.APIError(400, {'error': {'message': 'thinking_level not supported'}})
                from types import SimpleNamespace as NS
                class R:
                    candidates = [NS(finish_reason=None, grounding_metadata=NS(grounding_chunks=[
                        NS(web=NS(uri='https://fund.example', title='Fund', domain='fund.example'))]))]
                    text = '{"x": 1}'
                    usage_metadata = None
                return R()
        class _FakeClient:
            def __init__(self, fail_first):
                self.models = _FakeModels(fail_first)
        orig_cl = app._gemini_client
        try:
            app._gemini_client = lambda: _FakeClient(False)
            data, code, _d = app._gemini_call(model='gemini-x', system='s', prompt='p', schema={'type': 'object'},
                                              image=None, log_ctx='T')
            c = seen[-1]
            check(code == '' and c.max_output_tokens == 8192 and c.thinking_config.thinking_level.name == 'LOW',
                  'Gemini direkt: Antwortlänge und Denkstufe gesetzt')
            seen.clear()
            app._gemini_client = lambda: _FakeClient(True)
            data, code, _d = app._gemini_call(model='gemini-x', system='s', prompt='p', schema={'type': 'object'},
                                              image=None, log_ctx='T')
            check(code == '' and len(seen) == 2 and seen[1].thinking_config is None,
                  'Gemini direkt: Denkstufe abgelehnt, zweiter Versuch ohne')
            seen.clear()
            app._gemini_client = lambda: _FakeClient(False)
            data, code, _d = app._gemini_call(model='gemini-x', system='s', prompt='p', schema={'type': 'object'},
                                              image=None, log_ctx='T', search=True)
            c = seen[-1]
            check(code == '' and data.get('x') == 1 and c.tools and c.tools[0].google_search is not None
                  and c.response_schema is None and 'JSON-Schema' in c.system_instruction
                  and data['_sources'] == [{'url': 'https://fund.example', 'title': 'Fund'}],
                  'Gemini direkt mit Websuche: Werkzeug, Schema im Prompt, Quellen')
        finally:
            app._gemini_client = orig_cl

    # Letzte Eingaben bleiben für das nächste Öffnen (ohne KI-Vorschläge)
    ac.post('/api/setup/preview', json={'audience': 'club', 'goals': ['events', 'quatsch'], 'skills': ['Fußball'],
                                        'me': 'Verein seit 1965', 'style': {'id': 'p1', 'mode': 'dark'},
                                        'ai': {'about': {'lead_de': 'X'}}, 'replace': ['about']}, **ing4)
    sa = (ac.get('/api/setup/answers', **ing4).get_json() or {}).get('answers') or {}
    check(sa.get('audience') == 'club' and sa.get('goals') == ['events'] and sa.get('skills') == ['Fußball']
          and sa.get('me') == 'Verein seit 1965' and sa.get('style') == {'mode': 'dark', 'id': 'p1'}
          and 'ai' not in sa and 'replace' not in sa, f'Assistent merkt sich die letzten Eingaben ({sa})')

    # Karte öffnen: mit Koordinaten direkt dorthin, sonst Adresssuche
    s1 = app.load_site()
    keep_loc, keep_hidden = dict(s1['sections'].get('location') or {}), list(s1.get('hidden_sections') or [])
    s1['hidden_sections'] = [k for k in keep_hidden if k != 'location']
    s1['sections']['location'] = {**keep_loc, 'address': 'Teststr. 1, 12345 Ort', 'lat': '48.700000', 'lng': '8.700000'}
    app.save_site(s1)
    h1 = app.public_app.test_client().get('/').get_data(as_text=True)
    s1['sections']['location']['lat'] = ''
    app.save_site(s1)
    h2 = app.public_app.test_client().get('/').get_data(as_text=True)
    s1['sections']['location'], s1['hidden_sections'] = keep_loc, keep_hidden
    app.save_site(s1)
    check('mlat=48.700000&amp;mlon=8.700000' in h1 and 'search?query=' not in h1 and 'search?query=Teststr' in h2,
          'Karte öffnen: Koordinaten vor Adresse')

    # Wartungsmodus: Admin-Vorschau zeigt trotzdem die Seite, Besucher weiter die Wartungsseite
    s['design']['maintenance'] = True
    app.save_site(s)
    check(ac.post('/api/setup/preview', json=imp, **ing4).status_code == 200
          and ac.get('/api/preview', **ing4).status_code == 200
          and app.public_app.test_client().get('/').status_code != 200, 'Vorschau im Wartungsmodus')
    s['design']['maintenance'] = False
    app.save_site(s)

    # Jeopardy-Final: Einsatz 0 bis eigener Stand (wie Anzeige und KI)
    import game_jeopardy as gj
    check([gj._clean_final_wager(1000, s) for s in (300, 0, -400)] == [300, 0, 0]
          and gj._clean_wager(1000, 300) == 1000, 'Jeopardy: Final bis Stand, Daily Double bis 1000')

    # Sterne: auch ohne Import, und ohne zwischendurch Gespeichertes zu ueberschreiben
    from types import SimpleNamespace as NS
    from unittest import mock
    s = app.load_site()
    s['projects'] = [{'id': 'st1', 'title': 'Hand', 'repo_url': 'https://github.com/wer/was/'},
                     {'id': 'st2', 'title': 'Ordner', 'repo_url': 'https://github.com/wer/was/tree/dev/x'}]
    app.save_site(s)
    asked = []

    def gh(url, **kw):
        asked.append(url.split('/repos/')[1])
        cur = app.load_site()
        cur['projects'][0]['title'] = 'Inzwischen geaendert'
        app.save_site(cur)
        return NS(status_code=200, json=lambda: {'stargazers_count': 3, 'pushed_at': '2026-12-01T00:00:00Z'})
    with mock.patch.object(app.http, 'get', gh), mock.patch.object(app.time, 'sleep'):
        app._refresh_stars_once()
    pr = app.load_site()['projects']
    check(asked == ['wer/was'] and pr[0].get('stars') == 3 and not pr[1].get('stars'),
          f'Sterne: Repo-Link genuegt, Unterordner zaehlt nicht ({asked})')
    check(pr[0]['title'] == 'Inzwischen geaendert', 'Sterne: parallel Gespeichertes bleibt')

    # Hell/Dunkel: jede Seite mit data-theme kennt die Wahl des Besuchers und "automatisch"
    bad = [f.name for f in (HERE / 'templates').glob('*.html')
           for txt in [f.read_text(encoding='utf-8')] if 'data-theme="{{' in txt
           and "include '_theme.html'" not in txt
           and not ('mp-public-theme' in txt and "=== 'auto'" in txt)]
    check(not bad, f'Hell/Dunkel auf allen Seiten gleich ({bad})')
    # `.wrap` (Klasse) schlaegt `main` (Element): Abstaende nur ueber `main.wrap`
    bad = [f.name for f in (Path(app.__file__).parent / 'templates').glob('*.html')
           if f.name != 'admin.html' and '<main class="wrap">' in (txt := f.read_text(encoding='utf-8'))
           and '\n    main { padding' in txt]
    check(not bad, f'Abstand zu Kopf- und Fussbereich greift ({bad})')

    # 20ab: naechste Runde / neues Spiel nicht mitten im Spiel per Zug
    import game_20ab as g20
    st = g20.new_game('easy', seed=1)
    for t in ('next_round', 'new_game'):
        try:
            g20.apply_action(st, 'p', {'type': t})
            check(False, f'20ab: {t} mitten im Spiel abgelehnt')
        except g20.IllegalMove:
            check(True, f'20ab: {t} mitten im Spiel abgelehnt')
    st['status'] = 'round_over'
    g20.apply_action(st, 'p', {'type': 'next_round'})
    check(st['status'] != 'round_over', '20ab: next_round nach Rundenende geht')


if __name__ == '__main__':
    try:
        rc = main()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
    print('\nalle Tests bestanden' if rc == 0 else f'\n{len(FAILS)} FEHLER')
    sys.exit(rc)
