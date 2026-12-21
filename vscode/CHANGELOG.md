# Changelog — VS Code

## [0.0.2] - 2026-12-21
- Claude Code kann Home Assistant steuern: MCP-Server `homeassistant` (hass-mcp 0.7.0) wird beim Start eingetragen, Anmeldung über den Supervisor-Token; Schalter `enable_mcp` in den Optionen (Standard an)

## [0.0.1] - 2026-12-20
- Erste Fassung: offizielles VS Code (`code serve-web`) mit Microsoft-Marktplatz
- Home Assistant: Ingress über nginx, Startordner einstellbar, Zugriff auf /homeassistant, /addon_configs, /share, /media
- Eigenständig: `docker run -p 8000:8000 -v vscode-data:/data`, Zugang per Token von VS Code
- Node.js 24, Python 3, git, gh, build-essential; Claude Code CLI wird beim ersten Start installiert
- Erweiterungen, Einstellungen und Anmeldungen liegen dauerhaft unter /data
