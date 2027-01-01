# Telegram

![GitHub Stars](https://img.shields.io/github/stars/LuckyTriple7/HA-AddOns?style=flat-square)
![Commits](https://img.shields.io/github/commit-activity/t/LuckyTriple7/HA-AddOns?style=flat-square&label=commits)
![Last Commit](https://img.shields.io/github/last-commit/LuckyTriple7/HA-AddOns?path=telegram&style=flat-square)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Telegram als vollwertiger Client direkt in Home Assistant — mit Chat-UI, REST-API und Webhook-Support.

## Funktionen

- **MTProto-Login**: Telefonnummer + SMS/App-Code, 2FA unterstützt
- **Web-UI**: Chat-Liste, Konversationen, Nachrichten senden/empfangen direkt in der HA-Sidebar
- **Fotos**: Empfangene Bilder anzeigen (optional, siehe `download_media`)
- **Datei-Upload**: Plus-Knopf neben der Eingabe zum Senden von Bildern und Dokumenten aus dem Browser (max. 64 MB)
- **Chat-Filter**: Tabs „Alle / Privat / Gruppen / Kanäle / Bots" über der Chatliste; eigene Symbole für Gruppen, Kanäle und Bots, jeder Chat mit eigener Farbe
- **Chat-Export**: im Chat **Mehr → Chat als HTML exportieren** — exportiert alle Nachrichten als HTML-Datei (Bilder inline eingebettet)
- **Meine Story**: **Story** in der Leiste — Story aus Text (wird als Bild gemalt), Bild oder Video (bis 60 s) posten, sichtbar für Kontakte, alle oder enge Freunde; Vorlagen; Profil (Name, Bio) bearbeiten; laufende Storys mit Aufrufen sehen, Text ändern, löschen; Datenschutz (Telefonnummer, Zuletzt online, Profilbild, Bio, Weiterleitungen, Anrufe, Gruppen-Einladungen)
- **Nachrichten löschen**: im Chat **Mehr → Nachrichten zum Löschen auswählen**, antippen, **Löschen**; verschwindet auch in Telegram, soweit möglich für beide Seiten
- **Lesebestätigungen**: ein Häkchen gesendet, zwei Häkchen auf dunklem Feld gelesen (im dunklen Design auf hellem Feld)
- **Zuletzt online**: Im Chat-Kopf „online“ bzw. „zuletzt online …“ (bei verborgener Zeit grob „kürzlich“ usw.)
- **Ungelesen-Zähler**: Zahl neuer Nachrichten je Chat in der Liste
- **Emoji-Tastatur**: Smiley-Knopf neben der Eingabe
- **Formatierung**: Codeblöcke (mit Sprache und Kopieren-Knopf), Inline-Code, fett/kursiv, Zitate, Spoiler und Textlinks wie in der Telegram-App
- **Nachricht schnell löschen**: Strg+Shift+Rechtsklick auf eine Nachricht löscht sie sofort mit Zerfall-Effekt wie in der Telegram-App (mehrere auf einmal weiterhin über den Löschmodus)
- **Befehlsmenü pro Chat**: `/`-Knopf oder `/` tippen zeigt eigene Befehle (Stern, auch mit Parametern, sofort senden oder nur einfügen), die zuletzt gesendeten Befehle (Uhr, automatisch) und die vom Bot gemeldeten Befehle. Gespeichert auf dem Server (`/config/custom_commands.json`), also auf jedem Gerät gleich
- **Sprachauswahl**: **Mehr → Sprache** in der Leiste (DE / EN / ES, schaltet reihum, Startsprache nach Browser) — Sprache wird im Browser gespeichert
- **Persistente Session**: Kein erneutes Anmelden nach Neustart
- **REST-API**: Nachrichten aus Automatisierungen heraus senden
- **Webhook**: Eingehende Nachrichten an eine URL weiterleiten

## Einrichtung

### 1. API-Credentials besorgen

1. Auf [my.telegram.org](https://my.telegram.org) einloggen
2. → **API development tools**
3. App erstellen (Name und Plattform beliebig)
4. **App api_id** und **App api_hash** notieren

### 2. Add-on konfigurieren und starten

Nach dem Start erscheint ein Code-Eingabefeld in der Web-UI. Telegram sendet einen Code per App-Benachrichtigung oder SMS — diesen Code eingeben, fertig.

Bei aktivierter 2-Faktor-Authentifizierung wird danach das Cloud-Passwort abgefragt.

## Konfiguration

| Option | Standard | Beschreibung |
|--------|----------|--------------|
| `api_id` | — | Numerische API-ID von my.telegram.org |
| `api_hash` | — | API-Hash von my.telegram.org |
| `phone_number` | — | Telefonnummer mit Ländervorwahl, z.B. `+4917612345678` |
| `dark_mode` | `true` | `true` = dunkles Theme, `false` = helles Theme |
| `download_media` | `false` | Empfangene Fotos automatisch herunterladen und anzeigen (funktioniert nur zuverlässig bei neu eingehenden Nachrichten, nicht für historische Nachrichten) |
| `fetch_messages_limit` | `50` | Nachrichten die beim ersten Öffnen eines Chats geladen werden (max. 300) |
| `webhook_incoming` | — | URL für eingehende Nachrichten (HA-Webhook-Trigger) |
| `debug_mode` | `false` | Ausführliches Logging für die Fehlersuche |
| `api_enabled` | `false` | REST-API auf eigenem Port 17788 starten (nur mit `api_token`) |
| `api_token` | — | Token für Port 17788, Aufrufe brauchen `Authorization: Bearer <Token>` |
| `ha_notifications` | `false` | Persistente HA-Benachrichtigung bei neuen Nachrichten (ein pro Chat, wird überschrieben) |
| `ha_notifications_privacy` | `false` | Nur „Telegram / Neue Nachricht" anzeigen — kein Absender, kein Inhalt |
| `ha_notifications_skip_bots` | `false` | Keine HA-Benachrichtigung für Nachrichten von Bots |

### HA-Benachrichtigungen einrichten

Einfach `ha_notifications` aktivieren — sonst nichts. Das Add-on nutzt automatisch den vom Supervisor bereitgestellten Zugriff auf die Home-Assistant-API (`homeassistant_api`); ein manuell erstellter Access Token ist nicht mehr nötig.

## REST-API

Die REST-API für Skripte und Automatisierungen läuft auf Port **17788** und verlangt einen Token:

1. Option `api_enabled` einschalten und `api_token` setzen (z. B. `openssl rand -hex 32`) — ohne Token startet der Port nicht
2. Port 17788 unter *Netzwerk* freigeben, wenn er aus dem LAN erreichbar sein soll

Jeder Aufruf braucht die Kopfzeile `Authorization: Bearer <Token>`, sonst antwortet der Port mit `401`.

> **Port 17778** (Weboberfläche samt API) ist seit 1.7.7 **nicht mehr freigegeben**: er kennt keine Anmeldung. Die Oberfläche läuft über HA-Ingress oder das MessengerPortal. Details in der Dokumentation des Add-ons.

```
GET  /api/status                     → { status, name, id }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages/:chatId           → [ { id, body, type, timestamp, fromMe, sender } ]   (sender nur in Gruppen)
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Chat als HTML-Datei herunterladen
DELETE /api/messages/:chatId/:msgId  → Nachricht für alle löschen (mehrere IDs mit Komma)
POST /api/submit-code                → { code } — Login-Code einreichen
POST /api/submit-password            → { password } — 2FA-Passwort einreichen
POST /api/logout                     → Abmelden und Session löschen
```

### Nachricht senden

```bash
curl -X POST http://<HA-IP>:17788/api/send \
  -H "Authorization: Bearer <Token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "123456789", "message": "Hallo aus HA!"}'
```

`to` ist die numerische Chat-ID (aus `/api/chats` → Feld `id`).

### Webhook-Format (eingehende Nachrichten)

```json
{
  "from": "123456789",
  "name": "Max Mustermann",
  "message": "Nachrichtentext",
  "timestamp": 1716123456000
}
```

## HA-Automatisierung (Beispiel)

### Nachricht senden aus einer Automatisierung

`configuration.yaml`:
```yaml
rest_command:
  telegram_send:
    url: http://localhost:17788/api/send
    headers:
      Authorization: !secret telegram_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automatisierung:
```yaml
action:
  - service: rest_command.telegram_send
    data:
      to: "123456789"
      message: "Bewegung erkannt!"
```

`secrets.yaml`:
```yaml
telegram_api_token: "Bearer <Token>"
```

### Webhook — auf eingehende Nachrichten reagieren

**1. Add-on konfigurieren:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/telegram
```

**2. Automatisierung in HA anlegen:**

> **Wichtig:** `local_only: false` setzen — Anfragen aus dem Docker-Netzwerk werden sonst blockiert.

Benachrichtigung bei jeder eingehenden Nachricht:
```yaml
alias: Telegram eingehend
triggers:
  - trigger: webhook
    webhook_id: telegram
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "Telegram von {{ trigger.json.name }}"
      message: "{{ trigger.json.message }}"
```

Auf ein Schlüsselwort reagieren (z.B. „Licht an"):
```yaml
alias: Telegram Licht steuern
triggers:
  - trigger: webhook
    webhook_id: telegram
    local_only: false
conditions:
  - condition: template
    value_template: "{{ 'licht an' in (trigger.json.message | lower) }}"
actions:
  - action: light.turn_on
    target:
      entity_id: light.wohnzimmer
```

**Verfügbare Variablen im Webhook:**

| Variable | Inhalt |
|----------|--------|
| `trigger.json.from` | Absender (Chat-ID, z.B. `123456789`) |
| `trigger.json.name` | Name des Absenders |
| `trigger.json.message` | Nachrichtentext |
| `trigger.json.timestamp` | Unix-Zeitstempel (Millisekunden) |

## Updates

Dieses Add-on wird von Home Assistant **lokal gebaut** — es gibt kein vorgefertigtes Image. Bei jedem Build wird automatisch die neueste kompatible Version von GramJS installiert.

Falls Telegram sein Protokoll ändert und das Add-on nicht mehr funktioniert:

**Einstellungen → Add-ons → Telegram → Neu aufbauen**

Das reicht aus, um die aktuelle Bibliotheksversion zu laden.

## Hinweise

- Basiert auf [GramJS](https://github.com/gram-js/gramjs) (offizielle MTProto-Implementierung für JavaScript)
- Session wird in `/data/session.txt` gespeichert und überlebt Neustarts
- Chats und Nachrichten werden in `/data/chats.json` und `/data/messages.json` gespeichert
- Medien werden in `/data/media/` gespeichert
- Das Sidebar-Logo (`phu:telegram`) erfordert [custom-brand-icons](https://github.com/elax46/custom-brand-icons)

→ [Changelog](CHANGELOG.md)

---

# Telegram (English)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Telegram as a full client directly in Home Assistant — with chat UI, REST API and webhook support.

## Features

- **MTProto login**: Phone number + SMS/app code, 2FA supported
- **Web UI**: Chat list, conversations, send/receive messages directly in the HA sidebar
- **Photos**: Display received images (optional, see `download_media`)
- **File upload**: plus button next to the input to send images and documents from the browser (max. 64 MB)
- **Chat filter**: Tabs "All / Private / Groups / Channels / Bots" above the chat list; own icons for groups, channels and bots, every chat in its own colour
- **Chat export**: **More → Export chat as HTML** in the chat — exports all messages as an HTML file (images embedded inline)
- **My story**: **Story** in the navigation bar — post a story from text (drawn as an image), an image or a video (up to 60 s), visible to contacts, everyone or close friends; templates; edit profile (name, bio); see active stories with views, edit caption, delete; privacy (phone number, last seen, profile photo, bio, forwards, calls, group invites)
- **Delete messages**: **More → Select messages to delete** in the chat, tap them, **Delete**; also removed in Telegram, for both sides where possible
- **Read receipts**: one tick sent, two ticks on a dark field read (on a light field in the dark theme)
- **Last seen**: "online" or "last seen …" in the chat header (roughly "recently" etc. when hidden)
- **Unread counter**: number of new messages per chat in the list
- **Emoji keyboard**: smiley button next to the input
- **Language switcher**: **More → Language** in the navigation bar (DE / EN / ES, cycles through, initial language from the browser) — language is saved in the browser
- **Persistent session**: No re-login after restart
- **REST API**: Send messages from automations
- **Webhook**: Forward incoming messages to a URL

## Setup

### 1. Get API credentials

1. Log in at [my.telegram.org](https://my.telegram.org)
2. → **API development tools**
3. Create an app (name and platform are arbitrary)
4. Note the **App api_id** and **App api_hash**

### 2. Configure and start the add-on

After starting, a code input field appears in the Web UI. Telegram sends a code via app notification or SMS — enter this code and you're done.

If two-factor authentication is enabled, the cloud password will be requested afterwards.

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `api_id` | — | Numeric API ID from my.telegram.org |
| `api_hash` | — | API hash from my.telegram.org |
| `phone_number` | — | Phone number with country code, e.g. `+4917612345678` |
| `dark_mode` | `true` | `true` = dark theme, `false` = light theme |
| `download_media` | `false` | Automatically download and display received photos (only works reliably for newly incoming messages, not for historical ones) |
| `fetch_messages_limit` | `50` | Messages loaded when a chat is first opened (max. 300) |
| `webhook_incoming` | — | URL for incoming messages (HA webhook trigger) |
| `debug_mode` | `false` | Verbose logging for troubleshooting |
| `api_enabled` | `false` | Start the REST API on its own port 17788 (only with `api_token`) |
| `api_token` | — | Token for port 17788, calls need `Authorization: Bearer <token>` |
| `ha_notifications` | `false` | Persistent HA notification for new incoming messages (one per chat, overwritten by newer messages) |
| `ha_notifications_privacy` | `false` | Show only "Telegram / New message" — no sender name, no content |
| `ha_notifications_skip_bots` | `false` | Skip HA notifications for messages from bots |

### Setting up HA notifications

Just enable `ha_notifications` — nothing else. The add-on automatically uses the Home Assistant API access provided by the Supervisor (`homeassistant_api`); a manually created access token is no longer required.

## REST API

The REST API for scripts and automations runs on port **17788** and requires a token:

1. Turn on `api_enabled` and set `api_token` (e.g. `openssl rand -hex 32`) — without a token the port does not start
2. Publish port 17788 under *Network* if it should be reachable from the LAN

Every call needs the header `Authorization: Bearer <token>`, otherwise the port answers `401`.

> **Port 17778** (web interface including the API) is **no longer published** since 1.7.7: it has no login. The interface is reached through HA Ingress or the MessengerPortal. Details in the add-on documentation.

```
GET  /api/status                     → { status, name, id }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages/:chatId           → [ { id, body, type, timestamp, fromMe, sender } ]   (sender in groups only)
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Download chat as HTML file
DELETE /api/messages/:chatId/:msgId  → Delete message for everyone (several ids separated by commas)
POST /api/submit-code                → { code } — Submit login code
POST /api/submit-password            → { password } — Submit 2FA password
POST /api/logout                     → Log out and delete session
```

### Send a message

```bash
curl -X POST http://<HA-IP>:17788/api/send \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "123456789", "message": "Hello from HA!"}'
```

`to` is the numeric chat ID (from `/api/chats` → field `id`).

### Webhook payload (incoming messages)

```json
{
  "from": "123456789",
  "name": "John Doe",
  "message": "Message text",
  "timestamp": 1716123456000
}
```

## HA Automation (example)

### Send a message from an automation

`configuration.yaml`:
```yaml
rest_command:
  telegram_send:
    url: http://localhost:17788/api/send
    headers:
      Authorization: !secret telegram_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automation:
```yaml
action:
  - service: rest_command.telegram_send
    data:
      to: "123456789"
      message: "Motion detected!"
```

`secrets.yaml`:
```yaml
telegram_api_token: "Bearer <token>"
```

### Webhook — react to incoming messages

**1. Configure the add-on:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/telegram
```

**2. Create an automation in HA:**

> **Important:** Set `local_only: false` — requests from the Docker network are otherwise blocked.

Notification on every incoming message:
```yaml
alias: Telegram incoming
triggers:
  - trigger: webhook
    webhook_id: telegram
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "Telegram from {{ trigger.json.name }}"
      message: "{{ trigger.json.message }}"
```

React to a keyword (e.g. "lights on"):
```yaml
alias: Telegram control lights
triggers:
  - trigger: webhook
    webhook_id: telegram
    local_only: false
conditions:
  - condition: template
    value_template: "{{ 'lights on' in (trigger.json.message | lower) }}"
actions:
  - action: light.turn_on
    target:
      entity_id: light.living_room
```

**Available variables in the webhook:**

| Variable | Content |
|----------|---------|
| `trigger.json.from` | Sender (chat ID, e.g. `123456789`) |
| `trigger.json.name` | Sender name |
| `trigger.json.message` | Message text |
| `trigger.json.timestamp` | Unix timestamp (milliseconds) |

## Updates

This add-on is **built locally** by Home Assistant — there is no pre-built image. Every build automatically installs the latest compatible version of GramJS.

If Telegram changes its protocol and the add-on stops working:

**Settings → Add-ons → Telegram → Rebuild**

That's all it takes to pull the current library version.

## Notes

- Based on [GramJS](https://github.com/gram-js/gramjs) (official MTProto implementation for JavaScript)
- Session is stored in `/data/session.txt` and survives restarts
- Chats and messages are stored in `/data/chats.json` and `/data/messages.json`
- Media files are stored in `/data/media/`
- The sidebar icon (`phu:telegram`) requires [custom-brand-icons](https://github.com/elax46/custom-brand-icons)
