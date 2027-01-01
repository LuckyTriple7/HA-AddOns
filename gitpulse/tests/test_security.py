"""Anmeldung, Ingress-Vertrauen und atomares Schreiben.

Aufruf: python -m pytest gitpulse/tests
"""
import importlib
import json
import os
import sys
import tempfile
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent.parent


@pytest.fixture()
def gp(monkeypatch):
    data = tempfile.mkdtemp()
    Path(data, 'options.json').write_text(json.dumps({'username': 'admin', 'password': 'geheim123'}))
    monkeypatch.setenv('GITPULSE_BASE', str(HERE))
    monkeypatch.setenv('GITPULSE_DATA', data)
    sys.path.insert(0, str(HERE))
    sys.modules.pop('app', None)
    mod = importlib.import_module('app')
    mod.app.testing = True
    yield mod, Path(data)
    sys.path.remove(str(HERE))


def test_ingress_header_from_lan_needs_login(gp):
    mod, _ = gp
    c = mod.app.test_client()
    r = c.get('/api/data', headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '192.168.178.20'})
    assert r.status_code in (302, 401)


def test_ingress_header_from_supervisor_passes(gp):
    mod, _ = gp
    c = mod.app.test_client()
    r = c.get('/api/data', headers={'X-Ingress-Path': '/x'}, environ_base={'REMOTE_ADDR': '172.30.32.2'})
    assert r.status_code == 200


@pytest.mark.parametrize('query', ['', '?next=https://example.com/', '?next=//example.com/'])
def test_set_lang_stays_behind_ingress(gp, query):
    mod, _ = gp
    c = mod.app.test_client()
    r = c.get('/set-lang/en' + query, headers={'X-Ingress-Path': '/api/hassio_ingress/abc'},
              environ_base={'REMOTE_ADDR': '172.30.32.2'})
    assert r.headers['Location'] == '/api/hassio_ingress/abc/'


def test_forwarded_for_does_not_change_client_ip(gp):
    mod, _ = gp
    c = mod.app.test_client()
    for i in range(mod.RATE_LIMIT_MAX):
        c.post('/login', data={'username': 'admin', 'password': 'falsch'},
               headers={'X-Forwarded-For': f'10.0.0.{i}', 'CF-Connecting-IP': f'10.1.0.{i}'},
               environ_base={'REMOTE_ADDR': '192.168.178.20'})
    assert mod.is_rate_limited('192.168.178.20')


def test_default_password_blocks_direct_login(gp):
    mod, data = gp
    Path(data, 'options.json').write_text(json.dumps({'username': 'admin', 'password': 'secret'}))
    mod._config_mtime = 0
    c = mod.app.test_client()
    r = c.post('/login', data={'username': 'admin', 'password': 'secret'},
               environ_base={'REMOTE_ADDR': '192.168.178.20'})
    assert r.status_code == 200 and 'session' not in r.headers.get('Set-Cookie', '')


def test_correct_password_logs_in(gp):
    mod, _ = gp
    c = mod.app.test_client()
    r = c.post('/login', data={'username': 'admin', 'password': 'geheim123'},
               environ_base={'REMOTE_ADDR': '192.168.178.20'})
    assert r.status_code == 302 and 'session=' in r.headers.get('Set-Cookie', '')


def test_write_json_is_atomic(gp, monkeypatch):
    mod, data = gp
    target = str(data / 'x.json')
    mod._write_json(target, {'a': 1})
    monkeypatch.setattr(mod.json, 'dump', lambda *a, **k: (_ for _ in ()).throw(OSError('voll')))
    with pytest.raises(OSError):
        mod._write_json(target, {'a': 2})
    assert json.loads(Path(target).read_text()) == {'a': 1}
    assert not [f for f in os.listdir(data) if f.endswith('.tmp')]
