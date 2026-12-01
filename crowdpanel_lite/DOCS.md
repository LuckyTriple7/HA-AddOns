# CrowdPanel Lite

CrowdPanel Lite ist [CrowdPanel](https://github.com/LuckyTriple7/HA-AddOns/tree/main/crowdpanel)
mit minimalen Rechten: dasselbe Image, aber ohne Zugriff auf die
Home-Assistant-Konfiguration (`/homeassistant`) und ohne Core-API. Es spricht nur die
lokale CrowdSec-API (LAPI) und deren Prometheus-Endpunkt an und speichert
ausschließlich unter `/data`.

---

## Wann Lite, wann CrowdPanel?

CrowdPanel bindet die Home-Assistant-Konfiguration nur lesend ein, um die
Whitelist-Parser, das Hub-Inventar und die Bouncer-Liste direkt aus den Dateien von
CrowdSec zu lesen, und meldet Sensoren über die Core-API. Auch nur lesend sieht ein
Add-on damit aber die ganze Konfiguration, einschließlich `secrets.yaml` und
`.storage`.

Lite verzichtet darauf. Wer vor allem Sperren verwaltet, Alarme durchsieht und die
Metriken liest, verliert nichts.

| Bleibt | Fehlt |
|---|---|
| Sperren ansehen, anlegen, aufheben | Whitelist-Parser (Dateien) im Reiter Allowlists |
| Alarme, Verlauf, Alarm-Archiv, Angriffskarte | Reiter Hub |
| IP prüfen, Allowlists aus der CrowdSec-Datenbank | Bouncer- und Maschinenliste mit letztem Abruf |
| Metriken inkl. AppSec, LAPI je Bouncer und Maschine | Home-Assistant-Sensoren |
| Ingress, PWA, Zwei-Faktor-Anmeldung | |

Ob ein Bouncer noch abholt, zeigt in Lite der Reiter **Metriken** unter
„LAPI je Bouncer“: Die Zahl der Anfragen steigt, solange er arbeitet.

---

## Einrichtung

Die Schritte sind dieselben wie bei CrowdPanel und dort ausführlich beschrieben
([Einrichtung](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/DOCS.md#einrichtung)).
Kurz:

1. Maschinen-Zugang in CrowdSec anlegen:
   ```sh
   CS=$(docker ps --format '{{.Names}}' | grep -i crowdsec)
   CFG=/config/.storage/crowdsec/config/config.yaml
   PW=$(openssl rand -hex 22)
   docker exec $CS cscli -c $CFG machines add crowdpanel-lite --password "$PW" -f -
   echo "$PW"
   ```
   `-c $CFG` und `-f -` sind beide Pflicht.
2. `lapi_url`, `machine_id` und `machine_password` in den Optionen eintragen.
   `127.0.0.1` funktioniert nur, wenn CrowdSec seine Ports auf dem Host
   veröffentlicht — sonst die Container-Adresse eintragen.
3. Für die Metriken muss CrowdSecs Prometheus-Endpunkt erreichbar sein
   (`prometheus_url`, Vorgabe: Rechner der LAPI-Adresse, Port 6060).
4. Add-on starten und über die Seitenleiste öffnen.

Läuft CrowdPanel schon, kann Lite denselben Maschinen-Zugang benutzen. Ein eigener
Zugang macht in CrowdSec aber sichtbar, welches Add-on eine Sperre angelegt hat.

---

## Zugang

Lite ist ab Werk nur über die Home-Assistant-Seitenleiste (Ingress) erreichbar.
Der direkte Port 17797 ist aus. Wer ihn braucht, trägt ihn im Add-on unter
**Netzwerk** ein — dann gelten `username`, `password` und auf Wunsch die
Zwei-Faktor-Anmeldung, genau wie bei CrowdPanel. Das Standard-Passwort
`changeme123` vorher ändern.

---

## Optionen

Alle Optionen entsprechen denen von CrowdPanel
([Optionen](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/DOCS.md#optionen)).
Es fehlen `whitelist_dir`, `crowdsec_dir`, `crowdsec_db`, `ha_sensors` und
`ha_sensor_interval`, weil Lite diese Quellen nicht erreicht.

---

## Version

Lite benutzt das Image von CrowdPanel und trägt deshalb immer dieselbe
Versionsnummer. Neuerungen stehen im
[CHANGELOG von CrowdPanel](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/CHANGELOG.md).
