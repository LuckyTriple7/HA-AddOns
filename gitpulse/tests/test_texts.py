"""Texte: Sprachdateien vollständig, Backend-Fehler nur als Kürzel.

Aufruf: python -m pytest gitpulse/tests
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
DE, EN = (json.loads((HERE / 'locales' / f'{lang}.json').read_text('utf-8')) for lang in ('de', 'en'))
APP = (HERE / 'app.py').read_text('utf-8')
HTML = ''.join(p.read_text('utf-8') for p in (HERE / 'templates').glob('*.html'))


def test_locales_match():
    assert DE.keys() == EN.keys()
    for key in DE:
        assert set(re.findall(r'\{\w+\}', DE[key])) == set(re.findall(r'\{\w+\}', EN[key])), key


def test_used_keys_exist():
    assert set(re.findall(r'\{\{-?\s*t\.(\w+)', HTML)) <= DE.keys()


def test_backend_errors_are_codes():
    # Ganze Sätze stünden auch in der englischen Oberfläche auf Deutsch. Texte gehören als err_* in locales.
    values = re.findall(r"jsonify\(\{[^)]*?'error':\s*(f?'[^']*')", APP)
    assert values
    assert [v for v in values if not re.fullmatch(r"'[a-z_]+'|f'HTTP \{.*", v)] == []


def test_error_texts_have_a_code():
    codes = set(re.findall(r"'([a-z_]+)'", APP))
    assert [k for k in DE if k.startswith('err_') and k[4:] not in codes] == []
