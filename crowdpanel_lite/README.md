# CrowdPanel Lite

**CrowdSec-Bedienpanel mit minimalen Rechten** · [English](README.en.md)

Dasselbe Programm wie [CrowdPanel](../crowdpanel/), als eigenes Add-on ohne Zugriff
auf die Home-Assistant-Konfiguration und ohne Core-API. CrowdPanel Lite spricht nur
die lokale CrowdSec-API (LAPI) und deren Prometheus-Endpunkt an und speichert
ausschließlich unter `/data`.

## Was bleibt, was fehlt

| Funktion | CrowdPanel | Lite |
|---|:-:|:-:|
| Sperren ansehen, anlegen, aufheben | ✅ | ✅ |
| Alarme, Verlauf, Alarm-Archiv, Angriffskarte | ✅ | ✅ |
| IP prüfen, Allowlists | ✅ | ✅ |
| Metriken inkl. AppSec und Abrufe je Bouncer | ✅ | ✅ |
| Ingress, PWA, Zwei-Faktor-Anmeldung | ✅ | ✅ |
| Whitelist-Parser (Dateien) | ✅ | – |
| Reiter Hub | ✅ | – |
| Bouncer- und Maschinenliste mit letztem Abruf | ✅ | – |
| Home-Assistant-Sensoren | ✅ | – |

## Rechte

| | CrowdPanel | Lite |
|---|---|---|
| `map: homeassistant_config:ro` | ja | **nein** |
| `homeassistant_api` | ja | **nein** |
| Direkter Port 17797 | an | **aus** (in den Netzwerk-Einstellungen zuschaltbar) |

Beide Add-ons lassen sich nebeneinander installieren; Daten und Optionen teilen sie
nicht. Die Versionsnummer ist immer dieselbe wie bei CrowdPanel.

## Dokumentation

Einrichtung und Unterschiede: **[DOCS.md](DOCS.md)** · alle Reiter und Optionen im
Detail: [CrowdPanel-Doku](../crowdpanel/DOCS.md)
