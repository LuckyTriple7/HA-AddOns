# TUIWatch — Reisepreis-Tracker

Verfolgt den Preis konkreter **TUI-Pauschalreisen** über die Zeit und zeigt dir,
ob er **gestiegen oder gefallen** ist — inklusive Preisverlauf-Diagramm.

## 🤖 Set it up with your own AI – no Home Assistant needed

> [!TIP]
> **Copy the prompt below into ChatGPT, Claude, Gemini or any other AI assistant.**
> It guides you through the whole Docker installation, one step at a time, in your language.

**What you need first**

- A computer or server that stays on, with **Docker** and **Docker Compose v2** (amd64 or arm64)
- About 2 GB of free memory (a built-in browser starts when needed)
- Free port **17794**
- Optional: an API key of an AI provider for the AI features (costs money there)
- An AI assistant, ideally one that can open web pages (otherwise it will ask you to paste the linked files)

**The prompt** (use the copy button in the top right corner of the box)

```text
You are my patient setup assistant. Help me install TUIWatch with Docker, without Home Assistant.
TUIWatch is a self-hosted price tracker for TUI package holidays (the interface is in German).

HOW TO WORK
- First ask which language I prefer, then use it for everything.
- Give me one step per message with at most one command block. Wait for my result before you continue.
- Before you start, read these files. They are the source of truth and override your own knowledge:
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/tuiwatch/docker-compose.yml
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/tuiwatch/README.md
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/tuiwatch/DOCS.md
- If you cannot open them, say so and ask me to paste them. Never guess options, ports, paths or menu names.
- Assume I am a beginner: say where to type each command and what I should see afterwards.
- Never ask me to send you passwords, tokens or API keys. Remind me to remove them before I paste logs or files.
- Ask me before anything that deletes or overwrites data, opens a port or changes a firewall.

FACTS
- Image: ghcr.io/luckytriple7/tuiwatch:latest. I do not need the source code.
- The documentation is in German and mostly describes the Home Assistant add-on. Ignore the parts about add-on options, Ingress and sensors.
- The web interface runs on port 17794. It must not be exposed to the internet.
- ./data holds the database, login and settings, ./config holds the automatic backups. Both are next to the compose file.
- The login is in ./data/options.json: {"username": "admin", "password": "...", "session_hours": 24}. Without this file the well-known default admin / secret applies, so the file must exist BEFORE the first start.
- Everything else is configured in the web interface with the gear icon next to "Alle prüfen".
- The image has no time zone database, so names like Europe/Berlin silently become UTC. Keep the TZ value from the compose file, or use the same POSIX notation for another time zone.

STEPS
1. Ask me: which computer or server and operating system, whether I use plain Docker Compose, Dockge or Portainer, and whether I am in the German time zone and want to reach it only at home or also on the road.
2. Check the requirements: Docker and Docker Compose v2 work, the processor is amd64 or arm64, there is enough free disk space, and the ports are not in use.
3. Create a folder for the stack and put the compose file from the link above into it.
4. Help me create ./data/options.json with my own strong password. I type the password myself and do not tell you.
5. Start it with "docker compose up -d", check that the container becomes healthy and let me sign in at http://<server>:17794.
6. Show me how to turn on two-factor sign-in and how to add the first holiday: copy the address of an offer page on tui.com and paste it into TUIWatch.
7. Only if I want access on the road: recommend a VPN. The optional public offer links use a separate port, 17796. Follow the section "Öffentliche Angebots-Links" in DOCS.md for them.
8. Show me how to update: "docker compose pull", then "docker compose up -d".
9. Explain the backup: copy ./data and ./config. The automatic backup ZIP does not contain the encryption key settings.key.

IF SOMETHING FAILS
- Ask for "docker compose ps" and the last 50 log lines first, then find the cause. Do not suggest random fixes or a reinstall.
- The login admin / secret works: options.json is missing or in the wrong folder. Fix this first.

When everything works, give me a short summary: address, folder, how to update, how to back up.
```

## Wie es funktioniert

TUIWatch liest den Preis **direkt aus den offenen TUI-JSON-APIs** (schnell und
robust). Es ermittelt die **günstigste konkrete Angebotskarte** — den buchbaren
„Günstigster Preis" inkl. **Flugdetails** (Hin-/Rückflug), Zimmer und
**Verfügbarkeit**, passend zu deiner Suche (Datum, Personen, Zimmer, Abflughafen).
Fällt eine API aus, schaltet TUIWatch automatisch auf das langsamere Auslesen per
**Headless-Browser** um (Fallback). Details: [SCRAPING.md](SCRAPING.md).

## Benutzung

1. Auf [tui.com](https://www.tui.com) die gewünschte Reise mit allen Details suchen
   (Reisezeitraum, Personen, Abflughafen …).
2. Die **Adresszeile (URL)** dieser Angebotsseite kopieren.
3. Im TUIWatch-Web-UI oben einfügen und **Hinzufügen** klicken — optional einen
   eigenen Namen vergeben.
4. TUIWatch prüft den Preis regelmäßig (Standard alle 6 Stunden) und zeigt
   aktuellen Preis, Vergleichspreis, Rabatt, Verlauf und die Veränderung an.

> Getrackt wird immer **genau diese eine Konfiguration**. Für eine andere
> Reisedauer/Belegung einfach eine zweite URL hinzufügen.

## Einstellungen

In der HA-Konfiguration stehen nur noch die Login-Daten:

| Option | Bedeutung |
|---|---|
| `username` / `password` | Login beim Direktzugriff (über Ingress nicht nötig) |
| `session_hours` | Gültigkeit der Anmeldung in Stunden |

Alles andere — Prüfintervall, Benachrichtigungen, Telegram, SMTP, Nextcloud,
KI-Anbieter und -Keys, Zusatzmodule, öffentliche Links, Backup — stellst du seit
**0.104.0** direkt in der Oberfläche ein: **Zahnrad rechts neben „Alle prüfen"**.
Gespeichert wird verschlüsselt in `settings.json`; die bisherigen Werte werden
beim ersten Start automatisch übernommen. Details in [DOCS.md](DOCS.md).

## KI-Fazit (optional)

> ⚠️ Die Anthropic-/Gemini-/Perplexity-API ist **kostenpflichtig** (eigener
> API-Key, eigenes Konto beim jeweiligen Anbieter). Bei jedem KI-Aufruf
> entstehen reale Kosten nach der Preisliste des gewählten Anbieters —
> TUIWatch zeigt geschätzte Kosten pro Aufruf und eine laufende Gesamtsumme
> an, bucht aber selbst nichts ab und kennt dein echtes Guthaben nicht.

Mit hinterlegtem API-Key bewertet Claude (oder wahlweise Gemini/Perplexity,
siehe `ai_provider`) einzelne Suchtreffer ausführlich (Lage, Zimmer, Restaurants,
Pool, Klima zur Reisezeit) oder vergleicht bis zu 5 Hotels nebeneinander —
inkl. Token-/Kosten-Anzeige, PDF-Export und dauerhaftem Verlauf. Zu jedem
Ergebnis lässt sich außerdem eine **Folgefrage** stellen (echte Konversation,
auch nachträglich aus dem Verlauf). Details:
[DOCS.md](DOCS.md#ki-fazit--vergleich--verlauf).

## 🗺️ TripPilot (optional)

Geführter Klick-Fragebogen (Zielregion, Interessen, Budget, Reisezeit,
Wetter, Hotelwünsche, Flug/eigene Anreise u. v. m., inkl. eigenem
Tagesausflug-Modus) — Claude schlägt danach 3 passende Reiseziele plus eine
Alternative und eine Überraschung außerhalb der gewählten Region vor.
Berechnet nebenbei ein persönliches Präferenzprofil („Reise-DNA"), ganz ohne
Zusatzkosten. Prompts für TripPilot, Hotelvergleich und KI-Fazit lassen sich
über **⚙ KI-Prompts** im Footer auch selbst anpassen. Die Fragen selbst sind
frei editierbar — Fragetext, Reihenfolge, Antwortmöglichkeiten und wann eine
Frage erscheint: **Rechtsklick auf „🗺️ TripPilot"** öffnet den Editor, wer
lieber in der Datei arbeitet, nimmt `/config/trippilot/questions.json`. Ein
Add-on-Update überschreibt die Datei nicht.
Details: [DOCS.md](DOCS.md#-trippilot).

## Preiskalender

Der Kalender-Button zeigt den Preis für **jeden Abreisetag** eines Angebots in
einem Monatsraster (Heatmap günstig→teuer) — inklusive **Trend-Ansicht** (welche
Tage seit dem letzten Abruf teurer/günstiger geworden sind), Preisverlauf-
Mini-Diagramm je Tag und einer Liste der größten Bewegungen. Ändert sich ein
bereits bekannter Preis, pulsiert der Kalender-Button und optional kommt eine
Benachrichtigung über HA/Telegram/Wochenüberblick. Ein KI-Button fasst die
Kalenderpreise zusammen und empfiehlt günstige/teure Monate (funktioniert mit
jedem konfigurierten KI-Anbieter). Details: [DOCS.md](DOCS.md#preiskalender).

## Markttrend

Preistrend für **deine** Reisetermine (14-Tage-Fenster + Index seit
Aufzeichnungsbeginn). Breite Basis: einmal pro Tag läuft jede deiner gespeicherten
Suchen erneut, verglichen wird jedes Hotel mit sich selbst vom Vortag (Median über
alle Treffer). Zusätzlich der schmalere Trend aus den eigenen getrackten Angeboten —
der überlebt auch das Löschen einzelner Angebote. Details:
[DOCS.md](DOCS.md#markttrend).

## Saison-Dashboard

Günstigster und teuerster Reisemonat auf einen Blick, über alle Hotels und je Hotel, aus
den gesammelten Preiskalendern (auch von archivierten Angeboten). Gespeicherte Suchen
laufen nach Ablauf für das nächste Reisejahr weiter, so entsteht mit der Zeit ein
Jahresvergleich. Details: [DOCS.md](DOCS.md#saison-dashboard).

## KI-Buchungsscore ("Orakel")

0–100-Score, ob jetzt ein guter Zeitpunkt zum Buchen ist — pro Angebot oder pro
Destination, aus Preisverlauf, Markttrend und (falls vorhanden) Kalender-
Saisonalität berechnet, mit klarer Kennzeichnung Daten vs. Annahme. Details:
[DOCS.md](DOCS.md#ki-buchungsscore-orakel).

## Hinweise

- Ändert TUI seine APIs, erkennt der **API-Selbsttest** das (Ampel im Footer) und
  TUIWatch weicht auf den Browser-Fallback aus. Bricht auch dieser (Layout-Änderung),
  hilft die Neukalibrierung in [SCRAPING.md](SCRAPING.md).
- Bitte ein faires Prüfintervall lassen (nicht im Minutentakt).
- Tipp: Doppelklick auf das **TUIWatch**-Logo öffnet eine Konsole mit den
  Hintergrund-Logs, Rechtsklick zeigt die nächsten Läufe der Hintergrund-Aufgaben.
