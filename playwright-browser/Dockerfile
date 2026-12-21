# Playwright MCP needs Node.js 20+, Debian bookworm only ships 18.
# Install it in the official Node image and copy node + the package over.
FROM node:24-bookworm-slim AS mcp

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# Version von @playwright/mcp steht in mcp/package.json (pflegt Dependabot),
# das Lockfile pinnt auch alle Unterpakete.
WORKDIR /opt/playwright-mcp
COPY mcp/package.json mcp/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM debian:bookworm-slim

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan)
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

LABEL \
    io.hass.version="1.0.20.1" \
    io.hass.type="addon" \
    io.hass.arch="amd64|aarch64"

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        chromium \
        python3 \
        curl \
        jq \
    && rm -rf /var/lib/apt/lists/*

COPY --from=mcp /usr/local/bin/node /usr/local/bin/node
COPY --from=mcp /opt/playwright-mcp /opt/playwright-mcp

COPY run.sh /run.sh
COPY cdp_proxy.py /cdp_proxy.py
COPY mcp_proxy.py /mcp_proxy.py
RUN chmod +x /run.sh

EXPOSE 9222 17799

HEALTHCHECK --interval=60s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -sf http://localhost:9222/json/version || exit 1

CMD ["/run.sh"]
