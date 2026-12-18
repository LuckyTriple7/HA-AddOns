#!/usr/bin/env python3
"""Flugplan ab/nach Wien-Schwechat (VIE), aus der Abflug-/Ankunftstafel
gesammelt.

Fünfter Flugplan neben STR/FRA/MUC/FKB. Wien veröffentlicht keinen
Saisonflugplan; die Website lädt nur ihre Tafel aus zwei offenen JSON-Dateien
(kein Auth, kein Cookie, Details: SCRAPING_VIE.md):

    GET https://viennaairport.com/jart/prj3/va/data/flights/out.json  (Abflüge)
    GET https://viennaairport.com/jart/prj3/va/data/flights/inc.json  (Ankünfte)

Die Tafel reicht nur von heute bis morgen. Deshalb wird wie bei
fra_board_client.py über ein rollierendes Fenster gesammelt (auf Platte
gemerkt) und daraus ein Wochentagsraster in derselben Zeilenform wie FKB
gebaut. **Grenzen:** zeigt nur, was in den letzten ROLLING_DAYS Tagen geflogen
ist (keine künftigen Saisons), und ist in der ersten Woche nach dem Einschalten
lückenhaft. `date_from`/`date_till` sind der beobachtete Zeitraum, keine
amtliche Gültigkeit.
"""
import json
import logging
import os
import threading
import time
from datetime import date

import requests

import atomic_io

from scraper import USER_AGENT  # keine eigene UA-Konstante duplizieren

log = logging.getLogger("tuiwatch.vieflights")

_URLS = {
    "departure": "https://viennaairport.com/jart/prj3/va/data/flights/out.json",
    "arrival": "https://viennaairport.com/jart/prj3/va/data/flights/inc.json",
}
_HEADERS = {"User-Agent": USER_AGENT, "Accept": "application/json"}

# Die Tafel reicht ~24 h voraus und enthält den ganzen laufenden Tag — alle 6 h
# abrufen verpasst nichts.
REFRESH_INTERVAL = 6 * 3600
CACHE_TTL = REFRESH_INTERVAL  # gleicher Name wie bei den anderen Flugplänen (Zeitplan-Übersicht)
ROLLING_DAYS = 14             # zwei Wochen: wöchentliche Flüge tauchen sicher auf

_DATA = os.environ.get("TUIWATCH_DATA", "/data")
_STATE_PATH = _DATA + "/vie_board_flights.json"

_WEEKDAYS = ("Mo", "Di", "Mi", "Do", "Fr", "Sa", "So")

_lock = threading.Lock()
_obs: dict[str, dict] = {}    # "Datum|Richtung|Flugnr|Ziel" -> Beobachtung
_loaded = False
_last_fetch_ts = 0.0


def _ensure_loaded():
    """Zustand einmalig von Platte laden (lazy, kein Datei-I/O beim Import)."""
    global _loaded, _obs
    if _loaded:
        return
    _loaded = True
    try:
        with open(_STATE_PATH, encoding="utf-8") as f:
            _obs = json.load(f)
    except FileNotFoundError:
        _obs = {}
    except Exception as e:
        log.warning("VIE-Zustand nicht lesbar (%s): %s", _STATE_PATH, e)
        _obs = {}


def _observations(flights, direction: str) -> dict[str, dict]:
    """Tafel-Einträge → Beobachtungen je Flug, Tag und Ziel. Gestrichene Flüge
    (Status CNX) und Einträge ohne Flugnummer/Zeit/IATA-Code fallen raus."""
    out = {}
    places_key = "destinations" if direction == "departure" else "origins"
    for f in flights if isinstance(flights, list) else []:
        if not isinstance(f, dict):
            continue
        fn = " ".join(str(f.get("fn") or "").split())
        sched = str(f.get("schedule") or "")   # Ortszeit Wien, "2026-12-16T06:00:00.000"
        if not fn or len(sched) < 16 or ((f.get("status") or {}).get("code") == "CNX"):
            continue
        day, hhmm = sched[:10], sched[11:16]
        airline = f.get("airline") or {}
        plane = f.get("aircraft") or {}
        # Mehrere Ziele = Zwischenlandung; jedes davon ist von VIE aus erreichbar.
        for p in f.get(places_key) or []:
            code = str((p or {}).get("iataCode") or "")
            if len(code) != 3:
                continue
            city = p.get("city") or {}
            out[f"{day}|{direction}|{fn}|{code}"] = {
                "date": day, "dir": direction, "fn": fn,
                "al": str(airline.get("iataCode") or ""), "an": str(airline.get("name") or ""),
                "code": code, "name": str(p.get("nameDE") or p.get("name") or code),
                "country": str((city.get("country") or {}).get("nameDE") or ""),
                "time": hhmm, "plane": str(plane.get("description") or plane.get("type") or ""),
                "ptype": str(plane.get("type") or ""),   # IATA-Typcode (320, 32N) für den Sitzplan-Link
            }
    return out


def refresh(*, verbose: bool = False) -> bool:
    """Beide Tafeln abrufen und ins rollierende Fenster einmischen. True bei
    Erfolg, False, wenn eine der beiden nicht abrufbar war (dann bleibt der
    alte Stand unverändert)."""
    global _last_fetch_ts
    _ensure_loaded()
    new: dict[str, dict] = {}
    for direction, url in _URLS.items():
        try:
            resp = requests.get(url, headers=_HEADERS, timeout=30)
            if resp.status_code != 200:
                log.warning("VIE-Tafel HTTP %s (%s)", resp.status_code, direction)
                return False
            monitor = (resp.json() or {}).get("monitor") or {}
        except Exception as e:
            log.warning("VIE-Tafel-Abruf fehlgeschlagen (%s): %s", direction, e)
            return False
        # Die Liste heißt in beiden Dateien "departure" (auch bei den Ankünften,
        # live gesehen) — deshalb die erste Liste nehmen statt auf den Namen zu bauen.
        flights = next((v for v in monitor.values() if isinstance(v, list)), [])
        new.update(_observations(flights, direction))
    cutoff = time.strftime("%Y-%m-%d", time.localtime(time.time() - ROLLING_DAYS * 86400))
    with _lock:
        _obs.update(new)
        for k in [k for k, o in _obs.items() if o["date"] < cutoff]:
            del _obs[k]
        _last_fetch_ts = time.time()
        try:
            atomic_io.write_json(_STATE_PATH, _obs, ensure_ascii=False)
        except Exception as e:
            log.warning("VIE-Zustand nicht speicherbar (%s): %s", _STATE_PATH, e)
        total = len(_obs)
    if verbose:
        log.info("VIE-Tafel: %d Flüge gelesen, %d Beobachtungen im %d-Tage-Fenster",
                 len(new), total, ROLLING_DAYS)
    return True


def last_fetch_ts() -> float:
    """Zeitpunkt des letzten erfolgreichen Abrufs (0 = noch nie) — für die
    Zeitplan-Übersicht (app.py `_schedule_overview`)."""
    with _lock:
        return _last_fetch_ts


def ensure_fresh(*, verbose: bool = False) -> bool:
    _ensure_loaded()
    with _lock:
        fresh = _last_fetch_ts and (time.time() - _last_fetch_ts) < REFRESH_INTERVAL
    if fresh:
        return True
    return refresh(verbose=verbose) or bool(_obs)  # alter Stand ist besser als nichts


def _weekdays_short(days: set[int]) -> str:
    """Wochentage → `Mo, Di, Do` bzw. `täglich` (Darstellung wie STR/MUC/FKB)."""
    if len(days) == 7:
        return "täglich"
    return ", ".join(_WEEKDAYS[d] for d in sorted(days))


def _rows() -> list[dict]:
    """Beobachtungen → Verbindungen mit Wochentagsraster, in der Zeilenform von
    fkb_flights_client. Gruppiert nach Richtung, Flugnummer, Ziel und Uhrzeit —
    fliegt dieselbe Nummer an verschiedenen Tagen zu verschiedenen Zeiten, gibt
    es wie bei STR mehrere Zeilen. Name, Airline und Flugzeug stammen aus der
    jüngsten Beobachtung."""
    groups: dict[tuple, dict] = {}
    with _lock:
        for o in _obs.values():
            g = groups.setdefault((o["dir"], o["fn"], o["code"], o["time"]),
                                  {"days": set(), "from": o["date"], "till": o["date"], "o": o})
            g["days"].add(date.fromisoformat(o["date"]).weekday())
            g["from"] = min(g["from"], o["date"])
            if o["date"] >= g["till"]:
                g["till"], g["o"] = o["date"], o
    rows = []
    for g in groups.values():
        o = g["o"]
        rows.append({
            "direction": o["dir"], "airline_code": o["al"], "airline_name": o["an"],
            "flight_no": o["fn"], "airport_code": o["code"], "airport_name": o["name"],
            "country": o["country"],
            # Die Tafel kennt nur die Zeit in Wien, nicht die am anderen Ende.
            "departure": o["time"] if o["dir"] == "departure" else "",
            "arrival": o["time"] if o["dir"] == "arrival" else "",
            "weekdays_short": _weekdays_short(g["days"]),
            "date_from": g["from"], "date_till": g["till"],
            "season": "", "plane": o["plane"], "seats": "",
            "plane_code": o.get("ptype", ""),   # vor 0.133.1 gesammelte Einträge haben keinen
        })
    return rows


def _since() -> str:
    with _lock:
        return min((o["date"] for o in _obs.values()), default="")


def list_destinations(*, verbose: bool = False) -> list[dict] | None:
    """Alle Ziele, die im Fenster ab VIE angeflogen wurden — nur Abflüge, über
    den IATA-Code dedupliziert, alphabetisch. None, wenn noch nie geladen."""
    if not ensure_fresh(verbose=verbose):
        return None
    seen: dict[str, dict] = {}
    for r in _rows():
        if r["direction"] == "departure" and r["airport_code"] not in seen:
            seen[r["airport_code"]] = {"code": r["airport_code"], "name": r["airport_name"],
                                       "country": r["country"]}
    return sorted(seen.values(), key=lambda d: d["name"])


def search(query: str = "", direction: str = "", date_from: str = "",
           date_till: str = "", limit: int = 400, verbose: bool = False) -> dict | None:
    """Verbindungen filtern (gleiche Aufrufform wie fkb_flights_client.search).

    `query` sucht in Zielcode, Name, Land, Airline und Flugnummer; `direction`
    ist `departure`, `arrival` oder leer; `date_from`/`date_till` (`YYYY-MM`)
    vergleichen gegen den beobachteten Zeitraum. Zusätzlich `since` = ältester
    Tag im Fenster, damit die Oberfläche sagen kann, seit wann gesammelt wird."""
    if not ensure_fresh(verbose=verbose):
        return None
    rows = _rows()
    q = (query or "").strip().lower()
    df = (date_from or "").strip()[:7]
    dt = (date_till or "").strip()[:7]
    out = []
    for r in rows:
        if direction and r["direction"] != direction:
            continue
        if df and r["date_till"][:7] < df:
            continue
        if dt and r["date_from"][:7] > dt:
            continue
        if q and q not in " ".join((r["airport_code"], r["airport_name"], r["country"],
                                    r["airline_name"], r["flight_no"])).lower():
            continue
        out.append(r)
    out.sort(key=lambda r: (r["airport_name"], r["departure"] or r["arrival"], r["flight_no"]))
    return {"rows": out[:limit], "total": len(out), "count": len(rows),
            "fetched_ts": last_fetch_ts(), "since": _since(), "window_days": ROLLING_DAYS}
