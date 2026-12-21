# Claude-Code-Ausstattung für Home Assistant, nur als Add-on. Wird von run.sh per `.` geladen
# (läuft unter dessen set -euo pipefail, Exporte erreichen so VS Code und die Claude-Erweiterung).
# Übernommen aus dem Claude-Code-Add-on: hass-mcp, Playwright- und Context7-MCP, Regeln für Claude,
# Überblick per hab, Schreibschutz für HAs internen Zustand. Nur die eigenen Einträge werden
# geändert; eigene MCP-Server, Freigaben und Anweisungen des Nutzers bleiben stehen.

OPTS="$DATA/options.json"
CLAUDE_DIR="$HOME/.claude"
CLAUDE_JSON="$HOME/.claude.json"
SETTINGS="$CLAUDE_DIR/settings.json"
mkdir -p "$CLAUDE_DIR"

# hass-mcp und hab lesen diese Variablen; die Claude-Erweiterung erbt sie von VS Code
export HA_URL=http://supervisor/core HA_TOKEN="$SUPERVISOR_TOKEN"

ENABLE_MCP=$(jq '.enable_mcp != false' "$OPTS")
PROTECT=$(jq '.protect_internal_config != false' "$OPTS")
ENABLE_PW=$(jq '.enable_playwright_mcp == true' "$OPTS")
PW_HOST=$(jq -r '.playwright_cdp_host // ""' "$OPTS")
ENABLE_C7=$(jq '.enable_context7_mcp == true' "$OPTS")
C7_KEY=$(jq -r '.context7_api_key // ""' "$OPTS")

# jq-Filter auf eine JSON-Datei anwenden. Ungültiges (von Hand kaputt editiertes) JSON bleibt
# unangetastet, sonst ginge sein Inhalt verloren; der Start läuft trotzdem weiter.
jq_edit() {
    local file=$1 tmp; shift
    [ -s "$file" ] || echo '{}' > "$file"
    tmp=$(mktemp "$file.XXXXXX")
    if jq "$@" "$file" > "$tmp"; then
        mv -f "$tmp" "$file"
    else
        rm -f "$tmp"
        echo "[vscode] $file ist kein gültiges JSON, Claude-Einstellungen nicht geändert" >&2
    fi
}

# --- MCP-Server ---------------------------------------------------------------------------
if [ "$ENABLE_PW" = true ]; then
    # Option darf auch als URL kommen (http://host:9222/): Schema und Pfad weg, Port übernehmen.
    # Nur ein gültiger Hostname geht an socat, sonst könnte der Wert socat-Optionen einschleusen.
    PW_PORT=9222
    PW_HOST=${PW_HOST#*://}
    PW_HOST=${PW_HOST%%/*}
    case "$PW_HOST" in *:*) PW_PORT=${PW_HOST##*:}; PW_HOST=${PW_HOST%:*} ;; esac
    if [ -n "$PW_HOST" ] && ! [[ "$PW_HOST" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ && "$PW_PORT" =~ ^[0-9]{1,5}$ ]]; then
        echo "[vscode] playwright_cdp_host ungültig, nutze automatische Erkennung" >&2
        PW_HOST="" PW_PORT=9222
    fi
    if [ -z "$PW_HOST" ]; then
        PW_HOST=$(curl -fsS -H "Authorization: Bearer $SUPERVISOR_TOKEN" http://supervisor/addons 2>/dev/null \
            | jq -r '[.data.addons[] | select(.slug | endswith("playwright-browser")) | .hostname][0] // empty' || true)
        PW_HOST=${PW_HOST:-playwright-browser}
    fi
    # Wie im Claude-Code-Add-on: Playwright-MCP spricht CDP auf localhost:80, socat reicht an Port 9222 des
    # Browser-Add-ons (Standard 9222) weiter. Immer starten: socat löst den Host erst bei jeder Verbindung auf, so klappt es
    # auch, wenn das Browser-Add-on (boot: manual) erst nach VS Code startet.
    socat TCP-LISTEN:80,fork,reuseaddr TCP:"$PW_HOST":"$PW_PORT" 2>/dev/null &
    echo "[vscode] Playwright-MCP: localhost:80 → $PW_HOST:$PW_PORT"
    getent hosts "$PW_HOST" >/dev/null 2>&1 \
        || echo "[vscode] Playwright-MCP: $PW_HOST noch nicht erreichbar, Browser-Add-on starten" >&2
fi

C7_SERVER=null
if [ "$ENABLE_C7" = true ]; then
    if [ -n "$C7_KEY" ]; then
        export CONTEXT7_API_KEY="$C7_KEY"
        # Platzhalter bleibt wörtlich stehen, Claude setzt den Key aus der Umgebung ein → nicht in .claude.json
        C7_SERVER='{"type":"http","url":"https://mcp.context7.com/mcp","headers":{"CONTEXT7_API_KEY":"${CONTEXT7_API_KEY}"}}'
    else
        C7_SERVER='{"type":"http","url":"https://mcp.context7.com/mcp"}'
    fi
fi

jq_edit "$CLAUDE_JSON" --argjson ha "$ENABLE_MCP" --argjson pw "$ENABLE_PW" --argjson c7 "$C7_SERVER" '
    .mcpServers = ((.mcpServers // {}) | del(.homeassistant, .playwright, .context7)
        + (if $ha then {homeassistant: {type: "stdio", command: "hass-mcp", args: [], env: {}}} else {} end)
        + (if $pw then {playwright: {type: "stdio", command: "playwright-mcp",
                                     args: ["--cdp-endpoint", "http://localhost:80"], env: {}}} else {} end)
        + (if $c7 != null then {context7: $c7} else {} end))'
echo "[vscode] Claude-MCP: homeassistant=$ENABLE_MCP playwright=$ENABLE_PW context7=$ENABLE_C7"

# --- Freigaben und Schreibschutz ----------------------------------------------------------
# //pfad = absoluter Pfad in Claude-Code-Regeln (ein einzelnes / wäre relativ zum Projekt).
# Edit(...) deckt alle Schreibwerkzeuge ab, auch Write.
HA_ALLOW='[
  "mcp__homeassistant__get_version",
  "mcp__homeassistant__get_entity",
  "mcp__homeassistant__list_entities",
  "mcp__homeassistant__search_entities_tool",
  "mcp__homeassistant__domain_summary_tool",
  "mcp__homeassistant__list_automations",
  "mcp__homeassistant__get_history",
  "mcp__homeassistant__get_error_log",
  "Read(//homeassistant/**)",
  "Read(//share/**)",
  "Read(//media/**)"
]'
C7_ALLOW='["mcp__context7__resolve-library-id", "mcp__context7__query-docs"]'
PROTECT_DENY='[
  "Edit(//homeassistant/.storage/**)",
  "Edit(//homeassistant/.cloud/**)",
  "Edit(//homeassistant/deps/**)",
  "Edit(//homeassistant/tts/**)",
  "Edit(//homeassistant/home-assistant_v2.db)"
]'
jq_edit "$SETTINGS" --argjson ha_allow "$HA_ALLOW" --argjson c7_allow "$C7_ALLOW" --argjson deny "$PROTECT_DENY" \
        --argjson ha "$ENABLE_MCP" --argjson c7 "$ENABLE_C7" --argjson protect "$PROTECT" '
    .permissions.allow = (((.permissions.allow // []) - $ha_allow - $c7_allow)
        + (if $ha then $ha_allow else [] end) + (if $c7 then $c7_allow else [] end))
    | .permissions.deny = (((.permissions.deny // []) - $deny) + (if $protect then $deny else [] end))
    | .permissions |= with_entries(select(.value != []))
    | if .permissions == {} then del(.permissions) else . end'
if [ "$PROTECT" = true ]; then
    echo "[vscode] Schreibschutz aktiv: .storage/, .cloud/, deps/, tts/ und Recorder-Datenbank für Claude nur lesbar"
else
    echo "[vscode] Schreibschutz aus: Claude darf auch in .storage/ schreiben" >&2
fi

# --- Anweisungen für Claude ---------------------------------------------------------------
# Eigene Datei, bei jedem Start neu; die CLAUDE.md des Nutzers bekommt nur einmal die Import-Zeile.
RULES="$CLAUDE_DIR/ha-addon.md"
cat > "$RULES" <<'RULESMD'
# VS Code Add-on for Home Assistant

This file is rewritten by the add-on on every start. Put your own instructions in
`~/.claude/CLAUDE.md` instead.

## Safety Rules: these override everything else in this file

You are working inside a **live** Home Assistant installation. A wrong write here
does not fail a test, it stops the user's house from booting.

### Never write to Home Assistant's internal state

These are managed exclusively by HA Core. They have no stable schema, HA rewrites
them whenever it likes, and hand-editing them corrupts the installation: a broken
`.storage/` registry means Home Assistant does not start at all.

| Path | Contains | Use instead |
|------|----------|-------------|
| `/homeassistant/.storage/` | Entity, device, area and auth registries, UI-managed automations, helpers, dashboards | `homeassistant` MCP server, or `hab` for areas/floors/labels/helpers/dashboards |
| `/homeassistant/.cloud/` | Nabu Casa Cloud state | nothing, managed by HA Cloud |
| `/homeassistant/deps/` | Python dependency cache | nothing, managed by HA Core |
| `/homeassistant/tts/` | TTS cache | nothing, managed by the TTS integration |
| `/homeassistant/home-assistant_v2.db` | History/recorder SQLite database | `homeassistant` MCP server for history and logbook |

Reading `home-assistant.log` is fine. Writing to it is not.

**Anything configured through the HA user interface lives in `.storage/`.** If a
request touches a UI-created automation, script, scene, helper, dashboard, area or
label, the answer is never "edit the JSON": it is the MCP server or `hab`. If
neither offers it, say so and let the user do it in the UI. Do not improvise.

### Never expose secrets

Never display, echo, copy or paste the contents of `secrets.yaml` or any token,
password or API key. Reference secrets as `!secret <name>` in YAML.

### Ask before you change anything

- Show the exact change and wait for explicit approval before writing any file.
- Do only what was asked. No unrequested cleanup, refactoring or "improvements".
- One change at a time; let the user verify before the next.
- Validate after YAML changes: `ha core check`
- Say clearly whether a change needs a reload or a full restart.
- Suggest a backup before anything large.

## Path Mapping

In this add-on container, paths are mapped differently than in HA Core:
- `/homeassistant` = HA config directory (equivalent to `/config` in HA Core)
- `/config` does NOT exist: always use `/homeassistant`

When users mention `/config/...`, translate to `/homeassistant/...`

| Path | Description | Access |
|------|-------------|--------|
| `/homeassistant` | HA configuration | read-write |
| `/addon_configs` | Configuration of all add-ons | read-write |
| `/share` | Shared folder | read-write |
| `/media` | Media files | read-write |
| `/ssl` | SSL certificates | read-only |
| `/backup` | Backups | read-only |

## Home Assistant Integration

Use the `homeassistant` MCP server (if enabled) to query entities and call services.

For dashboard CRUD, area/floor/label management, helper creation, backup/restore and other
admin operations, prefer the `hab` CLI (Home Assistant Builder) over raw REST/WebSocket calls.
It authenticates automatically via the Supervisor token inside this add-on.

```bash
hab guide                     # discover available commands
hab schema <command> --json   # inspect a command's contract before using it
hab <command> --plan --json   # preview a mutation before applying it
```

The `ha` CLI talks to the Supervisor: `ha core check`, `ha core logs`, `ha core restart`.

## Reading Home Assistant Logs

```bash
ha core logs 2>&1 | tail -100
ha core logs 2>&1 | grep -iE "(error|exception)"
tail -100 /homeassistant/home-assistant.log
```

To enable debug logging for an integration, add to `configuration.yaml`:
```yaml
logger:
  default: info
  logs:
    custom_components.YOUR_INTEGRATION: debug
```

`_LOGGER.debug()` calls are invisible unless the logger level is set to debug.
RULESMD

# Überblick über die Installation, damit Claude nicht jedes Mal neu suchen muss. HA Core kann beim
# Booten noch starten, daher kurz warten und sonst einen Hinweis schreiben.
HOME_CONTEXT=$(timeout 10 hab overview --text 2>/dev/null || true)
[ -n "$HOME_CONTEXT" ] || HOME_CONTEXT="(unavailable: Home Assistant Core may still be starting. Run 'hab overview' once it is up.)"
cat >> "$RULES" <<EOF

## Home Context

Snapshot of this Home Assistant installation, captured when the add-on last started.
Counts may be stale; rerun \`hab overview\` for current data.

\`\`\`
$HOME_CONTEXT
\`\`\`
EOF

IMPORT_LINE='@~/.claude/ha-addon.md'
touch "$CLAUDE_DIR/CLAUDE.md"
grep -qxF "$IMPORT_LINE" "$CLAUDE_DIR/CLAUDE.md" || printf '\n%s\n' "$IMPORT_LINE" >> "$CLAUDE_DIR/CLAUDE.md"
echo "[vscode] Claude-Anweisungen für HA: $RULES"

# --- OpenCode 2 ---------------------------------------------------------------------------
# Derselbe HA-MCP und dieselben Regeln. OpenCode 2 erwartet MCP-Server unter mcp.servers
# (die alte Form mcp.<name> ist veraltet). Ein Schreibschutz wie bei Claude fehlt hier.
OC_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
OC_JSON="$OC_DIR/opencode.json"
if [ "${INSTALL_OPENCODE:-true}" = true ] || [ -f "$OC_JSON" ]; then
    mkdir -p "$OC_DIR"
    [ -s "$OC_JSON" ] || echo '{"$schema": "https://opencode.ai/config.json"}' > "$OC_JSON"
    jq_edit "$OC_JSON" --argjson ha "$ENABLE_MCP" --arg rules "$RULES" '
        .mcp.servers = ((.mcp.servers // {}) | del(.homeassistant)
            + (if $ha then {homeassistant: {type: "local", command: ["hass-mcp"]}} else {} end))
        | .instructions = (((.instructions // []) - [$rules]) + [$rules])'
    echo "[vscode] OpenCode: MCP homeassistant=$ENABLE_MCP, Regeln aus $RULES"
fi
