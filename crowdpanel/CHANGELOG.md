# Changelog

## [0.8.3.2] - 2026-12-29
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.8.3.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [0.8.3] - 2026-12-20
- Sicherheit: pip nach dem Bauen entfernt, es brachte eine veraltete setuptools-Kopie mit (CVE-2025-47273)

## [0.8.2] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [0.8.1] - 2026-12-04

- Metriken: Balken der Datenquellen, Bouncer und AppSec stehen in einer Reihe auf gleicher Höhe, auch wenn ein langer Quellname umbricht. Bei den Laufzeiten steht die Zahl immer oben, darunter Pfad und Messgröße

## [0.8.0] - 2026-12-04

- Oberfläche entschlackt: ruhige Graphit-Palette statt GitHub-Farben, Kennzahl-Kacheln nur noch mit Zahl (keine bunten Symbolkreise), Tabellenköpfe ohne Großbuchstaben, einheitliche Abstände (4-px-Raster) und Ecken, Akzentblau statt Grün für die Hauptaktion. Farbe tragen jetzt nur Karte, Verlauf und die Verbindungslampe im Kopf
- Anmeldeseite und App-Manifest im selben Farbschema

## [0.7.5] - 2026-12-02

- Alarm-Details: Lange Szenarien, Meldungen, Netznamen und Pfade werden umbrochen statt abgeschnitten, die Ereignisfelder ebenso. Der Dialog ist breiter (bis 1100 px) und lässt sich mit „Vergrößern“ auf die ganze Fläche ziehen ([#563](https://github.com/LuckyTriple7/HA-AddOns/issues/563))

## [0.7.4] - 2026-12-01

- Neu: **CrowdPanel Lite** als eigenes Add-on aus demselben Image — ohne Zugriff auf die Home-Assistant-Konfiguration und ohne Core-API, direkter Port ab Werk aus ([#560](https://github.com/LuckyTriple7/HA-AddOns/issues/560)). Erkennt das Programm Lite, blendet es den Reiter Hub und die Whitelist-Dateien aus, nennt bei Bouncern und Maschinen den Reiter Metriken als Ersatz und meldet keine Sensoren
- Doku: Abschnitt „Rechte des Add-ons — und CrowdPanel Lite“; der veraltete Satz, CrowdPanel binde die HA-Konfiguration nicht ein, ist korrigiert

## [0.7.3] - 2026-11-19

- Übersicht: Die Kachel „Aktive Sperren" zählt wie die CrowdSec-Konsole nur noch die eigenen Entscheidungen (crowdsec/cscli); die Blocklisten-Einträge stehen klein darunter
- Alarme: Ansicht „nach IP" überarbeitet nach Vorbild der CrowdSec-Konsole — Sitzung mit Alarmzahl und Zeitspanne, Szenarien mit Trefferzahl (`42x …`), aktive Entscheidungen je Adresse als Badge (Klick öffnet sie), Zeile aufklappbar mit den einzelnen Alarmen und Details-Knopf

## [0.7.2] - 2026-10-27

- Build: Basis-Image fest auf Alpine 3.24 (`python:3.15-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [0.7.1.1] - 2026-10-26

- Abhängigkeit aktualisiert: python 3.14-alpine → 3.15-alpine

## [0.7.1] - 2026-10-24

- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [0.7.0] - 2026-09-03

### Changed
- **Bouncer und Maschinen tragen eine Ampel.** Bisher war ein Eintrag entweder
  unauffällig oder rot, und rot wurde er erst nach zehn Minuten. Jetzt steht ein
  Punkt vor dem Namen und die Zeitangabe rechts ist mitgefärbt: grün bis zwei
  Minuten, gelb bis zehn, danach rot — dieselbe Grenze, nach der auch die
  Home-Assistant-Sensoren einen Bouncer als abgehängt melden. Gelb heißt nicht
  kaputt, sondern „länger her als üblich"; ein Bouncer holt sonst alle paar
  Sekunden ab. Gesperrte Bouncer sind rot, abgeleitete Kindeinträge bleiben
  grau, denn bei ihnen ist ein alter Zeitstempel der Normalfall.
- Bei den Maschinen gilt dieselbe Ampel für das Lebenszeichen, mit weiteren
  Grenzen (fünf und dreißig Minuten). Ein Zugang ohne Agent bleibt grau statt
  rot — er schickt grundsätzlich keine Lebenszeichen.
- Die genaue Zeit steht jetzt im Tooltip. „28 d" beantwortet nicht, seit wann.

## [0.6.3] - 2026-09-03

### Changed
- **Die Metrikenseite zeigt Verhältnisse statt nur Zahlenkolonnen.** Bisher
  standen dreizehn gleich aussehende Tabellen untereinander. Wo eine Reihe von
  Zahlen für sich nichts sagt, zeichnet die Seite jetzt Blöcke mit Balken:
  - *Datenquellen* je Quelle mit dem Anteil erkannter Zeilen,
  - *LAPI je Bouncer* mit dem Verhältnis von Antworten mit und ohne Sperren —
    ein Bouncer, der nur leere bekommt, setzt nichts durch,
  - *LAPI je Maschine* als eine Karte je Maschine mit ihren Pfaden, statt
    denselben Maschinennamen zwanzig Zeilen lang zu wiederholen,
  - *AppSec* mit zugelassen gegen blockiert,
  - *Laufzeiten* als Kacheln, weil dort die Zahl die Aussage ist.
- *Parser* und *Whitelists* bekommen eine Anteilsspalte mit kleinem Balken:
  ein Parser mit 18.000 Treffern und 0 % Erfolg fiel vorher nicht auf.
- Die Kennzahlen oben tragen Symbole und, wo es eine gibt, eine Einordnung —
  „31 % nicht erkannt“ unter den gelesenen Zeilen, „über 8 Pfade“ unter den
  LAPI-Anfragen.
- Endpunkt, Version, Anzahl und Abrufzeit stehen als kompakte Marken in der
  Kopfzeile statt als vier Zeilen einer Liste.
- In allen Tabellen sind nur noch Zahlenspalten rechtsbündig, Nullen gedämpft.

Neue Tabellen einer künftigen CrowdSec-Version zeigt die Seite weiterhin
an — kennt sie eine Kennung nicht, fällt sie auf die schmucklose Tabelle
zurück.

## [0.6.2] - 2026-09-03

### Changed
- **Die Übersicht ist neu aufgebaut.** Bisher standen in einer Reihe drei Zahlen
  und zwei Balkenlisten nebeneinander — zwei Informationsdichten, zwischen denen
  das Auge keinen Anker fand. Oben stehen jetzt vier Kennzahlen mit Symbol:
  Alarme, aktive Sperren, Blocklisten-Updates und der Zustand der LAPI. Der
  Zustand stand vorher nur in der kleinen Pille oben rechts, und ohne LAPI sind
  alle Zahlen daneben von gestern.
- **Der Verlauf ist ein richtiges Diagramm.** Statt gestapelter Streifen ohne
  Achse: Y-Achse, Gitter, Legende und zwei Balken nebeneinander. Gestapelt
  drückte ein Blocklisten-Abgleich mit zehntausend Einträgen jeden echten Alarm
  auf zwei Bildpunkte. Dagegen hilft zusätzlich der Umschalter Linear/Symlog.
  Der zweite Umschalter wechselt zwischen Tagen und den letzten 48 Stunden —
  ein Tagesbalken verwischt, ob zweihundert Erkennungen über den Tag verteilt
  kamen oder in zehn Minuten. Gezeichnet wird von Hand als SVG, ohne fremde
  Bibliothek, die über Ingress nachgeladen werden müsste.
- **Die Weltkarte färbt die Länder ein**, in fünf logarithmischen Stufen nach
  Zahl der Erkennungen. Liegen dreihundert Punkte übereinander, sagte die Karte
  bisher nichts mehr. Die Angriffsmarkierungen lassen sich abschalten, die Wahl
  bleibt im Browser gespeichert.
- **Balkenlisten zeigen einen eigenen Balken** statt eines Farbverlaufs hinter
  dem Text — der war ab etwa zehn Prozent nicht mehr von Null zu unterscheiden.
  Ein Umschalter stellt alle Listen zugleich von Anzahl auf Anteil. Länder
  stehen mit Namen da, nicht mehr nur als zwei Buchstaben.
- Ruhigere Kacheln: mehr Innenabstand, größerer Radius, weicher Schatten, und
  Überschriften in Normalschrift statt in Großbuchstaben.

### Added
- **Häufigste Netze (AS)** als vierte Liste der Übersicht. Der Name des Netzes
  steht in jedem angereicherten Alarm und sagt mehr als das Land: ein
  Rechenzentrum ist keine Wohngegend.
- `GET /api/history?bucket=hour` liefert den Verlauf in Stundenschritten;
  das Archiv beantwortet ihn aus `created_ts`, ohne Archiv die LAPI.

## [0.6.1] - 2026-08-22

### Fixed
- **Die vier Archiv-Optionen standen unter ihren technischen Namen in der
  Add-on-Konfiguration.** `translations/de.yaml` und `translations/en.yaml`
  kannten sie nicht, und was dort fehlt, zeigt Home Assistant als
  `archive_enabled` statt als „Alarm-Archiv“ — ohne Beschreibung, was die
  Option tut. Alle vier haben jetzt Namen und Erklärung in beiden Sprachen.

## [0.6.0] - 2026-08-22

### Added
- **Alarm-Archiv — eine eigene SQLite-Datei unter `/data/alerts.db`.** CrowdSec
  räumt seine Datenbank nach einigen Wochen auf; was dort verschwand, war bisher
  auch in CrowdPanel weg, denn jede Ansicht las live über die LAPI. Ein
  Hintergrundfaden schreibt jetzt alle fünf Minuten jede neue Erkennung einmal
  mit, und Verlauf, Angriffskarte, Alarmliste und die Historie einer Adresse
  unter *IP prüfen* werden daraus beantwortet. Jede dieser Antworten nennt im
  JSON unter `source`, woher sie kommt.

  Aktive Sperren, die Kennzahlen der Übersicht, Bouncer, Allowlists, Hub und
  Metriken kommen weiterhin live aus der LAPI. Das ist der aktuelle Zustand, und
  der gehört dorthin, wo er entsteht.

  Von einer Blocklisten-Synchronisierung bleiben nur Kennung und Zeitpunkt —
  genug für den zweiten Balken im Verlauf. Ihre zehntausend Entscheidungen wären
  der Grund, warum die Datei wächst, und ohne jede Aussage. Eine Erkennung kostet
  rund 200 Bytes; `archive_days` räumt auf, Vorgabe ein Jahr.

  Neue Optionen: `archive_enabled` (Vorgabe an), `archive_days` (365, `0` =
  unbegrenzt), `archive_backfill_days` (30) und `archive_interval` (300 s).
  Lässt sich die Datei nicht anlegen oder wird das Archiv abgeschaltet,
  antworten alle Endpunkte wie bisher aus der LAPI — die Oberfläche sieht
  gleich aus, nur reicht der Verlauf dann nicht weiter zurück als CrowdSecs
  eigene Aufbewahrung.

  Der erste Abgleich holt höchstens die tausend jüngsten Alarme; mehr gibt die
  LAPI in einer Antwort nicht heraus. Was CrowdSec bis dahin vergessen hat, ist
  ohnehin verloren — ab dann geht nichts mehr weg, solange das Add-on läuft.

- **Der Reiter *Einstellungen* zeigt den Zustand des Archivs**: Zeilenzahl,
  ältester und jüngster Eintrag, letzter Abgleich, Dateigröße, Aufbewahrung.

- **Längere Zeiträume in der Alarmliste** — 90 Tage und ein Jahr. Ohne Archiv
  liefern sie das, was die LAPI noch hat; mit Archiv reichen sie wirklich so
  weit.

### Changed
- `history_days` darf jetzt bis 3650 statt bis 30. Ohne Archiv bleibt der
  Verlauf trotzdem an CrowdSecs Aufbewahrung gebunden.

## [0.5.6] - 2026-08-22

### Fixed
- **Kartenpunkte ließen sich nicht treffen.** Der sichtbare Punkt ist je nach
  Zahl der Erkennungen drei bis sechs Bildpunkte groß — zu wenig, um ihn mit
  der Maus sicher zu treffen, und auf dem Telefon aussichtslos: dort waren es
  keine drei Bildpunkte. Jeder Punkt hat jetzt eine durchsichtige Trefferfläche
  von zweiundzwanzig Bildpunkten darüber, die Mauszeiger, Kurzinfo und Klick
  annimmt. Sie wird in Bildpunkten gerechnet, nicht in Karteneinheiten, und
  bleibt deshalb auf jedem Bildschirm und in jeder Zoomstufe gleich groß. Wer
  einen Punkt berührt, sieht ihn hell werden — vorher gab es keine Rückmeldung,
  ob man getroffen hat.

- **Die Zoomknöpfe verdeckten die Punkte unter sich.** Ihr Rahmen liegt über
  der Karte und fing Klicks ab, auch zwischen den Knöpfen. Er reicht Klicks
  jetzt durch, nur die Knöpfe selbst nehmen noch welche an.

## [0.5.5] - 2026-08-22

### Fixed
- **Punkte auf der Angriffskarte ließen sich nicht mehr anklicken.** Das
  Verschieben hielt den Zeiger mit `setPointerCapture` fest, und eine
  Zeigererfassung leitet auch das anschließende `click`-Ereignis auf die Karte
  um — beim Punkt darunter kam nichts mehr an. Jetzt hört während des Ziehens
  das Fenster mit statt den Zeiger festzuhalten; die Maus zieht damit weiterhin
  auch außerhalb der Karte weiter. Als Tippen zählt alles unter acht Pixel
  Bewegung, denn ein Finger steht nie ganz still.

- **`server_lat` und `server_lon` fehlten in den Add-on-Optionen.** Sie standen
  nur im Schema, und Home Assistant zeigt im Konfigurationsformular nur, was
  auch unter `options` steht — sichtbar war deshalb allein `server_label`. Beide
  Felder haben jetzt die Vorgabe `0`; `0/0` gilt wie bei den Alarmen als „nicht
  eingetragen“ und lässt den Punkt weg.

## [0.5.4] - 2026-08-22

### Added
- **Die Angriffskarte lässt sich zoomen und verschieben.** Mausrad oder
  Zwei-Finger-Geste vergrößert bis zum sechzehnfachen Maßstab, Ziehen bewegt den
  Ausschnitt, Doppelklick oder der Knopf `⟲` setzt zurück. Bisher lagen Punkte
  in Mitteleuropa so dicht beieinander, dass sich nicht mehr sagen ließ, welcher
  zu welcher Adresse gehört. Vergrößert wird um den Mauszeiger herum, über den
  Kartenrand hinaus lässt sich nicht ziehen, und der gewählte Ausschnitt
  überlebt die automatische Aktualisierung — sonst stünde man alle dreißig
  Sekunden wieder vor der ganzen Welt.

  Die Punkte behalten dabei ihre Größe. Sie stehen für die Zahl der
  Erkennungen, nicht für die Zoomstufe.

- **Der eigene Standort als Punkt auf der Karte.** Neue Optionen `server_lat`,
  `server_lon` und `server_label` zeichnen einen blauen Punkt mit Ring an die
  eigene Position — den Bezugspunkt, auf den all die roten Punkte zielen. Ohne
  ihn ist die Karte eine Sammlung von Herkünften ohne Ziel.

  Die Koordinaten stehen in der Konfiguration und werden nirgends abgefragt: die
  eigene öffentliche Adresse wandert nicht zu einem fremden Geo-Dienst, nur
  damit ein Punkt sitzt. Sind nicht beide Werte gesetzt, bleibt der Punkt weg.

## [0.5.3] - 2026-08-21

### Changed
- **Die Kennzahlen-Kacheln richten sich jetzt nach dem Bildschirm, nicht nach
  einer geratenen Mindestbreite.** Bisher stand dort `minmax(240px, 1fr)`, in
  0.5.2 auf 185 px gesenkt — beides Zahlen, die zufällig bei einer Fensterbreite
  passen und bei der nächsten wieder umbrechen. Stattdessen steht die Spaltenzahl
  jetzt als `--cols` am Element, die Kacheln teilen sich die Breite und werden
  auf einem schmalen Bildschirm kleiner statt umzubrechen. Erst bei 900 px fällt
  die Reihe auf drei Spalten, bei 560 px auf zwei.

  Das gilt für beide Reihen: die fünf Kacheln der Übersicht und die sechs des
  Metriken-Reiters.

- **Inhalte laufen nicht mehr aus ihrer Kachel heraus.** Die Spalten haben
  `minmax(0, 1fr)` statt `1fr` — ohne das wächst ein Rasterfeld mit dem längsten
  Wort darin mit, etwa einem AS-Namen wie „PENTECH BILISIM TEKNOLOJILERI SANAYI
  VE TICARET LIMITED SIRKETi". Lange Beschriftungen in Balkenlisten werden links
  abgeschnitten, die Zahl rechts behält immer ihren Platz.

- **Große Kennzahlen werden gekürzt statt umgebrochen.** `29.422.111` passte in
  keine Kachel und wurde mitten in der Zahl getrennt — das liest sich als zwei
  Zahlen. Ab sechs Stellen steht dort jetzt „29,4 Mio."; der genaue Wert steht im
  Tooltip. Tabellen bleiben unangetastet, dort zählt die Zahl selbst.

### Fixed
- **Zahlen folgten der Browsersprache statt der eingestellten.** Neben deutschen
  Beschriftungen konnte „8,123" stehen. Beide Formatierungen nehmen jetzt die
  Sprache der Oberfläche.
- **„1 Adressen verortet".** Die Fußzeile der Karte stand in einer Form, die nur
  im Plural stimmte. Jetzt Doppelpunktform, damit sie für jede Zahl passt.

## [0.5.2] - 2026-08-21

### Changed
- **Die Karte benutzt jetzt Web Mercator statt Plate carrée.** Plate carrée war
  rechnerisch die einfachere Wahl, drückt aber alles jenseits des 50.
  Breitengrads flach — Skandinavien und Russland sahen verbogen aus. Web
  Mercator ist die Projektion jeder Online-Karte und damit die, die das Auge
  erwartet. Gerechnet wird weiterhin ohne Kartenbibliothek, die Formel steht in
  `tools/make_world_svg.py` und im Frontend in `mapY()`.

  Das Seitenverhältnis geht damit von 2,5 auf 1,47, die Karte wird also
  deutlich höher. Damit sie die Übersicht nicht erschlägt, ist ihre Breite auf
  `60vh × Seitenverhältnis` gedeckelt — begrenzt wird der Rahmen, nicht das SVG,
  sonst entstünden leere Ränder im Kartenfeld.

- **Die Kennzahlen-Kacheln der Übersicht passen wieder in eine Zeile.** Die
  Mindestbreite lag bei 240 px; im Ingress-Rahmen von Home Assistant reichte das
  für vier der fünf Kacheln, die fünfte rutschte in die nächste Zeile. Nur diese
  eine Reihe bekommt jetzt 185 px, alle übrigen Raster bleiben unverändert.

## [0.5.1] - 2026-08-21

### Fixed
- **Falscher Befehl im Kartenhinweis.** Der Hinweis auf der leeren Karte und die
  Dokumentation nannten `cscli collections install crowdsecurity/geoip-enrich`.
  Das quittiert CrowdSec mit „can't find 'crowdsecurity/geoip-enrich' in
  collections" — es ist keine Collection, sondern ein Parser der Stufe
  `s02-enrich`. Richtig ist `cscli parsers install crowdsecurity/geoip-enrich`.

## [0.5.0] - 2026-08-21

### Added
- **Angriffskarte auf der Übersicht.** Ein Punkt je Quelladresse, Größe nach
  Zahl der Erkennungen, Mauszeiger darüber zeigt Adresse, Land, Netz und das
  häufigste Szenario. Ein Klick springt in die Alarmliste, gefiltert auf genau
  diese Adresse — gesperrt wird weiterhin bewusst von dort aus und nicht durch
  einen Klick auf einen drei Pixel großen Kreis.

  Gezeichnet wird aus echten Koordinaten, nicht aus Ländermittelpunkten:
  CrowdSec führt in jedem Alarm `latitude` und `longitude`, gefüllt vom
  GeoIP-Enrichment. Bisher hat CrowdPanel davon nur das Länderkürzel benutzt.

  Fehlt das Enrichment, bleiben die Felder leer. Dann sagt die Karte das auch
  und nennt den Befehl (`cscli parsers install crowdsecurity/geoip-enrich`),
  statt eine leere Welt zu zeigen. Ebenso werden Koordinaten `0/0` verworfen —
  die schreibt CrowdSec, wenn nichts gefunden wurde, und im Golf von Guinea
  sitzt niemand.

  Blocklisten-Synchronisierungen zählen nicht mit; ein einzelner Sync bringt
  Zehntausende Einträge ohne Ortsbezug.

- **Weltkarte als eigene Datei.** `static/world.svg`, erzeugt aus Natural Earth
  1:110m (Public Domain) mit `tools/make_world_svg.py`. 112 KB, Plate carrée —
  damit entspricht ein Längengrad genau einer Einheit im Koordinatensystem und
  die Umrechnung braucht keine Kartenbibliothek. Es wird nichts aus dem Internet
  nachgeladen, die Datei liegt im Image.

  Neue Datei `LICENSE.md` hält die Herkunft fest.

## [0.4.7] - 2026-08-21

### Fixed
- **Die Anleitung zum Freischalten der Metriken war irreführend.** Sie las sich
  so, als müsste man den `prometheus`-Abschnitt in CrowdSecs `config.yaml` erst
  anlegen — und als wäre das irgendwo in den Add-on-Optionen zu finden. Beides
  stimmt nicht: In den Optionen des CrowdSec-Add-ons kommt Prometheus überhaupt
  nicht vor, und der Abschnitt steht in der Datei bereits vollständig drin. Zu
  ändern ist genau eine Zeile, `listen_addr`.

  Der Reiter und die Dokumentation nennen jetzt den vollständigen Weg: Datei
  unter `/config/.storage/crowdsec/config/config.yaml`, Änderung im
  Web-Terminal des CrowdSec-Add-ons mit dem dort vorhandenen `yq`, danach
  Neustart und Kontrolle mit `curl -s localhost:6060/metrics`.

  Dazu zwei Punkte, die vorher offen blieben: Die Datei überlebt Neustarts (das
  Add-on kopiert sie nur beim allerersten Start aus dem Image; überschrieben
  wird laufend allein `acquis.yaml`), und Port 6060 muss nicht veröffentlicht
  werden — CrowdPanel erreicht den Container über das Docker-Netz, genau wie
  die LAPI auf 8080.

## [0.4.6] - 2026-08-21

### Added
- **Neuer Reiter „Metriken“.** CrowdSec zählt intern mit, wie viele Logzeilen
  ankommen, welcher Parser greift, welches Szenario auslöst, wie oft eine
  Whitelist gerettet hat und wer die LAPI wie oft anfragt. Bisher kam man an
  diese Zahlen nur über `docker exec … cscli metrics`. CrowdPanel liest jetzt
  denselben Prometheus-Endpunkt und baut daraus dreizehn Tabellen —
  Datenquellen, Parser, Szenarien, Whitelists, LAPI je Pfad/Maschine/Bouncer,
  AppSec samt Regeltreffern, aktive Sperren, Meldungen, Laufzeiten und
  Zwischenspeicher — dazu sechs Kennzahlen als Übersicht.

  Die Tabelle „LAPI je Bouncer“ beantwortet dabei eine Frage, die vorher
  offen war: Ein Bouncer kann fleißig abholen und trotzdem nie eine Sperre
  bekommen — hier steht, wie viele Antworten tatsächlich Entscheidungen
  enthielten.

  Gerendert wird ausschließlich aus den Spalten, die der Server mitschickt.
  Eine CrowdSec-Version mit anderen Zählern ändert also die Tabellen, nicht
  den Code, der sie zeichnet.

  **Voraussetzung:** CrowdSec liefert die Zähler standardmäßig nur an
  `127.0.0.1` aus. In seiner `config.yaml` unter `prometheus` muss
  `listen_addr: 0.0.0.0` stehen, sonst kommt CrowdPanel als eigener Container
  nicht heran. Solange das fehlt, bleibt der Reiter sichtbar und erklärt genau
  diesen Schritt, statt leer zu sein.

- **Option `prometheus_url`.** Leer heißt: derselbe Rechner wie in `lapi_url`,
  Port 6060. Nur nötig, wenn der Endpunkt woanders liegt.

## [0.4.5] - 2026-08-20

### Changed
- **Die Anleitung nennt jetzt den Container-Hostname statt der Container-IP.**
  Schritt 2 der Einrichtung empfahl bisher, die IP des CrowdSec-Containers
  (`172.30.33.x`) in `lapi_url` einzutragen. Docker vergibt diese IP bei jedem
  Start neu, und ein Neustart von Home Assistant startet alle Add-on-Container
  neu — danach zeigte `lapi_url` ins Leere und CrowdPanel meldete „LAPI nicht
  erreichbar", ohne dass jemand etwas geändert hätte.

  Richtig ist der Hostname aus `docker inspect -f '{{.Config.Hostname}}' $CS`,
  also z. B. `http://424ccef4-crowdsec:8080`. Der bleibt über Neustarts hinweg
  gleich. Die Fehlersuche-Tabelle hat dazu eine eigene Zeile bekommen.

## [0.4.4] - 2026-08-20

### Added
- **Die Bouncer melden sich jetzt auch als Problem.** Je Bouncer gibt es
  zusätzlich ein `binary_sensor.crowdpanel_bouncer_<name>` mit
  `device_class: problem`: `on`, sobald er nicht mehr abholt oder zurückgezogen
  wurde. `binary_sensor.crowdpanel_bouncers` fasst alle zu einer Meldung
  zusammen.

  Der Zeitstempel-Sensor aus 0.4.3 bleibt für die Anzeige („vor 8 Sekunden"), für
  Automatisierungen taugt er schlecht — ein Auslöser müsste das Alter selbst
  ausrechnen. Der Binärsensor braucht nur `to: "on"`, und Home Assistant zeigt
  ihn von sich aus als Problem an.

## [0.4.3] - 2026-08-20

### Added
- **Die Bouncer gibt es jetzt auch als Sensoren in Home Assistant.** Bisher stand
  in der Übersicht, welcher Bouncer wann zuletzt abgeholt hat — sehen konnte man
  es nur, wenn man hinschaut. Neu sind `sensor.crowdpanel_bouncer_<name>` je
  Bouncer (Zustand ist der letzte Abruf, `device_class: timestamp`),
  `sensor.crowdpanel_bouncers` mit der Anzahl der echten Bouncer und
  `sensor.crowdpanel_bouncers_stale` mit denen, die seit über 10 Minuten nichts
  mehr abholen.

  Damit lässt sich das Ausbleiben eines Abrufs automatisieren: Ein Bouncer, der
  nicht mehr abholt, setzt keine Sperre mehr durch, meldet das aber von sich aus
  nirgends. Abgeleitete Kindeinträge bekommen eine eigene Entität, gelten aber nie
  als gefallen. Verschwindet ein Bouncer aus CrowdSec, wird seine Entität beim
  nächsten Durchlauf entfernt.

### Fixed
- **Der Sprachwechsel im Ingress lud Home Assistant ein zweites Mal in den Tab.**
  Die Schaltflächen DE/EN sprangen nach dem Umstellen auf `/` — also auf die
  Startseite von Home Assistant statt zurück ins Add-on, das hinter dem
  Ingress-Pfad liegt. Sichtbar wurde ein komplettes zweites Home Assistant im
  Rahmen; erst Zurück und erneut Öffnen zeigte CrowdPanel in der neuen Sprache.
  Das Weiterleitungsziel behält den Ingress-Pfad jetzt bei.

## [0.4.2] - 2026-08-19

### Fixed
- **Die Sperren-Tabelle zeigte nicht die neuesten Einträge.** Die Deckelung auf
  `page_size` griff, bevor sortiert wurde — und weil eine einzelne
  Blocklisten-Aktualisierung 15.000 Entscheidungen an einem Alarm mitbringt,
  bestand die ganze erste Seite aus genau diesem einen Alarm. Alle Zeilen
  `CAPI`, alle `http:scan`, und die selbst angelegten oder erkannten Sperren
  waren nie zu sehen.

  Jetzt wird nach Alter sortiert und danach gedeckelt: Oben stehen die
  neuesten. Die Spalte **Angelegt** ist dazugekommen, sortierbar wie die
  übrigen; auf schmalen Bildschirmen fällt sie weg.

  Sortieren allein reichte allerdings nicht — die neuesten Einträge *sind* die
  Blockliste. Der neue Filter **Art** trennt deshalb wie im Alarm-Reiter
  zwischen „eigene Sperren" (Herkunft `crowdsec` und `cscli`, Vorgabe), „nur
  Blocklisten" und „alle".
- **„Letztes Lebenszeichen: noch nie" sah bei CrowdPanel nach einem Ausfall
  aus.** Lebenszeichen schicken nur Agenten — der Teil von CrowdSec, der Logs
  auswertet. Ein Maschinen-Zugang, der die API bloß benutzt, hat dort
  dauerhaft nichts stehen. Statt einer Altersangabe steht jetzt „kein Agent" in
  Grau, mit Erklärung im Tooltip, und der eigene Zugang ist als *dieses Panel*
  gekennzeichnet.
- Die Spalte „Läuft ab" sortiert nach der Restlaufzeit statt nach einem Feld,
  das die LAPI leer lässt.

## [0.4.1] - 2026-08-19

### Fixed
- **Abgeleitete Bouncer wurden fälschlich als tot markiert.** CrowdSec legt
  automatisch einen Kindeintrag `<name>@<adresse>` an, wenn derselbe
  API-Schlüssel von einer anderen Adresse benutzt wird — etwa bei einem
  `curl`-Test während der Fehlersuche. Solche Einträge holen selbst nichts ab,
  ihr letzter Abruf liegt also naturgemäß weit zurück, und CrowdPanel färbte
  sie rot wie einen ausgefallenen Bouncer.

  Sie sind jetzt als *abgeleitet* gekennzeichnet und von der Alterswarnung
  ausgenommen. Der Tooltip erklärt, dass sie sich nur zusammen mit dem
  übergeordneten Bouncer löschen lassen — was man nicht tun sollte, weil das
  den Schlüssel des funktionierenden Bouncers entwertet.

## [0.4.0] - 2026-08-19

### Added
- **Bouncer-Übersicht.** Wer holt die Entscheidungen ab, und wann zuletzt — die
  wichtigste Betriebsfrage, denn ein Bouncer, der seit Minuten nichts geholt
  hat, setzt auch nichts mehr durch. Liegt der letzte Abruf über zehn Minuten
  zurück oder ist der Zugang gesperrt, färbt sich die Zeile rot. Maschinen
  stehen unter Einstellungen.

  Das hatte ich zweimal als unmöglich abgetan, weil die LAPI beides nicht
  hergibt. Seit das Konfigurationsverzeichnis ohnehin lesend eingehängt ist,
  liegt die SQLite-Datei von CrowdSec daneben. Sie wird schreibgeschützt
  geöffnet, und es werden ausschließlich Name, Art, Version, Adresse und
  Zeitstempel ausgelesen — die Spalten mit Schlüsseln und Passwörtern rührt
  CrowdPanel nicht an, gegen eine nachgebaute Datenbank überprüft.
- **Verlauf über mehrere Tage** in der Übersicht, Zeitraum über `history_days`.
  Erkennungen und Blocklisten-Updates getrennt, Tageswerte im Tooltip.
- **Sortierbare Spalten** in Sperren, Alarmen und der gruppierten Ansicht.
  Erster Klick aufsteigend, zweiter absteigend.

### Changed
- **Schmale Bildschirme** zeigen nur noch die tragenden Spalten; Bereich,
  Szenario, Herkunft und Netz fallen unter 820 Pixel weg. Aus neun Spalten
  werden fünf, ohne seitliches Scrollen.
- **Ohne eigene Wahl folgt das Thema dem System** statt stur dunkel zu starten.
  Der Umschalter überschreibt das weiterhin dauerhaft.

### Notes
- Benachrichtigungen bleiben bewusst außen vor: Das kann CrowdSec über
  `cscli notifications` und `profiles.yaml` selbst, und zwar dort, wo die
  Entscheidung entsteht — auch dann, wenn CrowdPanel gar nicht läuft.

## [0.3.1] - 2026-08-19

### Added
- **Ländercodes zeigen beim Überfahren den vollen Namen** — in der Übersicht
  unter „Häufigste Länder", in der Sperren-Tabelle und im Alarm-Reiter, auch in
  der gruppierten Ansicht. `PL` wird zu Polen, und zwar in der Sprache der
  Oberfläche.

  Die Namen kommen über `Intl.DisplayNames` aus dem Browser. Sie in die
  Sprachdateien zu schreiben hätte rund 250 Einträge je Sprache bedeutet, die
  gepflegt werden wollen und bei denen die Oberfläche trotzdem nur die zwei
  Sprachen könnte, die dort stehen. Kennt ein Browser die Funktion nicht,
  bleibt es beim Code wie bisher.

## [0.3.0] - 2026-08-19

### Added
- **Reiter „Hub".** Zeigt, was CrowdSec geladen hat — Collections, Parser,
  Postoverflows, Szenarien, AppSec-Konfigurationen und -Regeln, jeweils getrennt
  danach, ob das Element aus dem Hub stammt oder selbst angelegt wurde. Parser
  und Postoverflows nach Stufe aufgeschlüsselt. Gelesen aus dem
  Konfigurationsverzeichnis von CrowdSec, das seit 0.1.3 ohnehin nur lesend
  eingehängt ist; abweichende Pfade über die neue Option `crowdsec_dir`.

  Hub-Elemente liegen dort als symbolische Verweise in ein Verzeichnis
  innerhalb des CrowdSec-Containers. CrowdPanel kommt an das Ziel nicht heran
  und liest den Namen deshalb aus dem Verweis — `crowdsecurity/appsec-crs`
  bleibt so lesbar, obwohl die Datei selbst nicht geöffnet werden kann.

### Notes
- Versionen und `update-available` fehlen bewusst. `cscli` ermittelt sie über
  den Hub-Index, und der liegt ebenfalls im Container — das Supervisor-Protokoll
  sagt es ausdrücklich: `Skipping hub update, index file is not in a volume`.
  Dafür bleibt `cscli hub list` das richtige Werkzeug.
- Die Whitelist-Ansicht findet ihr Verzeichnis jetzt über dieselbe Wurzel;
  `whitelist_dir` wirkt weiterhin, wird aber nur noch gebraucht, wenn die
  Struktur von der üblichen abweicht.

## [0.2.3] - 2026-08-19

### Added
- **Das Panel nennt seine eigene Version.** In der Kopfzeile steht, welcher
  Stand tatsächlich läuft, unter Einstellungen zusätzlich, was der Supervisor
  als neueste Fassung führt. Weicht beides voneinander ab, färbt sich die
  Anzeige.

  Anlass: Heute widersprachen sich drei Quellen — der Add-on-Store, die
  Update-Entität und eine Portainer-Integration, die dieselbe Zahl aus dem
  Container-Digest ableitet. Zwei Stunden gingen dafür drauf, überhaupt
  festzustellen, welcher Code läuft. Die Versionszeile kommt jetzt aus der
  `config.yaml` im Image selbst und geht an jedem Zwischenspeicher vorbei; die
  Store-Zahl daneben holt sich das Panel über `/addons/self/info` direkt beim
  Supervisor.

## [0.2.2] - 2026-08-19

- Inhaltlich identisch mit 0.2.1. Home Assistant hatte 0.2.0 und 0.2.1 nicht
  als Aktualisierung angeboten, obwohl der Klon des Supervisors sie enthielt,
  die Validierung keine Warnung erzeugte und die Images für beide
  Architekturen vorlagen. Mit dem inhaltsgleichen Teststand 0.1.4 kam das
  Update sofort an — der Store arbeitet also. Die Funktionen kehren deshalb
  unter einer frischen Nummer zurück statt unter der bereits vergebenen 0.2.1,
  weil der Supervisor Versionen vergleicht und ein zweites Image unter
  derselben Nummer die Sache nur wieder unklar machen würde.

## [0.2.1] - 2026-08-19

### Security
- **Reitername aus der Adresszeile wurde ungeprüft als Schlüssel benutzt**
  (CodeQL, `js/unvalidated-dynamic-method-call`). `location.hash` landete direkt
  in `loaders[name]()`; ein Fragment wie `#toString` oder `#constructor` hätte
  über die Prototypenkette auf etwas dispatcht, das kein Loader ist. Der Name
  wird jetzt an einer Stelle gegen die feste Liste der Reiter geprüft, `loaders`
  und der Zwischenspeicher sind ohne Prototyp angelegt, und aufgerufen wird nur
  eine eigene Eigenschaft, die auch wirklich eine Funktion ist. Im Browser
  gegengeprüft: `#toString`, `#constructor`, `#__proto__` und `#hasOwnProperty`
  landen auf der Übersicht, `#alerts`, `#settings` und `#decisions` weiterhin
  auf ihrem Reiter.

## [0.2.0] - 2026-08-19

### Added
- **Alarme lassen sich verdichten.** Neben der Einzelansicht gibt es jetzt
  „nach Adresse" und „nach Szenario". Die Gruppierung zeigt Trefferzahl, alle
  dort gesehenen Szenarien beziehungsweise Adressen, Land, Netz und das letzte
  Auftreten. Aus hundert Einzelzeilen wird damit auf einen Blick sichtbar, dass
  achtundvierzig davon von derselben Adresse stammen und drei verschiedene
  Angriffsmuster auslösen — der Unterschied zwischen einem echten Angreifer und
  einem Fehlalarm, der stur dasselbe Szenario meldet.
- **Sperren direkt aus einem Alarm.** Jede Zeile mit einer Quelladresse hat einen
  Knopf, der nur noch nach Dauer und Grund fragt. Kein Abtippen der Adresse in
  den Reiter „Neue Sperre" mehr.
- **Sensoren in Home Assistant.** `sensor.crowdpanel_decisions`,
  `sensor.crowdpanel_decisions_local`, `sensor.crowdpanel_alerts_24h` und
  `binary_sensor.crowdpanel_lapi`. Der zweite ist der aussagekräftige: Die
  Gesamtzahl schwankt mit jeder Blocklisten-Aktualisierung um Tausende, die
  selbst erkannten Sperren sind eine kleine, verwertbare Zahl. Intervall über
  `ha_sensor_interval`, abschaltbar über `ha_sensors`.

### Changed
- Der Alarm-Reiter nennt jetzt wie die Sperren-Tabelle die Gesamtzahl neben den
  angezeigten Zeilen und weist auf eine Kürzung hin.
- Filteränderungen im Alarm-Reiter laden sofort neu, statt auf „Anwenden" zu
  warten.

### Notes
- Lehnt Home Assistant die Sensoren ab, steht das genau einmal im Protokoll —
  danach nicht mehr, damit eine Fehlkonfiguration das Log nicht flutet. Das
  Add-on deklariert dafür `homeassistant_api: true`.

## [0.1.4] - 2026-08-19

- Diagnose-Stand, inhaltlich identisch mit 0.1.3 und zeitlich nach 0.2.1
  veröffentlicht. Dient nur der Eingrenzung, warum Home Assistant 0.2.x nicht
  als Aktualisierung angeboten hat.

## [0.1.3] - 2026-08-19

### Added
- **Whitelists werden angezeigt.** CrowdSec kennt zwei Arten von Ausnahme, die
  sich leicht verwechseln lassen: Allowlists liegen in der Datenbank und
  verhindern die Sperre, Whitelists sind Parser-Dateien und greifen schon beim
  Lesen der Logzeile — die LAPI sieht sie nie. Der Reiter zeigt jetzt beide,
  mit einer Erklärung des Unterschieds. Die YAML-Dateien werden aus
  `/homeassistant/.storage/crowdsec/config/parsers/s02-enrich` gelesen; liegen
  sie woanders, hilft die neue Option `whitelist_dir`.

### Changed
- Neues Mapping `homeassistant_config:ro` — **nur lesend**, ausschließlich für
  diese Anzeige. Symbolische Verweise aus dem Verzeichnis heraus werden
  übersprungen, Dateien über 256 KB nicht angezeigt. Home Assistant stuft das
  Add-on wegen des Mappings sicherheitstechnisch herunter.

- **Blocklisten-Updates zählen nicht mehr als Erkennung.** CrowdSec meldet jede
  Aktualisierung einer abonnierten Blockliste als Alarm — „update : +15000/-0
  IPs", ohne Ereignisse, mit 15.000 Entscheidungen daran. In der Auslöser-Liste
  stand das gleichberechtigt neben echten Angriffen. Die Übersicht zählt sie
  jetzt getrennt in einer eigenen Kachel, und der Alarm-Reiter hat einen Filter
  „nur Erkennungen" (Vorgabe), „nur Blocklisten-Updates" oder „alles"; in der
  Tabelle sind sie zusätzlich als solche gekennzeichnet.
- Der Alarm-Reiter nennt jetzt wie die Sperren-Tabelle die Gesamtzahl neben den
  angezeigten Zeilen.

### Notes
- Ändern lassen sich Whitelists weiterhin nur mit einem Editor, Allowlists nur
  mit `cscli allowlists` — die LAPI bietet für beides keine Schreibschnittstelle.

## [0.1.2] - 2026-08-19

### Fixed
- **„Details" bei den Alarmen schien nichts zu tun.** Die Detailansicht wurde
  unter die Tabelle gehängt und lag bei einer vollen Alarmliste weit außerhalb
  des sichtbaren Bereichs. Sie öffnet sich jetzt als Fenster über der Seite,
  schließbar über die Schaltfläche, Esc oder einen Klick daneben.

### Changed
- Das Detailfenster zeigt zusätzlich die Entscheidungen des Alarms und stellt
  jedem Ereignis die eigentliche Anfrage voran (Methode, Pfad, Ziel-Hostname);
  die vollständige Feldliste steht weiterhin darunter.
- Der Service Worker wird nur noch außerhalb von Ingress registriert. Der
  Ingress-Pfad enthält ein Sitzungsmerkmal und ändert sich, ein darunter
  registrierter Worker läuft beim nächsten Aufruf ins Leere — in der Konsole
  stand dafür eine 404-Meldung.

## [0.1.1] - 2026-08-19

### Fixed
- **Allowlists blieben leer** und meldeten „Maschinen-Zugangsdaten werden
  abgelehnt". Die offizielle Swagger-Datei weist `/v1/allowlists` und
  `/v1/allowlists/check` als offen aus, eine laufende CrowdSec-Instanz antwortet
  darauf aber mit 401. Beide Aufrufe schicken jetzt das Maschinen-Token mit.
- **Filter wirkten teils gar nicht.** Gegen eine echte LAPI geprüft: `GET
  /v1/alerts` beachtet `scope`+`value` und `origin`, ignoriert `ip` und `range`
  aber stillschweigend und liefert dann alles zurück. Umgekehrt beantwortet
  `DELETE /v1/decisions` genau `ip` und `range`, während `scope`+`value` mit
  HTTP 500 quittiert wird. Lesen läuft jetzt über `scope`+`value`, Löschen über
  `ip`/`range` oder die Entscheidungs-Kennung.
- **IP prüfen** fand einen abdeckenden Bereich nicht. Da die LAPI nur exakt
  vergleicht, sucht CrowdPanel Bereiche jetzt selbst — dasselbe Ergebnis wie
  `cscli decisions list --ip`.
- **Allowlist-Auskunft war ohne Aussage.** `/v1/allowlists/check` liefert je nach
  Version ein leeres Objekt; dann werden die Listen direkt durchsucht, sodass die
  Antwort immer ein echtes Ja oder Nein ist und die Liste benennt.

### Changed
- **Deutlich schnellere Oberfläche.** Ein einzelner Alarm kann tausende
  Entscheidungen tragen — eine Community-Blockliste kommt als ein Alarm mit
  15.000 davon. Auf einer Instanz mit 29.000 aktiven Sperren dauerte jeder
  Reiterwechsel über eine Sekunde. Jetzt:
  - Übersicht und Sperren teilen sich dieselbe Abfrage, deren Antwort 15 Sekunden
    vorgehalten wird; jede Änderung verwirft sie sofort.
  - Die Übersicht zählt direkt über die Alarme, statt für jede Entscheidung ein
    Objekt zu bauen.
  - Die Sperren-Tabelle liefert höchstens `page_size` Zeilen und nennt die
    Gesamtzahl daneben, mit Hinweis auf einen engeren Filter.
  - Der Browser zeichnet beim Reiterwechsel sofort die zuletzt geladenen Daten
    und lädt erst danach nach.
  Gemessen: Übersicht 1,15 s → 0,02 s, Alarme 0,37 s → 0,002 s, Antwort der
  Sperren-Tabelle 27 KB statt mehrerer Megabyte.
- **Herkunft ist jetzt eine Auswahlliste** statt eines Textfelds, gefüllt aus den
  Herkünften, die die Instanz tatsächlich meldet.
- Sammel-Entsperren ist auf 200 Einträge begrenzt; darüber weist CrowdPanel auf
  einen engeren Filter hin, statt hunderte Anfragen loszuschicken.
- `page_size` begrenzt die angezeigten Zeilen, nicht mehr die abgefragten Alarme.

### Notes
- Land und Netz lassen sich nicht über einen Sammel-Filter aufheben — die LAPI
  bietet dafür keinen. Über die Zeile in der Tabelle geht es, dort steht die
  Entscheidungs-Kennung.
- Ein Entsperren per IP hebt auch einen abdeckenden Bereich mit auf. Das ist
  CrowdSec-Verhalten, identisch zu `cscli decisions delete --ip`. Die Schaltfläche
  in der Tabelle nutzt die Kennung und trifft deshalb genau einen Eintrag.

## [0.1.0] - 2026-08-19

### Added
- Erste Fassung: Weboberfläche für eine bestehende CrowdSec-Installation.
- **Übersicht** mit aktiven Sperren, Alarmen der letzten 24 Stunden sowie
  Verteilung nach Art, Herkunft, Land und Szenario.
- **Sperren** — Tabelle aller aktiven Entscheidungen mit Wert, Bereich, Art,
  Szenario, Herkunft, Land, Netz und Restlaufzeit. Filter nach Bereich, Art und
  Herkunft werden an die LAPI durchgereicht, die Volltextsuche wirkt auf die
  angezeigten Zeilen. Einzelne Sperren und die gesamte angezeigte Auswahl lassen
  sich aufheben — nie mehr als auf dem Bildschirm steht.
- **Neue Sperre** für die Bereiche `Ip`, `Range`, `Country` und `AS`, Art `ban`
  oder `captcha`, Dauer aus Vorschlägen oder frei im Go-Format, dazu ein Grund.
- **Alarme** mit Detailansicht samt Ereignissen und Quelle.
- **IP prüfen** — aktive Sperren, Alarmverlauf und Allowlist-Treffer zu einer
  Adresse oder einem Bereich.
- **Allowlists** zum Ansehen.
- **Zwei-Faktor-Anmeldung** (TOTP) für den direkten Port: QR-Code wird lokal
  erzeugt, zehn Backup-Codes zur einmaligen Nutzung, Gerätevertrauen für 30 Tage
  über einen signierten Cookie.
- Über HA-Ingress ohne eigene Anmeldung, über Port 17797 mit Benutzer, Passwort
  und optional TOTP; Sperre nach fünf Fehlversuchen für 15 Minuten.
- Oberfläche und Dokumentation vollständig auf Deutsch und Englisch,
  Dark- und Light-Modus, als PWA installierbar.

### Security
- Zustandsändernde Anfragen brauchen ein signiertes CSRF-Merkmal und einen
  Absender derselben Herkunft.
- Jede Eingabe wird geprüft, bevor sie die LAPI erreicht: Adressen und Bereiche
  über `ipaddress`, Länderkürzel und Netznummern über feste Muster, Dauer über das
  Go-Zeitformat.
- Fehler der LAPI werden auf feste Kennungen abgebildet; Antworttexte des Servers
  erscheinen nie in einer HTTP-Antwort.
- Zustandsdaten liegen in `/data`, 2FA-Datei und Signaturschlüssel mit Rechten 600.

### Notes
- CrowdPanel benötigt einen **Maschinen-Zugang** (`cscli machines add`), keinen
  Bouncer-Schlüssel: Bouncer dürfen Entscheidungen nur lesen.
- Sperren werden mit der Herkunft `cscli` angelegt, damit jeder Bouncer sie
  annimmt; CrowdPanel steht im Szenariotext.
