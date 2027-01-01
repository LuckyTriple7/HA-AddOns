"""Einstellungen „Tage zurück“ und „Geladene Läufe je Repo“."""
import pytest

from test_security import gp  # noqa: F401

HA = {'headers': {'X-Ingress-Path': '/x'}, 'environ_base': {'REMOTE_ADDR': '172.30.32.2'}}


def save(mod, **data):
    return mod.app.test_client().post('/api/gitpulse-settings', json=data, **HA)


def test_settings_are_checked_and_shown(gp):  # noqa: F811
    mod, _ = gp
    get = lambda path: mod.app.test_client().get(path, **HA).get_json()  # noqa: E731
    assert (get('/api/gitpulse-settings')['run_limit'], get('/api/data')['failed_days']) == (25, 0)
    assert save(mod, failed_days='14', run_limit='25').status_code == 200
    assert get('/api/data')['failed_days'] == 14
    assert mod.load_gitpulse_settings()['run_limit'] == 0          # unverändert: Add-on-Option gilt weiter
    assert save(mod, run_limit='100').status_code == 200
    assert mod._run_limit({'workflow_run_limit': 25}) == 100


@pytest.mark.parametrize('bad', [{'failed_days': '-1'}, {'failed_days': ''}, {'run_limit': '0'}, {'run_limit': '501'}, {'run_limit': '2.5'}])
def test_bad_numbers_change_nothing(gp, bad):  # noqa: F811
    mod, _ = gp
    r = save(mod, main_branch='x', **bad)
    assert (r.status_code, r.get_json()['error']) == (400, 'invalid_number')
    assert mod.load_gitpulse_settings()['main_branch'] == 'main'


def test_more_runs_load_at_once_without_old_news(gp, monkeypatch):  # noqa: F811
    mod, _ = gp
    ids = list(range(1000, 700, -1))
    sent = []

    def gh(path, token, params=None, **kw):
        if not path.endswith('/actions/runs'):
            return {'full_name': 'o/a'} if path == '/repos/o/a' else None
        n, page = params['per_page'], params['page']
        return {'workflow_runs': [{'id': i, 'name': 'w', 'status': 'completed', 'conclusion': 'failure', 'html_url': '#', 'created_at': ''}
                                  for i in ids[(page - 1) * n:page * n]]}
    monkeypatch.setattr(mod, '_gh_get', gh)
    monkeypatch.setattr(mod.http, 'get', lambda *a, **k: (_ for _ in ()).throw(ConnectionError('kein Netz im Test')))
    monkeypatch.setattr(mod, '_check_token_cached', lambda t: (True, '', ''))
    monkeypatch.setattr(mod, '_tg_em', lambda *a, **k: sent.append(a[5]))
    cfg = {'my_repos': ['o/a'], 'watch_repos': []}
    loaded = lambda: [r['id'] for r in mod._gh_cache['my_repos'][0]['runs']]  # noqa: E731

    mod._do_poll_once(cfg, 't')
    assert loaded() == ids[:25]
    sent.clear()
    save(mod, run_limit='150')
    ids.insert(0, 1001)
    mod._do_poll_once(cfg, 't')
    assert loaded() == ids[:150]                                   # lückenlos über die Seitengrenze
    assert sent == ['workflow_completed']                          # nur der neue Lauf


def test_new_repo_loads_all_runs_at_once(gp, monkeypatch):  # noqa: F811
    mod, _ = gp
    asked = []

    def fetch(repo, token, limit):
        asked.append((repo, limit))
        return {'repo': repo, 'name': repo, 'open_prs': 0, 'open_issues': 0, 'fetched_at': 0,
                'runs': [{'id': i, 'name': 'w', 'url': '#', 'status': 'completed', 'conclusion': 'success'} for i in range(900, 900 - limit, -1)]}
    monkeypatch.setattr(mod, '_fetch_repo_data', fetch)
    monkeypatch.setattr(mod.http, 'get', lambda *a, **k: (_ for _ in ()).throw(ConnectionError('kein Netz im Test')))
    monkeypatch.setattr(mod, '_check_token_cached', lambda t: (True, '', ''))
    save(mod, run_limit='100')
    mod._do_poll_once({'my_repos': ['o/a'], 'watch_repos': []}, 't')
    # Ein Webhook hat das neue Repo schon mit 50 Läufen in den Cache gelegt
    mod._gh_cache['my_repos'].append(fetch('o/b', 't', 50))
    asked.clear()
    for _ in range(2):
        mod._do_poll_once({'my_repos': ['o/a', 'o/b'], 'watch_repos': []}, 't')
    assert sorted(asked[:2]) == [('o/a', 50), ('o/b', 100)] and sorted(asked[2:]) == [('o/a', 50), ('o/b', 50)]
    assert [[r['id'] for r in rd['runs']] for rd in mod._gh_cache['my_repos']] == [list(range(900, 800, -1))] * 2
