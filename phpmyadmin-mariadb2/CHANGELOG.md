# Changelog — phpMyAdmin Maria DB 2

## [1.0.10.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [1.0.10] - 2026-12-20
- Basis-Image hassio-addons/base 21.1.1 → 22.0.0 (Alpine 3.24 → 3.25), behebt OpenSSL CVE-2026-107494 (libssl3/libcrypto3 3.5.10)
- PHP 8.4.28 → 8.4.29

## [1.0.9] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [1.0.8.4] - 2026-12-14
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.0.8.3] - 2026-12-08
- Abhängigkeit aktualisiert: ghcr.io/hassio-addons/base docker tag to v21.1.1

## [1.0.8.2] - 2026-12-08
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.0.8.1] - 2026-11-30
- Abhängigkeit aktualisiert: ghcr.io/hassio-addons/base docker tag to v21.1.0

## [1.0.8] - 2026-11-28
- Behoben: Build schlug fehl bzw. wäre fehlgeschlagen, weil Alpine nginx auf 1.30.8-r0 und php84-gd auf 8.4.28-r0 angehoben hat und die fest eingetragene Fassung nicht mehr ausliefert

## [1.0.7.3] - 2026-11-23

- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.0.7.2] - 2026-11-11

- Abhängigkeit aktualisiert: ghcr.io/hassio-addons/base docker tag to v21.0.11

## [1.0.7.1] - 2026-10-27

- Abhängigkeit aktualisiert: ghcr.io/hassio-addons/base docker tag to v21.0.10

## [1.0.7] - 2026-10-23

- Update: PHP 8.2 → 8.4 und Base-Image 19.0.0 → 21.0.9 (Alpine 3.24, nachgezogen vom offiziellen phpMyAdmin-Add-on 0.14.1)
- Start wartet bis zu 5 Minuten, bis MariaDB 2 erreichbar ist, statt dass der erste Login fehlschlägt. Bleibt MariaDB weg, startet das Add-on trotzdem und schreibt eine Warnung ins Log
- s6-Startskripte an die aktuelle Upstream-Fassung angeglichen

## [1.0.6] - 2026-08-17

- Doku: `org.opencontainers.image.licenses` im Dockerfile stand auf MIT, obwohl das Image phpMyAdmin unter der GPL-2.0 enthält — auf `GPL-2.0-only AND MIT` korrigiert

## [1.0.5] - 2026-08-17

- Doku: phpMyAdmin steht unter der GPL-2.0, das Add-on gab bisher keine Lizenz an. Neue `LICENSE.md` nennt Lizenz und Bezugsquelle des Quelltextes und grenzt die eigenen MIT-Dateien davon ab

## [1.0.4] - 2026-06-04

### Fixed
- YAML-Fehler in Translations behoben (--- Separator entfernt)

## [1.0.3] - 2026-06-04

### Fixed
- phpMyAdmin-Datenbank-Init entfernt — verhinderte Start wenn User keine CREATE-Rechte hat (Datenbank ist optional)

## [1.0.2] - 2026-06-04

### Fixed
- Executable-Bit auf s6-overlay Scripts gesetzt (Permission denied beim Start behoben)

## [1.0.1] - 2026-06-04

### Fixed
- Versions-Pins aus Dockerfile entfernt (Alpine-Pakete nicht mehr verfügbar)

## [1.0.0] - 2026-06-04

### Added
- Initiale Version basierend auf dem offiziellen phpMyAdmin Community Add-on
- Verbindung zu MariaDB 2 statt zur offiziellen MariaDB-Instanz
- Konfigurierbare Optionen: mysql_host, mysql_port, mysql_user, mysql_password
- Upload-Limit konfigurierbar (Standard: 64 MB)
