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

# Schalter für Vorinstallationen: im Add-on aus den Optionen, eigenständig per Umgebungsvariable (Standard an)
if [ -n "${SUPERVISOR_TOKEN:-}" ]; then
    INSTALL_CLAUDE_EXTENSION=$(jq '.install_claude_extension != false' "$DATA/options.json")
    INSTALL_OPENCODE=$(jq '.install_opencode != false' "$DATA/options.json")
fi
INSTALL_CLAUDE_EXTENSION=${INSTALL_CLAUDE_EXTENSION:-true}
INSTALL_OPENCODE=${INSTALL_OPENCODE:-true}

# OpenCode 2 CLI (npm @opencode/cli): bei jedem Start mit der aktuellen Version auf npm abgleichen,
# statt sich auf den eigenen Updater zu verlassen. npm 11 führt Installationsskripte nur mit Freigabe
# aus, OpenCode holt darin sein Programm für die Plattform. Ohne Netz bleibt die vorhandene Version.
if [ "$INSTALL_OPENCODE" = true ]; then
    (
        CUR=$(opencode --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1 || true)
        LATEST=$(npm view @opencode/cli version 2>/dev/null || true)
        if [ -n "$LATEST" ] && [ "$CUR" != "$LATEST" ]; then
            if npm install -g "@opencode/cli@$LATEST" --allow-scripts=@opencode/cli --no-fund --no-audit >/dev/null 2>&1; then
                echo "[vscode] OpenCode CLI ${CUR:+$CUR → }$LATEST installiert"
            else
                echo "[vscode] OpenCode CLI $LATEST konnte nicht installiert werden" >&2
            fi
        fi
    ) &
fi

# Erweiterungen vorinstallieren, wenn sie fehlen. serve-web legt sie unter <server-data-dir>/extensions ab;
# installiert wird mit dem VS-Code-Server, den serve-web schon geladen hat, beim allerersten Start mit
# einem eigens geladenen Server derselben Version. Danach aktualisiert VS Code sie selbst.
install_extensions() {
    local ext_dir="$DATA/server/extensions" srv commit tmp e missing=()
    for e in "$@"; do compgen -G "$ext_dir/$e-*" >/dev/null || missing+=("$e"); done
    [ ${#missing[@]} -gt 0 ] || return 0
    srv=$(find "$DATA/cli" -path '*/bin/code-server' -type f -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -1 | cut -d' ' -f2- || true)
    tmp=""
    if [ -z "$srv" ]; then
        commit=$("$CODE" --version | sed -n 's/.*commit \([0-9a-f]*\).*/\1/p' || true)
        tmp=$(mktemp -d)
        if ! curl -fsSL --retry 3 "https://update.code.visualstudio.com/commit:$commit/server-linux-$ARCH-web/stable" \
                | tar -xz -C "$tmp" --strip-components=1; then
            echo "[vscode] VS-Code-Server nicht ladbar, Erweiterungen ${missing[*]} nicht installiert" >&2
            rm -rf "$tmp"; return 0
        fi
        srv="$tmp/bin/code-server"
    fi
    for e in "${missing[@]}"; do
        if "$srv" --install-extension "$e" --server-data-dir "$DATA/server" --extensions-dir "$ext_dir" >/dev/null 2>&1; then
            echo "[vscode] Erweiterung $e installiert"
        else
            echo "[vscode] Erweiterung $e konnte nicht installiert werden" >&2
        fi
    done
    [ -z "$tmp" ] || rm -rf "$tmp"
}
EXTENSIONS=()
[ "$INSTALL_CLAUDE_EXTENSION" = true ] && EXTENSIONS+=(anthropic.claude-code)
[ "$INSTALL_OPENCODE" = true ] && EXTENSIONS+=(sst-dev.opencode)
[ ${#EXTENSIONS[@]} -eq 0 ] || install_extensions "${EXTENSIONS[@]}" &

ARGS=(--accept-server-license-terms --disable-telemetry
      --cli-data-dir "$DATA/cli" --server-data-dir "$DATA/server")

if [ -n "${SUPERVISOR_TOKEN:-}" ]; then
    FOLDER=$(jq -r '.default_folder // "/homeassistant"' "$DATA/options.json")
    # Oberflächensprache: serve-web nimmt das Cookie vscode.nls.locale, sonst den ersten Eintrag von
    # Accept-Language. Bei einer festen Sprache setzt nginx diesen Header. Nur Werte aus der Liste,
    # der Wert landet in der nginx-Config.
    UI_LANGUAGE=$(jq -r '.ui_language // "auto"' "$DATA/options.json")
    case "$UI_LANGUAGE" in
        de|en) LANG_HEADER="proxy_set_header Accept-Language $UI_LANGUAGE;" ;;
        auto) LANG_HEADER="" ;;
        *) echo "[vscode] ui_language '$UI_LANGUAGE' unbekannt, nutze auto" >&2; LANG_HEADER="" ;;
    esac
    ENTRY=$(curl -fsS -H "Authorization: Bearer $SUPERVISOR_TOKEN" http://supervisor/addons/self/info | jq -r '.data.ingress_entry')
    case "$ENTRY" in /api/hassio_ingress/*) ;; *) echo "[vscode] Ingress-Pfad nicht ermittelbar: $ENTRY" >&2; exit 1 ;; esac

    # HA-Ingress schneidet sein Präfix ab, serve-web erwartet es aber im Pfad → nginx setzt es wieder davor.
    # Nur der Ingress-Proxy des Supervisors darf rein; ohne Token ist der Port sonst eine offene Root-Shell.
    # Sprachdateien: Bei einer anderen Sprache als Englisch lädt die Seite nls.messages.js als Modul von
    # www.vscode-unpkg.net. Das CDN gibt CORS nur für localhost und vscode.dev frei, unter der HA-Adresse
    # verwirft der Browser die Datei und zeigt Englisch. nginx ersetzt die CDN-Adresse in der Seite durch
    # einen eigenen Pfad und holt die Datei selbst. Variable + resolver, damit nginx auch ohne Netz startet.
    RESOLVER=$(awk '/^nameserver/ { print ($2 ~ /:/ ? "[" $2 "]" : $2) }' /etc/resolv.conf | tr '\n' ' ')
    RESOLVER_LINE=${RESOLVER:+resolver ${RESOLVER}valid=300s;}
    cat > /etc/nginx/conf.d/ingress.conf <<EOF
map \$http_upgrade \$connection_upgrade { default upgrade; '' close; }
server {
    listen 17800;
    allow 172.30.32.2;
    deny all;
    client_max_body_size 0;
    ${RESOLVER_LINE}
    location /_nls/ {
        set \$nls_host www.vscode-unpkg.net;
        rewrite ^/_nls/(.*)\$ /nls/\$1 break;
        proxy_pass https://\$nls_host;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_verify_depth 3;
        proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
        proxy_set_header Host \$nls_host;
    }
    location / {
        proxy_pass http://127.0.0.1:17801${ENTRY}\$request_uri;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$connection_upgrade;
        proxy_set_header Host \$host;
        ${LANG_HEADER}
        proxy_set_header Accept-Encoding "";
        sub_filter 'https://www.vscode-unpkg.net/nls/' '${ENTRY}/_nls/';
        sub_filter_once off;
        proxy_buffering off;
        proxy_read_timeout 1d;
        proxy_send_timeout 1d;
    }
}
EOF
    nginx

    # Claude-Code-Ausstattung für Home Assistant (MCP, Regeln, Schreibschutz)
    . /usr/local/lib/ha-claude.sh
    ARGS+=(--host 127.0.0.1 --port 17801 --server-base-path "$ENTRY" --without-connection-token)
else
    FOLDER="${DEFAULT_FOLDER:-/workspace}"
    ARGS+=(--host 0.0.0.0 --port "${PORT:-8000}")
    # Ohne CONNECTION_TOKEN erzeugt VS Code selbst einen und schreibt den Link mit ?tkn= ins Log
    [ -n "${CONNECTION_TOKEN:-}" ] && ARGS+=(--connection-token "$CONNECTION_TOKEN")
fi

mkdir -p "$FOLDER"
echo "[vscode] Starte serve-web, Ordner $FOLDER"
# Nicht per exec: beim Stoppen beendet sich serve-web nicht mit Code 0, HA zeigt dann "Fehler".
# Das Skript fängt das Stopp-Signal ab, beendet serve-web und meldet einen sauberen Ausstieg.
"$CODE" serve-web "${ARGS[@]}" --default-folder "$FOLDER" &
SERVE_PID=$!
stop() {
    echo "[vscode] Stoppe ..."
    kill -INT "$SERVE_PID" 2>/dev/null || true
    for _ in $(seq 50); do kill -0 "$SERVE_PID" 2>/dev/null || break; sleep 0.1; done
    kill -KILL "$SERVE_PID" 2>/dev/null || true
    [ -n "${SUPERVISOR_TOKEN:-}" ] && nginx -s quit 2>/dev/null || true
    exit 0
}
trap stop TERM INT
# Beendet sich serve-web von selbst, gilt sein Exit-Code (ein Absturz bleibt ein Fehler)
wait "$SERVE_PID"
