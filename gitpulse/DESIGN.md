---
name: GitPulse
description: GitHub-Übersicht für Home Assistant, hell, ruhig, die nächste Aufgabe zuerst
colors:
  bg: "#f6f7f9"
  surface: "#ffffff"
  surface-2: "#eceff3"
  border: "#e5e7eb"
  border-strong: "#d1d5db"
  text: "#1f2937"
  text-2: "#4b5563"
  muted: "#5b6472"
  accent: "#1f5bd8"
  on-accent: "#ffffff"
  green: "#14713f"
  yellow: "#875300"
  red: "#c21a28"
  purple: "#6d3ad8"
  orange: "#a83c00"
  dark-bg: "#11151c"
  dark-surface: "#191f29"
  dark-surface-2: "#252d3a"
  dark-text: "#e6eaf0"
  dark-accent: "#82adff"
typography:
  display:
    fontFamily: "Inter, system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: "32px"
  headline:
    fontFamily: "Inter, system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: "32px"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter, system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 600
  body:
    fontFamily: "Inter, system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Inter, system-ui, 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "32px"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "4px 12px"
    height: "32px"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.md}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
  nav-item:
    textColor: "{colors.text-2}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
---

# Design System: GitPulse

## Overview

**Creative North Star: „Der aufgeräumte Schreibtisch“**

GitPulse sieht aus wie ein vertrautes Werkzeug, nicht wie eine Werbeseite. Maßstab sind GitHub und Home Assistant: weiße Karten auf kühlem Hellgrau, feine Linien, eine Schrift, ein Blau. Wer die Seite öffnet, liest zuerst, was zu tun ist, und findet den Knopf dafür in derselben Zeile.

Quelle aller Werte ist der Kopf von `templates/index.html`. `templates/login.html` führt dieselben Farben.

**Key Characteristics:**
- Leiste links am PC (232px), unten am Handy (fünf Felder)
- Feste Spalten in Listen: Symbol, Text, Alter, Knopf
- Farbe nur für Auswahl, Hauptaktion und Zustand
- Hell und dunkel gleichwertig

## Colors

Kühles Grau mit einem Blau. Die dunkle Fassung ist eine eigene Palette in Schiefergrau, keine Umkehrung.

### Primary
- **Blau** (`--accent`): gewählter Bereich, gewählter Filter, Hauptaktion, Ungelesenes.

### Neutral
- **Grund** (`--bg`), **Karte** (`--surf`), **gedrückt und überfahren** (`--surf2`).
- **Text** in drei Stufen: `--text` für Titel, `--text2` für Bedienelemente, `--muted` für Grund, Alter und Zähler.
- **Linien**: `--border` zwischen Zeilen und um Karten, `--border2` um alles Bedienbare.

### Zustand
- **Rot** fehlgeschlagen, kritisch, löschen. **Grün** erfolgreich, offen. **Gelb** läuft, läuft ab, neues Issue. **Orange** hoher Schweregrad, abgebrochen. **Violett** gemergt, Review.

### Named Rules
**Die 4,5-Regel.** Jede Textfarbe hält 4,5:1 auf Grund, Karte und ihrer eigenen 10-%-Tönung, in beiden Fassungen. Neue Farben vor dem Einbau nachrechnen.

**Die Zwei-Zeichen-Regel.** Ein Zustand ist nie nur Farbe. Dazu gehört ein Symbol, ein Wort oder eine Form, zum Beispiel der höhere Balken für einen roten Lauf.

## Typography

**Schrift:** Inter in 400 bis 600, ausgeliefert in `static/fonts/`, nie von fremden Servern. **Code, Branches und Commits:** die Festbreitenschrift des Geräts.

### Hierarchy
- **Display** (600, 26px): Kennzahlen.
- **Headline** (600, 24px, am Handy 20px): Titel des Bereichs, einmal je Seite.
- **Title** (600, 16px): Kartenköpfe. Dialogtitel 18px.
- **Body** (400, 14px): Text. Titel einer Zeile in 600.
- **Label** (500, 13px): Knöpfe, Filter, Grund und Alter. 12px nur für Nebenangaben.

Zahlen stehen mit gleich breiten Ziffern (`tabular-nums`).

## Layout

Leiste 232px, Inhalt bis 1520px breit mit 32px Rand, am Handy 16px. Karten haben 16px Abstand und 16px Innenrand, Zeilen 12px.

- **ab 1200px:** Aufgabenliste links, Repos rechts (432px)
- **bis 1199px:** beides untereinander
- **bis 899px:** Leiste unten: Übersicht, Pull Requests, Issues, CI, „Mehr“
- **bis 600px:** Kennzahlen zu zweit, Knopf unter dem Text, Filter als Zeile zum Wischen

Bei Touch sind Knöpfe 44px hoch, Filter und kleine Knöpfe 36px.

## Elevation & Depth

Karten liegen flach, Linien trennen. Schatten gibt es nur für das, was über der Seite schwebt: Dialog, Menü, Meldung und das offene „Mehr“ (`--shadow`).

## Shapes

Karten 10px, Bedienelemente 8px, kleine Marken 6px. Symbole sind Lucide mit 1,5px Strich aus `templates/_icons.html`, 16px im Text und 18px in Leiste und Aufgabenliste.

## Components

### Buttons
Weiß mit Linie (`.act-btn`, `.hdr-btn`). Die wichtigste Aktion einer Zeile hat blauen Text. Gefüllt (`.primary`, `.modal-btn-confirm`) ist höchstens ein Knopf je Dialog oder leerem Zustand, rot gefüllt (`.danger`) nur, wenn etwas verloren geht.

### Navigation
`.tab` in `.side`: Symbol, Wort, Punkt, Zähler. Gewählt heißt blaue Schrift auf 10 % Blau. Am Handy liegt der Zähler am Symbol.

### Aufgabenzeile
`.att-row`: Symbol in der Farbe der Dringlichkeit (rot jetzt, blau heute, grau hat Zeit), Titel, Grund mit Repo, Alter, ein Hauptknopf. Nur fehlgeschlagene Workflows haben davor einen zweiten, leisen Knopf „Bestätigen“ (`.act-btn-quiet`). Bestätigte Zeilen haben ein graues Symbol und liegen eingeklappt unter der Liste. Die Reihenfolge bestimmt `attention()`.

### Kennzahl
`.stat-chip`: Zahl, darunter das Wort, die ganze Kachel ist der Knopf. Ein Punkt oben rechts meldet Neues.

### Lauf-Balken
`.ro-lamp`: die letzten zehn Läufe, neuester rechts. Erfolgreich 14px, fehlgeschlagen 22px und rot, abgebrochen 8px, übersprungen nur umrandet.

### Filter
`.ci-filter-btn` und `.repo-tab`: gewählt wie in der Leiste, dazu eine blaue Linie.

## Do's and Don'ts

### Do:
- **Do** vorhandene Klassen und Variablen verwenden, bevor neue entstehen.
- **Do** bei jeder Meldung Repo, Grund und nächsten Schritt nennen.
- **Do** fehlgeschlagene Abrufe als Fehler zeigen, nie als „0“ oder „nichts zu tun“.
- **Do** Texte in `locales/de.json` und `locales/en.json` zugleich anlegen.

### Don't:
- **Don't** Farbe als Schmuck einsetzen.
- **Don't** farbige Seitenstreifen oder Unterstriche an Zeilen und Bereichen ergänzen, sie lesen sich wie eine zweite Auswahl.
- **Don't** Emojis oder Textzeichen als Symbole nehmen.
- **Don't** Schriften, Skripte oder Bilder von fremden Servern laden.
