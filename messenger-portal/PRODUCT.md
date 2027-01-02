# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Privatleute mit Home Assistant, die WhatsApp, Telegram und Signal über die Add-ons nutzen und dafür einen gemeinsamen Einstieg wollen. Genutzt wird das Portal am PC und am Android-Handy, dort auch als installierte App.

## Product Purpose

Eine passwortgeschützte Startseite für alle Messenger-Add-ons. Vier Aufgaben sind gleich wichtig (bestätigt am 2027-01-01):

1. Sehen, in welchem Messenger Neues wartet.
2. Den passenden Messenger öffnen.
3. Text oder Dateien direkt an einen Chat schicken („Senden an …“).
4. Bilder, Videos und Text für Status und Story sammeln, posten oder planen (Status-Ablage).

Erfolg heißt: ein Blick, ein Klick, am richtigen Ort.

## Positioning

Ein Zugang für drei Messenger auf dem eigenen Server. Der Ungelesen-Stand gilt geräteübergreifend, und ein Inhalt kann in einem Zug an alle drei Messenger gehen.

## Operating Context

- Zugang direkt über Port 17770 mit Anmeldung, über einen Reverse-Proxy oder über HA-Ingress ohne eigene Anmeldung.
- Die Messenger laufen unter `/proxy/<messenger>/`. Dort setzt das Portal „Portal“ als ersten Punkt in die Leiste des Messengers, bei Open Grind in die ausklappbare Leiste am Rand (`gen_nginx.py`). Nichts schwebt über dem Inhalt (Wunsch vom 2027-01-02).
- Auf Android steht das Portal als installierte App im Teilen-Menü.
- Nebenaufgaben: Status-Spiegel (WhatsApp nach Signal und Telegram), Browser-Meldungen samt Stummschalten, Online-Glocke von WhatsApp, Konsole.

## Capabilities and Constraints

- Flask mit Jinja-Vorlagen. Gemeinsames CSS und JavaScript liegen in `static/portal.css` und `static/portal.js`, Seiteneigenes in der jeweiligen Vorlage. Kein Build-Schritt, kein Frontend-Framework.
- Alle Links entstehen mit `url_for` oder relativ, sonst brechen sie unter Ingress.
- Alle Texte gibt es auf Deutsch, Englisch und Spanisch (`locales/`).
- Hell und Dunkel: Startwert vom System, im Browser umschaltbar (`mp-theme`).
- Messenger sind einstellbar: Name, Symbol, Port, an oder aus. Es können weniger als drei sein.
- Zustände eines Messengers: online, Einschränkung, Verbindungsproblem, offline. Nur offline sperrt das Öffnen.
- Vom letzten Eingang kennt die Startseite Zeit, Absender und Art, keinen Nachrichtentext.
- Ältere Add-on-Versionen melden keine Zahl, dann gibt es nur „neu“ ohne Zahl.
- Alle vorhandenen Funktionen bleiben erhalten.
- Keine externen Schriften, Skripte oder Bilder zur Laufzeit.

## Brand Commitments

- Name „MessengerPortal“.
- Das Portal gehört zur Messenger-Familie WhatsApp, Telegram und Signal (entschieden am 2027-01-01): Look „Olympia 72“, gleiche Schrift, Flächen, Knöpfe, Menüs und Dialoge. Maßgeblich ist `whatsapp/DESIGN.md`.
- Farben aus dem freigegebenen Symbol (`icon.svg`): Tinte `#0b2a3f` als Grund, dazu die drei Messenger als Streifen in `#00804a`, `#2aabee` und `#2c6bed`.
- Lucide-Symbole statt Emoji in der Bedienung (Hausregel der Add-ons).

## Evidence on Hand

Keine echten Chats, Namen oder Bilder für Entwürfe oder Screenshots verwenden. Beispieldaten sind immer erfunden.

## Product Principles

1. Zuerst zeigen, wo etwas wartet.
2. Jede der vier Hauptaufgaben ist von überall mit einem Klick erreichbar.
3. Wenige sichtbare Aktionen, der Rest beschriftet unter „Mehr“.
4. Löschen steht nie neben alltäglichen Aktionen.
5. Hell und Dunkel sind gleichwertig gestaltet.
