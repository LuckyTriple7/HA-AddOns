# Changelog — MariaDB 2

## [1.0.9.1] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [1.0.9] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [1.0.8.1] - 2026-11-23
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [1.0.8] - 2026-11-13
- Neue Option `tmp_table_size` (Standard 64M wie bisher fest). Setzt `tmp_table_size` und `max_heap_table_size` gemeinsam; ein höherer Wert (z. B. 256M) senkt den Anteil der Temp-Tabellen auf der Platte, den Nextcloud 35 als „On-disk temp tables“ meldet

## [1.0.7] - 2026-10-27
- Build: Basis-Image fest auf Alpine 3.24 (`alpine:3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [1.0.6] - 2026-10-17
- Neue Option `innodb_buffer_pool_size` (Standard 512M, vorher fest 128M). Auf 2G gesetzt behebt sie die Warnung der Nextcloud-App Memories „innodb_buffer_pool_size … empfohlenes Minimum: 2.0 GiB“.

## [1.0.5] - 2026-09-26
- `table_open_cache` auf 4000, `table_definition_cache` auf 2000. Behebt den Nextcloud-35-Hinweis „Table open cache hit rate“.

## [1.0.4] - 2026-09-26
- `tmp_table_size` und `max_heap_table_size` auf 64M (weniger Temp-Tabellen auf Platte), `innodb_log_file_size` auf 256M. Behebt die Nextcloud-35-Warnungen „On-disk temp tables“ und „InnoDB log file size“. Das Redo-Log wird beim ersten Start automatisch neu angelegt.

## [1.0.3] - 2026-09-26
- Neue Option `slow_query_log` (Standard an): `slow_query_log=ON`, `long_query_time=2`, Log nach `/data/slow-query.log`. Behebt die Nextcloud-35-Setup-Hinweise zu slow_query_log und long_query_time.

## [1.0.2] - 2026-07-31
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## [1.0.1.1] - 2026-06-08

Bump alpine from 3.21 to 3.23


## [1.0.0] - 2026-06-04
- Log-Ausgaben mit Zeitstempel: `[INFO] [HH:MM:SS] Nachricht`

## [0.1.3] - 2026-06-04
- Translations DE/EN: disable_foreign_key_checks-Beschreibung ergänzt

## [0.1.2] - 2026-05-25
- Option `disable_foreign_key_checks` — für SQLite→MariaDB-Migration aktivieren, danach wieder deaktivieren

## [0.1.1] - 2026-05-25
- `--init-connect` (FK-Checks deaktiviert) nach erfolgreicher Migration wieder entfernt — FK-Enforcement läuft wieder normal

## [0.1.0] - 2026-05-25
- Fix: FK-Constraint-Fehler bei `occ db:convert-type` — `--init-connect` deaktiviert FK-Checks pro Session, da die Migration Tabellen nicht in FK-Abhängigkeitsreihenfolge befüllt

## [0.0.9] - 2026-05-25
- Aufräumen: `--skip-character-set-client-handshake` und `--init-connect` entfernt — nicht nötig, da Nextcloud via `mysql.utf8mb4`-Config selbst utf8mb4-Tabellen anlegt

## [0.0.8] - 2026-05-25
- Fix: `--init-connect='SET NAMES utf8mb4'` erzwingt utf8mb4 auf Verbindungsebene, auch wenn PHP/PDO utf8 anfordert

## [0.0.7] - 2026-05-25
- Fix: Emoji/4-Byte-UTF8-Zeichen in Kalender-Einträgen führten zu Fehler bei Migration — `--skip-character-set-client-handshake` erzwingt utf8mb4 für alle Verbindungen
- Nextcloud-empfohlene InnoDB-Settings: `innodb-default-row-format=dynamic`, `transaction-isolation=READ-COMMITTED`

## [0.0.6] - 2026-05-25
- Fix: MariaDB hörte nicht auf TCP Port 3306 — Alpine Default-Config (skip-networking) wird jetzt im Dockerfile entfernt, --no-defaults verhindert Überschreiben der Port-Einstellung

## [0.0.5] - 2026-05-25
- `mysqld`/`mysql` durch `mariadbd`/`mariadb` ersetzt (keine Deprecated-Warnings mehr)
- MariaDB `[Note]`-Logs unterdrückt — LOG zeigt nur noch relevante `[INFO]`-Zeilen

## [0.0.4] - 2026-05-25
- Option `create_nextcloud_db` entfernt — Passwort wird direkt in den App-Optionen gesetzt, einfacher und übersichtlicher

## [0.0.3] - 2026-05-25
- Hostname wird beim Start im LOG ausgegeben (wird für Nextcloud-Migration benötigt)

## [0.0.2] - 2026-05-25
- Zugangsdaten werden zusätzlich in `addon_config/nextcloud_db_credentials.txt` gespeichert (im HA-Dateibrowser einsehbar)

## [0.0.1] - 2026-05-25
- Erste Version: unabhängige MariaDB-Instanz auf Port 3307, parallel zur offiziellen MariaDB-App betreibbar
- Konfigurierbare Datenbanken, Zugangsdaten und Berechtigungen (wie Original)
- Option `create_nextcloud_db`: legt automatisch Nextcloud-Datenbank mit Zufallspasswort an
