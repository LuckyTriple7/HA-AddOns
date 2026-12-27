FROM python:3.14-alpine3.24@sha256:648478d95d4e8bc6962522ad90027fbef3ffce2cfe17f964138dfab8f2c5b6c7

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan); gepinnte Pakete bleiben gepinnt
RUN apk upgrade --no-cache

LABEL org.opencontainers.image.title="MyPage"
LABEL org.opencontainers.image.description="Homepage builder for Home Assistant"
LABEL org.opencontainers.image.source="https://github.com/LuckyTriple7/HA-AddOns"
LABEL org.opencontainers.image.licenses="MIT"

# pango + harfbuzz-subset + libffi: Laufzeit-Bibliotheken für WeasyPrint (PDF-Erzeugung der Bibliothek).
# font-dejavu (früher ttf-dejavu) liefert die Schrift, die das erzeugte PDF verwendet.
RUN apk add --no-cache \
    curl=8.23.0-r0 \
    cifs-utils=7.5-r1 \
    jq=1.8.2-r0 \
    font-dejavu=2.37-r6 \
    pango=1.57.1-r0 \
    harfbuzz-subset=13.2.1-r0 \
    libffi=3.8.3-r0

WORKDIR /app

COPY requirements.txt .
# pip danach wieder entfernen: Es bringt msgpack und setuptools (pkg_resources) als
# eigene Kopien unter pip/_vendor mit, die Trivy als verwundbar meldet — selbst in der
# neuesten pip-Version. Zur Laufzeit installiert das Add-on nichts nach.
RUN pip install --no-cache-dir -r requirements.txt && \
    pip uninstall -y pip

COPY app.py .
# Grundlage der Hilfe in der Admin-Suche (Fragen an die Doku)
COPY DOCS.md .
COPY settings.py .
COPY litellm_client.py .
COPY mcp_server.py .
COPY travelblog.py .
COPY visitexplorer.py .
COPY pdfimport.py .
COPY linkcheck.py .
COPY setup_wizard.py .
COPY game_66.py .
COPY game_20ab.py .
COPY game_schwimmen.py .
COPY game_maumau.py .
COPY game_praesident.py .
COPY game_jeopardy.py .
COPY game_gluecksrad.py .
COPY game_dice.py .
COPY game_kniffel.py .
COPY game_chicago.py .
COPY game_66_rules_de.md game_66_rules_en.md ./
COPY game_20ab_rules_de.md game_20ab_rules_en.md ./
COPY game_schwimmen_rules_de.md game_schwimmen_rules_en.md ./
COPY game_maumau_rules_de.md game_maumau_rules_en.md ./
COPY game_praesident_rules_de.md game_praesident_rules_en.md ./
COPY game_jeopardy_rules_de.md game_jeopardy_rules_en.md ./
COPY game_gluecksrad_rules_de.md game_gluecksrad_rules_en.md ./
COPY game_kniffel_rules_de.md game_kniffel_rules_en.md ./
COPY game_chicago_rules_de.md game_chicago_rules_en.md ./
COPY data/ data/
COPY icon.png .
COPY fonts/ fonts/
COPY templates/ templates/
COPY locales/ locales/
COPY static/ static/
COPY run.sh /run.sh
RUN chmod +x /run.sh

EXPOSE 17760 17761

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:17760/health || exit 1

CMD ["/run.sh"]
