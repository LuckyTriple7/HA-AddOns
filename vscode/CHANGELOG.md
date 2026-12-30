# Changelog — VS Code

## [0.2.10] - 2026-12-30
- Sicherheit: Neu gebaut mit den aktuellen Debian-Paketen (linux-libc-dev 6.12.123-1)

## [0.2.9] - 2026-12-29
- Neu: Ist Home Assistant über `http://` geöffnet, zeigt VS Code jetzt einen Hinweis, dass die `https://`-Adresse nötig ist. Bisher blieb das Claude-Fenster ohne Meldung leer, weil der Browser solche Fenster über `http://` sperrt

## [0.2.8.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [0.2.8] - 2026-12-21
- Fix: Die Tastaturlayout-Korrektur aus 0.2.7 kam nicht an, weil der Browser `workbench.js` ein Jahr zwischenspeichert. Die Seite lädt die Datei jetzt unter einer neuen Adresse (`?kb=1`)

## [0.2.7] - 2026-12-21
- Fix: Das Tastaturlayout sprang nach jedem Neuladen auf US zurück, auch wenn ein anderes gewählt war. VS Code setzt die gespeicherte Einstellung `keyboard.layout` zu früh, bevor die Layout-Liste geladen ist, und erkennt das Layout im Home-Assistant-Fenster nicht selbst. nginx ergänzt beim Ausliefern von `workbench.js` eine Zeile, die das gespeicherte Layout nach dem Laden der Liste setzt

## [0.2.6] - 2026-12-21
- Fix: Mit deutscher Oberfläche standen Texte an falschen Stellen (z. B. „A layout name can't contain icon syntax such as German.“ statt der Tastaturlayout-Anzeige). Die Sprachdatei vom CDN gehört zu einem anderen Build als der Web-Client von serve-web. Das Add-on erzeugt sie jetzt selbst aus der Textliste des geladenen VS Code und dem offiziellen Sprachpaket `MS-CEINTL.vscode-language-pack-de` und liefert sie über nginx aus. Fehlt sie (z. B. kurz nach einem VS-Code-Update), bleibt die Oberfläche englisch statt vertauscht; das Add-on prüft alle 2 Minuten nach

## [0.2.5] - 2026-12-21
- Fix: `playwright_cdp_host` als URL (`http://host:9222`) ergab eine kaputte Weiterleitung. Schema und Pfad werden jetzt entfernt, ein Port wird übernommen, ungültige Werte fallen auf die automatische Erkennung zurück

## [0.2.4] - 2026-12-21
- Fix: Playwright-MCP meldete `ECONNREFUSED localhost:80`, wenn das Playwright-Browser-Add-on beim Start von VS Code noch nicht lief. Die Weiterleitung startet jetzt immer und findet das Browser-Add-on, sobald es da ist

## [0.2.3] - 2026-12-21
- Fix: Deutsche Oberfläche blieb englisch. Das CDN `www.vscode-unpkg.net` gibt die Sprachdateien per CORS nur für localhost und vscode.dev frei, unter der HA-Adresse verwarf der Browser sie. nginx holt sie jetzt selbst und liefert sie unter der Add-on-Adresse aus

## [0.2.2] - 2026-12-21
- Neue Option `ui_language` (`auto`, `de`, `en`): legt die Sprache der Menüs fest, übersteht Neustarts und Updates. Bei `auto` bleibt alles wie bisher

## [0.2.1] - 2026-12-21
- Fix: Nach dem Stoppen stand das Add-on auf „Fehler“. Das Startskript fängt das Stopp-Signal jetzt ab und beendet VS Code sauber
- OpenCode CLI wird bei jedem Start mit der aktuellen Version auf npm abgeglichen und bei Bedarf aktualisiert
- Renovate pflegt Base-Image, hass-mcp, Playwright-MCP, `ha` und `hab`; Prüfsummen für `ha`/`hab` entfallen (die Projekte veröffentlichen keine)

## [0.2.0] - 2026-12-21
- Erweiterung Claude Code wird beim Start installiert, falls sie fehlt (`install_claude_extension`, Standard an)
- OpenCode 2: Kommandozeile `@opencode/cli` 2.6.6 und Erweiterung `sst-dev.opencode`, dazu HA-MCP und Regeln in `~/.config/opencode/opencode.json` (`install_opencode`, Standard an)
- Eigenständig per Umgebungsvariable `INSTALL_CLAUDE_EXTENSION` / `INSTALL_OPENCODE` abschaltbar (`false`)

## [0.1.0] - 2026-12-21
- Claude-Ausstattung wie im Claude-Code-Add-on: Regeln für Claude (`~/.claude/ha-addon.md`) mit Überblick über die Installation (`hab overview`), lesende HA-Werkzeuge vorab freigegeben
- Schreibschutz für `.storage/`, `.cloud/`, `deps/`, `tts/` und die Recorder-Datenbank, Schalter `protect_internal_config` (Standard an)
- Neue Werkzeuge: `ha`-CLI 6.2.0 und `hab` 1.12.1 (mit Prüfsummen), Playwright-MCP 0.0.88, socat
- Optional: Playwright-MCP (`enable_playwright_mcp`, `playwright_cdp_host`) und Context7-MCP (`enable_context7_mcp`, `context7_api_key`)
- Supervisor-Rolle `manager` für die `ha`-CLI

## [0.0.2] - 2026-12-21
- Claude Code kann Home Assistant steuern: MCP-Server `homeassistant` (hass-mcp 0.7.0) wird beim Start eingetragen, Anmeldung über den Supervisor-Token; Schalter `enable_mcp` in den Optionen (Standard an)

## [0.0.1] - 2026-12-20
- Erste Fassung: offizielles VS Code (`code serve-web`) mit Microsoft-Marktplatz
- Home Assistant: Ingress über nginx, Startordner einstellbar, Zugriff auf /homeassistant, /addon_configs, /share, /media
- Eigenständig: `docker run -p 8000:8000 -v vscode-data:/data`, Zugang per Token von VS Code
- Node.js 24, Python 3, git, gh, build-essential; Claude Code CLI wird beim ersten Start installiert
- Erweiterungen, Einstellungen und Anmeldungen liegen dauerhaft unter /data
