"""Tests for the parts that need no network.

Everything here is a pure function: given this input, produce that output.
The probes themselves are deliberately left out -- they talk to real DNS and
real mail servers, and a test suite that needs the internet to pass is a test
suite nobody runs.

Run with:  python3 -m pytest tests -q     (from the add-on directory)
"""

import json
import os
import socket
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402

import blocklists  # noqa: E402
import geoip  # noqa: E402
import hasensors  # noqa: E402
import httpcheck  # noqa: E402
import mailheader  # noqa: E402
import monitor  # noqa: E402
import mailprovider  # noqa: E402
import netcore  # noqa: E402
import nettech  # noqa: E402
import netutils  # noqa: E402
import portcheck  # noqa: E402
import probes  # noqa: E402
import seocheck  # noqa: E402
import techrules  # noqa: E402
import subdomains  # noqa: E402
import wapimport  # noqa: E402
import smtpcheck  # noqa: E402
import tlscheck  # noqa: E402
import tlsextra  # noqa: E402


# ── netcore: input validation ────────────────────────────────────────────────

@pytest.mark.parametrize('raw, expected', [
    ('example.com', 'example.com'),
    ('  Example.COM.  ', 'example.com'),
    ('https://example.com/pfad?x=1', 'example.com'),
    ('user@example.com', 'example.com'),
    ('example.com:443', 'example.com'),
    ('_dmarc.example.com', '_dmarc.example.com'),
    ('bücher.de', 'xn--bcher-kva.de'),
])
def test_clean_domain(raw, expected):
    assert netcore.clean_domain(raw) == expected


@pytest.mark.parametrize('raw', ['', '   ', '-bad-.com', 'a' * 260 + '.com'])
def test_clean_domain_rejects(raw):
    with pytest.raises(netcore.ProbeError):
        netcore.clean_domain(raw)


def test_clean_ip_and_rrtype():
    assert netcore.clean_ip(' 203.0.113.10 ') == '203.0.113.10'
    assert netcore.clean_ip('2001:db8::1') == '2001:db8::1'
    assert netcore.clean_rrtype('mx') == 'MX'
    with pytest.raises(netcore.ProbeError):
        netcore.clean_ip('nope')
    with pytest.raises(netcore.ProbeError):
        netcore.clean_rrtype('NOTATYPE')


@pytest.mark.parametrize('ip, public', [
    ('8.8.8.8', True), ('2606:4700::1111', True),
    ('192.168.1.1', False), ('127.0.0.1', False),
    ('169.254.169.254', False), ('10.0.0.1', False),
    ('::1', False), ('nonsense', False),
])
def test_ip_is_public(ip, public):
    assert netcore.ip_is_public(ip) is public


def test_reverse_name():
    assert netcore.reverse_name('203.0.113.10') == '10.113.0.203.in-addr.arpa.'


# ── mailprovider: operator and software identification ───────────────────────

@pytest.mark.parametrize('host, name', [
    ('aspmx.l.google.com', 'Google Workspace'),
    ('foo.mail.protection.outlook.com', 'Microsoft 365'),
    ('smtpin.rzone.de', 'STRATO'),
    ('mx01.hornetsecurity.com', 'Hornetsecurity'),
])
def test_provider_for_host(host, name):
    assert mailprovider.provider_for_host(host)['name'] == name


def test_provider_matches_suffix_not_substring():
    """The whole point of matching on a suffix: an attacker-owned name that
    merely contains a known one must not be credited to that operator."""
    assert mailprovider.provider_for_host('google.com.attacker.net') == {}
    assert mailprovider.provider_for_host('notoutlook.com') == {}


def test_provider_longest_suffix_wins():
    hit = mailprovider.provider_for_host('x.mail.protection.outlook.com')
    assert hit['matched'] == 'mail.protection.outlook.com'


def test_detect_provider_groups_and_reports_unknown():
    out = mailprovider.detect_provider(['aspmx.l.google.com',
                                        'alt1.aspmx.l.google.com',
                                        'mail.selfhosted.example'])
    assert out['names'] == ['Google Workspace']
    assert out['unknown'] == ['mail.selfhosted.example']
    assert out['known'] is True


@pytest.mark.parametrize('banner, name, version', [
    ('220 mail.example.com ESMTP Postfix (Debian/GNU)', 'Postfix', ''),
    ('220 host ESMTP Exim 4.96 Thu', 'Exim', '4.96'),
    ('220 mail.gizmonet.eu ESMTP Postcow', 'Postfix (mailcow)', ''),
    ('220 smtpin.rzone.de ESMTP RZmta 55.6.2 ready', 'RZmta (STRATO)', '55.6.2'),
    ('220 EX01 Microsoft ESMTP MAIL Service ready', 'Microsoft Exchange', ''),
])
def test_detect_software(banner, name, version):
    out = mailprovider.detect_software(banner)
    assert (out['name'], out['version']) == (name, version)


def test_detect_software_falls_back_to_ehlo():
    out = mailprovider.detect_software('220 ESMTP', ['SIZE', 'XEXCH50'])
    assert out['name'] == 'Microsoft Exchange'
    assert out['source'] == 'ehlo'


def test_detect_software_admits_defeat():
    assert mailprovider.detect_software('220 ESMTP ready')['known'] is False


def test_greeting_style_is_a_hint_not_a_name():
    """Ein anonymisiertes Banner laesst nur noch den Wortlaut der Begruessung
    -- der wird als Stil gemeldet und ausdruecklich als solcher markiert."""
    out = mailprovider.detect_software(
        '220 mail2.example.de ESMTP (bd055ad7d576)', [],
        'mail2.example.de Hello host [203.0.113.1], pleased to meet you')
    assert out['name'] == 'sendmail'
    assert out['source'] == 'greeting'
    assert out['style_only'] is True


def test_banner_beats_greeting():
    out = mailprovider.detect_software(
        '220 mail ESMTP Postfix', [], 'mail Hello, pleased to meet you')
    assert out['name'] == 'Postfix'
    assert out.get('style_only') is None


# ── smtpcheck: target parsing ────────────────────────────────────────────────

@pytest.mark.parametrize('raw, host, port, explicit', [
    ('example.com', 'example.com', 25, False),
    ('mail.example.com:587', 'mail.example.com', 587, True),
    ('203.0.113.10', '203.0.113.10', 25, False),
])
def test_smtp_parse_target(raw, host, port, explicit):
    assert smtpcheck._parse_target(raw) == (host, port, explicit)


def test_smtp_parse_target_rejects_bad_port():
    with pytest.raises(netcore.ProbeError):
        smtpcheck._parse_target('example.com:99999')


def test_smtp_is_private():
    assert smtpcheck._is_private('172.17.0.2') is True
    assert smtpcheck._is_private('81.169.145.97') is False
    assert smtpcheck._is_private('') is False


# ── blocklists ───────────────────────────────────────────────────────────────

def test_reverse_octets():
    assert blocklists._reverse_octets('127.0.0.2') == '2.0.0.127'


def test_every_zone_entry_is_complete():
    for entry in blocklists.RBL_ZONES:
        label, zone, lookup = entry
        assert label and zone
        assert lookup == '' or lookup.startswith('http')


# ── geoip ────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize('raw, asn, name', [
    ('AS15169 Google LLC', 'AS15169', 'Google LLC'),
    ('AS200924 sis2', 'AS200924', 'sis2'),
    ('', '', ''),
    ('Some Network', '', 'Some Network'),
])
def test_split_as(raw, asn, name):
    assert geoip._split_as(raw) == (asn, name)


@pytest.mark.parametrize('asn, org, cdn', [
    ('AS13335', 'Cloudflare, Inc.', 'Cloudflare'),
    ('AS16509', 'AWS CloudFront (GLOBAL)', 'Amazon CloudFront'),
    ('AS16509', 'Amazon Technologies Inc.', ''),
    ('AS24940', 'Hetzner Online GmbH', ''),
])
def test_cdn_name(asn, org, cdn):
    assert geoip._cdn_name(asn, org) == cdn


# ── netutils: output parsing ─────────────────────────────────────────────────

PING_OUTPUT = """PING example.com (203.0.113.10) 56(84) bytes of data.
64 bytes from 203.0.113.10: icmp_seq=1 ttl=54 time=12.3 ms
64 bytes from 203.0.113.10: icmp_seq=2 ttl=54 time=11.8 ms

--- example.com ping statistics ---
2 packets transmitted, 2 received, 0% packet loss, time 1001ms
rtt min/avg/max/mdev = 11.800/12.050/12.300/0.250 ms
"""


def test_ping_line_parsing():
    replies = list(netutils._PING_LINE_RE.finditer(PING_OUTPUT))
    assert len(replies) == 2
    assert replies[0].group(3) == '12.3'
    summary = netutils._PING_SUMMARY_RE.search(PING_OUTPUT)
    assert summary.groups() == ('2', '2', '0')
    rtt = netutils._PING_RTT_RE.search(PING_OUTPUT)
    assert rtt.group(2) == '12.050'


def test_family_flag():
    assert netutils._family_flag('') == []
    assert netutils._family_flag('4') == ['-4']
    assert netutils._family_flag('6') == ['-6']
    with pytest.raises(netcore.ProbeError):
        netutils._family_flag('7')


# ── seocheck: HTML parsing and scoring ───────────────────────────────────────

SAMPLE_HTML = """<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <title>  Eine   Seite  </title>
  <meta name="description" content="Beschreibung der Seite">
  <meta name="viewport" content="width=device-width">
  <meta property="og:title" content="Eine Seite">
  <link rel="canonical" href="https://example.com/">
  <link rel="alternate" hreflang="en" href="https://example.com/en">
  <script type="application/ld+json">{"@type": "WebSite", "name": "x"}</script>
</head>
<body>
  <h1>Titel</h1>
  <h3>Uebersprungen</h3>
  <img src="a.png" alt="mit Text">
  <img src="http://unsicher.example/b.png">
  <p>Etwas Text im Body.</p>
  <script>var ignoriert = "kein Seitentext";</script>
</body>
</html>"""


@pytest.fixture(scope='module')
def page():
    parsed = seocheck._Page()
    parsed.feed(SAMPLE_HTML)
    parsed.close()
    return parsed


def test_page_head_fields(page):
    assert ' '.join(page.title.split()) == 'Eine Seite'
    assert page.html_lang == 'de'
    assert page.charset == 'utf-8'
    assert page.metas['description'] == 'Beschreibung der Seite'
    assert page.metas['og:title'] == 'Eine Seite'
    assert page.canonical == 'https://example.com/'
    assert page.hreflang == [{'lang': 'en', 'href': 'https://example.com/en'}]


def test_page_counts_headings_and_images(page):
    assert [lvl for lvl, _text in page.headings] == [1, 3]
    assert page.images_total == 2
    assert page.images_no_alt == 1


def test_page_skips_script_text(page):
    text = ' '.join(''.join(page.text_parts).split())
    assert 'Etwas Text im Body.' in text
    assert 'kein Seitentext' not in text


def test_jsonld_types(page):
    assert seocheck._jsonld_types(page.jsonld) == ['WebSite']


def test_jsonld_survives_broken_json():
    assert seocheck._jsonld_types(['{nicht wirklich json']) == []


def test_score_ignores_info_findings():
    findings = [{'level': 'info', 'code': 'x', 'args': {}}] * 5
    assert seocheck._score(findings) == 100
    findings.append({'level': 'fail', 'code': 'y', 'args': {}})
    assert seocheck._score(findings) == 85
    assert seocheck._score([{'level': 'fail', 'code': 'z', 'args': {}}] * 20) == 0


# ── tlscheck: Platzhalter-Zertifikat ─────────────────────────────────────────

def _tls_result(**over):
    base = {'self_signed': True, 'hostname_match': False, 'days_left': 365000,
            'subject': '*', 'san': []}
    base.update(over)
    return base


def test_placeholder_certificate_detected():
    """Das Standardzertifikat von NPMplus: CN "*", keine SAN, gueltig bis 3026."""
    assert tlscheck._looks_like_placeholder(_tls_result()) is True


@pytest.mark.parametrize('over', [
    {'self_signed': False},          # regulaer ausgestellt
    {'hostname_match': True},        # passt zum Namen, also kein Platzhalter
    {'days_left': 90},               # normale Laufzeit
    {'subject': 'intern.example', 'san': ['intern.example']},  # eigene CA
])
def test_placeholder_certificate_not_overreported(over):
    assert tlscheck._looks_like_placeholder(_tls_result(**over)) is False


def test_der_to_certdict_survives_garbage():
    assert tlscheck._der_to_certdict(b'') == {}
    assert tlscheck._der_to_certdict(b'kein zertifikat') == {}


# ── mailheader: Kopfanalyse ──────────────────────────────────────────────────

SAMPLE_HEADER = """Return-Path: <newsletter@example-marketing.com>
Received: from mx.ziel.de (mx.ziel.de [203.0.113.9]) by mail.ziel.de (Postfix) with ESMTPS id 4X2 for <kunde@ziel.de>; Wed, 3 Sep 2026 09:15:31 +0200
Received: from smtp.absender.de (smtp.absender.de [198.51.100.20]) by mx.ziel.de (Postfix) with ESMTP id 3B1 for <kunde@ziel.de>; Wed, 3 Sep 2026 09:03:11 +0200
Authentication-Results: mx.ziel.de; spf=pass smtp.mailfrom=example-marketing.com; dkim=fail header.d=absender.de; dmarc=fail (p=none) header.from=absender.de
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=absender.de; s=selector1; bh=abc
From: "Ein Absender" <info@absender.de>
To: kunde@ziel.de
Subject: Testnachricht
Date: Wed, 3 Sep 2026 09:03:00 +0200
Message-ID: <abc123@absender.de>
Reply-To: antwort@ganzwoanders.example
"""


@pytest.fixture(scope='module')
def header():
    return mailheader.analyse(SAMPLE_HEADER)


def test_header_reads_the_verdicts(header):
    assert header['auth'] == {'spf': 'pass', 'dkim': 'fail', 'dmarc': 'fail'}
    assert header['level'] == 'fail'


def test_header_orders_hops_oldest_first(header):
    """Received-Zeilen stehen neueste zuerst -- gelesen wird der Weg aber
    von A nach B."""
    assert [h['by'] for h in header['hops']] == ['mx.ziel.de', 'mail.ziel.de']
    assert header['hops'][0]['from'] == 'smtp.absender.de'
    assert header['hops'][0]['ip'] == '198.51.100.20'
    assert header['hops'][1]['delay'] == 740.0
    assert header['total_seconds'] == 740.0


def test_header_spots_missing_alignment(header):
    codes = [f['code'] for f in header['findings']]
    assert 'hdr_return_path_mismatch' in codes
    assert 'hdr_reply_to_differs' in codes
    assert 'hdr_hop_very_slow' in codes


def test_header_reads_dkim_tags(header):
    assert header['dkim_signatures'] == [{'domain': 'absender.de',
                                          'selector': 'selector1',
                                          'algorithm': 'rsa-sha256',
                                          'canonicalisation': 'relaxed/relaxed'}]


def test_header_detects_gateway_and_mta():
    """Genau der Fall, um den es ging: von aussen sagt der Mailserver
    nichts, im Kopf einer Mail steht beides."""
    sample = ("Received: from gw.example ([10.0.0.20]) by mx.example with ESMTP; "
              "Wed, 3 Sep 2026 10:00:05 +0200\n"
              "Received: by notes01.example (Lotus Domino Release 12.0.2FP3) "
              "with ESMTP; Wed, 3 Sep 2026 10:00:01 +0200\n"
              "X-Barracuda-Spam-Score: 0.20\n"
              "From: a@example.de\nSubject: x\n")
    names = [s['name'] for s in mailheader.analyse(sample)['stations']]
    assert 'HCL/IBM Domino (Notes)' in names
    assert 'Barracuda (ESG / Spam Firewall)' in names


def test_header_station_evidence_prefers_the_version():
    sample = ("Received: by notes01.example (Lotus Domino Release 12.0.2FP3) with "
              "ESMTP; Wed, 3 Sep 2026 10:00:01 +0200\nX-Lotus-FromDomain: X\n"
              "From: a@example.de\n")
    station = [s for s in mailheader.analyse(sample)['stations']
               if s['name'].startswith('HCL')][0]
    assert '12.0.2fp3' in station['evidence']


def test_header_rejects_empty_and_oversized():
    with pytest.raises(ValueError):
        mailheader.analyse('   ')
    with pytest.raises(ValueError):
        mailheader.analyse('X: ' + 'a' * (mailheader.MAX_HEADER_BYTES + 10))


# Aus einem Webmailer kopierte Koepfe stehen als Tabelle da: Name,
# Doppelpunkt und Wert auf drei Zeilen. Vor 0.3.3 war das fuer den Parser
# Fliesstext -- die Analyse meldete lauter Fehlanzeigen.
WEBMAIL_HEADER = """Return-Path
:
<noreply@example.com>
Authentication-Results
:
gmx.net; dkim=pass header.i=@example.com; spf=pass smtp.mailfrom=noreply@example.com
Received
:
from mail.example.com ([203.0.113.7]) by mx-ha.gmx.net; Fri, 04 Sep 2026 21:46:37 +0200
DKIM-Signature
:
v=1; a=rsa-sha256; d=example.com; s=dkim
Subject
:
Ein Betreff
From
:
noreply@example.com
"""


def test_header_reads_a_webmail_table():
    result = mailheader.analyse(WEBMAIL_HEADER)
    assert len(result['hops']) == 1
    assert result['hops'][0]['by'] == 'mx-ha.gmx.net'
    assert result['auth']['spf'] == 'pass'
    assert result['auth']['dkim'] == 'pass'
    assert result['subject'] == 'Ein Betreff'
    assert result['dkim_signatures'][0]['domain'] == 'example.com'
    assert any(f['code'] == 'hdr_repaired' for f in result['findings'])


def test_header_repair_leaves_a_normal_header_alone():
    normal = ('Return-Path: <a@b.de>\n'
              'Received: from x.de ([1.2.3.4]) by y.de;'
              ' Fri, 04 Sep 2026 21:46:37 +0200\n'
              'Message-ID: <abc@b.de>\n')
    fixed, repaired = mailheader.repair_split_headers(normal)
    assert fixed == normal
    assert repaired == 0
    assert not any(f['code'] == 'hdr_repaired'
                   for f in mailheader.analyse(normal)['findings'])


def test_header_repair_keeps_folded_lines():
    # Eingerueckte Zeilen sind Fortsetzungen, nie ein Kopfzeilenname -- sonst
    # zerlegte die Reparatur gefaltete Received-Zeilen.
    folded = ('Received: from x.de ([1.2.3.4])\n'
              '\tby y.de with ESMTPS;\n'
              ' Fri, 04 Sep 2026 21:46:37 +0200\n')
    fixed, repaired = mailheader.repair_split_headers(folded)
    assert fixed == folded
    assert repaired == 0


def test_notification_mail_carries_date_and_message_id():
    # Ohne beides zeigt jede Kopfanalyse eine Fehlanzeige, und mancher
    # Empfaenger wertet es als Spam-Merkmal.
    captured = {}

    class _FakeSMTP:
        def __init__(self, host, port, timeout=15):
            pass

        def starttls(self):
            pass

        def login(self, user, password):
            pass

        def sendmail(self, sender, to, text):
            captured['text'] = text

        def quit(self):
            pass

    original = monitor.smtplib.SMTP
    monitor.smtplib.SMTP = _FakeSMTP
    try:
        ok, error = monitor.send_email(
            {'smtp_host': 'mail.example.com', 'smtp_to': 'x@example.com',
             'smtp_from': 'noreply@example.com'}, 'Test', 'Inhalt')
    finally:
        monitor.smtplib.SMTP = original
    assert ok and not error
    parsed = mailheader.analyse(captured['text'])
    assert parsed['message_id'].endswith('@example.com>')
    assert parsed['date']


def test_header_survives_a_fragment():
    """Ein halber Kopf ohne Received-Zeilen darf nicht scheitern, sondern
    soll genau das als Fund melden."""
    out = mailheader.analyse('From: a@b.de\nSubject: nur ein Ausschnitt')
    assert 'hdr_no_received' in [f['code'] for f in out['findings']]
    assert out['from_domain'] == 'b.de'


# ── hasensors: Entitaeten fuer Home Assistant ────────────────────────────────

class _FakeResponse:
    status_code = 200


class _FakeSession:
    """Faengt die Schreibzugriffe ab -- kein Test schreibt in ein echtes
    Home Assistant."""

    def __init__(self):
        self.calls = []

    def post(self, url, headers=None, json=None, timeout=None):
        self.calls.append((url.rsplit('/states/', 1)[-1], json))
        return _FakeResponse()


@pytest.fixture
def pushed(monkeypatch):
    session = _FakeSession()
    monkeypatch.setattr(hasensors.requests, 'Session', lambda: session)
    monkeypatch.setattr(hasensors, 'SUPERVISOR_TOKEN', 'test-token')
    monitors = [
        {'id': 1, 'name': 'Mein Server', 'probe': 'tls', 'target': 'example.com',
         'interval_hours': 6, 'enabled': 1, 'last_level': 'ok',
         'last_summary': 'Zertifikat noch 60 Tage gültig', 'last_run_ts': 1700000000,
         'last_error': ''},
        {'id': 2, 'name': 'Mein Server', 'probe': 'seo', 'target': 'example.com',
         'interval_hours': 24, 'enabled': 1, 'last_level': 'warn',
         'last_summary': 'SEO-Punktestand 71/100', 'last_run_ts': 1700000001,
         'last_error': ''},
    ]
    written = hasensors.push(monitors)
    return session, written


def test_push_writes_one_entity_per_monitor_plus_summaries(pushed):
    session, written = pushed
    assert written == 4
    assert [entity for entity, _payload in session.calls] == [
        'sensor.nettoolbox_mein_server',
        'sensor.nettoolbox_mein_server_2',   # gleicher Name -> ID haengt dran
        'sensor.nettoolbox_probleme',
        'binary_sensor.nettoolbox_problem',
    ]


def test_push_carries_state_and_attributes(pushed):
    session, _written = pushed
    _entity, payload = session.calls[0]
    assert payload['state'] == 'ok'
    assert payload['attributes']['ziel'] == 'example.com'
    assert payload['attributes']['pruefung'] == 'TLS-Zertifikat'
    assert payload['attributes']['friendly_name'] == 'NetToolbox Mein Server'


def test_push_counts_only_warn_and_fail_as_problems(pushed):
    session, _written = pushed
    problems = dict(session.calls)['sensor.nettoolbox_probleme']
    assert problems['state'] == 1
    assert dict(session.calls)['binary_sensor.nettoolbox_problem']['state'] == 'on'


def test_push_without_supervisor_does_nothing(monkeypatch):
    monkeypatch.setattr(hasensors, 'SUPERVISOR_TOKEN', '')
    assert hasensors.push([{'id': 1, 'name': 'x'}]) == 0


# ── tlsextra: Kette, CAA, DANE ───────────────────────────────────────────────

def _self_signed_der(common_name='test.example'):
    """Ein echtes Zertifikat, in Sekundenbruchteilen erzeugt -- damit die
    DER-Verarbeitung gegen etwas Echtes läuft und nicht gegen eine Attrappe."""
    import datetime
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, common_name),
                      x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Testfall')])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder()
            .subject_name(name).issuer_name(name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=30))
            .sign(key, hashes.SHA256()))
    return cert.public_bytes(serialization.Encoding.DER)


@pytest.mark.parametrize('issuer, identifier', [
    ("R11", ''),
    ("Let's Encrypt", 'letsencrypt.org'),
    ('Sectigo Public Server Authentication CA DV E36', 'sectigo.com'),
    ('DigiCert Global G2 TLS RSA SHA256 2020 CA1', 'digicert.com'),
    ('Irgendeine Interne CA', ''),
])
def test_caa_identifier(issuer, identifier):
    assert tlsextra.caa_identifier(issuer) == identifier


def test_describe_chain_reads_real_certificates():
    chain = tlsextra.describe_chain([_self_signed_der('blatt.example')])
    assert chain[0]['subject'] == 'blatt.example'
    assert chain[0]['self_issued'] is True


def test_describe_chain_marks_unreadable_entries():
    chain = tlsextra.describe_chain([b'kaputt'])
    assert chain[0]['error'] == 'unreadable'


def test_chain_findings_name_the_missing_intermediate():
    codes = [f['code'] for f in tlsextra.chain_findings(
        [], 'unable to get local issuer certificate')]
    assert 'tls_chain_incomplete' in codes


def test_chain_findings_flag_a_lonely_leaf():
    chain = [{'self_issued': False}]
    codes = [f['code'] for f in tlsextra.chain_findings(chain, '')]
    assert codes == ['tls_chain_leaf_only']


def test_tlsa_digest_matches_openssl_convention():
    """Selector 0 = ganzes Zertifikat, 1 = öffentlicher Schlüssel;
    Matching 1 = SHA-256, 2 = SHA-512."""
    import hashlib
    der = _self_signed_der()
    assert tlsextra._tlsa_digest(der, 0, 1) == hashlib.sha256(der).hexdigest()
    assert len(tlsextra._tlsa_digest(der, 1, 1)) == 64
    assert len(tlsextra._tlsa_digest(der, 1, 2)) == 128
    assert tlsextra._tlsa_digest(der, 0, 0) == der.hex()
    with pytest.raises(ValueError):
        tlsextra._tlsa_digest(der, 0, 9)


# ── portcheck ────────────────────────────────────────────────────────────────

def test_port_list_is_sane():
    """Eine feste, kurze Liste -- kein Scanner. Jeder Eintrag vollstaendig,
    keine Dopplungen, und die riskanten Dienste sind als solche markiert."""
    ports = [p for p, _service, _expected in portcheck.PORTS]
    assert len(ports) == len(set(ports))
    assert all(1 <= p <= 65535 for p in ports)
    riskant = {p for p, _s, expected in portcheck.PORTS if not expected}
    assert {3306, 5432, 6379, 3389, 27017} <= riskant


@pytest.mark.parametrize('spec, expected', [
    ('', []),
    ('80', [80]),
    ('80,443', [80, 443]),
    ('8000-8003', [8000, 8001, 8002, 8003]),
    ('443, 80 , 443', [80, 443]),
    ('8000-7998', [7998, 7999, 8000]),
])
def test_parse_ports(spec, expected):
    assert portcheck.parse_ports(spec) == expected


@pytest.mark.parametrize('spec', ['abc', '0', '70000', '1-70000', '5-'])
def test_parse_ports_rejects_nonsense(spec):
    with pytest.raises(netcore.ProbeError):
        portcheck.parse_ports(spec)


def test_parse_ports_caps_the_range():
    """Eine Reihe von tausenden Ports waere ein Vollscanner und dauerte
    ewig -- die Grenze ist Absicht."""
    with pytest.raises(netcore.ProbeError) as excinfo:
        portcheck.parse_ports('1-5000')
    assert excinfo.value.code == 'too_many_ports'


def test_family_constants():
    assert portcheck._family_const('4') == socket.AF_INET
    assert portcheck._family_const('6') == socket.AF_INET6
    assert portcheck._family_const('') == socket.AF_UNSPEC


def test_probe_port_reports_closed_on_refusal(monkeypatch):
    """Abgelehnt ist nicht dasselbe wie unbeantwortet -- genau darauf kommt
    es bei der Fehlersuche an."""
    class _Sock:
        def __init__(self, *a, **kw):
            pass

        def settimeout(self, _t):
            pass

        def connect(self, _addr):
            raise ConnectionRefusedError()

        def close(self):
            pass

    monkeypatch.setattr(portcheck.socket, 'socket', _Sock)
    assert portcheck._probe_port(socket.AF_INET, '203.0.113.1', 25) == 'closed'


def test_probe_port_reports_filtered_on_timeout(monkeypatch):
    class _Sock:
        def __init__(self, *a, **kw):
            pass

        def settimeout(self, _t):
            pass

        def connect(self, _addr):
            raise socket.timeout()

        def close(self):
            pass

    monkeypatch.setattr(portcheck.socket, 'socket', _Sock)
    assert portcheck._probe_port(socket.AF_INET, '203.0.113.1', 25) == 'filtered'


# ── translations ─────────────────────────────────────────────────────────────

def test_locales_have_the_same_keys():
    import json
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, 'locales', 'de.json'), encoding='utf-8') as f:
        de = json.load(f)
    with open(os.path.join(here, 'locales', 'en.json'), encoding='utf-8') as f:
        en = json.load(f)
    assert set(de) == set(en)
    assert not [k for k, v in de.items() if not str(v).strip()]


# ── Technik-Erkennung ────────────────────────────────────────────────────────

def test_every_rule_field_is_a_tuple_of_patterns():
    """Ein vergessenes Komma macht aus ('x',) das nackte 'x' -- die Schleife
    liefe dann ueber die einzelnen Zeichen und wuerde alles erkennen."""
    for rule in techrules.RULES:
        for key in ('html', 'script', 'cookie', 'url', 'implies'):
            assert isinstance(rule.get(key, ()), tuple), (rule['name'], key)
        for key in ('headers', 'meta'):
            for pair in rule.get(key, ()):
                assert isinstance(pair, tuple) and len(pair) == 2, (rule['name'], key)


def test_every_pattern_compiles():
    for rule in techrules.RULES:
        for key in ('html', 'script', 'cookie', 'url'):
            for pattern in rule.get(key, ()):
                nettech._compiled(pattern)
        for key in ('headers', 'meta'):
            for _name, pattern in rule.get(key, ()):
                nettech._compiled(pattern)


def test_rule_names_are_unique_and_implies_resolve():
    names = [r['name'] for r in techrules.RULES]
    assert len(names) == len(set(names))
    known = set(names)
    for rule in techrules.RULES:
        for implied in rule.get('implies', ()):
            assert implied in known, implied


def test_suffix_match_is_never_a_substring_search():
    assert nettech._suffix_match('ns1.wixdns.net', techrules.NS_SUFFIXES) == 'Wix DNS'
    assert nettech._suffix_match('wixdns.net.attacker.example',
                                 techrules.NS_SUFFIXES) == ''


@pytest.mark.parametrize('host', ['ns-180.awsdns-22.com.', 'ns-1880.awsdns-43.co.uk',
                                  'ns-590.awsdns-09.net', 'ns-1155.awsdns-16.org'])
def test_suffix_match_route53(host):
    assert nettech._suffix_match(host, techrules.NS_SUFFIXES) == 'Amazon Route 53'
    assert nettech._suffix_match(host.rstrip('.') + '.attacker.example',
                                 techrules.NS_SUFFIXES) == ''


def test_suffix_match_takes_the_longest():
    table = (('outlook.com', 'kurz'), ('mail.protection.outlook.com', 'lang'))
    assert nettech._suffix_match('mx.mail.protection.outlook.com', table) == 'lang'


def _subject(headers=None, metas=None, cookies=None, resources=None,
             body='', url='https://example.com/'):
    return nettech._Subject(headers or {}, metas or {}, cookies or [],
                            resources or [], body, url)


def _scan_one(name, subject):
    rule = next(r for r in nettech._builtin_rules() if r['name'] == name)
    hits = nettech._Hits()
    nettech._scan([rule], subject, hits, time.monotonic() + 5)
    return hits


def test_scan_finds_wordpress_and_implies_php():
    hits = _scan_one('WordPress', _subject(metas={'generator': 'WordPress 6.5.2'}))
    nettech._apply_implies(nettech._builtin_rules(), hits)
    wp = hits.by_name[nettech._key('WordPress')]
    assert wp['version'] == '6.5.2'
    assert wp['confidence'] == nettech.HIGH
    # Abgeleitetes bleibt abgeleitet: PHP wurde nicht gemessen, nur gefolgert.
    assert hits.by_name[nettech._key('PHP')]['confidence'] == nettech.LOW


def test_scan_reads_cookie_names_not_values():
    assert nettech._key('PHP') in _scan_one(
        'PHP', _subject(cookies=[('PHPSESSID', 'abc')])).by_name
    # Derselbe Text als Cookie-*Wert* darf nichts ausloesen.
    assert not _scan_one('PHP', _subject(cookies=[('sid', 'PHPSESSID')])).by_name


def test_literal_prefilter_never_hides_a_real_hit():
    """Der Vorfilter darf nur ausschliessen, was das Muster ohnehin nicht
    findet -- sonst waere er kein Beschleuniger, sondern ein Fehler."""
    for rule in nettech._builtin_rules():
        for test in rule['tests']:
            if not test['l']:
                continue
            assert test['l'] in test['p'].lower(), (rule['name'], test['p'])


def test_imported_pattern_conversion():
    parsed = wapimport._parse_pattern(r'Joomla!\;version:\1\;confidence:50')
    assert parsed['p'] == 'Joomla!'
    assert parsed['v'] == '1'
    assert parsed['c'] == 50
    # Verschachtelte Quantifizierer werden gar nicht erst uebernommen.
    assert wapimport._parse_pattern(r'(a+)+b') == {}
    # Ungueltige Muster ebenso wenig.
    assert wapimport._parse_pattern('(unbalanced') == {}


def test_imported_confidence_can_only_lower_the_level():
    assert nettech._confidence('header', 100) == nettech.HIGH
    assert nettech._confidence('header', 50) == nettech.MEDIUM
    assert nettech._confidence('header', 10) == nettech.LOW
    # Eine schwache Fundstelle wird durch hohe Angabe nicht besser.
    assert nettech._confidence('html', 100) == nettech.MEDIUM


def test_imported_cookie_rule_matches_name_and_value():
    rule = {'name': 'Fremd', 'cat': 'misc', 'source': nettech.EXTRA,
            'tests': [{'k': 'cookie', 'f': 'sessid', 'p': '^abc', 'l': '', 'c': 100}]}
    hits = nettech._Hits()
    nettech._scan([rule], _subject(cookies=[('sessid', 'abcdef')]), hits,
                  time.monotonic() + 5)
    assert nettech._key('Fremd') in hits.by_name
    hits2 = nettech._Hits()
    nettech._scan([rule], _subject(cookies=[('sessid', 'xyz')]), hits2,
                  time.monotonic() + 5)
    assert not hits2.by_name


def test_requires_drops_a_hit_without_its_base():
    rules = [{'name': 'Plugin', 'cat': 'misc', 'requires': ['Basis'],
              'tests': [], 'source': nettech.EXTRA}]
    hits = nettech._Hits()
    hits.add(rules[0], 'html', 'irgendwas')
    nettech._drop_unmet_requirements(rules, hits)
    assert nettech._key('Plugin') not in hits.by_name


def test_same_technology_from_both_sets_lands_in_one_row():
    """Der Zusatz-Datensatz schreibt "Nginx" und "Nuxt.js" -- ohne gemeinsamen
    Schluessel stuende das doppelt in der Liste."""
    assert nettech._key('Nginx') == nettech._key('nginx')
    assert nettech._key('Nuxt.js') == nettech._key('Nuxt')
    assert nettech._key('Vue.js') == nettech._key('Vue')
    hits = nettech._Hits()
    extra = {'name': 'Nginx', 'cat': 'misc', 'source': nettech.EXTRA, 'tests': []}
    builtin = {'name': 'nginx', 'cat': 'server', 'source': nettech.BUILTIN,
               'site': 'nginx.org', 'tests': []}
    hits.add(extra, 'header', 'server: nginx')
    hits.add(builtin, 'header', 'server: nginx')
    assert len(hits.by_name) == 1
    row = hits.by_name[nettech._key('nginx')]
    # Der eigene Satz bestimmt Name und Kategorie, weil die Oberflaeche daran haengt.
    assert (row['name'], row['cat'], row['source']) == ('nginx', 'server', nettech.BUILTIN)


def test_cookie_parsing_keeps_flags_and_never_the_value():
    rows = nettech._parse_cookies([
        'sid=geheim123; Path=/; HttpOnly; Secure; SameSite=Lax',
        'tracker=xyz; Expires=Wed, 09 Jun 2027 10:18:14 GMT; Domain=.example.com',
        'tmp=1; Max-Age=3600',
    ])
    assert [r['name'] for r in rows] == ['sid', 'tracker', 'tmp']
    # Der Wert selbst darf nirgends im Ergebnis stehen -- nur seine Laenge.
    assert 'geheim123' not in json.dumps(rows)
    assert rows[0]['value_length'] == len('geheim123')
    assert (rows[0]['secure'], rows[0]['http_only'], rows[0]['same_site']) == (True, True, 'Lax')
    assert rows[0]['session'] is True
    # Max-Age geht laut RFC 6265 vor Expires und zaehlt in Sekunden.
    assert rows[2]['session'] is False and rows[2]['days'] == 0
    # Ein festes Datum in der Zukunft: die Restlaufzeit schrumpft mit jedem
    # Tag, gepruefte Eigenschaft ist deshalb nur "persistent, nicht Sitzung".
    assert rows[1]['domain'] == 'example.com'
    assert rows[1]['session'] is False and rows[1]['days'] > 0


def test_cookie_findings_only_fire_when_something_is_missing():
    good = nettech._parse_cookies(['a=1; Secure; HttpOnly; SameSite=Strict'])
    assert nettech._cookie_findings(good, https=True) == []
    bad = nettech._parse_cookies(['a=1'])
    codes = [f['code'] for f in nettech._cookie_findings(bad, https=True)]
    assert codes == ['tech_cookie_insecure', 'tech_cookie_no_httponly',
                     'tech_cookie_no_samesite']
    # Ohne HTTPS ist ein fehlendes Secure kein Vorwurf.
    assert 'tech_cookie_insecure' not in [
        f['code'] for f in nettech._cookie_findings(bad, https=False)]


def test_third_party_hosts_skip_own_domain_and_namespaces():
    hosts = nettech._third_party([
        'https://www.example.com/a.js',
        'https://cdn.example.com/b.js',
        'https://fonts.gstatic.com/x.woff',
        'https://fonts.gstatic.com/y.woff',
        'http://www.w3.org/2000/svg',
        '/relativ.js',
    ], 'www.example.com')
    assert [h['host'] for h in hosts] == ['fonts.gstatic.com']
    assert hosts[0]['count'] == 2


def test_category_mapping_falls_back_to_misc():
    catalogue = {'1': 'CMS', '99': 'Etwas Neues'}
    assert wapimport._category([1], catalogue) == 'cms'
    assert wapimport._category([99], catalogue) == 'misc'
    assert wapimport._category([], catalogue) == 'misc'


def test_tech_findings_and_categories_are_translated():
    import json
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, 'locales', 'de.json'), encoding='utf-8') as f:
        de = json.load(f)
    codes = ('tech_found', 'tech_nothing', 'tech_server_version',
             'tech_powered_by', 'tech_aspnet_version', 'tech_generator_version',
             'tech_trackers', 'tech_no_consent', 'tech_spa', 'tech_truncated')
    for code in codes:
        assert 'f_' + code in de, code
    for rule in techrules.RULES:
        assert 'tech_cat_' + rule['cat'] in de, rule['cat']
    for extra in ('dns', 'mail'):
        assert 'tech_cat_' + extra in de


# ── Statuswächter ────────────────────────────────────────────────────────────


class _FakeCtx(netcore.Context):
    pass


def _http_status(monkeypatch, responses):
    """responses: dict url -> (status, headers) oder eine ProbeError."""
    def fake_get(ctx, url, max_bytes=0, accept=''):
        answer = responses[url]
        if isinstance(answer, Exception):
            raise answer
        status, headers = answer
        return {'status': status, 'headers': headers, 'cookies': [],
                'body': '', 'bytes': 0, 'url': url}
    monkeypatch.setattr(httpcheck, 'http_get', fake_get)
    return httpcheck.check_http_status(_FakeCtx(), 'example.com')


def test_status_watch_reports_final_code_behind_a_redirect(monkeypatch):
    r = _http_status(monkeypatch, {
        'https://example.com': (301, {'location': 'https://www.example.com'}),
        'https://www.example.com': (200, {}),
    })
    assert r['status'] == 200
    assert r['state'] == '200'
    assert r['level'] == 'ok'
    assert r['final_url'] == 'https://www.example.com'
    assert len(r['chain']) == 2


def test_status_watch_marks_a_check_that_had_to_use_http(monkeypatch):
    # Ohne Kennzeichnung im Fingerabdruck bliebe ein kaputtes Zertifikat
    # unbemerkt: die Seite antwortet über HTTP weiter mit 200.
    r = _http_status(monkeypatch, {
        'https://example.com': netcore.ProbeError('tls_error', 'x'),
        'http://example.com': (200, {})})
    assert (r['status'], r['state']) == (200, '200@http')
    assert 'http_https_unreachable' in [f['code'] for f in r['findings']]


def test_status_watch_flags_a_server_error(monkeypatch):
    r = _http_status(monkeypatch, {'https://example.com': (503, {})})
    assert (r['status'], r['state'], r['level']) == (503, '503', 'fail')


def test_status_watch_turns_an_outage_into_a_state_not_an_exception(monkeypatch):
    # Der Kernpunkt: ein toter Server wirft im Netzstack eine ProbeError. Fliegt
    # die durch, protokolliert das Monitoring nur einen Laufzeitfehler und
    # benachrichtigt niemanden -- ausgerechnet beim härtesten Ausfall.
    r = _http_status(monkeypatch, {
        'https://example.com': netcore.ProbeError('http_error', 'x'),
        # Auch der HTTPS-Rückfall auf HTTP muss scheitern, sonst ist der Host
        # eben nicht tot; gemeldet wird dann der HTTPS-Fehler.
        'http://example.com': netcore.ProbeError('http_error', 'x')})
    assert r['level'] == 'fail'
    assert r['state'] == 'error:http_error'
    assert r['status'] == 0


def test_status_watch_still_rejects_a_bad_target(monkeypatch):
    with pytest.raises(netcore.ProbeError):
        _http_status(monkeypatch, {
            'https://example.com': netcore.ProbeError('private_target', 'x')})


def _store(tmp_path):
    store = monitor.MonitorStore(str(tmp_path / 'm.db'))
    assert store.open()
    return store


def test_monitor_notifies_when_only_the_status_code_changed(tmp_path, monkeypatch):
    """500 -> 503 ist zweimal 'fail'. Ohne den Zustandsvergleich wäre das
    keine Änderung und der Wechsel bliebe unbemerkt."""
    store = _store(tmp_path)
    mid = store.create_monitor('Web', 'http_status', 'example.com', 6, False, False)
    store.record_run(mid, 'fail', 'HTTP 500', False, '500')
    m = store.get_monitor(mid)
    assert m['last_state'] == '500'

    sent = []
    result = {'level': 'fail', 'state': '503', 'status': 503,
              'final_url': 'https://example.com', 'chain': [{}], 'response_ms': 12}

    class _Probes:
        @staticmethod
        def run(name, params, ctx):
            return result

    monkeypatch.setitem(sys.modules, 'probes', _Probes)
    monkeypatch.setattr(monitor, 'notify',
                        lambda cfg, mon, lvl, summ: sent.append(summ) or True)
    out = monitor.run_monitor(store, m, None, {})
    assert out['notified'] is True
    assert len(sent) == 1
    assert store.get_monitor(mid)['last_state'] == '503'


def test_monitor_schema_1_database_gains_the_state_column(tmp_path):
    """CREATE TABLE IF NOT EXISTS rührt eine vorhandene Tabelle nicht an -- ohne
    ALTER TABLE liefe jede Bestandsinstallation in einen OperationalError."""
    import sqlite3
    path = str(tmp_path / 'old.db')
    con = sqlite3.connect(path)
    con.executescript("""
        CREATE TABLE monitors (
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
            probe TEXT NOT NULL, target TEXT NOT NULL,
            interval_hours INTEGER NOT NULL DEFAULT 6,
            enabled INTEGER NOT NULL DEFAULT 1,
            notify_email INTEGER NOT NULL DEFAULT 1,
            notify_telegram INTEGER NOT NULL DEFAULT 1,
            created_ts INTEGER NOT NULL, last_run_ts INTEGER,
            last_level TEXT NOT NULL DEFAULT '',
            last_summary TEXT NOT NULL DEFAULT '',
            last_error TEXT NOT NULL DEFAULT '');
        INSERT INTO monitors (name, probe, target, created_ts)
            VALUES ('alt', 'tls', 'example.com', 1);
    """)
    con.commit()
    con.close()

    store = monitor.MonitorStore(path)
    assert store.open()
    rows = store.list_monitors()
    assert rows[0]['last_state'] == ''
    store.record_run(rows[0]['id'], 'ok', 'noch gut', False, '')


def test_every_monitor_probe_is_a_real_probe_with_a_summary_and_a_label():
    for probe in monitor.MONITOR_PROBES:
        assert probe in probes.PROBES, probe
        assert probe in hasensors._PROBE_NAME, probe
        assert monitor.summarize(probe, {}), probe


def test_status_watch_names_the_hop_that_failed_not_the_start(monkeypatch):
    """http://x -> 301 -> https://x scheitert am Zertifikat: gemeldet gehört
    die zweite Adresse. Vorher fiel die halbfertige Kette weg und die Meldung
    zeigte auf die Startadresse, an der gar nichts kaputt war."""
    def fake_get(ctx, url, max_bytes=0, accept=''):
        if url == 'http://example.com':
            return {'status': 301, 'headers': {'location': 'https://example.com'},
                    'cookies': [], 'body': '', 'bytes': 0, 'url': url}
        raise netcore.ProbeError('tls_error', url)
    monkeypatch.setattr(httpcheck, 'http_get', fake_get)
    r = httpcheck.check_http_status(_FakeCtx(), 'http://example.com')
    assert r['state'] == 'error:tls_error'
    assert r['final_url'] == 'https://example.com'
    assert len(r['chain']) == 1


# ── Flask / Werkzeug / Waitress erkennen ─────────────────────────────────────


def _detect(headers, cookies):
    subject = nettech._Subject(headers, {}, cookies, [], '<html></html>', 'http://x/')
    rules = list(nettech._builtin_rules())
    hits = nettech._Hits()
    nettech._scan(rules, subject, hits, time.monotonic() + 10)
    nettech._drop_unmet_requirements(rules, hits)
    nettech._apply_implies(rules, hits)
    return {e['name']: e['version'] for e in hits.by_name.values()}


def test_werkzeug_dev_server_gives_up_framework_and_python_version():
    found = _detect({'server': 'Werkzeug/3.1.8 Python/3.14.7'}, [])
    assert found.get('Werkzeug') == '3.1.8'
    assert found.get('Python') == '3.14.7'


def test_waitress_is_recognised_as_a_python_server():
    assert 'Waitress' in _detect({'server': 'waitress'}, [])


def test_flask_is_found_through_its_signed_session_cookie():
    """Beide Formen: unkomprimiert (eyJ...) und zlib-gepackt (.eJ...)."""
    for value in ('eyJhIjoxfQ.ap2uIA.RsK7TxLJEgrEefDxgCXPxU4ODCs',
                  '.eJyrVkpUslKqHAWVgwko1QIA8x6_LA.ap2uIA.suQq_nPIJMAQ'):
        assert 'Flask' in _detect({}, [('session', value)]), value


def test_a_jwt_under_the_name_session_is_not_reported_as_flask():
    """Ein JWT hat dieselben drei Abschnitte und beginnt ebenfalls mit eyJ --
    ohne den Ausschluss meldete jeder Express-Dienst faelschlich Flask."""
    for jwt in ('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.sig',
                'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig'):
        assert 'Flask' not in _detect({}, [('session', jwt)]), jwt


def test_an_opaque_random_session_token_reveals_nothing():
    """secrets.token_hex(32) -- was MyPage und NetToolbox selbst setzen."""
    assert _detect({}, [('session', 'a3f' + '0' * 61), ('lang', 'de')]) == {}


def test_prefilter_ignores_what_a_lookaround_forbids():
    """Der Vorfilter sucht die laengste Zeichenfolge, die vorkommen *muss*.
    Aus `eyJ(?!hbGciOi|0eXAi)` zog er frueher "hbgcioi" heraus und drehte die
    Regel damit um: sie sprang nur noch in dem Fall an, den sie ausschliesst."""
    assert wapimport._literal_of(r'eyJ(?!hbGciOi|0eXAi)[\w-]+') == ''
    assert wapimport._literal_of(r'foo(?=barbaz)quux') == 'quux'
    # Klammern in einer Zeichenklasse sind woertlich, kein Gruppenanfang.
    assert wapimport._literal_of(r'a[)(?!x]bcdefgh') == 'bcdefgh'
    # Muster ohne Lookaround bleiben, wie sie waren.
    assert wapimport._literal_of(r'wp-content/themes') == 'wp-content/themes'
    assert wapimport._literal_of(r'^Werkzeug(?:/(?P<v>[\d.]+))?') == 'werkzeug'


# ── HTTP-Pruefung: Bot-Schutzwand und HTTPS-Rueckfall ────────────────────────


def _http_check(monkeypatch, responses, target='example.com'):
    """responses: dict url -> (status, headers, cookies, body) oder ProbeError."""
    def fake_get(ctx, url, max_bytes=0, accept=''):
        answer = responses[url]
        if isinstance(answer, Exception):
            raise answer
        status, headers = answer[0], answer[1]
        cookies = answer[2] if len(answer) > 2 else []
        body = answer[3] if len(answer) > 3 else ''
        return {'status': status, 'headers': headers, 'cookies': cookies,
                'body': body, 'bytes': len(body), 'url': url}
    monkeypatch.setattr(httpcheck, 'http_get', fake_get)
    return httpcheck.check_http(_FakeCtx(), target)


def test_bot_wall_page_is_not_reported_as_missing_headers(monkeypatch):
    # Anubis (NPMplus) beantwortet die Anfrage selbst. Seine Pruefseite setzt
    # keine CSP -- das ueber den Server dahinter zu behaupten waere falsch.
    r = _http_check(monkeypatch, {'https://example.com': (
        200,
        {'strict-transport-security': 'max-age=63072000',
         'referrer-policy': 'strict-origin-when-cross-origin'},
        ['techaro.lol-anubis-auth-347ddb4a=; Path=/'],
        '<script id="anubis_challenge" type="application/json">{}</script>')})
    assert r['bot_wall'] == 'Anubis'
    codes = [f['code'] for f in r['findings']]
    assert not [c for c in codes if c.endswith('_missing')]
    assert 'header_behind_bot_wall' in codes
    assert 'content-security-policy' in [
        f for f in r['findings'] if f['code'] == 'header_behind_bot_wall'
    ][0]['args']['names']
    # Nichts Gemessenes ist schlecht, also bleibt die Gesamtstufe gruen.
    assert (r['level'], r['score']) == ('ok', 100)


def test_missing_headers_still_count_without_a_bot_wall(monkeypatch):
    r = _http_check(monkeypatch, {'https://example.com': (200, {})})
    assert r['bot_wall'] == ''
    assert 'header_content_security_policy_missing' in [
        f['code'] for f in r['findings']]
    assert r['level'] == 'fail'


def test_broken_https_falls_back_to_http_when_no_scheme_was_typed(monkeypatch):
    # fim-hv.de: HTTPS scheitert am Zertifikat, ueber HTTP laeuft die
    # Weiterleitungskette sauber bis zum eigentlichen Ziel.
    r = _http_check(monkeypatch, {
        'https://example.com': netcore.ProbeError('tls_error', 'x'),
        'http://example.com': (302, {'location': 'https://ziel.example'}),
        'https://ziel.example': (200, {}),
    })
    assert r['final_url'] == 'https://ziel.example'
    assert [f['code'] for f in r['findings']][0] == 'http_https_unreachable'
    assert r['start_url'] == 'http://example.com'


def test_typed_https_scheme_keeps_the_honest_tls_error(monkeypatch):
    with pytest.raises(netcore.ProbeError) as excinfo:
        _http_check(monkeypatch, {
            'https://example.com': netcore.ProbeError('tls_error', 'x'),
            'http://example.com': (200, {}),
        }, target='https://example.com')
    assert excinfo.value.code == 'tls_error'


def test_dead_host_reports_the_https_error_not_the_http_one(monkeypatch):
    with pytest.raises(netcore.ProbeError) as excinfo:
        _http_check(monkeypatch, {
            'https://example.com': netcore.ProbeError('tls_error', 'x'),
            'http://example.com': netcore.ProbeError('http_error', 'x'),
        })
    assert excinfo.value.code == 'tls_error'


def test_response_carries_no_page_bodies(monkeypatch):
    # Der Rumpf dient nur der Waechter-Erkennung; in Antwort und
    # Schnappschuss hat er nichts verloren.
    r = _http_check(monkeypatch, {'https://example.com': (
        200, {}, [], 'x' * 8192)})
    assert all('body' not in hop for hop in r['chain'])


def test_new_http_finding_codes_are_translated():
    import json
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for name in ('de.json', 'en.json'):
        with open(os.path.join(here, 'locales', name), encoding='utf-8') as f:
            texts = json.load(f)
        for code in ('http_bot_wall', 'header_behind_bot_wall',
                     'http_https_unreachable'):
            assert 'f_' + code in texts, (name, code)
        for key in ('bot_wall_label', 'header_not_measurable'):
            assert key in texts, (name, key)


def test_tech_check_names_the_bot_wall_and_drops_its_hygiene_verdicts(monkeypatch):
    # Anubis' eigenes Cookie hat kein HttpOnly und sein Server-Header ist
    # seiner -- als Mangel der geprueften Seite waere beides falsch.
    page = ('<html><head><title>Making sure you\'re not a bot!</title>'
            '<script id="anubis_challenge">{}</script></head><body></body></html>')

    def fake_get(ctx, url, max_bytes=0, accept=''):
        return {'status': 200, 'url': url, 'bytes': len(page), 'body': page,
                'headers': {'server': 'nginx/1.2.3'},
                'cookies': ['techaro.lol-anubis-auth-1=x; Path=/']}
    monkeypatch.setattr(nettech, 'http_get', fake_get)
    monkeypatch.setattr(httpcheck, 'http_get', fake_get)
    monkeypatch.setattr(nettech, '_dns_side', lambda *a, **k: {})
    r = nettech.check_tech(_FakeCtx(), 'example.com')
    assert r['bot_wall'] == 'Anubis'
    codes = [f['code'] for f in r['findings']]
    assert codes[0] == 'tech_bot_wall'
    assert not [c for c in codes if c.startswith('tech_cookie_')]
    assert 'tech_server_version' not in codes


# ── Subdomain-Suche (CT-Logs) ────────────────────────────────────────────────


def _page(hosts, has_next=False, cursor='', days=90):
    return {'hosts': hosts, 'has_next': has_next, 'next_cursor': cursor,
            'history_window_days': days}


def _host(name, dns='ok', certs=3, a=None):
    return {'host': name, 'certs': certs, 'dns': dns,
            'first_seen': '2026-01-02T03:04:05Z',
            'last_seen': '2026-05-06T07:08:09Z',
            'last_not_after': '2026-08-09T10:11:12Z',
            'a': a if a is not None else (['203.0.113.7'] if dns == 'ok' else [])}


def _sub(monkeypatch, pages, key=''):
    """pages: Liste der Antworten, die nacheinander geliefert werden."""
    seen = []

    def fake_page(domain, cursor, api_key, user_agent):
        seen.append((domain, cursor, api_key))
        return pages[len(seen) - 1]
    monkeypatch.setattr(subdomains, '_fetch_page', fake_page)
    monkeypatch.setattr(subdomains.time, 'sleep', lambda _s: None)
    ctx = _FakeCtx(ctlogs_api_key=key)
    return subdomains.check_subdomains(ctx, 'Example.COM.'), seen


def test_subdomain_search_normalises_the_domain_and_reads_the_rows(monkeypatch):
    r, seen = _sub(monkeypatch, [_page([
        _host('example.com'), _host('*.example.com'), _host('alt.example.com', dns='nodata')])])
    # Punkt am Ende und Großschreibung gehören nicht in die Anfrage.
    assert seen[0][0] == 'example.com'
    assert r['count'] == 3 and r['live'] == 2 and r['wildcards'] == 1
    assert [h['host'] for h in r['hosts']][1] == '*.example.com'
    assert r['hosts'][1]['wildcard'] is True
    # Zeitstempel auf den Tag gekürzt -- die Uhrzeit einer Ausstellung sagt nichts.
    assert r['hosts'][0]['first_seen'] == '2026-01-02'


def test_subdomain_search_follows_pages_until_the_service_says_stop(monkeypatch):
    r, seen = _sub(monkeypatch, [
        _page([_host('a.example.com')], has_next=True, cursor='C1'),
        _page([_host('b.example.com')]),
    ])
    assert [c for _d, c, _k in seen] == ['', 'C1']
    assert r['count'] == 2 and r['pages'] == 2 and r['truncated'] is False


def test_subdomain_search_stops_after_the_page_budget_and_says_so(monkeypatch):
    pages = [_page([_host(f'h{i}.example.com')], has_next=True, cursor=f'C{i}')
             for i in range(subdomains.MAX_PAGES + 2)]
    r, seen = _sub(monkeypatch, pages)
    assert len(seen) == subdomains.MAX_PAGES
    assert r['truncated'] is True
    assert 'sub_truncated' in [f['code'] for f in r['findings']]


def test_unresolved_names_are_a_hint_not_a_verdict(monkeypatch):
    # Ein Name mit Zertifikat, der nirgendwohin zeigt, kann ein vergessener
    # Host sein -- oder Split-DNS. Als Mangel gewertet wäre das geraten.
    r, _seen = _sub(monkeypatch, [_page([
        _host('example.com'), _host('old.example.com', dns='nxdomain')])])
    hit = [f for f in r['findings'] if f['code'] == 'sub_unresolved']
    assert hit and hit[0]['level'] == 'info'
    # Auf den ganzen Namen prüfen, nicht auf ein Stück der Aufzählung: ein
    # Teilstring-Test wäre auch für sehr.alt.example.com.fremd.de wahr.
    assert 'old.example.com' in hit[0]['args']['names'].split(', ')
    assert r['level'] == 'ok'
    # Platzhalter zählen hier nicht mit: *.example.com löst nie selbst auf.
    r2, _s2 = _sub(monkeypatch, [_page([_host('*.example.com', dns='nodata')])])
    assert 'sub_unresolved' not in [f['code'] for f in r2['findings']]


def test_the_history_window_is_named_and_depends_on_the_key(monkeypatch):
    r, _seen = _sub(monkeypatch, [_page([_host('example.com')], days=90)])
    assert 'sub_window_anon' in [f['code'] for f in r['findings']]
    r2, seen2 = _sub(monkeypatch, [_page([_host('example.com')])], key='K')
    assert seen2[0][2] == 'K'
    assert 'sub_window' in [f['code'] for f in r2['findings']]


def test_empty_result_is_an_answer_not_an_error(monkeypatch):
    r, _seen = _sub(monkeypatch, [_page([])])
    assert r['count'] == 0 and r['level'] == 'ok'
    assert [f['code'] for f in r['findings']] == ['sub_none']


def _ctlogs_http(monkeypatch, statuses):
    """Echter _fetch_page gegen eine Folge erfundener HTTP-Antworten."""
    calls, sleeps = [], []

    class Resp:
        def __init__(self, status):
            self.status_code = status
            self.headers = {'retry-after': '99'} if status == 429 else {}

        def json(self):
            return _page([_host('a.example.com')])

    def fake_get(url, headers=None, params=None, timeout=None):
        calls.append(headers)
        return Resp(statuses[len(calls) - 1])
    monkeypatch.setattr(subdomains.requests, 'get', fake_get)
    monkeypatch.setattr(subdomains.time, 'sleep', sleeps.append)
    return calls, sleeps


def test_ctlogs_waits_capped_on_429_and_retries_once(monkeypatch):
    calls, sleeps = _ctlogs_http(monkeypatch, [429, 200])
    data = subdomains._fetch_page('example.com', '', '', 'NetToolbox/9')
    assert data['hosts'][0]['host'] == 'a.example.com'
    # Retry-After 99 wird auf RETRY_AFTER_MAX gedeckelt.
    assert sleeps == [subdomains.RETRY_AFTER_MAX]
    assert calls[0]['User-Agent'] == 'NetToolbox/9'


@pytest.mark.parametrize('statuses,code', [
    ([429, 429], 'ctlogs_rate_limited'),
    ([401], 'ctlogs_bad_key'),
    ([503], 'ctlogs_busy'),
    ([500], 'ctlogs_error'),
])
def test_ctlogs_maps_http_errors_to_codes(monkeypatch, statuses, code):
    calls, _ = _ctlogs_http(monkeypatch, statuses)
    with pytest.raises(netcore.ProbeError) as exc:
        subdomains._fetch_page('example.com', '', 'k')
    assert exc.value.code == code
    assert len(calls) == len(statuses)
    assert calls[0]['Authorization'] == 'Bearer k'


def test_subdomain_findings_and_errors_are_translated():
    import json
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for name in ('de.json', 'en.json'):
        with open(os.path.join(here, 'locales', name), encoding='utf-8') as f:
            texts = json.load(f)
        for code in ('sub_found', 'sub_none', 'sub_wildcards', 'sub_unresolved',
                     'sub_truncated', 'sub_window', 'sub_window_anon'):
            assert 'f_' + code in texts, (name, code)
        for code in ('ctlogs_timeout', 'ctlogs_unreachable', 'ctlogs_rate_limited',
                     'ctlogs_bad_key', 'ctlogs_busy', 'ctlogs_error',
                     'ctlogs_bad_response'):
            assert 'err_' + code in texts, (name, code)
        for key in ('sub_title', 'sub_hint', 'field_host', 'field_dns_state',
                    'settings_group_ctlogs', 'field_ctlogs_api_key'):
            assert key in texts, (name, key)
