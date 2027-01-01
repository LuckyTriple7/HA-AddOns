---
name: Signal für Home Assistant
description: Aufbau der Messenger-Familie in Signal-Blau; jeder Chat trägt seine Plakatfarbe.
colors:
  app-blue: "#2c6bed"
  app-blue-dark: "#1b3f87"
  app-ink-dark: "#e8effd"
  app-on-dark: "#d9e5fd"
  app-on-ink-dark: "#11295c"
  app-hover: "rgba(6,24,36,0.2)"
  app-hover-dark: "rgba(232,239,253,0.14)"
  cta-dark: "#82abf8"
  cta-ink-dark: "#06122e"
  app-text: "#1f5bc4"
  app-text-dark: "#a3c1fa"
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
  danger: "#c2301c"
  danger-dark: "#ff8a76"
  warn: "#ffe2ad"
  mark: "#ffd23c"
  chat-1-lime: "#a5cd39"
  chat-2-orange: "#f39a1f"
  chat-3-sky: "#5fb7e5"
  chat-4-yellow: "#ffd23c"
  chat-5-salmon: "#ee8a72"
  chat-6-blue: "#0072b1"
  chat-7-green: "#00804a"
  chat-8-turquoise: "#45b5a6"
typography:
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
rounded:
  inner: "2px"
  base: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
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
    backgroundColor: "{colors.app-blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.base}"
    padding: "0 16px"
    height: "44px"
  rail-item:
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    height: "60px"
  rail-item-hover:
    backgroundColor: "{colors.app-hover}"
  rail-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.app-text}"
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

# Design System: Signal für Home Assistant

## Overview

**Creative North Star: „Das Leitsystem von München 1972“**

Flache Farbfelder zeigen, wo man ist, bevor man liest. Jeder Chat bekommt aus seinem Namen fest eine von acht Farben. Der offene Chat trägt sie im Kopf, in der markierten Listenzeile und in den eigenen Nachrichten. Alles andere bleibt ruhig: helle Flächen, dunkelblaue Tinte, eine Schrift.

Hell und Dunkel sind gleichwertig. Im Dunkeln wird die Chatfarbe mit der Fläche gemischt, statt leuchtend auf Schwarz zu stehen.

Der Aufbau ist der des WhatsApp-Add-ons (Messenger-Familie WhatsApp, Telegram, Signal). Von WhatsApp unterscheidet sich Signal in den Farben nur durch den Block „Add-on-Farbe“ im Style. Grundfarben und Chatfarben sind gleich.

**Key Characteristics:**
- Farbe ist Orientierung, kein Schmuck
- Flach, ohne Schatten, außer bei Ebenen über der Seite
- Beschriftete Aktionen, selten benutzte im Menü
- Ein Aufbau für alle Dialoge

## Colors

Signal-Blau für die Bedienung, dazu kräftige, flache Plakatfarben auf kühlem Hellgrau oder tiefem Blaugrau.

### Primary
- **Signal-Blau** (#2c6bed hell, #1b3f87 dunkel): Leiste und Kopf der Dialoge (`--app`), dazu die Haupttaste (`--cta`, im Dunkeln #82abf8 mit dunkler Schrift #06122e). Auf #2c6bed steht Weiß, auf #1b3f87 steht #e8effd.
- **Aktives Ziel** (`--app-on`, `--app-on-ink`): helles Feld mit blauer Schrift, hell Weiß mit #1f5bc4, dunkel #d9e5fd mit #11295c.
- **Zeigerfarbe der Leiste** (`--app-hover`, hell `rgba(6,24,36,0.2)`, dunkel `rgba(232,239,253,0.14)`): gibt es nur bei Signal. WhatsApp und Telegram hellen die Leiste beim Zeigen mit 16 Prozent der Schriftfarbe auf. Auf Signal-Blau fiele Weiß dadurch auf 3.6:1. Darum wird die Leiste hier im hellen Design dunkler, die Schrift erreicht 6.3:1.
- **Blau für Text** (`--app-text`, #1f5bc4 hell, #a3c1fa dunkel): farbige Schrift auf Fläche. Die Variable gehört zum Familienblock, Signal verwendet sie bisher nirgends.

Berechneter Kontrast: Weiß auf #2c6bed 4.74:1, #1f5bc4 auf Weiß 6.27:1. Im Dunkeln haben alle Blau-Paare in Ruhe mindestens 7.3:1. Beim Zeigen auf die dunkle Leiste sind es 6.0:1.

### Secondary
- **Acht Chatfarben** (`data-c="1"` bis `"8"`): Hellgrün, Orange, Hellblau, Gelb, Lachs, Blau, Grün, Türkis, gleich wie in WhatsApp. `avatarColor(name)` vergibt die Nummer. Auf Blau und Grün steht Weiß, auf den anderen Tinte. Aus `--c` entstehen Kopf, eigene Nachricht, aktive Zeile und die vier Streifen per `color-mix`.

### Neutral
- **Tinte** (#0b2a3f, dunkel #eaf1f4): Text, aktiver Filter, Zähler, Fokusrahmen.
- **Leise Tinte** (#48606f, dunkel #a5b8c3): Zeiten, Vorschau, Hinweise.
- **Grund, Fläche, Füllung** (`--ground`, `--surface`, `--fill`, `--fill-2`; dunkel #0d1a22, #13242f, #1c3240, #274252): Tiefe entsteht nur durch diese Stufen.

### Named Rules
**Die Ein-Block-Regel.** Die Farbe des Add-ons steht nur im Block „Add-on-Farbe“. Wer Signal-Blau ändert, ändert nur diesen Block.
**Die Rot-Regel.** Rot steht nur für Löschen und Abmelden. Kein Zähler, kein Hinweis und keine Warnung ist rot; Warnungen sind gelb (`--warn`).
**Die Eine-Farbe-Regel.** Im Chatbereich gibt es nur die Farbe dieses Chats. Signal-Blau erscheint dort nur an „Senden“.

## Typography

**Schrift:** Figtree (Variable Font 400 bis 700, liegt unter `fonts/`, SIL OFL 1.1), Ausweichschrift system-ui.

### Hierarchy
- **Headline** (700, 24px, 1.2): Titel der Liste, QR-Seite, Fehlerkarte
- **Title** (700, 20px, 1.2): Name im Chatkopf (Handy 16px), Dialogtitel
- **Body** (400, 16px, 1.45): Nachrichten, Eingaben, Menüpunkte
- **Control** (600, 14px): Tasten, Filter (500), Vorschauzeile (400)
- **Label** (500, 13px): Leiste, Uhrzeit in der Nachricht (400); 12px in der Leiste nur bis 400px Breite

Uhrzeiten, Nummern und Mengen stehen mit gleich breiten Ziffern (`tabular-nums`).

## Layout

PC: Leiste 88px, Liste 376px, Chat füllt den Rest. Unter 1024px wird die Liste 320px breit, Kopf- und Sendetaste zeigen nur das Symbol. Unter 769px sieht man Liste oder Chat, die Leiste liegt unten und verschwindet im Chat.

Abstände meist in Schritten von 4px. Nachrichten höchstens 560px oder 78 Prozent breit, auf dem Handy 86 Prozent; ab 769px bleiben daneben 116px für die Aktionen. Tasten, Eingaben und Menüzeilen sind mindestens 44px hoch, Filter und Nachrichtenaktionen am PC 36px, Textlinks 32px.

Namen enden vor den Streifen im Chatkopf und werden dort mit „…“ gekürzt. Dafür sorgt der rechte Abstand von `#ch-info` (56px, unter 1024px 4px bei schmaleren Streifen).

## Elevation & Depth

Flach. Tiefe entsteht durch Flächenstufen, nicht durch Schatten.

**Shadow Vocabulary**
- `--layer` (`0 8px 24px rgba(11,42,63,0.2)`, dunkel `rgba(0,0,0,0.45)`): nur für Menüs, Auswahlfenster, die Taste „Nach unten“ und auf dem Handy die Nachrichtenaktionen, also was über der Seite liegt.

Hinter Dialogen liegt `rgba(6,24,36,0.62)`, auch hinter dem Story-Fenster.

## Shapes

Rechtecke mit 4px Radius, innenliegende Flächen 2px. Keine Pillen, keine Kreise außer dem Verbindungspunkt. Profilbilder sind Quadrate; ein Foto sitzt mit 3px Rand in der Chatfarbe.

## Components

### Buttons
Ruhig und beschriftet. 44px hoch, Radius 4px. Neutral auf Füllung, Haupttaste in `--cta`, Löschtaste in `--danger`. Im Chatkopf stehen die Tasten auf Fläche (`.plate`) und werden beim Zeigen zu Tinte. Fokus: 2px Rahmen in Tinte mit 2px Abstand. Gesperrt: halbe Deckkraft.

### Navigation
Leiste mit Symbol über Text. Drei Ziele: Chats, Story, Mehr. „Mehr“ steht am PC ganz unten. Aktiver Punkt: helles Feld mit blauer Schrift. Zeiger: `--app-hover`.

### Profilbilder
48px, in der Chatfarbe. Ohne Foto zeigen sie zwei Anfangsbuchstaben, bei Gruppen das Gruppensymbol. Besteht der Name nur aus einer Nummer, steht dort das Personensymbol statt Ziffern.

### Chatkopf mit Streifen (Signatur)
80px hoch (Handy 64px) in der Chatfarbe, rechts vier Streifen in Abstufungen (je 72px, unter 1024px 30px). Beim Öffnen eines Chats schieben sie sich einmal ein (0,42s, `cubic-bezier(0.16, 1, 0.3, 1)`). Beim Verbinden laufen vier Streifen als Ladeanzeige, in festen Farben: Blau, Hellblau, Hellgrün, Gelb. Bei reduzierter Bewegung steht alles still.

### Nachrichten
Eingehend auf Fläche, eigene in der gemischten Chatfarbe. Gelesen: Häkchen auf Tintenfeld, sonst ohne Feld. In Gruppen steht der Name in leiser Tinte über jeder fremden Nachricht (600, 13px). Aktionen (reagieren, weiterleiten, antworten) erscheinen neben der Nachricht bei Zeiger, Antippen oder Fokus, auf dem Handy darüber. Zum Löschen wählt man Nachrichten über das Chat-Menü aus; gewählte tragen einen roten Rahmen.

### Menus
Popover mit Symbol und Text, 44px je Zeile. Löschen und Abmelden stehen am Ende unter einer Linie.

### Dialogs
`<dialog class="dlg">` mit Kopf (64px in Add-on- oder Chatfarbe) und Inhalt. Auf dem Handy liegen sie am unteren Rand. Rückfragen und Meldungen laufen über `ask(text, label, danger)` und `say(text)`; sie haben keinen Kopf, aber einen Fuß mit Tasten, und stehen auch auf dem Handy in der Mitte.

### Story-Fenster
Kommt aus `mystatus.js`, Byte für Byte gleich wie in Telegram. Das Aussehen steht nur im Block `#mys-modal` in `server.js`: gleicher Kopf, gleiche Reiter, Felder und Tasten wie in den Dialogen. Auf dem Handy füllt es den ganzen Bildschirm. Die Datei schreibt Schließen und Löschen als Zeichen. Der Style blendet sie aus (`font-size: 0`) und zeigt das Lucide-Symbol als CSS-Maske in `currentColor`. Fehler sind gelb.

### Start, QR-Code und Fehlerkarte
Karte auf Fläche, 32px Innenabstand (Handy 24px), Titel in Headline. Die QR-Karte zeigt Code, drei Schritte und eine Taste. Der Code steht auch im Dunkeln auf Weiß. Die Fehlerkarte (`#fail-card`, höchstens 560px) ersetzt die Ladeanzeige: was los ist, was zu tun ist, die technische Ursache in leiser Tinte und „Neu laden“. Sie ist nicht rot. Bricht die Verbindung später ab, steht oben ein gelber Streifen.

### Inputs
Gefüllt, ohne Rahmen. Fokus: 2px Rahmen in Tinte innen.

### HTML-Export
Eigene Datei ohne Schriftdatei, darum system-ui. Grund, Tinte und Radius wie in der Oberfläche. Eigene Nachrichten sind hellblau (#cfdffb), nicht in der Chatfarbe. Immer hell.

### Bekannte Ausnahmen
Das ist der Stand im Code, keine Vorlage für Neues.
- Löschen einer Vorlage im Story-Fenster fragt noch mit `confirm()` des Browsers. Das steht in `mystatus.js`.
- Die Startfarbe der Story-Vorschau ist Dunkelgrün (#0a5f55), nicht Signal-Blau. Sie ist die erste Farbe der Palette in `mystatus.js`.
- Der Papierkorb steht im Story-Fenster direkt an jeder Vorlage und wird erst beim Zeigen rot.
- Das Chats-Symbol der Leiste hat Strichstärke 1.25 statt 1.75.
- Reaktionen unter einer Nachricht sind nur 28px hoch.
- Die Konsole (Doppelklick auf den Titel, nur am PC) ist ein Werkzeug mit eigenem Aussehen: immer dunkel, 8px Radius, Fehler in Rot.
- Der Export kennzeichnet Medien mit Emoji und rundet Bilder mit 6px.

## Do's and Don'ts

### Do:
- **Do** eine neue Aktion zuerst ins Menü legen, mit Text und Lucide-Symbol (Strichstärke 1.75).
- **Do** vor jedem Löschen mit `ask(text, label, true)` fragen; der Fokus liegt auf „Abbrechen“.
- **Do** Farben nur über die Variablen setzen, damit Hell, Dunkel und die Schwester-Add-ons stimmen.
- **Do** das Story-Fenster nur über den Block `#mys-modal` anpassen. Muss `mystatus.js` geändert werden, dann in Signal und Telegram gleich.
- **Do** lange Namen vor den Streifen enden lassen.
- **Do** jeden Text auf Deutsch, Englisch und Spanisch anlegen.

### Don't:
- **Don't** Löschen neben Alltagsaktionen stellen oder wie Schließen aussehen lassen.
- **Don't** Emoji als Bediensymbol verwenden; sie gehören nur in Nachrichten, Reaktionen und die Emoji-Auswahl.
- **Don't** Beschriftungen auf Signal-Blau mit Weiß hinterlegen, um den Zeiger zu zeigen; dafür gibt es `--app-hover`.
- **Don't** Schatten, Verläufe oder Pillenformen ergänzen.
- **Don't** Schriften, Skripte oder Bilder aus dem Internet laden.
