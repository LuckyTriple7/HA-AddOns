#!/usr/bin/env python3
"""Rechnet die Regeldateien wie Anubis durch: die erste passende Regel entscheidet.

Fängt ab, was bis 0.1.5.1 schiefging: feste Versionsnummern in den Kennungen und
die DENY-Sammel-Regel vor den ALLOW-Regeln. Aufruf: python3 test_policies.py
"""
import ipaddress
import re
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
OAI = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; {}'
PPLX = 'Mozilla/5.0 (compatible; {}/1.0; +https://perplexity.ai/{})'
# Kennungen aus der Doku der Anbieter (14.12.2026): Regel → [(Kennung, moderat, permissiv)]
BOTS = {
    'openai-gptbot': [(OAI.format('GPTBot/1.4; +https://openai.com/gptbot'), 'DENY', 'ALLOW')],
    'openai-searchbot': [
        (OAI.format('OAI-SearchBot/1.4; +https://openai.com/searchbot'), 'ALLOW', 'ALLOW'),
        (OAI.format('OAI-SearchBot/1.4; robots.txt; +https://openai.com/searchbot'), 'ALLOW', 'ALLOW')],
    'openai-chatgpt-user': [(OAI.format('ChatGPT-User/1.0; +https://openai.com/bot'), 'ALLOW', 'ALLOW')],
    'perplexitybot': [(PPLX.format('PerplexityBot', 'perplexitybot'), 'ALLOW', 'ALLOW')],
    'perplexity-user': [(PPLX.format('Perplexity-User', 'perplexity-user'), 'ALLOW', 'ALLOW')],
    'mistral-mistralai-user': [
        (OAI.format('MistralAI-User/1.0; +https://docs.mistral.ai/robots'), 'ALLOW', 'ALLOW')],
    'anthropic-claude': [(OAI.format('ClaudeBot/1.0; +claudebot@anthropic.com'), 'DENY', 'ALLOW'),
                         (OAI.format('Claude-User/1.0'), 'ALLOW', 'ALLOW'),
                         (OAI.format('Claude-SearchBot/1.0'), 'ALLOW', 'ALLOW')],
}


def load(level: str) -> list:
    text = (HERE / 'policy.default.yaml').read_text(encoding='utf-8')
    blocks = ''.join((HERE / f).read_text(encoding='utf-8')
                     for f in ('policy.search-engines.yaml', f'policy.ai-{level}.yaml'))
    return yaml.safe_load(text.replace('\nbots:\n', '\nbots:\n' + blocks, 1))['bots']


def decide(bots: list, agent: str, ip: str) -> str:
    for b in bots:
        if 'user_agent_regex' in b and not re.search(b['user_agent_regex'].strip(), agent):
            continue
        nets = b.get('remote_addresses')
        if nets and not any(ipaddress.ip_address(ip) in ipaddress.ip_network(n) for n in nets):
            continue
        return b['action']
    raise AssertionError('keine Regel passt')


ips = {b['name']: str(ipaddress.ip_network(b['remote_addresses'][0])[0])
       for b in load('permissive') if b.get('remote_addresses')}
levels = {lvl: load(lvl) for lvl in ('aggressive', 'moderate', 'permissive')}
for lvl, bots in levels.items():
    # Eine leere Adressliste hieße: Kennung allein genügt.
    assert all(b.get('remote_addresses') for b in bots if b['action'] == 'ALLOW'), lvl
    google = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
    assert decide(bots, google, ips['googlebot']) == 'ALLOW', lvl
    assert decide(bots, google, '203.0.113.9') == 'CHALLENGE', lvl
    assert decide(bots, 'Mozilla/5.0 Firefox/140.0', '203.0.113.9') == 'CHALLENGE', lvl
    assert decide(bots, 'Bytespider', '203.0.113.9') == 'DENY', lvl
for name, cases in BOTS.items():
    for agent, moderate, permissive in cases:
        assert decide(levels['aggressive'], agent, ips[name]) == 'DENY', agent
        assert decide(levels['moderate'], agent, ips[name]) == moderate, agent
        assert decide(levels['permissive'], agent, ips[name]) == permissive, agent
        # Nur behauptete Kennung, fremde Adresse: kommt nie durch.
        assert decide(levels['permissive'], agent, '203.0.113.9') != 'ALLOW', agent
print('alle Tests bestanden')
