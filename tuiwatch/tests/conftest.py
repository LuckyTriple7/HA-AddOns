"""Pytest-Setup: macht das Add-on-Modul `scraper` importierbar (liegt eine Ebene
über diesem tests/-Ordner) und stellt kleine Helfer für die Fixtures bereit."""
import json
import os
import sys
import tempfile
import threading

import pytest

# Die API-Tests melden sich wie der HA-Supervisor mit `X-Ingress-Path` an. Seit
# 0.113.7 glaubt app.py diesen Header nur noch, wenn ein SUPERVISOR_TOKEN in der
# Umgebung steht (sonst waere er ausserhalb von HA eine Login-Umgehung) — die
# Testumgebung stellt genau das her. Die Sperre selbst prueft
# tests/test_ingress_trust.py.
os.environ.setdefault("TUIWATCH_TRUST_INGRESS", "1")

# Laufen die Tests selbst in einem HA-Add-on (Webtop), ist dort ein SUPERVISOR_TOKEN
# gesetzt: push_ha_sensors() wuerde Testsensoren an das echte Home Assistant melden
# und vorhandene sensor.tuiwatch_* als verwaist loeschen.
os.environ.pop("SUPERVISOR_TOKEN", None)

# Der TripPilot-Fragebogen liegt standardmaessig unter /config/trippilot, und
# app.py legt dort beim Import README/questions.default.json an. Ohne eigenes
# Verzeichnis schrieben die Tests also in ein echtes /config und laesen einen dort
# liegenden (evtl. veralteten) questions.json statt der mitgelieferten Fragen.
os.environ.setdefault("TUIWATCH_TRIPPILOT_DIR", tempfile.mkdtemp(prefix="tuiwatch-trippilot-"))

# Ein Restore sichert vorher den aktuellen Stand; ohne eigenes Verzeichnis landete
# der im echten /config/backups.
os.environ.setdefault("TUIWATCH_BACKUP_DIR", tempfile.mkdtemp(prefix="tuiwatch-backups-"))

HERE = os.path.dirname(__file__)
ROOT = os.path.dirname(HERE)              # …/tuiwatch
FX = os.path.join(HERE, "fixtures")
sys.path.insert(0, ROOT)


def load_fixture(name: str):
    """Lädt eine (echte, reduzierte) TUI-API-Antwort aus tests/fixtures/."""
    with open(os.path.join(FX, name), encoding="utf-8") as f:
        return json.load(f)


class FakeResp:
    """Minimaler requests.Response-Ersatz für die Monkeypatch-Tests."""
    def __init__(self, data, status: int = 200):
        self._data = data
        self.status_code = status

    def json(self):
        return self._data


class _RequestsPassthrough:
    """Ersetzt in Tests die modulweite Session von scraper.py (`_http`). Die Tests
    monkeypatchen `scraper.requests.get/post` — eine echte Session würde daran
    vorbei direkt ins Netz gehen. Aufgelöst wird erst beim Aufruf, damit auch
    ein erst im Test gesetzter Patch greift."""
    def get(self, *a, **k):
        import requests
        return requests.get(*a, **k)

    def post(self, *a, **k):
        import requests
        return requests.post(*a, **k)


@pytest.fixture(autouse=True)
def _scraper_http_passthrough(monkeypatch):
    import scraper
    monkeypatch.setattr(scraper, "_http", _RequestsPassthrough())


@pytest.fixture(autouse=True)
def _no_leaked_threads(monkeypatch):
    """Wartet am Testende auf Hintergrund-Threads, die der Test gestartet hat.

    `app` wird je Test per reload im SELBEN Namensraum neu geladen. Ein uebrig
    gebliebener Thread schreibt deshalb in die Datenbank des naechsten Tests (so
    schlug der Digest-Test nur ab und zu fehl). Haengt von `monkeypatch` ab, damit
    die Mocks waehrend des Wartens noch gelten."""
    before = set(threading.enumerate())
    yield
    for t in set(threading.enumerate()) - before:
        t.join(timeout=10)
        if t.is_alive():
            pytest.fail(f"Hintergrund-Thread laeuft nach dem Test weiter: {t.name} "
                        "(im Test `_spawn` ersetzen)")


@pytest.fixture
def fx():
    return load_fixture


@pytest.fixture
def fake_resp():
    return FakeResp
