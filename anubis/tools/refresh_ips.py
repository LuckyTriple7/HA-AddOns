#!/usr/bin/env python3
"""Frischt die IP-Bereiche in policy.*.yaml aus den offiziellen Listen der Anbieter auf.

Aufruf: python3 tools/refresh_ips.py — danach `git diff` ansehen und test_policies.py laufen lassen.
shortcut: läuft nur von Hand, die Listen veralten zwischen zwei Releases. Als
geplanten Workflow einrichten, wenn das in der Praxis Bots aussperrt.
"""
import ipaddress
import json
import re
import urllib.request
from pathlib import Path

SOURCES = {
    'googlebot': 'https://developers.google.com/static/crawling/ipranges/common-crawlers.json',
    'bingbot': 'https://www.bing.com/toolbox/bingbot.json',
    'qwantbot': 'https://help.qwant.com/wp-content/uploads/sites/latest/qwantbot.json',
    'mojeekbot': 'https://www.mojeek.com/mojeekbot.json',
    'common-crawl': 'https://index.commoncrawl.org/ccbot.json',
    'openai-gptbot': 'https://openai.com/gptbot.json',
    'openai-searchbot': 'https://openai.com/searchbot.json',
    'openai-chatgpt-user': 'https://openai.com/chatgpt-user.json',
    'perplexitybot': 'https://www.perplexity.com/perplexitybot.json',
    'perplexity-user': 'https://www.perplexity.com/perplexity-user.json',
    'mistral-mistralai-user': 'https://mistral.ai/mistralai-user-ips.json',
    'anthropic-claude': 'https://claude.com/crawling/bots.json',
}


def fetch(url: str) -> list[str]:
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        prefixes = json.load(r)['prefixes']
    nets = {ipaddress.ip_network(p.get('ipv4Prefix') or p['ipv6Prefix'], strict=False)
            for p in prefixes}
    # Eine fehlerhafte Liste darf die Prüfung nicht für das halbe Netz abschalten.
    if not nets or any(n.prefixlen < (12 if n.version == 4 else 32) for n in nets):
        raise ValueError(f'unplausible IP-Liste: {url}')
    return [str(n) for n in sorted(nets, key=lambda n: (n.version, n))]


def main() -> None:
    lists = {name: fetch(url) for name, url in SOURCES.items()}
    for path in sorted(Path(__file__).resolve().parent.parent.glob('policy.*.yaml')):
        text = path.read_text(encoding='utf-8')
        for name, nets in lists.items():
            block = '    remote_addresses:\n' + ''.join(f'      - {n}\n' for n in nets)
            # Vom Regelnamen bis zum Ende seiner Adressliste (nächste Zeile mit ≤ 2 Leerzeichen)
            text, n = re.subn(
                rf'(?m)(^  - name: {re.escape(name)}\n(?:    (?!remote_addresses).*\n)*)'
                r'    remote_addresses:.*\n(?:      .*\n)*',
                lambda m, block=block: m[1] + block, text)
            if n:
                print(f'{path.name}: {name} ({len(nets)} Bereiche)')
        path.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    main()
