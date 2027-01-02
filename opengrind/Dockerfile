# Kleine Programme: ungelesene Nachrichten abfragen, Standort eintragen
FROM rust:1-slim-trixie AS unread
RUN apt-get update && apt-get install -y --no-install-recommends clang cmake g++ git make perl pkg-config && rm -rf /var/lib/apt/lists/*
COPY unread /src
RUN cd /src && cargo test --release --locked && cargo build --release --locked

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
    WEB_FILE_MANAGER_ALLOWED_PATHS=/fotos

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

# Wischen mit einem Finger scrollt, Ziehen geht mit zwei. noVNC hat es umgekehrt:
# ein Finger zieht dort mit gedrückter Maustaste. Ab _pushEvent geht es nur noch
# darum, was eine erkannte Geste auslöst, deshalb wird erst ab da getauscht.
RUN cd /opt/noVNC/core/input \
    && sed -i '/^    _pushEvent(type) {/,$ { s/GH_TWODRAG/GH_TMP/; s/GH_DRAG/GH_TWODRAG/; s/GH_TMP/GH_DRAG/ }' gesturehandler.js \
    && grep -A1 'case GH_DRAG:' gesturehandler.js | grep -q "return 'twodrag'" \
    && grep -A1 'case GH_TWODRAG:' gesturehandler.js | grep -q "return 'drag'"

# Kein Mauszeiger bei Bedienung mit dem Finger: move() ruft noVNC nur für Gesten
# auf. Eine echte Maus blendet den Zeiger über mousemove wieder ein.
RUN cd /opt/noVNC/core/util \
    && sed -i '/^    move(clientX, clientY) {/,/^    }/ s/this._updateVisibility(target);/this._hideCursor();/' cursor.js \
    && [ "$(grep -c 'this._hideCursor();' cursor.js)" = 2 ]

# Dateimanager gleich im Foto-Ordner öffnen: In "/" schlägt das Hochladen fehl
RUN [ "$(grep -c "currentPath = '/';" /opt/noVNC/app/fileManager.js)" = 2 ] \
    && sed -i "s#currentPath = '/';#currentPath = '/fotos';#" /opt/noVNC/app/fileManager.js

COPY --from=unread /src/target/release/unread /src/target/release/location /usr/local/bin/
# Das MessengerPortal liest den Stand unter /api/last-received
RUN mkdir -p /opt/noVNC/api && ln -s /tmp/last-received.json /opt/noVNC/api/last-received

COPY rootfs/ /
# Dateiauswahl öffnet im Startordner der App (/fotos) statt bei "Zuletzt verwendet"
RUN /usr/lib/*/glib-2.0/glib-compile-schemas /usr/share/glib-2.0/schemas
# Nur die eigenen Dateien: nicht ausführbare in cont-env.d enthalten feste Werte
RUN chmod +x /startapp.sh \
    /etc/cont-init.d/08-clear-tmp-dir.sh \
    /etc/cont-init.d/50-data.sh \
    /etc/cont-env.d/CHECK_INTERVAL_MINUTES \
    /etc/cont-env.d/LOCATION_ENTITY \
    /etc/cont-env.d/LOCATION_SWITCH \
    /etc/cont-env.d/NOTIFY_PRIVACY \
    /etc/cont-env.d/NOTIFY_SERVICE \
    /etc/cont-env.d/OFFLINE_AFTER_MINUTES \
    /etc/cont-env.d/OPTION_TZ \
    /etc/cont-env.d/QUIET_HOURS \
    /etc/cont-env.d/TAP_TIMES
