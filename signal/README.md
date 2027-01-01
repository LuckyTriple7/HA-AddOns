# Signal Messenger Add-on

![GitHub Stars](https://img.shields.io/github/stars/LuckyTriple7/HA-AddOns?style=flat-square)
![Commits](https://img.shields.io/github/commit-activity/t/LuckyTriple7/HA-AddOns?style=flat-square&label=commits)
![Last Commit](https://img.shields.io/github/last-commit/LuckyTriple7/HA-AddOns?path=signal&style=flat-square)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Signal Messenger direkt in Home Assistant — bestehendes Signal-Konto verknüpfen, Nachrichten senden und empfangen, Webhook für Automatisierungen.

## Funktionen

- **QR-Login**: Einmalig QR-Code scannen, Session bleibt dauerhaft erhalten
- **Web-UI**: Chat-Liste, Konversationen, Nachrichten senden/empfangen direkt in der HA-Sidebar
- **Nachrichten löschen**: Lokal sofort entfernt; eigene Nachrichten werden zusätzlich für alle gelöscht, auch beim Empfänger
- **Ungelesen-Zähler**: Zahl neuer Nachrichten an jedem Chat in der Liste
- **Datei-Upload**: **+** neben der Eingabe zum Senden von Bildern und Dokumenten aus dem Browser (max. 64 MB)
- **Chat-Filter**: „Alle / Privat / Gruppen" über der Chatliste
- **Chatfarben**: Jeder Chat hat eine eigene Farbe in Liste, Kopfzeile und eigenen Nachrichten; helles und dunkles Design
- **Chat-Export**: im Chat unter **Mehr → Chat exportieren** — exportiert alle Nachrichten als HTML-Datei (Bilder inline eingebettet)
- **Meine Story**: **Story** in der Leiste — Story aus Text (wird als Bild gemalt), Bild oder Video (bis 30 s) posten; Vorlagen; Profil (Name, Info, Info-Emoji) bearbeiten; über das Add-on gepostete Storys der letzten 24 Stunden sehen
- **Emoji-Tastatur**: Smiley neben der Eingabe
- **Reaktionen**: Mit dem Smiley neben einer Nachricht reagieren; Reaktionen anderer erscheinen unter der Nachricht, ein Klick auf die eigene nimmt sie zurück
- **Lesebestätigungen**: Absender sehen, dass du gelesen hast, sobald der Chat offen ist (abschaltbar mit `send_read_receipts`)
- **Profilbilder**: Bilder von Kontakten und Gruppen in Chatliste und Chat-Kopf, einmal am Tag aktualisiert
- **Gruppen**: Gruppennachrichten stehen im Gruppenchat, mit Absendername über jeder Nachricht; **Mehr → Gruppeninfo und Mitglieder** zeigt, wer dabei ist
- **Erwähnungen**: In Gruppen schlägt `@` Mitglieder vor; empfangene Erwähnungen erscheinen als `@Name`
- **Bearbeiten und Löschen durch den Absender**: Bearbeitete Nachrichten werden aktualisiert und als „bearbeitet" markiert, für alle gelöschte durch einen Hinweis ersetzt (oder mit `keep_deleted` behalten)
- **Sprachauswahl**: Deutsch, Englisch, Spanisch unter **Mehr → Sprache** (schaltet reihum, Startsprache nach Browser) — wird im Browser gespeichert
- **Persistente Session**: Kein erneutes Verknüpfen nach Neustart
- **REST-API**: Nachrichten aus Automatisierungen heraus senden
- **Webhook**: Eingehende Nachrichten an eine URL weiterleiten

## Voraussetzungen

- Ein aktives Signal-Konto auf deinem Handy
- amd64 oder aarch64 Hardware
- Mindestens **2 GB RAM** (z. B. Raspberry Pi 4/5 mit 2 GB+ oder x86). Auf einem Raspberry Pi 3 (1 GB) reicht der Speicher neben Home Assistant nicht: Das System lagert auf die SD-Karte aus und reagiert beim Start des Add-ons minutenlang nicht mehr, auch per SSH nicht.

## Einrichtung

1. Add-on installieren und starten
2. In der HA-Sidebar "Signal" öffnen
3. QR-Code mit Signal-App scannen: **Einstellungen → Gekoppelte Geräte → Neues Gerät koppeln**
4. Fertig — die Session bleibt über Neustarts erhalten

## Konfiguration

| Option | Standard | Beschreibung |
|--------|----------|--------------|
| `phone_number` | — | Deine Signal-Nummer (optional, wird automatisch erkannt) |
| `dark_mode` | `false` | `true` = dunkles Theme, `false` = helles Theme |
| `native_mode` | `true` | `true` = natives signal-cli-Binary (wenig RAM), `false` = Java (JVM). In beiden Fällen läuft signal-cli als Daemon |
| `webhook_incoming` | — | URL für eingehende Nachrichten (HA-Webhook-Trigger) |
| `debug_mode` | `false` | Ausführliches Logging inkl. GIN-Access-Logs für die Fehlersuche |
| `api_enabled` | `false` | REST-API auf eigenem Port 17787 starten (nur mit `api_token`) |
| `api_token` | — | Token für Port 17787, Aufrufe brauchen `Authorization: Bearer <Token>` |

## REST-API

Die REST-API für Skripte und Automatisierungen läuft auf Port **17787** und verlangt einen Token:

1. Option `api_enabled` einschalten und `api_token` setzen (z. B. `openssl rand -hex 32`) — ohne Token startet der Port nicht
2. Port 17787 unter *Netzwerk* freigeben, wenn er aus dem LAN erreichbar sein soll

Jeder Aufruf braucht die Kopfzeile `Authorization: Bearer <Token>`, sonst antwortet der Port mit `401`.

> **Port 17777** (Weboberfläche samt API) ist seit 1.6.29 **nicht mehr freigegeben**: er kennt keine Anmeldung. Die Oberfläche läuft über HA-Ingress oder das MessengerPortal. Details in der Dokumentation des Add-ons.

```
GET  /api/status                     → { status, phone }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages/:chatId           → [ { id, body, timestamp, fromMe } ]
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Chat als HTML-Datei herunterladen
DELETE /api/messages/:chatId/:msgId  → Nachricht lokal löschen (eigene auch für alle)
POST /api/logout                     → Abmelden
```

### Nachricht senden

```bash
curl -X POST http://<HA-IP>:17787/api/send \
  -H "Authorization: Bearer <Token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "+4915123456789", "message": "Hallo aus HA!"}'
```

`to` ist die Telefonnummer im Format `+49...`.

### Webhook-Format (eingehende Nachrichten)

```json
{
  "from": "+4915123456789",
  "name": "Max Mustermann",
  "message": "Hallo!",
  "type": "text",
  "timestamp": 1716123456789,
  "chat": "group.UVVKRFJBPT0=",
  "group": "Familie"
}
```

`from` ist immer der Absender. `chat` ist der Chat, in dem die Nachricht steht: bei Einzelchats die Nummer, bei Gruppen die Gruppen-ID. `group` (Gruppenname) gibt es nur bei Gruppennachrichten.

## HA-Automatisierung (Beispiel)

### Nachricht senden aus einer Automatisierung

`configuration.yaml`:
```yaml
rest_command:
  signal_send:
    url: http://localhost:17787/api/send
    headers:
      Authorization: !secret signal_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automatisierung:
```yaml
action:
  - service: rest_command.signal_send
    data:
      to: "+4915123456789"
      message: "Bewegung erkannt!"
```

`secrets.yaml`:
```yaml
signal_api_token: "Bearer <Token>"
```

### Webhook — auf eingehende Nachrichten reagieren

**1. Add-on konfigurieren:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/signal
```

**2. Automatisierung in HA anlegen:**

> **Wichtig:** `local_only: false` setzen — Anfragen aus dem Docker-Netzwerk werden sonst blockiert.

Benachrichtigung bei jeder eingehenden Nachricht:
```yaml
alias: Signal eingehend
triggers:
  - trigger: webhook
    webhook_id: signal
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "Signal von {{ trigger.json.name }}"
      message: "{{ trigger.json.message }}"
```

Auf ein Schlüsselwort reagieren (z.B. „Licht an"):
```yaml
alias: Signal Licht steuern
triggers:
  - trigger: webhook
    webhook_id: signal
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
| `trigger.json.from` | Absender (Telefonnummer, z.B. `+4915123456789`) |
| `trigger.json.name` | Name des Absenders |
| `trigger.json.message` | Nachrichtentext |
| `trigger.json.timestamp` | Unix-Zeitstempel (Millisekunden) |

## Updates

Dieses Add-on wird von Home Assistant **lokal gebaut** — es gibt kein vorgefertigtes Image. Als Basis dient immer `signal-cli-rest-api:latest`, das beim Rebuild automatisch aktualisiert wird.

Falls Signal sein Protokoll ändert und das Add-on nicht mehr funktioniert:

**Einstellungen → Add-ons → Signal → Neu aufbauen**

Das reicht aus, um die aktuelle Version der Bibliothek zu laden.

## Hinweise

- Basiert auf [signal-cli-rest-api](https://github.com/bbernhard/signal-cli-rest-api)
- Das Konto wird als verknüpftes Gerät hinzugefügt, nicht als Primärgerät registriert
- Zum Abmelden: **Mehr → Abmelden** in der Leiste, danach auch in Signal unter „Gekoppelte Geräte" entfernen
- Das Sidebar-Logo (`phu:signal`) erfordert [custom-brand-icons](https://github.com/elax46/custom-brand-icons)

→ [Changelog](CHANGELOG.md)

---

# Signal Messenger Add-on (English)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Signal Messenger directly in Home Assistant — link your existing Signal account, send and receive messages, webhook for automations.

## Features

- **QR login**: Scan the QR code once, session persists permanently
- **Web UI**: Chat list, conversations, send/receive messages directly in the HA sidebar
- **Delete messages**: Removed locally immediately; your own messages are also deleted for everyone, including on the recipient's device
- **Unread counter**: Number of new messages next to each chat in the list
- **File upload**: **+** next to the input field to send images and documents from the browser (max. 64 MB)
- **Chat filter**: "All / Private / Groups" above the chat list
- **Chat colours**: Every chat has its own colour in the list, the header and your own messages; light and dark theme
- **Chat export**: in the chat under **More → Export chat** — exports all messages as an HTML file (images embedded inline)
- **My story**: **Story** in the navigation bar — post a story from text (drawn as an image), an image or a video (up to 30 s); templates; edit profile (name, about, about emoji); see stories posted through the add-on in the last 24 hours
- **Reactions**: React with the smiley next to a message; other people's reactions appear below it, clicking your own removes it
- **Read receipts**: Senders see that you have read their message as soon as the chat is open (can be turned off with `send_read_receipts`)
- **Profile pictures**: Contact and group pictures in the chat list and chat header, refreshed once a day
- **Groups**: Group messages appear in the group chat, with the sender's name above each message; **More → Group info and members** shows who is in it
- **Mentions**: In groups, `@` suggests members; received mentions show up as `@Name`
- **Edits and deletes by the sender**: Edited messages are updated and marked "edited", messages deleted for everyone are replaced by a notice (or kept with `keep_deleted`)
- **Emoji keyboard**: Smiley next to the input field
- **Language switcher**: German, English, Spanish under **More → Language** (cycles through, initial language from the browser) — saved in the browser
- **Persistent session**: No re-linking after restart
- **REST API**: Send messages from automations
- **Webhook**: Forward incoming messages to a URL

## Requirements

- An active Signal account on your phone
- amd64 or aarch64 hardware
- At least **2 GB of RAM** (e.g. Raspberry Pi 4/5 with 2 GB+ or x86). A Raspberry Pi 3 (1 GB) does not have enough memory next to Home Assistant: the system starts swapping to the SD card and stops responding for minutes when the add-on starts, SSH included.

## Setup

1. Install and start the add-on
2. Open "Signal" in the HA sidebar
3. Scan the QR code with the Signal app: **Settings → Linked devices → Link a new device**
4. Done — the session persists across restarts

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `phone_number` | — | Your Signal number (optional, detected automatically) |
| `dark_mode` | `false` | `true` = dark theme, `false` = light theme |
| `native_mode` | `true` | `true` = native signal-cli binary (low memory), `false` = Java (JVM). signal-cli runs as a daemon either way |
| `webhook_incoming` | — | URL for incoming messages (HA webhook trigger) |
| `debug_mode` | `false` | Verbose logging including GIN access logs for troubleshooting |
| `api_enabled` | `false` | Start the REST API on its own port 17787 (only with `api_token`) |
| `api_token` | — | Token for port 17787, calls need `Authorization: Bearer <token>` |

## REST API

The REST API for scripts and automations runs on port **17787** and requires a token:

1. Turn on `api_enabled` and set `api_token` (e.g. `openssl rand -hex 32`) — without a token the port does not start
2. Publish port 17787 under *Network* if it should be reachable from the LAN

Every call needs the header `Authorization: Bearer <token>`, otherwise the port answers `401`.

> **Port 17777** (web interface including the API) is **no longer published** since 1.6.29: it has no login. The interface is reached through HA Ingress or the MessengerPortal. Details in the add-on documentation.

```
GET  /api/status                     → { status, phone }
GET  /api/chats                      → [ { id, name, lastMsg, lastTime } ]
GET  /api/messages/:chatId           → [ { id, body, timestamp, fromMe } ]
POST /api/send                       → { to, message }
POST /api/send-media                 → multipart/form-data: file, to, caption (optional)
GET  /api/export/:chatId             → Download chat as HTML file
DELETE /api/messages/:chatId/:msgId  → Delete message locally (own ones also for everyone)
POST /api/logout                     → Log out
```

### Send a message

```bash
curl -X POST http://<HA-IP>:17787/api/send \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"to": "+4915123456789", "message": "Hello from HA!"}'
```

`to` is the phone number in the format `+49...`.

### Webhook payload (incoming messages)

```json
{
  "from": "+4915123456789",
  "name": "John Doe",
  "message": "Hello!",
  "type": "text",
  "timestamp": 1716123456789,
  "chat": "group.UVVKRFJBPT0=",
  "group": "Family"
}
```

`from` is always the sender. `chat` is the chat the message belongs to: the number for direct chats, the group ID for groups. `group` (group name) is only present for group messages.

## HA Automation (example)

### Send a message from an automation

`configuration.yaml`:
```yaml
rest_command:
  signal_send:
    url: http://localhost:17787/api/send
    headers:
      Authorization: !secret signal_api_token
    method: POST
    content_type: application/json
    payload: '{"to": "{{ to }}", "message": "{{ message }}"}'
```

Automation:
```yaml
action:
  - service: rest_command.signal_send
    data:
      to: "+4915123456789"
      message: "Motion detected!"
```

`secrets.yaml`:
```yaml
signal_api_token: "Bearer <token>"
```

### Webhook — react to incoming messages

**1. Configure the add-on:**
```
webhook_incoming: http://homeassistant:8123/api/webhook/signal
```

**2. Create an automation in HA:**

> **Important:** Set `local_only: false` — requests from the Docker network are otherwise blocked.

Notification on every incoming message:
```yaml
alias: Signal incoming
triggers:
  - trigger: webhook
    webhook_id: signal
    allowed_methods:
      - POST
    local_only: false
actions:
  - action: notify.persistent_notification
    data:
      title: "Signal from {{ trigger.json.name }}"
      message: "{{ trigger.json.message }}"
```

React to a keyword (e.g. "lights on"):
```yaml
alias: Signal control lights
triggers:
  - trigger: webhook
    webhook_id: signal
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
| `trigger.json.from` | Sender (phone number, e.g. `+4915123456789`) |
| `trigger.json.name` | Sender name |
| `trigger.json.message` | Message text |
| `trigger.json.timestamp` | Unix timestamp (milliseconds) |

## Updates

This add-on is **built locally** by Home Assistant — there is no pre-built image. The base image `signal-cli-rest-api:latest` is automatically updated on every rebuild.

If Signal changes its protocol and the add-on stops working:

**Settings → Add-ons → Signal → Rebuild**

That's all it takes to pull the current library version.

## Notes

- Based on [signal-cli-rest-api](https://github.com/bbernhard/signal-cli-rest-api)
- The account is added as a linked device, not registered as a primary device
- To log out: **More → Log out** in the navigation bar, then also remove the device in Signal under "Linked devices"
- The sidebar icon (`phu:signal`) requires [custom-brand-icons](https://github.com/elax46/custom-brand-icons)

## Lizenz

signal-cli steht unter der GPL-3.0 und libsignal unter der AGPL-3.0; die Chat-Oberfläche und die übrigen eigenen Dateien stehen unter der MIT-Lizenz. Einzelheiten und Quellenangaben: [LICENSE.md](LICENSE.md).
