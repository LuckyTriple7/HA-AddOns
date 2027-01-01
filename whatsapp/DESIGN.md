---
name: WhatsApp für Home Assistant
description: Jeder Chat hat seine Plakatfarbe, der offene Chat trägt sie groß.
colors:
  app-green: "#00804a"
  app-green-dark: "#0a4f33"
  app-text: "#006b3e"
  cta-dark: "#52c08b"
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
    backgroundColor: "{colors.app-green}"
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
  rail-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.app-green}"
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

# Design System: WhatsApp für Home Assistant

## Overview

**Creative North Star: „Das Leitsystem von München 1972“**

Flache Farbfelder zeigen, wo man ist, bevor man liest. Jeder Chat bekommt aus seinem Namen fest eine von acht Farben. Der offene Chat trägt sie im Kopf, in der markierten Listenzeile und in den eigenen Nachrichten. Alles andere bleibt ruhig: helle Flächen, dunkelblaue Tinte, eine Schrift.

Hell und Dunkel sind gleichwertig. Im Dunkeln wird die Chatfarbe mit der Fläche gemischt, statt leuchtend auf Schwarz zu stehen.

Der Aufbau gilt für die Messenger-Familie (WhatsApp, Telegram, Signal). Nur der Block „Add-on-Farbe“ im Style unterscheidet sie.

**Key Characteristics:**
- Farbe ist Orientierung, kein Schmuck
- Flach, ohne Schatten, außer bei Ebenen über der Seite
- Beschriftete Aktionen, selten benutzte im Menü
- Ein Aufbau für alle Dialoge

## Colors

Kräftige, flache Plakatfarben auf kühlem Hellgrau oder tiefem Blaugrau.

### Primary
- **Add-on-Grün** (#00804a hell, #0a4f33 dunkel): Leiste und Kopf der Dialoge (`--app`), dazu die Haupttaste (`--cta`, im Dunkeln #52c08b mit dunkler Schrift).

### Secondary
- **Acht Chatfarben** (`data-c="1"` bis `"8"`): Hellgrün, Orange, Hellblau, Gelb, Lachs, Blau, Grün, Türkis. `avatarColor(name)` vergibt die Nummer. Aus `--c` entstehen Kopf, eigene Nachricht, aktive Zeile und die vier Streifen per `color-mix`.

### Neutral
- **Tinte** (#0b2a3f, dunkel #eaf1f4): Text, aktiver Filter, Zähler, Fokusrahmen.
- **Leise Tinte** (#48606f, dunkel #a5b8c3): Zeiten, Vorschau, Hinweise.
- **Grund, Fläche, Füllung** (`--ground`, `--surface`, `--fill`, `--fill-2`): Tiefe entsteht nur durch diese Stufen.

### Named Rules
**Die Rot-Regel.** Rot steht nur für Löschen und Abmelden. Kein Zähler, kein Hinweis und keine Warnung ist rot; Warnungen sind gelb (`--warn`).
**Die Eine-Farbe-Regel.** Im Chatbereich gibt es nur die Farbe dieses Chats. Add-on-Grün erscheint dort nur an „Senden“.

## Typography

**Schrift:** Figtree (Variable Font 400 bis 700, liegt unter `fonts/`, SIL OFL 1.1), Ausweichschrift system-ui.

### Hierarchy
- **Headline** (700, 24px, 1.2): Titel der Liste, QR-Seite
- **Title** (700, 20px, 1.2): Name im Chatkopf, Dialogtitel
- **Body** (400, 16px, 1.45): Nachrichten, Eingaben, Menüpunkte
- **Control** (600, 14px): Tasten, Filter, Vorschauzeile (400)
- **Label** (500, 13px): Leiste, Uhrzeit in der Nachricht; 12px in der Leiste nur unter 400px Breite

Uhrzeiten, Nummern und Mengen stehen mit gleich breiten Ziffern (`tabular-nums`).

## Layout

PC: Leiste 88px, Liste 376px, Chat füllt den Rest. Unter 1024px wird die Liste 320px breit, Kopf- und Sendetaste zeigen nur das Symbol. Unter 769px sieht man Liste oder Chat, die Leiste liegt unten und verschwindet im Chat.

Abstände in Schritten von 4px. Nachrichten höchstens 560px oder 78 Prozent breit, auf dem Handy 86 Prozent. Jede Bedienfläche ist mindestens 44px hoch, Filter, Nachrichtenaktionen und Textlinks mindestens 32px.

## Elevation & Depth

Flach. Tiefe entsteht durch Flächenstufen, nicht durch Schatten.

**Shadow Vocabulary**
- `--layer` (`0 8px 24px rgba(11,42,63,0.2)`, dunkel `rgba(0,0,0,0.45)`): nur für Menüs, Auswahlfenster und die Taste „Nach unten“, also was über der Seite liegt.

## Shapes

Rechtecke mit 4px Radius, innenliegende Flächen 2px. Keine Pillen, keine Kreise außer dem Verbindungspunkt. Profilbilder sind Quadrate; ein Foto sitzt mit 3px Rand in der Chatfarbe.

## Add-on-Symbol

WhatsApp, Telegram, Signal und MessengerPortal teilen sich eine Form: flaches Quadrat in der Add-on-Farbe (Radius 24 von 256), weißes Zeichen, „777“ überall gleich groß an derselben Stelle, Streifen am unteren Rand, Ecken transparent. Quelle ist `icon.svg` im jeweiligen Add-on, daraus entsteht `icon.png` (256px). Das MessengerPortal hat für das App-Symbol zusätzlich `icon-maskable.svg` ohne runde Ecken, weil Android selbst zuschneidet.

## Components

### Buttons
Ruhig und beschriftet. 44px hoch, Radius 4px. Neutral auf Füllung, Haupttaste in `--cta`, Löschtaste in `--danger`. Leise Löschaktionen (`.danger-quiet`) zeigen nur rote Schrift. Fokus: 2px Rahmen in Tinte mit 2px Abstand. Gesperrt: halbe Deckkraft.

### Navigation
Leiste mit Symbol über Text. Aktiver Punkt: helles Feld mit grüner Schrift.

### Chatkopf mit Streifen (Signatur)
80px hoch (Handy 64px) in der Chatfarbe, rechts vier Streifen in Abstufungen. Beim Öffnen eines Chats schieben sie sich einmal ein (0,42s, `cubic-bezier(0.16, 1, 0.3, 1)`). Dieselben vier Streifen laufen beim Verbinden als Ladeanzeige.

### Nachrichten
Eingehend auf Fläche, eigene in der gemischten Chatfarbe. Gelesen: Häkchen auf Tintenfeld, sonst ohne Feld. Aktionen (reagieren, weiterleiten, antworten) erscheinen neben der Nachricht bei Zeiger, Antippen oder Fokus.

### Menus
Popover mit Symbol und Text, 44px je Zeile. Löschen steht am Ende unter einer Linie.

### Dialogs
Immer `<dialog class="dlg">` mit Kopf (64px in Add-on- oder Chatfarbe), Inhalt und Fuß. Auf dem Handy liegen sie am unteren Rand. Rückfragen und Meldungen laufen über `ask()` und `say()`.

### Inputs
Gefüllt, ohne Rahmen. Fokus: 2px Rahmen in Tinte innen.

## Do's and Don'ts

### Do:
- **Do** eine neue Aktion zuerst ins Menü legen, mit Text und Lucide-Symbol (Strichstärke 1.75).
- **Do** vor jedem Löschen mit `ask(text, label, true)` fragen; der Fokus liegt auf „Abbrechen“.
- **Do** Farben nur über die Variablen setzen, damit Hell, Dunkel und die Schwester-Add-ons stimmen.
- **Do** jeden Text auf Deutsch, Englisch und Spanisch anlegen.

### Don't:
- **Don't** Löschen neben Alltagsaktionen stellen oder wie Schließen aussehen lassen.
- **Don't** Emoji als Bediensymbol verwenden; sie gehören nur in Nachrichten, Reaktionen und die Emoji-Auswahl.
- **Don't** Schatten, Verläufe oder Pillenformen ergänzen.
- **Don't** Schriften, Skripte oder Bilder aus dem Internet laden.
