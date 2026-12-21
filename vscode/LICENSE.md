# Lizenzen — VS-Code-Add-on

## Eigene Dateien

`config.yaml`, `Dockerfile`, `run.sh`, `translations/`, Symbole und die Markdown-Dateien in diesem
Verzeichnis stehen unter der **MIT-Lizenz** (siehe [LICENSE](../LICENSE) im Wurzelverzeichnis).

## Visual Studio Code — nicht im Image

Die VS Code CLI und der VS Code Server stecken **nicht** im Image. `run.sh` lädt die CLI bei jedem
Start von `update.code.visualstudio.com`, die CLI lädt den Server selbst nach. Beides kommt also
direkt von Microsoft, dieses Repository gibt nichts davon weiter. Es gelten die
[Lizenzbedingungen von Microsoft](https://code.visualstudio.com/license); `run.sh` bestätigt die
Server-Lizenz mit `--accept-server-license-terms`.

## Claude Code CLI — nicht im Image

`@anthropic-ai/claude-code` wird beim ersten Start aus der npm-Registry nach `/data/home/.npm-global`
installiert. Nutzung unter Anthropics
[Commercial Terms of Service](https://www.anthropic.com/legal/commercial-terms), ein eigenes Konto ist nötig.

## Basis-Image und Pakete

- [`node:24-trixie-slim`](https://hub.docker.com/_/node): Node.js (MIT) auf Debian 13
- Debian-Pakete (git, gh, python3, nginx, build-essential u. a.) unter ihren jeweiligen freien Lizenzen,
  einsehbar im Container unter `/usr/share/doc/<paket>/copyright`
