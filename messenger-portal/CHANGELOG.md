# Changelog – MessengerPortal

## [2.1.1] - 2027-01-02
- Der schwebende Knopf „Portal“ über den Messengern ist weg, er verdeckte vor allem auf dem Handy zu viel. In WhatsApp, Telegram und Signal (jeweils ab 2.0.0) ist **Portal** jetzt der erste Punkt der Leiste, am PC links, auf dem Handy unten. Er erscheint nur, wenn der Messenger über das Portal geöffnet ist. Im offenen Chat auf dem Handy führt der Pfeil zur Chatliste, dort steht **Portal**
- In Open Grind steht **Portal** ganz oben in der Leiste, die sich am Rand aufklappen lässt
- Einen kleinen Knopf unten links gibt es nur noch, wo die Leiste fehlt, zum Beispiel bei der Anmeldung oder beim QR-Code

## [2.1.0] - 2027-01-01
- „Senden an …“ und „Teilen“ vom Handy: **Open Grind** (ab Add-on 1.2.0) steht jetzt auch zur Wahl. Fotos und Videos landen dort im Foto-Ordner und lassen sich in Open Grind auswählen

## [2.0.3] - 2027-01-01
- Bei Open Grind (ab Add-on 1.3.0) steht statt „Online“, ob du bei Grindr gerade als online angezeigt wirst und bis wann ungefähr. Läuft das Add-on nicht, steht dort wie bisher „Offline“

## [2.0.2] - 2027-01-01
- Open Grind (ab Add-on 1.1.0) zeigt die echte Zahl der ungelesenen Nachrichten, auf Wunsch auch neue Taps. Liefert Open Grind keine Zahl, steht dort „–“ statt einer 0

## [2.0.1] - 2027-01-01
- Neuer Eintrag möglich: **Open Grind** mit eigenem Symbol und eigener Farbe (`icon: opengrind`, `port: 17779`). Unter „Senden an …“ und in der Status-Ablage erscheint es nicht, weil es keine Nachrichten von außen annimmt

## [2.0.0] - 2027-01-01
- Ganz neue Oberfläche, hell und dunkel, im gleichen Aufbau wie WhatsApp, Telegram und Signal. Betrifft alle Seiten: Start, Anmeldung, „Senden an …“, Status-Ablage, „Nicht erreichbar“ und den Knopf zurück zum Portal
- Start: Jeder Messenger ist eine breite Bahn in seiner Farbe statt einer Kachel. Kräftige Farbe heißt, dort wartet etwas Neues, blasse Farbe heißt, nichts Neues. Groß daneben stehen die Zahl der ungelesenen Nachrichten, der letzte Absender und die Uhrzeit. Ein Klick auf die Bahn öffnet den Messenger. Ist er aus, steht dort, was zu tun ist
- Neu auf der Startseite: Text eintippen oder Dateien wählen und mit **Chat wählen** direkt weiter zu „Senden an …“. Daneben stehen die nächsten Einträge der Status-Ablage
- Feste Leiste mit **Start**, **Senden**, **Ablage** und **Mehr**: am PC links, auf dem Handy unten. Benachrichtigungen, Status-Spiegel, Design, Sprache, Konsole und Abmelden stehen unter **Mehr**
- „Senden an …“: Am PC stehen Inhalt und Chatliste nebeneinander. Kopfzeile und Sendeknopf tragen die Farbe des gewählten Messengers
- Status-Ablage: Löschen und „Plan aufheben“ liegen im Menü mit den drei Punkten statt neben „Jetzt posten“, Löschen fragt in einem eigenen Fenster nach
- „Nicht erreichbar“: neuer Knopf **Neu laden**
- Bedienung per Tastatur: Bahnen, Menüs, Fenster und der Knopf zurück zum Portal sind mit Tab und Enter erreichbar, Escape schließt Menüs und Fenster
- Schrift Figtree liegt dem Add-on bei (SIL Open Font License), es wird nichts aus dem Internet geladen

## [1.5.23] - 2027-01-01
- Neues Symbol im gemeinsamen Stil von WhatsApp, Telegram, Signal und MessengerPortal, ohne weißen Kasten im dunklen Design. Auch das App-Symbol auf dem Handy ist neu, der Name steht nicht mehr im Bild

## [1.5.22.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [1.5.22] - 2026-12-20
- Sicherheit: pip nach dem Bauen entfernt, es brachte eine veraltete setuptools-Kopie mit (CVE-2025-47273)

## [1.5.21] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [1.5.20.2] - 2026-12-14
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.5.20.1] - 2026-12-08
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.5.20] - 2026-11-28
- Geändert: Die Glocke auf der WhatsApp-Kachel steht still, solange nur eine Online-Glocke an ist. Geht der Kontakt online, blitzt sie 3 Sekunden auf und wackelt danach, bis die Kachel angeklickt wird (höchstens 10 Minuten). Sie bleibt dabei sichtbar, auch wenn sich die Online-Glocke im Chat schon abgeschaltet hat

## [1.5.19] - 2026-11-28
- Neu: Schwingende Glocke oben rechts auf der WhatsApp-Kachel, solange für mindestens einen Kontakt die Online-Glocke an ist; beim Drüberfahren stehen die Namen. Namen ab WhatsApp 1.8.74, bei älteren Versionen nur die Nummern

## [1.5.18] - 2026-11-28
- Geändert: Alle Kacheln sind gleich hoch (Platz für die Online-Zeile ist immer reserviert), und der Knopf „Öffnen“ sitzt bei allen auf einer Linie unten

## [1.5.17] - 2026-11-28
- Neu: Meldungen „<Name> war um HH:MM online“ der WhatsApp-Glocke (ab WhatsApp 1.8.73) erscheinen auf der Kachel und als Browser-Meldung

## [1.5.16] - 2026-11-28
- Neu: Meldungen der WhatsApp-Online-Glocke erscheinen im Portal: grüne Zeile „<Name> ist online · Uhrzeit“ auf der WhatsApp-Kachel (10 Minuten lang) und eine Browser-Meldung, wenn Benachrichtigungen im Portal an sind. Voraussetzung ist WhatsApp ab 1.8.72

## [1.5.15] - 2026-11-28
- Behoben: Build schlug fehl bzw. wäre fehlgeschlagen, weil Alpine nginx auf 1.30.8-r0 angehoben hat und die fest eingetragene Fassung nicht mehr ausliefert

## [1.5.14] - 2026-11-28
- Neu: Die Zahl auf der Kachel ist der echte Ungelesen-Stand des Messengers und sinkt auch, wenn am Handy oder direkt im Messenger gelesen wird. Voraussetzung sind WhatsApp ab 1.8.71, Telegram ab 1.8.17 und Signal ab 1.8.10; ältere Versionen zählen wie bisher ab dem letzten Klick auf die Kachel

## [1.5.13] - 2026-11-24
- Neu: Statt des roten Punkts zeigt jede Kachel die Zahl ungelesener Nachrichten (ab 99 als „99+“). Gezählt wird geräteübergreifend ab der zuletzt gesehenen Nachricht. Voraussetzung sind WhatsApp ab 1.8.69, Telegram ab 1.8.14 und Signal ab 1.8.8, ältere Versionen zeigen weiter den Punkt

## [1.5.12] - 2026-11-24
- Behoben: Der rote Punkt für neue Nachrichten blieb bei Signal auf anderen Geräten stehen, obwohl die Nachricht gelesen war. Signal liefert die Uhrzeit vom Handy des Absenders, das Portal verglich sie mit seiner eigenen Uhr. Gespeichert wird jetzt, welche Nachricht zuletzt gesehen wurde, und das Portal entscheidet für alle Geräte gleich
- Behoben: Nach dem Lesen im Messenger leuchtete der Punkt beim Zurückwechseln ins Portal wieder auf. Beim Verlassen eines Messengers (Portal-Knopf, Alt+Shift+H, Tab-Wechsel, Browser-Zurück) zählt jetzt alles bis dahin Eingegangene als gelesen

## [1.5.11] - 2026-11-23
- Behoben: Der schwebende „Portal"-Knopf in den Messengern war auf kleinen Bildschirmen nicht zu sehen. Bis 600 px Breite wurde er bisher ganz ausgeblendet; jetzt erscheint dort ein kleiner runder Knopf nur mit Pfeil, ohne gespeicherte Position mittig am rechten Rand statt über dem Senden-Knopf
- Behoben: Eine auf einem großen Bildschirm gespeicherte Knopf-Position konnte in kleineren Fenstern außerhalb des sichtbaren Bereichs liegen. Die Position wird jetzt beim Laden, bei jeder Größenänderung und beim Ziehen ins Fenster geholt

## [1.5.10.1] - 2026-11-23
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.5.10] - 2026-11-10
- Sicherheit: Sprachdateien werden über feste Pfade je Sprache geladen, der Pfad stammt nie aus dem Cookie (CodeQL `py/path-injection`, Alert #270)
- Geändert: Beschreibung der installierbaren Web-App (`manifest.json`) auf Englisch und ohne feste Sprachangabe, da das Portal jetzt drei Sprachen hat

## [1.5.9] - 2026-11-10
- Neu: Spanisch als dritte Sprache (#510). Add-on-Optionen (`translations/es.yaml`), Oberfläche (`locales/es.json`) mit ES-Knopf auf Startseite und Login; spanische Browser starten auf Spanisch; Uhrzeiten und Datumsangaben im spanischen Format

## [1.5.8] - 2026-10-27
- Build: Basis-Image fest auf Alpine 3.24 (`python:3.15-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [1.5.7.1] - 2026-10-26
- Abhängigkeit aktualisiert: python 3.14-alpine → 3.15-alpine

## [1.5.7] - 2026-10-24
- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [1.5.6] - 2026-10-23
- Sicherheitsupdate: pillow 12.3.0 → 13.0.0 (behebt u. a. einen Heap-Überlauf im JPEG-Decoder und mehrere Out-of-Bounds-Lesezugriffe im TIFF-Decoder)

## [1.5.5] - 2026-10-20
- Neu: **„Gepostete löschen“ in der Status-Ablage.** Ein Knopf in der Sammelleiste entfernt alle bereits geposteten Einträge auf einmal, samt Bild- und Videodateien. Vorher kommt eine Rückfrage

## [1.5.4] - 2026-10-20
- Neu: **Messenger für alle Einträge auf einmal wählen.** Die Sammelleiste der Status-Ablage hat jetzt Knöpfe für WhatsApp, Telegram und Signal. Ein Klick nimmt den Messenger bei allen betroffenen Einträgen hinzu oder heraus – ohne Auswahl bei allen offenen, mit Auswahl bei den angehakten. Ein Knopf leuchtet, wenn der Messenger bei allen gesetzt ist

## [1.5.3] - 2026-10-20
- Neu: **„Alle posten“ und „Alle planen“ in der Status-Ablage.** Die Sammelleiste steht jetzt immer über der Liste, nicht erst nach dem Anhaken eines Eintrags. Ohne Auswahl wirkt sie auf alle offenen Einträge (bereit, geplant, fehlgeschlagen) in der eingestellten Reihenfolge; mit Auswahl wie bisher nur auf die angehakten
- Fehlgeschlagene Einträge gehen beim Sammelposten nur an die Ziele, die noch fehlen – kein doppelter Status

## [1.5.2] - 2026-10-17
- Neu: **Reihenfolge in der Status-Ablage.** Jeder Eintrag hat ↑/↓ zum Umsortieren; Gepostetes steht unten
- Gepostet wird jetzt nacheinander in dieser Reihenfolge – beim gemeinsamen „Jetzt posten“ ebenso wie bei Einträgen, die zur selben Uhrzeit geplant sind. Bisher liefen mehrere Einträge gleichzeitig los, und die Reihenfolge im Status war Zufall

## [1.5.1] - 2026-10-17
- Fix: Auf dem Handy war die Knopfleiste der Startseite breiter als der Bildschirm, beim Wischen verschob sich die ganze Seite. Die Knöpfe stehen auf schmalen Bildschirmen jetzt in einer zweiten Zeile
- Status-Ablage: Die große Ansicht eines Bildes oder Videos schließt jetzt auch mit ESC

## [1.5.0] - 2026-10-17
- Neu: **Status-Ablage.** Bilder, Videos und Text-Status über den Tag sammeln und später als Status bzw. Story an WhatsApp, Telegram und Signal posten – sofort oder zu einer gewählten Uhrzeit
  - Sammeln: auf „Senden an“ die neue Kachel „Ablage“ (also auch direkt aus dem Teilen-Menü des Handys), oder auf der Ablage-Seite hochladen, hineinziehen, einfügen
  - Je Eintrag: Vorschau (Klick vergrößert), Bildunterschrift, Ziel-Messenger, jetzt posten, planen, Plan aufheben, löschen; bei Fehlern „Erneut versuchen“ nur für die fehlgeschlagenen Ziele
  - Mehrere Einträge auswählen und gemeinsam posten, planen oder löschen
  - Große Dateien werden beim Hochladen verkleinert: Fotos auf höchstens 1920 px als JPEG (nach Handy-Lage gedreht), Videos auf 720p/H.264 und höchstens 60 s. Signal bekommt die ersten 30 s, Telegram die Videodaten, die es braucht
  - Text-Status: WhatsApp als echter Text-Status, Telegram und Signal als Bild in derselben Farbe
  - Gepostete Einträge verschwinden nach 7 Tagen von selbst
  - Postet die Ablage selbst nach WhatsApp und Signal/Telegram, spiegelt der Status-Spiegel denselben Status nicht noch einmal
- Uploads in die Ablage dürfen bis 1 GB groß sein (sonst gilt weiter 64 MB). Das Image bringt dafür ffmpeg mit
- Kopfzeile: neuer Knopf zur Status-Ablage

## [1.4.1] - 2026-10-17
- CodeQL-Befund #264 (Fehlerdetails nach außen) behoben: Das Status-Spiegel-Fenster bekam bei Fehlern den Text der Ausnahme. Es bekommt jetzt nur noch feste Fehlercodes und zeigt „Senden fehlgeschlagen“ bzw. „WhatsApp nicht erreichbar“ mit Verweis aufs Portal-Log, wo die Details stehen

## [1.4.0] - 2026-10-17
- Neu: **Status-Spiegel.** Neuer Knopf in der Kopfzeile: neue eigene WhatsApp-Statusmeldungen werden auf Wunsch zusätzlich als Signal- und/oder Telegram-Story gepostet – auch die am Handy geposteten. Eingeschaltet wird direkt im Portal, nicht in den Add-on-Optionen; das Fenster zeigt, wann zuletzt gespiegelt wurde und ob etwas schiefging. Abfrage alle 5 Minuten, beim Einschalten sofort. Text-Status werden als Bild gerendert. Signal übernimmt Bilder und Videos ohne Bildunterschrift (braucht Signal 1.7.5), Telegram Bilder mit Bildunterschrift (braucht Telegram 1.7.31). Bilder und Videos brauchen `download_media` im WhatsApp-Add-on. Was beim Einschalten schon läuft, bleibt außen vor
- „Senden an …“ in der Kopfzeile zeigt nur noch das Symbol, die Beschriftung kommt beim Drüberfahren
- 1.3.6 und 1.3.7 hatten den Spiegel noch als Add-on-Option; die ist wieder entfernt
- Image bringt dafür Pillow und die Schrift DejaVu mit

## [1.3.7] - 2026-10-17
- Status-Spiegel-Schalter in den Add-on-Optionen immer sichtbar (in 1.4.0 durch den Knopf im Portal ersetzt)

## [1.3.6] - 2026-10-17
- Status-Spiegel als Add-on-Option (in 1.4.0 durch den Knopf im Portal ersetzt)

## [1.3.5] - 2026-10-17
- Neu: **„Senden an“ → Mein Status.** Ganz oben in der Chatliste steht jetzt „Mein Status“: postet in den eigenen WhatsApp-Status bzw. die eigene Telegram- oder Signal-Story. WhatsApp nimmt Text, Bilder und Videos; Telegram nur Bilder (Text wird Bildunterschrift); Signal Bilder oder Videos ohne Text. Passt der Inhalt nicht, erklärt ein Hinweis warum, und der Knopf bleibt gesperrt. Telegram braucht dafür 1.7.31, Signal 1.7.5

## [1.3.4] - 2026-10-11
- CodeQL-Befund #263 (`js/xss-through-dom`) auf der Teilen-Seite behoben: Die Bildvorschau einer angehängten Datei wurde als Adresse in ein `<img>` gehängt. Sie wird jetzt auf eine Zeichenfläche gemalt, sodass der Dateiinhalt nie als Adresse oder Markup gedeutet wird. Lässt sich ein Bild nicht dekodieren, bleibt das Datei-Symbol stehen

## [1.3.3] - 2026-10-11
- **Sicherheitsfix: Skript-Einschleusung über den Absendernamen.** Die Startseite setzte den Namen des letzten Absenders als HTML ein. Den Anzeigenamen bestimmt aber das Gegenüber – ein präparierter Name hätte im Portal Skript ausgeführt und über die durchgereichten Messenger in deinem Namen senden können. Der Name wird jetzt als reiner Text eingesetzt
- **Sicherheitsfix: Der Browser-Zwischenspeicher hielt alles fest.** Der Service Worker legte jede abgerufene Antwort ab – auch Status, Log und alles unter `/proxy/`, also Inhalte der Messenger, ohne Obergrenze und über die Abmeldung hinaus. Er speichert jetzt nur noch die eigenen Symbole; der Altbestand wird beim Update gelöscht, beim Abmelden wird der Speicher geleert. Antworten hinter der Anmeldung tragen zusätzlich `Cache-Control: no-store`
- **Sicherheitsfix: Die Anmeldesperre ließ sich umgehen.** Gezählt wurde auf die Kopfzeile `CF-Connecting-IP`, die jeder Aufrufer selbst setzen kann – mit einem neuen Wert je Versuch griff die Sperre nach fünf Fehlversuchen nie. Gezählt wird jetzt die Adresse, die tatsächlich beim Portal ankommt
- Neue Option **Vertrauenswürdige Proxys** (`trusted_proxies`): Steht das Portal hinter einem Reverse-Proxy, kommen alle Aufrufer von dessen Adresse und teilen sich eine Sperre. Wer die Proxy-Adresse hier einträgt, bekommt wieder eine Sperre je echtem Aufrufer – nur von dort werden `X-Forwarded-For` und `CF-Connecting-IP` geglaubt. Die einzutragende Adresse steht im Log hinter „Login fehlgeschlagen: ip=“. Ein Eintrag wie `0.0.0.0/0` wird übergangen
- Das Session-Cookie trägt jetzt `Secure`, wenn das Portal über HTTPS aufgerufen wird. Dazu reicht nginx die Angabe des vorgeschalteten Proxys (`X-Forwarded-Proto`) weiter; bisher sah das Portal immer nur das eigene `http`. Beim direkten Aufruf über `http://…:17770` ändert sich nichts
- Benutzername und Passwort werden zeitkonstant verglichen. Steht das Passwort noch auf der Voreinstellung `secret`, steht beim Start eine Warnung im Log

## [1.3.2] - 2026-10-11
- Fix: Beim Teilen über Edge unter Windows standen im Text Zeichenfolgen wie `%0A` und `%EF%B8%8F` statt Zeilenumbrüchen und Emoji-Zusätzen. Edge liefert diese Zeichen prozentkodiert an; die Teilen-Seite wandelt sie jetzt zurück. Kodierte Zeichen in Links (`%20` usw.) bleiben unverändert

## [1.3.1] - 2026-10-11
- **„Senden an“ jetzt auch direkt im Portal.** Neuer Knopf in der Kopfzeile öffnet die Teilen-Seite ohne den Umweg über das Teilen-Menü: Text eintippen, Dateien über „Dateien hinzufügen“ wählen, ins Fenster ziehen oder aus der Zwischenablage einfügen, dann Messenger und Chat wählen
- Anlass: Unter Windows trägt Chrome installierte Apps nicht in den „Freigeben“-Dialog ein – das Portal erscheint dort nur, wenn es über Edge installiert wurde. Mit dem neuen Weg geht es unter Windows auch mit Chrome. Android (Chrome) ist nicht betroffen
- Einzelne Dateien lassen sich vor dem Senden wieder entfernen

## [1.3.0] - 2026-10-11
- **Neu: „Senden an“ / „Teilen“.** Ist das Portal als App installiert, erscheint es im Teilen-Menü von Android (Chrome) und Windows (Edge). Nach dem Antippen wählt man den Messenger (WhatsApp, Telegram, Signal), dann den Chat, und schickt den Inhalt ab – ohne den Messenger vorher zu öffnen
- Geteilt werden können Text, Links und Dateien: Bilder, Videos, Audio, PDF, Textdateien, Office-Dokumente und ZIP. Mehrere Dateien auf einmal gehen; der Text hängt als Bildunterschrift an der ersten. Die Grenze liegt wie in den Messenger-Add-ons bei 64 MB je Datei
- Der Text lässt sich vor dem Senden noch ändern, die Chatliste ist durchsuchbar. Nicht erreichbare Messenger sind in der Auswahl gesperrt
- Der geteilte Inhalt bleibt bis zum Senden **im Browser** und wird nicht auf dem Portal zwischengespeichert. Kommt die Anmeldung dazwischen, geht es danach automatisch auf der Teilen-Seite weiter. Ein abgebrochener Vorgang verfällt nach 10 Minuten oder sofort über „Verwerfen“
- Gesendet wird über die Schnittstellen der Messenger-Add-ons, die das Portal ohnehin durchreicht – an den drei Add-ons ändert sich nichts
- **Nach dem Update die App einmal neu installieren** (deinstallieren, Portal im Browser öffnen, wieder installieren). Erst dann übernimmt das Betriebssystem das neue Teilen-Ziel. Voraussetzung ist HTTPS; über die Home-Assistant-App bzw. Ingress gibt es kein Teilen-Ziel

## [1.2.24] - 2026-08-29
- **Der Ingress-Zugang nimmt jetzt nur noch vom Supervisor an.** Die Port-Trennung aus 1.2.21 sperrte das LAN aus, aber nicht das interne `hassio`-Netz: Port 8099 ist von dort erreichbar, und **jedes andere Add-on** haette mit einem selbstgesetzten `X-Ingress-Path` weiterhin ohne Portal-Passwort hereingekommen. Der Ingress-Block laesst jetzt nur `172.30.32.2/32` zu und weist alles andere ab
- Neue Option **Vertrauenswuerdige Ingress-Adressen** (`ingress_trusted`) fuer den Ausnahmefall. Leer bedeutet: nur der Supervisor. Mehrere Eintraege durch Komma getrennt, CIDR erlaubt
- Ein Eintrag mit Praefixlaenge 0 (`0.0.0.0/0`, `::/0`) wird **abgelehnt** — er wuerde die Anmeldung fuer jeden aufheben, also genau die Luecke wiederherstellen. Unbrauchbare Angaben werden mit einer Warnung uebergangen; bleibt nichts uebrig, gilt wieder die Voreinstellung. Die geltende Liste steht beim Start im Log
- Ein falscher Wert macht das Ingress-Panel unerreichbar (`403`). Die Option laesst sich in der Add-on-Konfiguration von Home Assistant wieder leeren, dafuer braucht es das Portal nicht
- Der LAN-Listener auf 17770 bleibt wie er war: dort gilt unveraendert die Cookie-Anmeldung, eine Adressbeschraenkung waere dort der falsche Hebel

## [1.2.23] - 2026-08-29
- Fix: nginx meldete bei jedem Start `duplicate MIME type "text/html"` — einmal je Messenger und Listener, zuletzt also sechsmal. `sub_filter_types` fuehrte `text/html` auf, das nginx ohnehin immer filtert. Der Eintrag entfaellt, gefiltert wird unveraendert
- Bestaetigt im Betrieb: das Portal spricht die Add-ons jetzt tatsaechlich ueber ihren Container-Namen an (`/proxy/whatsapp/ -> http://3d588fb4-whatsapp:17776/`), und die Kopfzeilen-Umgehung aus 1.2.21 ist von aussen nicht mehr moeglich — `/status`, `/api/logs` und `/proxy/<messenger>/` antworten mit und ohne `X-Ingress-Path` gleich

## [1.2.22] - 2026-08-29
- Fix: Das Portal fragte beim Start `GET /addons` ab und hinterliess dabei jedes Mal zwei Zeilen im Supervisor-Log — `no role for <slug>` und `Invalid token for access /addons`. Die Rolle `default` darf diese Route nicht, und `hassio_role: manager` dafuer zu vergeben (duerfte dann Add-ons starten, stoppen, installieren) waere ein schlechter Tausch gewesen. Der Aufruf entfaellt ersatzlos; der Repository-Praefix kommt weiterhin aus `GET /addons/self/info`, das die Default-Rolle immer darf
- Die Statuszeile im Log nennt jetzt den tatsaechlich benutzten Zielhost: `Poll WhatsApp 3d588fb4-whatsapp:17776 — online`. Vorher stand dort nur der Port, und ob der Container-Name oder der HA-Host benutzt wurde, war nach dem Start nicht mehr nachvollziehbar
- Wer ein Messenger-Add-on aus einem **anderen** Repository betreibt, traegt dessen Host von Hand in `internal_host` ein — der abgeleitete Praefix passt dann nicht

## [1.2.21] - 2026-08-29
- **Sicherheitsfix: die Anmeldung liess sich mit einer selbstgesetzten Kopfzeile umgehen.** Das Portal erkannte HA-Ingress allein am Header `X-Ingress-Path` und sprang dann ueber die Passwortpruefung. Den Header setzt aber der Aufrufer, nicht der Supervisor — ein `curl -H 'X-Ingress-Path: /x' http://<HA-IP>:17770/status` aus dem LAN kam ohne Passwort durch, ebenso auf `/proxy/whatsapp/` und damit auf die komplette Oberflaeche und REST-API des jeweiligen Messengers
- Ursache: Ingress und LAN trafen auf denselben Listener, also gab es kein faelschungssicheres Unterscheidungsmerkmal. Jetzt lauscht nginx auf **zwei getrennten Ports**: 8099 nur fuer den Supervisor (neuer `ingress_port`, bewusst nicht unter `ports:` gemappt und damit von aussen nicht erreichbar) und 17770 fuer alles andere. Nur der Ingress-Block reicht `X-Ingress-Path` weiter, der LAN-Block leert ihn — dort gilt ausnahmslos Cookie-Anmeldung
- **Sicherheitsfix: `/api/logs` war voellig ungeschuetzt.** Ohne Anmeldung und ohne Kopfzeilen-Trick lieferte die Route 300 Log-Zeilen aus — darunter die Statusabfragen aller Messenger samt **Vorschau der zuletzt empfangenen Nachricht** im Klartext. Die Route verlangt jetzt dieselbe Anmeldung wie die Seite, auf der die Konsole angezeigt wird
- Beide Luecken bestanden seit der Einfuehrung der jeweiligen Funktion. Wer Port 17770 nie im LAN freigegeben hatte, war nicht betroffen — ueber Ingress kommt ohnehin nur herein, wer bei Home Assistant angemeldet ist

## [1.2.20] - 2026-08-29
- Das Portal erreicht die Messenger-Add-ons jetzt über ihren **Container-Hostnamen** (z. B. `424ccef4-whatsapp`) statt über den HA-Host und dessen veröffentlichten Port (neu: `hassio_api: true`). Der Hash davor ist der des Repositories, unterscheidet sich pro Installation und ist deshalb nicht fest verdrahtet
- Der Name wird zweistufig ermittelt: `GET /addons` liefert die genaue Liste, verlangt aber je nach Supervisor-Fassung eine höhere Rolle. Scheitert das, reicht `GET /addons/self/info` — das darf die Default-Rolle immer, und aus dem eigenen Hostnamen lässt sich der Präfix für die Geschwister-Add-ons ableiten. Dem Portal `hassio_role: manager` zu geben (dürfte dann Add-ons starten, stoppen, installieren) war der Auskunft nicht wert
- Damit funktioniert das Portal auch dann noch, wenn ein Messenger-Add-on seinen Port nicht mehr im LAN veröffentlicht. Das ist die Voraussetzung dafür, die ungeschützten Direktports abschalten zu können
- nginx löst den Namen erst beim Request auf (Variable in `proxy_pass` plus `resolver` aus `/etc/resolv.conf`). Mit einem festen Namen hätte nginx den Start verweigert, solange ein Add-on aus ist — und alle Messenger stehen auf `boot: manual`. Ein gestopptes Add-on landet weiterhin auf der gewohnten „nicht erreichbar“-Seite
- Die Option `internal_host` behält Vorrang: wer sie gesetzt hat, merkt keinen Unterschied. Ohne Supervisor-Antwort fällt das Portal auf den bisherigen Weg über den HA-Host zurück
- Der Gateway-Aufruf (`ip route`) wird gemerkt statt bei jeder Statusabfrage neu ausgeführt

## [1.2.19] - 2026-08-28
- Die Ampel auf der Kachel sagt jetzt mehr als „Port offen": das Portal liest den Selbsttest des jeweiligen Add-ons mit (`/api/selfcheck`) und zeigt einen **eigenen Zustand**, wenn die Verbindung zwar steht, der Anbieter aber etwas umgebaut hat — „Online – mit Einschränkung", bernsteinfarbener Punkt mit Ring
- Der Mauszeiger auf der Ampel verrät die Einzelheiten: bei Grün „Verbunden – Selbsttest ohne Befund (16 Bausteine, 4 Antwortformen geprüft)", bei Bernstein die betroffenen Funktionen
- Die Kachel bleibt in diesem Zustand **anklickbar** — anders als bei „nicht erreichbar" läuft der Messenger ja weiter
- Add-ons ohne diese Route (Telegram, Signal) verhalten sich unverändert: keine Aussage ist kein Fehler
- Ergebnisse werden 5 Minuten gemerkt, ein „kennt die Route nicht" 30 Minuten — die Statusabfrage läuft im Sekundentakt, der Selbsttest dahinter nur alle paar Stunden

## [1.2.18] - 2026-08-28
- Feature: **Filter in der Konsole.** Vier Schalter fuer ERROR, WARN, INFO und DEBUG blenden Ebenen aus, ein Textfeld filtert zusaetzlich nach Inhalt, der Zaehler rechts zeigt „sichtbar/gesamt". Ein Filterwechsel wirkt auch auf bereits eingetroffene Zeilen, weil die letzten 1500 Meldungen im Browser vorgehalten werden. Die Auswahl bleibt ueber einen Seitenwechsel hinweg erhalten
- Pythons `CRITICAL` laeuft dabei unter ERROR, `WARNING` unter WARN. Zeitstempel hatten die Zeilen hier schon — anders als bei WhatsApp, Telegram und Signal war nur der Filter nachzuruesten
- Gleiche Funktion wie im WhatsApp-Add-on ab 1.8.0

## [1.2.17] - 2026-08-28
- Fix: Die rote „Neu"-Markierung war rein gerätebasiert (`localStorage`) — eine am Handy gelesene Nachricht blieb am Desktop weiter als neu markiert. Der Gelesen-Stand liegt jetzt serverseitig in `/data/read_state.json` und wird von allen Geräten geteilt; beim Öffnen einer Kachel meldet der Browser ihn per `sendBeacon` an die neue Route `POST /api/mark-read`

## [1.2.16] - 2026-08-25
- Fix: WhatsApps Zwischenzustand `authenticated` (QR gescannt, Chats werden noch geladen) zählt nicht mehr als „Online" — in dieser Phase lehnt das Add-on Sendeversuche mit HTTP 503 ab. Als echte Verbindung gelten nur noch `connected`, `linked` und `ready`
- Der Tooltip bei „Verbindungsproblem" nennt jetzt auch den rohen Add-on-Status (z. B. `waiting_for_scan`, `not-linked`, `disconnected`), wenn das Add-on keinen Fehlertext liefert

## [1.2.15] - 2026-08-25
- Fix: **„Online" war irreführend.** Der Status kam bisher allein daher, dass der TCP-Port des Add-ons erreichbar war — ein Add-on, dessen Weboberfläche läuft, dessen Messenger-Verbindung aber abgerissen ist (z. B. Telegram nach `ENETUNREACH`), wurde trotzdem grün als „Online" angezeigt. Das Portal fragt jetzt zusätzlich `/api/status` des jeweiligen Add-ons ab und wertet nur `connected`, `linked`, `ready` oder `authenticated` als echte Verbindung
- Neu: Dritter Status **„Verbindungsproblem"** (oranger Punkt) für Add-ons, die erreichbar, aber nicht verbunden sind. Der Tooltip nennt den Grund aus dem Add-on. Die Kachel bleibt anklickbar, damit man die Oberfläche zum Neuverbinden öffnen kann — nur wirklich unerreichbare Add-ons werden weiterhin gesperrt
- Add-ons ohne `/api/status`-Route gelten wie bisher als online, sobald ihr Port erreichbar ist

## [1.2.14] - 2026-07-31
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## [1.2.13] - 2026-07-28

### Added
- Tastatur-Shortcut **Alt+Shift+H** springt in allen proxierten Add-ons zurück zum Portal, als Fallback falls der schwebende Button mal nicht sichtbar ist (z. B. wegen Browser-Cache/Service-Worker)

## [1.2.12] - 2026-07-27

### Fixed
- Schwebender „Zurück zum Portal"-Button wurde in proxierten Add-ons nicht mehr angezeigt: `sub_filter_types` in `gen_nginx.py` wurde explizit auf `text/javascript application/javascript application/json` gesetzt, das überschreibt nginx' Default (`text/html`) komplett statt ihn zu erweitern — dadurch griff die `</body>`-Injection des Buttons nie mehr auf echten HTML-Seiten. `text/html` wieder in `sub_filter_types` aufgenommen

## [1.2.11] - 2026-07-25

### Fixed
- Medien-Upload (z. B. Bild aus Zwischenablage einfügen) an proxierte Add-ons wie WhatsApp scheiterte mit `502 Bad Gateway`, sobald die Datei über 1 MB lag — `gen_nginx.py` setzte nirgends `client_max_body_size`, damit griff der nginx-Alpine-Default von 1 MB, obwohl das WhatsApp-Add-on selbst (`multer`) 64 MB erlaubt. `client_max_body_size 64m;` jetzt global im generierten Server-Block gesetzt

## [1.2.10] - 2026-07-09

### Fixed
- Add-on beendete sich bei jedem Stop/Update mit Exit-Code 137 (SIGKILL statt sauberem Stop): `run.sh` macht den Flask-Prozess per `exec` zu PID 1, ohne eigenes Init-System ignoriert der Kernel bei PID 1 unbehandelte Signale wie SIGTERM (Linux-Sonderfall), der Supervisor musste nach Timeout hart killen. `init: false` → `init: true` in `config.yaml` (HA Supervisor stellt jetzt ein Mini-Init als echte PID 1) plus eigener `SIGTERM`-Handler in `app.py` (`os._exit(0)` — keine Hintergrund-Threads, Sessions werden bereits synchron gespeichert, kein Cleanup nötig) sorgen jetzt für einen sauberen Exit-Code 0.

## [1.2.9] - 2026-07-07

### Fixed
- Abgelaufene Session wurde nicht erkannt: `/status`-Polling ignorierte 401-Antworten stillschweigend, Portal blieb mit eingefrorenen Status-Punkten offen statt zum Login weiterzuleiten. Jetzt Redirect zu `/login` bei 401

## [1.2.8] - 2026-06-10

### Added
- HA Ingress-Unterstützung: Add-on jetzt direkt in der HA-Seitenleiste erreichbar (`ingress: true`, Port 17770, Icon `mdi:message-badge`)
- `_IngressMiddleware`: liest `X-Ingress-Path` Header, setzt `SCRIPT_NAME` – alle `url_for()`-Links passen sich automatisch an den Ingress-Pfad an
- Auth-Bypass für Ingress: HA übernimmt die Authentifizierung; Login-Seite und Logout-Button werden via Ingress nicht angezeigt

### Fixed
- Header-Logo: `href="/"` → `url_for('index')` (absolutes `/` funktionierte nicht via Ingress)
- Console `/api/logs`-URL: hardcoded absoluter Pfad durch `url_for('api_logs')` ersetzt
- `proxy_cookie_path` in nginx entfernt: scoped Cookies funktionierten mit Ingress-URLs nicht (cookies sind nun unscoped)

### Changed
- `X-Ingress-Path` Header wird jetzt in allen nginx `proxy_pass`-Blöcken an Flask weitergeleitet

## [1.2.7] - 2026-06-09

### Added
- `webui`-Feld in config.yaml: HA zeigt jetzt den Button „Benutzeroberfläche öffnen" — passt sich automatisch an den konfigurierten Host-Port an

## [1.2.6] - 2026-06-09

### Fixed
- `mobile-web-app-capable` Meta-Tag ergänzt (Deprecation-Warnung im Browser behoben)

## [1.2.5.1] - 2026-06-08

### Dependencies
- Dependabot: Abhaengigkeiten aktualisiert

## [1.2.5] - 2026-06-08

### Security
- Open Redirect: `request.referrer` in `set_lang()` via `urlparse` validiert — nur relative Pfade erlaubt (CodeQL MEDIUM #129)

## [1.2.4] - 2026-06-08

### Security
- Cookie Injection: `cookie_lang` aus Literal statt URL-Parameter in `set_lang()` (CodeQL MEDIUM #47)

## [1.2.3] - 2026-06-07

### Security
- Flask 3.0.3 → 3.1.3 (Dependabot-Alert behoben)

---

## [1.2.2] - 2026-06-07
### Added
- Disconnect-Erkennung: `visibilitychange` (Tab/Laptop-Aufklappen), `online`/`offline`-Events, `navigator.onLine`-Check beim Start
- Offline-Banner: abdunkelndes Overlay mit animiertem 📡, lokalisierten Texten (DE/EN) und „Neu laden"-Button

## [1.2.1] - 2026-06-06
### Fixed
- PWA-Icon: icon-192.png und icon-512.png in static/-Ordner kopiert, damit das Manifest die Icons korrekt laden kann

## [1.2.0] - 2026-06-06
### Added
- Nachrichtentyp-Icons in der Übersicht: 💬 Text, 🖼️ Foto, 📄 Dokument, 🎙️ Sprachnachricht, 📹 Video, 📍 Standort
- Offline-Messenger: Karte ausgegraut, Hover deaktiviert, Klick blockiert
- Status wird sofort aktualisiert wenn der Tab wieder in den Vordergrund kommt (visibilitychange)
- In-App Console: Doppelklick auf „MessengerPortal" öffnet draggbares Floating-Window mit Backend-Logs
### Improved
- Browser-Benachrichtigungen robuster: Timing-Tracking per Timestamp, Benachrichtigung auch bei zweiter Nachricht im selben Messenger

## [1.1.15] - 2026-06-06
- Fix: DEBUG-Logs in Console sichtbar — Root-StreamHandler auf INFO, Root-Logger auf DEBUG; DEBUG bleibt aus HA-Log heraus

## [1.1.14] - 2026-06-06
- Fix: Console-Zustand (offen/geschlossen) wird in localStorage gespeichert und beim Laden der Seite wiederhergestellt — Console bleibt offen wenn zu einem Messenger navigiert und zurückgekehrt wird

## [1.1.13] - 2026-06-06
- Fix: Console-Fenster immer noch sofort weg — dblclick feuert erst nach zwei click-Events die bereits navigieren; onclick auf Span blockiert jetzt ebenfalls die Navigation

## [1.1.12] - 2026-06-06
- Fix: Console-Fenster erschien kurz und verschwand sofort — Doppelklick auf Span innerhalb <a href="/"> löste Seitennavigation aus; event.preventDefault() + stopPropagation() hinzugefügt

## [1.1.11] - 2026-06-06
- Fix: Jinja2 TemplateSyntaxError — @media(){#...} wurde als Kommentar-Anfang interpretiert; Leerzeichen nach { eingefügt

## [1.1.10] - 2026-06-06
- Neu: In-App Console (Doppelklick auf "MessengerPortal") — draggbares Floating-Window; Python logging.Handler schreibt in Deque-Buffer (300 Einträge); GET /api/logs?since= Flask-Route; stille DEBUG-Logs beim Messenger-Status-Poll

## [1.1.9] - 2026-06-06
- Fix: TYPE_ICONS ergänzt um video (📹) und location (📍) — wurden bisher ohne Icon angezeigt

## [1.1.8] - 2026-06-05
- feat: Nachrichtentyp-Icon in Übersicht (💬 text, 🖼️ photo, 📄 document, 🎙️ voice)

## [1.1.7] - 2026-06-04
- fix: Log-Zeitstempel vollständig in allen Ausgaben (force=True / UVICORN_LOG_CONFIG)

## [1.1.6] - 2026-06-04
- Log-Ausgaben mit Datum und Uhrzeit: `[INFO] [YYYY-MM-DD HH:MM:SS] Nachricht`

## [1.1.5] – 2026-05-31

### Added
- Offline-Messenger: Karte ausgegraut, Hover deaktiviert, Klick blockiert

## [1.1.4] – 2026-05-31

### Added
- Status wird sofort aktualisiert wenn die Seite wieder in den Vordergrund kommt (visibilitychange)

## [1.1.3] – 2026-05-30

### Fixed
- Benachrichtigungsverzögerung: PAGE_LOAD_TIME tracken – beim ersten Poll wird
  sofort benachrichtigt wenn die Nachricht nach dem Seitenaufruf ankam, statt
  erst beim zweiten Poll (ein voller poll_interval später)

## [1.1.2] – 2026-05-30

### Fixed
- Benachrichtigungslogik: Tracking per Timestamp statt Zustandswechsel – Benachrichtigung kommt jetzt auch bei zweiter Nachricht im selben Messenger und nach Seitenneuladen

## [1.1.1] – 2026-05-30

### Fixed
- Version-Bump damit HA das Update erkennt

## [1.1.0] – 2026-05-30

### Added
- Browser-Benachrichtigungen: Glocken-Icon im Header zum Aktivieren/Deaktivieren
- Stummschaltung für 1 Stunde, 4 Stunden oder bis morgen 08:00 Uhr
- Benachrichtigung erscheint nur wenn eine neue Nachricht *während der Sitzung* eintrifft (kein Spam beim ersten Laden)
- Glocken-Icon zeigt Zustand: aktiv (blau), stummgeschaltet (gelber Punkt), inaktiv (grau)

## [1.0.9] – 2026-05-30

### Changed
- „Letzte Nachricht": Datum/Uhrzeit und Absender stehen jetzt auf separaten Zeilen

## [1.0.8] – 2026-05-30

### Removed
- Ingress-Support entfernt (zu komplex für den Nutzen)

## [1.0.7] – 2026-05-30

### Fixed
- Status-API: JS nutzt jetzt Jinja2 `url_for('status')` statt hardcoded `/status` → funktioniert via Ingress
- Messenger-Karten: Link-Prefix kommt aus `request.script_root` → korrekte Ingress-URL für Proxy-Routen
- Zurück-Button: navigiert zu `../../` (relativ) statt `/` → funktioniert für Direkt- und Ingress-Zugriff

## [1.0.6] – 2026-05-30

### Fixed
- Ingress 404: HA Ingress folgt Redirects intern ohne X-Ingress-Path → Login-Redirect schlug fehl
- Lösung: Requests via Ingress gelten als authentifiziert (HA übernimmt die Authentifizierung)
- nginx `auth_request` leitet X-Ingress-Path weiter damit auch Proxy-Routen via Ingress funktionieren

## [1.0.5] – 2026-05-30

### Fixed
- Ingress 404: PATH_INFO wird jetzt manuell bereinigt – HA strippt den Ingress-Prefix nicht immer selbst
- `panel_title: MessengerPortal` ergänzt

## [1.0.4] – 2026-05-30

### Added
- HA Ingress-Unterstützung: Add-on ist jetzt direkt in der HA-Oberfläche erreichbar (`ingress: true`, Port 17770, Icon `mdi:message-badge`)
- X-Ingress-Path Header wird ausgewertet – alle Flask-URLs (Redirects, Links, Formulare) passen sich automatisch an den Ingress-Pfad an

### Fixed
- Sonnen-Icon (Light Mode): korrektes Material Design SVG mit sichtbarem Kreis (Radius 5px statt 3px) und geraden Strahlen

## [1.0.3] – 2026-05-30

### Fixed
- Datumsanzeige „Heute/Gestern" basiert jetzt auf Kalendertagen statt 24h-Differenz – Nachrichten vom Vortag werden korrekt als „Gestern" angezeigt

## [1.0.2] – 2026-05-30

### Changed
- „Zurück zum Portal"-Button wird auf mobilen Geräten (≤ 600px) ausgeblendet

## [1.0.1] – 2026-05-29

### Fixed
- IP-Erkennung: `CF-Connecting-IP` Header wird bevorzugt (echte öffentliche IP bei Cloudflare Tunnel)
- Rate-Limiter sperrt nun korrekt pro echte Client-IP statt immer die Docker-Gateway-IP

## [1.0.0] – 2026-05-29
- Erste stabile Produktivversion

## [0.0.24] – 2026-05-29

### Fixed
- Signal-Icon: Ring-Logo durch korrektes Speech-Bubble-App-Icon ersetzt

## [0.0.23] – 2026-05-29

### Fixed
- „Letzte Nachricht"-Text bricht jetzt um statt abgeschnitten zu werden
- „Öffnen"-Button erstreckt sich über die volle Kartenbreite und ist zentriert

## [0.0.22] – 2026-05-29

### Added
- Neue Config-Option `poll_interval` (Sekunden, Standard 30, Minimum 5): steuert wie oft Status und letzte Nachricht abgefragt werden

## [0.0.21] – 2026-05-29

### Added
- Neue Nachricht: Karte leuchtet mit pulsierendem Farbrand + rotem Badge auf dem Icon wenn eine neue Nachricht seit dem letzten Öffnen angekommen ist
- Glow verschwindet beim Klick auf den Messenger (localStorage speichert Öffnungszeitpunkt)

## [0.0.20] – 2026-05-29

### Added
- Absender der letzten Nachricht wird neben dem Zeitpunkt angezeigt (z.B. „Letzte Nachricht: Heute 07:24 · Max Mustermann")

## [0.0.19] – 2026-05-29

### Fixed
- Doppelte Zeitanzeige entfernt: localStorage "Zuletzt geöffnet" war redundant zur API "Letzte Nachricht" und wurde entfernt

## [0.0.18] – 2026-05-29

### Added
- Zeitpunkt der letzten Nachricht je Messenger auf der Karte angezeigt (via `/api/last-received`)
- Alle drei Messenger-APIs werden parallel abgefragt (ThreadPoolExecutor) – kein sequentielles Warten

## [0.0.17] – 2026-05-29

### Fixed
- PWA über Cloudflare Tunnel: `crossorigin="use-credentials"` auf manifest-Link – Browser sendet jetzt Session-Cookie beim Manifest-Request, Cloudflare leitet nicht mehr zur Login-Seite um
### Changed
- Portal-Button ist jetzt frei verschiebbar (Drag & Drop, Maus + Touch); Position wird in localStorage gespeichert

## [0.0.16] – 2026-05-29

### Fixed
- nginx: `proxy_pass` mit URI-Pfad in named location (`@offline_*`) ist nicht erlaubt – auf `rewrite ^ /proxy-offline break` + `proxy_pass` ohne Pfad umgestellt

## [0.0.15] – 2026-05-29

### Fixed
- PWA über Cloudflare Tunnel: sw.js und manifest.json erhalten jetzt vollständige No-Cache-Header (`no-cache, no-store, must-revalidate` + `Pragma: no-cache` + `Expires: 0`) damit Cloudflare sie nicht cached
- `Service-Worker-Allowed: /` Header auf sw.js für korrekten Scope

## [0.0.14] – 2026-05-29

### Added
- Floating „Zurück zum Portal"-Button wird in jeden proxied Messenger injiziert
- Eigene 502-Fehlerseite wenn ein Messenger offline ist (statt nginx-Rohfehler)
- Sessions werden auf Disk gespeichert – bleiben nach Add-on-Neustart erhalten
- Favicon-Route `/favicon.ico` für das Portal-Icon im Browser-Tab
- „Zuletzt geöffnet"-Anzeige auf jeder Messenger-Karte (per localStorage)
### Fixed
- Health- und Status-Endpoints erzeugen keine Log-Einträge mehr (nginx + werkzeug)
- `Accept-Encoding: ""` beim Proxy-Pass damit sub_filter auch bei gzip funktioniert

## [0.0.13] – 2026-05-29

### Fixed
- Login-Fehlermeldung wurde nach falschem Passwort nicht mehr angezeigt (Regression aus 0.0.12)

## [0.0.12] – 2026-05-29

### Fixed
- nginx: `text/html` aus `sub_filter_types` entfernt – war bereits Standard, verursachte Duplicate-MIME-Warnungen im Log
### Added
- Login-Logging: erfolgreiche Logins als INFO, fehlgeschlagene als WARNING im Add-on-Log

## [0.0.11] – 2026-05-29

### Fixed
- PWA-Installation: manifest.json und sw.js werden jetzt von `/` serviert statt `/static/` – Service Worker hat damit korrekten Scope und Browser zeigt Install-Symbol

## [0.0.10] – 2026-05-29

### Added
- Status-Anzeige auf jeder Messenger-Karte: grüner Punkt (Online) / roter Punkt (Offline)
- `/status`-Endpoint prüft per TCP-Socket ob der konfigurierte Port erreichbar ist
- Automatisches Polling alle 30 Sekunden

## [0.0.9] – 2026-05-29

### Changed
- Messenger öffnen sich im gleichen Fenster statt in einem neuen Tab

## [0.0.8] – 2026-05-29

### Changed
- `internal_host` wird jetzt automatisch über `ip route` erkannt – kein manuelles Eintragen nötig
- Manueller Override über die Option `internal_host` weiterhin möglich

## [0.0.7] – 2026-05-29

### Changed
- Architektur auf nginx Reverse Proxy umgestellt: Flask läuft intern auf Port 5000, nginx lauscht auf 17770
- Messenger-Buttons öffnen `/proxy/<icon>/` statt direktem Port – Messenger-Ports müssen von außen nicht erreichbar sein
- nginx prüft Session via `auth_request` vor dem Proxying (WebSocket-Support inklusive)
- Neue Option `internal_host` (Standard: `172.30.32.2`): interne IP des HA-Hosts

## [0.0.6] – 2026-05-29

### Changed
- Dockerfile: unnötiges `sed` entfernt (`.gitattributes` erzwingt bereits LF für `.sh`)
- run.sh: `python3` → `python` zur Konsistenz mit CardBoard

## [0.0.5] – 2026-05-29

### Fixed
- run.sh: Shebang auf `#!/bin/sh` geändert (Alpine hat kein bash), CRLF-Stripping im Dockerfile ergänzt

## [0.0.4] – 2026-05-29

### Fixed
- Dockerfile: HA-spezifisches Base-Image durch `python:3.11-alpine` ersetzt – behebt Multi-Arch-Build-Fehler im GitHub Actions Workflow

## [0.0.3] – 2026-05-29

### Added
- `image`-Feld in config.yaml: HA zieht das Image von GHCR statt lokal zu bauen

## [0.0.2] – 2026-05-29

### Added
- Brute-Force-Schutz: nach 5 Fehlversuchen wird die IP für 15 Minuten gesperrt (Log-Ausgabe)
- X-Forwarded-For-Unterstützung via ProxyFix – echte Client-IP wird auch hinter NGINX erkannt
- Fehlermeldung bei gesperrter IP (DE/EN)

## [0.0.1] – 2026-05-29

### Added
- Initiales Release
- Passwortgeschützte Login-Seite
- Zentrale Startseite mit Messenger-Karten (WhatsApp, Telegram, Signal)
- Konfigurierbare Session-Dauer
- Dark Mode / Light Mode mit automatischer Erkennung via `prefers-color-scheme`
- Manuelle Umschaltung und persistente Speicherung im Browser
- Mehrsprachige UI: Deutsch und Englisch, automatische Spracherkennung via `Accept-Language`
- Responsive Design / Mobile-optimiert
- PWA-Unterstützung (Manifest + Service Worker)
- Konfigurierbare Messenger: Name, Icon, Port, aktiviert/deaktiviert
