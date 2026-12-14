"""MCP-Schnittstelle: Werkzeuge, mit denen ein KI-Client (OpenCode & Co.) Inhalte pflegt.

Hier stehen nur Protokoll und Werkzeugliste. Geschrieben wird ausschließlich über
die vorhandene Admin-API (`api`-Rückruf aus app.py), damit Prüfung, Slugs,
PDF-Erzeugung und Revisionen dieselben sind wie beim Speichern im Admin-Panel.

Datenschutz: Was an das KI-Modell geht, steht als Erlaubnisliste in KINDS, PARTS
und den Rückgaben der einzelnen Werkzeuge. Bewusst NICHT erreichbar: Mitglieder,
Nachrichten, Kommentare, Abonnenten, Formular-Eingänge, Besucherdaten, Rechtstexte, Einstellungen mit Zugangsdaten, dazu Name und E-Mail im Profil sowie
die Abschnitte Team, Kundenstimmen und Standort. Der Reiseblog ist auf Wunsch des
Betreibers dabei; im Admin gehen dieselben Angaben schon an die KI für den Bericht.
"""
import json
import secrets
import threading
import time
from datetime import date, timedelta

import travelblog as tb

# 2025-03-26 fehlt absichtlich: Diese Fassung verlangt Sammelanfragen (Batch).
# Clients mit 2026-07-28 fallen laut Spezifikation auf `initialize` zurück, wenn
# die Antwort auf ihren ersten Versuch ein 400 ohne Rumpf ist.
PROTOCOLS = ('2025-11-25', '2025-06-18')

_TYPES = {'str': str, 'bool': bool, 'list': list, 'dict': dict, 'int': int}


def _fields(strings: str = '', bools: str = '', lists: str = '', dicts: str = '', ints: str = '') -> dict:
    return {**dict.fromkeys(strings.split(), 'str'), **dict.fromkeys(bools.split(), 'bool'),
            **dict.fromkeys(lists.split(), 'list'), **dict.fromkeys(dicts.split(), 'dict'),
            **dict.fromkeys(ints.split(), 'int')}


def _normalize_trip(raw: dict) -> dict:
    """Reise samt Rückblick, den die Admin-API getrennt speichert."""
    return {**tb.normalize_trip(raw), 'recap': tb.normalize_recap(raw.get('recap')),
            'recap_published': bool(raw.get('recap_published'))}


# Je Inhaltsart: API-Adresse, Ablage in site.json (Reiseblog: travel.json), öffentliche Adresse, erlaubte
# Felder und die Vorgaben für Neues (sichtbar wird nur, was ausdrücklich so gewollt ist).
KINDS = {
    'post': {'api': 'api/posts', 'path': ('posts',), 'url': '/blog/{id}',
             'fields': _fields('date title_de title_en text_de text_en meta_de meta_en image video',
                               'published members_only', 'tags gallery'),
             'new': {'published': False}},
    'page': {'api': 'api/pages', 'path': ('pages',), 'url': '/seite/{slug}',
             'fields': _fields('slug title_de title_en body_de body_en meta_de meta_en',
                               'visible nav members_only toc'),
             'new': {'visible': False}},
    'project': {'api': 'api/projects', 'path': ('projects',), 'url': '/p/{id}',
                'fields': _fields('title desc_de desc_en long_de long_en image url repo_url video',
                                  'published', 'tags gallery'),
                'new': {'published': False}},
    'library_entry': {'api': 'api/library/entries', 'path': ('library', 'entries'),
                      'url': '/bibliothek/{slug}',
                      'fields': _fields('slug title_de title_en summary_de summary_en body_de body_en '
                                        'meta_de meta_en image cat pdf_mode pdf',
                                        'visible members_only toc', 'tags'),
                      'new': {'visible': False}},
    'library_category': {'api': 'api/library/categories', 'path': ('library', 'categories'),
                         'url': '', 'fields': _fields('name_de name_en icon'), 'new': {}},
    'album': {'api': 'api/albums', 'path': ('albums',), 'url': '',
              'fields': _fields('title_de title_en desc_de desc_en', 'members_only', 'images'),
              'new': {}},
    'form': {'api': 'api/forms', 'path': ('forms',), 'url': '/formular/{slug}',
             'fields': _fields('slug title_de title_en intro_de intro_en success_de success_en',
                               'enabled nav notify', 'fields'),
             'new': {'enabled': False}},
    'trip': {'api': 'api/travel/trips', 'url': '/reiseblog/{slug}',
             'fields': _fields('slug name destination hotel travel_start travel_end',
                               'members_only recap_published', dicts='settings recap'),
             'new': {}, 'normalize': _normalize_trip},
    'travel_day': {'api': 'api/travel/trips/{trip}/days', 'url': '/reiseblog/{trip_slug}/{slug}',
                   'fields': _fields('trip date location hotel additional_notes important exclude',
                                     'published',
                                     'experiences meals special_moments expenses photos',
                                     'weather personal article', 'day_number'),
                   'new': {'published': False}, 'normalize': tb.normalize_day},
}

# Das Interview zum Reisetag: dieselben Schritte und Felder wie der Dialog im Admin.
_MONEY = {'currency': tb.CURRENCIES}
_RATING = 'integer 1-5'
TRAVEL_STEPS = [
    {'step': 'Tag & Ort', 'fields': {
        'day_number': 'Reisetag (required)', 'date': 'Datum, YYYY-MM-DD (required)',
        'location': 'Ort / Standort', 'hotel': 'Übernachtung heute'}},
    {'step': 'Wetter', 'fields': {'weather': {
        'mention': 'Wetter war erwähnenswert (bool); false keeps it out of the report',
        'condition': tb.WEATHER_CONDITIONS, 'temperature': 'whole °C', 'wind': tb.WIND_STRENGTHS,
        'comment': 'Persönlicher Eindruck'}}},
    {'step': 'Erlebnisse', 'fields': {'experiences': [{
        'type': tb.EXPERIENCE_TYPES, 'title': 'Titel / Ort', 'start_time': 'HH:MM', 'end_time': 'HH:MM',
        'description': 'Was passierte?', 'rating': _RATING, 'positive': 'Was war schön?',
        'negative': 'Was war nicht so gut?', 'highlight': 'Highlight',
        'recommendation': tb.RECOMMENDATIONS, 'entry_fee': 'Eintritt, number, 0 = free', **_MONEY,
        'transport': tb.TRANSPORTS, 'travel_time': 'Fahrzeit, whole minutes', 'distance': 'km',
        'opening_hours': 'Öffnungszeiten', 'practical_info': 'Sonstige Infos'}]}},
    {'step': 'Essen', 'fields': {'meals': [{
        'meal_type': tb.MEAL_TYPES, 'restaurant': 'Restaurant / Lokal', 'location': 'Ort',
        'food': 'Was gegessen?', 'drinks': 'Was getrunken?', 'price': 'number', **_MONEY,
        'rating': _RATING, 'taste': 'Geschmack', 'comment': 'Besonderheit'}]}},
    {'step': 'Eindrücke', 'fields': {'personal': {
        'day_highlight': 'Highlight des Tages', 'day_positive': 'Was hat besonders gefallen?',
        'day_negative': 'Was hat nicht gefallen?', 'funny_moment': 'Etwas Lustiges oder Kurioses?',
        'unexpected': 'Etwas Unerwartetes?', 'day_summary': 'Der Tag in einem Satz',
        'overall_rating': _RATING}}},
    {'step': 'Momente & Ausgaben', 'fields': {
        'special_moments': [{'category': tb.MOMENT_CATEGORIES, 'time': 'HH:MM', 'title': 'Titel',
                             'description': 'Was passierte?'}],
        'expenses': [{'category': tb.EXPENSE_CATEGORIES, 'description': 'Wofür?', 'amount': 'number',
                      **_MONEY}]}},
    {'step': 'Fotos & Notizen', 'fields': {
        'photos': [{'url': '/uploads/... from create_upload_link', 'photo_note': 'Was ist darauf zu sehen?',
                    'caption_de': 'own caption, optional', 'caption_en': 'own caption, optional'}],
        'additional_notes': 'Gibt es noch etwas zu erzählen?',
        'important': 'Was soll besonders hervorgehoben werden?',
        'exclude': 'Was soll nicht erwähnt werden?'}},
    {'step': 'Bericht', 'fields': {
        'article': {'de': {'title': '', 'teaser': '', 'body': 'Markdown'}, 'en': 'same shape',
                    'tags': ['3-5'], 'captions': [{'de': '', 'en': ''}]},
        'published': 'bool'}},
]
TRIP_FIELDS = {
    'name': 'Name der Reise (required)', 'destination': 'Reiseziel', 'hotel': 'Unterkunft',
    'travel_start': 'YYYY-MM-DD', 'travel_end': 'YYYY-MM-DD', 'members_only': 'bool',
    'settings': {'writing_style': tb.WRITING_STYLES, 'perspective': tb.PERSPECTIVES,
                 'length': {k: f'{n} words' for k, n in tb.LENGTHS.items()}, 'humor': 'bool',
                 'include_prices': 'bool', 'include_practical_info': 'bool', 'include_ratings': 'bool',
                 'langs': ['de', 'en']}}
TRAVEL_HOW = (
    'Interview the user about the day, in their language. Ask one step per message, in this order, '
    'with a question tool if you have one, and wait for the answer. Turn the fields into two to four '
    'natural questions; never list field names. Only day_number and date are required: accept "skip" '
    'and leave out what is unknown. Ask for further experiences and meals until there are none. Offer '
    'the listed choices and store them exactly as written, in German. Take several answers from one '
    'message if the user simply tells the story. If weather_available is true, offer travel_weather '
    'for the weather step. Do not ask for full names, booking numbers or private '
    'addresses. After the notes, write the report following "report_rules" and the settings of the trip '
    '(language versions, style, length; no prices, practical info or ratings if switched off; no weather '
    'unless mention is true), show it and change it until the user is happy. Then save everything once '
    'with save_content, kind travel_day. Publish only if the user says so.')

# Bereiche ohne eigene Kennung. `top`: Schlüssel, die in site.json ganz oben liegen.
PARTS = {
    'profile': {'api': 'api/profile', 'keys': 'tagline_de tagline_en bio_de bio_en avatar cta'.split()},
    'design': {'api': 'api/design', 'keys': (
        'accent mode layout hero_layout avatar_shape hero_image font heading_font reveal_effect '
        'reveal_stagger custom_css site_title footer_text favicon meta_title_de meta_title_en meta_description_de meta_description_en '
        'banner_enabled banner_dismissible banner_text_de banner_text_en banner_link_url '
        'banner_link_label_de banner_link_label_en show_nav show_counter share_enabled '
        'search_enabled blog_enabled library_enabled projects_enabled forms_enabled '
        'booking_url booking_label support_url support_label default_lang allow_indexing '
        'maintenance maintenance_until maintenance_text_de maintenance_text_en travel_enabled contact_enabled '
        'contact_collapsed comments_enabled feed_lang feed_projects feed_library indexnow '
        'entity_type icon_accent accent_auto mini_games easter_eggs egg_message egg_tagline').split()},
    'sections': {'api': 'api/sections', 'keys': (
        'about skills timeline section_titles news links faq services events facts partners '
        'videos downloads tips countdown freetext poll').split(),
        'top': ('section_order hidden_sections members_sections services_layout services_nav_menu '
                'projects_nav_menu photos_nav_menu blog_nav_menu travel_nav_menu tips_rotation tips_random album_protect album_seconds watermark_text').split()},
    'library': {'api': 'api/library/settings',
                'keys': 'label_de label_en intro_de intro_en nav nav_menu layout'.split()},
    'redirects': {'api': 'api/redirects', 'keys': [], 'top': ['redirects']},
}

# Adresse zum Sortieren. Beiträge ordnet das Datum, Reisetage die Tagesnummer.
REORDER = {'page': 'api/pages/reorder', 'project': 'api/projects/reorder', 'album': 'api/albums/reorder',
           'form': 'api/forms/reorder', 'library_entry': 'api/library/entries/reorder',
           'library_category': 'api/library/categories/reorder'}
REPORTS = ('health', 'seo', 'broken_links', 'versions', 'backups')

INSTRUCTIONS = (
    'Tools for editing a MyPage website (German/English homepage builder). Text fields ending in '
    '_de/_en hold the German and English version; German is the primary language unless the site '
    'says otherwise. Long texts are Markdown. New content is created as a hidden draft: publish '
    'only when the user asks for it (published/visible = true). Read an item before changing it. '
    'Images and PDFs: call create_upload_link, send the file to that URL, then use the returned '
    'value. Changes can be undone in the admin panel under System, earlier versions, except '
    'deleted files. To write a travel day call travel_interview first. '
    'The owner may require approval: then a change returns "pending": true and takes effect only '
    'after they confirm it in the admin panel. Say so, do not repeat the change, and to correct it '
    'use withdraw_change first.')


def site_label(site: dict) -> str:
    design = site.get('design') or {}
    return design.get('public_url', '').split('://')[-1] or design.get('site_title', '')


class ToolError(Exception):
    """Fehler, den das Modell lesen und selbst beheben kann."""


def _schema(props: dict, required: tuple = ()) -> dict:
    return {'type': 'object', 'properties': props, 'required': list(required),
            'additionalProperties': False}


_KIND = {'type': 'string', 'enum': list(KINDS)}
_PART = {'type': 'string', 'enum': list(PARTS)}
_ID = {'type': 'string', 'description': 'id from list_content'}
_STR = {'type': 'string'}


def _field_help() -> str:
    out = []
    for kind, k in KINDS.items():
        out.append(f'- {kind}: ' + ', '.join(
            n if t == 'str' else f'{n} ({t})' for n, t in k['fields'].items()))
    return '\n'.join(out)


TOOLS = [
    {'name': 'site_overview',
     'description': 'Public address, languages, enabled modules and number of items per kind. '
                    'Good first call.',
     'inputSchema': _schema({}), 'annotations': {'readOnlyHint': True}},
    {'name': 'list_content',
     'description': 'List all items of one kind (id, title, status, address), drafts included.',
     'inputSchema': _schema({'kind': _KIND}, ('kind',)), 'annotations': {'readOnlyHint': True}},
    {'name': 'get_content', 'description': 'Read one item with all its fields.',
     'inputSchema': _schema({'kind': _KIND, 'id': _ID}, ('kind', 'id')),
     'annotations': {'readOnlyHint': True}},
    {'name': 'save_content',
     'description': (
         'Create an item (no id) or change one (with id). When changing, send only the fields to '
         'change; the others stay. Lists are replaced as a whole. New items are hidden drafts '
         'unless published/visible/enabled is true. Fields per kind (string unless noted):\n'
         + _field_help() + '\n'
         'Notes: date is YYYY-MM-DD, a future date schedules the post. meta_* is the search '
         'snippet (120-160 characters). image/gallery/images take /uploads/... values. '
         'library_entry: cat is the id of a library_category; pdf_mode is none, generated (PDF '
         'made from the text) or upload (set pdf to the name from create_upload_link). '
         'form fields: objects with type (text, textarea, email, tel, number, date, select, radio, '
         'checkbox), label_de, label_en, placeholder_de, placeholder_en, required, options. '
         'The result lists under "adjusted" every field the server stored differently, for '
         'example because it was too long. Objects (dict) are merged, so send only the parts to '
         'change. For trip and travel_day get the shape of the fields from travel_interview. The recap '
         'of a trip ({de: {title, teaser, body}, en, tags}) sums up the whole journey from its finished '
         'reports and is public only with recap_published.'),
     'inputSchema': _schema({'kind': _KIND, 'id': _ID,
                             'fields': {'type': 'object', 'additionalProperties': True}},
                            ('kind', 'fields'))},
    {'name': 'replace_text',
     'description': 'Replace one passage in a text field and leave the rest as it is. Prefer this to '
                    'save_content for corrections in long texts. old_text must occur exactly once in '
                    'the field: copy it literally and include enough of the surrounding text. An empty '
                    'new_text deletes the passage. field is a name from save_content, e.g. body_de; '
                    'inside an object use dots, e.g. article.de.body. While changes wait for approval, '
                    'old_text is compared with the text that is live now.',
     'inputSchema': _schema({'kind': _KIND, 'id': _ID, 'field': _STR, 'old_text': _STR, 'new_text': _STR},
                            ('kind', 'id', 'field', 'old_text', 'new_text'))},
    {'name': 'travel_interview',
     'description': 'Start here when the user wants to write the travel blog ("Reiseblog", '
                    '"Reisetag"). Without trip: the trips and the fields of a new one. With trip: the '
                    'questions to ask the user step by step, the next day number, the days so far and '
                    'the rules for the report.',
     'inputSchema': _schema({'trip': {'type': 'string', 'description': 'id of the trip'}}),
     'annotations': {'readOnlyHint': True}},
    {'name': 'travel_weather',
     'description': 'Weather of a travel day from Home Assistant, at most about ten days back.',
     'inputSchema': _schema({'trip': _STR, 'date': {'type': 'string', 'description': 'YYYY-MM-DD'}},
                            ('trip', 'date')),
     'annotations': {'readOnlyHint': True}},
    {'name': 'reorder_content',
     'description': 'Set the order in which items are shown. ids: all ids of the kind in the new '
                    'order. Posts are sorted by date instead.',
     'inputSchema': _schema({'kind': {'type': 'string', 'enum': list(REORDER)},
                             'ids': {'type': 'array', 'items': _STR}}, ('kind', 'ids'))},
    {'name': 'site_report',
     'description': 'health: state of the installation (backup, disk, mail, AI ...) and open tasks such '
                    'as missing image texts. seo: search snippet of every page; change it with '
                    'save_content meta_de/meta_en. broken_links: addresses that were not found; repair '
                    'with part redirects. versions: earlier versions of the site and what changed '
                    'afterwards. backups: automatic backups.',
     'inputSchema': _schema({'report': {'type': 'string', 'enum': list(REPORTS)}}, ('report',)),
     'annotations': {'readOnlyHint': True}},
    {'name': 'restore_version',
     'description': 'Bring back an earlier version (name from site_report versions). Replaces ALL site '
                    'content and settings with that state, so every later change is gone, also those '
                    'made by the owner. A version named travel-... replaces only the travel blog, site-... '
                    'everything except the travel blog. Files and members are not affected. Only when '
                    'the user asks for it.',
     'inputSchema': _schema({'version': _STR}, ('version',)),
     'annotations': {'destructiveHint': True}},
    {'name': 'create_backup',
     'description': 'Create the backup of today, replacing an earlier one of today. Useful before '
                    'large changes; only when the user agrees.',
     'inputSchema': _schema({})},
    {'name': 'delete_content', 'description': 'Delete one item. Only when the user asked for it.',
     'inputSchema': _schema({'kind': _KIND, 'id': _ID}, ('kind', 'id')),
     'annotations': {'destructiveHint': True}},
    {'name': 'get_site_part',
     'description': 'Read site-wide content: profile (tagline, bio), design (colours, banner, '
                    'modules), sections (start page blocks such as about, services, faq, news, '
                    'events, poll, and their order), library (heading and layout) or redirects (old '
                    'address to new one). design also holds the switches of the modules and '
                    'maintenance (maintenance mode) with maintenance_text_de/_en and maintenance_until '
                    '(optional planned end, ISO time with offset such as 2027-01-01T00:00+01:00; empty = none).',
     'inputSchema': _schema({'part': _PART, 'keys': {
         'type': 'array', 'items': _STR, 'description': 'Only these keys; omit for all.'}}, ('part',)),
     'annotations': {'readOnlyHint': True}},
    {'name': 'update_site_part',
     'description': 'Change site-wide content or switches, e.g. part design, values {"maintenance": '
                    'true} closes the site for visitors. This is live at once. Send only the keys to change, '
                    'in the shape get_site_part returns. Lists and objects are replaced as a whole, '
                    'so read them first and send back every entry that should stay. "adjusted" in '
                    'the result lists values the server stored differently.',
     'inputSchema': _schema({'part': _PART,
                             'values': {'type': 'object', 'additionalProperties': True}},
                            ('part', 'values'))},
    {'name': 'create_upload_link',
     'description': 'Get a one-time address (valid 10 minutes) for sending one local file: image '
                    '(png, jpg, gif, webp) or PDF (max. 25 MB). Run the returned curl command with '
                    'the real path. The answer holds "url" for an image or "name" for a PDF.',
     'inputSchema': _schema({})},
    {'name': 'list_media',
     'description': 'List uploaded images or PDFs, newest first, and whether they are in use.',
     'inputSchema': _schema({'type': {'type': 'string', 'enum': ['image', 'pdf']}}, ('type',)),
     'annotations': {'readOnlyHint': True}},
    {'name': 'update_image',
     'description': 'Set alternative texts, tags or the folder of an uploaded image. alt_de and '
                    'alt_en are stored together: send both.',
     'inputSchema': _schema({'url': {'type': 'string', 'description': '/uploads/... value'},
                             'alt_de': _STR, 'alt_en': _STR, 'folder': _STR,
                             'tags': {'type': 'array', 'items': _STR}}, ('url',))},
    {'name': 'delete_media',
     'description': 'Delete an uploaded image or PDF. Files still in use are refused.',
     'inputSchema': _schema({'name': {'type': 'string', 'description': '/uploads/... value or PDF name'}},
                            ('name',)),
     'annotations': {'destructiveHint': True}},
    {'name': 'check_post_seo',
     'description': 'Check a saved post for search engines: title, snippet, length, headings, '
                    'image texts. Levels are good, warn, bad.',
     'inputSchema': _schema({'id': _ID}, ('id',)), 'annotations': {'readOnlyHint': True}},
    {'name': 'list_pending_changes',
     'description': 'Changes waiting for approval by the owner.',
     'inputSchema': _schema({}), 'annotations': {'readOnlyHint': True}},
    {'name': 'withdraw_change',
     'description': 'Take back a change that is still waiting for approval.',
     'inputSchema': _schema({'change_id': _STR}, ('change_id',))},
    {'name': 'visitor_stats',
     'description': 'Visitor numbers: totals, last 30 days, most visited pages. No data on '
                    'individual visitors.',
     'inputSchema': _schema({}), 'annotations': {'readOnlyHint': True}},
]
_TOOL_SCHEMA = {t['name']: t['inputSchema'] for t in TOOLS}
# Was auf Wunsch erst nach Freigabe im Admin-Panel geschieht. Das Hochladen gehört
# nicht dazu: Eine Datei, die nirgends eingebunden ist, ändert an der Website nichts.
CHANGES = ('save_content', 'replace_text', 'delete_content', 'update_site_part', 'update_image', 'delete_media',
           'reorder_content', 'restore_version')
PENDING_MAX = 100


def _diff(sent, stored, path: str = ''):
    """Die Stellen, an denen der Server einen Wert gekürzt, verworfen oder ersetzt hat."""
    if isinstance(sent, list) and isinstance(stored, list) and len(sent) == len(stored):
        for i, (a, b) in enumerate(zip(sent, stored)):
            yield from _diff(a, b, f'{path}[{i}]')
    elif isinstance(sent, dict) and isinstance(stored, dict):
        for k, v in sent.items():
            yield from _diff(v, stored.get(k), f'{path}.{k}' if path else str(k))
    elif (sent.strip() != (stored or '')) if isinstance(sent, str) else (sent != stored):
        yield path


def _differs(sent, stored) -> bool:
    return next(_diff(sent, stored), None) is not None


def _merge(old: dict, new: dict) -> dict:
    """Objekte zusammenführen: Wer nur den deutschen Bericht schickt, behält den englischen."""
    return {**old, **{k: _merge(old[k], v) if isinstance(v, dict) and isinstance(old.get(k), dict) else v
                      for k, v in new.items()}}


class Server:
    def __init__(self, *, load_site, load_travel, api, upload_link, review, load_pending, save_pending, audit,
                 origin):
        self._load_site, self._api, self._upload_link = load_site, api, upload_link
        self._load_travel = load_travel
        self._review, self._audit, self._origin = review, audit, origin
        self._load_pending, self._save_pending = load_pending, save_pending
        # Agenten rufen Werkzeuge gern gleichzeitig auf. Jede Änderung liest
        # site.json ganz ein und schreibt sie ganz zurück — ohne Sperre ginge die
        # langsamere von zweien verloren.
        self._lock = threading.Lock()

    # ── Protokoll ──

    def handle(self, msg: dict) -> dict | None:
        """Eine JSON-RPC-Nachricht beantworten; None bei Benachrichtigungen."""
        if 'id' not in msg:
            return None
        params = msg.get('params') if isinstance(msg.get('params'), dict) else {}
        method = msg.get('method')
        if method == 'initialize':
            wanted = params.get('protocolVersion')
            result = {'protocolVersion': wanted if wanted in PROTOCOLS else PROTOCOLS[0],
                      'capabilities': {'tools': {}},
                      'serverInfo': {'name': 'mypage', 'version': '1'},
                      'instructions': self._labelled(INSTRUCTIONS)}
        elif method == 'ping':
            result = {}
        elif method == 'tools/list':
            result = {'tools': [{**t, 'description': self._labelled(t['description'])} for t in TOOLS]}
        elif method == 'tools/call':
            name, args = params.get('name'), params.get('arguments') or {}
            if not isinstance(name, str) or name not in _TOOL_SCHEMA:
                return self._error(msg, -32602, 'Unknown tool')
            result = self.call(name, args)
        else:
            return self._error(msg, -32601, 'Method not found')
        return {'jsonrpc': '2.0', 'id': msg['id'], 'result': result}

    def _labelled(self, text: str) -> str:
        """Website voranstellen: Wer mehrere MyPage-Instanzen eingebunden hat (etwa über
        LiteLLM), bietet dem Modell dieselben Werkzeuge mehrfach an. Im Text jedes
        Werkzeugs, weil Vermittler die `instructions` des Servers oft weglassen."""
        name = site_label(self._load_site())
        return f'[Website: {name}] {text}' if name else text

    @staticmethod
    def _error(msg: dict, code: int, text: str) -> dict:
        return {'jsonrpc': '2.0', 'id': msg.get('id'), 'error': {'code': code, 'message': text}}

    def call(self, name: str, args) -> dict:
        try:
            self._check_args(_TOOL_SCHEMA[name], args)
            with self._lock:
                if name in CHANGES:
                    self._check_change(name, args)
                    data = self._enqueue(name, args) if self._review() else self._apply(name, args)
                else:
                    data = getattr(self, '_t_' + name)(**args)
            return {'content': [{'type': 'text', 'text': json.dumps(data, ensure_ascii=False)}]}
        except ToolError as e:
            return {'content': [{'type': 'text', 'text': e.args[0]}], 'isError': True}

    @staticmethod
    def _check_args(schema: dict, args) -> None:
        if not isinstance(args, dict):
            raise ToolError('arguments must be an object')
        props = schema['properties']
        for k in schema['required']:
            if k not in args:
                raise ToolError(f'missing argument: {k}')
        types = {'string': str, 'object': dict, 'array': list}
        for k, v in args.items():
            if k not in props:
                raise ToolError(f'unknown argument: {k}; allowed: {", ".join(props) or "none"}')
            if not isinstance(v, types[props[k]['type']]):
                raise ToolError(f'{k} must be of type {props[k]["type"]}')
            if 'enum' in props[k] and v not in props[k]['enum']:
                raise ToolError(f'{k} must be one of: {", ".join(props[k]["enum"])}')

    # ── Freigabe ──

    def _apply(self, name: str, args: dict) -> dict:
        data = getattr(self, '_t_' + name)(**args)
        what = ' '.join(str(args[k]) for k in ('kind', 'part', 'id', 'url', 'name', 'version') if k in args)
        self._audit(f'{name} {what}')
        return data

    def _enqueue(self, name: str, args: dict) -> dict:
        pending = self._load_pending()
        if len(pending) >= PENDING_MAX:
            raise ToolError('too many changes are waiting for approval')
        change = {'id': secrets.token_hex(6), 'ts': int(time.time()), 'tool': name, 'args': args,
                  'origin': self._origin()}
        if not self._save_pending(pending + [change]):
            raise ToolError('the change could not be stored')
        return {'pending': True, 'change_id': change['id'],
                'note': 'Waiting for approval in the admin panel under System, Access. Nothing has '
                        'changed yet; a new item gets its id on approval.'}

    def _take(self, change_id: str) -> tuple:
        pending = self._load_pending()
        change = next((c for c in pending if c['id'] == change_id), None)
        if change is None:
            raise ToolError('no pending change with this id')
        return change, [c for c in pending if c is not change]

    def approve(self, change_id: str) -> dict:
        """Eine wartende Änderung übernehmen. Scheitert sie, bleibt sie stehen."""
        with self._lock:
            change, rest = self._take(change_id)
            # Noch einmal prüfen: Der Eintrag kann inzwischen gelöscht sein.
            self._check_change(change['tool'], change['args'])
            data = self._apply(change['tool'], change['args'])
            self._save_pending(rest)
            return data

    def reject(self, change_id: str) -> None:
        with self._lock:
            if not self._save_pending(self._take(change_id)[1]):
                raise ToolError('the change could not be removed')

    def pending(self) -> list:
        """Wartende Änderungen mit „bisher“ und „neu“, gemessen am jetzigen Stand."""
        out = []
        for c in self._load_pending():
            args = c['args']
            old, new, item = {}, {}, {}
            if 'kind' in args and args.get('id'):
                item = next((e for e in self._items(args['kind']) if e.get('id') == args['id']), {})
            if c['tool'] == 'save_content':
                new = args['fields']
                old = {k: item.get(k) for k in new}
            elif c['tool'] == 'replace_text':
                old, new = self._passage(item, args)
            elif c['tool'] == 'update_site_part':
                new = args['values']
                old = self._part(args['part'])
            elif c['tool'] == 'update_image':
                new = {k: v for k, v in args.items() if k != 'url'}
            elif c['tool'] == 'reorder_content':
                items = self._items(args['kind'])
                names = {e.get('id'): next((e[k] for k in ('title_de', 'title_en', 'title', 'name_de',
                                           'name_en') if e.get(k)), e.get('id')) for e in items}
                new = {'order': [names.get(i, i) for i in args['ids']]}
                old = {'order': list(names.values())}
            title = next((str(v) for src in (item, new) for k in ('title_de', 'title_en', 'title',
                          'name_de', 'name_en', 'name') if (v := src.get(k))), '')
            if args.get('kind') == 'travel_day':
                day = {**item, **new}
                trip = next((t for t in self._items('trip') if t.get('id') == day.get('trip')), {})
                title = f'{trip.get("name", "")} · {day.get("day_number", "")}'
            out.append({'id': c['id'], 'ts': c['ts'], 'tool': c['tool'], 'origin': c.get('origin') or {},
                        'create': c['tool'] == 'save_content' and not args.get('id'),
                        'target': args.get('kind') or args.get('part') or args.get('url') or args.get('name')
                        or args.get('version'),
                        'title': title,
                        'changes': [{'field': k, 'old': old.get(k), 'new': v} for k, v in new.items()]})
        return out

    def _check_change(self, name: str, args: dict) -> None:
        """Alles, was sich vor dem Schreiben prüfen lässt — auch vor dem Vormerken,
        damit das Modell seine Fehler gleich sieht und nicht erst der Admin."""
        if name == 'save_content':
            kind, fields = args['kind'], args['fields']
            allowed = KINDS[kind]['fields']
            if not fields:
                raise ToolError('fields is empty')
            for k, v in fields.items():
                if k not in allowed:
                    raise ToolError(f'unknown field for {kind}: {k}; allowed: {", ".join(allowed)}')
                # Streng, weil die Admin-API großzügig ist: aus dem Text "false" würde dort True.
                if not isinstance(v, _TYPES[allowed[k]]):
                    raise ToolError(f'{k} must be of type {allowed[k]}')
            if args.get('id'):
                self._item(kind, args['id'])
            elif not any(str(v).strip() for k, v in fields.items() if k.startswith(('title', 'name'))):
                if kind != 'travel_day':
                    raise ToolError('a new item needs a title (or name)')
            if 'normalize' in KINDS[kind]:
                self._check_travel(kind, args.get('id', ''), fields)
        elif name == 'replace_text':
            self._check_change('save_content', self._replaced(**args))
        elif name == 'delete_content':
            item = self._item(args['kind'], args['id'])   # nur bekannte Kennungen kommen in die Adresse
            # Eine ganze Reise auf einen Schlag zu löschen, bleibt Sache des Admins.
            if args['kind'] == 'trip' and item.get('days'):
                raise ToolError('this trip still has days; the owner can delete it in the admin panel')
        elif name == 'update_site_part':
            part, values, cur = args['part'], args['values'], self._part(args['part'])
            if not values:
                raise ToolError('values is empty')
            for k, v in values.items():
                if k not in cur:
                    raise ToolError(f'unknown key for {part}: {k}; allowed: {", ".join(cur)}')
                # JSON kennt nur „Zahl“: aus 6.0 wird unterwegs 6, das gilt auch als float
                if type(cur[k]) is float and type(v) is int:
                    continue
                if cur[k] is not None and not isinstance(v, type(cur[k])):
                    raise ToolError(f'{k} must be of type {type(cur[k]).__name__}')
        elif name == 'reorder_content':
            known = {e.get('id') for e in self._items(args['kind'])}
            if set(map(str, args['ids'])) != known or len(args['ids']) != len(known):
                raise ToolError('ids must hold every id of this kind exactly once; use list_content')
        elif name == 'restore_version':
            if args['version'] not in [r['name'] for r in self._request('GET', 'api/revisions')['revisions']]:
                raise ToolError('no such version; use site_report versions')
        elif name == 'update_image' and ('alt_de' in args) != ('alt_en' in args):
            raise ToolError('send alt_de and alt_en together')

    def _check_travel(self, kind: str, item_id: str, fields: dict) -> None:
        """Verschachtelte Angaben prüfen. Die Admin-API ersetzt Unbekanntes still durch
        Vorgaben — aus einer falsch geschriebenen Art würde ein „Ausflug“."""
        old = self._item(kind, item_id) if item_id else {}
        merged = _merge(old, fields)
        bad = list(_diff({k: v for k, v in fields.items() if k != 'trip'},
                         KINDS[kind]['normalize'](merged)))
        if bad:
            raise ToolError(f'not accepted (unknown, not a listed choice, wrong format or too long): '
                            f'{", ".join(bad)}; see travel_interview')
        if kind == 'trip':
            return
        if item_id:
            if merged['trip'] != old['trip']:
                raise ToolError('a day cannot be moved to another trip')
        else:
            trip = self._item('trip', fields.get('trip', ''))
            if any(d.get('day_number') == fields.get('day_number') for d in trip.get('days') or []):
                raise ToolError('this trip already has a day with this day_number; change that one')
        if not merged.get('date') or not merged.get('day_number'):
            raise ToolError('a travel day needs trip, day_number and date')

    # ── Hilfen ──

    def _request(self, method: str, path: str, body=None) -> dict:
        status, data = self._api(method, path, body)
        if status >= 400:
            reason = data.get('error') if isinstance(data, dict) else None
            raise ToolError(f'MyPage refused the request: {reason or "error"} (HTTP {status})')
        return data

    def _items(self, kind: str, site: dict | None = None) -> list:
        if kind in ('trip', 'travel_day'):
            trips = self._load_travel()['trips']
            return trips if kind == 'trip' else [
                {**d, 'trip': t.get('id'), 'trip_slug': t.get('slug', '')}
                for t in trips for d in t.get('days') or []]
        node = site or self._load_site()
        for key in KINDS[kind]['path']:
            node = node.get(key) or {}
        if kind == 'project':       # ältere Projekte ohne Status sind öffentlich (project_visible)
            return [{'published': True, **e} for e in node or []]
        return node or []

    def _item(self, kind: str, item_id: str) -> dict:
        for e in self._items(kind):
            if e.get('id') == item_id:
                return e
        raise ToolError(f'no {kind} with this id; use list_content')

    @staticmethod
    def _text_at(item: dict, field: str):
        for key in field.split('.'):
            item = item.get(key) if isinstance(item, dict) else None
        return item

    def _replaced(self, kind: str, id: str, field: str, old_text: str, new_text: str) -> dict:      # noqa: A002
        """Die Argumente für save_content, gemessen am jetzigen Text. Vorgemerkt wird nur die
        Textstelle: Mit dem ganzen Text höbe eine zweite wartende Korrektur die erste auf."""
        text = self._text_at(self._item(kind, id), field)
        if field.split('.')[0] not in KINDS[kind]['fields'] or not isinstance(text, str):
            raise ToolError(f'{field} is not a text field of this {kind}')
        if not old_text or old_text == new_text:
            raise ToolError('old_text must not be empty or equal to new_text')
        if (n := text.count(old_text)) != 1:
            raise ToolError(f'old_text occurs {n} times in {field}, must be exactly once; '
                            + ('include more of the surrounding text' if n else 'read the item with get_content'))
        value = text.replace(old_text, new_text)
        for key in reversed(field.split('.')):
            value = {key: value}
        return {'kind': kind, 'id': id, 'fields': value}

    def _passage(self, item: dict, args: dict) -> tuple:
        """Bisher und neu für die Freigabe: die ganzen Zeilen, damit auch ein kurzes
        Wort im Zusammenhang steht. Gibt es die Stelle nicht mehr, nur sie selbst."""
        field, old, new = args['field'], args['old_text'], args['new_text']
        text = self._text_at(item, field)
        if isinstance(text, str) and text.count(old) == 1:
            at = text.index(old)
            head = text[text.rfind('\n', 0, at) + 1:at]
            tail = text[at + len(old):].split('\n', 1)[0]
            old, new = head + old + tail, head + new + tail
        return {field: old}, {field: new}

    def _address(self, site: dict, kind: str, item: dict) -> str:
        tpl = KINDS[kind]['url']
        if not tpl:
            return ''
        return ((site.get('design') or {}).get('public_url') or '') + tpl.format(
            id=item.get('id', ''), slug=item.get('slug', ''), trip_slug=item.get('trip_slug', ''))

    def _view(self, kind: str, item: dict) -> dict:
        out = {'id': item.get('id'), 'address': self._address(self._load_site(), kind, item),
               **{k: item.get(k) for k in KINDS[kind]['fields']}}
        if kind == 'trip':
            out['settings'] = {k: v for k, v in (out['settings'] or {}).items() if k in TRIP_FIELDS['settings']}
        return out

    # ── Werkzeuge ──

    def _t_site_overview(self) -> dict:
        site = self._load_site()
        design = site.get('design') or {}
        return {'public_url': design.get('public_url', ''),
                'site_title': design.get('site_title', ''),
                'default_lang': design.get('default_lang', 'de'),
                'enabled': {**{k: bool(design.get(k + '_enabled', True))
                               for k in ('blog', 'library', 'projects', 'forms')},
                            'travel': bool(design.get('travel_enabled'))},
                'maintenance': bool(design.get('maintenance')),
                'counts': {k: len(self._items(k, site)) for k in KINDS}}

    def _t_list_content(self, kind: str) -> list:
        site = self._load_site()
        out = []
        for e in self._items(kind, site):
            row = {'id': e.get('id'), 'address': self._address(site, kind, e)}
            for k in ('title', 'title_de', 'title_en', 'name_de', 'name_en', 'name', 'destination',
                      'travel_start', 'travel_end', 'trip', 'day_number', 'location', 'date', 'tags', 'cat',
                      'published', 'visible', 'enabled', 'members_only', 'updated'):
                if e.get(k) not in (None, '', []):
                    row[k] = e[k]
            out.append(row)
        return out

    def _t_get_content(self, kind: str, id: str) -> dict:      # noqa: A002 — Name aus dem Schema
        return self._view(kind, self._item(kind, id))

    def _t_save_content(self, kind: str, fields: dict, id: str = '') -> dict:      # noqa: A002
        spec = KINDS[kind]
        if id:
            # Die API ersetzt einen Eintrag ganz; fehlende Felder wären danach leer.
            item = self._item(kind, id)
            self._request('PUT', f'{spec["api"].format(trip=item.get("trip"))}/{id}', _merge(item, fields))
        else:
            before = {e.get('id') for e in self._items(kind)}
            new = dict(spec['new'])
            if kind == 'post':
                new['date'] = date.today().isoformat()
            self._request('POST', spec['api'].format(trip=fields.get('trip')), {**new, **fields})
            id = next((e['id'] for e in self._items(kind) if e.get('id') not in before), '')      # noqa: A001
        if 'recap' in fields or 'recap_published' in fields:
            self._request('PUT', f'api/travel/trips/{id}/recap', {
                k: _merge(self._item(kind, id), fields).get(k) for k in ('recap', 'recap_published')})
        item = self._item(kind, id)
        out = {'ok': True, 'id': id, 'address': self._address(self._load_site(), kind, item),
               'adjusted': [k for k, v in fields.items() if _differs(v, item.get(k))]}
        for k in ('published', 'visible', 'enabled'):
            if k in spec['fields']:
                out[k] = bool(item.get(k))
        return out

    def _t_replace_text(self, **args) -> dict:
        return self._t_save_content(**self._replaced(**args))

    def _t_delete_content(self, kind: str, id: str) -> dict:      # noqa: A002
        api = KINDS[kind]['api'].format(trip=self._item(kind, id).get('trip'))
        self._request('DELETE', f'{api}/{id}')
        return {'ok': True}

    def _t_travel_interview(self, trip: str = '') -> dict:
        enabled = bool((self._load_site().get('design') or {}).get('travel_enabled'))
        if not trip:
            return {'public': enabled, 'trips': self._t_list_content('trip'), 'new_trip': TRIP_FIELDS,
                    'next': 'Ask which trip it is, then call again with its id. For a new trip ask for '
                            'these fields and save it with save_content, kind trip. If that returns '
                            '"pending", the owner must approve it before days can be added.'}
        item = self._item('trip', trip)
        days = item.get('days') or []
        last = max((d['date'] for d in days if d.get('date')), default='')
        s = item.get('settings') or {}
        return {
            'public': enabled, 'trip': self._view('trip', item),
            'weather_available': bool(s.get('weather_entity')),
            'next_day': {'day_number': max((d.get('day_number') or 0 for d in days), default=0) + 1,
                         'date': (date.fromisoformat(last) + timedelta(days=1)).isoformat() if last
                         else item.get('travel_start', '')},
            'days': [{'id': d.get('id'), 'day_number': d.get('day_number'), 'date': d.get('date'),
                      'location': d.get('location'), 'published': bool(d.get('published')),
                      'title': ((d.get('article') or {}).get('de') or {}).get('title', ''),
                      'summary': (d.get('personal') or {}).get('day_summary', '')} for d in days],
            'how': TRAVEL_HOW, 'steps': TRAVEL_STEPS,
            'report_rules': {
                'style': tb.WRITING_STYLES.get(s.get('writing_style'), ''),
                'perspective': tb.PERSPECTIVES.get(s.get('perspective'), ''),
                'words': tb.LENGTHS.get(s.get('length')),
                'rules': tb.SYSTEM_PROMPT.replace(
                    '- Antworte ausschließlich im vorgegebenen JSON-Schema.\n', ''),
                'note': 'NICHT ERWÄHNEN is the field exclude. Do not repeat earlier days.'}}

    def _t_travel_weather(self, trip: str, date: str) -> dict:
        entity = (self._item('trip', trip).get('settings') or {}).get('weather_entity')
        if not entity or not date or tb._date(date) != date:
            raise ToolError('no weather source for this trip, or date is not YYYY-MM-DD; ask the user')
        w = self._request('GET', f'api/travel/ha/weather?entity={entity}&date={date}')
        return {'condition': w['condition'] or None, 'wind': w['wind'] or None,
                'temperature': None if w['temperature'] is None else round(w['temperature'])}

    def _t_reorder_content(self, kind: str, ids: list) -> dict:
        self._request('POST', REORDER[kind], {'order': ids})
        return {'ok': True}

    def _t_restore_version(self, version: str) -> dict:
        self._request('POST', f'api/revisions/{version}/restore')
        return {'ok': True}

    def _t_create_backup(self) -> dict:
        return self._request('POST', 'api/backups/run')

    def _t_site_report(self, report: str) -> dict:
        def pick(rows, keys):
            return [{k: r.get(k) for k in keys.split()} for r in rows]
        if report == 'health':
            d = self._request('GET', 'api/health')
            # Ohne `msg`: In Fehlertexten des Mailversands stehen Adressen.
            return {'checks': pick(d['checks'], 'id level detail'), 'counts': d['counts']}
        if report == 'seo':
            rows = self._request('GET', 'api/seo/list')['items']
            # Auf der Startseite können Titel und Ersatztext der Name aus dem Profil sein.
            return {'pages': [{**{k: r[k] for k in ('id', 'url', 'visible', 'meta_de', 'meta_en')},
                               'kind': 'library_entry' if r['kind'] == 'library' else r['kind'],
                               **({} if r['kind'] == 'home' else {
                                   'title': r['label'], 'shown_de': r['eff_de'], 'shown_en': r['eff_en']})}
                              for r in rows],
                    'note': 'shown_* is used when meta_* is empty. home: part design, meta_title_* and meta_description_*.'}
        if report == 'broken_links':
            # Ohne Adressen, Länder und Herkunft der Aufrufe.
            rows = [r for r in self._request('GET', 'api/stats/notfound')['rows']
                    if not r['bot'] and not r['probe'] and not r['path'].startswith('/bereich')]
            return {'total': len(rows), 'links': pick(rows[:50], 'path n internal')}
        if report == 'versions':
            return {'versions': pick(self._request('GET', 'api/revisions')['revisions'],
                                     'name ts kind ai changed pinned')}
        return {'backups': self._request('GET', 'api/backups')['backups']}

    def _part(self, part: str) -> dict:
        site = self._load_site()
        node, spec = site.get(part) or {}, PARTS[part]
        return {**{k: node.get(k) for k in spec['keys']},
                **{k: site.get(k) for k in spec.get('top', ())}}

    def _t_get_site_part(self, part: str, keys: list | None = None) -> dict:
        cur = self._part(part)
        bad = [str(k) for k in keys or [] if k not in cur]
        if bad:
            raise ToolError(f'unknown keys: {", ".join(bad)}; allowed: {", ".join(cur)}')
        return {k: cur[k] for k in keys} if keys else cur

    def _t_update_site_part(self, part: str, values: dict) -> dict:
        cur = self._part(part)
        # Die Bibliotheks-Einstellungen kennen kein teilweises Speichern.
        self._request('POST', PARTS[part]['api'], {**cur, **values} if part == 'library' else values)
        now = self._part(part)
        return {'ok': True, 'adjusted': [k for k, v in values.items() if _differs(v, now.get(k))]}

    def _t_create_upload_link(self) -> dict:
        url = self._upload_link()
        return {'upload_url': url, 'command': f'curl -F "file=@/path/to/file" "{url}"',
                'note': 'On Windows PowerShell use curl.exe.'}

    def _t_list_media(self, type: str) -> dict:      # noqa: A002
        if type == 'pdf':
            data, keys = self._request('GET', 'api/docs/list'), ('name', 'size', 'used')
        else:
            # Ohne `orig`: im Dateinamen vom Rechner stecken oft Personennamen.
            data = self._request('GET', 'api/uploads/list')
            keys = ('url', 'size', 'used', 'alt_de', 'alt_en', 'tags', 'folder')
        return {'total': data['total'], 'files': [{k: f.get(k) for k in keys} for f in data['files']]}

    def _t_update_image(self, url: str, alt_de: str | None = None, alt_en: str | None = None,
                        folder: str | None = None, tags: list | None = None) -> dict:
        name = url.rsplit('/', 1)[-1]
        # Zuerst dieser Aufruf: er prüft, ob es die Datei gibt.
        self._request('POST', 'api/uploads/meta', {'name': name, 'tags': tags, 'folder': folder})
        if alt_de is not None:
            self._request('POST', 'api/uploads/alts', {'alts': {name: {'de': alt_de, 'en': alt_en}}})
        return {'ok': True}

    def _t_delete_media(self, name: str) -> dict:
        name = name.rsplit('/', 1)[-1]
        path = 'api/docs/delete' if name.lower().endswith('.pdf') else 'api/uploads/delete'
        self._request('POST', path, {'name': name})
        return {'ok': True}

    def _t_check_post_seo(self, id: str) -> dict:      # noqa: A002
        return self._request('POST', 'api/seo/post-check', self._item('post', id))

    def _t_list_pending_changes(self) -> list:
        # Die Adresse des Absenders geht das KI-Modell nichts an.
        return [{k: v for k, v in c.items() if k != 'origin'} for c in self._load_pending()]

    def _t_withdraw_change(self, change_id: str) -> dict:
        if not self._save_pending(self._take(change_id)[1]):
            raise ToolError('the change could not be removed')
        return {'ok': True}

    def _t_visitor_stats(self) -> dict:
        d = self._request('GET', 'api/stats')
        return {'total': d['total'], 'total_uniques': d['total_uniques'], 'today': d['today'],
                'days': [{k: x.get(k) for k in ('date', 'views', 'uniques')} for x in d['days']],
                # Adressen des Mitgliederbereichs können Kennungen enthalten.
                'pages': [p for p in d['pages'] if not p['path'].startswith('/bereich')]}
