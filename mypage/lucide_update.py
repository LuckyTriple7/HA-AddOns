#!/usr/bin/env python3
"""Lucide-Symbole für MyPage aufbereiten (nur beim Entwickeln, läuft nicht im Add-on).

Aufruf:  npm pack lucide-static && tar xzf lucide-static-*.tgz
         python3 lucide_update.py package/

Schreibt nach static/lucide/:
  sprite.svg  – alle Symbole, IDs mit Präfix „lu-“ (kollidiert nicht mit den Admin-Icons „i-…“)
  index.json  – {"v": Version, "icons": {name: "suchwort suchwort …"}} für die Suche im Admin
  LICENSE     – Lizenztext (ISC + MIT für die von Feather übernommenen Symbole), Pflicht
"""
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else 'package')
dst = Path(__file__).resolve().parent / 'static' / 'lucide'
dst.mkdir(parents=True, exist_ok=True)

version = json.loads((src / 'package.json').read_text(encoding='utf-8'))['version']
sprite = (src / 'sprite.svg').read_text(encoding='utf-8')
syms = re.findall(r'<symbol id="([a-z0-9-]+)" viewBox="0 0 24 24">(.*?)</symbol>', sprite, re.S)
if len(syms) < 1000:
    sys.exit(f'nur {len(syms)} Symbole gefunden – Format geändert?')
tags = json.loads((src / 'tags.json').read_text(encoding='utf-8'))

out = [f'<!-- lucide-static v{version} - ISC, siehe LICENSE -->',
       '<svg xmlns="http://www.w3.org/2000/svg"><defs>']
for name, body in syms:
    body = re.sub(r'\s*\n\s*', '', body).replace(' />', '/>')
    out.append(f'<symbol id="lu-{name}" viewBox="0 0 24 24">{body}</symbol>')
out.append('</defs></svg>')
(dst / 'sprite.svg').write_text('\n'.join(out) + '\n', encoding='utf-8')

index = {name: ' '.join(dict.fromkeys(t.lower() for t in tags.get(name, []))) for name, _ in syms}
(dst / 'index.json').write_text(json.dumps({'v': version, 'icons': index}, ensure_ascii=False,
                                           separators=(',', ':')), encoding='utf-8')
(dst / 'LICENSE').write_text((src / 'LICENSE').read_text(encoding='utf-8'), encoding='utf-8')
print(f'lucide {version}: {len(syms)} Symbole → {dst}')
