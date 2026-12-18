#!/usr/bin/env python3
"""Tests für den LiteLLM-Weg der KI-Textfunktionen.

Aufruf: python test_litellm.py — keine externe Test-Bibliothek nötig.
Der Proxy wird nachgebaut (requests.get/post ersetzt); es geht kein Aufruf
ins Netz. Läuft auch ohne google-genai, so wie in der CI.
"""
import json
import os
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).parent.resolve()
TMP = Path(tempfile.mkdtemp(prefix='mypage-litellm-'))
os.environ['MYPAGE_BASE'] = str(HERE)
os.environ['MYPAGE_DATA'] = str(TMP)
os.environ['MYPAGE_OPTIONS'] = str(TMP)
(TMP / 'options.json').write_text(json.dumps({
    'username': 'pruefer', 'password': 'pruefwort', 'session_hours': 1,
}), encoding='utf-8')

sys.path.insert(0, str(HERE))
import app  # noqa: E402
import litellm_client as lc  # noqa: E402

FAILS: list[str] = []


def check(cond, msg):
    print(f'  {"ok  " if cond else "FEHL"} {msg}')
    if not cond:
        FAILS.append(msg)


class FakeRaw:
    def __init__(self, data):
        self.data = data

    def read(self, n=-1, decode_content=True):
        return self.data[:n] if n and n > 0 else self.data


class FakeResp:
    def __init__(self, status=200, body=None, headers=None, raw=None):
        self.raw = FakeRaw(raw or b'')
        self.status_code = status
        self._body = body if body is not None else {}
        self.headers = headers or {}
        self.text = json.dumps(self._body) if not isinstance(self._body, str) else self._body

    def raise_for_status(self):
        if self.status_code >= 400:
            raise lc.requests.HTTPError(str(self.status_code))

    def json(self):
        if isinstance(self._body, str):
            raise ValueError('kein JSON')
        return self._body


MODEL_INFO = {'data': [
    {'model_name': 'claude-sonnet', 'model_info': {'mode': 'chat', 'supports_vision': True,
                                                   'supports_response_schema': True}},
    {'model_name': 'claude-sonnet', 'model_info': {'mode': 'chat'}},      # 2. Deployment
    {'model_name': 'old-llama', 'model_info': {'mode': 'chat',
                                               'supports_response_schema': False}},
    {'model_name': 'nano-banana', 'model_info': {'mode': 'image_generation'},
     'litellm_params': {'model': 'gemini/gemini-2.5-flash-image'}},
    {'model_name': 'gpt-image', 'model_info': {'mode': 'image_generation',
                                               'litellm_provider': 'openai'}},
    {'model_name': 'flux-edit', 'model_info': {'mode': 'image_edit'}},
    {'model_name': 'text-embed', 'model_info': {'mode': 'embedding'}},
    {'model_name': 'openrouter/perplexity/sonar', 'model_info': {}},
]}

CALLS: list[dict] = []
NEXT: list[FakeResp] = []


PNG = b'\x89PNG\r\n\x1a\n' + b'0' * 32


def fake_get(url, headers=None, timeout=None, stream=False, allow_redirects=True):
    CALLS.append({'method': 'GET', 'url': url, 'headers': headers})
    if url.endswith('/v1/model/info'):
        return FakeResp(200, MODEL_INFO)
    if url.startswith('https://cdn.example/'):
        return FakeResp(200, {}, raw=PNG)
    return FakeResp(404, {})


def fake_post(url, headers=None, json=None, timeout=None, data=None, files=None):
    CALLS.append({'method': 'POST', 'url': url, 'headers': headers, 'json': json,
                  'data': data, 'files': files})
    return NEXT.pop(0)


def img_resp(cost='0.039', url=None):
    import base64
    row = {'url': url} if url else {'b64_json': base64.b64encode(PNG).decode()}
    return FakeResp(200, {'data': [row]}, {'x-litellm-response-cost': cost})


def chat_resp(content, cost='0.0123', finish='stop'):
    return FakeResp(200, {'choices': [{'message': {'content': content}, 'finish_reason': finish}],
                          'usage': {'prompt_tokens': 100, 'completion_tokens': 50}},
                    {'x-litellm-response-cost': cost} if cost else {})


lc.requests.get = fake_get
lc.requests.post = fake_post
# kein echtes DNS im Test: cdn.example gilt als öffentlich, intern.example als LAN
DNS = {'cdn.example': ['93.184.216.34'], 'intern.example': ['192.168.1.10'],
       'mix.example': ['93.184.216.34', '127.0.0.1']}
lc._resolve = lambda host: DNS.get(host, [host])   # IP-Literale lösen auf sich selbst auf
CFG = {'litellm_url': 'http://litellm:4000/v1/', 'litellm_api_key': 'sk-test'}


print('litellm_client – Grundlagen')
check(lc.base_url(CFG) == 'http://litellm:4000', 'base_url schneidet /v1 und / ab')
check(lc.base_url({'litellm_url': 'file:///etc/passwd'}) == '', 'nur http/https')
check(not lc.configured({'litellm_url': 'http://x'}), 'ohne Key nicht eingerichtet')
check(lc.is_litellm_model('litellm/openrouter/perplexity/sonar'), 'Name mit Schrägstrichen gültig')
check(not lc.is_litellm_model('litellm/'), 'leerer Name ungültig')
check(not lc.is_litellm_model('litellm/a b'), 'Leerzeichen ungültig')
check(not lc.is_litellm_model('gemini-3.6-flash'), 'Gemini-Name ist kein LiteLLM-Modell')
check(lc.parse_json_text('```json\n{"a": 1}\n```') == {'a': 1}, 'JSON im Markdown-Zaun')
check(lc.parse_json_text('Hier bitte: {"a": 2} fertig') == {'a': 2}, 'JSON mit Vorrede')

print('litellm_client – Modellliste')
models, err = lc.list_models(CFG, force=True)
names = [m['name'] for m in models]
check(err is None, 'kein Fehler')
check(names == ['claude-sonnet', 'old-llama', 'openrouter/perplexity/sonar'],
      f'nur Chat-Modelle, je Name einmal, sortiert ({names})')
check(models[0]['id'] == 'litellm/claude-sonnet' and models[0]['vision'] is True,
      'Präfix und Fähigkeiten')
check(CALLS[-1]['headers'].get('x-caveman-style') == 'off', 'Steuer-Header gehen mit')

print('app – Anbieterwahl')
app.load_config = lambda: dict(CFG)          # nur LiteLLM, kein Gemini-Key
app._ai_models_cache = None
check(app.ai_text_enabled(), 'Textfunktionen mit LiteLLM allein an')
check(app._ai_text_model() == 'litellm/claude-sonnet',
      'ohne Wahl und ohne Gemini: erstes LiteLLM-Modell')
site = app.load_site()
site['ai'] = {'text_model': 'gemini-2.5-pro'}
app.save_site(site)
check(app._ai_text_model() == 'litellm/claude-sonnet',
      'gespeichertes Gemini-Modell ohne Gemini-Key: auf LiteLLM ausweichen')
site['ai'] = {'text_model': 'litellm/old-llama'}
app.save_site(site)
check(app._ai_text_model() == 'litellm/old-llama', 'gespeichertes LiteLLM-Modell gilt')
check(app._ai_model_lists()['text'] == ['litellm/claude-sonnet', 'litellm/old-llama',
                                        'litellm/openrouter/perplexity/sonar'],
      'Textliste ohne Gemini enthält nur LiteLLM-Modelle')
check(app._ai_model_or('litellm/x/y', 'fb') == 'litellm/x/y', '_ai_model_or lässt LiteLLM durch')

print('app – Text erzeugen über LiteLLM')
answer = {'de': {'title': 'Titel', 'meta': 'Meta', 'text': '## Text', 'tags': ['a', 'b']}}
NEXT[:] = [chat_resp(json.dumps(answer))]
data, code, detail = app._ai_generate_text(topic='Thema', kind='blog', tone='sachlich',
                                           length='kurz', langs=['de'], mode='native',
                                           model='litellm/claude-sonnet')
sent = CALLS[-1]['json']
check(code == '' and data['de']['title'] == 'Titel', f'Ergebnis kommt an ({code} {detail})')
check(sent['model'] == 'claude-sonnet', 'Modellname ohne Präfix an LiteLLM')
check(sent['response_format']['type'] == 'json_schema'
      and sent['response_format']['json_schema']['schema']['required'] == ['de'],
      'Schema geht als response_format mit')
check(sent['messages'][0]['role'] == 'system' and 'Redakteur' in sent['messages'][0]['content'],
      'Systemanweisung als system-Nachricht')
check(sent['cache'] == {'no-cache': True, 'no-store': True}, 'LiteLLM-Cache übergangen')
check('reasoning_effort' not in sent, 'kein reasoning_effort bei Nicht-Gemini (Claude dächte sonst erst recht)')

print('app – Name und E-Mail gehen nicht an das Modell')
site = app.load_site()
alt = dict(site['profile'])
site['profile']['name'] = 'Petra Musterfrau'
app.save_site(site)
NEXT[:] = [chat_resp(json.dumps({'de': {'title': '{NAME3}s Reisen', 'meta': 'Von {NAME2}', 'tags': ['{NAME4}'],
                                        'text': 'Mail an {MAIL1}, NAME3'}}))]
data, code, _d = app._ai_generate_text(
    topic='Petras Blog von PETRA MUSTERFRAU und Frau Musterfrau, petra@example.org', kind='blog',
    tone='sachlich', length='kurz', langs=['de'], mode='native', model='litellm/claude-sonnet')
raus = json.dumps(CALLS[-1]['json'], ensure_ascii=False)
check('petra' not in raus.lower() and 'musterfrau' not in raus.lower() and '{NAME2}' in raus,
      'Anfrage enthält nur Platzhalter')
check(data['de']['title'] == 'Petras Reisen' and data['de']['meta'] == 'Von PETRA MUSTERFRAU'
      and data['de']['tags'] == ['Musterfrau'] and data['de']['text'] == 'Mail an petra@example.org, Petra',
      'Antwort enthält wieder die echten Angaben')
site['design']['entity_type'] = 'organization'
site['profile']['name'] = 'Verein Berlin'
check(app.save_site(site) is not False and app._ai_mask(['Verein Berlin in Berlin'])[0] == ['{NAME1} in Berlin'],
      'bei Vereinen nur der vollständige Name')
site['design']['entity_type'] = 'person'
site['profile'] = alt
app.save_site(site)

check(app._ai_mask(['an a.b+c@d-e.co.uk, bitte'])[0] == ['an {MAIL1}, bitte'], 'E-Mail-Adresse wird maskiert')
t0 = time.perf_counter()
app._ai_mask(['+' * 100_000])
check(time.perf_counter() - t0 < 2, 'lange Zeichenkette ohne @ bremst das Maskieren nicht')

print('app – Gemini über LiteLLM: Denkbudget begrenzt')
NEXT[:] = [chat_resp(json.dumps({'desc': 'D'}))]
app._ai_seo_desc(text='x' * 50, title='T', lang='de', model='litellm/gemini-4-neon')
check(CALLS[-1]['json'].get('reasoning_effort') == 'low', 'reasoning_effort=low bei Gemini')
NEXT[:] = [FakeResp(400, {'error': 'reasoning_effort is not supported for this model'}),
           chat_resp(json.dumps({'desc': 'D'}))]
d2, code, _d = app._ai_seo_desc(text='x' * 50, title='T', lang='de', model='litellm/gemini-alt')
check(d2 == 'D' and 'reasoning_effort' not in CALLS[-1]['json'], 'abgelehnt: zweiter Versuch ohne')
NEXT[:] = [chat_resp('ok')]
lc.chat(CFG, 'litellm/gemini-4-neon', system='s', prompt='p', max_tokens=0, reasoning='off')
check(CALLS[-1]['json'].get('reasoning_effort') == 'none' and 'max_tokens' not in CALLS[-1]['json'],
      'Denkaufwand aus = none, Antwortlänge 0 = keine eigene Grenze')
NEXT[:] = [chat_resp('ok')]
lc.chat(CFG, 'litellm/gemini-4-neon', system='s', prompt='p', max_tokens=16384, reasoning='auto')
check('reasoning_effort' not in CALLS[-1]['json'] and CALLS[-1]['json']['max_tokens'] == 16384,
      'Modell entscheidet = nichts senden, Antwortlänge aus der Einstellung')

print('litellm_client – Websuche')
NEXT[:] = [FakeResp(200, {'choices': [{'message': {'content': '{"a": 1}', 'annotations': [
    {'type': 'url_citation', 'url_citation': {'url': 'https://fund.example', 'title': 'Fund'}}]},
    'finish_reason': 'stop'}], 'usage': {}}, {})]
src = []
txt, _u, code, _d = lc.chat(CFG, 'litellm/gemini-4-neon', system='s', prompt='p', schema={'type': 'object'},
                            web_search=True, sources=src)
sent = CALLS[-1]['json']
check(code == '' and sent.get('web_search_options') and 'response_format' not in sent
      and 'JSON-Schema' in sent['messages'][0]['content'], 'Websuche: web_search_options, Schema im Prompt')
check(src == [{'url': 'https://fund.example', 'title': 'Fund'}], 'Websuche: Quellen aus url_citation')
NEXT[:] = [FakeResp(400, {'error': 'web_search_options is not supported for this model'})]
_t, _u, code, detail = lc.chat(CFG, 'litellm/old-llama', system='s', prompt='p', web_search=True)
check(code == 'failed' and detail == 'web_search' and len(NEXT) == 0, 'Websuche abgelehnt: kein Rückfall ohne Suche')

print('app – Modell ohne Schema-Unterstützung')
NEXT[:] = [chat_resp('```json\n' + json.dumps({'desc': 'Eine Beschreibung'}) + '\n```')]
desc, code, _d = app._ai_seo_desc(text='x' * 50, title='T', lang='de', model='litellm/old-llama')
sent = CALLS[-1]['json']
check(desc == 'Eine Beschreibung', 'Antwort im Zaun wird gelesen')
check(sent['response_format'] == {'type': 'json_object'}
      and 'JSON-Schema' in sent['messages'][0]['content'], 'Schema steht im Prompt')

print('app – Rückfall, wenn response_format abgelehnt wird')
NEXT[:] = [FakeResp(400, {'error': 'response_format json_schema not supported'}),
           chat_resp(json.dumps({'de': 'Hund', 'en': 'Dog'}))]
alt, code, _d = app._ai_image_alt((b'\x89PNG', 'image/png'), model='litellm/claude-sonnet')
first, second = CALLS[-2]['json'], CALLS[-1]['json']
check(alt == {'de': 'Hund', 'en': 'Dog'}, 'zweiter Versuch liefert')
check('response_format' not in second and 'JSON-Schema' in second['messages'][0]['content'],
      'zweiter Versuch ohne response_format, Schema im Prompt')
img = first['messages'][1]['content'][1]
check(img['type'] == 'image_url' and img['image_url']['url'].startswith('data:image/png;base64,'),
      'Bild geht als data-URL mit')

print('app – Fehlerfälle')
NEXT[:] = [FakeResp(400, {'error': 'Invalid model name passed in model=nope'})]
_r, code, detail = app._ai_generate_text(topic='Thema', kind='blog', tone='sachlich',
                                         length='kurz', langs=['de'], mode='native',
                                         model='litellm/nope')
check(code == 'model_missing' and detail == 'HTTP 400', f'unbekanntes Modell → model_missing ({code})')
NEXT[:] = [chat_resp('', finish='content_filter')]
_r, code, _d = app._ai_seo_desc(text='x' * 50, title='T', lang='de', model='litellm/claude-sonnet')
check(code == 'refused', 'content_filter → refused')
NEXT[:] = [FakeResp(500, 'Bad Gateway')]
art, err, status = app._travel_article_call(prompt='p', system='s', langs=['de'], photos=0,
                                            model='litellm/claude-sonnet')
check(art is None and status == 502 and err['error'] == 'ai_failed'
      and err['model'] == 'litellm/claude-sonnet', 'Reisebericht: Fehler mit Modellname')

print('app – Übersetzung')
NEXT[:] = [chat_resp('Hello world')]
check(app._ai_translate('Hallo Welt', 'de', 'en') == 'Hello world', 'Klartext-Antwort')
check('response_format' not in CALLS[-1]['json'], 'ohne Schema kein response_format')
NEXT[:] = [FakeResp(500, 'kaputt')]
try:
    app._ai_translate('Hallo', 'de', 'en')
    check(False, 'Fehler muss als Ausnahme kommen (MyMemory-Rückfall)')
except RuntimeError:
    check(True, 'Fehler kommt als Ausnahme (MyMemory-Rückfall)')

print('app – Verbrauch')
usage = app._ai_usage_load()['months'][app.date.today().strftime('%Y-%m')]
row = usage.get('litellm/claude-sonnet') or {}
check(row.get('calls', 0) >= 3 and row.get('in', 0) >= 300, f'Aufrufe und Tokens gebucht ({row})')
check(abs(app._ai_usage_cost(row, {'in': 999, 'out': 999}) - round(row['cost_usd'], 4)) < 1e-9,
      'Kosten von LiteLLM schlagen jede Preistabelle')
check(row['cost_usd'] > 0.03, 'gemeldete Kosten summiert')

print('Bilder – Modellauswahl')
img_ids = [m['id'] for m in lc.list_image_models(CFG)[0]]
check(img_ids == ['litellm/flux-edit', 'litellm/gpt-image', 'litellm/nano-banana'],
      f'nur Bildmodelle in der Bildliste ({img_ids})')
check('litellm/claude-sonnet' not in img_ids, 'Chat-Modell (wie Haiku) steht nicht in der Bildliste')
check('litellm/nano-banana' not in [m['id'] for m in lc.list_models(CFG)[0]],
      'Bildmodell steht nicht in der Textliste')
check(app.gemini_image_enabled() == app._HAS_PIL, 'Bildfunktionen mit LiteLLM allein an (Pillow vorausgesetzt)')
site = app.load_site()
site['ai'] = {'image_model': 'litellm/claude-sonnet'}
app.save_site(site)
check(app._gemini_image_model() == 'litellm/flux-edit',
      'gespeichertes Chat-Modell als Bildmodell: auf ein echtes Bildmodell ausweichen')
site['ai'] = {'image_model': 'litellm/nano-banana'}
app.save_site(site)
check(app._gemini_image_model() == 'litellm/nano-banana', 'gespeichertes LiteLLM-Bildmodell gilt')
check(app._ai_model_lists()['image'] == img_ids, 'Bildliste ohne Gemini nur mit LiteLLM-Bildmodellen')

print('Bilder – Erzeugen')
NEXT[:] = [img_resp()]
data, mime, code, _d = app._gemini_generate_image('Ein Leuchtturm', model='litellm/nano-banana',
                                                  ratio='16:9')
sent = CALLS[-1]
check(data == PNG and mime == 'image/png' and code == '', 'Bild kommt als PNG an')
check(sent['url'].endswith('/v1/images/generations'), 'Neuerzeugung über /v1/images/generations')
check(sent['json']['aspect_ratio'] == '16:9' and 'size' not in sent['json'],
      'Gemini-Modell bekommt aspect_ratio')
check('response_format' not in sent['json'], 'kein response_format (gpt-image lehnt es ab)')
NEXT[:] = [img_resp()]
app._gemini_generate_image('x', model='litellm/gpt-image', ratio='16:9')
check(CALLS[-1]['json'].get('size') == '1792x1024' and 'aspect_ratio' not in CALLS[-1]['json'],
      'OpenAI-Modell bekommt size')
NEXT[:] = [FakeResp(400, {'error': 'Unsupported param: size'}), img_resp()]
data, _m, code, _d = app._gemini_generate_image('x', model='litellm/gpt-image', ratio='21:9')
check(data == PNG and 'size' not in CALLS[-1]['json'], 'abgelehnte Größe: einmal ohne wiederholt')
NEXT[:] = [img_resp(url='https://cdn.example/bild.png')]
data, _m, code, _d = app._gemini_generate_image('x', model='litellm/gpt-image', ratio='1:1')
check(data == PNG, 'Bild als URL wird nachgeladen')
for bad in ('https://intern.example/x.png', 'https://mix.example/x.png',
            'https://169.254.169.254/x.png', 'https://[::1]/x.png'):
    n = len(CALLS)
    check(lc._image_from_response(img_resp(url=bad)) == (None, 'interne Adresse')
          and len(CALLS) == n, f'interne Bild-URL wird nicht abgerufen: {bad}')
check(lc._image_from_response(FakeResp(200, {'data': [{'url': 'https://cdn.example/r'}]}))[0] == PNG,
      'öffentliche Bild-URL bleibt erlaubt')
_orig_max = lc._IMAGE_MAX_BYTES
lc._IMAGE_MAX_BYTES = 30
check(lc._image_from_response(img_resp()) == (None, 'zu groß'), 'zu großes b64-Bild abgelehnt')
lc._IMAGE_MAX_BYTES = _orig_max

print('Modelle neu laden')
MODEL_INFO['data'].append({'model_name': 'neu-freigegeben', 'model_info': {'mode': 'chat'}})
check('litellm/neu-freigegeben' not in app._ai_model_lists()['text'],
      'neues Modell ohne Neuladen erst nach Ablauf des Zwischenspeichers')
client = app.admin_app.test_client()
ING = dict(headers={'X-Ingress-Path': '/x'},           # wie hinter dem HA-Ingress:
           environ_base={'REMOTE_ADDR': '172.30.32.2'})  # dort meldet HA an
check(client.post('/api/ai/models/refresh', json={}).status_code == 401,
      'ohne Anmeldung gesperrt')
rr = client.post('/api/ai/models/refresh', json={}, **ING)
check(rr.status_code == 200, f'Route antwortet ({rr.status_code})')
d = rr.get_json() or {}
check('litellm/neu-freigegeben' in d.get('text', []), 'nach Neuladen steht das neue Modell in der Textliste')
check(d.get('image_model') == 'litellm/nano-banana' and d.get('litellm_error') is None,
      f'gewähltes Bildmodell und kein Fehler ({d.get("image_model")}, {d.get("litellm_error")})')
MODEL_INFO['data'].pop()
_orig_get = lc.requests.get
lc.requests.get = lambda *a, **k: (_ for _ in ()).throw(lc.requests.ConnectionError())
d = client.post('/api/ai/models/refresh', json={}, **ING).get_json() or {}
lc.requests.get = _orig_get
check(d.get('litellm_error') == 'unreachable' and 'litellm/neu-freigegeben' in d.get('text', []),
      'Proxy weg: Fehler gemeldet, letzte Liste bleibt')
lc.list_models(CFG, force=True)

print('Steuer-Header')
h = lc._headers(CFG)
check(h.get('x-caveman-style') == 'off' and 'x-headroom-bypass' not in h,
      'Standard: Caveman aus, Headroom aktiv (kein Bypass-Header)')
check(lc._headers({**CFG, 'litellm_bypass_headroom': True}).get('x-headroom-bypass') == 'true',
      'Schalter an: Bypass-Header geht mit')
check(app.settings_store.FIELDS['litellm_bypass_headroom'][:2] == ('bool', False),
      'Einstellung existiert, Standard aus')
sent_h = [c['headers'] for c in CALLS if c['method'] == 'POST' and c.get('headers')]
check(sent_h and all('x-headroom-bypass' not in hh and hh.get('x-caveman-style') == 'off' for hh in sent_h),
      f'bisherige Aufrufe (Text und Bild) ohne Bypass-Header ({len(sent_h)})')

print('Leistungen mit KI')
app._ai_text_times.clear()
ans = {'services': [
    {'title_de': 'Webseiten-Erstellung', 'title_en': 'Website Development',
     'desc_de': 'Moderne, responsive Webseiten mit WordPress. ' * 30,
     'desc_en': 'Modern, responsive WordPress websites.', 'icon': '🌐', 'price': 'ab 990 €'},
    {'title_de': 'IT-Support', 'title_en': 'IT Support', 'desc_de': 'Hilfe bei Netzwerk und Backup.',
     'desc_en': 'Help with networks and backups.', 'icon': 'Support', 'price': 'ab 49 €'},
    {'title_de': 'Apps', 'title_en': 'Apps', 'desc_de': 'Apps für Android und iOS.',
     'desc_en': 'Apps for Android and iOS.', 'icon': '📱', 'price': '1500 €'},
]}
NEXT[:] = [chat_resp(json.dumps(ans))]
rr = client.post('/api/ai/services', json={'tone': 'sachlich', 'length': 'kurz', 'items': [
    {'title': '', 'notes': 'Webseiten – WordPress, responsive, SEO, ab 990 €'},
    {'title': 'Support', 'notes': 'Netzwerk, Backup'},
    {'title': 'Apps', 'notes': 'Flutter', 'price': '1.200 €', 'icon': '🛠'},
]}, **ING)
check(rr.status_code == 200, f'Route antwortet ({rr.status_code})')
sv = (rr.get_json() or {}).get('services') or []
check(len(sv) == 3, f'drei Leistungen zurück ({len(sv)})')
if len(sv) == 3:
    check(sv[0]['title_de'] == 'Webseiten-Erstellung' and sv[0]['title_en'] == 'Website Development',
          'Titel geglättet, DE und EN')
    check(sv[0]['price'] == 'ab 990 €', 'Preis aus den Stichpunkten übernommen')
    check(len(sv[0]['desc_de']) <= 600 and sv[0]['desc_de'].endswith('.'),
          f'Beschreibung auf 600 Zeichen am Satzende gekürzt ({len(sv[0]["desc_de"])})')
    check(sv[1]['price'] == '', 'erfundener Preis verworfen')
    check(sv[1]['icon'] == '', 'Wort statt Emoji als Symbol verworfen')
    check(sv[2]['price'] == '1.200 €' and sv[2]['icon'] == '🛠',
          'vorhandener Preis und vorhandenes Symbol bleiben')
sent = CALLS[-1]['json']
prompt = json.dumps(sent.get('messages'), ensure_ascii=False)
check('nicht ändern' in prompt and 'erfundenen' in prompt and 'Sie' in prompt,
      'Prompt: fester Preis, kein Erfinden, Anrede')
check(client.post('/api/ai/services', json={'items': [{'notes': 'x'}]}, **ING).status_code == 400,
      'leere Stichpunkte → invalid')
check(client.post('/api/ai/services', json={'items': [{'notes': 'Webseiten'}]}).status_code == 401,
      'ohne Anmeldung gesperrt')
NEXT[:] = [chat_resp(json.dumps({'services': [{'title_de': '', 'desc_de': ''}]}))]
rr = client.post('/api/ai/services', json={'items': [{'notes': 'Webseiten'}]}, **ING)
check(rr.status_code == 502 and (rr.get_json() or {}).get('error') == 'ai_empty',
      'leere KI-Antwort → ai_empty')

print('Über uns mit KI')
app._ai_text_times.clear()
ans = {'lead_de': 'IT-DienstWerk betreut Unternehmen und Vereine. ' * 20, 'lead_en': 'IT support for businesses.',
       'text_de': 'Wir planen.\n\nWir betreuen.', 'text_en': 'We plan.\n\nWe support.',
       'highlights': [{'icon': '🤝', 'title_de': 'Persönlich', 'title_en': 'Personal',
                       'text_de': 'Ein fester Ansprechpartner.', 'text_en': 'One contact.'},
                      {'icon': 'Web', 'title_de': 'Zuverlässig', 'title_en': 'Reliable',
                       'text_de': 'Läuft.', 'text_en': 'Works.'},
                      {'icon': '⚙️', 'title_de': '', 'title_en': '', 'text_de': 'leer', 'text_en': ''}],
       'audience_de': 'Unternehmen, Vereine, Unternehmen', 'audience_en': 'Businesses, clubs'}
NEXT[:] = [chat_resp(json.dumps(ans))]
rr = client.post('/api/ai/about', json={'mode': 'create', 'notes': 'IT-Service für Firmen und Vereine, persönlich',
                                        'voice': 'wir', 'length': 'mittel'}, **ING)
check(rr.status_code == 200, f'Erstellen antwortet ({rr.status_code})')
ab = (rr.get_json() or {}).get('about') or {}
check(len(ab.get('lead_de', '')) <= 400 and ab.get('text_de') == 'Wir planen.\n\nWir betreuen.',
      'Einleitung gekürzt, Absätze bleiben')
check([h['title_de'] for h in ab.get('highlights', [])] == ['Persönlich', 'Zuverlässig'],
      'Stärken ohne Titel verworfen')
check(ab.get('highlights', [{}, {}])[1].get('icon') == '', 'Wort als Symbol verworfen')
check(ab.get('audience_de') == 'Unternehmen, Vereine', 'Zielgruppen ohne Doppelte')
prompt = json.dumps(CALLS[-1]['json'].get('messages'), ensure_ascii=False)
check('Wir-Form' in prompt and 'nie erfinden' in prompt and 'IT-Service für Firmen' in prompt,
      'Prompt: Form, kein Erfinden, Stichpunkte')
NEXT[:] = [chat_resp(json.dumps({**ans, 'bio_de': 'Kurz und knapp.', 'bio_en': 'Short.'}))]
rr = client.post('/api/ai/about', json={'mode': 'import', 'voice': 'ich',
                                        'source': {'de': 'Ein langer Über-mich-Text mit vielen Sätzen.'}}, **ING)
ab = (rr.get_json() or {}).get('about') or {}
check(rr.status_code == 200 and ab.get('bio_de') == 'Kurz und knapp.', 'Übernehmen liefert Kurzfassung fürs Profil')
prompt = json.dumps(CALLS[-1]['json'].get('messages'), ensure_ascii=False)
check('Ich-Form' in prompt and 'Über-mich-Text mit vielen' in prompt, 'Prompt: Profiltext und Ich-Form')
NEXT[:] = [chat_resp(json.dumps({'lead_de': 'Neu.', 'lead_en': 'New.', 'text_de': 'Text.', 'text_en': 'Text.'}))]
rr = client.post('/api/ai/about', json={'mode': 'rewrite', 'action': 'shorten',
                                        'current': {'lead_de': 'Alte Einleitung', 'text_de': 'Alter Text hier.'}}, **ING)
ab = (rr.get_json() or {}).get('about') or {}
check(rr.status_code == 200 and ab.get('lead_de') == 'Neu.' and 'highlights' not in ab,
      'Überarbeiten: nur Einleitung und Text')
check('Hälfte' in json.dumps(CALLS[-1]['json'].get('messages'), ensure_ascii=False), 'Prompt: Auftrag Kürzen')
check(client.post('/api/ai/about', json={'mode': 'create', 'notes': 'kurz'}, **ING).status_code == 400,
      'zu wenige Stichpunkte → invalid')
check(client.post('/api/ai/about', json={'mode': 'rewrite', 'action': 'custom',
                                         'current': {'text_de': 'Ein vorhandener Text.'}}, **ING).status_code == 400,
      'eigener Auftrag ohne Text → invalid')
check(client.post('/api/ai/about', json={'mode': 'kaputt'}, **ING).status_code == 400, 'unbekannter Modus → invalid')
check(client.post('/api/ai/about', json={'mode': 'create', 'notes': 'IT-Service für Firmen'}).status_code == 401,
      'ohne Anmeldung gesperrt')

print('Hilfe in der Suche')
app._ai_text_times.clear()
secs = app.help_search('Wie lege ich eine Weiterleitung an?')
check(any('System' in c['title'] for c in secs), f'Stichwortsuche findet System ({[c["title"] for c in secs][:3]})')
check(sum(len(c['text']) for c in secs) <= app.HELP_BUDGET + app.HELP_CHUNK_MAX * 2, 'Doku-Auszug bleibt im Budget')
check(not any('Was die Suche durchsucht' in c['title'] for c in app._help_chunks()), 'Abschnitt mit Beispielwörtern ausgelassen')
check(any('Inhalte' in c['title'] for c in app.help_search('Elemente auf der Homepage verschieben')[:1]),
      'Alltagswörter finden den Abschnitt über Synonyme')
check(app.help_search('How do I add a redirect?', lang='en'), 'englische Frage findet deutsche Doku')
# Auswahl durch die KI: Inhaltsverzeichnis rein, Nummern raus
toc = app._help_toc()
check(len(toc) > 20 and all(t and len(g) <= app.HELP_TOC_GIST for t, g in toc),
      f'Inhaltsverzeichnis mit Textanfang ({len(toc)} Einträge)')
check(not any('hilfe:aus' in g for _t, g in toc), 'Inhaltsverzeichnis ohne Steuerkommentare')
n_move = next(i for i, (t, _g) in enumerate(toc, 1) if 'verschieben' in t)
n_sys = next(i for i, (t, _g) in enumerate(toc, 1) if 'System' in t)
PICK_SYS = chat_resp(json.dumps({'sections': [str(n_sys)]}))
NEXT[:] = [chat_resp(json.dumps({'sections': [n_move, '0', '9999', 'x', str(n_move)]})),
           chat_resp(json.dumps({'found': 'ja', 'answer': 'Am Griff ziehen.', 'steps': [], 'targets': []}))]
d = client.post('/api/help/ask', json={'q': 'Kacheln umstellen'}, **ING).get_json() or {}
check(d.get('found') and 'verschieben' in (d.get('sections') or [{}])[0].get('title', ''),
      f'KI-Auswahl steht vorn, ungültige Nummern verworfen ({[s["title"] for s in d.get("sections", [])][:2]})')
pick_prompt = '\n'.join(str(m.get('content')) for m in CALLS[-2]['json'].get('messages'))
check(f'{n_move}: ' in pick_prompt and 'Kacheln umstellen' in pick_prompt, 'Prompt Auswahl: Verzeichnis und Frage')
NEXT[:] = [FakeResp(500, 'kaputt'),
           chat_resp(json.dumps({'found': 'ja', 'answer': 'Im Reiter System.', 'steps': [], 'targets': []}))]
d = client.post('/api/help/ask', json={'q': 'Wie lege ich eine Weiterleitung an?'}, **ING).get_json() or {}
check(d.get('found') and any('System' in s['title'] for s in d.get('sections', [])),
      'Auswahl gescheitert → Stichworttreffer reichen')
NEXT[:] = [PICK_SYS, chat_resp(json.dumps({'found': 'ja', 'answer': 'Im Reiter System unter Weiterleitungen.',
                                 'steps': ['Reiter System öffnen', 'Weiterleitung anlegen'],
                                 'targets': ['7', '99', '7']}))]
rr = client.post('/api/help/ask', json={'q': 'Wie lege ich eine Weiterleitung an?', 'lang': 'de',
                                        'targets': [{'id': '7', 'label': 'System › Weiterleitungen (301)'},
                                                    {'id': 'x', 'label': 'ZIELUNGUELTIG'}]}, **ING)
d = rr.get_json() or {}
check(rr.status_code == 200 and d.get('found') and d.get('targets') == ['7'],
      f'Antwort mit Sprungziel, fremde und doppelte IDs verworfen ({d.get("targets")})')
check(len(d.get('steps', [])) == 2 and d.get('sections'), 'Schritte und Quellen zurück')
prompt = '\n'.join(str(m.get('content')) for m in CALLS[-1]['json'].get('messages'))
check('7: System › Weiterleitungen' in prompt and 'ZIELUNGUELTIG' not in prompt and 'Weiterleitung' in prompt,
      'Prompt: Doku-Auszug und nur gültige Sprungziele')
NEXT[:] = [PICK_SYS, chat_resp(json.dumps({'found': 'nein', 'answer': 'Dazu steht nichts in der Doku.', 'steps': ['x'], 'targets': ['7']}))]
d = client.post('/api/help/ask', json={'q': 'Wie lege ich eine Weiterleitung an?',
                                       'targets': [{'id': '7', 'label': 'A'}]}, **ING).get_json() or {}
check(d.get('found') is False and not d.get('steps') and not d.get('targets'), 'nicht gefunden: keine Schritte, keine Ziele')
check(client.post('/api/help/ask', json={'q': 'x'}, **ING).status_code == 400, 'zu kurze Frage → invalid')
check(client.post('/api/help/ask', json={'q': 'Weiterleitung'}).status_code == 401, 'ohne Anmeldung gesperrt')
# eigenes Modell für die Hilfe
r = client.post('/api/ai/settings', json={'help_model': 'litellm/claude-haiku'}, **ING)
check(r.status_code == 200 and app._ai_help_model() == 'litellm/claude-haiku', 'Hilfe-Modell gespeichert')
NEXT[:] = [PICK_SYS, chat_resp(json.dumps({'found': 'ja', 'answer': 'Ok.', 'steps': [], 'targets': []}))]
client.post('/api/help/ask', json={'q': 'Weiterleitung anlegen'}, **ING)
check(CALLS[-1]['json'].get('model') == 'claude-haiku' and CALLS[-2]['json'].get('model') == 'claude-haiku',
      f'Hilfe nutzt eigenes Modell für Auswahl und Antwort ({CALLS[-1]["json"].get("model")})')
client.post('/api/ai/settings', json={'help_model': ''}, **ING)
check(app._ai_help_model() == app._ai_text_model(), 'leer = Textmodell')

print('Systemzustand')
row = next((r for r in app.health_checks() if r['id'] == 'ai'), {})
check(row.get('level') == 'ok' and 'LiteLLM' in row.get('detail', ''),
      f'KI-Zeile erkennt LiteLLM ({row})')

print('Bilder – Vorlagenbild')
NEXT[:] = [img_resp()]
data, _m, code, _d = app._gemini_generate_image('heller', model='litellm/flux-edit', ratio='3:2',
                                                ref=(PNG, 'image/png'))
sent = CALLS[-1]
check(data == PNG and sent['url'].endswith('/v1/images/edits'), 'mit Vorlage über /v1/images/edits')
check(sent['files']['image'][1] == PNG and sent['data']['size'] == '1536x1024'
      and sent['data']['model'] == 'flux-edit', 'Vorlage als Datei, Größe und Modell im Formular')

print('Bilder – Fehlerfälle')
NEXT[:] = [FakeResp(400, {'error': 'Your request was rejected by the safety system'})]
_d, _m, code, detail = app._gemini_generate_image('x', model='litellm/nano-banana', ratio='1:1')
check(code == 'refused' and 'safety' in detail, f'Absage → refused mit Grund ({code})')
NEXT[:] = [FakeResp(400, {'error': 'claude-haiku does not support image generation'})]
_d, _m, code, _d2 = app._gemini_generate_image('x', model='litellm/claude-haiku', ratio='1:1')
check(code == 'model_missing', f'Chat-Modell für Bilder → model_missing ({code})')
NEXT[:] = [FakeResp(200, {'data': [{'b64_json': ''}]})]
_d, _m, code, _d2 = app._gemini_generate_image('x', model='litellm/nano-banana', ratio='1:1')
check(code == 'empty', 'leere Antwort → empty')
usage = app._ai_usage_load()['months'][app.date.today().strftime('%Y-%m')]
row = usage.get('litellm/nano-banana') or {}
check(row.get('images') == 1 and row.get('cost_usd', 0) >= 0.039,
      f'Bild und Kosten gebucht ({row})')

print()
if FAILS:
    print(f'{len(FAILS)} Fehler')
    sys.exit(1)
print('alles ok')
