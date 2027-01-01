---
version: 1
slug: "templates-index-html"
primary_target: "templates/index.html"
related_targets: ["templates/login.html"]
---

# Oberfläche: GitPulse

- **Scope:** ganze Web-Oberfläche in `templates/index.html` (Rahmen, neue Übersicht, alle Reiter, Dialoge) und `templates/login.html`
- **Mode:** operate
- **Audience:** Betreiber eigener GitHub-Repos mit Home Assistant, auch ohne Vorwissen, am PC und am Android-Handy
- **Job:** Was braucht mich jetzt? Erkennen, öffnen, erledigen
- **Constraints:** alle Funktionen bleiben; Ingress-Pfade; de/en; hell und dunkel; keine fremden Server; Kontrast 4,5:1; kein Build-Schritt
- **Proof:** echte Daten aus `/api/data`; Testdaten nur lokal

## Direction contract

- **THESIS:** Das vertraute Werkzeug, sauber ausgeführt: Seitenleiste, Kennzahlen, eine Aufgabenliste mit dem passenden Knopf in jeder Zeile. Abgelehnt: eine Startseite, die nur Zahlen wiederholt.
- **OWN-WORLD:** Weiße Karten (Radius 10, feine Linie, kein Schatten) auf kühlem Hellgrau #f6f7f9, Tinte #1f2937, ein Blau #1f5bd8 für Auswahl und Hauptaktion, Farbe sonst nur als Zustand. Inter, 14 px Grundgröße. Dunkel als eigenes Schiefergrau.
- **STORY:** Leiste sagt, wo ich bin; Kennzahlen sagen, wie viel offen ist; die Liste sagt, was zuerst; der Knopf erledigt es oder führt genau dorthin.
- **FIRST VIEWPORT:** 232 px Leiste mit beschrifteten Bereichen und Zählern; Kopfzeile mit Titel und Knöpfen; vier Kennzahlen; darunter links „Braucht Aufmerksamkeit“ mit Symbol, Titel, Grund, Alter und Knopf in festen Spalten, rechts die Repo-Tabelle mit Zustand und Balken der letzten Läufe. Handy: Leiste unten mit vier Zielen und „Mehr“.
- **FORM:** Das Übliche (Kategorie-Standard), vom Nutzer auf der Auswahlseite gewählt, statt Platz 6 der eigenen Liste, seed:9b16050604c1c527. Maßstab laut Nutzer: GitHub und Home Assistant
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Skizze: `.impeccable/mocks/decision/canon.html` (nur lokal). Bewegung: nur Zustandswechsel, 150 ms.
