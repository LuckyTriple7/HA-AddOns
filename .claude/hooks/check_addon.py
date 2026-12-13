"""Prüft Add-ons vor `git commit`: Dockerfile-COPY und DE/EN-Schlüssel.

Aufruf durch Claude Code (PreToolUse, JSON auf stdin) oder von Hand:
    python .claude/hooks/check_addon.py mypage tuiwatch   (ohne Namen: alle)
"""
import fnmatch
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # shortcut: ohne PyYAML bleiben translations/*.yaml ungeprüft
    yaml = None

ROOT = Path(__file__).resolve().parents[2]


def missing_copies(addon):
    """Module, die ein kopiertes Modul importiert, die aber nicht ins Image kommen."""
    text = (addon / 'Dockerfile').read_text(encoding='utf-8').replace('\\\n', ' ')
    sources = []
    for line in re.findall(r'^\s*(?:COPY|ADD)\s+(.+)$', text, re.M):
        if '--from=' not in line:
            sources += [s.removeprefix('./') for s in re.findall(r'[^\s"\[\],]+', line)[:-1]]
    modules = {p.name: p for p in addon.glob('*.py')}
    copied = {n for n in modules if any(s in ('', '.') or fnmatch.fnmatch(n, s) for s in sources)}
    code = '\n'.join(modules[n].read_text(encoding='utf-8') for n in copied)
    return sorted(
        n for n in modules.keys() - copied
        if re.search(rf'^\s*(?:from\s+{re.escape(n[:-3])}\b|import\s+[^#\n]*\b{re.escape(n[:-3])}\b)', code, re.M))


def keys(node, prefix=''):
    if not isinstance(node, dict) or not node:
        return {prefix}
    return {k for name, value in node.items() for k in keys(value, f'{prefix}.{name}' if prefix else str(name))}


def only_in(a, b):
    """Schlüssel aus a ohne Gegenstück in b. Ein leerer Block `{}` gilt als bewusst leer."""
    return {k for k in a - b
            if not any(k.startswith(o + '.') or o.startswith(k + '.') for o in b - a)}


def language_problems(addon):
    for folder, ext, load in (('locales', 'json', json.loads),
                              ('translations', 'yaml', yaml and yaml.safe_load)):
        files = [addon / folder / f'{lang}.{ext}' for lang in ('de', 'en')]
        if not load or not any(f.exists() for f in files):
            continue
        found = []
        for f in files:
            try:
                found.append(keys(load(f.read_text(encoding='utf-8'))))
            except (OSError, ValueError, yaml.YAMLError if yaml else ValueError) as e:
                yield f'{f.relative_to(ROOT).as_posix()} nicht lesbar: {e}'
        if len(found) == 2:
            for lang, diff in (('en', only_in(*found)), ('de', only_in(*found[::-1]))):
                if diff:
                    yield f'{addon.name}/{folder}/{lang}.{ext}: es fehlen {", ".join(sorted(diff)[:15])}'


def problems(addon):
    for name in missing_copies(addon):
        yield f'{addon.name}/Dockerfile: COPY für {name} fehlt'
    yield from language_problems(addon)


def main():
    sys.stderr.reconfigure(encoding='utf-8')
    addons = {p.parent.name: p.parent for p in ROOT.glob('*/Dockerfile')}
    names = set(sys.argv[1:]) or set(addons)
    if sys.argv[1:] == ['--hook']:
        command = json.loads(sys.stdin.buffer.read())['tool_input']['command']
        staged = subprocess.run(['git', 'diff', '--cached', '--name-only'], cwd=ROOT,
                                capture_output=True, text=True, encoding='utf-8').stdout
        # `git add x && git commit` in einem Befehl: dann ist x hier noch nicht vorgemerkt.
        names = {line.split('/')[0] for line in staged.splitlines()}
        names |= {n for n in addons if re.search(rf'(?<![\w-]){re.escape(n)}(?![\w-])', command)}
    found = [p for n in sorted(names & addons.keys()) for p in problems(addons[n])]
    if found:
        print('Vor dem Commit beheben:\n- ' + '\n- '.join(found), file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
