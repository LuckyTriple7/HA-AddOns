# Debian statt Alpine: VS Code Server und viele Erweiterungen (Claude Code,
# Python, C/C++) bringen glibc-Binaries mit. Node 24 LTS kommt vom Basis-Image.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6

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

# Home-Assistant-Werkzeuge für Claude Code, wie im Claude-Code-Add-on. Versionen pflegt Renovate
# (Kommentar direkt vor dem ARG); ha und hab veröffentlichen keine Prüfsummen.
ARG TARGETARCH
# renovate: datasource=pypi depName=hass-mcp
ARG HASS_MCP_VERSION=0.7.0
# renovate: datasource=npm depName=@playwright/mcp
ARG PLAYWRIGHT_MCP_VERSION=0.0.88
# renovate: datasource=github-releases depName=home-assistant/cli
ARG HA_CLI_VERSION=6.2.0
# renovate: datasource=github-releases depName=balloob/home-assistant-build-cli
ARG HAB_VERSION=1.13.1
RUN PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx install "hass-mcp==${HASS_MCP_VERSION}" \
    && npm install -g "@playwright/mcp@${PLAYWRIGHT_MCP_VERSION}" --no-fund --no-audit \
    && case "${TARGETARCH}" in \
        amd64) HA_ARCH=amd64 HAB_ARCH=amd64 ;; \
        arm64) HA_ARCH=aarch64 HAB_ARCH=arm64 ;; \
        *) echo "Unbekannte TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && curl -fsSL -o /usr/local/bin/ha "https://github.com/home-assistant/cli/releases/download/${HA_CLI_VERSION}/ha_${HA_ARCH}" \
    && curl -fsSL -o /usr/local/bin/hab "https://github.com/balloob/home-assistant-build-cli/releases/download/${HAB_VERSION}/hab-linux-${HAB_ARCH}" \
    && chmod 0755 /usr/local/bin/ha /usr/local/bin/hab \
    && rm -rf /root/.cache /root/.npm

COPY ha-claude.sh /usr/local/lib/ha-claude.sh
COPY nls-build.py /usr/local/lib/nls-build.py
COPY http-hint.js /usr/local/lib/http-hint.js
COPY run.sh /usr/local/bin/start-vscode.sh
RUN chmod +x /usr/local/bin/start-vscode.sh

EXPOSE 8000
VOLUME ["/data"]
WORKDIR /data

ENTRYPOINT []
CMD ["/usr/local/bin/start-vscode.sh"]
