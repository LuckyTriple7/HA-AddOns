# Changelog — Nextcloud

## 1.0.39
- Sicherheit: Base-Image auf linuxserver/nextcloud 35.0.4-ls10 aktualisiert. Es bringt glib 2.88.4-r1 (CVE-2026-58016) und Samba 4.23.15 (CVE-2026-151236). Die Nextcloud-Version bleibt 35.0.4.

## 1.0.38
- Option `mariadb_discovery` entfernt. Sie war seit 0.0.24 ohne Wirkung. Bestehende Installationen ändern sich nicht, auch nicht mit MariaDB; bei einer Neuinstallation wird die Datenbank im Web-Installer gewählt.
- Doku: Die README beschrieb noch die in 0.0.43 entfernte Option `run_db_indices`. Dafür fehlten `update_wopi_ip`, `ai_workers` und `opcache_memory_consumption`.
- Der Hilfetext zu `update_wopi_ip` sprach von der Container-IP. Eingetragen werden die externe IP und die Netze aus `trusted_proxies`.

## 1.0.37
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 35.0.4 (35.0.4-ls7)

## 1.0.36
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 35.0.3 (35.0.3-ls1)

## 1.0.35
- Sicherheit: Base-Image auf linuxserver/nextcloud 35.0.2-ls459 aktualisiert. Es bringt PHP 8.5.12 und schließt damit die PHP2Shell-Lücke (CVE-2026-109618/-109619, Codeausführung ohne Anmeldung). ls457 enthielt PHP 8.5.11.

## 1.0.34
- Neue Option `ai_workers` (0–8, Standard 0): startet `occ taskprocessing:worker`-Prozesse, damit KI-Aufträge des Assistenten sofort statt erst nach bis zu 5 Minuten per Cron laufen. Nextcloud empfiehlt 4.

## 1.0.33
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 35.0.2 (35.0.2-ls457)

## 1.0.32
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 35.0.1 (35.0.1-ls452)

## 1.0.31
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 35.0.0 (35.0.0-ls452)

## 1.0.30
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 34.0.4 (34.0.4-ls450)

## [1.0.29] - 2026-08-19

- Doku: Die Optionen `PUID` und `PGID` versprachen, den Benutzer festzulegen,
  unter dem Nextcloud läuft. Das tun sie nicht — sie landen ausschließlich als
  `uid=` und `gid=` in den Optionen der SMB-Einhängungen
  ([rootfs/etc/cont-init.d/30-ha-init.sh](rootfs/etc/cont-init.d/30-ha-init.sh)).
  Nextcloud selbst läuft weiterhin als `abc` mit UID 911, der Vorgabe des
  LinuxServer.io-Basisimages. Aufgefallen ist das, weil ein Verzeichnis mit
  `chown 1000:1000` für Nextcloud unbeschreibbar blieb.
- Verhalten unverändert: Ein tatsächliches Durchreichen von `PUID` würde beim
  nächsten Start das komplette `/config` umchownen — also alle Nutzerdaten. Das
  Risiko steht in keinem Verhältnis zum Nutzen, deshalb bleibt es bei 911. Wer
  Eigentümerrechte von Dateien prüft, nimmt `abc` als Namen statt der Nummer.

## [1.0.28] - 2026-08-17

- Doku: Nextcloud steht unter der AGPL-3.0 und der LinuxServer.io-Imagebau unter der GPL-3.0, das Add-on gab bisher keine Lizenz an. Neue `LICENSE.md` nennt die Bestandteile, ihre Lizenzen und Bezugsquellen, beschreibt die Änderungen gegenüber dem Basisimage und grenzt die eigenen MIT-Dateien ab

## 1.0.27
- `update_wopi_ip` schreibt jetzt die externe IP **und** die Netze aus `trusted_proxies` in die WOPI-Allowlist. Bisher nur die externe IP — bei lokalem Reverse-Proxy (NPMplus, NGINX Proxy Manager) erreicht Collabora Nextcloud intern, die Quelle ist dann nie die externe IP und Nextcloud antwortete mit 403 („Unauthorized WOPI host").
- Hilfetext bei `trusted_domains` korrigiert: Liste ist kommagetrennt, nicht leerzeichengetrennt (Verhalten war schon immer Komma).
- `trusted_proxies`: Hinweis ergänzt, dass bei einem Reverse-Proxy im Host-Netz zusätzlich die IP des Home-Assistant-Hosts eingetragen werden muss.
- DOCS: neuer Abschnitt „Reverse-Proxy im Host-Netz" mit Beispiel und Fehlerbild.

## 1.0.26
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 34.0.3 (34.0.3-ls446)

## 1.0.25
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## 1.0.24
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 34.0.2 (34.0.2-ls444)

## 1.0.23
- Testweise Nextcloud Base-Image auf 34.0.1-ls442 (NC34) — Apps inzwischen aktualisiert, erneuter Kompatibilitätstest nach Rollback in 1.0.15

## 1.0.22
- fix: AppArmor-Profil erlaubt jetzt `capability kill` — php-fpm84 konnte Worker-Signale nicht senden (AVC DENIED capname="kill" im System Log)

## 1.0.21
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 33.0.6 (previous-33.0.6-ls105)

## 1.0.20
- fix: alle root-owned User-Verzeichnisse in data/ werden beim Start auf abc:abc gesetzt (nicht nur appdata_*)

## 1.0.19
- fix: overwrite.cli.url/overwritehost/overwriteprotocol werden bei jedem Start automatisch aus trusted_domains gesetzt

## 1.0.18
- fix: chown appdata nach jedem Start — linuxserver Init erstellt Dateien als root

## 1.0.17
- maintenance:repair nur noch nach Versionsupgrade (nicht bei jedem Start)
- timeout: 90 aus config.yaml entfernt (war Start-Timeout, nicht Shutdown)

## 1.0.16
- fix: occ läuft jetzt als abc statt root — maintenance:repair erstellt appdata-Dateien mit korrekten Rechten

## 1.0.15
- Rollback auf Nextcloud 33 (33.0.5-ls436) — NC34 inkompatibel mit bestehenden Apps
- Check-Update-Workflow auf 33.x beschränkt (kein automatisches Upgrade auf NC34+)

## 1.0.14
- Nextcloud Dockerfile auf gepinnten Tag 34.0.0-ls437 umgestellt (war :latest)

## [1.0.13] - 2026-06-09
- fix: timeout auf 90s erhöht — 30s reichten nicht für sauberes s6-overlay Shutdown (nginx + php-fpm + cron), führte zu SIGKILL (Exit 137)

## 1.0.12
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 34.0.0

## [1.0.11] - 2026-06-04
- fix: timeout: 30 — verhindert Exit 137 (SIGKILL) beim Stopp des Add-ons

## [1.0.10] - 2026-06-04
- Log-Ausgaben mit Datum und Uhrzeit: `[INFO] [YYYY-MM-DD HH:MM:SS] Nachricht`

## 1.0.9
- Translations DE/EN für alle Optionen ergänzt

## 1.0.8
- Fix: PHP-Limits (memory_limit, upload, post) und opcache.memory_consumption werden jetzt via `zz-ha-limits.ini` in `/etc/php*/conf.d/` gesetzt — überschreibt linuxservers `nextcloud.ini` zuverlässig (alphabetisch letzter)

## 1.0.7
- Fix: `opcache_memory_consumption` schreibt jetzt direkt per sed in `/etc/php84/conf.d/00_opcache.ini` — php-local.ini überschrieb opcache-Werte nicht zuverlässig

## 1.0.6
- Neu: `opcache_memory_consumption` Option (Standard: 256 MB) — behebt "OPcache-Puffer fast voll"-Warnung; Wert wird bei jedem Start persistent in php-local.ini geschrieben

## 1.0.5
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 33.0.5

## 1.0.4
- Nextcloud Base-Image aktualisiert auf linuxserver/nextcloud 33.0.4

## 1.0.3
- Neu: `enable_thumbnails` setzt jetzt auch `enabledPreviewProviders` in config.php (TXT, PDF, Office, Bild, Video u.a.)

## 1.0.2
- Neu: `update_wopi_ip` Option — aktualisiert die WOPI-Allowlist in Nextcloud automatisch wenn sich die externe IP ändert (nützlich für dynamische ISP-IPs bei Collabora hinter Reverse-Proxy); prüft alle 150 Sekunden via checkip.dyndns.org mit Fallback auf ifconfig.me

## 1.0.1
- Nginx Security Headers automatisch gesetzt: HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, X-XSS-Protection

## 1.0.0
- Version auf 1.0.0 angehoben — Add-on läuft stabil
- README: Credits-Abschnitt mit Hinweis auf Inspiration durch alexbelgium/hassio-addons und eigene Verbesserungen ergänzt

## 0.0.43
- Option `run_db_indices` entfernt — Befehl `occ db:add-missing-indices` bei Bedarf manuell im Web-Terminal ausführen

## 0.0.42
- Doku: Log-Datei leeren in occ-Befehlsreferenz ergänzt

## 0.0.41
- Doku: README um Web-Terminal-Sektion mit occ-Befehlsübersicht erweitert

## 0.0.40
- Fix: ttyd --writable + --ping-interval gesetzt, sh statt bash (Terminal-Input-Fix)

## 0.0.39
- Neu: Web-Terminal via HA Ingress (ttyd) — occ-Befehle direkt im Browser ausführbar

## 0.0.38
- Neu: run_db_indices Option — fehlende DB-Indizes manuell per Schalter hinzufügen (Standard: aus)

## 0.0.37
- Neu: trusted_proxies Option (Standard: 172.30.32.0/23) — verhindert Brute-Force-Drosselung hinter NGINX Proxy Manager

## 0.0.36
- Revert: db:add-missing-indices entfernt — verursacht CPU-Last beim Start

## 0.0.35
- Neu: db:add-missing-indices beim Start (zurückgezogen in 0.0.36)

## 0.0.34
- Entfernt: HTTP-Port 7780 — Nextcloud läuft ausschließlich über HTTPS (Port 7443)

## 0.0.33
- Neu: loglevel (0-4, Standard 3=nur Fehler)
- Neu: skeletondirectory (Standard leer — neue User ohne Demo-Dateien)
- Neu: trashbin_retention_obligation (Standard "auto, 30" — max. 30 Tage Papierkorb)
- Neu: versions_retention_obligation (Standard "auto, 30" — max. 30 Tage Versionen)

## 0.0.32
- Fix: PHP-FPM pm.max_children von 5 auf 15 erhöht (verhindert "server reached pm.max_children" Warnung)

## 0.0.30
- Neu: maintenance_window_start als konfigurierbare Option (Stunde 0-23 UTC, Standard: 1)

## 0.0.29
- MIME-Type-Migrationen automatisch ausführen (occ maintenance:repair --include-expensive)

## 0.0.28
- Wartungsfenster auf 1 Uhr UTC gesetzt (= 2-3 Uhr nachts DE)

## 0.0.27
- Standardsprache für neue Benutzer auf Deutsch gesetzt (default_language=de, default_locale=de_DE)

## 0.0.26
- SMB-Shares nach Erstinstall automatisch als Externer Speicher registrieren (sichtbar im Dateimanager)

## 0.0.25
- Fix: /config/data wird mit chown abc:abc angelegt — Web-Installer kann schreiben

## 0.0.24
- Komplette Architektur-Überarbeitung nach Vorbild alexbelgium/hassio-addons
- Kein CMD-Override mehr — kein Race Condition mit linuxservers s6-Init
- ha-config.sh läuft jetzt AM ENDE von linuxservers init-nextcloud-config (occ bereit, config.php existiert)
- 30-ha-init.sh als cont-init.d Script: SMB-Mounts + PHP-Limits (früh, als root)
- Kein chown /config/data — linuxserver setzt Rechte selbst ("Setting permissions")
- trusted_domains und alle occ-Config schreiben jetzt zuverlässig in die richtige config.php

## 0.0.23
- Fix: OCC_BIN auf /app/www/public/occ geändert — dessen __DIR__/config/ zeigt via Symlink auf /config/www/nextcloud/config/ (persistente config.php), identisch zum Webserver
- Fix: OC_CONFIG_PATH-Workaround entfernt (war wirkungslos, weil occ __DIR__-relativ sucht)
- trusted_domains und alle anderen occ-Konfigurationen schreiben jetzt in die richtige config.php

## 0.0.22
- Fix: Installations-Check liest config.php direkt (grep statt occ status) — 100% zuverlässig nach Web-Installer

## 0.0.21
- Fix: OC_CONFIG_PATH=/config/www/nextcloud/config/ gesetzt — occ und Webserver nutzen jetzt garantiert dieselbe config.php (Symlink-Ansatz entfernt)

## 0.0.20
- Redesign: admin_user/admin_password entfernt — Ersteinrichtung über Web-Installer
- Fix: /app/www/src/config als Symlink auf /config/www/nextcloud/config (occ + Webserver nutzen dieselbe config.php)
- Fix: /config/data wird früh mit korrekten Rechten angelegt (Web-Installer kann schreiben)
- Neu: run.sh wartet nach Web-Install und wendet dann automatisch Konfiguration an

## 0.0.19
- Fix: /app/www/src/config als Symlink auf /config/www/nextcloud/config — occ und Webserver nutzen jetzt dieselbe config.php

## 0.0.18
- Fix: set -e entfernt (verhinderte frühen Scriptabbruch bei rm-Fehlern)
- Fix: alle rm/mkdir mit || true abgesichert
- Diagnose: Symlink-Struktur, config.php-Pfad und Inhalt nach Install im Log

## 0.0.17
- Fix: config.php aus allen möglichen Pfaden löschen (/app/www/public/, /app/www/src/, /config/www/nextcloud/)

## 0.0.16
- Fix: /config/data vor Installation mit PUID/PGID anlegen (Webserver-User kann schreiben)
- Fix: config.php vor Neuinstallation löschen (sauberer Reset)
- Fix: maintenance:install Exit-Code prüfen — bei Fehler klarer FAIL-Log statt stilles Weitermachen

## 0.0.15
- Fix: Gesamtes /config/data/ vor Neuinstallation bereinigen (nicht nur Admin-Ordner) — verhindert "Login already used" bei SQLite-DB-Resten

## 0.0.14
- Fix: Admin-Ordner in /config/data/ vor Neuinstallation bereinigen ("files already exist"-Fehler)

## 0.0.13
- Fix: occ-Pfad auf /app/www/src/occ korrigiert (linuxserver v33+: App im Image, nur config/apps/themes persistiert)

## 0.0.12
- Fix: occ per `find` suchen (maxdepth 3) statt hartem Pfad — fängt Strukturänderungen in linuxserver/nextcloud v33 ab
- Fix: Erweiterte Diagnostik im Warte-Loop (Inhalt /config/www/nextcloud/, find-Ergebnis)

## 0.0.11
- Fix: Nur /config/www/nextcloud/occ verwenden (persistente Instanz)
- Fix: exec tail -f /dev/null am Ende verhindert s6-Neustart-Loop
- Fix: Kein falscher occ-Aufruf auf /app/www/src/ mehr

## 0.0.10
- Fix: `--allow-root` → `ALLOW_ROOT=1` Umgebungsvariable (neues NC-Format)

## 0.0.9
- Fix: NC_CONFIG relativ zu OCC_BIN (neuer linuxserver Pfad /app/www/src/)
- Fix: Installations-Erkennung via `occ status` statt config.php-Check

## 0.0.8
- Timeout erhöht: 10 → 30 Minuten (erster Start lädt ~100 MB Nextcloud herunter)

## 0.0.7
- occ-Pfad dynamisch per find_occ() ermittelt (mehrere Kandidaten + breite Suche)
- Warte-Schleife zeigt alle 30s was in /config und /app liegt

## 0.0.6
- Diagnose-Output in Warte-Schleife (alle 30s Verzeichnisinhalt)

## 0.0.5
- Verbose Logging für occ maintenance:install (Fehlerausgabe nicht mehr unterdrückt)

## 0.0.4
- Fix: Warte-Schleife für Nextcloud-Dateien — linuxserver kopiert diese asynchron nach dem Start

## 0.0.3
- Fix: `s6-overlay-suexec` Fehler — occ läuft jetzt als root mit `--allow-root`
- Fix: `exec /init` entfernt — s6-overlay läuft bereits als PID 1, run.sh ist CMD-Callback
- Fix: Warte-Schleife entfernt — Nextcloud-Dateien sind bereits bereit wenn run.sh startet

## 0.0.2
- MariaDB Discovery Schalter (default: aus → immer SQLite)
- Logo hinzugefügt

## 0.0.1
- Erstveröffentlichung (Beta)
- Basiert auf `lscr.io/linuxserver/nextcloud:latest`
- MariaDB Autodiscovery: nutzt automatisch das HA MariaDB Add-on (Fallback: SQLite)
- SMB-Netzwerkspeicher: 3 konfigurierbare Slots
- Datenspeicherung im HA `addon_config`-Ordner
- Konfigurierbare PHP-Limits (memory, upload, post)
- Trusted Domains, Standard-Telefonregion, Thumbnails per Option
- Updates deaktivierbar via `disable_updates`
- AppArmor-Profil für CIFS-Mounts
