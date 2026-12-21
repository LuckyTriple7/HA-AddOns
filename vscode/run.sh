#!/bin/bash
# Startet das offizielle VS Code im Browser (code serve-web).
# Läuft als HA-Add-on (SUPERVISOR_TOKEN gesetzt → Ingress über nginx) oder als
# eigenständiger Docker-Container (Port 8000, Zugangs-Token von VS Code selbst).
set -euo pipefail

DATA=/data
CODE="$DATA/bin/code"
export NPM_CONFIG_PREFIX="$HOME/.npm-global"
export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"
mkdir -p "$HOME" "$DATA/bin" "$DATA/cli" "$DATA/server" "$NPM_CONFIG_PREFIX"

# PATH auch für Terminals in VS Code und Login-Shells
grep -q npm-global "$HOME/.bashrc" 2>/dev/null || \
    echo 'export NPM_CONFIG_PREFIX="$HOME/.npm-global"; export PATH="$NPM_CONFIG_PREFIX/bin:$PATH"' >> "$HOME/.bashrc"
# Repos aus /share oder per SMB gehören oft anderen UIDs; ohne das meldet git "dubious ownership"
git config --global --get-all safe.directory | grep -qx '\*' || git config --global --add safe.directory '*'

case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64) ARCH=arm64 ;;
    *) echo "[vscode] Architektur $(uname -m) wird nicht unterstützt" >&2; exit 1 ;;
esac

# VS Code CLI bei jedem Start frisch von Microsoft holen; ohne Netz die vorhandene nehmen
echo "[vscode] Lade VS Code CLI (linux-$ARCH) ..."
TMP=$(mktemp -d)
if curl -fsSL --retry 3 "https://update.code.visualstudio.com/latest/cli-linux-$ARCH/stable" | tar -xz -C "$TMP" code; then
    mv -f "$TMP/code" "$CODE"
elif [ -x "$CODE" ]; then
    echo "[vscode] Download fehlgeschlagen, nutze vorhandene Version" >&2
else
    echo "[vscode] Download fehlgeschlagen und keine VS Code CLI vorhanden" >&2; exit 1
fi
rm -rf "$TMP"
echo "[vscode] $("$CODE" --version | head -1)"

# Claude Code CLI fürs Terminal (die Erweiterung bringt ihre eigene mit); einmalig, danach aktualisiert sie sich selbst
if ! command -v claude >/dev/null; then
    (npm install -g @anthropic-ai/claude-code@stable --no-fund --no-audit >/dev/null 2>&1 \
        && echo "[vscode] Claude Code CLI installiert" \
        || echo "[vscode] Claude Code CLI konnte nicht installiert werden" >&2) &
fi

ARGS=(--accept-server-license-terms --disable-telemetry
      --cli-data-dir "$DATA/cli" --server-data-dir "$DATA/server")

if [ -n "${SUPERVISOR_TOKEN:-}" ]; then
    FOLDER=$(jq -r '.default_folder // "/homeassistant"' "$DATA/options.json")
    ENTRY=$(curl -fsS -H "Authorization: Bearer $SUPERVISOR_TOKEN" http://supervisor/addons/self/info | jq -r '.data.ingress_entry')
    case "$ENTRY" in /api/hassio_ingress/*) ;; *) echo "[vscode] Ingress-Pfad nicht ermittelbar: $ENTRY" >&2; exit 1 ;; esac

    # HA-Ingress schneidet sein Präfix ab, serve-web erwartet es aber im Pfad → nginx setzt es wieder davor.
    # Nur der Ingress-Proxy des Supervisors darf rein; ohne Token ist der Port sonst eine offene Root-Shell.
    cat > /etc/nginx/conf.d/ingress.conf <<EOF
map \$http_upgrade \$connection_upgrade { default upgrade; '' close; }
server {
    listen 17800;
    allow 172.30.32.2;
    deny all;
    client_max_body_size 0;
    location / {
        proxy_pass http://127.0.0.1:17801${ENTRY}\$request_uri;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$connection_upgrade;
        proxy_set_header Host \$host;
        proxy_buffering off;
        proxy_read_timeout 1d;
        proxy_send_timeout 1d;
    }
}
EOF
    nginx

    # Home-Assistant-MCP für Claude Code: hass-mcp liest HA_URL/HA_TOKEN aus der Umgebung, die VS Code weitergibt
    export HA_URL=http://supervisor/core HA_TOKEN="$SUPERVISOR_TOKEN"
    CJ="$HOME/.claude.json"; [ -s "$CJ" ] || echo '{}' > "$CJ"
    if [ "$(jq -r '.enable_mcp != false' "$DATA/options.json")" = true ]; then
        MCP_FILTER='.mcpServers.homeassistant = {"type":"stdio","command":"hass-mcp","args":[],"env":{}}'; MCP_STATE=eingetragen
    else
        MCP_FILTER='del(.mcpServers.homeassistant)'; MCP_STATE=entfernt
    fi
    TMPJ=$(mktemp "$CJ.XXXXXX")
    if jq "$MCP_FILTER" "$CJ" > "$TMPJ"; then
        mv -f "$TMPJ" "$CJ"; echo "[vscode] MCP homeassistant für Claude Code $MCP_STATE"
    else
        rm -f "$TMPJ"; echo "[vscode] $CJ ist kein gültiges JSON, MCP homeassistant nicht eingetragen" >&2
    fi
    ARGS+=(--host 127.0.0.1 --port 17801 --server-base-path "$ENTRY" --without-connection-token)
else
    FOLDER="${DEFAULT_FOLDER:-/workspace}"
    ARGS+=(--host 0.0.0.0 --port "${PORT:-8000}")
    # Ohne CONNECTION_TOKEN erzeugt VS Code selbst einen und schreibt den Link mit ?tkn= ins Log
    [ -n "${CONNECTION_TOKEN:-}" ] && ARGS+=(--connection-token "$CONNECTION_TOKEN")
fi

mkdir -p "$FOLDER"
echo "[vscode] Starte serve-web, Ordner $FOLDER"
exec "$CODE" serve-web "${ARGS[@]}" --default-folder "$FOLDER"
