"""Anmeldung am LAN-Port: Ingress-Header und X-Forwarded-For dürfen nur vom
Supervisor bzw. einem eingetragenen Proxy kommen."""
import json
import os
import sys
import tempfile

import pytest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
_DATA = tempfile.mkdtemp(prefix='ntb-auth-')
os.environ['NETTOOLBOX_BASE'] = HERE
os.environ['NETTOOLBOX_DATA'] = _DATA
os.environ['NETTOOLBOX_OPTIONS'] = _DATA

import app  # noqa: E402
from flask import jsonify, request  # noqa: E402

LAN = '192.168.1.50'


def _options(**extra):
    with open(os.path.join(_DATA, 'options.json'), 'w', encoding='utf-8') as f:
        json.dump(dict({'username': 'admin', 'password': 'x123456789'}, **extra), f)
    app._config_mtime = 0.0


@pytest.fixture
def client():
    _options()
    if '_ip' not in app.app.view_functions:
        app.app.add_url_rule('/_ip', '_ip', lambda: jsonify(ip=request.remote_addr))
    return app.app.test_client()


def test_ingress_header_from_lan_does_not_log_in(client):
    r = client.get('/api/settings', headers={'X-Ingress-Path': '/x'},
                   environ_base={'REMOTE_ADDR': LAN})
    assert r.status_code == 401


def test_ingress_header_from_supervisor_counts_as_ingress(client):
    r = client.get('/x/api/settings', headers={'X-Ingress-Path': '/x'},
                   environ_base={'REMOTE_ADDR': app.SUPERVISOR_IP})
    assert r.status_code == 200


def test_forwarded_for_ignored_from_untrusted_peer(client):
    r = client.get('/_ip', headers={'X-Forwarded-For': '1.2.3.4'},
                   environ_base={'REMOTE_ADDR': LAN})
    assert r.get_json()['ip'] == LAN


def test_forwarded_for_used_from_trusted_proxy(client):
    _options(trusted_proxies='192.168.1.0/24, kaputt, 0.0.0.0/0')
    r = client.get('/_ip', headers={'X-Forwarded-For': '1.2.3.4'},
                   environ_base={'REMOTE_ADDR': LAN})
    assert r.get_json()['ip'] == '1.2.3.4'
    # /0 und Unsinn werden verworfen, nicht jeder wird zum Proxy.
    assert [str(n) for n in app.trusted_proxies('kaputt 0.0.0.0/0 10.0.0.1')] == ['10.0.0.1/32']
