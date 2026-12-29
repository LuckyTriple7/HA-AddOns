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
| KI | Erweiterungen Claude Code und opencode, Kommandozeilen `claude` und `opencode` (beim ersten Start installiert, abschaltbar) |
| Sonstiges | jq, ripgrep, fd, sqlite3, tmux, nano, vim |

Unter `/data` liegen Erweiterungen, Anmeldungen (Claude, `gh`), Claude-Memories, `~/.gitconfig`,
SSH-Schlüssel und global installierte npm-Pakete. Das übersteht Updates und Neustarts und gilt in
jedem Browser. Das Home-Verzeichnis ist `/data/home`.

**Im Browser** speichert VS Code dagegen die Benutzereinstellungen (Theme, Schriftgröße usw.),
Tastenkürzel und die Anordnung der Oberfläche. In einem anderen Browser oder nach dem Löschen der
Browserdaten fehlen sie, siehe [Einstellungen in jedem Browser](#einstellungen-in-jedem-browser).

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
| `ui_language` | `auto` | Sprache der Menüs: `auto` (Sprache des Browsers), `de` oder `en`, siehe unten |
| `install_claude_extension` | an | Erweiterung Claude Code beim Start installieren, falls sie fehlt |
| `install_opencode` | an | OpenCode 2 (Kommandozeile und Erweiterung) installieren, falls es fehlt |
| `enable_mcp` | an | MCP-Server `homeassistant` für Claude und OpenCode, siehe unten |
| `protect_internal_config` | an | Claude darf `.storage/`, `.cloud/`, `deps/`, `tts/` und die Recorder-Datenbank nur lesen |
| `enable_playwright_mcp` | aus | Browser-Steuerung über das Add-on Playwright Browser (muss laufen, wenn Claude den Browser nutzt) |
| `playwright_cdp_host` | leer | Hostname des Playwright-Browser-Add-ons (auch `http://host:9222`), leer = automatisch |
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
| `INSTALL_CLAUDE_EXTENSION` | `true` | `false` = Erweiterung Claude Code nicht installieren |
| `INSTALL_OPENCODE` | `true` | `false` = OpenCode nicht installieren |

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
In Home Assistant zeigt VS Code über `http://` unten einen Hinweis darauf an.

## Claude Code

Die Erweiterung **Claude Code** installiert das Add-on beim Start selbst, falls sie fehlt
(`install_claude_extension`). Beim allerersten Start dauert das ein bis zwei Minuten, danach
VS Code im Browser neu laden. Dann das Claude-Symbol öffnen und anmelden. Im Terminal steht
zusätzlich `claude` bereit.

Wer die Erweiterung nicht will: Schalter ausschalten und sie unter „Erweiterungen“ deinstallieren.
Solange der Schalter an ist, kommt sie beim nächsten Start wieder.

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

## OpenCode

[OpenCode 2](https://opencode.ai) kommt mit `install_opencode` dazu: die Kommandozeile `opencode`
(npm `@opencode/cli`) und die Erweiterung **opencode** (`sst-dev.opencode`). Anbieter und Modell
richtest du in OpenCode selbst ein. Als Add-on trägt VS Code in `~/.config/opencode/opencode.json`
den MCP-Server `homeassistant` und die Regeln aus `~/.claude/ha-addon.md` ein; andere Einträge
bleiben. Einen Schreibschutz wie bei Claude gibt es für OpenCode nicht, es hat nur die Regeln.

## Sprache der Oberfläche

VS Code im Browser wählt die Sprache so: zuerst das Cookie `vscode.nls.locale`, sonst die erste
Sprache des Browsers (Header `Accept-Language`), sonst Englisch.

Die deutschen Texte erzeugt das Add-on selbst: aus der Textliste des VS Code, das `serve-web` geladen
hat, und dem offiziellen Sprachpaket `MS-CEINTL.vscode-language-pack-de` vom Marketplace (höchstens
einmal am Tag neu geladen). Die Dateien liegen unter `/data/nls/`. Die fertige Datei vom CDN
`www.vscode-unpkg.net` passt nicht zu `serve-web`, damit stünden Texte an falschen Stellen.

Nach einem Update von VS Code ist die Oberfläche bis zu zwei Minuten englisch, bis die neue Datei
erzeugt ist, danach die Seite neu laden. Texte, die im Sprachpaket noch fehlen, bleiben englisch.
Mit `ui_language: en` erzeugt das Add-on keine Sprachdatei. Andere Sprachen als Deutsch und Englisch
unterstützt es nicht.

Mit der Option `ui_language: de` (oder `en`) gibt das Add-on die Sprache fest vor, unabhängig vom
Browser. Das gilt nur in Home Assistant. Im eigenständigen Container fehlt die eigene Sprachdatei, dort
zeigt VS Code bei deutscher Browsersprache englische oder vertauschte Texte; dort besser Englisch nutzen.

Ein Cookie hat Vorrang: Wurde in VS Code schon einmal eine Anzeigesprache gewählt, bleibt diese.
Zurücksetzen über den Befehl „Anzeigesprache konfigurieren“ (englisch „Configure Display Language“)
oder durch Löschen des Cookies `vscode.nls.locale` für die HA-Adresse.

## Tastaturlayout

VS Code zeigt das Tastaturlayout unten rechts in der Statusleiste („Layout: US“). In Home Assistant
läuft VS Code in einem eingebetteten Fenster, dort erkennt es das Layout nicht selbst und nimmt US.
Das Layout bestimmt die Tastenkürzel, nicht die getippten Zeichen.

Deutsches Layout einstellen: auf „Layout: US“ klicken und in der Liste „Select Keyboard Layout“ das
deutsche Layout wählen (unter Windows „German“, unter Linux „de“). Die Wahl wird als
`keyboard.layout` in den Einstellungen des Browsers gespeichert und bleibt nach Neuladen und Neustart.

VS Code selbst übergeht die gespeicherte Wahl beim Laden der Seite. Das Add-on korrigiert das, indem
nginx beim Ausliefern eine Zeile in `workbench.js` ergänzt. Ändert ein VS-Code-Update diese Stelle,
greift die Korrektur nicht mehr; dann steht nach dem Neuladen wieder US da.

## Updates

| Was | Wie |
|---|---|
| VS Code | bei jedem Start des Add-ons aktuell von Microsoft, ein Neustart genügt |
| Erweiterungen | aktualisiert VS Code selbst |
| `claude` | aktualisiert sich selbst |
| `opencode` | bei jedem Start mit der aktuellen Version auf npm abgeglichen |
| hass-mcp, Playwright-MCP, `ha`, `hab`, Node-Image | stecken im Image; Renovate schlägt Updates vor, danach gibt es eine neue Add-on-Version |

## Einstellungen in jedem Browser

- **Settings Sync** (empfohlen): Über das Konten- oder Zahnradsymbol unten links „Einstellungen für Sicherung und
  Synchronisierung...“ wählen (englisch „Backup and Sync Settings...“) und mit einem GitHub- oder
  Microsoft-Konto anmelden. Dann kommen Einstellungen, Tastenkürzel und Oberfläche in jedem Browser mit.
- **Remote-Einstellungen**: Befehl „Remoteeinstellungen öffnen“ (englisch „Preferences: Open Remote
  Settings“). Was dort steht, liegt im Add-on unter `/data` und gilt in jedem Browser, auch ohne Konto.

## Hinweise

- Der Browser lädt beim ersten Öffnen einige Dateien von Microsoft-Servern (`vscode-cdn.net`).
  Ohne Internet im Browser bleibt die Seite leer.
- VS Code und der Server-Teil kommen direkt von Microsoft, sie stecken nicht im Image. Es gelten
  die [Lizenzbedingungen von Microsoft](https://code.visualstudio.com/license).
