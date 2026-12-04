# Backlog — GitPulse

Offene Punkte ohne Zeitplan. Nicht ungefragt anfangen.

## Sicherheit: dieselbe Lücke in anderen Add-ons

Bei GitPulse in 0.6.2 behoben. Gefunden im Repo-Audit vom 04.12.2026, Fix-Muster jeweils wie in `gitpulse/app.py` (`_from_supervisor`, `_default_password`, `ProxyFix(x_for=0)`) samt `gitpulse/tests/test_security.py`.

- **Login-Umgehung per `X-Ingress-Path`** — CrowdPanel (`crowdpanel/app.py`, Port 17797), LogPulse (`logpulse/app.py`, 17795), NetToolbox (`nettoolbox/app.py`, 17798). Ingress-Port gleich LAN-Port, der Header allein schaltet den Login ab. CrowdPanel zuerst: dort lassen sich Sperren löschen
- **CardBoard** (`cardboard/rootfs/app/server.py:266`) — Ingress-Port 17774 ist nicht ins LAN gemappt, aber aus dem `hassio`-Netz für jedes andere Add-on erreichbar. Zusätzlich den Absender `172.30.32.2` verlangen (wie Messenger-Portal 1.2.22)
- **Standardpasswort `secret` wird angenommen** — LogPulse, MediaGrab, SysWatch, TUIWatch
- **Login-Sperre per `X-Forwarded-For`/`CF-Connecting-IP` umgehbar** (`ProxyFix(x_for=1)`) — LogPulse, SysWatch, MediaGrab, CrowdPanel, NetToolbox, Messenger-Portal
- **Nicht atomares JSON-Schreiben** — in LogPulse, SysWatch, MediaGrab, CrowdPanel nicht einzeln geprüft

## Funktionen (zurückgestellt am 24.09.2026)

- **Bot-PRs sammelmergen** — Dependabot und peter-evans-`update/*`-PRs, nur bei grüner CI und `mergeable_state` clean, mit Bestätigungsliste
- **Auto-Merge aktivieren** — GitHub „merge when checks pass“ (GraphQL `enablePullRequestAutoMerge`); das Repo muss es erlauben
- **HA-Sensoren über die Supervisor-API** — offene PRs, rote Workflows, Security-Alerts, Rate-Limit, Tage bis Token-Ablauf
- **Fehlerauszug in Telegram** bei fehlgeschlagenem Workflow — Step-Name und die letzten ~10 Logzeilen
- **Wackelige Workflows erkennen** — grün/rot ohne Codeänderung, dazu Laufzeit-Verlauf
- **`/api/data` nur für das betroffene Repo** aktualisieren statt Voll-Reload

## Oberfläche (Rest aus dem Unslop, 0.6.0–0.6.1)

- Tabs Add-on-Versionen, Branch-Manager, Meine Aktivität und Konsole sind nach dem Umbau nicht visuell geprüft
- Browser-Benachrichtigungen (`_fireBN`) haben Emojis und feste deutsche Texte („Neuer PR“, „Star erhalten“) — auf Übersetzungen umstellen
- Rund 500 Inline-Styles in `templates/index.html`; wiederkehrende Muster in Klassen ziehen, wenn ohnehin an der Stelle gearbeitet wird
