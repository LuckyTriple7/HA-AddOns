# Changelog

## [0.12.0.2] - 2026-12-29
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.12.0.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [0.12.0] - 2026-12-21
- Neues Erscheinungsbild: neutrales Graphit statt der GitHub-Farben, das Blau aus dem App-Icon als einzige Akzentfarbe (Hauptschaltfläche, gewählter Reiter, Fokus)
- Logo im Kopf und auf der Anmeldeseite zeigt jetzt dasselbe Netz-Dreieck wie das App-Icon statt einer Stecknadel
- Gesamtbericht: Gesamtpunktzahl groß, die Kategorien als Liste mit Balken; farbig ist nur, was unter 80 Punkten liegt
- Gesamtbericht: Das Urteil heißt jetzt „Schwerster Befund“, damit „Kritisch“ neben 90 Punkten nicht widersprüchlich wirkt; Prüfungskarten haben Abstand zueinander
- Ruhigere Schrift (keine fetten Überschriften, keine Großbuchstaben in Tabellenköpfen), einheitliche Abstände und Rundungen, sichtbarer Tastatur-Fokus
- Info-Befunde grau statt blau, damit Blau nur für Bedienelemente steht

## [0.11.1] - 2026-12-21
- Amazon Route 53 wird als DNS-Anbieter erkannt (Nameserver wie ns-180.awsdns-22.com), in der Technik-Erkennung und im Hoster-Teil des IP-Lookups

## [0.11.0] - 2026-12-21
- IP-Lookup zeigt bei einer Domain eine Karte „Hoster“: Webserver-Betreiber, DNS-Anbieter (Nameserver) und Mail-Anbieter (MX)
- Erkennt, wenn die Seite hinter einem CDN liegt (Cloudflare, Fastly, Akamai, Amazon CloudFront, Sucuri, Imperva). Dann ist der eigentliche Hoster verdeckt, und die Karte sagt das

## [0.10.8] - 2026-12-20
- Sicherheit: pip nach dem Bauen entfernt, es brachte eine veraltete setuptools-Kopie mit (CVE-2025-47273)

## [0.10.7] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [0.10.6.2] - 2026-12-14

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.10.6.1] - 2026-12-08

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.10.6] - 2026-12-05

- Ungültige Einträge in `trusted_proxies` werden nur noch einmal gemeldet statt bei jeder Anfrage, und ohne den Wert ins Protokoll zu schreiben (CodeQL py/clear-text-logging-sensitive-data)
- Test-Hilfsroute antwortet mit JSON (CodeQL py/reflective-xss)

## [0.10.5] - 2026-12-05

- **Sicherheit:** Am LAN-Port 17798 reichte die Kopfzeile `X-Ingress-Path`, um ohne Anmeldung als Verwalter zu arbeiten. Sie zählt jetzt nur noch, wenn die Anfrage vom Supervisor (172.30.32.2) kommt
- **Sicherheit:** `X-Forwarded-For` wird nur noch vom Supervisor und von Adressen aus der neuen Option `trusted_proxies` übernommen. Vorher ließ sich die Login-Sperre mit wechselnden Fantasie-Adressen umgehen
- Wer einen Reverse Proxy vor Port 17798 betreibt, trägt dessen Adresse in `trusted_proxies` ein, sonst zählt die Login-Sperre die Proxy-Adresse
- Tests für Ingress-Erkennung und Proxy-Kopfzeilen

## [0.10.4] - 2026-12-05

- Subdomain-Suche sendet jetzt die NetToolbox-Kennung als User-Agent an api.ctlogs.dev statt der Standardkennung von python-requests
- Tests für die Wartezeit bei 429 und die Fehlerzuordnung (401, 503, sonstige) der CT-Log-Abfrage

## [0.10.3.5] - 2026-11-30

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.10.3.4] - 2026-11-23

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.10.3.3] - 2026-11-09

- Abhängigkeit aktualisiert: dnspython 2.9.1 → 2.9.2

## [0.10.3.2] - 2026-11-09

- Abhängigkeit aktualisiert: aioquic 1.7.0 → 1.7.2

## [0.10.3.1] - 2026-11-02

- Abhängigkeit aktualisiert: dnspython 2.9.0 → 2.9.1

## [0.10.3] - 2026-10-27

- Build: Basis-Image fest auf Alpine 3.24 (`python:3.15-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [0.10.2.1] - 2026-10-26

- Abhängigkeit aktualisiert: python 3.14-alpine → 3.15-alpine

## [0.10.2] - 2026-10-24

- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [0.10.1] - 2026-10-23

- Abhängigkeiten aktualisiert: aioquic 1.3.0 → 1.7.0, dnspython 2.8.0 → 2.9.0, cryptography 50.0.1 → 50.0.2

## [0.10.0] - 2026-09-07

### Added
- **Subdomain-Suche** im DNS-Reiter. Listet jeden Namen unter einer Domain, der je in einem
  öffentlichen Zertifikat stand — Certificate Transparency macht das seit 2013 zwangsläufig
  öffentlich, auch für Hosts, die längst abgeschaltet sind oder nie in einer erreichbaren
  Zonendatei standen. Je Name: Anzahl der Zertifikate, erstes und letztes Auftauchen,
  Ablauf des jüngsten Zertifikats und die Live-Auflösung samt A-Records. *Liste kopieren*
  legt die nackten Namen in die Zwischenablage.
  - Namen mit Zertifikat, die gerade nicht auflösen, werden gesondert genannt — aber als
    Hinweis, nicht als Mangel: das ist oft ein vergessener Host, ebenso oft ein Name, der
    absichtlich nur intern auflöst (Split-DNS). Platzhalter (`*.beispiel.de`) zählen dabei
    nicht mit, die lösen nie selbst auf.
  - Quelle ist api.ctlogs.dev — die CT-Logs selbst sind Merkle-Bäume mit Millionen Einträgen
    pro Tag, sie ohne fertigen Index zu durchsuchen hieße, sie erst komplett einzulesen.
  - **Optionaler API-Schlüssel** in den Einstellungen (verschlüsselt wie die übrigen
    Geheimfelder). Ohne Schlüssel läuft die Suche anonym: eine Abfrage je Sekunde aus einem
    gemeinsamen Kontingent, das unter Last abweist. Ein kostenloser Schlüssel
    (account.ctlogs.dev, Anmeldung mit GitHub oder Google, 10.000 Abfragen im Monat,
    nicht-kommerziell) hebt beides auf. Das Zeitfenster von 90 Tagen bleibt in beiden Fällen
    und steht als Befund im Ergebnis — was älter ist, hat nur der kostenpflichtige Tarif.
  - Die Seitenfolge hält den Takt von einer Anfrage je Sekunde selbst ein und fasst bei einer
    Bremsantwort (429) einmal nach, statt in einen Fehler zu laufen; nach fünf Seiten
    (500 Namen) bricht sie ab und sagt das auch.

## [0.9.0] - 2026-09-07

### Added
- **Konsole in der Oberfläche** (Terminal-Symbol im Kopf, nur für Verwalter). Zeigt live mit,
  was das Add-on gerade tut: jede Prüfung mit Ziel, Ergebnisstufe, Dauer und Backend, jeden
  Lauf des Monitorings, jeden Schritt eines Gesamtberichts und jeden Fehlschlag mit seinem
  Fehlercode. Bisher stand all das nur im Add-on-Protokoll von Home Assistant — wer über
  Ingress arbeitet, musste dafür das Fenster wechseln, und ein Monitor, der sauber mit einem
  Fehlercode zurückkam, tauchte dort gar nicht auf.
  - **Details-Schalter** hängt zusätzlich jede einzelne DNS-Abfrage (Typ, Name, Resolver,
    Trefferzahl, Dauer) und jeden HTTP-Abruf (Adresse, Status, Bytes, Dauer) an. Umschaltbar
    zur Laufzeit, ohne Neustart; der Dauerzustand bleibt die Add-on-Option
    *Ausführliches Protokoll*.
  - Filter je Stufe (ERROR/WARN/INFO/DEBUG), Textsuche, Leeren, verschieb- und
    vergrößerbares Fenster. Die Auswahl überlebt einen Seitenwechsel.
  - Der Puffer (1500 Zeilen) liegt nur im Speicher und ist Verwaltern vorbehalten: er
    enthält die Prüfziele aller Konten, und Domains und IP-Adressen anderer Leute haben
    weder auf der Platte noch in fremden Sitzungen etwas verloren.
  - Fremde Bibliotheken bleiben auf WARNING gedämpft (urllib3 & Co. protokollieren auf DEBUG
    jede Verbindung und jeden Header und verdrängten sonst binnen Sekunden alles Eigene).

## [0.8.2] - 2026-09-07

### Fixed
- **Die Technik-Erkennung kennzeichnet Bot-Schutzwände jetzt genauso wie die HTTP-Prüfung.**
  Steht ein Wächter davor (Anubis, Cloudflare-Challenge), untersucht sie dessen Prüfseite:
  eigenes Markup, eigene Kopfzeilen, eigene Cookies. Sichtbar war das nirgends — das Ergebnis
  las sich wie eine Aussage über die eigentliche Seite. Neu: Plakette mit dem Namen des
  Wächters, ein Befund, der es benennt, und die Hygiene-Urteile fallen weg, die sonst dem
  Falschen angelastet würden (Anubis' eigenes Cookie hat kein `HttpOnly`, weil sein Skript es
  lesen muss; der `Server`-Header ist der des Wächters). „Keine Technik erkannt“ erscheint dort
  ebenfalls nicht mehr — das wäre eine Aussage über den Wächter, nicht über die Seite.

## [0.8.1] - 2026-09-07

### Fixed
- **Bot-Schutzwände melden keine fehlenden Sicherheits-Header mehr.** Steht vor einer Seite
  ein Wächter wie Anubis (in NPMplus zuschaltbar) oder eine Cloudflare-Challenge, beantwortet
  der die Anfrage selbst: HTTP 200, ausgeliefert wird aber dessen Prüfseite. Deren Kopfzeilen
  sind die des Wächters — `Content-Security-Policy`, `X-Frame-Options` und `Permissions-Policy`
  fehlen dort schlicht, obwohl der Server dahinter sie sehr wohl setzt. Gemeldet wurde das als
  „fehlt“ samt roter Gesamtwertung, also eine Falschaussage über eine fremde Seite. Die
  Prüfseite wird jetzt erkannt (Anubis am Cookie `*-anubis-*` bzw. am eingebetteten
  `anubis_challenge`, Cloudflare an `cf-mitigated: challenge` bzw. `/cdn-cgi/challenge-platform`);
  die nicht sichtbaren Kopfzeilen erscheinen dann als „nicht messbar“ statt als Mangel, eine
  Plakette nennt den Wächter, und die Punktzahl zieht sie nicht mehr ab. Tatsächlich gesetzte
  Kopfzeilen (HSTS, `X-Content-Type-Options`, `Referrer-Policy`) werden weiter normal bewertet.
- **Ziele ohne funktionierendes HTTPS brechen die Prüfung nicht mehr ab.** Ein ohne Schema
  eingetipptes Ziel wird zu `https://` ergänzt; Weiterleitungsdienste mancher Registrare
  antworten aber nur über HTTP (`fim-hv.de` -> `hausfairwaltet.de`). Dort scheiterte der
  HTTPS-Versuch am Zertifikat, und HTTP-Prüfung, Technik, SEO, WordPress und Bot-Prüfung
  endeten mit einem Fehler, statt der Kette zu folgen. Jetzt wird nach einem
  HTTPS-Fehlschlag über HTTP nachgefasst — aber nur, wenn der Benutzer selbst kein Schema
  angab: wer `https://` eintippt, bekommt weiter den ehrlichen Fehler. Der Rückfall steht als
  Befund im Ergebnis, und im Statuswächter trägt ihn der Fingerabdruck (`200@http` statt
  `200`), damit ein frisch kaputtes Zertifikat eine Meldung auslöst statt still zu bleiben.

### Changed
- Die Weiterleitungskette in der Antwort der HTTP-Prüfung enthält keine Seitenrümpfe mehr.
  Die dienen nur der Wächter-Erkennung und hätten Antwort und Schnappschuss um bis zu 8 KB
  je Sprung aufgebläht.

## [0.8.0] - 2026-09-06

### Changed
- **Waitress statt Flasks eingebautem Server.** Werkzeugs Entwicklungsserver legt pro Anfrage
  einen neuen Thread an, ohne Obergrenze, und kennt weder Verbindungslimit noch Timeout für
  hängende Verbindungen — auf dem direkten LAN-Port 17798 ist das angreifbar. Waitress
  arbeitet mit festem Thread-Pool (8) und Warteschlange. Nebenbei verschwindet die Kopfzeile
  `Server: Werkzeug/3.1.8 Python/3.14.7`, die Framework *und* exakte Python-Version verriet —
  genau so eine Kopfzeile meldet die HTTP-Prüfung dieses Add-ons bei fremden Servern als Befund.
  - `clear_untrusted_proxy_headers=False` ist dabei Pflicht: Waitress löscht `X-Forwarded-*`
    standardmäßig, bevor die Anwendung sie sieht. Ohne die Einstellung käme hinter dem
    HA-Ingress für jeden Aufrufer dieselbe Adresse an, und Sperrlisten wie Ratenbegrenzung
    träfen alle Benutzer gemeinsam. (MyPage ist beim gleichen Wechsel genau darüber
    gestolpert, v0.8.10.) Im Versuch nachgestellt: mit Waitress-Standard sieht ProxyFix
    `127.0.0.1`, mit der Einstellung die echte Adresse.
  - Lange Prüfungen werden nicht abgeschnitten: Waitress schließt einen Kanal nur, solange
    keine Anfrage darauf läuft (`if (not channel.requests) and channel.last_activity < cutoff`).
  - `dev_run.py` startet jetzt denselben Server wie der Container statt eines eigenen
    `app.run()` — sonst prüft der Testlauf einen anderen Stack als den ausgelieferten.

### Added
- **Technik-Erkennung kennt Flask, Werkzeug und Waitress.** Django, Express, Rails, Gunicorn
  und Uvicorn waren längst drin, Flask fehlte bei 169 Regeln komplett; ein unverblümtes
  `Server: Werkzeug/3.1.8` ergab bisher nur „Python".
  - **Werkzeug** und **Waitress** über den `Server`-Header, mit Version. Werkzeug nennt die
    Python-Version gleich mit (`Werkzeug/3.1.8 Python/3.14.7`) — die wird jetzt ausgelesen.
  - **Flask** über sein signiertes Sitzungscookie: Name `session`, Wert
    `<Nutzlast>.<Zeitstempel>.<Signatur>` aus itsdangerous, beginnend mit `eyJ` oder `.eJ`.
    Der Server-Header allein taugt dafür nicht — Werkzeug trägt auch eine blanke
    WSGI-Anwendung.
  - Ein **JWT** sieht genauso aus (gleiche drei Abschnitte, ebenfalls `eyJ`) und ist
    ausgenommen: bei Flask ist der erste Abschnitt der Sitzungsinhalt, beim JWT der Kopf mit
    `alg`/`typ`. Ohne diesen Ausschluss meldete jeder Express-Dienst mit JWT im Cookie
    `session` fälschlich Flask.
- Regeln können den **Wert** eines Cookies prüfen (`cookie_value`), nicht nur den Namen —
  `session` heißt bei Flask genauso wie bei jeder selbstgebauten Anmeldung.

### Fixed
- **Der Vorfilter drehte Regeln mit negativem Lookaround um.** `_literal_of` sucht die längste
  Zeichenfolge, die vorkommen *muss*, um Regeln billig zu überspringen — zog sie aber auch aus
  `(?!...)` heraus. Aus `eyJ(?!hbGciOi|0eXAi)` wurde „hbgcioi" als Vorbedingung, die Regel
  sprang also nur noch in genau dem Fall an, den sie ausschließen soll. Lookarounds werden
  jetzt vor der Suche entfernt; Klammern innerhalb einer Zeichenklasse zählen dabei nicht als
  Gruppenanfang. Betraf auch den importierten Wappalyzer-Datensatz, dort still.

## [0.7.8] - 2026-09-06

### Fixed
- **Stufen-Plaketten in den Befundzeilen brachen senkrecht um.** In den schmalen Karten der
  Mail-Gesundheit stand „Kritisch" oder „Hinweis" als ein Buchstabe pro Zeile untereinander.
  Ursache war eine Regel aus 0.7.6 (`.finding-list li > span { min-width: 0 }`), die lange
  Befundtexte umbrechen lassen sollte — sie traf aber auch die Plakette daneben, und die
  schrumpfte im Flex-Container auf 29 px Breite bei 64 px Höhe.
- **Die Stufe steht in den Befundzeilen jetzt nur noch im farbigen Balken links.** Als
  Plakette wiederholte sie in jeder einzelnen Zeile, was die Farbe schon sagt, und fraß dabei
  die halbe Kartenbreite. Der Balken ist dafür von 2 auf 3 px verbreitert; der Klartext
  („Kritisch", „Achtung", …) bleibt als Titel der Zeile erreichbar, damit die Information
  nicht rein farblich kodiert ist.
- **Dieselbe Fehlerklasse für alle Plaketten geschlossen.** `.badge` bekommt `flex: none`,
  kann also in keiner Flex-Zeile mehr zusammengequetscht werden, und `max-width: 100%` hält
  eine lange Plakette trotzdem in ihrer Karte — umgebrochen wird dann an Leerzeichen statt
  zeichenweise. Das betrifft alle Reiter, nicht nur die Mail-Gesundheit.
- **Statuswächter zeigte bei einem Fehler auf die falsche Adresse.** Scheiterte die Kette erst
  nach einer Weiterleitung, wurde die halbfertige Kette verworfen und die Startadresse als
  Fehlerort gemeldet — bei `http://2-ways.de` also `http://2-ways.de`, obwohl dort nichts
  kaputt ist: der Zertifikatsfehler tritt erst auf `https://2-ways.de` auf. `follow_redirects`
  sammelt die Sprünge jetzt mit, während sie entstehen, und die Meldung nennt den Sprung, der
  wirklich fehlschlug.

## [0.7.7] - 2026-09-06

### Added
- **Neuer Monitor-Typ „HTTP-Statuscode".** Meldet jede Änderung des Statuscodes einer
  Adresse — auch dann, wenn die Bewertungsstufe gleich bleibt (`500` → `503` ist zweimal
  „Kritisch", aber sehr wohl eine Änderung). Der bestehende Typ „Erreichbarkeit" konnte das
  nicht: der bewertet die Sicherheitskopfzeilen mit und steht dadurch auf fast jeder Seite
  dauerhaft auf „Achtung"/„Kritisch" — ein Ausfall von `200` auf `503` bewegte diese Stufe
  gar nicht und löste nie eine Benachrichtigung aus.
  - Weiterleitungen werden verfolgt (bis zu 8 Sprünge), gemeldet wird der Code am **Ende**
    der Kette. `domain.de` genügt also — ein vorangestelltes `http://` ist nicht nötig und
    ändert am Ergebnis nichts, weil das `301` von nginx nur ein Zwischenschritt ist.
  - Antwortet der Server gar nicht mehr (Name nicht auflösbar, Zeitüberschreitung, keine
    Verbindung, TLS-Fehler, Weiterleitungsschleife), ist das jetzt ein gemeldeter Zustand
    statt eines stillen Laufzeitfehlers. Ausgerechnet der härteste Ausfall blieb bisher stumm.
  - Die Antwortzeit in Millisekunden steht mit in der Meldung.

### Fixed
- **Der HTTP-Statuscode war in „HTTP-Header, Weiterleitungen und HTTP/3" nirgends zu sehen.**
  Er wurde ermittelt, aber nur innerhalb der Weiterleitungstabelle gezeigt — und die
  erscheint erst ab zwei Sprüngen. Bei einer Seite, die direkt mit `200` (oder `503`)
  antwortet, fehlte das eigentliche Ergebnis der Abfrage komplett. Jetzt steht der Code als
  eigene Plakette neben HTTPS und HTTP/3, farbig nach Bereich (2xx grün, 3xx blau, ab 4xx rot).
- **Zwei Fehlertexte waren doppelt vergeben und überschrieben still die neuen aus 0.7.5.**
  `err_unauthorized` und `err_csrf` standen in `locales/de.json` und `locales/en.json`
  jeweils zweimal; beim Einlesen gewinnt der letzte Eintrag, also erschien weiterhin
  „Nicht angemeldet." statt „Sitzung abgelaufen — bitte neu anmelden.". Die alten
  Zweitbelegungen entfernt.

### Changed
- Die Monitor-Datenbank merkt sich pro Wächter zusätzlich einen Zustands-Fingerabdruck
  (`last_state`, Schema 2). Bestehende Datenbanken werden beim Start automatisch erweitert;
  für alle übrigen Monitor-Typen ändert sich nichts.

## [0.7.6] - 2026-09-06

### Fixed
- **Technik-Erkennung: langer Versionstext lief aus der Karte.** Eine Regel hatte statt der
  Version einen Cache-Buster eingefangen (`2E477967E482F32E65D4EA9B`), und die Bewertung
  („sicher") wurde rechts aus der Karte geschoben. Zwei Stellen behoben:
  - `nettech.py` nimmt einen Versionsfund nur noch an, wenn er wie eine Version aussieht
    (`3.7.1`, `v2.0.0-beta1`, `20240115`). Hashes und Zufallszeichen werden verworfen —
    lieber keine Version zeigen als eine erfundene. Der Fund selbst bleibt als Beleg im
    Tooltip stehen.
  - Im Layout schrumpft jetzt die Version zuerst und schneidet mit Auslassungspunkten ab,
    der Name danach; die Bewertung rechts weicht nie.
- **Gleicher Fehler an drei weiteren Stellen vorbeugend behoben.** Plaketten (`.chip`) mit
  langer Adresse oder langem Hostnamen umbrechen jetzt innerhalb der Plakette statt die
  Karte zu sprengen; Befund-Zeilen und Karten-Überschriften mit servergeliefertem Namen
  (Wächter, Bot-Schutz, Snapshot-Domain) halten ihre Plakette in der Karte.

## [0.7.5] - 2026-09-06

### Fixed
- **Abgelaufene Sitzung zeigte nur Fehler statt zur Anmeldung zu führen.** Jeder Aufruf
  kam mit `401` zurück, die Seite blieb stehen und meldete Fehler um Fehler; erst ein
  Neuladen brachte die Anmeldemaske. Jetzt führt der erste `401` mit einem Hinweis
  zurück zur Anmeldung.
- **Nach 12 Stunden scheiterte jedes Absenden auf einer offen gelassenen Seite.** Der
  CSRF-Merkzettel läuft früher ab als die Sitzung (12 h gegen 24 h) — die Sitzung war
  noch gültig, aber der Server lehnte jedes `POST` mit `csrf` ab, bis der Benutzer neu
  lud. Neue Route `GET /api/csrf` holt einen frischen Merkzettel, der fehlgeschlagene
  Aufruf wird einmal automatisch wiederholt.

## [0.7.4] - 2026-09-05

### Fixed
- **`SyntaxWarning: invalid escape sequence '\;'`** beim Start (`wapimport.py:210`). Ein
  unescapetes `\;` in einem normalen (nicht rohen) Docstring — reine Doku, keine Verhaltensänderung.

## [0.7.3] - 2026-09-05

### Added
- **Leeren-Knopf bei der Domain-Verfügbarkeit.** Setzt Basisname, alle Endungs-Kästchen,
  Endungs-Suche und Freitextfeld für weitere Endungen sowie das Ergebnis zurück.

## [0.7.2] - 2026-09-05

### Fixed
- **Bot-/Crawler-Schutz-Test hatte im Verlauf keine Ergebnis-Plakette.** `botcheck.py` lieferte
  kein `level` zurück, die Spalte blieb leer. Jetzt: `warn`, wenn ein bekanntes Schutzsystem
  gegriffen hat (auch bei HTTP 200 — Anubis antwortet mit 200, während es die Challenge zeigt)
  oder der Status selbst schon kein sauberes 2xx war; sonst `ok`. Auch im Einzel-Ergebnis oben
  jetzt eine Plakette, wie bei den anderen Checks.

## [0.7.1] - 2026-09-05

### Added
- **Hinweis, wenn eine benannte Suchmaschine/Crawler nachgeahmt wird.** Nachgeahmt wird nur der
  User-Agent, nie die Herkunfts-IP — eine ernsthafte Positivliste (wie die eigenen Anubis-Regeln
  in `anubis/policy.search-engines.yaml`, IP-Bereich UND User-Agent zusammen) lässt sich damit
  nicht täuschen. Ein Treffer beim Googlebot-Test beweist also nicht, dass der echte Googlebot
  auch blockiert wird — dafür ist Googles eigener Live-Test in der Search Console die
  verlässlichere Quelle. Gilt jetzt auch für einen frei getippten User-Agent, der einen
  bekannten Crawler-Namen enthält, nicht nur für die Dropdown-Auswahl.

## [0.7.0] - 2026-09-05

### Added
- **Bot-/Crawler-Schutz-Test** (neue Karte im Web-Tab, `botcheck.py`). Ruft eine Seite unter
  einer wählbaren Kennung ab (NetToolbox-Standard, echter Browser zum Vergleich, Googlebot,
  Bingbot, GPTBot, ClaudeBot, CCBot oder ein selbst getippter User-Agent) und prüft die Antwort
  auf bekannte Bot-Schutzsysteme: Anubis (Proof-of-Work), Cloudflares JS-Challenge, plus ein paar
  bekannte WAF-Sperrseiten (Cloudflare, Imperva Incapsula, Sucuri, AWS WAF/CloudFront,
  ModSecurity). Läuft ohne Browser und ohne die Challenge zu lösen — genau das, was ein echter
  Crawler ohne Browser dahinter auch sähe. Anubis' eigenes Muster (Titel „Making sure you're not
  a bot!“, `/.within.website/x/`-Pfad, `anubis-cookie-verification`-Cookie) live gegen Anubis'
  eigene Beispielseite bestätigt.

## [0.6.0] - 2026-09-05

### Changed
- **Domain-Verfügbarkeit: generischer Fallback statt Endungs-Tabelle.** Statt .de/.eu hart zu
  verdrahten, greift jetzt für jede Endung, die Cloudflare nicht führt (`reason:
  extension_not_supported*`), automatisch dieselbe Kette wie im Whois-Tab: erst IANAs
  RDAP-Bootstrap-Liste (404 = frei, spezifikationsgemäß exakt — live bestätigt für .fr, .nl, .pl,
  .cz, .no, .uk, .fi und hunderte mehr), sonst WHOIS über die von `whois.iana.org` genannte
  Registry. Ohne Cloudflare-Konto läuft diese Kette für alle Endungen, ohne zu blockieren. Ein
  Cloudflare-Fehler (falsches Token, nicht erreichbar) bricht die Prüfung nicht mehr ab, sondern
  fällt auf dieselbe Kette zurück. .de bleibt der eine dokumentierte Sonderfall (DENIC hat RDAP,
  steht aber nicht in IANAs Bootstrap-Liste).
- **Renewal-Preis** wird jetzt mit angezeigt (Cloudflare liefert `registration_cost` und
  `renewal_cost` — bisher wurde nur ersterer gezeigt).

### Fixed
- **Zwei echte Bugs beim Live-Testen des Umbaus gefunden und behoben** (betreffen auch den
  bestehenden Whois-Tab, nicht nur den neuen Fallback): ein Datum ohne Uhrzeit (z. B. „1997-08-27“ in NIC.its Antwort) ließ `TypeError: can't subtract offset-naive and offset-aware datetimes`
  hochgehen. Und die generische „nicht gefunden“-Erkennung kannte nur „no entries found“/„not
  found“/„no match“ — EURid (.eu) und NIC.it (.it) schreiben bei freien Namen stattdessen
  „Status: AVAILABLE“, was bisher als „vergeben“ durchging (falsch-negativ).

## [0.5.2] - 2026-09-05

### Added
- **IANAs offizielle TLD-Liste in der Domain-Verfügbarkeit** (`ianatlds.py`). Wird zur Laufzeit
  geladen und einmal täglich aktualisiert (nicht ins Image gebacken — die Liste ändert sich,
  ein eingefrorener Stand würde nur veralten). Zwei Effekte: ein Suchfeld findet Endungen aus
  allen ~1440 echten TLDs zum Antippen, und eine getippte Endung wird schon im Browser bzw.
  spätestens vom Server abgelehnt, bevor sie je bei Cloudflare/DENIC/EURid ankommt. Ohne
  geladene Liste (frisch installiert, noch kein Abruf gelaufen) wird nichts blockiert.

## [0.5.1] - 2026-09-05

### Added
- **.de und .eu in der Domain-Verfügbarkeit, ohne Cloudflare-Konto.** Cloudflare verkauft beide
  Endungen gar nicht erst (verifiziert gegen die offizielle TLD-Liste) — .de läuft jetzt direkt
  über DENICs eigenen RDAP-Server (steht nicht in IANAs Bootstrap-Liste, deshalb bisher unbekannt;
  200/404 als Antwort reicht als Ja/Nein), .eu über EURids WHOIS („Status: AVAILABLE“). Beide ohne
  Preisangabe — die kennt nur Cloudflare, und das verkauft diese zwei Endungen nicht. Ein Check
  aus nur .de/.eu braucht dadurch gar kein Cloudflare-Konto mehr.
- **Freies Textfeld für beliebige Endungen** neben den zwölf Auswahl-Kästchen — nicht mehr nur
  die vorgeschlagenen TLDs, bis zu 20 auf einmal (Cloudflares eigene Grenze).

## [0.5.0] - 2026-09-05

### Added
- **Domain-Verfügbarkeit** (neuer Reiter, eigenes Berechtigungsmodul). Prüft über das eigene
  Cloudflare-Konto (Registrar-API), ob eine Domain registrierbar ist — verlässlicher als ein
  WHOIS-„kein Treffer“, dessen Wortlaut je Endung anders aussieht. Basisname eingeben, Endungen
  auswählen (bis zu 12 zur Wahl, de/com/net/org/io/eu/biz/app/dev/info/co/shop), Ergebnis zeigt
  je Endung Verfügbarkeit, Grund (falls nicht registrierbar) und Preis. Braucht Cloudflare-Konto-ID
  + API-Token (nur Leserecht fürs Registrar) in den Einstellungen, mit eigenem Verbindungstest.
  Neu im Berechtigungssystem: je Benutzer einzeln freischaltbar wie jeder andere Reiter.

## [0.4.2] - 2026-09-05

### Fixed
- **CNAME und SRV standen doppelt im Typ-Auswahlfeld der DNS-Abfrage.** Mit 0.4.0 in
  `COMMON_TYPES` aufgenommen, aber an der Stelle, die die Liste fürs Auswahlfeld zusammenbaut,
  nochmal einzeln angehängt. Dabei fiel auf: **SPF** (der eigene, längst veraltete Record-Typ,
  nicht der TXT-basierte) fehlte im Feld komplett, obwohl er in der Validierung längst erlaubt
  war — jetzt ergänzt.

## [0.4.1] - 2026-09-05

### Fixed
- **Add-on startete nicht: `ModuleNotFoundError: No module named 'dkimgen'`.** Das Dockerfile
  kopiert jede Python-Datei einzeln statt eines Platzhalters — die beiden mit 0.4.0 neuen Module
  (`dkimgen.py`, `wpcheck.py`) fehlten in der Liste und landeten nie im Image.

## [0.4.0] - 2026-09-05

### Added
- **Record-Generatoren im Mail-Tab.** Baut SPF-, DMARC-, DKIM-, MTA-STS- und TLS-RPT-Einträge
  direkt aus Eingabefeldern — ohne Netzabfrage, kein Tageskontingent. DKIM kann wahlweise einen
  vorhandenen Public Key formatieren oder ein neues 2048-Bit-RSA-Schlüsselpaar erzeugen (privater
  Schlüssel nur einmalig angezeigt, nirgends gespeichert).
- **CNAME und SRV in der DNS-Gesamtabfrage.** `dns_all` prüft jetzt auch diese beiden Typen an der
  Zone selbst — ein CNAME am Apex ist ein Konfigurationsfehler, den man so sofort sieht.
- **WordPress-Härtungscheck** (neuer Reiter im HTTP-Tab, auch Teil des Gesamtberichts). Erkennt
  eine Installation und prüft Version gegen die aktuelle Veröffentlichung, offene Backup-Dateien
  der Konfiguration, xmlrpc.php, Benutzernamen über die REST-API und Verzeichnis-Auflistung —
  mit eigenem 0–100-Punktestand. Kein Plugin-/Theme-Scan, kein CVE-Abgleich.
- **Punktestand je Kategorie im Gesamtbericht.** Domain, DNS, Website, Mail, Sicherheit, SEO,
  Technik und WordPress bekommen je eine 0–100-Zahl plus Gesamt-Score — gebaut aus den Scores,
  die Mail-Gesundheit, SEO und HTTP schon hatten, jetzt ergänzt um TLS, Whois, Technik-Erkennung
  und Sperrlisten. Eine Kategorie ohne Ergebnis (Prüfung fehlgeschlagen, keine WordPress-Seite)
  fehlt in der Übersicht, statt eine erfundene Zahl zu zeigen.

## [0.3.7] - 2026-09-05

### Fixed
- **Dauerping füllte den Verlauf und das Tageskontingent pro Tick.** Der Chart fragt alle
  700ms nach — jeder Tick lief bisher über den normalen Ping-Endpunkt und zählte einzeln
  gegen Kontingent und Verlauf, eine Minute Dauerping kostete rund 85 Abfragen. Start und
  Stop laufen jetzt über eine eigene Sitzung: Start bucht einmal ab und legt eine Zeile an,
  die Ticks selbst kosten nichts mehr, Stop schreibt Verlust/Ergebnis in dieselbe Zeile.

## [0.3.6] - 2026-09-05

### Changed
- **Benutzername öffnet Dropdown statt direkt die Kennwortseite.** Klick auf den Namen in der
  Kopfzeile springt nicht mehr sofort zum Kennwortwechsel, sondern öffnet ein kleines Menü mit
  dem Eintrag "Kennwort ändern" — Platz für weitere Einträge ist da.
- **Abmelden-Knopf zeigt nur noch ein Symbol**, kein Text mehr. Tooltip und aria-label bleiben
  für Zugänglichkeit erhalten.

## [0.3.5] - 2026-09-04

### Changed
- **Mehr Luft zwischen Knopfzeile und Ergebnis.** Die Zusammenfassung klebte direkt unter
  "Auswerten" — betrifft alle Karten, nicht nur die Kopfanalyse. Der Abstand kommt erst, wenn
  wirklich etwas dasteht, damit ein leerer Ergebniskasten keine Lücke hinterlässt.

## [0.3.4] - 2026-09-04

### Fixed
- **DKIM-Signaturen überlagerten sich.** Der Selektor stand in einer 106 Pixel breiten
  Beschriftungsspalte — Amazon SES vergibt 32 Zeichen lange Selektoren, die liefen in die
  Nachbarspalte hinein. Selektor und Angaben stehen jetzt untereinander statt nebeneinander,
  und die Canonicalisation wird gleich mit angezeigt. Rasterzellen im IP-Lookup und in den
  engen Unterkarten schrumpfen jetzt ebenfalls unter ihren Inhalt, statt überzulaufen.

## [0.3.3] - 2026-09-04

### Fixed
- **Aus dem Webmailer kopierte Mail-Köpfe werden endlich gelesen.** GMX (und andere) zeigen
  den Quelltext als Tabelle; wer die markiert und einfügt, bekommt Name, Doppelpunkt und Wert
  auf **drei** Zeilen. Für den Parser war das kein Kopf mehr, sondern Fließtext — die Analyse
  meldete stumpf „SPF taucht im Kopf nicht auf", „keine Received-Zeilen", „keine Message-ID",
  obwohl alles davon dastand. Solche Dreiergruppen (und die Zweiervariante `Name` / `: Wert`)
  werden jetzt vor der Auswertung wieder zusammengesetzt, und ein Hinweis sagt, dass das
  passiert ist. Eingerückte Fortsetzungszeilen bleiben unangetastet — sonst zerlegte die
  Reparatur gefaltete Received-Zeilen.
- **Die eigenen Benachrichtigungsmails haben jetzt `Date` und `Message-ID`.** Beides gehört
  nach RFC 5322 in jede Mail, und `smtplib` setzt von sich aus keines von beiden. Aufgefallen
  ist es, weil die Kopfanalyse an einer Willkommensmail des Add-ons selbst „keine
  Message-ID" meldete — zu Recht. Manche Empfänger werten das als Spam-Merkmal.

## [0.3.2] - 2026-09-04

### Changed
- **Die Benutzerverwaltung hat einen eigenen Dialog** mit eigenem Knopf in der Kopfzeile
  (Personensymbol neben dem Zahnrad, nur für Verwalter sichtbar). Sie hing bisher unten im
  Einstellungsdialog und hatte mit SMTP-Zugangsdaten und Telegram-Token nichts zu tun.
- **Der Einstellungsdialog ist wieder so breit wie früher** (560 px). Breit gemacht hatte ihn
  allein die Benutzertabelle; die steht jetzt woanders. Nur der Benutzerdialog ist breit
  (920 px), weil eine Tabelle nun einmal Platz braucht.

## [0.3.1] - 2026-09-04

### Added
- **Anmeldelink in der Willkommens- und der Kennwortmail.** Bisher stand dort nur der
  Hostname. Ohne weiteres Zutun nimmt NetToolbox die Adresse, unter der es gerade aufgerufen
  wurde — steht ein Reverse-Proxy davor, ist das die Domain samt https.
- **Neue Einstellung „Öffentliche Adresse"** (Einstellungen → *Anmeldung*). Nötig, wenn
  Konten über Home Assistant angelegt werden: die Ingress-Adresse führt zu keiner
  Anmeldeseite, ein Link darauf wäre falsch. Eingetragenes sticht Ermitteltes. Ohne
  brauchbare Adresse steht in der Mail bewusst **kein** Link, sondern der Hinweis, dass der
  Betreiber sie nennt — und die Oberfläche sagt dem Betreiber, dass er sie eintragen sollte.
  Übernommen wird nur, was wie eine Adresse aussieht (http/https, plausibler Host);
  `javascript:` und Ähnliches fallen durch.

### Changed
- **Die Benutzertabelle passt jetzt in den Dialog.** Fünf Knöpfe je Zeile haben die Tabelle
  breiter gemacht als das Fenster, sodass alles ineinanderlief. Jede Zeile hat nur noch
  **Verwalten**; Module, Tageskontingent, Sperren, Kennwort zurücksetzen, Protokoll und
  Löschen stehen darunter in der aufklappbaren Zeile, wo die volle Breite da ist. Der
  Einstellungsdialog ist dafür breiter (920 statt 560 px), die Formularfelder bleiben aber
  auf lesbarer Breite.
- Das Protokoll hat Spaltenüberschriften und scrollt in einem eigenen Rahmen, statt die
  Seite zu verlängern.

## [0.3.0] - 2026-09-04

### Added
- **Module je Konto freischalten.** Für jedes Konto lässt sich einzeln festlegen, welche
  Reiter es benutzen darf: Bericht, DNS, Mail, Netzwerk-Tools, SSL/TLS, Whois, Web. Was
  gesperrt ist, erscheint in der Oberfläche gar nicht erst — und wird zusätzlich auf dem
  Server abgewiesen (`module_disabled`), damit die Sperre nicht am Browser hängt. Die
  Zuordnung Prüfung → Reiter steht in `PROBE_MODULE`; eine Prüfung ohne Zuordnung meldet
  sich beim Start im Protokoll, statt still an der Freischaltung vorbeizulaufen.
- **Tageskontingent je Konto.** Zahl der Abfragen pro Tag über alle freigeschalteten Module,
  0 heißt unbegrenzt. **Ein Gesamtbericht zählt als eine Abfrage**, obwohl intern neun
  Prüfungen laufen. Gebucht wird in einer einzigen SQL-Anweisung unter dem Schreibschloss —
  zwei gleichzeitige Prüfungen können sich nicht beide die letzte freie Abfrage nehmen.
  In der Kopfzeile steht, wie viele Abfragen der Tag noch hergibt; der Zähler springt um
  Mitternacht zurück und lässt sich vom Betreiber vorzeitig zurücksetzen.
- **Protokoll je Benutzer.** Der Betreiber sieht zu jedem Konto die letzten 200 Prüfungen
  mit Zeitpunkt, Prüfung, Ziel und Ergebnis — und kann es löschen. Aufgehoben werden je
  Konto 500 Zeilen; ein Protokoll, das unbegrenzt wächst, ist in einer Add-on-Datenbank nur
  eine Zeitbombe.
- Momentaufnahmen hängen am DNS-Modul und kosten ebenfalls eine Abfrage — sie sind DNS-
  Abfragen, nur unter anderem Namen.

### Changed
- Die Beschriftung **Betreiber** beim Anlegen heißt jetzt *Verwalter — darf Einstellungen,
  Wächter und Benutzer verwalten*. „Betreiber" allein sagte nicht, was der Haken bewirkt.
- Ist der Bericht für ein Konto gesperrt, fehlt sein Reiter — dann übernimmt der erste
  vorhandene Reiter als Startseite, statt dass die Oberfläche ohne aktiven Reiter aufgeht.

## [0.2.0] - 2026-09-04

### Added
- **Benutzerkonten.** Bis hierher gab es genau ein Konto — Name und Kennwort aus den
  Add-on-Optionen. Jetzt kann der Betreiber weitere Konten anlegen, damit jemand anderes
  mitprüfen kann, ohne die Einstellungen zu sehen und ohne dass sich zwei Leute ein
  Kennwort teilen. Verwaltet werden sie im Einstellungsdialog unter *Benutzer*.
  - **Willkommensmail mit Startkennwort.** Beim Anlegen erzeugt NetToolbox ein zufälliges
    Kennwort und schickt es an die hinterlegte Adresse. Ist kein SMTP eingerichtet oder
    scheitert der Versand, steht das Kennwort in der Antwort in der Oberfläche — angelegt
    ist das Konto in beiden Fällen.
  - **Kennwortwechsel wird erzwungen.** Solange das Startkennwort gilt, führt jeder Weg auf
    die Kennwortseite und jede API-Anfrage endet mit `password_change_required`. Der Zwang
    wäre sonst keiner.
  - **Sperren, entsperren, löschen, Kennwort zurücksetzen.** Alles drei beendet laufende
    Sitzungen des Kontos sofort — ein gesperrtes Konto, das noch 24 Stunden weiterarbeitet,
    ist nicht gesperrt. Löschen nimmt den Verlauf des Benutzers mit.
  - Das eigene Konto lässt sich weder sperren noch löschen.

### Changed
- **Einstellungen und Wächter sind Betreibersache.** SMTP-Zugangsdaten, Telegram-Token, die
  Technik-Regeln und alle Wächter-Routen antworten normalen Konten mit `forbidden`; Zahnrad
  und Wächter-Reiter erscheinen bei ihnen gar nicht erst. Wächter verschicken Mails und
  fragen dauerhaft fremde Server — das gehört dem Betreiber.
- **Der Verlauf gehört dem Benutzer.** Jede Zeile trägt jetzt die Kennung des Kontos, das
  die Prüfung ausgelöst hat; jeder sieht nur seinen eigenen Verlauf und löscht auch nur
  diesen. Zeilen aus der Zeit davor gehören dem Betreiber.
- **Über Ingress ist weiterhin immer der Betreiber angemeldet.** Bewusst so: die Benutzer-
  Kopfzeilen des Supervisors kämen vom Client und wären fälschbar, sobald derselbe Port auch
  im LAN liegt. Mehrbenutzerbetrieb gilt für den Weg über den eigenen Port bzw. die Domain
  davor.
- **Das Konto aus den Add-on-Optionen bleibt und ist immer Betreiber.** Es steht nicht in
  der Benutzerliste und ist der Weg zurück, falls in der Verwaltung etwas verriegelt wurde.
  Deshalb gibt es auch keine „letzter Betreiber"-Sperre: aussperren kann sich hier niemand.
- Bestehende Anmeldungen überleben das Update — Sitzungen aus 0.1.43 zählen weiter als das
  Konto aus den Optionen.

### Fixed
- Die Meldung über eine erfolgreiche Anmeldung nennt jetzt auch den Benutzernamen, die über
  eine Sperre den Namen, mit dem es versucht wurde (auf die Zeichen eines Namens beschnitten,
  damit die Eingabe des Aufrufers nicht in die Mail durchschlägt).

## [0.1.43] - 2026-09-04

### Added
- **Kanal je Ereignis wählbar.** Statt eines Schalters je Ereignis hat jetzt jedes Ereignis
  seine eigenen Haken für Mail und Telegram — genau wie ein Wächter seine Kanäle selbst
  wählt. Zum Beispiel Sperren nur nach Telegram, erfolgreiche Anmeldungen gar nicht.
  Bestehende Einstellungen aus 0.1.42 werden beim ersten Start übernommen: ein gesetzter
  alter Schalter gilt für beide Kanäle, so wie er es vorher auch tat.

### Changed
- **Die Meldung nennt jetzt die Adresse, die im Browser stand**, statt pauschal
  „Direktport 17798“. Steht ein Reverse-Proxy davor, ist das die Domain — die Angabe war
  vorher schlicht falsch, wenn niemand den Port je zu Gesicht bekommt. Der Host-Header
  kommt vom Aufrufer und ist damit fälschbar; er wird nur übernommen, wenn er wie ein
  Hostname aussieht, sonst steht wieder der Port in der Meldung.

## [0.1.42] - 2026-09-04

### Added
- **Benachrichtigung bei Anmeldeversuchen am Direktport.** Über dieselben Kanäle wie die
  Wächter — Mail und Telegram, eingerichtet über das Zahnradsymbol im Header. Zwei neue
  Schalter in den Einstellungen unter *Anmeldung*:
  - **Bei gesperrter IP melden** (voreingestellt an): eine Meldung, sobald eine IP nach zu
    vielen Fehlversuchen gesperrt wird — mit IP-Adresse, Zahl der Versuche, Sperrdauer und
    Zeitpunkt. **Eine Meldung je Sperre, nicht je Versuch**, sonst würde ein laufender
    Angriff die Sperre selbst zur Mailflut machen.
  - **Bei erfolgreicher Anmeldung melden** (voreingestellt aus): für den Fall, dass am
    Direktport überhaupt niemand angemeldet sein sollte. Wer ihn täglich benutzt, lässt den
    Schalter aus.
  - Zugestellt wird im Hintergrund: ein SMTP-Server, der nicht antwortet, hält die Antwort
    auf den Anmeldeversuch nicht mehr seine ganze Zeitgrenze lang auf.
  - Über Ingress passiert nichts davon — dort gibt es kein Anmeldeformular, Home Assistant
    hat den Benutzer bereits angemeldet.

### Changed
- **Sperren überleben jetzt einen Neustart** (`blocks.json` im Datenverzeichnis). Bisher lagen
  sie nur im Arbeitsspeicher: ein Add-on-Update mitten in einem Angriff hat dem Angreifer eine
  saubere Weste ausgestellt. Gespeichert werden laufende Sperren **und** die angefangenen
  Fehlversuche; eine wiederhergestellte Sperre löst keine zweite Meldung aus.
- **Die Zählerstände stehen jetzt unter einem Schloss** (`_rate_lock`). Fünf gleichzeitige
  Anmeldeversuche konnten sich vorher gegenseitig überschreiben und so mehr Versuche
  durchlassen als erlaubt.

## [0.1.41] - 2026-09-04

### Changed
- **Propagation sitzt jetzt ebenfalls im DNS-Reiter**, unter Abfrage und DNSSEC. Damit steht
  alles, was dieselbe Frage beantwortet — was steht im DNS, ist es signiert, sehen es alle
  Auflöser gleich — auf einer Seite statt auf dreien. Die Prüfungen selbst sind unverändert.

## [0.1.40] - 2026-09-04

### Changed
- **DNSSEC sitzt jetzt im DNS-Reiter**, gleich unter der Abfrage — ein eigener Reiter für eine
  einzelne Karte war eine Station zu viel für etwas, das zur selben Frage gehört. Die Prüfung
  selbst ist unverändert.

## [0.1.39] - 2026-09-04

### Added
- **Cookie-Analyse in der Technik-Erkennung.** Tabelle aller Cookies, die die Antwort setzt:
  Name, Lebensdauer (Sitzung oder Tage), Secure, HttpOnly, SameSite und Geltungsbereich.
  **Der Wert selbst wird nie mitgenommen** — bei einem Sitzungscookie ist er genau das
  Geheimnis, das in keinem Bericht stehen darf; gemeldet wird nur seine Länge.
  - Neue Hinweise: fehlendes `Secure` auf einer HTTPS-Seite (Achtung), fehlendes `HttpOnly`,
    fehlendes `SameSite` und Laufzeiten über 400 Tagen — die kappen Browser ohnehin.
  - Gesagt statt verschwiegen: sichtbar sind nur die Cookies **dieser einen Antwort**. Was
    JavaScript später im Browser setzt — bei Messung und Werbung die meisten — steht in
    keinem Header.
- **Fremde Hosts.** Von welchen anderen Domains die Seite nachlädt, mit Anzahl der
  eingebundenen Dateien. Jeder davon sieht die IP des Besuchers und kann eigene Cookies
  setzen, die in der Antwort nicht auftauchen. Namensraum-Adressen (w3.org, schema.org)
  zählen nicht mit, die werden nie abgerufen.

### Changed
- Reiter **„HTTP-Header" heißt jetzt „Web"** — er enthält längst mehr als Header: HTTP/3,
  SEO-Check und Technik-Erkennung.

### Fixed
- **Haken beim Zusatz-Datensatz verschwand nach zwei Sekunden wieder.** Die Statusabfrage
  während des Abrufs setzte die Schalter auf den *gespeicherten* Stand zurück — und gespeichert
  war der frisch gesetzte Haken noch nicht. Jetzt werden die Schalter nur beim Öffnen und nach
  dem Speichern aus dem Server-Stand gefüllt, und „Jetzt herunterladen" sichert die Form vorher.
  Dass der parallel schon laufende Abruf dabei mit „läuft bereits" antwortet, ist der Normalfall
  und wird nicht mehr als Fehler gemeldet.

## [0.1.38] - 2026-09-04

### Added
- **Zusatz-Datensatz für die Technik-Erkennung, auf Wunsch nachladbar.** Neben den 169 eigenen
  Fingerabdrücken lässt sich in den **Einstellungen** der weitergepflegte Gemeinschafts-Datensatz
  (ehemals Wappalyzer) anfordern — rund **5000 Techniken** und 6000 Muster zusätzlich.
  - Er steht unter der **GPL-3.0** und wird deshalb **nicht ins Abbild kopiert**: das Add-on
    bliebe sonst kein MIT-Werk mehr. Stattdessen lädt ihn die eigene Instanz auf Knopfdruck in
    ihren Datenordner — dieselbe Trennung wie bei Virensignaturen oder Filterlisten. Die Lizenz
    steht neben dem Schalter, ein Klick löscht die Daten wieder.
  - **Abruf rund 3 MB**, gespeichert werden davon rund **1 MB**: übernommen wird nur, was sich
    ohne Browser prüfen lässt (Header, Cookies, Meta-Angaben, eingebundene Dateien, Quelltext,
    Adresse). Die `js`- und `dom`-Muster des Datensatzes brauchen eine echte Seitenausführung
    und werden verworfen.
  - **Aktualisierung**: einmal pro Woche, geprüft alle sechs Stunden, abschaltbar — plus
    „Jetzt herunterladen" für sofort. Der Stand (Alter, Anzahl, Größe, Lizenz) steht in den
    Einstellungen.
  - Woher ein Treffer stammt, steht an ihm dran: eigener Regelsatz oder Zusatz-Datensatz.
    Derselbe Fund aus beiden Sätzen fällt zu einer Zeile zusammen („Nginx"/„nginx",
    „Nuxt.js"/„Nuxt"), wobei der eigene Satz Name und Kategorie bestimmt.

### Changed
- **Musterdurchlauf mit Vorfilter.** Zu jedem Muster wird sein längstes wörtliches Teilstück
  abgelegt; gesucht wird erst danach (ein Textvergleich), und nur bei einem Treffer läuft das
  Muster wirklich. Auf einer typischen Seite bleiben von mehreren tausend Mustern ein paar
  Dutzend übrig — gemessen 0,17 s statt eines Durchlaufs, der nicht in zwei Minuten fertig war.
  Das ist zugleich die Absicherung gegen fremde Muster: sie kommen mit fremden Eingaben kaum
  in Berührung, und darüber wacht zusätzlich ein Zeitbudget von 6 Sekunden. Muster mit
  verschachtelten Quantifizierern (das klassische `(a+)+`) werden beim Import gar nicht erst
  übernommen.
- Eigene und geladene Regeln laufen durch **dieselbe** Auswertung; `techrules.py` wird dafür
  beim Start in dieselbe Form gebracht wie der Zusatz-Datensatz.

## [0.1.37] - 2026-09-04

### Added
- **Technik-Erkennung** (neue Karte im Reiter „HTTP"). Erkennt an einer einzelnen Adresse, womit
  die Seite gebaut ist — die ehrliche Variante dessen, was Dienste wie BuiltWith anbieten:
  - **169 Fingerabdrücke** in `techrules.py`, gruppiert nach CMS, Shop, Framework, JavaScript,
    CSS/UI, Schriften, Webserver, Sprache/Laufzeit, CDN, WAF, Hosting, Captcha, Messung,
    Tag-Verwaltung, Vermarktung, Einwilligung, Bezahlen, Support, Medien/Karten und Suche.
  - Gesucht wird in **Antwort-Headern, Set-Cookie-Namen, Meta-Angaben, den eingebundenen
    Dateien und im Quelltext**. Jeder Treffer zeigt im Tooltip seine **Fundstelle** und trägt
    eine **Sicherheitsangabe** (sicher / wahrscheinlich / abgeleitet) — ein Fingerabdruck ist
    ein Indiz, kein Beweis, und färbt deshalb nie eine Ampel.
  - **Versionen** werden mitgenommen, wo die Seite sie preisgibt (`generator`-Meta,
    `Server`-Header, `X-AspNet-Version`) — und dann als Hinweis gemeldet, denn eine nach außen
    sichtbare Version erspart Angreifern die Suche nach der passenden Lücke.
  - **DNS-Seite dazu**: Nameserver-Anbieter (53 Suffixe), Mail-Anbieter aus den MX-Namen
    (über `mailprovider.py`) und die Dienste, die der SPF-Eintrag erlaubt (34 Ziele — Google
    Workspace, Microsoft 365, Mailchimp, SendGrid, Brevo …). Gefragt wird die Zone über dem
    Host, nicht `www.beispiel.de` — dort steht keiner dieser Einträge.
  - Läuft im **Gesamtbericht** mit.
- Grenzen, die im Ergebnis auch so benannt werden: **kein JavaScript** (beurteilt wird das
  gelieferte Dokument, nicht das, was ein Browser daraus baut — eine leere Wurzel-`div` wird als
  solche gemeldet) und **keine Historie/Marktanteile**, das braucht eine eigene
  Crawler-Datenbank.

### Changed
- `netcore.http_get` liefert **jedes Set-Cookie einzeln** statt des zusammengeklebten Headers.
  requests fügt gleichnamige Header mit Komma zusammen, und genau in `Expires=Wed, 01 Jan …`
  steht selbst ein Komma — ein Split darauf hätte an der falschen Stelle getrennt.

## [0.1.36] - 2026-09-04

### Fixed
- **Überlappende Zeitbeschriftung im Dauerping-Diagramm.** Beschriftet wurde jede n-te Messung —
  solange erst wenige Punkte vorliegen, drängen die sich aber alle am rechten Rand, und die
  Beschriftungen wurden übereinandergeschrieben („-8 s -6 s -5 s jetztjetzt"). Jetzt entscheidet
  der **Abstand in Pixeln**: von rechts nach links wird nur beschriftet, was mindestens 56 Pixel
  vom letzten Eintrag entfernt liegt. Damit stimmt der Abstand in jeder Phase — kurz nach dem
  Start genauso wie bei vollem Diagramm.

## [0.1.35] - 2026-09-04

### Added
- **Eigene Ports und Bereiche im Portcheck.** Neues Feld „Ports": `80,443,8000-8010` — einzelne
  Ports, Bereiche und beides gemischt. Leer bleibt es bei der festen Liste der 20 bekannten
  Dienste. Für rund 60 gängige Ports steht der Dienstname mit dabei (Proxmox 8006, Home
  Assistant 8123, WireGuard 51820, Elasticsearch 9200 …).
  - Grenze: **256 Ports pro Durchlauf**, mit knapperem Zeitlimit (2 s) und 40 gleichzeitigen
    Verbindungen, damit eine Reihe nicht minutenlang dauert. Unsinnige Eingaben werden abgelehnt
    statt stillschweigend zu etwas anderem zu werden.

### Fixed
- **Das Dauerping-Diagramm hat jetzt beschriftete Achsen.** Vorher standen dort nur Linien ohne
  jede Zahl. Links die Millisekunden an gerundeten Werten (137 ms ergibt eine Achse bis 150,
  nicht bis 157,55), unten die Zeit als „-17 s … jetzt". Für die Zeitachse trägt jede Messung
  ihren eigenen Zeitstempel, statt einen festen Takt anzunehmen — eine Antwort kann länger
  dauern als das Abfrageintervall. Die äußerste Beschriftung wird am Rand ausgerichtet, damit
  sie nicht abgeschnitten wird.

## [0.1.34] - 2026-09-04

### Added
- **Die Kopf-Analyse erkennt jetzt die Anlagen, durch die eine Mail gelaufen ist.** Von außen
  sagt ein Mailserver oft gar nichts über sich — ein anonymisiertes Banner ist schnell gesetzt.
  Die Kopfzeilen, die er den Mails selbst anhängt, stehen dagegen in jeder Nachricht:
  - **Hersteller-Kopfzeilen:** `X-Barracuda-*`, `X-Proofpoint-*`, `X-Mimecast-*`,
    `X-Hornetsecurity-*`, `X-IronPort-*`, `X-Sophos-*`, `X-Forefront-Antispam-Report`,
    `X-MS-Exchange-*`, `X-Gm-Message-State`, `X-Spam-Status` (SpamAssassin), `X-Rspamd-*`,
    `X-Lotus-FromDomain` und `X-Notes-Item` (Domino), `X-KSE-*`, `X-NSP-*`, `X-Retarus-*`.
  - **Produktangaben in den Received-Zeilen:** „Lotus Domino Release 12.0.2FP3", „Microsoft SMTP
    Server", Postfix, Exim, Sendmail, Zimbra, MDaemon, Kerio, IceWarp, OpenSMTPD, qmail.
  - **Programm des Absenders** aus `X-Mailer` (etwa Lotus/HCL Notes).
- Angezeigt als Zeile „Erkannte Stationen" mit dem jeweiligen Beleg als Tooltip; bei mehreren
  Belegen für dasselbe Produkt gewinnt der aussagekräftigere (die Received-Zeile mit Version).

## [0.1.33] - 2026-09-04

### Added
- **Portcheck** (neue Karte in den Netzwerk-Tools, `portcheck.py`). Eine feste Liste von 20
  bekannten Diensten auf genau dem eingegebenen Host — keine Netzbereiche, keine Portbereiche,
  kein Bannergrabbing. Unterschieden werden **drei** Zustände statt zwei: offen, **geschlossen**
  (es antwortet jemand mit einer Ablehnung) und **gefiltert** (gar keine Antwort — dazwischen
  steht eine Firewall). Genau dieser Unterschied ist bei der Fehlersuche der Punkt.
- Dienste, die aus dem Internet erreichbar normalerweise nichts zu suchen haben (MySQL,
  PostgreSQL, Redis, MongoDB, RDP, VNC, FTP), sind als solche markiert und ergeben einen eigenen
  Warnfund, wenn sie offen stehen.
- **IPv4/IPv6-Vergleich** — dieselben Dienste über beide Adressfamilien nebeneinander. Ein
  Dienst, der nur über IPv4 antwortet, fällt sonst nur sporadisch auf: nämlich immer dann, wenn
  ein Client IPv6 bevorzugt. Genau das wird als kritischer Fund benannt.
- Beides über die neue Option **`port_check_enabled`** abschaltbar (Vorgabe an), damit eine
  öffentlich erreichbare Instanz nicht ungefragt Verbindungen zu fremden Diensten aufbaut. Der
  bestehende SSRF-Schutz greift unverändert: private Ziele bleiben gesperrt.

## [0.1.32] - 2026-09-04

### Added
- **Zertifikatskette.** Die TLS-Prüfung zeigt jetzt alle vom Server gelieferten Zertifikate mit
  Inhaber, Aussteller und Ablauf. Wichtiger noch ist der Fall, in dem eines **fehlt**: ein
  fehlendes Zwischenzertifikat verzeihen Browser (sie holen es über AIA nach), Java, Python, curl
  und Mailserver nicht — daraus entsteht das klassische „bei mir geht es doch". Der Fall wird
  ausdrücklich benannt. Ein mitgeliefertes Wurzelzertifikat gilt als Hinweis, nicht als Fehler.
- **CAA gegen den tatsächlichen Aussteller.** Im DNS steht, welche Zertifizierungsstelle für die
  Domain ausstellen darf; verglichen hat das bisher niemand. Die Einträge werden vom Namen
  aufwärts gesucht (so wie eine CA es täte) und gegen den Aussteller des ausgelieferten
  Zertifikats gehalten — mit einer Zuordnungstabelle von rund 20 Ausstellern auf ihre
  CAA-Kennung, weil die Namen der Zwischenzertifikate ständig wechseln („R11", „E5"), der
  Organisationsname aber nicht.
- **DANE / TLSA für Mailserver** (neue Karte im Mail-Reiter, Probe `dane`). Prüft für jeden
  MX-Server, ob ein TLSA-Eintrag existiert und ob er noch zum wirklich ausgelieferten Zertifikat
  passt — verglichen wird über echtes STARTTLS auf Port 25 und die vier Kombinationen aus
  Selektor und Prüfsummenverfahren. Passt er nicht mehr, lehnen prüfende Absender die Zustellung
  ab; das merkt man sonst erst an ausbleibender Post.
- Die DNSSEC-Lage steht bei DANE mit dabei: in einer unsignierten Zone ist ein TLSA-Eintrag
  wirkungslos, weil er unterwegs gefälscht werden könnte — das wird als Warnung gemeldet
  (gefunden bei einer real geprüften Domain).

### Notes
- Das Auslesen der gelieferten Kette braucht Python 3.13; das Image bringt 3.14 mit. Auf älteren
  Fassungen bleibt die Tabelle weg und ein Hinweis sagt warum — das Urteil über eine
  unvollständige Kette hängt nicht daran, denn OpenSSL meldet diesen Fall ohnehin als eigenen
  Prüffehler. Genau dieser Zweig ließ sich hier nur mit 3.11 prüfen.

## [0.1.31] - 2026-09-04

### Added
- **Mail-Kopf analysieren** (neue Karte im Mail-Reiter, `mailheader.py`). Kompletten Kopf einer
  empfangenen Mail einfügen — ausgewertet werden:
  - **Weg der Mail:** jede `Received`-Zeile als Sprung (von, über, Protokoll, IP), in
    Leserichtung von A nach B statt in der Kopfreihenfolge, mit **Verzögerung je Sprung** und
    Gesamtlaufzeit. Ein Sprung über einer Minute wird rot hervorgehoben — das ist die Stelle, an
    der eine Mail hing.
  - **Urteil der Gegenseite:** SPF, DKIM und DMARC aus `Authentication-Results` (ersatzweise
    `Received-SPF`), jeweils als eigener Fund.
  - **Ausrichtung:** Absenderdomain gegen Rückweg (`Return-Path`) und `Reply-To` gegen
    Absenderadresse — die zwei Abweichungen, an denen DMARC scheitert und die bei Phishing
    typisch sind, jeweils mit dem Hinweis, wann sie trotzdem normal sind.
  - Nachrichtenfelder, DKIM-Signaturen (Domain, Selektor, Verfahren), `X-Mailer`, Spam-Kopfzeilen.
- Die einzige Prüfung ganz **ohne Netzzugriff**: nichts wird abgefragt, nichts gespeichert.
  Eingelesen wird mit dem `email`-Paket der Standardbibliothek, gesucht statt streng geparst —
  das `Received`-Format ist nur lose festgelegt, und was fehlt, bleibt leer, statt den Sprung zu
  verwerfen.

## [0.1.30] - 2026-09-04

### Added
- **Wächter erscheinen als Entitäten in Home Assistant.** Je Wächter ein `sensor.nettoolbox_<name>`
  mit dem Zustand (`ok`/`info`/`warn`/`fail`) und den Einzelheiten als Attribute — Prüfung, Ziel,
  Zusammenfassung, Intervall, Zeitpunkt der letzten Prüfung. Dazu `sensor.nettoolbox_probleme`
  (Anzahl der Wächter auf Achtung oder Kritisch, mit Namensliste) und
  `binary_sensor.nettoolbox_problem` mit `device_class: problem`. Damit lassen sich die Zustände
  auf Dashboards zeigen und in Automationen verwenden, statt nur per Mail oder Telegram zu melden.
- Geschrieben wird über die Core-API des Supervisors (`homeassistant_api: true`), also ohne MQTT
  und ohne Broker. Sofort nach jeder Änderung an einem Wächter und zusätzlich jede Minute, weil
  auf diesem Weg gesetzte Zustände einen Neustart von Home Assistant nicht überleben und danach
  von selbst wieder auftauchen müssen.
- Abschaltbar über die neue Option **`ha_sensors`** (Vorgabe an). Außerhalb des Supervisors
  passiert ohnehin nichts; im Monitoring-Reiter steht der Hinweis nur dann, wenn wirklich
  geschrieben wird.
- Lehnt Home Assistant die Entitäten ab, sagt das Protokoll das **einmal** deutlich (samt
  Verweis auf `homeassistant_api`) statt stillschweigend nichts zu tun.

## [0.1.29] - 2026-09-04

### Added
- **EHLO-Antwort wird angezeigt.** Die erste Zeile der EHLO-Antwort wurde bisher weggeworfen —
  dabei ist sie oft das Einzige, was ein Server über sich verrät, wenn das Banner anonymisiert
  wurde („… Hello host [ip], **pleased to meet you**" ist sendmails Wortlaut).
- **Stilerkennung als letzte Instanz.** Sagen weder Banner noch EHLO-Erweiterungen etwas, wird
  der Wortlaut der Begrüßung ausgewertet und ausdrücklich als „sendmail-Stil (kein Nachweis)"
  ausgegeben — mehrere Mailserver haben sendmails Formulierungen übernommen, das ist ein
  Stilhinweis und kein Produktnachweis.
- **EHLO-Fähigkeiten nach STARTTLS.** Viele Server zeigen erst im verschlüsselten Kanal mehr,
  vor allem AUTH samt Mechanismen; die zusätzliche Liste fließt in die Software-Erkennung ein
  (bei STRATO kommt so z. B. `requiretls` dazu).

## [0.1.28] - 2026-09-04

### Added
- **Zertifikatsangaben auch für nicht vertrauenswürdige Zertifikate.** Bisher blieben Aussteller,
  Name, Seriennummer und Laufzeit leer, sobald die Prüfung fehlschlug — genau im interessantesten
  Fall also. Grund war eine Einschränkung von `getpeercert()`, das ohne Verifizierung ein leeres
  Wörterbuch liefert. Das rohe Zertifikat wird jetzt mit `cryptography` (ohnehin schon
  Abhängigkeit für die verschlüsselten Einstellungen) in dieselbe Form gebracht. Ein Fragezeichen
  an der Karte sagt dazu, dass die Angaben aus einem nicht bestandenen Zertifikat stammen.
- **Erkennung von Platzhalter-Zertifikaten.** Selbst ausgestellt, kein passender Name, Laufzeit
  über zehn Jahre — das ist das Standardzertifikat eines Webservers oder Reverse-Proxys, weil für
  den Namen kein Host eingerichtet ist. Statt eines nackten „selbstsigniert" steht das jetzt als
  Diagnose da (geprüft an gizmonet.eu: NPMplus antwortet mit CN `*`, gültig bis 3026).
- Eine Laufzeit von über zehn Jahren wird als eigener Hinweis gemeldet, statt als grünes
  „noch 364996 Tage gültig" durchzugehen.

### Fixed
- Beschriftung „Aussteller für" hieß richtig **„Ausgestellt für"**.

## [0.1.27] - 2026-09-04

### Added
- **DNS-Momentaufnahme & Vergleich** (neue Karte im DNS-Reiter, `snapshots.py`). Hält den
  Zonenstand fest — A, AAAA, MX, NS, TXT, SOA, CAA, DS am Apex plus `www` und `_dmarc`, den
  beiden Namen, an denen sich in der Praxis am häufigsten unbemerkt etwas ändert — und zeigt
  später, was anders ist.
- Verglichen wird wahlweise **gegen den jetzigen Stand** oder **gegen eine zweite Aufnahme**;
  das Ergebnis steht als Zeilendiff da (`−` alt, `+` neu), immer von der älteren zur neueren
  Aufnahme, egal in welcher Reihenfolge man sie auswählt.
- TTL-Änderungen zählen bewusst nicht als Änderung — eine von 3600 auf 3599 heruntergelaufene
  TTL ist kein Ereignis.
- Eigene SQLite-Datei `snapshots.db` nach dem Muster des Monitor-Speichers (eine Verbindung je
  Thread, WAL, Schreibsperre). Bis zu 30 Aufnahmen je Domain und 500 insgesamt, ältere fallen
  beim Speichern heraus. Der Speicher hängt nicht am Monitoring und steht auch dann bereit,
  wenn kein Wächter eingerichtet ist.
- Eine einzelne fehlgeschlagene Abfrage wird als Zeile mit Fehlercode aufgenommen, statt die
  ganze Momentaufnahme scheitern zu lassen.

## [0.1.26] - 2026-09-04

### Added
- **Gesamtbericht für eine Domain.** Neuer erster Reiter „Bericht": eine Eingabe, neun Prüfungen
  — DNS, DNSSEC, Whois, Mail-Gesundheit, MX, TLS, HTTP, SEO und Sperrlisten für die erste
  A-Adresse — auf einem Blatt, mit Gesamturteil und je Prüfung einer Kennzahl (Punktestand,
  Restlaufzeit, Status, gefundene Sperrlisten).
- Ausführung läuft parallel über vier Arbeiter (`/api/report`); gegen echte Domains 1–2 Sekunden
  statt der Summe aller Einzelläufe. Jede Teilprüfung zählt einzeln gegen das Rate-Limit, damit
  der Bericht kein Weg daran vorbei ist.
- Eine fehlgeschlagene Teilprüfung erscheint als Zeile im Bericht und reißt nie den ganzen
  Bericht mit — dieselbe Regel wie beim Monitoring.
- **Markdown-Export.** Knopf „Als Markdown speichern" erzeugt aus dem Ergebnis ein Dokument
  (Überschrift je Prüfung, Kennzahl, alle Funde mit Stufe) und lädt es als
  `nettoolbox-<domain>.md` herunter — zum Weiterreichen oder Archivieren.
- Der Bericht ist jetzt die Startansicht; DNS und die übrigen Reiter bleiben unverändert einen
  Klick entfernt.

## [0.1.25] - 2026-09-04

### Added
- **Drei neue Wächter im Monitoring:**
  - **Domain-Ablauf** — meldet eine auslaufende Registrierung ab 30 Tagen Restlaufzeit, per Mail
    oder Telegram wie die übrigen Wächter. Die Restlaufzeit rechnete `domaininfo.py` schon aus,
    es fehlte nur der Wächter drumherum.
  - **Erreichbarkeit** — HTTP-Status und Weiterleitungsziel einer Adresse.
  - **SEO-Punktestand** — schlägt an, wenn der Wert kippt (etwa weil ein Deployment `noindex`
    stehen lässt oder die Sitemap verschwindet).
- Beim Domain-Ablauf steht direkt im Formular, wo die Grenze liegt: **.de (DENIC) und .eu
  (EURid) veröffentlichen kein Ablaufdatum**, dort kann der Wächter nichts melden. Bei
  .com/.net/.org und den meisten neuen Endungen funktioniert er (live geprüft: github.com,
  noch 35 Tage).

### Fixed
- Fehlt das Ablaufdatum, sagt die Whois-Prüfung das jetzt ausdrücklich als Hinweis, statt es
  stillschweigend leer zu lassen — sonst sieht ein Domain-Wächter für .de aus, als sei alles
  geprüft.
- **.eu-Whois: Registrar wurde als „Name: netcup GmbH" ausgegeben.** EURid schreibt „Registrar:"
  in eine eigene Zeile und den Namen eingerückt darunter; das Präfix wird jetzt abgeschnitten.

## [0.1.24] - 2026-09-04

### Added
- **Austragungs-Links bei Sperrlisten-Treffern.** Jede Zone kennt jetzt die Abfrage- bzw.
  Delisting-Seite ihres Betreibers; bei einem Treffer steht der Link direkt neben dem
  Listennamen. Jede Adresse wurde vor der Aufnahme abgerufen — wo die Seite nicht bestätigt
  werden konnte (GBUdb), steht bewusst kein Link statt eines geratenen.
- **Testsuite** unter `tests/` (55 Tests, `python3 -m pytest tests -q`). Deckt die reinen
  Funktionen ab: Eingabe-Validierung, Anbieter- und Software-Erkennung inklusive des Falls
  `google.com.angreifer.net` (Suffix statt Teilstring), SMTP-Zielparsing, Ping-Ausgabe-Muster,
  den SEO-HTML-Parser samt Punktestand und die Schlüsselgleichheit beider Sprachdateien. Kein
  Test braucht Netz.

### Changed
- **Platzhalter aller Eingabefelder werden übersetzt** (17 Felder). Vorher stand in der
  englischen Oberfläche deutscher Text („example.com **oder** 203.0.113.10").
- **SORBS entfernt.** Der Dienst ist eingestellt, sorbs.net löst nicht mehr auf, und die Zone
  beantwortet inzwischen jede Abfrage — auch die RFC-5782-Testadresse — mit derselben festen
  Nicht-127er-Adresse. Sie konnte also gar kein echtes Ergebnis mehr liefern und kostete nur
  eine Abfrage. Damit 14 statt 15 Zonen.

### Fixed
- **Monospace-Text bricht nicht mehr mitten im Wort** (`overflow-wrap: anywhere` statt
  `word-break: break-all`). Betraf jede Tabelle und jede Ergebniskarte — sichtbar zuletzt in der
  SMTP-Banner-Box als „hornetsecurit/y.com".

## [0.1.23] - 2026-09-04

### Added
- **SEO-Check.** Neues Modul `seocheck.py`, Probe `seo`, eigene Karte im Reiter HTTP-Header —
  dieselbe Adresse, dieselbe geschützte HTTP-Schicht (SSRF-Guard, Weiterleitungskette,
  Größenlimit) wie die HTTP-Prüfung darüber. Gelesen wird mit `html.parser` aus der
  Standardbibliothek; keine neue Abhängigkeit im Image.
  - **Grundlagen:** Titel (30–60 Zeichen), Meta-Description (70–160), Canonical, `lang`,
    Zeichensatz, Viewport, `robots`-Meta (noindex/nofollow).
  - **Struktur:** genau eine H1, übersprungene Überschriften-Ebenen, Wortzahl, Bilder ohne
    Alternativtext (ein leeres `alt=""` gilt korrekt als gewollt dekorativ).
  - **Crawling:** robots.txt inklusive „sperrt alle Crawler", Sitemap aus robots.txt oder
    `/sitemap.xml` mit Anzahl der Adressen, hreflang-Verweise.
  - **Technik:** Status, Antwortzeit, Seitengröße, Weiterleitungen, Kompression, Cache-Control,
    Open Graph, Twitter Cards, JSON-LD-Typen, Mixed Content (http-Ressourcen auf https-Seiten).
  - Eigener 0–100-Punktestand nach dem Muster der Mail-Gesundheit, Hinweis-Funde kosten nichts.
- Ehrlich benannte Grenzen: Core Web Vitals, Rankings und Backlinks sind nicht dabei (echter
  Browser bzw. kostenpflichtige Dienste nötig), und beurteilt wird das ausgelieferte HTML — was
  erst JavaScript aufbaut, erscheint als „wenig Text", genau wie bei einem Crawler ohne
  JavaScript. Wird die Seite größer als 512 KB, sagt ein eigener Hinweis, dass nur der obere
  Teil ausgewertet wurde.
- Gzip-komprimierte Sitemaps (`.gz`) werden übersprungen und `/sitemap.xml` immer zusätzlich
  probiert — heise.de nennt sieben Sitemaps in der robots.txt, sechs davon `.gz`, und die erste
  davon antwortet mit 404.

### Changed
- `httpcheck._normalise_url` / `_follow` heißen jetzt `normalise_url` / `follow_redirects`, da
  sie von `seocheck.py` mitbenutzt werden.

## [0.1.22] - 2026-09-04

### Changed
- **Alles zum Thema Mail sitzt jetzt in einem Reiter.** Mail-Gesundheit, MX-Server, SMTP-Server
  und Sperrlisten lagen quer über die Leiste verteilt, dazwischen DNS-, TLS- und HTTP-Reiter.
  Sie stehen jetzt als vier Karten untereinander im Reiter **Mail**, in der Reihenfolge, in der
  man sie beim Nachsehen braucht: Gesamtbild, MX, Server-Direkttest, Ruf der IP.
- Die Navigationsleiste schrumpft dadurch von zwölf auf zehn Einträge; die Reiter "SMTP" und
  "Sperrlisten" entfallen als eigene Punkte.
- Die MX-Karte hat ein eigenes Symbol bekommen (Posteingang statt Briefumschlag), damit sie sich
  in der neuen Nachbarschaft von der Mail-Gesundheit unterscheidet.

## [0.1.21] - 2026-09-04

### Added
- **mailcow-Banner wird erkannt.** mailcow setzt Postfix' `mail_name` auf "Postcow", das Banner
  nennt also nie "Postfix", obwohl genau das darunter läuft — die Software-Erkennung stand
  deshalb auf "nicht erkannt". Neues Muster, Ausgabe: `Postfix (mailcow)`.
- **Quelladresse der SMTP-Prüfung wird angezeigt** ("Geprüft von 10.0.0.5 → 203.0.113.10"). Für
  den Relay-Test ist das die entscheidende Angabe, siehe unten.

### Fixed
- **Falscher Offene-Relais-Alarm, wenn Add-on und Mailserver auf derselben Maschine laufen.**
  Mailserver stufen ihr eigenes Netz üblicherweise als vertrauenswürdig ein (Postfix
  `mynetworks`) und nehmen von dort Post für fremde Domains an. Aus dieser Nähe sieht das
  identisch zu einem offenen Relais aus, sagt über die Erreichbarkeit aus dem Internet aber
  nichts.
  - Quelle == Ziel derselben Verbindung: statt rotem "Relay offen" jetzt die Warnung "Relay
    offen — von hier aus" mit der Erklärung und dem Rat, von außen zu prüfen.
  - Quelle ist eine private Adresse (NAT oder Container): der Fund bleibt kritisch, bekommt aber
    einen Hinweis danebengestellt, dass eine Prüfung aus einem fremden Netz nötig ist, falls
    Add-on und Mailserver dieselbe Maschine oder dasselbe Docker-Netz teilen.

## [0.1.20] - 2026-09-04

### Added
- **SMTP-Prüfung nimmt jetzt einfach eine Domain.** Bisher musste der Hostname des Mailservers
  von Hand herausgesucht und eingetippt werden — den kennt aber niemand auswendig. Wird eine
  Domain eingegeben, folgt die Prüfung selbst dem MX-Eintrag und verbindet sich mit dem MX-Host
  niedrigster Priorität, genau wie ein sendender Mailserver es täte. Ein Chip "MX-Host: …" und
  ein Hinweis-Fund zeigen, welcher Server tatsächlich angesprochen wurde; bei mehreren MX werden
  alle als Chips gelistet.
- Ein ausdrücklicher Port (`host:587`) und eine IP-Adresse werden unverändert direkt angesteuert
  — Submission-Ports liegen am Host selbst und nie am MX-Eintrag.

### Fixed
- **Domains ohne Mailserver liefern jetzt eine klare Auskunft statt einer fehlgeschlagenen
  Prüfung.** Zwei Fälle, beide mit eigenem Text:
  - Null-MX nach RFC 7505 (ein einzelner MX auf `.`, wie bei example.com) — die Domain erklärt
    damit ausdrücklich, keine Mail anzunehmen. Vorher lief das in ein irreführendes
    "Host lässt sich nicht auflösen", weil der leere MX-Name an den Resolver ging.
  - Weder MX noch eigene A/AAAA-Adresse — hier ist schlicht kein Mailserver eingetragen.

## [0.1.19] - 2026-09-04

### Changed
- **Dockge-Anleitung als echte Schritt-für-Schritt-Fassung (DE und EN).** Bisher stand dort nur
  der Pfad `/opt/stacks/<stack>/data/`; jetzt fünf nummerierte Schritte vom Anlegen des Stacks
  über das Ablesen des erzeugten Passworts bis zu `chmod 600` auf die `options.json`.
- **Eigener Abschnitt "Worker-Optionen in der options.json setzen"** mit vollständigem
  JSON-Beispiel für die ausführende Seite (`worker_enabled` + `worker_token`, `worker_url`
  bleibt leer) und dem Gegenstück für den umgekehrten Fall. Der Schlüssel wird vorher per
  `openssl rand -hex 32` erzeugt, statt im JSON-Beispiel versteckt zu sein.

## [0.1.18] - 2026-09-04

### Changed
- **Dokumentation zum Root-Server-Worker neu geschrieben (DE und EN).** Der bisherige Text
  beschrieb nur *wie* man den Worker einrichtet, nicht *ob* man ihn überhaupt braucht — mit dem
  Ergebnis, dass eine einzelne Instanz auf einem Root-Server so aussah, als fehle ihr noch eine
  Einstellung. Neuer Abschnitt "Brauche ich den Root-Server-Worker?" mit klarer Antwort: bei nur
  einer Instanz, egal wo sie läuft, bleiben alle `worker_*`-Optionen leer, und die Statusanzeige
  "Lokal" ist der gewünschte Zustand. Der Worker ist ausschließlich die Krücke für eine
  Heim-Instanz hinter einem gesperrten Port 25.
- Einrichtung jetzt als Zwei-Seiten-Tabelle: was auf dem Root-Server und was im
  Home-Assistant-Add-on einzutragen ist, samt Hinweis auf `worker_disabled` als Antwort einer
  Gegenseite ohne `worker_enabled`, und auf den Token, der über http im Klartext mitläuft.
- Optionsbeschreibungen in `translations/de.yaml` und `en.yaml` entsprechend geschärft:
  `worker_url` ist ausdrücklich optional, `worker_enabled` gehört auf die ausführende Seite.
- Standalone-Abschnitt um die Dockge-Pfade ergänzt (`/opt/stacks/<stack>/data/options.json`) und
  um den Hinweis, dass Änderungen an `options.json` sofort greifen.

### Fixed
- **Falsche Angabe zum erzeugten Passwort korrigiert.** README (DE/EN) und der Kommentarkopf der
  `docker-compose.yml` verwiesen auf `docker compose logs` als Fundort — das Passwort steht aber
  bewusst nur in `data/options.json` und nie im Protokoll.

## [0.1.17] - 2026-09-04

### Fixed
- **Statusanzeige unterscheidet jetzt drei Zustände statt zwei.** Auf dem Root-Server stand in
  der Kopfzeile ebenfalls "Lokal", obwohl diese Instanz gerade die Worker-Rolle ausfüllt — sie
  führt ihre eigenen Prüfungen ja tatsächlich lokal aus, und nur das war bisher abgefragt. Ist
  `worker_enabled` an, zeigt die Anzeige jetzt **"Worker-Modus"**. "Worker verbunden" bleibt der
  Zustand der Heim-Instanz, die ihre Prüfungen dorthin auslagert.
- Die Anzeige hat einen Tooltip bekommen, der den jeweiligen Zustand in einem Satz erklärt (bei
  "Worker verbunden" samt Worker-Adresse).
- Ein fehlerhaftes lokales Backend zeigte trotz roter Anzeige weiter "Lokal" (die Textauswahl
  hatte in beiden Zweigen denselben Wert stehen); jetzt "Lokal — Fehler".

## [0.1.16] - 2026-09-04

### Added
- **Anbieter- und Software-Erkennung.** Neues Modul `mailprovider.py` (rein rechnend, keine
  eigenen Netzabfragen) beantwortet zwei Fragen aus Daten, die die bestehenden Prüfungen ohnehin
  holen:
  - *Wer betreibt den Mailserver?* — aus den MX-Hostnamen, weil die pro Produkt fest sind
    (alles unter `mail.protection.outlook.com` ist Microsoft 365, egal welche Domain davor steht).
    Rund 70 Muster: Google Workspace, Microsoft 365, IONOS, STRATO, ALL-INKL, Netcup, Hetzner,
    GMX/WEB.DE, mailbox.org, Posteo, Proton, Fastmail, Zoho, Amazon SES/WorkMail, Cloudflare
    Email Routing, Mimecast, Proofpoint, Hornetsecurity, Barracuda, OVH, Gandi, GoDaddy u. a.
    Abgleich immer als Suffix, nie als Teilstring — `google.com.angreifer.net` matcht nicht.
  - *Welche Software läuft dort?* — aus dem SMTP-Banner (Postfix, Exim, Sendmail, Microsoft
    Exchange, OpenSMTPD, Haraka, Zimbra, RZmta, qmail, Stalwart, MDaemon, Kerio, IceWarp u. a.,
    inkl. Version wenn genannt), ersatzweise aus herstellerspezifischen EHLO-Erweiterungen
    (`XEXCH50` → Exchange), wenn das Banner nichts verrät.
- Angezeigt wird das an drei Stellen: Zeile "Erkannter Betreiber" in der MX-Karte und in der
  Mail-Gesundheit, sowie Chips (Betreiber + Software) und eine Zeile "Software" in der
  SMTP-Karte.
- Beides ist ausdrücklich nur eine Vermutung und färbt keine Ampel: ein Banner ist frei
  wählbarer Text, und ein selbst gehosteter Server passt auf kein MX-Muster — der wird als
  "kein bekannter Anbieter — vermutlich selbst gehostet" ausgewiesen.

## [0.1.15] - 2026-09-04

### Fixed
- **IP-Lookup: Zeilenlayout aufgeräumt.** Die Wertespalte hing an `.kv` (Flex mit
  `space-between`) und an `.mono` mit `word-break: break-all` — dadurch standen die Werte
  rechtsbündig auf wechselnden Positionen und Wörter wurden mitten drin umbrochen
  ("Baden-Württem/berg", "Stiegeler Internet S/ervice GmbH"). Jetzt eigenes Raster mit fester
  Beschriftungsspalte (106px), linksbündigen Werten und Umbruch nur an Wortgrenzen. Monospace
  bleibt den technischen Werten (Zeitzone, Koordinaten, AS, PTR) vorbehalten, Orts- und
  Firmennamen laufen als normaler Text. Die beiden Unterkarten bekommen zudem ein breiteres
  Raster (320px statt 230px Mindestbreite), damit Anbieternamen in eine Zeile passen.

## [0.1.14] - 2026-09-04

### Added
- **IP-Lookup (Standort & Betreiber).** Neue Karte in der Sektion "Reverse/IP": IP-Adresse oder
  Domainname eingeben und Geolocation (Land, Region, Ort, PLZ, Zeitzone, Koordinaten), Anbieter,
  Organisation und AS-Nummer direkt im Add-on anzeigen. Datenquelle ist ip-api.com (kostenlos,
  ohne Schlüssel, rund 45 Abfragen pro Minute) — deshalb eine Abfrage pro Klick, kein Polling.
  Ein Domainname wird vorher per DNS aufgelöst (A vor AAAA), der PTR-Name kommt aus den eigenen
  konfigurierten Resolvern statt aus ip-apis `reverse`-Feld (das dort eine zusätzliche
  rDNS-Abfrage auslöst und die Antwort merklich verlangsamt).
- **Button "Eigene IP".** Leere Abfrage an ip-api.com zeigt die öffentliche Adresse, mit der die
  laufende Instanz nach außen geht — zu Hause die des Anschlusses, im Worker-Modus die des
  Root-Servers.
- Einstufung als Rechenzentrum/Hosting, Mobilfunknetz oder Proxy/VPN/Tor wird mit ausgegeben;
  Proxy/VPN ist eine Warnung, Hosting und Mobilfunk bleiben reine Hinweise und färben die Ampel
  nicht.
- Private und reservierte Adressen werden gar nicht erst an ip-api.com geschickt, sondern als
  Warnung mit PTR-Ergebnis beantwortet.

## [0.1.13] - 2026-09-03

### Added
- **Traceroute: ICMP statt UDP.** Neue Checkbox "ICMP statt UDP" — schaltet `-I` an (ICMP-Echo-
  Sonden statt traceroutes UDP-Standard). Anlass: eine Cloud-Firewall, die nur ICMP durchlässt und
  UDP komplett verwirft, ließ Traceroute scheitern, obwohl die ICMP-Regeln (ein-/ausgehend, v4+v6)
  korrekt standen. `-I` braucht hier keine Zusatzrechte (live geprüft, unprivilegiert lauffähig,
  genau wie schon Pings Raw-Socket). Live gegen 1.1.1.1 getestet: mit `-I` `reached: true`.

## [0.1.12] - 2026-09-03

### Added
- **Ping und Traceroute in getrennte Boxen aufgeteilt.** Bisher ein Kasten mit zwei Buttons (einer
  grün, einer nicht) und gemeinsamem Zielfeld/Ergebnisbereich — jetzt zwei eigenständige Karten,
  je mit eigenem Ziel-Feld und Ergebnisbereich.
- **Dauerping.** Neuer Button "Dauerping starten" — pingt fortlaufend (1 Paket pro Tick, alle
  700ms) bis "Stoppen" gedrückt wird, mit Live-Diagramm (Canvas, kein externes JS), aktuellem
  Wert, min/avg/max der laufenden Session und Verlustzähler. Läuft über eine eigene Schleife statt
  über den geteilten Abbruch-Controller der übrigen Buttons — ein Klick anderswo in der App killt
  die Sitzung nicht, und umgekehrt. Ein einzelner verlorener/rate-limitierter Tick zeigt nur eine
  Lücke im Diagramm statt die Sitzung abzubrechen.
- **IPv4/IPv6 wählbar, bei Ping, Dauerping und Traceroute.** Neues Feld "IP-Version" (Auto/IPv4/
  IPv6) je Box — reicht `-4`/`-6` an ping/traceroute durch. `guard_target()` prüft ohnehin schon
  alle Adressen (beide Familien) einer Domain, also keine Lücke bei der SSRF-Prüfung durch die
  erzwungene Familie. Traceroutes "Ziel erreicht"-Abgleich holte sich bisher immer nur den
  A-Record zum Vergleich — bei erzwungenem IPv6 hätte das nie gepasst; jetzt AAAA bei family=6.
  Live getestet: `ping -4`/`-6` und `traceroute -4`/`-6` gegen google.com liefern beide
  jeweils die passende Adressfamilie.

## [0.1.11] - 2026-09-03

### Fixed
- **Monitor-Formular: Zeile verrutscht.** Der neue AAAA-Hinweistext saß innerhalb der Ziel-Spalte,
  machte sie dadurch höher als Name/Prüfung/Intervall — bei `align-items:center` auf der Zeile
  wurden die kürzeren Spalten dagegen zentriert, sichtbar als versetzte Labels. Hinweis jetzt als
  eigene volle Zeile unter dem ganzen Formular statt in der Ziel-Spalte.

## [0.1.10] - 2026-09-03

### Added
- **Neuer Monitor-Typ: AAAA-Wächter.** Warnt, sobald bei einer beobachteten Domain ein AAAA-Eintrag
  (IPv6) auftaucht — gedacht für einen Heimserver ohne sauberen IPv6-Pfad, wo ein verirrter AAAA
  (Router/DDNS-Client, der kurz eine IPv6-Adresse hatte) IPv6-bevorzugende Clients auf eine
  Adresse schickt, die nicht durchkommt, ohne dass sich das irgendwo außer im DNS zeigt. Ein
  Monitor deckt mehrere Domains gleichzeitig ab (Komma-getrennt im Ziel-Feld, bis zu 20) — kein
  Einzelmonitor pro Domain nötig. Neuer Probe `aaaa_guard` in probes.py, ein fehlerhafter Eintrag
  in der Liste bricht die restlichen nicht ab (pro Domain einzeln gefangen). Live getestet:
  google.com (hat AAAA) korrekt als Achtung geflaggt, gizmonet.eu (keine AAAA) korrekt OK.
- `monitor_hint` korrigiert — verwies noch auf die Add-on-Optionen für Mail/Telegram, die seit
  0.1.2 im Zahnrad-Dialog liegen.

## [0.1.9] - 2026-09-03

### Fixed
- **Monitor-Benachrichtigungen zeigten den Level doppelt.** Betreff endete auf `: WARN` und die
  erste Zeile der Kurzbeschreibung fing selbst nochmal mit `WARN:` an — in Telegram/E-Mail stand
  "WARN WARN ..." bzw. "INFO INFO ...". `summarize()` gibt jetzt nur noch die reine Beschreibung
  zurück (kein Level-Präfix mehr); Betreff trägt den Level stattdessen einmalig als farbiger Punkt
  + deutsches Wort: 🟢 OK, 🔵 Hinweis, 🟡 Achtung, 🔴 Kritisch — passend zur neuen
  OK/Achtung/Kritisch-Ampel aus 0.1.8.

## [0.1.8] - 2026-09-03

### Changed
- **Gesamt-Ampel ignoriert reine Hinweise.** Bisher zog jede rein informative Einzelmeldung (nur
  1 MX-Eintrag, optionale TLS-RPT/BIMI-Records fehlen, DMARC auf quarantine statt reject, kurzlebiger
  Zertifikatstyp) den Gesamtstatus einer Prüfung auf "Hinweis" runter, selbst wenn inhaltlich alles
  in Ordnung war — verwirrend, wirkte wie ein Problem. `_worst()` (mailauth/tlscheck/httpcheck/
  domaininfo/quiccheck/smtpcheck — 6× identischer Code) zählt INFO jetzt nicht mehr für die
  Gesamt-Ampel, nur noch FAIL/WARN. Einzelne Hinweis-Zeilen bleiben wie gehabt sichtbar, nur die
  Kopf-Ampel wird jetzt grün, wenn nichts Echtes vorliegt. Verifiziert: `mail_health` für
  gizmonet.eu (nur OK/Info-Funde) liefert jetzt `level: ok` statt `info`.
- **Label-Umbenennung:** "Warnung" → "Achtung", "Fehler" → "Kritisch" (EN: "Fail" → "Critical"),
  für eine klarere Drei-Stufen-Ampel OK/Achtung/Kritisch. "Hinweis" (info, einzelne Fundzeilen)
  bleibt unverändert.

### Fixed
- **TLS-Ablauf: 24h-Notfall-Floor.** Die anteilige Ablauf-Bewertung (Warnstufe ab <34%,
  Kritisch ab <10% der Zertifikats-Lebensdauer) konnte bei kurzlebigen Zertifikaten (z. B.
  10-Tage-Cert) mit genau noch 1 vollem Tag Rest bei "Achtung" hängenbleiben (1/10 = 10%, knapp
  über der Kritisch-Schwelle), obwohl real nur noch <24h bis zum Ablauf bleiben. Fester Floor
  ergänzt: unter 24 Stunden Restlaufzeit (sekundengenau, nicht die auf ganze Tage abgerundete
  Anzeige) ist immer Kritisch, unabhängig von der Lebensdauer-Quote.

## [0.1.7] - 2026-09-03

### Security
- **CodeQL: Information exposure through an exception (2× app.py, Mail-/Telegram-Testversand).**
  `send_email`/`send_telegram` in monitor.py gaben bei Fehlschlag bisher `str(e)` roh zurück, und
  die Test-Endpunkte reichten das unverändert ins UI durch — genau das Muster, das im letzten
  Changelog noch als Feature beschrieben war ("Fehlertexte laufen bewusst nicht durch die feste
  Übersetzung"), tatsächlich aber SMTP-/Telegram-Ausnahmetext (Hostnamen, Server-Antworten) an den
  Browser weiterreichte. Jetzt liefern beide Funktionen nur noch eine von fünf festen
  Kategorien (`auth_failed`, `recipient_refused`, `timeout`, `connection_failed`,
  `not_configured`) plus bei Telegram `http_NNN`; der volle `str(e)` geht weiterhin (wie schon
  vorher) ins Log, aber nicht mehr ins JSON. Neue Übersetzungen für alle vier Kategorien in
  de/en.json.
- **CodeQL: Clear-text logging of sensitive information (app.py, Erstlogin-Passwort).** Das beim
  ersten Start generierte Admin-Passwort landete per `log.info` im Klartext im Add-on-Log
  (HA-UI-sichtbar, potenziell länger aufbewahrt als options.json). Das Passwort wird weiterhin wie
  bisher in options.json geschrieben, aber nicht mehr geloggt — die Log-Zeile verweist nur noch auf
  die Datei.
- **CodeQL: Construction of a cookie using user-supplied input (app.py, `/set-lang`).** Die
  Sprache kam als `lang if lang in ('de','en') else 'en'` in `set_cookie` — durch die
  Mitgliedschaftsprüfung praktisch harmlos, aber für CodeQLs Taint-Tracking noch derselbe
  Request-Wert. Auf eine feste Zwei-Werte-Lookup-Tabelle umgestellt, deren Rückgabe garantiert
  eines von zwei hartkodierten Literalen ist.
- **CodeQL: Use of insecure SSL/TLS version (2× tlscheck.py) — geprüft, kein Fix.** Beide Treffer
  markieren die TLS-Handshakes, mit denen dieses Modul absichtlich beliebige Fremd-Server abfragt,
  um u. a. veraltete Protokollversionen (TLSv1/1.1/SSLv3) als Befund zu melden
  (`_WEAK_PROTOCOLS`). Ein `minimum_version`-Pin auf TLSv1.2 würde genau die Verbindungen, die
  dieses Feature erkennen soll, schon am Handshake scheitern lassen statt sie zu melden — kein
  NetToolbox-Geheimnis läuft über diese Sockets. Code-Kommentar an beiden Stellen ergänzt; Alerts
  #224/#225 sollten in GitHub als "used in code, false positive" geschlossen werden statt per
  Autofix verändert.

## [0.1.6] - 2026-09-03

### Added
- **Testversand für Mail und Telegram.** Je ein Button im Einstellungen-Dialog, direkt neben den
  jeweiligen Feldern — schickt eine echte Testnachricht mit den gerade eingetippten Werten, ohne
  vorher speichern zu müssen (leere Felder fallen auf die bereits gespeicherten Werte zurück,
  dieselbe Regel wie beim Speichern selbst). Live getestet: echte Telegram-API lehnt einen
  Fake-Token korrekt mit 401 ab, echter SMTP-Server (Google) lehnt Fake-Zugangsdaten korrekt mit
  535 ab — beide Fehlermeldungen kommen unverändert im UI an statt in „Unbekannter Fehler"
  aufzugehen, da SMTP-/Telegram-Fehlertexte bewusst nicht durch die feste Fehlercode-Übersetzung
  laufen.

## [0.1.5] - 2026-09-03

### Fixed
- **Passwortfelder im Einstellungen-Dialog schmaler als alle anderen.** `width:100%` galt nur für
  `input[type="text"]`, nicht für `input[type="password"]` — beide Geheimfelder fielen auf die
  Browser-Standardbreite zurück.
- **Zahnrad-Symbol sah aus wie eine Sonne.** Der verwendete Pfad war ein Feather-Icons-Umriss
  (für `stroke`, nicht `fill` gedacht) — als Fläche gefüllt wurden aus den Zähnen einzelne
  Keile statt eines zusammenhängenden Zahnrads. Durch einen echten, für Flächenfüllung gedachten
  Zahnrad-Pfad ersetzt.

## [0.1.4] - 2026-09-03

### Fixed
- **Propagation-Check: dns0.eu-Resolver antwortete nie.** Sowohl die Resolver-IP (193.110.81.0)
  als auch dns0.eus eigene Webseite waren beim Nachtesten von zwei unabhängigen Netzen aus
  komplett unerreichbar (Timeout bzw. Verbindung abgelehnt) — sieht nach echtem Ausfall bei
  dns0.eu aus, nicht nach einem Problem auf einer Seite. Da sich keine aktuelle IP verifizieren
  ließ, ersetzt statt geraten: CleanBrowsing (185.228.168.9), live getestet und schnell.

## [0.1.3] - 2026-09-03

### Fixed
- Einstellungen-Dialog: uneinheitliches Layout — Absender-/Empfängeradresse standen ohne
  erkennbaren Grund nebeneinander, alle anderen Felder einzeln untereinander. Jetzt durchgehend
  einspaltig.

## [0.1.2] - 2026-09-03

### Added
- **Mail/Telegram-Konfiguration in die Oberfläche verlagert.** Zahnradsymbol im Header (wie bei
  TUIWatch) öffnet einen Einstellungen-Dialog für SMTP und Telegram — nicht mehr nur über die
  Home-Assistant-Add-on-Optionen erreichbar. Gespeichert wird in `settings.json` im
  Datenverzeichnis, Passwort und Bot-Token dabei mit einem eigenen Fernet-Schlüssel
  (`settings.key`) verschlüsselt statt im Klartext — genau das Muster aus TUIWatchs
  `settings.py` übernommen. Ein leeres Geheimfeld beim Speichern heißt „unverändert lassen",
  nie „löschen". `cryptography` ist jetzt eine eigene, direkte Abhängigkeit (vorher nur
  transitiv über `aioquic` vorhanden — hätte sonst beim nächsten QUIC-Rückbau die
  Verschlüsselung stillschweigend mitgerissen).
  Add-on-Optionen bleiben als Notzugang für `monitoring_enabled`/`monitoring_poll_seconds`
  bestehen; `smtp_*`/`telegram_*` sind komplett aus `config.yaml` raus, Vorrang beim Lesen:
  Standardwerte < Add-on-Optionen < `settings.json` — ein vorher über die Optionen gesetzter
  Wert bleibt also aktiv, bis er in der Oberfläche überschrieben wird.
- **Bearbeiten-Button für Monitore.** Füllt das Anlegen-Formular mit den aktuellen Werten,
  Button wechselt auf „Änderungen speichern" (PUT statt POST), mit Abbrechen-Möglichkeit.

### Fixed
- Lokal end-to-end getestet: Speichern/Laden der Einstellungen (Secrets verschlüsselt auf
  Platte, `geheim123` nicht im Klartext in der Datei gefunden), „gesetzt"-Anzeige nach dem
  Speichern, Monitor-Bearbeiten über die echte HTTP-API (Umbenennen, Intervall ändern).

## [0.1.1] - 2026-09-03

### Added
- **Echtes HTTP/3 (QUIC) wieder eingebaut.** War in 0.0.10 entfernt worden, weil auf einem
  Netcup-Server per Paketmitschnitt scheinbar eine Netzwerksperre nachgewiesen wurde — stellte
  sich beim Nachtesten als **abgelaufener/falscher AAAA-Eintrag** der geprüften Domain heraus,
  kein Netzwerkproblem. Genau der Fehlertyp, für den der IPv4-Vorzug-Fix aus 0.0.9 gedacht war
  (aioquics eigene Adressauswahl bevorzugt IPv6 ohne Rückfall, hängt bei einer toten Route);
  nur traf es hier den eigenen DNS-Eintrag, nicht den Server. Unverändert aus der Git-Historie
  wiederhergestellt (inklusive beider 0.0.9-Fixes: IPv4-Vorzug über die eigene DNS-Schicht,
  harte äußere Zeitgrenze um den ganzen Handschlag). Erneut live gegen cloudflare.com und
  google.com bestätigt (~25 ms, echte HTTP/3-Antworten).

## [0.1.0] - 2026-09-03

### Added
- **Monitoring mit Benachrichtigung.** Neuer Reiter „Monitoring": beliebig viele Domains/IPs
  automatisch im gewählten Abstand prüfen lassen (SSL/TLS-Ablauf, Sperrlisten, Mail-Gesundheit),
  mit Verlauf pro Monitor. Benachrichtigt nur bei **Zustandswechsel** (ok→warn, warn→fail,
  fail→ok — „wieder repariert" zählt genauso), nicht bei jedem Lauf. Beim allerersten Lauf nur
  bei einem sofortigen `fail` eine Benachrichtigung, ein routinemäßiges `info` (fehlendes BIMI,
  ein einzelner MX — beides normal) setzt still die Basislinie.
  - Zwei Kanäle, beide optional und unabhängig voneinander: **Mail** per SMTP (eigener Server,
    Zugangsdaten in den Add-on-Optionen) und **Telegram** (eigener Bot-Token, unabhängig vom
    Telegram-Add-on dieses Repositorys — kein Installationszwang).
  - Läuft als eigener Hintergrund-Dienst (kein Cronjob nötig), SQLite unter `/data/monitors.db`
    im selben Muster wie crowdpanels Alarm-Archiv (thread-lokale Verbindungen, WAL, ein
    Schreib-Lock) — jeder Thread bekommt seine eigene Verbindung, Flask bedient mehrere Anfragen
    gleichzeitig neben dem Prüf-Thread.
  - Neue Optionen: `monitoring_enabled`, `monitoring_poll_seconds`, `smtp_host/port/user/
    password/from/to/tls`, `telegram_bot_token`, `telegram_chat_id`.
  - Lokal end-to-end getestet: vollständiger CRUD-Zyklus über die echte HTTP-API (Anlegen,
    Auflisten, manuell Ausführen, Verlauf, Ändern, Löschen, 404 nach Löschen), echte TLS-Probe
    gegen github.com, echte Blacklist-/Mail-Gesundheit-Proben, Zustandswechsel-Erkennung,
    Validierungsfehler (unbekannte Prüfung, leeres Ziel).

## [0.0.10] - 2026-09-03

### Removed
- **Echter HTTP/3-Test (QUIC) wieder entfernt.** Beim Testen auf einem echten Netcup-Server
  zeigte sich per Paketmitschnitt zweifelsfrei: ausgehende QUIC-Pakete verlassen den Server
  korrekt (richtige Quell-IP, korrekte Paketgröße, sauberes Retry-Backoff), aber es kommt nie
  eine Antwort zurück — weder von der eigenen Domain noch von cloudflare.com. Lokale und
  Netcup-Cloud-Firewall waren beide aus; die Ursache liegt vermutlich am Netzwerkrand
  (Backbone/DDoS-Schutz filtert eingehendes UDP/443 asymmetrisch, wie bei vielen VPS-Hostern
  üblich) und ist von innerhalb der VM aus nicht behebbar. Damit war die Funktion für den
  eigentlichen Anwendungsfall dauerhaft unbrauchbar — auf Wunsch entfernt. Die zuverlässige
  Alt-Svc-Ankündigungserkennung im HTTP-Header-Reiter bleibt unverändert bestehen, dafür reicht
  ein normaler HTTPS-Request, kein eigener UDP-Roundtrip nötig.
- Abhängigkeit `aioquic` (und damit transitiv `cryptography`, `pylsqpack`, `service_identity`)
  wieder aus `requirements.txt` entfernt.

## [0.0.9] - 2026-09-03

### Fixed
- **Ladekringel blieb im Fehlerfall überall hängen — nicht nur bei HTTP/3.** Alle 16 Fehlerpfade
  der Oberfläche hängten die Fehlermeldung nur unter den Kringel, statt ihn zu ersetzen (derselbe
  Bug wie in 0.0.2, diesmal im `catch`-Zweig statt im Erfolgspfad — betraf jeden einzelnen Reiter
  seit der ersten Version, fiel aber erst jetzt auf, weil frühere Tests direkt gegen die JSON-API
  liefen statt gegen den echten Browser-DOM). Der tote „Abbrechen"-Link daneben tat nichts mehr,
  weil die Anfrage längst durch war.
- **Echtes HTTP/3 konnte hängen bleiben, auch gegen Server, die HTTP/3 wirklich sprechen.**
  `aioquic.connect()` löst den Host über ein eigenes, unge­filtertes `getaddrinfo()` auf und nimmt
  das erste Ergebnis — ohne Happy-Eyeballs, ohne IPv4-Vorzug (im Quellcode nachgeschaut, nicht
  angenommen). Bekam der Host eine IPv6-Antwort zuerst und der Container hatte kein echtes
  IPv6-Routing, blieb die QUIC-Verbindung tot, während die Alt-Svc-Erkennung über `requests`
  (die IPv4 zuverlässiger bevorzugt) weiterhin funktionierte — genau das gemeldete Bild. Jetzt
  wird die Adresse vorher gezielt über die eigene DNS-Schicht als A-Eintrag aufgelöst (AAAA nur
  als Rückfall, wenn wirklich keine IPv4-Adresse existiert) und aioquic bekommt die fertige
  Adresse statt selbst zu raten. Zusätzlich eine harte äußere Zeitgrenze um den ganzen Handschlag
  gelegt (nicht nur um die Antwort danach) — falls der interne `idle_timeout` aus irgendeinem
  Grund nicht feuert, kann die Anfrage jetzt nicht mehr unbegrenzt hängen bleiben.

## [0.0.8] - 2026-09-03

### Added
- **Echtes HTTP/3 (QUIC).** Zweiter Button im HTTP-Header-Reiter: echter QUIC-Handschlag über
  UDP/443 plus eine HTTP/3-Anfrage (`aioquic`), nicht nur die Alt-Svc-Ankündigung. Die
  Wheel-Sorge aus 0.0.7 (Alpine + Python 3.14) war unbegründet — live gegen PyPI geprüft: sowohl
  `aioquic` als auch `cryptography` und die transitive Abhängigkeit `pylsqpack` haben
  `abi3`+`musllinux`-Wheels für amd64 und aarch64, keine Kompilierung im Image nötig. Jede
  benutzte aioquic-API (H3Connection, QuicConnectionProtocol, ProtocolNegotiated-Event, …) wurde
  vor dem Schreiben gegen die echte installierte Bibliothek geprüft, nicht aus der Erinnerung
  übernommen. Live gegen cloudflare.com und google.com getestet (echte Handschläge, ~25 ms,
  echte HTTP/3-Antworten mit Status und Inhalt).
- **Ping / Traceroute.** Als weitere Karten im bestehenden „Netzwerk-Tools"-Reiter (vormals
  „Reverse / MX") statt neuer Nav-Punkte — die Leiste hat genug Einträge. Ruft die
  System-Programme `ping` (iputils) und `traceroute` im Container auf statt eigene ICMP-Sockets
  zu bauen; die Standard-Capabilities des Containers reichen dafür, live bestätigt. Live gegen
  echte Ziele getestet, dabei einen Parsing-Bug gefunden: `"4.633 ms"` sind bei traceroute zwei
  durch Leerzeichen getrennte Tokens, keins — die Laufzeit blieb dadurch immer leer.

### Changed
- Reiter „Reverse / MX" heißt jetzt „Netzwerk-Tools" (deckt jetzt auch Ping/Traceroute ab).

## [0.0.7] - 2026-09-03

### Added
- **Whois/RDAP.** Neuer Reiter „Whois": RDAP zuerst (JSON, Server über die IANA-Bootstrap-Liste
  gefunden — genau wie jeder RDAP-Client), klassisches WHOIS (Port 43) als Fallback für Endungen
  ohne RDAP-Server. `.de` ist der auffälligste Fall: DENIC betreibt bis heute kein öffentliches
  RDAP (live gegen die echte IANA-Liste geprüft, nicht angenommen) und gibt über das
  Whois-Protokoll aus Datenschutzgründen weder Registrar noch irgendein Datum heraus — nur
  Nameserver und Status. Wird dem Nutzer als genau das erklärt, nicht als Fehler des Tools.
  Zwei echte Bugs beim Testen gegen echtes DNS gefunden: DENICs Kurzantwort ohne `-T dn`-Flag
  enthält keine Nameserver (jetzt per Sonderfall behandelt), und alle Feld-Regexe (Registrar,
  Datumsfelder) fehlte `re.M` — `^`/`$` griffen dadurch nie bei mehrzeiligem Text.
- **HTTP-Header-Analyse + HTTP/3-Signal.** Neuer Reiter „HTTP-Header": folgt der
  Weiterleitungskette von Hand (jeder Sprung einzeln über den bestehenden SSRF-Schutz geprüft —
  ein Server kann NetToolbox über eine Weiterleitung nicht ins eigene Netz locken), listet die
  gängigen Security-Header (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy,
  Permissions-Policy) mit eigenem 0–100-Punktestand, meldet preisgegebene Server/Technologie-
  Header. HTTP/3 wird nur über den Alt-Svc-Header (RFC 7838) als **Ankündigung** erkannt, kein
  echter QUIC-Verbindungsaufbau — bewusst, da eine echte Prüfung `aioquic`+`cryptography`
  bräuchte und Alpine mit sehr neuem Python (3.14) ein unsicheres Wheel-Risiko ist. Klar als
  Ankündigungs-Erkennung gekennzeichnet, nicht als Verbindungsnachweis.
- **SMTP-Test.** Neuer Reiter „SMTP": Banner, EHLO-Fähigkeiten, STARTTLS (nur Protokoll/Chiffre
  gemeldet, keine Zertifikatsvertrauensprüfung — anders als beim SSL/TLS-Reiter ist ein
  selbstsigniertes Zertifikat bei opportunistischem STARTTLS auf Port 25 normal), Banner-vs-PTR-
  Abgleich, und ein Offene-Relais-Test. Der Relais-Test sendet MAIL FROM + RCPT TO an eine
  Adresse unter example.com (IANA-reservierte Test-Domain, RFC 2606) und danach immer RSET/QUIT
  — **niemals DATA**, es wird also nie tatsächlich eine Mail zugestellt, egal wie der Server
  antwortet. Dieselbe Technik, die jedes seriöse Mailserver-Prüfwerkzeug seit jeher verwendet.
  Live gegen Googles und mailbox.orgs echte MX-Server getestet (beide korrekt: STARTTLS zu
  TLS 1.3, Relais korrekt geschlossen). Dabei einen echten smtplib-Stolperstein gefunden: der
  private `_host`-Attributwert wird nur vom Konstruktor selbst gesetzt, nicht von einem separat
  aufgerufenen `.connect()` — STARTTLS brauchte ihn für SNI und schlug sonst mit einer kryptischen
  ValueError fehl.

### Fixed
- `http_get()` erlaubte bisher nur `https://` — für die Weiterleitungs-Verfolgung (z. B. HTTP→
  HTTPS-Redirect prüfen) musste auch `http://` möglich sein.

## [0.0.6] - 2026-09-03

### Fixed
- **Falscher Alarm bei kurzlebigen Zertifikaten.** Die Ablauf-Bewertung nutzte feste Tagesgrenzen
  (14 / 30 Tage) — bei einem Kurzlebig-Zertifikat mit z. B. 6 Tagen Gesamtlaufzeit (Let's-Encrypt-
  Short-Lived-Profil und ähnliche) meldete das „läuft in 6 Tagen ab — dringend erneuern", obwohl
  frisch ausgestellt und völlig normal. Bewertung läuft jetzt über den *Anteil* der verbleibenden
  Zeit an der Gesamtlaufzeit des Zertifikats (unter 10 % = dringend, unter einem Drittel =
  Warnung — an der üblichen CA-Erneuerungsschwelle orientiert), nicht mehr an absoluten Tagen.
  Ein 90-Tage-Zertifikat mit nur noch 6 Tagen bleibt zu Recht ein echter Alarm (6 %), ein
  6-Tage-Zertifikat mit 6 Tagen Rest jetzt korrekt „OK" (83 %). Kurzlebige Zertifikate (≤15 Tage
  Gesamtlaufzeit) bekommen zusätzlich einen erklärenden Hinweis dazu. Nachgerechnet, nicht nur
  angenommen — vier Fälle durchgespielt (frisch/kurzlebig, spät/kurzlebig, spät/langlebig,
  normal/langlebig), alle vier korrekt eingestuft.

## [0.0.5] - 2026-09-03

### Added
- **SSL/TLS-Zertifikatsprüfung.** Neuer Reiter „SSL/TLS": verbindet sich zu Host (Vorgabe Port
  443, auch host:port), prüft die Kette gegen den Systemspeicher, Ablaufdatum, SAN-Abdeckung und
  ausgehandelte TLS-Version — reine Python-Stdlib (`ssl`-Modul), keine zusätzliche Abhängigkeit.
  Live gegen echte Endpunkte getestet (github.com sowie expired/self-signed/wrong-host von
  badssl.com) — alle vier Fälle korrekt erkannt, inklusive Grund. Bei nicht vertrauenswürdiger
  Kette liefert `getpeercert()` in Python leer zurück (dokumentiertes Verhalten) — Protokoll,
  Chiffre und der genaue Verify-Fehlergrund werden trotzdem angezeigt, nur die Zertifikatsfelder
  selbst nicht; ehrlich als solches gekennzeichnet statt geraten.

### Fixed
- `bad_port` und `ipv6_unsupported` lieferten HTTP 502 statt 400 (fehlten in der
  Fehler-Status-Zuordnung).

## [0.0.4] - 2026-09-03

### Fixed
- **Container startete gar nicht mehr.** `blocklists.py` fehlte in der Dockerfile-COPY-Liste
  (jede Datei einzeln, kein Platzhalter) — `ModuleNotFoundError` beim Start, Neustart-Schleife.

## [0.0.3] - 2026-09-03

### Added
- **Sperrlisten-Check (DNSBL/RBL).** Neuer Reiter „Sperrlisten": eine IP-Adresse gegen 15 öffentliche
  Sperrlisten parallel geprüft (Spamhaus ZEN, SORBS, Barracuda, SpamCop, UCEPROTECT L1–L3, PSBL,
  CBL, Blocklist.de, Mailspike BL/Z, GBUdb, JustSpam, SpamEatingMonkey), mit Begründungstext, wo
  die Liste einen liefert. Alle 15 Zonen vorab live gegen die RFC-5782-Testadresse 127.0.0.2
  verifiziert, nicht nur aus Dokumentation übernommen — dabei zwei reale Fallstricke gefunden und
  abgefangen: SORBS antwortet mit einer festen, listungsunabhängigen Info-Adresse statt einem
  127.x-Code (wird als „nicht auswertbar" erkannt, nicht als Treffer gewertet), und Spamhaus- wie
  CBL-Anfragen über stark genutzte öffentliche Resolver (Quad9, Cloudflare) bekommen oft den
  Meta-Code „öffentlicher Resolver blockiert" zurück statt eines echten Ergebnisses — wird als
  eigener Zustand angezeigt statt fälschlich als sauber oder gelistet. Genau der Fall, für den der
  Root-Server-Worker gedacht ist. Nur IPv4, da fast keine öffentliche Sperrliste IPv6 führt.

## [0.0.2] - 2026-09-03

### Fixed
- **Ladeanzeige blieb nach jedem Ergebnis hängen.** Der Kringel für „Lädt …" wurde vor jeder Anfrage
  eingeblendet, aber beim Eintreffen der Antwort nicht mehr entfernt — das Ergebnis wurde einfach
  darunter angehängt und drehte scheinbar endlos weiter. Betraf alle Reiter außer Mail-Gesundheit.

### Added
- Laufende Anfragen lassen sich abbrechen: Klick auf „Abbrechen" neben dem Ladekringel, oder eine
  neue Anfrage bricht automatisch die noch laufende vorherige ab (verhindert nebenbei, dass eine
  spät eintreffende alte Antwort ein neueres Ergebnis überschreibt).

## [0.0.1] - 2026-09-03

### Added
- Erste Fassung. DNS-Abfragen (A/AAAA/MX/NS/TXT/CNAME/SOA/PTR/SRV/CAA/DS/DNSKEY/TLSA/NAPTR/SPF),
  Abfrage aller Standard-Typen in einem Rutsch, DNS-Propagation über acht öffentliche Resolver,
  Reverse-DNS mit Vorwärts-Abgleich, DNSSEC-Status (DS/DNSKEY/AD-Flag), SOA-Seriennummer je
  Nameserver mit Sync-Check.
- Mail-Gesundheit in einem Durchgang: SPF (inklusive Lookup-Zähler nach RFC 7208 und
  Include-Kettenauflösung), DKIM (RSA/Ed25519-Schlüsselprüfung, häufige Selektoren werden
  automatisch geraten), DMARC (Richtlinie, Berichtsadressen, Autorisierungsprüfung fremder
  rua/ruf-Domains), MTA-STS (Policy-Datei wird geladen und gegen die echten MX-Einträge
  abgeglichen), TLS-RPT, BIMI (inklusive Logo-Abruf). Eigener 0–100-Punktestand je Domain.
- **Root-Server-Worker.** Dasselbe Image kann als Ziel für eine zweite Instanz dienen: Wer eine
  feste IPv4 mit offenem Port 25 hat, schaltet dort `worker_enabled` mit einem Zugriffsschlüssel
  ein und trägt Adresse plus Schlüssel bei der Zuhause laufenden Instanz unter `worker_url` /
  `worker_token` ein. Alle Abfragen laufen dann über den Root-Server — wichtig für
  Sperrlisten-Abfragen (viele beantworten öffentliche Resolver nicht) und künftige SMTP-Prüfungen
  (Port 25 ist bei den meisten Internetanschlüssen zu Hause gesperrt).
- SSRF-Schutz: Abfragen gegen private, Loopback- und Link-lokale Adressen sind gesperrt, sofern
  nicht `allow_private_targets` ausdrücklich eingeschaltet ist — sonst würde jede Instanz zu
  einem offenen Scan-Proxy ins eigene Netz.
- Verlauf der letzten Prüfungen, Rate-Limit je Minute, DE/EN, Dark/Light, HA Ingress, direkter
  Port mit eigener Anmeldung (Benutzername/Passwort, CSRF, Rate-Limit auf Fehlversuche).
- `docker-compose.yml` für Standalone-Betrieb (Dockge & Co.): Beim ersten Start ohne Supervisor
  legt NetToolbox `data/options.json` selbst mit einem zufälligen Passwort an und schreibt es
  ins Protokoll — kein manuelles Anlegen der Datei mehr nötig.

### Noch nicht enthalten (geplante nächste Schritte)
- SMTP-Test (Banner, STARTTLS, Open-Relay, Reverse-Match) — braucht offenen Port 25, sinnvoll
  vor allem über den Root-Server-Worker.
- Sperrlisten-Check (RBL/DNSBL) gegen die üblichen rund 100 Listen.
- SSL/TLS-Zertifikatsprüfung, HTTP-Header-Analyse, Whois/RDAP.
- Geplantes Cron-Monitoring mit Home-Assistant-Sensoren bei Änderungen.
