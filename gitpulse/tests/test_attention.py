"""Die Übersicht muss das Dringende oben zeigen und darf nichts verschlucken."""
import json
import pathlib
import shutil
import subprocess

import pytest

HTML = (pathlib.Path(__file__).resolve().parent.parent / 'templates' / 'index.html').read_text(encoding='utf-8')
CODE = HTML[HTML.index('  const _runActive = run'):HTML.index('  // Von der Übersicht zum Eintrag')]

STUBS = '''
const T = new Proxy({ att_sev: {} }, { get: (o, k) => o[k] || String(k) });
const safeJsArg = v => JSON.stringify(String(v));
const cmtUnread = it => it.comments_new || 0;
const _issIsNew = (repo, it) => !!it.fresh;
const _secSevOrder = ['critical','high','medium','low','unknown'];
const _secSevOf = (a, k) => k === 'secret_scanning' ? 'critical' : a.severity;
let _sync = { dev: 'dev', main: 'main', repos: [{ repo: 'o/a', ahead_by: 3, behind_by: 0 }] };
'''


def attention(repo, **data):
    if not shutil.which('node'):
        pytest.skip('node fehlt')
    repo = {'repo': 'o/a', 'name': 'a', 'default_branch': 'main', **repo}
    js = STUBS + CODE + f'console.log(JSON.stringify(attention({json.dumps({"my_repos": [repo], **data})})))'
    out = subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=30, check=True).stdout
    return [(x['lvl'], x['title'], x['act'][0]) for x in json.loads(out)]


def run(wf, conclusion, branch='dev', status='completed'):
    return {'id': 1, 'workflow_id': wf, 'name': f'wf{wf}', 'branch': branch, 'status': status, 'conclusion': conclusion, 'updated': '2027-01-01'}


def pr(n, **kw):
    return {'number': n, 'title': 't', 'updated': '2027-01-01', 'mergeable': 'clean', 'ci': {'state': 'success'}, **kw}


AHEAD = (1, 'att_ahead_many', 'att_make_pr')


def test_only_current_failures_on_main_branches():
    runs = [
        run(1, 'skipped'), run(1, 'failure'),                         # übersprungen verdeckt den Fehler nicht
        run(2, 'success'), run(2, 'failure'),                         # schon wieder grün
        run(3, None, status='in_progress'), run(3, 'failure'),        # neuer Versuch läuft
        run(4, 'failure', branch='feature'),                          # PR-Branch, steht beim PR
        run(5, 'failure'),                                            # Workflow abgeschaltet
    ]
    workflows = [{'id': i, 'state': 'active'} for i in (1, 2, 3, 4)] + [{'id': 5, 'state': 'disabled_manually'}]
    assert attention({'runs': runs, 'workflows': workflows}) == [(3, 'att_run_failed', 'btn_rerun'), AHEAD]


def test_pull_requests_offer_the_right_action():
    pulls = [
        pr(1), pr(2, comments_new=1), pr(3, mergeable='dirty', user='dependabot[bot]'), pr(4, ci={'state': 'failure'}),
        pr(5, draft=True), pr(6, ci={'state': 'pending'}), pr(7, mergeable='blocked', review_state='pending'), pr(8, head='dev', mergeable='unknown'),
    ]
    assert attention({'pulls': pulls}) == [
        (2, '#1 t', 'btn_merge'), (2, '#2 t', 'att_read'), (2, '#3 t', 'btn_dependabot_rebase'), (2, '#4 t', 'att_view'),
        (1, '#7 t', 'att_view'), (1, '#8 t', 'att_view'),             # PR von dev ist offen: kein Hinweis auf den Vorsprung
    ]


def test_urgent_first_and_nothing_lost():
    repo = {
        'meta_ok': False, 'runs': [run(1, 'failure')],
        'security': {'dependabot': [{'severity': 'high', 'summary': 'Lücke'}]},
        'issues': [{'number': 9, 'title': 'neu', 'user': 'x', 'fresh': True}, {'number': 8, 'title': 'alt', 'user': 'x'}],
        'closed_pulls': [pr(3, comments_new=2)],
    }
    act = {'prs': [pr(20, repo='x/y'), pr(21, repo='x/y', mergeable='dirty')], 'review_prs': [pr(22, repo='x/z')]}
    got = attention(repo, my_activity=act, new_releases=[{'repo': 'x/r', 'tag': 'v1', 'date': '2026-12-31'}])
    assert [x[0] for x in got] == [3, 3, 3, 2, 2, 2, 2, 1, 1]
    assert got[:3] == [(3, 'att_repo_gone', 'att_settings'), (3, 'Lücke', 'att_view'), (3, 'att_run_failed', 'btn_rerun')]
    titles = {x[1] for x in got}
    assert {'#9 neu', '#3 t', '#21 t', '#22 t', 'x/r v1'} <= titles and not {'#8 alt', '#20 t'} & titles


def test_secret_outranks_and_empty_is_empty():
    assert attention({'security': {'secret_scanning': [{'type': 'Token'}], 'code_scanning': [{'severity': 'low'}]}})[0] == (3, 'att_sec_many', 'att_view')
    assert attention({'pulls': [pr(1, head='dev', draft=True)]}) == []


def test_acknowledged_workflow_steps_aside_per_branch():
    runs = [run(1, 'failure'), run(1, 'failure', branch='main')]
    got = attention({'runs': runs}, acked_runs={'o/a|1|dev': 1})
    assert got == [(3, 'att_run_failed', 'btn_rerun'), AHEAD, (0, 'att_run_failed', 'att_unack')]


def test_failures_older_than_the_limit_are_left_out():
    runs = [{**run(1, 'failure'), 'updated': '2020-01-01T00:00:00Z'}, {**run(2, 'failure'), 'updated': '2999-01-01T00:00:00Z'}]
    assert len(attention({'runs': runs}, failed_days=0)) == 3
    assert attention({'runs': runs}, failed_days=7) == [(3, 'att_run_failed', 'btn_rerun'), AHEAD]
