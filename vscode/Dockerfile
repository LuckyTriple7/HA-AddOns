# Debian statt Alpine: VS Code Server und viele Erweiterungen (Claude Code,
# Python, C/C++) bringen glibc-Binaries mit. Node 24 LTS kommt vom Basis-Image.
FROM node:24-trixie-slim

LABEL maintainer="LuckyTriple7"
LABEL org.opencontainers.image.title="VS Code"
LABEL org.opencontainers.image.description="Offizielles VS Code im Browser (code serve-web) mit Git, Node und Python, als HA-Add-on oder eigenständiger Container"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="MIT"

ENV LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    HOME=/data/home

# Werkzeuge für die Arbeit im Terminal und für Erweiterungen.
# VS Code selbst ist NICHT im Image: run.sh lädt es beim ersten Start direkt
# von Microsoft (keine Weitergabe der Microsoft-Lizenzdateien durch dieses Repo).
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends \
        ca-certificates curl wget git git-lfs gh openssh-client gnupg \
        python3 python3-pip python3-venv pipx \
        build-essential pkg-config \
        jq ripgrep fd-find unzip zip xz-utils less nano vim tmux procps iproute2 \
        sqlite3 nginx socat \
    && ln -s /usr/bin/fdfind /usr/local/bin/fd \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

# Home-Assistant-Werkzeuge für Claude Code, wie im Claude-Code-Add-on (Versionen live geprüft):
# hass-mcp (PyPI), Playwright-MCP (npm), ha-CLI und hab (GitHub-Releases, Prüfsummen beim Pinnen gebildet)
ARG TARGETARCH
ARG HASS_MCP_VERSION=0.7.0
ARG PLAYWRIGHT_MCP_VERSION=0.0.88
ARG HA_CLI_VERSION=6.2.0
ARG HAB_VERSION=1.12.1
RUN PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx install "hass-mcp==${HASS_MCP_VERSION}" \
    && npm install -g "@playwright/mcp@${PLAYWRIGHT_MCP_VERSION}" --no-fund --no-audit \
    && case "${TARGETARCH}" in \
        amd64) HA_ARCH=amd64; HA_SHA=ab21ef90a4f3b1f3425a81f10555b87cb94aa6ddc00651924af02f82dd0898a6; \
               HAB_ARCH=amd64; HAB_SHA=4b6cd171245468a5ab9ef15fa176a682171001a0f79a5fb588d32c82c77d761b ;; \
        arm64) HA_ARCH=aarch64; HA_SHA=3ab09aeb4d11b359759ce298133de509eeba7e8a02193256652c3e1d6934480f; \
               HAB_ARCH=arm64; HAB_SHA=483933c71a44b58374936d24def3e2166ee41ecdceacc2256ee5c22ea84ad5f2 ;; \
        *) echo "Unbekannte TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && curl -fsSL -o /tmp/ha "https://github.com/home-assistant/cli/releases/download/${HA_CLI_VERSION}/ha_${HA_ARCH}" \
    && curl -fsSL -o /tmp/hab "https://github.com/balloob/home-assistant-build-cli/releases/download/${HAB_VERSION}/hab-linux-${HAB_ARCH}" \
    && printf '%s  /tmp/ha\n%s  /tmp/hab\n' "$HA_SHA" "$HAB_SHA" | sha256sum -c - \
    && install -m 0755 /tmp/ha /tmp/hab /usr/local/bin/ \
    && rm -rf /tmp/ha /tmp/hab /root/.cache /root/.npm

COPY ha-claude.sh /usr/local/lib/ha-claude.sh
COPY run.sh /usr/local/bin/start-vscode.sh
RUN chmod +x /usr/local/bin/start-vscode.sh

EXPOSE 8000
VOLUME ["/data"]
WORKDIR /data

ENTRYPOINT []
CMD ["/usr/local/bin/start-vscode.sh"]
