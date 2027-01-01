# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Privatleute mit Home Assistant, die Signal lesen und beantworten, ohne das Handy in die Hand zu nehmen. Genutzt wird die Oberfläche gleich oft am PC (Liste und Chat nebeneinander) und am Android-Handy (bestätigt am 2027-01-01).

## Product Purpose

Läuft als verknüpftes Signal-Gerät dauerhaft in Home Assistant: Chats lesen und schreiben im Browser, dazu REST-API und Webhook für Automatisierungen. Erfolg heißt: Nachricht sehen, verstehen, antworten, fertig.

## Positioning

Verknüpfung und Nachrichtenverlauf liegen auf dem eigenen Home-Assistant-Server, überleben Neustarts und sind für Automatisierungen erreichbar.

## Operating Context

- Zugang über HA-Ingress (Seitenleiste, HA-App) oder das MessengerPortal, also meist in einem iframe.
- Erster Start: QR-Code mit dem Handy scannen (Signal → Verknüpfte Geräte).
- Nebenaufgaben: eigene Story samt Vorlagen und Profil, Kontaktinfo, Gruppenmitglieder, Chats stummschalten, Suche im Chat, Chat-Export, Medien nachladen und aufräumen, Konsole.

## Capabilities and Constraints

- Eine Node-Datei (`server.js`) liefert HTML, CSS und JavaScript ohne Build-Schritt und ohne Frontend-Framework.
- `mystatus.js` ist in `signal/` und `telegram/` dieselbe Datei; Änderungen gehen immer in beide Ordner.
- Alle Aufrufe sind relativ (`api/...`), sonst brechen sie unter Ingress.
- Alle Texte gibt es auf Deutsch, Englisch und Spanisch.
- Hell und Dunkel: Startwert aus der Option `dark_mode` (Standard hell), im Browser umschaltbar.
- Medien-Knöpfe erscheinen nur mit `download_media`.
- Löschen entfernt eine eigene Nachricht bei allen, eine fremde nur hier.
- Storys: kein Text zum Bild, Videos bis 30 Sekunden.
- Alle vorhandenen Funktionen bleiben erhalten.
- Keine externen Schriften, Skripte oder Bilder zur Laufzeit.

## Brand Commitments

- Name „Signal“, Symbol `phu:signal` in der HA-Seitenleiste.
- Signal, WhatsApp und Telegram sind eine Familie (entschieden am 2027-01-01): gleicher Aufbau, gleiche Plätze für Knöpfe, Menüs und Dialoge. Jedes Add-on hat nur eine eigene Farbe. Maßgeblich ist der Look, den der Nutzer für WhatsApp ausgewählt hat: „Olympia 72“.
- Die Add-on-Farbe muss zu Signal passen (Vorgabe des Nutzers): Signal-Blau `#2c6bed`.
- Lucide-Symbole statt Emoji in der Bedienung (Hausregel der Add-ons).
- Der bisherige Nachbau von WhatsApp Web ist keine Vorgabe mehr.

## Evidence on Hand

Keine echten Chats für Entwürfe oder Screenshots verwenden. Beispieldaten sind immer erfunden.

## Product Principles

Übernommen aus `whatsapp/PRODUCT.md`, weil beide denselben Aufbau teilen.

1. Lesen und Antworten zuerst; alles andere tritt zurück.
2. Wenige sichtbare Aktionen, der Rest beschriftet in einem Menü.
3. Löschen steht nie neben alltäglichen Aktionen und sieht nie aus wie Schließen.
4. Hell und Dunkel sind gleichwertig gestaltet.
5. Alle Dialoge und Nebenseiten folgen demselben Aufbau.
