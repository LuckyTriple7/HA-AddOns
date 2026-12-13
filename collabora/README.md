# Collabora Online

![GitHub Stars](https://img.shields.io/github/stars/LuckyTriple7/HA-AddOns?style=flat-square)
![Commits](https://img.shields.io/github/commit-activity/t/LuckyTriple7/HA-AddOns?style=flat-square&label=commits)
![Last Commit](https://img.shields.io/github/last-commit/LuckyTriple7/HA-AddOns?path=collabora&style=flat-square)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Collabora Online Office-Server für Nextcloud — bearbeite `.docx`, `.xlsx`, `.pptx` und ODF-Dateien direkt im Browser, ohne Download.

## Zugriff

| Dienst | URL |
|--------|-----|
| Collabora Online | `https://<HA-IP>:9980` |
| Admin-Panel | `https://<HA-IP>:9980/browser/dist/admin/admin.html` |
| Web-Terminal | `http://<HA-IP>:7682` |

## Funktionen

- **Collabora Online**: Vollständiger Office-Server auf Basis des offiziellen `collabora/code`-Images
- **Nextcloud-Integration**: Dokumente direkt in Nextcloud öffnen und bearbeiten
- **Domain-Beschränkung**: Nur deine Nextcloud-Instanz darf den Server nutzen
- **Persistente Konfiguration**: `coolwsd.xml` wird in `/config` gespeichert und überlebt Rebuilds
- **Admin-Panel**: Zugangsdaten werden coolwsd per `--use-env-vars` übergeben
- **Web-Terminal**: coolwsd-Konfiguration direkt im Browser einsehbar (ttyd auf Port 7682)

## Konfiguration

| Option | Standard | Beschreibung |
|--------|----------|--------------|
| `nextcloud_url` | — | URL deiner Nextcloud-Instanz (z.B. `https://192.168.178.100:7443`) |
| `admin_user` | `admin` | Benutzername für das Collabora-Admin-Panel |
| `admin_password` | — | Passwort für das Collabora-Admin-Panel |
| `aliasgroup1` | — | Erlaubte Domain als Regex — überschreibt die automatische Erkennung aus `nextcloud_url` |
| `aliasgroup2` | — | URL einer zweiten, eigenständigen Nextcloud — eigene Alias-Gruppe |
| `domain1` | — | Externer Hostname des Collabora-Servers — nur für Reverse-Proxy-Setups |
| `extra_params` | — | Zusätzliche coolwsd-Parameter |

## Einrichtung

1. Add-on konfigurieren: `nextcloud_url` und `admin_password` setzen
2. Add-on starten
3. In Nextcloud: unter **Apps** die App **Nextcloud Office (Collabora)** installieren (vor Nextcloud 35: „Nextcloud Office“)
4. **Administrationseinstellungen → Office → „Verwende deinen eigenen Server“**
5. URL eintragen: `https://<HA-IP>:9980` — grüner Haken bestätigt die Verbindung
6. WOPI-Allowlist setzen: im Nextcloud-Add-on `update_wopi_ip: true` aktivieren, oder von Hand im Nextcloud-Terminal:
   ```sh
   ALLOW_ROOT=1 php /app/www/public/occ config:app:set richdocuments wopi_allowlist --value="<externe-IP>,172.30.32.0/23"
   ```
   Welche Adressen hineingehören, steht in [DOCS.md](DOCS.md).

## Web-Terminal

Erreichbar unter `http://<HA-IP>:7682` (ohne HA-Anmeldung, siehe DOCS.md). Nützliche Befehle:

```sh
# Konfiguration prüfen
cat /config/coolwsd.xml

# Laufende coolwsd-Parameter ansehen
ps aux | grep coolwsd
```

## Hinweise

- Collabora speichert keine Dateien — alle Daten verbleiben in Nextcloud
- SSL ist für lokale Nutzung deaktiviert (HTTP zwischen Nextcloud und Collabora)
- Die Domain-Beschränkung verhindert, dass fremde Nextcloud-Instanzen den Server nutzen
- Reverse-Proxy muss WebSocket-Verbindungen durchleiten

→ [Changelog](CHANGELOG.md)

---

# Collabora Online (English)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/luckytriple7)

Collabora Online office server for Nextcloud — edit `.docx`, `.xlsx`, `.pptx` and ODF files directly in the browser, without downloading.

## Access

| Service | URL |
|---------|-----|
| Collabora Online | `https://<HA-IP>:9980` |
| Admin Panel | `https://<HA-IP>:9980/browser/dist/admin/admin.html` |
| Web Terminal | `http://<HA-IP>:7682` |

## Features

- **Collabora Online**: Full office server based on the official `collabora/code` image
- **Nextcloud integration**: Open and edit documents directly in Nextcloud
- **Domain restriction**: Only your Nextcloud instance can use the server
- **Persistent configuration**: `coolwsd.xml` is stored in `/config` and survives rebuilds
- **Admin panel**: Credentials are handed to coolwsd via `--use-env-vars`
- **Web terminal**: Inspect coolwsd configuration directly in the browser (ttyd on port 7682)

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `nextcloud_url` | — | URL of your Nextcloud instance (e.g. `https://192.168.178.100:7443`) |
| `admin_user` | `admin` | Username for the Collabora admin panel |
| `admin_password` | — | Password for the Collabora admin panel |
| `aliasgroup1` | — | Allowed domain as regex — overrides automatic detection from `nextcloud_url` |
| `aliasgroup2` | — | URL of a second, separate Nextcloud — its own alias group |
| `domain1` | — | External hostname of the Collabora server — only needed for reverse proxy setups |
| `extra_params` | — | Additional coolwsd parameters |

## Setup

1. Configure the add-on: set `nextcloud_url` and `admin_password`
2. Start the add-on
3. In Nextcloud: install the app **Nextcloud Office (Collabora)** under **Apps** (before Nextcloud 35: "Nextcloud Office")
4. **Administration settings → Office → "Use your own server"**
5. Enter URL: `https://<HA-IP>:9980` — green checkmark confirms the connection
6. Set the WOPI allowlist: enable `update_wopi_ip: true` in the Nextcloud add-on, or do it manually in the Nextcloud Terminal:
   ```sh
   ALLOW_ROOT=1 php /app/www/public/occ config:app:set richdocuments wopi_allowlist --value="<external-IP>,172.30.32.0/23"
   ```
   See [DOCS.md](DOCS.md) for which addresses belong there.

## Web Terminal

Available at `http://<HA-IP>:7682` (no HA login required, see DOCS.md). Useful commands:

```sh
# Check configuration
cat /config/coolwsd.xml

# Inspect the running coolwsd parameters
ps aux | grep coolwsd
```

## Notes

- Collabora does not store files — all data stays in Nextcloud
- SSL is disabled for local use (HTTP between Nextcloud and Collabora)
- The domain restriction prevents other Nextcloud instances from using the server
- Reverse proxy must forward WebSocket connections

→ [Changelog](CHANGELOG.md)

## Lizenz

Collabora Online steht unter der MPL-2.0, die eigenen Dateien des Add-ons unter der MIT-Lizenz. Einzelheiten und Quellenangaben: [LICENSE.md](LICENSE.md).
