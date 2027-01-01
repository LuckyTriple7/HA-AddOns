# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Privatleute mit Home Assistant, die Telegram lesen und beantworten, ohne das Handy in die Hand zu nehmen. Genutzt wird die Oberfläche gleich oft am PC (Liste und Chat nebeneinander) und am Android-Handy (bestätigt am 2027-01-01).

## Product Purpose

Hält eine Telegram-Sitzung mit dem eigenen Konto dauerhaft in Home Assistant offen: Chats, Gruppen, Kanäle und Bots im Browser lesen und beantworten, dazu REST-API und Webhook für Automatisierungen. Erfolg heißt: Nachricht sehen, verstehen, antworten, fertig.

## Positioning

Die Sitzung und der Nachrichtenverlauf liegen auf dem eigenen Home-Assistant-Server, überleben Neustarts und sind für Automatisierungen erreichbar.

## Operating Context

- Zugang über HA-Ingress (Seitenleiste, HA-App) oder das MessengerPortal, also meist in einem iframe.
- Erster Start: Code aus der Telegram-App oder SMS eingeben, bei Konten mit Cloud-Passwort zusätzlich das Passwort. Fehlen Zugangsdaten in der Konfiguration, erscheint eine Fehlerseite.
- Häufige Gegenüber sind auch Bots: Nachrichten mit Knöpfen, Befehlsliste über `/`, eigene gespeicherte Befehle.
- Nebenaufgaben: eigene Story samt Vorlagen, Profil und Datenschutz, Kontaktinfo, Chat-Export, Stummschalten, Chat aus der Liste entfernen, Medien aufräumen, Konsole für die Fehlersuche.

## Capabilities and Constraints

- Eine Node-Datei (`server.js`) liefert HTML, CSS und JavaScript ohne Build-Schritt und ohne Frontend-Framework.
- `mystatus.js` (Story, Profil, Datenschutz) ist byte-gleich mit der Datei im Signal-Add-on. Änderungen immer in beiden Add-ons.
- Alle Aufrufe laufen über den Ingress-Pfad, sonst brechen sie unter Home Assistant.
- Alle Texte gibt es auf Deutsch, Englisch und Spanisch.
- Hell und Dunkel: Startwert aus der Option `dark_mode`, im Browser umschaltbar.
- Medien-Knöpfe erscheinen nur mit `download_media`.
- „Gelesen“ gilt nur im Add-on, Telegram bekommt keine Lesebestätigung.
- „Chat leeren“ und „Nachrichten löschen“ wirken in Telegram, „Aus Liste entfernen“ nur im Add-on. Die Oberfläche muss diesen Unterschied zeigen.
- Alle vorhandenen Funktionen bleiben erhalten.
- Keine externen Schriften, Skripte oder Bilder zur Laufzeit (die Oberfläche lädt heute nichts nach).

## Brand Commitments

- Name „Telegram“, Symbol `phu:telegram` in der HA-Seitenleiste.
- Telegram, WhatsApp und Signal sind eine Familie: gleicher Aufbau, gleiche Knöpfe, Menüs und Dialoge, jedes Add-on mit eigener Farbe. Telegram übernimmt das Aussehen, das bei WhatsApp ausgewählt wird (bestätigt am 2027-01-01).
- Der bisherige Nachbau der Telegram-App ist keine Vorgabe mehr (bestätigt am 2027-01-01).
- Die Farben müssen zu Telegram passen (bestätigt am 2027-01-01): Telegram-Blau #2aabee für die Leiste und „Senden“, Nachtblau im Dunkeln, Chatfarben aus der Kontaktpalette von Telegram Desktop.
- Lucide-Symbole statt Emoji in der Bedienung (Hausregel der Add-ons).

## Evidence on Hand

Keine echten Chats für Entwürfe oder Screenshots verwenden. Beispieldaten sind immer erfunden.

## Product Principles

Aus dem WhatsApp-Add-on übernommen, weil beide zur selben Familie gehören.

1. Lesen und Antworten zuerst; alles andere tritt zurück.
2. Wenige sichtbare Aktionen, der Rest beschriftet in einem Menü.
3. Löschen steht nie neben alltäglichen Aktionen und sieht nie aus wie Schließen.
4. Hell und Dunkel sind gleichwertig gestaltet.
5. Alle Dialoge und Nebenseiten folgen demselben Aufbau.
