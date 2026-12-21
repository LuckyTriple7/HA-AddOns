# NetToolbox

**Netzwerk- und Mail-Diagnose für Home Assistant** · [English](README.en.md)

DNS-Abfragen, Propagationscheck, Reverse-DNS, DNSSEC und ein vollständiger
Mail-Gesundheitscheck (SPF/DKIM/DMARC/MTA-STS/TLS-RPT/BIMI). Die Prüfungen fragen
DNS-, Mail- und Webserver direkt ab, ohne Umweg über einen Prüfdienst. Fremde Dienste
nutzen nur der IP-Lookup (ip-api.com), die Subdomain-Suche (api.ctlogs.dev) und, falls
eingerichtet, die Domain-Verfügbarkeit (Cloudflare). Sie erfahren dabei nur die
abgefragte IP oder Domain.

## 🤖 Set it up with your own AI – no Home Assistant needed

> [!TIP]
> **Copy the prompt below into ChatGPT, Claude, Gemini or any other AI assistant.**
> It guides you through the whole Docker installation, one step at a time, in your language.

**What you need first**

- A computer or server that stays on, with **Docker** and **Docker Compose v2** (amd64 or arm64)
- Free port **17798**
- Only for access from the internet: a **domain** and a reverse proxy with HTTPS
- An AI assistant, ideally one that can open web pages (otherwise it will ask you to paste the linked files)

**The prompt** (use the copy button in the top right corner of the box)

```text
You are my patient setup assistant. Help me install NetToolbox with Docker, without Home Assistant.
NetToolbox is a self-hosted web tool for network, DNS, website and mail diagnostics.

HOW TO WORK
- First ask which language I prefer, then use it for everything.
- Give me one step per message with at most one command block. Wait for my result before you continue.
- Before you start, read these files. They are the source of truth and override your own knowledge:
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/nettoolbox/README.en.md
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/nettoolbox/docker-compose.yml
- If you cannot open them, say so and ask me to paste them. Never guess options, ports, paths or menu names.
- Assume I am a beginner: say where to type each command and what I should see afterwards.
- Never ask me to send you passwords, tokens or API keys. Remind me to remove them before I paste logs or files.
- Ask me before anything that deletes or overwrites data, opens a port or changes a firewall.

FACTS
- Image: ghcr.io/luckytriple7/nettoolbox:latest. I do not need the source code.
- The web interface runs on port 17798. Inside the container the port is fixed, only the left side of the mapping may change.
- All data is in ./data next to the compose file.
- On the first start NetToolbox creates ./data/options.json with a random password for the user "admin". The password is only in this file, never in the log.
- Changes to options.json take effect immediately, without a restart.
- The worker options are optional. Leave them empty unless I run a second instance.

STEPS
1. Ask me: which computer or server and operating system, whether I use plain Docker Compose, Dockge or Portainer, and whether I want to reach it only at home or also from the internet.
2. Check the requirements: Docker and Docker Compose v2 work, the processor is amd64 or arm64, there is enough free disk space, and the ports are not in use.
3. Create a folder for the stack and put the compose file from the link above into it.
4. Start it with "docker compose up -d" and check that the container becomes healthy.
5. Let me read the password from ./data/options.json myself, restrict the file with "chmod 600" (on Linux) and sign in at http://<server>:17798.
6. Only if I want access from the internet: put a reverse proxy with HTTPS in front and enter its address in the option "trusted_proxies". Never expose port 17798 over plain HTTP.
7. Show me how to update: "docker compose pull", then "docker compose up -d".
8. Explain the backup: copy the ./data folder and store it safely, it contains the password.

IF SOMETHING FAILS
- Ask for "docker compose ps" and the last 50 log lines first, then find the cause. Do not suggest random fixes or a reinstall.
- Sign-in fails: check that ./data/options.json exists and is valid JSON.

When everything works, give me a short summary: address, folder, how to update, how to back up.
```

## Funktionen

- **Gesamtbericht** — eine Domain eingeben, zehn Prüfungen auf einem Blatt, Punktestand für
  acht Kategorien (Domain, DNS, Website, Mail, Sicherheit, SEO, Technik, WordPress — je aus dem
  Score, den die einzelne Prüfung ohnehin schon mitbringt), Export als Markdown

- **DNS** — alle gängigen Record-Typen (inkl. CNAME und SRV am Apex), alle Standard-Typen in
  einem Rutsch, TXT, SOA mit Nameserver-Sync-Check
- **Subdomain-Suche** — alle Namen unter einer Domain, die je in einem öffentlichen
  Zertifikat standen (Certificate Transparency), mit Zertifikatszahl, Zeitraum und
  Live-Auflösung je Name; findet auch längst abgeschaltete Hosts. Läuft ohne
  Anmeldung, ein kostenloser API-Schlüssel ist optional eintragbar.
- **Record-Generatoren** — SPF, DMARC, DKIM, MTA-STS und TLS-RPT direkt aus Eingabefeldern
  bauen, ohne Netzabfrage und ohne Tageskontingent. DKIM erzeugt auf Wunsch ein neues
  2048-Bit-RSA-Schlüsselpaar im Browser-Backend — der private Schlüssel wird nur einmalig
  angezeigt, nie gespeichert.
- **WordPress-Härtung** — erkennt eine Installation und prüft Version gegen die aktuelle
  Veröffentlichung, offene Backup-Dateien der Konfiguration, xmlrpc.php, Benutzernamen über
  die REST-API und Verzeichnis-Auflistung — mit eigenem 0–100-Punktestand
- **Mail-Gesundheit** — SPF (inklusive Lookup-Zähler und Include-Kette), DKIM (Schlüsselstärke,
  Selektoren werden geraten), DMARC (Richtlinie, Berichtsadressen, Fremd-Domain-Autorisierung),
  MTA-STS (Policy gegen echte MX-Einträge geprüft), TLS-RPT, BIMI — mit eigenem 0–100-Punktestand
- **Propagation** — dieselbe Abfrage gegen acht öffentliche Resolver gleichzeitig
- **DNS-Momentaufnahme** — Zonenstand festhalten und später gegen jetzt oder eine zweite
  Aufnahme vergleichen; zeigt, was sich seit einem Umzug geändert hat
- **Reverse-DNS / MX** — PTR mit Vorwärts-Abgleich, MX-Server mit Adressen und Reverse-Namen
- **Sperrlisten** — eine IP gegen 15 öffentliche DNSBL/RBL parallel geprüft, mit Begründungstext
- **SSL/TLS** — Zertifikatskette (inkl. fehlendem Zwischenzertifikat), Ablaufdatum,
  Hostname-Abdeckung, ausgehandelte TLS-Version, CAA gegen den tatsächlichen Aussteller
- **DANE/TLSA** — TLSA-Einträge der MX-Server gegen deren echtes Zertifikat, samt DNSSEC-Lage
- **Whois/RDAP** — Registrar, Registrierungs-/Ablaufdatum, Nameserver; RDAP zuerst, WHOIS-Fallback für Endungen ohne RDAP (z. B. .de)
- **Domain-Verfügbarkeit** — über das eigene Cloudflare-Konto (Registrar-API, mit Registrierungs-
  und Verlängerungspreis), verlässlicher als WHOIS-„kein Treffer“; zwölf Endungen als Auswahl,
  Suchfeld über IANAs komplette TLD-Liste (täglich aktualisiert, nicht ins Image gebacken) für
  beliebige weitere, bis zu 20 auf einmal — eine erfundene Endung wird schon im Browser abgelehnt.
  Für jede Endung, die Cloudflare nicht führt (z. B. .de, .eu, .it — verkauft Cloudflare gar
  nicht), greift automatisch dieselbe RDAP/WHOIS-Kette wie im Whois-Tab, live pro Endung
  nachgeschlagen statt einer festen Tabelle; ohne Cloudflare-Konto läuft diese Kette für alle
  Endungen. Cloudflare-Konto-ID + API-Token in den Einstellungen (nur Leserecht nötig) machen es
  zuverlässiger und ergänzen den Preis
- **HTTP-Header** — Weiterleitungskette, Security-Header, HTTP/3-Ankündigung (Alt-Svc)
- **Bot-/Crawler-Schutz-Test** — ruft eine Seite unter wählbarer Kennung ab (Standard, Browser
  zum Vergleich, Googlebot, Bingbot, GPTBot, ClaudeBot, CCBot, eigener User-Agent) und prüft die
  Antwort auf bekannte Schutzsysteme: Anubis (Proof-of-Work, live gegen dessen eigene Beispielseite
  bestätigt), Cloudflares JS-Challenge, plus einige bekannte WAF-Sperrseiten. Ohne Browser, ohne
  Challenge zu lösen — sieht genau das, was ein echter Crawler auch sähe
- **SEO-Check** — Titel, Description, Überschriften, Canonical, Open Graph, JSON-LD, Bilder
  ohne Alternativtext, robots.txt, Sitemap, Mixed Content — mit eigenem 0–100-Punktestand
- **Technik-Erkennung** — womit eine Seite gebaut ist: CMS, Shop, Framework, JavaScript- und
  CSS-Bibliotheken, Webserver, CDN/WAF, Mess- und Vermarktungsdienste, Einwilligungslösung,
  Bezahl- und Support-Werkzeuge, dazu die DNS-Seite (Nameserver-Anbieter, Mail-Anbieter,
  Dienste laut SPF). Jeder Treffer nennt seine Fundstelle (Header, Cookie, Meta-Angabe,
  eingebundene Datei) und wie sicher er ist. Beurteilt wird nur die ausgelieferte Antwort —
  Technik, die erst JavaScript im Browser nachlädt, bleibt unsichtbar, und Historie oder
  Marktanteile wie bei kostenpflichtigen Diensten gibt es hier nicht.
  - **Cookies und fremde Hosts**: welche Cookies die Antwort setzt (Lebensdauer, Secure,
    HttpOnly, SameSite, Geltungsbereich — nie der Wert selbst) und von welchen fremden Hosts
    die Seite nachlädt. Auch hier nur, was der Server schickt: was JavaScript später im
    Browser setzt, steht in keinem Header.
  - Mitgeliefert sind 169 eigene Fingerabdrücke (MIT, wie das Add-on). In den **Einstellungen**
    lässt sich zusätzlich der weitergepflegte Gemeinschafts-Datensatz (ehemals Wappalyzer,
    **GPL-3.0**) anfordern: rund 5000 Techniken, etwa 3 MB Abruf, rund 1 MB im Datenordner.
    Er wird bewusst **nicht mitgeliefert**, sondern von der eigenen Instanz geladen — die
    Lizenz steht neben dem Schalter, wöchentliche Aktualisierung ist abschaltbar, und ein
    Klick löscht die Daten wieder.
- **Mail-Kopf-Analyse** — Kopf einer empfangenen Mail einfügen: Received-Kette mit
  Verzögerung je Sprung, SPF/DKIM/DMARC-Urteil der Gegenseite, Ausrichtungsprüfung
- **SMTP** — Domain genügt, der Mailserver wird über den MX-Eintrag selbst ermittelt; Banner,
  EHLO-Fähigkeiten, STARTTLS, Offene-Relais-Test (liefert nie tatsächlich Mail aus)
- **Anbieter-/Software-Erkennung** — Betreiber aus den MX-Namen (Microsoft 365, Google, IONOS, STRATO …), MTA-Software aus dem SMTP-Banner (Postfix, Exim, Exchange …)
- **HTTP/3 (QUIC)** — echter Handschlag über UDP/443, nicht nur die Alt-Svc-Ankündigung
- **Ping / Traceroute** — über die System-Werkzeuge im Container
- **Portcheck** — 20 bekannte Dienste oder eigene Ports und Bereiche, unterscheidet offen / geschlossen / gefiltert;
  dazu ein IPv4/IPv6-Vergleich, der einseitige Ausfälle sichtbar macht (abschaltbar)
- **IP-Lookup** — Standort, Anbieter und AS-Nummer einer IP (ip-api.com), inkl. eigener öffentlicher IP;
  bei einer Domain zusätzlich der Hoster: Webserver (oder das CDN davor), DNS- und Mail-Anbieter
- **DNSSEC** — DS/DNSKEY-Status, ob der Resolver die Antwort validiert (AD-Flag)
- **Monitoring** — Domains/IPs automatisch im gewählten Abstand prüfen (TLS-Ablauf, Sperrlisten,
  Mail-Gesundheit), Benachrichtigung per Mail oder Telegram bei Zustandswechsel; SMTP/Telegram
  über das Zahnradsymbol im Header eingerichtet, nicht über die Add-on-Optionen
- **Root-Server-Worker** *(optional)* — eine Heim-Instanz kann ihre Prüfungen an eine zweite
  Instanz auf einem Root-Server durchreichen, wo Port 25 offen ist und Sperrlisten antworten.
  Wer NetToolbox ohnehin auf dem Root-Server betreibt, braucht das nicht — siehe
  [Brauche ich den Root-Server-Worker?](#brauche-ich-den-root-server-worker)
- **Home-Assistant-Entitäten** — jeder Wächter als Sensor (`sensor.nettoolbox_<name>`) plus
  Sammelsensoren, damit Zustände auf Dashboards und in Automationen nutzbar sind
- **Benutzerkonten** *(außerhalb von Ingress)* — der Betreiber legt weitere Konten an, jedes
  mit eigenem Kennwort und eigenem Verlauf. Das Startkennwort kommt per Willkommensmail und
  muss bei der ersten Anmeldung gewechselt werden; sperren, löschen und zurücksetzen geht
  jederzeit. Einstellungen und Wächter bleiben dem Betreiber vorbehalten. Über Ingress ist
  immer der Betreiber angemeldet — Home Assistant hat dort schon angemeldet.
  - **Module je Konto freischalten** — welche Reiter jemand benutzen darf, wird pro Konto
    gesetzt; Gesperrtes erscheint nicht und wird auch serverseitig abgewiesen.
  - **Tageskontingent je Konto** — z. B. 10 Abfragen am Tag über alle freigeschalteten
    Module, ein Gesamtbericht zählt als eine. 0 heißt unbegrenzt.
  - **Protokoll je Konto** — der Betreiber sieht, wer was geprüft hat, und kann es löschen.
  - Die Willkommensmail enthält einen **Anmeldelink**. Wer Konten über Home Assistant
    anlegt, trägt die öffentliche Adresse einmal in den Einstellungen ein — die
    Ingress-Adresse führt zu keiner Anmeldeseite.
- **Anmeldeschutz außerhalb von Ingress** — nach 5 Fehlversuchen in 10 Minuten wird die IP
  für 15 Minuten gesperrt; die Sperre überlebt einen Neustart des Add-ons. Auf Wunsch meldet
  NetToolbox jede Sperre und/oder jede erfolgreiche Anmeldung, je Ereignis einzeln über Mail
  und/oder Telegram (Einstellungen → *Anmeldung*). Die Meldung nennt die aufgerufene Adresse
  und die IP des Aufrufers. Über Ingress greift nichts davon — dort meldet Home Assistant
  selbst an.
- **Konsole** (Terminal-Symbol im Kopf, nur für Verwalter) — zeigt live mit, was das
  Add-on gerade tut: jede Prüfung mit Ziel, Stufe und Dauer, jeden Monitor-Lauf, jeden
  Fehlschlag. Der Schalter *Details* hängt zusätzlich jede DNS-Abfrage und jeden
  HTTP-Abruf an — ohne Neustart, für die Fehlersuche am laufenden Add-on.
- Verlauf, Rate-Limit, Dark/Light · DE/EN · HA Ingress

## Schnellstart

1. Add-on installieren, `password` in den Optionen ändern
2. Fertig — alle Prüfungen laufen sofort. Die Worker-Optionen sind **optional** und werden
   nur in dem Sonderfall gebraucht, den der nächste Abschnitt beschreibt.

## Ports

| Port | Funktion |
|------|----------|
| 17798 | NetToolbox Web-UI (direkt, Anmeldung erforderlich) |

Steht ein Reverse Proxy vor Port 17798, dessen Adresse in der Option `trusted_proxies`
eintragen. Nur dann zählt die Besucheradresse aus `X-Forwarded-For` für die Login-Sperre.

## Brauche ich den Root-Server-Worker?

Kurze Antwort: **meistens nicht.** Der Worker löst genau ein Problem, und zwar das eines
gewöhnlichen Heimanschlusses:

- **Port 25 ausgehend gesperrt** — die meisten Provider sperren ihn, SMTP-Tests sind dann
  unmöglich.
- **Sperrlisten antworten nicht** — Spamhaus und andere DNSBL beantworten Abfragen von
  Consumer-IPs und großen öffentlichen Resolvern oft gar nicht.

Steht ein Root-Server mit fester IPv4 und offenem Port 25 zur Verfügung, kann eine zweite
NetToolbox-Instanz dort die Prüfungen übernehmen — die Heim-Instanz fragt, der Root-Server führt
aus.

**Die Entscheidung in einem Satz:**

| Aufbau | Was einzutragen ist |
|--------|---------------------|
| Nur eine Instanz, egal wo (auch direkt auf dem Root-Server) | **nichts.** Alle `worker_*`-Optionen leer bzw. `false` lassen — die Statusanzeige steht auf „Lokal", und das ist der gewünschte Zustand |
| Heim-Instanz **und** eine zweite auf dem Root-Server | beide Seiten eintragen, siehe unten |

Wer NetToolbox ohnehin direkt auf dem Root-Server betreibt, prüft bereits von genau der Leitung
aus, um die es geht. Es gibt dann nichts weiterzureichen.

### Einrichtung, wenn beide Instanzen laufen

Der Token ist der einzige Zugangsschutz, deshalb muss er auf **beiden** Seiten stehen. Ohne
`worker_enabled` sind die Endpunkte `/worker/info` und `/worker/probe` abgeschaltet und
antworten mit `worker_disabled` — der Client bekommt dann nur einen Fehler.

**1. Auf dem Root-Server** (die Instanz, die die Arbeit macht):

```json
"worker_enabled": true,
"worker_token": "<Ausgabe von: openssl rand -hex 32>"
```

**2. Zuhause im Home-Assistant-Add-on** (die Instanz, die fragt) unter *Einstellungen → Add-ons
→ NetToolbox → Konfiguration*:

| Option | Wert |
|--------|------|
| `worker_url` | Basisadresse des Root-Servers **ohne Pfad**, z. B. `https://nettoolbox.example.com` |
| `worker_token` | derselbe Zufallswert wie oben |
| `worker_tls_verify` | `true` lassen, solange ein echtes Zertifikat vorhanden ist |
| `worker_enabled` | bleibt hier `false` — die Heim-Instanz ist Client, nicht Worker |

Die Statusanzeige im Kopf zeigt danach „Worker verbunden" (zuhause) beziehungsweise
„Worker-Modus" (auf dem Root-Server).

> **Sicherheit:** Der Token geht als Kopfzeile `X-Nettoolbox-Token` bei jeder Anfrage mit. Über
> reines `http://` läuft er im Klartext durchs Internet, und wer ihn hat, kann den Root-Server
> als Scanner benutzen. Den Worker deshalb hinter einen Reverse-Proxy mit TLS stellen, statt
> Port 17798 offen ins Netz zu hängen.

## Standalone (ohne Home Assistant, z. B. mit Dockge)

Dasselbe Image läuft auch ohne Supervisor — siehe [docker-compose.yml](docker-compose.yml):

```sh
docker compose up -d
```

Beim ersten Start legt NetToolbox `data/options.json` selbst an, mit einem zufällig erzeugten
Passwort für den Benutzer `admin`. **Dieses Passwort steht nur in der Datei und niemals im
Protokoll** — Container-Logs sind zu leicht einsehbar und werden zu lange aufbewahrt:

```sh
cat ./data/options.json
```

Alle Optionen aus dem Abschnitt oben werden hier in derselben Datei gesetzt, mit denselben
Namen. Änderungen greifen sofort, ein Neustart ist nicht nötig: die Datei wird bei jeder
Änderung ihres Zeitstempels neu eingelesen.

Da Passwort und Token im Klartext darin stehen: `chmod 600 ./data/options.json`.

### Mit Dockge, Schritt für Schritt

Dockge legt jeden Stack unter `/opt/stacks/<stackname>/` ab. Das `./data`-Volume aus der
Compose-Datei landet damit in `/opt/stacks/nettoolbox/data/`.

1. In Dockge einen neuen Stack `nettoolbox` anlegen und den Inhalt von
   [docker-compose.yml](docker-compose.yml) einfügen, dann **Deploy**.
2. Beim ersten Start entsteht `/opt/stacks/nettoolbox/data/options.json` mit einem zufälligen
   Passwort für `admin`.
3. Diese Datei öffnen — über das **Terminal**, das Dockge zu jedem Stack anbietet (es startet im
   Stack-Verzeichnis auf dem Host), oder per SSH:
   ```sh
   cat /opt/stacks/nettoolbox/data/options.json     # Passwort ablesen
   vi  /opt/stacks/nettoolbox/data/options.json     # bearbeiten
   ```
4. Rechte einschränken, denn Passwort und Token stehen im Klartext darin:
   ```sh
   chmod 600 /opt/stacks/nettoolbox/data/options.json
   ```
5. Anmelden auf `http://<server>:17798` mit `admin` und dem abgelesenen Passwort.

### Worker-Optionen in der options.json setzen

Nur nötig, wenn zusätzlich eine Heim-Instanz existiert, die ihre Prüfungen hierher durchreichen
soll — siehe [Brauche ich den Root-Server-Worker?](#brauche-ich-den-root-server-worker). Diese
Instanz ist dann die **ausführende** Seite:

Zuerst einen Schlüssel erzeugen:

```sh
openssl rand -hex 32
```

Dessen Ausgabe kommt in `worker_token`:

```json
{
  "username": "admin",
  "password": "<dein Passwort>",
  "worker_enabled": true,
  "worker_token": "<die 64 Zeichen von openssl>",
  "worker_url": ""
}
```

`worker_url` bleibt hier leer — die Adresse wird auf der *fragenden* Seite eingetragen, also im
Home-Assistant-Add-on. Speichern genügt, ein Neustart des Stacks ist nicht nötig.

Soll es umgekehrt diese Standalone-Instanz sein, die ihre Prüfungen an einen Worker abgibt,
stehen hier stattdessen `worker_url` und `worker_token`, und `worker_enabled` bleibt `false`.
