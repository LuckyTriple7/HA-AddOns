# Changelog

## [2.0.4] - 2027-01-01
- Fix: Das Menü **Mehr** im Chat blieb nach „Stummschalten“ offen, wenn man auf Symbol oder Text tippte

## [2.0.3] - 2027-01-01
- Neues Symbol im gemeinsamen Stil von WhatsApp, Telegram, Signal und MessengerPortal, ohne weißen Kasten im dunklen Design

## [2.0.2] - 2027-01-01
- Fix: Beim Weiterleiten eines Albums kam nur das erste Foto an. Jetzt gehen alle Fotos als Album mit

## [2.0.1] - 2027-01-01
- In Gruppen steht jetzt der Name über der Nachricht, bei mehreren Nachrichten hintereinander nur einmal. Auch Zitate, Antworten und der HTML-Export nennen die Person statt der Gruppe. Für die letzten 100 gespeicherten Nachrichten ergänzt das Add-on die Namen beim ersten Öffnen der Gruppe
- `GET /api/messages/:chatId` liefert in Gruppen zusätzlich `sender`
- Fix: Beim Löschen eines Albums verschwand nur das erste Foto. Auswahl und Strg+Shift+Rechtsklick löschen jetzt alle Fotos des Albums
- Fix: Gelöschte Nachrichten ganz am Anfang eines Chats blieben bis zum nächsten Öffnen sichtbar
- Fix: Lange Chatnamen verschwanden am PC und Tablet hinter den Farbstreifen der Kopfzeile
- Fix: Nach „Chat neu laden“ fehlten die Zitate in Antworten

## [2.0.0.0] - 2027-01-01
- Ganz neue Oberfläche in Telegram-Farben, hell und dunkel, im gleichen Aufbau wie das WhatsApp-Add-on: Jeder Chat hat eine eigene Farbe, der offene Chat trägt sie in der Kopfzeile, in der Liste und in den eigenen Nachrichten
- Feste Leiste mit **Chats**, **Story** und **Mehr**: am PC links, auf dem Handy unten. Design, Sprache, Bilder und Videos, „Alle Chats nachladen“, Speicheranzeige und Abmelden stehen unter **Mehr**
- Im Chat gibt es nur noch **Suchen** und **Mehr**. Info, Stummschalten, Neu laden, Export und alles Weitere stehen dort mit Text statt nur als Symbol. Automatisches Neuladen ist ein eigener Schalter statt Rechtsklick
- Löschen liegt nicht mehr neben Alltagsaktionen: Auswahl über das Chat-Menü, eigene Leiste mit Anzahl, rote Taste, danach eine Rückfrage. Das Menü sagt jetzt dazu, was auch in Telegram gelöscht wird und was nur hier. Auch das Löschen eines Videos fragt nach
- Handy: eine Kopfzeile statt zwei, Namen und Zahlen sind nicht mehr abgeschnitten, Antworten mit Zitat ragen nicht mehr aus dem Bild
- Nachrichten nutzen die volle Breite und brechen nicht mehr zu früh um; die Uhrzeit verdeckt keine Bildtexte mehr
- Alle Fenster (Info, Weiterleiten, eigener Befehl, Story, Anmeldung) haben denselben Aufbau. Browser-Meldungen sind durch eigene Fenster ersetzt
- Bedienung per Tastatur: Chats, Bilder und Nachrichtenauswahl sind mit Tab und Enter erreichbar, Escape schließt Menüs und Fenster
- Der HTML-Export eines Chats hat das neue Aussehen
- Schrift Figtree liegt dem Add-on bei (SIL Open Font License), es wird nichts aus dem Internet geladen
- Fix: Scheiterte „Chat neu laden“, weil Telegram nicht erreichbar war, leerte das Add-on den Chat. Der Verlauf bleibt jetzt stehen. `GET /api/messages/:id?refresh=1` antwortet dann mit `502` statt mit einer leeren Liste
- Fix: Die Ansicht bleibt am Ende des Chats, wenn Bilder nachladen oder die Tastatur aufgeht
- Fix: Nachrichten, die während der Löschauswahl ankamen, erschienen erst nach der nächsten neuen Nachricht
- Fix: Nach einem Sprachwechsel blieben Uhrzeiten und Texte im offenen Chat in der alten Sprache

## [1.8.22.2] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [1.8.22.1] - 2026-12-21
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.22] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan); mitgeliefertes npm aus dem Image entfernt (wird nur beim Bauen gebraucht)

## [1.8.21] - 2026-12-20
- Sicherheit: Neubau mit Node.js 26.15.1 (kritische Lücke CVE-2026-143945 im JSON-Parser von Node 26.x)

## [1.8.20.2] - 2026-12-14
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.20.1] - 2026-12-14
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.20] - 2026-12-04
- Oberfläche entschlackt: Emoji-Symbole durch Linien-Icons ersetzt (Logo, Gruppen-/Kanal-/Bot-Avatare, Offline-Hinweis, Sende-Status, Album-Platzhalter) und Emojis aus Beschriftungen entfernt
- Ein Telegram-Blau statt sechs Blautönen, ein Rot für Löschen/Fehler; Abmelde-Dialog und Offline-Banner in Telegram- statt WhatsApp-Farben
- Gemeinsamer Icon-Knopf-Stil für Kopfzeile und Chat-Kopf, sichtbarer Fokusring für die Tastatur
- Puls-Animation, Zoom-Effekt im Reaktionsmenü und Großbuchstaben-Label entfernt; Schriftgewichte vereinheitlicht

## [1.8.19] - 2026-12-02
- Neu: Chats stummschalten (Lautsprecher-Symbol in der Chat-Kopfzeile). Stumme Chats rutschen ans Listenende unter „Stummgeschaltet“, sind blasser und zeigen neue Nachrichten nur mit grauem Zähler. Sie zählen nicht zur Ungelesen-Summe, lösen keine HA-Benachrichtigung aus und ändern `/api/last-received` nicht. Rein lokal, gespeichert in `/config/muted_chats.json`; API: `POST /api/chat-mute`

## [1.8.18] - 2026-11-30
- Neu: Knopf „Aus Liste entfernen“ im Chatkopf (Auge-durchgestrichen-Symbol). Entfernt einen Chat nur aus dem Add-on, etwa einen am Handy verlassenen Kanal, der sonst für immer stehen blieb. Verlauf und heruntergeladene Medien des Chats werden gelöscht, in Telegram ändert sich nichts. Der Dialog-Abgleich legt den Chat nicht neu an; kommt eine neue Nachricht, erscheint er wieder. Neuer Endpunkt `POST /api/hide-chat/:id`

## [1.8.17.1] - 2026-11-30
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.17] - 2026-11-28
- Neu: `/api/last-received` liefert zusätzlich `unread`, die Summe der Ungelesen-Zähler aller Chats. Das Messenger Portal ab 1.5.14 zeigt damit den echten Stand an

## [1.8.16] - 2026-11-28
- Neu: Die Chatliste zeigt pro Chat eine Bubble mit der Zahl ungelesener Nachrichten statt nur eines Punkts. Der Zähler liegt auf dem Server, bleibt also nach Neuladen und auf anderen Geräten erhalten, und wird beim Öffnen des Chats sowie beim Lesen am Handy zurückgesetzt

## [1.8.15] - 2026-11-24
- Behoben: Build schlug fehl, weil Alpine `python3` auf 3.14.10-r2 angehoben hat und die fest eingetragene Fassung r1 nicht mehr ausliefert

## [1.8.14] - 2026-11-24
- Neu: `/api/last-received` liefert zusätzlich `seq`, eine laufende Nummer der eingegangenen Nachrichten (gespeichert in `/config/received_seq.json`). Damit zeigt das Messenger Portal ab 1.5.13 die Zahl ungelesener Nachrichten an

## [1.8.13.1] - 2026-11-23
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.13] - 2026-11-10
- Neu: HA-Benachrichtigungen folgen der in Home Assistant eingestellten Sprache (Deutsch, Englisch, Spanisch; andere Sprachen erhalten Englisch). Betrifft „Neue Nachricht“ im Datenschutzmodus und den Foto-Platzhalter. Kann die Sprache nicht abgefragt werden, bleibt es bei Deutsch (#510)

## [1.8.12] - 2026-11-10
- Fix: restliche fest deutsche Texte der Oberfläche übersetzt (DE/EN/ES): Weiterleiten-Dialog, Schließen im Kontakt-Dialog, Passwortfeld beim Login, Tooltips (Zurück, Treffer vor/zurück, Anhang entfernen, Video von Disk löschen, Chat neu laden, Nachrichten löschen), Platzhalter der Nachrichtensuche, des Befehlsdialogs und der Konsole (#510)

## [1.8.11] - 2026-11-10
- Fix: „Mein Status“ blieb auf Deutsch, wenn die Oberfläche auf Spanisch stand. Der Story-Editor ist jetzt ebenfalls auf Spanisch (#510)

## [1.8.10] - 2026-11-10
- Neu: Weboberfläche auf Spanisch (#510). Der Sprachknopf schaltet jetzt DE → EN → ES, spanische Browser starten direkt auf Spanisch; Datumsformate und HTML-Export ebenfalls auf Spanisch
- Fix: einige Texte waren fest auf Deutsch und erschienen auch in der englischen Oberfläche (Sprachnachricht/Foto-Platzhalter, Weiterleiten/Antworten-Tooltips, Fehlermeldung beim Video-Download, Speicher-Tooltip)

## [1.8.9] - 2026-11-10
- Neu: spanische Übersetzung der Add-on-Optionen (`translations/es.yaml`), beigesteuert von @DIAZGZA (#508)

## [1.8.8.2] - 2026-11-09
- Abhängigkeit aktualisiert: teleproto 1.232.0 → 1.232.1

## [1.8.8.1] - 2026-11-09
- Abhängigkeit aktualisiert: express-rate-limit 8.7.2 → 8.7.3

## [1.8.8] - 2026-11-03
- Sicherheit: qs 6.16.0 → 6.17.1 (GHSA-6pq8-jhm2-2vcw) per override angehoben

## [1.8.7] - 2026-11-02
- Build: python3-Pin auf 3.14.10-r1 angehoben. Alpine 3.24 hat 3.14.8-r0 entfernt, der Image-Build brach bei `apk add` ab

## [1.8.6.1] - 2026-11-02
- Abhängigkeit aktualisiert: express-rate-limit 8.7.1 → 8.7.2

## [1.8.6] - 2026-10-27
- Build: Basis-Image fest auf Alpine 3.24 (`node:lts-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [1.8.5.1] - 2026-10-26
- Abhängigkeit aktualisiert: teleproto 1.230.1 → 1.232.0

## [1.8.5] - 2026-10-24
- Build: Das Image installiert die Abhängigkeiten jetzt exakt aus `package-lock.json` (`npm ci`). Bisher wurde nur `package.json` ins Image kopiert und das Lockfile beim Build ignoriert

## [1.8.4.5] - 2026-10-24

chore(deps): bump body-parser from 2.3.0 to 2.4.0 in /telegram
chore(deps): bump body-parser from 2.3.0 to 2.4.0 in /telegram


## [1.8.4.4] - 2026-10-24

- Abhängigkeit aktualisiert: multer 2.4.0 → 2.5.0

## [1.8.4.3] - 2026-10-24

- Abhängigkeit aktualisiert: body-parser 2.3.0 → 2.4.0

## [1.8.4.2] - 2026-10-24

chore(deps): bump ip-address from 10.7.2 to 10.7.4 in /telegram


## [1.8.4.2] - 2026-10-24
- Abhängigkeit aktualisiert: ip-address 10.7.2 → 10.7.4

## [1.8.4.1] - 2026-10-23
- Abhängigkeit aktualisiert: teleproto 1.230.0 → 1.230.1

## [1.8.4] - 2026-10-18
- Geändert: **Schnelles Löschen jetzt mit Strg+Shift+Rechtsklick statt Strg+Rechtsklick**, damit es nicht versehentlich passiert. Auf dem Mac Cmd+Shift+Rechtsklick

## [1.8.3] - 2026-10-17
- Story-Editor: gemeinsame Datei mit dem Signal-Add-on aktualisiert (Text-Storys in der Liste laufender Storys mit „Aa“ statt Kamera); für Telegram ohne sichtbare Änderung

## [1.8.2] - 2026-10-17
- Neu: **Zuletzt online** im Chat-Kopf unter dem Namen, wie beim WhatsApp-Add-on: „online“, „zuletzt online heute um 14:05“ bzw. gestern/Datum. Wer die genaue Zeit verbirgt, erscheint wie in der Telegram-App grob als „kürzlich“, „innerhalb einer Woche“ oder „innerhalb eines Monats“. Nur bei Personen, nicht bei Gruppen, Kanälen und Bots. Änderungen kommen live von Telegram, spätestens jede Minute wird nachgefragt, solange der Chat offen ist
- Fix: Der Story-Knopf aus 1.8.0 erschien nicht. Die Seiten-Route leitete die Anfrage nach dem Editor-Skript (`mystatus.js`) auf die Startseite um; die Route steht jetzt davor

## [1.8.1] - 2026-10-17
- CodeQL #269 behoben: Die Datenschutz- und Story-Sichtbarkeits-Auswahl schlug den Wert aus der Anfrage in einem gewöhnlichen Objekt nach – ein Wert wie `constructor` wäre durchgerutscht und hätte eine fremde Funktion aufgerufen. Jetzt über eine feste Liste (`Map`)
- CodeQL #267/#268 behoben: Die Vorschau im Story-Editor hängte die gewählte Datei als Adresse an ein Bild-/Videoelement (CodeQL `js/xss-through-dom`). Bilder werden jetzt auf eine Zeichenfläche gemalt, Videos laufen über eine eigene Kopie mit festem Videotyp

## [1.8.0] - 2026-10-17
- Neu: **Meine Story** – Knopf mit dem Kreis in der Kopfzeile öffnet einen Editor wie beim WhatsApp-Add-on:
  - **Text**: Text mit Hintergrundfarbe und Schrift; wird im Browser als Bild gemalt, weil Telegram keine reinen Text-Storys kennt
  - **Bild / Video**: mit Bildunterschrift; Videos bis 60 Sekunden (Länge und Format liest der Browser aus)
  - **Sichtbar für**: Meine Kontakte, Alle oder Enge Freunde
  - **Vorlagen**: Entwürfe mit Text, Farbe, Schrift und Bild speichern und wieder laden
  - **Profil**: Vor-, Nachname und Bio ändern; laufende Storys mit Aufrufen sehen, Text ändern, löschen
  - **Datenschutz**: Telefonnummer, Zuletzt online, Profilbild, Bio, Weiterleitungen, Anrufe und Gruppen-Einladungen auf Alle / Kontakte / Niemand stellen. Ausnahmen für einzelne Personen oder Gruppen bleiben erhalten
- Fehler von Telegram werden mit ihrem Code gemeldet (z. B. `STORIES_TOO_MUCH`), alles andere nur im Log

## [1.7.31] - 2026-10-17
- Neu: **Eigene Story posten** über `POST /api/my-status/media` (Bild, optional mit Bildunterschrift, sichtbar für Kontakte). Genutzt von „Senden an → Mein Status“ im MessengerPortal. Videos gehen noch nicht, weil Telegram dafür Länge und Abmessungen verlangt

## [1.7.30] - 2026-10-16
- Neu: **Inline-Code per Klick kopieren.** Ein Klick auf einen Befehl in einer Nachricht (Inline-Code) legt ihn in die Zwischenablage; er leuchtet kurz grün mit Haken. Ist im Text etwas markiert, wird nicht kopiert, damit Markieren weiter geht. Code-Blöcke hatten schon ihren Kopieren-Button

## [1.7.29] - 2026-10-16
- Fix: **Unnötige Schreiblast.** Die Chatliste wird jede Minute von Telegram abgeglichen, danach wurden `chats.json` und `messages.json` jedes Mal komplett neu geschrieben, auch ohne Änderung. Gemessen auf dem Produktivsystem: 18,6 MB in zwei Minuten bei 3,7 MB `messages.json`, rund 13 GB am Tag. Jetzt wird nur noch geschrieben, wenn sich Name oder Typ eines Chats geändert hat oder ein neuer dazukam

## [1.7.28.2] - 2026-10-13
- Abhängigkeiten aktualisiert: express 5.2.1 → 5.3.0, teleproto 1.229.2 → 1.230.0

## [1.7.28.1] - 2026-10-10
- Abhängigkeiten aktualisiert: teleproto 1.229.1 → 1.229.2, express-rate-limit 8.7.0 → 8.7.1

## [1.7.28] - 2026-10-10
- Sicherheit: **proxy-addr 2.0.7 → 2.0.8** (Dependabot-Alarm #55, kritisch). Über ein IPv4-in-IPv6-Vertrauensnetz ließ sich die Absender-IP fälschen. proxy-addr kommt indirekt über express

## [1.7.27.1] - 2026-10-06
- Abhängigkeit aktualisiert: teleproto 1.229.0 → 1.229.1

## [1.7.27] - 2026-10-04
- Fix: **Chatliste zeigt nach dem Löschen der letzten Nachricht nicht mehr deren Text an.** Die Vorschau blieb auf der gelöschten Nachricht stehen. Jetzt springt sie auf die Nachricht, die danach die letzte ist, samt deren Uhrzeit. Gilt für Strg+Rechtsklick und den Löschmodus

## [1.7.26] - 2026-10-04
- Geändert: **Schnelles Löschen jetzt mit Strg+Rechtsklick statt Shift+Rechtsklick.** Mit Shift hat der Browser dabei jedes Mal Text markiert. Auf dem Mac geht auch Cmd+Rechtsklick
- Neu: **Löscheffekt wie in der Telegram-App.** Die Nachricht zerfällt von links nach rechts zu Staub, danach schließt sich die Lücke im Verlauf weich. Mit der Systemeinstellung „Bewegung reduzieren“ wird sie nur kurz ausgeblendet. Schlägt das Löschen fehl, erscheint die Nachricht wieder

## [1.7.25] - 2026-10-04
- Neu: **Einzelne Nachricht per Shift+Rechtsklick löschen.** Shift gedrückt halten und mit der rechten Maustaste auf eine Nachricht klicken löscht sie sofort, ohne Löschmodus und ohne Rückfrage. Die Nachricht wird während des Löschens blass dargestellt. Ein normaler Rechtsklick öffnet weiterhin das Browsermenü (z. B. zum Kopieren)

## [1.7.24] - 2026-10-03
- Neu: **Eigene Befehle pro Chat.** Das `/`-Menü zeigt jetzt drei Abschnitte: **★ eigene Befehle**, **↺ zuletzt gesendete Befehle** und wie bisher die Befehle, die der Bot selbst meldet. Eigene Befehle dürfen Parameter enthalten (z. B. `/update litellm -y`), haben eine Beschreibung und werden entweder sofort gesendet oder nur ins Eingabefeld eingefügt, damit du vor dem Senden noch etwas ergänzen kannst. Anlegen über „＋ Eigenen Befehl anlegen…“ am Ende der Liste oder über ☆ an einem zuletzt gesendeten Befehl; bearbeiten und löschen über ✎. Die Suche beim Tippen findet auch Treffer in der Beschreibung
- Der Verlauf merkt sich automatisch die zuletzt gesendeten Befehle (auch aus der Telegram-App am Handy) und zeigt bis zu 8 davon. Befehle, die der Bot schon selbst im Menü anbietet, und angeheftete Befehle erscheinen dort nicht doppelt; ✕ entfernt einen Eintrag
- Gespeichert wird auf dem Server in `/config/custom_commands.json`, damit alle Geräte dieselben Befehle sehen. Der `/`-Knopf ist jetzt in jedem Chat sichtbar (blass, solange es noch keine Befehle gibt)

## [1.7.23] - 2026-10-03
- Neu: **Telegram-Formatierung wird angezeigt.** Codeblöcke erscheinen wie in der Telegram-App als abgesetzter Kasten in Monospace-Schrift, mit Sprache in der Kopfzeile (z. B. „Bash") und einem Knopf „Code kopieren". Außerdem werden Inline-Code, **fett**, *kursiv*, unterstrichen, durchgestrichen, Textlinks, Zitate und Spoiler (Antippen zum Aufdecken) dargestellt. Bisher kam nur der reine Text an. Gilt für neu empfangene oder neu geladene Nachrichten; ältere Nachrichten im Cache erhalten die Formatierung nach „Chat neu laden"

## [1.7.22] - 2026-10-03
- Fix: **Gelöschte Nachrichten tauchen bei aktivem Auto-Neuladen nicht mehr wieder auf.** Lief das automatische Neuladen gerade, während Nachrichten gelöscht wurden (Löschmodus oder „Chat leeren"), konnte die Antwort von Telegram noch den Stand vor dem Löschen enthalten. Die gelöschten Nachrichten erschienen dann wieder im Chat und blieben im Cache, obwohl sie in Telegram schon weg waren. Jetzt pausiert das Auto-Neuladen während des Löschens, ein bereits laufendes Neuladen verwirft sein veraltetes Ergebnis, und der Server filtert kürzlich gelöschte Nachrichten aus jedem Neuladen heraus

## [1.7.21] - 2026-10-02
- README: REST-API-Beispiele auf Port **17788** mit Token umgestellt (`curl`, `rest_command` samt `secrets.yaml`), Optionen `api_enabled` und `api_token` in der Konfigurationstabelle ergaenzt. Die README zeigte noch den seit 1.7.7 geschlossenen Port 17778 ohne Anmeldung

## [1.7.20] - 2026-10-01
- Fix: **Automatisches Neuladen gilt jetzt auf allen Geraeten.** Der eingerastete Zustand des Knopfs „Chat neu laden" wurde in 1.7.19 nur im jeweiligen Browser gemerkt; auf einem anderen Geraet (oder in der HA-App) war der Knopf nicht eingedrueckt. Der Zustand liegt jetzt auf dem Server (`/config/auto_reload.json`) und wird alle 10 Sekunden sowie beim Zurueckholen des Tabs abgeglichen. Das Neuladen selbst laeuft weiterhin in jedem Geraet, das den Chat gerade offen hat. Im Browser gemerkte Einstellungen aus 1.7.19 werden verworfen und muessen einmal neu eingerastet werden

## [1.7.19] - 2026-10-01
- Feature: **Automatisches Neuladen pro Chat.** Rechtsklick (am Handy: lange druecken) auf den Knopf „Chat neu laden" rastet ihn ein: der offene Chat wird dann alle 10 Sekunden komplett neu von Telegram geladen. Erneuter Rechtsklick schaltet es wieder aus. Die Einstellung gilt pro Chat und wird im Browser gemerkt. Pausiert, solange der Tab im Hintergrund ist, der Loeschmodus aktiv ist oder weiter oben im Verlauf gelesen wird

## [1.7.18] - 2026-10-01
- Fix: **Bot-Buttons waren ausgegraut und nicht klickbar.** teleproto liefert Inline-Buttons im neuen Layer-Format (`KeyboardInlineButton` mit Untertyp `InlineButtonTypeCallback`/`InlineButtonTypeUrl`), 1.7.17 erkannte nur die alten Klassennamen. Jetzt werden beide Formate ausgewertet; zusaetzlich werden Kopier-Buttons (`InlineButtonTypeCopy`) unterstuetzt
- Bereits gespeicherte Nachrichten bekommen ihre Buttons beim Nachladen (Knopf „Alle Chats nachladen") neu zugeordnet

## [1.7.17] - 2026-10-01
- Feature: **Bot-Buttons unter Nachrichten.** Inline-Tastaturen von Bots (z. B. Freigabe-Abfragen von Hermes mit „Approve", „Approve Always", „Deny") werden jetzt unter der Nachricht angezeigt und sind klickbar; der Klick geht als Callback an den Bot, eine Antwort des Bots erscheint als Hinweis. URL-Buttons oeffnen den Link in einem neuen Tab, Antwort-Tastaturen senden den Button-Text. Nicht unterstuetzte Button-Typen werden ausgegraut angezeigt
- Fix: **Bearbeitete Nachrichten werden uebernommen.** `UpdateEditMessage`/`UpdateEditChannelMessage` aktualisieren Text und Buttons im Cache; bisher blieb bei Bots, die ihre Antwort schrittweise per Bearbeiten aufbauen oder Buttons nachtraeglich einfuegen/entfernen, der erste Stand stehen
- Neuer Endpoint `POST /api/bot-callback` (`{ msgId, row, col }`, liefert `{ success, message, alert, url }`)

## [1.7.16] - 2026-09-30
- Feature: **Chat leeren.** Neuer Papierkorb-Knopf im Chat-Kopf loescht nach Rueckfrage dauerhaft alle Nachrichten des Chats ausser der neuesten, auch in Telegram (`revoke`, also soweit Telegram es zulaesst fuer beide Seiten). In Kanaelen und Supergruppen ohne Adminrechte werden nur die eigenen Nachrichten geloescht. Lokale Medien der geloeschten Nachrichten werden mit entfernt
- Neuer Endpoint `POST /api/clear-chat/:chatId` (liefert `{ success, deleted, onlyOwn }`)

## [1.7.15] - 2026-09-30
- Fix: **Umbenannte Chats behalten nicht mehr den alten Namen.** Bereits bekannte Chats (Bots, Kontakte, Gruppen, Kanaele) uebernehmen beim Dialog-Abgleich nach Start oder Reconnect den aktuellen Namen aus Telegram; bisher blieb der gespeicherte alte Name in der Chatliste dauerhaft stehen

## [1.7.14] - 2026-09-30
- Feature: **Bot-Befehle wie in der Telegram-App.** In Chats mit Bots (und in Gruppen mit Bots) erscheint links neben dem Eingabefeld ein `/`-Knopf. Er oder ein `/` am Anfang der Eingabe oeffnet die Liste der Befehle mit Beschreibung; weiteres Tippen filtert. Klick oder Enter sendet den Befehl sofort, Tab uebernimmt ihn ins Eingabefeld (fuer Befehle mit Parametern), Pfeiltasten waehlen, Esc schliesst
- Neuer Endpoint `GET /api/bot-commands/:chatId` (liefert `{ commands: [{ command, description }] }`, 10 Minuten gecacht)

## [1.7.13] - 2026-09-30
- Feature: **„tippt …" im Chat-Kopf.** Tippt jemand im offenen Chat (auch Bots per `sendChatAction`), zeigt der Kopf statt der Statistikzeile „tippt …" mit animierten Punkten, in Gruppen mit Namen („Max tippt …", „Max und Anna tippen …"). Ausgewertet werden `UpdateUserTyping`, `UpdateChatUserTyping` und `UpdateChannelUserTyping`; die Anzeige verschwindet bei Abbruch oder 6 s nach dem letzten Update
- Neuer Endpoint `GET /api/typing/:chatId` (liefert `{ typing, names }`)

## [1.7.12] - 2026-09-29

chore(deps): bump ip-address from 10.3.1 to 10.7.2 in /telegram


## [1.7.11] - 2026-09-24
- Abhaengigkeiten: **express 4 → 5.2.1**, **express-rate-limit 7 → 8.7.0**, multer 2.3.0 → 2.4.0
- Express 5: Catch-all-Route von `'*'` auf `'/{*splat}'` umgestellt (neue Pfadsyntax); `req.body` ohne JSON-Body wird wie unter Express 4 zu `{}`

## [1.7.10] - 2026-09-23
- Feature: **Alle Chats auf einmal nachladen.** Neuer Button in der Kopfleiste (Pfeil mit `*`, immer sichtbar) holt fuer jeden Chat die letzten 100 Nachrichten und ergaenzt, was fehlt — bisher ging das nur Chat fuer Chat. Anders als der Einzel-Button leert er den Cache nicht. Waehrend des Laufs dreht sich das Symbol, am Ende meldet ein Hinweis, wie viele Nachrichten dazugekommen sind. Ein zweiter Klick waehrend des Laufs wird abgewiesen
- Neuer Endpoint `POST /api/refresh-all` (liefert `{ chats, added }`)

## [1.7.9] - 2026-09-23
- Fix: **Nach einem Verbindungsabbruch hing das Add-on in „Waiting for SMS/app code...".** Der Auto-Retry rief `client.start()` erneut auf. teleproto prueft dort die Session mit `checkAuthorization()`, das jeden Fehler verschluckt — ein Netzwerkfehler (`Disconnected from dc 2`) sah deshalb aus wie „nicht angemeldet" und startete den SMS-Login, der dann ohne Ende auf einen Code wartete. Mit gespeicherter Session prueft das Add-on jetzt selbst per `updates.GetState`: Netzwerkfehler gehen zurueck in den Auto-Retry, nur echte Auth-Fehler (`AUTH_KEY_UNREGISTERED`, `SESSION_REVOKED` u. a.) fuehren in den Login
- Fix: **Die Event-Handler wurden bei jedem Auto-Retry erneut registriert.** Jetzt nur noch einmal
- Feature: **Verpasste Nachrichten werden automatisch nachgeladen.** Was waehrend eines Ausfalls oder Neustarts ankam, lieferte kein Update-Event nach — jeder Chat musste einzeln per Button aktualisiert werden. Beim Laden der Dialoge (Start, Reconnect, jede Minute) wird jetzt die letzte Nachricht jedes Dialogs mit dem Cache verglichen; liegt sie dahinter, werden die letzten 100 Nachrichten des Chats im Hintergrund geholt
- teleproto auf ^1.229.0

## [1.7.8.1] - 2026-09-09

chore(deps): Bump multer from 2.2.0 to 2.3.0 in /telegram


## [1.7.8] - 2026-09-03
- **Sicherheitsupdate: qs auf 6.16.0.** Schliesst CVE-2026-82562 (GHSA-x5fp-wj9c-mxmx, mittel) — beim Parsen von Bracket-Keys mit Kommagruppen liess sich das `arrayLimit` umgehen
- qs kommt nicht direkt aus der `package.json`, sondern ueber `express` und `body-parser`. Beide pinnen `~6.15.1`, lassen 6.16.0 also nicht zu. Der Dependabot-Vorschlag haette deshalb `express` von 4.22.2 auf 5.2.1 gehoben — ein Major-Wechsel, der das Add-on beim Start zerlegt haette: Express 5 nutzt path-to-regexp v8, und die Catch-all-Route `app.get('*')` wirft dort schon beim Registrieren
- Stattdessen erzwingt jetzt ein `overrides`-Eintrag in der `package.json` qs `^6.16.0`. Express bleibt auf 4.22.2, die Route bleibt wie sie ist

## [1.7.7] - 2026-08-29
- **REST-API auf eigenem Port mit Token-Pflicht.** Neue Optionen `api_enabled` (Standard: aus) und `api_token` starten einen zweiten Listener auf **17788**, der ausschliesslich `/api/*` bedient und jeden Aufruf ohne `Authorization: Bearer <Token>` mit `401` abweist
- **Breaking Change: Port 17778 wird nicht mehr veroeffentlicht.** Er gab Weboberflaeche und REST-API ohne jede Anmeldung an das ganze LAN heraus — wer die Adresse kannte, konnte mitlesen und senden. Beides liegt auf demselben Express-Server, und der UI-Port kann keinen Token verlangen: die Oberflaeche ruft ihre eigenen `/api/`-Routen aus dem Browser auf. Sein Schutz kann deshalb nur sein, ihn nicht freizugeben
- **Unveraendert erreichbar:** die Oberflaeche ueber das HA-Panel (Ingress, Anmeldung durch Home Assistant) und ueber das MessengerPortal, das das Add-on seit **1.2.20** ueber seinen Container-Namen anspricht und den Host-Port nicht mehr braucht
- **Was bricht:** alles, was `http://<HA-IP>:17778/api/...` oder `http://localhost:17778/api/...` aufruft. Umstellen auf **17788** mit Token; Beispiele stehen in DOCS.md. Wer 17778 unbedingt braucht, kann das Mapping unter *Netzwerk* von Hand wieder eintragen — dann aber wieder ohne Passwort fuer jedes Geraet im Netz
- Die Weboberflaeche wird ueber 17788 auch mit gueltigem Token **nicht** ausgeliefert (`404`) — sonst waere der Port ein zweiter, gleichwertiger Weg auf alles. Ist `api_enabled` an, aber kein Token gesetzt, startet der Port gar nicht
- Der Vergleich laeuft ueber `crypto.timingSafeEqual` statt `===`, damit die Laufzeit den Token nicht verraet. Abgewiesene Zugriffe landen mit Pfad und IP als WARN in der Konsole des Add-ons
- Der Watchdog laeuft jetzt ueber `tcp://[HOST]:17778` statt `tcp://[HOST]:[PORT:17778]`. Die alte Form loeste den **Host**-Port auf und waere ohne Mapping ins Leere gelaufen — das Add-on haette sich selbst als tot gemeldet und im Kreis neu gestartet
- `test-api.ps1` spricht jetzt 17788 an und schickt den Token mit. Er steht **nicht** im Skript — es liest `$env:TELEGRAM_API_TOKEN` oder fragt beim Start danach; Host und Port lassen sich ueber `TELEGRAM_HOST` und `TELEGRAM_API_PORT` uebersteuern
- Gleiches Muster wie im WhatsApp-Add-on ab 1.8.31

## [1.7.6] - 2026-08-28
- Fix: **In der Konsole fehlte bei vielen Zeilen die Uhrzeit.** Die still protokollierten Debug-Zeilen (`API GET …`) trugen keinen Zeitstempel, die echten Konsolenzeilen schon — jetzt haben alle einen, und zwar in Ortszeit statt UTC
- Feature: **Filter in der Konsole.** Vier Schalter fuer ERROR, WARN, INFO und DEBUG blenden Ebenen aus, ein Textfeld filtert zusaetzlich nach Inhalt. Der Zaehler rechts zeigt „sichtbar/gesamt". Ein Filterwechsel wirkt auch auf bereits eingetroffene Zeilen, weil die letzten 1500 Meldungen im Browser vorgehalten werden. Die Auswahl der Ebenen bleibt ueber einen Seitenwechsel hinweg erhalten
- Gleiche Funktion wie im WhatsApp-Add-on ab 1.8.0

## [1.7.5] - 2026-08-25
- Fix: **Netzwerk-Aussetzer heilen sich jetzt von selbst.** Fiel die Verbindung zu Telegram mit einem Netzwerkfehler aus (z. B. `connect ENETUNREACH 149.154.167.50:443`), blieb das Add-on dauerhaft im Status `error` stehen und wartete auf einen manuellen Klick auf „Erneut verbinden". Ein neuer Auto-Retry-Timer prüft alle 10 Sekunden, ob der letzte Fehler ein Netzwerkfehler war (ENETUNREACH, EHOSTUNREACH, ECONNRESET, ETIMEDOUT, EAI_AGAIN, Timeout u. a.), und startet dann selbstständig einen neuen Verbindungsversuch mit exponentiellem Backoff (15 s, 30 s, 60 s … max. 5 Minuten). Nach erfolgreicher Verbindung wird der Backoff zurückgesetzt. Auth- und Konfigurationsfehler (falscher Code, fehlende `api_id`) werden bewusst **nicht** wiederholt, ebenso wenig wird erneut versucht, solange auf Code oder 2FA-Passwort gewartet wird

## [1.7.4] - 2026-08-13
- Neu: **Gesendete Nachrichten erscheinen sofort in der Chat-Ansicht** (optimistisches Rendern). Bisher wurde die Bubble erst gezeichnet, nachdem `client.sendMessage()` samt Telegram-Roundtrip fertig war und `loadMessages()` neu geladen hatte — je nach Verbindung mehrere Sekunden Verzögerung. Jetzt legt `sendMsg()` die Nachricht direkt in eine chatbezogene Pending-Liste (`_pendingSend`), die `renderMessages()` ausgegraut (55 % Deckkraft, 🕓 statt Häkchen, keine Antworten-/Weiterleiten-Buttons) ans Ende der Liste hängt; das Eingabefeld wird sofort geleert. Nach der Server-Antwort wird der Eintrag entfernt und die echte Nachricht per `loadMessages(chatId, true)` nachgeladen. Schlägt der Versand fehl, verschwindet der Platzhalter und der Text landet wieder im Eingabefeld. Gilt für normale Nachrichten und Antworten (inkl. Zitat-Block); Medienversand unverändert

## [1.7.3] - 2026-07-31
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## [1.7.2] - 2026-07-29
- Aufräumen: Verbliebene "GramJS"-Log-Labels (Keep-alive, downloadMedia, getMessages, msg-Debug) auf "teleproto" korrigiert — rein kosmetisch, keine Funktionsänderung

## [1.7.1] - 2026-07-29
- Fix: Add-on crashte beim Start mit `Cannot find module './node_modules/telegram/package.json'` — die 1.7.0-Migration hatte einen direkten Pfad-Require für die Versionsanzeige übersehen (nicht über das übliche `require('telegram...')`-Muster gefunden). Jetzt auf `teleproto` korrigiert

## [1.7.0] - 2026-07-29
- Migration: GramJS (npm-Paket `telegram`) ist EOL — Wechsel auf den aktiv gepflegten Fork **teleproto** (`sanyok12345/teleproto`). Bestehende Sessions bleiben gültig (Legacy-Sessionformat wird automatisch erkannt), keine Neuanmeldung nötig. Nur Paketname/Imports geändert, keine Verhaltensänderung

## [1.6.23] - 2026-07-09
- Fix: Add-on beendete sich bei jedem Stop/Update mit **Exit 137** (Hard-Kill nach Timeout) — der Node-Prozess lief ohne eigenes Init-System als PID 1 im Container, wodurch der Kernel das SIGTERM des Supervisors stillschweigend ignorierte. Jetzt `init: true` in `config.yaml` sowie ein expliziter `SIGTERM`/`SIGINT`-Handler in `server.js`, der ausstehende Speichervorgänge (Chats/Nachrichten) sofort flusht, die Telegram-Verbindung sauber trennt (`client.disconnect()`) und sich danach mit Exit 0 beendet

## [1.6.22] - 2026-06-29
- Neu: **Emoji-Picker mit Kategorien wie auf dem Handy** — über 1000 Emojis in 8 Kategorie-Tabs (Smileys & Personen, Tiere & Natur, Essen & Trinken, Aktivitäten, Reisen & Orte, Objekte, Symbole, Flaggen), ein **Suchfeld** (deutsch/englisch, z.B. „herz" oder „laugh") und eine **„Zuletzt verwendet"**-Leiste, die die eigenen Emojis merkt (im Browser gespeichert). Ersetzt die bisherige flache Liste mit ~170 Emojis

## [1.6.21] - 2026-06-26
- Suche: Die Nachrichtensuche durchsucht jetzt den **gesamten gecachten Verlauf** serverseitig (neuer Endpoint `/api/search`), nicht mehr nur die geladenen Bubbles — wichtig seit der Pagination. Ein Klick bzw. ▲▼ springt zum Treffer; liegt er außerhalb des aktuellen Fensters, wird automatisch ein Verlauf-Fenster um ihn geladen und hervorgehoben. Schließen der Suche kehrt zum Live-Modus zurück. Während der Verlauf-Ansicht pausiert der Live-Poll, damit das Fenster nicht überschrieben wird

## [1.6.20] - 2026-06-26
- Performance: Große Chats (tausende Nachrichten) öffnen jetzt sofort — der Server sendet initial nur die **neuesten 60** Nachrichten statt der kompletten Liste, das Frontend rendert also nicht mehr tausende Bubbles auf einmal (kein Spinner/Ruckeln mehr). Ältere Nachrichten werden beim **Hochscrollen** automatisch aus dem Cache nachgeladen und vorne angefügt, ohne die Scrollposition zu verlieren. Neue/geänderte Nachrichten im sichtbaren Bereich werden weiterhin live aktualisiert, bereits nachgeladene ältere bleiben erhalten

## [1.6.19] - 2026-06-26
- UX: Beim Chat-Wechsel wird das Chatfenster jetzt sofort geleert und die gecachten Nachrichten praktisch ohne Verzögerung angezeigt — vorher blieb der vorherige Chat stehen, bis der (bei Erstöffnung mehrere Sekunden dauernde) Live-Telegram-Fetch zurückkam. Ein Lade-Spinner erscheint nur noch, wenn wirklich nichts gecacht ist und der Server live von Telegram holt (>200 ms)

## [1.6.18] - 2026-06-26
- Fix: Zwei `express-rate-limit`-ValidationErrors im Log behoben — der globale Limiter für schreibende Requests wird jetzt **einmal beim Start** erzeugt statt pro Request (`ERR_ERL_CREATED_IN_REQUEST_HANDLER`), und `trust proxy` ist auf `1` gesetzt, da das Add-on hinter dem HA-Ingress-Reverse-Proxy läuft (`ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`)

## [1.6.17] - 2026-06-26
- Performance: Polling pausiert, wenn der Browser-Tab im Hintergrund ist (`document.hidden`) — Status (2 s) und Chat-Liste/Nachrichten (5 s) laufen nicht mehr 24/7 weiter; beim Zurückkehren wird sofort aktualisiert (`visibilitychange` zieht Status + Chats nach)
- Performance: `/api/storage` cacht das Ergebnis 15 s — der rekursive Verzeichnis-Scan blockiert den Event-Loop nicht mehr
- Watchdog: Supervisor startet das Add-on bei nicht erreichbarem Port automatisch neu (`watchdog: tcp://[HOST]:[PORT:17778]`)
- Media-Responses mit `Cache-Control: immutable` (Dateiname ist über die stabile Message-ID eindeutig)

## [1.6.16] - 2026-06-23
- HA-Benachrichtigungen: kein manueller `ha_token` mehr nötig — das Add-on nutzt jetzt `homeassistant_api` und den automatisch vom Supervisor bereitgestellten Token (wie MyPage). Option `ha_token` entfernt, Aufrufe laufen über `http://supervisor/core/api`
- AppArmor-Profil hinzugefügt (`telegram_addon`)

## [1.6.15] - 2026-06-10
- UI: Foto-Bubble auf max-width 280px begrenzt, Bild füllt Bubble-Breite (width:100%) — einheitlich mit WhatsApp und Signal

## [1.6.14] - 2026-06-10
- Fix: Häkchen-Update jetzt In-Place (kein Re-Render) — nur ackKey im Fingerprint geändert → updateAckMarksInPlace() aktualisiert nur .bubble-time, Video/Audio-Wiedergabe wird nicht unterbrochen

## [1.6.13] - 2026-06-10
- Fix: Häkchen (✓ ✓✓) aktualisieren sich jetzt sofort — ACK-Summe im msgFingerprint; Re-Render wird ausgelöst sobald sich ein Lesestatus ändert

## [1.6.12] - 2026-06-10
- UI: Foto-Thumbnail auf max 200×200px verkleinert (war 320×400); einheitlich mit WhatsApp und Signal

## [1.6.11] - 2026-06-10
- fix: Export-HTML-Button nutzt jetzt Download-Pfeil-Icon wie WhatsApp (statt Datenbank-Icon)

## [1.6.10] - 2026-06-10
- fix: Storage-Anzeige nutzt jetzt SVG-Icon statt 💾-Emoji (wie WhatsApp)

---

## [1.6.9] - 2026-06-10
- fix: Chat-Header-Buttons (Suche, Export, Löschen) auf einheitlichen Stil angeglichen — gleiche Border, Farbe und Padding wie WhatsApp

---

## [1.6.8] - 2026-06-10
- UI: Alle Emoji-Icons (🎬 🗑️ ↺ ↑↓ 🌐 💾 ✕ 😊 📎 📄 ↪ ↩) durch konsistente SVG-Icons ersetzt
- Feature: Nachrichtensuche in Chats — Suchleiste im Chat-Header mit Vorwärts-/Rückwärts-Navigation und Highlight

---

## [1.6.7] - 2026-06-07

### Security
- Format-String: `chatId` aus `console.error` in `fetchMessages` entfernt (CodeQL: js/tainted-format-string #73)

---

## [1.6.6] - 2026-06-07

### Security
- Globaler Rate-Limiter (200 Req/min) für alle API-Endpunkte via `app.use()` (CodeQL: Missing rate limiting #83, #65)

---

## [1.6.5] - 2026-06-07

### Security
- `express-rate-limit` statt eigener Implementierung: CodeQL-erkannte Rate-Limiting-Lösung (#113, #114)

---

## [1.6.4] - 2026-06-07

### Security
- Rate Limiting für `/api/delete-video`, `/api/messages/:chatId/:msgId` (DELETE) und `/api/cleanup-media` eingebaut: verhindert Missbrauch destruktiver Endpunkte (CodeQL: Missing rate limiting)

---

## [1.6.3] - 2026-06-07

### Security
- Path-Traversal-Schwachstelle in `/api/media/:filename` behoben: `path.resolve()` + Boundary-Check (CodeQL: Uncontrolled data used in path expression)
- `path`-Modul importiert

---

## [1.6.2] - 2026-06-07

### Security
- `multer` von `^1.4.5-lts.1` auf `^2.1.1` aktualisiert — behebt Denial-of-Service-Schwachstelle durch unkontrollierte Rekursion beim Parsen von Feldnamen

---

## [1.6.1] - 2026-06-07
### Added
- Disconnect-Erkennung: `visibilitychange` (Tab/Laptop-Aufklappen), `online`/`offline`-Events, `navigator.onLine`-Check beim Start
- Offline-Banner: abdunkelndes Overlay mit animiertem 📡, i18n (DE/EN via LANG-Objekt + `data-i18n`) und „Neu laden"-Button

## [1.6.0] - 2026-06-06
### Added
- Sprachnachrichten: Download als .ogg, abspielbarer Audio-Player im Chat (erfordert `download_media: true`)
- Video-Support: Auto-Download bei Neueingängen, On-Demand per Klick auf 📹-Platzhalter, 🗑️-Button, Optionen `video_max_mb` + `media_max_mb`
- Album-Fotos (gleiche groupedId) als kompaktes Foto-Grid (140×140 px) in einer Bubble
- Profilbilder als echte Avatare (auch für Gruppen, Kanäle, Bots); Klick → Kontaktinfo-Modal mit Foto, Name, @username, Telefon, Bio
- Nachrichten weiterleiten (↪ Forward-Modal mit Suchfeld) und beantworten (↩ Zitat-Block in der Bubble)
- Multi-Select-Löschmodus: ✕-Button in der Toolbar, Batch-Löschen mit Bestätigungsdialog (DE/EN)
- Dark/Light-Mode-Toggle (☀️/🌙) im Header
- In-App Console: Doppelklick auf „Telegram" öffnet draggbares Floating-Window mit GramJS-Debug-Logs
- Speicher-Tooltip auf 💾: Medienordner-Größe, Limit und % bis Auto-Delete
### Improved
- HTML-Export vollständig lokalisiert (DE/EN); Videos und Sprachnachrichten als Platzhalter
- renderMessages nur bei geändertem Fingerprint → Video-Wiedergabe wird nicht mehr durch Poll unterbrochen

## [1.5.51] - 2026-06-06
- Neu: In-App Console (Doppelklick auf "Telegram") — draggbares Floating-Window mit GramJS-spezifischen Debug-Logs: alle API-Requests, processMessage, getMessages, downloadMedia (KB/ms), Keep-alive OK, stille Logs nur in Console (nicht im HA-Log)

## [1.5.50] - 2026-06-06
- Fix: type-Feld fehlte in lastReceivedMsg beim Startup-Init — video/voice/photo werden jetzt korrekt übergeben

## [1.5.49] - 2026-06-06
- Fix: Album-Reactions wurden von pollReactions gelöscht — data-albumids im DOM, updateReactionsInDOM mergt Reactions aller Album-Fotos

## [1.5.48] - 2026-06-06
- Fix: Reactions bei Album-Fotos fehlten — Reactions aller Album-Nachrichten werden jetzt zusammengeführt und unter dem Grid angezeigt

## [1.5.47] - 2026-06-06
- Fix: Forward sofort sichtbar (3. Versuch) — nach forwardMessages() direkt getMessages({limit:1}) aufrufen statt aus TypeUpdates zu extrahieren (GramJS verarbeitet Updates asynchron)

## [1.5.46] - 2026-06-06
- Fix: Weitergeleitete Nachricht sofort sichtbar (2. Versuch) — TypeUpdates korrekt ausgewertet (UpdateNewMessage.message extrahiert), processMessage() danach, Client loadMessages()

## [1.5.45] - 2026-06-06
- Neu: ☀️/🌙-Button neben "Telegram" zum Umschalten Dark/Light Mode; Auswahl per localStorage (tg_theme) gespeichert

## [1.5.44] - 2026-06-06
- Fix: Weitergeleitete Nachricht erscheint jetzt sofort — nach erfolgreichem Forward ?refresh=1 (frischer Telegram-Abruf) statt Cache

## [1.5.43] - 2026-06-06
- Fix: Weitergeleitete Nachricht erschien nicht sofort in der App — Server verarbeitet das Forward-Ergebnis via processMessage(), Client lädt den aktiven Chat neu

## [1.5.42] - 2026-06-06
- Fix: Gesendete Nachrichten nicht mehr rechts anliegend — Hover-Buttons bei out-Nachrichten per order:-1 links der Bubble platziert statt rechts

## [1.5.41] - 2026-06-06
- Fix: Bubble verschiebt sich beim Hover — Buttons nutzen jetzt opacity statt display:none, belegen immer Platz
- Neu: Album-Fotos (gleiche groupedId) werden als Foto-Grid (140×140 px) in einer Bubble dargestellt statt gestapelt

## [1.5.40] - 2026-06-06
- Neu: Multi-Select-Löschmodus — ✕-Button in der Toolbar, Nachrichten anklicken zum Markieren (rote Hervorhebung), 🗑️-Button löscht alle markierten mit Bestätigungsdialog (DE/EN); Escape oder Chat-Wechsel bricht Modus ab

## [1.5.39] - 2026-06-06
- Neu: HTML-Export vollständig lokalisiert (DE/EN) — Datum, Uhrzeit, Labels und Platzhalter folgen der gewählten UI-Sprache

## [1.5.38] - 2026-06-06
- Fix: HTML-Export brach bei Videos/Sprachnachrichten ab — base64-Einbettung entfernt, werden jetzt als Platzhalter (📹/🎵) angezeigt

## [1.5.37] - 2026-06-06
- Fix: Keine Bubble-Umrandung bei Audionachrichten — Audio-Player steht frei ohne Hintergrund

## [1.5.36] - 2026-06-06
- Fix: Audio-Player kollabierte auf minimale Breite — feste Breite 260px mit max-width als Grenze statt width:100%

## [1.5.35] - 2026-06-06
- Fix: Audio-Player ragte über Bubble-Rahmen hinaus — min-width entfernt, player passt sich per width:100% der Bubble an

## [1.5.34] - 2026-06-06
- Fix: Speicheranzeige aktualisiert sich jetzt auch nach Video-Löschen sofort

## [1.5.33] - 2026-06-06
- Fix: Unhandled rejection "not found" — promise.finally() erzeugte zweite rejecting Promise ohne catch; ersetzt durch .then(del, del)

## [1.5.32] - 2026-06-06
- feat: media_max_mb/video_max_mb im Startup-Log

## [1.5.31] - 2026-06-06
- Fix: Reload-Button ersetzte heruntergeladene Videos durch Placeholder — mediaFile und videoSize werden beim Refresh jetzt wie Reactions gespeichert und wiederhergestellt

## [1.5.30] - 2026-06-06
- Fix: Chat-Wechsel zeigte leeres Fenster — openChat() löscht Fingerprint damit loadMessages() immer neu rendert

## [1.5.29] - 2026-06-06
- Speicheranzeige aktualisiert sich nach Video-Download

## [1.5.28] - 2026-06-06
- Fix: videoTooBig-Text zeigte hardcodiert "max 10 MB" statt konfiguriertem video_max_mb-Wert

## [1.5.27] - 2026-06-05
- Fix: Video-Wiedergabe wurde alle 2s durch pollMessages-Re-Render unterbrochen — renderMessages nur noch bei geändertem Nachrichten-Fingerprint (Anzahl + IDs + Video-mediaFile)

## [1.5.26] - 2026-06-05
- Neu: video_max_mb Option (Standard 50 MB) — ersetzt hardcoded 10 MB Limit für Video-Downloads

## [1.5.25] - 2026-06-05
- Fix: MEDIA_MAX_MB fehlte in run.sh → Limit zeigte immer 500 MB statt konfiguriertem Wert

## [1.5.24] - 2026-06-05
- Video-Placeholder: "⬇ Video herunterladen · X.X MB" statt doppeltem "Video"; Body nur anzeigen wenn Video geladen; DE+EN

## [1.5.23] - 2026-06-05
- Kritischer Fix: messages.GetHistory FloodWait — /api/messages rief bei jedem pollMessages (2s) fetchMessages() auf wenn Chat < FETCH_LIMIT hatte; jetzt nur noch beim ersten Öffnen (wenn Chat nie geladen)

## [1.5.22] - 2026-06-05
- Fix: Video-Download > 10 MB trennt Verbindung — Limit auf 10 MB reduziert, Timeout 25s, Größe im Placeholder "(X.X MB)", zu-groß-Videos grau ohne Klick

## [1.5.21] - 2026-06-05
- Neu: 🗑️-Button neben dem Video-Player — löscht Datei von Disk, zeigt 📹 Video Placeholder wieder an

## [1.5.20] - 2026-06-05
- Kritisch: Videos werden nur noch bei echten Neueingängen auto-geladen (source=NewMessage), nie beim Reload — verhindert FloodWait-Kaskadenausfall
- Neu: Klick auf 📹 Video Placeholder → on-demand Download mit ⏳ Sanduhr (/api/fetch-video)
- Entfernt: video_max_per_chat Option (mit on-demand unnötig)
- Avatar-Concurrency auf 1 reduziert (weniger upload.GetFile-Druck)

## [1.5.19] - 2026-06-05
- Fix: Video-Limit prüft VOR dem Download ob Platz ist (nicht danach) — verhindert nutzlose Downloads die sofort wieder gelöscht werden
- Neu: DE+EN Übersetzungen für media_max_mb und video_max_per_chat in config.yaml

## [1.5.18] - 2026-06-05
- Neu: video_max_per_chat Option (Standard 20) — älteste Videos pro Chat werden automatisch gelöscht wenn das Limit überschritten wird

## [1.5.17] - 2026-06-05
- 📷→🎬 Button umbenannt: "Fotos AN/AUS" → "Medien AN/AUS"; blendet jetzt auch Videos aus (body.hide-photos video)

## [1.5.16] - 2026-06-05
- Fix: FloodWait beim Video-Download — downloadMedia workers:1 verhindert parallele upload.GetFile-Requests

## [1.5.15] - 2026-06-05
- Speicher-Tooltip: Mouseover auf 💾 zeigt Medienordner-Größe, Limit und % bis Auto-Delete (DE+EN)

## [1.5.14] - 2026-06-05
- Neu: media_max_mb Config (Standard 500 MB) — bei Überschreitung werden automatisch die ältesten Mediendateien gelöscht (LRU)

## [1.5.13] - 2026-06-05
- Neu: Videos anzeigen — Download (max 50 MB, mp4/webm), <video controls> im Chat und im HTML-Export

## [1.5.12] - 2026-06-05
- Fix: Kontaktinfo-Modal und Profilbilder jetzt auch für Gruppen, Kanäle und Bots

## [1.5.11] - 2026-06-05
- Neu: Profilbilder als Avatare (downloadProfilePhoto, lazy, 2 parallel); Klick auf Header-Avatar → Kontaktinfo-Modal mit Foto, Name, @username, Telefon, Bio

## [1.5.10] - 2026-06-05
- Neu: Nachrichten weiterleiten (↪, via forwardMessages) und beantworten (↩, via replyTo); Hover-Buttons, Forward-Modal mit Suchfeld, Zitat-Block in der Bubble

## [1.5.9] - 2026-06-05
- Neu: Sprachnachrichten (voice) werden empfangen, als .ogg gespeichert und als abspielbarer Audio-Player angezeigt (erfordert download_media: true); Erkennung via DocumentAttributeAudio.voice

## [1.5.8] - 2026-06-05
- Neu: `type`-Feld in `GET /api/last-received` und Webhook-Payload (text/photo/document/voice)

## [1.5.7] - 2026-06-05
- Neu: Bilder aus der Zwischenablage direkt ins Chat-Eingabefeld einfügen (Strg+V / Cmd+V)

## [1.5.6] - 2026-06-05
- feat: Chat-ID per Mouse-Over auf dem eigenen Namen im Header anzeigen

## [1.5.5] - 2026-06-04
- fix: Datum in Log-Zeitstempel ergänzt — war nur Uhrzeit, jetzt vollständig

## [1.5.4] - 2026-06-04
- Log-Ausgaben mit Datum und Uhrzeit: `[INFO] [YYYY-MM-DD HH:MM:SS] Nachricht`

## [1.5.3] - 2026-06-03
- Fix: python3/make/g++ für GramJS-Compilation hinzugefügt, nach npm install wieder entfernt

## [1.5.2] - 2026-06-03
- Build: Image wird jetzt via GitHub Actions auf GHCR gebaut (ghcr.io/luckytriple7/telegram)
- Build: Basis-Image auf node:lts-alpine umgestellt, run.sh auf #!/bin/sh

## [1.5.1] - 2026-06-03

### Fixed
- Verbindungsabbrüche wurden nicht erkannt: TCP-Verbindung zu Telegram kann nach Netzwerk-Flaps oder NAT-Timeouts still abbrechen, `status` blieb 'connected' → Chats luden nicht mehr. Fix: Keep-Alive-Ping (`getMe()`) alle 30s mit 10s Timeout — schlägt er fehl, wird automatisch reconnectet
- `loadDialogs()` hatte keinen Timeout — konnte hängen und blockierte Node.js-Event-Loop. Fix: 15s Timeout via `Promise.race`

## [1.5.0] - 2026-05-30
- Docs: ha_token-Admin-Anforderung dokumentiert — kein Admin-Benutzer erforderlich

## [1.2.10] - 2026-05-30
- Fix: Zurück-Pfeil linksbündig, restliche Topbar-Elemente rechtsbündig (margin-right: auto)

## [1.2.9] - 2026-05-30
- UX: Mobile Navigation — App-Name im Topbar ausgeblendet wenn Chat offen, stattdessen eleganter Zurück-Pfeil (SVG Chevron); Avatar-Klick-Navigation entfernt

## [1.2.8] - 2026-05-30
- Neu: Sicherheitsabfrage beim Abmelden — Popup mit Ja/Nein-Buttons (DE/EN)

## [1.2.7] - 2026-05-30
- Fix: Chat-Header Mobile — Zurück-Pfeil ausgeblendet, Avatar-Klick navigiert zurück zur Chat-Liste
- Fix: Stats-Zeile bricht auf Mobile um statt abgeschnitten zu werden

## [1.2.6] - 2026-05-30
- Fix: visualViewport-JS-Fix + viewport-fit=cover — verhindert dass Android-Navigationsleiste die Eingabeleiste im Vollbildmodus verdeckt

## [1.2.5] - 2026-05-29
- Fix: Benutzername im Topbar auf Mobile ausgeblendet

## [1.2.4] - 2026-05-29
- Fix: Logout-Button ersetzt ⏻ Unicode durch SVG-Icon — rendert auf allen Mobile-Browsern korrekt (identisch mit CardBoard-Fix)

## [1.2.3] - 2026-05-29
- Neu: Sprache wird automatisch anhand der Browsersprache erkannt (DE/EN) — kein manuelles Umschalten mehr nötig beim ersten Start
- Fix: Sprach-Umschalter (🌐) in der mobilen Ansicht ausgeblendet, bleibt in der Desktop-Ansicht sichtbar
- Fix: Logout-Button auf Mobile korrekt dargestellt (flex-shrink verhindert Quetschen, kleinerer Gap im Topbar)

## [1.2.2] - 2026-05-29
- Fix: `GET /api/last-received` ignoriert jetzt Bot-Nachrichten wenn `ha_notifications_skip_bots` aktiv ist — konsistentes Verhalten mit HA-Benachrichtigungen

## [1.2.1] - 2026-05-29
- Neu: REST-Endpoint `GET /api/last-received` — liefert Zeitpunkt, Chat, Kontakt und Vorschau der zuletzt empfangenen Nachricht; optional mit `?chat=<chatId>` für einen bestimmten Chat; wird beim Start aus den gespeicherten Nachrichten initialisiert
- Doku: HA-Sensor-Beispiel für `configuration.yaml` ergänzt

## [1.2.0] - 2026-05-25
- Version auf 1.2.0 angehoben — stabile Version

## [1.1.26] - 2026-05-25
- Fix: Konfig-Log "Konfiguration", "gesetzt"/"nicht gesetzt" auf Englisch

## [1.1.25] - 2026-05-25
- UX: Emoji-Picker-Button (😊) wird ausgeblendet wenn bereits Reaktions-Badges vorhanden sind — Reaktion per Badge-Klick reicht aus; Button erscheint wieder wenn alle Reaktionen entfernt wurden

## [1.1.24] - 2026-05-25
- Neu: Chat-Statistik im Header — Gesamtnachrichten, ↑ gesendet, ↓ empfangen, 📷 Fotos, seit Datum (zweisprachig DE/EN)
- Entfernt: Hardcoded Nachrichten-Limit von 300 — Nachrichten werden unbegrenzt auf Disk gespeichert

## [1.1.23] - 2026-05-25
- Neu: Beim Start werden alle konfigurierten Optionen im Log ausgegeben (API-Credentials und HA-Token werden nur als "gesetzt"/"nicht gesetzt" angezeigt)

## [1.1.22] - 2026-05-24
- Neu: Chat-Export als HTML — 💾 Button im Chat-Header; Bilder inline eingebettet, Dokumente als 📄-Eintrag

## [1.1.21] - 2026-05-24
- Fix: Gesendete Dokumente (PDF etc.) zeigen jetzt 📄-Icon + Dateiname im Chat statt leerem Bubble

## [1.1.20] - 2026-05-24
- Fix: 📎-Button steht jetzt nach dem 😊-Button (wie bei WhatsApp)
- Fix: Gesendete Bilder/Dokumente erscheinen sofort als Vorschau im Chat (Message-Store wird nach Senden befüllt)

## [1.1.19] - 2026-05-24
- Neu: Datei-Upload über 📎-Button — Bilder und Dokumente direkt aus dem Browser senden (max. 64 MB)
- Dateien werden nur im RAM gehalten, kein Temp-Ordner; Bilder optional in /config/media gespeichert

## [1.1.18] - 2026-05-24
- Neu: Filter-Tabs „Alle / Privat / Gruppen / Kanäle / Bots" in der Chat-Sidebar
- Neu: Typ-Avatare — 👥 Gruppen, 📢 Kanäle, 🤖 Bots (privat weiterhin farbige Initialen)

## [1.1.17] - 2026-05-24
- Fix: Nachrichtenblasen breiter (max-width 65% → 80%) — verhindert zu frühe Zeilenumbrüche

## [1.1.16] - 2026-05-23

### Geändert
- **Datenspeicherung auf addon_config umgestellt** — Session, Chats, Nachrichten und Medien liegen jetzt unter `/config` (addon_config-Share, im Datei-Manager sichtbar) statt unter `/data`; bestehende Daten werden beim ersten Start automatisch migriert

## [1.1.15] - 2026-05-22

### Neu
- **GramJS Version im Log** — beim Start wird die installierte GramJS-Version geloggt: `[INFO] GramJS (telegram) v2.x.x`

## [1.1.14] - 2026-05-22

### Neu
- **Sprachauswahl Deutsch / Englisch** — `🌐 DE` / `🌐 EN` Button in der Topbar; Einstellung wird im Browser gespeichert (Standard: Deutsch)
- Alle UI-Texte übersetzt: Auth-Overlays, Buttons, Tooltips, Modals, Spinner, Datum/Uhrzeit-Format, Reactions, Fehlermeldungen

## [1.1.13] - 2026-05-21

### Neu
- URLs in Nachrichten (`https://`, `http://`, `www.`) werden automatisch als anklickbare Hyperlinks dargestellt (öffnen im neuen Tab)

## [1.1.12] - 2026-05-17

### Neu
- 🗑️-Button in der Topbar (nur bei `download_media: true`): löscht verwaiste Mediendateien die von keiner geladenen Nachricht mehr referenziert werden

### Geändert
- Foto-Toggle-Button zeigt jetzt 📷 (AN) bzw. 🚫 (AUS) statt Text; Zustand als Tooltip

## [1.1.11] - 2026-05-17

### Neu
- Video-Nachrichten zeigen jetzt `📹 Video` als Platzhalter-Text in der Blase (analog zu `📷 Foto` bei Bildern); hat das Video eine Bildunterschrift, wird stattdessen die Bildunterschrift angezeigt

## [1.1.10] - 2026-05-17

### Behoben
- Reaktionszahlen beim Laden von Nachrichten falsch — `processMessage` liest jetzt `rawMsg.reactions.results` aus dem GramJS-Objekt; historische Nachrichten zeigen damit direkt die echten Telegram-Zähler statt nur lokal gesetzte Werte
- `savedReactions` beim Reload nur noch als Fallback wenn Telegram keine Daten liefert (nicht mehr überschreibend)

## [1.1.9] - 2026-05-17

### Behoben
- Reaktionen verschwanden nach Chat-Reload — Refresh-Endpoint sichert `reactions`/`myReaction` aller Nachrichten vor dem Cache-Löschen und stellt sie nach dem Telegram-Refetch wieder her
- Reaktionen anderer Nutzer wurden nach AddOn-Neustart nicht gespeichert — `UpdateMessageReactions`-Handler ruft jetzt `scheduleSave()` auf

## [1.1.8] - 2026-05-17

### Behoben
- Weißer Rand um Bilder — Foto-Blasen bekommen Klasse `photo-bubble` mit `padding: 0` und `overflow: hidden`; Uhrzeit erscheint als halbdurchsichtiges Overlay unten rechts auf dem Bild (weißer Text auf dunklem Hintergrund); Bildunterschriften haben eigenes `photo-caption`-Div mit Innenabstand

## [1.1.7] - 2026-05-17

### Behoben
- Reactions-Bar erschien rechts neben der Blase statt darunter — neues `.bubble-stack`-Div (column-flex) umschließt Blase + Bar; `react-btn` und `del-btn` bleiben Geschwister davon in `.bubble-row-inner` (row-flex)
- 😊-Button erschien mittig im Foto bei Bildnachrichten — `bubble-row-inner` hat jetzt `align-items: flex-end`, Buttons erscheinen unten rechts/links neben der Blase, nie überlappend

## [1.1.6] - 2026-05-17

### Behoben
- Reactions-Bar erschien auf gleicher Zeile wie die Blase — `.bubble-row` ist jetzt Column-Flex, `.bubble-row-inner` übernimmt die horizontale Anordnung; Bar erscheint korrekt darunter
- Reaktionen verschwanden nach Chat-Reload — werden jetzt direkt in `renderMessages` aus den Message-Daten gerendert (`data-emoji`/`data-own`-Attribute + Event-Delegation, kein `\'`-Escaping-Problem mehr)

## [1.1.5] - 2026-05-17

### Behoben
- HA-Notifications feuerten beim Reload-Button für alle alten Nachrichten — `fetchMessages` löscht `seenMsgIds` und re-verarbeitet den ganzen Chat als "neu"; HA-Notifications werden jetzt ausschließlich bei echten Echtzeit-Nachrichten gesendet (`source = 'NewMessage'`), nie beim API-Nachladen

## [1.1.4] - 2026-05-17

### Geändert
- Debug-Logging erweitert — jedes `processMessage` zeigt jetzt `[source]` (NewMessage / fetchMessages), `class`, `action`, Reaktionsanzahl; HA-Notification-Check loggt `msgId`, `isBot`, `skipBot` und Inhalt; hilft die genaue Quelle unerwünschter Notifications zu identifizieren

## [1.1.3] - 2026-05-17

### Neu
- Nachrichten-Reaktionen — 😊-Button erscheint beim Hovern; Picker mit 👍 👎 ❤️ 🔥 😂 😮 😢 🙏; Badge unter der Blase zeigt Emoji + Anzahl; eigene Reaktion (blau umrandet) beim Klicken entfernen; Echtzeit-Updates via `UpdateMessageReactions`

## [1.1.2] - 2026-05-17

### Behoben
- Refresh-Button lud keine Nachrichten nach — `seenMsgIds` enthielt noch alle IDs; werden jetzt vor dem Cache-Reset entfernt

## [1.1.1] - 2026-05-17

### Neu
- Refresh-Button (↺) in der Topbar — lädt den aktuellen Chat neu von Telegram (löscht den In-Memory-Cache); nützlich wenn ein Bot eine Nachricht extern gelöscht hat; dreht sich während des Ladens

## [1.1.0] - 2026-05-17

### Behoben
- Löschen-Button (✕) erschien rechts neben empfangenen Blasen — `order: -1` jetzt auch für `.bubble-row.in .del-btn`; Hover-Layout ist jetzt `[✕][Blase]` für alle Nachrichten

### Geändert
- Bilder in der Chat-Ansicht größer — Thumbnail-Maxgröße von 240×300 auf 320×400 px erhöht
- Lightbox beim Klick auf ein Foto — schwarzer halbtransparenter Overlay, Bild zentriert in voller Fenstergröße (bis 92vw/92vh); Klick auf den Hintergrund oder Escape schließt die Lightbox

## [1.0.35] - 2026-05-17

### Neu
- Speicheranzeige in der Topbar — zeigt den belegten Speicher des Add-on-Datenverzeichnisses in MB (💾 12.3 MB); aktualisiert sich automatisch alle 60 Sekunden

## [1.0.34] - 2026-05-17

### Geändert
- Abmelden-Button als ⏻-Symbol (wie WhatsApp)

## [1.0.33] - 2026-05-17

### Neu
- Scroll-Buttons ↑ ↓ in der Topbar — springt direkt an den Anfang oder das Ende der Nachrichten

## [1.0.32] - 2026-05-16

### Geändert
- Foto-Toggle: Button zeigt jetzt „Fotos AN" (gedrückt = heller Hintergrund) bzw. „Fotos AUS" (gedimmt); Standard ist AN

## [1.0.31] - 2026-05-16

### Neu
- „📷 Fotos"-Schalter im Topbar neben dem Telegram-Schriftzug — blendet alle Fotos aus und zeigt stattdessen `📷 Foto` als Text; Zustand wird im Browser gespeichert (localStorage); erscheint nur wenn `download_media` aktiviert ist

## [1.0.30] - 2026-05-16

### Behoben
- Log-Format: Uhrzeit stand am Ende statt nach `[LEVEL]` — Regex trennt jetzt `[LEVEL]` vom Rest und fügt `[HH:MM:SS]` korrekt dazwischen ein

## [1.0.29] - 2026-05-16

### Geändert
- Log-Format einheitlich: alle Meldungen folgen `[LEVEL] [HH:MM:SS] Nachricht`

## [1.0.28] - 2026-05-16

### Behoben
- Scroll-Position wurde beim automatischen Nachrichten-Refresh zurückgesetzt — beim Hochscrollen bleibt die Position jetzt erhalten; automatisches Runterscrollen erfolgt nur wenn man bereits am Ende war oder neue Nachrichten eintreffen

## [1.0.27] - 2026-05-16

### Neu
- Haken für gesendete Nachrichten: ✓ gesendet (grau), ✓✓ gelesen (blau) — Status aktualisiert sich in Echtzeit über `UpdateReadHistoryOutbox`
- Option `ha_notifications_skip_bots` (Standard: aus) — keine HA-Benachrichtigung wenn der Chat ein Bot ist

## [1.0.26] - 2026-05-16

### Geändert
- `SUPERVISOR_TOKEN`-Logik vollständig entfernt — Benachrichtigungen laufen ausschließlich über `ha_token` aus der Konfiguration; `hassio_api`/`homeassistant_api` aus config.yaml entfernt

## [1.0.25] - 2026-05-16

### Neu
- Option `ha_notifications_privacy` (Standard: aus) — Benachrichtigung zeigt nur „Telegram / Neue Nachricht" ohne Absender und Inhalt; alle Nachrichten überschreiben denselben Eintrag (`telegram_new_message`)

## [1.0.24] - 2026-05-16

### Neu
- Option `ha_token` — Long-Lived Access Token aus dem HA-Benutzerprofil; wird als Fallback verwendet wenn `SUPERVISOR_TOKEN` nicht verfügbar ist; Benachrichtigungen gehen dann direkt an `http://homeassistant:8123`

## [1.0.23] - 2026-05-16

### Behoben
- `homeassistant_api: true` in config.yaml ergänzt (für den Supervisor-Proxy zu `/core/api/`)
- Diagnose-Logging in run.sh: zeigt beim Start ob `SUPERVISOR_TOKEN` verfügbar ist oder nicht

## [1.0.22] - 2026-05-16

### Behoben
- `SUPERVISOR_TOKEN` war nicht verfügbar — `hassio_api: true` in config.yaml fehlte; der Supervisor injiziert das Token nur wenn diese Option gesetzt ist

## [1.0.21] - 2026-05-16

### Neu
- Option `ha_notifications` (Standard: aus) — bei neuen eingehenden Nachrichten wird eine persistente Benachrichtigung in Home Assistant erstellt; pro Chat wird immer nur eine Benachrichtigung angezeigt (Tag `telegram_<chatId>`), neuere Nachrichten überschreiben ältere

## [1.0.20] - 2026-05-16

### Behoben
- Internes `MAX_MSGS`-Limit von 200 auf 300 erhöht — passt jetzt zum erhöhten `fetch_messages_limit`-Maximum

### Geändert
- README aktualisiert — alle aktuellen Konfigurationsoptionen, REST-API-Endpunkte und Funktionen dokumentiert

## [1.0.19] - 2026-05-16

### Geändert
- `fetch_messages_limit` Maximum von 150 auf 300 erhöht

## [1.0.18] - 2026-05-16

### Neu
- Option `debug_mode` (Standard: aus) — einschalten für ausführliches Logging: NewMessage-Events, processMessage mit Typ/Inhalt, addMsg mit Duplikat-Erkennung, Webhook-Aufrufe, gesendete und gelöschte Nachrichten

## [1.0.17] - 2026-05-16

### Behoben
- Log-Spam „50 dialogs loaded" alle 60 Sekunden entfernt — wird jetzt nur einmalig beim Start ausgegeben

## [1.0.16] - 2026-05-16

### Neu
- Ungelesene-Nachricht-Badge in der Sidebar — blauer Kreis erscheint unter dem Zeitstempel wenn eine neue Nachricht eintrifft; verschwindet sobald der Chat geöffnet wird

## [1.0.15] - 2026-05-16

### Behoben
- Löschen-Button wurde beim Hovern nicht rot — CSS-Spezifität von `html.dark .del-btn` überschrieb `.del-btn:hover`; `!important` behebt den Vorrang

## [1.0.14] - 2026-05-16

### Behoben
- Löschen-Symbol im Dark Mode nicht sichtbar — Emoji 🗑 ignoriert CSS `color`; ersetzt durch `✕` mit expliziter Farbsteuerung (grau im Ruhezustand, rot beim Hovern)

## [1.0.13] - 2026-05-16

### Geändert
- Löschen-Button erscheint jetzt seitlich neben der Sprechblase (links bei gesendeten, rechts bei empfangenen Nachrichten) statt innerhalb der Blase

## [1.0.12] - 2026-05-16

### Neu
- Nachrichten löschen — Mülleimer-Symbol erscheint beim Hovern über eine Nachricht; löscht die Nachricht auf Telegram für alle (revoke: true)

## [1.0.11] - 2026-05-16

### Behoben
- "Abmelden"-Button tat nichts — `window.confirm()` ist in HA Ingress (iFrame) von modernen Browsern blockiert; Bestätigungsdialog entfernt

## [1.0.10] - 2026-05-16

### Behoben
- `fetch_messages_limit` hatte keinen Effekt wenn bereits Nachrichten aus dem Disk-Cache geladen waren — Nachrichten werden jetzt von Telegram nachgeladen sobald weniger als das konfigurierte Limit vorhanden sind

## [1.0.9] - 2026-05-16

### Neu
- Option `fetch_messages_limit` (Standard: 50, Maximum: 150) — legt fest wie viele Nachrichten beim ersten Öffnen eines Chats von Telegram geladen werden

## [1.0.8] - 2026-05-16

### Geändert
- Sidebar-Icon zurück auf `phu:telegram`

## [1.0.7] - 2026-05-16

### Geändert
- Sidebar-Icon auf `mdi:message-text` geändert

## [1.0.6] - 2026-05-16

### Behoben
- Bilder wurden nach Neustart mit `download_media: false` noch angezeigt — `mediaFile`-Einträge werden jetzt beim Start aus `messages.json` entfernt, sodass Nachrichten korrekt als `📷 Foto`-Text erscheinen

## [1.0.5] - 2026-05-16

### Neu
- Beim Start mit `download_media: false` werden alle zuvor gecacheten Bilder aus `/data/media/` automatisch gelöscht — der Toggle räumt nun vollständig auf

## [1.0.4] - 2026-05-16

### Neu
- Option `download_media` (Standard: aus) — einschalten damit empfangene Fotos automatisch heruntergeladen und angezeigt werden; ohne die Option erscheint stattdessen `📷 Foto` als Text

## [1.0.3] - 2026-05-16

### Neu
- Bilder (Fotos) werden in der Chat-Ansicht angezeigt — werden beim Empfang heruntergeladen und in `/data/media/` gespeichert; Klick vergrößert das Bild
- Nachrichten die nur ein Bild enthalten (kein Text) wurden bisher ignoriert — jetzt korrekt dargestellt

## [1.0.2] - 2026-05-16

### Geändert
- Sidebar-Icon auf `phu:telegram` geändert (passend zum installierten Icon-Pack)

## [1.0.1] - 2026-05-16

### Behoben
- `node:20-alpine` Base-Image blockiert `/run.sh` durch eigenen ENTRYPOINT — auf `ghcr.io/home-assistant/${BUILD_ARCH}-base:latest` gewechselt

## [1.0.0] - 2026-05-16

### Erstveröffentlichung

- Telegram-Konto via MTProto API (GramJS) verbinden — kein QR-Code, sondern Telefonnummer + SMS/App-Code
- 2-Faktor-Authentifizierung (Cloud-Passwort) unterstützt
- Session wird persistent in `/data/session.txt` gespeichert — kein erneutes Anmelden nach Neustart
- Chat-Liste und Nachrichtenverlauf bleiben nach Neustart erhalten (`/data/chats.json`, `/data/messages.json`)
- Nachrichten senden und empfangen in Echtzeit (Event-basiert via GramJS)
- Emoji-Tastatur in der Eingabe
- Dark/Light-Mode umschaltbar (Standard: dunkel)
- REST-API: `GET /api/status`, `GET /api/chats`, `GET /api/messages/:id`, `POST /api/send`
- Webhook für eingehende Nachrichten (konfigurierbare URL)
- Responsives Design für Desktop und Handy
- Basiert auf [GramJS](https://github.com/gram-js/gramjs) (JavaScript MTProto-Implementierung)
