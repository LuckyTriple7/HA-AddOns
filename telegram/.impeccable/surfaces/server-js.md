---
version: 1
slug: "server-js"
primary_target: "server.js"
related_targets: []
---

# Oberfläche: Telegram-Add-on

- **Scope:** ganze Web-Oberfläche in `server.js` (Chats, Chat, Dialoge, Anmeldung, Offline, HTML-Export); Story, Profil und Datenschutz aus `mystatus.js` nur über den Style
- **Mode:** operate
- **Audience:** Privatleute mit Home Assistant, gleich oft am PC und am Android-Handy
- **Job:** Nachricht sehen, verstehen, antworten
- **Constraints:** alle Funktionen bleiben; relative Pfade (Ingress); de/en/es; hell und dunkel; Löschen nie neben Alltagsaktionen; Aufbau, Namen und Maße wie im WhatsApp-Add-on; `mystatus.js` byte-gleich mit Signal
- **Bestätigt (2027-01-01):** Umfang „komplett neu“, gemeinsame Familie mit WhatsApp, Farben müssen zu Telegram passen, Version 2.0.0.0

## Direction contract

- **THESIS:** Jeder Chat hat seine Telegram-Kontaktfarbe, und der offene Chat trägt sie groß. So sieht man vor dem Tippen, wem man schreibt. Abgelehnt: der bisherige Nachbau der Telegram-App.
- **OWN-WORLD:** Aufbau und Formen aus dem WhatsApp-Add-on (München 1972: flache Felder, vier Streifen, Figtree, Radius 4, keine Schatten außer bei Ebenen darüber), Farben aus Telegram: Blau #2aabee für Leiste und „Senden“, Nachtblau im Dunkeln, acht Kontaktfarben aus Telegram Desktop mit Tinte als Schrift. Rot gibt es nur beim Löschen und beim Abmelden.
- **STORY:** Leiste sagt, wo ich bin; Liste sagt, wer wartet; Farbfeld sagt, mit wem ich rede; Antworten und weiter.
- **FIRST VIEWPORT:** 88 px Leiste in Telegram-Blau mit Chats, Story und Mehr, 376 px Liste mit 48-px-Farbkacheln (Symbol für Gruppe, Kanal und Bot, sonst Kürzel), rechts der Chat mit 80 px Farbkopf und Streifen, unten Eingabe mit Anhang, Emoji, Befehlen und beschriftetem „Senden“. Handy: Liste oder Chat, Leiste unten.
- **FORM:** von WhatsApp übernommen (Erscheinungsbild München 1972), seed:cfb875d562cb123c
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signatur: Streifen schieben sich beim Öffnen eines Chats einmal ein; beim Verbinden laufen dieselben vier Streifen als Ladeanzeige.
