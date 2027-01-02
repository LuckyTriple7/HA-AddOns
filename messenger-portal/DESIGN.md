---
name: MessengerPortal für Home Assistant
description: Jeder Messenger ist eine Bahn in seiner Farbe; kräftig heißt, hier wartet etwas.
colors:
  portal-ink: "#0b2a3f"
  portal-ink-dark: "#0f3a55"
  cta-dark: "#cfe2ec"
  rail-active-dark: "#dbe8ef"
  whatsapp: "#00804a"
  whatsapp-deep: "#0a4f33"
  telegram: "#2aabee"
  telegram-deep: "#2b5278"
  signal: "#2c6bed"
  signal-deep: "#1b3f87"
  other: "#48606f"
  other-deep: "#2c4450"
  not-running: "#dde5e9"
  not-running-dark: "#0d1a22"
  ground: "#eef2f4"
  surface: "#ffffff"
  fill: "#eef2f4"
  fill-strong: "#dde5e9"
  line: "#d5dde2"
  edge: "#7c919e"
  ink: "#0b2a3f"
  ink-soft: "#48606f"
  ground-dark: "#0d1a22"
  surface-dark: "#13242f"
  fill-dark: "#1c3240"
  fill-strong-dark: "#274252"
  ink-dark: "#eaf1f4"
  ink-soft-dark: "#a5b8c3"
  danger: "#c2301c"
  danger-dark: "#ff8a76"
  warn: "#ffe2ad"
  warn-dark: "#4d3710"
  mark: "#ffd23c"
typography:
  display:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "160px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  control:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
  label:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  inner: "2px"
  base: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.fill-strong}"
  button-primary:
    backgroundColor: "{colors.portal-ink}"
    textColor: "{colors.surface}"
    typography: "{typography.control}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-primary-dark:
    backgroundColor: "{colors.cta-dark}"
    textColor: "{colors.portal-ink}"
  button-plate:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-plate-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  rail-item:
    textColor: "{colors.ink-dark}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    height: "60px"
  rail-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.portal-ink}"
  band-new:
    backgroundColor: "{colors.whatsapp}"
    textColor: "{colors.surface}"
    padding: "16px 0"
  band-off:
    backgroundColor: "{colors.not-running}"
    textColor: "{colors.ink-soft}"
  target-chip:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 12px"
    height: "36px"
  input:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "10px 14px"
    height: "44px"
  avatar:
    rounded: "{rounded.base}"
    size: "48px"
---

# Design System: MessengerPortal für Home Assistant

## Overview

**Creative North Star: „Das Leitsystem von München 1972“**

Jeder Messenger ist eine Bahn über die volle Breite, in seiner eigenen Farbe. Eine kräftige Bahn heißt: Hier wartet etwas. Eine blasse heißt: nichts Neues. Die große Zahl sagt, wie viel wartet, und ein Klick auf die Bahn öffnet den Messenger.

Das Portal selbst hat die Tinte aus seinem Symbol. Grün, Hellblau und Blau gehören immer den drei Messengern. Hell und Dunkel sind gleichwertig; im Dunkeln nehmen die Bahnen den tiefen Ton des jeweiligen Messengers.

Das Portal gehört zur Messenger-Familie (Look „Olympia 72“). Schrift, Flächen, Knöpfe, Menüs, Dialoge und Symbol sind in `../whatsapp/DESIGN.md` festgelegt, und diese Datei ist dafür maßgeblich. Hier steht, was nur das Portal hat. Der gemeinsame Stil aller Seiten liegt in `static/portal.css`.

**Key Characteristics:**
- Kräftige Farbe heißt „neu“, nicht „wichtig“ und nicht „schön“
- Drei Messengerfarben, ein Portal in Tinte
- Die Zahl ist das größte Element der Seite
- Flach, ohne Schatten, außer bei Ebenen über der Seite

## Colors

Tinte als Grundton des Portals, dazu drei flache Messengerfarben auf kühlem Hellgrau oder tiefem Blaugrau.

### Primary
- **Portal-Tinte** (#0b2a3f hell, #0f3a55 dunkel): Leiste, Kopf der Unterseiten und der Dialoge (`--app`). Die Haupttaste (`--cta`) ist hell ebenfalls #0b2a3f mit weißer Schrift, im Dunkeln #cfe2ec mit Tinte.

### Secondary
Messengerfarben gibt es nur in Bereichen mit `data-m`. Der Block setzt `--c` (kräftig), `--on-c` (Schrift darauf) und `--deep` (dunkler Ton, zugleich die dunkle Leiste des Add-ons).
- **WhatsApp-Grün** (#00804a, tief #0a4f33): Schrift weiß.
- **Telegram-Blau** (#2aabee, tief #2b5278): Schrift darauf ist Tinte, denn Weiß erreicht dort keine 4.5:1. Auf dem tiefen Ton steht Weiß.
- **Signal-Blau** (#2c6bed, tief #1b3f87): Schrift weiß.
- **Anderer Messenger** (#48606f, tief #2c4450): Ausweichfarbe für ein Symbol ohne eigene Farbe.

Daraus entstehen per `color-mix` die Stufen, die alle Seiten benutzen:
- `--full`, `--full-ink`: kräftige Fläche und ihre Schrift. Hell ist das `--c`, dunkel `--deep`.
- `--pale`: blasse Fläche, 16 Prozent der Farbe auf Weiß (dunkel 26 Prozent von `--deep` auf der Fläche).
- `--s1` bis `--s4`: Streifen auf kräftigem Grund.
- `--p1` bis `--p4`: Streifen auf blassem Grund.

### Neutral
- **Aus** (`--off`, #dde5e9 hell, #0d1a22 dunkel): Der Messenger läuft nicht. Gilt für die Bahn und für den Balken der Seite „Nicht erreichbar“, immer mit leiser Tinte als Schrift.
- **Tinte, leise Tinte, Grund, Fläche, Füllung, Warnung, Löschen:** gleiche Werte und Aufgaben wie in `../whatsapp/DESIGN.md`.

### Named Rules
**Die Kräftig-Regel.** Auf dem Start ist eine Bahn nur dann kräftig, wenn dort etwas Neues wartet. Blass heißt „nichts Neues“, `--off` heißt „läuft nicht“. Ein Verbindungsproblem ändert die Bahnfarbe nicht, es steht als gelbes Schild beim Zustand.
**Die Messengerfarben-Regel.** Grün, Hellblau und Blau stehen nur für ihren Messenger. Ein Portal-Element ohne Messenger bleibt in Tinte oder neutral.
**Die Rot-Regel.** Rot steht nur für Löschen und Abmelden. Fehlgeschlagene Einträge und Störungen sind gelb (`--warn`).

## Typography

**Schrift:** Figtree (Variable Font 400 bis 700, liegt unter `static/`, SIL OFL 1.1), Ausweichschrift system-ui.

### Hierarchy
- **Display** (700, 160px, 1, -0.04em): nur die Zahl der Bahn. Zweistellig 144px, dreistellig („99+“) 92px, das Wort „Neu“ 56px. Unter 1181px sind es 128, 112, 72 und 44px, auf dem Handy 76, 64, 42 und 28px.
- **Headline** (700, 24px, 1.2): Seitentitel und Name des Messengers in der Bahn; auf dem Handy 20px
- **Title** (700, 20px, 1.2): Abschnitte, Dialogtitel, letzter Absender; der Absender auf dem Handy 16px
- **Body** (400, 16px, 1.45): Eingaben, Menüpunkte, Fließtext
- **Control** (600, 14px): Tasten, Messenger-Auswahl; Hinweise und Zustand in 14px mit 400
- **Label** (500, 13px): Leiste; 12px nur bis 400px Breite

Die Zahl, Uhrzeiten und Mengen stehen mit gleich breiten Ziffern (`tabular-nums`).

## Layout

**Start:** Leiste 88px, daneben eine Bahn je Messenger. Die Bahnen teilen sich die Höhe (176 bis 320px) und stoßen ohne Abstand aneinander. Spalten: Zahl 232px, Name mit Zustand 200 bis 300px, letzter Eingang füllt den Rest, rechts 224px mit Streifen und „Öffnen“. Darunter zwei Felder auf Fläche, „Senden an …“ und Status-Ablage, getrennt durch eine Linie.

**Senden:** links Inhalt und Messenger-Auswahl (höchstens 760px breit), rechts die Zielspalte mit 340 bis 420px. Bis 900px steht die Zielspalte darunter und erscheint erst nach der Wahl; die Sendetaste klebt dann am unteren Rand.

**Status-Ablage:** eine Spalte, höchstens 1040px breit. Die Sammelleiste bleibt beim Scrollen oben stehen, auf dem Handy nicht.

Breitenstufen: 1180px (engere Bahnen), 1023px (schmale Streifen), 900px (Senden einspaltig), 768px (Leiste unten, Bahn mindestens 128px hoch, „Öffnen“ nur als Pfeil). Abstände in Schritten von 4px, Seitenrand 32px, auf dem Handy 16px. Bedienflächen sind 44px hoch; Messenger-Marken in der Ablage 36px, auf dem Handy 44px.

## Elevation & Depth

Flach. Tiefe entsteht durch Flächenstufen, nicht durch Schatten.

**Shadow Vocabulary**
- `--layer` (`0 8px 24px rgba(11,42,63,0.2)`, dunkel `rgba(0,0,0,0.45)`): nur für Menüs.
- **Heller Rand** (`0 0 0 1px rgba(234,241,244,.4)`): nur für den Ersatzknopf „Portal“, damit er auf dunklem Grund sichtbar bleibt.

## Shapes

Rechtecke mit 4px Radius, innenliegende Flächen 2px. Bahnen, Köpfe und Streifen haben keine Rundung und laufen bis an den Rand. Keine Pillen, keine Kreise außer dem Zustandspunkt (8px): gefüllt heißt verbunden, als Ring heißt es offline oder „wird geprüft“.

## Components

### Bahn (Signatur)
Die ganze Bahn ist ein Link. Sie zeigt Zahl, Messenger mit Zustand, letzten Absender mit Art und Zeit und die Taste „Öffnen“ (`.btn.plate`).
- **Blass** (Grundzustand): `--pale`, Zahl 0, Streifen `--p1` bis `--p4`.
- **Neu** (`.has-new`): `--full`, Streifen `--s1` bis `--s4`. Meldet das Add-on keine Menge, steht „Neu“ statt der Zahl.
- **Aus** (`.is-offline`): `--off`, Strich statt Zahl, keine Streifen, keine Taste, nicht anklickbar.
- **Einschränkung oder Problem:** Zustand auf gelbem Schild, darunter ein Satz zur Ursache. Die Bahn bleibt anklickbar.
- **Zeiger und Fokus:** „Öffnen“ wechselt auf Tinte; der Fokusrahmen ist 3px breit und liegt innen.

Die Online-Glocke schwingt nur nach einer Meldung und höchstens zehn Minuten.

### Vier Streifen
Immer rechts am Rand, 56px breit, unter 1024px 30px, auf dem Handy 16px (`--stripe`). Kommt etwas Neues, schieben sie sich einmal ein (0,42s, `cubic-bezier(0.16, 1, 0.3, 1)`, je 0,04s versetzt), und die Bahn füllt sich mit ihrer Farbe. In klein laufen sie als Ladeanzeige (`.loader`). Bei reduzierter Bewegung steht alles still.

### Kopf der Unterseiten
80px hoch (Handy mindestens 64px). Ohne Messenger in Tinte mit drei Streifen in Grün, Hellblau und Blau wie im Symbol. Mit Messenger in dessen Farbe mit vier Streifen.

### Senden
Die Wahl des Messengers setzt `data-m` am Kopf und an der Zielspalte. Dadurch nehmen Kopf, markierter Chat, Profilfelder und Sendetaste dessen Farbe an. Im Dunkeln nimmt die Sendetaste `--cta`, weil der tiefe Ton dort zu wenig auffällt. Die Auswahlkacheln sind blass und werden beim Drücken kräftig; „Ablage“ ist kein Messenger und bleibt neutral, gewählt `--cta`.

### Regal
Auf dem Start die nächsten acht offenen Einträge der Status-Ablage, 148px breit mit 92px hohem Bild, seitlich verschiebbar. Darunter steht Zeit oder Zustand; „fehlgeschlagen“ ist gelb.

### Status-Ablage
Je Eintrag Vorschau (144px, Handy 88px), Zustandsschild, Text, Messenger-Marken und Aktionen. Gewählte Marken sind kräftig und tragen ein Häkchen, damit der Zustand auch ohne Farbe lesbar ist. „Geplant“ steht auf Tinte, Fehler auf Gelb.

Haupttaste ist „Jetzt posten“, nach einem Fehler „Erneut versuchen“. Gepostete Einträge stehen unten und haben keine Haupttaste; erneut posten bleibt als neutrale Taste möglich. Text-Einträge zeigen die Hintergrundfarbe, die auch im Status erscheint. Diese Farben sind Inhalt und gehören nicht zur Palette.

### Buttons
Wie in der Familie: neutral, Haupttaste, Löschtaste, leise Löschtaste. Neu ist die **Platte** (`.btn.plate`) für Tasten auf farbigem Grund: Fläche mit Tinte, bei Zeiger umgekehrt.

### Navigation
Leiste mit Start, Senden, Ablage und Mehr, Symbol über Text. Aktiver Punkt: helles Feld mit Tinte. Auf dem Handy liegt sie unten. Meldungen, Status-Spiegel, Design, Konsole, Sprache und Abmelden stehen beschriftet unter „Mehr“.

### Menus, Dialogs, Inputs
Aufbau und Maße wie in `../whatsapp/DESIGN.md`. Die Rückfrage vor dem Löschen läuft über `ask(text, label)` in `static/portal.js`.

### Anmeldung und „Nicht erreichbar“
Die Anmeldung ist das Symbol in groß: in beiden Ansichten Tinte, unten drei waagrechte Streifen (je 28px) in den Messengerfarben, in der Mitte das Formular auf Fläche. „Nicht erreichbar“ ist eine einzelne Bahn in `--off` mit dem Weg zurück zum Portal.

### Rückweg „Portal“
`gen_nginx.py` (`BACK_BTN`) setzt ihn in jede durchgereichte Seite. Er schwebt nicht, sondern ist der erste Punkt der vorhandenen Leiste und übernimmt deren Aussehen:
- **WhatsApp, Telegram, Signal:** Punkt in `nav.rail`, Pfeil über „Portal“. Im offenen Chat auf dem Handy ist die Leiste weg, dann führt der Weg über die Chatliste.
- **Open Grind (noVNC):** oberste Zeile der ausklappbaren Leiste am Rand.
- **Ersatzknopf:** nur wo die Leiste fehlt (Anmeldung, QR-Code, Verbindung weg, alte Add-on-Version). Unten links, Tinte mit weißer Schrift, 44px hoch, erscheint erst nach 2 Sekunden. Er bringt seine Farben selbst mit, weil `portal.css` dort nicht geladen ist.

nginx begrenzt einen Parameter auf 4096 Byte. Einfache Anführungszeichen und Dollarzeichen sind darin verboten, weil nginx sie selbst auswertet.

### Konsole (Ausnahme)
Ein Werkzeug mit eigenem Aussehen: immer dunkel, Festbreitenschrift, 8px Radius, eigener Schatten, nur am PC. Nichts davon gilt für andere Teile des Portals.

## Do's and Don'ts

### Do:
- **Do** Messengerfarben über `data-m` und die Stufen `--full`, `--pale`, `--s1` bis `--s4` und `--p1` bis `--p4` setzen, damit Hell und Dunkel stimmen.
- **Do** neben der Farbe immer Zahl, Text oder Häkchen zeigen; Farbe allein reicht nicht.
- **Do** nach jeder Änderung an `BACK_BTN` die Länge mit eingesetztem Messenger-Namen prüfen, höchstens 4096 Byte.
- **Do** gemeinsame Regeln zuerst in `../whatsapp/DESIGN.md` ändern, dann hier nachziehen.
- **Do** jeden Text auf Deutsch, Englisch und Spanisch anlegen.

### Don't:
- **Don't** eine Bahn kräftig färben, wenn dort nichts Neues wartet.
- **Don't** Grün, Hellblau oder Blau für Erfolg, Hinweise oder Portal-Tasten verwenden.
- **Don't** Löschen neben Alltagsaktionen stellen; am Eintrag steht es nur in seinem Menü.
- **Don't** weiche Verläufe, Schatten oder Pillenformen ergänzen. Streifen haben harte Kanten.
- **Don't** etwas über den Messengern schweben lassen, solange sie eine Leiste haben.
- **Don't** das Aussehen der Konsole auf andere Flächen übertragen.
- **Don't** Schriften, Skripte oder Bilder aus dem Internet laden.
