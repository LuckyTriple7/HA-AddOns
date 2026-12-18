#!/usr/bin/env bash
# Entfernt vor dem Image-Build die Versions-Pins der Alpine-Pakete (paket=1.2.3-r0 -> paket),
# nur im Checkout des Workflows, nicht im Repo. Alpine hält je Zweig nur die neueste Version
# vor: ein Pin liefert also genau diese oder bricht den Build ab ("breaks: world[...]").
# Im Repo bleiben die Pins, daran erkennt Renovate montags neue Versionen.
set -euo pipefail
sed -Ei 's/(^|[[:space:]])([a-z0-9][a-z0-9+._-]*)=[0-9][^[:space:]]*-r[0-9]+/\1\2/g' "$1/Dockerfile"
git --no-pager diff --stat -- "$1/Dockerfile"
