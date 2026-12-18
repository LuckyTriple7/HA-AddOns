"""Seiten-Assistent: Fragebogen, Vorschau, KI-Texte und KI-Analyse.

Aus app.py ausgelagert. Helfer von dort laufen über `_app` (das app-Modul, gesetzt
per init()), damit Tests sie dort weiter ersetzen können (z. B. _app._ai_call).
"""
from __future__ import annotations

import json
import re
import threading
import uuid
from datetime import date, datetime, timedelta
from flask import jsonify, request
from markupsafe import escape
from urllib.parse import quote as url_quote

_app = None   # app-Modul, gesetzt von init()

def _group_merge(items: list[dict], groups: list) -> list[dict]:
    """KI-Gruppen in Angebote umsetzen. Jede Leistung landet höchstens in einer
    Gruppe; was die KI keiner Gruppe zuordnet, bleibt als eigenes Angebot stehen.
    Ein Preis bleibt nur, wenn die Gruppe aus genau einer Leistung besteht."""
    used, out = set(), []
    for g in groups if isinstance(groups, list) else []:
        if not isinstance(g, dict):
            continue
        mem = [m - 1 for m in (g.get('members') or []) if isinstance(m, int)
               and 1 <= m <= len(items) and (m - 1) not in used]
        title_de = _app._clean_str(g.get('title_de'), 120)
        if not mem or not title_de:
            continue
        used.update(mem)
        one = items[mem[0]] if len(mem) == 1 else {}
        out.append({
            'icon':     _app._clean_icon(g.get('icon')) or one.get('icon', ''),
            'title_de': title_de,
            'title_en': _app._clean_str(g.get('title_en'), 120),
            'desc_de':  _app._cut_sentences(_app._clean_str(g.get('desc_de'), 2000), _app._SERVICE_DESC_MAX),
            'desc_en':  _app._cut_sentences(_app._clean_str(g.get('desc_en'), 2000), _app._SERVICE_DESC_MAX),
            'price':    one.get('price', ''),
        })
    for i, it in enumerate(items):
        if i not in used:
            out.append({'icon': it['icon'], 'title_de': it['title'], 'title_en': '',
                        'desc_de': it['notes'][:_app._SERVICE_DESC_MAX], 'desc_en': '', 'price': it['price']})
    return out


def _ai_services_group(items: list[dict], *, tone: str, model: str, hint: str = ''
                       ) -> tuple[list[dict] | None, str, str]:
    """Viele Einzelleistungen zu 4 bis 6 Gruppen zusammenfassen (Seiten-Assistent)."""
    site = _app.load_site()
    who = _app._AI_ENTITY_DE.get(site.get('design', {}).get('entity_type'), _app._AI_ENTITY_DE['person'])
    sys = (
        "Du ordnest die Leistungen einer Website übersichtlich: Fasse die nummerierten "
        "Leistungen zu 4 bis 6 Gruppen zusammen, ähnliche gehören zusammen. Jede "
        "Leistung gehört zu genau einer Gruppe; 'members' = die Nummern der Leistungen "
        "dieser Gruppe. 'title_de'/'title_en' = Gruppenname mit 2 bis 4 Wörtern; "
        "'desc_de'/'desc_en' = ein bis zwei Sätze, die die enthaltenen Leistungen "
        "konkret nennen; 'icon' = " + _app._AI_ICON_HINT + ". Regeln: Nur Aussagen aus den "
        "Leistungen und Stichpunkten — keine erfundenen Zahlen, Preise, Zertifikate "
        "oder Garantien. Kein Markdown, keine Platzhalter, keine Rückfragen. Deutsch "
        "und Englisch jeweils eigenständig formuliert."
    )
    extra = _app._ai_instructions()
    if extra:
        sys += ("\n\nZusätzliche Vorgaben für diese Website, die immer gelten "
                "(sie ändern nichts an der Antwortform):\n" + extra)
    sys += _app._ai_address_note(site)
    if hint:
        sys += "\n\nUmzusetzende Empfehlung (gilt für diese Antwort): " + hint
    lines = [f"{i}. {it['title']}" + (f" — {it['notes']}" if it['notes'] else '')
             for i, it in enumerate(items, 1)]
    prompt = '\n\n'.join([
        f"Die Website gehört {who}.",
        f"Tonfall: {_app._AI_TEXT_TONE_DE.get(tone, _app._AI_TEXT_TONE_DE['sachlich'])}.",
        f"Leistungen ({len(items)}):\n" + '\n'.join(lines),
    ])
    grp = _app._json_obj({'title_de': _app._STR, 'title_en': _app._STR, 'desc_de': _app._STR, 'desc_en': _app._STR,
                     'icon': _app._STR, 'members': {'type': 'array', 'items': {'type': 'integer'}}})
    data, code, detail = _app._ai_call(model=model, system=sys, prompt=prompt,
                                  schema=_app._json_obj({'groups': {'type': 'array', 'items': grp}}),
                                  log_ctx='KI-Angebotsgruppen')
    if code:
        return None, code, detail
    out = _group_merge(items, data.get('groups'))
    if len(out) >= len(items):      # nichts zusammengefasst: Antwort taugt nicht
        return None, 'empty', ''
    return out, '', ''


# ── Seiten-Assistent ──
# Fragebogen statt leerer Felder: Zielgruppe + Ziele wählen die Abschnitte,
# Stichworte werden (mit KI) zu Texten, eine Design-Vorlage gibt den Stil.
# Vorschau und Übernehmen laufen über dieselbe Funktion, damit die Vorschau
# genau das zeigt, was gespeichert wird. Vorhandene Texte bleiben stehen.
# Zielgruppe → (entity_type, Ich/Wir, Abschnitte)
SETUP_AUDIENCES = {
    'private':    ('person', 'ich', ('about', 'photos', 'timeline', 'links')),
    'freelancer': ('person', 'ich', ('about', 'services', 'skills', 'projects', 'testimonials', 'faq')),
    'portfolio':  ('person', 'ich', ('about', 'projects', 'skills', 'photos', 'videos', 'links')),
    'club':       ('organization', 'wir', ('about', 'news', 'events', 'team', 'downloads', 'faq', 'location')),
    'group':      ('organization', 'wir', ('about', 'news', 'events', 'photos', 'timeline')),
    'business':   ('localbusiness', 'wir', ('about', 'services', 'testimonials', 'facts', 'faq', 'location', 'partners')),
}
# Ziel → (zusätzliche Abschnitte, einzuschaltende Design-Schalter)
SETUP_GOALS = {
    'customers': (('services', 'testimonials'), ('contact_enabled',)),
    'contact':   ((), ('contact_enabled',)),
    'events':    (('events', 'countdown'), ()),
    'news':      (('news', 'blog'), ('blog_enabled',)),
    'photos':    (('photos', 'videos'), ()),
    'travel':    (('travel',), ('travel_enabled',)),
    'knowledge': (('library', 'downloads', 'tips'), ('library_enabled',)),
    'projects':  (('projects', 'skills'), ('projects_enabled',)),
    'questions': (('faq',), ()),
}
SETUP_CHIPS_MAX = 20
SETUP_ME_MAX = 1500                    # Freitext „Erzähl kurz von euch“
SETUP_FIXES = ('projects_empty',)                 # Prüfpunkte, die der Assistent selbst beheben kann
SETUP_FIX_BLOCKS = ('about', 'services', 'hero')     # was die KI-Analyse per „Beheben“ umschreiben kann
_ABOUT_AI_KEYS = ('lead_de', 'lead_en', 'text_de', 'text_en', 'highlights', 'audience_de', 'audience_en')
# Für den KI-Prompt: was die Ziele bedeuten
_SETUP_GOALS_DE = {
    'customers': 'Kunden gewinnen', 'contact': 'erreichbar sein', 'events': 'Termine ankündigen',
    'news': 'Neuigkeiten teilen', 'photos': 'Fotos und Videos zeigen', 'travel': 'von Reisen berichten',
    'knowledge': 'Wissen teilen', 'projects': 'Projekte zeigen', 'questions': 'häufige Fragen beantworten',
}


def _clean_hero(h) -> dict | None:
    """KI-Vorschlag für den Kopfbereich: Zeile unter dem Namen + Kurztext."""
    if not isinstance(h, dict):
        return None
    out = {'tagline_de': _app._clean_str(h.get('tagline_de'), 200), 'tagline_en': _app._clean_str(h.get('tagline_en'), 200),
           'bio_de': _app._clean_str(h.get('bio_de'), 600), 'bio_en': _app._clean_str(h.get('bio_en'), 600)}
    return out if out['tagline_de'] else None


def _ai_setup_hero(a: dict, about: dict | None, model: str) -> tuple[dict | None, str, str]:
    """Kopfbereich: kurze, prägnante Zeile unter dem Namen und ein Kurztext, die
    „Über uns“ nicht wiederholen."""
    site = _app.load_site()
    prof = site['profile']
    who = _app._AI_ENTITY_DE.get(site['design'].get('entity_type'), _app._AI_ENTITY_DE['person'])
    services = ', '.join(x.get('title_de', '') for x in (site['sections'].get('services') or [])[:12])
    sys = (
        "Du schreibst den Kopfbereich einer Website (direkt unter dem Namen). Felder: "
        "'tagline_de'/'tagline_en' = eine prägnante Zeile, höchstens 70 Zeichen, die sagt, "
        "was hier besonders ist — keine Aufzählung aller Leistungen; 'bio_de'/'bio_en' = "
        "ein bis zwei Sätze, höchstens 220 Zeichen, mit dem wichtigsten Nutzen für Besucher. "
        "Beides darf die Einleitung von „Über uns“ nicht wiederholen. Regeln: Nur Aussagen aus "
        "den Vorgaben, keine erfundenen Zahlen oder Garantien. Kein Markdown, keine "
        "Anführungszeichen um die Texte. Deutsch und Englisch eigenständig formuliert."
    )
    extra = _app._ai_instructions()
    if extra:
        sys += "\n\nZusätzliche Vorgaben für diese Website:\n" + extra
    sys += _app._ai_address_note(site)
    if a['hint']:
        sys += "\n\nUmzusetzende Empfehlung (gilt für diese Antwort): " + a['hint']
    prompt = '\n\n'.join(filter(None, [
        f"Die Website gehört {who} namens „{_app._clean_str(site['design'].get('site_title') or prof.get('name'), 80)}“.",
        f"Tonfall: {_app._AI_TEXT_TONE_DE.get(a['tone'], _app._AI_TEXT_TONE_DE['sachlich'])}.",
        ('Angaben des Betreibers über sich: ' + a['me']) if a['me'] else '',
        ('Stichworte: ' + ', '.join(a['skills'] + a['offers'])) if (a['skills'] or a['offers']) else '',
        ('Angebote: ' + services) if services else '',
        'Bisherige Zeile: ' + (prof.get('tagline_de') or '(leer)'),
        'Einleitung von „Über uns“ (nicht wiederholen): ' + ((about or {}).get('lead_de')
                                                            or (site['sections'].get('about') or {}).get('lead_de') or '(leer)'),
    ]))
    schema = _app._json_obj({'tagline_de': _app._STR, 'tagline_en': _app._STR, 'bio_de': _app._STR, 'bio_en': _app._STR})
    data, code, detail = _app._ai_call(model=model, system=sys, prompt=prompt, schema=schema,
                                  log_ctx='KI-Kopfbereich')
    if code:
        return None, code, detail
    hero = _clean_hero({'tagline_de': _app._cut_sentences(_app._clean_str(data.get('tagline_de'), 400), 120),
                        'tagline_en': _app._cut_sentences(_app._clean_str(data.get('tagline_en'), 400), 120),
                        'bio_de': _app._cut_sentences(_app._clean_str(data.get('bio_de'), 1000), 300),
                        'bio_en': _app._cut_sentences(_app._clean_str(data.get('bio_en'), 1000), 300)})
    return (hero, '', '') if hero else (None, 'empty', '')


def _setup_answers(raw: dict) -> dict:
    """Antworten des Assistenten bereinigen (kommen vom Browser)."""
    raw = raw if isinstance(raw, dict) else {}

    def chips(key):
        v = raw.get(key) if isinstance(raw.get(key), list) else []
        return [c for c in (_app._clean_str(x, 60) for x in v[:SETUP_CHIPS_MAX]) if c]

    st = raw.get('style') if isinstance(raw.get('style'), dict) else {}
    style = {}
    if st.get('mode') in ('dark', 'light', 'auto'):
        style['mode'] = st['mode']
    if re.match(r'^#[0-9A-Fa-f]{6}$', _app._clean_str(st.get('accent'), 9)):
        style['accent'] = st['accent']
    if st.get('font') in (set(_app.SYSTEM_FONTS) | set(_app.WEB_FONTS)):
        style['font'] = st['font']
        style['heading_font'] = ''  # eine Vorlage hat nur eine Schrift
    if st.get('layout') in ('cards', 'list', 'minimal'):
        style['layout'] = st['layout']
    ai = raw.get('ai') if isinstance(raw.get('ai'), dict) else {}
    return {
        'audience': raw.get('audience') if raw.get('audience') in SETUP_AUDIENCES else 'private',
        'goals': [g for g in SETUP_GOALS if g in (raw.get('goals') or [])],
        'title': _app._clean_str(raw.get('title'), 80),
        'skills': chips('skills'),
        'offers': chips('offers'),
        'tone': raw.get('tone') if raw.get('tone') in _app.AI_SERVICES_TONES else 'sachlich',
        'address': 'du' if raw.get('address') == 'du' else 'sie',
        'style': style,
        'improve': bool(raw.get('improve')),
        'samples': raw.get('samples') is not False,
        'me': _app._clean_str(raw.get('me'), SETUP_ME_MAX),
        'lang': 'en' if raw.get('lang') == 'en' else 'de',
        'group': bool(raw.get('group')),
        'replace': [k for k in ('about', 'services', 'hero') if k in (raw.get('replace') or [])],
        # „Beheben“ aus der KI-Analyse: nur diesen Block neu schreiben, mit der Empfehlung als Vorgabe
        'only': raw.get('only') if raw.get('only') in SETUP_FIX_BLOCKS else '',
        'hint': _app._clean_str(raw.get('hint'), 1000),
        'fixes': [k for k in SETUP_FIXES if k in (raw.get('fixes') or [])],
        'about': _app.clean_about(ai.get('about')) if isinstance(ai.get('about'), dict) else None,
        'services': _app.clean_services(ai.get('services')) if isinstance(ai.get('services'), list) else None,
        'hero': _clean_hero(ai.get('hero')),
    }


def _setup_build(site: dict, a: dict) -> dict:
    """Antworten auf eine Kopie von `site` anwenden. Texte nur in leere Felder."""
    site = json.loads(json.dumps(site))
    entity, _voice, secs = SETUP_AUDIENCES[a['audience']]
    d, prof, sec = site['design'], site['profile'], site['sections']
    d['entity_type'] = entity
    d['ai_address'] = a['address']
    d.update(a['style'])
    # Verbessern: nichts ausblenden, was schon sichtbar ist; die Zielgruppe setzt nur die Art der Seite
    chosen = ([k for k in _app.SECTION_KEYS if k not in site.get('hidden_sections', [])]
              if a['improve'] else list(secs))
    for g in a['goals']:
        more, flags = SETUP_GOALS[g]
        chosen += more
        for f in flags:
            d[f] = True
    # Eingetragene Stichworte sollen sichtbar werden, auch wenn die Zielgruppe den Abschnitt nicht vorsieht
    if a['offers'] or a['services']:
        chosen.append('services')
    if a['skills'] and not a['improve']:
        chosen.append('skills')
    if 'projects_empty' in a['fixes']:
        chosen = [k for k in chosen if k != 'projects']
    site['hidden_sections'] = [k for k in _app.SECTION_KEYS if k not in chosen]
    if a['title']:
        prof['name'] = prof.get('name') or a['title']
        d['site_title'] = d.get('site_title') or a['title']
    if a['hero'] and ('hero' in a['replace'] or not (prof.get('tagline_de') or prof.get('tagline_en'))):
        prof.update(a['hero'])
    words = (a['offers'] + a['skills'])[:4]
    if words and not (prof.get('tagline_de') or prof.get('tagline_en')):
        prof['tagline_de'] = prof['tagline_en'] = ' · '.join(words)
    ab = sec.get('about') or {}
    if a['about'] and ('about' in a['replace']
                       or not (ab.get('lead_de') or ab.get('text_de') or ab.get('highlights'))):
        # Bild, Knopf usw. des Abschnitts bleiben; nur die Texte kommen von der KI
        sec['about'] = {**ab, **{k: a['about'][k] for k in _ABOUT_AI_KEYS}}
    plain = [{'icon': '', 'title_de': o, 'title_en': o, 'desc_de': '', 'desc_en': '', 'price': ''}
             for o in a['offers']]
    if a['services'] and ('services' in a['replace'] or not sec.get('services')):
        sec['services'] = a['services']
    elif not sec.get('services'):
        sec['services'] = plain
    elif a['improve']:
        have = {x.get('title_de', '').lower() for x in sec['services']}
        sec['services'] = (sec['services'] + [x for x in plain if x['title_de'].lower() not in have])[:40]
    if not sec.get('skills') and not a['improve']:
        sec['skills'] = a['skills']
    return site


def _setup_samples(site: dict) -> dict:
    """Beispielinhalte für sichtbare, leere Abschnitte — nur für die Vorschau,
    damit man sieht, wie die Seite mit diesen Abschnitten aussieht. Gespeichert
    wird das nie (api_setup_apply ruft es nicht auf)."""
    site = json.loads(json.dumps(site))
    sec = site['sections']
    hidden = set(site.get('hidden_sections') or [])
    soon = (date.today() + timedelta(days=14)).isoformat()
    later = (date.today() + timedelta(days=45)).isoformat()
    samples = {
        'about': {'lead_de': 'Beispiel: Ein, zwei Sätze, wer ihr seid und was ihr für wen macht.',
                  'lead_en': 'Example: one or two sentences on who you are and what you do for whom.',
                  'text_de': 'Beispieltext für den Abschnitt „Über uns“.', 'text_en': 'Example text for the “About” section.',
                  'highlights': [], 'audience_de': '', 'audience_en': ''},
        'services': [{'icon': 'lu:star', 'title_de': f'Beispielangebot {i}', 'title_en': f'Example service {i}',
                      'desc_de': 'Kurze Beschreibung des Angebots.', 'desc_en': 'Short description of the service.',
                      'price': ''} for i in (1, 2, 3)],
        'skills': ['Beispiel 1', 'Beispiel 2', 'Beispiel 3'],
        'facts': [{'value': v, 'label_de': de, 'label_en': en, 'icon': ''} for v, de, en in
                  (('20+', 'Beispiel: Jahre Erfahrung', 'Example: years of experience'),
                   ('100+', 'Beispiel: Kunden', 'Example: clients'),
                   ('24 h', 'Beispiel: Reaktionszeit', 'Example: response time'))],
        'faq': [{'q_de': 'Beispielfrage: Wie läuft ein erster Termin ab?', 'q_en': 'Example question: how does a first appointment work?',
                 'a_de': 'Hier steht die Antwort.', 'a_en': 'The answer goes here.'},
                {'q_de': 'Beispielfrage: Was kostet das ungefähr?', 'q_en': 'Example question: roughly what does it cost?',
                 'a_de': 'Hier steht die Antwort.', 'a_en': 'The answer goes here.'}],
        'testimonials': [{'quote_de': 'Beispiel: So klingt eine Kundenstimme auf der Seite.',
                          'quote_en': 'Example: this is how a testimonial looks on the page.',
                          'name': 'Max Muster', 'role_de': 'Beispielkunde', 'role_en': 'Example client', 'avatar': ''}],
        'team': [{'name': n, 'role_de': 'Beispielrolle', 'role_en': 'Example role', 'photo': '', 'icon': 'lu:user',
                  'bio_de': '', 'bio_en': ''} for n in ('Person 1', 'Person 2')],
        'events': [{'date': d, 'title_de': t, 'title_en': t.replace('Beispieltermin', 'Example event'),
                    'location': 'Ort', 'url': ''} for d, t in ((soon, 'Beispieltermin 1'), (later, 'Beispieltermin 2'))],
        'news': [{'date': date.today().isoformat(), 'text_de': 'Beispielmeldung: Hier steht eine kurze Neuigkeit.',
                  'text_en': 'Example news: a short update goes here.', 'url': ''}],
        'timeline': [{'year': y, 'title_de': f'Beispiel {y}', 'title_en': f'Example {y}', 'text_de': '', 'text_en': ''}
                     for y in ('2005', '2015', '2026')],
        'location': {'name': '', 'address': 'Beispielstraße 1, 12345 Beispielstadt', 'hours_de': 'Beispiel: Mo–Fr nach Vereinbarung',
                     'hours_en': 'Example: Mon–Fri by appointment', 'area_de': 'Beispiel: Stadt und Umgebung',
                     'area_en': 'Example: city and surroundings', 'lat': '', 'lng': '', 'show_map': False},
        # Videos laufen erst auf Klick, die Adresse muss nur erkennbar sein
        'videos': [{'url': 'https://youtu.be/beispiel', 'title_de': f'Beispielvideo {i}', 'title_en': f'Example video {i}',
                    'desc_de': 'Kurze Beschreibung des Videos.', 'desc_en': 'Short video description.'} for i in (1, 2)],
        'downloads': [{'file': '0' * 32 + '.pdf', 'title_de': t, 'title_en': t.replace('Beispiel', 'Example'),
                       'desc_de': 'Hier steht, was im Dokument steckt.', 'desc_en': 'What the document contains.',
                       'size': ''} for t in ('Beispiel: Preisliste', 'Beispiel: Anmeldeformular')],
        'partners': [{'name': f'Beispielpartner {i}', 'url': '',
                      'logo': _sample_image(f'Logo {i}', 210, 400, 160, 48)} for i in (1, 2, 3, 4)],
    }
    for key, val in samples.items():
        cur = sec.get(key)
        empty = (not (cur or {}).get('lead_de') and not (cur or {}).get('text_de')) if key == 'about' else \
            (not (cur or {}).get('address') and not (cur or {}).get('area_de')) if key == 'location' else not cur
        if key not in hidden and empty:
            sec[key] = val
    # Fotos und Projekte liegen außerhalb von `sections`; Bilder als SVG-Daten-URL, damit keine Datei nötig ist
    if 'photos' not in hidden and not site.get('albums'):
        site['albums'] = [{'id': f'sample{i:06d}', 'title_de': f'Beispielalbum {i}', 'title_en': f'Example album {i}',
                           'desc_de': 'Hier erscheinen eure Fotos.', 'desc_en': 'Your photos appear here.',
                           'images': [_sample_image(f'Beispielfoto {i}.{n}', 200 + 40 * i + 15 * n) for n in (1, 2, 3)],
                           'visible': True} for i in (1, 2)]
    if ('projects' not in hidden and site['design'].get('projects_enabled', True) is not False
            and not _app.projects_public(site)):
        site['projects'] = [{'id': f'sample{i:06d}', 'title': f'Beispielprojekt {i}',
                             'desc_de': 'Kurze Beschreibung des Projekts.', 'desc_en': 'Short project description.',
                             'tags': ['Beispiel'], 'published': True, 'url': '', 'repo': ''} for i in (1, 2, 3)]
    if 'blog' not in hidden and site['design'].get('blog_enabled', True) is not False             and not _app.sorted_posts(site, public_only=True):
        site['posts'] = [{'id': f'sample{i:06d}', 'date': (date.today() - timedelta(days=7 * i)).isoformat(),
                          'title_de': f'Beispielbeitrag {i}: So sieht ein Blogeintrag aus',
                          'title_en': f'Example post {i}: this is what a blog entry looks like',
                          'text_de': 'Beispieltext.', 'text_en': 'Example text.', 'tags': [], 'published': True,
                          'members_only': False, 'image': '', 'video': '', 'gallery': [],
                          'meta_de': '', 'meta_en': ''} for i in (1, 2, 3)]
    if 'library' not in hidden and site['design'].get('library_enabled', True) is not False             and not _app._lib_public_entries(site):
        _app._library(site)['entries'] = [{'id': f'sample{i:06d}', 'slug': f'beispiel-{i}', 'visible': True,
                                      'title_de': f'Beispieleintrag {i}', 'title_en': f'Example entry {i}',
                                      'summary_de': 'Kurze Zusammenfassung, z. B. eine Anleitung oder ein Rezept.',
                                      'summary_en': 'Short summary, e.g. a guide or a recipe.',
                                      'body_de': '', 'body_en': '', 'tags': ['Beispiel'],
                                      'image': _sample_image(f'Beispiel {i}', 120 + 50 * i),
                                      'updated': date.today().isoformat(), 'pdf_mode': ''} for i in (1, 2, 3)]
    return site


def _sample_image(label: str, hue: int, w: int = 800, h: int = 600, fs: int = 44) -> str:
    """Platzhalterbild als SVG-Daten-URL (nur für die Vorschau des Assistenten)."""
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
           f'<rect width="{w}" height="{h}" rx="{h // 12}" fill="hsl({hue % 360},35%,55%)"/>'
           f'<text x="{w // 2}" y="{h // 2 + fs // 3}" font-family="sans-serif" font-size="{fs}" fill="#fff" '
           f'text-anchor="middle">{escape(label)}</text></svg>')
    return 'data:image/svg+xml;charset=utf-8,' + url_quote(svg)


def _overlap(short: str, long: str) -> float:
    """Anteil der Wörter (ab 4 Buchstaben) aus `short`, die auch in `long` stehen."""
    words = {w for w in re.findall(r'[\wäöüß-]{4,}', (short or '').lower())}
    if len(words) < 4:
        return 0.0
    have = set(re.findall(r'[\wäöüß-]{4,}', (long or '').lower()))
    return len(words & have) / len(words)


def _setup_findings(site: dict) -> list[dict]:
    """Prüfliste ohne KI: was an einer bestehenden Seite auffällt. `fix` = per Klick behebbar."""
    d, prof, sec = site['design'], site['profile'], site['sections']
    hidden = set(site.get('hidden_sections') or [])
    ab = sec.get('about') or {}
    about_txt = (ab.get('lead_de') or '') + ' ' + (ab.get('text_de') or '')
    services = sec.get('services') or []
    out = []
    if ('projects' not in hidden and d.get('projects_enabled', True) is not False
            and not _app.projects_public(site)):
        out.append({'id': 'projects_empty', 'fix': True})
    if _overlap(prof.get('tagline_de'), about_txt) >= 0.7 or _overlap(prof.get('bio_de'), about_txt) >= 0.7:
        out.append({'id': 'dup_text'})
    if not prof.get('cta'):
        out.append({'id': 'no_cta'})
    if not prof.get('avatar'):
        out.append({'id': 'no_avatar'})
    if len(services) > 6:
        out.append({'id': 'many_services', 'n': len(services)})
    if any(not (x.get('desc_de') or x.get('desc_en')) for x in services):
        out.append({'id': 'services_nodesc'})
    if len(ab.get('text_de') or '') > 1200:
        out.append({'id': 'about_long'})
    if not d.get('contact_enabled') and not prof.get('email'):
        out.append({'id': 'no_contact'})
    loc_block = sec.get('location') or {}
    if d.get('entity_type') == 'localbusiness' and not any(
            loc_block.get(k) for k in ('address', 'hours_de', 'hours_en', 'area_de', 'area_en')):
        out.append({'id': 'no_location'})
    return out


# Letzte Eingaben: bei jeder Vorschau gemerkt, beim nächsten Öffnen wieder da.
# KI-Vorschläge und Haken gehören nicht dazu — die passen nur zur damaligen Seite.
_SETUP_KEEP = ('audience', 'goals', 'title', 'skills', 'offers', 'tone', 'address', 'style',
               'group', 'samples', 'me')


def _setup_answers_store(raw, a: dict) -> None:
    keep = {k: a[k] for k in _SETUP_KEEP}
    st = raw.get('style') if isinstance(raw, dict) and isinstance(raw.get('style'), dict) else {}
    keep['style_id'] = _app._clean_str(st.get('id'), 40) if a['style'] else ''
    try:
        _app._atomic_write_json(_app.SETUP_ANSWERS_PATH, keep, indent=2)
    except Exception as e:
        _app.log.warning("setup_answers.json konnte nicht gespeichert werden: %s", e)


def api_setup_answers():
    err = _app._api_auth()
    if err:
        return err
    try:
        with open(_app.SETUP_ANSWERS_PATH, encoding='utf-8') as f:
            raw = json.load(f)
    except FileNotFoundError:
        return jsonify({'answers': None})
    except Exception as e:
        _app._quarantine_corrupt(_app.SETUP_ANSWERS_PATH, e)
        return jsonify({'answers': None})
    a = _setup_answers(raw)       # beim Lesen dieselbe Prüfung wie beim Eingang
    keep = {k: a[k] for k in _SETUP_KEEP}
    if keep['style'] and isinstance(raw, dict):
        keep['style']['id'] = _app._clean_str(raw.get('style_id'), 40)
    return jsonify({'answers': keep})


def api_setup_preview():
    err = _app._api_auth()
    if err:
        return err
    raw = request.get_json(silent=True)
    a = _setup_answers(raw)
    _setup_answers_store(raw, a)
    site = _setup_build(_app.load_site(), a)
    hidden = set(site['hidden_sections'])
    visible = [k for k in _app.merge_section_order(site.get('section_order')) if k not in hidden]
    findings = _setup_findings(site)
    if a['samples']:
        site = _setup_samples(site)
    return _app._render_preview(site, {'visible': visible, 'findings': findings})


def api_setup_ai():
    """Stichworte → „Über uns“ und Angebote. Ohne KI bleibt der Assistent bei Stufe 1."""
    err = _app._api_auth()
    if err:
        return err
    if not _app.ai_text_enabled():
        return jsonify({'error': 'no_api_key'}), 400
    a = _setup_answers(request.get_json(silent=True))
    cur = _app.load_site()['sections']
    old_about = '\n\n'.join(filter(None, [(cur.get('about') or {}).get('lead_de'),
                                         (cur.get('about') or {}).get('text_de')]))
    items = [{'title': o, 'notes': '', 'price': '', 'icon': ''} for o in a['offers']]
    if a['improve']:
        # Vorhandene Angebote vorn, damit Preise und Symbole erhalten bleiben
        items = [{'title': _app._clean_str(x.get('title_de'), 120), 'notes': _app._clean_str(x.get('desc_de'), 600),
                  'price': _app._clean_str(x.get('price'), 60), 'icon': _app.clean_icon_field(x.get('icon'))}
                 for x in (cur.get('services') or []) if x.get('title_de')] + items
        items = items[:_app.AI_SERVICES_MAX]
    only = a['only']
    if not (a['skills'] or a['offers'] or a['me'] or (a['improve'] and (old_about or items))):
        return jsonify({'error': 'invalid'}), 400
    if only == 'services' and not items:
        return jsonify({'error': 'invalid'}), 400
    n = 1 if only else (3 if items else 2)       # Über uns, Kopfbereich, ggf. Angebote
    if not _app._ai_rate_take(_app._ai_text_times, _app._ai_text_limit(), n):
        return jsonify({'error': 'rate_limited'}), 429
    model = _app._ai_setup_model()
    _entity, voice, _secs = SETUP_AUDIENCES[a['audience']]
    goals_de = ', '.join(_SETUP_GOALS_DE[g] for g in a['goals'])
    notes = '\n'.join(filter(None, [
        'Angebote/Tätigkeiten: ' + ', '.join(a['offers']) if a['offers'] else '',
        'Fähigkeiten/Interessen: ' + ', '.join(a['skills']) if a['skills'] else '',
        'Ziele der Website: ' + goals_de if goals_de else '',
        'Angaben des Betreibers über sich: ' + a['me'] if a['me'] else '',
    ]))
    if a['improve'] and old_about:
        notes = ((('Angaben des Betreibers über sich (wichtige Fakten davon einbauen): '
                   + a['me'] + '\n') if a['me'] else '')
                 + (('Unbedingt einbauen: ' + ', '.join(a['skills']) + '\n') if a['skills'] else '')
                 + ('Neue Angebote: ' + ', '.join(a['offers']) + '\n' if a['offers'] else '')
                 + 'Bisheriger Text – Aussagen übernehmen, aber kürzer, konkreter und ohne '
                   'Allgemeinplätze; die Stichworte oben einarbeiten:\n' + old_about)[:_app.ABOUT_AI_NOTES_MAX]
    if a['hint']:
        notes = ('Umzusetzende Empfehlung (vorrangig): ' + a['hint'] + '\n' + notes)[:_app.ABOUT_AI_NOTES_MAX]
    # Die KI-Funktionen lesen Name und Art der Seite über load_site(): den Entwurf unterschieben.
    _app._site_override.site = _setup_build(_app.load_site(), a)
    about, services, hero, code, detail = None, [], None, '', ''
    try:
        if only in ('', 'about'):
            about, code, detail = _app._ai_about(mode='create', notes=notes, tone=a['tone'],
                                            length='mittel', voice=voice, model=model)
        if not code and items and only in ('', 'services'):
            if a['improve'] and a['group'] and len(items) > 6:
                services, code, detail = _ai_services_group(items, tone=a['tone'], model=model,
                                                            hint=a['hint'])
            else:
                services, code, detail = _app._ai_services(items, tone=a['tone'], length='kurz', model=model,
                                                      hint=a['hint'])
        if not code and only in ('', 'hero'):
            hero, code, detail = _ai_setup_hero(a, about, model)
    finally:
        _app._site_override.site = None
    if code:
        return jsonify({'error': _app._AI_ERRORS.get(code, 'ai_failed'), 'detail': detail,
                        'model': model}), 502
    _app.log.info("Seiten-Assistent: KI-Texte erzeugt (%s)", model)
    return jsonify({'ok': True, 'about': about, 'services': services, 'hero': hero})


_SETUP_PRIO = ('hoch', 'mittel', 'niedrig')
SETUP_ANALYSES_KEEP = 20
_setup_analyses_lock = threading.Lock()


def _store_load(path: str, lock) -> list[dict]:
    with lock:
        try:
            with open(path, encoding='utf-8') as f:
                data = json.load(f)
        except FileNotFoundError:
            return []
        except Exception as e:
            _app._quarantine_corrupt(path, e)
            return []
    items = data.get('analyses') if isinstance(data, dict) else None
    return [x for x in items if isinstance(x, dict)] if isinstance(items, list) else []


def _store_save(path: str, lock, items: list[dict]) -> bool:
    with lock:
        try:
            _app._atomic_write_json(path, {'analyses': items[:SETUP_ANALYSES_KEEP]}, indent=2)
            return True
        except Exception as e:
            _app.log.error("%s konnte nicht gespeichert werden: %s", path, e)
            return False


def _setup_analyses_load() -> list[dict]:
    return _store_load(_app.SETUP_ANALYSES_PATH, _setup_analyses_lock)


def _setup_analyses_save(items: list[dict]) -> bool:
    return _store_save(_app.SETUP_ANALYSES_PATH, _setup_analyses_lock, items)


def _setup_section_filled(site: dict, key: str) -> bool:
    sec = site.get('sections', {})
    if key == 'projects':
        return bool(_app.projects_public(site))
    if key == 'blog':
        return bool(_app.sorted_posts(site, public_only=True))
    if key == 'photos':
        return bool(site.get('albums'))
    if key == 'library':
        return bool(_app._lib_public_entries(site))
    if key == 'travel':
        return bool(site.get('design', {}).get('travel_enabled'))
    return bool(sec.get(key))


def _setup_snapshot(site: dict) -> str:
    """Seite als Text für die KI-Analyse. Nur Seiteninhalte, die ohnehin öffentlich sind."""
    d, prof, sec = site['design'], site['profile'], site['sections']
    ab = sec.get('about') or {}
    hidden = set(site.get('hidden_sections') or [])
    vis = [k for k in _app.merge_section_order(site.get('section_order')) if k not in hidden]
    lines = [
        f"Art der Seite: {_app._AI_ENTITY_DE.get(d.get('entity_type'), _app._AI_ENTITY_DE['person'])}",
        f"Name: {d.get('site_title') or prof.get('name') or '(leer)'}",
        f"Kopfbereich – Zeile: {prof.get('tagline_de') or '(leer)'}",
        f"Kopfbereich – Kurztext: {prof.get('bio_de') or '(leer)'}",
        f"Knopf im Kopfbereich: {'ja' if prof.get('cta') else 'nein'}; Profilbild/Logo: "
        f"{'ja' if prof.get('avatar') else 'nein'}; Kontaktformular: "
        f"{'ja' if d.get('contact_enabled') else 'nein'}; E-Mail: {'ja' if prof.get('email') else 'nein'}",
        f"Über uns – Einleitung: {ab.get('lead_de') or '(leer)'}",
        f"Über uns – Text: {_app._cut_sentences(ab.get('text_de') or '', 1500) or '(leer)'}",
        "Über uns – Stärken: " + (', '.join(h.get('title_de', '') for h in ab.get('highlights') or []) or '(keine)'),
        f"Über uns – Zielgruppen: {ab.get('audience_de') or '(keine)'}",
        "Angebote:",
    ]
    for x in (sec.get('services') or [])[:20]:
        lines.append(f"- {x.get('title_de')}" + (f": {_app._cut_sentences(x.get('desc_de') or '', 200)}"
                                                 if x.get('desc_de') else ' (ohne Beschreibung)'))
    if not sec.get('services'):
        lines.append('(keine)')
    # Nur Überschriften, keine Freitexte: darin könnten Namen stehen.
    public = set(vis) - set(site.get('members_sections') or [])
    if 'timeline' in public and sec.get('timeline'):
        lines.append('Werdegang: ' + '; '.join(
            f"{x.get('year') or ''} {x.get('title_de') or x.get('title_en') or ''}".strip()
            for x in sec['timeline'][:20]))
    if 'skills' in public and sec.get('skills'):
        lines.append('Fähigkeiten: ' + ', '.join(sec['skills'][:30]))
    projects = _app.projects_public(site) if 'projects' in public else []
    if projects:
        lines.append('Projekte: ' + ', '.join(
            (p.get('title') or '') + (' (mit Link)' if p.get('repo_url') or p.get('url') else '')
            for p in projects[:30]))
    lines.append('Abschnitte, die Besucher sehen: ' + (', '.join(
        k for k in vis if _setup_section_filled(site, k)) or '(keine)'))
    lines.append('Eingeschaltet, aber noch ohne Inhalt (für Besucher unsichtbar, erscheinen erst mit Inhalt): '
                 + (', '.join(k for k in vis if not _setup_section_filled(site, k)) or '(keine)'))
    lines.append('Ausgeblendete Abschnitte: ' + (', '.join(sorted(hidden)) or '(keine)'))
    return '\n'.join(lines)


def api_setup_analyze():
    """KI schaut die Seite an wie ein Berater: was fehlt, was passt nicht, was ist austauschbar."""
    err = _app._api_auth()
    if err:
        return err
    if not _app.ai_text_enabled():
        return jsonify({'error': 'no_api_key'}), 400
    a = _setup_answers(request.get_json(silent=True))
    if not _app._ai_rate_take(_app._ai_text_times, _app._ai_text_limit()):
        return jsonify({'error': 'rate_limited'}), 429
    model = _app._ai_setup_model()
    site = _setup_build(_app.load_site(), a)
    private = (site['design'].get('entity_type') or 'person') == 'person' and not site['sections'].get('services')
    sys = (
        "Du bist ein erfahrener Berater für kleine Websites (Selbstständige, Vereine, "
        "kleine Betriebe). Du bekommst den Inhalt einer Website und die Angaben des "
        "Betreibers über sich. Gib 1 bis 8 konkrete, priorisierte Empfehlungen, was an "
        "der Seite geändert werden sollte. Nenne nur, was Besuchern wirklich hilft; wenige sind "
        "besser als gesuchte. Was schon in einem anderen Abschnitt steht (z. B. Erfahrung im "
        "Werdegang), gilt als vorhanden. Achte besonders auf: Angaben des Betreibers, "
        "die auf der Seite fehlen (z. B. Erfahrung, Qualifikation, Alleinstellungsmerkmale); "
        "ob Zielgruppe und Angebot zum Umfang passen (z. B. nebenberuflich, kleines Team); "
        "allgemeine, austauschbare Formulierungen; doppelte Aussagen; fehlende Abschnitte, "
        "die Vertrauen schaffen (Kennzahlen, Einsatzgebiet/Standort, Ablauf, Häufige Fragen, "
        "Referenzen). Abschnitte ohne Inhalt sieht kein Besucher — empfiehl nicht, sie "
        "auszublenden, höchstens sie zu füllen, wenn sie zum Ziel passen. Formalien wie fehlendes Profilbild oder "
        "fehlender Knopf prüft eine andere Stelle — nenne sie nicht. Felder: 'summary' = "
        "ein bis zwei Sätze Gesamteindruck; je Empfehlung 'priority' = hoch, mittel oder "
        "niedrig, 'title' = kurze Überschrift, 'text' = ein bis drei Sätze, konkret, gern mit "
        "Beispielformulierung, 'where' = betroffener Bereich der Seite in zwei bis drei "
        "Wörtern, 'fix' = 'about', 'services' oder 'hero', wenn sich die Empfehlung allein "
        "durch Neuschreiben dieses Textes umsetzen lässt (about = Über uns, services = "
        "Beschreibungen der Angebote, hero = Zeile und Kurztext im Kopfbereich), sonst leer. "
        "Regeln: Keine erfundenen Fakten über den Betreiber, nur was in seinen "
        "Angaben oder auf der Seite steht. Kein Markdown. Sortiere nach Priorität. "
        + ("Antworte auf Deutsch." if a['lang'] == 'de' else "Answer in English.")
    )
    if private:
        sys += (" Das ist eine private Seite ohne Angebote: Empfiehl keine Zielgruppen, Kennzahlen, "
                "Referenzen, Angebote oder Werbesprache.")
    extra = _app._ai_instructions()
    if extra:
        sys += "\n\nZusätzliche Vorgaben für diese Website:\n" + extra
    prompt = '\n\n'.join(filter(None, [
        "Angaben des Betreibers über sich: " + (a['me'] or '(keine)'),
        ("Ziele der Website: " + ', '.join(_SETUP_GOALS_DE[g] for g in a['goals'])) if a['goals'] else '',
        "Inhalt der Website:\n" + _setup_snapshot(site),
    ]))
    item = _app._json_obj({'priority': _app._STR, 'title': _app._STR, 'text': _app._STR, 'where': _app._STR, 'fix': _app._STR})
    schema = _app._json_obj({'summary': _app._STR, 'items': {'type': 'array', 'items': item}})
    # _ai_call liest den zu schützenden Namen über load_site(); hier steht er evtl. nur im Entwurf.
    _app._site_override.site = site
    try:
        data, code, detail = _app._ai_call(model=model, system=sys, prompt=prompt, schema=schema,
                                           log_ctx='KI-Seitenanalyse')
    finally:
        _app._site_override.site = None
    if code:
        return jsonify({'error': _app._AI_ERRORS.get(code, 'ai_failed'), 'detail': detail,
                        'model': model}), 502
    items = []
    for it in (data.get('items') if isinstance(data.get('items'), list) else [])[:10]:
        if not isinstance(it, dict) or not _app._clean_str(it.get('title'), 120):
            continue
        prio = _app._clean_str(it.get('priority'), 20).lower()
        prio = {'high': 'hoch', 'medium': 'mittel', 'low': 'niedrig'}.get(prio, prio)
        items.append({'priority': prio if prio in _SETUP_PRIO else 'mittel',
                      'title': _app._clean_str(it.get('title'), 120),
                      'text': _app._clean_str(it.get('text'), 800),
                      'where': _app._clean_str(it.get('where'), 60),
                      'fix': it.get('fix') if it.get('fix') in SETUP_FIX_BLOCKS else ''})
    if not items:
        return jsonify({'error': 'ai_failed', 'model': model}), 502
    items.sort(key=lambda x: _SETUP_PRIO.index(x['priority']))
    entry = {'id': uuid.uuid4().hex[:12], 'at': datetime.now().strftime('%Y-%m-%d %H:%M'), 'model': model,
             'summary': _app._clean_str(data.get('summary'), 600), 'items': items, 'me': a['me']}
    _setup_analyses_save([entry] + _setup_analyses_load())     # automatisch, damit sie später noch da ist
    _app.log.info("Seiten-Assistent: KI-Analyse (%s, %d Empfehlungen)", model, len(items))
    return jsonify({'ok': True, **entry})


def api_setup_analyses():
    err = _app._api_auth()
    if err:
        return err
    return jsonify({'analyses': _setup_analyses_load()})


def api_setup_analysis_delete(aid: str):
    err = _app._api_auth()
    if err:
        return err
    items = _setup_analyses_load()
    rest = [x for x in items if x.get('id') != aid]
    if len(rest) == len(items):
        return jsonify({'error': 'not found'}), 404
    _setup_analyses_save(rest)
    return jsonify({'ok': True})


def api_setup_apply():
    err = _app._api_auth()
    if err:
        return err
    a = _setup_answers(request.get_json(silent=True))
    request.environ['mypage.ai_change'] = True     # save_site legt vorher immer einen eigenen Stand an
    _app.save_site(_setup_build(_app.load_site(), a))
    _app.log_audit('setup_wizard', a['audience'])
    return jsonify({'ok': True})


# ── Marktanalyse ──
# Die KI sucht im Netz nach Anbietern mit ähnlichen Leistungen im Umkreis und
# vergleicht. Nur mit Websuche: ohne sie erfände das Modell Namen und Preise,
# darum gibt es keinen Rückfall ohne Suche. An die KI gehen nur Ort, Umkreis,
# Art der Seite und die Angebote (Titel, Kurzbeschreibung) — keine Adresse.
MARKET_RADIUS = (5, 100)
_market_lock = threading.Lock()
_URL_RE = re.compile(r'^https?://[^\s"<>]{3,}$')


def _market_url(v) -> str:
    u = _app._clean_str(v, 500)
    return u if _URL_RE.match(u) else ''


def _str_list(v, n: int, ln: int) -> list[str]:
    return [x for x in (_app._clean_str(i, ln) for i in (v if isinstance(v, list) else [])[:n]) if x]


def _market_clean(data: dict) -> dict:
    comps = []
    for c in (data.get('competitors') if isinstance(data.get('competitors'), list) else [])[:15]:
        if not isinstance(c, dict) or not _app._clean_str(c.get('name'), 120):
            continue
        comps.append({'name': _app._clean_str(c.get('name'), 120), 'url': _market_url(c.get('url')),
                      'place': _app._clean_str(c.get('place'), 80), 'services': _str_list(c.get('services'), 12, 80),
                      'prices': _app._clean_str(c.get('prices'), 300), 'note': _app._clean_str(c.get('note'), 300)})
    cmp = []
    for c in (data.get('compare') if isinstance(data.get('compare'), list) else [])[:20]:
        if isinstance(c, dict) and _app._clean_str(c.get('service'), 120):
            cmp.append({k: _app._clean_str(c.get(k), 300) for k in ('service', 'offered_by', 'price_range', 'note')})
    items = []
    for it in (data.get('items') if isinstance(data.get('items'), list) else [])[:10]:
        if not isinstance(it, dict) or not _app._clean_str(it.get('title'), 120):
            continue
        prio = _app._clean_str(it.get('priority'), 20).lower()
        prio = {'high': 'hoch', 'medium': 'mittel', 'low': 'niedrig'}.get(prio, prio)
        items.append({'priority': prio if prio in _SETUP_PRIO else 'mittel',
                      'title': _app._clean_str(it.get('title'), 120), 'text': _app._clean_str(it.get('text'), 800)})
    items.sort(key=lambda x: _SETUP_PRIO.index(x['priority']))
    seen, sources = set(), []
    for s in data.get('_sources') or []:
        u = _market_url(s.get('url')) if isinstance(s, dict) else ''
        if u and u not in seen:
            seen.add(u)
            sources.append({'url': u, 'title': _app._clean_str(s.get('title'), 200)})
    return {'summary': _app._clean_str(data.get('summary'), 800), 'competitors': comps, 'compare': cmp,
            'gaps': _str_list(data.get('gaps'), 10, 300), 'usps': _str_list(data.get('usps'), 10, 300),
            'items': items, 'sources': sources[:30]}


def api_market_analyze():
    err = _app._api_auth()
    if err:
        return err
    if not _app.ai_text_enabled():
        return jsonify({'error': 'no_api_key'}), 400
    raw = request.get_json(silent=True) or {}
    place = _app._clean_str(raw.get('place'), 80)
    try:
        radius = max(MARKET_RADIUS[0], min(MARKET_RADIUS[1], int(raw.get('radius', 25))))
    except (TypeError, ValueError):
        radius = 25
    site = _app.load_site()
    services = [x for x in (site['sections'].get('services') or []) if x.get('title_de')][:20]
    if not place or not services:
        return jsonify({'error': 'invalid'}), 400
    if not _app._ai_rate_take(_app._ai_text_times, _app._ai_text_limit()):
        return jsonify({'error': 'rate_limited'}), 429
    model = _app._ai_market_model()
    lang = 'en' if raw.get('lang') == 'en' else 'de'
    who = _app._AI_ENTITY_DE.get(site['design'].get('entity_type'), _app._AI_ENTITY_DE['person'])
    offers = '\n'.join('- ' + _app._clean_str(x.get('title_de'), 120)
                       + (': ' + _app._cut_sentences(_app._clean_str(x.get('desc_de'), 600), 200) if x.get('desc_de') else '')
                       for x in services)
    sys = (
        "Du bist Marktforscher für kleine Anbieter. Suche im Netz nach Anbietern, die im angegebenen "
        "Umkreis ähnliche Leistungen anbieten, und vergleiche sie mit den Angeboten des Auftraggebers. "
        "Felder: 'competitors' = bis zu 10 tatsächlich gefundene Anbieter mit 'name', 'url' (Website oder "
        "Fundstelle), 'place' (Ort), 'services' (ihre Leistungen, knapp), 'prices' (nur veröffentlichte "
        "Preise, wörtlich bzw. sinngemäß, sonst leer), 'note' (was sie auszeichnet); 'compare' = je Angebot "
        "des Auftraggebers 'service', 'offered_by' (wie viele bzw. welche der gefundenen Anbieter das auch "
        "anbieten), 'price_range' (gefundener Preisrahmen, sonst leer), 'note'; 'gaps' = Leistungen, die "
        "andere anbieten und der Auftraggeber nicht; 'usps' = was der Auftraggeber anbietet und kaum ein "
        "anderer; 'items' = 3 bis 6 Empfehlungen mit 'priority' (hoch, mittel, niedrig), 'title', 'text'; "
        "'summary' = zwei, drei Sätze zur Marktlage. Regeln: Nur Anbieter und Preise, die du in der Suche "
        "wirklich gefunden hast — nichts erfinden, nichts schätzen. Findest du wenig, sag das in 'summary'. "
        "Kein Markdown. " + ("Antworte auf Deutsch." if lang == 'de' else "Answer in English.")
    )
    prompt = '\n\n'.join([
        f"Auftraggeber: {who}.",
        f"Gebiet: {place} und Umkreis von {radius} km.",
        "Angebote des Auftraggebers:\n" + offers,
    ])
    arr = {'type': 'array', 'items': _app._STR}
    comp = _app._json_obj({'name': _app._STR, 'url': _app._STR, 'place': _app._STR, 'services': arr,
                           'prices': _app._STR, 'note': _app._STR})
    cmp = _app._json_obj({'service': _app._STR, 'offered_by': _app._STR, 'price_range': _app._STR, 'note': _app._STR})
    item = _app._json_obj({'priority': _app._STR, 'title': _app._STR, 'text': _app._STR})
    schema = _app._json_obj({'summary': _app._STR, 'competitors': {'type': 'array', 'items': comp},
                             'compare': {'type': 'array', 'items': cmp}, 'gaps': arr, 'usps': arr,
                             'items': {'type': 'array', 'items': item}})
    data, code, detail = _app._ai_call(model=model, system=sys, prompt=prompt, schema=schema,
                                       log_ctx='KI-Marktanalyse', search=True)
    if code:
        return jsonify({'error': _app._AI_ERRORS.get(code, 'ai_failed'), 'detail': detail, 'model': model}), 502
    res = _market_clean(data)
    if not (res['summary'] or res['competitors'] or res['items']):
        return jsonify({'error': 'ai_failed', 'model': model}), 502
    entry = {'id': uuid.uuid4().hex[:12], 'at': datetime.now().strftime('%Y-%m-%d %H:%M'), 'model': model,
             'place': place, 'radius': radius, **res}
    _store_save(_app.MARKET_ANALYSES_PATH, _market_lock,
                [entry] + _store_load(_app.MARKET_ANALYSES_PATH, _market_lock))
    _app.log.info("Marktanalyse (%s, %d Anbieter, %d Quellen)", model, len(res['competitors']), len(res['sources']))
    return jsonify({'ok': True, **entry})


def api_market_analyses():
    err = _app._api_auth()
    if err:
        return err
    return jsonify({'analyses': _store_load(_app.MARKET_ANALYSES_PATH, _market_lock)})


def api_market_analysis_delete(aid: str):
    err = _app._api_auth()
    if err:
        return err
    items = _store_load(_app.MARKET_ANALYSES_PATH, _market_lock)
    rest = [x for x in items if x.get('id') != aid]
    if len(rest) == len(items):
        return jsonify({'error': 'not found'}), 404
    _store_save(_app.MARKET_ANALYSES_PATH, _market_lock, rest)
    return jsonify({'ok': True})


_ROUTES = (
    ('/api/market/analyze', api_market_analyze, ['POST']),
    ('/api/market/analyses', api_market_analyses, ['GET']),
    ('/api/market/analyses/<aid>', api_market_analysis_delete, ['DELETE']),
    ('/api/setup/answers', api_setup_answers, ['GET']),
    ('/api/setup/preview', api_setup_preview, ['POST']),
    ('/api/setup/ai', api_setup_ai, ['POST']),
    ('/api/setup/analyze', api_setup_analyze, ['POST']),
    ('/api/setup/analyses', api_setup_analyses, ['GET']),
    ('/api/setup/analyses/<aid>', api_setup_analysis_delete, ['DELETE']),
    ('/api/setup/apply', api_setup_apply, ['POST']),
)


def init(app_module) -> None:
    """Vom Ende des Assistenten-Abschnitts in app.py aufgerufen: Helfer bekannt machen, Routen anmelden."""
    global _app
    _app = app_module
    for path, fn, methods in _ROUTES:
        _app.admin_app.add_url_rule(path, view_func=fn, methods=methods)
