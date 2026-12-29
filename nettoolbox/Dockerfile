FROM python:3.15-alpine3.24@sha256:8dd93c7c85ffa0a934cdbc771f47a0ed90866abb0a0a06ecc3a158764db1d9f1

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan); gepinnte Pakete bleiben gepinnt
RUN apk upgrade --no-cache

LABEL org.opencontainers.image.title="NetToolbox"
LABEL org.opencontainers.image.description="Network and mail diagnostics for Home Assistant"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="MIT"

RUN apk add --no-cache \
    curl=8.23.0-r0 \
    iputils=20250605-r2 \
    traceroute=2.1.6-r0

WORKDIR /app

COPY requirements.txt .
# pip danach wieder entfernen: Es bringt setuptools (pkg_resources) als eigene Kopie
# unter pip/_vendor mit, die Trivy als verwundbar meldet. Zur Laufzeit wird nichts nachinstalliert.
RUN pip install --no-cache-dir -r requirements.txt && \
    pip uninstall -y pip

# Jede Datei einzeln — kein Platzhalter, sonst wandern dev_run.py und dev_data/
# mit ins Image.
COPY app.py .
COPY netcore.py .
COPY mailauth.py .
COPY mailheader.py .
COPY mailprovider.py .
COPY blocklists.py .
COPY tlscheck.py .
COPY tlsextra.py .
COPY domaininfo.py .
COPY httpcheck.py .
COPY smtpcheck.py .
COPY quiccheck.py .
COPY seocheck.py .
COPY nettech.py .
COPY techrules.py .
COPY wapimport.py .
COPY netutils.py .
COPY portcheck.py .
COPY geoip.py .
COPY monitor.py .
COPY hasensors.py .
COPY snapshots.py .
COPY settings.py .
COPY probes.py .
COPY remote.py .
COPY users.py .
COPY dkimgen.py .
COPY wpcheck.py .
COPY domaincheck.py .
COPY ianatlds.py .
COPY botcheck.py .
COPY subdomains.py .
# Nur wegen der Versionszeile — damit das Panel zeigen kann, welcher Stand laeuft.
COPY config.yaml .
COPY templates/ templates/
COPY static/ static/
COPY icon*.png static/
COPY locales/ locales/
COPY run.sh /run.sh
RUN chmod +x /run.sh

EXPOSE 17798

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:17798/health || exit 1

CMD ["/run.sh"]
