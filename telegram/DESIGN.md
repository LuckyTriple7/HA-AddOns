---
name: Telegram für Home Assistant
description: Aufbau der Messenger-Familie in Telegram-Blau; jeder Chat trägt seine Telegram-Kontaktfarbe.
colors:
  app-blue: "#2aabee"
  app-blue-dark: "#2b5278"
  app-text: "#0b669c"
  app-text-dark: "#7fcdf6"
  ground: "#eef2f4"
  surface: "#ffffff"
  fill: "#eef2f4"
  fill-strong: "#dde5e9"
  line: "#d5dde2"
  edge: "#7c919e"
  ink: "#0b2a3f"
  ink-soft: "#48606f"
  ground-dark: "#0e1621"
  surface-dark: "#17212b"
  fill-dark: "#242f3d"
  fill-strong-dark: "#314052"
  ink-dark: "#eaf1f4"
  danger: "#c2301c"
  danger-dark: "#ff8a76"
  warn: "#ffe2ad"
  mark: "#ffd23c"
  chat-1-coral: "#ff845e"
  chat-2-green: "#9ad164"
  chat-3-sand: "#e5ca77"
  chat-4-blue: "#5caffa"
  chat-5-violet: "#b694f9"
  chat-6-pink: "#ff8aac"
  chat-7-cyan: "#5bcbe3"
  chat-8-amber: "#febb5b"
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
    textColor: "{colors.ink}"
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
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    height: "60px"
  rail-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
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

# Design System: Telegram für Home Assistant

## Overview

**Creative North Star: „Das Leitsystem von München 1972“**

Flache Farbfelder zeigen, wo man ist, bevor man liest. Jeder Chat bekommt aus seinem Namen fest eine von acht Kontaktfarben aus Telegram. Der offene Chat trägt sie im Kopf, in der markierten Listenzeile und in den eigenen Nachrichten. Alles andere bleibt ruhig: helle Flächen, dunkelblaue Tinte, eine Schrift.

Hell und Dunkel sind gleichwertig. Im Dunkeln steht alles auf dem Nachtblau der Telegram-App, und die Chatfarbe wird mit der Fläche gemischt, statt zu leuchten.

Der Aufbau ist der des WhatsApp-Add-ons (Messenger-Familie WhatsApp, Telegram, Signal). Telegram ändert nur die Farben: die Blöcke „Add-on-Farbe“, „Nachtblau aus Telegram“ und „Chatfarben“ im Style.

**Key Characteristics:**
- Farbe ist Orientierung, kein Schmuck
- Flach, ohne Schatten, außer bei Ebenen über der Seite
- Beschriftete Aktionen, selten benutzte im Menü
- Ein Aufbau für alle Dialoge

## Colors

Telegram-Blau und die Kontaktfarben von Telegram, flach auf kühlem Hellgrau oder Nachtblau.

### Primary
- **Telegram-Blau** (#2aabee hell, #2b5278 dunkel): Leiste und Kopf der Dialoge (`--app`). Die Haupttaste (`--cta`) ist in beiden Ansichten #2aabee. Auf #2aabee steht immer Tinte, nie Weiß, weil Weiß dort keine 4.5:1 erreicht. Auf #2b5278 steht Weiß.
- **Blau für Text** (`--app-text`, #0b669c hell, #7fcdf6 dunkel): farbige Schrift auf Fläche.

### Secondary
- **Acht Chatfarben** (`data-c="1"` bis `"8"`): Koralle, Grün, Sand, Blau, Violett, Rosa, Cyan, Bernstein. Sie stammen aus der Kontaktpalette von Telegram Desktop (`colors.palette`, `historyPeer*UserpicBg`). `avatarColor(name)` vergibt die Nummer, die Schrift darauf ist immer Tinte. Aus `--c` entstehen Kopf, eigene Nachricht, aktive Zeile und die vier Streifen per `color-mix`.

### Neutral
- **Tinte** (#0b2a3f, dunkel #eaf1f4): Text, aktiver Filter, Zähler, Fokusrahmen.
- **Leise Tinte** (#48606f, dunkel #a5b8c3): Zeiten, Vorschau, Hinweise.
- **Grund, Fläche, Füllung** (`--ground`, `--surface`, `--fill`, `--fill-2`; dunkel #0e1621, #17212b, #242f3d, #314052): Tiefe entsteht nur durch diese Stufen.

### Named Rules
**Die Rot-Regel.** Rot steht nur für Löschen und Abmelden. Kein Zähler, kein Hinweis und keine Warnung ist rot; Warnungen sind gelb (`--warn`).
**Die Eine-Farbe-Regel.** Im Chatbereich gibt es nur die Farbe dieses Chats. Telegram-Blau erscheint dort nur an „Senden“.

## Typography

**Schrift:** Figtree (Variable Font 400 bis 700, liegt unter `fonts/`, SIL OFL 1.1), Ausweichschrift system-ui.

### Hierarchy
- **Headline** (700, 24px, 1.2): Titel der Liste
- **Title** (700, 20px, 1.2): Name im Chatkopf, Dialogtitel, Anmeldung
- **Body** (400, 16px, 1.45): Nachrichten, Eingaben, Menüpunkte
- **Control** (600, 14px): Tasten, Filter, Vorschauzeile (400)
- **Label** (500, 13px): Leiste, Uhrzeit in der Nachricht

Uhrzeiten, Nummern und Mengen stehen mit gleich breiten Ziffern (`tabular-nums`).

## Layout

PC: Leiste 88px, Liste 376px, Chat füllt den Rest. Unter 1024px wird die Liste 320px breit, Kopf- und Sendetaste zeigen nur das Symbol. Unter 769px sieht man Liste oder Chat, die Leiste liegt unten und verschwindet im Chat.

Abstände in Schritten von 4px. Nachrichten höchstens 560px oder 78 Prozent breit, auf dem Handy 86 Prozent; auf dem Tablet bleibt daneben Platz für die Aktionen. Jede Bedienfläche ist mindestens 44px hoch, Filter, Nachrichtenaktionen und Textlinks mindestens 32px.

## Elevation & Depth

Flach. Tiefe entsteht durch Flächenstufen, nicht durch Schatten.

**Shadow Vocabulary**
- `--layer` (`0 8px 24px rgba(11,42,63,0.2)`, dunkel `rgba(0,0,0,0.45)`): nur für Menüs, Auswahlfenster und die Taste „Nach unten“, also was über der Seite liegt.

## Shapes

Rechtecke mit 4px Radius, innenliegende Flächen 2px. Keine Pillen, keine Kreise außer dem Online-Punkt und dem Ladekreis im Verlauf. Profilbilder sind Quadrate; ein Foto sitzt mit 3px Rand in der Chatfarbe.

## Components

### Buttons
Ruhig und beschriftet. 44px hoch, Radius 4px. Neutral auf Füllung, Haupttaste in `--cta`, Löschtaste in `--danger`. Leise Löschaktionen (`.danger-quiet`) zeigen nur rote Schrift. Fokus: 2px Rahmen in Tinte mit 2px Abstand. Gesperrt: halbe Deckkraft.

### Navigation
Leiste mit Symbol über Text. Drei Ziele: Chats, Story, Mehr. Aktiver Punkt: helles Feld mit Tinte.

### Chatkopf mit Streifen (Signatur)
80px hoch (Handy 64px) in der Chatfarbe, rechts vier Streifen in Abstufungen. Beim Öffnen eines Chats schieben sie sich einmal ein (0,42s, `cubic-bezier(0.16, 1, 0.3, 1)`). Dieselben vier Streifen laufen beim Verbinden als Ladeanzeige.

### Nachrichten
Eingehend auf Fläche, eigene in der gemischten Chatfarbe. Gelesen: Häkchen auf Tintenfeld, sonst ohne Feld. In Gruppen steht der Name in Tinte über der Nachricht (600, 13px), bei mehreren Nachrichten hintereinander nur einmal. Aktionen (reagieren, weiterleiten, antworten) erscheinen neben der Nachricht bei Zeiger, Antippen oder Fokus.

### Bot-Knöpfe
Unter der Nachricht, 44px hoch, in der gemischten Chatfarbe. Lange Beschriftungen brechen um.

### Menus
Popover mit Symbol und Text, 44px je Zeile. Löschen steht am Ende unter einer Linie.

### Dialogs
Immer `<dialog class="dlg">` mit Kopf (64px in Add-on- oder Chatfarbe), Inhalt und Fuß. Auf dem Handy liegen sie am unteren Rand. Rückfragen und Meldungen laufen über `ask(text, label, danger)`; ohne `label` ist es eine Meldung mit nur einer Taste. Story, Profil und Datenschutz kommen aus `mystatus.js` und werden nur über den Style angepasst, weil die Datei mit dem Signal-Add-on gleich bleiben muss.

### Anmeldung
Karte mit Kopf in Telegram-Blau, darunter Erklärung, ein Feld und eine Taste. Gilt für Code, Passwort, Start und Fehler.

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
