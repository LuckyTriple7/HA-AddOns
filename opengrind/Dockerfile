# Digest gepinnt: jlesage baut den Tag neu, ohne ihn zu ändern; so meldet Dependabot den Neubau als PR.
FROM jlesage/baseimage-gui:debian-13-v4.15.4@sha256:565e4532f0f76c1d903130250fe610acad39de5145b04fceaefca2d37f8f0be3

# VNC-Port aus: Zugang nur über die Web-UI (Ingress oder MessengerPortal)
ENV APP_NAME="Open Grind" \
    LANG=de_DE.UTF-8 \
    KEEP_APP_RUNNING=1 \
    DARK_MODE=1 \
    WEB_LISTENING_PORT=17779 \
    VNC_LISTENING_PORT=-1 \
    WEB_FILE_MANAGER=1 \
    WEB_FILE_MANAGER_ALLOWED_PATHS=/data/app/Fotos

# Die GStreamer-Plugins braucht WebKitGTK für Videos und Sprachnachrichten.
# dbus-x11 statt der Vorgabe dbus-user-session, die systemd nachzöge.
# /var/log zeigt im Basis-Image auf /config/log, das es erst zur Laufzeit gibt;
# ohne den Ordner scheitert die Einrichtung von fontconfig.
RUN mkdir -p /config/log && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        ca-certificates curl dbus-x11 jq locales minisign \
        fonts-noto-core fonts-noto-color-emoji \
        gstreamer1.0-libav gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
        libwebkit2gtk-4.1-0 \
    && sed -i 's/^# *de_DE.UTF-8/de_DE.UTF-8/' /etc/locale.gen && locale-gen \
    && rm -rf /config/log /var/lib/apt/lists/*

ARG OPENGRIND_VERSION=0.1.0-rc.3
# Öffentlicher Release-Schlüssel aus KEYS.md von Open Grind
ARG OPENGRIND_PUB=RWReleaseOpenGrindurRQcmR+NovOaU5IEU3LM5l6TcXJvOGYw2m4O+
RUN case "$(dpkg --print-architecture)" in amd64) A=x86_64 ;; arm64) A=arm64 ;; *) exit 1 ;; esac \
    && URL="https://git.opengrind.org/open-grind/open-grind/releases/download/v${OPENGRIND_VERSION}/open-grind-v${OPENGRIND_VERSION}-linux-${A}.deb" \
    && curl -fsSL --retry 5 --retry-all-errors -o /tmp/og.deb "$URL" \
    && curl -fsSL --retry 5 --retry-all-errors -o /tmp/og.deb.minisig "$URL.minisig" \
    && minisign -Vm /tmp/og.deb -P "$OPENGRIND_PUB" \
    && mkdir -p /config/log && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /tmp/og.deb \
    && rm -rf /tmp/og.deb* /config/log /var/lib/apt/lists/*

COPY icon.png /opt/master_icon.png
RUN install_app_icon.sh /opt/master_icon.png

# Bildschirmgröße immer an das Gerät anpassen. Auf Touch-Geräten und in kleinen
# Fenstern würde die Web-UI den großen Desktop sonst nur verkleinern; so zeigt
# Open Grind dort seine Handy-Ansicht.
RUN grep -q "UI.initSetting('resize', resize);" /opt/noVNC/app/ui.js \
    && sed -i "s/UI.initSetting('resize', resize);/UI.initSetting('resize', 'remote');/" /opt/noVNC/app/ui.js

COPY rootfs/ /
# Nur die eigenen Dateien: nicht ausführbare in cont-env.d enthalten feste Werte
RUN chmod +x /startapp.sh \
    /etc/cont-init.d/08-clear-tmp-dir.sh \
    /etc/cont-init.d/50-data.sh \
    /etc/cont-env.d/OFFLINE_AFTER_MINUTES \
    /etc/cont-env.d/TZ
