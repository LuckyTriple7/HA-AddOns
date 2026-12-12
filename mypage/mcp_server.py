"""MCP-Schnittstelle: Werkzeuge, mit denen ein KI-Client (OpenCode & Co.) Inhalte pflegt.

Hier stehen nur Protokoll und Werkzeugliste. Geschrieben wird ausschließlich über
die vorhandene Admin-API (`api`-Rückruf aus app.py), damit Prüfung, Slugs,
PDF-Erzeugung und Revisionen dieselben sind wie beim Speichern im Admin-Panel.

Datenschutz: Was an das KI-Modell geht, steht als Erlaubnisliste in KINDS, PARTS
und den Rückgaben der einzelnen Werkzeuge. Bewusst NICHT erreichbar: Mitglieder,
Nachrichten, Kommentare, Abonnenten, Formular-Eingänge, Besucherdaten, Reiseblog,
Rechtstexte, Einstellungen mit Zugangsdaten, dazu Name und E-Mail im Profil sowie
die Abschnitte Team, Kundenstimmen und Standort.
"""
import json
import secrets
import threading
import time
from datetime import date

# 2025-03-26 fehlt absichtlich: Diese Fassung verlangt Sammelanfragen (Batch).
# Clients mit 2026-07-28 fallen laut Spezifikation auf `initialize` zurück, wenn
# die Antwort auf ihren ersten Versuch ein 400 ohne Rumpf ist.
PROTOCOLS = ('2025-11-25', '2025-06-18')

_TYPES = {'str': str, 'bool': bool, 'list': list}


def _fields(strings: str = '', bools: str = '', lists: str = '') -> dict:
    return {**dict.fromkeys(strings.split(), 'str'), **dict.fromkeys(bools.split(), 'bool'),
            **dict.fromkeys(lists.split(), 'list')}


# Je Inhaltsart: API-Adresse, Ablage in site.json, öffentliche Adresse, erlaubte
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
}

# Bereiche ohne eigene Kennung. `top`: Schlüssel, die in site.json ganz oben liegen.
PARTS = {
    'profile': {'api': 'api/profile', 'keys': 'tagline_de tagline_en bio_de bio_en avatar cta'.split()},
    'design': {'api': 'api/design', 'keys': (
        'accent mode layout hero_layout avatar_shape hero_image font reveal_effect reveal_stagger '
        'custom_css site_title footer_text favicon meta_description_de meta_description_en '
        'banner_enabled banner_dismissible banner_text_de banner_text_en banner_link_url '
        'banner_link_label_de banner_link_label_en show_nav show_counter share_enabled '
        'search_enabled blog_enabled library_enabled projects_enabled forms_enabled '
        'booking_url booking_label support_url support_label default_lang allow_indexing').split()},
    'sections': {'api': 'api/sections', 'keys': (
        'about skills timeline section_titles news links faq services events facts partners '
        'videos downloads tips countdown freetext').split(),
        'top': 'section_order hidden_sections services_layout tips_rotation'.split()},
    'library': {'api': 'api/library/settings',
                'keys': 'label_de label_en intro_de intro_en nav layout'.split()},
}

INSTRUCTIONS = (
    'Tools for editing a MyPage website (German/English homepage builder). Text fields ending in '
    '_de/_en hold the German and English version; German is the primary language unless the site '
    'says otherwise. Long texts are Markdown. New content is created as a hidden draft: publish '
    'only when the user asks for it (published/visible = true). Read an item before changing it. '
    'Images and PDFs: call create_upload_link, send the file to that URL, then use the returned '
    'value. Every change can be undone in the admin panel under System, earlier versions. '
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
         'example because it was too long.'),
     'inputSchema': _schema({'kind': _KIND, 'id': _ID,
                             'fields': {'type': 'object', 'additionalProperties': True}},
                            ('kind', 'fields'))},
    {'name': 'delete_content', 'description': 'Delete one item. Only when the user asked for it.',
     'inputSchema': _schema({'kind': _KIND, 'id': _ID}, ('kind', 'id')),
     'annotations': {'destructiveHint': True}},
    {'name': 'get_site_part',
     'description': 'Read site-wide content: profile (tagline, bio), design (colours, banner, '
                    'modules), sections (start page blocks such as about, services, faq, news, '
                    'events, and their order) or library (heading and layout).',
     'inputSchema': _schema({'part': _PART, 'keys': {
         'type': 'array', 'items': _STR, 'description': 'Only these keys; omit for all.'}}, ('part',)),
     'annotations': {'readOnlyHint': True}},
    {'name': 'update_site_part',
     'description': 'Change site-wide content. This is live at once. Send only the keys to change, '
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
CHANGES = ('save_content', 'delete_content', 'update_site_part', 'update_image', 'delete_media')
PENDING_MAX = 100


def _differs(sent, stored) -> bool:
    """Hat der Server einen Wert gekürzt, verworfen oder ersetzt?"""
    if isinstance(sent, list):
        return (not isinstance(stored, list) or len(sent) != len(stored)
                or any(_differs(a, b) for a, b in zip(sent, stored)))
    if isinstance(sent, dict):
        return not isinstance(stored, dict) or any(_differs(v, stored.get(k)) for k, v in sent.items())
    if isinstance(sent, str):
        return sent.strip() != (stored or '')
    return sent != stored


class Server:
    def __init__(self, *, load_site, api, upload_link, review, load_pending, save_pending, audit):
        self._load_site, self._api, self._upload_link = load_site, api, upload_link
        self._review, self._audit = review, audit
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
        what = ' '.join(str(args[k]) for k in ('kind', 'part', 'id', 'url', 'name') if k in args)
        self._audit(f'{name} {what}')
        return data

    def _enqueue(self, name: str, args: dict) -> dict:
        pending = self._load_pending()
        if len(pending) >= PENDING_MAX:
            raise ToolError('too many changes are waiting for approval')
        change = {'id': secrets.token_hex(6), 'ts': int(time.time()), 'tool': name, 'args': args}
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
            elif c['tool'] == 'update_site_part':
                new = args['values']
                old = self._part(args['part'])
            elif c['tool'] == 'update_image':
                new = {k: v for k, v in args.items() if k != 'url'}
            title = next((str(v) for src in (item, new) for k in ('title_de', 'title_en', 'title',
                          'name_de', 'name_en') if (v := src.get(k))), '')
            out.append({'id': c['id'], 'ts': c['ts'], 'tool': c['tool'],
                        'create': c['tool'] == 'save_content' and not args.get('id'),
                        'target': args.get('kind') or args.get('part') or args.get('url') or args.get('name'),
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
                raise ToolError('a new item needs a title (or name)')
        elif name == 'delete_content':
            self._item(args['kind'], args['id'])   # nur bekannte Kennungen kommen in die Adresse
        elif name == 'update_site_part':
            part, values, cur = args['part'], args['values'], self._part(args['part'])
            if not values:
                raise ToolError('values is empty')
            for k, v in values.items():
                if k not in cur:
                    raise ToolError(f'unknown key for {part}: {k}; allowed: {", ".join(cur)}')
                if cur[k] is not None and not isinstance(v, type(cur[k])):
                    raise ToolError(f'{k} must be of type {type(cur[k]).__name__}')
        elif name == 'update_image' and ('alt_de' in args) != ('alt_en' in args):
            raise ToolError('send alt_de and alt_en together')

    # ── Hilfen ──

    def _request(self, method: str, path: str, body=None) -> dict:
        status, data = self._api(method, path, body)
        if status >= 400:
            reason = data.get('error') if isinstance(data, dict) else None
            raise ToolError(f'MyPage refused the request: {reason or "error"} (HTTP {status})')
        return data

    def _items(self, kind: str, site: dict | None = None) -> list:
        node = site or self._load_site()
        for key in KINDS[kind]['path']:
            node = node.get(key) or {}
        return node or []

    def _item(self, kind: str, item_id: str) -> dict:
        for e in self._items(kind):
            if e.get('id') == item_id:
                return e
        raise ToolError(f'no {kind} with this id; use list_content')

    def _address(self, site: dict, kind: str, item: dict) -> str:
        tpl = KINDS[kind]['url']
        if not tpl:
            return ''
        return ((site.get('design') or {}).get('public_url') or '') + tpl.format(
            id=item.get('id', ''), slug=item.get('slug', ''))

    def _view(self, kind: str, item: dict) -> dict:
        return {'id': item.get('id'), 'address': self._address(self._load_site(), kind, item),
                **{k: item.get(k) for k in KINDS[kind]['fields']}}

    # ── Werkzeuge ──

    def _t_site_overview(self) -> dict:
        site = self._load_site()
        design = site.get('design') or {}
        return {'public_url': design.get('public_url', ''),
                'site_title': design.get('site_title', ''),
                'default_lang': design.get('default_lang', 'de'),
                'enabled': {k: bool(design.get(k + '_enabled', True))
                            for k in ('blog', 'library', 'projects', 'forms')},
                'maintenance': bool(design.get('maintenance')),
                'counts': {k: len(self._items(k, site)) for k in KINDS}}

    def _t_list_content(self, kind: str) -> list:
        site = self._load_site()
        out = []
        for e in self._items(kind, site):
            row = {'id': e.get('id'), 'address': self._address(site, kind, e)}
            for k in ('title', 'title_de', 'title_en', 'name_de', 'name_en', 'date', 'tags', 'cat',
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
            self._request('PUT', f'{spec["api"]}/{id}', {**self._item(kind, id), **fields})
        else:
            before = {e.get('id') for e in self._items(kind)}
            new = dict(spec['new'])
            if kind == 'post':
                new['date'] = date.today().isoformat()
            self._request('POST', spec['api'], {**new, **fields})
            id = next((e['id'] for e in self._items(kind) if e.get('id') not in before), '')      # noqa: A001
        item = self._item(kind, id)
        out = {'ok': True, 'id': id, 'address': self._address(self._load_site(), kind, item),
               'adjusted': [k for k, v in fields.items() if _differs(v, item.get(k))]}
        for k in ('published', 'visible', 'enabled'):
            if k in spec['fields']:
                out[k] = bool(item.get(k))
        return out

    def _t_delete_content(self, kind: str, id: str) -> dict:      # noqa: A002
        self._request('DELETE', f'{KINDS[kind]["api"]}/{id}')
        return {'ok': True}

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
        return self._load_pending()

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
