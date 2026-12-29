# Changelog — MediaGrab


## [1.1.19.1] — 2026-12-29

- Abhängigkeit aktualisiert: pin dependencies

## [1.1.19] — 2026-12-20

### Geändert
- Oberfläche überarbeitet: ruhige Graphit-Töne, Bernstein als einziger Akzent, Abstände auf 4-px-Raster
- Linien-Icons statt Emojis; Formate und Dateiendungen als kleine Mono-Kennzeichen
- Kartentitel ohne Großschrift, Zahlen in Monospace, Datum ohne Sekunden, sichtbarer Tastatur-Fokus
- Fortschrittsbalken animieren über transform statt Breite; Offline-Hinweis blinkt nicht mehr
- Login-Seite in derselben Gestaltung

### Behoben
- Restliche fest verdrahtete deutsche Texte (Format wählen, Plattform/Tag zuweisen, Cookies hochgeladen) übersetzt
- Plattform- und Tag-Namen in Filtern und Dateizeilen werden escaped
- Weiße Schrift auf Gelb bei Tags war schlecht lesbar

## [1.1.18] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [1.1.17] — 2026-12-13

### Geändert
- Rebuild für yt-dlp 2026.12.12


## [1.1.16] — 2026-12-06

### Behoben
- Build-Fehler: ffmpeg-Pin auf 8.1.4-r0 (8.1.3 nicht mehr im Alpine-Repo)

## [1.1.15] — 2026-12-06

### Geändert
- Rebuild für yt-dlp 2026.12.06


## [1.1.14] — 2026-11-24

### Geändert
- Rebuild für yt-dlp 2026.11.23


## [1.1.13] — 2026-10-27

### Geändert
- Rebuild für yt-dlp 2026.10.26


## [1.1.12] — 2026-10-27

- Build: Basis-Image fest auf Alpine 3.24 (`python:3.15-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR

## [1.1.11.1] — 2026-10-26

- Abhängigkeit aktualisiert: python 3.14-alpine → 3.15-alpine

## [1.1.11] — 2026-10-24

- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [1.1.10] — 2026-10-22

### Geändert
- Rebuild für yt-dlp 2026.10.21


## [1.1.9] — 2026-08-20

### Geändert
- Rebuild für yt-dlp 2026.08.19


## [1.1.8] - 2026-08-17

- Doku: `org.opencontainers.image.licenses` im Dockerfile stand auf MIT, obwohl das Image ffmpeg und mutagen unter GPL enthält — korrigiert

## [1.1.7] - 2026-08-17

- Doku: Das Image enthält mit ffmpeg und mutagen Software unter GPL, das Add-on gab bisher keine Lizenz an. Neue `LICENSE.md` listet alle mitgelieferten Bestandteile mit Lizenz und Quelltext-Bezugsquelle

## [1.1.6] — 2026-07-09

### Fixed
- Add-on beendete sich bei jedem Stop/Update mit Exit-Code 137 (SIGKILL statt
  sauberem Stop). Ursache: `Dockerfile` basiert auf reinem `python:3.14-alpine`
  ohne eigenes Init-System, `run.sh` macht den Flask-Prozess per `exec` zu PID 1 —
  ohne eigenen Signal-Handler ignoriert der Kernel bei PID 1 unbehandelte Signale
  wie SIGTERM (Linux-Sonderfall), der Supervisor musste nach Timeout hart killen.
  `init: false` → `init: true` in `config.yaml` (HA Supervisor stellt ein Mini-Init
  als echte PID 1) plus eigener `SIGTERM`-Handler ergänzt (`os._exit(0)` — alle
  Hintergrund-Threads sind daemon, Job-Fortschritt wird laufend per `save_jobs()`
  weggeschrieben, kein Cleanup nötig).

## [1.1.5] — 2026-07-07

### Fixed
- Abgelaufene Session wurde nicht erkannt: Job-Poll (`loadJobs()`) ignorierte 401-Antworten still, Dashboard blieb mit eingefrorener Queue offen statt zum Login weiterzuleiten

## [1.1.4] — 2026-07-05

### Geändert
- Rebuild für yt-dlp 2026.07.04


## [1.1.3.1] - 2026-06-29

Bumps [mutagen](https://github.com/quodlibet/mutagen) from 1.47.0 to 1.48.1.
<details>
<summary>Release notes</summary>
<p><em>Sourced from <a href="https://github.com/quodlibet/mutagen/releases">mutagen's releases</a>.</em></p>
<blockquote>
<h2>release-1.48.1</h2>
<p><a href="https://mutagen.readthedocs.io/en/latest/changelog.html#release-1-48-1">https://mutagen.readthedocs.io/en/latest/changelog.html#release-1-48-1</a></p>
<h2>release-1.48.0</h2>
<p><a href="https://mutagen.readthedocs.io/en/latest/changelog.html#release-1-48-0">https://mutagen.readthedocs.io/en/latest/changelog.html#release-1-48-0</a></p>
</blockquote>
</details>
<details>
<summary>Changelog</summary>
<p><em>Sourced from <a href="https://github.com/quodlibet/mutagen/blob/main/NEWS">mutagen's changelog</a>.</em></p>
<blockquote>
<h2>1.48.1 - 2026-06-25</h2>
<ul>
<li>Revert: <code>ID3: Fix saving ID3v2 comment fields from COMM:desc:lang tags</code>
to fix duplicated COMM frames in some cases. :pr:<code>713</code></li>
</ul>
<p>.. _release-1.48.0:</p>
<h2>1.48.0 - 2026-06-22</h2>
<ul>
<li>Drop Support for Python 3.7, 3.8 and 3.9 :pr:<code>611</code> :pr:<code>657</code> :pr:<code>689</code></li>
<li>ID3: Add <code>salt</code> attribute to APIC frames to allow multiple APIC frames with
identical descriptions :pr:<code>675</code></li>
<li>ID3: Preserve order of APIC frames relative to each other when saving :bug:<code>436</code> :pr:<code>676</code></li>
<li>ID3: Fix reading/writing v1.0 and v1.1 comment/track fields :bug:<code>668</code> :pr:<code>686</code></li>
<li>ID3: Fix saving ID3v2 comment fields from <code>COMM:desc:lang</code> tags :bug:<code>660</code> :pr:<code>709</code></li>
<li>ID3: Consider size of extended header when reading ID3 data :bug:<code>630</code> :pr:<code>631</code></li>
<li>EasyID3: Fix handling of <code>albumartistsort</code> as <code>TSO2</code> with <code>TXXX:ALBUMARTISTSORT</code>
fallback for reading :pr:<code>649</code></li>
<li>MP3: do not fail on non-ASCII lame header version flags :pr:<code>664</code></li>
<li>OggOpus: Provide a bitrate property :bug:<code>475</code> :pr:<code>704</code></li>
<li>MP4: Fall back to parsing length from <code>mvhd</code> if there is no <code>trak</code> info :pr:<code>682</code></li>
<li>MP4: Fix chapter timestamp parsing :bug:<code>639</code> :pr:<code>640</code></li>
<li>OGG: Fix saving files with trailing null bytes :bug:<code>591</code> :pr:<code>674</code></li>
<li>mid3v2: Fix <code>--list-frames-v2.2</code> option :bug:<code>669</code> :pr:<code>683</code></li>
<li>Set <code>__cause__</code> on <code>MutagenError</code> to preserve exception chain :bug:<code>703</code> :pr:<code>710</code></li>
<li>Explicitly define exports with <code>__all__</code> in <code>mutagen/__init__.py</code> :bug:<code>647</code> :pr:<code>696</code></li>
<li>docs: Fix code example for :class:<code>flac.Picture</code> :pr:<code>673</code></li>
<li>docs: Initial :doc:<code>dev/index</code> with implementation notes for ID3 :pr:<code>633</code></li>
<li>Switch from poetry to uv for development :pr:<code>687</code></li>
<li>Changed the default branch from master to main</li>
</ul>
<p>.. _release-1.47.0:</p>
</blockquote>
</details>
<details>
<summary>Commits</summary>
<ul>
<li><a href="https://github.com/quodlibet/mutagen/commit/452190d42ab2092577c77342d49157f8768d796f"><code>452190d</code></a> release</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/4a43d97579eabfac1a72f29449fcdaff4ac34704"><code>4a43d97</code></a> Revert &quot;id3v1: save comment when COMM frame is stored under its HashKey&quot; (<a href="https://redirect.github.com/quodlibet/mutagen/issues/713">#713</a>)</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/485f5328dc513594dc4d314f11a11fa2513b54be"><code>485f532</code></a> release</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/4d2a92f3aa794199f5fbf219ee8be8e6d81ae727"><code>4d2a92f</code></a> wavpack: use WavPackHeaderError in tests, avoid re-export import</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/bdef87ce3654fd351d12131e8e766f648fbd9f1f"><code>bdef87c</code></a> mypy: enable no_implicit_reexport</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/2e6090b18381b4caa493bdd7d8222a026d84cff5"><code>2e6090b</code></a> mypy: fix typing errors in the test suite</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/91d9f9e7a3fa47096965ca90b24615a8abf2b6c1"><code>91d9f9e</code></a> Updated NEWS</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/50576ebfcc186890865690eae6ff34f4cb783a65"><code>50576eb</code></a> Merge pull request <a href="https://redirect.github.com/quodlibet/mutagen/issues/649">#649</a> from antlarr/fix-TSO2</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/5838d71f0e3ec83b8ba762f198b2946c141cc09b"><code>5838d71</code></a> Added missing PR link to NEWS</li>
<li><a href="https://github.com/quodlibet/mutagen/commit/c4ec7c2b19e278a21b03658d8b1636d80e77c0a1"><code>c4ec7c2</code></a> Update NEWS with changes pending for next release</li>
<li>Additional commits viewable in <a href="https://github.com/quodlibet/mutagen/compare/release-1.47.0...release-1.48.1">compare view</a></li>
</ul>
</details>
<br />


[![Dependabot compatibility score](https://dependabot-badges.githubapp.com/badges/compatibility_score?dependency-name=mutagen&package-manager=pip&previous-version=1.47.0&new-version=1.48.1)](https://docs.github.com/en/github/managing-security-vulnerabilities/about-dependabot-security-updates#about-compatibility-scores)

Dependabot will resolve any conflicts with this PR as long as you don't alter it yourself. You can also trigger a rebase manually by commenting `@dependabot rebase`.

[//]: # (dependabot-automerge-start)
[//]: # (dependabot-automerge-end)

---

<details>
<summary>Dependabot commands and options</summary>
<br />

You can trigger Dependabot actions by commenting on this PR:
- `@dependabot rebase` will rebase this PR
- `@dependabot recreate` will recreate this PR, overwriting any edits that have been made to it
- `@dependabot show <dependency name> ignore conditions` will show all of the ignore conditions of the specified dependency
- `@dependabot ignore this major version` will close this PR and stop Dependabot creating any more for this major version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this minor version` will close this PR and stop Dependabot creating any more for this minor version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this dependency` will close this PR and stop Dependabot creating any more for this dependency (unless you reopen the PR or upgrade to it yourself)


</details>


## [1.1.3] — 2026-06-27

### Behoben
- Build-Fehler endgültig gelöst: AtomicParsley existiert nicht als Alpine-Paket. Für MP4/M4A-Cover nutzt yt-dlp bevorzugt die Python-Bibliothek `mutagen` (pure Python, läuft auf amd64 + aarch64) — diese wird jetzt installiert; AtomicParsley entfällt
- MP3-Cover macht weiterhin ffmpeg


## [1.1.2] — 2026-06-27

### Behoben
- Build schlug fehl (`apk add atomicparsley`): Das Alpine-Paket heißt korrekt `AtomicParsley` (Großschreibung, case-sensitiv)


## [1.1.1] — 2026-06-27

### Hinzugefügt
- Auch Video-Downloads (MP4) bekommen jetzt Metadaten, Cover/Poster und Kapitelmarken eingebettet (`--embed-metadata`, `--embed-thumbnail`, `--embed-chapters`)


## [1.1.0] — 2026-06-27

### Hinzugefügt
- MP3- und M4A-Downloads bekommen jetzt automatisch ID3-Tags (`--embed-metadata`: Titel, Künstler/Uploader, Album, Jahr …) und das Vorschaubild als Cover (`--embed-thumbnail`)
- `atomicparsley` im Image ergänzt (für Cover-Einbettung in M4A; MP3 nutzt ffmpeg)


## [1.0.40] — 2026-06-27

### Behoben
- Teilen scheiterte bei MP4-Dateien mit Sonderzeichen/Emojis im Namen (`｜ ？ ：` …) weiterhin mit `NotAllowedError`: Der Dateiname wird für den Share jetzt auf sichere ASCII-Zeichen reduziert (Inhalt/Endung unverändert)
- Fehler-Toast zeigt zur Sicherheit zusätzlich die Dateigröße, falls doch noch ein Fall scheitert


## [1.0.39] — 2026-06-27

### Behoben
- **Teilen scheiterte bei manchen Dateien** mit `NotAllowedError: Permission denied`: Ursache war der MIME-Typ — `/stream` lieferte bei manchen Endungen `application/octet-stream`, das Android Chrome beim Teilen ablehnt
- Beim Teilen wird der File jetzt mit korrektem MIME-Typ aus der Dateiendung gebaut (mp4, m4a, webm, opus, mp3, jpg … )
- Echter Hinweis bei nicht-teilbaren Containern (z. B. `.mkv`): „Dieser Dateityp kann nicht direkt geteilt werden – bitte Download nutzen" (DE/EN)
- Temporäre Teilen-Diagnose (`alert()`) wieder entfernt


## [1.0.38] — 2026-06-27

### Geändert
- Diagnose erweitert: zeigt jetzt zusätzlich `featurePolicy.allowsFeature('web-share')` und den tatsächlichen `Permissions-Policy`-Response-Header, um den web-share-Block zu lokalisieren


## [1.0.37] — 2026-06-27

### Behoben
- Teilen auf Android Chrome warf `NotAllowedError: Permission denied`: Ein beim Datei-Download gescheiterter `share()`-Aufruf blockierte alle weiteren Versuche auf der Seite
- Striktes Zwei-Schritt-Teilen: Erstes Tippen lädt die Datei NUR (kein `share()`), zweites Tippen teilt sofort — so ist der erste echte `share()`-Aufruf garantiert sauber in der User-Aktivierung


## [1.0.36] — 2026-06-27

### Geändert
- Temporäre Diagnose: Bei Teilen-Fehler erscheint ein `alert()` mit Kontext-Infos (Plattform, secureContext, top-level, canShare(files), Fehlername) zur Fehlersuche auf dem Handy


## [1.0.35] — 2026-06-27

### Behoben
- Teilen auf dem Handy schlug mit `NotAllowedError: Permission denied` fehl: Der Datei-Download dauerte länger als das Zeitfenster der User-Aktivierung für die Web Share API
- Neues Zwei-Schritt-Teilen: Beim ersten Tippen wird die Datei geladen (kleine Dateien werden sofort geteilt); ist die Aktivierung beim großen Download abgelaufen, ist die Datei zwischengespeichert und ein erneutes Tippen teilt sofort
- Hinweis-Toast „Datei bereit – zum Teilen erneut tippen" (DE/EN)


## [1.0.34] — 2026-06-27

### Geändert
- Teilen-Button: echter Fehlergrund wird im Toast angezeigt (z. B. `NotAllowedError`), um „Teilen nicht möglich" auf dem Handy zu diagnostizieren
- AbortError (Teilen abgebrochen) zeigt keinen Fehler-Toast mehr und stellt das Icon korrekt wieder her (Bugfix: `orig` → `origHTML`)


## [1.0.33] — 2026-06-10

### Geändert
- Rebuild für yt-dlp 2026.06.09


## [1.0.32] - 2026-06-10

### Fixed
- Teilen-Button: ↗-Text durch korrektes SVG-Share-Icon ersetzt

## [1.0.31] - 2026-06-10

### Added
- Teilen-Button (↗) in der Dateiliste: teilt die Datei direkt per Web Share API an WhatsApp, Telegram usw.
  - Lädt die Datei als Blob und übergibt sie als Anhang (File-Share)
  - Fallback auf URL-Share wenn File-Share nicht unterstützt wird
  - Button nur sichtbar wenn der Browser `navigator.share` unterstützt (mobile/PWA)
  - Während des Ladevorgangs wird der Button deaktiviert und zeigt "…"

## [1.0.30] - 2026-06-09

### Added
- `webui`-Feld in config.yaml: HA zeigt jetzt den Button „Benutzeroberfläche öffnen" — passt sich automatisch an den konfigurierten Host-Port an

## [1.0.29] - 2026-06-09

### Added
- Playlist-Tag: Alle Dateien eines Playlist-Downloads erhalten automatisch den Tag "Playlist" (wenn der Haken "Ganze Playlist" gesetzt war)

## [1.0.28] - 2026-06-09

### Added
- Encoding-Indikator: Während Audio-Konvertierung / Video-Merge zeigt die Queue ein gelb pulsierendes "⚙ Encoding…" statt Geschwindigkeit/ETA
- Playlist-Fortschritt: Download-Queue zeigt "📋 X / Y" für die aktuelle Position in einer Playlist
- Dateiliste aktualisiert sich automatisch nach jedem abgeschlossenen Playlist-Item (nicht erst am Ende)

## [1.0.27] - 2026-06-09

### Fixed
- `mobile-web-app-capable` Meta-Tag ergänzt (Deprecation-Warnung im Browser behoben)

## [1.0.26.1] - 2026-06-08

Bump python from 3.11-alpine to 3.14-alpine


## [1.0.25] — 2026-06-08

### Security
- Open Redirect: `_safe_next()` gibt jetzt via `urlunsplit` zurück (Taint-Kette unterbrochen, CodeQL MEDIUM #36)
- Open Redirect: Neues `_allowed_next()` mit Allowlist `{'/'}` für Login-`next`-Parameter (CodeQL MEDIUM #37)
- Login-Route nutzt jetzt `_allowed_next` statt `_safe_next` (beide POST- und GET-Pfade)

## [1.0.24] — 2026-06-08

### Security
- Open Redirect: `_safe_next()` robuster — `isinstance`-Check, `strip()`, `//`-Präfix-Schutz, `urlsplit` statt `urlparse` (CodeQL MEDIUM #36, #37, #131)
- Open Redirect: `set_lang()` Referrer via `urlsplit`/`urlunsplit` auf Pfad/Query/Fragment reduziert vor Übergabe an `_safe_next()` (CodeQL MEDIUM #37)

## [1.0.23] — 2026-06-08

### Security
- Open Redirect: `_safe_next()` via `urlparse` verstärkt — Schema/Netloc-Prüfung statt reinem `/`-Check (CodeQL MEDIUM #36, #37, #131)

## [1.0.22] — 2026-06-08

### Security
- Cookie Injection: `cookie_lang` aus Literal statt URL-Parameter in `set_lang()` — Taint-Kette unterbrochen (CodeQL MEDIUM #50)

## [1.0.21] — 2026-06-08

### Security
- Command Injection: `cmd.append(url)` → `cmd += ['--', url]` in `_build_cmd`
- Information Exposure: `str(e)` in api_info, api_ytdlp_version, api_ytdlp_update durch `'internal error'` + `log.exception()` ersetzt (durch v1.0.2-Revert wieder reingerutscht)

## [1.0.20] — 2026-06-08

### Security
- Uncontrolled command line: URL-Kanonisierung via `urlsplit` vor yt-dlp — blockiert Credentials, Fragments und Control-Chars; übergibt nur `canonical_url` (CodeQL #757)

## [1.0.19] — 2026-06-08

### Security
- Uncontrolled command line: `cmd.append(url)` → `cmd += ['--', url]` in `api_info` — `--` trennt Flags von URL-Argument (CodeQL CRITICAL #756)

## [1.0.18] — 2026-06-08

### Changed
- `_safe_media_path()`: `secure_filename()`-Check entfernt (bricht Unicode-Dateinamen) — Path-basierte Checks bleiben erhalten

## [1.0.17] — 2026-06-08

### Security
- Path Injection: `_safe_media_path()` nutzt jetzt `werkzeug.secure_filename()` als primäre Sanitierung + Path-Checks als Backstop (CodeQL #51–#59)
- Route-Converter `<path:filename>` → `<filename>` für delete/platform/tag — verhindert `/` im URL-Parameter
- `is_file()`-Check vor `unlink()` — verhindert versehentliches Löschen von Verzeichnissen

## [1.0.16] — 2026-06-08

### Security
- SSRF: `_is_safe_external_media_url()` blockiert private/loopback/reserved IPs und localhost vor yt-dlp-Aufruf (`import ipaddress`)
- Path Injection: `_safe_media_path()` prüft absolute Pfade, Trennzeichen und `..` VOR `resolve()` — alle 9 Route-Handler nutzen jetzt diese Funktion (CodeQL HIGH #51–#59)

## [1.0.15] — 2026-06-08

### Security
- Incomplete URL substring sanitization: `_detect_platform()` nutzt jetzt `urlparse().hostname` + `_is_host()`-Helper statt `in url.lower()` — verhindert Bypass durch URLs wie `evil.com/youtube.com` (CodeQL #81)

## [1.0.14] — 2026-06-08

### Security
- Command Injection: URL-Validierung (`urlparse` scheme+netloc) in `api_info` und `api_download` vor yt-dlp-Aufruf (CodeQL HIGH #703)

## [1.0.13] — 2026-06-08

### Security
- Flask 3.0.3 → 3.1.3

### Changed
- Revert auf stabilen Stand v1.0.2 (Security-Fixes v1.0.3–v1.0.12 haben Streams gebrochen)

## [1.0.2] — 2026-06-07
### Added
- Disconnect-Erkennung: `visibilitychange` (Tab/Laptop-Aufklappen), `online`/`offline`-Events, `navigator.onLine`-Check beim Start
- Offline-Banner: abdunkelndes Overlay mit animiertem 📡, lokalisierten Texten (DE/EN) und „Neu laden"-Button

## [1.0.1] — 2026-06-07
### Improved
- **Multi-Tag-Filter**: Plattform- und Custom-Tags in der Dateiliste lassen sich jetzt mehrfach gleichzeitig auswählen (Klick toggelt, mehrere aktiv möglich)

## [1.0.0] — 2026-06-06
### First Stable Release
- **Platform-Tags**: automatische Erkennung (YouTube, TikTok, Instagram, X, Vimeo, SoundCloud, Twitch, Reddit, Dailymotion) + manuell zuweisbar per Klick; eigene Plattformnamen per Freitexteingabe möglich; Plattform-Filter in der Dateiliste
- **Custom-Tags**: freier Texttag pro Datei (gelb); Schnellauswahl aus vorhandenen Tags; unabhängig vom Plattform-Tag
- **Dateikonflikt-Handling**: neue Datei bekommt Zeitstempel-Suffix (`Video_20260606_123456.mp4`), bestehende Datei bleibt unverändert (Tags/Metadaten erhalten)
- **yt-dlp Update-Button**: prüft PyPI auf neue Version vor dem Update; zeigt „Bereits aktuell" wenn keine neuere Version vorhanden
- **PWA Share Format-Picker**: beim Teilen via PWA erscheint Bottom-Sheet mit 7 Format-Buttons statt sofortigem Download
- **In-App Console**: Doppelklick auf „MediaGrab" öffnet draggbares Floating-Window mit yt-dlp-Logs
- Sonderzeichen (Apostrophe etc.) in Dateinamen brechen keine onclick-Handler mehr (escJs-Fix)

## [0.4.1] — 2026-06-06
### Fixed
- Plattform-Picker: Backend lehnte eigene Plattformnamen mit "invalid_platform" ab — Validierung gegen feste Liste entfernt

## [0.4.0] — 2026-06-06
### Added
- Plattform-Picker: Texteingabe für eigene Plattformnamen unterhalb der vordefinierten Buttons — analog zum Custom-Tag-Popup; vorhandener Custom-Wert wird beim Öffnen vorausgefüllt

## [0.3.9] — 2026-06-06
### Added
- PWA Share: Format-Picker Modal erscheint beim Teilen eines Links — 7 Buttons (Bestes Video, 1080p–360p, MP3, M4A); kein automatischer Download mehr direkt nach dem Teilen

## [0.3.8] — 2026-06-06
### Changed
- DE: Download-Button heißt jetzt "Download" statt "Herunterladen"

## [0.3.7] — 2026-06-06
### Fixed
- Apostroph/Sonderzeichen in Dateinamen (z.B. "What's up.mp4") brachen alle onclick-Handler (Play, Delete, Tags) lautlos — escJs() Funktion ergänzt die ' und \ für JS-String-Kontext escaped

## [0.3.6] — 2026-06-06
- Fix: Nur INFO-Logs in Console — Root-StreamHandler auf INFO gesetzt, Root-Logger auf DEBUG; _buf_h (DEBUG) sieht alle Level, HA-Log bleibt bei INFO+. yt-dlp Zeilen immer als DEBUG in Buffer (unabhängig von verbose_log)

## [0.3.5] — 2026-06-06
- Neu: In-App Console (Doppelklick auf "MediaGrab") — draggbares Floating-Window; Python _BufferHandler erfasst alle Log-Aufrufe inkl. yt-dlp Output-Zeilen; GET /api/logs?since=; localStorage-Persistenz

## [0.3.4] — 2026-06-05
### Fixed
- Dateikonflikt: die NEUE Datei bekommt den Zeitstempel (Video_20260605_165031.mp4), die bestehende Datei bleibt unverändert — Tags/Plattform-Metadaten der Originaldatei bleiben erhalten

## [0.3.3] — 2026-06-05
### Fixed
- Dateikonflikt: --force-overwrites entfernt (hatte die Datei überschrieben bevor Umbenennung möglich war)
- Neues Verhalten: yt-dlp meldet "already downloaded" → bestehende Datei wird mit Zeitstempel umbenannt → Download startet automatisch erneut → beide Dateien bleiben erhalten

## [0.3.2] — 2026-06-05
### Improved
- Custom-Tag-Popup zeigt alle bereits verwendeten Tags als Schnellauswahl-Buttons (gelb), analog zu den Plattform-Buttons im Platform-Picker
- Aktiver Tag wird hervorgehoben; Trennlinie vor dem Texteingabefeld

## [0.3.1] — 2026-06-05
### Fixed
- Dateikonflikt: bestehende Datei wird mit Zeitstempel-Suffix umbenannt (z.B. Video_20260605_165031.mp4) statt überschrieben; yt-dlp speichert den neuen Download unter dem Originalnamen
- Nur echte Zieldateien werden umbenannt — temporäre Streams (Video.f137.mp4) werden ignoriert
- yt-dlp Version-Vergleich: PyPI liefert 2026.3.17, yt-dlp binary 2026.03.17 — führende Nullen werden vor Vergleich normalisiert → "Bereits aktuell" wird korrekt erkannt

## [0.3.0] — 2026-06-05
### Fixed
- Dateikonflikt: yt-dlp lud Streams herunter, konnte aber die Zieldatei nicht speichern wenn ein gleichnamiger Dateiname schon existierte — behoben mit --force-overwrites

## [0.2.9] — 2026-06-05
### Fixed
- Custom-Tag-Editor: bestehender Tag wird beim Öffnen vorausgefüllt und selektiert (war leer wirkend durch fehlenden inp.select())

## [0.2.8] — 2026-06-05
### Changed
- Platform-Tag und Custom-Tag sind jetzt getrennte, unabhängige Felder pro Datei
- Platform-Tag (blau): Klick auf ＋ öffnet Plattform-Picker (YouTube, TikTok, …)
- Custom-Tag (gelb): Klick auf ＋ Tag öffnet Texteingabe für freien Tag
- Beide Tags werden gleichzeitig angezeigt; Filter-Buttons zeigen beide Typen
- Neuer API-Endpunkt `/api/file/tag/<filename>` für Custom Tags
- Meta-Datei speichert `platform` und `tag` getrennt

## [0.2.7] — 2026-06-05
### Improved
- yt-dlp Update-Button prüft zuerst PyPI auf neue Version; Update wird nur durchgeführt wenn tatsächlich eine neuere Version verfügbar ist
- Toast "Bereits aktuell: x.x.x" wenn nichts zu tun, "Aktualisiert auf x.x.x" nach echtem Update
- Versions-Cache wird nach Update invalidiert
### Fixed
- Tag-Strings (＋ Tag, ✕ Entfernen, Eigener Tag …) fehlten in Übersetzungen — jetzt in DE/EN Locale-Dateien

## [0.2.6] — 2026-06-05
### Added
- Custom Tags: freie Texteingabe im Plattform-Picker — beliebiger Tag statt nur vordefinierter Plattformen
- Custom Tags erscheinen in Gelb (Plattform-Tags bleiben Blau) zur visuellen Unterscheidung
- Plattform-Filter zeigt auch Custom Tags automatisch an

## [0.2.5] — 2026-06-05
### Fixed
- Plattform-Popover: var(--card) existiert nicht → transparenter Hintergrund, kaum lesbar; auf var(--surf)/var(--surf2) umgestellt
- Popover: stärkerer Schatten, Accent-Border, besserer Kontrast für Dark/Light-Mode

## [0.2.4] — 2026-06-05
### Added
- Plattform-Tag manuell zuweisen oder ändern: Klick auf Badge oder "＋ Tag"-Button öffnet Popover mit allen Plattformen
- "✕ Entfernen" löscht den Tag wieder
- Bestehende Dateien (ohne automatischen Tag) können so nachträglich kategorisiert werden

## [0.2.3] — 2026-06-05
### Added
- Plattform-Filter in der Dateiliste: Filter-Buttons (YouTube, TikTok, Instagram, X, …) erscheinen automatisch wenn Dateien aus verschiedenen Quellen vorhanden sind
- Kleines Plattform-Badge je Datei (z.B. "YouTube") in der Datei-Metazeile
- Plattform wird beim Download in `.mediagrab_meta.json` gespeichert und beim Löschen bereinigt

## [0.2.2] — 2026-06-05
### Fixed
- API-Logging: log.debug() funktionierte nicht (Logger läuft auf INFO) — jetzt verbose_log-Prüfung wie beim yt-dlp-Logging

## [0.2.1] — 2026-06-05
### Fixed
- API `/api/status`: yt-dlp-Version wird 1h gecacht (kein subprocess bei jedem Sensor-Poll mehr)
- API `/api/status`: try-except schützt vor "unavailable" im HA-Sensor bei unerwarteten Fehlern
- API Logging: ungültige Key-Versuche immer als WARNING; erfolgreiche Zugriffe als INFO wenn verbose_log aktiv

## [0.2.0] — 2026-06-05
### Fixed
- Polling-Interval: _pollInterval war im falschen Scope — jetzt global, 500ms greift korrekt bei aktiven Downloads

## [0.1.9] — 2026-06-05
### Improved
- Polling-Interval dynamisch: 500ms bei aktiven Downloads, 2s im Leerlauf

## [0.1.8] — 2026-06-05
### Fixed
- Fortschrittsbalken: --progress-template statt Regex-Parsing — yt-dlp schreibt jetzt ein eigenes sauberes Format (MGPROG|28.3%|2.50MiB/s|00:52) das zuverlässig geparst wird

## [0.1.7] — 2026-06-05
### Fixed
- Temp-Dateien (.part, .ytdl) werden nach Abbruch, Fehler und Add-on-Neustart automatisch gelöscht
- Dateien aktiver Downloads bleiben unangetastet

## [0.1.6] — 2026-06-05
### Fixed
- Fortschrittsbalken Live-Update: for-Iterator durch readline()-Schleife ersetzt (kein interner Read-Ahead-Buffer mehr)
- Progress-Regex robuster: matched jetzt auch "Unknown" Speed/ETA am Download-Anfang

## [0.1.5] — 2026-06-05
### Added
- REST API `/api/status` für HA-Sensoren (gesichert per API-Key)
- 9 Sensor-Werte: aktive/fertige/fehlerhafte Downloads, Dateianzahl, Ordnergröße, freier Speicher, Speicherauslastung, letzte Datei, yt-dlp Version
- API-Key als URL-Parameter oder X-API-Key Header
- DOCS.md: vollständiges YAML-Beispiel für alle Sensoren + Automation-Beispiel

## [0.1.4] — 2026-06-05
### Fixed
- Fortschrittsbalken zeigte nur 0% → 100% (kein Live-Update)
- Ursache: yt-dlp pufferte Ausgabe in Pipe — behoben via PYTHONUNBUFFERED=1

## [0.1.3] — 2026-06-05
### Improved
- Dateiliste: zweizeiliges Layout — Dateiname oben (volle Breite), Größe/Datum/Buttons unten
- Bessere Lesbarkeit auf Mobile und Desktop

## [0.1.2] — 2026-06-05
### Added
- Play-Button (▶) in der Dateiliste für Video- und Audio-Dateien
- Video/Audio-Player öffnet sich als Modal direkt im Browser
- Schließen per ×-Button, Klick auf Hintergrund oder Escape-Taste
- Neuer /stream/-Endpunkt für Inline-Wiedergabe (ohne erzwungenen Download)

## [0.1.1] — 2026-06-05
### Fixed
- URL-Textarea: Resize-Griff rechts unten entfernt

## [0.1.0] — 2026-06-05
### Improved
- Cookies-Anzeige zeigt jetzt die enthaltenen Domains (z.B. "instagram.com, tiktok.com") statt nur die Dateigröße
- Tooltip zeigt Dateigröße und Anzahl Domains beim Hover

## [0.0.9] — 2026-06-05
### Fixed
- Cookies-Upload überschrieb bisherige Cookies — jetzt werden sie zusammengeführt (Instagram + TikTok gleichzeitig möglich)
- Upload-Button heißt nun "Hinzufügen" statt "Hochladen"

## [0.0.8] — 2026-06-05
### Added
- Translations (DE/EN) für alle Optionen in der HA-Konfigurationsoberfläche

## [0.0.7] — 2026-06-05
### Added
- "Cookies verwenden"-Checkbox im Download-Formular (erscheint nur wenn Cookies geladen sind)
- Cookies können pro Download ein- oder ausgeschaltet werden

### Fixed
- Downloads schlugen fehl wenn mehrere/ungültige Cookies hochgeladen wurden

## [0.0.6] — 2026-06-05
### Removed
- PWA-Installationsbanner entfernt (Browser-Favicon ausreichend)

## [0.0.5] — 2026-06-05
### Fixed
- Favicon in Browser-Tab fehlte (link rel="icon" ergänzt)

## [0.0.4] — 2026-06-05
### Added
- Batch-Download: mehrere URLs gleichzeitig (eine pro Zeile)
- Video-Info-Vorschau: Titel, Kanal, Dauer, Thumbnail vor dem Download
- Speicherplatz-Anzeige mit farbiger Fortschrittsleiste
- Datei-Suche und Sortierung (Datum / Name / Größe)
- Cookies-Support für private und altersgeschützte Videos
- yt-dlp manuell updaten per Button
- Queue überlebt Add-on Neustart (Persistenz via /data/jobs.json)
- Auto-Clear Queue konfigurierbar (auto_clear_hours)
- Geschwindigkeitsbegrenzung konfigurierbar (speed_limit)
- Verständliche Fehlermeldungen (Altersschutz, privat, nicht verfügbar, ...)

## [0.0.3] — 2026-06-05
### Added
- "Queue leeren"-Button: entfernt alle fertigen/fehlerhaften/abgebrochenen Jobs auf einmal (laufende Downloads bleiben)

## [0.0.2] — 2026-06-05
### Added
- Web Share Target: URL direkt vom Handy-Teilen-Menü an MediaGrab senden
- PWA-Installation erforderlich; Download startet nach dem Teilen automatisch

## [0.0.1] — 2026-06-05
### Added
- Erstveröffentlichung
- Web-GUI für yt-dlp (YouTube, Vimeo, SoundCloud, TikTok u.v.m.)
- Format-Auswahl: Bestes Video (MP4), 1080p/720p/480p/360p, Audio (MP3/M4A)
- Optionen: Untertitel, Ganze Playlist
- Live Download-Queue mit Fortschrittsbalken, Geschwindigkeit und ETA
- Datei-Browser für /media/mediagrab mit Download & Löschen
- Passwortschutz mit Brute-Force-Schutz (5 Versuche, 15 min Sperre)
- Mehrsprachig: Deutsch & Englisch
- Dark Mode / Light Mode mit System-Persistenz
- PWA-fähig (installierbar als App)
- Speicherort: /media/mediagrab
