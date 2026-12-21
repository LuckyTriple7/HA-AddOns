# Stage 1: Firefox-Laufzeit-Abhängigkeiten aus sauberem Debian holen.
# jlesage's Debian-Base hat keine GUI-Pakete in seinen Repos — deswegen
# schlägt apt-get install libgtk-3-0 etc. dort fehl.
# Debian-Version muss zur jlesage-Basis in Stage 2 passen (debian-13 = Trixie),
# weil unten das komplette /usr/lib/x86_64-linux-gnu hinüberkopiert wird.
FROM debian:trixie-slim AS deps
# firefox-esr installieren damit apt alle transitiven Abhängigkeiten auflöst
# (GTK3, ALSA, dbus, fontconfig, etc.) — Binary wird nicht gebraucht.
# fonts-noto-core macht Noto Sans zur sans-serif-Schrift: Ohne sie greift
# DejaVu Sans, deren schwarz-weiße Glyphen für U+1F600–1F640 die Farb-Emojis
# verdrängen (😀😍😎 nur als Umriss). fonts-noto-color-emoji liefert die
# Farbschrift für alle Emojis.
RUN apt-get update && apt-get install -y --no-install-recommends \
    firefox-esr \
    fonts-noto-core \
    fonts-noto-color-emoji \
    locales \
    && locale-gen de_DE.UTF-8 \
    && rm -rf /var/lib/apt/lists/*

# Stage 2: Hauptimage auf jlesage-Basis (v4.12.1 behebt noVNC isAndroid-Bug)
# Digest gepinnt: jlesage baut den Tag neu, ohne ihn zu ändern; so meldet Dependabot den Neubau als PR.
FROM jlesage/baseimage-gui:debian-13-v4.15.3@sha256:1ee0d34e84660e8432251aef6252d3c04fed39e1209dfefe68ca8403d5f27dcd

ENV APP_NAME="Firefox DE" \
    LANG=C.UTF-8 \
    KEEP_APP_RUNNING=1 \
    DISPLAY_WIDTH=1280 \
    DISPLAY_HEIGHT=720 \
    USER_ID=0 \
    GROUP_ID=0

# Favicon und Web-App-Icons aus dem Add-on-Icon erzeugen; ohne das zeigt der
# Browser-Tab das generische Icon des Basis-Images. Muss VOR dem Kopieren der
# Firefox-Laufzeit-Libs laufen: install_app_icon.sh installiert ImageMagick
# temporär und entfernt es danach wieder, was gemeinsam genutzte Bibliotheken
# aus Stage 1 mit löschen könnte.
COPY icon.png /opt/master_icon.png
RUN install_app_icon.sh /opt/master_icon.png

# Firefox-Laufzeit-Libs, Fonts und Fontconfig-Config aus Stage 1 übernehmen
COPY --from=deps /usr/lib/x86_64-linux-gnu /usr/lib/x86_64-linux-gnu
COPY --from=deps /etc/fonts /etc/fonts
COPY --from=deps /usr/share/fonts /usr/share/fonts
COPY --from=deps /usr/share/fontconfig /usr/share/fontconfig
COPY --from=deps /usr/lib/locale /usr/lib/locale
COPY --from=deps /usr/share/locale /usr/share/locale
RUN ldconfig

# DejaVu Sans entfernen: Firefox ESR lässt sich sans-serif von fontconfig als
# Liste geben (Noto Sans, DejaVu Sans, ...) und nimmt für 😀😍😎 (U+1F600–1F640)
# die monochromen DejaVu-Glyphen, bevor es auf Noto Color Emoji zurückfällt.
# Ohne DejaVu Sans hat nur noch die Farbschrift diese Zeichen. DejaVu Sans Mono
# und DejaVu Serif enthalten sie nicht und bleiben (monospace = DejaVu Sans Mono).
RUN find /usr/share/fonts \( -name DejaVuSans.ttf -o -name DejaVuSans-Bold.ttf \) -delete

# Kleine Utilities aus jlesage's konfigurierten Repos. libc gezielt aktualisieren
# (Trivy-Scan); ein volles apt-get upgrade scheitert im jlesage-Image am postinst von passwd.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    jq \
    xz-utils \
    && apt-get install -y --only-upgrade libc6 libc-bin \
    && rm -rf /var/lib/apt/lists/*

ARG FIREFOX_VERSION=140.10.2esr
RUN curl -sL --fail \
    "https://releases.mozilla.org/pub/firefox/releases/${FIREFOX_VERSION}/linux-x86_64/de/firefox-${FIREFOX_VERSION}.tar.xz" \
    -o /tmp/firefox.tar.xz \
    && tar -xJ -C /opt -f /tmp/firefox.tar.xz \
    && ln -sf /opt/firefox/firefox /usr/local/bin/firefox \
    && rm /tmp/firefox.tar.xz


COPY rootfs/ /
RUN chmod +x /startapp.sh \
    /etc/cont-init.d/08-clear-tmp-dir.sh \
    /etc/cont-env.d/DISPLAY_WIDTH \
    /etc/cont-env.d/DISPLAY_HEIGHT \
    /etc/cont-env.d/DARK_MODE \
    /etc/cont-env.d/VNC_PASSWORD \
    /etc/cont-env.d/KEEP_APP_RUNNING \
    /etc/cont-env.d/TZ

# "Sync with Host Clipboard" bei jedem Verbindungsaufbau wieder einschalten.
# Die Web-UI merkt sich die Einstellung in localStorage und schreibt dort ein
# hartes "false", sobald der Browser den Clipboard-Zugriff einmal ablehnt (z. B.
# wenn der Tab beim Sperren des Rechners den Fokus verliert). Nach dem Reload
# blieb die Option deshalb dauerhaft aus. Wir überschreiben den gespeicherten
# Wert beim Start der Oberfläche wieder mit dem Standard "an".
RUN grep -q "UI.initSetting('host_clipboard_sync', true);" /opt/noVNC/app/ui.js \
    && sed -i "s|UI.initSetting('host_clipboard_sync', true);|UI.initSetting('host_clipboard_sync', true); WebUtil.setSetting('host_clipboard_sync', true); UI.updateSetting('host_clipboard_sync');|" /opt/noVNC/app/ui.js \
    && sed -i 's|?v=\([A-Za-z0-9._-]*\)"|?v=\1-hcs1"|g' /opt/noVNC/index.html
