# VS Code

Das offizielle VS Code von Microsoft im Browser (`code serve-web`). Anders als code-server
(„Studio Code Server“) nutzt es den **Microsoft-Marktplatz**: Erweiterungen wie Claude Code,
GitHub Copilot oder Pylance lassen sich ganz normal installieren.

Das Image läuft als Home-Assistant-Add-on oder als eigenständiger Docker-Container.

## Was drin ist

| Bereich | Programme |
|---|---|
| Editor | VS Code (wird bei jedem Start aktuell von Microsoft geladen) |
| Node | Node.js 24 LTS, npm, npx |
| Python | Python 3, pip, venv, pipx |
| Git | git, git-lfs, GitHub CLI `gh`, ssh |
| Bauen | build-essential (gcc, make), pkg-config |
| Home Assistant | `hass-mcp` (MCP), `ha`-CLI, `hab` (Home Assistant Builder), Playwright-MCP, socat (nur als Add-on aktiv) |
| Sonstiges | Claude Code CLI `claude` (beim ersten Start installiert), jq, ripgrep, fd, sqlite3, tmux, nano, vim |

Alles Persönliche liegt unter `/data`: Erweiterungen, Einstellungen, Anmeldungen (Claude, `gh`),
`~/.gitconfig`, SSH-Schlüssel und global installierte npm-Pakete. Es übersteht Updates und
Neustarts. Das Home-Verzeichnis ist `/data/home`.

## Als Home-Assistant-Add-on

Öffnen über die Seitenleiste („VS Code“). Die Anmeldung übernimmt Home Assistant, ein eigener
Port ist nicht offen.

| Pfad | Inhalt |
|---|---|
| `/homeassistant` | HA-Konfiguration (lesen und schreiben) |
| `/addon_configs` | Konfigurationen aller Add-ons |
| `/share`, `/media` | Freigaben |
| `/ssl`, `/backup` | nur lesen |

| Option | Standard | Wirkung |
|---|---|---|
| `default_folder` | `/homeassistant` | Ordner, der beim Öffnen geladen wird |
| `enable_mcp` | an | MCP-Server `homeassistant` für Claude, siehe unten |
| `protect_internal_config` | an | Claude darf `.storage/`, `.cloud/`, `deps/`, `tts/` und die Recorder-Datenbank nur lesen |
| `enable_playwright_mcp` | aus | Browser-Steuerung über das Add-on Playwright Browser |
| `playwright_cdp_host` | leer | Hostname des Playwright-Browser-Add-ons, leer = automatisch |
| `enable_context7_mcp` | aus | Aktuelle Bibliotheks- und API-Doku über [Context7](https://context7.com) |
| `context7_api_key` | leer | Optionaler Key für ein höheres Abfragelimit |

## Eigenständig mit Docker

```bash
docker run -d --name vscode --init --restart unless-stopped \
  -p 8000:8000 \
  -v vscode-data:/data \
  -v /pfad/zu/projekten:/workspace \
  ghcr.io/luckytriple7/vscode:latest
docker logs vscode | grep tkn=
```

Den Link mit `?tkn=…` aus dem Log einmal im Browser öffnen. VS Code merkt sich den Zugang dann
per Cookie. Den Token erzeugt VS Code selbst und speichert ihn in `/data/cli`.

Umgebungsvariablen (alle optional):

| Variable | Standard | Zweck |
|---|---|---|
| `DEFAULT_FOLDER` | `/workspace` | Ordner, der beim Öffnen geladen wird |
| `PORT` | `8000` | Port im Container |
| `CONNECTION_TOKEN` | (erzeugt) | eigener Zugangs-Token statt des erzeugten |

Docker Compose:

```yaml
services:
  vscode:
    image: ghcr.io/luckytriple7/vscode:latest
    init: true
    restart: unless-stopped
    ports: ["8000:8000"]
    volumes:
      - vscode-data:/data
      - ./projekte:/workspace
volumes:
  vscode-data:
```

Den Port nie direkt ins Internet geben: das Terminal ist eine Root-Shell. Von außen nur über
einen Reverse-Proxy mit HTTPS und eigener Anmeldung.

## Wichtig: HTTPS

Erweiterungen mit eigener Oberfläche (Claude Code, Markdown-Vorschau, Copilot Chat) nutzen
Webviews. Browser erlauben die nur in einem sicheren Kontext, also über **HTTPS** oder
`localhost`. Über `http://192.168.x.x:8123` bleiben solche Fenster leer. Darum HA über HTTPS
aufrufen (Reverse-Proxy oder Nabu Casa); eigenständig ebenso über einen Proxy mit HTTPS.

## Claude Code

1. Links unter „Erweiterungen“ nach **Claude Code** suchen und installieren.
2. Das Claude-Symbol öffnen und anmelden.

Im Terminal steht zusätzlich `claude` bereit.

### Claude und Home Assistant (nur als Add-on)

Beim Start richtet das Add-on Claude so ein wie das Claude-Code-Add-on:

- **MCP-Server** in `~/.claude.json`: `homeassistant` ([hass-mcp](https://github.com/voska/hass-mcp),
  Entitäten abfragen, Dienste aufrufen, Automationen und Verlauf ansehen), dazu wahlweise
  `playwright` und `context7`. Die Anmeldung an HA läuft über den Supervisor-Token, ein eigener
  Token ist nicht nötig. In Claude zeigt `/mcp` die verbundenen Server.
- **Vorab freigegeben** (keine Rückfrage): die lesenden `homeassistant`-Werkzeuge und das Lesen von
  `/homeassistant`, `/share` und `/media`.
- **Regeln für Claude** in `~/.claude/ha-addon.md`, eingebunden über eine Zeile in
  `~/.claude/CLAUDE.md`: HA-Interna nie anfassen, `secrets.yaml` nie ausgeben, vor jeder Änderung
  fragen, nach YAML-Änderungen `ha core check`. Dazu ein Überblick über deine Installation
  (`hab overview`). Die Datei wird bei jedem Start neu geschrieben; eigene Anweisungen gehören in
  `~/.claude/CLAUDE.md`.
- **Werkzeuge im Terminal:** `ha` (z. B. `ha core check`, `ha core logs`) und
  [`hab`](https://github.com/balloob/home-assistant-build-cli) für Dashboards, Bereiche, Helfer und Backups.

Eigene MCP-Server richtest du wie gewohnt im Terminal ein, etwa
`claude mcp add-json <name> '<json>' -s user`. Sie bleiben erhalten; das Add-on ändert nur die
Einträge `homeassistant`, `playwright` und `context7` sowie seine eigenen Freigaben und Sperren.

Im eigenständigen Docker-Container fehlt all das.

## Hinweise

- Der Browser lädt beim ersten Öffnen einige Dateien von Microsoft-Servern (`vscode-cdn.net`).
  Ohne Internet im Browser bleibt die Seite leer.
- VS Code und der Server-Teil kommen direkt von Microsoft, sie stecken nicht im Image. Es gelten
  die [Lizenzbedingungen von Microsoft](https://code.visualstudio.com/license).
