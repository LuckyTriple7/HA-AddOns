# Backlog — MyPage

Zurückgestellte Vorhaben, die konkret genug sind, um später ohne Neuentwurf
weiterzugehen. Kein Ideen-Brainstorming — dafür ist `Ideas.md` da (Kartenspiele).

Recherchen zu einzelnen Themen liegen in eigenen Dateien:
`INSTAGRAM.md` (Beiträge automatisch auf Instagram veröffentlichen — Wege,
Meta-Voraussetzungen, Rezept über den RSS-Feed).

---

## Admin-Suche (Strg+K) — gebaut mit v0.13.6, Volltext mit v0.22.0

Steht: Suchpalette über die Einstellungen (Lupe, Strg+K, `/`). Der Index wird
beim ersten Öffnen aus dem DOM gebaut (`spBuild()` in `admin.html`: Reiter,
`h3`/`summary`/`.acc-head`, `label` samt Auswahlwerten und Platzhalter,
`p.hint`), zusätzliche Suchwörter stehen in `SP_KW` (CSS-Selektor → Wörter,
DE und EN gemischt). Ausgeblendete Ziele filtert `spReachable()` erst beim
Suchen, damit ein später eingeblendeter KI-Reiter ohne Neuaufbau auftaucht.

**Hilfe (v0.15.0):** „✦ Hilfe fragen“ in der Palette → `POST /api/help/ask`.
`help_search()` zerlegt `DOCS.md` an den Überschriften (`_help_chunks`, nach
mtime zwischengespeichert), wertet BM25-artig mit Teilwort-Treffern ab sechs
Zeichen und schickt höchstens ~12 000 Zeichen an `_ai_help_model()`.
Abschnitte mit `<!-- hilfe:aus -->` bleiben draußen (die Suche selbst zählt
nur Beispielwörter auf). Englische Fragen laufen über `_help_en_to_de()`
(gleiche Locale-Schlüssel). Die Qualität hängt direkt an der Doku: neue
Funktionen ohne DOCS-Eintrag kennt die Hilfe nicht. `DOCS.md` muss im
Dockerfile bleiben.

**Volltextsuche über Inhalte — erledigt mit v0.22.0.** `GET /api/admin/search`
→ `admin_content_search()` in `app.py`; im Admin `spContentFetch()`,
`spContentHtml()` und `spOpenContent()` neben `spSearch()`.

Fallstricke für spätere Arbeit:
- Die Faltung `_admin_fold()` muss zu `spNorm()` passen (ß→ss, Akzente weg,
  ae/oe/ue). Weichen sie ab, findet „Strasse“ in den Einstellungen etwas
  anderes als in den Inhalten.
- Neue Inhaltsart: Zweig in `admin_content_search()`, Eintrag in
  `SP_KIND_ICON`/`SP_KIND_TAB`, Fall in `spOpenContent()`, Locale-Schlüssel
  `sp_kind_<art>` in beiden Sprachen.
- `spOpenContent()` prüft vor dem Öffnen, ob der Eintrag im geladenen `SITE`
  bzw. `TRAVEL` noch steht. Ohne diese Prüfung öffnete ein gerade gelöschter
  Treffer den Dialog leer — und Speichern legte ihn neu an.
- Nachrichten werden über `data-mid` am `.msg-item` angesprungen; wer
  `loadMessages()` umbaut, muss das Attribut behalten.

Ursprünglicher Ansatz:
- Server: `GET /api/admin/search?q=` sucht in den JSON-Daten (die
  öffentliche Volltextsuche gibt es schon, siehe DOCS „Volltextsuche“; für
  den Admin zusätzlich Entwürfe, geplante und Mitglieder-Beiträge).
- Client: `spSearch()` liefert weiter die Einstellungstreffer sofort, die
  Inhaltstreffer kommen entprellt (≈250 ms) als eigene Gruppe „Inhalte“
  darunter. Eigene `kind: 'content'` mit Aktion statt DOM-Ziel: Reiter
  öffnen und den Bearbeiten-Dialog des Eintrags aufrufen (`openPostModal(id)`
  usw.).
- Aufwand grob 2–3 h.

---

## Reiseblog — nichts mehr offen, aber Fallstricke merken

**Stand:** Stufe 1 (Admin, Wizard, KI-Bericht), Stufe 2 (öffentliche Seiten, Slugs, Freigabe
je Tag, Mitglieder-Sperre, Sitemap, Suche, IndexNow, statischer Export, Vorschau) und die
vier Reste aus Stufe 3 (Ausgaben-Auswertung, übersetzte Auswahllisten, Formular-Abschnitt,
eigene Bildunterschriften) sind mit v0.10.5 fertig geworden. Dazu kamen: Überarbeiten des
Berichts (v0.11.7), Rückblick auf die ganze Reise und Wetter aus Home Assistant (v0.11.8),
Prompt-Ansicht und Datum/Ort aus dem Foto-EXIF (v0.11.9). Offene Vorhaben stehen keine
mehr an — hier stehen nur noch die Stolperstellen für spätere Arbeit am Modul.

**Fallstricke, die schon bekannt sind:**

- `_reference_blob()` in `app.py` liest site.json UND travel.json. Wer eine weitere Ablage
  hinzufügt, muss sie dort ebenfalls eintragen, sonst hält „Speicher aufräumen" die Dateien
  für verwaist und löscht sie.
- Flask lädt Vorlagen **nicht** neu — den Testserver nach jeder Änderung an `admin.html`
  oder den öffentlichen Vorlagen neu starten, sonst testet man den alten Stand.
- Neue `.py`-Dateien brauchen eine eigene `COPY`-Zeile im Dockerfile.
- Die KI-Bildunterschriften in `article.captions` gehören zu den Fotos **mit** Hinweis, in
  genau deren Reihenfolge — Fotos ohne Hinweis überspringt der Prompt. Wer über den Index der
  vollen Fotoliste geht, hängt die Unterschrift ans falsche Bild (genau das war bis v0.10.4
  im Wizard so). Öffentlich schlägt seit v0.10.5 die eigene Unterschrift in
  `photo.caption_<lang>` die der KI.
- Die Auswahllisten in `travelblog.py` speichern **deutschen Klartext** (`sonnig`, `Eintritt`),
  und der wandert unverändert in den Prompt. Übersetzt wird ausschließlich die Anzeige, über
  `trav_opt_labels` in den Locales (`_trav_opt_label()` serverseitig, `travField()` im Admin).
  Wer die Werte in den Tupeln ändert, muss die Karten in `en.json` nachziehen — sonst steht
  dort wieder Deutsch, ohne dass etwas kaputtgeht.
- Öffentliche Beträge hängen an `settings.include_prices` der Reise, demselben Schalter, der
  der KI das Nennen von Preisen erlaubt. Kein zweiter Schalter — wer der KI Geld verbietet,
  will es auch nicht als Tabelle darunter.
- Beim Überarbeiten (`/revise`, seit v0.11.7) gehen die Tagesdaten **nur** bei `longer` und
  `custom` mit. Bei `shorter` und `polish` wären sie schädlich: sie laden das Modell ein,
  Weggelassenes nachzutragen, obwohl der Umfang gleich bleiben soll (`_REVISE_NEEDS_DATA`
  in `travelblog.py`).
- Der Bericht, den `/revise` überarbeitet, kommt aus dem **Formular**, nicht aus der
  gespeicherten Fassung — sonst ginge eine gerade von Hand geänderte Zeile verloren. Wer
  den Aufruf umbaut, muss `article` weiter mitschicken.
- Der Rückblick liegt in `trip.recap` und wird über eigene Routen gespeichert
  (`PUT /api/travel/trips/<tid>/recap`). `normalize_trip()` fasst ihn nicht an — sie
  übernimmt unbekannte Felder aus `existing`, weshalb ein normales Reise-Speichern ihn
  nicht verliert. Wer dort einmal von `dict(existing)` abweicht, löscht ihn still.
- `_recap_days()` nimmt Tage mit fertigem Text in **einer** der beiden Sprachen; der Prompt
  bevorzugt die deutsche Fassung, weil er selbst deutsch ist. Der Reise-Dialog bietet
  ohnehin nur „de" oder „de,en" an — eine rein englische Reise gibt es über die Oberfläche
  nicht.
- Die Wetter-Übernahme hängt an `SUPERVISOR_TOKEN` UND `homeassistant_api: true` in der
  `config.yaml`. Fehlt eines von beidem, antwortet der Supervisor mit 401 und die
  Entitätenliste bleibt leer.
- `_exif_facts()` liest Aufnahmedatum und GPS **vor** `exif_transpose()`. Wer in
  `_store_upload_image()` die Reihenfolge dreht, bekommt stillschweigend leere Werte —
  kaputt geht dabei nichts, es füllt sich nur nichts mehr. Die abgelegte Datei muss
  metadatenfrei bleiben: der Rückgabewert geht ausschließlich an den hochladenden Browser.
- Der Ortsname kommt von Nominatim (OpenStreetMap) und **nur auf Knopfdruck**. Kein
  automatischer Aufruf einbauen: das schickte die Koordinaten privater Fotos ungefragt an
  einen fremden Dienst. Nominatim erlaubt eine Anfrage je Sekunde und verlangt die Kennung
  in `NOMINATIM_UA`.

---

## Verworfen

- **KI-Monatsbudget als harter Stopp** und **HA-Sensoren für den KI-Verbrauch**
  (beide zurückgestellt am 2026-08-09) — gestrichen am 2026-12-03. Budgets und
  Limits regelt der LiteLLM-Proxy je virtuellem Key; im Add-on nachgebaut wären
  sie doppelt. Nicht wieder vorschlagen.

---

## KI-Studio — nichts mehr offen, aber Fallstricke merken

**Stand:** alle acht Punkte der Durchsicht vom 2026-08-10 sind umgesetzt —
Übernahme passend zur Textart, Überarbeiten, Dauervorgaben (v0.10.16),
Seitenverhältnis im Studio, Variation, „Vorherige Fassung", Entwurfssuche
(v0.10.17), Kostenschätzung (v0.10.18), Prompt-Bibliothek (v0.10.19),
vorhandene Texte laden (v0.10.20), Alternativtexte (v0.10.21). Hier stehen nur
noch die Stolperstellen für spätere Arbeit.

**Fallstricke, die schon bekannt sind:**

- `_reference_blob()` entscheidet, was „Speicher aufräumen" für benutzt hält.
  `ai_prompts.json` **gehört hinein** (ein gespeichertes Vorlagenbild ist eine
  echte Verwendung), `uploads_meta.json` **auf keinen Fall** — sonst gälte jede
  Datei mit Alternativtext als benutzt und es gäbe nie wieder eine Waise.
- Alternativtexte hängen am Dateinamen. Wer einen weiteren Weg zum Löschen von
  Uploads baut, muss `_uploads_meta_forget()` mit aufrufen, sonst bleiben
  Einträge für Dateien zurück, die es nicht mehr gibt.
- `render_md()` füllt **nur leere** `alt=""`. Ein selbst geschriebener Text in
  `![…](…)` bleibt unangetastet — das ist Absicht und keine Lücke.
- Das Seitenverhältnis steht an zwei Stellen (Einstellungen und Bild-Studio).
  `aiRatioChanged()` hält sie gleich; gespeichert wird nur die obere. Wer eine
  dritte Stelle baut, muss sie dort eintragen.
- Die Kostenschätzung für Text ist bewusst eine Schätzung mit genannter Annahme.
  Wer sie „genauer" macht, ohne die Tokens zu kennen, macht sie nur falscher.
- Neue Ablagen im Add-on-Konfigurationsordner gehören in **beide** Listen des
  Backups (Sichern und Wiederherstellen) — sonst fehlen sie beim Zurückspielen.

---

## SEO: strukturierte Daten und Snippet-Vorschau

**Stand:** Punkte 1–5 und `dateModified` aus Punkt 8 erledigt mit **v0.13.4**
(2026-12-03), 7 (SEO-Ampel) mit **v0.13.5**. 8 ist damit ebenfalls durch — der
Abschnitt ist abgeschlossen; was bleibt, sind die Fallstricke unten.

**Wie gebaut (v0.13.4):** Die Startseite baut ihr JSON-LD jetzt in Python
(`home_jsonld()` in `app.py`), nicht mehr in der Vorlage — Öffnungszeiten,
Adresse, Termin-Datum und Preis sind Freitext und brauchen Parser
(`ld_opening_hours`, `ld_postal_address`, `ld_event_date`, `ld_price`), die bei
Unklarem `None` liefern. Die übrigen Seitentypen bleiben in ihren Vorlagen.
Brotkrumen über `breadcrumb_ld()` direkt unter dem jeweiligen Block.
`updated` am Beitrag setzt nur `api_post_edit`, und nur wenn sich ein Feld aus
`_POST_CONTENT_KEYS` geändert hat. Die Hauptobjekte der fünf alten Blöcke stehen
weiterhin auch ohne `allow_indexing` im Kopf (siehe unten), alles Neue nicht.

Ursprüngliche Bestandsaufnahme vom 2026-08-25:

**Warum überhaupt:** Die Daten für Rich Results liegen bereits gepflegt in
`site.json`, werden aber nirgends als schema.org ausgegeben. JSON-LD gibt es nur
auf fünf Seitentypen: `Person` (Startseite), `BlogPosting` (Beitrag, Reisetag),
`SoftwareSourceCode` (Projekt), `Article` (Bibliothek). Die Startseite meldet
Google also weder FAQ noch Öffnungszeiten noch Termine — obwohl alles im Admin
eingetragen ist.

**Reihenfolge nach Wirkung, nicht nach Aufwand:**

1. **`LocalBusiness`** aus `sections.location` (~3–4 h). Name, Adresse und `geo`
   sind vorhanden — `lat`/`lng` werden schon für die Karte gepflegt. Größte
   Lücke, weil die Zielgruppe Verein/Handwerker/Dienstleister ohne dieses
   Schema in der lokalen Suche praktisch nicht vorkommt.
   - **Haken:** `hours_de` ist Freitext („Mo-Fr 9-17“), `openingHours` braucht
     `Mo-Fr 09:00-17:00`. Ein toleranter Parser ist richtig, aber er muss bei
     unklarer Eingabe die Angabe **weglassen** statt zu raten — falsche
     Öffnungszeiten in Google sind schlimmer als gar keine.
2. **`Event`** aus `sections.events` (~1–1,5 h). Datum, Titel, Ort und URL sind
   alle da; `location` ist ein String und muss zu einem `Place`-Objekt werden.
   Erzeugt weiterhin erweiterte Treffer.
3. **`BreadcrumbList`** auf `/blog/<id>`, `/seite/<slug>`, `/bibliothek/<slug>`,
   `/p/<id>` und den Reiseblog-Seiten (~2 h). Google zeigt dann den Pfad statt
   der nackten Adresse.
4. **`Service` + `Offer`** aus `sections.services` (~1 h). `price` ist gepflegt.
5. **`FAQPage`** aus `sections.faq` (~1 h) — **nur noch Beiwerk.** Siehe die
   Richtigstellung unten; einzeln lohnt es nicht, mitnehmen kann man es, wenn
   ohnehin jemand am Startseiten-Schema arbeitet.
6. ~~**Snippet-Vorschau im Admin**~~ — **erledigt mit v0.10.49/0.10.50.** Fünf
   Vorschauen (Startseite, Beitrag, eigene Seite, Bibliothek-Eintrag,
   Reisebericht) mit Längenampel und Sprachumschalter.
6b. ~~**Übersichts- und eigene Seiten ohne Schema**~~ — **erledigt mit
   v0.11.20.** `page.html` als `WebPage`, `blog.html`, `library.html`,
   `travel.html` und `travel_trip.html` als `ItemList`. `search.html` und
   `form.html` bleiben absichtlich ohne. Ursprünglicher Text zur Einordnung:
   - **`page.html` zuerst** (~1 h): eine eigene Seite ist `WebPage`, Impressum
     und Datenschutz sind `AboutPage` bzw. `WebPage`. Der Seitentyp, den heute
     am ehesten jemand direkt aufruft.
   - **`travel_trip.html`** (~1 h): eine Reise ist eine Sammlung von Tagen, also
     `ItemList` mit den Tagen als `ListItem` (oder `Blog` mit `blogPost`). Der
     Reiseblog ist heute halb versorgt — der einzelne Tag meldet sich als
     `BlogPosting`, die Reise selbst und die Übersicht sagen gar nichts.
   - **`blog.html`, `library.html`, `travel.html`** (~1 h): `ItemList` über die
     gezeigten Einträge. **Nur die Einträge der aktuellen Seite auflisten**,
     nicht den ganzen Bestand — sonst behauptet Seite 3 der Blog-Übersicht,
     sie enthalte zweihundert Beiträge.
   - **`search.html` und `form.html` bewusst nicht.** Suchergebnisse gehören
     nicht in den Index (das ist Googles eigene Richtlinie), und ein Formular
     ist kein Inhalt, über den es etwas zu erzählen gäbe.
   - **Erwartung ehrlich halten:** `ItemList` und `WebPage` erzeugen **keinen**
     erweiterten Treffer. Sie helfen beim Verstehen — auch den KI-Crawlern —,
     aber wer hier sichtbare Wirkung im Suchergebnis erwartet, wird enttäuscht.
     Der Hebel dafür bleibt `LocalBusiness` und `Event`.

   **Beim Bauen aufgefallen (v0.11.20):**

   - Die **neuen** Blöcke stehen unter `{% if site.design.allow_indexing %}`,
     die **fünf alten** nicht — die geben ihr JSON-LD auch auf einer Seite aus,
     die auf `noindex` steht. Widerspruch, aber harmlos und deshalb nicht
     nebenbei geändert: Wer die fünf nachzieht, sollte es in einem eigenen
     Schritt tun und dabei alle gleichzeitig anfassen.
   - Die Platznummern der Blog-Übersicht kommen aus `pager['offset']`. Wer die
     Blätterung umbaut, muss den Wert mitziehen, sonst fängt jede Seite wieder
     bei 1 an und behauptet damit, sie zeige den Anfang des Bestandes.

7. ~~**SEO-Ampel je Beitrag**~~ — **erledigt mit v0.13.5.** Regeln in
   `seo_check_post()` (`app.py`), Editor fragt `/api/seo/post-check` mit dem
   ungespeicherten Stand, die Beitragsliste `/api/seo/posts`. **Fallstrick:** Die
   Längengrenzen (`SEO_TITLE_*`, `SEO_DESC_*`) müssen zu `SNIP_*` in `admin.html`
   passen, sonst widersprechen sich Ampel und Snippet-Zähler im selben Dialog.
   Denkbare Erweiterung: dieselbe Ampel für eigene Seiten und Bibliothek-Einträge.
8. ~~**Kleinkram**~~ — **erledigt**: `dateModified` mit v0.13.4, `ItemList` der
   Blog-Übersicht schon mit v0.11.20 (siehe 6b). Ursprünglicher Text: `dateModified` fehlt bei `BlogPosting` — Beiträge haben gar
   kein `updated`-Feld, das müsste beim Speichern gesetzt werden (~1 h). Die
   Blog-Übersicht `/blog` hat kein `Blog`/`ItemList`-Schema.

**Richtigstellung vom 2026-08-27 — `FAQPage` bringt keine Fläche mehr:**

Die frühere Fassung dieser Liste führte `FAQPage` an zweiter Stelle mit der
Begründung, Google klappe die Fragen im Suchergebnis auf und der Treffer bekomme
dadurch deutlich mehr Fläche. **Das gilt nicht mehr.** Google hat die
FAQ-Rich-Results am **7. Mai 2026** abgeschaltet. Vorstufe war der August 2023,
seitdem gab es sie nur noch für bekannte Behörden- und Gesundheitsseiten; seit
Mai 2026 für niemanden. Die Berichte in der Search Console fielen im Juni 2026
weg, die Unterstützung in der Search-Console-API im August 2026.

Was bleibt: Die Auszeichnung ist weiterhin gültiges schema.org, sie schadet
nicht (Google sagt ausdrücklich, ungenutzte strukturierte Daten seien
unschädlich), und KI-Crawler lesen sie. Als Hebel für die **Darstellung im
Suchergebnis** ist sie tot — deshalb steht sie jetzt an letzter Stelle.

`LocalBusiness` und `Event` sind davon **nicht** betroffen und erzeugen weiter
erweiterte Treffer. Wer diese Liste später wieder aufnimmt: nicht aus dem
Gedächtnis planen, sondern kurz gegen die aktuelle Google-Dokumentation prüfen —
die Menge der Typen mit erweiterten Treffern wird seit Jahren kleiner, nicht
größer (`How-to` fiel 2023, `FAQPage` 2026).

Belege: <https://developers.google.com/search/docs/appearance/structured-data/local-business>,
<https://www.searchenginejournal.com/google-drops-faq-rich-results-from-search/574429/>

**Bewusst nicht vorgesehen:** Keyword-Dichte, Lesbarkeits-Punktzahlen und eine
eigene Redirect-Suite. Weiterleitungen gibt es bereits; die beiden anderen
schleppt Yoast aus Gewohnheit mit, gewertet werden sie seit Jahren nicht.

**Fallstricke, die schon bekannt sind:**

- JSON-LD steht in den Vorlagen, nicht in `app.py` — `{%- set ld = {…} %}` je
  Seitentyp, ausgegeben über `{{ ld|tojson }}`. Wer es nach Python zieht, muss
  alle fünf Stellen gleichzeitig umstellen, sonst laufen sie auseinander.
- **Es wird nichts gespeichert und nichts umgestellt.** Der Block entsteht bei
  jedem Seitenaufruf aus den Feldern, die die Seite ohnehin anzeigt. Sobald eine
  Vorlage ihn ausgibt, haben ihn alte und neue Einträge gleichermaßen — es gibt
  keinen Stapellauf, keine Wanderung, keine zweite Ablage, die auseinanderlaufen
  könnte. Die einzige Ausnahme sind **Felder, die es noch nicht gibt**: ein
  `dateModified` kann für einen Beitrag, der seit Jahren nicht gespeichert
  wurde, nicht erfunden werden. Solche Angaben gehören weggelassen, nicht
  geraten (siehe Punkt 8).
- `_seo.html` gibt `canonical` und `hreflang` nur bei
  `site.design.allow_indexing` aus. Neue Schema-Blöcke gehören unter dieselbe
  Bedingung — über eine Seite, die nicht in den Index soll, gibt es Google auch
  nichts zu erzählen.
- Mehrere Schema-Blöcke auf der Startseite (Person + LocalBusiness + FAQPage +
  Event) sind erlaubt, sollten aber über `@graph` verbunden werden, statt sich
  gegenseitig zu ignorieren.
- Bewertungen aus `sections.testimonials` **nicht** als `Review`/
  `AggregateRating` ausgeben: Google wertet selbst eingetragene Bewertungen auf
  der eigenen Seite als Verstoß gegen die Richtlinien für Rich Results.
- Die Snippet-Vorschau bildet die Rückfallkette aus `app.py` nach
  (`_site_meta()`, `_plain_excerpt()`). Wer serverseitig an der Kette dreht, muss
  `SNIPS` in `admin.html` nachziehen — sonst zeigt die Vorschau etwas anderes,
  als die Seite ausliefert, und das ist schlimmer als gar keine Vorschau.
- `snipPlain()` ersetzt Tags durch ein **Leerzeichen**, genau wie
  `_plain_excerpt()`. Mit `textContent` klebt die Überschrift am ersten Absatz
  („HalloDas ist…“) und der Auszug weicht ab dem ersten Zeilenumbruch ab.
- Der Reise-Editor hat keine festen Feld-Ids — `travField()` baut die Eingaben
  zur Laufzeit und schreibt in `DAY.article`. Die Vorschau `snip-travel` liest
  deshalb aus dem Objekt und wird aus `travDraft()` heraus gezeichnet. Wer einen
  weiteren Weg baut, über den sich `DAY` ändert, muss `snipRender('snip-travel')`
  mit aufrufen.

---

## robots.txt: KI-Crawler einzeln steuern

**Stand:** Idee, notiert am 2026-08-30. Nichts angefangen. Nur umsetzen, wenn
sich jemand daran stört — der heutige Zustand ist nicht kaputt.

**Heute:** `design.allow_indexing` (Design-Tab, Standard an) ist ein
Alles-oder-nichts-Schalter. `robots()` in `app.py` liefert entweder
`User-agent: *` + `Allow: /` samt Sitemap-Verweis oder `User-agent: *` +
`Disallow: /`; dazu setzen die öffentlichen Vorlagen `noindex, nofollow` und
IndexNow pausiert. Einzelne Bots lassen sich nicht ansprechen.

**Warum überhaupt:** KI-Crawler sind nicht eine Gruppe, sondern zwei mit
gegensätzlichem Nutzen.

- **Antwort-Bots** zitieren und verlinken die Seite, bringen also Besucher:
  `OAI-SearchBot` (ChatGPT-Suche), `PerplexityBot`, `Google-Extended`
  (AI Overviews), `Claude-SearchBot`. Bingbot deckt Copilot mit ab.
- **Training-Crawler** nehmen den Inhalt ohne Gegenleistung: `GPTBot`,
  `ClaudeBot`, `CCBot` (Common Crawl), `Bytespider`, `Meta-ExternalAgent`.
- **Last** ist nur bei den aggressiven ein Thema (`Bytespider` ist bekannt
  dafür). Bei einer kleinen persönlichen Seite auf der HA-Kiste kaum spürbar.

Die übliche Aufteilung ist deshalb: Antwort-Bots erlauben, Training-Bots
aussperren — genau das kann der jetzige Schalter nicht.

**Vorschlag:** ein zweites Feld `design.ai_crawlers` mit drei Werten
(`all` = Standard und heutiges Verhalten, `answers_only`, `none`). Nur `robots()`
muss die passenden `User-agent`-Blöcke vor den `*`-Block schreiben; `noindex` und
IndexNow bleiben unverändert an `allow_indexing` hängen. Aufwand ~1–2 h,
inklusive Admin-Feld und `locales/de.json` + `en.json`.

**Haken, die dabei zu beachten sind:**

- `allow_indexing = aus` muss weiterhin gewinnen: dann `Disallow: /` für alle,
  egal was `ai_crawlers` sagt. Sonst widersprechen sich die zwei Schalter.
- Die Bot-Namen ändern sich. Die Liste gehört als Konstante an **eine** Stelle in
  `app.py`, nicht verteilt in die Vorlage, damit ein Nachtrag eine Zeile bleibt.
- robots.txt ist eine **Bitte**, kein Zugriffsschutz. Wer sie ignoriert, liest
  weiter mit. Als Schutz taugt nur eine Sperre im Reverse-Proxy (NPMplus) oder
  CrowdSec — das gehört nicht in dieses Add-on. In der Beschriftung des Feldes
  ehrlich benennen, sonst verspricht die Oberfläche etwas, das sie nicht hält.
- Mitglieder- und interne Seiten (`dm`, `leaderboard`, `directory`, `legal`,
  `404`) haben `noindex` fest verdrahtet und bleiben davon unberührt.

---

## Rauchtest über alle Routen — steht, aber nur die halbe Miete

**Stand:** `test_routes.py` seit 2026-08-27, läuft in der CI
(`.github/workflows/test-mypage.yml`) bei jeder Änderung an Code, Vorlagen oder
Übersetzungen — also **vor** dem Bau des Images, das an `config.yaml` hängt.

**Was er abdeckt:** 137 Routen mit GET, öffentlich und Admin, gegen einen
erfundenen Datenbestand. Durchgefallen ist, was 5xx liefert oder eine Ausnahme
wirft. Dazu: Anmeldung, fünf unbekannte Adressen (müssen 404 sein), vier
Admin-Routen ohne Anmeldung (müssen 401 sein) und der Abgleich, dass `de.json`
und `en.json` dieselben Schlüssel haben.

**Was offen bleibt — die ehrliche Zahl:**

- **158 Routen ohne GET** (POST/PUT/DELETE) sind ungeprüft. Das ist mehr als die
  Hälfte, und dort sitzt alles, was schreibt. Ein Test dafür braucht je Route
  einen sinnvollen Rumpf; das ist Fleißarbeit, kein Entwurf.
- **17 Routen übersprungen**, weil sie nach draußen telefonieren (GitHub, Gemini,
  Übersetzung, IndexNow, HA-Supervisor) oder lange laufen (Backup, Export). Wer
  sie abdecken will, braucht vorgetäuschte Antworten statt echter Aufrufe.
- Der Test prüft **kein einziges Mal den Inhalt** einer Antwort. Eine Seite, die
  200 liefert und dabei den falschen Text zeigt, fällt nicht auf.

**Fallstricke, die schon bekannt sind:**

- Die Umgebungsvariablen müssen **vor** `import app` gesetzt sein: Das Modul legt
  beim Laden seine Verzeichnisse an und liest die Optionen. Ein `import app` weiter
  oben in der Datei schriebe in den echten Datenordner.
- `SKIP_SUBSTRINGS` vergleicht Teilzeichenketten. `/health` darin hätte
  `/api/health` gleich mit ausgeschlossen — die Zustandsanzeige wäre ungeprüft
  geblieben, ohne dass es auffällt. Neue Einträge deshalb so eng wie möglich fassen.
- Die Kennungen in `VALUES` müssen zu den Testdaten aus `seed()` passen. Wer eine
  Route mit neuem Platzhalter baut, trägt ihn dort ein — sonst wird sie
  stillschweigend übersprungen und taucht nur in der Abdeckungszeile auf.

---

## Vergleich mit WordPress — die verbliebenen Lücken

**Stand:** Bestandsaufnahme am 2026-08-27, am Code geprüft (nicht aus Erinnerung).
Nichts davon ist angefangen. Was WordPress kann und hier fehlt — sortiert nach
Wirkung je Aufwand, nicht nach Größe des Vorhabens.

**Was ausdrücklich schon da ist** und deshalb hier nicht auftaucht: geplante
Veröffentlichung (`post_status()` in `app.py`, Status `scheduled` über ein
Datum in der Zukunft), RSS/Atom, OpenGraph, Volltextsuche, Weiterleitungen,
Sitemap, IndexNow, Kommentare mit Moderation, Newsletter mit Double-Opt-in,
Formular-Baukasten, Design-Vorlagen, statischer Export, Backup samt
Rückholen früherer Stände.

### ~~1. Responsive Bilder (`srcset`)~~ — erledigt mit v0.13.1

Anders gebaut als ursprünglich geplant: keine zusätzlichen Dateien beim
Hochladen, sondern Fassungen beim Abruf. `?w=480` und `?w=960` an `/uploads/`,
`/img/` und `/album-img/` rechnen das Bild einmal herunter und legen es in
`wm_cache/` als `<stamm>-w<breite><schlüssel>.webp` ab. Damit greifen
`_wm_cache_forget()` (Ersetzen, Löschen) und `_unused_wm_cache()` (Aufräumen)
ohne Änderung, nichts landet in `site.json` oder im Backup, und alte Uploads
bekommen die Fassungen ebenso. `img_srcset()` in den Vorlagen und
`_add_srcset()` in `render_md()` schreiben `srcset` + `sizes`, nur für echte
Verkleinerungen. Im statischen Export und in Feeds bleibt `srcset` weg.

**Fallstricke:** Nur die festen Breiten aus `IMG_VARIANT_WIDTHS` sind erlaubt —
freie Werte würden den Zwischenspeicher füllen. Der Schlüssel im Dateinamen darf
keinen Bindestrich enthalten, `_unused_wm_cache()` trennt den Stamm am letzten.

### ~~2. Blättern im Blog~~ — erledigt mit v0.11.16

`blog_index()` rendert **alle** veröffentlichten Beiträge in eine einzige Seite.
Bei zweihundert Beiträgen sind das mehrere Megabyte, und der Besucher lädt sie
bei jedem Aufruf. WordPress zeigt zehn je Seite.

**Was zu bauen wäre:** `?seite=n` mit fester Seitengröße, `rel="prev"`/`rel="next"`
im Kopf, Blätterleiste unten.

**Umgesetzt als:** `blog_pager()` (Ausschnitt plus Nummernfenster mit
Auslassung), `_page_arg()` und `_blog_page_url()` in `app.py`, Leiste in
`blog.html`, zehn Beiträge je Seite (`BLOG_PAGE_SIZE`). Sitemap und Feed führen
weiterhin alle Beiträge — nachgemessen. Seite jenseits des Bestandes: 404.
Kanonische Adresse trägt `?seite=`, aber nur ohne aktiven Filter; gefilterte
Ansichten kanonisieren wie bisher auf `/blog`.

### ~~3. Strukturierte Daten auf der Startseite~~ — erledigt mit v0.13.4

Umgesetzt über `home_jsonld()` in `app.py`, Einzelheiten im Abschnitt „SEO:
strukturierte Daten und Snippet-Vorschau" weiter oben. Ursprünglicher Text:
Reihenfolge `LocalBusiness` → `Event` → `BreadcrumbList` →
`Service`. Für die Zielgruppe Verein, Handwerk, Dienstleistung die größte
Sichtbarkeitslücke überhaupt. `FAQPage` stand hier früher an zweiter Stelle und
ist seit dem 7. Mai 2026 wirkungslos — Einzelheiten in der Richtigstellung im
SEO-Abschnitt.

### 4. Mehrere Autoren

Ein Beitrag hat kein `author`-Feld (`_normalize_post()`), und es gibt keine
Rollen: einen Admin, ansonsten Mitglieder, die ausschließlich lesen. WordPress
kennt Redakteur, Autor und Mitarbeiter samt Autorenarchiv. Für eine Vereinsseite,
auf der mehrere Leute schreiben, ist das der strukturell größte Unterschied.

**Was zu bauen wäre:** Rollenkennzeichen am Mitglied, ein eingeschränkter
Admin-Zugang (nur eigene Beiträge), `author` am Beitrag, Autorenseite unter
`/autor/<id>`.

**Haken:** Das ist ein sicherheitsrelevanter Umbau — jede Admin-Route braucht
dann eine Rechteprüfung, nicht nur die Anmeldung. Vorher lohnt der Smoke-Test
über alle Routen aus `Ideas.md`, sonst merkt niemand, welche Route die Prüfung
vergessen hat. Aufwand ~3–4 Tage.

### 5. Revisionen je Beitrag

Es gibt Versionsstände der **ganzen** `site.json` (zwanzig Stück,
90-Sekunden-Zusammenfassung). „Nur diesen einen Beitrag auf gestern zurück" geht
nicht. Baubar **ohne** neues Ablageformat: den Beitrag per Id aus den
vorhandenen Schnappschüssen ziehen, Textvergleich anzeigen, einzeln
zurückschreiben.

**Haken:** Ein einzeln zurückgeschriebener Beitrag darf den Rest der Datei nicht
anfassen — also über den normalen Speicherweg gehen, nicht die alte Datei
einspielen. Aufwand ~1 Tag, weil die Datenbasis bereits steht.

### 6. Kategorien und echte Archivseiten für den Blog

Der Blog kennt nur Schlagwörter (höchstens acht) und filtert über `?tag=`.
Kategorien gibt es ausschließlich in der Bibliothek. Damit fehlen Archivseiten
mit eigener Adresse und eigener Beschreibung — eine Filteradresse mit
Fragezeichen nimmt Google selten in den Index.

**Was zu bauen wäre:** `/tag/<slug>` als eigene Seite mit eigenem
`meta_description`, wahlweise eine Kategorie je Beitrag mit `/kategorie/<slug>`.
Zusammen mit Punkt 2 zu bauen, beide fassen dieselbe Route an. Aufwand ~4 h
zusätzlich.

### ~~7. HTTP-Cache für die öffentlichen Seiten~~ — erledigt mit v0.11.16

Nur der Feed setzt `Cache-Control` und beantwortet `If-None-Match` mit 304. Jede
Anfrage an die Startseite rendert die Seite neu, obwohl sich zwischen zwei
Aufrufen meist nichts geändert hat.

**Was zu bauen wäre:** ETag aus der Änderungszeit von `site.json`, der Sprache
und dem Anmeldestatus; danach `make_conditional(request)` wie beim Feed.

**Umgesetzt als:** `_cache_headers()` in `app.py` (after_request am
`public_app`). Der Fingerabdruck stammt aus dem **fertigen Rumpf**, nicht aus
Änderungszeiten der Ablagen — damit kann kein neues Feld vergessen werden.
Gespart wird die Übertragung, nicht das Rendern.

**Haken, der beim Weiterbauen gilt:** Seiten mit Mitgliederinhalt dürfen
**niemals** `public` bekommen. Erkannt wird das am Sitzungs-Cookie `usession`;
liegt eines an, geht `private, no-store` heraus und gar kein ETag. Wer diese
Prüfung durch etwas Genaueres ersetzt, muss dieselbe Richtung wahren: im
Zweifel `private`, nie `public`. Seiten mit Aufrufzähler (Beitragsseiten,
Startseite mit Zähler) ändern sich bei jedem Aufruf und bekommen deshalb nie
ein 304 — das ist so richtig und kein Fehler.

### 8. Import aus WordPress

Es gibt keinen. Wer von WordPress herüberzieht, tippt Beiträge, Seiten und
Schlagwörter ab — der Grund, warum MyPage heute eher ein Zweitsystem als ein
Ersatz ist. Ein Leser für die WXR-Datei (Beiträge, Seiten, Schlagwörter, Bilder)
ändert das.

**Haken:** Die Bilder stecken als absolute Adressen im Text und müssen beim
Import heruntergeladen, durch `_store_upload_image()` geschickt und im Markdown
ersetzt werden. Das Herunterladen ist ein Zugriff auf eine vom Benutzer
angegebene Adresse — die SSRF-Prüfung über `ipaddress` ist dort Pflicht
(gleiches Muster wie beim GitHub-Import). WXR ist zudem XML mit
HTML-Beitragstext: der Text muss durch dieselbe Bereinigung wie eigene Eingaben,
nicht ungeprüft übernommen. Aufwand ~2 Tage.

### Kleinkram, gesammelt

- ~~`updated`/`dateModified` fehlt am Beitrag komplett~~ — erledigt mit v0.13.4.
- **404-Liste, mögliche Erweiterungen** (v0.11.22 bringt die Liste selbst):
  eine HA-Benachrichtigung, wenn eine Adresse mit der Marke „eigener Link"
  neu auftaucht, wäre der nächste sinnvolle Schritt — dann muss niemand
  nachsehen. Voraussetzung ist eine Entprellung: Ein einzelner kaputter Link
  wird von jedem Bot mehrfach abgeklappert und dürfte nicht jedes Mal melden.
  Ebenfalls denkbar: ein Vorschlag für das Weiterleitungsziel aus der Ähnlichkeit
  zu vorhandenen Slugs (`/bibliothek/rhodos` → `/bibliothek/rhodos-2`).
- **Menü-Baukasten:** Die Navigation entsteht automatisch aus den vorhandenen
  Sektionen und den eigenen Seiten. Kein frei gesetzter Menüpunkt, kein
  Untermenü, kein eigenes Fußzeilenmenü.
- **Kommentare nur für Mitglieder** (`blog_comment()` bricht ohne
  `current_member` mit 403 ab). Gäste mit Freigabe wären der WordPress-Weg. Die
  jetzige Regelung ist eine bewusste Entscheidung gegen Spam, kostet aber
  Reichweite — vor einem Umbau gehört geklärt, ob Moderation und Rate-Limit dafür
  reichen.
- **Formulare** kennen kein Dateifeld und keine Bedingungslogik
  (`FORM_FIELD_TYPES`). Ein Dateifeld zieht Quota, Virenfrage und Aufräumen nach
  sich — nicht nebenbei zu machen.
- ~~**Medienverwaltung** ohne Suche, ohne Ersetzen einer Datei, ohne Ordner~~ —
  **erledigt mit v0.11.17.** Suche über Herkunftsname, Etiketten,
  Alternativtexte und Fundstellen; Dialog *Datei verwalten* mit „Verwendet in";
  Ersetzen unter gleichem Dateinamen. Dazu **Ordner nur im Admin** (v0.11.18):
  eine Ebene, ein Ordner je Datei, Mehrfachauswahl im Raster zum Einsortieren.
  Im Dateisystem wandert nichts — der Dateiname steht in jeder Einbindung und
  in bereits veröffentlichten Adressen, ein echtes Verschieben zerrisse sie
  alle. Ordner und Etiketten haben getrennte Rollen: der Ordner sagt, wo eine
  Datei liegt (genau einer), das Etikett, was drauf ist (beliebig viele).

  **Fallstricke für spätere Arbeit am Modul:**

  - `uploads_meta.json` trägt jetzt zwei Karten (`alts` und `files`). Wer eine
    dritte hinzufügt, muss sie in `_uploads_meta_forget()` mit aufräumen und
    über `_uploads_meta_update()` schreiben — wer die Datei lädt, ändert und
    speichert, überschreibt zwischendurch Geschriebenes der anderen Karte.
  - `_usage_entities()` bestimmt, was „Verwendet in" kennt. Fehlt dort ein
    Bereich, meldet die Verwaltung „nirgends verwendet", obwohl das Bild
    eingebunden ist. Der **Löschschutz** hängt weiterhin an `_reference_blob()`
    und nicht an dieser Liste — ein Vergessen kostet damit keine Datei.
  - Ersetzen geht nur für `.webp`. `_store_upload_image()` schreibt immer WebP;
    in eine `.png` geschrieben, lieferte die Datei WebP-Daten unter falscher
    Endung aus.
  - Die `-ai`-Kennzeichnung steckt im Dateinamen und übersteht das Ersetzen
    deshalb. Das ist Absicht und die vorsichtige Richtung: ein gekennzeichnetes
    Bild bleibt gekennzeichnet.
  - Der Bild-Zwischenspeicher heißt jetzt `<stamm des bildes>-<schlüssel>.webp`.
    Wer das Namensschema ändert, muss `_wm_cache_forget()` und
    `_unused_wm_cache()` gleichzeitig mitziehen — sonst räumt das Aufräumen
    entweder nichts mehr weg oder die Fassungen lebender Bilder.
  - Ordner sind eine reine Anzeige-Angabe in `uploads_meta.json`, eine Ebene
    tief. Wer Unterordner nachrüstet, braucht Baum, Brotkrumen und ein
    Umbenennen ganzer Zweige — und muss `_upload_folder_clean()` ändern, das
    Schrägstriche heute absichtlich zu Leerzeichen macht.
  - Die Ordnerliste in `/api/uploads/list` kommt aus der **ganzen** Ablage,
    nicht aus den höchstens 300 gezeigten Kacheln. Wer das umstellt, lässt
    Ordner aus der Leiste verschwinden, sobald ihre Bilder jenseits der
    Kachelgrenze liegen.
  - Browser halten ein ersetztes Bild bis zu einen Tag fest (`max_age=86400` an
    der Auslieferroute). Wer das ändern will, ändert es für **alle** Bilder —
    also Ladezeit gegen Aktualität. Der Admin umgeht es über `?v=<mtime>`.

### Empfohlene Reihenfolge

7 (Cache) und 2 (Blättern) sind mit v0.11.16 erledigt, 1 (`srcset`) mit
v0.13.1, 3 (schema.org) mit v0.13.4. Offen sind 5 (Revisionen) und 6
(Archivseiten) als mittlere Bauten, danach die großen Bauten 4 und 8.

**Bewusst nicht vorgesehen:** ein Erweiterungssystem nach Art der WordPress-Plugins,
ein Shop und Mehrsprachigkeit über DE/EN hinaus. Alle drei ziehen mehr Wartung
nach sich, als sie dieser Zielgruppe bringen.

---

## Inhaltsmodule — Benennung, freie Überschriften, neue Bausteine

**Stand:** Der Reiter „Inhalte" führt 20 Module (`section_order` in `app.py`), fünf davon
sind reine Sortier-Platzhalter für eigene Reiter (Blog, Projekte, Bibliothek, Formulare,
Reiseblog). Aus der Durchsicht am 28.08.2026 sind folgende Vorhaben offen.

### 1. Freie Überschrift für jedes Modul — erledigt mit v0.11.36

Umgesetzt wie vorgesehen: `sections.section_titles = {<key>: {'de': '', 'en': ''}}`,
gelesen über `section_title()`, im Admin ein Feldpaar je Modul (Makro `sect_title` in
`admin.html`, Eingabefelder `st-<key>_de/_en` mit der Standardüberschrift als Platzhalter).
Der alte Werdegang-Eintrag wandert beim Laden über `_migrate_section_titles()` in die neue
Ablage; die Felder `timeline_title_de/en` bleiben als Rückfallebene bestehen und werden
beim Speichern mitgezogen.

**Fallstricke für später:**

- Countdown und Freitext haben bereits eigene Titelfelder und stehen deshalb nicht in
  `SECTION_TITLE_KEYS`. Wer sie aufnimmt, hat zwei konkurrierende Überschriften.
- `/api/sections` ersetzt `section_titles` **vollständig**. Der Admin schickt immer alle
  Felder (`collectSectionTitles()`, gefüllt aus `fillSections()` bei jedem `loadSite()`);
  wer die Route von anderer Stelle mit einem Teil-Objekt aufruft, löscht die übrigen Titel.
- Leere Paare werden nicht gespeichert — sonst wüchse die Ablage mit jedem Speichern um
  20 leere Einträge.
- Die Navigationsleiste zieht denselben Wert (`sec_titles` in der Startseiten-Route), sonst
  stünde in der Leiste ein anderer Name als über dem Abschnitt.

### ~~2. Umbenennungen (reine Locale-Arbeit)~~ — erledigt mit v0.21.4

Umgesetzt wie unten beschrieben, mit einer Abweichung bei der Zeitleiste: Das Admin-Label
kommt aus dem neuen Schlüssel `timeline_label`, `timeline_heading` bleibt „Werdegang“ und
ist weiter die öffentliche Standard-Überschrift. Die KI-Texte an den Angeboten (`sv_ai_*`)
sind mit umbenannt. Die alten Wörter stehen als Suchwörter in `SP_KW`, damit Strg+K sie
weiter findet. Ursprünglicher Plan:

Die internen Keys sind bereits generisch (`news`, `services`, `timeline`), betroffen sind
also nur die sichtbaren Bezeichnungen in `de.json`/`en.json`:

- „Leistungen" → **Angebote** (`services_heading`): passt dann auch für Verein, Restaurant,
  Dienstleister; die Felder (Symbol, Preis, Text) bleiben unverändert.
- „Aktuelles" → **Meldungen** (`news_heading`): weniger auf einen Seitentyp festgelegt.
  „News" bewusst nicht — im deutschen Locale ist „Meldungen" das genauere Wort.
- „Werdegang" → **Zeitleiste** als Admin-Label (`timeline_heading`): der interne Name ist
  schon `timeline`, die öffentliche Überschrift bleibt frei wählbar (siehe 1).

Keine Migration nötig, da keine Schlüssel wandern.

### ~~3. Inhaltsverzeichnis aus den Markdown-Überschriften~~ — erledigt mit v0.23.0

Umgesetzt mit `TocExtension` in `_md_extensions()`: IDs an **allen** Überschriften,
mit Präfix `h-` (eigene `_md_slug()`), ohne `[TOC]`-Marker. Das Verzeichnis baut
`md_toc()` **getrennt** vom Text, die Vorlagen setzen es davor — vorangestellt im
`render_md()`-Ergebnis stünde es in Meta-Beschreibung, Mitglieder-Anriss und
Lesezeit. Häkchen `toc` an Seite, Bibliothek-Eintrag und `sections.freetext`.

**Fallstricke für später:**
- `render_md()` und `md_toc()` müssen dieselben Erweiterungen benutzen (beide über
  `_md_extensions()`), sonst zeigen die Links auf IDs, die es nicht gibt.
- IDs sind nur **innerhalb eines Textes** eindeutig. Stehen zwei Markdown-Texte auf
  einer Seite (Startseite: Freitext, Über uns, FAQ …) mit gleicher Überschrift,
  gibt es die ID doppelt; der Sprung geht dann zur ersten. Bisher hingenommen.
- Bei gesperrten Mitglieder-Inhalten kein Verzeichnis (`not locked` an den Routen).
- `legal()` erkennt eine eigene Hauptüberschrift an `startswith('<h1')` — das
  greift auch mit ID-Attribut noch.

Ursprünglicher Plan:

`render_md()` läuft mit `nl2br, sane_lists, tables, fenced_code` — **ohne** `toc`. Deshalb
bekommen Überschriften keine `id`, es gibt also keine Sprungziele. Die Extension nachrüsten
liefert beides: IDs und ein fertiges Verzeichnis.

**Kein eigenes Modul.** Ein Verzeichnis ohne den zugehörigen Text ist sinnlos, und auf einer
Startseite mit 20 Abschnitten wäre unklar, worüber es führt. Richtiger Ort ist eine
Checkbox „Inhaltsverzeichnis voranstellen" bei Freien Seiten, Freitext und
Bibliothekseinträgen.

Fallstrick: `toc` schreibt IDs in bestehendes HTML. Das ist verträglich, ändert aber die
Ausgabe aller bereits veröffentlichten Texte — vor dem Umstellen einmal gegen den
Rauchtest laufen lassen.

### 4. Neue Module — vier gebaut mit v0.11.37

Umgesetzt: **Zahlen/Fakten** (`facts`), **Partner/Logos** (`partners`), **Videos**
(`videos`) und **Downloads** (`downloads`). Alle vier verhalten sich wie die
bestehenden Abschnitte: sortierbar, ausblendbar, auf Mitglieder beschränkbar, mit
eigener Überschrift aus Punkt 1.

**Fallstricke für später:**

- **„Über uns“ (`about`, v0.14.0)** steht in `SECTION_FRONT`: Fehlt es in einer
  gespeicherten Reihenfolge, setzt `merge_section_order()` es nach vorn statt
  ans Ende (gilt beim Speichern und auf der Startseite). Im Admin steht das
  Panel deshalb als erstes im DOM. Bereinigt wird über `clean_about()`, das
  auch die KI-Antwort durchläuft; `about_cta_url()` lässt nur Anker, eigene
  Pfade, http(s), mailto und tel durch.
- Ein neues Modul muss an **fünf** Stellen eingetragen werden, sonst fehlt es
  irgendwo lautlos: `DEFAULT_SITE['sections']`, `DEFAULT_SITE['section_order']`
  (daraus entsteht `SECTION_KEYS`), das Sanitizing in `/api/sections`, `section_defs`
  in der Startseiten-Route (Anker, Locale-Key, Sichtbarkeit) und der `{% elif %}`-Zweig
  in `public.html`. Im Admin kommen Panel, Zeilen-Bauer, `fillSections()` und
  `saveSections()` dazu.
- `videos` nimmt nur Adressen an, die `parse_video()` erkennt. Das ist Absicht: eine
  beliebige Adresse als iframe zu laden hieße, jeder fremden Seite den Rahmen zu öffnen.
- `downloads` speichert nur Dateinamen, die `_DOC_FILE_RE` entsprechen, und die
  öffentliche Route `/download/<name>` liefert ausschließlich Dateien aus, die im
  Abschnitt stehen. Ohne diese Liste wäre sie ein offener Zugriff auf die ganze
  Dokumentenablage — dort liegen auch die PDFs gesperrter Bibliothek-Einträge.
  Ausgeblendete und Mitglieder-Abschnitte sperren die Route mit.
- Der statische Export nimmt die Download-Dateien mit (`pages['download/<datei>']`),
  aber nur wenn der Abschnitt sichtbar und nicht auf Mitglieder beschränkt ist.
- `/api/upload-doc` ist derselbe Endpunkt wie `/api/library/upload-doc`; beide legen in
  `DOCS_DIR` ab. Wer den alten Pfad entfernt, bricht eine offene Oberfläche nach einem
  Update.

Layout-Bausteine dagegen weiterhin **nicht** als Module:

- ~~**Hero** ist faktisch das Profil (Name, Tagline, Bio, Avatar). Statt eines neuen Moduls
  dort Hintergrundbild und zwei Buttons ergänzen.~~ — **erledigt:** Hintergrundbild über
  das Hero-Layout `banner` (`design.hero_layout` + `design.hero_image`), Buttons über
  `profile.cta` (erster primär, weitere als Rahmen-Knopf), dazu der abschaltbare
  E-Mail-Knopf (v0.21.0).
- ~~**Call-to-Action** und **Teaser/Karten** lassen sich als **Blockvorlagen** im
  Freitext-Abschnitt lösen.~~ — **erledigt mit v0.23.0.** Knöpfe unter den
  Freitext-Feldern (`ftInsertBlock()`), Markdown in `<div class="md-cta|md-cards|md-card"
  markdown="1">` über die Erweiterung `md_in_html`. Platzhaltertexte `blk_t_*` kommen in
  beiden Sprachen als `blk` aus der Admin-Route. CSS steht in `public.html`, `page.html`
  und `library_entry.html` — **nicht** in `post.html`, ein in einen Beitrag kopierter
  Block bleibt dort ungestaltet. Die Admin-Vorschau (`mdToHtml()`) lässt genau diese
  drei `<div>`-Zeilen und `</div>` als HTML durch, alles andere bleibt maskiert.
- **Galerie** und **Banner/Hinweis** sind bereits vorhanden (Fotoalben mit Diashow;
  `design.banner_*` samt `_banner.html`, wegklickbar über localStorage).

### 5. Bewusst global, nicht als Modul

Navigation, Footer, Impressum/Datenschutz, SEO-Titel und Meta-Description, Open Graph,
Favicon, 404-Seite, Weiterleitungen, Rollen, Backup/Revisionen, Sitemap, robots.txt,
DE/EN, Dark Mode und Custom CSS bleiben Website-Funktionen — alle sind bereits so gebaut.

**Cookie-Einwilligung ist nicht vorgesehen:** Der Besucherzähler arbeitet mit einem Hash
statt einem Tracking-Cookie, die Karte ist OpenStreetMap, Videos laufen über die
nocookie-Variante. Es gibt nichts einzuwilligen. Kommt später etwas Einwilligungspflichtiges
dazu, gehört der Dialog zu den globalen Funktionen, nicht in die Modulliste.

### Empfohlene Reihenfolge

Alles erledigt: 1 (v0.11.36), 2 (v0.21.4), 3 und die CTA/Teaser-Vorlagen (v0.23.0),
4 (v0.11.37) samt Hero-Erweiterung.

---

## Daten auf dem Server: Verschlüsselung und Personenbezug

**Stand (Analyse vom 02.09.2026, v0.11.51).** Verschlüsselt sind nur die geheimen
Einstellungsfelder (`settings.json` + `settings.key`, Fernet) und die Direktnachrichten
(`dm.json` + `dm.key`). Gehasht sind das Admin-Passwort (`admin_login.json`) und die
Mitglieder-Passwörter (`users.json`), beides scrypt. Alles andere liegt im Klartext:
Inhalte, Uploads, Mitglieder-Dateien — und vor allem die drei Ablagen mit Personenbezug:

- `messages.json` — Kontaktformular: Name, E-Mail, Nachrichtentext
- `subscribers.json` und `users.json` — E-Mail-Adressen der Abonnenten und Mitglieder
- `visits/*.csv`, das Besucher-Log, `audit.json` und das Benutzer-Journal — jeweils mit
  **ungekürzten IP-Adressen**

**Einordnung, damit sie später nicht neu erarbeitet werden muss:** Verschlüsselung auf der
Platte hilft nur gegen kalte Kopien (gestohlener Datenträger, verschlampte Sicherung,
Snapshot beim Hoster). Gegen einen Angreifer, der die laufende Anwendung übernimmt, hilft
sie nicht — der Schlüssel muss auf derselben Maschine liegen. Der grösste Hebel liegt
deshalb ausserhalb des Add-ons (verschlüsseltes Dateisystem, verschlüsselte Backups,
Dateirechte 700 auf den Datenordner, kurze Aufbewahrung des Besucher-Archivs). Standalone
liegt `settings.key` zwangsläufig neben `settings.json`, siehe die Begründung in
`settings.py` — wer den Datenordner hat, hat auch die Tokens.

**Zwei Vorhaben, die das Add-on selbst verbessern würden:**

1. **Automatische Backups mit Passphrase verschlüsseln.** In `autobackup/` liegen heute
   Mitglieder-Adressen und Kontaktnachrichten lesbar. Das Backup-ZIP lässt `settings.key`
   bewusst weg, Tokens sind darin also unlesbar — der Rest nicht. Zu klären: Wo die
   Passphrase herkommt (Betreiber-Seite wie beim Speicherlimit, nicht im Admin-Panel?),
   und wie das Einspielen mit einem vergessenen Kennwort umgeht.
2. **IP-Kürzung als Option** (letztes Oktett bei IPv4, untere 80 Bit bei IPv6) für
   Besucher-Log, Besucher-Archiv, Audit und Benutzer-Journal. Datenschutzrechtlich der
   grössere Hebel als jede Verschlüsselung. Zu klären: Was das für die Bot-Erkennung über
   Rechenzentrums-Netze und für die Länderzuordnung bedeutet — beide arbeiten heute auf der
   vollen Adresse. Der Brute-Force-Schutz muss unangetastet bleiben, dort ist die genaue
   Adresse der Zweck.

**Guardrail-Regel beachten:** Beides als abschaltbare Option bauen, Standard sicher.

## Sicherheits-Kopfzeilen: Stufe 2 (offen seit 0.11.52)

Stand nach 0.11.54: Die Content-Security-Policy liegt an, die Einstellung `csp_mode`
schaltet zwischen *Nur melden*, *Durchsetzen* und *Aus*. Auf gizmonet.de läuft sie
durchgesetzt; ein Playwright-Durchlauf über 81 Seitenaufrufe (alle 32 sitemap-Adressen,
beide Sprachen, dazu Suche, Blog-Blätterung, `/bereich`, 404) fand null Verstöße —
abgesichert über eine Positivkontrolle, die absichtlich `connect-src` verletzt. Vom
vorgeschalteten Proxy kommen HSTS, `X-Frame-Options`, `Origin-Agent-Cluster`,
`X-DNS-Prefetch-Control` und `X-Permitted-Cross-Domain-Policies`.

Offen, nach Gewicht:

1. ~~**Markdown sanitisieren**~~ — **erledigt mit v0.11.67** (`sanitize_html()` mit `nh3`
   und Erlaubnisliste in `render_md()`). Ursprüngliche Beschreibung: `render_md()` reicht rohes HTML
   unverändert durch; `markdown.markdown('<script>alert(1)</script>')` liefert genau das
   zurück. Solange nur der Admin schreibt, ist das gewollt (eigene `<div>`-Blöcke in
   Beiträgen). Über `fetch_github_readme()` landet aber **fremdes** Markdown in `long_de`
   eines Projekts und damit auf einer öffentlichen Seite. Naheliegend: `nh3` mit einer
   Erlaubnisliste, entweder generell oder nur auf dem Import-Pfad. Die CSP fängt davon
   heute den Skript-Aufruf ab, aber weder ein `<img onerror=…>` noch eingeschleustes
   Layout — sie ist die zweite Verteidigungslinie, nicht der Ersatz.
2. **`'unsafe-inline'` loswerden.** Solange es in `script-src` steht, greift die Regel nur
   gegen fremde Quellen, nicht gegen eingeschleusten Code im eigenen HTML. Dafür müssen die
   Inline-Handler weg: rund 376 in `admin.html`, 237 in den Spiele-Vorlagen, 50 in den
   öffentlichen — umzubauen auf `data-*`-Attribute plus Event-Delegation. Erst danach trägt
   `script-src 'self' 'nonce-…'`. Für die Stile geht ein Zwischenschritt schon vorher:
   `style-src 'self' 'nonce-…'; style-src-attr 'unsafe-inline'` blockiert eingeschleuste
   `<style>`-Blöcke und lässt die rund 600 `style="…"`-Attribute in Ruhe.
3. **Meldeweg für Verstöße.** Heute sieht man einen Treffer nur, wenn man selbst die
   Konsole offen hat — bricht etwas bei einem Besucher, bleibt es unbemerkt. Mit `report-to`
   plus einer Sammelroute (gedrosselt, Höchstzahl je Stunde, nur eigene Direktiven, sonst
   füllen fremde Erweiterungen die Datei) landen sie im Admin. Der Punkt, der beim Umstellen
   auf *Durchsetzen* am meisten Arbeit abnimmt — auch für alle, die MyPage sonst noch
   einsetzen.

Kleinkram — **erledigt mit v0.21.4:**

- ~~`Cross-Origin-Opener-Policy` und `Cross-Origin-Resource-Policy` fehlen.~~ COOP
  `same-origin` an jeder Antwort, CORP `same-origin` **nur an HTML** — Bilder, Feeds und
  Downloads müssen fremd einbindbar bleiben (Newsletter im Webmailer, RSS-Leser, die
  Design-Vorschau im Admin lädt vom Nachbarport).
- ~~`img-src http:` auf `https:` eindampfen.~~ `_csp_common()` lässt `http:` nur bei einer
  http-Anfrage drin (gleiche Herleitung wie `_cookie_secure()`), gilt für Seite und Admin.
  Kein Bruch zu erwarten: Gemischte Bilder hebt der Browser vor der CSP-Prüfung auf https an.
- ~~Das `pollvid`-Cookie geht ohne `Secure` raus.~~ Jetzt `secure=_cookie_secure()`.
- ~~`frame-src` mit YouTube und Vimeo ungeprüft.~~ Abgeglichen mit `parse_video()`: beide
  Hosts stimmen. Dabei gefunden: Die **OpenStreetMap-Karte** (`loadMap()` in `public.html`)
  lädt ein iframe von `www.openstreetmap.org`, das fehlte — bei `csp_mode = on` blieb die
  Karte nach dem Klick leer. Der Playwright-Lauf hatte das nicht gesehen, weil Karte und
  Video erst auf Klick laden. Nachgetragen in `_CSP_PUBLIC_TAIL`.

---

## Aus dem Audit vom 04.12.2026 (offen)

Punkte 1 (Ingress nur noch 172.30.32.2) und 2 (Laden → Ändern → Speichern
unter einer Sperre, `@_holding`) sind mit v0.30.1 erledigt. Offen:

- **Test für die Ingress-Grenze** (`test_routes.py`, bei den Ingress-Checks um
  Zeile 527): `X-Ingress-Path` von `172.30.32.1` und `172.30.33.5` muss `401`
  liefern. Bisher prüft der Test nur `.32.2` (ja) und `.34.9` (nein).
- **Sitzungsdateien ohne Sperre** (`save_sessions`, `save_user_sessions`):
  beide iterieren das Dict, während andere Threads es ändern, und alle
  Schreiber teilen sich `<datei>.tmp`. Lösung: `with _sess_lock:` und in
  `_atomic_write_json` ein eindeutiger Temp-Name per
  `tempfile.mkstemp(dir=os.path.dirname(path))`.
- **stats.json bei jedem Seitenaufruf komplett neu geschrieben**
  (`count_visit`): samt Besucher-Log (500–10 000 Einträge) und `fsync`.
  Aufrufe im Speicher sammeln wie `_traffic_pending` und im vorhandenen
  `_traffic_flush` mitschreiben.
- **Abgelaufene unbestätigte Newsletter-Anmeldungen** werden nie gelöscht
  (`newsletter_subscribe`). Beim Anmelden vorher filtern:
  `confirmed or confirm.exp > now`.
- **Fünfzehn fast gleiche load_*/save_*-Paare** zu einem Helfer
  `_json_load(path, lock, default)` / `_json_save(path, lock, data)`
  zusammenlegen (rund −120 Zeilen).
- **2FA-Code im Zeitfenster mehrfach verwendbar** (`totp_verify`): zuletzt
  angenommenen Zeitschritt in `2fa.json` merken, gleiche/ältere ablehnen.
- **Leere Einträge in Sperrlisten** (`is_rate_limited` legt
  `_failed_attempts[ip]` an, `_contact_times` ebenso): leere Listen per `pop`
  entfernen.
- **bump_post_view lädt stats.json zweimal**: einmal laden, Bot-Prüfung davor.

