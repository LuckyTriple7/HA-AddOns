FROM python:3.15-alpine3.24@sha256:8dd93c7c85ffa0a934cdbc771f47a0ed90866abb0a0a06ecc3a158764db1d9f1

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan); gepinnte Pakete bleiben gepinnt
RUN apk upgrade --no-cache

# Labels
LABEL maintainer="LuckyTriple7"
LABEL org.opencontainers.image.title="Claude Code for Home Assistant"
LABEL org.opencontainers.image.description="Claude Code CLI with web terminal and HA integration"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="MIT AND LicenseRef-Proprietary-Anthropic AND GPL-3.0-or-later"

# Environment setup
ENV \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    TERM=xterm-256color \
    DISABLE_AUTOUPDATER=1

# Install system dependencies (ttyd installed separately as static binary)
RUN apk add --no-cache \
    bash=5.3.9-r1 \
    curl=8.23.0-r0 \
    git=2.54.1-r0 \
    github-cli=2.97.0-r2 \
    jq=1.8.2-r0 \
    nodejs=24.24.0-r0 \
    npm=11.12.1-r0 \
    openssh-client-default=10.3_p1-r2 \
    libstdc++ \
    ncurses=6.6_p20260516-r0 \
    vim=9.2.1547-r0 \
    nano=9.4-r0 \
    tmux=3.7c-r0 \
    coreutils=9.11-r0 \
    findutils=4.10.0-r1 \
    grep=3.12-r0 \
    sed=4.9-r2 \
    gawk=5.3.2-r2 \
    ca-certificates=20261020-r0 \
    openssl=3.5.10-r0 \
    ripgrep=15.1.0-r0 \
    7zip=26.01-r0 \
    socat=1.8.1.3-r0 \
    docker-cli=29.9.3-r1 \
    gcompat=1.1.0-r4 \
    && update-ca-certificates

# Install ttyd static binary (avoids libwebsockets issues).
# The binary is pinned by SHA256 — it lands in a temp path, gets verified, and only
# then becomes an executable in /usr/bin. Checksums are the upstream release's own
# SHA256SUMS values for 1.7.7; bumping TTYD_VERSION means updating them too.
# Ohne Default: BuildKit setzt den Wert je Plattform. Ein Default (früher amd64)
# überschrieb ihn, das arm64-Image bekam dadurch x86-Programme (ttyd, ha, hab).
ARG TARGETARCH
ARG TTYD_VERSION=1.7.7
RUN case "${TARGETARCH}" in \
        amd64) TTYD_ARCH="x86_64"; TTYD_SHA256="8a217c968aba172e0dbf3f34447218dc015bc4d5e59bf51db2f2cd12b7be4f55" ;; \
        arm64) TTYD_ARCH="aarch64"; TTYD_SHA256="b38acadd89d1d396a0f5649aa52c539edbad07f4bc7348b27b4f4b7219dd4165" ;; \
        *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac && \
    curl -fsSL "https://github.com/tsl0922/ttyd/releases/download/${TTYD_VERSION}/ttyd.${TTYD_ARCH}" -o /tmp/ttyd && \
    echo "${TTYD_SHA256}  /tmp/ttyd" | sha256sum -c - && \
    install -m 0755 /tmp/ttyd /usr/bin/ttyd && \
    rm -f /tmp/ttyd

# Provide a passthrough sudo so Claude Code's postinstall script doesn't fail
# (container runs as root so sudo is unnecessary, but HA's security profile blocks the real binary)
RUN printf '#!/bin/sh\nexec "$@"\n' > /usr/local/bin/sudo && chmod +x /usr/local/bin/sudo

# Install Claude Code via npm — tracks the "stable" dist-tag, not "latest"/"next",
# to avoid rebuilding on every bleeding-edge release
# BUILD_VERSION is passed automatically by HA and busts the Docker cache on every version bump
ARG BUILD_VERSION=dev
RUN echo "Building add-on ${BUILD_VERSION} - installing stable Claude Code..." && \
    npm install -g @anthropic-ai/claude-code@stable --no-fund --no-audit 2>&1 && \
    echo "[INFO] Installed $(claude --version 2>/dev/null)"

# Install hass-mcp for Home Assistant integration and pymodbus for Modbus operations
# Versionen inkl. Unterpaketen fest aus requirements.txt (pip-compile aus requirements.in)
COPY requirements.txt /tmp/requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r /tmp/requirements.txt && rm /tmp/requirements.txt

# Install mbpoll (Modbus command line tool) from source
RUN apk add --no-cache --virtual .build-deps \
    build-base=0.5-r4 \
    cmake=4.2.3-r0 \
    libmodbus-dev=3.1.10-r0 \
    && git clone https://github.com/epsilonrt/mbpoll.git /tmp/mbpoll \
    && cd /tmp/mbpoll \
    && mkdir build && cd build \
    && cmake .. \
    && make \
    && make install \
    && cd / \
    && rm -rf /tmp/mbpoll \
    && apk del .build-deps \
    && apk add --no-cache \
        libmodbus=3.1.10-r0

# Pre-cache Playwright MCP server (npx cache avoids /usr/local/bin/mcp conflict with hass-mcp)
ENV NPM_CONFIG_CACHE=/root/.npm
RUN npx @playwright/mcp --version || true

# Install Home Assistant CLI (ha command)
RUN case "${TARGETARCH}" in \
        amd64) HA_ARCH="amd64" ;; \
        arm64) HA_ARCH="aarch64" ;; \
        *) HA_ARCH="amd64" ;; \
    esac && \
    curl -fsSL "https://github.com/home-assistant/cli/releases/latest/download/ha_${HA_ARCH}" -o /usr/local/bin/ha && \
    chmod +x /usr/local/bin/ha

# Install hab (Home Assistant Builder CLI) - LLM-facing REST/WebSocket tool for
# dashboard/area/helper/backup management (github.com/balloob/home-assistant-build-cli)
RUN case "${TARGETARCH}" in \
        amd64) HAB_ARCH="amd64" ;; \
        arm64) HAB_ARCH="arm64" ;; \
        *) HAB_ARCH="amd64" ;; \
    esac && \
    curl -fsSL "https://github.com/balloob/home-assistant-build-cli/releases/latest/download/hab-linux-${HAB_ARCH}" -o /usr/local/bin/hab && \
    chmod +x /usr/local/bin/hab

# Create necessary directories (NOT /root/.claude - will be symlinked at runtime)
RUN mkdir -p \
    /homeassistant \
    /root/.config \
    /root/.local/bin

# Configure tmux with large scrollback buffer and scroll support
RUN cat > /root/.tmux.conf << 'EOF'
set -g history-limit 20000
# Use primary screen (not alternate) so xterm.js owns the scrollback buffer
set -ga terminal-overrides ',xterm*:smcup@:rmcup@'
# Don't wait 500ms after ESC to see whether a key sequence follows — makes arrow
# keys and Alt combos respond immediately over high-latency links (Nabu Casa relay)
set -s escape-time 10
# Disable tmux's paste heuristic: over a slow link the browser's keystrokes arrive
# TCP-batched within the 1ms default, so tmux mistook plain typing for a paste and
# forwarded it as one block. xterm.js still emits real bracketed-paste sequences,
# which tmux passes through, so actual pasting is unaffected.
set -g assume-paste-time 0
# Clipboard: copying inside tmux travels app → tmux → ttyd/xterm.js → browser as an
# OSC 52 sequence. Claude Code wraps its OSC 52 in a DCS passthrough envelope, which
# tmux drops unless allow-passthrough is on (default off since tmux 3.3); set-clipboard
# defaults to "external" and ignores clipboard writes from inner applications.
set -g allow-passthrough on
set -s set-clipboard on
set -as terminal-features ',xterm*:clipboard'
# Mouse/status settings are written by run.sh based on the tmux_scroll_mode option
source-file -q /root/.tmux-runtime.conf
EOF

# Configure bash with aliases and prompt
RUN cat > /root/.bashrc << 'EOF'
export TERM=xterm-256color
export LANG=C.UTF-8
export COLUMNS=220
export PATH="/homeassistant/.claudecode/npm-global/bin:/root/.local/bin:$PATH"
PS1='\[\033[1;36m\]claude-code\[\033[0m\]:\[\033[1;34m\]\w\[\033[0m\]\$ '

# Wrapper: set PTY width before Claude launches so auth URLs render as single lines
# tmux resets PTY width via SIGWINCH on client attach; this re-applies immediately before exec
# Intercepts "claude update" — the built-in updater fails on read-only Docker layers; use npm instead
claude() {
    stty cols 220 2>/dev/null
    if [ "$1" = "update" ]; then
        echo "Updating Claude Code via npm..."
        npm install -g @anthropic-ai/claude-code@stable --prefix /homeassistant/.claudecode/npm-global --no-fund --no-audit 2>&1
        hash -r 2>/dev/null
        echo "Done: $(command claude --version 2>/dev/null)"
        return
    fi
    command claude "$@"
}

# Aliases
alias ll='ls -la'
alias c='claude'
alias cc='claude --continue'
alias ha-config='cd /homeassistant'
alias ha-logs='cat /homeassistant/home-assistant.log 2>/dev/null || echo "Log not found"'
alias claude-update='echo "Updating Claude Code..." && npm install -g @anthropic-ai/claude-code@stable --prefix /homeassistant/.claudecode/npm-global --no-fund --no-audit 2>&1; hash -r 2>/dev/null; echo "Done: $(command claude --version 2>/dev/null)"'
EOF

# Create update notification script and wire into .bashrc
RUN echo '[ -f /homeassistant/.claudecode/.update_notice ] && echo -e "\033[1;33m[UPDATE AVAILABLE]\033[0m Claude Code $(cat /homeassistant/.claudecode/.update_notice) available - restart the add-on or run: claude-update"' > /root/.claude-notify.sh
RUN echo 'source /root/.claude-notify.sh' >> /root/.bashrc
# Set PTY width so Node.js apps (like Claude Code) read 220 cols via ioctl, not just the COLUMNS shell var
RUN echo 'stty cols 220 rows 50 2>/dev/null || true' >> /root/.bashrc

# Ensure .bashrc is sourced for login shells too
RUN echo 'source ~/.bashrc' > /root/.profile

# Build the mobile-scroll index.html: ttyd ships its client as a single inlined
# index.html, so the only way to add client-side JS is ttyd's --index option.
# Fetch the stock page from a throwaway ttyd instance and inject the script.
# Fails the build loudly if ttyd's page layout ever changes.
COPY mobile-scroll.js /opt/mobile-scroll.js
RUN set -eu; \
    ttyd -p 17681 true & \
    TTYD_PID=$!; \
    for i in 1 2 3 4 5 6 7 8 9 10; do \
        curl -sf http://127.0.0.1:17681/ -o /opt/ttyd-index.html && break; \
        sleep 1; \
    done; \
    kill "$TTYD_PID" 2>/dev/null || true; \
    test -s /opt/ttyd-index.html; \
    python3 -c "import io; p='/opt/ttyd-index.html'; h=io.open(p,encoding='utf-8').read(); j=io.open('/opt/mobile-scroll.js',encoding='utf-8').read(); assert '</body>' in h, 'ttyd index.html has no </body> — layout changed'; io.open(p,'w',encoding='utf-8').write(h.replace('</body>','<script>'+j+'</script></body>',1))"; \
    grep -q 'cc-mscroll' /opt/ttyd-index.html

# Bundle optional Caveman skills + cavecrew agents (opt-in via enable_caveman_skill,
# copied by run.sh at startup). Vendored from upstream, see skills/UPSTREAM.md
COPY skills /opt/default-skills/skills
COPY agents /opt/default-skills/agents

# Copy startup script to a path AppArmor allows execution from
COPY run.sh /usr/local/bin/start-addon.sh
RUN chmod +x /usr/local/bin/start-addon.sh

# Set up PATH
ENV PATH="/root/.local/bin:${PATH}"

# Set working directory
WORKDIR /homeassistant

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -sf http://localhost:7681/ || exit 1

ENTRYPOINT []
CMD ["/usr/local/bin/start-addon.sh"]

