---
version: 1
slug: "server-js"
primary_target: "server.js"
related_targets: []
---

# Oberfläche: WhatsApp-Add-on

- **Scope:** ganze Web-Oberfläche in `server.js` (Chats, Chat, Dialoge, Start/QR, Offline)
- **Mode:** operate
- **Audience:** Privatleute mit Home Assistant, gleich oft am PC und am Android-Handy
- **Job:** Nachricht sehen, verstehen, antworten
- **Constraints:** alle Funktionen bleiben; relative Pfade (Ingress); de/en/es; hell und dunkel; Löschen nie neben Alltagsaktionen; ein Aufbau für alle Dialoge; Add-on-Farbe in wenigen Variablen, weil Telegram und Signal den Aufbau übernehmen
- **Offen:** Leiste grün statt blau (Skizze war blau), dem Nutzer angekündigt, nicht bestätigt

## Direction contract

- **THESIS:** Jeder Chat hat eine eigene Plakatfarbe, und der offene Chat trägt sie groß. So sieht man vor dem Tippen, wem man schreibt. Abgelehnt: eine graue Oberfläche mit einem Akzent.
- **OWN-WORLD:** Flache Farbfelder aus der Palette von München 1972 (Hellgrün, Orange, Hellblau, Gelb, Lachs, Blau, Grün; Türkis statt Silber, weil ein grauer Chat wie deaktiviert wirkte), Tinte in Dunkelblau statt Schwarz, Streifen in vier Farbstufen, Figtree, Radius 4, keine Schatten außer bei Ebenen darüber. Rot gibt es nur beim Löschen und beim Abmelden (löscht die Anmeldung).
- **STORY:** Leiste sagt, wo ich bin; Liste sagt, wer wartet; Farbfeld sagt, mit wem ich rede; Antworten und weiter.
- **FIRST VIEWPORT:** 88 px Leiste in Add-on-Farbe mit sechs beschrifteten Zielen, 376 px Liste mit 48-px-Farbkacheln, rechts der Chat mit 80 px Farbkopf und Streifen, unten Eingabe mit beschriftetem „Senden“. Handy: Liste oder Chat, Leiste unten.
- **FORM:** Erscheinungsbild München 1972, Platz 4 der eigenen Liste, seed:cfb875d562cb123c
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signatur: Streifen schieben sich beim Öffnen eines Chats einmal ein; beim Laden laufen dieselben vier Streifen als Ladeanzeige.
