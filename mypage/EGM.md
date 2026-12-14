# MyPage Blueprint

EGM-Vertrag (Elephant-and-Goldfish Model) für das Add-on `mypage`. Die Store-Seite bleibt [README.md](./README.md). Diese Datei beschreibt Schnittstellen, Invarianten und Seiteneffekte für Entwickler und Agenten. Jeder Eintrag nennt die Fundstelle als `[datei:symbol]`.

## System Overview

MyPage ist eine Flask-Anwendung mit **zwei App-Objekten in einem Prozess**:

| App | Port | Zweck | Server |
|---|---|---|---|
| `public_app` (`Flask('mypage_public')`) | `PUBLIC_PORT=17760` | öffentliche Seite, Mitgliederbereich, Spiele, Feed, Sitemap | waitress, 8 Threads, Daemon-Thread [app.py:_run_public, _serve] |
| `admin_app` (`Flask('mypage_admin')`) | `ADMIN_PORT=17761` | Verwaltung (`/api/*`), Vorschauen, HA-Ingress | waitress, 8 Threads, Hauptthread [app.py:__main__, _serve] |

Die Logik liegt fast vollständig in `app.py` (~20.500 Zeilen). Ausgelagert sind die reinen Spiel-Engines (`game_*.py`), der Einstellungs-Speicher (`settings.py`), der LiteLLM-Client, der PDF-Import, der Reiseblog-Normalisierer und die Besuchsanalyse. Daten liegen als JSON-Dateien unter `MYPAGE_DATA` (Standard `/config`). Es gibt keine Datenbank.

```
Browser ──► public_app :17760 ──┐
HA-Ingress/LAN ──► admin_app :17761 ──┤──► JSON-Dateien unter _DATA (site.json, users.json, …)
                                      ├──► game_*.py (reine Funktionen auf State-Dicts)
                                      ├──► settings.py (Fernet-verschlüsselte Geheimnisse)
                                      └──► extern: SMTP, Telegram, Gemini, LiteLLM, GitHub,
                                           HA Supervisor, Nominatim, DB-IP/RIR, Bing IndexNow
```

## Local Interface & Invariants

### Start, Umgebung, Pfade

- Umgebungsvariablen: `MYPAGE_BASE` (Standard `/app`), `MYPAGE_DATA` (`/config`), `MYPAGE_OPTIONS` (`/data`), `SUPERVISOR_TOKEN` (setzt `ON_SUPERVISOR`), `MYPAGE_USERFILES` (SMB-Mountpunkt, setzt `SMB_MOUNTED`; ohne ihn liegen Mitgliederdateien unter `_DATA/users/`) [app.py:_BASE, _DATA, _OPTS, ON_SUPERVISOR, USERFILES_BASE]
- Speicherlimit: normalerweise die Option `storage_max_mb` aus `options.json`. `MYPAGE_STORAGE_MAX_MB` überschreibt sie, `settings.json` wird bewusst nicht gelesen [app.py:storage_limit_bytes]
- [run.sh](./run.sh) liest `smb_server`/`smb_share` aus `$MYPAGE_DATA/settings.json` (Fallback `/data/options.json`), exportiert dann `MYPAGE_USERFILES=/mnt/userfiles` und startet `exec python /app/app.py` [run.sh]
- [dev_run.py](./dev_run.py) setzt `MYPAGE_BASE`, `MYPAGE_DATA` und `MYPAGE_OPTIONS` auf `dev_data/`, lädt `../.env` per setdefault und schreibt `dev_data/options.json` (GitHub-Token im Klartext). Danach startet es `app.py` als Kindprozess. Flags `--token` (Standard `$GITHUB_TOKEN`), `--user`, `--password` [dev_run.py:argparse]
- Konfiguration: `load_config()` = Defaults < `options.json` < `settings.json`, gecacht nach mtime [app.py:load_config]
- Beim Start: Sessions laden, `settings_store.migrate`, ggf. `remount_smb`, alte Besuchsdateien löschen, danach Daemon-Threads `_run_public`, `refresh_project_stars`, `_sensor_worker`, `_ha_games_worker`, `_geoip_worker`, `_traffic_worker`, `_smb_watchdog`, `_dm_reminder_worker`, `_weekly_review_worker`, `auto_backup_loop`, `_storage_worker` [app.py:__main__]
- SIGTERM: Log-Puffer, Slot-Jackpot und Traffic werden noch geschrieben, dann `os._exit(0)` [app.py:_handle_sigterm]

### Middleware und Header

- `admin_app`: `_PeerMiddleware` (rohe Peer-IP in `environ['mypage.peer']`) → `_IngressMiddleware` → `ProxyFix(x_for=1, x_proto=1, x_host=1)`. `public_app`: `_PeerMiddleware` → `ProxyFix`, **ohne** Ingress-Schicht [app.py:admin_app.wsgi_app, public_app.wsgi_app]
- `public_app` ist zusätzlich in `TrafficMeter` gewickelt [app.py:TrafficMeter, _run_public]
- before_request (public): `_bot_guard` weist als Erstes gesperrte Scanner und Aufrufe ohne User-Agent (`block_scanners`), KI-Bots (`block_ai_bots`) und russische/chinesische Suchmaschinen (`block_ru_cn_search`) mit leerem 403 ab; gezählt wird im 404-Handler über `_note_attack`. `/robots.txt` bleibt frei [app.py:_bot_guard, _note_attack]
- before_request (public): `_preview_entry` übernimmt das Vorschau-Token aus `?vorschau=` in ein Cookie [app.py:_preview_entry]
- after_request (public): `_security_headers` (CSP nach `csp_mode`: `off` | `report` (Standard) | `on`), `_preview_marks`, `_lang_headers`, `_cache_headers`. Admin: `_admin_headers` [app.py]
- before/after_request beider Apps: `_storage_guard` / `_storage_after` [app.py:_storage_guard]

### Öffentliche Routen (`public_app`)

- Inhalte: `GET /`, `/blog`, `/blog/<pid>`, `/suche`, `/p/<pid>`, `/seite/<slug>`, `/impressum`, `/datenschutz`, `/bibliothek`, `/bibliothek/<slug>`, `/bibliothek/<slug>.pdf`, `/download/<name>`, `/reiseblog`, `/reiseblog/<tslug>`, `/reiseblog/<tslug>/<dslug>`, `GET|POST /formular/<slug>` [app.py:public_index, blog_index, blog_post, site_search_page, project_detail, custom_page, _legal_page, library_*, public_download, travel_*, custom_form*]
- Feeds/Technik: `/feed.xml`, `/sitemap.xml`, `/robots.txt`, `/<key>.txt` (IndexNow), `/manifest.json`, `/sw.js`, `/icon.png`, `/favicon.ico`, `/health`, `/set-lang/<lang>`, `/vorschau-ende` [app.py:rss_feed, sitemap, robots, indexnow_keyfile, manifest, service_worker, pwa_icon, favicon, public_health, public_set_lang, preview_end]
- Medien: `/uploads/<path>`, `/album-img/<path>`, `/img/<path>`, `/fonts/<path>`, `/cards/<deck>/<path>` [app.py:public_uploads, album_image, overlay_image, public_fonts, public_cards]
- Interaktion: `GET /contact/captcha`, `POST /contact`, `POST /newsletter/subscribe`, `GET /newsletter/confirm/<sid>/<token>`, `GET /newsletter/unsubscribe/<sid>/<token>`, `POST /api/poll/vote`, `POST /blog/<pid>/comment`, `POST /blog/<pid>/react`, `GET|POST /api/slot` [app.py:contact, newsletter_*, api_poll_vote, blog_comment, blog_react, api_slot]
- Mitgliederbereich: `GET /bereich` (Startseite), dazu `/bereich/...`: `login`, `logout`, `forgot`, `reset/<uid>/<token>`, `register`, `verify/<uid>/<token>`, `profile` (Aktionen `name|dm|lang|directory|avatar|avatar_del|password|delete_account`), `export` (DSGVO-ZIP), `avatar/<uid>`, `verzeichnis`, `upload`, `dl/<name>`, `delete`, Nachrichten `nachrichten`, `nachrichten/<uid>`, `nachrichten/send`, `nachrichten/datei/<mid>`, `nachrichten/del` [app.py:member_*, dm_*]
- Spiele: Seiten `/bereich/{66,20ab,kniffel,chicago,schwimmen,maumau,praesident,jeopardy,gluecksrad,bestenliste}`, dazu `GET /bereich/jeopardy/theme.m4a`. Pro Spiel `GET /api/G/state|rules|history`, `POST /api/G/new|move|session`. `POST /api/G/history/reset` gibt es für alle außer 66. Je nach Spiel kommen `ai`, `undo`, `hint`, `/api/chicago/concede|names` und `/api/schwimmen/tournament/state|new|next` dazu [app.py:game66_page, api_game66_*, api_20ab_*, api_kniffel_* … api_gluecksrad_*, jeopardy_theme]

### Admin-Routen (`admin_app`)

- Grundlage: `GET /` (Dashboard `admin.html`), `/health`, `/set-lang/<lang>`, `/lucide/<name>` (nur `sprite.svg`/`index.json`), `/fonts/<path>` (ohne Login), `/favicon.ico` [app.py:admin_index, admin_health, set_lang, admin_lucide, admin_fonts, admin_favicon]
- Auth: `GET|POST /login` (zweistufig mit TOTP), `/logout`, `/api/2fa*`, `GET|POST /api/admin-login`, `/api/preview-link(/revoke)` [app.py:login, logout, api_2fa_*, api_admin_login_*, api_preview_*]
- Inhalte: `/api/site`, `/api/profile`, `/api/design`, `/api/sections`, `/api/posts`, `/api/pages`, `/api/albums`, `/api/projects`, `/api/library/*`, `/api/forms`, `/api/redirects`, `/api/legal(/import-pdf)`, `/api/seo/*`, `/api/travel/*` [app.py:api_*]
- Medien: `/api/upload`, `/api/upload-font`, `/api/upload-doc`, `/api/uploads/*`, `/api/docs/*`, `/api/logos/*`, `GET /uploads/<path>` (mit Login) [app.py:api_upload*, api_docs_*, api_logos_*, admin_uploads]
- KI: `/api/ai/{image,image-support,status,models,settings,studio/*,logo*,text,services,about,seo,alt,drafts,prompts,usage,prices*}`, `/api/help/ask`, `/api/translate` [app.py:api_ai_*, api_help_ask, api_translate]
- Betrieb: `/api/backup`, `/api/backups/*`, `/api/revisions/*`, `/api/restore`, `/api/settings(/mail-test|/key*)`, `/api/users/*`, `/api/member-settings`, `/api/storage`, `/api/stats*`, `/api/visits/*`, `/api/health`, `/api/log*`, `/api/audit`, `/api/messages`, `/api/comments`, `/api/poll/reset`, `/api/admin/search`, `/api/notify/channels`, `/api/subscribers`, `/api/newsletter/send`, `/api/broadcast`, `/api/github/*`, `/api/indexnow/ping`, `/api/preview`, `/api/export`, `/api/diskuse` [app.py]
- Vorschauen: `/preview/{blog,page,form,library}/<id>`, `/preview/travel/<tid>/<did>` [app.py:admin_*_preview]

### Wichtige Invarianten in app.py

- **Admin-Auth**: Jede `/api/*`-Route ruft zuerst `_api_auth()` auf (Ingress oder gültiges `session`-Cookie, sonst 401). Seiten nutzen `_auth_required` [app.py:_api_auth, _auth_required]
- **Ingress-Vertrauen** hängt an der echten Peer-Adresse (Standard `172.30.32.2/32`, plus `ingress_trust_net`), nie am Header `X-Ingress-Path` allein [app.py:_IngressMiddleware, _ingress_peer, INGRESS_NET_DEFAULT]
- **Client-IP**: Proxy-Header gelten nur, wenn der Peer in `trusted_proxies` liegt. Ist die Liste leer, reicht ein privater, Loopback- oder Link-Local-Peer. Aus den Headern werden nur öffentliche IPs übernommen. Findet sich keine, gilt `remote_addr` (nach ProxyFix) [app.py:get_client_ip, _proxy_headers_trusted]
- **Brute-Force**: 5 Fehlversuche in 10 min sperren eine IP für 15 min, zusätzlich gilt ein Zähler pro Peer mit Grenze 20 [app.py:RATE_LIMIT_*, is_rate_limited]
- **2FA**: TOTP mit 6 Stellen, Fenster ±1, Schutz gegen Wiederverwendung unter `_totp_lock`. Backup-Codes nur als Hash, jeder Code gilt einmal. Das Trusted-Device-Cookie ist signiert und 30 Tage gültig [app.py:totp_verify, backup_code_consume, is_trusted_session_valid]
- **Admin-Passwort**: mindestens 12 Zeichen mit Groß-, Kleinbuchstabe und Ziffer. Unter Supervisor wird gegen das Options-Passwort geprüft, standalone gegen den gespeicherten Hash. Unter Supervisor sind Zugangsdaten nicht änderbar [app.py:password_policy_error, admin_password_ok, api_admin_login_change]
- **Neu-Authentifizierung** für Schlüssel-Export/Import und Admin-Passwortwechsel: Passwort, bei aktiver 2FA zusätzlich TOTP oder Backup-Code. 5 Fehlversuche sperren für 5 min, der Zähler ist gemeinsam [app.py:_key_gate_check, api_admin_login_change]
- **Pfadsicherheit**: Dateizugriffe laufen über `safe_under` (werkzeug `safe_join`) und Dateinamen-Regexe (`_DOC_FILE_RE`, `_UID_RE`, `LOGO_*_RE`, `_AUTO_BACKUP_RE`, `_REVISION_RE`, `_GAME_FILE_RE`) [app.py:safe_under]
- **Uploads**: Bilder außer GIF werden zu WebP neu kodiert (max. 1600 px, EXIF entfernt), der Name ist eine uuid4. Ist die Datei kein lesbares Bild, gibt es 400 `bad image`; nur ohne Pillow wird das Original gespeichert [app.py:api_upload]. PDFs nur mit `%PDF-`-Magic und max. 25 MB. Das KI-Kennzeichen ist das Suffix `-ai` im Dateinamen und wird immer eingebrannt [app.py:_store_upload_image, api_library_upload_doc, AI_IMAGE_SUFFIX, _image_overlay_text]
- **Löschschutz**: Eine Upload- oder Dokumentdatei, die noch in `site.json`, `travel.json` oder der Prompt-Bibliothek vorkommt, ergibt 409 `in_use` [app.py:api_uploads_delete, _reference_blob]
- **HTML**: Markdown wird immer mit nh3 nach Allowlist bereinigt. `custom_css` verliert jedes `<` [app.py:sanitize_html, render_md, api_design]
- **Redirects**: Ziele nur lokal (`_safe_next`). CTA-URLs nur `http(s)`, `mailto`, `tel`, ein einzelner `/`-Pfad oder `#anker` [app.py:_safe_next, about_cta_url]
- **SSRF**: Der WeasyPrint-Fetcher lädt nur `/img/` und `/uploads/`. Feed-Medien und KI-Referenzbilder kommen nur aus `UPLOADS_DIR` [app.py:_lib_pdf_fetcher, _feed_media, _ai_ref_image]
- **Restore** hat eine Allowlist pro Unterordner und Zip-Slip-Schutz über `safe_under`. `settings.key` ist nie im Backup [app.py:api_restore, write_backup_zip]
- **Locks**: Laden, Ändern und Speichern laufen unter einem RLock via `@_holding`. Reihenfolge: Kommentare/DMs vor Users, Stats vor `_traffic_lock`. Der DM-Schlüssel wird einmalig unter `_dm_key_lock` erzeugt. `user_sessions` wird ohne Lock nur per `get`/`pop` gelesen bzw. bereinigt [app.py:_holding, _get_fernet, current_member]
- **JSON-Dateien** werden atomar geschrieben (mkstemp, fsync, `os.replace`). Eine defekte Datei wird nach `<pfad>.corrupt-<ts>` verschoben und nicht überschrieben [app.py:_atomic_write_json, _quarantine_corrupt, load_site]
- **Revisionen** von `site.json`: Snapshots im Abstand von mindestens 90 s, angepinnte (`-keep`) zählen nicht zur Rotation. Ein Fehler beim Snapshot blockiert das Speichern nie [app.py:_snapshot_site, _rotate_revisions, save_site]
- **Speicher**: Kein Fallback auf lokale Ablage bei fehlendem SMB-Mount. Das Limit kommt nur aus env/Options, nie aus `settings.json`. Multipart-Uploads über dem Limit ergeben 413 `storage_full`, unter `/bereich` einen Redirect nach `/bereich?msg=storage` [app.py:storage_available, storage_limit_bytes, _storage_guard]
- **Mitglieder**: Selbstregistrierte Konten brauchen Verifizierung und Freigabe. Reset- und Verify-Token sind gehasht und laufen ab. Forgot, Register und Newsletter antworten immer gleich (keine Enumeration). Je 5 Versuche pro IP und Stunde [app.py:_member_login_blocked, _find_reset_user, member_forgot, reset_rate_limited]
- **Sichtbarkeit**: Ein Beitrag ist nur sichtbar, wenn `published` nicht `False` ist (ein fehlender Schlüssel gilt als veröffentlicht) und das Datum nicht in der Zukunft liegt. Inhalte mit `members_only` zeigen Gästen nur einen Teaser (keine Bilder, keine PDFs). Wartungsmodus ergibt 503, außer in einer Vorschau-Session [app.py:post_status, post_visible, _locked_teaser, _maintenance_page, maintenance_active]
- **Spiele**: `_require_member` plus `games_enabled`. Zustandsänderungen unter `_game_lock`. Ist auf einem anderen Gerät eine Session aktiv, gibt es 423 `session_locked` (30 s Timeout). Ein unzulässiger Zug liefert den unveränderten Zustand zurück, keinen 500er. Ein beendetes Spiel wird genau einmal in die Historie geschrieben, die Historie hält maximal 50 Einträge [app.py:_require_member, _sess_locked, _record_*_if_over]
- **KI**: Globales Stundenlimit, gebucht vor dem Aufruf (Bilder 20, Text 60). Bei Gemini-Fehlern wird nur der Statuscode bzw. die Fehlerart geloggt, nie der Meldungstext [app.py:_ai_rate_take, _gemini_call]
- **CodeQL-Muster**: Fehlermeldungen an den Client sind feste Codes, nie Exception-Text [app.py:api_legal_import_pdf, _key_error]

### Ausgelagerte Module

| Modul | Schnittstelle | Invarianten |
|---|---|---|
| [settings.py](./settings.py) (`settings_store`) | `init`, `load`, `save(values, clear)`, `coerce`, `migrate`, `public_view`, `export_key`, `import_key`, `key_exists`, `reset_cache`, `path`, `key_path`, `FIELDS`, `SECRET_KEYS`, `LOCKED_KEYS`, `SMB_KEYS` | Geheimnisse Fernet-verschlüsselt mit Präfix `enc:`. Ohne Krypto wird nicht gespeichert, es gibt keinen Klartext-Fallback. Geheimnisse gehen nie an den Browser. `username/password/session_hours` werden nie in `settings.json` geschrieben. Schlüssel-Export: scrypt + Fernet, Passphrase ≥ 10 Zeichen [settings.py:_encrypt, public_view, LOCKED_KEYS, export_key] |
| [litellm_client.py](./litellm_client.py) | `chat`, `generate_image`, `list_models`, `list_image_models`, `is_litellm_model`, `configured`, `parse_json_text`, `PREFIX='litellm/'` | Basis-URL muss `http(s)` sein. Modellnamen per `MODEL_RE`. Bilder nur mit PNG-, JPEG-, WebP- oder GIF-Magic, maximal 25 MB (URL und `b64_json`). Bild-URLs nur `https://` auf öffentliche Adressen, ohne Weiterleitungen [litellm_client.py:base_url, MODEL_RE, _sniff_mime, _image_from_response, _url_is_public] |
| [pdfimport.py](./pdfimport.py) | `extract(data)` → Markdown | max. 200 Seiten, 150.000 Zeichen. Links nur `http(s)`, `mailto`, `tel` [pdfimport.py:MAX_PAGES, MAX_CHARS, _SAFE_SCHEMES] |
| [setup_wizard.py](./setup_wizard.py) | `init(app_module)` meldet die Routen `/api/setup/*` am Admin an; `_setup_answers`, `_setup_build`, `_setup_samples`, `_setup_findings`, `_setup_snapshot`, `_group_merge`, `SETUP_AUDIENCES`, `SETUP_GOALS` | Helfer aus app.py nur über `_app.<name>`, damit Tests sie dort ersetzen können. Vorschau und Übernehmen laufen über `_setup_build`, Texte nur in leere Felder (außer `replace`). Beispielinhalte nur in der Vorschau. KI-Analysen: die letzten 20 in `setup_analyses.json` [setup_wizard.py:init, _setup_build, SETUP_ANALYSES_KEEP] |
| [travelblog.py](./travelblog.py) (`tb`) | `normalize_trip/day/article/recap`, `build_*prompt`, `expense_total`, `trip_totals`, `*_SYSTEM_PROMPT`, `REVISE_ACTIONS`, `MAX_TRIPS=100`, `MAX_DAYS=400` | reine Funktionen. Wetter-Entität muss `weather\.[a-z0-9_]{1,64}` entsprechen. Summen pro Währung ohne Umrechnung [travelblog.py:_entity, trip_totals] |
| [visitexplorer.py](./visitexplorer.py) (`vx`) | `cache_get` (intern `parse_month`), `build_sessions`, `drop_scanners`, `strip_steps`, `summary`, `path_analytics`, `heatmap`, `daily`, `returning`, `all_paths`, `set_extra_bot_nets`, `is_datacenter_ip` | Sessions = gleiche IP und UA, Lücke ≤ 30 min. Maximal 200.000 Zeilen. Ungültige CIDRs werden still übersprungen [visitexplorer.py:SESSION_GAP_MIN, ROWS_MAX, set_extra_bot_nets] |
| `game_*.py` | Grundmuster `new_game`, `apply_action`, `public_view`, `IllegalMove`. Abweichungen: 66 = `new_match` und `apply_player_frames`/`deal_frames`/`is_valid_state`; 20ab = KI pro Phase (`ai_herz_blind`, `ai_bid`, `ai_trump`, `ai_exchange`, `ai_play`); schwimmen = `ai_play`, `hint_for_player`; maumau/praesident = `ai_step(state, who)`, praesident zusätzlich `hint_for_player`; chicago = `set_names`, `human_chicago_won`, `end_after_human_chicago`; gluecksrad = `apply_action(state, action)` gibt `{"error"}` zurück statt zu werfen | Arbeiten in place auf einem State-Dict, ohne Netzwerkzugriff. `public_view` verbirgt KI-Hände und Seed. Aktionen prüfen Status und Zugreihenfolge (20ab: `next_round` nur bei `round_over`, `new_game` als Zug nur bei `game_over`). Jeopardy-Final: Einsatz 0 bis eigener Stand, Daily Double bis `max(1000, score)` [game_66.py:apply_player_frames, game_20ab.py:apply_action, game_gluecksrad.py:apply_action, game_jeopardy.py:_clean_final_wager] |
| [game_dice.py](./game_dice.py) | `roll(n, seed, step)` | deterministisch: gleiches `(seed, step)` ergibt die gleichen Würfel [game_dice.py:roll] |

`game_jeopardy.py` liest `data/quiz_pool.json`, `game_gluecksrad.py` liest `data/word_pool.json`. Beide laden die Datei einmal und cachen sie im Modul [game_jeopardy.py:_load_pool, game_gluecksrad.py:_load_pool].

## Subdirectories & System Boundaries

Keine Unterordner enthalten eigenen Quellcode. Sie werden nur gelesen:

- `templates/`: Jinja-Templates beider Apps (kein eigener Vertrag)
- `locales/`: UI-Texte `de.json`/`en.json` [app.py:load_translations]
- `translations/`: HA-Optionsbeschriftungen `de.yaml`/`en.yaml`
- `data/`: Fragen- und Wortpools der Spiele
- `static/lucide/`: Icon-Sprite, beim Import in `LUCIDE` geladen [app.py:_load_lucide]. Erzeugt von [lucide_update.py](./lucide_update.py)
- `static/cards/`, `fonts/`: Kartendecks und Schriften, ausgeliefert über `/cards` und `/fonts`

## Global Invariants

- Neue Python-Module müssen im [Dockerfile](./Dockerfile) einzeln per `COPY` eingetragen werden, sonst startet das Image nicht.
- UI-Texte immer in `locales/de.json` **und** `locales/en.json`. Sprache nur `de` oder `en` [app.py:load_translations, detect_language]
- Neue Add-on-Optionen brauchen Einträge in `config.yaml` (`options` und `schema`) sowie in `translations/de.yaml` und `translations/en.yaml`.
- Persistenz läuft über die Lade- und Speicher-Helfer mit Lock. Direkte Schreibzugriffe umgehen Quarantäne und Atomarität.
- Wird eine Add-on-Option entfernt, gehören auch ihre Beschriftungen in `translations/*.yaml` entfernt.

## Global Side Effects

- **Dateien unter `_DATA`**: `site.json` (+ `revisions/`), `users.json`, `user_sessions`, `sessions`, `stats.json`, `messages`, `comments`, `polls`, `dm` (+ `dm_files/`, `dm.key`), `subscribers`, `audit.json`, `travel.json`, `ai_*.json`, `uploads_meta.json`, `health.json`, `logbuf.json`, `slot.json`, `secret.key`, `settings.json`, `admin_2fa.json`, `admin_login.json`, `preview.json` (Nonce der Vorschau-Links), Ordner `uploads/`, `wm_cache/`, `ai_tmp/`, `docs/`, `logos/`, `games/`, `member_avatars/`, `users/` (ohne SMB), `visits/` (Monats-CSV), `autobackup/`, `geoip/` [app.py:module constants, TWOFA_PATH, PREVIEW_PATH]
- **`settings.key`** liegt unter HA in `_OPTS` (`/data`), standalone in `_DATA` [app.py:_KEY_DIR]
- **Netzwerk**: SMTP, Telegram Bot API, Google Gemini, LiteLLM-Proxy (`litellm_client.*`), GitHub API (`GITHUB_API`), Google Cloud Billing (`_gemini_fetch_prices`), HA Supervisor (schreibt `sensor.mypage_*` und `binary_sensor.mypage_*`, `persistent_notification`; liest `/core/api/states` und History fürs Reisewetter), Nominatim, MyMemory, DB-IP/RIR (GeoIP), Bing IndexNow [app.py:send_email, send_telegram, _gemini_call, push_ha_sensors, push_ha_games, api_travel_ha_entities, api_travel_geocode, _mymemory_translate, _geo_fetch_dbip, indexnow_submit]
- **System**: `mount -t cifs` / `umount`, Schreiben nach `/proc/sys/vm/drop_caches` [app.py:remount_smb, drop_fs_caches]
- **Backups**: Täglich `autobackup/mypage-auto-YYYY-MM-DD.zip`, standardmäßig 7 behalten. Das Archiv enthält `secret.key` und `dm.key` und ist deshalb vertraulich [app.py:create_auto_backup, write_backup_zip]

## Bekannte Auffälligkeiten

- `litellm_client._url_is_public`: Zwischen Prüfung und Abruf wird neu aufgelöst, DNS-Rebinding bleibt theoretisch möglich.
- `api_upload`: Ohne Pillow (nur Standalone ohne requirements) wird das Original samt EXIF gespeichert.
- `test_routes.py`: Die Prüfung „KI-Bild: verkleinert und weiter gekennzeichnet“ schlägt fehl (seit mindestens 0.30.5, Ursache nicht untersucht).

## System Verification

- Run: `python -m pytest` (im Ordner `mypage/`. Tests: `test_routes.py`, `test_game66.py`, `test_litellm.py`, `test_pdfimport.py`, `test_visitexplorer.py`)
