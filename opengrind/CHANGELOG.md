# Changelog

## [1.6.0] - 2027-01-02
- Standort per Schalter aus Home Assistant: `location_switch`, zum Beispiel `input_boolean.grindr_standort`. Nur wenn er an ist, wird der Standort übernommen, sonst bleibt der letzte Ort. Umschalten geht ohne Neustart des Add-ons und wirkt beim nächsten Start von Open Grind

## [1.5.0] - 2027-01-01
- Standort aus Home Assistant übernehmen: `location_entity`, zum Beispiel `person.max`. Ab Werk aus, dann wählst du den Ort weiter in Open Grind

## [1.4.1] - 2027-01-01
- Handy: Beim Tippen und Scrollen mit dem Finger erscheint kein Mauszeiger mehr

## [1.4.0] - 2027-01-01
- Meldung aufs Handy bei neuer Nachricht über die Home-Assistant-App: `notify_service`. Ab Werk steht dort nur „Neue Nachricht“, mit `notify_privacy: false` auch Absender und Anzahl
- Neue Taps werden zu festen Uhrzeiten abgefragt (`tap_times`, zum Beispiel `12:00, 20:00`) statt bei jeder Nachrichten-Abfrage. So bist du nur kurz online. **Die Option `check_taps` entfällt**, wer sie nutzte, trägt jetzt Uhrzeiten ein
- Die Zahl der neuen Taps bleibt im MessengerPortal stehen, bis du Open Grind öffnest

## [1.3.0] - 2027-01-01
- Meldet dem MessengerPortal (ab 2.0.3), ob du bei Grindr gerade als online angezeigt wirst

## [1.2.0] - 2027-01-01
- Neuer Ordner für Fotos und Videos im Netzwerk: `app_configs/<…>_opengrind`. Was dort liegt, siehst du in Open Grind beim Auswählen, das Neueste zuerst. Fotos aus dem bisherigen Ordner ziehen automatisch um
- Behoben: Am Handy war das Auswahlfenster breiter als der Bildschirm, der Knopf zum Öffnen war nicht erreichbar
- Hochladen vom Handy über die Leiste links geht direkt, ohne erst den Ordner zu suchen

## [1.1.0] - 2027-01-01
- Echte Zahl der ungelesenen Nachrichten für das MessengerPortal (ab 2.0.2), auch wenn Open Grind beendet ist. Wie oft abgefragt wird und wann Ruhe ist, stellst du mit `check_interval_minutes` und `quiet_hours` ein
- Neue Taps zählen: `check_taps`, ab Werk aus, weil dich jede dieser Abfragen bei Grindr rund 10 Minuten als online anzeigt
- Handy: Wischen mit einem Finger scrollt. Ziehen mit gedrückter Maustaste geht jetzt mit zwei Fingern
- Behoben: Die eingestellte Zeitzone wirkte nicht, es galt immer UTC

## [1.0.0] - 2027-01-01
- Erste Version mit Open Grind 0.1.0-rc.3
- Open Grind läuft nur, solange die Seite offen ist, und wird danach beendet (`offline_after_minutes`)
- Das Bild passt sich dem Gerät an: am Handy erscheint die Handy-Ansicht von Open Grind
