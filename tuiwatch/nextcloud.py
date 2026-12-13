"""Nextcloud: Kontakte lesen (CardDAV) und Markdown-Notizen ablegen (WebDAV).

Aus dem Adressbuch nur Name + E-Mail,
keine volle vCard-Fidelity, daher kein `vobject`/`caldav`, nur `requests` + Stdlib-XML.

Die Adressbuch-URL kommt komplett vom Nutzer (Nextcloud zeigt sie in der Kontakte-App
zum Kopieren an) — kein Zusammenbauen aus Server/Nutzername/Adressbuchname hier.
"""
import logging
import re
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import quote

import requests

log = logging.getLogger("tuiwatch")

_NS = {"d": "DAV:", "c": "urn:ietf:params:xml:ns:carddav"}
_REPORT_BODY = (
    '<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">'
    '<d:prop><d:getetag/><c:address-data/></d:prop>'
    '</c:addressbook-query>'
)
_PROPFIND_BODY = (
    '<d:propfind xmlns:d="DAV:"><d:prop><d:displayname/><d:resourcetype/></d:prop>'
    '</d:propfind>'
)
_EMAIL_RE = re.compile(r"^EMAIL[^:]*:(.+)$", re.MULTILINE)
_FN_RE = re.compile(r"^FN:(.+)$", re.MULTILINE)


def _unfold(vcard: str) -> str:
    """vCard-Zeilenumbrüche auflösen: Fortsetzungszeilen beginnen mit Leerzeichen/Tab
    und gehören zur vorherigen Zeile (RFC 6350 Line Folding)."""
    out = []
    for line in vcard.splitlines():
        if line[:1] in (" ", "\t") and out:
            out[-1] += line[1:]
        else:
            out.append(line)
    return "\n".join(out)


def _parse_vcard(vcard: str) -> list:
    """Ein vCard-Text → Liste von {name, email} (ein Eintrag je E-Mail-Adresse)."""
    text = _unfold(vcard)
    m = _FN_RE.search(text)
    name = (m.group(1).strip() if m else "") or ""
    return [{"name": name, "email": e.strip()} for e in _EMAIL_RE.findall(text) if e.strip()]


def parse_carddav_response(xml_bytes: bytes) -> list:
    """CardDAV-Multistatus-XML → Kontaktliste [{name, email}], alphabetisch nach Name."""
    root = ET.fromstring(xml_bytes)
    contacts = []
    for resp in root.findall("d:response", _NS):
        for data in resp.findall("d:propstat/d:prop/c:address-data", _NS):
            if data.text:
                contacts.extend(_parse_vcard(data.text))
    contacts.sort(key=lambda c: c["name"].lower())
    return contacts


def fetch_contacts(addressbook_url: str, user: str, app_password: str,
                   *, verbose: bool = False) -> list:
    """Kontakte eines Nextcloud-Adressbuchs holen. Bei Netzwerk-/Parse-Fehler: leere
    Liste (kein Crash — der E-Mail-Versand per Freitext bleibt davon unberührt)."""
    if not addressbook_url or not user:
        return []
    try:
        resp = requests.request(
            "REPORT", addressbook_url, auth=(user, app_password), data=_REPORT_BODY,
            headers={"Content-Type": "application/xml; charset=utf-8", "Depth": "1"},
            timeout=20, allow_redirects=False)  # Zugangsdaten nie an ein Umleitungsziel
        if resp.status_code not in (200, 207):
            if verbose:
                log.warning("Nextcloud-Kontakte: HTTP %s", resp.status_code)
            return []
        contacts = parse_carddav_response(resp.content)
    except Exception as e:
        if verbose:
            log.warning("Nextcloud-Kontakte-Fehler: %s: %s", type(e).__name__, e)
        return []
    if verbose:
        log.info("Nextcloud-Kontakte: %d gefunden", len(contacts))
    return contacts


def check_addressbook(addressbook_url: str, user: str, app_password: str,
                      *, verbose: bool = False) -> tuple[bool, str]:
    """Leichter Erreichbarkeits-Test des Adressbuchs für den Selbsttest — PROPFIND mit
    `Depth: 0` fragt nur die Eigenschaften des Adressbuchs ab, nicht seine Kontakte.
    Bewusst kein `fetch_contacts()`: das lädt bei jedem Selbsttest alle vCards, und
    dessen leere Liste kann „Adressbuch leer" wie „Server tot" bedeuten.

    Rückgabe (ok, Detailtext) — wirft nie."""
    if not addressbook_url or not user:
        return False, "nicht konfiguriert"
    try:
        resp = requests.request(
            "PROPFIND", addressbook_url, auth=(user, app_password), data=_PROPFIND_BODY,
            headers={"Content-Type": "application/xml; charset=utf-8", "Depth": "0"},
            timeout=20, allow_redirects=False)  # Zugangsdaten nie an ein Umleitungsziel
    except Exception as e:
        if verbose:
            log.warning("Nextcloud-Selbsttest: %s: %s", type(e).__name__, e)
        return False, type(e).__name__
    if resp.status_code not in (200, 207):
        return False, f"HTTP {resp.status_code}"
    name = ""
    try:
        root = ET.fromstring(resp.content)
        el = root.find("d:response/d:propstat/d:prop/d:displayname", _NS)
        name = (el.text or "").strip() if el is not None else ""
    except Exception:
        pass
    return True, (f'Adressbuch „{name}"' if name else "erreichbar")


def note_filename(name: str) -> str:
    """Dateiname ohne Endung: Zeichen raus, die Windows oder Obsidian-Links stören."""
    name = re.sub(r'[\\/:*?"<>|#^\[\]\x00-\x1f]+', " ", name)
    return re.sub(r"\s+", " ", name).strip(" .")[:120].strip(" .") or "Notiz"


def save_note(folder_url: str, user: str, app_password: str, name: str, text: str) -> tuple[bool, str]:
    """Legt `text` als neue .md-Datei im Ordner ab. Überschreibt nie: `If-None-Match: *`
    lässt den Server bei vorhandener Datei ablehnen, dann kommt die Uhrzeit an den Namen.
    Fehlt der Ordner, wird er (nur die letzte Ebene) angelegt.

    Rückgabe (ok, Dateiname bzw. Fehlertext) — wirft nie."""
    if not re.match(r"https?://", folder_url or ""):
        return False, "ungültige Ordner-URL"
    folder = folder_url.rstrip("/")
    auth = (user, app_password)

    def call(method, url, **kw):      # Zugangsdaten nie an ein Umleitungsziel
        return requests.request(method, url, auth=auth, timeout=20,
                                allow_redirects=False, **kw).status_code

    def put(fname):
        return call("PUT", f"{folder}/{quote(fname)}", data=text.encode("utf-8"),
                    headers={"Content-Type": "text/markdown; charset=utf-8",
                             "If-None-Match": "*"})
    base = note_filename(name)
    fname = base + ".md"
    try:
        status = put(fname)
        if status in (404, 409):      # Ordner fehlt
            made = call("MKCOL", folder)
            if made != 201:
                return False, f"Ordner nicht gefunden (HTTP {made})"
            status = put(fname)
        if status == 412:
            fname = f"{base} {datetime.now():%H-%M-%S}.md"
            status = put(fname)
    except requests.RequestException as e:
        log.warning("Nextcloud-Notiz: %s", type(e).__name__)
        return False, "Nextcloud nicht erreichbar"
    if status not in (200, 201, 204):
        log.warning("Nextcloud-Notiz: HTTP %s", status)
        return False, ("Zugangsdaten abgelehnt oder App-Passwort ohne Dateizugriff"
                       if status in (401, 403) else f"HTTP {status}")
    return True, fname
