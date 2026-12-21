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
        sqlite3 nginx \
    && ln -s /usr/bin/fdfind /usr/local/bin/fd \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

# hass-mcp: Home-Assistant-MCP für Claude Code (wie im Claude-Code-Add-on), Version von PyPI
ARG HASS_MCP_VERSION=0.7.0
RUN PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx install "hass-mcp==${HASS_MCP_VERSION}" \
    && rm -rf /root/.cache

COPY run.sh /usr/local/bin/start-vscode.sh
RUN chmod +x /usr/local/bin/start-vscode.sh

EXPOSE 8000
VOLUME ["/data"]
WORKDIR /data

ENTRYPOINT []
CMD ["/usr/local/bin/start-vscode.sh"]
