# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Privatleute mit Home Assistant, die WhatsApp lesen und beantworten, ohne das Handy in die Hand zu nehmen. Genutzt wird die Oberfläche gleich oft am PC (Liste und Chat nebeneinander) und am Android-Handy (bestätigt am 2027-01-01).

## Product Purpose

Hält eine WhatsApp-Web-Session dauerhaft in Home Assistant offen: Chats lesen und schreiben im Browser, dazu REST-API und Webhook für Automatisierungen. Erfolg heißt: Nachricht sehen, verstehen, antworten, fertig.

## Positioning

Die Session und der Nachrichtenverlauf liegen auf dem eigenen Home-Assistant-Server, überleben Neustarts und sind für Automatisierungen erreichbar.

## Operating Context

- Zugang über HA-Ingress (Seitenleiste, HA-App) oder das MessengerPortal, also meist in einem iframe.
- Erster Start: QR-Code mit dem Handy scannen.
- Nebenaufgaben: eigener Status samt Vorlagen und Datenschutz, Status-Archiv, „Zuletzt online“, Kontaktinfo, Chat-Export, Medien aufräumen.

## Capabilities and Constraints

- Eine Node-Datei (`server.js`) liefert HTML, CSS und JavaScript ohne Build-Schritt und ohne Frontend-Framework.
- Alle Aufrufe sind relativ (`api/...`), sonst brechen sie unter Ingress.
- Alle Texte gibt es auf Deutsch, Englisch und Spanisch.
- Hell und Dunkel: Startwert aus der Option `dark_mode`, im Browser umschaltbar.
- Medien-Knöpfe erscheinen nur mit `download_media`.
- Alle vorhandenen Funktionen bleiben erhalten.
- Keine externen Schriften, Skripte oder Bilder zur Laufzeit.

## Brand Commitments

- Name „WhatsApp“, Symbol `mdi:whatsapp` in der HA-Seitenleiste.
- Lucide-Symbole statt Emoji in der Bedienung (Hausregel der Add-ons).
- Der bisherige Nachbau von WhatsApp Web ist ausdrücklich keine Vorgabe mehr.

## Evidence on Hand

Keine echten Chats für Entwürfe oder Screenshots verwenden. Beispieldaten sind immer erfunden.

## Product Principles

1. Lesen und Antworten zuerst; alles andere tritt zurück.
2. Wenige sichtbare Aktionen, der Rest beschriftet in einem Menü.
3. Löschen steht nie neben alltäglichen Aktionen und sieht nie aus wie Schließen.
4. Hell und Dunkel sind gleichwertig gestaltet.
5. Alle Dialoge und Nebenseiten folgen demselben Aufbau.
