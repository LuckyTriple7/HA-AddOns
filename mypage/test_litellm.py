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


class FakeResp:
    def __init__(self, status=200, body=None, headers=None):
        self.status_code = status
        self._body = body if body is not None else {}
        self.headers = headers or {}
        self.text = json.dumps(self._body) if not isinstance(self._body, str) else self._body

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
    {'model_name': 'dall-e-3', 'model_info': {'mode': 'image_generation'}},
    {'model_name': 'text-embed', 'model_info': {'mode': 'embedding'}},
    {'model_name': 'openrouter/perplexity/sonar', 'model_info': {}},
]}

CALLS: list[dict] = []
NEXT: list[FakeResp] = []


def fake_get(url, headers=None, timeout=None):
    CALLS.append({'method': 'GET', 'url': url, 'headers': headers})
    if url.endswith('/v1/model/info'):
        return FakeResp(200, MODEL_INFO)
    return FakeResp(404, {})


def fake_post(url, headers=None, json=None, timeout=None):
    CALLS.append({'method': 'POST', 'url': url, 'headers': headers, 'json': json})
    return NEXT.pop(0)


def chat_resp(content, cost='0.0123', finish='stop'):
    return FakeResp(200, {'choices': [{'message': {'content': content}, 'finish_reason': finish}],
                          'usage': {'prompt_tokens': 100, 'completion_tokens': 50}},
                    {'x-litellm-response-cost': cost} if cost else {})


lc.requests.get = fake_get
lc.requests.post = fake_post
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
check(not app.gemini_image_enabled(), 'Bilder bleiben ohne Gemini aus')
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

print()
if FAILS:
    print(f'{len(FAILS)} Fehler')
    sys.exit(1)
print('alles ok')
