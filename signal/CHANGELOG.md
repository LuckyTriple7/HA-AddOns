# Changelog

## [2.0.1] - 2027-01-01
- Neues Symbol im gemeinsamen Stil von WhatsApp, Telegram, Signal und MessengerPortal, ohne weißen Kasten im dunklen Design

## [2.0.0] - 2027-01-01
- Ganz neue Oberfläche in Signal-Blau, hell und dunkel, im gleichen Aufbau wie das WhatsApp- und das Telegram-Add-on: Jeder Chat hat eine eigene Farbe, der offene Chat trägt sie in der Kopfzeile, in der Liste und in den eigenen Nachrichten
- Feste Leiste mit **Chats**, **Story** und **Mehr**: am PC links, auf dem Handy unten. Design, Sprache, Medien, Speicheranzeige und Abmelden stehen unter **Mehr**
- Im Chat gibt es nur noch **Suchen** und **Mehr**. Kontaktinfo, fehlende Fotos, Stummschalten und Export stehen dort mit Text statt nur als Symbol. Gruppeninfo und Mitglieder sind ein gemeinsames Fenster, die Mitgliederliste zeigt jetzt auch dich
- Löschen liegt nicht mehr neben Alltagsaktionen: Auswahl über das Chat-Menü, eigene Leiste mit Anzahl, rote Taste, danach eine Rückfrage. Klappt es nur teilweise, steht dort, wie viele Nachrichten übrig sind
- Scheitert das Senden, kommen Text, Zitat und Anhang zurück ins Eingabefeld. Auch ein Fehler beim Weiterleiten wird jetzt angezeigt
- Alle Fenster (Kontaktinfo, Weiterleiten, Story, Rückfragen) haben denselben Aufbau. Browser-Meldungen sind durch eigene Fenster ersetzt; nur beim Löschen im Story-Fenster fragt noch der Browser
- Antwortet Signal nicht, sagt die Seite, was zu tun ist, statt nur den technischen Fehler zu zeigen
- Bedienung per Tastatur: Chats, Bilder und Nachrichtenauswahl sind mit Tab und Enter erreichbar, Escape schließt Menüs und Fenster
- Der HTML-Export eines Chats hat das neue Aussehen und nennt in Gruppen die Person statt der Gruppe; Videos erscheinen als Hinweis statt als kaputtes Bild
- Die Schritte zum Koppeln nutzen die Wörter der aktuellen Signal-App („Gekoppelte Geräte“, „Neues Gerät koppeln“)
- Schrift Figtree liegt dem Add-on bei (SIL Open Font License), es wird nichts aus dem Internet geladen
- API: `GET /api/participants/:chatId` enthält jetzt auch die eigene Nummer
- Fix (Sicherheit): Anführungszeichen in fremden Namen und Nachrichten wurden nicht überall entschärft und konnten in der Oberfläche als HTML wirken
- Fix: Neue Zitate, Erwähnungen und die Mitgliederliste nennen den Namen statt der Telefonnummer, auch bei Leuten, die nur in Gruppen schreiben
- Fix: Bearbeitete und gelöschte Nachrichten sowie spät geladene Fotos erscheinen sofort im offenen Chat
- Fix: Die Ansicht bleibt am Ende des Chats, wenn Bilder nachladen

## [1.8.11.1] - 2026-12-21
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.11] - 2026-12-02
- Neu: Chats stummschalten (Lautsprecher-Symbol in der Chat-Kopfzeile). Stumme Chats rutschen ans Listenende unter „Stummgeschaltet“, sind blasser und zeigen neue Nachrichten nur mit grauem Zähler. Sie zählen nicht zur Ungelesen-Summe, lösen keine HA-Benachrichtigung aus und ändern `/api/last-received` nicht. Rein lokal, gespeichert in `/config/muted_chats.json`; API: `POST /api/chat-mute`

## [1.8.10.1] - 2026-11-30
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.10] - 2026-11-28
- Neu: `/api/last-received` liefert zusätzlich `unread`, die Summe der Ungelesen-Zähler aller Chats. Das Messenger Portal ab 1.5.14 zeigt damit den echten Stand an

## [1.8.9] - 2026-11-28
- Neu: Die Chatliste zeigt pro Chat eine Bubble mit der Zahl ungelesener Nachrichten statt nur eines Punkts. Der Zähler liegt auf dem Server, bleibt also nach Neuladen und auf anderen Geräten erhalten, und wird beim Öffnen des Chats sowie beim Lesen am Handy zurückgesetzt

## [1.8.8] - 2026-11-24
- Neu: `/api/last-received` liefert zusätzlich `seq`, eine laufende Nummer der eingegangenen Nachrichten (gespeichert in `/config/received_seq.json`). Damit zeigt das Messenger Portal ab 1.5.13 die Zahl ungelesener Nachrichten an

## [1.8.7.1] - 2026-11-23
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.8.7] - 2026-11-10
- Neu: Spanisch als dritte Sprache (#510). Add-on-Optionen (`translations/es.yaml`), Weboberfläche (Sprachknopf DE → EN → ES, spanische Browser starten auf Spanisch), Datumsformate und HTML-Export
- Neu: HA-Benachrichtigungen folgen der in Home Assistant eingestellten Sprache (Deutsch, Englisch, Spanisch; sonst Englisch, bei Fehler weiter Deutsch)
- Fix: fest deutsche Texte erschienen auch in der englischen Oberfläche (Weiterleiten-Dialog, Tooltips, Platzhalter der Nachrichtensuche und Konsole, Sprachnachricht-/Foto-Platzhalter, Fehlermeldung, Speicher-Tooltip)

## [1.8.6] - 2026-11-10
- Intern: gemeinsamer Story-Editor (`mystatus.js`, identisch mit Telegram) kennt jetzt auch Spanisch; an der Signal-Oberfläche ändert sich nichts

## [1.8.5.2] - 2026-11-09
- Abhängigkeit aktualisiert: express-rate-limit 8.7.2 → 8.7.3

## [1.8.5.1] - 2026-11-02
- Abhängigkeit aktualisiert: express-rate-limit 8.7.1 → 8.7.2

## [1.8.5] - 2026-10-24
- Build: Abhängigkeiten kommen jetzt fest aus `package-lock.json` (`npm ci`) statt bei jedem Build frisch aufgelöst zu werden. Dadurch sieht Dependabot auch indirekte Pakete und meldet deren Sicherheitslücken

## [1.8.4] - 2026-10-24
- Sicherheitsupdate: Mindestversionen multer 2.5.0 und express 5.3.0, damit der Neubau auch body-parser 2.4.0 bekommt (je ein DoS über präparierte Anfragen). Das bisherige Image vom 17.10. enthielt noch die alten Versionen

## [1.8.3] - 2026-10-17
- „Meine laufenden Storys“ zeigt jetzt auch Storys, die du **am Handy** postest: Das Handy meldet sie verknüpften Geräten, das Add-on hat diese Meldung bisher verworfen. Bilder mit Vorschau, Text-Storys mit ihrem Text. Gruppen-Storys bleiben außen vor. Storys von vor dem Update oder aus Zeiten, in denen das Add-on nicht lief, kennt es nicht

## [1.8.2] - 2026-10-17
- Fix: Der Story-Knopf aus 1.8.0 erschien nicht. Die Seiten-Route leitete die Anfrage nach dem Editor-Skript (`mystatus.js`) auf die Startseite um; die Route steht jetzt davor

## [1.8.1] - 2026-10-17
- CodeQL #265/#266 behoben: Die Vorschau im Story-Editor hängte die gewählte Datei als Adresse an ein Bild-/Videoelement (CodeQL `js/xss-through-dom`). Bilder werden jetzt auf eine Zeichenfläche gemalt, Videos laufen über eine eigene Kopie mit festem Videotyp

## [1.8.0] - 2026-10-17
- Neu: **Meine Story** – Knopf mit dem Kreis in der Kopfzeile öffnet einen Editor wie beim WhatsApp-Add-on:
  - **Text**: Text mit Hintergrundfarbe und Schrift; wird im Browser als Bild gemalt (signal-cli postet nur Bilder und Videos)
  - **Bild / Video**: Videos bis 30 Sekunden. Signal-Storys tragen auf diesem Weg keinen Text zum Bild
  - **Vorlagen**: Entwürfe mit Text, Farbe, Schrift und Bild speichern und wieder laden
  - **Profil**: Vor-, Nachname, Info-Text und Info-Emoji ändern; dazu die Storys der letzten 24 Stunden, die über das Add-on (oder den Status-Spiegel des MessengerPortals) gepostet wurden
- Nicht möglich, weil das Add-on ein verknüpftes Gerät ist bzw. signal-cli es nicht anbietet: Storys löschen, Datenschutz-Einstellungen ändern. Das geht nur in der Signal-App

## [1.7.5] - 2026-10-17
- Neu: **Eigene Story posten** („Meine Story“) über `POST /api/my-status/media` (Bild oder Video). signal-cli-rest-api hat dafür keinen Endpunkt; das Add-on spricht dazu direkt den signal-cli-Daemon per JSON-RPC an (`sendStory`, seit signal-cli 0.14.6). Genutzt von „Senden an → Mein Status“ im MessengerPortal

## [1.7.4] - 2026-10-16
- Neu: **Kontaktinfo per Klick aufs Profilbild** — in der Chatliste und im Chat-Kopf, wie bei WhatsApp. Zeigt großes Profilbild (Klick vergrößert es), Namen, abweichenden Signal-Profilnamen, Nummer, Signal-Benutzernamen, Info-Text und wie viele Nachrichten seit wann im Chat liegen. Bei Gruppen stattdessen Beschreibung und Mitglieder
- Kontakt- und Gruppenliste übernehmen dafür Profilname, Info-Text, Benutzername und Gruppenbeschreibung; umbenannte Gruppen bekommen ihren neuen Namen

## [1.7.3] - 2026-10-16
- Fix: Der Emoji-Button neben der Büroklammer war seit 1.7.1 kleiner als sonst. Das neue Icon für den Reaktions-Button trug denselben Namen und überschrieb das bisherige; es heißt jetzt eigenständig

## [1.7.2] - 2026-10-16
- Neu: **Bearbeitete Nachrichten** werden übernommen — der Text wird ersetzt und die Uhrzeit trägt „bearbeitet". Gilt auch für Nachrichten, die du am Handy bearbeitest
- Neu: **„Für alle löschen" durch den Absender** wird übernommen: ein Hinweis ersetzt die Nachricht, Anhänge, Zitat und Reaktionen verschwinden. Neue Option `keep_deleted` (Standard: aus) behält stattdessen den Inhalt mit einer 🚫-Markierung. Antworten, Weiterleiten und Reagieren sind bei gelöschten Nachrichten ausgeblendet
- Neu: **Erwähnungen.** Empfangene Erwähnungen erscheinen als `@Name` statt als unsichtbarer Platzhalter. In Gruppen schlägt `@` im Eingabefeld Mitglieder vor (Pfeiltasten, Enter oder Tab übernehmen); beim Senden wird daraus eine echte Signal-Erwähnung
- Neu: **Mitgliederliste.** Der 👥-Button im Kopf eines Gruppenchats zeigt alle Mitglieder mit Profilbild und Admin-Kennzeichen
- Liest du am Handy, schickt die Oberfläche für diese Nachrichten keine eigene Lesebestätigung mehr hinterher

## [1.7.1] - 2026-10-16
- Neu: **Reaktionen.** Ein Smiley-Button neben jeder Nachricht öffnet sechs Schnell-Reaktionen. Reaktionen erscheinen unter der Nachricht mit Anzahl, die eigene ist blau umrandet; ein Klick darauf nimmt sie zurück. Reaktionen von anderen und die, die du am Handy setzt, kommen über den Empfang mit. Wie in Signal hat jede Person höchstens eine Reaktion pro Nachricht
- Neu: **Lesebestätigungen senden.** Ist ein Chat in der Oberfläche sichtbar offen, bekommen die Absender eine Lesebestätigung (in Gruppen jeder einzeln). Pro Aufruf höchstens die letzten 20 offenen Nachrichten; ältere gelten als erledigt, damit nach dem Update keine Flut an Quittungen rausgeht. Neue Option `send_read_receipts` (Standard: an)
- Neu: **Profilbilder** von Kontakten und Gruppen in Chatliste und Chat-Kopf. Sie werden unter `/config/avatars/` zwischengespeichert und einmal am Tag neu geholt; ohne Bild bleibt die Initiale. Die Kontaktliste merkt sich dafür die Signal-UUID

## [1.7.0] - 2026-10-16
- Fix: **Gruppennachrichten landen in der Gruppe.** Bisher wurde `groupInfo` nicht ausgewertet: eine Nachricht aus einer Gruppe erschien im Privatchat des Absenders, die Gruppenchats aus der Gruppenliste blieben leer, und wer darin antwortete, schrieb dem Absender privat. Jetzt gehört jede Gruppennachricht in den Chat der Gruppe — auch die, die du am Handy in eine Gruppe schreibst (Sync-Nachrichten ohne Empfänger wurden bisher verworfen)
- In Gruppen steht der Name des Absenders über jeder fremden Nachricht, die Chatliste zeigt „Name: Text". HA-Benachrichtigungen nennen Absender und Gruppe
- Webhook: neue Felder `chat` (Chat-ID, bei Gruppen `group.…`) und `group` (Gruppenname, nur bei Gruppen). `from` ist wie bisher der Absender
- Fix: **Antworten kamen beim Empfänger ohne Zitat an.** Die Oberfläche schickte `quote: {…}`, `/v2/send` erwartet aber `quote_timestamp`, `quote_author` und `quote_message` und ignorierte das Feld. Lokal sah die Antwort trotzdem richtig aus
- Zitate in Nachrichten, die du am Handy schreibst, werden jetzt ebenfalls übernommen
- Ältere Gruppennachrichten bleiben im Privatchat des Absenders, sie werden nicht umsortiert

## [1.6.35] - 2026-10-16
- Fix: **„Für alle löschen" kam beim Empfänger nie an.** Die Oberfläche schickte `deleteForEveryone` an `/v2/send`, dieses Feld kennt signal-cli-rest-api aber nicht. Gelöscht wird jetzt über `DELETE /v1/remote-delete`, auch in Gruppen. Lokal verschwand die Nachricht schon immer
- Nur noch eigene Nachrichten werden für alle gelöscht — fremde kann Signal ohnehin nicht beim Absender entfernen. Schlägt das Löschen fehl, steht eine Warnung im Log statt einer Debug-Zeile
- README: Hinweis auf eine „aktuelle signal-cli-rest-api" für das Löschen entfernt

## [1.6.34] - 2026-10-16
- Fix: **Lese- und Zustellbestätigungen fehlten seit 1.6.33, es blieb bei einem Häkchen.** Im Daemon-Betrieb liefert `/v2/send` ein Array (`[{"timestamp":"…"}]`) statt eines Objekts. Der Zeitstempel wurde deshalb nicht erkannt, und die Oberfläche speicherte stattdessen die eigene Uhrzeit nach dem Versand. Die Bestätigungen tragen aber den echten Signal-Zeitstempel und fanden so keine Nachricht mehr. Gilt für Senden, Antworten, Weiterleiten und Medienversand
- Nachrichten, die mit 1.6.33 gesendet wurden, behalten den falschen Zeitstempel: Sie bekommen keine Häkchen mehr, und „Für alle löschen" erreicht sie auf dem Handy des Empfängers nicht

## [1.6.33] - 2026-10-11
- Fix: **Extreme Schreiblast auf dem Datenträger (gemessen 26 MB/s, rund 2,2 TB pro Tag).** signal-cli lief nicht als Daemon, wie der Eintrag zu 1.0.9 behauptete: der Modus `native` von signal-cli-rest-api startet für jeden REST-Aufruf einen neuen signal-cli-Prozess. Mit dem 10-Sekunden-Poll auf `/v1/receive` und den Abfragen von Konten, Kontakten und Gruppen waren das rund 10.000 Starts am Tag, und jeder entpackte `libsignal_jni` und `libsqlitejdbc` neu nach `/tmp` und schrieb `account.db`. Auf dem Produktivsystem standen nach neun Tagen 20,1 TB im Schreibzähler des Containers
- **signal-cli läuft jetzt als Daemon** (`MODE=json-rpc-native`, mit `native_mode: false` `json-rpc` auf der JVM). `run.sh` startet Daemon und signal-cli-rest-api als Benutzer 1000 und startet beide neu, falls einer ausfällt
- **Empfang per Webhook statt Poll.** signal-cli-rest-api liefert eingehende Nachrichten über `RECEIVE_WEBHOOK_URL` sofort an die Oberfläche; `GET /v1/receive` gibt es im Daemon-Betrieb nicht mehr. Nachrichten erscheinen dadurch ohne die bisherigen bis zu 10 Sekunden Verzögerung. Die Empfangsroute nimmt nur Aufrufe von localhost an und verlangt ein Geheimnis im Pfad, das bei jedem Start neu erzeugt wird; über Port 17787 ist sie nicht erreichbar
- Daemon und API starten erst, wenn die Oberfläche lauscht — der Daemon holt wartende Nachrichten sofort ab, und sie sollen nicht ins Leere laufen
- `chats.json` und `messages.json` wurden alle zwei Minuten komplett neu geschrieben, auch ohne Änderung. Jetzt nur noch, wenn sich Kontakte oder Gruppen tatsächlich geändert haben
- Option `native_mode` neu beschrieben: sie wählt nur noch zwischen nativem Binary und JVM
- `POST /api/poll` bleibt bestehen, löst aber nichts mehr aus

## [1.6.32] - 2026-10-02
- README: REST-API-Beispiele auf Port **17787** mit Token umgestellt (`curl`, `rest_command` samt `secrets.yaml`), Optionen `api_enabled` und `api_token` in der Konfigurationstabelle ergaenzt. Die README zeigte noch den seit 1.6.29 geschlossenen Port 17777 ohne Anmeldung

## [1.6.31] - 2026-10-02
- **Basis-Image bbernhard/signal-cli-rest-api 0.101** (signal-cli **0.14.8**). Upstream: Fehlerbehandlung in `/v2/send` und im json-rpc-Modus verbessert, `/v2/send` meldet Teil-Fehlschlaege bei mehreren Empfaengern oder Gruppen in einem zusaetzlichen `errors`-Objekt, `/v1/groups` liefert die Gruppenmitgliedschaft
- Anpassung an das umgebaute Basis-Image: es laeuft seit 0.101 als Benutzer `signal-api` mit s6-overlay, `/entrypoint.sh` gibt es nicht mehr. Das Dockerfile wechselt fuer die Paketinstallation wieder auf `root`, `run.sh` startet die API selbst — wie bisher als Benutzer 1000 ohne Capabilities, der Datenordner wird beim Start an ihn uebergeben
- Doku: Mindestanforderung **2 GB RAM** ergaenzt — ein Raspberry Pi 3 mit 1 GB reicht neben Home Assistant nicht (#352)

## [1.6.30] - 2026-09-24
- Abhaengigkeiten: **express 4 → 5.2.1**, **express-rate-limit 7 → 8.7.0**
- **node-fetch entfernt**, stattdessen das in Node eingebaute `fetch`. node-fetch 3 ist ein reines ES-Modul und kennt weder die `timeout`-Option noch `.buffer()` — beides nutzte das Add-on. Zeitlimits laufen jetzt ueber `AbortSignal.timeout()`, Anhaenge und QR-Code ueber `arrayBuffer()`
- Express 5: Catch-all-Route von `'*'` auf `'/{*splat}'` umgestellt (neue Pfadsyntax); `req.body` ohne JSON-Body wird wie unter Express 4 zu `{}`

## [1.6.29] - 2026-08-29
- **REST-API auf eigenem Port mit Token-Pflicht.** Neue Optionen `api_enabled` (Standard: aus) und `api_token` starten einen zweiten Listener auf **17787**, der ausschliesslich `/api/*` bedient und jeden Aufruf ohne `Authorization: Bearer <Token>` mit `401` abweist
- **Breaking Change: Port 17777 wird nicht mehr veroeffentlicht.** Er gab Weboberflaeche und REST-API ohne jede Anmeldung an das ganze LAN heraus — wer die Adresse kannte, konnte mitlesen und senden. Beides liegt auf demselben Express-Server, und der UI-Port kann keinen Token verlangen: die Oberflaeche ruft ihre eigenen `/api/`-Routen aus dem Browser auf. Sein Schutz kann deshalb nur sein, ihn nicht freizugeben
- **Unveraendert erreichbar:** die Oberflaeche ueber das HA-Panel (Ingress, Anmeldung durch Home Assistant) und ueber das MessengerPortal, das das Add-on seit **1.2.20** ueber seinen Container-Namen anspricht und den Host-Port nicht mehr braucht
- **Was bricht:** alles, was `http://<HA-IP>:17777/api/...` oder `http://localhost:17777/api/...` aufruft. Umstellen auf **17787** mit Token; Beispiele stehen in DOCS.md. Wer 17777 unbedingt braucht, kann das Mapping unter *Netzwerk* von Hand wieder eintragen — dann aber wieder ohne Passwort fuer jedes Geraet im Netz
- Die Weboberflaeche wird ueber 17787 auch mit gueltigem Token **nicht** ausgeliefert (`404`) — sonst waere der Port ein zweiter, gleichwertiger Weg auf alles. Ist `api_enabled` an, aber kein Token gesetzt, startet der Port gar nicht
- Der Vergleich laeuft ueber `crypto.timingSafeEqual` statt `===`, damit die Laufzeit den Token nicht verraet. Abgewiesene Zugriffe landen mit Pfad und IP als WARN in der Konsole des Add-ons
- Der Watchdog laeuft jetzt ueber `tcp://[HOST]:17777` statt `tcp://[HOST]:[PORT:17777]`. Die alte Form loeste den **Host**-Port auf und waere ohne Mapping ins Leere gelaufen — das Add-on haette sich selbst als tot gemeldet und im Kreis neu gestartet
- Neu: **`test-api.ps1`** — kleines PowerShell-Menue zum Ausprobieren der API (Status, Chats, Senden, letzte empfangene Nachricht). Spricht 17787 an und schickt den Token mit; der steht **nicht** im Skript, es liest `$env:SIGNAL_API_TOKEN` oder fragt beim Start danach. Host und Port lassen sich ueber `SIGNAL_HOST` und `SIGNAL_API_PORT` uebersteuern. WhatsApp und Telegram hatten so ein Skript schon, Signal bisher nicht
- Gleiches Muster wie im WhatsApp-Add-on ab 1.8.31

## [1.6.28] - 2026-08-28
- Fix: **In der Konsole fehlte bei vielen Zeilen die Uhrzeit.** Die still protokollierten Debug-Zeilen (`API GET …`) trugen keinen Zeitstempel, die echten Konsolenzeilen schon — jetzt haben alle einen, und zwar in Ortszeit statt UTC
- Feature: **Filter in der Konsole.** Vier Schalter fuer ERROR, WARN, INFO und DEBUG blenden Ebenen aus, ein Textfeld filtert zusaetzlich nach Inhalt. Der Zaehler rechts zeigt „sichtbar/gesamt". Ein Filterwechsel wirkt auch auf bereits eingetroffene Zeilen, weil die letzten 1500 Meldungen im Browser vorgehalten werden. Die Auswahl der Ebenen bleibt ueber einen Seitenwechsel hinweg erhalten
- Gleiche Funktion wie im WhatsApp-Add-on ab 1.8.0

## [1.6.27] - 2026-08-25
- Fix: **Status blieb `linked`, obwohl signal-cli-rest-api nicht mehr antwortete.** `checkStatus()` setzte bei einem Fehler nur `lastError`, den Status aber ausschließlich dann auf `error`, wenn er noch `starting` war. Eine bereits verlinkte Instanz meldete deshalb über `/api/status` weiterhin eine funktionierende Verbindung — im MessengerPortal erschien Signal grün als „Online", obwohl gar nichts mehr ging. Jetzt wechselt auch `linked` bei einem Fehler nach `error`; der 5-Sekunden-Poll verbindet anschließend selbstständig wieder, sobald die API antwortet
- Fix: `lastError` wird bei einer erfolgreichen Statusprüfung geleert. Bisher blieb eine alte Fehlermeldung (z. B. `network timeout at: http://localhost:8080/v1/accounts`) dauerhaft in `/api/status` stehen, auch wenn längst wieder alles lief

## [1.6.26] - 2026-08-17

- Doku: signal-cli steht unter der GPL-3.0 und libsignal unter der AGPL-3.0, das Add-on gab bisher keine Lizenz an. Neue `LICENSE.md` nennt die Bestandteile, ihre Lizenzen und Bezugsquellen und stellt klar, dass die Chat-Oberfläche nur über HTTP mit ihnen spricht

## [1.6.25] - 2026-08-13
- Neu: **Gesendete Nachrichten erscheinen sofort in der Chat-Ansicht** (optimistisches Rendern). Bisher wurde die Bubble erst nach dem Roundtrip über `signal-cli-rest-api` und dem folgenden `loadMessages()` gezeichnet — je nach Verbindung mehrere Sekunden Verzögerung. Jetzt legt `sendMsg()` die Nachricht direkt in eine chatbezogene Pending-Liste (`_pendingSend`), die `renderMessages()` ausgegraut (55 % Deckkraft, 🕓 statt Häkchen, keine Löschen-/Antworten-/Weiterleiten-Buttons) ans Ende der Liste hängt; das Eingabefeld wird sofort geleert. Nach der Server-Antwort wird der Eintrag entfernt und die echte Nachricht per `loadMessages(chatId, true)` nachgeladen. Schlägt der Versand fehl, verschwindet der Platzhalter, der Text landet wieder im Eingabefeld und es kommt weiterhin die Fehlermeldung. Gilt für normale Nachrichten und Antworten (inkl. Zitat-Block); Medienversand unverändert

## [1.6.24] - 2026-07-31
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## [1.6.23] - 2026-07-12

### Fixed
- Zustellungs-/Lese-Häkchen (✓/✓✓) fehlten bei Nachrichten, die vom Handy
  (nicht vom Add-on) verschickt wurden. Ursache: Sync-Nachrichten vom eigenen
  Gerät bekamen beim Speichern keine `ack`- und `signalTimestamp`-Felder, daher
  konnten spätere Zustell-/Lesebestätigungen (`receiptMessage`) nicht per
  `signalTimestamp` zugeordnet werden. Beide Felder werden jetzt auch für
  eigene Sync-Nachrichten gesetzt.

## [1.6.22] - 2026-07-09

### Fixed
- Add-on beendete sich bei jedem Stop/Update mit Exit-Code 137 bzw. 143 statt
  sauber mit 0. Ursache: `run.sh` macht den Node-Prozess per `exec node
  server.js` zu PID 1 im Container — ohne eigenen Signal-Handler ignoriert der
  Kernel bei PID 1 unbehandelte Signale wie SIGTERM (Linux-Sonderfall), der
  Supervisor musste nach Timeout hart killen. `init: true` gesetzt und eigener
  `SIGTERM`/`SIGINT`-Handler in `server.js` ergänzt (`process.exit(0)`). Der
  von `run.sh` separat gestartete `signal-cli-rest-api`-Prozess wird nicht von
  `server.js` verwaltet (kein `child_process`) und muss daher nicht gesondert
  beendet werden.

## [1.6.21] - 2026-06-29
- Neu: **Emoji-Picker mit Kategorien wie auf dem Handy** — über 1000 Emojis in 8 Kategorie-Tabs (Smileys & Personen, Tiere & Natur, Essen & Trinken, Aktivitäten, Reisen & Orte, Objekte, Symbole, Flaggen), ein **Suchfeld** (deutsch/englisch, z.B. „herz" oder „laugh") und eine **„Zuletzt verwendet"**-Leiste, die die eigenen Emojis merkt (im Browser gespeichert). Ersetzt die bisherige flache Liste mit ~170 Emojis

## [1.6.20] - 2026-06-26
- Performance: Große Chats öffnen jetzt sofort — der Server sendet initial nur die **neuesten 60** Nachrichten statt der kompletten Liste; ältere werden beim **Hochscrollen** aus dem Cache nachgeladen und vorne angefügt (Scrollposition bleibt erhalten)
- Suche: Die Nachrichtensuche durchsucht jetzt den **gesamten gecachten Verlauf** serverseitig (neuer Endpoint `/api/search`), nicht mehr nur die geladenen Bubbles. Klick bzw. ▲▼ springt zum Treffer; liegt er außerhalb des Fensters, wird automatisch ein Verlauf-Fenster um ihn geladen und hervorgehoben. Schließen der Suche kehrt zum Live-Modus zurück

## [1.6.19] - 2026-06-26
- Fix: Zwei `express-rate-limit`-ValidationErrors im Log behoben — der globale Limiter für schreibende Requests wird jetzt **einmal beim Start** erzeugt statt pro Request (`ERR_ERL_CREATED_IN_REQUEST_HANDLER`), und `trust proxy` ist auf `1` gesetzt, da das Add-on hinter dem HA-Ingress-Reverse-Proxy läuft (`ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`)

## [1.6.18] - 2026-06-26
- Performance: Polling pausiert, wenn der Browser-Tab im Hintergrund ist (`document.hidden`) — Status (3 s) und Chat-Liste/Nachrichten (5 s) laufen nicht mehr 24/7 weiter; beim Zurückkehren wird sofort aktualisiert (`visibilitychange` zieht Status + Chats nach)
- Performance: `/api/storage` cacht das Ergebnis 15 s — der rekursive Verzeichnis-Scan blockiert den Event-Loop nicht mehr
- Watchdog: Supervisor startet das Add-on bei nicht erreichbarem Port automatisch neu (`watchdog: tcp://[HOST]:[PORT:17777]`)
- Media-Responses mit `Cache-Control: immutable` (Dateiname ist über die stabile Message-ID eindeutig)

## [1.6.17] - 2026-06-23
- HA-Benachrichtigungen: kein manueller `ha_token` mehr nötig — das Add-on nutzt jetzt `homeassistant_api` und den automatisch vom Supervisor bereitgestellten Token (wie MyPage). Option `ha_token` entfernt, Aufrufe laufen über `http://supervisor/core/api`
- AppArmor-Profil hinzugefügt (`signal_addon`)

## [1.6.16] - 2026-06-10
- UI: Foto-Bubble auf max-width 280px begrenzt, Bild füllt Bubble-Breite (width:100%) — einheitlich mit WhatsApp und Telegram

## [1.6.15] - 2026-06-10
- Fix: Häkchen-Update jetzt In-Place (kein Re-Render) — nur ackKey im Fingerprint geändert → updateAckMarksInPlace() aktualisiert nur .bubble-time, Video/Audio-Wiedergabe wird nicht unterbrochen

## [1.6.14] - 2026-06-10
- Fix: Häkchen (✓ ✓✓) aktualisieren sich jetzt sofort — ACK-Summe im msgFingerprint; Re-Render wird ausgelöst sobald sich ein Lesestatus ändert

## [1.6.13] - 2026-06-10
- UI: Foto-Thumbnail auf max 200×200px verkleinert (war 250×250 + object-fit:cover); kein Zuschneiden mehr, einheitlich mit WhatsApp und Telegram

## [1.6.12] - 2026-06-10
- Fix: WARN-Spam beim Löschen entfernt — delete-for-everyone API nicht unterstützt, Fehler wird nur noch als DEBUG geloggt
- Fix: deleteMsg() löscht Fingerprint vor loadMessages() damit gelöschte Nachrichten sofort verschwinden

## [1.6.11] - 2026-06-10
- Fix: Video-Wiedergabe wurde durch Poll-Re-Render unterbrochen — renderMessages nur noch bei geändertem Nachrichten-Fingerprint (Anzahl + IDs + Video-mediaFile)
- Fix: Videos werden nicht mehr sofort heruntergeladen — Platzhalter „⬇ Video herunterladen · X MB" mit On-Demand-Download per Klick
- Fix: Video-Anhang-Extensions (mp4/webm) korrekt erkannt statt fälschlich als jpg gespeichert
- Neu: `/api/fetch-video` Endpoint für On-Demand-Download von Signal-Videos

## [1.6.10] - 2026-06-10
- Fix: Videos werden jetzt korrekt als `video`-Typ erkannt (statt fälschlicherweise als `photo`) — `<video>`-Player statt defektem `<img>`; Chatliste zeigt `📹 Video` statt `📷 Foto`; betrifft eingehende und ausgehende Videos

## [1.6.9] - 2026-06-10
- UI: Alle Emoji-Icons (🎬 🗑️ ↑↓ 🌐 📥 💾 ✕ 😊 📎 📄 ↪ ↩) durch konsistente SVG-Icons ersetzt
- Feature: Nachrichtensuche in Chats — Suchleiste im Chat-Header mit Highlight und Vor-/Zurück-Navigation

---

## [1.6.8] - 2026-06-07

### Security
- Clear-text Logging (#119): `chatId` (Telefonnummer) aus allen verbleibenden `dbg()`-Calls entfernt (processEnvelope ×2, Deleting message)

---

## [1.6.7] - 2026-06-07

### Security
- Clear-text Logging: `WEBHOOK_INCOMING`-URL und Telefonnummer aus Debug-Logs entfernt; Login-Log auf statische Meldung umgestellt (CodeQL: js/clear-text-logging #119, #120)

---

## [1.6.6] - 2026-06-07

### Security
- Globaler Rate-Limiter (200 Req/min) für alle API-Endpunkte via `app.use()` (CodeQL: Missing rate limiting #477–#481)

---

## [1.6.5] - 2026-06-07

### Security
- `express-rate-limit` statt eigener Implementierung: CodeQL-erkannte Rate-Limiting-Lösung (#112)
- Telefonnummer in Startup-Log maskiert (`+49***`)
- Kontaktname aus HA-Notification-Log entfernt
- `dbg()`-Funktion: Argumente werden jetzt explizit als String serialisiert (CodeQL: Clear-text logging #92, #93, #94)

---

## [1.6.4] - 2026-06-07

### Security
- Rate Limiting für `/api/messages/:chatId/:msgId` (DELETE) und `/api/cleanup-media` eingebaut: verhindert Missbrauch destruktiver Endpunkte (CodeQL: Missing rate limiting)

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
- Nachrichten weiterleiten (↪ Forward-Modal mit Suchfeld) und beantworten (↩ via Signal quote-API)
- Bilder aus der Zwischenablage einfügen (Strg+V / Cmd+V)
- Dark/Light-Mode-Toggle (☀️/🌙) im Header
- Option `media_max_mb` (Standard 500 MB): älteste Mediendateien werden automatisch gelöscht; Speicher-Tooltip auf 💾
- In-App Console: Doppelklick auf „Signal" öffnet draggbares Floating-Window mit signal-cli-Debug-Logs
### Improved
- HTML-Export vollständig lokalisiert (DE/EN); Sprachnachrichten als 🎵-Platzhalter
- Vom Handy gesendete Nachrichten/Bilder werden korrekt im Chat angezeigt (SyncMessage-Handling)

## [1.5.20] - 2026-06-06
- Neu: In-App Console (Doppelklick auf "Signal") — draggbares Floating-Window mit signal-cli-spezifischen Debug-Logs: alle API-Requests, /v1/receive Poll-Ergebnisse, processEnvelope mit Typ+Preview, downloadAttachment mit KB/ms, Keep-alive OK alle ~90s

## [1.5.19] - 2026-06-06
- Neu: ☀️/🌙-Button neben "Signal" zum Umschalten Dark/Light Mode; Auswahl per localStorage (signal_theme) gespeichert

## [1.5.18] - 2026-06-06
- Fix: HTML-Export brach bei Sprachnachrichten ab — base64-Einbettung entfernt, werden als Platzhalter (🎵) angezeigt
- Neu: HTML-Export vollständig lokalisiert (DE/EN)

## [1.5.17] - 2026-06-06
- Neu: media_max_mb im Startup-Log ausgeben

## [1.5.16] - 2026-06-05
- Fix: MEDIA_MAX_MB fehlte in run.sh → Limit zeigte immer 500 MB statt konfiguriertem Wert

## [1.5.15] - 2026-06-05
- 📷→🎬 Button umbenannt: "Fotos AN/AUS" → "Medien AN/AUS" (DE+EN)

## [1.5.14] - 2026-06-05
- Speicher-Tooltip: Mouseover auf 💾 zeigt Medienordner-Größe, Limit und % bis Auto-Delete (DE+EN)

## [1.5.13] - 2026-06-05
- Neu: media_max_mb Config (Standard 500 MB) — bei Überschreitung werden automatisch die ältesten Mediendateien gelöscht

## [1.5.12] - 2026-06-05
- Fix: Weitergeleitete Nachricht wird jetzt lokal gespeichert und UI aktualisiert — war nach dem Weiterleiten unsichtbar im AddOn

## [1.5.11] - 2026-06-05
- Neu: Nachrichten weiterleiten (↪) und beantworten (↩) — Hover-Buttons, Forward-Modal mit Suchfeld, Zitat-Block in der Bubble; Reply nutzt Signal quote-API

## [1.5.10] - 2026-06-05
- Neu: Sprachnachrichten werden empfangen, als .ogg gespeichert und als abspielbarer Audio-Player angezeigt (erfordert download_media: true); Fallback-Platzhalter wenn Datei fehlt

## [1.5.9] - 2026-06-05
- fix: Bestätigungs-Haken (✓/✓✓) werden jetzt auch bei gesendeten Bildern und Dokumenten angezeigt — `signalTimestamp` fehlte in send-media-Nachrichten

## [1.5.8] - 2026-06-05
- Neu: `type`-Feld in `GET /api/last-received` und Webhook-Payload (text/photo)

## [1.5.7] - 2026-06-05
- Neu: Bilder aus der Zwischenablage direkt ins Chat-Eingabefeld einfügen (Strg+V / Cmd+V)

## [1.5.6] - 2026-06-04
- fix: Datum in Log-Zeitstempel ergänzt — war nur Uhrzeit, jetzt vollständig

## [1.5.5] - 2026-06-04
- Log-Ausgaben mit Datum und Uhrzeit: `[INFO] [YYYY-MM-DD HH:MM:SS] Nachricht`

## [1.5.4] - 2026-06-03
- Build: Image wird jetzt via GitHub Actions auf GHCR gebaut (ghcr.io/luckytriple7/signal)

## [1.5.3] - 2026-06-02
- Fix: Kein Unread-Dot für eigene gesendete Nachrichten — lastFromMe-Flag verhindert falsches Unread-Indikator

## [1.5.2] - 2026-06-02
- Fix: Revert — download_media steuert Bilder vollständig (auch gesendete); wenn aus, dann aus

## [1.5.1] - 2026-06-02
- Fix: Vom Handy gesendete Bilder/Nachrichten werden jetzt im Chat angezeigt — SyncMessage-Handling in processEnvelope ergänzt
- Fix: Fallback "📷 Foto" Platzhalter für Bilder ohne heruntergeladene Mediendatei (nur wenn download_media aktiv)

## [1.5.0] - 2026-05-30
- Docs: ha_notifications/ha_token-Optionen ergänzt; Token-Admin-Anforderung dokumentiert — kein Admin-Benutzer erforderlich

## [1.2.9] - 2026-05-30
- Fix: Zurück-Pfeil linksbündig, restliche Topbar-Elemente rechtsbündig (margin-right: auto)

## [1.2.8] - 2026-05-30
- UX: Mobile Navigation — App-Name im Topbar ausgeblendet wenn Chat offen, stattdessen eleganter Zurück-Pfeil (SVG Chevron); Avatar-Klick-Navigation entfernt

## [1.2.7] - 2026-05-30
- Neu: Sicherheitsabfrage beim Abmelden — Popup mit Ja/Nein-Buttons (DE/EN)

## [1.2.6] - 2026-05-30
- Fix: Chat-Header Mobile — Zurück-Pfeil ausgeblendet, Avatar-Klick navigiert zurück zur Chat-Liste
- Fix: Stats-Zeile bricht auf Mobile um statt abgeschnitten zu werden

## [1.2.5] - 2026-05-30
- Fix: visualViewport-JS-Fix + viewport-fit=cover — verhindert dass Android-Navigationsleiste die Eingabeleiste im Vollbildmodus verdeckt

## [1.2.4] - 2026-05-29
- Fix: Telefonnummer im Topbar auf Mobile ausgeblendet

## [1.2.3] - 2026-05-29
- Fix: Logout-Button ersetzt ⏻ Unicode durch SVG-Icon — rendert auf allen Mobile-Browsern korrekt (identisch mit CardBoard-Fix)

## [1.2.2] - 2026-05-29
- Neu: Sprache wird automatisch anhand der Browsersprache erkannt (DE/EN) — kein manuelles Umschalten mehr nötig beim ersten Start
- Fix: Sprach-Umschalter (🌐) in der mobilen Ansicht ausgeblendet, bleibt in der Desktop-Ansicht sichtbar
- Fix: Logout-Button auf Mobile korrekt dargestellt (flex-shrink verhindert Quetschen, kleinerer Gap im Topbar)

## [1.2.1] - 2026-05-29
- Neu: REST-Endpoint `GET /api/last-received` — liefert Zeitpunkt, Chat, Kontakt und Vorschau der zuletzt empfangenen Nachricht; optional mit `?chat=<chatId>` für einen bestimmten Chat; wird beim Start aus den gespeicherten Nachrichten initialisiert
- Doku: HA-Sensor-Beispiel für `configuration.yaml` ergänzt

## [1.2.0] - 2026-05-25
- Version auf 1.2.0 angehoben — stabile Version

## [1.1.19] - 2026-05-25
- Fix: Fotos-nachladen-Button zeigte nach JS-Reset wieder Text — i18n-Key auf Icon-only korrigiert

## [1.1.18] - 2026-05-25
- Header-Buttons: nur noch Icon, kein Text (mobile-freundlich)

## [1.1.17] - 2026-05-25
- Fix: Konfig-Log "Konfiguration", "gesetzt"/"nicht gesetzt" auf Englisch

## [1.1.16] - 2026-05-25
- Neu: Chat-Statistik im Header — Gesamtnachrichten, ↑ gesendet, ↓ empfangen, 📷 Fotos, seit Datum (zweisprachig DE/EN)

## [1.1.15] - 2026-05-25
- Neu: Beim Start werden alle konfigurierten Optionen im Log ausgegeben (Telefonnummer und HA-Token werden nur als "gesetzt"/"nicht gesetzt" angezeigt)

## [1.1.14] - 2026-05-24
- Neu: Chat-Export als HTML — 💾 Export-Button im Chat-Header; Bilder inline eingebettet, Dokumente als 📄-Eintrag

## [1.1.13] - 2026-05-24
- Fix: Gesendete Dokumente (PDF etc.) zeigen jetzt 📄-Icon + Dateiname im Chat statt Klartext

## [1.1.12] - 2026-05-24
- Fix: 📎-Button steht jetzt nach dem 😊-Button (wie bei WhatsApp)
- Fix: Gesendete Bilder erscheinen sofort als Vorschau im Chat (Message-Store wird nach Senden befüllt)

## [1.1.11] - 2026-05-24
- Neu: Datei-Upload über 📎-Button — Bilder und Dokumente direkt aus dem Browser senden (max. 64 MB)
- Übertragung via signal-cli base64_attachments; Dateien nur im RAM, kein Temp-Ordner

## [1.1.10] - 2026-05-24

### Neu
- **Chat-Filter-Tabs** — Sidebar zeigt jetzt drei Tabs: *Alle*, *Privat*, *Gruppen*
- **Gruppen-Avatar** — Gruppen-Chats erhalten ein 👥-Icon auf Signal-Blau (#3a76f0) statt farbiger Initiale

## [1.1.9] - 2026-05-23

### Geändert
- **Datenspeicherung auf addon_config umgestellt** — Signal-CLI-Konfiguration, Chats, Nachrichten und Medien liegen jetzt unter `/config` (addon_config-Share, im Datei-Manager sichtbar) statt unter `/data`; bestehende Daten werden beim ersten Start automatisch migriert

## [1.1.8] - 2026-05-22

### Geändert
- **Chat-Bubble-Farbe** — gesendete Nachrichten waren WhatsApp-grün (`#dcf8c6`); jetzt Signal-Blau (`#d1e3ff` hell / `#1d3c8a` dunkel)

## [1.1.7] - 2026-05-22

### Neu
- **Sprachauswahl Deutsch / Englisch** — `🌐 DE` / `🌐 EN` Button in der Topbar; Einstellung wird im Browser gespeichert (Standard: Deutsch)
- Alle UI-Texte übersetzt: Buttons, Tooltips, Modals, Spinner, Datum/Uhrzeit-Format, Fehlermeldungen

## [1.1.6] - 2026-05-21

### Neu
- URLs in Nachrichten (`https://`, `http://`, `www.`) werden automatisch als anklickbare Hyperlinks dargestellt (öffnen im neuen Tab)

## [1.1.5] - 2026-05-20

### Neu
- **📥 Fotos nachladen**-Button im Chat-Header — lädt fehlende Bilder nach einem Neustart nach (nur sichtbar wenn `download_media: true`)

### Behoben
- `attId` wird jetzt im Message-Objekt gespeichert — Grundlage für das Nachladen nach Neustart
- Race Condition: `scheduleSave()` fehlte beim Early-Return in `downloadAttachment()` wenn die Datei bereits existierte

## [1.1.4] - 2026-05-20

### Behoben
- Gesendete Nachricht erschien verzögert — Poll läuft jetzt fire-and-forget im Hintergrund, `loadMessages()` wird sofort danach aufgerufen

## [1.1.3] - 2026-05-20

### Geändert
- Nach dem Senden einer Nachricht wird sofort ein Poll ausgelöst (statt auf den nächsten 10s-Zyklus zu warten) — ACK-Bestätigungen und Antworten erscheinen schneller

## [1.1.2] - 2026-05-20

### Behoben
- Unread-Dot erschien auch für den aktuell geöffneten Chat — Race Condition in `renderChats()` behoben: `lastSeenTime` wird beim jeden Poll-Zyklus für den aktiven Chat aktualisiert

## [1.1.1] - 2026-05-20

### Behoben
- Unread-Dot erschien nach eigenen gesendeten Nachrichten — `lastSeenTime` wird jetzt auch nach dem Senden aktualisiert
- Foto-Toggle-Button zeigt jetzt 📷 / 🚫 statt Text (wie WhatsApp und Telegram)

## [1.1.0] - 2026-05-20

### Neu
- **ACK-Status** für gesendete Nachrichten: ✓ gesendet, ✓✓ zugestellt (grau), ✓✓ gelesen (blau) — `receiptMessage`-Envelopes werden beim Polling ausgewertet, funktioniert in beiden Modi (native und default)
- **HA Notifications**: bei eingehenden Nachrichten wird eine persistente HA-Benachrichtigung erstellt (neue Optionen: `ha_notifications`, `ha_notifications_privacy`, `ha_token`)
- **Unread-Dots**: blauer Punkt in der Chat-Liste für Chats mit ungelesenen Nachrichten — bleibt über Seitenreloads erhalten (localStorage)
- **Media Cleanup**: 🗑️-Button in der Topbar löscht verwaiste Mediendateien (nur sichtbar wenn `download_media: true`)

### Behoben
- "Invalid Date" bei gesendeten Nachrichten — Timestamp aus signal-cli-REST-API wird jetzt immer als Number behandelt

## [1.0.39] - 2026-05-17

### Neu
- Speicheranzeige in der Topbar — zeigt den belegten Speicher des Add-on-Datenverzeichnisses in MB (💾 12.3 MB); aktualisiert sich automatisch alle 60 Sekunden

## [1.0.38] - 2026-05-17

### Neu
- Option `download_media` (Standard: aus) — empfangene Fotos werden heruntergeladen und in der Chat-Ansicht angezeigt; Klick vergrößert das Bild; ohne Option erscheint `📷 Foto` als Text
- „Fotos AN/AUS"-Schalter in der Topbar — blendet Fotos aus; Zustand wird im Browser gespeichert; erscheint nur wenn `download_media` aktiv
- Scroll-Buttons ↑ ↓ in der Topbar — springt direkt an den Anfang oder das Ende der Nachrichten
- Abmelden-Button als ⏻-Symbol (wie WhatsApp und Telegram)

### Geändert
- Topbar-Hintergrund auf Signal-Blau (#2c6bed) — passt zum Signal-Branding

## [1.0.37] - 2026-05-16

### Behoben
- Log-Format: Uhrzeit stand am Ende statt nach `[LEVEL]` — Regex trennt jetzt `[LEVEL]` vom Rest und fügt `[HH:MM:SS]` korrekt dazwischen ein

## [1.0.36] - 2026-05-16

### Geändert
- Log-Format einheitlich: alle Meldungen folgen `[LEVEL] [HH:MM:SS] Nachricht`

## [1.0.35] - 2026-05-16

### Geändert
- README aktualisiert — alle aktuellen Konfigurationsoptionen, REST-API-Endpunkte und Funktionen dokumentiert

## [1.0.34] - 2026-05-16

### Neu
- Option `debug_mode` (Standard: aus) — einschalten für ausführliches Logging: empfangene Envelopes mit Quelle/Inhalt, Duplikat-Erkennung, gespeicherte Nachrichten, Webhook-Aufrufe, gesendete und gelöschte Nachrichten; im Debug-Modus werden auch die GIN-Access-Logs von signal-cli-rest-api ungefiltert ausgegeben

## [1.0.33] - 2026-05-16

### Behoben
- GIN-Access-Logs vollständig unterdrückt — Output von signal-cli-rest-api wird durch grep gefiltert; `[GIN]`-Zeilen und `level=info`-Meldungen erscheinen nicht mehr im Log; Warnungen und Fehler bleiben sichtbar

## [1.0.32] - 2026-05-16

### Behoben
- Log-Spam reduziert — `GIN_MODE=release` unterdrückt die GIN-HTTP-Access-Logs von signal-cli-rest-api; periodische „Loaded X contacts/groups"-Meldungen entfernt

## [1.0.31] - 2026-05-16

### Behoben
- Löschen-Button wurde beim Hovern nicht rot — CSS-Spezifität von `html.dark .del-btn` überschrieb `.del-btn:hover`; `!important` behebt den Vorrang

## [1.0.30] - 2026-05-16

### Geändert
- Löschen funktioniert jetzt immer lokal (Nachricht verschwindet sofort aus der UI); plattformseitiges "Für alle löschen" wird im Hintergrund versucht — ältere signal-cli-rest-api-Versionen unterstützen das nicht, der lokale Delete läuft aber immer durch

## [1.0.29] - 2026-05-16

### Behoben
- Löschen-Symbol im Dark Mode nicht sichtbar — Emoji 🗑 ignoriert CSS `color`; ersetzt durch `✕` mit expliziter Farbsteuerung (grau im Ruhezustand, rot beim Hovern)

## [1.0.28] - 2026-05-16

### Behoben
- Dieselbe Person erschien nach Neustart in einem zweiten Chat — Telefonnummer wurde mal mit, mal ohne `+` gespeichert; `normPhone()` normalisiert jetzt einheitlich auf `+Prefix` und mergt bestehende Duplikate beim Start

## [1.0.27] - 2026-05-16

### Geändert
- Löschen-Button erscheint jetzt seitlich neben der Sprechblase (links bei gesendeten, rechts bei empfangenen Nachrichten) statt innerhalb der Blase

## [1.0.26] - 2026-05-16

### Neu
- Nachrichten löschen — Mülleimer-Symbol erscheint beim Hovern über eine Nachricht; sendet "deleteForEveryone" via signal-cli-rest-api

### Behoben
- "Abmelden"-Button tat nichts — `window.confirm()` in HA Ingress blockiert; Bestätigungsdialog entfernt

## [1.0.25] - 2026-05-16

### Geändert
- Sidebar-Icon auf `phu:signal` geändert

## [1.0.24] - 2026-05-16

### Geändert
- Sidebar-Icon auf `mdi:message-text` geändert

## [1.0.23] - 2026-05-16

### Geändert
- Sidebar-Icon auf `phu:signal` geändert (passend zum installierten Icon-Pack)

## [1.0.22] - 2026-05-16

### Behoben
- `dark_mode`/`native_mode` false hatte keinen Effekt — jq `//`-Operator behandelt `false` als leer; explizites `if`-Statement verwendet

## [1.0.21] - 2026-05-16

### Neu
- Option `dark_mode` (Standard: aus = heller Hintergrund) in den Add-on-Einstellungen — einschalten für dunkles Theme

## [1.0.20] - 2026-05-16

### Neu
- Emoji-Tastatur in der Chat-Eingabe — 😊-Button öffnet Picker mit ~100 Emojis; Klick fügt Emoji an der Cursor-Position ein

## [1.0.19] - 2026-05-16

### Geändert
- Port von 3002 auf 17777 geändert (3002 auf diesem System bereits belegt)

## [1.0.18] - 2026-05-16

### Neu
- Option `native_mode` (Standard: ein) in den Add-on-Einstellungen — ausschalten für den Java-Modus falls native Probleme macht
- Chat-Liste und Nachrichtenverlauf werden in `/data/chats.json` und `/data/messages.json` gespeichert und nach Neustart wiederhergestellt

### Behoben
- Chats nach Neustart leer — `chatMap` und `messagesByChatId` waren nur im Arbeitsspeicher; jetzt persistent auf der Disk

## [1.0.17] - 2026-05-16

### Behoben
- Session nicht persistent — falsche Umgebungsvariable `SIGNAL_CLI_CONFIG` statt `SIGNAL_CLI_CONFIG_DIR`; entrypoint.sh ignorierte den Pfad und schrieb immer nach `/home/.local/share/signal-cli`

## [1.0.16] - 2026-05-16

### Behoben
- Session nach Neustart verloren — Health-Check in run.sh erkannte /v1/accounts 500 (native mode braucht länger) als Datenfehler und löschte `/data/signal-cli`; Auto-Wipe entfernt

## [1.0.15] - 2026-05-16

### Geändert
- `MODE=native` wieder aktiviert für niedrige CPU-Auslastung; funktioniert jetzt korrekt da `SIGNAL_CLI_CONFIG` den richtigen Datenpfad setzt

## [1.0.14] - 2026-05-16

### Behoben
- QR-Code schlägt mit 400 fehl wenn Symlink auf `/home` gesetzt war — Ursache: Symlink verändert das Verhalten von signal-cli; stattdessen wird jetzt `SIGNAL_CLI_CONFIG=/data/signal-cli` als Umgebungsvariable gesetzt (kein Symlink mehr nötig)

## [1.0.13] - 2026-05-16

### Behoben
- Korrupte Daten in `/data/signal-cli` (von inkompatiblem Modus) führen zu 500/400 — beim Start wird `/v1/accounts` geprüft; bei 500 werden die Daten automatisch gelöscht und signal-cli neu gestartet

## [1.0.12] - 2026-05-16

### Behoben
- `MODE=native` gibt 400/500 zurück weil es kein Konto-Linking unterstützt — zurück auf Standard-Modus; reduzierte Polling-Intervalle bleiben zur CPU-Entlastung

## [1.0.11] - 2026-05-16

### Behoben
- QR-Code erscheint nicht — Timeout von 30s auf 120s erhöht (native-Modus braucht länger); automatischer Retry nach 5s; Fehlermeldung wird angezeigt statt stummes Warten

## [1.0.10] - 2026-05-16

### Behoben
- Session überlebt Neustart nicht — Symlink zeigte auf `/root/.local/share/signal-cli`, signal-cli schreibt aber als User `signal-api` nach `/home/.local/share/signal-cli`; Symlink korrigiert

## [1.0.9] - 2026-05-16

### Behoben
- Hohe CPU-Auslastung (~37%) — signal-cli läuft jetzt im `native`-Modus als Daemon (einmalig starten statt bei jedem API-Aufruf neu); Polling-Intervalle reduziert (checkStatus 60s wenn gelinkt, pollMessages 10s)

## [1.0.8] - 2026-05-16

### Neu
- Kontakte und Gruppen werden nach dem Verknüpfen automatisch geladen (`/v1/contacts`, `/v1/groups`) und in der Chat-Liste angezeigt
- Kontakte/Gruppen werden alle 60 Sekunden aktualisiert

## [1.0.7] - 2026-05-16

### Behoben
- `/v1/qrcodelink` gibt ein PNG-Bild zurück, kein Text-URI — Bild wird jetzt direkt als Data-URL angezeigt statt als QR-Code neu generiert zu werden

## [1.0.6] - 2026-05-16

### Behoben
- QR-Code: SVG wird jetzt direkt ins DOM injiziert statt als Base64-Data-URL — kein Skalierungsartefakt mehr
- QR-Code zeigt jetzt die rohe `sgnl://`-URI als Text (zur Kontrolle)
- Neuer "QR-Code neu laden"-Button zum Erzwingen eines frischen Codes

## [1.0.5] - 2026-05-16

### Behoben
- QR-Code immer noch unlesbar — PNG durch SVG ersetzt (vektorbasiert, immer scharf), Darstellungsgröße auf 320px erhöht

## [1.0.4] - 2026-05-16

### Behoben
- QR-Code zu klein und zu dicht zum Scannen — Fehlerkorrektur auf Stufe L gesenkt, Ausgabegröße auf 512px erhöht, Darstellung auf 280px vergrößert

## [1.0.3] - 2026-05-16

### Geändert
- Port von 3001 auf 3002 geändert (3001 auf manchen HA-Systemen bereits belegt)

## [1.0.2] - 2026-05-16

### Behoben
- signal-cli-rest-api band auf Port 3001 statt 8080 — `PORT` wird jetzt erst nach dem Start von `/entrypoint.sh` gesetzt
- Readiness-Check schlug bei HTTP 404 fehl — `curl -f` durch `curl -s` ersetzt

## [1.0.1] - 2026-05-16

### Geändert
- Port von 3000 auf 3001 geändert (Konflikt mit WhatsApp Add-on)

## [1.0.0] - 2026-05-16

### Erstveröffentlichung

- Signal Messenger Session via QR-Code verknüpfen (bestehendes Signal-Konto)
- Web-UI direkt in der HA-Sidebar (QR-Anzeige, Chat-Liste, Konversation)
- Chat-Liste mit letzter Nachricht und Zeitstempel
- Nachrichten senden und empfangen in Echtzeit
- Responsives Design für Desktop und Handy
- REST-API: `GET /api/status`, `GET /api/chats`, `GET /api/messages/:id`, `POST /api/send`
- Webhook für eingehende Nachrichten (konfigurierbare URL)
- Session-Persistenz unter `/data/signal-cli` (überlebt Neustarts)
- Basiert auf [signal-cli-rest-api](https://github.com/bbernhard/signal-cli-rest-api)
