FROM python:3.15-alpine3.24@sha256:8dd93c7c85ffa0a934cdbc771f47a0ed90866abb0a0a06ecc3a158764db1d9f1

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan); gepinnte Pakete bleiben gepinnt
RUN apk upgrade --no-cache

LABEL org.opencontainers.image.title="CrowdPanel"
LABEL org.opencontainers.image.description="CrowdSec control panel for Home Assistant"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="MIT"

RUN apk add --no-cache \
    curl=8.23.0-r0

WORKDIR /app

COPY requirements.txt .
# pip danach wieder entfernen: Es bringt setuptools (pkg_resources) als eigene Kopie
# unter pip/_vendor mit, die Trivy als verwundbar meldet. Zur Laufzeit wird nichts nachinstalliert.
RUN pip install --no-cache-dir -r requirements.txt && \
    pip uninstall -y pip

# Jede Datei einzeln — kein Platzhalter, sonst wandern dev_run.py und dev_data/
# mit ins Image.
COPY app.py .
COPY lapi.py .
COPY metrics.py .
COPY archive.py .
# Nur wegen der Versionszeile — damit das Panel zeigen kann, welcher Stand laeuft.
COPY config.yaml .
COPY templates/ templates/
COPY static/ static/
COPY icon*.png static/
COPY locales/ locales/
COPY run.sh /run.sh
RUN chmod +x /run.sh

EXPOSE 17797

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:17797/health || exit 1

CMD ["/run.sh"]
