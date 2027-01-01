---
version: 1
slug: "server-js"
primary_target: "server.js"
related_targets: []
---

# Oberfläche: Signal-Add-on

- **Scope:** ganze Web-Oberfläche in `server.js` (Chats, Chat, Dialoge, Story, Start/QR, Offline)
- **Mode:** operate
- **Audience:** Privatleute mit Home Assistant, gleich oft am PC und am Android-Handy
- **Job:** Nachricht sehen, verstehen, antworten
- **Constraints:** alle Funktionen bleiben; relative Pfade (Ingress); de/en/es; hell und dunkel; Aufbau, Variablen und Wörter wie in `whatsapp/server.js`, nur der Block „Add-on-Farbe“ ist anders; `mystatus.js` bleibt gleich wie in Telegram; Löschen nie neben Alltagsaktionen
- **Entschieden vom Nutzer:** Olympia 72 wie WhatsApp; Add-on-Farbe Signal-Blau `#2c6bed`; Version 2.0.0 (vier Stellen nur für Bot-Updates)

## Direction contract

- **THESIS:** Wer WhatsApp bedienen kann, kann Signal bedienen: gleiche Plätze, gleiche Wörter. Das Blau der Leiste sagt, in welchem Messenger man ist, die Chatfarbe sagt, mit wem man schreibt. Abgelehnt: eine eigene Oberfläche nur für Signal.
- **OWN-WORLD:** Erscheinungsbild München 1972 aus `whatsapp/DESIGN.md`: flache Farbfelder, Tinte in Dunkelblau, vier Streifen, Figtree, Radius 4, keine Schatten außer bei Ebenen darüber. Leiste, Dialogkopf und Haupttaste in Signal-Blau. Rot nur beim Löschen und Abmelden.
- **STORY:** Leiste sagt, wo ich bin; Liste sagt, wer wartet; Farbfeld sagt, mit wem ich rede; antworten und weiter.
- **FIRST VIEWPORT:** 88 px Leiste in Signal-Blau mit drei beschrifteten Zielen (Chats, Story, Mehr), 376 px Liste mit 48-px-Farbkacheln, rechts der Chat mit 80 px Farbkopf und Streifen, unten Eingabe mit beschriftetem „Senden“. Handy: Liste oder Chat, Leiste unten.
- **FORM:** Nicht gewürfelt, vom Nutzer vorgegeben: „Gemeinsamer Aufbau“ für alle Messenger, Look „Olympia 72“ aus der Entscheidung im WhatsApp-Add-on. seed: none (pinned)
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signatur: Streifen schieben sich beim Öffnen eines Chats einmal ein; beim Laden laufen dieselben vier Streifen als Ladeanzeige.
