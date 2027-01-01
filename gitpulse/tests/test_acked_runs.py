"""Bestätigte Workflow-Fehler: bleiben still, bis der Workflow wieder grün war."""
import json

from test_security import gp  # noqa: F401

HA = {'headers': {'X-Ingress-Path': '/x'}, 'environ_base': {'REMOTE_ADDR': '172.30.32.2'}}
KEY = 'o/a|7|dev'


def setup(mod, *runs):
    mod._gh_cache['my_repos'] = [{'repo': 'o/a', 'runs': [
        {'id': i, 'workflow_id': 7, 'branch': b, 'conclusion': c} for i, b, c in runs]}]


def ack(mod, method='post', run_id=10, **kw):
    return getattr(mod.app.test_client(), method)('/api/workflow/ack', json={'repo': 'o/a', 'run_id': run_id}, **(kw or HA))


def test_ack_survives_restart_and_can_be_undone(gp):  # noqa: F811
    mod, data = gp
    setup(mod, (10, 'dev', 'failure'))
    assert ack(mod).status_code == 200
    assert json.loads((data / 'acked_runs.json').read_text()) == {KEY: 10}
    mod._gh_cache['acked_runs'] = {}
    mod.load_acked_runs()
    assert mod.app.test_client().get('/api/data', **HA).get_json()['acked_runs'] == {KEY: 10}
    assert ack(mod, 'delete').status_code == 200
    assert mod._gh_cache['acked_runs'] == {}


def test_ack_ends_only_when_green_again(gp):  # noqa: F811
    mod, _ = gp
    setup(mod, (10, 'dev', 'failure'), (9, 'dev', 'success'))
    ack(mod)
    for runs, kept in [
        ([(11, 'dev', 'failure'), (10, 'dev', 'failure'), (9, 'dev', 'success')], True),   # wieder rot, grün war davor
        ([(12, 'main', 'success'), (11, 'dev', 'failure')], True),                          # grün auf anderem Branch
        ([(13, 'dev', 'failure'), (12, 'dev', 'success')], False),                          # zwischendurch grün
    ]:
        setup(mod, *runs)
        mod._prune_acked_runs()
        assert (KEY in mod._gh_cache['acked_runs']) is kept


def test_ack_rejects_strangers_and_unknown_runs(gp):  # noqa: F811
    mod, _ = gp
    setup(mod, (10, 'dev', 'failure'))
    assert ack(mod, environ_base={'REMOTE_ADDR': '192.168.178.20'}).status_code == 401
    assert ack(mod, run_id=99).status_code == 404
    assert mod._gh_cache['acked_runs'] == {}
