# MyPage — Homepage-Baukasten

Eigene Homepage direkt aus Home Assistant heraus betreiben — ohne Design-Kenntnisse. Vom Entwickler-Portfolio über die Vereinsseite bis zur Visitenkarte für Dienstleister.

> 🇬🇧 English version: [README.en.md](README.en.md)

## 🤖 Set it up with your own AI – no Home Assistant needed

> [!TIP]
> **Copy the prompt below into ChatGPT, Claude, Gemini or any other AI assistant.**
> It guides you through the whole Docker installation, one step at a time, in your language.

**What you need first**

- A computer or server that stays on, with **Docker** and **Docker Compose v2** (amd64 or arm64)
- About 400 MB of free memory
- Free ports **17760** (website) and **17761** (admin panel)
- For a public website: your own **domain** and a reverse proxy with HTTPS, or a Cloudflare Tunnel
- An AI assistant, ideally one that can open web pages (otherwise it will ask you to paste the linked files)

**The prompt** (use the copy button in the top right corner of the box)

```text
You are my patient setup assistant. Help me install MyPage with Docker, without Home Assistant.
MyPage is a self-hosted homepage builder with a public website and an admin panel.

HOW TO WORK
- First ask which language I prefer, then use it for everything.
- Give me one step per message with at most one command block. Wait for my result before you continue.
- Before you start, read these files. They are the source of truth and override your own knowledge:
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/mypage/STANDALONE.en.md
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/mypage/docker-compose.yml
- If you cannot open them, say so and ask me to paste them. Never guess options, ports, paths or menu names.
- Assume I am a beginner: say where to type each command and what I should see afterwards.
- Never ask me to send you passwords, tokens or API keys. Remind me to remove them before I paste logs or files.
- Ask me before anything that deletes or overwrites data, opens a port or changes a firewall.

FACTS
- Image: ghcr.io/luckytriple7/mypage:latest. I do not need the source code.
- Port 17760 is the public website, port 17761 is the admin panel. Inside the container these ports are fixed, only the left side of the mapping may change.
- All data is in ./data next to the compose file (mounted to /config).
- On the first start MyPage generates a password for the user "admin". It appears only in the container log, below "Neue Installation".
- Everything else is configured in the admin panel, not in the compose file.

STEPS
1. Ask me: which computer or server and operating system, whether I use plain Docker Compose, Dockge or Portainer, and whether the website should be public and whether I already have a domain and a reverse proxy.
2. Check the requirements: Docker and Docker Compose v2 work, the processor is amd64 or arm64, there is enough free disk space, and the ports are not in use.
3. Create a folder for the stack and put the compose file from the link above into it.
4. Start it with "docker compose up -d" and check that the container becomes healthy.
5. Let me read the generated password from the log myself, sign in at http://<server>:17761, set my own password and turn on two-factor sign-in.
6. If the website should be public: set up HTTPS as described in the guide, then enter the public URL in the admin panel. Expose only the website. Keep the admin panel in my home network or behind a VPN.
7. Show me how to update: "docker compose pull", then "docker compose up -d".
8. Explain the backup: the ZIP from the admin panel does not contain settings.key, so the ./data folder must be backed up as well.

IF SOMETHING FAILS
- Ask for "docker compose ps" and the last 50 log lines first, then find the cause. Do not suggest random fixes or a reinstall.
- "Neue Installation" appears again although I already had content: the volume path is probably wrong. Check the mount before I enter anything.

When everything works, give me a short summary: address, folder, how to update, how to back up.
```

## Features

- 🏠 **Öffentliche Homepage** auf Port 17760 — Profil, Inhaltsbereiche, Social-Links
- 🛠 **Admin-Panel** auf Port 17761 (Login + Brute-Force-Schutz) und über HA-Ingress in der Seitenleiste
- 🧩 **Viele Inhaltsbereiche**: Projekte, Blog, Angebote, Referenzen, Team, Fotoalben, Skills, Zeitleiste, Meldungen, **Countdown**, Veranstaltungen, Linksammlung, FAQ, Standort & Öffnungszeiten
- 📚 **Bibliothek**: Sammlung eigenständiger Markdown-Dokumente mit frei wählbaren Kategorien (Reiseführer, Rezepte, Anleitungen …) unter `/bibliothek` — je Eintrag optional ein **PDF**, entweder hochgeladen oder aus dem Text erzeugt; **Titelbild wahlweise von der KI erzeugen lassen** (Google Gemini, eigener API-Key nötig); Name der Sammlung frei wählbar
- 📄 **Eigene Seiten**: eigenständige Unterseiten (z. B. „Über uns", „Anfahrt") in Markdown (DE/EN) mit eigener Adresse `/seite/<slug>`, optionalem Navi-Eintrag und Entwurfs-Status
- 🧾 **Formular-Baukasten**: frei konfigurierbare Formulare (Anmeldung, Umfrage, Anfrage) mit beliebigen Feldern; Einsendungen im Nachrichten-Tab + Benachrichtigung (E-Mail/Telegram/HA), Honeypot + Captcha
- ↪️ **Weiterleitungen (301/302)** + **Search-Console-Verifizierung** (Google/Bing) im Admin
- 🔒 **Mitglieder-only-Inhalte**: Blog-Beiträge, eigene Seiten, Fotoalben oder ganze Startseiten-Sektionen nur für eingeloggte Mitglieder (Gäste sehen Anriss/Schloss + Login-Aufforderung)
- 🔀 **Freie Reihenfolge & Sichtbarkeit**: Bereiche per Drag & Drop sortieren und einzeln aus-/einblenden (Kopf bleibt oben, Kontakt unten)
- 🐙 **GitHub-Import**: Benutzername eingeben, Repos auswählen, fertig — Beschreibung, Sterne, Sprache und Topics werden übernommen, Sterne stündlich aktualisiert
- 📅 **Termin-/Buchungs-Button** (z. B. Calendly) — siehe [unten](#-buchungskalender--termin-button)
- ❤️ **Unterstützen-Button** (Buy Me a Coffee, Ko-fi, PayPal, Patreon, GitHub Sponsors …) mit automatischem Icon
- 🧭 **Seiten-Assistent**: Fragebogen zum Anklicken (Zielgruppe, Ziele, Stichworte, Stil) mit Live-Vorschau — schlägt passende Abschnitte vor und lässt auf Wunsch die KI die Texte schreiben
- 📊 **KI-Analyse und Marktanalyse**: Die KI prüft die Seite wie ein Berater; die Marktanalyse sucht im Netz nach Anbietern mit ähnlichen Leistungen im Umkreis und vergleicht Angebote und Preise (mit Quellen)
- 🎨 **Design**: Akzentfarbe, Hell/Dunkel, Layout, Schriftart (inkl. eigenem Font-Upload), eigenes CSS — plus **Design-Vorlagen** (1-Klick-Stile wie „Elegant Dunkel", „Hell & Clean", „Verspielt")
- 🌍 **Zweisprachig** (DE/EN) mit optionaler Auto-Übersetzung; Besucher können umschalten
- 👁 **Besucherzähler & Statistik**: Aufrufe, eindeutige Besucher, Länder, Browser, Referrer
- 📷 **Fotoalben** mit Diashow, Wasserzeichen und Bild-Zoom; **Bild-Galerien** in Blog-Beiträgen
- 📝 **Blog** mit Volltextsuche, Schlagwörtern (Tags), **Newsletter-Abo** (Double-Opt-in), **Teilen-Buttons** (datenschutzfreundlich) und — optional — **Kommentaren & Emoji-Reaktionen** für Mitglieder (moderierbar)
- 🔒 **Mitglieder-Bereich**: passwortgeschützter Dateibereich pro Benutzer (optional auf SMB-Share), optionale **Selbst-Registrierung** (E-Mail-Bestätigung + Admin-Freigabe), **Self-Service-Passwort-Reset** und je Mitglied **abschaltbare Spiele**
- 📨 **Kontaktformular** mit Spam-Schutz (Honeypot + Captcha + Rate-Limit) und Benachrichtigung per Telegram/E-Mail sowie **Home Assistant**
- 🧭 **Navigationsleiste** im Kopf mit Sprungmarken zu den vorhandenen Bereichen
- 📈 **Home-Assistant-Sensoren & -Benachrichtigungen**, RSS, PWA, SEO (Sitemap/robots.txt), Backup, **frühere Stände zum Zurückholen** & statischer Export

## Schnellstart

1. Add-on installieren und starten
2. In den Add-on-Optionen `username` und `password` setzen (alles Weitere im Admin-Panel unter **Einstellungen**)
3. Admin-Panel öffnen (Seitenleiste oder `http://<host>:17761`)
4. Profil ausfüllen, Inhalte pflegen, Design wählen
5. Öffentliche Seite läuft auf `http://<host>:17760` — z. B. über einen Cloudflare Tunnel veröffentlichen

> **Tipp:** Nur Port 17760 nach außen freigeben. Das Admin-Panel (17761) bleibt am besten im lokalen Netz bzw. hinter HA.

Die vollständige Dokumentation aller Optionen und Funktionen steht in [DOCS.md](DOCS.md).

> **Ohne Home Assistant?** MyPage läuft auch als reiner Docker-Container (mit `docker compose`) — Anleitung: [STANDALONE.md](STANDALONE.md).

## Inhaltsbereiche anordnen & ausblenden

Im Admin-Panel unter **Inhalt** liegt jeder Bereich als einklappbare Karte vor:

- **Reihenfolge ändern:** Am Griff (⠿) links per **Drag & Drop** verschieben — auf Maus **und** Touch. Die Startseite übernimmt die Reihenfolge sofort.
- **Aus-/Einblenden:** Mit dem **Auge-Symbol** blendest du einen Bereich von der Startseite aus. Der **Inhalt bleibt erhalten** und kann jederzeit wieder eingeblendet werden. Ausgeblendete Bereiche verschwinden auch aus der Navigationsleiste.
- Der **Kopfbereich** (Profil/Bild) bleibt immer ganz oben, das **Kontaktformular** immer ganz unten.
- Auch **Projekte**, **Blog** und **Bibliothek** lassen sich positionieren (bearbeitet werden sie in ihren eigenen Tabs).

## 📅 Buchungskalender / Termin-Button

MyPage bringt **keinen eigenen Kalender** mit, sondern verlinkt auf einen **externen Buchungsdienst deiner Wahl** — ideal für Coaches, Berater, Handwerker, Friseure usw. So richtest du es ein:

1. **Buchungslink erstellen** bei einem Dienst deiner Wahl, z. B.:
   - [Calendly](https://calendly.com) — `https://calendly.com/deinname/30min`
   - [Cal.com](https://cal.com) — `https://cal.com/deinname`
   - Microsoft Bookings, TidyCal, SimplyBook.me, Acuity … (jeder öffentliche Buchungslink funktioniert)
2. Im Admin-Panel **→ Tab Design** das Feld **„Termin-/Buchungs-Link"** mit dieser URL füllen.
3. Optional: Feld **„Beschriftung Buchungs-Button"** anpassen (Standard: *Termin buchen* / *Book appointment*).
4. **Speichern.**

Ergebnis: Oben im Kopfbereich der Startseite erscheint ein Button mit **Kalender-Symbol** (neben dem Unterstützen-Button). Ein Klick öffnet den Buchungsdienst in einem **neuen Tab**.

- Ist **kein Link** gesetzt, erscheint **kein Button**.
- Der Link muss mit `http://` oder `https://` beginnen, sonst wird er verworfen.
- **Datenschutz:** Es wird nichts vorab geladen — erst der Klick öffnet die externe Buchungsseite. Wenn du den Dienst nutzt, gehört ein Hinweis darauf in deine Datenschutzerklärung (der Anbieter verarbeitet die Termindaten).

## Eigenes CSS — Beispiele

Im Design-Tab gibt es das Feld **„Eigenes CSS"**. Dort eingetragene Regeln werden
**nach** dem Standard-Design eingebunden und überschreiben es gezielt — so passt du
das Aussehen an, ohne das Grunddesign zu zerstören. Aufbau: `Auswahl { Eigenschaft: Wert; }`.

> **Klassennamen finden:** Auf der öffentlichen Seite **F12** drücken → Rechtsklick auf
> ein Element → „Untersuchen". Dort steht der Name, den du im CSS ansprichst.
> Ungültiges CSS wird vom Browser ignoriert — die Seite geht also nicht kaputt.

```css
/* Hero-Überschrift größer und mit Buchstabenabstand */
.hero h1 { font-size: 2.6rem; letter-spacing: 1px; }

/* Projekt- und Album-Karten stärker abrunden, mit Schatten */
.card, .album-card { border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,.2); }

/* Mehr Abstand über jeder Abschnitts-Überschrift */
.section-title { margin-top: 48px; }

/* Skills-Chips in der Akzentfarbe füllen */
.skill { background: var(--accent); color: #fff; border-color: var(--accent); }

/* Avatar eckig statt rund */
.avatar { border-radius: 12px; }

/* Tagline kursiv */
.tagline { font-style: italic; }

/* Projektkarten beim Überfahren stärker anheben */
.card:hover { transform: translateY(-6px); }
```

**Design-Variablen** (passen sich automatisch an Hell/Dunkel an) kannst du verwenden:
`var(--accent)` (Akzentfarbe), `var(--text)`, `var(--muted)`, `var(--surf)` (Kartenhintergrund),
`var(--bg)` (Seitenhintergrund), `var(--border)`.

Aus Sicherheitsgründen werden `<`-Zeichen aus dem Feld entfernt — es ist also
ausschließlich CSS möglich, kein HTML/Script.

## Lizenz

Der Quelltext dieses Add-ons steht unter der MIT-Lizenz. Die Länder-Erkennung in der
Statistik nutzt zusätzlich die Liste **DB-IP Lite** (CC BY 4.0):
*IP Geolocation by DB-IP — <https://db-ip.com>*. Einzelheiten in [LICENSE.md](LICENSE.md).
