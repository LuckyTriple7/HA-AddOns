# TUIWatch

Reisepreis-Tracker für TUI-Pauschalreisen. Verfolgt den Preis konkreter
Angebots-URLs und zeigt den Verlauf mit Hoch/Runter-Anzeige.

## Installation

1. Add-on installieren und starten.
2. Über **OPEN WEB UI** (Ingress) öffnen oder direkt über Port `17794`.
3. Beim Direktzugriff mit `username`/`password` aus der Konfiguration anmelden.

## Konfiguration

Seit **0.104.0** stellst du alles im Zahnrad rechts neben **Alle prüfen** ein — nicht mehr in den Add-on-Optionen. Vorteile: Es geht ohne den Umweg über die HA-Konfigurationsseite (und damit auch ohne Home Assistant), und Tokens sowie Passwörter liegen **verschlüsselt** in `settings.json` statt im Klartext in `options.json`.

Beim ersten Start nach dem Update übernimmt TUIWatch die bisherigen Optionen automatisch — du musst nichts abtippen.

### Add-on-Optionen (Home Assistant)

Hier stehen nur noch die Login-Daten. Sie bleiben bewusst in Home Assistant: Damit kommst du auch dann wieder hinein, wenn du dich über die Oberfläche aussperrst.

```yaml
username: admin          # Login (Direktzugriff)
password: secret         # bitte ändern!
session_hours: 24        # Dauer der Anmeldung
twofa_reset: false       # Notzugang: Zwei-Faktor-Abfrage überspringen
```

### Zwei-Faktor-Anmeldung (seit 0.117.0)

Unter Zahnrad → Einstellungen → **🔐 Anmeldung** → **Einrichten**: QR-Code mit
einer Authenticator-App scannen (Google Authenticator, Aegis, 2FAS, 1Password …),
angezeigten Code eingeben, **Aktivieren**. Danach erscheinen einmalig
**10 Backup-Codes** — sichern, jeder funktioniert einmal anstelle des App-Codes.

- Gilt nur für den **direkten Login** über Port 17794. Über Home Assistant
  (Ingress) hat HA bereits angemeldet, dort ändert sich nichts.
- **Gerät merken:** Beim Code lässt sich „Dieses Gerät … Tage merken" anhaken,
  dann fragt TUIWatch dort nur noch Benutzername und Passwort. Die Dauer stellt
  die Option **Gerät merken (Tage)** ein (Standard 30, 0 = nie merken); ein
  Verkürzen gilt sofort auch für schon gemerkte Geräte. **Gemerkte Geräte
  vergessen** setzt alle zurück.
- **Abschalten** verlangt einen aktuellen Code oder Backup-Code.
- **Eigene Reverse-Proxys** (Einstellung `trusted_proxies`): Nur von dort
  eingetragenen Adressen werden `X-Forwarded-For`/`X-Real-IP` geglaubt — für die
  Login-Sperre und die Kommentar-Bremse der öffentlichen Links. Leer = immer
  der direkte Absender. Hinter Cloudflare dessen Netze mit eintragen.
- Ändert sich die Adresse von Home Assistant, Nextcloud oder dem SMTP-Server,
  verfällt das dazu gespeicherte Token bzw. Passwort und muss neu eingetragen
  werden.
- **Notzugang**, falls Handy und Backup-Codes weg sind: in Home Assistant beim
  Add-on unter Konfiguration **twofa_reset** einschalten (ohne HA:
  `"twofa_reset": true` in `options.json`). Solange sie an ist, fragt der Login
  keinen Code ab — gelöscht wird nichts. Danach die 2FA in den Einstellungen
  abschalten oder neu einrichten und die Option wieder ausschalten.

Die übrigen Optionen sind seit **0.104.1** aus dem Schema entfernt und tauchen in der HA-Konfigurationsseite nicht mehr auf. Beim Update auf 0.104.0 wurden ihre Werte bereits einmalig nach `settings.json` übernommen.

### Zahnrad → **Einstellungen**

Gespeichert wird in `settings.json` im privaten Datenverzeichnis des Add-ons (`/data`, neben `options.json`), in 13 Kategorien von *Prüfen & Zeitplan* über *Benachrichtigungen* und *KI* bis *Backup*. Jede Einstellung bringt ihre Erklärung mit — dieselben Texte, die vorher auf der HA-Konfigurationsseite standen.

Der Dialog ist zweispaltig: **links die Kategorien**, rechts die Felder der gewählten Kategorie. Dazu:

* **Suchfeld** oben — filtert über Beschriftung *und* Erklärtext quer durch alle Kategorien. „chromium" findet so den Browser-Fallback, ohne dass man weiß, in welcher Kategorie er steht.
* **Erklärtexte klappen hinter dem ⓘ auf**, statt dauerhaft zu stehen. Vollständig erhalten, aber nicht mehr im Weg.
* **Punkt vor der Kategorie** bei allem, was Zugangsdaten braucht (Telegram, E-Mail, Nextcloud, KI): gefüllt = hinterlegt, offen = fehlt. So sieht man Einrichtungslücken, ohne hineinzuklicken.
* **Speichern-Leiste unten** bleibt stehen und zählt die offenen Änderungen — auch über Kategoriewechsel hinweg, gespeichert wird immer alles zusammen.

* **Geheime Felder** (Telegram-Token, SMTP-Passwort, Nextcloud-App-Passwort, Anthropic-/Gemini-/Perplexity-/LiteLLM-Key) werden mit `settings.key` verschlüsselt und nie an den Browser zurückgegeben — er sieht nur „gesetzt"/„nicht gesetzt". Ein **leeres Feld heißt „unverändert lassen"**; zum Entfernen den Knopf **Löschen** benutzen.
* Fast alles greift **sofort**, ohne Neustart. Ausnahme: `enable_public_share` und `public_port` — der zweite Webserver für die öffentlichen Angebots-Links wird einmalig beim Start gebunden. Der Dialog weist darauf hin.
* Das TUIWatch-Backup enthält `settings.json`, aber **nicht** den Schlüssel `settings.key`. Zugangsdaten sind aus diesem ZIP also nicht lesbar; nach einem Restore auf einer frischen Installation müssen sie einmal neu eingetragen werden.
* Das **Home-Assistant-Add-on-Backup** sichert dagegen `/data` komplett und enthält damit auch den Schlüssel. Es schützt die Zugangsdaten nur, wenn das HA-Backup selbst verschlüsselt (mit Passwort) angelegt wird.

#### Schlüssel sichern

Im Einstellungen-Dialog ganz unten. Der Export verpackt `settings.key` mit einer **Passphrase**, die du eingibst — die Datei darf deshalb neben dem Backup liegen, ohne Passphrase ist sie wertlos (scrypt zur Ableitung, 32 MB Speicher je Rateversuch). Damit lässt sich ein TUIWatch-Backup auf einer frischen Installation samt Zugangsdaten zurückholen.

* Vor Export **und** Import fragt TUIWatch das **Login-Passwort** erneut ab. Nach fünf Fehlversuchen ist die Funktion 5 Minuten gesperrt.
* Die Passphrase wird nirgends gespeichert. Geht sie verloren, ist der Export wertlos.
* Liegt bereits ein **anderer** Schlüssel mit nutzbaren Daten, kommt vor dem Ersetzen eine Warnung — die damit verschlüsselten Zugangsdaten wären danach unwiderruflich unlesbar.
* Werte außerhalb des erlaubten Bereichs werden auf die Grenze gezogen (z. B. `poll_interval` nie unter 600 Sekunden).

## Reise hinzufügen

1. Auf tui.com die Reise mit Datum, Personen und Abflughafen suchen.
2. Die URL der Angebotsseite kopieren (Format:
   `https://www.tui.com/pauschalreisen/suchen/angebote/<Hotel>/<id>/offer/?...`).
3. Im Web-UI einfügen → **Hinzufügen**. Der erste Preis wird sofort geprüft.

## Hotels suchen

Über **🔍 Hotels suchen** kannst du eine ganze **Region** durchsuchen — auf drei Wegen:

**1. Suchmaske (empfohlen, ohne URL):**
- **Reiseziel** über den Picker wählen — Drilldown **Land → Region → Insel** (z. B.
  Spanien → Kanarische Inseln → Gran Canaria); „Ganze Region wählen" auf jeder Ebene.
  Das **Suchfeld** durchsucht **alle Ebenen** auf einmal: Tippst du z. B. „Kanarische
  Inseln", erscheint das Ziel direkt (mit Pfad „— Spanien › Kanarische Inseln"), ohne erst
  Spanien öffnen zu müssen. (Grundlage ist ein Reiseziel-Index, der beim Start im
  Hintergrund aufgebaut und in der Datenbank zwischengespeichert wird.)
- **Abflughafen** (TUI-Liste, zuletzt genutzter wird gemerkt), **Zeitraum von–bis** +
  **Nächte**, **Reisende**.
- **Exakt** (neben „Nächte"): sucht Reisen mit einer Dauer, die **genau dem gewählten
  Zeitraum** entspricht (TUI-nativ `duration=exact`; z. B. 01.07.–05.07. → 4 Nächte).
  Bei aktivem Häkchen bestimmt TUI die Dauer, das Nächte-Feld ist gesperrt und zeigt zur
  Info die Tagesdifferenz.
- **Nächte-Hinweis**: passt die eingegebene Nächtezahl nicht in den Zeitraum
  (z. B. 01.07.–03.07. mit 5 Nächten), erscheint ein Hinweis (die Suche läuft trotzdem).
- **Reset** setzt die komplette Suchmaske (inkl. Reiseziel, Abflughafen, Datum, Nächte,
  Reisende und Filter) wieder auf die Standardwerte zurück.
- **Fluggesellschaften** (optional): Dropdown mit Mehrfachauswahl — leer = alle. Die
  Auswahl fließt in die Suche **und** in das getrackte Angebot (Preis nur mit diesen
  Airlines).
- **Hotelketten** (optional): Dropdown mit Mehrfachauswahl — leer = alle, sonst Hotels
  einer der gewählten Ketten. Oben die **TUI-Marken** (RIU, ROBINSON, TUI MAGIC LIFE,
  TUI BLUE, TUI KIDS CLUB, TIME TO SMILE, TUI SUNEO, Grupotel, Atlantica), darunter
  **Weitere Ketten** (gut 70 weltweit, z. B. Iberostar, Barceló, Hipotels, Rixos).
- Filter: **TUI** (nur Veranstalter TUI Deutschland; aus = alle), **Nur Direktflug**,
  **Nur Erwachsene** (Adults-Only-Hotels), **Verpflegung** (AI/HP/VP/Frühstück/Ohne —
  Mehrfachauswahl, jeweils inkl. „Plus"-Variante bzw. „laut Programm"), **Lage**
  (Direkt am Strand, Sandstrand, Strand < 500m, Meerseite, Ruhig, Außerhalb —
  Mehrfachauswahl, schränkt weiter ein), **Sterne ≥** (Standard 3),
  **Weiterempfehlung ≥ %** (Standard 80) → **Suchen**.
- **Gespeicherte Suchen:** die kompletten Eingaben unter einem Namen speichern
  („★ Speichern") und später aus dem Dropdown wieder laden — für wiederkehrende Suchen.
  Eine geladene Suche kannst du nach Anpassungen mit **„💾 Änderungen speichern"** ohne
  erneute Namenseingabe überschreiben. Sie liegen in der Add-on-Datenbank und sind damit
  **geräteübergreifend** verfügbar (gleiche Liste auf Handy, Tablet, PC).
- **🔔 Suchabo (Sammel-Alarm):** Jede gespeicherte Suche lässt sich **beobachten** — ist
  eine Suche im Dropdown gewählt, erscheint die Abo-Zeile: **„Beobachten"** anhaken,
  optional einen **Schwellenpreis** (pro Person) und das **Prüfintervall** wählen,
  **Übernehmen**. Zwei Arten:
  - **Mit Schwellenpreis:** TUIWatch **meldet per Telegram/HA**, wenn ein Hotel **neu
    unter die Schwelle** fällt oder ein bereits gemeldetes **noch günstiger** wird (kein
    Spam: je Hotel wird der tiefste gemeldete Preis gemerkt; steigt es über die Schwelle
    und fällt später wieder darunter, kommt erneut eine Meldung).
  - **Ohne Schwellenpreis = Verfügbarkeits-Alarm** (seit 0.121.5): für Suchen, die noch
    keine Treffer liefern, z. B. weil TUI den Zeitraum noch nicht freigeschaltet hat.
    Sobald es Angebote gibt, kommt **einmal** „Jetzt buchbar: N Hotels ab X € p. P."
    mit den günstigsten Hotels, danach nur noch Meldungen über **neu hinzugekommene
    Hotels** — Preisbewegungen werden hier nicht gemeldet. Gezählt wird, was die
    Sterne-/Weiterempfehlungs-Filter der Suche passiert.

  **Prüfintervall je Abo:** stündlich, alle 6 Stunden, 2× täglich oder täglich; „wie
  Prüfintervall" nimmt das allgemeine `poll_interval` (mindestens stündlich). Für einen
  Verfügbarkeits-Alarm reicht 2× täglich. **„Jetzt prüfen"** führt das Abo sofort aus;
  die aktuellen Treffer lassen sich jederzeit über den Link in der Abo-Zeile als normale
  Trefferliste **anzeigen** (inkl. „Tracken"). Aktive Abos sind im Dropdown mit 🔔
  markiert. Wechselt man zwischen Schwellenpreis und Verfügbarkeit (oder ändert die
  Schwelle), beginnt das Meldegedächtnis von vorn.

**2. Aus einem Angebot:** Bei jedem aktiven Angebot der Button **Region** sucht **weitere
Hotels derselben Region** für dieselben Reisedaten/Dauer/Reisende/Abflughafen; Veranstalter
und Verpflegung werden aus dem Angebot vorbelegt.

**3. TUI-URL einfügen:** Unter „Alternativ: TUI-Such-URL einfügen" eine Ergebnis-URL von
tui.com (mit `regionGiataIds=…`) einfügen.

Zeigt TUI für ein Hotel gerade einen **Aktionscode/Coupon** an, erscheint „% Aktionscode
möglich" unter den Angebotsdetails (kein fester Wert — der hängt vom Reisepreis ab,
siehe tui.com für den genauen Betrag). Zutreffende **Lage-Attribute** (Direkt am
Strand, Strand < 500m, Sandstrand, Ruhig, Außerhalb) erscheinen ebenfalls als Pillen
je Treffer — „Meerseite" lässt sich nicht anzeigen, nur beim Filtern verwenden (siehe
Lage-Filter oben).

Die Trefferliste zeigt Hotelname, Sterne, Ort, **HolidayCheck-Weiterempfehlung**,
Verpflegung, Nächte und **Preis pro Person**; **sortierbar** nach Preis, Preis/Nacht,
Weiterempfehlung oder Sternen und über ein **Suchfeld** nach Name/Ort/Verpflegung
filterbar. Je Treffer **Tracken** oder **Öffnen** (tui.com), dazu **Alle tracken**.
Nach dem **Tracken** öffnet sich direkt die **Zimmerauswahl** des neuen Angebots.
Bereits **aktiv** getrackte Hotels sind mit „✓ getrackt" markiert (archivierte zählen
nicht). Der **Tracken**-Button bleibt aber nutzbar: Dasselbe Hotel kann **mehrfach** mit
**unterschiedlichen Suchparametern** (z. B. anderer Zeitraum) verfolgt werden; nur exakt
identische Angebote werden abgelehnt.

**🌤 Klima** (Knopf neben „Suchen", nur bei konfigurierter KI): Klimatabelle des
Reiseziels über alle zwölf Monate — Tages- und Nachttemperatur, **Wassertemperatur**,
Sonnenstunden pro Tag und Regentage, dazu ein kurzer Hinweis je Monat (Regenzeit,
Passatwind, Hochsaison …) und die aus Wetter-Sicht besten Monate (★).

- **Diagramm + Tabelle.** Oben zwei Panels mit gemeinsamer Monatsachse: Temperaturen
  als Linien, Regentage als Säulen (bewusst nicht zwei y-Achsen in einem Bild).
  Überfahren eines Monats zeigt alle Werte als Zeile über dem Diagramm. Die Monate
  deines Reisezeitraums sind in Diagramm und Tabelle hervorgehoben.
- **Wird einmal je Ziel erzeugt und dauerhaft gespeichert.** Klimawerte sind
  langjährige Mittel, kein Wetterbericht — ein erneuter KI-Aufruf brächte nur Kosten.
  Jeder weitere Aufruf kommt aus der Datenbank. **🔄 Neu abrufen** erzwingt eine
  Neuberechnung.
- **Auch von der Hauptseite erreichbar** über den **🌤**-Knopf in der Kopfzeile: dort
  erscheint die Liste aller bereits gespeicherten Ziele (mit Erstellungsdatum und 🗑
  zum Löschen), Klick öffnet die Tabelle. Neue Ziele entstehen über die Suche — nur
  dort gibt es einen Ziel-Picker.
- **Direkt am Angebot** über den Knopf **Klima** (links neben „Reiseführer"): öffnet
  die Tabelle für die **Region** des Angebots — der Server löst sie aus der Hotel-
  giataId auf. Ist sie schon gespeichert, leuchtet der Knopf **grün** und das Öffnen
  kostet keinen KI-Aufruf; ohne Rahmen wird sie beim ersten Klick von der KI erstellt.
- **Automatisch nach jeder Suche vorgeladen**, sofern eine KI konfiguriert ist: beim
  ersten Mal je Ziel kostet das einen KI-Aufruf, danach nie wieder. So steht die
  Tabelle beim Klick sofort da.
- **✉ Als E-Mail** verschickt die Tabelle (kein KI-Aufruf — verschickt wird, was
  gespeichert ist). Die Mail enthält die Tabelle ohne Diagramm: Mail-Clients rendern
  inline-SVG nicht zuverlässig, und die Zahlen sind hier der Inhalt.
- **📋 Markdown** legt Tabelle bzw. Reiseführer als sauberes Markdown in die
  Zwischenablage — zum Einfügen in eine Notiz- oder Wissenssammlung (z. B. die
  Bibliothek von MyPage). Erzeugt wird es aus den gespeicherten Daten, nicht aus der
  Bildschirmdarstellung: Überschriften als `#`, Punkte als `- **Label:** Text`,
  Monatswerte als Markdown-Tabelle. Quellen-Marker der KI (`[3]`, `[11]`) fallen
  dabei weg, kurzlebige Angaben werden als „(kann sich kurzfristig ändern)"
  ausgeschrieben, und beim Reiseführer hängt die Klimatabelle mit dran.
  **Adressen im Text werden zu klickbaren Links** mit der Domain als Beschriftung
  (`[marcopolo.de](https://…)`) — an Ort und Stelle, damit der Satz heil bleibt.
  Die Quellen bleiben also erhalten: Verweise auf öffentlich erreichbare Seiten
  sind üblich, und bei KI-Texten ist die Herkunft eher hilfreich als hinderlich.

**🤖 Reisezeit-Check** (Knopf neben „Suchen", nur bei konfigurierter KI): prüft die
Eckdaten der Maske, bevor du buchst. Vier Punkte:

1. **Reisezeit** — taugt der gewählte Zeitraum für dieses Ziel? Regen-/Trockenzeit,
   Temperaturen (Luft und Wasser), Luftfeuchtigkeit, Wind, Hurrikan-/Monsun-/
   Zyklonsaison.
2. **Saison und Preisniveau** — Haupt-, Neben- oder Zwischensaison, welche Monate an
   diesem Ziel die Schnäppchenmonate sind, dazu Schulferien, Feiertage und lokale
   Großereignisse.
3. **Besserer Zeitraum?** — ein konkreter Alternativtermin, falls einer deutlich mehr
   fürs Geld böte; passt der gewählte schon, sagt die KI das ebenso klar.
4. **Ähnliche Ziele** — 2 bis 4 Alternativen mit vergleichbarem Charakter (Flugzeit ab
   deinem Abflughafen, Klima zur gewählten Zeit, Preisniveau), je mit Vor- und
   Nachteil gegenüber dem Wunschziel.

Mitgeschickt werden nur die Eckdaten der Maske (Ziel, Zeitraum, Dauer, Reisende,
Abflughafen, Verpflegung, Sterne-/Weiterempfehlungs-Filter). Wurde bereits gesucht,
geht zusätzlich eine kurze **Preisstatistik der Treffer** mit (Anzahl, günstigster,
Median, teuerster) — ohne die könnte die KI zum Preisniveau nur allgemein raten.
Das Ergebnis landet im KI-Verlauf als „🤖 Reisezeit-Check".

Die Trefferliste lässt sich **per E-Mail verschicken** (ganz oder nur die markierten
Treffer). Die Kopfzeile der Mail nennt Reiseziel, **Anzahl der Reisenden** und
**Abflughafen** — beides sind Suchparameter und stehen in keiner einzelnen
Trefferzeile; ohne sie ließe sich der verschickten Liste nicht ansehen, für wie viele
Personen die „pro Person"-Preise gelten und ab wo geflogen wird. Die Werte stammen aus
dem Suchlauf, der die Liste erzeugt hat (bei Treffern eines Suchabos also aus dem Abo),
nicht aus dem aktuellen Stand der Suchmaske.

Für jedes Angebot werden angezeigt: ein **Hotelbild** (sofern ermittelbar), Hotelname,
**Ort/Region** (z. B. „Playa del
Ingles, Gran Canaria"; Klick öffnet Google Maps), **Sterne & HolidayCheck-Bewertung**
(Klick öffnet die HolidayCheck-Bewertungen zum Hotel via Google `site:holidaycheck.de`),
Reise-Eckdaten (Nächte, Zimmer, Verpflegung), **Hin- und Rückflug**
(Datum/Uhrzeit/Airline + **Flugnummer**/Direkt), der konkrete **„Günstigster Preis"**
(buchbar), durchgestrichener Vergleichspreis + Rabatt, **Verfügbarkeit** (✓/✗),
ggf. **„kostenlos stornierbar"**, die **Buchungscodes** (TUI-Buchungscode,
Zimmer-Buchungscode, GIATA-Hotel-ID — zum Buchen/Anrufen bei TUI; auch in der E-Mail),
ein Link zur **Hotelbeschreibung als PDF**,
die Veränderung zum letzten Check sowie der **Trend**. Den **Preisverlauf** zeigt der
Button **Verlauf** (Diagramm auf den Verlauf gezoomt + volle Historie als Tabelle). Im
Diagramm markieren **Fähnchen** wichtige Änderungen (Zimmerwechsel, gebuchter Preis,
Wunschpreis, Zurücksetzen) — mit **Mouseover** erscheint Datum + Beschreibung.

**Automatischer Zimmerwechsel:** Ein Angebot ohne fixiertes Zimmer verfolgt immer das
**günstigste**. Ist das ausgebucht, rückt das nächstteurere nach — der Preis springt,
obwohl sich am Markt nichts bewegt hat. Die Verlaufstabelle zeigt an dieser Stelle
jetzt eine Hinweiszeile („Zimmer gewechselt: … → …") direkt unter dem betroffenen
Preis, im Diagramm steht ein Fähnchen und die Preis-Benachrichtigung nennt den Wechsel
mit. Dieser Preisschritt fließt außerdem **nicht** in den Markttrend ein (siehe dort).

**Zimmer von Hand wechseln:** Wählst du selbst ein anderes Zimmer (z. B. weil das
bisherige nicht mehr verfügbar ist), bleibt der erste Check danach **still**: kein
„Preis gefallen/gestiegen", kein „Wieder verfügbar", kein „Günstigerer Termin". Ab dem
nächsten Check wird wieder normal gemeldet.

> Der Preis wird seit v0.3.0 direkt aus der TUI-JSON-API gelesen (schnell und
> robust); bei Störungen schaltet TUIWatch automatisch auf das langsamere
> Browser-Auslesen um. Details: [SCRAPING.md](SCRAPING.md).

### Flugvarianten (seit v0.91.0)

Zu derselben Reise bietet TUI häufig **mehrere Flüge** an — der günstigste ist oft
der mit der frühesten Abflugzeit und den meisten Zwischenstopps. Verfolgt wird
weiterhin der **günstigste**; gibt es Alternativen, zeigt die Angebotskarte
**„✈ N Flugvarianten"** zum Aufklappen: je Variante Preis pro Person, **Aufpreis**
gegenüber dem verfolgten Flug und beide Flugzeiten (Airline, Route, Stopps).

Mit **📌 verfolgen** wird eine Variante fixiert — ab dann verfolgt TUIWatch deren
Preis statt des günstigsten Fluges (z. B. „lieber 51 € mehr für einen
Zwischenstopp weniger"). Die Fixierung lässt sich jederzeit wieder lösen
(**📌 fixiert ✕**). Verschwindet der fixierte Flug aus dem Angebot, löst TUIWatch
die Fixierung automatisch, vermerkt das im Verlauf und verfolgt wieder den
günstigsten Flug. Der Preisverlauf läuft dabei durch — beachte nur, dass ein
Wechsel der Flugvariante den Preis springen lässt, wie beim Zimmerwechsel.

> Getrackt wird der konkrete, buchbare Preis der günstigsten Angebotskarte — nicht
> der unverbindliche „ab"-Lockpreis.

## KI-Fazit, -Vergleich & -Verlauf

> ⚠️ Die Anthropic-/Gemini-/Perplexity-API ist **kostenpflichtig** (eigener
> API-Key, eigenes Konto beim jeweiligen Anbieter). Bei jedem KI-Aufruf
> (Fazit, Vergleich, TripPilot, Auto-Tag, Frag dein Portfolio) entstehen
> reale Kosten nach der Preisliste des gewählten Anbieters. TUIWatch zeigt
> geschätzte Kosten pro Aufruf sowie eine laufende Gesamtsumme seit
> Add-on-Start an — das ist eine Schätzung auf Basis der Token-Zahlen,
> **kein echtes Guthaben** und keine Abbuchung durch TUIWatch selbst; das
> tatsächliche Guthaben/die Abrechnung zeigt nur die jeweilige
> Anbieter-Console. **Bei Perplexity ist es keine Schätzung mehr:** die Agent
> API rechnet jeden Aufruf selbst ab und liefert den Betrag mit (Token-, Cache-
> und Suchkosten zusammen) — TUIWatch übernimmt diese Zahl unverändert. Nur
> falls Perplexity sie einmal nicht mitschickt, greift ersatzweise die alte
> Schätzung: Preistabelle plus die feste Request-Gebühr, die pro Anfrage **mit**
> Websuche anfällt (gestaffelt nach Such-Kontextgröße, TUIWatch fragt immer die
> günstigste Stufe `low` an). Diese Ersatzschätzung liegt eher etwas zu hoch als
> zu niedrig, weil sie die Gebühr auch bei Aufrufen ohne Websuche ansetzt.

Mit hinterlegtem API-Key (`anthropic_api_key`, `gemini_api_key` oder
`perplexity_api_key`, je nach `ai_provider`) erscheinen zusätzliche
**🤖**-Buttons in der Hotelsuche und der Angebotsübersicht (ohne Key sind
sie komplett ausgeblendet).

### KI-Anbieter

`ai_provider` schaltet **global für alle KI-Features** zwischen Anthropic
(Standard), Google Gemini, Perplexity und LiteLLM um (einzelne Funktionen lassen
sich davon abweichend festlegen, siehe [Modell je Funktion](#modell-je-funktion-seit-01210)):
- **Anthropic/Claude:** `anthropic_model` (Standard `claude-opus-5-6`; auch
  `claude-sonnet-5-6`, `claude-haiku-5-5`, `claude-fable-5-1` wählbar —
  schneller/günstiger bzw. teurer; eine alte Auswahl `claude-opus-5`,
  `claude-opus-5-5`, `claude-sonnet-5`, `claude-sonnet-5-5`, `claude-haiku-4-5`
  oder `claude-fable-5` läuft automatisch auf den jeweiligen Nachfolger). Websuche über Anthropics
  `web_search`-Tool, per `ai_max_web_searches` (Standard 12, 1-50)
  gedeckelt — niedriger spart Input-Tokens/Kosten, höher liefert
  gründlichere Antworten bei mehreren Zielen/Hotels.
- **Gemini:** `gemini_model` (Standard `gemini-3.1-pro`; auch
  `gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash` wählbar —
  eine alte Auswahl `gemini-3.5-flash` oder `gemini-2.5-flash` läuft
  automatisch auf `gemini-3.8-flash`). Websuche über
  Google-Search-Grounding — **kein** Äquivalent zu `ai_max_web_searches`,
  Gemini entscheidet selbst, wie oft es sucht.
- **Perplexity:** `perplexity_model` wählt die **Gründlichkeitsstufe** (Standard
  `pplx-low`). Angesprochen wird die Agent API (`/v1/agent`); die alte
  Sonar-Chat-API läuft am 27.09.2026 aus, und die Sonar-**Modelle** gibt es in der
  Agent API bis auf das Basismodell schon jetzt nicht mehr. An ihre Stelle treten
  Perplexitys Presets, die Modell, Systemprompt und Suchparameter bündeln:

  | Stufe | ersetzt | gut für |
  |---|---|---|
  | `pplx-fast` | Sonar | einzelne Fakten, Definitionen, kurze Zusammenfassungen |
  | `pplx-low` | Sonar Pro | alltägliche Recherchefragen mit aktuellen Informationen |
  | `pplx-medium` | Sonar Reasoning Pro | mehrstufiges Browsen, breite Auswertung vieler Quellen |
  | `pplx-high` | Sonar Deep Research | Expertenniveau, erschöpfende Quellenabdeckung |
  | `pplx-xhigh` | — | wie `high`, mit größerem Budget |

  Eine bestehende Sonar-Auswahl wird beim Start automatisch auf die passende Stufe
  gehoben — es ist nichts umzustellen. Perplexity weist für die Presets in eigenen
  Benchmarks durchgehend bessere Ergebnisse aus als für das jeweils ersetzte
  Sonar-Modell, bei `high` zudem oft geringere Kosten je Anfrage als Sonar Deep
  Research.

  **Lange Läufe:** Die gründlichen Stufen recherchieren mehrstufig und brauchen
  dafür Minuten. TUIWatch startet sie deshalb als Hintergrund-Lauf bei Perplexity
  und fragt das Ergebnis danach ab, statt eine Verbindung offen zu halten; das
  Fenster im Browser holt es seinerseits über einen Auftrag ab. Dadurch schneidet
  weder der Browser noch der Ingress-Proxy eine laufende Recherche ab — vorher
  meldete das Fenster „fehlgeschlagen", während der Server in Ruhe zu Ende rechnete
  und das Ergebnis nur noch im KI-Verlauf auftauchte. Wie lange insgesamt gewartet
  wird, steht in der Option „Perplexity: Zeitlimit je Anfrage".

  Ein Äquivalent zu `ai_max_web_searches` gibt es nicht; Perplexity entscheidet
  selbst, wie oft es sucht. Die Websuche lässt sich auch **nicht abschalten**: sie
  gehört fest zum Preset, und das Weglassen des Werkzeugs nimmt sie ihm nicht
  (Werkzeuge werden zusammengeführt, nicht ersetzt). Anders als bei Claude und
  Gemini sucht Perplexity daher auch bei Aufgaben ohne Recherchebedarf.
  Zitat-Marker wie `[1][5]` in der Antwort sind anklickbare Links zur jeweiligen
  Quelle (hochgestellte Zahl) — in Web-UI, PDF-Export und E-Mail.

- **LiteLLM** (seit 0.121.0): ein eigener LiteLLM-Proxy als Anbieter, siehe
  [LiteLLM](#litellm-seit-01210).

Sind **mindestens 2** Anbieter eingerichtet, erscheint im Footer ein
Umschalter („Claude aktiv" / „Gemini aktiv" / „Perplexity aktiv" / „LiteLLM aktiv") —
ein Klick wechselt zyklisch zum jeweils nächsten konfigurierten Anbieter für
alle KI-Features, ohne die Add-on-Konfiguration zu öffnen. Ist nur ein Key
gesetzt, läuft automatisch alles über diesen (der Umschalter bleibt dann
versteckt, `ai_provider` wird ignoriert).

### LiteLLM (seit 0.121.0)

[LiteLLM](https://docs.litellm.ai/) ist ein Proxy vor vielen KI-Anbietern. Mit
**LiteLLM-URL** und **LiteLLM-Key** (virtueller Key aus LiteLLM) in den
Einstellungen wird er zum vierten Anbieter:

- **Modellliste wie bei Nextcloud:** TUIWatch fragt `/v1/model/info` ab und
  bietet die Chat-Modelle an, die der Key darf — welche Modelle TUIWatch sieht,
  steuerst du also in LiteLLM über die Modell-Freigabe des Keys. Die Liste wird
  10 Minuten zwischengespeichert; der Knopf ↻ neben „LiteLLM-Standardmodell" lädt
  sie sofort neu.
- **Angesprochen** wird die OpenAI-kompatible Schnittstelle
  `/v1/chat/completions`. Websuche läuft über `web_search_options`: LiteLLM
  übersetzt das bei Claude in das `web_search`-Werkzeug, bei Gemini in die
  Google-Suche. Eine genaue Zahl wie `ai_max_web_searches` lässt sich hier nicht
  durchreichen — es gibt nur die Stufen low/medium/high (bei Claude 1/5/10
  Suchen); TUIWatch nimmt die nächste Stufe nach oben (bis 1 → low, bis 5 →
  medium, darüber high). Modelle, die laut LiteLLM keine Websuche können, stehen
  mit dem Zusatz „ohne Websuche" in der Liste und laufen ohne Recherche.
- **Kosten** meldet LiteLLM je Aufruf im Header `x-litellm-response-cost` — die
  Kostenanzeige nutzt diese echte Zahl. Fehlt sie, zählt der Aufruf mit 0.
- **Antwort-Cache:** TUIWatch schaltet den Antwort-Cache von LiteLLM je Anfrage
  ab (`cache: no-cache, no-store`), damit „Neu prüfen" und Wiederholen wirklich
  neu fragen.
- **Steuer-Header:** Jede Anfrage trägt `x-caveman-style: off` (ein Plugin, das
  Antworten global kürzt, würde KI-Fazit und JSON-Antworten beschädigen) und —
  abschaltbar über „LiteLLM: Headroom-Kompression umgehen", Standard an —
  `x-headroom-bypass: true`. Headroom kürzt ältere Nachrichten eines Gesprächs;
  bei TUIWatch trifft das nur Folgefragen im KI-Verlauf. Fremde
  LiteLLM-Installationen ignorieren beide Header.

- **Quellen:** Liefert ein Modell seine Quellen als `url_citation` mit (z. B.
  Perplexity Sonar über OpenRouter), werden Nummern wie `[3]` im Text zu Links auf
  die jeweilige Quelle — wie beim direkten Perplexity-Zugang.

Läuft TUIWatch im selben Docker-Netz wie LiteLLM, genügt als URL der
Container-Name, z. B. `http://litellm:4000` (ohne `/v1`).

**Perplexity Sonar über OpenRouter:** Ist OpenRouter in LiteLLM eingerichtet,
lassen sich die Sonar-Modelle als gewöhnliche LiteLLM-Modelle anlegen (Provider
OpenRouter, Custom Model Name z. B. `perplexity/sonar-pro`, API Key
`os.environ/OPENROUTER_API_KEY`). Die Kosten berechnet dann LiteLLM selbst aus
OpenRouters Abrechnung, inklusive Suchgebühr; sie zählen aufs Budget des Keys.
Unterschied zum direkten Perplexity-Anbieter: Das sind die Sonar-Modelle, nicht
die Stufen der Agent API (die laufen weiterhin nur direkt mit eigenem Perplexity-Key), und ein festes Antwortformat (JSON-Schema) kann bei OpenRouter nur
`perplexity/sonar-pro-search` — für Auto-Tags, Buchungsscore, Region-Ausblick und
Reise-PDF-Import also dieses Modell oder ein anderes wählen.

### Modell je Funktion (seit 0.121.0)

Unter Einstellungen → KI lässt sich für jede Funktionsgruppe ein eigenes Modell
wählen, quer über alle eingerichteten Anbieter (Claude, Gemini, Perplexity-Stufen,
LiteLLM-Modelle): KI-Fazit, Vergleich, TripPilot, Portfolio-Frage, Reiseführer &
Klima, Preis-Analysen (Buchungsscore, Kalender-Analyse, Region-Ausblick,
Suchtipps), Auto-Tags, Wochenüberblick und Reisen (PDF-Import, Feldvorschläge).
Beispiel: TripPilot mit `pplx-high`, Vergleich mit `pplx-medium`, Auto-Tags mit
einem günstigen LiteLLM-Modell. „Standard" nimmt den aktiven Anbieter. Ist das
gewählte Modell nicht mehr nutzbar (Anbieter ausgetragen, Modell in LiteLLM
entzogen), fällt die Funktion auf den aktiven Anbieter zurück und das Log
vermerkt es. Folgefragen und Wiederholen im KI-Verlauf bleiben beim Modell bzw.
Anbieter, den du dort wählst.

- **🤖 KI-Fazit** (je Suchtreffer) — Claude durchsucht live das Web (HolidayCheck,
  Tripadvisor, Google, Klimatabellen) und liefert eine ausführliche Einschätzung zu
  **Lage & Strand, Zimmer, Restaurants & Bars, Pool/Wellness, Ausstattung,
  Klima zur Reisezeit** (historische Wassertemperatur/Wetter/Wind für Ort und
  Reisemonat — keine Tagesvorhersage, sondern der langjährige Durchschnitt) sowie
  ein **Preis-Leistung-Fazit**.
- **🤖 Vergleichen** — Checkbox je Suchtreffer (max. 5), schwebende Leiste ruft
  Claude **einmal** für alle ausgewählten Hotels auf: Vergleichstabelle +
  Empfehlung, welches Hotel für wen (Familie, Paar, Party, Ruhe …) am besten passt.
  Genau dieselbe Funktion gibt es auch in der **Angebotsübersicht** über die
  bestehende Mehrfachauswahl (Sammelaktionsleiste → „🤖 Vergleichen").
- **📊 Regionen vergleichen** (Button oben) — bis zu 5 Reiseziele (per Drilldown
  oder Suche, wie beim Ziel-Picker in der Hotelsuche) plus ein Reisemonat
  auswählen; die KI vergleicht sie in einem Aufruf zu **Wetter** (Tages-/
  Nachttemperaturen, Regentage, Sonnenstunden, Wassertemperatur — für den
  gewählten Monat, bei klimatisch heterogenen Zielen wie Thailand mit Hinweis
  auf regionale Unterschiede), **Sicherheit**, **Preisniveau** (Urlaubskosten
  vor Ort plus aktuelle Pauschalreise-/Hotelpreis-Richtwerte), **bester
  Reisezeit**, **Strand & Natur**, **Familienfreundlichkeit** und
  **Nightlife/Party** — jeweils mit 1–5-Punkte-Bewertung, kompakter
  Vergleichstabelle samt Gesamtbewertung und einem Fazit, welches Ziel für
  welchen Urlaubstyp am besten passt. Die TUI-API liefert für Regionen nur
  Namen/IDs, keine Wetter-/Sicherheits-/Preisdaten — die recherchiert die KI
  selbst per Websuche, wie bei Klimatabellen und Reiseführer, mit Quellen-
  verweisen zu den Aussagen. Landet im KI-Verlauf als „📊 Regionen-Vergleich",
  wiederholbar und mit Folgefragen vertiefbar. Der Kriterienkatalog ist wie
  bei TripPilot/Hotelvergleich über „⚙ KI-Prompts" im Footer editierbar (siehe
  [Eigene KI-Prompts](#eigene-ki-prompts)).
- **❓ Frage** (Button oben) — Freitext-Frage, mit **zwei Knöpfen** im Fenster,
  die dieselbe Frage mit unterschiedlichem Kontext verschicken:
  - **📌 Portfolio fragen** — die KI bekommt deine aktuell getrackten Angebote
    mit (Preis, Ort, Sterne/Weiterempfehlung, Trend, Wunschpreis, Tags) und
    antwortet daraus; für alles darüber hinaus (z. B. Klima zur Reisezeit) nutzt
    sie zusätzlich die Websuche. Braucht mindestens ein aktives Angebot.
  - **🌍 Reisefrage** — allgemeine Frage zu Regionen, Ländern, Reisezeiten,
    Einreise oder Anreise, **ohne** die Angebotsliste im Prompt. Die wäre hier nur
    Ballast, würde Tokens kosten und die Antwort auf die eigenen Hotels lenken.
    Funktioniert deshalb auch mit leerem Portfolio. Ist ein Heimatort hinterlegt
    (`trippilot_home_location`), fließt er für Anreise-/Entfernungsfragen ein. Der
    Prompt drängt auf Websuche und auf offene Unsicherheit — Einreiseregeln und
    Preise ändern sich, eine selbstbewusst formulierte veraltete Auskunft wäre
    hier schädlicher als der Hinweis, kurz vor der Reise gegenzuprüfen.

  Beide landen im KI-Verlauf, unterscheidbar als „📌 Portfolio-Frage" bzw.
  „🌍 Reisefrage", und lassen sich von dort wiederholen oder mit einer Folgefrage
  vertiefen.
- **Token- & Kosten-Anzeige** — jede Antwort zeigt Input-/Output-Tokens und die
  geschätzte Kostenschätzung in USD (Listenpreis des jeweiligen Anbieters —
  Claude/Gemini/Perplexity haben eigene Preistabellen) für genau diesen
  Aufruf, plus eine laufende Gesamtsumme seit Add-on-Start. **Kein echtes
  Guthaben** — das zeigt nur die jeweilige Anbieter-Console; hierfür wäre ein
  separater Admin-API-Key nötig.
- **📄 PDF** — öffnet eine druckoptimierte Ansicht in neuem Tab, aus
  der sich der Browser-Druckdialog direkt als PDF speichern lässt.
- **⬇ Markdown** — speichert die Antwort als `.md`-Datei, so wie die KI sie
  geliefert hat: Überschriften, Tabellen und die Quellen-Links bleiben als
  Markdown erhalten statt in Druck-HTML zu landen. Gedacht zum Weiterverarbeiten
  (Obsidian, Notion, Git, eigene Notizen). Folgefragen sind mit drin, jede unter
  einer eigenen Überschrift „Frage". Der Dateiname entsteht aus Titel und
  Untertitel plus Datum, z. B. `regionen-vergleich-mauritius-malediven-20260829.md`.
  Steht überall dort zur Verfügung, wo auch PDF-Export und E-Mail angeboten werden
  — inklusive der Detailansicht im KI-Verlauf.
- **Knopf „Obsidian“** — legt die Antwort samt Folgefragen als Markdown-Notiz in einen
  Nextcloud-Ordner (z. B. einen Obsidian-Vault), auch aus dem KI-Verlauf heraus. Dazu in
  den Einstellungen unter „Nextcloud & Obsidian" Benutzername, App-Passwort und
  **Notizen-Ordner** (`nc_notes_url`, volle WebDAV-URL mit der Benutzer-ID, nicht der
  E-Mail-Adresse) eintragen. Vorhandene Notizen werden nie überschrieben: bei gleichem
  Namen kommt die Uhrzeit dazu. Auch bei Klimatabelle und
  Reiseführer, nicht für Buchungsscore und Region-Ausblick.
- **Knopf „Vorlesen"** — liest KI-Ergebnisse und den Reiseführer mit der Sprachausgabe
  des Browsers vor, ohne KI-Kosten; „Stopp" oder Schließen des Fensters beendet. Tabellen
  und Quellenangaben werden übersprungen. Ohne Sprachausgabe im Browser (Android-WebView,
  also voraussichtlich auch die Home-Assistant-App) ist der Knopf ausgeblendet.
- **🤖 KI-Verlauf** (Button oben neben „Alle prüfen") — alle bisherigen Fazits/
  Vergleiche bleiben **dauerhaft** gespeichert (unabhängig vom 24h-Cache, bis zu
  300 Einträge), anklickbar zum erneuten Anzeigen, einzeln löschbar (löscht auch
  den mitgespeicherten Prompt). **🔁 Wiederholen** schickt den exakt gleichen
  Prompt-Text erneut an eine wählbare KI (Claude, Gemini oder Perplexity —
  unabhängig vom gerade aktiven Standard-Provider) und legt das Ergebnis als
  neuen Eintrag an — praktisch um mehrere Anbieter für dieselbe Anfrage zu
  vergleichen. Nur bei
  Einträgen verfügbar, die nach Einführung dieser Funktion gespeichert wurden
  (ältere haben keinen gespeicherten Prompt).
- **Folgefrage stellen** — unter jedem Freitext-Ergebnis (KI-Fazit, Vergleich,
  TripPilot, Kalenderanalyse, Frag dein Portfolio) sowie beim erneuten Öffnen
  aus dem KI-Verlauf: echte Konversation (bisheriger Prompt + Antwort(en) +
  neue Frage), anders als „🔁 Wiederholen“, das nur denselben alten Prompt
  erneut verschickt. Antwortet mit demselben Modell/Provider, das die
  ursprüngliche Antwort gegeben hat (unabhängig vom aktuell aktiven Standard-
  Provider) — funktioniert bei allen 3 Anbietern. Ergänzt den bestehenden
  Verlaufseintrag statt einen neuen anzulegen. Nicht verfügbar bei
  Buchungsscore/Region-Ausblick (strukturiertes JSON statt Fließtext).
- Ergebnisse werden **24 Stunden** je Hotel/Vergleichs-Kombination
  zwischengespeichert — erneutes Öffnen kostet keinen neuen API-Aufruf.

## 🗺️ TripPilot

Geführter Klick-Fragebogen (kein Freitext-Chat) über den **„🗺️ TripPilot"**-
Button in der Toolbar: rund 20 Schritte zu Zielregion (Mehrfachauswahl, z. B.
Balearen + Griechische Inseln gleichzeitig — „Tagesausflug in der Nähe"
schließt sich dabei mit echten Zielregionen aus), ausgeschlossenen Ländern
(nur relevant bei „Weltweit"/„Egal"), Interessen, Reiseart, Mitreisenden,
Budget, Reisedauer, Reisezeit, Wetterwünschen (Temperatur/Meer-oder-See/
Regen), Aktivitäten, Unterkunft, Hotelwünschen, Flug, was im Urlaub nervt
sowie zwei Freitext-Feldern (perfekter Urlaub, frühere Urlaubserfahrungen).
Am Ende ruft Claude einmal die passenden Ziele ab.

- **Ergebnis:** 3 konkrete Zielvorschläge (🏆/🥈/🥉) mit Begründung, plus ein
  „🔀 Alternative"-Vorschlag (bewusst leicht abweichend) und ein
  „🎲 Überraschung"-Vorschlag (Ziel außerhalb der gewählten Zielregion, an das
  man normalerweise nicht denkt).
- **Konkrete Unterkünfte je Hauptvorschlag:** in drei Kategorien (Budget/
  Mittelklasse/Gehoben) je 2-3 Nennungen, passend zur gewählten
  Unterkunftsart — bei Hotel/Apartment/Villa echte Namen, bei Ferienwohnung/
  Airbnb/Camping/Hostel konkrete Wohngegenden statt Markennamen. Nur
  überwiegend gut bewertete Unterkünfte (Websuche prüft HolidayCheck/
  Tripadvisor/Google). Verfügbarkeit/Buchbarkeit (bei TUI: auch im
  TUI-Katalog) muss der Nutzer selbst live prüfen.
- **Sicherheit eingebaut, nicht abschaltbar:** ausgeschlossene Länder werden
  nie vorgeschlagen; Claude prüft für jedes Land per Websuche aktuelle
  Reisewarnungen des Auswärtigen Amts; bei „Pauschalreise" werden nur
  Ziele vorgeschlagen, die gängige Veranstalter im Programm haben.
- **Klima/Wind ortsgenau:** Recherche möglichst auf Insel-/Teilregionsebene
  statt nur fürs Land (Wind kann z. B. auf den Kapverden zwischen Sal und
  Boa Vista stark variieren) — gilt auch für KI-Fazit und Hotelvergleich.
- **Eigene Anreise statt Flug:** bei Auto/Bus/Bahn werden Flugzeit/
  Abflughafen übersprungen, stattdessen Startort (PLZ/Ort) und maximale
  Entfernung abgefragt — Claude schlägt dann nur noch Ziele in Fahrdistanz
  vor (auch beim Alternative- und Überraschungs-Vorschlag). Über die Add-on-
  Option `trippilot_home_location` lässt sich der Startort vorbelegen, damit
  man ihn nicht bei jedem Durchlauf neu eintippen muss (bleibt im Fragebogen
  änderbar).
- **Tagesausflug-Modus:** bei der ersten Frage „Tagesausflug in der Nähe"
  wählbar — blendet Länder, Reiseart, Mitreisende, Budget, Unterkunft,
  Flug/Anreiseart und die Freitext-Felder aus (nicht relevant ohne
  Übernachtung), fragt stattdessen Startort/max. Entfernung und verfügbare
  Zeit (Vormittag/Nachmittag/Ganzer Tag/inkl. Abend) ab. Ergebnis: 3
  Tagesausflugsziele mit Aktivität, Anfahrt, groben Öffnungszeiten/Eintritt
  und Einkehr-Tipp, keine Übernachtungsempfehlung, keine Reise-DNA-Erfassung.
- **Reise-DNA:** Nach jeder Anfrage berechnet TUIWatch zusätzlich ein
  Präferenzprofil (🌴 Strand, 🏛️ Kultur, 🎉 Nachtleben, ⛰️ Aktiv,
  🍹 Entspannung, 🍽️ Kulinarik, 👨‍👩‍👧 Familie, 💰 Preisbewusst) — rein
  deterministisch aus den Fragebogen-Antworten, **kein zusätzlicher
  KI-Aufruf/keine Zusatzkosten**. Landet als Tabelle im Ergebnis, wird über
  mehrere Anfragen als gleitender Mittelwert gespeichert und der KI beim
  nächsten Mal als Zusatzkontext mitgegeben.
- Landet wie Fazit/Vergleich im **KI-Verlauf** (inkl. gewähltem Monat im
  Titel) und ist per E-Mail versendbar.

### Eigene Fragen: `/config/trippilot/questions.json`

Der Fragebogen steht nicht im Programmcode, sondern in einer JSON-Datei im
Add-on-Konfigurationsordner — direkt neben `/config/backups`. Änderungen
greifen beim nächsten Öffnen des Fragebogens, **ohne Add-on-Neustart**.

Zwei Wege führen zu derselben Datei:

* **Rechtsklick auf „🗺️ TripPilot"** öffnet den eingebauten Editor. Fragen
  anlegen, umsortieren und löschen; Fragetext, Prompt-Bezeichnung, Feldname und
  Typ ändern; Antwortmöglichkeiten pflegen; `show_if` und `semantics` als JSON
  bearbeiten; den Tagesausflug-Wert auswählen. Gespeichert wird nur, wenn das
  Ergebnis fehlerfrei ist — sonst stehen die Probleme im Editor und die Datei
  bleibt, wie sie war.
* **File Editor**, **Samba** oder **Studio Code Server** für alle, die lieber
  direkt in der Datei arbeiten.

Der Editor hat einen Vorteil gegenüber dem Texteditor: Beim **Umbenennen oder
Löschen einer Antwortmöglichkeit** zieht er jede weitere Nennung dieses Wertes
mit — `exclusive`, `show_if` anderer Fragen, `semantics` und `daytrip_value`.
Von Hand ist genau das die Stelle, an der man etwas übersieht. Nur bei Werten,
die in mehreren Fragen gleich heißen (z. B. „Keine Präferenz"), hält er sich
zurück: dort lässt sich nicht entscheiden, welche Frage gemeint war.

| Datei | Gehört | Bei einem Add-on-Update |
|---|---|---|
| `questions.json` | dir | bleibt unangetastet |
| `questions.default.json` | dem Add-on | wird auf den neuen Auslieferungsstand gesetzt |
| `README.md` | dem Add-on | wird neu geschrieben (vollständiges Schema) |

Nach einem Update zeigt ein Vergleich der beiden JSON-Dateien, welche Fragen
neu dazugekommen sind — Übernehmen ist deine Entscheidung, eigene Änderungen
gehen dabei nie verloren.

Pro Frage einstellbar: Fragetext (`title`), Bezeichnung im KI-Prompt
(`label`), Art (`type`: `multi` = Mehrfachauswahl, `single` = eine Antwort,
`text` = Freitext), Antwortmöglichkeiten (`options`), Optionen die alle
anderen abwählen (`exclusive`), Pflichtfeld (`required`), Hinweistext
(`placeholder`) — und mit `show_if`, wann die Frage überhaupt erscheint:

```json
{"key": "accommodation_size",
 "title": "Wie groß darf das Hotel sein?",
 "label": "Hotelgröße",
 "type": "single",
 "show_if": {"key": "accommodation", "equals": "Hotel"},
 "options": ["klein", "Boutique", "mittelgroß", "riesige Clubanlage", "egal"]}
```

Als Bedingung stehen `contains`, `contains_any`, `equals`, `in` und
`answered` zur Verfügung, verknüpfbar mit `all`, `any` und `not`. Die
Reihenfolge der Fragen ist zugleich die Reihenfolge der Angaben im KI-Prompt.

Ein paar Antwortwerte lösen nicht nur Prompt-Text aus, sondern Logik. Diese
Zuordnung steht im Block `semantics` derselben Datei, damit Umbenennen von
Optionen gefahrlos bleibt:

| Eintrag | Wirkung |
|---|---|
| `package_tour` | Werte bei `travel_type`, die den Hinweis auslösen, nur Ziele gängiger Veranstalter vorzuschlagen |
| `self_arrival` | Werte bei `arrival_mode` für eigene Anreise — die KI schlägt dann nur Ziele in Fahrdistanz vor |
| `dna` | Signale der **Reise-DNA**, je Kategorie nach Frage gruppiert |
| `daytrip_value` (oben) | die Option, die den Tagesausflug-Modus auslöst |

Drei Dinge sind wichtig:

- Die Datei muss **UTF-8** sein, sonst gehen Umlaute und Emojis kaputt.
- **Jeder Antwortwert, der irgendwo genannt wird** — in `show_if`, in
  `semantics` oder als `daytrip_value` — **muss wörtlich einer echten Option
  entsprechen.** Beim Umbenennen einer Option also prüfen, wo sie sonst noch
  vorkommt; TUIWatch meldet solche Abweichungen, statt sie stumm zu ignorieren.
- Ist die Datei unlesbar oder fehlerhaft, gelten weiter die mitgelieferten
  Fragen — der Fragebogen bleibt also benutzbar. Der erste Fehler steht mit
  Dateipfad auf Schritt 1 des Wizards und im Add-on-Log.

## Eigene KI-Prompts

Über **⚙ KI-Prompts** im Footer lässt sich der Standard-Instruktionstext für
**TripPilot**, **Hotelvergleich**, **KI-Fazit**, **Tagesausflug**,
**Regionen-Vergleich**, **Klimatabelle** und **Reiseführer** einsehen und über die
Checkbox „Eigenen Prompt verwenden" durch einen eigenen Text ersetzen
(max. 16.000 Zeichen, „Zurücksetzen auf Standard" jederzeit möglich).

- Bei TripPilot bleiben sicherheitskritische Klauseln (Länder-Ausschluss,
  Reisewarnungs-Check, TUI-Verfügbarkeit, Reise-DNA-Kontext) immer fix
  erhalten — nur der Recherche-/Format-/Ton-Teil des Prompts ist editierbar.
- Das jeweilige **Ziel bzw. Hotel** steht nie im editierbaren Teil: es kommt aus
  deiner Auswahl und wäre in einer Vorlage ein Fehler. Bei der **Klimatabelle**
  bleibt außerdem die Vorgabe „alle zwölf Monate" fest — die Tabelle im Fenster
  rechnet mit genau zwölf Einträgen.
- Der Standardtext für den **Regionen-Vergleich** bewertet neben Wetter,
  Sicherheit, Preisniveau, bester Reisezeit, Strand/Natur, Familien- und
  Nightlife-Eignung auch **Informationsfreiheit und digitalen Alltag**
  (Internetzensur, blockierte Dienste, VPN-Lage, rechtliche Risiken bei
  Onlineäußerungen) sowie die Lage für **LGBTQ-Reisende** (Rechtslage,
  Durchsetzung, gesellschaftliche Akzeptanz, Risiken im öffentlichen Raum
  gegenüber der abgeschirmten Lage im Resort). Beide Punkte können als
  **KO-Kriterium** gekennzeichnet werden, das gute Noten bei Strand oder Wetter
  nicht rechnerisch ausgleichen dürfen. Der **Reiseführer** hat für beide Themen
  je einen eigenen Abschnitt, und **TripPilot** prüft sie zu jedem vorgeschlagenen
  Ziel mit. Dort wird ein Ziel deswegen aber **nicht aussortiert** — ob das ein
  Ausschlussgrund ist, entscheidest du, nicht die KI. Anders als die
  Reisewarnungs-Prüfung steht dieser Teil im editierbaren Bereich: wer ihn nicht
  braucht, nimmt ihn heraus.
- Ergebnisse werden je nach aktivem Prompt-Text separat zwischengespeichert —
  ein geänderter Prompt liefert sofort ein neues Ergebnis statt eines
  veralteten 24h-Cache-Treffers.

## Meine Reisen (gebuchte Reisen / PDF-Import)

Über **🧳 Meine Reisen** verwaltest du deine **gebuchten** TUI-Reisen — getrennt vom
Preis-Tracking, als dauerhaftes Archiv (Vergangenheit und Zukunft).

- **Import:** Eine **TUI-Reisebestätigung als PDF** auswählen oder per **Drag & Drop** in den
  Import-Bereich ziehen. TUIWatch liest die Eckdaten automatisch aus: Buchungsnummer,
  Reisende (1–7), Hotel + Reiseziel, Zeitraum/Nächte, Verpflegung, Hin-/Rückflug
  (inkl. Airline & Flugnummer), Extras (Sitzplatz, Handgepäck, Flex Tarif, Bustransfer),
  Rabatte/Coupons, Zahlungsart sowie Gesamt-, Paket- und Pro-Nacht-Preis.
- **PDF bleibt gespeichert:** Die Original-PDF wird dauerhaft unter `/data/trips` abgelegt
  und ist je Reise über **„PDF"** wieder **abrufbar** (öffnen/herunterladen).
- **Liste & Detail:** Alle Reisen nach Reisebeginn sortiert; je Reise auch der
  **Reisepreis pro Nacht** (Hotel/Flug/Transfer **nach Rabatt, ohne Extras**). Klick auf
  **„Details"** zeigt die komplette Aufschlüsselung inkl. Flügen, Extras, Zahlungen sowie
  **€/Nacht** und **€/Person/Nacht** (Reisepreis und gesamt).
- **Direkt gebuchte Extras:** Gepäck, Sitzplatz o. Ä., die du direkt bei der Fluggesellschaft
  gebucht hast, stehen nicht im TUI-PDF. In den Details unter **„Direkt gebuchte Extras" →
  „Erfassen"** trägst du sie ein (Typ, Details, Anzahl, Preis gesamt). Sie werden zum
  Gesamtpreis addiert (**Gesamtkosten**, zählt auch in der Statistik), der Reisepreis
  bleibt unverändert. Die Positionen überleben „Neu einlesen" und erneuten Import.
- **Statistik:** Anzahl Reisen, Summe Nächte, **Gesamtausgaben** (Summe aller Reisepreise
  inkl. Extras), **Eigene Kosten** (je Reise Gesamtpreis geteilt durch die Anzahl
  Reisende, aufsummiert = dein persönlicher Anteil) und **Ø €/Nacht pro Person** — gesamt
  **und pro Reisejahr** aufgeschlüsselt. Der €/Nacht-Wert ist durchweg **pro Person**
  (Personen-Nächte = Nächte × Reisende), damit Solo- und Gruppenreisen vergleichbar sind.
- **Bei TUI fly öffnen** — Knopf über der Flugtabelle, solange noch ein Flug bevorsteht.
  Öffnet die Buchung auf tui.com mit Buchungsnummer und Nachname des ersten Reisenden
  (einchecken, Sitzplatz, Gepäck; für TUI fly und einige Partner-Airlines). In der
  Home-Assistant-App öffnet sich die Seite vorausgefüllt, dort noch auf **„Zu meinem
  Flug"** tippen; dabei stehen beide Angaben in der Adresse der geöffneten Seite.
- **✈️ Flugzeiten-Wächter** (`notify_flight_changes`, Standard an, abschaltbar unter
  Zahnrad → Einstellungen → Benachrichtigungen): Einmal am Tag — und gleich nach dem
  Import einer neuen Reise — gleicht TUIWatch die kommenden Flüge mit dem Flugplan des
  **Heimatflughafens** ab, sofern das **STR, FRA, MUC oder FKB** ist. Verglichen wird die
  Zeit dort: beim Hinflug der Abflug, beim Rückflug die Ankunft. Gemeldet wird per HA und
  Telegram,
  - wenn die Uhrzeit im Plan von der gebuchten abweicht („jetzt 07:30 statt 06:45"),
  - wenn die Flugnummer an dem Tag nicht mehr im Plan steht — erst beim **zweiten**
    Abgleich in Folge, damit ein einzelner Aussetzer keinen Fehlalarm auslöst; die
    Meldung nennt, was am selben Tag auf der Strecke fliegt (oft hat TUI nur die Nummer
    getauscht),
  - und mit Entwarnung, sobald der Flug wieder wie gebucht im Plan steht.

  Die Detailansicht zeigt je Flug eine Spalte **Flugplan** (✅ wie gebucht, ⚠️ geändert
  bzw. nicht im Plan, „noch nicht veröffentlicht") und den Knopf **„Flugplan prüfen"**
  für einen sofortigen Abgleich. Reicht der Plan noch nicht bis zum Reisedatum — typisch
  für Sommerflüge, solange nur der Winterplan draußen ist —, gibt es keine Meldung.
  **Quelle ist der Flughafen, nicht TUI**: eine Meldung ist ein Anlass, bei TUI
  nachzusehen, keine Bestätigung.
- **Aktualisieren/Löschen:** Ein erneuter Import derselben Buchungsnummer **überschreibt**
  den vorhandenen Eintrag (kein Duplikat). **„Löschen"** entfernt die Reise inkl. der
  gespeicherten PDF und aller weiteren Anhänge.
- **Weitere Anhänge:** In der Detailansicht lässt sich über **„＋ PDF"** ein zusätzliches
  PDF hinterlegen (z. B. der Reiseplan) — **reine Ablage**, es findet keine Auswertung
  statt. Anhänge erscheinen als Pille (📎 Dateiname), Klick öffnet/lädt herunter, das
  **×** entfernt den Anhang wieder. Werden im Backup/Restore mitgesichert.
- **🔍 Debug-Modus:** In der Detailansicht zeigt **„Debug"** den **bereinigten PDF-Text**
  (die Basis der Feld-Erkennung), je Feld **erkannt/leer** und das geparste JSON — so
  sieht man bei einer TUI-Layout-Änderung sofort, *warum* ein Feld leer blieb. Schlägt
  ein Import komplett fehl, öffnet sich die Debug-Ansicht automatisch (ohne die PDF zu
  speichern). Tipp: den bereinigten Text anonymisiert als Testfall unter
  `tests/fixtures/trips/` ablegen.

> Datenschutz: Die PDFs und ausgelesenen Daten bleiben **lokal** im Add-on (Ordner
> `/data/trips` bzw. die Add-on-Datenbank) — es werden keine Daten nach außen gesendet.
> Der PDF-Parser steckt im eigenen Modul `tripparser.py` und ist auf die bekannten
> TUI-Layout-Varianten ausgelegt; bei unbekannten Formaten kann der Import abweichen.

## Wunschpreis & Benachrichtigungen

- Pro Angebot kannst du im UI einen **Wunschpreis** setzen. Fällt der Preis auf
  oder unter diesen Wert, wirst du benachrichtigt.
- Bei **jeder Preisänderung** (steigt/fällt) kommt ebenfalls eine Meldung
  (abschaltbar über `notify_price_change`). Steckt hinter dem Sprung ein
  **automatischer Zimmerwechsel** (das bisher günstigste Zimmer ist ausgebucht,
  das nächstteurere rückt nach), nennt die Meldung ihn mit: „🛏️ Zimmer gewechselt:
  … → …“ — sonst läse sie sich wie eine reine Preiserhöhung. Gilt für die
  Wunschpreis-Meldung genauso.
- **Push aufs Handy** (`ha_notify_service`): standardmäßig erscheinen HA-Meldungen
  als persistente Benachrichtigung in der HA-Oberfläche. Trägst du hier einen
  notify-Dienst ein (z. B. `mobile_app_mein_handy` — Companion-App), geht jede
  Meldung **zusätzlich** als Push dorthin. Mehrere Dienste mit Komma trennen,
  `notify.`-Präfix optional.
- **Günstigerer-Termin-Alarm** (`notify_cheaper_date`): meldet, wenn der Preiskalender
  einen anderen Abreisetag deutlich günstiger zeigt (Schwelle `cheaper_date_min_diff`).
  Die Meldung kommt nur bei einem **wirklich neuen Tiefstwert** (anderer Termin oder
  nochmals tieferer Preis) — nicht bei jeder Prüfung — und übersteht Neustarts. Zum
  Abschalten `notify_cheaper_date: false` setzen.
- **Ausverkauft-/Fehler-Alarm** (`notify_errors`): meldet, wenn ein Angebot mehrmals in
  Folge kein Ergebnis liefert, und gibt Entwarnung, sobald es wieder klappt.
- **„Buchungsdetails geändert"-Alarm** (`notify_booking_changes`): meldet, wenn sich
  die vom Buchungssystem bestätigten **Flugzeiten, Flugnummern oder Buchungsklassen**
  eines Angebots ändern (mit vorher/jetzt) — oder die **Veranstalter-Hinweise
  (Errata)**. Beides steht im Preis-Aufschlüsselungs-Fenster (Rechtsklick auf den
  Preis), zusammen mit Badges für Charter-/Linienflug, Sitzplatzreservierung,
  Sonderleistungen und Kontingent-Quelle (TUI vs. Bettenbank).
- **„Nicht mehr buchbar?"-Alarm** (`notify_unavailable`): bei jeder Prüfung bestätigt
  TUIWatch das Angebot zusätzlich **live im TUI-Buchungssystem** (derselbe Mechanismus
  wie der Knopf „Verfügbarkeit prüfen" auf tui.com). Bestätigt das Buchungssystem ein
  zuvor bestätigtes Angebot nicht mehr (evtl. ausgebucht), kommt eine Meldung — und
  Entwarnung, sobald es wieder bestätigt wird. Die Live-Bestätigung liefert nebenbei
  die **Preis-Aufschlüsselung Hotel/Hinflug/Rückflug** (Rechtsklick auf den Preis,
  auch je Messpunkt in Verlaufstabelle und CSV-Export) sowie Inklusiv-Gepäck,
  Anzahlung und Restzahlungstermin.
- **API-Ausfall-Alarm** (`notify_api_errors`): meldet, wenn der API-Selbsttest einen
  kritischen TUI-Endpunkt als gestört erkennt (TUI hat evtl. die API geändert), und gibt
  Entwarnung, sobald wieder alles läuft.
- **„Günstiger als gebucht"-Alarm** (`notify_booked_drop`): hast du bei einem Angebot
  deinen **gebuchten Preis** hinterlegt, meldet TUIWatch, wenn der Preis später deutlich
  darunter fällt (Schwelle `booked_drop_min_diff`, Standard 50 €) — Umbuchen könnte sich
  lohnen. Meldet nur bei neuen Tiefstwerten (kein Spam), neustart-fest. Nur solange
  dasselbe Zimmer verfolgt wird, das du gebucht hast.
- **Kalender-Preisänderung** (`notify_calendar_trend`): meldet, wenn sich im Preiskalender
  eines Angebots ein Preis für ein bereits bekanntes Reisedatum ändert — bewusst grob
  (Hotelname + betroffener Monat/Monate, kein Datum, kein Preis; siehe Abschnitt
  „Preiskalender" für Details/Trend-Ansicht). Neu ins Kalenderfenster gerutschte Tage
  ohne Vorwert lösen keine Meldung aus. Schwelle `calendar_trend_min_diff` (Standard
  20 €) filtert Mini-Schwankungen aus der Benachrichtigung — die Trend-Ansicht im
  Kalender selbst zeigt trotzdem jede noch so kleine Änderung. 0 = Schwelle aus.
- **Wochenüberblick / Digest** (`digest_enabled`): optionale wöchentliche Zusammenfassung
  (Markttrend der Woche, größte Rückgänge, neue Tiefstwerte, Angebote unter Wunschpreis,
  Kalenderpreis-Änderungen) per Telegram und/oder E-Mail. Der Abschnitt **📈 Markttrend
  (7 Tage)** zeigt global und je Destination die Bewegung der vergangenen Woche und
  nennt die Basis (Preisbarometer, sonst die eigenen Angebote) — bewusst 7 statt der
  14 Tage aus der UI, damit die Vorwoche nicht mit hineinzählt.
  `digest_weekday` legt den Wochentag fest (1 = Montag …
  7 = Sonntag); war das Add-on am Stichtag aus, wird der Versand später in der Woche
  nachgeholt. Sofort testen über den Button **„📊 Wochenüberblick"**.
- Kanäle:
  - **Home Assistant**: persistente Benachrichtigung (Option `notify_ha`, Standard an).
  - **Telegram**: `telegram_bot_token` + `telegram_chat_id` setzen (Bot via @BotFather,
    Chat-ID via @userinfobot). Ist Telegram aktiv, kommt beim Start des Add-ons eine
    kurze Statusmeldung („TUIWatch gestartet — N Reisen geladen").

## Pro-Person-Vergleich

Am Diagramm jedes Angebots gibt es den Button **Vergleich**. Er fragt das Angebot
live für die aktuell getrackte Reisendenzahl **und** für 2 Personen ab (ist es bereits
für 2, wird gegen 1 verglichen) und zeigt eine Tabelle mit **Preis pro Person**,
**Gesamtpreis** und der **Differenz pro Person** — für 2 Personen ist der Preis pro
Person oft günstiger (kein Einzelzimmer-Zuschlag). Der günstigste Preis pro Person wird
grün hervorgehoben.

Das Ergebnis wird **gespeichert**: Beim erneuten Öffnen erscheint sofort der letzte
Vergleich mit **Zeitstempel** („Abgefragt: …") — ohne neuen Abruf. Über **„Neu
abfragen"** lässt sich der Vergleich bei Bedarf aktualisieren. Bei
**Einzelzimmer**-Angeboten erscheint kein Vergleichs-Button, da ein 2-Personen-Abruf
nicht möglich ist.

## Nächte-Vergleich

Der Button **Nächte** öffnet einen Dialog, in dem sich per **− / +** eine Spanne
einstellen lässt (Standard 3, max ±7). TUIWatch fragt dann live die Preise für
**kürzere und längere Reisedauern** ab — bei z. B. 10 Nächten also 7–9 und 11–13 — und
zeigt eine Tabelle mit **Preis pro Person**, **€ pro Nacht**, **Gesamtpreis** und der
**Differenz pro Person** zur aktuellen Dauer. Die günstigste Zeile wird grün
hervorgehoben, die aktuell getrackte Dauer ist als „aktuell" markiert. Nicht an jedem
Tag gibt es Flüge — Dauern ohne Angebot erscheinen als „nicht abrufbar". Das Ergebnis
wird **gespeichert** (Zeitstempel + **„Neu abfragen"**).

## Preiskalender

Der Button **Kalender** je Angebot zeigt ein Monats-Raster mit dem günstigsten Preis
pro Anreisetag im Hotel (ab/Person) — wie der Preiskalender auf tui.com. Er **öffnet direkt im
Reisemonat** deines Angebots. Hervorgehoben werden der **günstigste Termin insgesamt**
(grün, mit **🐷 Sparschwein-Icon**) und der **günstigste Termin in deinem gewählten
Zeitraum**; Tage außerhalb deines
Zeitraums sind gedimmt. Die Tage sind als **Heatmap** eingefärbt (grün = günstig, rot =
teuer); ein **Klick auf einen Tag öffnet genau diesen Termin auf tui.com**, ein
**Rechtsklick speichert den Termin als neues, eigenständiges Angebot** (mit fixiertem
Datum) und prüft ihn sofort. Der Kalender deckt die **volle Spanne vom aktuellen Monat
bis über den Reisezeitraum hinaus** ab: mit den Pfeilen blätterst du zurück bis zum
aktuellen Monat und vor bis zum Ende des buchbaren Inventars. (Die TUI-Kalender-API
liefert pro Abruf nur ein begrenztes Fenster; TUIWatch fügt daher wie die TUI-Seite
mehrere Abrufe zu einer durchgehenden Zeitleiste zusammen.) Das Ergebnis wird
**gespeichert** (Zeitstempel + „Neu abfragen") und respektiert alle Filter deiner
Angebots-URL (Verpflegung, Veranstalter, Zimmer, Abflughafen).

**Trend über Zeit:** Jeder Abruf überschreibt zwar weiterhin den angezeigten Snapshot,
zusätzlich wird aber mitgeschrieben, für welche Reisedaten sich der Preis seit dem
letzten Abruf geändert hat (delta-codiert, nur echte Änderungen — kein Datenmüll bei
unveränderten Tagen). Darauf aufbauend:
- Umschalter **„💰 Preis" / „📈 Trend" / „📅 Vorjahr"** im Kalender (reihum): die
  Trend-Ansicht färbt Tage nach Preisänderung statt nach absolutem Preis
  (rot = gestiegen, grün = gefallen), die Vorjahr-Ansicht nach dem Vergleich mit dem
  gleichen Termin ein Jahr zuvor. Die Vorjahr-Ansicht erscheint nur, wenn es dafür
  Daten gibt.

**Abgereiste Termine** bleiben sichtbar: Die TUI-Kalender-API liefert immer nur ab
heute, ein vergangener Reisetag fällt beim nächsten Abruf also aus dem Snapshot. Aus
der Historie holt TUIWatch ihn zurück — gestrichelt, mit durchgestrichenem Preis und
dem Hinweis, wann er zuletzt beobachtet wurde. Er ist nicht mehr anklickbar (auf
tui.com gibt es ihn nicht mehr) und zählt weder für günstigsten/teuersten Termin noch
für die Heatmap; der Tagesverlauf bleibt über das 📈-Symbol erreichbar.

**Vorjahresvergleich** — zwei Ebenen, weil die eine allein Lücken hat:

- **Je Reisetag** (Vorjahr-Ansicht): verglichen wird mit dem Termin **364 Tage**
  früher. 52 Wochen, damit der **Wochentag** stimmt — bei Pauschalreisen hängt der
  Preis am Anreisetag, ein Samstag gegen Freitag wäre ein systematischer Fehler. Als
  Vergleichswert dient der **zuletzt vor der Abreise beobachtete** Preis: was der
  Termin am Ende gekostet hat, nicht was er irgendwann einmal kostete. Die Zelle zeigt
  die Differenz, der Tooltip Vergleichstermin, damaligen Preis und Prozent.
- **Je Reisemonat** (Kopfzeile über dem Raster und Spalte *Ø Vorjahr* in der
  Monatsübersicht): Ø-Preis des Monats gegen den Ø-Preis desselben **Kalendermonats**
  im Vorjahr, gemittelt über alle beobachteten Reisetage. Das trägt genau dort, wo der
  Tagesvergleich ins Leere läuft — wurde der 01.05. im Vorjahr gar nicht angeboten,
  gibt es für diesen Tag keinen Vergleichswert, für den Mai als Ganzes aber schon.
  Angegeben ist immer, auf **wie vielen Terminen** das Mittel beruht: ein Mittel aus
  drei beobachteten Tagen ist etwas anderes als eines aus dreißig. Hier ist der
  Kalendermonat der Bezug (Mai gegen Mai), nicht die 364-Tage-Verschiebung — für ein
  Monatsmittel zählt die Saison, und ein verschobenes Fenster würde Tage aus dem
  Nachbarmonat einmischen.
- Ein Klick auf das **📈-Symbol** einer Zelle zeigt den Preisverlauf genau dieses
  Reisedatums über alle bisherigen Abrufe als Mini-Diagramm.
- **„Größte Bewegungen seit letztem Abruf“** listet die Tage mit den stärksten
  Preissprüngen auf einen Blick auf.
- **Monatsübersicht** (aufklappbar über dem Raster): je Reisemonat der aktuelle
  Ø-Preis, die Preisspanne und die Zahl der Termine — und daneben die **Bewegung
  dieses Reisemonats über die Zeit** (Trend über 14 Tage, Index seit
  Aufzeichnungsbeginn, gleiche Darstellung wie beim Markttrend). Damit ist sichtbar,
  ob z. B. „Mai wird teurer, September fällt", statt nur zu wissen, welcher Monat
  gerade günstig ist. Ein Klick auf einen Monat springt ins Raster.
  - **Andere Frage als der Markttrend.** Der beschreibt einen Markt (viele Hotels,
    ein Termin), diese Zahl ein einzelnes Hotel/Zimmer über alle seine Reisetermine.
    Weicht ein Monat vom Markt ab, wird dort typischerweise das Kontingent knapp —
    ein Signal, das keine der beiden Quellen allein liefert.
  - **Rechnung:** wertgewichteter Monatsindex `(Σ p_neu − Σ p_alt) / Σ p_alt · 100`
    über alle Reisetage des Monats mit Preis in beiden Snapshots, anschließend über
    die Beobachtungstage zinseszins-verkettet. Anders als beim Preisbarometer ohne Hotelvergleich —
    die Menge der Reisetage ist hier fest, das Zusammensetzungsproblem gibt es nicht.
  - **Ruhige Tage zählen als 0 %, nicht als fehlender Wert.** Die Historie ist
    delta-codiert; ein Reisetag ohne Zeile ist unverändert, nicht unbeobachtet. Er
    geht mit seinem Preis in den Nenner ein. Ein Tag von zehn mit +100 € ergibt so
    ~1 % Monatsbewegung — wertete man nur die Änderungszeilen aus, wären es 10 %.
  - Einzelsprünge über 60 % gelten als Artefakt (Zimmerkategorie, Verfügbarkeit) und
    fließen nicht ein; neu ins Fenster gerutschte, herausgefallene und bereits
    vergangene Reisetage ebenfalls nicht.
  - **Bestandsdaten** werden beim ersten Start einmalig aus der vorhandenen
    Kalenderhistorie nachgerechnet — der Trend beginnt nicht bei null. Nur Abrufe,
    bei denen sich gar nichts geändert hat, fehlen dabei (sie hätten 0 %
    beigetragen); die Kurve stimmt, nur die Zahl der Beobachtungstage fällt für die
    Altdaten etwas niedriger aus.
  - Eigener Endpunkt: `GET /api/calendar/<offer_id>/months`.
- Der **„Kalender“-Button** in der Angebotsliste pulsiert (amber), sobald sich seit
  dem letzten Öffnen ein Preis im Kalender geändert hat — Öffnen markiert als
  gesehen, das Pulsieren erlischt bis zur nächsten echten Bewegung.
- **Benachrichtigung** (`notify_calendar_trend`, Standard an): bei einer echten
  Preisänderung geht zusätzlich eine Meldung über Home Assistant, Telegram und den
  wöchentlichen Wochenüberblick raus — bewusst grob (Hotelname + betroffener
  Monat/betroffene Monate, kein genaues Datum, kein Preis). Neu ins Kalenderfenster
  gerutschte Tage ohne Vorwert (z. B. der allererste Abruf) lösen keine
  Benachrichtigung aus, nur echte Preisänderungen für zuvor schon bekannte Reisedaten.
- **KI-Analyse** (Button „🤖 KI-Analyse" im Kalender, benötigt einen konfigurierten
  KI-Key): fasst die Monatsdurchschnittspreise und, falls vorhanden, die größten
  Preisänderungen zusammen und empfiehlt günstige/teure Reisemonate. Reiner
  Markdown-Text ohne Websuche (nur die bereits abgerufenen Kalenderdaten), läuft
  dadurch bei Claude und Gemini ohne zusätzliche Websuche-Kosten. Bei Perplexity
  gilt das nicht: die Websuche gehört fest zum Preset und lässt sich nicht
  abschalten, die Suchgebühr fällt daher auch hier an. 6h je Angebot gecacht.

Diese Trend-Historie zählt zu den echten, nicht rekonstruierbaren Nutzdaten (wie der
Preisverlauf) und wird beim Zurücksetzen/Löschen eines Angebots mitgelöscht sowie im
Backup mitgesichert.

## TUI-Aktionscodes

Über **🎟 Aktionscodes** überwacht TUIWatch die **öffentlichen** Aktionscodes von
tui.com (`/aktionscode/`) — **ohne Login** — und benachrichtigt dich bei **neuen** Codes
(Telegram/HA). Es gibt nicht immer welche; sind keine da, kommt auch keine Meldung.

- **Anzeige:** aktuell aktive Codes mit **Wert** (z. B. 150/250/300 €), dazu **buchbar
  bis** und **Reisezeitraum**. Erfasst werden die myTUI-Codes (`ACMYTUI…`) und die
  Codes **ohne Konto** (`SAVE…`).
- **Ablauf:** rein serverseitig per Abruf der Aktionscode-Seite (kein Browser, kein Login,
  kein Captcha). Prüfintervall `aktionscode_interval` (Standard 6 h); manuell über **„Jetzt
  prüfen"** im Aktionscode-Fenster.
- **Alarm:** nur bei **neu erschienenen** Codes (Dedup nach Wert, damit der tägliche
  Datumswechsel im Code kein Spam auslöst; eine später wiederkehrende Aktion meldet erneut).
- **Verlauf:** unter den aktuellen Codes steht die **Historie** — je Aktionszeitraum eine
  Zeile mit Wert, Code und Laufzeit („300 € · 10.08. bis 17.08. · 8 Tg."), laufende Aktionen
  mit „seit …". Grundlage ist die eigene Beobachtung: Beginn = erste Sichtung, Ende = letzte
  Sichtung. Läuft das Add-on zwischendurch nicht, ist der Zeitraum entsprechend ungenau.
  Kommt dieselbe Aktion später wieder, entsteht eine **neue** Zeile; alte bleiben erhalten.
- **Optionen:** `notify_aktionscodes` (Alarm an/aus), `aktionscode_min` (nur ab diesem
  Wert melden, Standard 0 = alle), `aktionscode_interval` (Prüfintervall in Sekunden).

## Flugplan (✈️)

Eigenständige Flugplan-Suche ohne Bezug zu deinen getrackten Angeboten — Daten
kommen direkt von den Flughäfen, es sind **keine** Pauschalreise-Preise. Fünf
Flughäfen, je ein eigener Schalter:

| | **Stuttgart (STR)**, `enable_str_flights` | **Frankfurt (FRA)**, `enable_fra_flights` | **München (MUC)**, `enable_muc_flights` | **Karlsruhe/Baden-Baden (FKB)**, `enable_fkb_flights` | **Wien (VIE)**, `enable_vie_flights` |
|---|---|---|---|---|---|
| Quelle | offenes JSON des Flughafens | offenes JSON des Flughafens | offizielles **Flugplan-PDF** (kein API vorhanden) | Saisonflugplan der Website (gerendertes HTML, kein Daten-API) | offenes JSON der **Abflug-/Ankunftstafel** (kein Saisonplan vorhanden) |
| Datenmodell | **Saisonstrecken**: Verbindung mit Wochentagen und Gültigkeit von–bis | **Einzelflüge je Datum** | **Saisonstrecken** wie STR | **Saisonstrecken** wie STR | Wochentagsraster, **aus der Tafel gesammelt** |
| Horizont | Saison/Inventar des Flughafens | Monate im Voraus (rollierend) | **nur die laufende Saison** (Sommer bzw. Winter) | **alle veröffentlichten Saisons** (Sommer + Winter, laufendes und nächstes Jahr) | **nur die letzten zwei Wochen**, keine künftigen Saisons |
| Zeigt | Airline + Flugnummer, Wochentage, Zeiten, Saisonzeitraum, Zwischenstopp | Datum, Zeiten, Flugdauer, Airline + Flugnummer, Terminal/Halle/Gate, Check-in-Schalter, Flugzeugtyp + Kennzeichen, Codeshares | Airline + Flugnummer, Wochentage, Zeiten (± Vor-/Folgetag), Gültigkeitszeitraum, Terminal, Zwischenstopp | Airline + Flugnummer, Wochentage, Zeiten, Gültigkeitszeitraum, Flugzeugtyp (Sitzplätze im Tooltip) | Airline + Flugnummer, Land, Wochentage, Uhrzeit in Wien, Zeitraum der Sichtung, Flugzeugtyp |
| Zeilenklick | Flugdetails über adsbdb.com (Standardroute), Flugzeugtyp über airportinfo.live | Detailfenster aus den Flugdaten selbst | – | – | – |

Sind **mehrere** aktiv, fragt der ✈️-Knopf zuerst nach dem Flughafen (nur die
freigeschalteten stehen zur Wahl); ist nur einer aktiv, öffnet er direkt dessen
Fenster. Gesucht wird per IATA-Code (`PMI`), Ort oder Land, der Zeitraum als
Monat–Monat.

Der Münchner Plan kommt aus einem PDF, das **täglich neu erzeugt** wird (der
Inhalt bleibt die laufende Saison). Das Add-on prüft alle drei Stunden, ob eine
neue Fassung hängt, und liest sie nur dann neu ein (~15 s); die Fußzeile im
Fenster zeigt **Datenstand** und Saisonzeitraum, **„🔄 Flugplan neu einlesen"**
erzwingt es sofort.

> Frankfurt hat kein Datumsfilter im Backend und liefert feste 25 Treffer je
> Seite; TUIWatch sucht die passende Seite deshalb per Binärsuche und begrenzt
> auf 300 Flüge je Abfrage. Steht „weitere vorhanden", grenze den Zeitraum ein.
> Technische Details: [SCRAPING_STR.md](SCRAPING_STR.md) / [SCRAPING_FRA.md](SCRAPING_FRA.md) / [SCRAPING_MUC.md](SCRAPING_MUC.md) / [SCRAPING_FKB.md](SCRAPING_FKB.md) / [SCRAPING_VIE.md](SCRAPING_VIE.md).

Der Plan von Karlsruhe/Baden-Baden umfasst rund 1.000 Verbindungen (Abflug +
Ankunft) über alle veröffentlichten Saisons und liegt sechs Stunden im Speicher;
**„🔄 Flugplan neu laden"** im Fenster holt ihn sofort neu. Ein Land nennt diese
Quelle nicht — in der Gesamtliste „Alle Flugziele" füllt es sich aus den anderen
Flugplänen, sofern das Ziel dort ebenfalls vorkommt.

Wien veröffentlicht keinen Saisonflugplan, nur eine Tafel für heute und morgen.
TUIWatch ruft sie alle sechs Stunden ab und merkt sich die Flüge der letzten
zwei Wochen; daraus entstehen die Wochentage. Direkt nach dem Einschalten
stehen deshalb nur ein bis zwei Tage drin, das Raster ist erst nach einer
Woche vollständig. Die Zeit ist immer die in Wien (Abflug bzw. Ankunft), die
Gegenseite kennt die Tafel nicht. Der Flugzeiten-Wächter für gebuchte Reisen
nutzt Wien nicht, weil die Tafel nicht weit genug in die Zukunft reicht.

**Sitzplan:** Im Wiener Plan und im Frankfurter Flugdetail ist der Flugzeugtyp ein
Link zum Sitzplan bei [aeroLOPA](https://www.aerolopa.com). Gesucht wird nach
Airline + Typ; fliegt die Airline den Typ in mehreren Kabinenversionen (oder kennt
aeroLOPA den Typ nicht), öffnet sich die Seite der Airline mit allen Versionen.
Stuttgart, München und Karlsruhe/Baden-Baden nennen keinen Typ-Code. Dort schlägt das
Sitz-Symbol den Typ beim Klick über die Flugnummer bei
[airportinfo.live](https://airportinfo.live) nach und öffnet dann den passenden Sitzplan.
Das klappt nur, wenn der Flug gerade im Umlauf ist (heute oder demnächst); sonst kommt
die Seite der Airline. In Stuttgart und München steht der Typ als eigene Spalte
**Flugzeug** in der Tabelle (nach dem Anzeigen nachgeladen, höchstens 40 Flugnummern je
Tabelle), in Stuttgart zusätzlich im Flugdetail (Zeile anklicken).
Fehlt die Airline bei aeroLOPA (z. B. TUIfly Deutschland), öffnet sich ihre Seite bei
[seatmaps.com](https://seatmaps.com); kennt keine der beiden sie, gibt es einen Hinweis.
Welche Version auf einem bestimmten Flug fliegt, sagt keine der Quellen.

## MCP-Server (seit 0.119.0)

TUIWatch kann sich KI-Clients als MCP-Server anbieten (Model Context Protocol,
Transport „Streamable HTTP“). Einrichten unter Zahnrad → Einstellungen →
**🤖 MCP-Server** → **Neues Token erzeugen**. Das Token erscheint genau einmal,
zusammen mit dem Eintrag für LiteLLM:

```yaml
mcp_servers:
  tuiwatch:
    url: "http://<adresse>:17794/mcp"
    transport: "http"
    auth_type: "bearer_token"
    auth_value: "<token>"
```

- Adresse ist immer der **direkte Port** (17794), nicht die HA-Ingress-Adresse;
  aus dem Internet nur hinter dem eigenen Reverse-Proxy mit HTTPS.
- Werkzeuge: `list_offers`, `get_offer` (mit Preisverlauf), `list_trips`,
  `get_trip`, `get_packing_list`, `next_trip`, `get_status`, `get_problems`, `get_api_status`,
  `search_flights`, `list_flight_destinations`, `get_notifications`,
  `get_price_calendar`, `get_market_trend`, `get_promo_codes`,
  `list_travel_guides`, `get_travel_guide`, `get_climate_table`, `find_destination`,
  `search_hotels`, `get_rooms`, `list_searches`;
  mit **Aktionen erlauben** zusätzlich `check_offer`, `set_target_price`,
  `pause_offer`, `move_offer`, `set_tags`, `delete_offer`, `track_offer`, `set_room`,
  `check_packing_items`, `save_travel_guide`,
  `edit_travel_guide`, `save_climate_table`, `save_region_comparison`,
  `save_search`, `rename_search`, `delete_search`, `delete_series`.
- Listen und Tags (seit 0.137.0): `move_offer` verschiebt ein Angebot nach
  `angebote`, `preisverlauf`, `archiv` oder `fuer_andere` (mit `list_name` für die
  „Für andere“-Liste, eine neue wird dabei angelegt). Abgelaufene Reisen gehen nur
  nach `preisverlauf` oder `archiv`. `set_tags` ersetzt die Tags eines Angebots
  komplett. `list_offers` zeigt die aktuelle Liste unter `list` und `foreign_list`.
- Suchen und verfolgen (seit 0.139.0): `search_hotels` ist die Suchmaske mit allen
  Filtern (Ziel per `find_destination`, Zeitraum, Nächte, Reisende, Abflughäfen,
  Verpflegung, Sterne, Weiterempfehlung, Höchstpreis, Lage, Hotelketten, Airlines,
  Direktflug, Adults only, Transfer, nur TUI). Statt eines Ziels geht auch eine
  TUI-Such-URL oder `similar_to_offer_id` (wie „Ähnliche Hotels“). Bis zu 50 Hotels
  je Seite, weitere mit `offset`. `track_offer` legt einen Treffer als Angebot an
  (auch direkt in den Preisverlauf und mit Tags); für ein bestimmtes Zimmer mit
  `start_check=false` anlegen, dann `get_rooms` und `set_room`. Suche und
  Zimmerabfrage gehen live an TUI; zwischen zwei Suchen liegen mindestens 3 Sekunden.
- Messreihen (seit 0.144.0): `save_search` legt eine gespeicherte Suche an, die als
  Messreihe täglich misst und im Folgejahr weiterläuft (am besten ein Zeitraum von etwa
  einem Monat). `rename_search` nimmt die Messdaten samt Folgesaisons unter den neuen
  Namen mit. `delete_search` löscht die Suche, mit `delete_series=true` auch ihre
  Messdaten. `delete_series` löscht eine einzelne Messreihe nach ihrem Namen aus
  `get_market_trend`. Beide Löschwerkzeuge verlangen ausdrücklich den Namen.
- Jeder Aufruf steht unter **🔔 Meldungen & Fehler → MCP** (seit 0.140.0).
- `delete_offer` (seit 0.138.0) löscht ein Angebot endgültig samt Preisverlauf und
  Kalender. Zur Absicherung muss `confirm_name` den Namen des Angebots (oder den
  Hotelnamen) enthalten; passt er nicht, wird nichts gelöscht.
- Packliste: ohne `trip_id` gilt immer die **nächste Reise**; abhaken geht per
  ID oder Bezeichnung („Sonnencreme“), mehrdeutige Bezeichnungen bleiben
  unverändert und kommen mit Kandidaten zurück.
- Reiseführer und Klimatabellen: geliefert wird nur, was schon gespeichert ist.
  Der Abruf erzeugt nichts neu und kostet keinen KI-Aufruf in TUIWatch.
- Selbst geschriebene Inhalte speichern (seit 0.131.0): Der KI-Client liefert den
  fertigen Text, TUIWatch prüft die Form und speichert **sofort, ohne Freigabe**.
  Die ID eines neuen Ziels liefert `find_destination`. Vorhandene Reiseführer und
  Klimatabellen werden nur mit `replace: true` überschrieben, die alte Fassung ist
  dann weg. Regionenvergleiche landen als neuer Eintrag im KI-Verlauf. Als Modell
  steht z. B. „Claude (MCP)“ dabei.
- Einzelne Korrektur (seit 0.132.0): `edit_travel_guide` ersetzt eine Textstelle,
  die im Reiseführer genau einmal vorkommt, ebenfalls **sofort**. Datum und Modell
  bleiben stehen.
- Neues Token erzeugen macht das alte sofort ungültig.
- Keine Personendaten: Namen und Geburtsdaten der Reisenden, Sonderwünsche und
  die Buchungsnummer gehen nicht an das KI-Modell.
- Jede Anfrage steht im Log (INFO): Verbindung und Werkzeug-Aufruf mit IP.

## Home-Assistant-Sensoren

**Ohne HA OS (eigener Docker-Host):** Als Add-on spricht TUIWatch Home Assistant
über den Supervisor. Läuft es als eigener Container, unter Zahnrad →
Einstellungen → Benachrichtigungen die **Home-Assistant-Adresse** (z. B.
`http://192.168.178.10:8123`) und ein **Home-Assistant-Token** (HA → Profil →
Sicherheit → Langlebige Zugriffstoken) eintragen und speichern. Danach stehen
Sensoren, HA-Benachrichtigungen und `ha_notify_service` wie im Add-on zur
Verfügung; **Verbindung testen** zeigt, ob Adresse und Token passen. Das Token
hat die Rechte des HA-Benutzers, der es erstellt hat — am besten einen eigenen
Benutzer anlegen.

Bei aktiver Option `ha_sensors` legt TUIWatch je Angebot einen Sensor
`sensor.tuiwatch_<hotelname>` an (bei gleichem Hotel `_2`, `_3` …):
- **Wert** = aktueller Preis in € (bei Fehler `unknown`)
- **Attribute**: `description`, `hotel`, `location`, `region`, `country`, `room`,
  `departure_airport`,
  `flight_outbound`, `flight_return`, `available` (true/false), `cancellation`,
  `stars`, `rating`, `rating_count`, `recommendation`, `old_price`,
  `discount`, `total_price`, `travellers`, `min_price`, `max_price`, `avg_price`,
  `target_price`, `booked_price`, `booked_diff` (Preis − gebucht; fehlt, wenn ein anderes Zimmer als das gebuchte verfolgt wird), `image`,
  `booking_code`, `room_booking_code`, `hotel_pdf`, `last_checked`, `url`

Zusätzlich `binary_sensor.tuiwatch_aktionscodes`: **an**, solange aktuell
öffentliche TUI-Aktionscodes verfügbar sind (siehe oben), sonst **aus**. Attribute:
`count`, `coupons` (Liste je `code`/`value`/`kind`), `booking_until`, `travel_period`.

Sowie `binary_sensor.tuiwatch_api_available`: **an**, solange beim letzten
API-Selbsttest alle kritischen TUI-Endpunkte erreichbar waren, sonst **aus**.
Attribute: `failing` (Liste ausgefallener Endpunkte), `checked_at`.

Und `binary_sensor.tuiwatch_cooldown_active`: **an**, solange der globale
„Jetzt prüfen"-Cooldown (60s nach `/api/check-now`) noch läuft, sonst **aus**.
Attribut: `retry_after` (verbleibende Sekunden).

Alle drei Binär-Sensoren werden per Timer alle paar Sekunden/Minuten aus dem
zuletzt bekannten Stand erneut an HA gemeldet — sie sind daher direkt nach
einem HA-Neustart wieder verfügbar, ohne auf den nächsten Live-Check zu warten.

Außerdem `sensor.tuiwatch_markttrend`: **Wert** = kumulierte Preisänderung (%) der
letzten 14 Tage, oder `unknown` bei zu wenigen Datenpunkten. Als Quelle hat der
**Preisbarometer** Vorrang (breitere Basis), erst ersatzweise der Trend aus den
eigenen Angeboten — welche gerade greift, sagt das Attribut `source`
(`basket`/`offers`). Attribute: `direction` (up/down/flat), `days` (seit wie vielen
Tagen die Richtung anhält), `samples` (Datenpunkte bzw. Barometer-Tage), `hotels`
(Breite die Messreihe-Basis), `index`/`index_pct`/`index_since` (Index seit
Aufzeichnungsbeginn), `by_region` (Aufschlüsselung je Destination aus den eigenen
Angeboten) sowie die vollständigen Zweige `offers` und `basket`. Ist die
Buchungszeitpunkt-Ampel aktiv, kommen `booking_ampel`/`booking_score`/`booking_region`/
`booking_days_to_dep`/`booking_expected_pct` (jeweils für die Messreihe mit dem
kürzesten Vorlauf — die dringendste Entscheidung), `booking_green` (alle Messreihen
auf grün) sowie `booking_curve` (Fenster + Prozent) dazu. Gibt es genug
abgeschlossene Messreihen, kommen zusätzlich `trough_median_days`, `trough_p25_days`,
`trough_p75_days`, `trough_samples` und `trough_median_gain` — der beobachtete
Tiefpunkt, unabhängig davon, ob gerade eine Ampel leuchtet. Siehe unten
„Markttrend".

**Die Attribute sind bewusst flach.** Je Region bzw. Messreihe stehen dort nur
`region`, `pct`, `dir`, `days`, `index` und — falls vorhanden — `ampel` und
`days_to_dep` (`by_region` für die eigenen Angebote, `baskets` für das
Preisbarometer). Home Assistant verwirft einen State, dessen Attribute serialisiert
16384 Bytes überschreiten: der Sensor friert dann kommentarlos auf dem alten Wert
ein. Die vollständigen Trend-, Index-, Ampel- und Tiefpunkt-Objekte je Messreihe
stehen deshalb nicht im Sensor, sondern unter `/api/market-trend`,
`/api/market-basket`, `/api/booking-window` und `/api/booking-troughs`. Reicht der
Platz trotzdem nicht (sehr viele Messreihen), lässt das Add-on `baskets`,
`by_region` und zuletzt `booking_curve` weg, nennt das Weggelassene im Attribut
`truncated` und schreibt eine Warnung ins Log — statt still zu scheitern.

## Markttrend

Zusätzlich zum Preistrend je Angebot (auf jeder Karte, aus dessen eigener Historie)
gibt es einen **marktweiten** Trend über **alle** geprüften Angebote — unabhängig
davon, ob ein einzelnes Angebot später gelöscht wird.

- **Anzeige:** Button **📈 Markttrend** in der Werkzeugleiste öffnet ein Fenster mit
  dem Gesamttrend sowie einer Aufschlüsselung je Reisedestination (Region). Der
  Button färbt sich passend zur Gesamtrichtung ein (rot = steigend, grün = fallend),
  ohne dass das Fenster geöffnet werden muss.
- **Berechnung:** bei jedem erfolgreichen Preis-Check wird die prozentuale Änderung
  zum vorherigen Preis **dieses** Angebots festgehalten (nicht der absolute Preis —
  das macht unterschiedlich teure Hotels vergleichbar). Je Tag wird über die Angebote
  **gemittelt** (fünf Angebote mit je −3 % ergeben −3 %, nicht −14 %); der angezeigte
  Trend ist die **kumulierte** Bewegung dieser Tageswerte über die letzten 14 Tage
  (Zinseszins-Verkettung, nicht der einfache Mittelwert — sonst würden die vielen „unverändert"-
  Checks zwischen zwei Preisschritten einen echten, aber seltenen Trend im Schnitt
  fast auf null verwässern). Ab welcher kumulierten Bewegung „steigend"/„fallend"
  statt „stabil" angezeigt wird, ist über die Option `market_trend_threshold` (%,
  Standard 1.0) einstellbar. Bei weniger als 6 Datenpunkten im Fenster erscheint
  „keine Daten" (kein Hellsehen bei dünner Datenlage).
- **Index seit Beginn:** zusätzlich zum rollierenden 14-Tage-Trend zeigt „Markttrend"
  je Destination auch einen **Index (Basis 100) seit Aufzeichnungsbeginn** — ohne
  Zeitfenster, damit eine langsame Bewegung (z. B. mehrere Preisschritte über Wochen
  verteilt, dazwischen ruhige Phasen) nicht aus dem 14-Tage-Fenster herausfällt und
  unsichtbar bleibt.
- **Zimmerwechsel:** wählt man für ein Angebot ein anderes Zimmer — oder rückt
  automatisch das nächstteurere nach, weil das günstigste ausgebucht ist —, kann sich
  der Preis allein dadurch sprunghaft ändern; das ist keine Marktbewegung. Dieser eine
  Preisschritt fließt daher **nicht** in den Markttrend ein; die Zählung setzt direkt
  danach wieder neu an. Für bereits gesammelte Daten (z. B. ein Zimmerwechsel, der vor
  dieser Korrektur mitgezählt wurde) hilft **🔄 Neu berechnen** im Markttrend-Fenster:
  baut `price_moves` komplett neu aus der vorhandenen Preishistorie auf, ohne Daten zu
  verlieren.
- **Persistenz:** die Datenpunkte liegen in einer eigenen Tabelle, unabhängig vom
  jeweiligen Angebot — das Löschen eines Angebots hat **keinen** Einfluss auf den
  Markttrend. Beim ersten Start nach diesem Update wird die vorhandene Preishistorie
  einmalig rückwirkend eingerechnet.
- **Näherung:** die „Monate vor Abreise" je Datenpunkt wird aus Rückreisedatum minus
  angefragter Reisedauer geschätzt (kein exaktes Abreisedatum gespeichert) und fließt
  aktuell nicht in die UI-Anzeige ein, ist aber intern je Datenpunkt vorhanden.

### Preisbarometer aus den gespeicherten Suchen (breitere Basis)

Der oben beschriebene Trend sieht nur die **eigenen** getrackten Angebote — je
Reiseziel oft nur ein bis zwei Hotels. Zusätzlich läuft daher **1×/Tag jede deiner
gespeicherten Suchen** noch einmal — mit **deinen Reiseterminen**, deiner Dauer und
deinen Filtern. Alle Treffer landen als Barometer-Snapshot in der Datenbank, die Suche
**vollständig**, nicht nur die ersten Seiten (typisch 30–300 Hotels). Im
Markttrend-Fenster steht dieser Block oben (**🌡️ Preisbarometer**), der Angebots-Trend
darunter.

Der Trend heißt damit: „alle Hotels für meinen Mai-Termin auf Teneriffa sind diese
Woche 3 % gefallen" — die Zahl, die bei der Buchungsentscheidung hilft.

- **Eine Messreihe je gespeicherter Suche**, nicht je Region. Zwei Suchen für dasselbe
  Ziel mit verschiedenen Terminen ergeben zwei getrennte Messreihen — das sind
  verschiedene Märkte. Angelegt wird eine Messreihe, indem du eine Suche speicherst;
  ein Suchabo (Schwellenpreis) ist dafür **nicht** nötig.
- **Getrackte Angebote ohne gespeicherte Suche** bekommen ebenfalls eine Messreihe:
  Ziel = Region des Hotels, Termin = Abreisedatum des Angebots (Rückreise minus
  Dauer). Nur wenn dort gar kein Datum steht, greift ersatzweise die konstante
  Vorlaufzeit `market_basket_lead_days`. Gebündelt wird je **Region und
  Abreisemonat** — fünf Gran-Canaria-Angebote mit Abreise am 3., 7. und 31. Mai sowie
  7. und 14. Juni ergeben zwei Messreihen („Mai 2027, 7 Nächte" und „Juni 2027,
  7 Nächte"), nicht fünf. Gesucht wird der ganze Monat; die Suche liefert je Hotel
  den günstigsten Termin darin, was für einen Markttrend genau die richtige Zahl ist.
  - **Gemessen wird immer mit 7 Nächten**, egal wie lang das Angebot ist. Eine Woche gibt
    es praktisch überall und in jedem Monat, 4 oder 11 Nächte nicht. Preisprüfung und
    Preiskalender des Angebots nutzen weiter dessen echte Dauer, gespeicherte Suchen die
    dort eingetragene.
  - Reihen mit anderer Dauer aus der Zeit vor 0.124.0 stehen unter **„Abgeschlossene
    Messreihen“**. Ihre Daten bleiben, bis du sie über 🗑 entfernst.
  - **Abschalten** (seit 0.145.0): Einstellung **Messreihen aus Angeboten** aus. Dann
    misst das Preisbarometer nur deine gespeicherten Suchen. Die Angebots-Reihen gelten
    als abgeschlossen, ihre Daten und das Saison-Dashboard bleiben. Die Preisprüfung der
    Angebote läuft unverändert weiter.
- **Abgelaufene Reisezeiträume laufen im nächsten Jahr weiter.** Ist der Zeitraum einer
  gespeicherten Suche vorbei, steht ihre Messreihe in der zugeklappten Liste
  **„Abgeschlossene Messreihen“**, und eine neue mit dem Zusatz **„· Saison 2028“** misst denselben Zeitraum ein
  Jahr später. Getrennt sind sie, weil zwischen beiden fast ein Jahr Vorlauf liegt: in
  einer gemeinsamen Kette vermischten Index, Tiefpunkt und Ampel zwei Reisejahre. Lässt
  das Fenster weniger als eine Woche Spielraum, bleibt der Wochentag der Anreise erhalten.
  - Reihen aus **getrackten Angeboten** laufen ebenso weiter, auch nach dem Archivieren,
    aber nur, wenn sie vorher schon gemessen wurden.
  - Solange TUI die neue Saison noch nicht verkauft, bleibt die Reihe leer. Das ist keine
    Störung und wird nicht gemeldet.
  - Fortsetzungen stehen bei der Obergrenze hinten an, eine aktuelle Suche wird nie
    verdrängt.
  - **Beenden:** die gespeicherte Suche löschen; bei Angebots-Reihen die alte Messreihe
    über 🗑 entfernen. Eine pausierte Reihe bleibt pausiert.
  - Wird eine Suche **gelöscht oder umbenannt**, endet ihre Reihe, denn der Schlüssel ist
    ihr Name. Index und Beitrag zur Booking-Kurve bleiben, bis du sie über 🗑 wegräumst.
    Das MCP-Werkzeug `rename_search` benennt die Messreihe dagegen mit um.
- Die Obergrenze steht in `market_basket_max_regions` (Standard 20, erlaubt 1…100) und
  ist reiner Lastschutz — je 50 Hotels ein API-Aufruf pro Tag (typisch 1–6 je Suche).
  Werden mehr Messreihen gefunden als erlaubt, nennt das Add-on-Log die weggelassenen;
  sie fallen also nicht stillschweigend weg.
- **Vergleich je Hotel, nicht je Durchschnitt** („Matched Pairs"): jedes Hotel wird
  mit sich selbst vom Vortag verglichen. Hotels, die nur in einem der beiden
  Snapshots stehen (ausgebucht, neu dazugekommen), zählen nicht — ein Vergleich der
  Durchschnittspreise würde sonst vor allem die wechselnde Zusammensetzung des
  Preisbarometers messen statt die Preise.
- **Gekappter Mittelwert** über die Hotel-Deltas: An einem normalen Tag ändert nur ein Teil
  der Hotels den Preis. Der bis 0.124.0 verwendete Median war dann 0, und langsame Anstiege
  blieben unsichtbar. Der Mittelwert erfasst sie. Einzelne Sprünge zählen höchstens ±15 %,
  weil die Such-API je Hotel das günstigste Angebot liefert und dessen Zimmerkategorie ohne
  Hinweis wechseln kann.
- **Verpflegung/Dauer müssen übereinstimmen**, sonst wird das Hotel-Paar übersprungen
  (Sprung von HP auf AI ist ein anderer Angebotstyp, kein Marktsignal). Das
  Abreise**datum** wird bewusst *nicht* verglichen: Sucht die Suche über einen
  Zeitraum (z. B. den ganzen Mai), ist der günstigste Termin innerhalb des Fensters
  genau die interessante Zahl — wandert er, ist das die gesuchte Information.
- **Verkettung erst auf Tagesebene:** je Messreihe und Tag wird **ein** Wert
  abgelegt, erst diese Tageswerte werden über die Zeit verkettet. Ein Trend braucht
  mindestens zwei Tage; Lücken über 7 Tage (Add-on war aus) starten die Kette neu.
- **Mindestbreite je Tag:** wie viele Hotels wiederauftauchen müssen, richtet sich
  nach der Messreihengröße — 60 % des (kleineren) Snapshots, höchstens 10, mindestens
  5. Eine feste Zahl war für stark gefilterte Suchen zu streng: wer „nur All
  Inclusive, Direktflug ab STR, Lage 10" sucht, bekommt vielleicht 12 Treffer, und
  ein einziger Verpflegungswechsel bei zweien hätte den Tag dauerhaft durchfallen
  lassen. Große Messreihen bleiben streng.
- **Bedienung:** Die Messreihe hat ein **eigenes Fenster** — im Markttrend-Fenster
  über den Knopf **🌡️ Preisbarometer** erreichbar. Dort stößt **🌡️ Jetzt füllen** einen Lauf
  sofort an; er läuft im Hintergrund, ein **Fortschrittsbalken** zeigt „X von Y
  Suchen" samt der bisher erfassten Hotelzahl und dem gerade laufendie Messreihe.
  Messreihen ohne zwei vergleichbare Tage stehen unter „Sammelt noch". 🗑 je Zeile
  löscht die Daten einer Messreihe und beginnt neu — nötig etwa, wenn du die
  Reisetermine der Suche geändert hast (andere Preisbasis).
- **Speicher:** Roh-Snapshots werden nach 120 Tagen verworfen, die verdichteten
  Tagesbewegungen bleiben — der Index seit Aufzeichnungsbeginn überlebt das also.
- **Vollständigkeit:** die Suche sortiert nach Preis aufsteigend, deshalb wird jedes
  Ergebnis **komplett** abgeholt (bis zur gemeldeten Gesamttrefferzahl). Ein fester
  Seiten-Deckel würde stets nur die günstigsten N Hotels erfassen — und weil dessen
  Randbelegung täglich wechselt, hätte der Trend diese Fluktuation als
  Preisbewegung missverstanden. Reißleine bei 1000 Hotels (dann steht eine Warnung
  im Log).
- **Abschaltbar** über `market_basket_enabled`.

### Booking-Kurve und Buchungszeitpunkt-Ampel

Der Trend oben beantwortet „**was passiert gerade** mit den Preisen?". Die Ampel
beantwortet die andere Frage: „**ist jetzt ein guter Zeitpunkt zu buchen?**" — zu
finden als Spalte **Buchen?** im Preisbarometer-Fenster, als kleines Ampel-Icon auf
jeder Angebotskachel und in den Attributen des Markttrend-Sensors.

Möglich wird das dadurch, dass jede Tagesbewegung zusätzlich ihre **Vorlaufzeit**
mitschreibt (Tage bis Abreise, aus dem Abreisedatum der verglichenen Hotels). Sortiert
man alle Tagesbewegungen **aller** Messreihen nach Vorlauf statt nach Kalendertag,
entsteht die typische Preiskurve des Marktes.

- **Booking-Kurve** (Fenster: ab 181 / 180–121 / 120–91 / 90–61 / 60–31 / 30–8 /
  unter 8 Tage). Je Fenster **Summe der Bewegungen durch Summe der Tage**,
  also Prozent **pro Tag**; eine Bewegung über eine 4-Tage-Lücke (Add-on war aus) zählt als
  vier Tage. Kein Median über die Tage: Preise ändern sich in Schüben, dazwischen passiert
  fast nichts, und der Median stünde überall auf 0 %. Angezeigt wird zusätzlich,
  was das über das ganze Fenster ergibt: `((1 + r/100)^Breite − 1) · 100`.
- **Gepoolt über alle Messreihen.** Prozentwerte sind dimensionslos — eine 900-€-Woche
  Mallorca und eine 3000-€-Fernreise sind in „% pro Tag" direkt vergleichbar. Nötig ist
  das Poolen auch: eine einzelne Messreihe durchläuft die Kurve nur ein einziges Mal.
- **Nichts wird erfunden.** Ein Fenster braucht mindestens 8 Messpunkte, sonst steht
  dort „noch keine Daten". Fenster aus nur einer Messreihe werden als **⚠ dünn**
  markiert und zählen nicht für die Ampel.
- **Erwartete Restbewegung bis zur Abreise:** die verbleibenden Tage werden auf die
  Fenster verteilt und deren Tagesraten verkettet — `E = (Π (1 + r_b/100)^{d_b} − 1)
  · 100`. Positiv heißt „Preise steigen voraussichtlich noch" → eher jetzt buchen.
  Deckt die Kurve weniger als die Hälfte der Resttage ab, gibt es keine Aussage.
- **Position im eigenen Verlauf:** der Perzentilrang läuft auf dem **verketteten
  Index** (`100 · Π(1 + Tagesbewegung)`), nicht auf rohen Medianpreisen. Rohe Preise
  würden wieder die wechselnde Hotelauswahl messen — genau der Fehler, den die Matched
  Pairs oben vermeiden. 0 = so günstig wie noch nie beobachtet, 100 = Höchststand,
  50 = unverändert. Bewegte sich der Verlauf insgesamt um weniger als 3 %, zählt die Position
  nur anteilig: in einem ruhigen Markt sagt der Rang wenig.
  Braucht mindestens 7 aufgezeichnete Tage.
- **Ampel** aus drei Komponenten, deterministisch und ohne KI:
  `S = (0,25·Trend + 0,35·Position + 0,40·Restbewegung) / Σ verfügbarer Gewichte`,
  jede Komponente auf −1…+1 begrenzt. `S ≥ +0,35` → 🟢 guter Zeitpunkt,
  `S ≤ −0,35` → 🔴 eher warten, sonst 🟡. Fehlende Komponenten fallen heraus und die
  übrigen Gewichte werden renormiert; bleibt weniger als die Hälfte übrig, gibt es
  bewusst gar keine Ampel. Mit der Maus über die Ampel stehen alle Rohwerte.
- **Unter 14 Tagen Vorlauf nie 🔴** — es gibt nichts mehr zu warten, und das Risiko ist
  dort einseitig (ausgebucht statt teurer).
- **Preisniveau:** je Messreihe und Tag werden zusätzlich P25/Median/P75 in Euro
  abgelegt. Rein informativ („was kostet dieser Markt gerade") und bewusst **nicht**
  die Trendbasis; überlebt anders als die Roh-Snapshots die 120-Tage-Grenze.
- **Umstellung mit 0.125.0:** Beim ersten Start werden alle Tagesbewegungen neu berechnet,
  deren Roh-Snapshots noch da sind (bis zu 120 Tage), samt Tiefpunkten. Ältere Tage behalten
  ihren Median. Trend, Index, Kurve und Ampel ändern sich dadurch einmalig.
- **Bestandsdaten** werden beim ersten Start einmalig nachgerechnet: Vorlaufzeit und
  Preisniveaus entstehen rückwirkend aus den noch vorhandenen Snapshots. Tage, deren
  Snapshots schon verworfen sind, bleiben ohne Vorlauf und fallen aus der Kurve.
- **Abschaltbar** über `booking_window_enabled`; braucht das Preisbarometer.
- Eigener Endpunkt: `GET /api/booking-window` (Kurve + Ampel je Messreihe).

### Tiefpunkte — wann war es tatsächlich am günstigsten?

Die Booking-Kurve schaut nach vorn und beschreibt den Markt im Mittel. Die Tiefpunkte
schauen zurück und beschreiben, was bei **dieser** Reise wirklich passiert ist. Nur
diese Zahl stammt aus echten Ausgängen — sie ist damit zugleich die einzige Kontrolle,
ob die gepoolte Kurve überhaupt richtig liegt.

Je Messreihe wird eine Zeile geführt (Tabelle `basket_troughs`, Spalte **Tiefpunkt** im
Preisbarometer-Fenster, Archiv zum Aufklappen darunter):

- **Tiefpunkt** = Minimum des **verketteten Index**, nicht des rohen Medianpreises.
  Sonst wäre der „günstigste Tag" oft nur der Tag, an dem zufällig besonders viele
  billige Hotels im Suchergebnis standen. Festgehalten werden Tag, Vorlauf
  („74 Tage vor Abreise"), Indexstand und der Median-Preis in Euro von damals.
- **Aufschlag danach** (`gain_pct`): um wie viel Prozent der Index vom Tiefpunkt bis
  zum letzten Beobachtungstag gestiegen ist — was Warten gekostet hätte. Negativ heißt,
  die Preise fielen bis zuletzt.
- **Überlebt das Löschen der Messreihe.** Beim Löschen einer Messreihe wird der
  Tiefpunkt vorher fortgeschrieben und dann behalten; Snapshots, Bewegungen und
  Preisniveaus verschwinden. Wer auch die Erkenntnis loswerden will, schickt
  `{"region": "...", "purge_troughs": true}` an `DELETE /api/market-basket/region`.
  Eine unter demselben Namen neu gestartete Aufzeichnung bekommt eine eigene Zeile
  (der Schlüssel enthält den ersten Beobachtungstag).
- **Zwei Zensierungen** werden markiert und aus der Statistik ausgeschlossen — ohne das
  verschöbe sich der „typische Buchungszeitpunkt" systematisch:
  - *links*: das Minimum liegt am **ersten** Beobachtungstag. Dann sagt „Tiefpunkt bei
    120 Tagen" in Wahrheit nur „so früh habe ich angefangen zu messen".
  - *rechts*: die Beobachtung endet mehr als **21 Tage** vor der Abreise (Suche
    gelöscht, Add-on längere Zeit aus). Der Tiefpunkt kann dann noch kommen. Laufende
    Messreihen fallen hierüber automatisch heraus — ihr letzter Beobachtungstag liegt
    zwangsläufig weit vor der Abreise.

  In der Oberfläche stehen solche Zeilen abgedimmt mit einem `≈` da; sie bleiben
  sichtbar, weil sie für den Rückblick auf die eigene Reise nützlich sind.
- **Statistik** ab 5 auswertbaren Messreihen (mindestens 10 Beobachtungstage je Reihe),
  global und je Region: Median-Vorlauf des Tiefpunkts, mittlere Hälfte (P25/P75),
  Spanne und der mediane Aufschlag danach.
- **Kein Bestandteil des Ampel-Scores.** Der Tiefpunkt überschneidet sich inhaltlich
  mit der erwarteten Restbewegung; dieselbe Information zweimal zu gewichten hätte den
  Score verzerrt. Er steht daher als eigene Angabe daneben — und geht als vorgerechnete
  Zahl in den KI-Buchungsscore ein.
- **Bestandsdaten** werden beim ersten Start einmalig ausgewertet.
- Eigener Endpunkt: `GET /api/booking-troughs` (Statistik global und je Region plus
  alle aufgezeichneten Zeilen).

## Saison-Dashboard

Menü **Mehr → Saison-Dashboard** oder der gleichnamige Knopf im Markttrend-Fenster. Es
ruft nichts zusätzlich ab, sondern wertet die ohnehin gesammelten Preiskalender aus,
auch die der archivierten Angebote.

- **Günstigster und teuerster Monat** über alle Hotels: gemittelt wird der prozentuale
  Abstand zum Jahresmittel jedes Hotels, nicht der Preis in Euro. Mehrere Angebote
  desselben Hotels zählen einmal. Ein Hotel zählt ab 6 Monaten mit Preisen, ein Monat nur,
  wenn mindestens die Hälfte der Hotels ihn abdeckt.
- **Hotels im Vergleich:** eine Zeile je Angebot, blau günstiger, orange teurer als das
  Jahresmittel. Liegen mehrere Reisejahre vor, wird über sie gemittelt. Die Auswahl
  darüber filtert die Tabelle nach Region; Teilregionen zählen zusammen („Malediven: Nord
  Male Atoll" zu „Malediven"). Seit 0.146.0 folgen auch die Kacheln und das Diagramm
  oben dieser Auswahl: „Gran Canaria" zeigt den günstigsten und teuersten Monat nur über
  die Gran-Canaria-Hotels. „Alle Regionen" zeigt wieder alle.
- **Ein Hotel im Detail:** Die Auswahl zeigt nur die Hotels der oben gewählten Region. Ø-Preis je Reisemonat, darunter die Preisentwicklung des ganzen
  Kalenders seit Beobachtungsbeginn. Für abgereiste Termine zählt der zuletzt gesehene
  Preis, für buchbare der aktuelle. Günstigster und teuerster Monat werden hier nur unter
  den buchbaren gesucht und brauchen mindestens 3 Termine.
- **Messreihen im Jahresvergleich:** Medianpreis einer gespeicherten Suche nach Tagen bis
  zur Abreise, eine Linie je Reisejahr (die drei neuesten). Das ist der rohe Medianpreis;
  wechselt die Hotelauswahl, bewegt er sich mit. Für den reinen Preistrend gilt weiter der
  Index im Preisbarometer.
  **„Neue Messreihe"** öffnet die leere Suche; unter einem Namen gespeichert, wird sie ab
  dem nächsten Lauf täglich gemessen. **„Bearbeiten"** öffnet die gespeicherte Suche der
  gewählten Reihe. Für Reihen aus getrackten Angeboten gibt es das nicht. Ändert sich beim
  Speichern, was gemessen wird (Ziel, Termine, Dauer, Filter), fragt TUIWatch, ob die
  Messreihe neu beginnen soll. Das löscht ihre bisherigen Werte, der Tiefpunkt bleibt.
- Ein gelöschtes Angebot nimmt seinen Kalender mit. Wer die Daten behalten will,
  archiviert es stattdessen.

## KI-Buchungsscore ("Orakel")

Auf Anfrage (Button-Klick, **keine** automatische Ausführung — kostet KI-Aufrufe
inkl. Websuche) schätzt die KI ein, ob gerade ein guter Zeitpunkt zum Buchen ist.
Zwei Varianten:

- **Pro Angebot** — Button **🔮 Buchungsscore** in der Angebots-Fußzeile. Nutzt den
  eigenen Preisverlauf des Angebots, dessen Trend, den Markttrend/-index seiner
  Destination sowie die Saisonalität aus dessen Preiskalender (günstigster/teuerster
  Monat, günstigster Einzeltermin). Fehlt der Preiskalender noch oder ist älter als
  7 Tage, wird er **einmalig automatisch aufgefrischt**, bevor der Score berechnet
  wird (macht diesen einen Aufruf spürbar langsamer) — ist er noch frisch, wird er
  unverändert weiterverwendet, kein unnötiger erneuter Abruf.
- **Pro Destination** — Button **🔮** je Zeile im Markttrend-Fenster. Schätzt die
  Destination allgemein ein (kein bestimmtes Hotel), nur aus deren Markttrend/-index;
  setzt mindestens so viele Datenpunkte voraus wie der Markttrend selbst.

Ergebnis: Score (0–100), Empfehlung (Jetzt buchen/Beobachten/Warten), „Vertrauen"
(%), Erwartung für 7/30 Tage sowie eine Begründung mit Punkten, die jeweils als
**[Daten]** (aus den oben genannten echten Zahlen) oder **[Annahme]** (allgemeines
KI-Wissen zu Saison/Frühbucher-Fristen oder ein Websuche-Fund) gekennzeichnet sind —
damit nicht der Eindruck einer Präzision entsteht, die die zugrunde liegenden Daten
nicht hergeben. Ergebnisse werden 6 Stunden gecacht (je Angebot bzw. Destination) und
landen dauerhaft im **KI-Verlauf**.

**Trefferquote** — beim Score eines Angebots steht, wie oft die Erwartungen für 7 und
30 Tage bisher gestimmt haben. TUIWatch vergleicht dafür jeden gespeicherten Score mit
dem Preis, der am Stichtag (± 2 Tage) wirklich gemessen wurde, über alle Angebote
zusammen. Bis 1 % Abweichung gilt als „gleich".

- Daneben steht, wie oft **immer „gleich" zu tippen** richtig gewesen wäre. Nur wenn die
  KI öfter trifft, bringt ihre Erwartung etwas.
- Prozentwerte erscheinen erst ab 10 geprüften Erwartungen.
- Nicht gezählt werden offene Stichtage, Zimmerwechsel dazwischen, fehlende Messungen
  und gelöschte Angebote. Mehrere Scores am selben Tag zählen einmal.
- Grundlage ist der KI-Verlauf, der die letzten 300 Einträge behält: Was dort
  herausfällt oder gelöscht wird, zählt nicht mehr mit.
- Geprüft wird nur die Preiserwartung, nicht der Score selbst und nicht die Empfehlung.

## Bedienung

- **Hilfe (?)** — Knopf oben rechts neben dem Zahnrad. Erklärt die Funktionen in
  Alltagssprache, darunter den Unterschied zwischen Messreihe und getracktem Hotel.
  Das Suchfeld filtert die Abschnitte und klappt die Treffer auf.
- **👥 Für andere** — Angebote, die nicht für dich selbst sind (z. B. Vorschläge, die
  du über einen öffentlichen Link weitergibst). Das 👥-Symbol in der Knopfleiste einer
  Karte legt sie in eine Liste; für mehrere auf einmal gibt es „👥 Für andere" in der
  Auswahlleiste. Beides öffnet dieselbe Auswahl: **bestehende Liste anklicken oder
  neuen Namen eintippen** — es sind beliebig viele Listen mit frei wählbaren Namen
  möglich („Oma und Opa", „Kollegen", …). Solche Angebote
  - rutschen unter die Überschrift **„&lt;Symbol&gt; &lt;Listenname&gt;"** ans Listenende
    (innerhalb jedes Blocks gilt weiter die gewählte Sortierung), Blöcke alphabetisch,
  - werden **eingeklappt** gezeigt: Titel, Tags, Ort, Reisedaten und Preis — Klick auf
    ▾ klappt die volle Karte auf, der Zustand bleibt auch nach einem Neuladen erhalten,
  - bekommen beim Einsortieren **Benachrichtigungen und Kalender-Meldungen
    stummgeschaltet**. Einschalten geht jederzeit über die Glocken (🔔 auf der Karte,
    Glocke im Preiskalender); das Herausnehmen aus der Liste schaltet sie
    absichtlich **nicht** von selbst wieder ein.

  In der Überschrift jeder Liste benennt **✎** sie um (ein bestehender Name führt die
  beiden Listen zusammen) und **✖** löst sie auf — die Angebote wandern dann zurück in
  die normale Liste. Ein Klick auf das **Symbol** öffnet einen Emoji-Picker (Vorschläge
  plus Freitextfeld für jedes beliebige Zeichen); es lässt sich auch schon beim Anlegen
  einer Liste wählen und gilt für alle Angebote darin. Eine Liste ist nur ein Name an den Angeboten: die letzte Zuordnung
  zu entfernen löscht sie, leere Listen gibt es nicht. Namen werden im Backup
  mitgesichert.

  Alles andere bleibt unverändert: Preisprüfung, Preisverlauf, Preiskalender, Tags,
  Wunschpreis, Überblick, HA-Sensoren und die Teilen-Funktion.
- **Tags** — frei vergebbare Schlagworte je Angebot (＋-Pille auf der Karte öffnet eine
  Auswahl aller schon vergebenen Tags zum Anklicken, darunter ein Feld für einen neuen); Klick auf
  einen Tag entfernt ihn wieder. Unter der Suchleiste zeigt eine Pill-Zeile alle
  aktuell verwendeten Tags — Klick filtert die Liste sofort (wie die Suche, live, kein
  Neuladen); erneuter Klick hebt den Filter auf. Wird im Backup/Restore mitgesichert.
- **Offline-Banner** — bei Verbindungsabbruch (WLAN weg, Server nicht erreichbar) erscheint
  ein abdunkelndes Overlay mit „Neu laden"-Button; verschwindet automatisch, sobald die
  Verbindung wieder da ist.
- **Als E-Mail senden** — verschickt alle (oder markierte) Angebote als HTML-Mail;
  benötigt SMTP-Optionen. Der Empfänger-Dialog bietet optional ein **Nextcloud-
  Adressbuch** (CardDAV) an — dazu `nc_addressbook_url` (die volle
  Adressbuch-URL, wie sie Nextcloud in der Kontakte-App zum Kopieren anbietet),
  `nc_user` und `nc_app_password` in den Einstellungen eintragen. Die Kontakte stehen
  als aufklappbare Liste **unter** dem Eingabefeld: Name und Adresse je Zeile, Tippen
  filtert nach beidem, Pfeiltasten wählen aus, Enter übernimmt (ohne Auswahl sendet
  Enter wie bisher), `↻` lädt das Adressbuch neu. Freitext bleibt ohne Adressbuch
  weiterhin möglich; ohne Konfiguration ändert sich nichts.
  Bewusst **kein** `<datalist>` mehr: Firefox zeigt dort nur die Adresse, nie den
  Namen, blendet die Vorschläge ganz aus, sobald ein Standard-Empfänger im Feld
  steht, und Passwortmanager wie Bitwarden legen ihr Ausfüll-Overlay über das Feld —
  das Adressbuch war dadurch praktisch unsichtbar.
- **KI-Anzeige neben dem Logo** — läuft gerade eine KI-Anfrage, erscheint dort ein
  kreisendes KI-Symbol; bei mehreren gleichzeitig steht die Anzahl daneben. Ist die
  letzte fertig, blinkt es kurz grün und verschwindet dann von selbst. Ein Klick
  öffnet den KI-Verlauf. Gedacht für die gründlichen Perplexity-Stufen, die
  minutenlang recherchieren — man sieht so auch dann, dass noch etwas läuft, wenn
  man das KI-Fenster zwischenzeitlich geschlossen hat.
- **Backup / Wiederherstellen** — **komplettes** Backup als **ZIP**. Darin liegen:

  - `tuiwatch.db`: eine Kopie der **gesamten Datenbank**, also Angebote mit Preisverlauf
    und Preiskalendern, Reisen mit Packlisten, gespeicherte Suchen mit Suchabo,
    KI-Verlauf und KI-Einstellungen, Klimatabellen und Reiseführer, öffentliche
    Angebots-Links mit Kommentaren, Markttrend, Barometer und Aktionscode-Historie,
  - `trips/` und `attachments/`: die **Original-PDFs** der Reisen und ihre Anhänge,
  - `settings.json`: die Einstellungen. Der Schlüssel `settings.key` ist nur beim
    „Backup mit Schlüssel“ dabei (siehe oben).

  **Wiederherstellen ersetzt den kompletten Stand.** Was nach dem Backup dazukam, ist
  danach nicht mehr da. TUIWatch fragt deshalb vorher nach und sichert den jetzigen
  Stand automatisch als `tuiwatch-vor-restore-<Datum>-<Uhrzeit>.zip` in denselben Ordner wie das
  automatische Backup (`/addon_config/backups/`, die letzten 5 bleiben liegen). Klappt
  diese Sicherung nicht, wird nichts geändert. Um zurückzukehren, spielst du genau diese
  Datei wieder ein.

  - Die Datei wird vor dem Einspielen geprüft und auf den heutigen Stand gebracht. Ist
    sie beschädigt oder kein TUIWatch-Backup, bleibt alles, wie es war. Angebote mit
    einer Adresse außerhalb von tui.com werden verworfen.
  - Läuft gerade eine Preisprüfung oder ein Vergleich, lehnt TUIWatch das Einspielen ab;
    eine Minute später noch einmal versuchen.
  - Vorhandene **Einstellungen** und ein vorhandener **Schlüssel** werden nur nach
    eigener Rückfrage ersetzt.
  - Das ZIP enthält nichts, was an Home Assistant oder Docker gebunden ist. Es eignet sich
    deshalb auch für den **Umzug** zwischen Add-on und Docker-Stack.

  **Ältere Backups** (bis Version 0.122.1, mit `data.json`, und das noch ältere reine
  JSON) lassen sich weiterhin einspielen. Sie **ergänzen** wie bisher nur, was fehlt:
  Bestehendes bleibt erhalten, abgeglichen per Adresse, Buchungsnummer bzw. Name, und
  nichts wird gelöscht. Umgekehrt können Versionen bis 0.122.1 die neuen Backups nicht lesen.

  Größengrenzen beim Einspielen: 128 MB für das ZIP, entpackt 2 GB für die Datenbank und
  256 MB für alles Übrige. Das schützt vor Archiven, die sich beim Entpacken aufblähen.
- **Gebuchter Preis** — pro Angebot den **tatsächlich gezahlten Preis** hinterlegen
  (Feld „📌 Gebuchter Preis"). Das Tracking läuft weiter; angezeigt wird „seit Buchung
  ±X €" und im Diagramm eine eigene Linie. Fällt der Preis deutlich darunter, kommt
  (falls `notify_booked_drop` an) eine Benachrichtigung. TUIWatch merkt sich dazu das
  Zimmer, das beim Setzen verfolgt wird. Wechselst du später auf ein anderes Zimmer,
  steht statt der Differenz „anderes Zimmer als gebucht" (Tooltip: gebuchtes Zimmer),
  denn ein anderes Zimmer ist kein Preisvergleich. Hast du tatsächlich umgebucht, den
  neuen Preis eintragen: dann gilt das aktuelle Zimmer als gebucht.
- **Übersicht** über der Liste: Anzahl, günstigstes Angebot, Anzahl unter Wunschpreis.
- **Suchfeld** — filtert die geladenen Angebote sofort nach Hotel, Name, Ort, Ziel/Abflughafen und Details.
- **Sortierung** — Liste nach Hinzugefügt, **Reisebeginn**, Preis, größter Preisänderung, Bewertung oder Name ordnen.
- **Sammelaktionen** — Angebote per Checkbox auswählen; in der erscheinenden Leiste lassen sich die ausgewählten gemeinsam **prüfen, als E-Mail senden, archivieren oder löschen** (E-Mail fragt den Empfänger ab und sendet nur die markierten aktiven Angebote).
- **Trend-Hinweis** — je Angebot zeigt ein kleines Badge die Tendenz aus dem bisherigen Verlauf (↘ fällt / ↗ steigt / → stabil).
- **Umbenennen** (✎ neben dem Namen) — eigenen Namen vergeben; leer = Hotelname.
- **Jetzt prüfen** (im ⋯-Menü am rechten Rand der Knopfzeile) — ein Angebot sofort neu abfragen.
- **Alle prüfen** — alle Angebote abfragen.
- **🤖 KI-Verlauf** (nur mit hinterlegtem `anthropic_api_key`) — bisherige
  KI-Fazits/-Vergleiche einsehen, siehe [KI-Fazit, -Vergleich & -Verlauf](#ki-fazit--vergleich--verlauf).
- **Verlauf** — Diagramm + Tabelle der gesamten Preishistorie, inkl. **CSV-Export**.
- **Nächte** — Preise für kürzere/längere Reisedauern (Basis ±N) live vergleichen.
- **Zimmer** — die wählbaren **Zimmerkategorien** des Hotels mit Preis pro Person und
  Aufpreis zum günstigsten anzeigen. Standardmäßig wird das **günstigste** Zimmer
  verfolgt; per **„tracken"** lässt sich eine bestimmte Kategorie fixieren („für ein paar
  Euro mehr was Besseres"), ab dann wird deren Preis verfolgt. **„Details ↗"** öffnet das
  Zimmer mit Fotos/Beschreibung auf tui.com; **„Günstigstes automatisch"** hebt die
  Festlegung wieder auf.
- **Pausieren / Fortsetzen** (ebenfalls im ⋯-Menü) — setzt die automatische Prüfung für ein Angebot aus, ohne es zu löschen. Der **Preiskalender** läuft dabei täglich weiter: er fragt immer ab heute nach vorn, liefert also auch dann noch Preise für andere Abreisetage, wenn der eigene Termin kurz vor Abreise nicht mehr buchbar ist und das Angebot deshalb automatisch pausiert wurde. So reißt der Preisverlauf zwischen Pause und Archivierung nicht ab.
- **In den Preisverlauf verschieben** (⋯-Menü) — macht aus einem normalen Angebot ein reines Preisverlauf-Angebot (Schalter **„Preisverlauf"** oben): schlanke Karte, keine Benachrichtigungen, Prüfung 1× am Tag. Es bleibt dasselbe Angebot, Messreihe, Preiskalender, Tags und Wunschpreis laufen weiter. Eine Pause wird dabei aufgehoben. **„Zu den Angeboten"** auf der Preisverlauf-Karte holt es zurück. Archivierte Angebote haben denselben Menüpunkt: er holt sie aus dem Archiv direkt in den Preisverlauf. Ist die Reise schon vorbei, bleibt das Angebot intern archiviert (keine Abfragen mehr), steht aber in der Preisverlauf-Ansicht; **„Ins Archiv verschieben“** im ⋯-Menü legt es zurück ins Archiv. Die Glocke auf der Preisverlauf-Karte schaltet die Kalender-Benachrichtigungen („Kalenderpreise geändert“), die einzigen, die ein Preisverlauf-Angebot noch verschickt.
- **Zurücksetzen** — löscht den Preisverlauf (und Vergleichs-/Kalender-Cache samt Kalender-Trend-Historie) und beginnt nach einer frischen Abfrage wieder bei „null". Angebot, Name und Wunschpreis bleiben.
- **Archivieren / Reaktivieren** — legt ein Angebot ins Archiv (keine Live-Abfragen mehr) bzw. holt es zurück. Reisen werden **automatisch archiviert**, sobald ihr Rückreisedatum vergangen ist; manuell z. B. wenn ein Angebot ausgebucht/nicht mehr verfügbar ist. Der Schalter **„Archiv"** oben zeigt **nur** die archivierten Angebote (wie „Preisverlauf" für die Verlaufs-Hotels; beide Schalter schließen sich gegenseitig aus). Bei Prüfungen, Übersicht und E-Mail-Versand bleiben archivierte Angebote außen vor.
  **Ausnahme Preiskalender:** der läuft weiter (`calendar_archived_refresh`, Standard an) - alle 3 Tage statt täglich und immer erst, nachdem die aktiven Angebote dran waren. Grund: der Preis der abgelaufenen Reise ist zwar tot, der Kalender beschreibt aber Hotel, Zimmer, Verpflegung und Dauer und schaut immer **ab heute** nach vorn (das alte Reisedatum der URL geht in die Abfrage gar nicht ein). So wächst der Preisverlauf desselben Hotels über Jahre weiter, statt mit dem Archivieren abzureißen. Archivierte Karten haben dafür einen eigenen **Kalender**-Knopf.
  Fällt ein Hotel aus dem TUI-Inventar, schlägt der Abruf dauerhaft fehl - nach **5 Fehlschlägen in Folge** pausiert der Kalender dieses Angebots von selbst (sichtbar im Kalender-Fenster, Knopf „Wieder aktivieren“; ein erfolgreicher Abruf setzt den Zähler ohnehin zurück). Ein einzelner Ausfall pausiert also nichts.

Bei mehreren Reisenden wird zusätzlich zum **Preis pro Person** der **Gesamtpreis**
angezeigt. TUIWatch ist außerdem als **PWA installierbar** (Manifest + Service Worker;
am besten über Direktzugriff/Reverse-Proxy nutzen).
- **Löschen** — Angebot inkl. Verlauf entfernen.
- **Preiskalender-Zusammenfassung** — nennt **günstigsten** und **teuersten** Termin
  samt Preisspanne. Klick auf einen Eintrag springt im Kalender zum passenden Monat,
  hebt den Tag kurz hervor und öffnet dessen Preisverlauf.
- **Doppelklick auf das Logo** — Live-Konsole mit den Hintergrund-Logs ein/aus
  (verschiebbares Panel, aktualisiert sich alle 2 Sekunden, zeigt die letzten 500
  Zeilen). Das komplette Log samt Filter steht unter **🔔 Meldungen & Fehler →
  📜 Konsole**: bis zu 2000 Zeilen seit dem Add-on-Start, durchsuchbar nach Text und
  Log-Stufe — Diagnose ohne Umweg über das HA-Log.
- **🔔 Meldungen & Fehler → MCP** — jeder Werkzeugaufruf eines KI-Clients über den
  MCP-Server mit Zeit, Werkzeug und Argumenten (lange Texte gekürzt); Werkzeuge mit
  Schreibrecht sind als „ändert“ markiert, Fehlschläge rot mit Grund. Dauerhaft, die
  letzten 500 Aufrufe.
- **Ausrufezeichen neben dem Logo** — **Störungen**: erscheint nur, wenn etwas
  wiederholt ins Leere läuft und dabei täglich TUI-Aufrufe kostet — eine
  Preisbarometer-Messreihe ohne Treffer (Ziel nicht mehr im Programm), ein Angebot,
  das mehrfach keinen Preis mehr liefert, oder ein fehlschlagendes Suchabo. Gelb bei
  einer einzelnen Warnung, rot ab drei Fehlversuchen in Folge. Ein Klick öffnet die
  Liste mit Beschreibung, Serie, Gesamtzahl und Zeitpunkten; je Eintrag lässt sich
  **genau diese Abfrage pausieren** (Messreihe fällt aus dem Preisbarometer, Angebot
  wird pausiert, Suchabo abgeschaltet) — alles andere läuft weiter. Pausierte
  Einträge bleiben ausgegraut stehen, damit nicht in Vergessenheit gerät, dass da
  etwas stillgelegt wurde; „Ausblenden" entfernt nur den Eintrag — tritt der Leerlauf
  wieder auf, kommt er zurück. Liefert die Quelle von selbst wieder etwas,
  verschwindet die Störung ohne Zutun. Anders als **🔔 Meldungen → Fehler**
  (jede Warnung seit dem Start) stehen hier nur die wiederkehrenden, abschaltbaren
  Fälle.
- **Rechtsklick auf das Logo** — **Nächste Läufe**: wann Preis-Checks, Suchabos,
  Preiskalender, Preisbarometer, Aktionscodes, Selbsttest, Backup und die
  wöchentliche Zusammenfassung das nächste Mal anstehen (Frühestens-Zeiten — der
  Poller startet Fälliges erst beim nächsten Aufwachen). Läuft gerade etwas, färbt
  sich das Logo bernsteinfarben; der Tooltip nennt die laufende Aufgabe.

## API-Status / Selbsttest

TUIWatch liest die Preise über offene TUI-JSON-APIs (siehe [SCRAPING.md](SCRAPING.md)).
Beim **Start des Add-ons** und jederzeit **manuell** wird geprüft, ob diese Endpunkte
noch erreichbar sind und erwartungsgemäß antworten (Preis/Angebot, Hotelsuche,
Reiseziele, Abflughäfen, Preiskalender, Bewertung, Breadcrumb). Der Status steht im
**Footer** als Ampel: **grün** = alles ok, **gelb** = unkritische Hinweise, **rot** =
ein kritischer Endpunkt antwortet nicht. Ein Klick öffnet die Detailliste mit „Erneut
prüfen". So lässt sich schnell unterscheiden, ob ein fehlender Preis am Angebot liegt
oder TUI eine API geändert hat.

„Erneut prüfen" testet **immer alle** Endpunkte neu und wartet auf das Ergebnis —
läuft gerade der tägliche Selbsttest im Hintergrund, wird dessen Ergebnis abgewartet,
statt einen alten Stand anzuzeigen. Für die Buchbarkeits- und Zahlungs-Prüfung braucht
der Test ein echtes Angebot; ist das Referenz-Hotel im ersten Zeitraum ausgebucht,
probiert er weitere Anreise-Fenster und notfalls ein Hotel aus der Suche. Auch beim
Buchbarkeits-Check zählt nicht ein einzelnes Angebot: Erst wenn mehrere Testangebote
in Folge nicht bestätigt werden, meldet der Selbsttest ein Problem — ein ausgebuchtes
Angebot ist kein API-Ausfall.

Sind ein **Mailserver** und/oder ein **Nextcloud-Adressbuch** eingerichtet, prüft der
Selbsttest sie mit: **Mailserver (SMTP)** verbindet sich, verhandelt STARTTLS bzw. SSL
und meldet sich an — **ohne eine Mail zu verschicken**; **Nextcloud-Adressbuch** fragt
per `PROPFIND` nur die Eigenschaften des Adressbuchs ab, lädt also nicht bei jedem Test
alle Kontakte. Beide gelten als **unkritisch**: sie färben die Ampel gelb, ziehen aber
weder den Sensor `binary_sensor.tuiwatch_api_available` auf „off" noch lösen sie den
API-Alarm aus — die Preisverfolgung läuft ja weiter.

Ist der **Check24-Vergleich** eingeschaltet, kommen zwei ebenfalls unkritische Prüfungen
dazu: **Check24-Hotelsuche** sucht ein bekanntes Hotel und erwartet genau dieses als
Treffer, **Check24-Preise** fragt dafür eine Woche ab und erwartet ein Angebot mit
lesbarem Preis. Ist das Testhotel ausgebucht, wird eine zweite Woche probiert; bleibt
auch die leer, gilt das nicht als Fehler. Der Selbsttest dauert dadurch einige Sekunden
länger.

Läuft eine dieser Prüfungen in eine **Zeitüberschreitung**, obwohl der Server im
Browser normal erreichbar ist, steckt oft ein **AAAA-Eintrag (IPv6)** dahinter, der ins
Leere zeigt: Der Aufruf probiert zuerst IPv6 und wartet den vollen Timeout ab, statt
IPv4 zu nehmen. Dafür gibt es in den Einstellungen unter **Sonstiges** den Schalter
**„Nur IPv4 verwenden"** (Standard aus); er gilt für alle ausgehenden Verbindungen und
wirkt sofort nach dem Speichern.

Daneben steht **„📡 TUI-Aufrufe heute"**: ein einfacher Zähler, wie oft TUIWatch seit
Mitternacht bei TUI angefragt hat (Angebote, Preiskalender, Suche, Reiseziele, …).
Setzt sich automatisch um 0 Uhr zurück.

## Preisprognose (🔮)

Im **Verlauf-Fenster** aktiver Angebote setzt eine gestrichelte Kurve den
Preisverlauf **7/14/30 Tage in die Zukunft** fort — heuristisch, ohne KI-Kosten.
Grundlage: die **Kalender-Historie** desselben Angebots (wie haben sich die Preise
vieler Reisetermine mit schrumpfender Vorlaufzeit entwickelt?) plus der regionale
**Markttrend** der letzten 14 Tage als Drift. Unter dem Diagramm steht die Prognose
als Zahl samt Datenbasis — ausdrücklich eine **Annahme aus Erfahrungswerten, keine
Garantie**. Reichen die Daten nicht (keine Kalenderhistorie, kein Markttrend),
erscheint keine Prognose. Tipp: den Preiskalender eines Angebots einmal öffnen bzw.
`calendar_daily_refresh` anlassen — je mehr Kalenderhistorie, desto besser die Kurve.

## Tracking-Statistik

**Statistik** unter **Mehr → Reise-Wissen** öffnet Kennzahlen über alle Angebote und den
ganzen Preisverlauf:

- Angebote, Messpunkte und Aufzeichnungsbeginn.
- **Aktuell unter dem Höchstpreis:** je aktivem Angebot der Abstand zum bisher höchsten
  Preis. Bewusst ohne Summe, denn addiert wäre das kein Geld, das jemand gespart hat.
- **Größte Preisstürze und Anstiege** von einer Prüfung zur nächsten, in **Prozent**
  (in Euro stünden immer die teuersten Reisen oben). Sprünge über 40 % sind
  ausgeblendet und zählen auch nicht als Höchstpreis: Das sind fast immer Datenfehler,
  etwa ein kurz nicht verfügbares Zimmer.
- Gebuchte Angebote vs. heutiger Preis.
- **Wann war es am günstigsten?** Der typische Tiefpunkt in Tagen vor Abreise aus der
  Buchungszeitpunkt-Analyse des Markttrends (Median, mittlere Hälfte, Aufschlag danach).
  Sie lässt Messreihen weg, deren Tiefpunkt am ersten Messtag liegt oder die zu früh
  enden, und braucht mindestens 5 davon.

## Öffentliche Angebots-Links (🔗 Teilen)

Wie die Angebotsseite eines Reisebüros: ein Link, den Familie oder Freunde **ohne
Login** öffnen können. Die Seite ist reine Ansicht — keine Suche, keine Preisabfrage,
keine KI-Aufrufe, kein Zugriff auf den Rest der App.

**So geht's:** Angebote in der Liste markieren → **🔗 Teilen** in der Auswahlleiste →
Titel, Notiz und Extras wählen (Klimatabelle, Reiseführer, Preisverlauf, ein
gespeichertes Reiseberater-Ergebnis) → Link erzeugen. Alle Links verwaltest du über
**🔗 Geteilte Links** im Footer: Aufrufe, Gültigkeit verlängern, bearbeiten, widerrufen.

**💬 Kommentare:** Unter den Angeboten steht auf der geteilten Seite ein Kommentarfeld
(Name optional, **max. 500 Zeichen**) — die Empfänger können also direkt antworten,
ohne Login und ohne App. In **🔗 Geteilte Links** gibt es je Link den Knopf
**„💬 Kommentare"**; er **leuchtet grün**, solange etwas Neues ungelesen ist, und hört
damit auf, sobald du ihn geöffnet hast. Dort lassen sich Kommentare auch **bearbeiten**
(Tippfehler, Kürzen) und **löschen** — beides schlägt sofort auf die öffentliche Seite
durch. Widerrufen oder Ablaufen des Links löscht die zugehörigen Kommentare mit.
**Pro Link abschaltbar:** Der Haken „Kommentare" im Teilen-Dialog (und der Schalter
oben im Kommentar-Fenster) bestimmt, ob **neue** Kommentare möglich sind — Standard an.
Aus heißt: das Formular verschwindet, bereits geschriebene Kommentare bleiben stehen.

Jeder neue Kommentar löst eine **Benachrichtigung über Home Assistant und Telegram**
aus (Name, Text, Absender-IP) — abschaltbar über die Option „Benachrichtigung bei
neuen Kommentaren". Die **IP** steht zusätzlich an jedem Kommentar in der Verwaltung
(auf der öffentlichen Seite **nicht**).

> **Damit die echte IP ankommt**, muss der Reverse Proxy vor dem öffentlichen Port
> `X-Real-IP` setzen — bei nginx/Nginx Proxy Manager `proxy_set_header X-Real-IP
> $remote_addr;`, bei Cloudflare genügt der automatische `CF-Connecting-IP`.
> `X-Forwarded-For` allein reicht **nicht**: der Webserver (waitress) verwirft diesen
> Kopf ohne konfigurierten `trusted_proxy`. Ohne beides steht dort die interne
> Docker-Adresse (z. B. 172.30.32.1) und im Log eine entsprechende Warnung.

Weil die Seite öffentlich beschreibbar ist, gelten Grenzen: 500 Zeichen je Kommentar,
40 Zeichen für den Namen, 200 Kommentare je Link und 5 Kommentare je IP und
10 Minuten. Gespeichert wird reiner Text, HTML wird nicht ausgeführt.

**Nachträglich ändern:** „Bearbeiten" öffnet die Zusammenstellung erneut — Angebote
dazunehmen oder rauswerfen, Titel, Notiz, Extras und Gültigkeit ändern. **Der Link
bleibt derselbe**, es muss also nichts neu verteilt werden; Aufrufzähler und
Erstelldatum bleiben ebenfalls erhalten.

**Fehlt Klima oder Reiseführer** zum Reiseziel, fragt der Dialog vor dem Speichern,
ob er sie per KI erstellen soll (kostet KI-Aufrufe). Lehnst du ab, wird der Link
ohne diese Abschnitte gespeichert. Ein Reiseberater-Ergebnis lässt sich nicht
nachträglich erzeugen — das entsteht nur über den TripPilot-Fragebogen.

**Preis und Verfügbarkeit sind live:** Beide werden bei jedem Aufruf frisch aus der
Datenbank gelesen — der Link zeigt also immer den Stand der letzten Preisprüfung,
inklusive „verfügbar" bzw. „nicht mehr verfügbar" und dem Zeitpunkt der Prüfung.
Gelesen wird ausschließlich zu den geteilten Angeboten; die Seite stößt selbst keine
Abfrage bei TUI an.

**Alles andere ist Schnappschuss:** Auswahl der Angebote, Beschreibung, Bilder,
Klimatabelle, Reiseführer und Reiseberater-Text bleiben so, wie sie beim Erzeugen
waren. Klima und Reiseführer erscheinen nur, wenn sie zum Reiseziel bereits
gespeichert sind; erzeugt wird dabei nichts (keine Kosten).

**Verlinkt** ist je Angebot die TUI-Angebotsseite, die Hotelbeschreibung als PDF
und — sofern eine Bewertung vorliegt — die HolidayCheck-Suche (dieselbe
Google-Seitensuche wie in der Oberfläche). Bei TUI-Seite und PDF wird nur verlinkt,
was per https auf `*.tui.com` zeigt.

### Einrichtung

Die Funktion ist standardmäßig **aus**. Zum Aktivieren in den Add-on-Optionen:

| Option | Bedeutung |
|---|---|
| `enable_public_share` | schaltet die Funktion ein (bindet erst dann den Port) |
| `public_port` | Port der öffentlichen Seite, Standard `17796` |
| `public_base_url` | z. B. `https://reise.example.com` — nur für den fertigen Link |
| `public_share_days` | Vorgabe für die Gültigkeit, Standard 30 Tage |

Zusätzlich muss der Port unter **Konfiguration → Netzwerk** des Add-ons
veröffentlicht werden (er steht dort standardmäßig auf „deaktiviert").

### Reverse-Proxy

**Nur** den öffentlichen Port nach außen geben, niemals 17794 — dort liegen Login,
API und alle Angebote:

```nginx
server {
    server_name reise.example.com;
    # ... TLS ...
    location /s/ { proxy_pass http://homeassistant.local:17796; }
    location /a/ { proxy_pass http://homeassistant.local:17796; }   # CSS/JS der Seite
    location /   { return 404; }
}
```

Der öffentliche Server kennt selbst nur `/s/<token>`, `/a/<datei>` und `/robots.txt`;
alles andere beantwortet er mit 404. Er liefert `X-Robots-Tag: noindex`, eine strikte
Content-Security-Policy und bremst Token-Raten aus.

### Was auf der Seite steht — und was nicht

Übernommen werden Hotel, Ort, Sterne/Bewertung, Reisezeitraum, Flüge, Zimmer,
Verpflegung, Reisende, Storno-Hinweis, Bild, TUI-Link, Hotelbeschreibungs-PDF,
Preis und Verfügbarkeit. **Nicht** übernommen werden Buchungscodes, Wunsch- und
Buchungspreise, Tags und alles andere aus der Datenbank. Der Live-Abgleich beim Aufruf holt nur
Preis, Gesamtpreis, Verfügbarkeit und Prüfzeitpunkt — und das ausschließlich zu den
Angebots-IDs, die im Schnappschuss stehen.

## Daten

Alles wird unter `/data/tuiwatch.db` (SQLite) gespeichert und bleibt über
Neustarts erhalten — Größe der Datei steht im **Footer** (aktualisiert alle
5 Minuten). Enthält u. a. auch den dauerhaften **KI-Verlauf** (Tabelle
`ai_analyses`); der 24h-Cache für Wiederholungsaufrufe liegt dagegen nur im
Arbeitsspeicher und geht bei einem Neustart verloren.

**Automatisches Backup:** Ist `auto_backup` aktiv (Standard), legt TUIWatch einmal
pro Woche ein vollständiges Backup-ZIP (gesamte Datenbank, Reise-PDFs,
Einstellungen) unter `/addon_config/backups/` ab — im
Dateisystem von Home Assistant unter `addon_configs/<slug>_tuiwatch/backups/`.
Es werden die letzten `auto_backup_keep` (Standard 5) Dateien behalten. Anders als
`/data` bleibt dieser Ordner auch bei einer **Neuinstallation** des Add-ons bestehen;
Wiederherstellen wie gehabt über „⬆ Wiederherstellen" im Web-UI.

## Datenbank: Umfang, Verdichten, Speicher freigeben

Ein Klick auf **DB …** in der Fußzeile öffnet den Datenbank-Dialog: belegter Platz,
davon ungenutzt, und wie viele Preismessungen, Kalender-Beobachtungen,
Kalender-Monatswerte und Ereignisse gespeichert sind.

Vorweg die Einordnung: **eine Datenbank von 25 MB ist für SQLite völlig unkritisch**
(das Format geht bis 281 TB, mehrere Gigabyte laufen problemlos), und die Historie ist
der eigentliche Wert des Add-ons. Beide Wartungsschritte sind deshalb *aus* bzw. nur
auf Knopfdruck — sie sind für den Fall gedacht, dass über Jahre sehr viele Angebote
zusammenkommen.

### Verdichten (Verlauf ausdünnen)

Dünnt Verlaufszeilen aus, die älter sind als eine wählbare Zahl Monate (Minimum 3).
Leitlinie ist **ausdünnen, nicht wegwerfen** — behalten wird:

* aus dem Preisverlauf je Angebot und Kalendertag die **erste**, **letzte**,
  **günstigste** und **teuerste** Messung. „Niedrigster Preis", „höchster Preis",
  Preisdiagramm und Trend bleiben damit unverändert; nur der Tagesdurchschnitt kann
  sich minimal verschieben. Fehlgeschlagene Abrufe werden gar nicht angefasst — die
  Störungsliste liest genau sie.
* aus der Kalenderhistorie je Reisetag und Kalenderwoche die **letzte** Beobachtung,
  dazu immer die **älteste** (Baseline — ohne sie zählte ein Reisetag nicht mehr als
  bewegt) und die **jüngste** (sie speist Vorjahresvergleich und abgereiste Termine).

Der Dialog zeigt vor dem Löschen immer erst eine **Vorschau** mit der genauen Zahl
betroffener Zeilen und fragt anschließend nach. Rückgängig machen lässt sich das nur
über ein Backup.

Automatisch läuft das nur, wenn unter **Einstellungen → Backup** die Option
*„Alten Verlauf verdichten (Monate)"* auf einen Wert ≥ 3 gesetzt ist; Standard ist
**0 = aus**. Dann wird einmal täglich im Hintergrund verdichtet.

### Speicher freigeben (`VACUUM`)

SQLite gibt gelöschten Platz nie von selbst ans Dateisystem zurück: die Seiten bleiben
in der Datei und werden nur intern wiederverwendet. Erst `VACUUM` schreibt die Datei
neu und gibt den Rest frei — deshalb wird die Datei nach dem Löschen eines Angebots
(oder nach dem Verdichten) nicht kleiner, bis dieser Knopf gedrückt wird.

Die Zeile *„Davon ungenutzt"* im Dialog sagt vorher, wie viel dabei herauskommt.
Während des Vorgangs braucht die Datenbank kurz **doppelt so viel Platz**, und
Schreibzugriffe warten so lange — deshalb passiert das nur auf Knopfdruck, nie
automatisch.

## Technik / Wartung

Der Preis wird primär direkt aus den offenen TUI-JSON-APIs gelesen; nur bei Störungen
schaltet TUIWatch automatisch auf das Auslesen per Headless-Chromium (Playwright) um.
Wenn TUI die APIs bzw. das Seitenlayout ändert und Abrufe fehlschlagen, hilft die
Anleitung in [SCRAPING.md](SCRAPING.md), die Endpunkte/Selektoren neu zu bestimmen.

**Regressionstests:** Unter `tests/` liegen Offline-Tests (pytest), die gegen echte,
reduzierte TUI-API-Antworten prüfen, dass die Auswertung der Antworten korrekt bleibt —
so fällt ein TUI-Formatwechsel schnell auf. Ausführen: `pip install -r
tests/requirements.txt` und dann `pytest tests/` im Ordner `tuiwatch/`. Details:
[tests/README.md](tests/README.md).
