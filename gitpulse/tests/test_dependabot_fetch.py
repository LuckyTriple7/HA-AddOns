"""Dependabot-Abruf: ein fehlgeschlagener Abruf darf nie als „0 Alarme“ erscheinen.

Aufruf: python -m pytest gitpulse/tests
"""
import pytest

from test_security import gp  # noqa: F401  (Fixture)

ALERT = {'number': 1, 'security_advisory': {'severity': 'high'}, 'security_vulnerability': {'package': {'name': 'zod'}}}


class Resp:
    def __init__(self, status, body=None, headers=None):
        self.status_code, self._body, self.headers = status, body, headers or {}

    def json(self):
        return self._body


def fetch(gp, monkeypatch, *pages):
    mod, _ = gp
    pages = list(pages)

    def fake_get(url, **kw):
        if '/dependabot/alerts' not in url:
            return Resp(404, {'message': 'Not Found'})
        p = pages.pop(0)
        if isinstance(p, Exception):
            raise p
        return p

    monkeypatch.setattr(mod.http, 'get', fake_get)
    return mod._fetch_security_alerts('o/r', 'tok')


def test_alerts_listed(gp, monkeypatch):
    sec = fetch(gp, monkeypatch, Resp(200, [ALERT]))
    assert len(sec['dependabot']) == 1 and sec['dependabot_access'] is True and sec['dependabot_error'] == ''


@pytest.mark.parametrize('msg', ['Dependabot alerts are disabled for this repository.',
                                 'Dependabot alerts are not available for archived repositories.'])
def test_disabled_is_quiet(gp, monkeypatch, msg):
    sec = fetch(gp, monkeypatch, Resp(403, {'message': msg}))
    assert sec['dependabot_access'] is None and sec['dependabot_error'] == ''


def test_missing_permission_shows_lock(gp, monkeypatch):
    sec = fetch(gp, monkeypatch, Resp(403, {'message': 'Resource not accessible by personal access token'}))
    assert sec['dependabot_access'] is False and sec['dependabot_error'] == ''


@pytest.mark.parametrize('status', [401, 404, 500])
def test_http_error_is_reported(gp, monkeypatch, status):
    sec = fetch(gp, monkeypatch, Resp(status, {}))
    assert sec['dependabot'] == [] and sec['dependabot_error'] == f'HTTP {status}'


def test_broken_next_page_is_reported(gp, monkeypatch):
    first = Resp(200, [ALERT], {'Link': '<https://api.github.com/repos/o/r/dependabot/alerts?after=a>; rel="next"'})
    sec = fetch(gp, monkeypatch, first, Resp(502, {}))
    assert sec['dependabot_error'] == 'HTTP 502 (Folgeseite)'


def test_network_error_is_reported(gp, monkeypatch):
    sec = fetch(gp, monkeypatch, ConnectionError('weg'))
    assert sec['dependabot_error'] == 'ConnectionError'
