---
version: 1
slug: "templates-index-html"
primary_target: "templates/index.html"
related_targets: ["templates/login.html","templates/share.html","templates/status_queue.html","templates/proxy_offline.html","gen_nginx.py"]
---

# Oberfläche: MessengerPortal

- **Scope:** alle Seiten in `templates/` (Start, Anmeldung, „Senden an“, Status-Ablage, „Nicht erreichbar“) und der Knopf „Portal“ aus `gen_nginx.py`
- **Mode:** operate
- **Audience:** Privatleute mit Home Assistant, am PC und am Android-Handy
- **Job:** sehen, wo Neues ist; Messenger öffnen; an einen Chat senden; Status sammeln und posten. Alle vier sind gleich wichtig
- **Constraints:** alle Funktionen bleiben; Links über `url_for` oder relativ (Ingress); de/en/es; hell und dunkel; Maße, Menüs und Dialoge wie in `whatsapp/DESIGN.md`; Löschen nie neben Alltagsaktionen; Rot nur für Löschen und Abmelden
- **Entschieden vom Nutzer (2027-01-01):** Teil der Messenger-Familie, Aufbau „Drei Bahnen“, Umfang alle Seiten, Version 2.0.0

## Direction contract

- **THESIS:** Jeder Messenger ist eine Bahn in seiner Farbe. Kräftig heißt: Hier wartet etwas. Blass heißt: nichts Neues. Abgelehnt: das Raster aus gleichen Kacheln mit Symbol, Name und Knopf.
- **OWN-WORLD:** Erscheinungsbild München 1972 aus `whatsapp/DESIGN.md`: flache Felder, Tinte, Streifen in Farbstufen, Figtree, Radius 4, keine Schatten außer bei Ebenen darüber. Farbe des Portals ist die Tinte aus dem Symbol, die drei Messenger bringen Grün, Hellblau und Blau.
- **STORY:** Die Zahl sagt, wie viel wartet; der Name sagt, von wem; ein Klick auf die Bahn öffnet den Messenger. Darunter geht Senden und Ablegen ohne Umweg.
- **FIRST VIEWPORT:** 88 px Leiste in Tinte mit Start, Senden, Ablage und Mehr. Daneben drei Bahnen über die volle Breite: große Zahl, Name mit Zustand, letzter Absender, rechts vier Streifen mit „Öffnen“. Unten zwei Felder: „Senden an …“ mit Textfeld und Status-Ablage mit den nächsten Einträgen. Handy: gleiche Bahnen, Leiste unten.
- **FORM:** Aufbau 4 von 7 („Drei Bahnen“), vom Nutzer gewählt aus dem Wurf seed:be151f4a60d9433b
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signatur: Kommt etwas Neues, füllt sich die Bahn mit ihrer Farbe und die vier Streifen schieben sich einmal ein. Bei reduzierter Bewegung steht alles still.
