"""Ein neu hinzugefügtes Repo bringt seinen Bestand still mit, erst danach wird gemeldet."""
import json
import shutil
import subprocess

import pytest

from test_attention import HTML
from test_security import gp  # noqa: F401


def repo(name, prs=(), issues=(), runs=(), meta_ok=True):
    item = lambda n: {'number': n, 'title': 't', 'user': 'x', 'url': '#', 'updated': ''}  # noqa: E731
    return {'repo': name, 'name': name[2:], 'fetched_at': 0, 'meta_ok': meta_ok, 'stars': 0, 'forks': 0, 'watchers': 0,
            'open_prs': len(prs), 'open_issues': len(issues), 'pulls': [item(n) for n in prs], 'issues': [item(n) for n in issues],
            'runs': [{'id': i, 'name': 'w', 'url': '#', 'conclusion': c, 'status': ''} for i, c in runs]}


A = repo('o/a')
OLD = {'prs': [1, 2], 'issues': [3], 'runs': [(11, None), (10, 'failure')]}
NEW = {'prs': [1, 2, 4], 'issues': [3, 5], 'runs': [(12, None), (11, 'success'), (10, 'failure')]}


def test_server_reports_only_what_comes_after(gp, monkeypatch):  # noqa: F811
    mod, _ = gp
    sent = []
    monkeypatch.setattr(mod.http, 'get', lambda *a, **k: (_ for _ in ()).throw(ConnectionError('kein Netz im Test')))
    monkeypatch.setattr(mod, '_check_token_cached', lambda t: (True, '', ''))
    monkeypatch.setattr(mod, '_check_comment_updates', lambda *a: [])
    monkeypatch.setattr(mod, '_tg_em', lambda *a, **k: sent.append(a[5]))

    def poll(*repos):
        sent.clear()
        by_name = {r['repo']: r for r in json.loads(json.dumps(repos))}
        monkeypatch.setattr(mod, '_fetch_repo_data', lambda name, *a: by_name[name])
        mod._do_poll_once({'my_repos': list(by_name), 'watch_repos': []}, 't')
        return sorted(sent)

    assert poll(A) == ['startup']
    assert poll(A, repo('o/b', **OLD)) == []
    assert poll(A, repo('o/b', **NEW)) == ['new_issue', 'new_pr', 'workflow_completed', 'workflow_started']
    poll(A)
    assert poll(A, repo('o/b', prs=[6, 7])) == []                  # entfernt und später wieder hinzugefügt
    assert poll(A, repo('o/c', meta_ok=False)) == []               # erster Abruf misslungen
    assert poll(A, repo('o/c', **OLD)) == []


def test_browser_reports_only_what_comes_after():
    if not shutil.which('node'):
        pytest.skip('node fehlt')
    code = HTML[HTML.index('  function _fireBrowserNotifs(data) {'):HTML.index('  // Legacy-Alias')]
    steps = [[A], [A, repo('o/c', meta_ok=False)], [A, repo('o/b', **OLD), repo('o/c', **OLD)], [A, repo('o/b', **NEW), repo('o/c', **OLD)]]
    js = '''let sent = [], _bn_first = true;
const _bn_prs = {}, _bn_issues = {}, _bn_runs = {}, _bn_stars = {}, _bn_forks = {}, _bn_sec = {}, _bn_act_prs = new Set(), _bn_act_iss = new Set();
const _bnNotif = () => ({}), _bn = k => k, _fireBN = title => sent.push(title);
''' + code + f'''console.log(JSON.stringify({json.dumps(steps)}.map(my_repos => {{ sent = []; _fireBrowserNotifs({{ my_repos }}); return sent.sort(); }})));'''
    out = subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30, check=True).stdout
    assert json.loads(out) == [[], [], [], ['bn_new_issue', 'bn_new_pr', 'bn_run_done', 'bn_run_started']]
