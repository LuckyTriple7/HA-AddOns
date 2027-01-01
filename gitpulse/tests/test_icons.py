"""Ein unbekannter Icon-Name fiele sonst nicht auf: Jinja rendert ihn leer."""
import pathlib
import re

TPL = pathlib.Path(__file__).parent.parent / 'templates'


def test_every_used_icon_exists():
    known = set(re.findall(r"^\s*'([\w-]+)':", (TPL / '_icons.html').read_text(encoding='utf-8'), re.M))
    for page in ('index.html', 'login.html'):
        calls = re.findall(r"\bic\(([^)]*)\)", (TPL / page).read_text(encoding='utf-8'))
        used = {n for c in calls for n in re.findall(r"^'([\w-]+)'", c)}
        assert used and len(calls) == len([c for c in calls if c.startswith("'")]), page
        assert not used - known, (page, used - known)
