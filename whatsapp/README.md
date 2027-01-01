# WhatsApp

![GitHub Stars](https://img.shields.io/github/stars/LuckyTriple7/HA-AddOns?style=flat-square)
![Commits](https://img.shields.io/github/commit-activity/t/LuckyTriple7/HA-AddOns?style=flat-square&label=commits)
![Last Commit](https://img.shields.io/github/last-commit/LuckyTriple7/HA-AddOns?path=whatsapp&style=flat-square)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

WhatsApp Web als persistente Session direkt in Home Assistant — mit Web-UI, REST-API und Webhook-Support.

## Funktionen

- **QR-Login**: Einmalig QR-Code scannen, Session bleibt dauerhaft erhalten
- **Web-UI**: Chat-Liste, Konversationen, Nachrichten senden/empfangen direkt in der HA-Sidebar
- **Fotos**: Empfangene Bilder anzeigen (optional, siehe `download_media`) — pro Chat im Chat-Menü (**Mehr**) abschaltbar
- **Datei-Upload**: Über **+** neben der Eingabe Bilder, Dokumente oder den Standort senden (max. 64 MB)
- **Chat-Filter**: „Alle / Privat / Gruppen“ über der Chatliste
- **Chat-Export**: Chat-Menü (**Mehr**) → **Chat exportieren** — exportiert alle Nachrichten als HTML-Datei (Bilder inline eingebettet)
- **Nachrichten löschen**: Chat-Menü (**Mehr**) → **Nachrichten zum Löschen auswählen**, antippen, **Löschen** — entfernt sie für alle
- **Ungelesen-Zähler**: Zahl am Chat in der Liste
- **Emoji-Auswahl**: mit Suche, neben der Eingabe
- **Sprachauswahl**: Deutsch, Englisch, Spanisch unter **Mehr** → **Sprache** (Startsprache nach Browser) — wird im Browser gespeichert
- **REST-API**: Nachrichten aus Automatisierungen heraus senden
- **Webhook**: Eingehende Nachrichten an eine URL weiterleiten

## Konfiguration

| Option | Standard | Beschreibung |
|--------|----------|--------------|
| `dark_mode` | `true` | `true` = dunkles Theme, `false` = helles Theme |
| `download_media` | `false` | Empfangene Fotos automatisch herunterladen und anzeigen (funktioniert nur zuverlässig bei neu eingehenden Nachrichten, nicht für historische Nachrichten) |
| `webhook_incoming` | — | URL für eingehende Nachrichten (HA-Webhook-Trigger) |
| `initial_chats` | `30` | Anzahl Chats die beim Start geladen werden |
| `initial_messages` | `20` | Nachrichten pro Chat die beim Start geladen werden |
| `debug_mode` | `false` | Ausführliches Logging für die Fehlersuche |
| `api_enabled` | `false` | REST-API auf eigenem Port 17786 starten (nur mit `api_token`) |
| `api_token` | — | Token für Port 17786, Aufrufe brauchen `Authorization: Bearer <Token>` |
| `ha_notifications` | `false` | Persistente HA-Benachrichtigung bei neuen Nachrichten (ein pro Chat, wird überschrieben) |
| `ha_notifications_privacy` | `false` | Nur „WhatsApp / Neue Nachricht" anzeigen — kein Absender, kein Inhalt |

### Nachrichten-Speicher verstehen

- **`initial_chats`** — Nur die N zuletzt aktiven Chats werden beim Start berücksichtigt. Nicht gelistete Chats werden beim ersten Öffnen dynamisch nachgeladen.
- **`initial_messages`** — Beim Start öffnet das Add-on die letzten N Nachrichten pro Chat aus der WhatsApp-History. **Hinweis:** WhatsApp Web cached pro Chat nur die neuesten Nachrichten — in der Praxis sind selten mehr als 20–50 verfügbar, unabhängig von diesem Wert. Höhere Werte verlangsamen den Start ohne Nutzen. Empfehlung: 20–50.

Alle Nachrichten werden dauerhaft auf Disk gespeichert (`/config/messages.json`) und überleben Neustarts. Es gibt kein RAM-Limit — alle geladenen Nachrichten bleiben im Speicher.

### HA-Benachrichtigungen einrichten

Einfach `ha_notifications` aktivieren — sonst nichts. Das Add-on nutzt automatisch den vom Supervisor bereitgestellten Zugriff auf die Home-Assistant-API (`homeassistant_api`); ein manuell erstellter Access Token ist nicht mehr nötig.

## REST-API

Die REST-API für Skripte und Automatisierungen läuft auf Port **17786** und verlangt einen Token:

1. Option `api_enabled` einschalten und `api_token` setzen (z. B. `openssl rand -hex 32`) — ohne Token startet der Port nicht
2. Port 17786 unter *Netzwerk* freigeben, wenn er aus dem LAN erreichbar sein soll

Jeder Aufruf braucht die Kopfzeile `Authorization: Bearer <Token>`, sonst antwortet der Port mit `401`.

> **Port 17776** (Weboberfläche samt API) ist seit 1.8.30 **nicht mehr freigegeben**: er kennt keine Anmeldung. Die Oberfläche läuft über HA-Ingress oder das MessengerPortal. Details in der Dokumentation des Add-ons.

```
GET  /api/status                     → { status, phone }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages?chat=<id>         → [ { id, body, type, timestamp, fromMe } ]
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Chat als HTML-Datei herunterladen
DELETE /api/messages/:chatId/:msgId  → Nachricht für alle löschen
POST /api/logout                     → Abmelden
POST /api/reset                      → Session zurücksetzen (neuer QR-Code)
```

### Nachricht senden

```bash
curl -X POST http://<HA-IP>:17786/api/send \
  -H "Authorization: Bearer <Token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "4915123456789", "message": "Hallo aus HA!"}'
```

`to` kann eine Telefonnummer (nur Ziffern, ohne `+`) oder eine vollständige Chat-ID (`4915123456789@c.us`) sein.

### Webhook-Format (eingehende Nachrichten)

```json
{
  "from": "4915123456789@c.us",
  "body": "Nachrichtentext",
  "type": "chat",
  "timestamp": 1716123456
}
```

## HA-Automatisierung (Beispiel)

### Nachricht senden aus einer Automatisierung

`configuration.yaml`:
```yaml
rest_command:
  whatsapp_send:
    url: http://localhost:17786/api/send
    headers:
      Authorization: !secret whatsapp_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automatisierung:
```yaml
action:
  - service: rest_command.whatsapp_send
    data:
      to: "4915123456789"
      message: "Bewegung erkannt!"
```

`secrets.yaml`:
```yaml
whatsapp_api_token: "Bearer <Token>"
```

### Webhook — auf eingehende Nachrichten reagieren

**1. Add-on konfigurieren:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/whatsapp
```

**2. Automatisierung in HA anlegen:**

> **Wichtig:** `local_only: false` setzen — Anfragen aus dem Docker-Netzwerk werden sonst blockiert.

Benachrichtigung bei jeder eingehenden Nachricht:
```yaml
alias: WhatsApp eingehend
triggers:
  - trigger: webhook
    webhook_id: whatsapp
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "WhatsApp"
      message: "{{ trigger.json.from }}: {{ trigger.json.body }}"
```

Auf ein Schlüsselwort reagieren (z.B. „Licht an"):
```yaml
alias: WhatsApp Licht steuern
triggers:
  - trigger: webhook
    webhook_id: whatsapp
    local_only: false
conditions:
  - condition: template
    value_template: "{{ 'licht an' in (trigger.json.body | lower) }}"
actions:
  - action: light.turn_on
    target:
      entity_id: light.wohnzimmer
```

**Verfügbare Variablen im Webhook:**

| Variable | Inhalt |
|----------|--------|
| `trigger.json.from` | Absender (z.B. `4915123456789@c.us`) |
| `trigger.json.body` | Nachrichtentext |
| `trigger.json.type` | Typ (`chat`, `image`, …) |
| `trigger.json.timestamp` | Unix-Zeitstempel (Sekunden) |

## Updates

Dieses Add-on wird von Home Assistant **lokal gebaut** — es gibt kein vorgefertigtes Image. Bei jedem Build wird automatisch die neueste kompatible Version von whatsapp-web.js installiert.

Falls WhatsApp sein Protokoll ändert und das Add-on nicht mehr funktioniert:

**Einstellungen → Add-ons → WhatsApp → Neu aufbauen**

Das reicht aus, um die aktuelle Bibliotheksversion zu laden.

## Hinweise

- Erfordert ein WhatsApp-Konto auf einem Smartphone
- Basiert auf [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) (inoffiziell, für den persönlichen Gebrauch)
- Session überlebt Add-on-Updates und Neustarts
- Medien werden in `/data/media/` gespeichert

→ [Changelog](CHANGELOG.md)

---

# WhatsApp (English)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

WhatsApp Web as a persistent session directly in Home Assistant — with Web UI, REST API and webhook support.

## Features

- **QR Login**: Scan the QR code once, session persists permanently
- **Web UI**: Chat list, conversations, send/receive messages directly in the HA sidebar
- **Photos**: Display received images (optional, see `download_media`) — can be switched off per chat in the chat menu (**More**)
- **File upload**: **+** next to the input sends images, documents or your location (max. 64 MB)
- **Chat filter**: "All / Private / Groups" above the chat list
- **Chat export**: chat menu (**More**) → **Export chat** — exports all messages as an HTML file (images embedded inline)
- **Delete messages**: chat menu (**More**) → **Select messages to delete**, tap them, **Delete** — removes them for everyone
- **Unread counter**: number next to the chat in the list
- **Emoji picker**: with search, next to the input
- **Language switcher**: German, English, Spanish under **More** → **Language** (initial language from the browser) — saved in the browser
- **REST API**: Send messages from automations
- **Webhook**: Forward incoming messages to a URL

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `dark_mode` | `true` | `true` = dark theme, `false` = light theme |
| `download_media` | `false` | Automatically download and display received photos (only works reliably for newly incoming messages, not for historical ones) |
| `webhook_incoming` | — | URL for incoming messages (HA webhook trigger) |
| `initial_chats` | `30` | Number of chats loaded on startup |
| `initial_messages` | `20` | Messages per chat loaded on startup |
| `debug_mode` | `false` | Verbose logging for troubleshooting |
| `api_enabled` | `false` | Start the REST API on its own port 17786 (only with `api_token`) |
| `api_token` | — | Token for port 17786, calls need `Authorization: Bearer <token>` |
| `ha_notifications` | `false` | Persistent HA notification for new incoming messages (one per chat, overwritten by newer messages) |
| `ha_notifications_privacy` | `false` | Show only "WhatsApp / New message" — no sender name, no content |

### Understanding the message storage options

- **`initial_chats`** — Only the N most recently active chats are loaded on startup. Chats not in that list are loaded dynamically when first opened.
- **`initial_messages`** — On startup, the add-on fetches the last N messages per chat from WhatsApp history. **Note:** WhatsApp Web only caches the most recent messages per chat — in practice rarely more than 20–50 are available regardless of this setting. Higher values slow down startup without benefit. Recommended: 20–50.

All messages are stored persistently on disk (`/config/messages.json`) and survive restarts. There is no RAM limit — all loaded messages remain in memory.

### Setting up HA notifications

Just enable `ha_notifications` — nothing else. The add-on automatically uses the Home Assistant API access provided by the Supervisor (`homeassistant_api`); a manually created access token is no longer required.

## REST API

The REST API for scripts and automations runs on port **17786** and requires a token:

1. Turn on `api_enabled` and set `api_token` (e.g. `openssl rand -hex 32`) — without a token the port does not start
2. Publish port 17786 under *Network* if it should be reachable from the LAN

Every call needs the header `Authorization: Bearer <token>`, otherwise the port answers `401`.

> **Port 17776** (web interface including the API) is **no longer published** since 1.8.30: it has no login. The interface is reached through HA Ingress or the MessengerPortal. Details in the add-on documentation.

```
GET  /api/status                     → { status, phone }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages?chat=<id>         → [ { id, body, type, timestamp, fromMe } ]
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Download chat as HTML file
DELETE /api/messages/:chatId/:msgId  → Delete message for everyone
POST /api/logout                     → Log out
POST /api/reset                      → Reset session (new QR code)
```

### Send a message

```bash
curl -X POST http://<HA-IP>:17786/api/send \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "4915123456789", "message": "Hello from HA!"}'
```

`to` can be a phone number (digits only, without `+`) or a full chat ID (`4915123456789@c.us`).

### Webhook payload (incoming messages)

```json
{
  "from": "4915123456789@c.us",
  "body": "Message text",
  "type": "chat",
  "timestamp": 1716123456
}
```

## HA Automation (example)

### Send a message from an automation

`configuration.yaml`:
```yaml
rest_command:
  whatsapp_send:
    url: http://localhost:17786/api/send
    headers:
      Authorization: !secret whatsapp_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automation:
```yaml
action:
  - service: rest_command.whatsapp_send
    data:
      to: "4915123456789"
      message: "Motion detected!"
```

`secrets.yaml`:
```yaml
whatsapp_api_token: "Bearer <token>"
```

### Webhook — react to incoming messages

**1. Configure the add-on:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/whatsapp
```

**2. Create an automation in HA:**

> **Important:** Set `local_only: false` — requests from the Docker network are otherwise blocked.

Notification on every incoming message:
```yaml
alias: WhatsApp incoming
triggers:
  - trigger: webhook
    webhook_id: whatsapp
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "WhatsApp"
      message: "{{ trigger.json.from }}: {{ trigger.json.body }}"
```

React to a keyword (e.g. "lights on"):
```yaml
alias: WhatsApp control lights
triggers:
  - trigger: webhook
    webhook_id: whatsapp
    local_only: false
conditions:
  - condition: template
    value_template: "{{ 'lights on' in (trigger.json.body | lower) }}"
actions:
  - action: light.turn_on
    target:
      entity_id: light.living_room
```

**Available variables in the webhook:**

| Variable | Content |
|----------|---------|
| `trigger.json.from` | Sender (e.g. `4915123456789@c.us`) |
| `trigger.json.body` | Message text |
| `trigger.json.type` | Type (`chat`, `image`, …) |
| `trigger.json.timestamp` | Unix timestamp (seconds) |

## Updates

This add-on is **built locally** by Home Assistant — there is no pre-built image. Every build automatically installs the latest compatible version of whatsapp-web.js.

If WhatsApp changes its protocol and the add-on stops working:

**Settings → Add-ons → WhatsApp → Rebuild**

That's all it takes to pull the current library version.

## Notes

- Requires a WhatsApp account on a smartphone
- Based on [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) (unofficial, for personal use)
- Session survives add-on updates and restarts
- Media files are stored in `/data/media/`
