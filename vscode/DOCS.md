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
| Home Assistant | MCP-Server `hass-mcp` für Claude (nur als Add-on aktiv) |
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

Option **Startordner** (`default_folder`): Ordner, der beim Öffnen geladen wird.

Option **Home Assistant MCP aktivieren** (`enable_mcp`, Standard an): MCP-Server `homeassistant` für Claude Code, siehe unten.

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

Als Add-on trägt VS Code beim Start den MCP-Server **`homeassistant`** ([hass-mcp](https://github.com/voska/hass-mcp))
für Claude ein, wie im Claude-Code-Add-on (abschaltbar über `enable_mcp`). Claude kann damit Entitäten abfragen, Dienste aufrufen und
Automationen ansehen. Ein Token ist nicht nötig, die Anmeldung läuft über den Supervisor. In Claude zeigt
`/mcp` den Server als verbunden. Im eigenständigen Container fehlt er.

## Hinweise

- Der Browser lädt beim ersten Öffnen einige Dateien von Microsoft-Servern (`vscode-cdn.net`).
  Ohne Internet im Browser bleibt die Seite leer.
- VS Code und der Server-Teil kommen direkt von Microsoft, sie stecken nicht im Image. Es gelten
  die [Lizenzbedingungen von Microsoft](https://code.visualstudio.com/license).
