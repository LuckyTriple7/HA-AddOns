# Changelog

## [1.0.4] - 2027-01-01

- **Neue Repos laden gleich alle Läufe:** Ein neu hinzugefügtes Repo bekommt sofort so viele Läufe, wie unter „Läufe je Repo“ eingestellt sind. Bisher waren es bis zum nächsten Neustart höchstens 50.

## [1.0.3] - 2027-01-01

- **Keine Meldungsflut bei neuen Repos:** Wird ein eigenes Repo hinzugefügt, merkt sich GitPulse den Bestand still und meldet erst, was danach passiert. Bisher kam für jeden vorhandenen Workflow-Lauf, Pull Request und jedes Issue eine Meldung über Telegram und E-Mail, im Browser für Pull Requests, Issues und laufende Workflows.
- **Auch nach einer Störung ruhig:** War GitHub beim Start nicht erreichbar, kam der Bestand beim nächsten Abruf ebenfalls als neu an. Im Browser meldet ein misslungener Abruf zudem keine verlorenen Stars mehr.

## [1.0.2] - 2027-01-01

- **Wie lange ein Fehler zählt, ist einstellbar:** Unter Einstellungen → Erweitert legt „Fehler: Tage zurück“ fest, nach wie vielen Tagen ein roter Workflow auf der Übersicht nicht mehr zählt. 0 heißt ohne Grenze wie bisher. Ist der letzte Lauf eines Repos ein älterer Fehler, steht dort „Kein aktueller Fehler“.
- **Läufe je Repo in GitPulse einstellbar:** 1 bis 500, ohne Neustart. Mehr Läufe finden auch ältere Fehler. Der Wert geht vor `workflow_run_limit` aus den Add-on-Einstellungen.
- **Mehr als 100 Läufe** werden vollständig geladen. Bei Werten wie 150 kamen bisher Läufe doppelt, andere fehlten.
- **Einstellungen:** Auf den Reitern „Erweitert“ und „Webhooks“ gibt es nur noch einen Knopf „Speichern“. Der untere schloss das Fenster, ohne diese Felder zu speichern.

## [1.0.1] - 2027-01-01

- **Dauerhaft rote Workflows bestätigen:** Unter „Braucht Aufmerksamkeit“ hat jeder fehlgeschlagene Workflow den Knopf „Bestätigen“. Danach steht er nicht mehr in der Liste und zählt nicht mehr bei „Fehlgeschlagene Workflows“, auch wenn weitere Läufe fehlschlagen. Das gilt je Workflow und Branch und auf allen Geräten.
- **Meldet sich von selbst zurück:** War der Workflow zwischendurch erfolgreich, erscheint der nächste Fehler wieder.
- **Nichts geht verloren:** Am Ende der Liste steht, wie viele Workflows bestätigt sind. Ein Klick zeigt sie, „Wieder melden“ holt sie zurück. In der Repo-Tabelle und unter „CI / Actions“ bleiben sie rot.

## [1.0.0] - 2027-01-01

- **Neue Oberfläche:** hell und aufgeräumt, mit Leiste links am PC und unten am Handy. Am Handy liegen Übersicht, Pull Requests, Issues und CI direkt in der Leiste, alles andere unter „Mehr“. Alle bisherigen Funktionen sind geblieben.
- **Neue Startseite „Übersicht“:** Die Liste „Braucht Aufmerksamkeit“ zeigt aus allen Repos, was als Nächstes zu tun ist, das Dringendste zuerst und mit dem passenden Knopf: fehlgeschlagenen Workflow wiederholen, Pull Request mergen, Kommentar lesen, PR von dev nach main anlegen. Ist nichts offen, steht dort „Nichts zu tun“.
- **Repos auf einen Blick:** Neben der Liste steht jedes Repo mit Zustand, den letzten zehn Läufen und dem Abstand zwischen dev und main. Die bisherigen Kacheln für den Branch-Abgleich entfallen dafür.
- **Fehlgeschlagene Workflows statt Gesamtzahl:** Die Kennzahl zählt nur noch Workflows, die auf main oder dev gerade rot sind.
- **Hell oder dunkel nach Gerät:** Ohne eigene Wahl richtet sich GitPulse nach der Einstellung des Geräts. Eine frühere Wahl bleibt erhalten.
- **Filter am Handy** stehen in einer Zeile zum Wischen und verdecken nicht mehr die halbe Seite.
- **Schrift Inter** wird mit dem Add-on ausgeliefert, es wird nichts von fremden Servern geladen.

## [0.7.6] - 2027-01-01

- **Review-Kommentare lesbar:** Neben „Genehmigt“, „Änderungen angefordert“ und dem Dateinamen stand bisher Programmcode statt eines Symbols.
- **„Meine Aktivität“:** „Beschreibung“ und „Kommentare“ klappen jetzt auch hier auf. Bisher öffnete sich der Eintrag unsichtbar im Reiter Pull Requests oder Issues.
- **Kein oder ungültiger Token:** GitPulse sagt das jetzt auf jedem Reiter. Bisher stand ohne Token dauerhaft der Ladehinweis da.
- **Neues Release:** „Release anlegen“ ist gesperrt, bis die Daten des Repos geladen sind. Nach einem Ladefehler standen sonst noch Tag und Branch des vorherigen Repos im Formular.
- **Gesperrte Knöpfe** sind jetzt als gesperrt erkennbar.
- **Keine Repos eingetragen:** Der Reiter Repos bietet direkt „Repos hinzufügen“ an. Findet ein Filter nichts, steht dort „Keine Treffer für Suche oder Filter“ statt „Keine offenen Pull Requests“.
- **Einheitliche Symbole** in der ganzen Oberfläche und auf der Anmeldeseite.
- **CI-Liste am PC:** Status, Name, Branch, Zeit und Knöpfe stehen in festen Spalten.
- **Ruhigere Oberfläche:** Reiter und Filter springen beim Anklicken nicht mehr. Im Dialog „Workflow starten“ steht „Favorit speichern“ unter der Auswahl.

## [0.7.5] - 2027-01-01

- **Console schont Akku und Daten:** Sie fragt nur noch ab, solange sie zu sehen ist. Bisher lief die Abfrage alle 2 Sekunden weiter, auch nach dem Wechsel auf einen anderen Reiter und im Hintergrund. Beim Zurückkehren sind alle Zeilen sofort da.
- **Console ohne doppelte Zeilen:** Bei langsamer Verbindung konnten Zeilen zweimal erscheinen.
- **Schneller beim direkten Zugriff über den Port:** Die Seite wird komprimiert übertragen, 71 statt 310 KB. Über die Home-Assistant-Seitenleiste ändert sich nichts, dort komprimiert Home Assistant schon selbst.
- **Browser-Speicher wächst nicht mehr:** Jede Console-Abfrage mit neuen Zeilen blieb bisher dauerhaft gespeichert. Alte Einträge werden beim Update entfernt, der Offline-Start funktioniert weiter.
- **Browser-Speicher anderer Apps bleibt unberührt:** Beim Aufräumen löscht GitPulse nur noch eigene Einträge, nicht mehr die von Home Assistant und anderen Add-ons.
- **Englische Oberfläche:** Die Seitenzahl unter der CI-Liste war noch deutsch.

## [0.7.4] - 2027-01-01

- **Fehler sind jetzt als Fehler erkennbar:** Schlägt ein Abruf fehl, steht der Grund da. Vorher hieß es zum Beispiel „Keine Kommentare“, „Keine Jobs gefunden“ oder „Kein Verlauf gefunden“, und ein nicht gespeicherter Favorit meldete „gespeichert“.
- **Verständliche Fehlermeldungen:** Statt `no_token` oder `internal error` steht dort, was los ist und was hilft. Meldungen von GitHub sind als solche gekennzeichnet.
- **Englische Oberfläche ohne deutsche Reste:** Das gilt auch für alle Fehlermeldungen.
- **Token-Anzeige:** Läuft der Token bald ab, steht oben „Token läuft ab“ in Gelb statt „Token OK“ in Rot. Rot gibt es nur noch bei einem ungültigen Token.
- **Cherry-Pick:** Der Knopf heißt jetzt „PR aus Auswahl erstellen“. Nicht übernommene Dateien werden mit Grund aufgelistet.
- **Rückfragen nennen Ziel und Folge**, zum Beispiel beim Deaktivieren eines Workflows, und der Knopf sagt, was passiert.
- **Einheitliche Begriffe:** „Fehlgeschlagen“, „Gemergt“, „Watch-Repos“ und „Security-Alerts“ heißen überall gleich. Zeitangaben lauten „1 Tag“ und „6 Tage“ statt „6 T“.

## [0.7.3] - 2027-01-01

- **Security übersichtlicher:** Schweregrad, Beschreibung und Knöpfe stehen in festen Spalten mit Trennlinien. Dateipfad und Branch stehen unter der Meldung, lange Texte werden umbrochen statt verschoben. Auf dem Handy braucht jede Meldung eine Zeile weniger.
- **Security, „Fix“:** Das Ergebnis erscheint in einer eigenen Zeile unter der Meldung.
- **Branch-Manager:** Status und „Löschen“ stehen rechts untereinander, die Zeilen sind getrennt, lange Commit-Nachrichten werden nicht mehr abgeschnitten.
- **Releases:** Der Repo-Name steht vorn, Version, Link und Alter stehen rechts in Spalten. Der Punkt für neue Releases sitzt hinter dem Namen.
- **Einheitliche Kanten:** Logo, Kacheln, Reiter und Inhalt beginnen auf derselben Linie, Suchfelder reichen bis zum Kartenrand, Auswahlfelder sind so hoch wie die Knöpfe daneben.
- **Handy:** Nach dem Tippen auf eine Kachel rückt der geöffnete Reiter immer ins Bild.

## [0.7.2] - 2027-01-01

- Bessere Lesbarkeit: Alle Texte und Symbole haben jetzt genug Kontrast, im hellen und im dunklen Design. Vor allem im hellen Design waren Grün, HIGH/MEDIUM/LOW und „Löschen“ kaum zu lesen
- Security: Punkt und Text eines Schweregrads haben dieselbe Farbe (HIGH orange, MEDIUM gelb). Bisher waren die beiden vertauscht
- Repo-Karten: Fehlgeschlagene Läufe sind eckig, übersprungene ein leerer Ring. So sind sie auch ohne Farbe zu unterscheiden
- Einstellungen: Nicht eingerichtete Kanäle (Telegram, E-Mail, Browser) sind dezent statt fast unsichtbar
- Handy: Die Statusleiste übernimmt die Farbe des hellen oder dunklen Designs

## [0.7.1] - 2027-01-01

- CI / Actions: Das Ergebnis eines Laufs steht jetzt als Symbol (Haken, Kreuz, Verbotszeichen …) statt nur als farbiger Punkt da, auch bei Jobs und Schritten. Die Repo-Karten nennen den Status des letzten Laufs zusätzlich als Wort
- Bedienung per Tastatur: Kacheln, Tabs (Pfeiltasten, Enter) und Repo-Karten sind erreichbar, Dialoge und das Glocken-Menü schließen mit Escape
- Rückfragen vor dem Schließen, Stoppen oder Löschen erscheinen im GitPulse-Design und in der eingestellten Sprache statt als Browser-Fenster. Fehler stehen als Meldung am unteren Rand
- Fix: Nach einem Live-Update sprang der Tastatur-Fokus an den Seitenanfang, jetzt bleibt er an seiner Stelle
- Screenreader: Felder, Knöpfe, Dialoge und Seitenbereiche haben Namen, Meldungen werden vorgelesen

## [0.7.0] - 2027-01-01

- Handy: In CI / Actions sind Stopp, Wiederholen, Löschen und die Job-Details jetzt in jeder Zeile erreichbar. Bei langen Branch-Namen (z. B. von Dependabot) lagen sie außerhalb des Bildschirms
- Handy: Dialoge lassen sich scrollen, die Knöpfe unten bleiben sichtbar, auch im Querformat. Vorher war „Speichern“ in den Einstellungen teils nicht erreichbar
- Handy: Repo-Karten, Security, Releases, Branch-Manager und Console passen sich der Breite an, statt am Rand abgeschnitten zu werden
- Handy und Tablet: Knöpfe, Auswahllisten und Links haben größere Flächen zum Antippen, auch auf der Login-Seite
- Handy: Sprache umschalten (DE/EN) geht jetzt oben im Einstellungsdialog
- Fix: Der Sprachwechsel über Home Assistant (Ingress) führte auf die HA-Startseite statt zurück zu GitPulse
- Fix: Die Workflow-Liste in CI / Actions klebte ohne Abstand am Rand der Karte

## [0.6.10.1] - 2026-12-29

- Abhängigkeit aktualisiert: pin dependencies

## [0.6.10] - 2026-12-20

- Security: Schlägt der Abruf der Dependabot-Alarme fehl (z. B. HTTP 401, 404, 5xx, Netzwerkfehler), zeigt GitPulse das jetzt an (⚠ an der Kachel, „!“ am Tab, Hinweis mit HTTP-Code im Security-Tab, Warnung im Log), statt stillschweigend 0 Alarme zu melden
- Archivierte Repos gelten bei Dependabot als „nicht aktiviert“ statt als fehlende Token-Berechtigung

## [0.6.9] - 2026-12-20

- Security: Repos mit Scan-Workflow erscheinen auch ohne offene Funde, damit sich der Scan jederzeit starten lässt

## [0.6.8] - 2026-12-20

- Fix: Workflows mit Matrix und `max-parallel` blieben grau, solange ein Job wartete. GitHub meldet den ganzen Lauf dann als „queued“; GitPulse prüft jetzt die Jobs und zeigt ihn als laufend
- Security: Je Repo ein Knopf pro Scan-Workflow (z. B. „Trivy Image-Scan“), der den Scan neu startet. Erkannt über die Code-Scanning-Analysen; CodeQL im Default-Setup lässt sich nicht per Knopf starten

## [0.6.7] - 2026-12-20
- Sicherheit: pip nach dem Bauen entfernt, es brachte eine veraltete setuptools-Kopie mit (CVE-2025-47273)

## [0.6.6] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)
- PR dev → main: Solange der Dialog lädt, heißt der Knopf „Abbrechen“ statt „OK“

## [0.6.5] - 2026-12-20

- Fix: Laufende Workflows blieben grau statt gelb, bis sie fertig waren. Der Webhook „in_progress" setzt den Status jetzt sofort, ein nachhinkender Abruf überschreibt ihn nicht mehr
- Fix: Ein neuer PR erscheint direkt nach der Telegram-Meldung in der Liste, auch wenn GitHub ihn in /pulls noch nicht führt
- Fix: Ein gemergter oder geschlossener PR taucht nicht mehr kurz wieder auf, wenn ein laufender Poll ältere Daten zurückschreibt

## [0.6.4] - 2026-12-04

- Fix: Der Inhalt nutzt wieder die volle Bildschirmbreite. Seit 0.6.0 endete er bei 1600 px, Kopf und Tabs liefen weiter

## [0.6.3] - 2026-12-04

- Fix: Aktionsknöpfe in Add-on-Versionen, Branch-Manager und Dialogen („Add-ons laden", „Branches laden", „Alle auswählen" …) hatten seit 0.6.0 keinen Rahmen und sahen aus wie Text
- Knöpfe, Eingabefelder und Auswahllisten übernehmen jetzt die Schrift der Oberfläche statt der Browser-Standardschrift
- Branch-Manager: „Löschen" je Branch ist ruhig und wird erst beim Überfahren rot; die Warnung bei offenem PR trägt das Badge daneben
- Browser-Benachrichtigungen ohne Emojis und übersetzt (DE/EN), auch der Ausgang beendeter Workflows
- Einstellungs-Reiter im Stil der Haupt-Tabs; häufige Inline-Styles in Klassen zusammengefasst (Suchfeld, Meta-Text, Ladehinweis, Reiter)

## [0.6.2] - 2026-12-04

- **Sicherheitsfix: Die Anmeldung ließ sich mit einer selbstgesetzten Kopfzeile umgehen.** GitPulse erkannte HA-Ingress allein an `X-Ingress-Path` und übersprang dann den Login. Den Header kann jeder mitschicken, der Port 17792 erreicht – damit waren alle Aktionen mit dem GitHub-Token offen (Mergen, Branches löschen, Commits). Als Ingress gilt jetzt nur noch eine Anfrage aus dem Supervisor-Netz `172.30.32.0/23`
- Sicherheit: Mit dem ausgelieferten Passwort `secret` (oder leerem Passwort) ist der Direkt-Login gesperrt, die Login-Seite sagt das. Über Ingress geht es weiter
- Sicherheit: Die Sperre nach 5 Fehlversuchen ließ sich mit wechselnden `X-Forwarded-For`/`CF-Connecting-IP`-Werten umgehen. Gezählt wird jetzt die echte Absender-IP. Name und Passwort werden in konstanter Zeit verglichen
- Fix: Einstellungsdateien (Repo-Liste, Benachrichtigungen, Sessions, Favoriten …) werden atomar geschrieben. Vorher konnte ein Abbruch mitten im Schreiben die Repo-Liste unbemerkt auf die Optionen zurückfallen lassen
- Fix: Abmelden über Ingress landete auf der HA-Seite statt auf dem GitPulse-Login
- Tests für Ingress-Prüfung, Login-Sperre, Standardpasswort und atomares Schreiben (`gitpulse/tests`)

## [0.6.1] - 2026-12-04

- Fix: Rahmen der Label-Chips und der aktive Workflow-Schalter hatten seit 0.6.0 ungültige Farbwerte und wurden ohne Rahmen gezeigt
- Label-Farben (bug, enhancement, documentation …) nutzen jetzt die Palette, Symbole in Kartenköpfen und Dialogtiteln sind gedämpft
- Handy: PR- und Issue-Zeilen brechen sauber um (Aktionen unter dem Text), Rate-Limit und Countdown im Kopf ausgeblendet, Token-Status nur als Punkt
- Schriftgewichte in Listen und Dialogen weiter reduziert
- Restliche fest deutsche Texte („Netzwerkfehler", „PR auf GitHub öffnen") übersetzt
- PWA-Manifest nutzt die neue Hintergrundfarbe

## [0.6.0] - 2026-12-04

- Optik überarbeitet: eigene ruhige Graphit-Palette statt GitHub-Farben, ein Akzent, Farbe nur noch als Signal (fehlgeschlagene CI, Sicherheitswarnungen). Hell- und Dunkelmodus angepasst, auch die Login-Seite
- Alle Emojis in der Oberfläche durch einheitliche Liniensymbole ersetzt, das GitHub-Logo im Kopf durch ein eigenes Puls-Zeichen
- Repo-Übersicht als Kartenraster: offene PRs und Issues als große Zahlen, die letzten 10 CI-Läufe als Signallampen-Reihe, Stars/Forks/Watcher/Lizenz in einer Fußzeile
- Stat-Leiste ruhiger: Zahlen neutral, rot/gelb nur bei Handlungsbedarf, ein pulsierender Punkt nur wenn gerade ein Workflow läuft
- Dauerblinken von Tabs und Kacheln entfernt; neue Issues, Kommentare, PRs und Alerts werden jetzt mit Punkt bzw. Unterstrich markiert
- Abstände auf ein 4-px-Raster, Schriftgrößen auf eine Skala, Schriftgewichte reduziert, keine Großbuchstaben-Überschriften mehr
- Texte ohne Ausrufezeichen; „Keine eigenen Repos konfiguriert" ist jetzt übersetzt (DE/EN)
- Fehlermeldungen in Test-/Autofix-Dialogen werden escaped ausgegeben

## [0.5.10] - 2026-11-20

- Neu: Chip **Alle** im Repo-Wechsler von Pull Requests, Issues und Security zeigt die Einträge aller Repos in einer Liste (mit Repo-Kennzeichnung je Zeile, sortiert nach letzter Änderung). Die Auswahl wird gespeichert
- Neu: Indikator für neue Issues und neue Kommentare. Issues-Tab und Kachel „Offene Issues" blinken **gelb** bei einem neuen Issue, **blau** bei ungelesenen Kommentaren und **abwechselnd gelb/blau** bei beidem. Neue Issues stehen oben mit NEU-Marke, die Repo-Chips zeigen Anzahl, gelben und blauen Punkt. Als gesehen gilt ein Issue, sobald es im Issues-Tab angezeigt wurde und der Tab verlassen wird; der Stand wird pro Browser gespeichert, eigene Issues zählen nicht

## [0.5.9] - 2026-11-19

- Fix: Workflow-Auswahl im Dispatch-Dialog zeigte nur die ersten 30 Workflows eines Repos (GitHub-Standardseitengröße). Jetzt werden bis zu 100 geladen

## [0.5.8] - 2026-10-27

- Build: Basis-Image fest auf Alpine 3.24 (`python:3.15-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [0.5.7.1] - 2026-10-26

- Abhängigkeit aktualisiert: python 3.14-alpine → 3.15-alpine

## [0.5.7] - 2026-10-24

- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [0.5.6] - 2026-10-15

### Fixed
- **Add-on Versionen: klare Fehlermeldung statt „Fehler beim Laden“.** Fehlt
  der gewählte Branch im Repository (z. B. `dev` bei Repos, die nur `main`
  haben), steht das jetzt so da. Andere Fehler zeigen den HTTP-Status; auch
  eine Fehlerseite ohne JSON (vom HA-Ingress) führt nicht mehr ins Leere.

## [0.5.5] - 2026-10-11

### Changed
- **Branch-Sync: ↓ zählt keine Merge-Commits mehr.** Die Merge-Commits der
  dev → main-PRs liegen nur auf main, bringen aber keinen Inhalt mit — bisher
  wuchs die rote Zahl mit jedem PR um eins. Jetzt steht dort nur noch, was dev
  wirklich fehlt (Kachel und dev → main-Dialog).

## [0.5.4] - 2026-10-11

### Fixed
- **dev → main-Dialog: Schaltfläche heißt „OK“ statt „Abbrechen“,** sobald es
  nichts mehr abzubrechen gibt — nach dem Anlegen des PR, bei bereits offenem
  PR und wenn dev nichts Neues enthält.

## [0.5.3] - 2026-09-24

### Security
- **CodeQL #256–#258 (Polynomial regular expression).** Der Repo-Name aus
  Versions-Prüfung und dev → main-Dialog wurde per Regex geprüft; jetzt ohne
  Regex über Zeichenmenge und Längengrenze. Dabei zusätzlich `.` und `..` als
  Owner/Repo abgelehnt — die alte Prüfung ließ `../etc` durch.

## [0.5.2] - 2026-09-24

### Added
- **PR dev → main per Klick.** Die Branch-Sync-Kachel ist klickbar, sobald dev
  vor main liegt. Der Dialog schlägt Titel („dev → main: GitPulse 0.5.2, …") und
  Beschreibung vor: pro geändertem Add-on alle CHANGELOG-Abschnitte seit dem
  main-Stand, darunter die Commit-Liste. Beides ist vor dem Anlegen editierbar.
  Gibt es schon einen offenen PR dev → main, verlinkt der Dialog nur darauf.
- **Versions-Prüfung.** Im Add-on Manager und im dev → main-Dialog werden
  Unstimmigkeiten markiert: Add-on seit main geändert, aber Version nicht erhöht ·
  Version niedriger als auf main · oberster CHANGELOG-Eintrag ≠ `config.yaml` ·
  `APP_VERSION`/`ADDON_VERSION` im Code ≠ `config.yaml`. Ausgewertete Dateien
  werden pro Git-SHA gemerkt; eine erneute Prüfung kostet nur drei API-Abrufe.

## [0.5.1] - 2026-09-24

### Added
- **CI-Status am PR.** Offene PRs (Repo-Liste und „Meine Aktivität") zeigen
  ✓ / ✗ / ⏳ CI für den letzten Commit; der Tooltip nennt fehlgeschlagene Checks
  bzw. „x/y ok". Quelle sind die Check-Runs — fehlt dem Token die Berechtigung
  „Checks: Read", wertet GitPulse stattdessen die Actions-Läufe des Commits aus.
- **Warnung vor Token-Ablauf per Telegram/E-Mail**, 7 Tage und 1 Tag vorher je
  einmal (überlebt Neustarts, ein neues Token setzt sie zurück). Unter
  ⚙ → Benachrichtigungen abschaltbar.
- **Seltener pollen, wenn Webhooks laufen.** Neue Option `webhook_poll_interval`
  (Standard 1800 s): Ist der GitPulse-Webhook in allen eigenen Repos aktiv und
  zuletzt erfolgreich zugestellt (stündlich geprüft), wird nur noch in diesem
  Abstand gepollt. `0` = immer `poll_interval`. Das aktuelle Intervall steht im
  Tooltip des ⚡-Rate-Limit-Badges.

## [0.5.0] - 2026-09-24

### Changed
- **Webhook-Abrufe gebündelt.** Ein Merge feuert `pull_request` plus mehrere
  `workflow_run`-Events; bisher startete jedes einen eigenen Voll-Abruf des Repos
  (inkl. Security-Alerts), bis zu zehn parallel. Jetzt läuft pro Repo höchstens
  ein Abruf; Ereignisse innerhalb von 2 s gehen darin auf, was währenddessen
  eintrifft, löst genau einen weiteren aus.
- **Deutlich weniger Rate-Limit-Verbrauch.** Paginierte Listen (offene PRs/Issues,
  Code- und Secret-Scanning), Dependabot-Alerts und `releases/latest` nutzen jetzt
  ETags — unveränderte Daten kommen als 304 und zählen nicht gegen das Limit.
  Der Token-Check (`/user`) läuft nur noch alle 15 Minuten statt bei jedem Poll.
- **Eigene Repos werden parallel abgerufen** (bis zu 4 gleichzeitig) statt
  nacheinander — ein Poll ist entsprechend schneller fertig.
- **`/api/data` wird gzip-komprimiert**, wenn der Browser es anbietet. Die Antwort
  enthält bis zu 500 Runs pro Repo plus PR-/Issue-Texte und schrumpft dadurch auf
  einen Bruchteil.
- **ETag-Cache räumt sich auf.** Einträge, die ein Tag lang kein Poll mehr
  angefragt hat (geschlossene PRs, entfernte Repos), werden verworfen — vorher
  wuchs der Cache bis zum Neustart unbegrenzt.

### Fixed
- **Parallele Polls.** Hintergrund-Poll und „Jetzt aktualisieren" konnten
  gleichzeitig laufen; der langsamere schrieb veraltete Daten zurück, und neue
  PRs/Issues wurden ggf. doppelt per Telegram/E-Mail gemeldet. Polls laufen jetzt
  nacheinander, ein Anstoß während eines Laufs wird danach nachgeholt.
- **Voll-Poll überschrieb frischere Webhook-Daten.** Jeder Repo-Datensatz trägt
  einen Abrufzeitpunkt; ältere Daten ersetzen neuere nicht mehr.
- „Jetzt aktualisieren" lud nach 2 s vorzeitig den alten Stand nach. Die Anzeige
  aktualisiert sich jetzt per SSE, sobald der Poll wirklich fertig ist.

## [0.4.21] - 2026-09-24

### Fixed
- **Gemergter PR tauchte kurz wieder auf.** Nach dem Merge entfernte der Webhook
  den PR sofort, ein gleichzeitig laufender Poll (oder die noch verzögerte
  GitHub-API/Search-API) schrieb ihn aber mit veralteten Daten zurück, bis der
  nächste Poll ihn endgültig löschte. Gemergte/geschlossene PRs werden jetzt
  3 Minuten lang aus allen Poll-Ergebnissen herausgefiltert; der Merge-Button
  entfernt den PR zudem sofort aus der Liste (auch ohne Webhook).

## [0.4.20] - 2026-09-14

### Fixed
- **Settings-Tableiste lief über.** Mit 6 Tabs (neu: Webhooks) brach „E-Mail"
  mitten im Wort um und „Webhooks" ragte über den Modal-Rand. Padding/Schrift
  verkleinert, Tabs bekommen `white-space:nowrap`, Leiste scrollt bei Bedarf
  horizontal statt zu brechen.

## [0.4.19] - 2026-09-14

### Added
- **Webhooks automatisch einrichten.** Neuer Tab „Webhooks" in den Settings:
  Payload-URL eintragen, dann pro Repo oder für alle eigenen Repos auf einen
  Klick per GitHub-API einrichten (`POST/PATCH /repos/{repo}/hooks`) statt
  jedes Repo einzeln von Hand in den GitHub-Settings anzulegen. Zeigt pro
  Repo den Ist-Zustand (eingerichtet / Events fehlen / deaktiviert / kein
  Hook / kein Zugriff) gegen die tatsächlich vom Webhook-Handler
  verarbeiteten Events geprüft — Secret wird gesetzt, aber (weil GitHub es
  nie zurückgibt) nicht mit verglichen.

## [0.4.18] - 2026-09-14

### Fixed
- **Gelöschte Workflow-Runs tauchten wieder in der Liste auf, zweites Löschen
  scheiterte mit 404.** GitHubs Runs-API listet einen gerade gelöschten Run
  oft noch minutenlang weiter (Eventual Consistency). Der nächste
  Hintergrund-Poll überschrieb den lokal bereinigten Cache komplett und riss
  den Run wieder rein. Löschungen werden jetzt für 15 Minuten gesperrt und aus
  jedem Poll-Ergebnis herausgefiltert; ein 404 beim Löschen gilt nun als
  Erfolg (Run ist ja bereits weg) statt als Fehler.

### Added
- **Console-Tab: Filter nach Log-Level und Text.** Wie in TUIWatch gibt es
  jetzt Schalter für ERROR/WARN/INFO/DEBUG plus ein Textfeld, die Auswahl wird
  im Browser gemerkt.

## [0.4.17] - 2026-09-12

### Fixed
- **Branch-Sync-Kacheln stapelten sich untereinander.** Bei mehreren
  Repo-Gruppen (z.B. „HA-AddOns" + „Dockergames") fehlte dem Container
  `display:flex` — die Chips lagen dadurch senkrecht statt nebeneinander
  in der Statistikleiste.

## [0.4.16] - 2026-08-25

### Fixed
- **Falsche Statistik-Meldungen bei GitHub-Aussetzern.** Konnte `/repos/<repo>`
  nicht geladen werden (Timeout, 5xx, Rate-Limit, Netzfehler), fielen Stars,
  Forks und Watchers intern auf 0. Die Änderungserkennung hielt das für echt und
  schickte erst „Stars: 1 → 0 (-1)", beim nächsten erfolgreichen Poll dann
  „Stars: 0 → 1 (+1)". Ein fehlgeschlagener Meta-Abruf wird jetzt als solcher
  markiert und der Statistik-Vergleich für diesen Durchlauf übersprungen — der
  letzte bekannte Stand bleibt stehen.

## [0.4.15] - 2026-08-20

### Added
- **GitHub-Status im Header.** Ein Badge zeigt den Zustand von GitHub selbst:
  grün „GitHub OK", gelb bei Beeinträchtigung, rot bei Störung oder Ausfall.
  Klick öffnet die Details — laufende Vorfälle samt Kurzbeschreibung und Link,
  geplante Wartungen und der Zustand jeder Komponente (Git Operations, API
  Requests, Actions, Webhooks, Pages …). Damit ist sofort klar, ob ein Fehler
  am Add-on liegt oder an GitHub, statt ihn erst zu suchen.
- Quelle ist die öffentliche Statuspage
  (`https://www.githubstatus.com/api/v2/summary.json`): kein Token nötig, zählt
  nicht aufs Rate-Limit. Ein eigener Poller fragt sie alle 60 s ab — auch ohne
  konfiguriertes Token — und meldet Änderungen sofort an die Oberfläche.
  Störungen und Entwarnungen landen zusätzlich im Console-Log. Ist die
  Statuspage selbst nicht erreichbar, zeigt das Badge „GitHub ?".


## [0.4.14] - 2026-08-20

### Fixed
- Das rote Banner „Verbindung unterbrochen" erschien vor allem in Firefox
  (Webtop, hinter dem Ingress-Proxy) schon bei jedem einzelnen Abbruch der
  SSE-Dauerverbindung — auch wenn der Neuaufbau eine Sekunde später klappte.
  Es meldet sich jetzt erst, wenn drei Verbindungsversuche in Folge scheitern,
  und verschwindet wieder von allein, sobald die Verbindung steht.

### Changed
- SSE-Neuaufbau mit Backoff (1 s, 2 s, 4 s … max. 30 s) statt starr alle 5 s.
  Beim Wiederverbinden werden die verpassten Daten einmal nachgeladen; kehrt
  der Tab in den Vordergrund zurück oder meldet der Browser wieder Netz, wird
  sofort neu verbunden statt auf den Backoff zu warten.
- Solange die Verbindung wirklich weg ist, holt ein Poll im Minutentakt die
  Daten — die Oberfläche steht damit nicht mehr still.
- Server-seitig Ping alle 15 s statt 30 s und ein `retry:`-Hinweis an den
  Browser, damit Proxys die Verbindung nicht als tot einstufen.


## [0.4.13] - 2026-08-20

### Fixed
- Die Repo-Auswahl über der Release-Liste sprang bei jedem Neu-Laden der Daten
  (Poll oder Webhook-Ereignis) zurück auf den ersten Eintrag. Die Karte wird
  komplett neu gebaut, die getroffene Auswahl war danach weg. Sie wird jetzt
  gemerkt und beim Neu-Rendern wiederhergestellt.


## [0.4.12] - 2026-08-20

### Added
- **Releases anlegen** im Reiter „Releases". Custom Integrations (HACS) brauchen
  für jede Version ein GitHub-Release mit Tag — bisher ging das nur direkt auf
  GitHub. Jedes eigene Repo hat jetzt einen `Release`-Knopf (plus Repo-Auswahl
  über der Liste). Der Dialog setzt auf Wunsch die Version in
  `custom_components/<domain>/manifest.json`, schreibt einen CHANGELOG-Eintrag
  und legt beides in **einem** Commit an; das Release entsteht danach direkt auf
  diesem Commit. Tag und Titel ziehen automatisch mit der Version mit
  (`v`-Präfix, falls das letzte Release eines hatte), doppelte Tags werden
  vorher gemeldet. `Auto-Notes` holt die von GitHub generierten Release-Notes.
  Entwurf und Pre-Release sind wählbar; bei Pre-Release wird das Release nicht
  als „latest" markiert.
- Eigene Repos **ohne** Release stehen jetzt ebenfalls in der Liste (Hinweis
  „noch kein Release") — genau dort fehlt das erste ja noch.


## [0.4.11] - 2026-08-17

### Added
- Neuer Benachrichtigungstyp **💬 Neue Kommentare** (Telegram, E-Mail, Browser,
  einzeln abschaltbar). Meldet neue Kommentare an PRs und Issues aller
  konfigurierten Repos — bisher gab es die Meldung nur für eigene PRs/Issues
  über "Meine Aktivität".
- Webhook-Events `issue_comment` und `pull_request_review_comment` werden
  verarbeitet: Kommentare melden sich sofort statt erst beim nächsten Poll.

### Changed
- **Eigene Kommentare lösen nichts mehr aus.** Bei geänderter Kommentarzahl
  lädt GitPulse die Autoren nach; Kommentare mit dem eigenen GitHub-Login
  werden still als gelesen verbucht — kein Bubble, keine Benachrichtigung.
  Fremde ungelesene Kommentare bleiben dabei erhalten. Der Abgleich läuft nur
  für Items mit geänderter Zahl und ist auf 25 Items pro Poll gedeckelt.
- Die Kommentar-Meldung aus "Meine Aktivität" ist in den neuen Typ
  umgezogen (keine doppelten Benachrichtigungen). Der Zustand liegt jetzt in
  `comment_state.json` (Kommentarzahl + Zeitstempel statt nur Zahl);
  `activity_comments.json` wird nicht mehr verwendet.

## [0.4.10] - 2026-08-10

### Security
- Der HTML-Filter aus 0.4.9 konnte durch präparierte Kommentare ausgebremst
  werden (CodeQL `py/polynomial-redos`, #205). `<!--[\s\S]*?-->` setzt an jedem
  `<!--` neu an und scannt jedes Mal bis zum Textende — bei 8000 offenen `<!--`
  waren das 1,3 s statt Millisekunden, Laufzeit quadratisch zur Textlänge.
  Dasselbe galt für `<img …` ohne schließendes `>`. Kommentar- und
  Code-Erkennung laufen jetzt als linearer Scan, der sich merkt, dass es keinen
  weiteren Abschluss mehr gibt; das Tag-Muster endet an `<` statt am Textende.
  Verhalten unverändert (gegen die alte Zerlegung gefuzzt).

## [0.4.9] - 2026-08-10

### Fixed
- Roh-HTML in Kommentaren, PR-/Issue-Beschreibungen und Release-Notes stand als
  Tag-Salat im Klartext. Die Oberfläche rendert diese Texte bewusst escaped
  (kein XSS), GitHub-Signaturen und `<details>`-Boxen bestehen aber aus
  `<p>`/`<a>`/`<img>`-Blöcken. Tags werden jetzt serverseitig entfernt,
  Zeilenumbrüche bleiben erhalten. Fenced- und Inline-Code sind ausgenommen,
  dort ist HTML meist genau der Inhalt, den jemand zeigen will.

## [0.4.8] - 2026-08-10

### Added
- Review-Status als Badge bei "Meine offenen Pull Requests" und "Review
  angefragt": `✓ Approved`, `✗ Changes requested` oder `○ Review ausstehend`.
  Daneben ein Chip mit den noch angefragten Reviewern (`👁 @name`) — ein PR kann
  bereits eine Entscheidung haben und trotzdem auf ein erneutes Review warten.
  Ein Merge-Konflikt wird in der Liste ebenfalls markiert.
- Kommentare an PRs zeigen jetzt ihre Herkunft: Review-Text (mit Approved-/
  Changes-requested-Kennzeichnung) oder Inline-Kommentar an einer Codestelle
  (mit Dateiname).

### Fixed
- Bei eigenen PRs in fremden Repos wurden nur die reinen Issue-Kommentare
  geladen. Review-Texte und Inline-Review-Kommentare fehlten komplett — also
  genau das, womit Maintainer antworten. Das Kommentar-Panel führt jetzt alle
  drei Quellen zusammen und sortiert sie chronologisch.
- Aus demselben Grund löste ein Maintainer-Review keine Benachrichtigung aus:
  die Kommentarzahl aus der Search-API zählt Reviews nicht mit. Sie enthält
  jetzt Review-Texte und Inline-Kommentare, damit "Neuer Kommentar auf deinem
  PR/Issue" auch dabei greift.
- Die Kommentar-Zähler für eigene PRs/Issues lagen nur im Speicher. Nach einem
  Add-on-Neustart galt der Ist-Stand als bekannt, Kommentare aus der Ausfallzeit
  meldeten sich nie. Sie liegen jetzt in `activity_comments.json`.
- Kommentare wurden nach 500 Zeichen mitten im Wort abgeschnitten; jetzt 2000
  Zeichen. Statt der letzten 3 werden die letzten 10 Kommentare gezeigt.

## [0.4.7] - 2026-08-09

### Added
- Ungelesene Kommentare werden optisch markiert: 💬-Badge mit Zähler `+N` in
  Akzentfarbe, blauer Punkt hinter dem Titel, farbige Zeilen-Markierung
  (linker Rand) und hervorgehobener Kommentare-Button. Zusätzlich ein Punkt an
  den Tabs "PRs", "Issues" und "Aktivität".
- Kommentar-Stände werden persistent in `seen_comments.json` gehalten. Öffnen
  des Kommentar-Panels markiert das Item als gelesen. Beim ersten Erfassen
  eines Items wird der Ist-Stand still übernommen — alte Kommentare melden
  sich nicht rückwirkend als "neu".

### Fixed
- Issues zeigten nie eine Kommentar-Anzahl und keinen Kommentare-Button: das
  Backend lieferte für Issues kein `comments`-Feld, die Oberfläche prüfte also
  immer gegen `undefined`. Feld wird jetzt für offene und geschlossene Issues
  mitgeliefert.

## [0.4.6] - 2026-08-09

### Fixed
- Code-Scanning-Alerts kamen doppelt per Telegram/E-Mail an: GitHub sendet für
  einen neuen Alert zwei Webhooks (`created` und `appeared_in_branch`). Beide
  Aktionen teilen jetzt einen Benachrichtigungs-Schlüssel
  (`cs:{repo}#{nr}:open`, 15-Minuten-Fenster) — nur der erste Webhook löst eine
  Nachricht aus. Gleiches gilt für `reopened`/`reopened_by_user`.

## [0.4.5] - 2026-08-04

### Added
- Konflikt-Anzeige bei offenen PRs: `⚠ Konflikt`, wenn der Branch sich
  nicht automatisch mergen lässt (`mergeable_state == "dirty"`).
- Rebase-Button bei Dependabot-PRs mit Konflikt — postet den Kommentar
  `@dependabot rebase`, Dependabot baut den PR auf dem aktuellen
  Basis-Branch neu auf. Spart den Umweg über die GitHub-Weboberfläche.

### Fixed
- `mergeable` und `comments` waren bei PRs immer leer bzw. 0: der
  Listen-Endpoint `/repos/{repo}/pulls` liefert diese Felder nicht, nur
  der Einzel-PR-Endpoint. Jetzt wird pro PR zusätzlich `/pulls/{nr}`
  geholt (ETag-gecacht, kostet im Normalfall kein Rate-Limit).

### Changed
- Add-on-Manager-Tab heißt jetzt "Add-on Versionen" statt "Releases" —
  es gab zwei gleichnamige Tabs, obwohl der eine Releases beobachteter
  Repos zeigt und der andere Add-on-Versionen erhöht.

## [0.4.4] - 2026-07-31
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## [0.4.3] - 2026-07-29

### Added
- Lade-Banner beim Start: solange der erste Poll noch läuft (GUI wäre
  sonst minutenlang leer), zeigt ein Banner oben "Lade Daten von GitHub…".
  Erkennt Bereitschaft am `last_poll`-Feld der API (`0` = noch kein
  abgeschlossener Poll).
- Reopen-Button bei geschlossenen Issues (`/api/issue/reopen`, PATCH
  `state=open`) — Pendant zum bestehenden Close-Button, fehlte bisher.

## [0.4.2] - 2026-07-29

### Fixed
- Geschlossene Issues zeigten bei aktiven Repos oft "Keine geschlossenen
  Issues" trotz vorhandener Einträge: `/issues`-Endpoint liefert PRs und
  Issues gemischt, sortiert nach `updated` — PRs werden weit häufiger
  aktualisiert als Issues, daher waren die abgefragten Top-50 teils
  komplett PRs und wurden nach dem PR-Filter zu einer leeren Liste.
  Jetzt werden bis zu 5 Seiten geholt, bis 50 echte Issues gefunden sind.
- Aufgeklappte PR-/Issue-Beschreibung und Kommentar-Panels klappten bei
  jedem Hintergrund-Update (SSE) automatisch wieder zu: `render()` baut
  PR-/Issue-/Activity-Listen komplett neu, ohne den Aufklapp-Status zu
  berücksichtigen. Beschreibung-Status wird jetzt aus `_actBodyVisible`
  gelesen, Kommentar-Panels nach jedem Render aus dem Cache wiederhergestellt.

## [0.4.1] - 2026-07-09

### Fixed
- Add-on beendete sich bei jedem Update/Neustart mit Exit-Code 137/143 statt
  sauberem Stop: `Dockerfile` hat kein eigenes Init-System, App läuft als PID 1
  im Container — ohne `init: true` ignoriert der Kernel unbehandelte Signale
  wie SIGTERM für PID 1 (Linux-Sonderfall), Supervisor musste hart killen.
  `init: false` → `init: true`; der bereits vorhandene SIGTERM-Handler
  (`app.py`) greift damit jetzt zuverlässig.

## [0.4.0] - 2026-07-07

### Fixed
- **Add-on Manager Revert**: stellte bisher nur config.yaml + CHANGELOG.md wieder her; jetzt kompletter Add-on-Ordner (ein Tree-Replace-Commit) — echtes Rollback statt inkonsistentem Versions-/Code-Stand. Andere Add-on-Ordner bleiben unangetastet.

## [0.3.38] - 2026-07-07

### Added
- **Security Alerts**: Branch-Tag pro Code-Scanning-Alert (main/dev), damit sofort erkennbar ist auf welchem Branch der Fund liegt

## [0.3.37] - 2026-07-07

### Changed
- Tab "Add-on Releases" umbenannt zu "Releases"

### Fixed
- **Security Alerts**: Code-Scanning-Alerts wurden nur für den Default-Branch (main) geliefert; jetzt zusätzlich Abfrage für den konfigurierten Dev-Branch (Merge, dedupliziert per Alert-Nummer)

## [0.3.36] - 2026-07-07

### Fixed
- Abgelaufene Session wurde nicht erkannt: `loadData()` prüfte den HTTP-Status gar nicht, Dashboard blieb bei 401 eingefroren statt zum Login weiterzuleiten

## [0.3.35] - 2026-06-13

### Fixed
- **Add-on Manager**: Button-Reihenfolge korrigiert: +Major · +Minor · +Patch · +Dep

## [0.3.34] - 2026-06-13

### Added
- **Add-on Manager**: Buttons `+Minor` (1.4.6.1 → 1.5.0) und `+Major` (1.4.6.1 → 2.0.0) neben +Patch und +Dep

## [0.3.33] - 2026-06-13

### Security
- **CodeQL #151/#152**: Cherry-pick Datei-Fehler nicht mehr als `str(exception)` an den Browser zurückgegeben — generische Meldung + Exception ins Log

## [0.3.32] - 2026-06-12

### Changed
- **Workflows-Kachel**: Fehlerfarbe (rot) nur noch anhand der letzten 10 Runs je Repo — alte Fehler verfälschen die Kachel nicht mehr

## [0.3.31] - 2026-06-12

### Changed
- **CI-Status Punkte**: `skipped` = blau, `cancelled` = orange, `pending/queued` = grau — waren vorher alle grau

## [0.3.30] - 2026-06-12

### Fixed
- **CI-Tab**: Gelöschte Workflows (`state: deleted`) werden aus der Liste gefiltert — erscheinen nach Löschen nicht mehr in GitPulse

## [0.3.29] - 2026-06-12

### Fixed
- **Branch-Sync Kachel**: Kein Flackern mehr — letzter HTML-Stand wird sofort eingesetzt, DOM nur bei tatsächlicher Änderung aktualisiert

## [0.3.28] - 2026-06-12

### Changed
- **Branch-Sync Kachel**: Bot-Merge-Filter entfernt — Sync-WF hält dev aktuell, echte `↓`-Commits sollen sichtbar bleiben

## [0.3.27] - 2026-06-12

### Fixed
- **Branch-Sync Kachel**: ↑ und ↓ nebeneinander statt untereinander

## [0.3.26] - 2026-06-12

### Fixed
- **Branch-Sync Kachel**: Bot-Merge-Commits (`chore: merge dev→main` von `github-actions[bot]`) werden aus `↓behind` herausgefiltert — Kachel zeigt echte Divergenz; Tooltip zeigt Gesamtzahl und Anzahl gefilterter Commits

## [0.3.25] - 2026-06-12

### Fixed
- **Branch-Sync Kachel**: Ein Chip pro Repo statt summiert — zeigt `↑N ↓N` je Repo mit Repo-Name als Label; breiter (`min-width:90px`); Tooltip zeigt vollen Repo-Namen

## [0.3.24] - 2026-06-12

### Added
- **Branch-Sync Kachel**: Neue Stat-Kachel neben Watch-Releases zeigt `↑N` (dev vor main) und `↓N` (main vor dev) mit Farbkodierung; nur sichtbar wenn Main/Dev-Branch in Einstellungen → Erweitert konfiguriert; 60s-Cache

## [0.3.23] - 2026-06-12

### Fixed
- **Revert**: Zurück zu `app.run(threaded=True)`; SIGTERM nur über `SystemExit(0)` — kein `make_server` mehr, der die UI blockiert hatte

## [0.3.22] - 2026-06-12

### Fixed
- **Kritisch**: `make_server` fehlte `threaded=True` — SSE-Verbindung blockierte alle weiteren Requests, UI war nicht erreichbar

## [0.3.21] - 2026-06-12

### Fixed
- **Graceful Shutdown**: SIGTERM-Handler eingebaut — Add-on beendet sich jetzt sauber statt mit Exit-Code 137 (SIGKILL) abgewürgt zu werden; `make_server` + `serve_forever()` statt `app.run()`

## [0.3.20] - 2026-06-12

### Added
- **Einstellungen → Erweitert**: Main-Branch und Dev-Branch konfigurierbar (statt hardcodiert `main`/`dev`); Autofix-Warnprüfung kann deaktiviert werden — gespeichert in `gitpulse_settings.json`

## [0.3.19] - 2026-06-11

### Fixed
- **Security Autofix**: Warnschwelle auf `ahead_by > 0` gesenkt — bereits 1 Commit auf dev kann die falsche Dateiversion einspielen

## [0.3.18] - 2026-06-11

### Added
- **Security Autofix**: Warnung wenn `dev` mehr als 5 Commits vor `main` liegt — Autofix könnte ältere Dateiversion einspielen; `confirm()`-Dialog erlaubt trotzdem fortzufahren

## [0.3.17] - 2026-06-11

### Fixed
- **Security Autofix**: Branch wird jetzt vor dem Commit-Schritt explizit angelegt (`POST /git/refs`) — GitHub-API setzt existierende Branch voraus und erstellt sie nicht selbst

## [0.3.16] - 2026-06-11

### Fixed
- **Security Autofix**: Ladeanzeige und Fehlermeldungen jetzt vollständig übersetzt (DE/EN) statt hardcodiertem Deutsch; Backend gibt error_code zurück, Frontend übersetzt

## [0.3.15] - 2026-06-11

### Fixed
- **Security Autofix**: 422-Fehler wird jetzt klar erklärt ("Kein Autofix verfügbar für diesen Alert-Typ"); API-Aufruf wieder aktiv — Token braucht Schreibrechte auf "Code scanning alerts" + "Code quality"

## [0.3.14] - 2026-06-11

### Changed
- **Security-Tab**: 🤖 Fix-Button öffnet jetzt direkt die GitHub-Alert-Seite (Copilot Autofix per UI auslösbar) statt API-Aufruf — die API erfordert Copilot Enterprise, die UI funktioniert mit jedem Copilot-Plan; der resultierende Branch erscheint danach automatisch im Branch-Manager

## [0.3.13] - 2026-06-11

### Fixed
- **Webhook**: Security-Events (`code_scanning_alert`, `dependabot_alert`, `secret_scanning_alert`) lösen jetzt sofort einen Repo-Poll aus — die UI aktualisiert sich direkt nach dem Webhook, ohne auf den nächsten geplanten Poll zu warten

## [0.3.12] - 2026-06-11

### Added
- **Security-Tab**: 🤖 Fix-Button bei jedem Code-Scanning-Alert (CodeQL) — generiert via GitHub Copilot Autofix API einen Fix und committet ihn in einen neuen Branch (`codeql/autofix-{n}-{ts}`); Branch erscheint dann im Branch-Manager mit Merge-Status
- Erfordert GitHub Advanced Security oder Copilot; bei fehlendem Zugriff erscheint eine verständliche Fehlermeldung

## [0.3.11] - 2026-06-11

### Fixed
- **Branch-Manager**: SyntaxError durch einfache Anführungszeichen in Bestätigungstexten behoben (`| tojson` im Template)

## [0.3.10] - 2026-06-11

### Added
- **Branch-Manager**: Merge-Status und PR-Info pro Branch
  - ✅ "in main" — Branch ist vollständig in main/dev gemergt → sicher zu löschen
  - ⚠ "PR #N" — Branch hat einen offenen PR → Löschen zeigt explizite Warnung, dass der PR nicht mehr mergebar wird
  - ↑ "N nicht gemergt" — Branch hat Commits die noch nicht in main/dev sind
  - Status wird parallel via GitHub Compare-API abgefragt (schnell auch bei vielen Branches)
  - Bulk-Löschen warnt zusätzlich wenn Branches mit offenen PRs ausgewählt sind

## [0.3.9] - 2026-06-11

### Added
- **Branch-Manager** im Cherry-Pick-Tab: alle Branches eines Repos auflisten, einzeln oder per Mehrfachauswahl löschen; `main`, `master`, `dev`, `develop` sind geschützt (🔒) und können nicht gelöscht werden
- **Cherry-Pick-Tab** in der Navigationsleiste nach "Add-on Releases" verschoben (war zuvor nach "Activity")

## [0.3.8] - 2026-06-11

### Fixed
- **Security-Tab**: `ghLink is not defined` Konsolenfehler behoben — `onclick`-Attribut entfernt, Links öffnen via `href`/`target="_blank"` nativ

## [0.3.7] - 2026-06-11

### Fixed
- **Cherry-Pick**: Merge-Commits (z.B. "chore: merge dev → main") werden jetzt als solche markiert und standardmäßig **nicht** ausgewählt — sie enthalten hunderte Dateien und sind für Cherry-Pick ungeeignet
- **Cherry-Pick**: 120s Timeout im Browser mit verständlicher Meldung statt endlosem "Läuft…"

## [0.3.6] - 2026-06-11

### Added
- **Cherry-Pick-Tab**: neuer Tab zum Übernehmen einzelner Commits von einem Branch in einen anderen — Quell-Branch wählen, Commits auswählen, PR direkt nach dev/main erstellen; ideal für CodeQL-Fix-Branches die auf `main` zielen, aber zuerst nach `dev` sollen

## [0.3.5] - 2026-06-10

### Fixed
- **CI-Tab**: Laufzeit aktiver Workflow-Runs aktualisiert sich jetzt sekündlich live (vorher statischer Wert vom letzten Poll)
- **CI-Tab**: ▾-Pfeil dreht sich beim Aufklappen der Job-Details um 180°

## [0.3.4] - 2026-06-10

### Fixed
- **"▼ Beschreibung"-Button** hatte schwarze Schrift im Dark Mode: `color:var(--muted)` Fallback `#8b949e` ergänzt, damit die Farbe auch im HA-Ingress korrekt aufgelöst wird

## [0.3.3] - 2026-06-10

### Changed
- **Body-Expand**: Markdown wird jetzt gerendert statt als Rohtext angezeigt — `## Überschriften`, `**fett**`, `[Links](url)` klickbar, `- [x]` Checkboxen mit ☑/☐, Inline-Code mit Hintergrund; linker Akzentstreifen für bessere visuelle Abgrenzung

## [0.3.2] - 2026-06-10

### Fixed
- **"▼ Beschreibung"-Button** zeigte "undefined": `T.pr_body_show` / `T.pr_body_hide` fehlten im JS-Übersetzungsobjekt `T`
- **SyntaxError beim Klick auf Beschreibungs-Button**: `JSON.stringify(bkey)` in `onclick="..."` erzeugte doppelte Anführungszeichen im HTML-Attribut → Browser bricht das Attribut vorzeitig ab → `toggleBody(` unvollständig; ersetzt durch `safeJsArg(bkey)` (verwendet `&quot;`)
- **Kommentare-Toggle**: erneuter Klick auf Kommentare-Button schließt die Vorschau jetzt wieder
- **`no_activity`** ins T-Objekt ergänzt (war Jinja2-direkt, jetzt konsistent)

## [0.3.1] - 2026-06-10

### Fixed
- **Kommentare-Button** in Meine Aktivität, PRs und Issues tat nichts: `CSS.escape()` erzeugte Backslash-IDs in HTML-Attributen (`hacs\/default\#8357`), die im JS-String-Kontext als Escape-Sequenzen interpretiert wurden → `getElementById` fand das Element nie; ersetzt durch `mkId()` (nur `[a-zA-Z0-9_-]`)
- **Body-Expand-Button** (▼ Beschreibung) im Aktivitäts-Tab ebenfalls durch denselben ID-Bug betroffen
- **"undefined" als Label-Chip**: `escHtml(null/undefined)` erzeugte `"null"`/`"undefined"` als Text; `labelColor(null)` crashte; beide Funktionen abgesichert, Label-Arrays mit `.filter(Boolean)` gefiltert
- **Fehlende Übersetzung**: `tg_review_request` und `tg_digest` in `en.json` ergänzt (Toggle-Beschriftung in den Einstellungen war leer)

## [0.3.0] - 2026-06-10

### Added
- **Filter-Persistenz**: aktiver Repo-Wechsler und Suchtext je Tab werden in localStorage gespeichert und nach Seiten-Reload wiederhergestellt
- **Review-Requests**: neuer Bereich „Zur Review angefragt" in Meine Aktivität — PRs bei denen du als Reviewer angefragt bist (`review-requested:@me`) mit Benachrichtigung
- **Body-Expand**: PR- und Issue-Beschreibung aufklappbar direkt in der Liste (▼ Beschreibung)
- **Inline-Kommentarvorschau**: Letzte 3 Kommentare eines PR/Issue on-demand ladbar (neuer `/api/comments`-Endpunkt, gecacht im Browser bis Reload)
- **Tages-Digest E-Mail**: tägliche Zusammenfassung aller offenen PRs, Issues und Security-Alerts — konfigurierbar via `digest_hour` (0–23, -1 = deaktiviert); ergänzt Echtzeit-Benachrichtigungen
- **Repo-Insights-Ampel**: neue Zeile in jedem Repo-Card — Lizenz (⚖️), CI aktiv (⚙️) und Security-Alert-Zähler (🔒) auf einen Blick; Security-Zähler ist klickbar

### Changed
- `no_activity`-Text aktualisiert (enthält jetzt Review-Requests)
- Benachrichtigungstypen `review_request` und `digest` in TG/E-Mail/Browser-Einstellungen wählbar

## [0.2.1] - 2026-06-10

### Fixed
- Security: Dependabot-API gibt für public Repos ohne aktiviertes Dependabot 403 (statt 404) zurück — Response-Message wird jetzt ausgewertet, um echten Scope-Fehler von "nicht aktiviert" zu unterscheiden; kein falscher 🔒-Hinweis mehr

## [0.2.0] - 2026-06-10

### Fixed
- JavaScript-Syntaxfehler (überzähliges `)`) in Security-Tab behoben — UI war seit v0.1.99 komplett leer

## [0.1.99] - 2026-06-10

### Fixed
- Security: 403 (fehlender Scope) und 404 (Dependabot nicht aktiviert) werden jetzt unterschieden — 🔒-Hinweis erscheint nur noch bei echtem Scope-Fehler, nicht wenn Dependabot schlicht nicht eingerichtet ist

## [0.1.98] - 2026-06-09

### Fixed
- Meine Aktivität: Schließen-Button nur für eigene Repos (`my_repos`) sichtbar — fremde Repos haben keine API-Schreibrechte

## [0.1.97] - 2026-06-09

### Added
- Meine Aktivität: Kommentar-Benachrichtigungen via Telegram, E-Mail und Browser wenn jemand einen eigenen PR oder Issue kommentiert (kein extra API-Call — nutzt `comments`-Zähler aus Search API)
- Meine Aktivität: Kommentar-Anzahl wird direkt in der Item-Zeile angezeigt (💬)

## [0.1.96] - 2026-06-09

### Fixed
- Meine Aktivität: GitHub Search API 422 — Leerzeichen statt `+` als Query-Separator (requests enkodiert `+` zu `%2B`)
- Meine Aktivität: `undefined` beim ersten Render — `my_activity` in `_gh_cache`-Initialisierung ergänzt

## [0.1.95] - 2026-06-09

### Added
- Neuer Tab "Meine Aktivität": zeigt alle offenen PRs und Issues die der authentifizierte GitHub-User erstellt hat, quer über alle Repos
- Summary-Kachel für eigene Aktivität mit Blink-Effekt bei neuen Einträgen
- Benachrichtigungen (Telegram, E-Mail, Browser) für neue eigene PRs/Issues — separat abschaltbar

## [0.1.94] - 2026-06-09

### Fixed
- `mobile-web-app-capable` Meta-Tag ergänzt (Deprecation-Warnung im Browser behoben)

## [0.1.93] - 2026-06-09

### Added
- Workflows (CI) und Security: Repo-Wechsler-Chips — alle vier Tabs (PRs, Issues, CI, Security) zeigen denselben Selektor und sind synchron

## [0.1.92] - 2026-06-09

### Added
- Releases-Tab: Eigene Repos (`my_repos`) werden jetzt oben als eigener Abschnitt angezeigt, Watch-Repos darunter
- Issues-Tab: Repo-Wechsler-Chips (wie im PR-Tab) — bei mehreren Repos direkt im Issues-Tab umschaltbar

### Fixed
- `_no_release_repos`: Repos ohne Releases werden nach 1 Stunde erneut geprüft statt dauerhaft bis Neustart übersprungen

## [0.1.91.1] - 2026-06-09

chore(deps): Bump requests from 2.33.0 to 2.34.2 in /gitpulse

## [0.1.91] - 2026-06-09

### Fixed
- CI/Actions: Aufgeklappte Job-Details bleiben nach Poll erhalten — expanded Run-IDs werden in einer Map gespeichert und nach dem Re-Render wiederhergestellt

## [0.1.90] - 2026-06-09

### Security
- Image-Check: `elif startswith('ghcr.io/')` via `urlparse(f'https://{image}')` ersetzt (CodeQL: Incomplete URL substring sanitization #134)
- Image-Check: Längen-Check (>300) + bounded Regex `{0,99}` statt `+` verhindert ReDoS (CodeQL: Polynomial ReDoS #134)

## [0.1.89] - 2026-06-09

### Fixed
- CI/Actions: Webhook-Repo-Poll (`_trigger_repo_poll`) ersetzte den Run-Cache mit frischen 500 Runs — jetzt wird auch dort gemergt, nicht ersetzt

## [0.1.88] - 2026-06-09

### Fixed
- CI/Actions: Workflow-Liste wächst nach dem initialen Load nicht mehr auf 500 zurück — beim initialen Start werden bis zu 500 Runs geladen, bei jedem weiteren Poll werden neue Runs vorne eingefügt und bestehende Einträge aktualisiert statt ersetzt

## [0.1.87] - 2026-06-09

### Fixed
- Add-on Manager: PR-Picker schließt nach Auswahl wieder korrekt

## [0.1.86] - 2026-06-09

### Fixed
- Add-on Manager: +Dep rechnet jetzt korrekt von der aktuellen Version (1.0.8.1 → 1.0.8.2 statt 1.0.9.1)
- Add-on Manager: mehrere PR-Titel übernehmen überschreibt nicht mehr — jeder Eintrag wird in einer neuen Zeile angehängt

## [0.1.85] - 2026-06-09

### Fixed
- Add-on Manager: Overlays und Karten nicht mehr transparent — `var(--card)` → `var(--surf)`, `var(--fg)` → `var(--text)`, `var(--hover)` → `var(--surf2)` (alle drei waren undefiniert)

## [0.1.84] - 2026-06-09

### Fixed
- PR-Picker: "Titel übernehmen" Button funktioniert jetzt — PR-Daten werden per Index-Array referenziert statt als String im onclick-Attribut (JSON.stringify erzeugte doppelte Anführungszeichen die das HTML brachen)

## [0.1.83] - 2026-06-09

### Security
- Image-Check: URL-Validierung via `urlparse` + hostname-Check statt `startswith`-Substring (CodeQL: Incomplete URL substring sanitization)

## [0.1.82] - 2026-06-09

### Fixed
- Add-on Manager PR-Picker: Einträge haben jetzt festen Hintergrund (war transparent); separate Buttons "Titel übernehmen" / "Body übernehmen" statt Body-Klick auf die ganze Karte

## [0.1.81] - 2026-06-09

### Security
- Browser-Bestätigung vor: Issue schließen, Workflow-Run abbrechen, Workflow-Run löschen, Workflow deaktivieren

## [0.1.80] - 2026-06-09

### Added
- Add-on Manager: "Aus PR"-Button öffnet Overlay mit letzten geschlossenen PRs; Branch/Titel-Filter zeigt passende PRs für das jeweilige Add-on zuerst; Klick übernimmt PR-Body als Changelog-Eintrag

## [0.1.79] - 2026-06-09

### Fixed
- Add-on Manager: 404 von GHCR zeigt "✗ Image nicht verfügbar" (rot) statt "⏳ Build läuft noch" — 404 bedeutet nur dass das Image fehlt, nicht dass ein Build läuft

## [0.1.78] - 2026-06-09

### Added
- Pull Requests: "Schließen"-Button (✕) zum direkten Schließen eines PRs ohne Merge

## [0.1.77] - 2026-06-09

### Fixed
- Add-on Manager: Image-Check GHCR Token-Exchange nutzt jetzt `owner:token` als Basic-Auth (statt `:token`); behebt 403 auf Manifest-Anfragen

## [0.1.76] - 2026-06-09

### Fixed
- Add-on Manager: Image-Check unterscheidet jetzt 200/404/403 korrekt — 404 = Build läuft, 403 = kein Zugriff (Token-Problem), statt alles als "Build läuft" anzuzeigen

## [0.1.75] - 2026-06-09

### Fixed
- Add-on Manager: Image-Check nutzt GitHub PAT direkt als Bearer-Token gegen GHCR (kein Token-Exchange mehr); behebt 403-Fehler bei öffentlichen Paketen

## [0.1.74] - 2026-06-09

### Added
- Add-on Manager: Image-Check — zeigt direkt ob das Docker-Image für die aktuelle Version in GHCR verfügbar ist (✓ grün) oder der Build noch läuft (⏳)

## [0.1.73.1] - 2026-06-08

Bump python from 3.11-alpine to 3.14-alpine in /gitpulse

## [0.1.72] - 2026-06-09

### Added
- CI-Tab: aufklappbares Workflows-Panel zeigt alle Workflows mit Status-Badge (aktiv/deaktiviert/inaktiv); per Button direkt aktivieren oder deaktivieren ohne GitHub zu öffnen

## [0.1.71] - 2026-06-09

### Added
- Add-on Manager: Verlauf-Button öffnet die letzten 10 Commits eines Add-ons mit Version, Datum und Commit-Message; per "Wiederherstellen" + Bestätigung wird config.yaml + CHANGELOG.md auf den gewählten Stand zurückgesetzt (neuer Commit, kein git-revert)

## [0.1.70] - 2026-06-09

### Changed
- Add-on Manager: nach erfolgreichem Commit wird die Liste automatisch neu geladen (1,5 s Delay)

## [0.1.69] - 2026-06-09

### Fixed
- Add-on Manager: Commit & Push Button funktionslos — JSON.stringify erzeugte ungültige HTML-Attribute; auf safeJsArg() umgestellt

## [0.1.68] - 2026-06-09

### Fixed
- Add-on Manager: Repo-Dropdown zeigt nur noch `my_repos`, nicht mehr `watch_repos`

## [0.1.67] - 2026-06-09

### Fixed
- Add-on Manager: HA-Config-Label für `addon_manager` in translations/de.yaml + en.yaml ergänzt

### Added
- Add-on Manager: Quick-Buttons +Patch (1.5.6→1.5.7) und +Dep (1.5.6→1.5.6.1) neben dem Versionsfeld

## [0.1.66] - 2026-06-08

### Added
- Add-on Manager: Kachel zeigt Anzahl der gefundenen Add-ons nach dem Laden

## [0.1.65] - 2026-06-08

### Added
- Add-on Manager: neuer Tab zum Verwalten von Add-on-Versionen und CHANGELOG-Einträgen
- Config-Option `addon_manager` (default: false) zum Aktivieren des Features
- GitHub Git Trees API für atomare Commits (config.yaml + CHANGELOG.md in einem Commit)
- Bestätigungs-Dialog vor jedem Commit
- DE/EN Übersetzungen

## [0.1.64] - 2026-06-08

### Security
- Open Redirect: `next`-Parameter in `set_lang()` via `urlparse` validiert — nur relative Pfade erlaubt (CodeQL MEDIUM #132)

## [0.1.63] - 2026-06-08

### Security
- Cookie Injection: `cookie_lang` aus Literal statt URL-Parameter in `set_lang()` (CodeQL MEDIUM #48)

## [0.1.62] - 2026-06-08

### Security
- Information Exposure: Exception-Details (`str(e)`) nicht mehr in HTTP-Responses zurückgegeben; stattdessen generische `'internal error'`-Meldung + internes `log.exception()` (CodeQL #6–#11, #13, #124)

## [0.1.61] - 2026-06-08

### Removed
- PWA-Installationsbanner ausgeblendet (Browser-Installationshinweis in der Adressleiste ist ausreichend)

## [0.1.60] - 2026-06-08

### Added
- Browser-Benachrichtigungen: Vierter Tab „Browser" im Settings-Modal mit denselben 10 Kategorien wie Telegram/E-Mail
- Einstellungen werden in `localStorage` gespeichert (gerätelokal, kein Backend nötig)
- Tab und Checkboxen ausgegraut wenn Notification-Berechtigung nicht erteilt

### Fixed
- Stummschaltung konnte nicht aufgehoben werden — Glocken-Dropdown zeigt jetzt „Stummschaltung aufheben"-Button im Snooze-Zustand
- Browser-Benachrichtigungen wurden nur für Releases gefeuert — alle 10 Kategorien werden jetzt per client-seitigem Diff erkannt
- Erster Seitenladevorgang löst keine Benachrichtigungs-Flut mehr aus (`_bn_first`-Flag)

---

## [0.1.59] - 2026-06-08

### Changed
- Browser-Benachrichtigungen: Notification-Banner entfernt, stattdessen Glocken-Button im Header
- Glocken-Icon zeigt Status: 🔔 Aktiv (blau), 🔕 Stummgeschaltet (gelb), ⛔ Deaktiviert (ausgegraut)
- Snooze-Dropdown: 1 Stunde, 4 Stunden, Bis morgen (08:00), Deaktivieren
- Snooze-Zustand wird in localStorage gespeichert (bleibt nach Reload erhalten)
- Browser fragt beim ersten Laden automatisch nach Berechtigung (kein Banner mehr)

---

## [0.1.58] - 2026-06-08

### Added
- HA Add-on-Übersetzungen für alle 6 SMTP-Optionen (de + en): smtp_host, smtp_port, smtp_user, smtp_password, smtp_to, smtp_tls

---

## [0.1.57] - 2026-06-08

### Added
- E-Mail-Benachrichtigungen via SMTP (Python stdlib `smtplib`, keine neue Dependency)
- Neue Add-on-Optionen: `smtp_host`, `smtp_port` (Standard 587), `smtp_user`, `smtp_password`, `smtp_to`, `smtp_tls` (STARTTLS)
- Settings-Modal: Dritter Tab „E-Mail" mit denselben 10 Benachrichtigungs-Typen wie Telegram
- Test-E-Mail-Button im E-Mail-Tab mit sofortigem Feedback
- Tab und Checkboxen ausgegraut wenn SMTP nicht konfiguriert
- `_tg_em()` Hilfsfunktion: sendet Telegram + E-Mail in einem Aufruf, prüft je eigene Einstellungen

---

## [0.1.56] - 2026-06-08

### Changed
- Settings → Telegram-Tab: Checkboxen und Tab-Button werden ausgegraut wenn Bot-Token oder Chat-ID in den Add-on-Einstellungen fehlen; Hinweistext erklärt die fehlende Konfiguration

---

## [0.1.55] - 2026-06-08

### Changed
- Settings-Modal: Zwei Tabs „Repos" und „Telegram" — Fenster bleibt kompakt, keine langen Scroll-Seiten mehr

---

## [0.1.54] - 2026-06-08

### Added
- Settings-Modal: Neue Sektion „Telegram Benachrichtigungen" mit 10 einzeln schaltbaren Typen (Start, neue PRs, PR geschlossen, neue Issues, Workflow gestartet/beendet, Releases, Repo-Statistiken, Stars & Forks, Security Alerts)
- Einstellungen werden in `gitpulse_repos.json` gespeichert (Add-on-Updates-sicher); Bot-Token und Chat-ID bleiben in den Add-on-Optionen
- Alle `_send_telegram`-Aufrufe (Poll + Webhook) prüfen jetzt die jeweilige Einstellung

---

## [0.1.53] - 2026-06-08

### Fixed
- PR- und Issue-Tab: Trefferzähler wird jetzt immer angezeigt wenn Suchfeld aktiv ist (nicht nur wenn Einträge gefiltert wurden)

---

## [0.1.52] - 2026-06-08

### Added
- CI/Actions-Tab: Suchfeld filtert Runs nach Name, Branch, Actor, Commit-Message und Run-Nummer — Treffer-Zähler eingeblendet
- Security-Tab: Suchfeld filtert Dependabot-Alerts nach Paket/Zusammenfassung, Code-Scanning nach Beschreibung/Rule-ID/Pfad/Tool und Secret-Scanning nach Typ — Treffer-Zähler eingeblendet
- Repo-Wechsel setzt CI-Suchfeld zurück

---

## [0.1.51] - 2026-06-08

### Fixed
- "Poll abgeschlossen" und "Webhook-Repo-Poll abgeschlossen" nur noch bei aktivem `verbose_log` — erschienen bisher immer im Log

---

## [0.1.50] - 2026-06-08

### Added
- Webhook `pull_request closed`: PR sofort aus offener Liste entfernen, in geschlossene Liste einfügen + Telegram-Benachrichtigung (⎇ gemerged / ✕ geschlossen)
- Merge-Button: Spinner `⏳` + disabled während GitHub-Request, verhindert Doppelklick
- Issue schließen / Workflow abbrechen / Workflow wiederholen: Button sofort deaktiviert nach Klick, wird bei Fehler wiederhergestellt
- Settings-Modal: Token-Berechtigungs-Hinweis (repo, contents:write, security_events, actions:write)

---

## [0.1.49] - 2026-06-07

### Security / Fixed
- Webhook-Port 17793: WSGI-Wrapper blockiert jetzt alle Pfade außer `POST /webhook` mit 403 — das komplette GitPulse-UI war bisher auch auf Port 17793 erreichbar
- `GET /webhook` gibt nun `{"status":"webhook endpoint ready"}` zurück (zur einfachen Erreichbarkeitsprüfung)

---

## [0.1.48] - 2026-06-07

### Security
- Flask 3.0.3 → 3.1.3 (Dependabot-Alert behoben)

---

## [0.1.47] - 2026-06-07

### Added
- PRs + Issues: Offen/Geschlossen-Toggle über der Sucheingabe
- Geschlossene PRs (max. 50, sortiert nach letzter Aktivität): zeigt ⎇ Gemerged (lila) oder ✕ Geschlossen (rot)
- Geschlossene Issues (max. 50): zeigt Schließzeitpunkt, keine Aktions-Buttons
- Merge/Kommentar/Schließen-Buttons ausgeblendet bei geschlossenen Einträgen
- Locale: `filter_open`, `filter_closed`, `pr_merged`, `pr_closed`, `no_closed_prs`, `no_closed_issues` (DE + EN)

---

## [0.1.46] - 2026-06-07

### Fixed
- Webhook `workflow_run`: UI-Update kommt jetzt sofort wenn die Telegram-Nachricht eintrifft — Run-Status wird direkt im Cache gepatcht + SSE gefeuert, ohne auf den vollständigen GitHub-API-Poll zu warten
- Gleiches gilt für neue Runs (`requested`): werden sofort in die Run-Liste eingefügt

---

## [0.1.45] - 2026-06-07

### Changed
- Tab-Reihenfolge: Security jetzt direkt neben Issues (wie in den Stat-Kacheln)

---

## [0.1.44] - 2026-06-07

### Fixed
- Dependabot-Alerts: HTTP 400 bei `per_page=100&page=1` — Dependabot-API akzeptiert diese Kombination nicht; eigener Paginator mit `per_page=30` ohne expliziten `page`-Parameter, Pagination über Link-Header

---

## [0.1.43] - 2026-06-07

### Improved
- Refresh-Countdown wird sofort abgebrochen wenn ein Webhook-SSE-Update eintrifft — kein unnötiges Warten bei aktiven Webhooks

---

## [0.1.42] - 2026-06-07

### Added
- Security-Tab: Dependabot-Zugriffscheck — zeigt Hinweis wenn Token den Scope `security_events` fehlt (statt stiller leerer Liste)
- Locale: `security_dep_no_access` (DE + EN) mit Link-Hinweis zum Token-Bearbeiten

---

## [0.1.41] - 2026-06-07

### Fixed
- CI-Status-Filter: Übersetzungs-Keys (`ci_status_*`) fehlten im `T`-Objekt des Templates → Labels zeigten „undefined"

---

## [0.1.40] - 2026-06-07

### Added
- CI-Tab: Status-Filter-Zeile unter dem Zeitfilter — Laufend 🟡 / Erfolgreich 🟢 / Fehlerhaft 🔴 / Abgebrochen ⚫ kombinierbar mit Zeitfilter
- Repo-Wechsel setzt beide Filter (Zeit + Status) auf „Alle" zurück

---

## [0.1.39] - 2026-06-07

### Security
- Polynomial-Regex (ReDoS): `<([^>]+)>` → `<(https?://[^>\s]{1,2048})>` mit Längen-Limit pro Link-Header-Segment (CodeQL: py/polynomial-redos #5)
- Clear-text Logging: Token-Scopes/Ablauf nicht mehr als Rohwert geloggt — stattdessen int/bool-Repräsentation (CodeQL: py/clear-text-logging #27, #28, #29)
- XSS / Incomplete escaping: Issue-Kommentar-Button nutzt `safeJsArg()` statt manueller `replace(/'/g)` (CodeQL: js/incomplete-html-attribute-sanitization #75)

---

## [0.1.38] - 2026-06-07

### Added
- CI-Tab: Workflow-Runs-Limit von 50 auf 500 erhöht (Backend paginiert bis zu 5 Seiten × 100 Runs via GitHub API)
- CI-Tab: Frontend-Paginierung — bei mehr als 50 gefilterten Runs werden je 50 pro Seite angezeigt, mit Blättern-Steuerung (‹ / ›) und Seitenanzeige

---

## [0.1.37] - 2026-06-07

### Added
- Security-Tab: Filter-Bar mit Severity-Chips (🔴 Critical / 🟠 High / 🟡 Medium / 🟢 Low) und Typ-Chips (🤖 Dependabot / 🔍 Code Scanning / 🔑 Secrets) — jeweils mit Anzahl, mehrere Filter kombinierbar
- Severity-Badge in der Alertliste farbig hervorgehoben (Farbe je nach Schweregrad)
- Secret-Scanning-Alerts erhalten automatisch Schweregrad „Critical"

---

## [0.1.36] - 2026-06-07

### Fixed
- Security-Alerts: Limit von 50 auf bis zu 1000 erhöht (10 Seiten × 100 pro Seite via Paginierung) — `_gh_get_paginated` unterstützt jetzt eigene `params` (z.B. `state=open`)

---

## [0.1.35] - 2026-06-07

### Security
- XSS-Schwachstelle in PR-Buttons behoben: `JSON.stringify`-basiertes Escaping (`safeJsArg`) statt `escHtml+replace` für onclick-Argumente (CodeQL: Incomplete string escaping #111)
- Exception-Details nicht mehr an Client zurückgegeben: generische `internal_error`-Meldung statt `str(e)` (CodeQL: Information exposure #107)
- Clear-text logging: `secret_type` aus Secret-Scanning-Alert-Log entfernt; Taint-Flow in Repo-Poll-Log durch explizite int-Konvertierung gebrochen (CodeQL: #108, #109, #110)

---

## [0.1.34] - 2026-06-07

### Changed
- CI/Actions: Dispatch-Button umbenannt von „▶ Starten" → „▶ Workflow auswählen" (EN: „Select Workflow") — unterscheidet sich jetzt klar vom Favoriten-Button der einen bekannten Workflow direkt startet

---

## [0.1.33] - 2026-06-07

### Changed
- Version bump für HA Update-Erkennung

---

## [0.1.32] - 2026-06-07

### Added
- Neuer **Security-Tab** + **Security-Tile** in der Stat-Leiste: zeigt alle offenen Dependabot-, Code Scanning- und Secret Scanning-Alerts je Repo
- Tile-Farbe: grün (0 Alerts) / gelb (medium/low) / rot (high/critical oder Secret Scanning)
- Badge am Tab-Button + Blinken wenn neue Alerts hinzukommen
- Backend: `_fetch_security_alerts()` ruft `/dependabot/alerts`, `/code-scanning/alerts` und `/secret-scanning/alerts` ab (ETag-gecacht); 403/404 werden still ignoriert bis PAT-Rechte ergänzt sind
- Rendering: Alerts sortiert nach Typ (🤖 Dependabot / 🔍 Code Scanning / 🔑 Secret Scanning), je mit Schweregrad-Icon, Paket/Regel, Beschreibung, Datei+Zeile, Fix-Version und direktem Alert-Link
- **Voraussetzung PAT**: zusätzliche Berechtigungen „Dependabot alerts (read)", „Secret scanning alerts (read)" und „Security events (read)" im Fine-Grained Token eintragen

---

## [0.1.31] - 2026-06-07

### Added
- Webhook-Event `code_scanning_alert`: Telegram-Benachrichtigung bei CodeQL-Findings mit Schweregrad (🔴 critical / 🟠 high / 🟡 medium / 🟢 low), Tool-Name, Regel-Beschreibung, Datei+Zeile und Alert-Link; nur bei `created`, `appeared_in_branch`, `reopened`
- Webhook-Event `dependabot_alert`: Telegram-Benachrichtigung bei Dependabot-Schwachstellen mit Schweregrad, Paket-Name, Ecosystem, Advisory-Zusammenfassung und verfügbarem Fix-Version; nur bei `created`, `reopened`, `reintroduced`
- Alle drei Security-Alert-Events (`secret_scanning_alert`, `code_scanning_alert`, `dependabot_alert`) schreiben immer ein `log.warning` — sichtbar in der Console unabhängig von `verbose_log`

---

## [0.1.30] - 2026-06-07

### Added
- Webhook-Event `secret_scanning_alert`: GitPulse empfängt GitHub Secret Scanning Alerts und schickt sofort eine Telegram-Nachricht (🚨 gefunden / 🔓 öffentlich geleakt / ✅ behoben / ⚠️ validiert / 🔁 wieder geöffnet)
- Alert-Details: Repo, Alert-Nummer, Secret-Typ (z. B. „GitHub Personal Access Token"), Aktion und direkter Link zum Alert auf GitHub
- Kein `_first_poll_done`-Check — Security-Alerts werden immer sofort gesendet, auch beim Add-on-Start

---

## [0.1.29] - 2026-06-07

### Fixed
- Webhook-Server auf Port 17793 startet nur wenn `webhook_secret` konfiguriert ist — ohne Secret läuft ausschließlich Polling wie gewohnt

---

## [0.1.28] - 2026-06-07

### Fixed
- Webhook: ohne konfiguriertes `webhook_secret` werden eingehende Requests sofort mit `{"status":"disabled"}` beantwortet — kein unauthentifizierter Zugriff möglich; Polling läuft wie gewohnt weiter

---

## [0.1.27] - 2026-06-07

### Added
- **GitHub Webhook-Support**: GitPulse empfängt jetzt Push-Benachrichtigungen von GitHub auf Port 17793 (`POST /webhook`)
- Events: `pull_request`, `issues`, `workflow_run`, `push`, `create`, `delete`, `star`, `fork` — Cache wird sofort aktualisiert, SSE-Push an alle Browser, Telegram-Benachrichtigung innerhalb < 1 Sekunde
- HMAC-SHA256 Signatur-Prüfung (`X-Hub-Signature-256`) — neues Config-Feld `webhook_secret`
- Duplikat-Schutz: Webhook markiert PR/Issue/Run sofort als gesehen → nächster Poll feuert kein zweites Telegram
- Polling bleibt als 5-Minuten-Fallback erhalten (Webhooks können verloren gehen)
- Port 17793 in `config.yaml` eingetragen (nginx → `https://webhook.domain.de` → Port 17793)

---

## [0.1.26] - 2026-06-07

### Changed
- CI/Actions: Commit-Beschreibung füllt jetzt die volle Spaltenbreite (kein `max-width:340px` mehr)
- CI/Actions: Zeitanzeige zeigt Uhrzeit (HH:MM) + Dauer statt nur Relativzeit ("2 hr ago"); bei älteren Runs wird das Datum vorangestellt
- CI/Actions: Quickfilter-Buttons über den Runs — Alle / Letzte Stunde / Letzte 6 Std. / Heute / Gestern; aktiver Filter zeigt Treffer-/Gesamtanzahl

---

## [0.1.25] - 2026-06-07

### Added
- Neues Config-Feld `workflow_run_limit` (Standard 25, Maximum 50): steuert wie viele Workflow-Runs je Repo geladen werden — konfigurierbar in den HA Add-on-Einstellungen

---

## [0.1.24] - 2026-06-07

### Added
- Pull Requests: 💬 Kommentieren-Button je PR-Zeile (nutzt dieselbe Backend-Route wie Issues — GitHub behandelt PRs und Issues identisch)
- Such-/Filterleiste in Pull Requests und Issues: Live-Filter nach Titel, Autor, Nummer und Label; Trefferanzahl ("3 von 7") wird angezeigt; Löschen über Browser-× oder leeren des Feldes

---

## [0.1.23] - 2026-06-07

### Added
- Workflow-Favoriten: Im Dispatch-Modal "⭐ Favorit speichern" Button — speichert Workflow + Branch dauerhaft in `/data/workflow_favorites.json`
- Favoriten erscheinen im CI/Actions-Tab als eigene Karte über den Runs; per ▶-Button direkt auslösen, per 🗑-Button löschen
- Duplikat-Schutz: gleicher Workflow + Branch wird nicht doppelt gespeichert
- Backend: neue Routen `GET/POST /api/workflow/favorites` und `DELETE /api/workflow/favorites/<id>`

---

## [0.1.22] - 2026-06-07

### Added
- Repos-Tab: Stars ⭐, Forks 🍴 und Watchers 👁 je Repo als kompakte Statistik-Zeile im Übersichts-Card
- Telegram: Benachrichtigung wenn sich Stars, Forks oder Watchers eines eigenen Repos ändern (mit Vorher/Nachher und Differenz)

---

## [0.1.21] - 2026-06-07

### Fixed
- Workflow-Run löschen löste danach eine Telegram-Benachrichtigung aus: `_known_run_conclusions` wurde nach dem Löschen geleert, wodurch der Run beim nächsten Poll als "neu" galt; Eintrag bleibt jetzt erhalten

---

## [0.1.20] - 2026-06-07

### Added
- CI/Actions: 🗑 Löschen-Button für abgeschlossene Workflow-Runs — entfernt den Run direkt auf GitHub und aus dem lokalen Cache ohne neuen Poll

---

## [0.1.19] - 2026-06-07

### Changed
- Repos-Tab: Repo-Name ist jetzt als Link sichtbar (accent-Farbe + Extern-Pfeil-Icon) und öffnet GitHub im neuen Tab

---

## [0.1.18] - 2026-06-07

### Added
- Neuer **Repos**-Tab als Startseite: zeigt alle eigenen Repos mit offenen PRs, Issues und letztem CI-Run auf einen Blick; Klick auf eine Zahl öffnet den zugehörigen Detail-Tab
- PR-Kachel öffnet jetzt den Pull-Requests-Tab (statt Repos-Tab)

---

## [0.1.17] - 2026-06-07

### Changed
- "Neu"-Indikator bei Releases: roter Punkt → grüner pulsierender Punkt (passt besser zu "neue gute Neuigkeit")

---

## [0.1.16] - 2026-06-07

### Fixed
- "Als gelesen markieren" hat fälschlicherweise die gesamte Seen-Liste geleert → beim nächsten Poll galten alle Releases wieder als neu und Telegram feuerte erneut; jetzt werden alle aktuell sichtbaren Releases zur Seen-Liste hinzugefügt (nicht gelöscht) — nur echte neue Releases lösen künftig Telegram aus

---

## [0.1.15] - 2026-06-07

### Fixed
- Poll-Intervall wurde intern auf mindestens 60 Sekunden erzwungen (`max(60, ...)`) — der konfigurierte Wert wurde ignoriert; Minimum jetzt 10 Sekunden

---

## [0.1.14] - 2026-06-07

### Changed
- CI/Actions: Workflow-Runs werden jetzt bis zu 25 statt nur 10 geladen

---

## [0.1.13] - 2026-06-07

### Added
- Stat-Kacheln blinken bei neuen Einträgen: PRs (grün), Issues (gelb), Releases (lila) — Blinken stoppt sobald der zugehörige Tab geöffnet wird; Workflows-Kachel blinkt nicht

---

## [0.1.12] - 2026-06-07

### Fixed
- API Rate-Limit Tooltip: Text war hardcodiert auf Deutsch — jetzt lokalisiert (DE/EN)

---

## [0.1.11] - 2026-06-07

### Fixed
- Dispatch Branch-Dropdown: `/api/branches` gab 500 zurück — `_gh_get_paginated` wurde mit ungültigem `params=`-Keyword aufgerufen (per_page ist bereits intern hardcodiert)

---

## [0.1.10] - 2026-06-07

### Fixed
- Token-Badge Mouseover: `token_expires_on` und `token_days` fehlten im JS-Übersetzungsobjekt `T` → "undefined" im Tooltip

---

## [0.1.9] - 2026-06-07

### Changed
- API Rate-Limit-Anzeige im Header: styled Badge wie Token-Badge — grün (>500), gelb (<500), rot (<200); Mouseover zeigt verbleibende Prozent und Reset-Zeit

---

## [0.1.8] - 2026-06-07

### Added
- Telegram: Benachrichtigung wenn ein Workflow **gestartet** wird (▶️) — mit Workflow-Name, Branch, Trigger-Typ, Autor und Commit-SHA
- Telegram: Benachrichtigung wenn ein Workflow **beendet** wird (✅/❌/⏹/⏭/⏱) — mit Abschlussstatus in Klartext

### Fixed
- CI-Tracking: neuer Run wurde bisher nicht von "noch laufendem Run ohne Conclusion" unterschieden (`_known_run_conclusions` nutzt jetzt explizite `in`-Prüfung statt `.get()`)

---

## [0.1.7] - 2026-06-07

### Changed
- Dispatch-Modal: Branch/Tag-Feld ist jetzt ein Dropdown — Branches werden on-demand per `/api/branches` von GitHub geladen, Default-Branch ist vorausgewählt

### Added
- Backend: neue Route `GET /api/branches?repo=owner/repo` liefert alle Branches des Repos

---

## [0.1.6] - 2026-06-07

### Changed
- Token-Badge im Header: Mouseover zeigt Ablaufdatum + verbleibende Tage
- Token-Badge wird rot wenn der Token in weniger als 14 Tagen abläuft (statt nur grün)

---

## [0.1.5] - 2026-06-07

### Added
- HA Add-on Konfigurationsübersetzungen: `translations/de.yaml` und `translations/en.yaml` — alle Config-Optionen haben jetzt Namen und Beschreibungen in der HA UI (wie bei SysWatch)

---

## [0.1.4] - 2026-06-07

### Fixed
- Kritischer JS-Fehler in `renderSummary`: `newRel` war undefiniert → Exception brach `render()` ab, wodurch alle Tabs (PRs, Issues, CI, Releases), Token-Badge und Rate-Limit-Anzeige leer blieben

---

## [0.1.3] - 2026-06-07

### Changed
- "Jetzt abfragen"-Button im Header: Text entfernt, nur noch Icon (Tooltip bleibt via `title`)
- DE/EN-Sprachbuttons werden auf Mobilgeräten (≤600 px) ausgeblendet — Browsersprache wird bereits automatisch erkannt

---

## [0.1.2] - 2026-06-07

### Added
- Stat-Kacheln sind jetzt klickbar — direkter Sprung in den zugehörigen Tab (PRs → Pull Requests, Issues → Issues, Workflows → CI, Releases → Releases)
- Neue Kachel "Workflows": zeigt Gesamtzahl der Runs; grün = alles OK, gelb = läuft, rot = Fehler vorhanden

---

## [0.1.1] - 2026-06-07

### Added
- **Repo-Verwaltung in GitPulse** (⚙-Button im Header): Repos direkt in der UI hinzufügen/entfernen, gespeichert in `/data/gitpulse_repos.json` — überlebt Add-on-Updates dauerhaft; HA-Options.json wird für Repos ignoriert sobald die UI-Config existiert
- **Telegram Startup-Nachricht**: beim ersten Poll nach Add-on-Start wird eine Zusammenfassung (offene PRs + Issues pro Repo) per Telegram geschickt
- Quelle der Repo-Config im Settings-Modal sichtbar (grün = GitPulse-managed, gelb = HA-Options)

### Fixed
- Repos gehen nach Add-on-Updates nicht mehr verloren

---

## [0.1.0] - 2026-06-07

### Added
- **Rate-Limit-Badge** im Header: zeigt verbleibende GitHub API-Aufrufe + Zeit bis Reset; färbt sich gelb/rot bei Engpass
- **PR Review-Status**: ✓ Approved / ✗ Changes requested / ○ Pending direkt in der PR-Zeile; Kommentaranzahl (PR + Review-Kommentare)
- **Telegram-Benachrichtigungen** für neue PRs, neue Issues und CI-Failures (zusätzlich zu Releases)
- **Issues schließen** direkt aus dem Dashboard (✕-Button)
- **Issues kommentieren** direkt aus dem Dashboard (💬-Button + Modal)
- **ETag-Support** in der GitHub API: bedingte Anfragen mit `If-None-Match` — 304-Antworten verbrauchen kein Rate-Limit
- **Automatische Poll-Intervall-Anpassung**: bei <500 verbleibenden Calls wird der Intervall verdoppelt, bei <100 verdreifacht, bei Erschöpfung wird bis zum Reset gewartet

---

## [0.0.14] - 2026-06-07

### Added
- CI/Actions: Workflow-Runs zeigen jetzt Trigger-Typ (Push/PR/Manuell/…), Commit-SHA + Message, Autor-Avatar und Laufzeit
- CI/Actions: Klick auf ▾ klappt Jobs + Steps mit Einzellaufzeiten auf (on-demand, kein Extra-Poll)
- Backend: neue Route `/api/ci/jobs` liefert Jobs + Steps eines Runs

---

## [0.0.13] - 2026-06-07

### Fixed
- Dispatch-Modal: Branch/Tag-Feld wird automatisch mit dem Default-Branch des Repos vorausgefüllt (statt hardcodiertem "main")

---

## [0.0.12] - 2026-06-07

### Changed
- Abmelden-Button im Header: Text entfernt, nur noch Icon (Tooltip bleibt erhalten)

---

## [0.0.11] - 2026-06-07

### Added
- Laufende Workflow-Runs können direkt aus dem CI-Tab abgebrochen werden (■ Stopp-Button bei Status `in_progress`, `queued`, `waiting`)

---

## [0.0.10] - 2026-06-07

### Fixed
- Repos ohne Releases (HTTP 404 auf `/releases/latest`) werden beim ersten Poll erkannt und danach bis zum Add-on-Neustart aus der Abfrage ausgeschlossen — kein Spam mehr im Log

---

## [0.0.9] - 2026-06-07

### Changed
- Stat-Kacheln (Repos, PRs, Issues, Releases) aus dem Pull-Requests-Tab herausgezogen und dauerhaft oberhalb der Tab-Leiste platziert — immer sichtbar, unabhängig vom aktiven Tab

---

## [0.0.8] - 2026-06-07

### Fixed
- Externe Links öffnen korrekt in neuem Fenster in HA PWA: programmatischen window.open()-Aufruf entfernt, stattdessen echtes `<a target="_blank">` — nur echter User-Click löst in PWA neues Fenster aus, kein Popup-Blocker-Problem

---

## [0.0.7] - 2026-06-07

### Added
- Auto-Refresh nach Aktionen (Merge, Dispatch, Re-run): 5s Countdown im Header, dann automatischer Poll
- Countdown-Badge blinkt im Header während des Wartens

---

## [0.0.6] - 2026-06-07

### Changed
- Kein Login erforderlich hinter HA Ingress — HA übernimmt die Authentifizierung
- Direkter Port-Zugang (17792) erfordert weiterhin Login

---

## [0.0.5] - 2026-06-07

### Fixed
- Externe Links öffnen hinter HA Ingress korrekt in neuem Fenster: Link wird im Parent-Frame (HA-Frontend) erzeugt und geklickt, umgeht Iframe-Sandbox zuverlässig

---

## [0.0.4] - 2026-06-07

### Fixed
- Externe GitHub-Links (PRs, Issues, CI-Runs, Releases) öffnen hinter HA Ingress korrekt in einem neuen Browserfenster via `window.open()` statt `target="_blank"` (Iframe-Limitierung)

---

## [0.0.3] - 2026-06-07

### Added
- HA Ingress Support: Add-on erscheint als Panel im HA-Seitenmenü (`mdi:github`, Titel "GitPulse")
- `_IngressMiddleware`: liest `X-Ingress-Path` Header und setzt WSGI `SCRIPT_NAME` korrekt
- manifest.json und sw.js werden jetzt dynamisch via Flask gerendert (Ingress-Prefix in `start_url`, `scope` und Service-Worker-Cache-Pfaden)
- Alle Frontend-URLs (fetch, EventSource, Links) nutzen den Ingress-Base-Pfad

---

## [0.0.2] - 2026-06-07

### Added
- PR mergen direkt aus dem Dashboard (Merge / Squash / Rebase Auswahl)
- Workflow manuell starten (Dispatch) mit Branch-Auswahl
- Fehlgeschlagene Workflow-Runs neu starten (Re-run)
- config.yaml: my_repos Beispiel-Eintrag entfernt (muss vom User befüllt werden)

### Changed
- PAT benötigt jetzt zusätzlich `write` auf Pull Requests und Actions

---

## [0.0.1] - 2026-06-07

### Added
- Initiales Release von GitPulse
- Dashboard mit 5 Tabs: Pull Requests, Issues, CI/Actions, Releases, Console
- GitHub Fine-Grained PAT Authentifizierung mit Token-Status und Ablauf-Warnung
- Eigene Repos: PRs, Issues, CI-Workflow-Runs
- Watch-Repos: Release-Tracking inkl. HA Beta/RC-Releases
- Bruteforce-Schutz (5 Fehlversuche → 15 Min Sperre)
- Browser-Benachrichtigungen für neue Releases (Web Notifications API)
- PWA-Support inkl. Cloudflare Tunnel Kompatibilität
- Offline-Banner bei Verbindungsabbruch
- Dark/Light Mode
- DE/EN Sprachunterstützung
- Telegram-Benachrichtigungen für neue Releases
- SSE (Server-Sent Events) für Live-Updates
- In-App Console mit HA-Log-Integration
- Automatisches Polling konfigurierbar (Standard: 300s)
