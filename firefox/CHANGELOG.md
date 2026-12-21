# Changelog

## [2.0.5] - 2026-12-21
- Basis-Image jlesage/baseimage-gui debian-13-v4.15.4 (Distro-Pakete mit allen Sicherheitsupdates, nginx 1.30.9); behebt die Trivy-Funde zu passwd/login.defs (CVE-2026-150246)

## [2.0.4] - 2026-12-20
- Sicherheit: libc6/libc-bin beim Bauen gezielt aktualisiert (CVE-2026-136270); passwd bleibt bis zum nächsten jlesage-Basis-Image

## [2.0.3] - 2026-12-20
- Paket-Update im Basis-Image wieder entfernt: `apt-get upgrade` scheitert im jlesage-Image am Paket passwd, 2.0.2 wurde deshalb nie gebaut

## [2.0.2] - 2026-12-20 (nicht veröffentlicht)
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [2.0.1.1] - 2026-12-14

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [2.0.1] - 2026-12-09

### Geändert
- Rebuild für Firefox ESR 153.9.0esr


## [2.0.0.1] - 2026-12-08

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [2.0.0] - 2026-11-24

### Geändert
- Unterbau von Debian 12 (Bookworm) auf Debian 13 (Trixie) umgestellt: Basis-Image `jlesage/baseimage-gui:debian-13-v4.14.0`, Laufzeit-Bibliotheken und Schriften aus `debian:trixie-slim`. Bookworm bekommt seit Juni 2026 nur noch LTS-Updates. Firefox selbst (Mozilla-Build) und das Profil bleiben unverändert.


## [1.0.18] - 2026-11-24

### Behoben
- Ältere Gesichter-Emojis (😀😍😎 usw.) sind jetzt auch wirklich farbig. In 1.0.17 nahm Firefox ESR dafür weiterhin die schwarz-weißen Glyphen von DejaVu Sans; diese Schrift wird nun entfernt (DejaVu Sans Mono und DejaVu Serif bleiben).


## [1.0.17] - 2026-11-24

### Behoben
- Emojis werden jetzt durchgehend farbig angezeigt (z. B. im Emoji-Picker von WhatsApp, Telegram und Signal). Bisher erschienen ältere Gesichter wie 😀😍😎 nur als schwarz-weiße Umrisse, weil DejaVu Sans die Standardschrift war; neu sind Noto Sans und Noto Color Emoji installiert.


## [1.0.16] - 2026-11-11

### Geändert
- Rebuild für Firefox ESR 153.7.0esr


## [1.0.15] - 2026-10-27

### Geändert
- Rebuild für Firefox ESR 153.6.0esr


## [1.0.14] - 2026-10-20

### Geändert
- Rebuild für Firefox ESR 153.5.1esr


## [1.0.13] - 2026-10-14

### Geändert
- Rebuild für Firefox ESR 153.5.0esr


## [1.0.12] - 2026-09-29

### Geändert
- Rebuild für Firefox ESR 140.17.0esr


## [1.0.11] - 2026-09-21

chore(deps): bump jlesage/baseimage-gui from debian-12-v4.13.2 to debian-12-v4.14.0 in /firefox


## [1.0.10] - 2026-09-15

### Geändert
- Rebuild für Firefox ESR 140.16.0esr


## [1.0.9] - 2026-09-02

### Hinzugefügt
- Eigenes Favicon: Browser-Tab und Web-App-Icons werden jetzt aus dem Add-on-Icon erzeugt statt das generische Symbol des Basis-Images zu zeigen

### Entfernt
- Ungenutzte `rootfs/opt/novnc/index.html`. nginx liefert aus `/opt/noVNC` aus, die Datei lag unter `/opt/novnc` und wurde nie ausgeliefert

## [1.0.8] - 2026-09-02

### Behoben
- "Sync with Host Clipboard" bleibt jetzt eingeschaltet. Die Web-Oberfläche speicherte ein dauerhaftes "aus", sobald der Browser den Zwischenablage-Zugriff einmal ablehnte (etwa wenn der Tab beim Sperren des Rechners den Fokus verliert). Beim Laden der Oberfläche wird der gespeicherte Wert nun wieder auf den Standard "an" gesetzt

## [1.0.7] - 2026-09-01

### Geändert
- Rebuild für Firefox ESR 140.15.0esr


## [1.0.6] - 2026-08-18

### Geändert
- Rebuild für Firefox ESR 140.14.0esr


## [1.0.5] - 2026-08-17

- Doku: Firefox und die noVNC-Kernbibliothek stehen unter der MPL-2.0, das Add-on gab bisher keine Lizenz an. Neue `LICENSE.md` nennt die mitgelieferten Bestandteile, ihre Lizenzen und Bezugsquellen, hält fest, dass das offizielle Mozilla-Build unverändert ausgeliefert wird, und weist auf die Markenrichtlinie hin

## [1.0.4.1] - 2026-08-17

chore(deps): Bump jlesage/baseimage-gui from debian-12-v4.13.0 to debian-12-v4.13.1 in /firefox


## [1.0.4] - 2026-07-21

### Geändert
- Rebuild für Firefox ESR 140.13.0esr


## [1.0.3.2] - 2026-07-13

chore(deps): bump jlesage/baseimage-gui from debian-12-v4.12.5 to debian-12-v4.12.6 in /firefox


## [1.0.3.1] - 2026-06-22

build(deps): Bump jlesage/baseimage-gui from debian-12-v4.12.4 to debian-12-v4.12.5 in /firefox


## [1.0.3] - 2026-06-16

### Geändert
- Rebuild für Firefox ESR 140.12.0esr


## [1.0.2.1] - 2026-06-09

chore(deps): Bump jlesage/baseimage-gui from debian-12-v4.12.1 to debian-12-v4.12.4 in /firefox


## [1.0.2] - 2026-05-19

### Geändert
- Rebuild für Firefox ESR 140.11.0esr


## [1.0.1] - 2026-05-17

### Geändert
- Automatischer Firefox-Updater deaktiviert (`policies.json`) — Updates kommen ausschließlich über das Docker-Image

## [1.0.2] - 2026-05-19

### Geändert
- Rebuild für Firefox ESR 140.11.0esr


## [1.0.0] - 2026-05-16

### Erstveröffentlichung

- Firefox ESR direkt in der HA-Seitenleiste via noVNC (kein externer VNC-Client nötig)
- Deutsche Sprachversion (direkt von Mozilla geladen)
- Eigenes Docker-Image auf Basis von `jlesage/baseimage-gui:debian-12` — VNC, noVNC und Window Manager vom Base-Image übernommen
- Firefox direkt von Mozilla geladen (immer aktuelle ESR-Version)
- Persistentes Firefox-Profil in `/data/profile` — überdauert Neustarts und Updates
- Downloads werden in `/share/firefox` gespeichert
- Nur amd64
- Konfigurationsoptionen: `DISPLAY_WIDTH`, `DISPLAY_HEIGHT`, `DARK_MODE`, `VNC_PASSWORD`, `KEEP_APP_RUNNING`, `TZ`, `FF_OPEN_URL`, `FF_KIOSK`, `FF_CUSTOM_ARGS`, `memory_limit_mb`
- Software-Rendering aktiviert (`gfx.webrender.software`, `LIBGL_ALWAYS_SOFTWARE`) — kein GPU nötig
