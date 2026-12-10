# syntax=docker/dockerfile:1
###############################################################################
# NPMplus als Home-Assistant-Add-on.
#
# Das Upstream-Image ist ein selbstgebauter nginx (aws-lc, HTTP/3, Lua) auf
# Alpine — nachbauen dauert Stunden. Es wird deshalb unverändert als Basis
# benutzt; das Add-on legt nur einen eigenen Entrypoint davor, der
# /data/options.json in die Environment-Variablen übersetzt, die NPMplus
# erwartet, und danach an das Original-Init übergibt.
#
# Bewusst ohne RUN-Layer: dadurch ist der Build reines Kopieren und
# läuft für amd64 und aarch64 ohne QEMU-Emulation.
###############################################################################
ARG NPMPLUS_VERSION=2026-12-09-r2
FROM docker.io/zoeyvid/npmplus:${NPMPLUS_VERSION}

LABEL org.opencontainers.image.title="NPMplus for Home Assistant"
LABEL org.opencontainers.image.description="NPMplus reverse proxy (nginx-proxy-manager fork) as a Home Assistant add-on"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="AGPL-3.0-or-later"

###############################################################################
# CrowdSec-Lua-Bouncer neuer als im Release-Image.
#
# Das Release 2026-11-18-r1 pinnt lua-cs-bouncer noch auf v1.0.14. Dort fehlen
# zwei Dinge, die die CrowdSec-Bot-Erkennung (appsec-bot-challenge) braucht:
#   - der Challenge-Modus (challenge.lua, lua-cs-bouncer #138) — ohne ihn landet
#     jede Challenge bei FALLBACK_REMEDIATION,
#   - das Merken eines gelösten AppSec-Captchas (#153) — ohne es fragt AppSec
#     bei jeder Anfrage neu, und das Captcha kommt endlos wieder (Issue #568).
# Upstream-develop pinnt bereits genau diesen Commit; die öffentliche
# Schnittstelle (init, Allow, SetupStream, SetupMetrics) ist unverändert, und
# crowdsec.conf braucht keine neuen Schlüssel.
#
# ADD aus Git statt RUN: bleibt reines Kopieren, kein QEMU für aarch64. Der
# volle Commit-Hash als Ref legt den Stand fest (die syntax-Zeile oben sorgt
# für ein Frontend, das Git-Quellen mit Unterordner kennt).
# Wieder entfernen, sobald ein Release-Tag selbst diesen Stand oder neuer
# mitbringt — der Build-Workflow bricht ab, wenn sich der Upstream-Pin ändert,
# damit der Bouncer hier nicht still herabgestuft wird.
###############################################################################
ADD https://github.com/crowdsecurity/lua-cs-bouncer.git#92a8617ede3b781c33cd39e73734505597e318fd:lib \
    /usr/local/share/lua/5.1/

COPY --chmod=755 run.sh /run.sh
COPY --chmod=755 selftest.sh /selftest.sh

ENTRYPOINT ["/run.sh"]
