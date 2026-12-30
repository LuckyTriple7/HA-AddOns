FROM python:3.15-alpine3.24@sha256:8dd93c7c85ffa0a934cdbc771f47a0ed90866abb0a0a06ecc3a158764db1d9f1

# Sicherheits-Updates fürs Basis-Image (Trivy-Scan); gepinnte Pakete bleiben gepinnt
RUN apk upgrade --no-cache

RUN apk add --no-cache \
    jq=1.8.2-r0 \
    curl=8.23.0-r0

COPY rootfs/app/requirements.txt /tmp/requirements.txt
# pip danach wieder entfernen: Es bringt setuptools (pkg_resources) als eigene Kopie
# unter pip/_vendor mit, die Trivy als verwundbar meldet. Zur Laufzeit wird nichts nachinstalliert.
RUN pip install --no-cache-dir -r /tmp/requirements.txt && \
    pip uninstall -y pip

COPY rootfs/ /
COPY icon.png /app/static/favicon.png
RUN chmod +x /run.sh

EXPOSE 17772
CMD ["/run.sh"]
