# Changelog

## [0.60.4.3] - 2026-12-29
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.60.4.2] - 2026-12-29
- Abhängigkeit aktualisiert: pin dependencies

## [0.60.4.1] - 2026-12-21
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.60.4] - 2026-12-20
- Sicherheit: Pakete des Basis-Images beim Bauen aktualisiert (Funde aus dem Trivy-Scan)

## [0.60.3] - 2026-12-17
- Fix: 66 startete beim Antippen einer Schwierigkeit sofort, bevor man die Regeln wählen konnte. Schwierigkeit und Regeln sind jetzt beide eine Auswahl, los geht es mit *Neues Match*. Läuft noch ein Match, fragt das Spiel vorher nach

## [0.60.2] - 2026-12-17
- Fix: Spiele im Mitgliederbereich zeigten bei durchgesetzter Inhaltsregel (`csp_mode: on`) nur „Dieser Inhalt ist blockiert“. Die Seite darf sich jetzt selbst einbetten, fremde Seiten weiterhin nicht

## [0.60.1] - 2026-12-14
- Fix: Sehr lange Zeichenketten ohne Leerzeichen konnten KI-Aufrufe ausbremsen, während E-Mail-Adressen durch Platzhalter ersetzt wurden

## [0.60.0] - 2026-12-14
- **Aufklappmenü für Reisen:** Neuer Schalter im Reiter *Reiseblog*, ab Werk aus. Am PC zeigt der Eintrag in der Navigationsleiste der Startseite beim Überfahren die Reisen und den Link zu allen
- Fix: Beim Blättern zwischen Reisetagen wurde beim Überfahren der ganze Link unterstrichen, auch „Nächster Tag“. Jetzt wird nur die kleine Zeile heller

## [0.59.2] - 2026-12-14
- Fix: Aufrufe über Tailscale (`100.64.0.0/10`) zählen jetzt zum Heimnetz. Sie stehen nicht mehr im Besucher-Log und werden von *Scanner abwehren* nie gesperrt

## [0.59.1] - 2026-12-14
- *Scanner abwehren* weist jetzt auch Aufrufe ohne Browserkennung (User-Agent) ab, denn jeder normale Browser schickt eine mit. Aufrufe aus dem Heimnetz bleiben erlaubt

## [0.59.0] - 2026-12-14
- **Bot-Abwehr:** Drei neue Schalter unter *Einstellungen → Bot-Abwehr*, alle ab Werk aus. Gedacht für Websites ohne Anubis oder CrowdSec davor
  - *Scanner abwehren*: Wer nach Sicherheitslücken sucht (`/.env`, `/wp-login.php` …), bekommt eine leere Seite und wird nach 5 verschiedenen Versuchen in 10 Minuten eine Stunde gesperrt
  - *KI-Bots abweisen*: GPTBot, ClaudeBot, PerplexityBot und andere
  - *Russische und chinesische Suchmaschinen abweisen*: Yandex, Mail.ru, Baidu, Sogou und andere. Google, Bing und DuckDuckGo kommen weiter durch

## [0.58.0] - 2026-12-14
- **Großansicht im Reiseblog:** Ein Klick auf ein Foto unter einem Reisetag zeigt es groß mit Bildunterschrift. Schließen mit Klick, ✕ oder Esc

## [0.57.6] - 2026-12-14
- Fix: Die Fotos unter einem Reisetag waren an den Rändern beschnitten, dadurch fehlte ein Teil des Wasserzeichens. Sie werden jetzt vollständig gezeigt, auch Hochkant-Bilder

## [0.57.5] - 2026-12-14
- Fix: In der Admin-Vorschau von Reisetagen und Bibliothekseinträgen fehlten die Bilder. Sie erscheinen jetzt so wie auf der Website, bei aktivem *Bilder schützen* mit Wasserzeichen

## [0.57.4] - 2026-12-14
- Fix: Der Live-Test der Google Search Console (`Google-InspectionTool`) und der Crawler `GoogleOther` zählten als echte Besucher. Sie gelten jetzt als Bot. Bereits gezählte Aufrufe bleiben unverändert

## [0.57.3] - 2026-12-14
- **Fortschritt beim Übernehmen von KI-Änderungen:** Unter *System → Zugang* zeigt ein Banner oben, dass gearbeitet wird, bei *Alle übernehmen* mit Zähler („Änderung 3 von 14 …“). Bei Bibliothekseinträgen dauert das länger, weil MyPage ihr PDF neu erzeugt

## [0.57.2] - 2026-12-14
- Fix: Inhalte ohne Übersetzung wurden Suchmaschinen trotzdem in zwei Sprachen gemeldet. Unter `?lang=en` stand dann derselbe deutsche Text ein zweites Mal. Sitemap, `hreflang` und `canonical` nennen die zweite Fassung jetzt nur noch, wenn es sie wirklich gibt. Für Besucher ändert sich nichts

## [0.57.1.1] - 2026-12-14
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.57.1] - 2026-12-13
- Fix: *Systemzustand → Echte Besucher-Adresse* schlug Alarm, wenn die Website direkt auf dem Server geöffnet wurde, etwa von einem Prüfskript über `localhost`. Solche Aufrufe laufen am Proxy vorbei und zählen nicht mehr. Nach einem Neustart wird neu geprüft, eine alte Meldung bleibt also nicht stehen
- „Task queue depth is 1“ steht nicht mehr im Protokoll. Gemeldet wird erst ein echter Stau ab 8 wartenden Anfragen

## [0.57.0] - 2026-12-13
- **Tote Links finden:** Unter *System → Links zu anderen Websites prüfen* ruft MyPage auf Knopfdruck alle Links zu fremden Websites auf und zeigt die defekten mit Grund und Fundstelle. Ein Klick öffnet den betroffenen Eintrag. Websites, die automatische Prüfungen ablehnen, zählen nicht als defekt

## [0.56.0] - 2026-12-13
- **Akzentfarbe bleibt lesbar:** MyPage dunkelt sie im hellen Modus ab und hellt sie im dunklen auf, wenn Links und Untertitel sonst schwer zu lesen wären. Auf Knöpfen in Akzentfarbe steht je nach Farbe weiße oder dunkle Schrift. Abschaltbar unter *Design → Akzentfarbe lesbar halten*
- „Zum Inhalt springen“: Wer mit der Tastatur oder einem Screenreader unterwegs ist, überspringt damit Kopfleiste und Menü
- Die Schrift für Überschriften gilt auch für den Seitennamen oben links
- Fix: Die Suchseite nutzte die gewählte Schriftart nicht

## [0.55.0] - 2026-12-13
- **Datenschutz:** Dein Name aus dem Profil und alle E-Mail-Adressen gehen nicht mehr an das KI-Modell. MyPage schickt Platzhalter und setzt die echten Angaben in der Antwort wieder ein. Das gilt für alle KI-Texte, auch Seiten-Assistent, Übersetzung und Reiseberichte. Namen anderer Personen erkennt MyPage nicht, darauf weist jetzt ein Hinweis im Assistenten hin

## [0.54.0] - 2026-12-13
- **Sechs neue Schriften** unter *Design*: Playfair Display (elegant), Bitter (Serife für lange Texte), Space Grotesk (modern), Quicksand (rund), Atkinson Hyperlegible (besonders gut lesbar) und Caveat (Handschrift). Das Add-on liefert sie selbst aus, es geht keine Anfrage an Google
- **Schrift für Überschriften:** Überschriften und Kartentitel können eine eigene Schrift bekommen. Standard ist „Wie der Text“, bestehende Seiten sehen also aus wie bisher
- Die Lizenztexte aller mitgelieferten Schriften liegen jetzt bei (`fonts/OFL.txt`)
- Fix: Die Vorschau-Kachel „Eigene Schrift“ erschien auch dann, wenn keine Schrift hochgeladen war

## [0.53.1] - 2026-12-13
- Beim Erzeugen von PDFs steht die Warnung „Using fontTools instead of HarfBuzz-Subset“ nicht mehr im Log, die fehlende Bibliothek ist jetzt im Image. Auch die Meldungen zu jedem Arbeitsschritt („Step 5 - Creating layout …“) entfallen

## [0.53.0] - 2026-12-13
- KI-Zugang (MCP): Das neue Werkzeug `replace_text` ändert eine einzelne Textstelle, ohne den ganzen Text neu zu senden. Korrekturen dauern damit Sekunden statt Minuten. Mit Bestätigung zeigt der Admin nur die betroffene Zeile als „Bisher“ und „Neu“. In LiteLLM muss das Werkzeug freigeschaltet werden

## [0.52.1] - 2026-12-13
- Das Aufklappmenü der Bibliothek zeigt hinter jedem Titel die Kategorie. Gleichnamige Einträge, etwa Steckbrief und Klimatabelle, lassen sich so unterscheiden

## [0.52.0] - 2026-12-13
- **Fotoalben haben einen eigenen Menüpunkt** unter *Inhalt*. Alben, Bildschutz, Wasserzeichen und Diashow-Tempo sind dorthin umgezogen. Unter *Inhalte* bleiben Position, Titel, Sichtbarkeit und Mitglieder-Schloss des Abschnitts. Auf der Website ändert sich nichts

## [0.51.1] - 2026-12-13
- Fix: Der KI-Zugang (MCP) lehnte beim Diashow-Tempo ganze Zahlen wie 6 ab

## [0.51.0] - 2026-12-13
- **Foto-Diashow: Tempo einstellbar.** Unter *Fotoalben* legt „Sekunden pro Bild“ fest, wie lange ein Bild stehen bleibt (2 bis 30 Sekunden, Standard wie bisher 4,5). Gilt für alle Alben

## [0.50.4] - 2026-12-13
- Fix: In der Foto-Diashow wurde beim Blättern manchmal ein Bild übersprungen, weil der automatische Wechsel dazwischenkam. Wer mit Pfeiltasten oder den Pfeilen blättert, hält die Diashow jetzt an; weiter geht es mit ▶ oder der Leertaste
- Die Nachbarbilder werden vorgeladen, der Wechsel geht dadurch schneller

## [0.50.3] - 2026-12-13
- Fix: Mehrere Fotos auf einmal in ein Album oder eine Beitrags-Galerie hochladen brachte die Reihenfolge durcheinander. Sie werden jetzt nach Dateinamen sortiert, bei Kamerafotos also nach Aufnahmezeit

## [0.50.2] - 2026-12-13
- „Nur für Mitglieder“ (Beiträge, Seiten, Alben, Bibliothek, Reisen) und das Schloss an den Abschnitten erscheinen nur noch, wenn es Mitglieder gibt oder die Selbst-Registrierung eingeschaltet ist. Bereits gesperrte Inhalte behalten den Schalter, damit sie sich wieder freigeben lassen

## [0.50.1] - 2026-12-13
- Fix: In der Statistik „Datenvolumen (30 Tage)“ rutschte das Wort „Bots“ am PC in eine zweite Zeile

## [0.50.0] - 2026-12-13
- **KI-Zugang (MCP): Herkunft einer Änderung.** Bei jeder wartenden Änderung steht jetzt, von welcher IP-Adresse sie kam und welches Programm sie eingereicht hat. Bei schon wartenden Änderungen fehlt die Angabe. Das KI-Modell bekommt sie nicht zu sehen
- **Mehrere Bilder auf einmal löschen:** Unter *System → Dateien* hat die Leiste für ausgewählte Bilder jetzt einen Knopf „Löschen“. Benutzte Bilder bleiben erhalten

## [0.49.2] - 2026-12-13
- Fix: Wer die Website direkt über ihre IP-Adresse öffnete, löste die Warnung „der Proxy reicht die echte Adresse nicht durch“ aus, obwohl der Aufruf gar nicht über den Proxy lief

## [0.49.1] - 2026-12-13
- Fix: Listen im Text „Über mich/uns“ standen über den linken Rand hinaus und hatten eine andere Farbe als der übrige Text

## [0.49.0] - 2026-12-13
- **Wartungsmodus mit geplantem Ende:** Unter *System → Betrieb → Wartungsmodus* lässt sich jetzt optional ein Datum mit Uhrzeit wählen. Zu diesem Zeitpunkt geht die Website von selbst online
- Hinweistext und geplantes Ende lassen sich auch bei laufendem Wartungsmodus speichern, ohne ihn aus- und wieder einzuschalten

## [0.48.1] - 2026-12-13
- Fix: Auf allen Unterseiten (Blog, Projekte, Bibliothek, Impressum, Datenschutz …) klebte der Inhalt ohne Abstand an Kopfzeile und Fußbereich

## [0.48.0] - 2026-12-13
- **Titel der Startseite für Suchmaschinen:** neues Feld (DE/EN) unter *Design → Suchmaschinen*. Er steht bei Google als Überschrift des Treffers, im Browser-Tab und beim Teilen des Links. Der Name in der Kopfzeile bleibt davon unberührt. Leer gelassen ändert sich nichts. Auch über den KI-Zugang (MCP) änderbar

## [0.47.3] - 2026-12-13
- Fix: Am Handy waren aufklappbare Angebote unterschiedlich breit, jetzt füllen alle die Breite
- Fix: In der Kopfzeile klebten Seitenname und Hell/Dunkel-Knopf am Handy ohne Abstand am Bildschirmrand
- Fix: Die Meldung „Echte Besucher-Adresse“ im Systemzustand blieb nach einem Neustart stehen, obwohl die Adressen längst wieder ankamen

## [0.47.2] - 2026-12-13
- Fix: Erzeugte Vorschau-Links (trotz Wartungsmodus) waren nach dem Neuladen nicht mehr zu sehen. Das Admin-Panel listet jetzt alle noch gültigen Links mit Ablaufzeit. Links aus älteren Versionen gelten weiter, erscheinen aber nicht in der Liste

## [0.47.1] - 2026-12-13
- Einstellungen im Admin-Panel sehen jetzt einheitlich aus: Wo bisher Ankreuzfelder standen, sind es nun dieselben Schalter wie überall. Kästchen gibt es nur noch bei Filtern und Auswahllisten

## [0.47.0] - 2026-12-12
- **Aufklappmenü in der Navigationsleiste** jetzt auch für Fotoalben, Bibliothek und Blog, je mit eigenem Schalter (ab Werk aus). Ein Album öffnet sich direkt als Diashow. Der Blog zeigt die neuesten 15 Beiträge, die Bibliothek bis zu 30 Einträge, jeweils mit Link zur Übersicht

## [0.46.0] - 2026-12-12
- **Aufklappmenü in der Navigationsleiste** für Projekte und Angebote: Beim Überfahren mit der Maus erscheint eine Liste, die direkt zum Projekt bzw. Angebot führt. Je ein Schalter im Reiter *Projekte* und im Abschnitt *Angebote*, ab Werk aus. Auf dem Handy bleibt alles wie bisher
- Das **Projekt-Layout** steht jetzt im Reiter *Projekte* statt im Reiter *Design* und wird sofort gespeichert

## [0.45.5] - 2026-12-12
- Fix: Die Suche erschien dunkel, obwohl die Seite hell eingestellt war
- Fix: Projekt-, Bibliotheks-, Reiseblog-, Formular- und eigene Seiten sowie Impressum, Datenschutz und Wartungsseite beachten jetzt auch die Einstellung „automatisch“ für Hell/Dunkel

## [0.45.4] - 2026-12-12
- Die Navigationsleiste der Startseite nutzt jetzt die ganze Fensterbreite und bricht erst um, wenn wirklich kein Platz mehr ist

## [0.45.3] - 2026-12-12
- Fix: Einträge am Ende einer langen Navigationsleiste waren nicht zu sehen. Auf der Startseite bricht die Leiste am PC jetzt in eine zweite Zeile um; auf dem Handy und auf Unterseiten zeigt ein weicher Rand, dass sie sich seitlich schieben lässt

## [0.45.2] - 2026-12-12
- Fix: GitHub-Sterne erscheinen jetzt auch bei Projekten, die von Hand oder über den KI-Zugang angelegt wurden. Der GitHub-Link muss dafür direkt auf ein Repo zeigen
- Fix: Das stündliche Sterne-Update konnte Änderungen überschreiben, die genau währenddessen gespeichert wurden
- Fix: Der KI-Zugang meldet ältere Projekte ohne gespeicherten Status jetzt als veröffentlicht, so wie sie auf der Seite stehen

## [0.45.1] - 2026-12-12
- **KI-Analyse**: berücksichtigt jetzt auch Werdegang (Jahr und Titel), Fähigkeiten und Projekttitel, sofern sie öffentlich sichtbar sind. Bisher empfahl sie Angaben, die dort längst standen
- **KI-Analyse**: private Seiten ohne Angebote bekommen keine Empfehlungen mehr für Zielgruppen, Kennzahlen oder Referenzen, und es gibt keine Mindestzahl an Empfehlungen mehr

## [0.45.0] - 2026-12-12
- **KI-Zugang**: Knopf „Alle übernehmen“ für wartende Änderungen. Löschen und das Zurücksetzen auf einen früheren Stand bestätigst du weiterhin einzeln

## [0.44.4] - 2026-12-12
- Fix: Wartende Änderungen vom KI-Zugang erscheinen jetzt von selbst im Admin-Panel. Bisher musste man die Seite dafür neu laden

## [0.44.3] - 2026-12-12
- **SEO-Check**: Kommentare in Codeblöcken (`# …`) gelten nicht mehr als Überschrift. Beiträge mit Befehlsbeispielen blieben dadurch grundlos gelb

## [0.44.2] - 2026-12-12
- **Seiten-Assistent**: Auch vor jedem Übernehmen aus dem Assistenten entsteht jetzt immer ein eigener früherer Stand. Bisher fehlte er, wenn in den 90 Sekunden davor schon etwas gespeichert wurde

## [0.44.1] - 2026-12-12
- **Früherer Stand vor jeder KI-Änderung**: Bisher teilten sich Änderungen innerhalb von 90 Sekunden einen Stand, und der Reiseblog hatte keinen. Jetzt sichert MyPage vor jeder einzelnen Änderung über den KI-Zugang, auch am Reiseblog. Die letzten 50 bleiben, getrennt von deinen eigenen Ständen, und sind in der Liste gekennzeichnet

## [0.44.0] - 2026-12-12
- **KI-Zugang (MCP) kann mehr**: Wartungsmodus mit Text ein- und ausschalten, Module wie Reiseblog, Kontaktformular und Kommentare schalten, Umfrage pflegen, Weiterleitungen einrichten, Reihenfolge von Projekten, Seiten, Alben, Formularen und Bibliothek ändern, einen früheren Stand zurückholen, ein Backup anlegen
- **Berichte für das KI-Programm**: Systemzustand, Suchmaschinen-Texte aller Seiten, ins Leere laufende Adressen, frühere Stände und Backups. Ohne IP-Adressen, Herkunft und Fehlertexte
- **Reiseblog**: Das Interview kann das Wetter aus Home Assistant holen, und der Rückblick auf die ganze Reise lässt sich mitschreiben
- Fix: „Wetter aus Home Assistant holen“ und die Auswahl der Wetter-Entität im Reiseblog gingen seit 0.12.0 nicht mehr

## [0.43.0] - 2026-12-12
- **Reiseblog über den KI-Zugang (MCP)**: „Schreiben wir den Reiseblog“ genügt, dann fragt das KI-Programm den Reisetag Schritt für Schritt ab wie der Dialog im Admin, schreibt daraus den Bericht nach den Vorgaben der Reise und speichert den Tag als Entwurf. Reisen und Tage lassen sich auch anlegen, ändern und löschen. Reisen mit Tagen löscht nur der Admin
- Dafür liest das KI-Modell jetzt auch Reisen, Reisenotizen und Berichte mit

## [0.42.1] - 2026-12-12
- Fix: Das Image zu 0.42.0 ließ sich nicht bauen, weil Alpine das Paket `libffi` aktualisiert hat. Inhaltlich gleich mit 0.42.0

## [0.42.0] - 2026-12-12
- **KI-Zugang (MCP)**: Programme wie OpenCode können direkt an der Website arbeiten — Beiträge, Seiten, Projekte, Bibliothek, Alben, Formulare, Startseite und Aussehen bearbeiten, Bilder und PDFs hochladen, SEO-Ampel und Besucherzahlen lesen. Einschalten unter System → Zugang → „KI-Zugang (MCP)“: Token erzeugen, es wird einmal angezeigt. Ohne Token ist der Zugang geschlossen
- **Änderungen bestätigen**: Was das KI-Programm anlegt, ändert oder löscht, wartet im Admin-Panel mit „Bisher ↔ Neu“ auf „Übernehmen“ oder „Verwerfen“. Eine Zahl am Menüpunkt System zeigt, wie viel wartet. Abschaltbar, dann gilt alles sofort
- **Mehrere Websites**: Jede Instanz hat eigene Adresse und eigenes Token, direkt im Client oder als eigener MCP-Server in LiteLLM. Die Werkzeuge nennen die Website, zu der sie gehören
- Neue Inhalte aus dem KI-Zugang sind zunächst Entwürfe, Änderungen stehen im Admin-Protokoll. Mitglieder, Nachrichten, Besucherdaten, Rechtstexte und Zugangsdaten sind nicht erreichbar

## [0.41.1.1] - 2026-12-08
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.41.1] - 2026-12-06
- KI-Analyse und Marktanalyse: Knöpfe und Auswahl in der Werkzeugleiste gleich hoch und auf einer Zeile, „Schließen“ steht rechts in derselben Leiste

## [0.41.0] - 2026-12-06
- **Marktanalyse** als neuer Menüpunkt (Gestaltung): Die KI sucht im Netz nach Anbietern mit ähnlichen Leistungen im frei wählbaren Umkreis (5 bis 100 km, Regler) und vergleicht sie mit deinen Angeboten — gefundene Anbieter mit Link, Leistungen und veröffentlichten Preisen, Vergleich je Angebot, Lücken, Alleinstellungsmerkmale, Empfehlungen und Quellen. Gespeichert wie die KI-Analysen (letzte 20, im Backup)
- Nur mit echter Websuche (Gemini direkt per Google-Suche, LiteLLM per `web_search_options`); kann das Modell nicht suchen, gibt es einen Hinweis statt erfundener Ergebnisse. An die KI gehen nur Ort/PLZ, Umkreis, Art der Seite und die Angebote
- Eigenes Modell im Reiter KI: „Modell für die Marktanalyse“
- KI-Analyse: Das Feld „Erzähl kurz von dir bzw. euch“ steht nur noch im Seiten-Assistenten, die Analyse nutzt den Text von dort. Ergebnisse von KI- und Marktanalyse lassen sich schließen

## [0.40.0] - 2026-12-06
- **KI-Analyse als eigener Menüpunkt** (Gestaltung, unter dem Seiten-Assistenten) statt im Assistenten: Freitext „Erzähl kurz von euch“, Analyse starten, frühere Analysen abrufen und löschen, Ergebnisse direkt auf der Seite statt im Fenster. „Beheben“ öffnet den Assistenten beim Schritt mit den Texten, dort steht der Vorschlag bei Bisher ↔ Neu. Im Assistenten bleibt ein Verweis

## [0.39.3] - 2026-12-06
- Fix: Angebote als Aufklappliste: Klappte man eine Karte auf, rutschte auch die Karte in der anderen Spalte nach unten. Die beiden Spalten sind jetzt unabhängig; auf schmalen Bildschirmen bleibt es eine Spalte in der richtigen Reihenfolge

## [0.39.2] - 2026-12-06
- Admin: Feldbeschriftungen stehen jetzt in voller Textfarbe und halbfett, die Erklärungen darunter bleiben grau und klein. Vorher sahen beide fast gleich aus und verliefen ineinander. Beschriftungen an Häkchen bleiben normal

## [0.39.1] - 2026-12-06
- Seiten-Assistent: Die **letzten Eingaben bleiben erhalten** (Zielgruppe, markierte Ziele, Stichworte, „Erzähl kurz von euch“, Tonfall, Ansprache, Stil). Beim nächsten Öffnen ist alles wieder da, auch auf einem anderen Gerät. KI-Vorschläge werden nicht gemerkt, sie passen nur zur damaligen Seite. Gespeichert in `setup_answers.json`, im Backup enthalten
- Standort: **„Auf Karte öffnen“** nutzt jetzt die eingetragenen Koordinaten, wenn vorhanden. Die Adresssuche von OpenStreetMap findet nicht jede Adresse; sie bleibt nur der Rückfall ohne Koordinaten

## [0.39.0] - 2026-12-06
- KI-Reiter, neuer Abschnitt **Grenzen** mit Reglern statt fester Werte im Code: **maximale Antwortlänge** (Vorgabe 8192 Tokens, ganz links = Vorgabe des Anbieters), **Denkaufwand** (aus, niedrig, mittel, hoch, Modell entscheidet; Vorgabe niedrig), **Textaufrufe pro Stunde** (Vorgabe 60) und **Bilder pro Stunde** (Vorgabe 20)
- Antwortlänge und Denkaufwand gelten jetzt auch für **Gemini direkt** (vorher nur über LiteLLM). Lehnt ein Modell die Denkstufe ab, wird ohne wiederholt
- Gemini direkt: am Token-Limit abgeschnittene Antworten melden das jetzt verständlich statt als JSON-Fehler

## [0.38.4] - 2026-12-06
- Fix: KI über LiteLLM mit Gemini-Modellen brach bei längeren Texten mit „length“ ab: Das Modell verbrauchte die Token-Grenze mit Nachdenken, die Antwort kam leer, bezahlt wurde trotzdem. Gemini-Modelle bekommen über LiteLLM jetzt ein begrenztes Denkbudget (`reasoning_effort: low`); lehnt ein Modell das ab, wird ohne wiederholt
- Fix: Statt der Meldung „Die KI hat kein Bild geliefert …“ erscheint bei abgeschnittenen Antworten jetzt ein passender Hinweis; der Zusatz heißt „Anbieter meldet“ statt „Google meldet“
- Fix: Klicks auf die Navigationsleiste in der Vorschau (Assistent und Design) öffneten ein neues Fenster; jetzt springt die Vorschau zum Abschnitt

## [0.38.3] - 2026-12-06
- Fix: Die Felder „Eigene Überschrift“ der Abschnitte werden vom Browser nicht mehr automatisch ausgefüllt. Beim Standort landete so die Adresse als Überschrift und damit in der Navigationsleiste

## [0.38.2] - 2026-12-06
- Seiten-Assistent: Der Beispieltext im Feld „Erzähl kurz von dir bzw. euch“ ist jetzt allgemein gehalten und passt zu Freiberuflern, Vereinen und Familien

## [0.38.1] - 2026-12-06
- Intern: Der Seiten-Assistent liegt jetzt im eigenen Modul `setup_wizard.py` (vorher in `app.py`). Funktion und Leistung unverändert

## [0.38.0] - 2026-12-06
- Seiten-Assistent: Die **KI-Analyse öffnet sich in einem eigenen Fenster**, statt die Schrittseite zu verlängern; „Frühere Analysen“ öffnen dasselbe Fenster
- Empfehlungen, die sich durch Neuschreiben eines Textes umsetzen lassen (Kopfbereich, „Über uns“, Angebote), haben einen Knopf **„Beheben – KI schlägt neuen Text vor“**. Die KI schreibt dann nur diesen Block neu, mit der Empfehlung als Vorgabe; der Vorschlag erscheint bei Bisher ↔ Neu und in der Vorschau
- Bei Bisher ↔ Neu lässt sich jeder Vorschlag **nachbessern**: Wunsch eintragen (z. B. „kürzer“) und „Neu vorschlagen“
- Fix: Die Analyse empfahl, „leere sichtbare Abschnitte“ auszublenden – die zeigt die öffentliche Seite aber ohnehin nicht. Die KI erfährt das jetzt

## [0.37.0] - 2026-12-06
- Seiten-Assistent: **KI-Analysen werden automatisch gespeichert** (die letzten 20). Unter „Frühere Analysen“ lassen sie sich jederzeit wieder aufrufen und einzeln löschen. Sie liegen in `setup_analyses.json` und sind im Backup enthalten

## [0.36.3] - 2026-12-06
- Seiten-Assistent: Beispielinhalte in der Vorschau auch für **Blog** (drei Beispielbeiträge) und **Bibliothek** (drei Einträge mit Platzhalterbild). Ist Blog oder Bibliothek in den Einstellungen abgeschaltet, gibt es dafür keine Beispiele. Nur Vorschau, nie gespeichert
- Fix: In der Admin-Vorschau (Assistent und Design-Reiter) fehlten eigene Bilder wie das **Logo**, wenn der Admin über HA-Ingress läuft oder die öffentliche Domain noch nicht erreichbar ist. Eigene Bilder werden jetzt verkleinert direkt in die Vorschau eingebettet
- Fix: Die Prüfliste meldete „Kein Standort“, obwohl einer eingetragen war (sie prüfte nur Adresse und Einsatzgebiet, nicht die Öffnungszeiten)

## [0.36.2] - 2026-12-06
- Seiten-Assistent: Beispielinhalte in der Vorschau auch für **Videos** (zwei Beispielvideos mit Abspielfläche), **Downloads** (zwei Beispieldokumente) und **Partnerlogos** (vier Platzhalterlogos). Nur Vorschau, nie gespeichert

## [0.36.1] - 2026-12-06
- Seiten-Assistent: Beispielinhalte in der Vorschau jetzt auch für **Fotos** (zwei Beispielalben mit farbigen Platzhalterbildern, ohne Datei-Upload) und **Projekte** (drei Beispielkarten). Wie die übrigen Beispiele nur in der Vorschau, nie gespeichert

## [0.36.0] - 2026-12-06
- Neu im Seiten-Assistenten: **Beispielinhalte für leere Abschnitte** in der Live-Vorschau (Über uns, Angebote, Skills, Kennzahlen, Häufige Fragen, Stimmen, Team, Termine, Meldungen, Zeitleiste, Standort). So sieht man, wie die Seite mit den gewählten Abschnitten aussieht, bevor dort echter Inhalt steht. Die Texte beginnen mit „Beispiel“, lassen sich über einen Haken über der Vorschau ausblenden und werden nie gespeichert

## [0.35.0] - 2026-12-06
- Neu im Seiten-Assistenten: Vorschlag für den **Kopfbereich**. Die KI schreibt eine kurze, prägnante Zeile unter dem Namen (statt einer Aufzählung aller Leistungen) und einen Kurztext mit dem wichtigsten Nutzen; beides wiederholt die Einleitung von „Über uns“ nicht. Erscheint wie die anderen Vorschläge als Bisher ↔ Neu zum Annehmen; bei einer neuen Seite ersetzt er die bisher aus den Stichworten gebaute Zeile

## [0.34.1] - 2026-12-06
- KI-Einstellungen: eigenes **Modell für den Seiten-Assistenten** (Texte, Angebotsgruppen, Analyse). Leer heißt wie bisher „wie das Textmodell“; so lässt sich z. B. ein günstiges Modell nur für den Assistenten wählen

## [0.34.0] - 2026-12-06
- Neu im Seiten-Assistenten: Freitextfeld **„Erzähl kurz von dir bzw. euch“** (Beruf, Erfahrung, was euch ausmacht). Die KI baut diese Angaben in „Über uns“ und die Angebote ein, beim Neuaufsetzen wie beim Verbessern
- Neu: **„Seite von der KI analysieren lassen“** (Verbessern-Modus). Die KI liest Kopfbereich, „Über uns“, Angebote und die sichtbaren Abschnitte samt deiner Angaben und gibt 4 bis 8 priorisierte Empfehlungen (wichtig, sinnvoll, optional): was von deinen Angaben auf der Seite fehlt, ob Zielgruppe und Angebot zum Umfang passen, austauschbare Formulierungen, Doppelungen, fehlende Abschnitte wie Kennzahlen, Einsatzgebiet oder Häufige Fragen. Die Analyse bezieht angenommene Vorschläge mit ein

## [0.33.0] - 2026-12-06
- Neu: Der Seiten-Assistent fasst im Verbessern-Modus **viele Angebote zu 4 bis 6 Gruppen** zusammen (Haken „Angebote zu Gruppen zusammenfassen“, ab sieben Angeboten vorausgewählt). Die KI ordnet jedes Angebot genau einer Gruppe zu und nennt die enthaltenen Leistungen in der Beschreibung; was sie keiner Gruppe zuordnet, bleibt als eigenes Angebot stehen. Ein Preis bleibt nur bei einer Gruppe mit genau einem Angebot. Wie alle Vorschläge erscheint das Ergebnis als Bisher ↔ Neu zum Annehmen

## [0.32.0] - 2026-12-06
- Neu: Der Seiten-Assistent **verbessert auch bestehende Seiten**. Hat die Seite schon Inhalte, blendet er nichts aus und zeigt eine **Prüfliste** (z. B. leerer Abschnitt Projekte mit Platzhalter, Kopfbereich und „Über uns“ doppeln sich, kein Knopf im Kopfbereich, kein Profilbild, zu viele Angebote, Angebote ohne Beschreibung, sehr langer Text, keine Kontaktmöglichkeit). Der leere Projekte-Abschnitt lässt sich dort mit einem Klick ausblenden
- Mit KI überarbeitet „Bestehende Texte verbessern“ „Über uns“ und die Angebote anhand von Stichworten (z. B. „20 Jahre Erfahrung“); Preise und Symbole bleiben. Je Block steht **Bisher ↔ Neu** zum Annehmen, die Live-Vorschau zeigt nur Angenommenes. Das Bild des Abschnitts „Über uns“ bleibt erhalten
- Der Seiten-Assistent steht jetzt auch links im Menü (Gruppe Gestaltung)
- Fix: Die Vorschau im Assistenten und im Design-Reiter blieb im **Wartungsmodus** leer (502). Die Admin-Vorschau zeigt jetzt die echte Seite; Besucher sehen weiter die Wartungsseite

## [0.31.0] - 2026-12-06
- Neu: **Seiten-Assistent** (Reiter Profil, öffnet sich bei leerer Seite automatisch). Fünf Schritte zum Anklicken: Für wen ist die Seite (Privatperson, Freiberufler, Portfolio, Verein, Familie/Gruppe, kleiner Betrieb), was soll sie können, ein paar Stichworte, Design-Vorlage, Übersicht. Daraus werden passende Abschnitte ein- und die übrigen ausgeblendet. Rechts zeigt eine **Live-Vorschau** bei jeder Änderung, wie die Startseite danach aussieht
- Mit eingerichteter KI schreibt der Assistent aus den Stichworten „Über uns“ (mit Stärken) und die Angebote; ohne KI werden die Stichworte direkt als Angebote und Fähigkeiten übernommen
- Der Assistent füllt nur leere Texte; vorhandene bleiben stehen. Vor dem Übernehmen wird wie bei jedem Speichern eine Revision angelegt
- Die Admin-Vorschau zeigt Web-Schriften jetzt richtig an (bisher blockierte der Browser sie im Vorschau-Rahmen)

## [0.30.7] - 2026-12-05
- Jeopardy: Im Finale lässt sich nur noch bis zum eigenen Punktestand setzen (bei 0 oder weniger: 0), wie es die Anzeige, die Regeln und die KI schon vorsahen. Bisher nahm der Server bis zu 1000 an
- 20ab: „Nächste Runde“ geht nur noch nach Rundenende, ein neues Spiel als Zug nur nach Spielende; vorher ließ sich mitten in der Runde neu geben
- Bild-Upload im Admin: Eine Datei, die sich nicht als Bild verarbeiten lässt, wird abgelehnt, statt unverändert (samt EXIF und GPS-Daten) abgelegt zu werden
- Der DM-Schlüssel wird beim allerersten Gebrauch nur einmal erzeugt; zwei gleichzeitige erste Nachrichten konnten zwei verschiedene Schlüssel anlegen und frühe Nachrichten unlesbar machen
- Mitglieder-Anmeldung: Läuft eine Sitzung genau während zweier paralleler Aufrufe ab, gibt es keinen Serverfehler mehr
- Home Assistant zeigt in den Add-on-Optionen keine veralteten Beschriftungen mehr für Einstellungen, die längst im Admin-Panel liegen

## [0.30.6] - 2026-12-05
- Sicherheit: Ein Bild, das der LiteLLM-Proxy nur als Link liefert, wird nur noch von öffentlichen Adressen geladen, ohne Weiterleitungen. Ein manipulierter Proxy konnte MyPage bisher Adressen im Heimnetz, auf localhost oder den HA-Supervisor abrufen lassen
- Sicherheit: Direkt mitgeschickte Bilder (`b64_json`) haben jetzt dieselbe Grenze von 25 MB wie geladene Bilder; vorher wurde jede Größe dekodiert
- Sicherheit: Bei einem unerwarteten Gemini-Fehler steht im Log nur noch die Fehlerart, nicht mehr der Meldungstext, der die Anfrage-URL samt API-Key enthalten kann
- Das Admin-Protokoll (`audit.json`) wird atomar geschrieben; ein Absturz mitten im Schreiben hinterlässt keine leere oder halbe Datei mehr

## [0.30.5] - 2026-12-04
- Fix: Mitgliederkonten und ihre Änderungen gehen nicht mehr verloren. `users.json` wurde bei Login, Upload, Download, Kommentar, Registrierung, Profiländerung und im Admin geladen, geändert und gespeichert, ohne dass die Sperre den ganzen Ablauf umfasste; eine Registrierung in derselben Sekunde wie ein fremder Login konnte das neue Konto überschreiben (im Test blieben von 120 parallelen Journal-Einträgen 15 übrig)
- Tests für die gepufferten Zählungen (Seiten, Beiträge, 404), den einmaligen 2FA-Code, die Sperrlisten und parallele Benutzer-Schreibvorgänge

## [0.30.4] - 2026-12-04
- Ins Leere laufende Aufrufe (404) werden gesammelt und einmal pro Minute in die Statistik geschrieben, statt bei jedem Aufruf die ganze `stats.json` neu zu schreiben. Eine Scanner-Welle mit 1000 Abrufen kostet damit einen Schreibvorgang statt tausend. Die Liste „Nicht gefunden“ im Admin und das Leeren übernehmen den Puffer vorher

## [0.30.3] - 2026-12-04
- Sicherheit: Ein 2FA-Code gilt nur noch einmal. Bisher ließ sich derselbe Code im Prüffenster (gut 90 Sekunden) erneut verwenden. Folge: Nach dem Einrichten oder einer Anmeldung braucht die nächste Abfrage einen neuen Code
- Unbestätigte Newsletter-Anmeldungen mit abgelaufenem Link werden bei der nächsten Anmeldung entfernt, statt die Liste dauerhaft zu füllen
- Sperrlisten für Login, Kontakt, Formulare, Newsletter, Registrierung und Passwort-Reset behalten keine leeren oder abgelaufenen Einträge mehr; vorher wuchsen sie mit jeder neuen Adresse
- Aufrufe von Blog-Beiträgen werden wie die Seitenaufrufe gesammelt und einmal pro Minute geschrieben; die angezeigte Zahl ist trotzdem sofort aktuell

## [0.30.2] - 2026-12-04
- Seitenaufrufe werden gesammelt und einmal pro Minute in die Statistik geschrieben, statt bei jedem Aufruf die ganze `stats.json` samt Besucher-Log neu zu schreiben. Die Admin-Statistik übernimmt den Puffer vor dem Anzeigen, beim Beenden des Add-ons wird er gesichert. HA-Sensoren und der Besucherzähler auf der Startseite können bis zu einer Minute hinterherhinken
- Fix: Gleichzeitige Anmeldungen konnten die Sitzungsdatei beschädigen (alle Schreibvorgänge teilten sich eine Temp-Datei, das Sitzungs-Dict wurde während Änderungen durchlaufen). Jeder Schreibvorgang hat jetzt eine eigene Temp-Datei, Sitzungen werden unter einer Sperre gespeichert
- Intern: Laden und Speichern der Datendateien über zwei gemeinsame Helfer statt fünfzehn fast gleicher Funktionen; Test für die Ingress-Grenze (Docker-Gateway und andere Add-ons)

## [0.30.1] - 2026-12-04
- Sicherheit: Der Admin ohne Anmeldung (Ingress) gilt nur noch für Anfragen vom Supervisor selbst (`172.30.32.2`). Bisher reichte das ganze Netz `172.30.32.0/23` — darin liegen auch das Docker-Gateway (Reverse Proxy im Host-Netz, HA Core) und alle anderen Add-ons, die mit der Kopfzeile `X-Ingress-Path` ohne Passwort in den Admin kamen. Wer `ingress_trust_net` gesetzt hat, behält seine Einträge
- Fix: Gleichzeitige Änderungen gehen nicht mehr verloren. Kommentare, Reaktionen, Umfragestimmen, Nachrichten, Formulareinsendungen, Newsletter-Anmeldungen, Mitglieder-Nachrichten und Besucherzahlen wurden geladen, geändert und gespeichert, ohne dass die Sperre den ganzen Ablauf umfasste; wer zuletzt speicherte, überschrieb den anderen (im Test zählten 20 parallele Threads 51 statt 1000 Aufrufe)

## [0.30.0] - 2026-12-04
- Admin optisch beruhigt: Gruppen der Seitenleiste in normaler Schreibweise statt Großbuchstaben, aktiver Reiter als ruhige Fläche, Abstände auf ein 4-px-Raster
- Akzentblau nur noch im Verlauf „Letzte 30 Tage“; Ranglisten, Statistik-Zahlen und Aufklapp-Pfeile neutral. Daten und Zähler in Monospace mit gleich breiten Ziffern
- Löschknöpfe (✕) in den Zeilen sind grau und werden erst beim Zeigen rot
- Speichern-Knopf pulsiert nicht mehr, sondern zeigt ungespeicherte Änderungen mit einem festen Ring
- Emoji und ✔-Zeichen im Admin durch Strich-Symbole ersetzt (Markdown-Bearbeiten, Dateiauswahl, Reisen)

## [0.29.0] - 2026-12-04
- Neu: **„↶ Verwerfen“** in der Speichern-Leiste von Profil, Inhalte, Design und Rechtliches. Erscheint nur bei ungespeicherten Änderungen und stellt nach einer Rückfrage den gespeicherten Stand dieses Reiters wieder her; andere Reiter bleiben unberührt

## [0.28.0] - 2026-12-04
- Neu: **Schriftvorschau** im Design-Reiter. Unter der Schriftauswahl zeigt jede Schrift „Aa“ und ihren Namen in sich selbst, ein Klick wählt sie aus; ein Mustertext (Überschrift, Fließtext, Umlaute, Ziffern, €) zeigt die gewählte Schrift. Eine hochgeladene eigene Schrift erscheint mit
- Die Schriftdateien lädt der Browser erst, wenn der Design-Reiter offen ist

## [0.27.0] - 2026-12-04
- Neu: **Symbole aus Lucide** statt nur Emojis: 2.502 schlichte Strich-Symbole in einheitlicher Farbe (freie ISC-Lizenz) für Angebote, Zahlen & Fakten, Team und die Stärken in „Über uns“. Klick aufs Symbolfeld öffnet die Auswahl mit Suche (englisch und gängige deutsche Wörter); Emojis gehen weiterhin
- Neu: **Team-Symbol**: Personen ohne Foto zeigen ein Symbol im Kreis statt einer leeren Fläche
- Neu: *Design → Symbole in Akzentfarbe* (Standard an)
- Die KI-Hilfe bei Angeboten und „Über uns“ schlägt Lucide-Symbole statt Emojis vor
- Die Seite bettet nur benutzte Symbole ein (je ~300 Byte); die Sammlung (~540 KB) lädt nur der Admin beim Öffnen der Auswahl

## [0.26.0] - 2026-12-04
- Neu: **Darstellung der Angebote wählbar.** Neben den Kacheln gibt es eine *Kompakte Liste* (zwei Spalten, Trennlinien statt Kästen, etwa halb so hoch) und *Aufklappbar* (nur die Titel, die Beschreibung erscheint per Klick). Einstellung im Admin unter *Inhalt → Angebote*

## [0.25.0] - 2026-12-04
- Neu: **Einsatzgebiet** im Bereich *Standort* (DE/EN), für Dienstleister, die zum Kunden kommen. Steht auf der Seite unter den Öffnungszeiten und geht als `areaServed` an Suchmaschinen: am Betrieb bzw. an der Organisation und an jedem Angebot. Der Standort-Bereich erscheint auch, wenn nur das Einsatzgebiet ausgefüllt ist
- Hinweis beim Seitentyp nennt, welcher Typ für Dienstleister passt

## [0.24.1] - 2026-12-03
- Sicherheit: Das Inhaltsverzeichnis für die KI-Hilfe entfernt HTML-Kommentare ohne regulären Ausdruck, auch mehrzeilige (CodeQL py/bad-tag-filter, Alert #279)

## [0.24.0] - 2026-12-03
- Neu: **Hilfe in der Suche wählt die Doku-Abschnitte selbst aus.** Bisher entschied eine reine Wortsuche, welche Abschnitte die KI zu sehen bekommt. Bei anderen Worten als in der Doku („Elemente auf der Homepage verschieben“ statt „Reihenfolge der Bereiche“) war der richtige nicht dabei, und die Hilfe sagte „steht nicht drin“. Jetzt sieht die KI zuerst das Inhaltsverzeichnis (Überschrift + Textanfang) und wählt nach Bedeutung; die Wortsuche liefert weitere Abschnitte als Reserve. Scheitert die Auswahl, antwortet die Hilfe wie bisher
- Eine Frage zählt weiterhin einmal ins Stundenkontingent, kostet aber zwei kleine KI-Aufrufe

## [0.23.2] - 2026-12-03
- Sicherheit: Markdown-Vorschau im Admin baut die Baustein-Kästen (Call-to-Action, Karten) aus einer festen Tabelle statt aus dem eingegebenen Text, und die Snippet-Vorschau wandelt Entities ohne `innerHTML` zurück (CodeQL js/xss-through-dom, Alerts #277/#278)
- Test: Prüfung „Abschnitt mit Beispielwörtern ausgelassen“ an die gegliederte Doku angepasst, neuer Test für die Synonymsuche

## [0.23.1] - 2026-12-03
- Verbessert: **Hilfe in der Suche (Strg+K) versteht Alltagswörter.** Fragen wie „Elemente auf der Homepage verschieben“ fanden die Doku nicht, weil dort „Bereiche der Startseite“ und „Reihenfolge“ steht. Eine Synonymliste übersetzt jetzt z. B. Homepage/Webseite → Startseite, Element/Block/Abschnitt → Bereich, verschieben/anordnen → Reihenfolge, verstecken → ausblenden
- Doku: eigener Abschnitt „Bereiche der Startseite verschieben, sortieren und ausblenden“ im Tab Inhalt

## [0.23.0] - 2026-12-03
- Neu: **Inhaltsverzeichnis.** Häkchen „Inhaltsverzeichnis voranstellen“ bei eigenen Seiten, Bibliothek-Einträgen und im Freitext-Abschnitt: über dem Text steht dann ein Kasten mit Sprunglinks zu den Überschriften (ab zwei Überschriften)
- Neu: **Sprungmarken an Überschriften.** Jede Markdown-Überschrift hat eine Adresse, z. B. `/seite/rhodos#h-anreise` — zum Verlinken einzelner Abschnitte
- Neu: **Bausteine im Freitext.** Zwei Knöpfe fügen eine fertige Vorlage ein: Call-to-Action (hervorgehobener Kasten mit Knopf) und drei Karten nebeneinander. Texte überschreiben, fertig; die Live-Vorschau zeigt die Kästen mit an

## [0.22.0] - 2026-12-03
- Neu: **Strg+K findet Inhalte.** Die Suche im Admin zeigt unter den Einstellungen eine Gruppe „Inhalte“: Blog-Beiträge (auch Entwürfe und geplante), Seiten, Projekte, Bibliothek, Formulare, Reisen und Reisetage, Nachrichten. Jeder Treffer mit Textauszug, Stand und Datum; ein Klick öffnet den Eintrag direkt zum Bearbeiten, eine Nachricht wird im Reiter Nachrichten hervorgehoben. ß/ss und Umlaute werden gleich behandelt

## [0.21.4] - 2026-12-03
- Behoben: **OpenStreetMap-Karte blieb bei durchgesetzter CSP leer.** Mit „Sicherheits-Kopfzeilen: Durchsetzen“ blockierte der Browser die Karte nach dem Klick, weil `www.openstreetmap.org` in `frame-src` fehlte
- Geändert: **Modulnamen.** „Leistungen“ heißt jetzt **Angebote**, „Aktuelles“ **Meldungen**, im Admin heißt „Werdegang“ **Zeitleiste**. Das gilt auch für die Standard-Überschrift auf der Seite (außer beim Werdegang, der dort bleibt). Wer den alten Namen behalten will, trägt ihn im Modul als Überschrift ein. Die Strg+K-Suche findet die Module auch unter den alten Namen
- Sicherheit: Über HTTPS erlaubt die Content-Security-Policy Bilder nur noch von `https:`-Quellen; im Heimnetz über http bleibt `http:` erlaubt
- Sicherheit: Neue Kopfzeilen `Cross-Origin-Opener-Policy: same-origin` und, nur an HTML-Seiten, `Cross-Origin-Resource-Policy: same-origin`
- Sicherheit: Das Abstimmungs-Cookie `pollvid` trägt über HTTPS das `Secure`-Flag

## [0.21.3] - 2026-12-03
- Doku: **Hilfe findet mehr.** 40 typische Fragen gegen die Strg+K-Hilfe geprüft; vorher landete bei 14 der passende Abschnitt nicht vorn, jetzt bei 38 auf Platz 1 oder 2
  - Die Erklärung zu „Hilfe fragen“ und zum Hilfe-Modell war für die Hilfe selbst gesperrt (der Suchabschnitt zählt Beispielwörter auf). Gesperrt ist jetzt nur noch der Absatz mit den Beispielen
  - Unterüberschriften für Seitenleiste, Schrift und Schalter, Speichern-Leiste, Testmail, Weiterleitungen, Backup, statischen Export, Newsletter, Teilen und Kommentare, Favicon, Banner und die Design-Optionen
  - Alltagswörter ergänzt: Dunkelmodus, Kontaktformular einklappen, „E-Mails kommen nicht an“, Logo beim Profilbild, Email-Button/Header für englische Fragen

## [0.21.2] - 2026-12-03
- Doku: **E-Mail-Button im Hero** hat einen eigenen Abschnitt mit den Wörtern, nach denen man sucht (Mail-Button, Hero, Kopfbereich). Die Strg+K-Hilfe findet die Anleitung zum Abschalten jetzt als ersten Treffer

## [0.21.1] - 2026-12-03
- Geändert: **„Preise pflegen“ nur noch mit Gemini.** Ist nur LiteLLM eingerichtet, sind Knopf und Preisliste im Verbrauch ausgeblendet – der Proxy liefert die Kosten selbst. Der Hinweis über der Tabelle sagt das dann auch, statt auf die Google-Abrechnung zu verweisen

## [0.21.0] - 2026-12-03
- Neu: **E-Mail-Knopf im Kopfbereich abschaltbar.** Design → Bereiche → „E-Mail-Knopf im Kopfbereich“ (Standard an)
- Neu: **E-Mail-Adresse unter Kontakt.** Design → Bereiche → „E-Mail-Adresse unter Kontakt“ zeigt die Adresse aus dem Profil im Bereich Kontakt – unter dem Formular als „Oder direkt per E-Mail: …“. Funktioniert auch ohne Kontaktformular; dann erscheint der Bereich Kontakt nur mit der Adresse, samt Menüpunkt

## [0.20.0] - 2026-12-03
- Neu: **Eigenes Modell für Übersetzungen.** Im Reiter KI → Einstellungen steht neben „Übersetzung“ jetzt „Modell für Übersetzungen“ – Gemini oder LiteLLM, leer = wie das Textmodell. So kann ein kleines, günstiges Modell übersetzen, während Texte weiter mit dem großen entstehen. Die Auswahl ist nur aktiv, wenn die KI übersetzt

## [0.19.0] - 2026-12-03
- Neu: **Testmail senden.** In den Einstellungen unter Mailversand (SMTP) verschickt ein Knopf eine Probe-Mail – mit den Werten, die gerade im Formular stehen, auch ungespeichert. Empfänger frei wählbar, leer = Empfänger für Benachrichtigungen. Bei Fehlern erscheint der Grund in Klartext, etwa „Anmeldung abgelehnt“ oder „Port 465 → STARTTLS aus“

## [0.18.0] - 2026-12-03
- Geändert: **Schalter statt Ja/Nein-Auswahl.** Alle 26 Ja/Nein-Felder im Admin (Bereiche an und aus, Bildschutz, Karte anzeigen, Suchmaschinen …) sind jetzt Schalter; blau heißt an
- Geändert: **Einstellungsliste im Reiter Design.** Jede Option steht in einer eigenen Zeile – links Name und Erklärung, rechts das Feld – statt in zwei Spalten nebeneinander; auf schmalen Bildschirmen wie bisher untereinander

## [0.17.1] - 2026-12-03
- Geändert: Ein Modul, das du im Reiter Inhalte mit dem Auge ausblendest, verblasst kurz und klappt dann sofort zu den Namensknöpfen weg. Vorher blieb es stehen, bis man „ausgeblendete Module“ zweimal umschaltete

## [0.17.0] - 2026-12-03
- Geändert: **Strich-Icons statt Emojis** im ganzen Admin – an Knöpfen, Überschriften, Kennzeichen und in den Benutzer-, Backup- und Dateilisten (rund 50 einheitliche Icons, in Textfarbe). Die Emoji-Auswahl im Markdown-Editor und die Symbolfelder für Leistungen und Kategorien bleiben Emojis
- Geändert: **einheitliche Bedienelemente.** Aufklapp-Pfeile als Chevron in Akzentfarbe, Auge und Schloss an den Modulen als Strich-Icons, Sekundärknöpfe auf der Fläche mit Rahmen, Sprung-Chips eckig statt Pillen, Panels etwas ruhiger, Checkboxen in Akzentfarbe
- Geändert: **Formularraster in den Einstellungen** – links Titel und Erklärung je Bereich, rechts die Felder; auf schmalen Bildschirmen untereinander
- Behoben: Felder ohne Typangabe und Passwortfelder (u. a. SMTP-Server, Tokens in den Einstellungen) erschienen als weiße Browser-Standardfelder statt im Admin-Stil

## [0.16.0] - 2026-12-03
- Neu: **Seitenleiste statt Reiterleiste.** Die 17 Bereiche stehen links in vier Gruppen (Inhalt, Gestaltung, Besucher, System), jeder mit einem schlichten Strich-Icon; scrollen in der Reiterleiste entfällt. Suche oben, Sprache, Hell/Dunkel und Abmelden unten in der Leiste. Einstellungen steht jetzt in der Gruppe System statt als Zahnrad rechts oben
- Neu: **Seitenleiste einklappbar** auf eine Icon-Spalte (Namen als Tooltip), der Browser merkt sich die Wahl. Unter 860 px Breite wird sie zum Menü hinter einem Menüknopf
- Geändert: **ruhigere Schrift und Farben.** Der Admin bringt Inter als variable Schrift mit (vorher fiel er auf die Systemschrift zurück, unter Linux das breite Noto Sans), Überschriften halbfett statt fett, übrige Hervorhebungen mittel. Hauptknöpfe sind blau statt grün; Grün bleibt für Erfolgsmeldungen. Etwas ruhigere Grau- und Flächentöne in Dunkel und Hell

## [0.15.3] - 2026-12-03
- Neu: **Ausgeblendete Module einklappen.** Im Reiter Inhalte verschwinden ausgeblendete Module auf Knopfdruck aus der Liste und stehen als kleine Namensknöpfe darüber; ein Klick holt ein einzelnes Modul zurück. Die Einstellung merkt sich der Browser, die Suche findet Felder darin weiterhin
- Neu: **Kontaktformular erst aufklappen.** Im Design-Tab lässt sich wählen, ob das Formular immer offen ist oder nur ein Knopf „✉ Nachricht schreiben“ erscheint. Links auf #kontakt öffnen es direkt
- Neu: Der Hinweis am Kontaktformular-Schalter zeigt, wohin neue Nachrichten gemeldet werden (E-Mail, Telegram, Home Assistant), und warnt, wenn kein Weg eingerichtet ist. Der alte Text verwies noch auf die Add-on-Optionen

## [0.15.2] - 2026-12-03
- Geändert: **Speichern bleibt immer sichtbar.** In Profil, Inhalte, Design, Rechtliches und Einstellungen klebt eine schmale Leiste mit dem Speichern-Knopf am unteren Fensterrand, das Scrollen ans Seitenende entfällt
- Neu: **Hinweis auf ungespeicherte Änderungen.** Nach einer Änderung pulsiert der Knopf und daneben steht „● Ungespeicherte Änderungen“; nach dem Speichern oder Neuladen verschwindet beides. Bei reduzierter Bewegung leuchtet der Knopf, statt zu pulsieren

## [0.15.1] - 2026-12-03
- Behoben: Der Systemzustand zeigte „KI-Schlüssel: nicht eingerichtet“, wenn nur LiteLLM eingerichtet war — gezählt wurde allein der Gemini-Key. Die Zeile nennt jetzt den Zugang (Gemini, LiteLLM oder beide) und meldet einen nicht erreichbaren Proxy
- Geändert: „PDF-Erzeugung“ zeigt „bereit“ statt „nicht eingerichtet“, solange kein Bibliothek-Eintrag sie nutzt — es gibt dafür keinen Schalter, genutzt wird sie über „Aus dem Text erzeugen“ beim PDF eines Eintrags. Die Suche findet „PDF“ jetzt beim Reiter Bibliothek

## [0.15.0] - 2026-12-03
- Neu: **Hilfe in der Suche (Strg+K).** Eine Frage eintippen („Wie lege ich eine Weiterleitung an?“) und „✦ Hilfe fragen“ wählen: MyPage sucht die passenden Abschnitte der Dokumentation heraus, die KI antwortet kurz mit den Schritten, und Sprungknöpfe führen direkt zum Feld. Die Ziele wählt die KI nur aus den Treffern der Einstellungssuche aus, Menüpunkte erfinden kann sie nicht; steht etwas nicht in der Doku, sagt sie das. Ohne KI-Anbieter zeigt die Hilfe die passenden Doku-Abschnitte und mögliche Ziele. Englische Fragen funktionieren trotz deutscher Doku
- Neu: **eigenes Modell für die Hilfe** im Reiter KI → KI-Einstellungen (leer = Textmodell)
- Doku: Gliederung aufgeräumt (Einstellungstabelle mit eigener Überschrift, Design, Rechtliches und Statistik unter „Admin-Panel“ statt unter „Bilder“) und Lücken geschlossen: Favicon, Hintergrundbild des Kopfbereichs, Handlungsaufrufe, Einblend-Effekt, Easter Eggs, Mini Games, Vorschau-Link im Wartungsmodus, Absender für Zugangs-Mails. Die Doku liegt jetzt im Container (Grundlage der Hilfe)

## [0.14.2] - 2026-12-03
- Geändert: Die Pfeile zum Auf- und Zuklappen im Admin (Inhalte-Karten, Bereiche in Design/System, kleine Aufklapper wie die KI-Wege) stehen jetzt in der Akzentfarbe und etwas größer — grau wurden sie leicht übersehen

## [0.14.1] - 2026-12-03
- Behoben: Die KI-Leisten von „Über uns“ und „Leistungen“ blieben auch in zugeklappter Karte sichtbar, die Felder mit dem Ergebnis aber nicht — es sah aus, als käme nichts an. Die Leisten klappen jetzt mit zu, und nach einer KI-Generierung bei „Über uns“ öffnet sich die Karte, scrollt zur Einleitung und hebt die neuen Felder kurz hervor

## [0.14.0] - 2026-12-03
- Neu: **Inhaltsmodul „Über uns“** für eine ausführliche Vorstellung unter dem Kopfbereich: Einleitung, Text in Absätzen, optionales Bild links oder rechts, drei bis sechs Stärken als Kacheln (Symbol, Titel, ein Satz), Zielgruppen als Marken und ein Knopf (Kontakt, eigene Seite, Adresse, Mail oder Telefon). Linksbündig mit gut lesbarer Zeilenlänge statt zentrierter Textwand. Bei Typ „Person“ heißt es auf der Seite „Über mich“, die Überschrift ist frei wählbar. Auf bestehenden Seiten steht es direkt unter dem Kopf, bleibt aber leer und unsichtbar, bis etwas eingetragen ist
- Neu: **KI für „Über uns“**: aus Stichpunkten erstellen (Einleitung, Text, Stärken, Zielgruppen in DE und EN; Tonfall, Länge, Wir- oder Ich-Form), **aus „Über mich“ übernehmen** (verteilt den Profiltext auf die Felder und schlägt fürs Profil eine Kurzfassung in ein bis zwei Sätzen vor, die sich mit einem Klick übernehmen lässt) und Einleitung und Text überarbeiten (glätten, kürzen, ausbauen, nur Fehler korrigieren, eigener Auftrag). Jede KI-Änderung lässt sich rückgängig machen; erfunden werden keine Zahlen, Kunden oder Zielgruppen
- SEO: Die Zielgruppen aus „Über uns“ gehen als `audience` an die Leistungen in schema.org; fehlt eine Beschreibung der Seite, dient die Einleitung als `description`

## [0.13.7] - 2026-12-03
- Behoben: Im zentrierten „Über mich“-Text und im Freitext-Modul blieb oft ein einzelnes Wort allein in der letzten Zeile stehen. Die letzten Zeilen eines Absatzes werden jetzt gleichmäßiger umbrochen, eine zweizeilige Tagline in zwei etwa gleich lange Zeilen (`text-wrap`; Firefox umbricht noch wie bisher)

## [0.13.6] - 2026-12-03
- Neu: **Suche über das Admin-Panel.** Lupe oben rechts, **Strg+K** (Mac: ⌘K) oder **/** öffnet ein Suchfeld: „Passwort“, „Favicon“, „SMTP“, „Wasserzeichen“ eintippen, Treffer mit Pfad (Reiter › Bereich) auswählen — MyPage wechselt in den Reiter, klappt den Bereich auf, scrollt hin, hebt die Stelle kurz hervor und setzt den Cursor ins Feld. Gefunden werden Reiter, Bereichsüberschriften, Feldbeschriftungen, Auswahlwerte und Hinweistexte, unabhängig von Groß-/Kleinschreibung und Umlauten („ubersetzung“ = „uebersetzung“ = „Übersetzung“), dazu Suchwörter in beiden Sprachen für Stellen, die man unter anderem Namen sucht (2FA, Domain, Backup, 404 …). Ausgeblendetes (KI ohne Anbieter, abgeschaltete Module) erscheint nicht. Der Index entsteht aus der Oberfläche selbst — neue Felder sind ohne Pflege auffindbar

## [0.13.5] - 2026-12-03
- Neu: **SEO-Check je Blog-Beitrag.** Eine Ampel unten im Beitragsdialog prüft beim Tippen Titel, SEO-Beschreibung, Titelbild, Textlänge, Zwischenüberschriften und Alternativtexte — je Sprache, Englisch nur wenn vorhanden. In der Beitragsliste zeigt ein farbiger Punkt den Stand jedes Beitrags. Grenzen wie bei der Snippet-Vorschau (Titel 20–60, Beschreibung 120–160 Zeichen)

## [0.13.4] - 2026-12-03
- SEO: **schema.org auf der Startseite erweitert.** Lokale Betriebe melden Google ihre Öffnungszeiten jetzt als `openingHoursSpecification` (vorher Freitext, den Google nicht lesen konnte) und die Adresse zerlegt in Straße, PLZ, Ort und Land. Dazu Leistungen (`makesOffer`, Preis nur wenn eindeutig), kommende Termine (`Event`) und FAQ, verbunden über `@graph`. Unklare Angaben bleiben weg statt geraten zu werden
- SEO: **Brotkrumen** (`BreadcrumbList`) auf Beitrag, eigener Seite, Projekt, Bibliothek-Eintrag, Reise und Reisetag — Google zeigt dann den Pfad statt der Adresse
- SEO: Blog-Beiträge merken sich das Datum der letzten inhaltlichen Änderung und melden es als `dateModified`

## [0.13.3] - 2026-12-03
- Sicherheit: Dateipfad der verkleinerten Bildfassungen (srcset, 0.13.1) wird über `safe_join` gebildet statt zusammengesetzt (CodeQL `py/path-injection`, Alerts #271–#275). Ausnutzbar war es nicht — der Name lief schon durch `secure_filename` —, aber so ist die Prüfung auch für die Code-Analyse sichtbar

## [0.13.2] - 2026-12-03
- Geändert: Headroom im LiteLLM-Proxy wird nicht mehr fest umgangen. Neuer Schalter **„LiteLLM: Headroom-Kompression umgehen“** in den Einstellungen unter KI (wie in TUIWatch), **Standard aus** — MyPage schickt jede Anfrage ohne Verlauf, Headroom kürzt dort nichts. `x-caveman-style: off` geht weiterhin immer mit

## [0.13.1] - 2026-12-03
- Schneller: **Responsive Bilder.** Eigene Bilder auf der öffentlichen Seite kommen mit `srcset` — Handys laden eine 480 oder 960 px breite Fassung statt 1600 px (Titelbilder, Galerien, Karten, Profilbild, Bilder im Markdown, Bibliothek, Reiseblog). Die Fassungen entstehen beim ersten Abruf und liegen im Bild-Zwischenspeicher; Ersetzen, Löschen und Aufräumen nehmen sie mit, ins Backup kommen sie nicht. Auch bestehende Bilder profitieren ohne Neu-Hochladen. Transparenz bleibt erhalten, KI-Bilder bleiben gekennzeichnet

## [0.13.0] - 2026-12-03
- Neu: KI für den Bereich **Leistungen**. ✦ an einer Leistung macht aus Titel und Stichpunkten einen geglätteten Titel, eine professionelle Beschreibung auf Deutsch und Englisch und ein passendes Symbol; ↶ nimmt es zurück. **„✦ Leistungen aus Stichpunkten erstellen“** legt aus einer Zeile pro Leistung (höchstens 20) alle Karten auf einmal an, angehängt oder als Ersatz. Tonfall (Standard sachlich) und Länge wählbar
- Preise erfindet die KI nicht: übernommen wird nur ein Preis, dessen Zahlen in den Stichpunkten stehen; eingetragene Preise und Symbole bleiben. Anrede und Dauervorgaben aus dem Reiter KI gelten, Gemini und LiteLLM gehen beide

## [0.12.4] - 2026-12-03
- Neu: Form des Profilbilds **„Automatisch“** (Design → Marke & Aussehen → Form des Bildes). Annähernd quadratische Bilder werden abgerundet, breite Logos und hohe Bilder bleiben unbeschnitten — wer das Profilbild mal gegen ein Foto, mal gegen ein Logo tauscht, muss die Form nicht mehr mitwechseln. Eigene Uploads misst der Server (kein Springen beim Laden), bei fremden Adressen und SVG entscheidet der Browser

## [0.12.3] - 2026-12-03
- Neu: Knopf **„↻ Modelle neu laden“** im Reiter KI unter „Einstellungen“. Er fragt die Modelllisten sofort neu ab, statt die Zwischenspeicher abzuwarten (LiteLLM 10 Minuten, Google 1 Stunde). Ein gerade in LiteLLM freigegebenes Modell steht damit ohne Wartezeit zur Wahl. Eine noch nicht gespeicherte Auswahl bleibt stehen; ist der Proxy nicht erreichbar, bleibt die zuletzt bekannte Liste und eine Meldung sagt warum

## [0.12.2] - 2026-12-03
- Verständlicher: Im KI-Bereich der Einstellungen stand noch ein fest verdrahtetes Gemini-Bildmodell samt Seitenverhältnis — das sah aus wie die einzige Modellwahl, ohne Textmodell und ohne LiteLLM-Modelle. Die Zeile ist weg; stattdessen ein Hinweis mit Knopf **„Modelle wählen →“**, der in den Reiter KI springt. Dort unter „Einstellungen“ stehen Text- und Bildmodell (Gemini und LiteLLM) und das Seitenverhältnis. Ein früher gespeicherter Wert gilt weiter als Startwert

## [0.12.1] - 2026-12-02
- Neu: Bilder auch über LiteLLM (Bild-Studio, KI-Logo, Titelbilder der Bibliothek). Die Bildmodell-Auswahl zeigt die Bildmodelle des LiteLLM-Keys (`mode` `image_generation` oder `image_edit`) als „LiteLLM · …“; Chat-Modelle wie Haiku tauchen dort nicht auf. Neuerzeugung über `/v1/images/generations` (Gemini-Modelle mit `aspect_ratio`, andere mit `size`), Vorlagenbild über `/v1/images/edits`. Geht auch ganz ohne Gemini-Key
- Ein gespeichertes Bildmodell, das der Key nicht (mehr) als Bildmodell freigibt, wird automatisch durch ein vorhandenes ersetzt; ein trotzdem gewähltes Chat-Modell meldet „Modell nicht verfügbar“ statt eines allgemeinen Fehlers
- Bildkosten kommen bei LiteLLM vom Proxy und stehen im Verbrauch

## [0.12.0] - 2026-12-02
- Neu: LiteLLM als zweiter KI-Anbieter für alle Textfunktionen (KI-Texte, SEO-Beschreibung, Alternativtexte, Reiseberichte und Rückblick, KI-Übersetzung). In den Einstellungen unter „KI“ LiteLLM-URL und virtuellen Key eintragen — die für den Key freigegebenen Modelle erscheinen dann als „LiteLLM · …“ in der Textmodell-Auswahl im Reiter KI. Funktioniert auch ganz ohne Gemini-Key; die Bilderzeugung bleibt bei Gemini
- LiteLLM-Kosten kommen direkt vom Proxy (`x-litellm-response-cost`) und stehen im Verbrauch, ohne eigene Preistabelle
- Modelle ohne Structured Output bekommen das Antwortformat im Prompt; lehnt ein Anbieter `response_format` ab, wird einmal so wiederholt

## [0.11.75.1] - 2026-11-30
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.11.75] - 2026-11-28
- Behoben: Build schlug fehl bzw. wäre fehlgeschlagen, weil Alpine libffi auf 3.8.2-r0 angehoben hat und die fest eingetragene Fassung nicht mehr ausliefert

## [0.11.74.3] - 2026-11-23
- Abhängigkeiten aktualisiert (wöchentliches Sammel-Update)

## [0.11.74.2] - 2026-11-09
- Abhängigkeit aktualisiert: google-genai 2.34.0 → 3.0.0

## [0.11.74.1] - 2026-11-09
- Abhängigkeit aktualisiert: markdown 3.11.2 → 3.11.3

## [0.11.74] - 2026-11-09
- Gemini: API-Version fest auf v1beta gesetzt (Vorbereitung auf google-genai 3.0, das standardmäßig v1 nutzt; Preview- und Bildmodelle gibt es teils nur unter v1beta)

## [0.11.73] - 2026-11-03
- Sicherheit: pyasn1 0.6.4 → 0.6.5 (4 Dependabot-Warnungen, hoch)

## [0.11.72.1] - 2026-11-02
- Abhängigkeit aktualisiert: google-genai 2.33.0 → 2.34.0

## [0.11.72] - 2026-10-27
- Build: Basis-Image fest auf Alpine 3.24 (`python:3.14-alpine3.24`) und alle Alpine-Pakete auf feste Versionen gepinnt. Jeder Build installiert damit exakt dieselben Pakete; neue Versionen kommen künftig als Renovate-PR
- Build: Schrift-Paket `ttf-dejavu` unter seinem echten Namen `font-dejavu` installiert (dieselbe Schrift)

## [0.11.71.1] - 2026-10-26
- Abhängigkeit aktualisiert: google-genai 2.31.0 → 2.33.0

## [0.11.71] - 2026-10-24
- Build: Alle Python-Pakete sind jetzt samt ihren Unterpaketen fest gepinnt (`requirements.txt` per pip-compile aus `requirements.in`). Jeder Build installiert exakt dieselben Versionen, und Dependabot meldet auch Lücken in Unterpaketen

## [0.11.70] - 2026-10-23
- Abhängigkeit aktualisiert: markdown 3.11.1 → 3.11.2

## [0.11.69.5] - 2026-10-23
- Sicherheitsupdate: pillow 12.3.0 → 13.0.0 (behebt u. a. einen Heap-Überlauf im JPEG-Decoder und mehrere Out-of-Bounds-Lesezugriffe im TIFF-Decoder)

## [0.11.69.4] - 2026-10-19
- Abhängigkeiten aktualisiert: markdown 3.11 → 3.11.1, google-genai 2.29.0 → 2.31.0

## [0.11.69.3] - 2026-10-13
- Abhängigkeit aktualisiert: google-genai 2.28.0 → 2.29.0

## [0.11.69.2] - 2026-10-10
- Abhängigkeit aktualisiert: google-genai 2.27.0 → 2.28.0

## [0.11.69.1] - 2026-10-08
- **Tab KI: `gemini-nano-banana-2.1` erscheint wieder als Bildmodell.** Die live bei Google abgefragte Liste sortierte nur Modelle mit „image“ im Namen zu den Bildmodellen. Nano Banana 2.1 landete deshalb bei den Textmodellen, und die Auswahl meldete „nicht in Googles Liste“.

## [0.11.69] - 2026-10-08
- **Bilderzeugung auf Gemini Nano Banana 2.1 umgestellt.** Google schaltet `gemini-3.1-flash-image` am 29.10.2026 ab. Neuer Standard ist der offizielle Nachfolger `gemini-nano-banana-2.1` (Flash-Geschwindigkeit, ca. 0,034 $ pro Bild). Wer im Tab **KI** oder in den Add-on-Optionen noch das alte Modell gewählt hat, bekommt automatisch das neue, ohne etwas umzustellen.

## [0.11.68.1] - 2026-10-06
- Abhängigkeiten aktualisiert: markdown 3.10.3 → 3.11, google-genai 2.25.0 → 2.27.0, cryptography 50.0.1 → 50.0.2

## [0.11.68] - 2026-09-28

chore(deps): bump google-genai from 2.24.0 to 2.25.0 in /mypage


## [0.11.67] - 2026-09-26

- 🔒 **Besucherarchiv (CSV) ohne Formel-Einschleusung.** Referrer, User-Agent und Pfad kommen vom Besucher und landeten ungeprüft in `visits-JJJJ-MM.csv`. Ein Wert wie `=HYPERLINK(...)` wurde beim Öffnen in Excel/LibreOffice als Formel ausgeführt. Zellen, die mit `= + - @` (oder Tab/Zeilenumbruch) beginnen, bekommen jetzt ein `'` vorangestellt. Bestehende Dateien werden bei der nächsten GeoIP-Nachpflege mit entschärft; der Besucher-Explorer zeigt die Werte weiter ohne das Zeichen.
- 🔒 **Slot-Jackpot schreibt nicht mehr die ganze Seite neu.** Jeder Spin eines beliebigen Besuchers speicherte bisher die komplette `site.json` – ohne Limit. Zusätzlich konnte ein Spin, der zwischen Laden und Speichern einer Admin-Änderung lag, diese Änderung überschreiben. Der Jackpot liegt jetzt in einer eigenen kleinen `slot.json`, wird im Speicher gezählt und höchstens alle 30 Sekunden geschrieben (bei Gewinn und beim Beenden sofort). Der bisherige Stand wird beim ersten Spin übernommen.
- 🔒 **Markdown-Ausgabe wird bereinigt.** Seiten, Bibliothek, Reiseberichte, Rechtstexte und Newsletter gehen als HTML ungefiltert auf die Seite. Markdown lässt rohes HTML durch, und KI-Entwürfe hätten per Prompt-Injection `<script>` oder `onerror=` einschleusen können. Die Ausgabe läuft jetzt durch `nh3`: Gestaltung (Tabellen, Code, Bilder, `class`/`style`, eigene `<div>`s) bleibt, Skripte, Event-Attribute, `javascript:`-Links, iframes und Formulare fallen weg.
- 🔒 **Admin-Panel auf Port 17761 nicht mehr in fremde Seiten einbettbar.** Bei direktem Aufruf gehen jetzt `X-Frame-Options: SAMEORIGIN` und `frame-ancestors 'self'` mit. Über den HA-Ingress bleibt alles wie bisher, dort muss das Panel im iframe von Home Assistant laufen.

## [0.11.66] - 2026-09-24

- 🔒 **pip wird nach dem Build aus dem Image entfernt.** Trivy meldete msgpack 1.1.2 (GHSA-6v7p-g79w-8964) und setuptools 70.3.0 (CVE-2025-47273, CVE-2026-59890). Beide stecken nicht in den Abhängigkeiten des Add-ons, sondern als eingebettete Kopien in pip selbst (`pip/_vendor`) — auch die neueste pip-Version bringt noch genau diese Stände mit. Das Add-on installiert zur Laufzeit nichts nach, pip wird also nicht gebraucht.

## [0.11.65.1] - 2026-09-24

chore(deps): cryptography 50.0.0 → 50.0.1, pdfplumber 0.11.7 → 0.11.10, markdown 3.10.2 → 3.10.3, qrcode 7.4.2 → 8.2, google-genai 2.10.0 → 2.24.0 in /mypage

## [0.11.65] - 2026-09-12

chore(deps): Bump weasyprint from 69.0 to 70.0 in /mypage


## 0.11.63

- 🖼️ **Ein zu breites Bild verschob die ganze Seite.** Ein Bild ohne feste Maße — etwa eines, das über Profil → Über mich in den Text gesetzt wird — wurde in Originalbreite dargestellt: bei 3000 Pixeln wuchs die Seite auf 3160 Pixel, Kopfzeile und Inhalt standen versetzt zueinander und man musste seitwärts scrollen. Den Bildern in Beiträgen und Seiten war die Breite längst gedeckelt, im übrigen Layout fehlte die Bremse. Jetzt gilt in allen öffentlichen Vorlagen `img { max-width: 100% }`; Bilder mit festen Maßen (Profilbild, Karten, Teamfotos) bleiben unverändert.

## 0.11.62

- 🔐 **Abgelaufene Anmeldung führt jetzt zurück zur Anmeldeseite.** War die Sitzung nach 24 Stunden abgelaufen, antwortete das Verwaltungsprogramm auf jeden Aufruf mit `401` — sichtbar wurde davon aber nur „Laden fehlgeschlagen“ oder „Nicht gespeichert“, und man musste selbst darauf kommen, neu zu laden. Nur drei von rund dreissig Aufrufen leiteten weiter. Jetzt fängt eine Schicht um `fetch` jede solche Antwort ab, zeigt einen Hinweis und führt zur Anmeldung. Betrifft nur den direkten Port — über den HA-Ingress meldet Home Assistant an, dort gibt es keine ablaufende Sitzung.

## 0.11.61

- 🏷️ **Frühere Stände: Reihenfolge, Sichtbarkeit und Wasserzeichen standen als roher Schlüssel in der Liste.** Die Spalte „Geändert" übersetzt die Abschnitte von `site.json` über `sec_*`-Schlüssel — für acht davon (`section_order`, `hidden_sections`, `members_sections`, `album_protect`, `watermark_text`, `tips_rotation`, `tips_random`, `indexnow_key`) fehlte die Beschriftung, sie erschienen englisch-technisch. Jetzt in DE und EN benannt.

## 0.11.60

- 📌 **Frühere Stände und automatische Backups lassen sich jetzt festhalten.** Wer eine Website aufbaut, speichert im Minutentakt — die 20 Revisionen sind nach einem Tag durchrotiert, das ZIP vom Ausgangsstand nach einer Woche gelöscht. Ein Klick auf 📌 nimmt einen Stand aus der Rotation: er wird nie automatisch entfernt und zählt nicht gegen die eingestellte Aufbewahrung, sodass die letzten Tage vollständig erhalten bleiben. Der Marker steckt im Dateinamen (`site-…-keep.json`, `mypage-auto-…-keep.zip`), es gibt also keine Indexdatei, die vom Verzeichnis abweichen könnte. Höchstens 10 Revisionen und 3 Backups gleichzeitig, damit die Rotation nicht ins Leere läuft; Löschen geht erst nach dem Freigeben. Ist das Speicherlimit erreicht und liegen nur noch festgehaltene Sicherungen, meldet das die Systemdiagnose, statt still keine Backups mehr anzulegen.

## 0.11.59

- 🚫 **`/p/<projekt>/readme.md` fiel als „eigener Link" durch, obwohl es die Seite nie gab.** Scanner errieten echte Projekt-Slugs von der Startseite und hängten `readme.md`/`changelog.md`/`license` an, in der Hoffnung auf eine rohe Kopie — MyPage rendert das README aber in die Projektseite selbst, nie als eigene Datei daneben. Der mitgeschickte Referer (die eigene Startseite) ließ `record_notfound()` das für einen echten kaputten Verweis halten und „Weiterleitung anlegen" anbieten, für die es nie ein Ziel gab. Solche Pfade zählen jetzt als Sonde: standardmäßig ausgeblendet, kein Weiterleitungs-Knopf mehr.

## 0.11.58

- 🐛 **README wurde beim GitHub-Refresh (0.11.57) nicht mit aktualisiert.** Der Refresh für schon importierte Repos ließ den Long-Text bewusst unangetastet — auch mit angehaktem „README importieren". Jetzt zieht der Refresh das README ebenfalls nach, wenn die Checkbox gesetzt ist; ohne Haken bleibt der Long-Text wie zuvor unberührt.

## 0.11.57

- 🔄 **GitHub-Import: schon importierte Repos ließen sich nie auffrischen.** Änderte sich Beschreibung, Sprache oder Topics eines Repos auf GitHub, blieb das im Add-on für immer beim Stand des ersten Imports — die Checkbox war für bereits importierte Repos ausgegraut und gesperrt, das Backend übersprang sie zusätzlich stillschweigend. Jetzt lässt sich jedes Repo erneut anhaken: Desc, Sprache, Tags, Repo-URL, Sterne und Push-Datum werden nachgezogen. Manuell gepflegte Felder (Titel, Website-URL, Bilder, Video, Galerie, Long-Text) bleiben dabei unangetastet.

## 0.11.56

- 📧 **Versand-Mails bekommen jetzt eine ordentliche Message-ID und ein Datum.** `send_email()` setzte bisher nur `Subject`/`From`/`To` — ohne `Message-ID` und `Date` sind Mails (Willkommen, Passwort-Reset, Verifizierung, Kommentar-Antworten, …) für Spamfilter und Threading unvollständig. Neu: `Message-ID` (`email.utils.make_msgid`, mit SMTP-Host als Domain) und `Date` (`formatdate(localtime=True)`) werden bei jedem Versand gesetzt.

## 0.11.55

- 🐛 **Die Einstellung für die früheren Stände gab es gar nicht.** Der Hinweis im Reiter *System* verwies auf eine Add-on-Option, die weder in `config.yaml` stand noch in den Einstellungen — gelesen wurde `revision_keep` zwar, gesetzt werden konnte es nirgends. Es blieb also immer beim eingebauten Standard von 20 Ständen, und die Meldung „Frühere Stände sind deaktiviert" konnte nie erscheinen. Die Einstellung steht jetzt im Zahnrad unter **Frühere Stände (Rückgängig)**, 0 bis 100, `0` schaltet die Sicherung ab.
- 🎯 **Hinweistext richtiggestellt: ein zurückgeholter Stand betrifft mehr als Texte.** „Nur Seiteninhalte" klang nach Beiträgen; tatsächlich ist eine Revision eine vollständige Kopie von `site.json` und wird beim Zurückholen komplett darübergeschrieben — mitsamt Design und **Modulschaltern**. Wer einen Stand zurückholt, aus der Zeit als der Reiseblog noch an war, hat ihn danach wieder an. Was in eigenen Dateien liegt — Mitglieder, Nachrichten, Reiseblog-Inhalte, Statistik, Einstellungen — bleibt weiterhin unberührt.

## 0.11.54

- 🐛 **Die Design-Vorschau überlebt jetzt auch „Durchsetzen".** Sie rendert die öffentliche Startseite im Admin und schiebt ein `<base>` auf die echte Adresse hinein, damit Bilder und Schriften von dort kommen. Ein `srcdoc`-Rahmen erbt aber die Regel des Elterndokuments — `base-uri 'none'` und `font-src 'self'` hätten dem Rahmen genau das genommen, was man in einer Design-Vorschau beurteilen will. Die Admin-Regel erlaubt für Schriften, Verbindungen, Manifest und `<base>` deshalb zusätzlich die Herkunft der öffentlichen Seite: die eingetragene öffentliche Adresse, sonst den Nachbarport. Hergeleitet wie in `api_preview`, damit beide nicht auseinanderlaufen.
- 🔒 Die eingetragene öffentliche Adresse wird dabei gegen ein Muster aus Schema, Name und Port geprüft, bevor sie in die Kopfzeile geht — ein Zeilenumbruch aus einem Eingabefeld wäre sonst eine zweite, frei erfundene Kopfzeile.
- 🧹 Die öffentliche Regel nennt jetzt `manifest-src` ausdrücklich, statt es über `default-src` laufen zu lassen.

## 0.11.53

- 🐛 **Konsolen-Warnung der Permissions-Policy behoben.** Die Kopfzeile nannte `ambient-light-sensor`; Chrome kennt den Namen nicht (er steckt dort hinter einem Flag) und meldete bei jedem Seitenaufruf `Unrecognized feature`. Wirksam war die Kopfzeile trotzdem — unbekannte Einträge werden übersprungen, nicht die ganze Regel —, aber in einer Konsole voller Warnungen geht der echte Treffer unter. Der Eintrag ist raus, der Sensor bleibt über `accelerometer`/`gyroscope`/`magnetometer` ohnehin ohne Zugriff.

## 0.11.52

- 🔒 **Sicherheits-Kopfzeilen für den Browser.** Jede Antwort trägt jetzt eine Content-Security-Policy, eine Permissions-Policy sowie `X-Content-Type-Options: nosniff` und `Referrer-Policy: strict-origin-when-cross-origin`. Die Policy sagt dem Browser vorweg, was eine Seite darf: Skripte, Stile, Schriften und Verbindungen nur vom eigenen Server, eingebettete Videos nur von `youtube-nocookie.com` und `player.vimeo.com`, keine `<object>`, kein umgebogenes `<base>`, Formulare nur an die eigene App. Die öffentliche Seite darf zusätzlich nirgends eingebettet werden (`frame-ancestors 'none'`).
- 🔒 Die Permissions-Policy schaltet ab, was MyPage nicht braucht — Kamera, Mikrofon, Standort, Bezahl-API, USB und ein Dutzend Sensoren. Erlaubt bleiben nur Zwischenablage (Kopier-Knöpfe) sowie Vollbild und Autoplay für die beiden Video-Hosts.
- ⚙️ **Neue Einstellung `csp_mode`** (Einstellungen → Sicherheits-Kopfzeilen). Ab Werk steht sie auf **Nur melden**: Die Regel geht mit, blockiert aber nichts, sondern der Browser schreibt in seine Konsole (F12), was er blockiert hätte. Wer eine Weile ohne Meldung durchkommt, stellt auf **Durchsetzen**; **Aus** schickt gar keine Regel. Bewusst umschaltbar statt fest verdrahtet — eine Policy, die eine eigene Anpassung erschlägt, muss abschaltbar sein.
- 🎯 Der Admin bekommt bewusst **kein** `frame-ancestors` und kein `X-Frame-Options`: Über den Home-Assistant-Ingress läuft das Panel in einem iframe von Home Assistant, eine Sperre hätte das Panel weiß gelassen.
- 🧹 `'unsafe-inline'` steht vorerst in der Regel, weil Vorlagen und Spiele mit rund 660 `onclick`-Attributen arbeiten, die ein Nonce nicht abdeckt. Der Umbau auf Event-Delegation und eine Policy ohne `unsafe-inline` steht im Backlog; was jetzt schon greift, sind fremde Skript-Quellen und die übrigen Punkte oben.

## 0.11.51

- 🔒 **Offene Weiterleitung im Einstieg der Vorschau geschlossen** (CodeQL `py/url-redirection`). Nach dem Setzen des Cookies leitet MyPage auf dieselbe Adresse ohne den Token weiter — dafür wurde der angefragte Pfad unverändert übernommen. Ein Aufruf von `//fremde-seite.de/?vorschau=…` hätte darin eine protokollrelative Adresse ergeben und damit nach draußen geführt. Das Ziel läuft jetzt über `_safe_next()`, wie alle anderen Weiterleitungen im Add-on.

## 0.11.50

- ✨ **Vorschau-Link: die Seite im Aufbau ansehen, ohne den Wartungsmodus abzuschalten.** Unter System → Betrieb erzeugt ein Knopf eine signierte Adresse; beim ersten Aufruf wandert der Token in einen Cookie und aus der Adresse heraus. Ab da liefert MyPage die echte Seite aus — mit Navigation, Unterseiten und allem, was der Vorschaurahmen im Design-Reiter nicht kann. Alle anderen sehen weiterhin die Wartungsseite.
- 🎯 **Abgeschaltete Bereiche sind in der Vorschau sichtbar.** Blog, Bibliothek, Projekte, Reiseblog und Formulare lassen sich damit aufbauen und ansehen, während sie für Besucher aus sind — das Vorbereiten braucht kein kurzzeitiges Einschalten für alle mehr.
- 🔒 Gültigkeit wählbar (1 Stunde, 8 Stunden, 7 Tage), signiert mit dem vorhandenen `secret.key`. Antworten tragen `noindex, nofollow` und `private, no-store`, damit weder ein Suchindex noch ein vorgeschalteter Zwischenspeicher etwas davon behält. Eigene Aufrufe zählt der Besucherzähler nicht mit. *Alle Links zurückziehen* macht jede ausgegebene Adresse sofort ungültig, auch die eigene.
- 🎯 Ein Balken am unteren Rand erinnert an die laufende Vorschau und beendet sie auf Klick — ohne ihn vergisst man den Modus und wundert sich, warum Besucher etwas anderes berichten.
- 🧹 Die 33 verstreuten Wartungsmodus-Abfragen laufen jetzt über einen gemeinsamen Helfer. Bisher stand die Bedingung an jeder Route einzeln; eine vergessene wäre in der Vorschau ein 503 mitten im Rundgang gewesen.

## 0.11.49

- 🎯 **Ein abgeschalteter Bereich verschwindet jetzt auch aus dem Admin.** Steht Blog, Bibliothek oder Projekte unter Design → Module auf NEIN, ist der zugehörige Reiter weg — wie beim Reiseblog und den Formularen. Bisher blieb er stehen, damit sich Inhalte vorbereiten lassen; wer den Bereich gar nicht nutzt, hatte den Reiter aber dauerhaft im Weg. Zum Vorbereiten kurz auf JA stellen, füllen, wieder auf NEIN — die Inhalte bleiben dabei unangetastet.
- 🎯 Mit dem Reiter geht auch die Karte im Reiter *Inhalte*: Sie besteht nur aus einem Knopf zum Reiter und hätte ins Leere geführt.
- 🐛 **Der Newsletter hängt nicht mehr am Blog.** Seine Verwaltung sitzt im Blog-Reiter, hat aber einen eigenen Schalter — ein abgeschalteter Blog hätte die Abonnentenliste mitgenommen. Steht der Newsletter auf JA, bleibt der Reiter stehen und zeigt dann nur noch dessen Panel.
- 🧹 Zwei Folgeanzeigen aufgeräumt: Die SEO-Übersicht listet keine Beiträge und Bibliothek-Einträge mehr, deren Adressen ohnehin mit 404 antworten, und das KI-Textstudio bietet die Sorten *Blog*, *Projekt* und *Bibliothek* nur noch an, solange der jeweilige Bereich eingeschaltet ist.

## 0.11.48

- 🧹 **Ohne Home Assistant verschwindet alles Übrige, was HA betrifft.** Der Bereich *Home-Assistant-Sensoren* unter System und die Auswahl *HA-Benachrichtigung bei neuer Nachricht* unter Design werden gar nicht erst ausgeliefert, wenn kein Supervisor da ist. Bisher standen sie auch im reinen Docker-Betrieb da und versprachen etwas, das dort nicht passieren kann.
- 🧹 Vier Hinweistexte gab es nur in der HA-Fassung und zeigten unter Docker ins Leere: das Protokoll verwies auf „Einstellungen → Add-ons → MyPage → Protokoll", die Wochenzusammenfassung auf eine HA-Benachrichtigung, und der 2FA-Hinweis erklärte den Ingress-Weg, den es dort nicht gibt. Jede dieser Stellen hat jetzt eine eigene Docker-Fassung (Protokoll per `docker compose logs`, Zusammenfassung per E-Mail, 2FA als einziger Zugang).

## 0.11.47

- ✨ **Speicherlimit für den gesamten Datenordner.** Neu als Add-on-Option *Speicherlimit (MB)* bzw. als `MYPAGE_STORAGE_MAX_MB` in der compose.yaml — bewusst **nicht** im Admin-Panel: Ein Limit, das der Inhalts-Admin selbst hochdrehen kann, ist keins. 0 heißt unbegrenzt, bestehende Installationen ändern ihr Verhalten also nicht. Gezählt wird alles im Datenordner: Bilder, Bibliothek-PDFs, Logos, Mitglieder-Dateien, Anhänge, Spielstände und Sicherungen. Liegen die Mitglieder-Dateien auf einer SMB-Freigabe, zählen sie nicht mit.
- 🎯 **Geprüft wird an einer einzigen Stelle**, bevor Flask den Rumpf einliest — das trifft jeden Weg, auf dem Dateien hereinkommen, auch künftige. Abgewiesen werden nur Uploads; Bedienen, Löschen und Aufräumen laufen weiter, damit man sich wieder Luft verschaffen kann. Wird abgewiesen, zählt MyPage vorher noch einmal frisch nach, damit gerade Gelöschtes sofort zählt.
- ✨ **Neue Anzeige System → Speicherbelegung**: Balken, Gesamtwert und eine Aufschlüsselung nach Bereichen (Bilder, PDFs, Logos, Mitglieder-Dateien, Profilbilder, Anhänge, Sicherungen, Spielstände, Besucher-Archiv …) mit Anteil in Prozent. Ohne gesetztes Limit steht dort der freie Platz der Platte. Dazu eine Zeile im Systemzustand, die ab 80 % warnt.
- 🎯 Ist das Limit erreicht, legt MyPage **kein neues automatisches Backup** mehr an, sondern dünnt die vorhandenen aus — sie geben Platz frei, ohne dass Inhalte verloren gehen. Mitglieder sehen im Dateibereich das kleinere von persönlicher Quote und verbleibendem Gesamtplatz.

## 0.11.46

- ✨ **Blog, Bibliothek und Projekte lassen sich abschalten** (Design → Module), wie bisher schon Reiseblog und Formulare. Das Auge am Abschnitt nahm sie nur von der Startseite und aus der Navigation — `/blog`, `/bibliothek` und `/p/…` antworteten weiter, und die Einträge standen in Sitemap, RSS, Suche und statischem Export. Ein NEIN schließt jetzt alles davon; die Adressen antworten mit 404. Standard ist AN, bestehende Seiten ändern sich also nicht.
- 🎯 Die Admin-Reiter bleiben in allen drei Fällen stehen. Anders als beim Reiseblog will man Beiträge und Einträge vorbereiten, bevor der Bereich online geht — und der GitHub-Import der Projekte läuft weiter.

## 0.11.45

- 📚 **Standalone-Anleitung: mehrere Instanzen auf einem Server.** Neuer Abschnitt in `STANDALONE.md` / `STANDALONE.en.md` mit fertigen Dockge-Stacks (ein Stack je Instanz, eigener Ordner, eigene Host-Ports) und den Punkten, an denen es sonst hakt: getrennte Datenordner, öffentliche URL je Instanz, SMB-Unterverzeichnisse, Brute-Force-Zählung je Container. Der Abschnitt „Passwort vergessen" nennt jetzt den Stack-Ordner und den Log-Tab.

## 0.11.44

- ✨ **Admin-Zugang ohne Home Assistant: eigenes Passwort statt options.json.** Läuft MyPage als Docker-Container (ohne Supervisor), erzeugt es beim ersten Start ein zufälliges Admin-Passwort — 16 Zeichen mit Groß-, Kleinbuchstaben und Ziffern — und schreibt es ins Protokoll. Auf der Platte landet nur ein Hash in `admin_login.json` im Datenordner. Bisher stand das Passwort im Klartext in einer von Hand angelegten `options.json`; die wird für den Login nicht mehr gebraucht.
- ✨ **Passwort ändern im Admin-Panel** (System → Zugang): Benutzername und Passwort umstellen, mindestens 12 Zeichen mit Groß-, Kleinbuchstaben und Ziffer. Abgefragt wird das aktuelle Passwort und — bei aktiver 2FA — zusätzlich ein Code; fünf Fehlversuche sperren die Stelle für fünf Minuten. Nach dem Wechsel werden alle übrigen Admin-Sitzungen beendet, damit eine geklaute Sitzung ihn nicht überlebt. Unter Home Assistant bleibt der Reiter ein Hinweis auf die Add-on-Optionen — dort ändert sich nichts.
- ✨ **Weg für vergessene Passwörter.** `admin_login.json` löschen, Container neu starten: MyPage erzeugt ein neues Passwort und protokolliert es. Inhalte, Mitglieder und Einstellungen bleiben unberührt, und 2FA bleibt aktiv — Dateizugriff allein ist damit kein voller Zugang. Solange noch das erzeugte Startpasswort gilt, erinnert jeder Start daran.
- 🔒 Die Datei bleibt aus dem Backup-ZIP heraus: Ein Restore von letzter Woche hätte sonst still das alte Passwort zurückgeholt. Bestehende Standalone-Installationen werden beim ersten Start übernommen — das Passwort aus `options.json` wandert gehasht in die neue Datei, die Anmeldung bleibt unverändert.

## 0.11.43

- 🐛 **Warnung beim PDF-Bau.** `word-break: break-word` stand im Stylesheet der Bibliothek-PDFs, existiert aber nicht — gültige Werte sind nur `normal`, `break-all` und `keep-all`. WeasyPrint verwarf die Regel und schrieb "Ignored word-break: break-word at 30:57, invalid value." ins Log. Da `overflow-wrap: anywhere` daneben steht und die Arbeit ohnehin allein macht, ist die Zeile ersatzlos raus — am Ergebnis ändert sich nichts, das Log ist wieder sauber.
- 🧹 Der lange Erklärtext zu den Tabellenregeln stand als CSS-Kommentar in jedem erzeugten Dokument. Er gehört in den Quelltext und steht jetzt dort.

## 0.11.42

- 🐛 **PDF der Bibliothek: abgeschnittene Tabellen.** Breite Tabellen (ab etwa fünf Spalten) liefen über den rechten Seitenrand hinaus und wurden dort schlicht abgeschnitten — gemessen bis 752 pt auf einer 595 pt breiten A4-Seite. Ursache war die automatische Spaltenbemessung, die sich am Inhalt orientiert statt an der Seitenbreite. Tabellen bekommen jetzt feste Spaltenbreiten, umbrechen lange Wörter und Adressen und setzen ihre Schrift ab vier Spalten gestaffelt kleiner.
- 🐛 **PDF der Bibliothek: halbleere Seiten mittendrin.** Eine Tabelle durfte nicht über einen Seitenumbruch hinweg gesetzt werden. War sie länger als eine Seite, wanderte sie komplett auf die nächste — und die vorige blieb nach der Überschrift leer. Jetzt gilt das nur noch je Tabellenzeile; die Kopfzeile wird auf jeder Folgeseite wiederholt. Im Testdokument fielen dadurch fünf Seiten weg.
- ✨ **Sauberere Umbrüche im Fließtext.** Silbentrennung, Schutz gegen einzeln stehende Anfangs- und Schlusszeilen von Absätzen und Listenpunkten, umbrechende Links.

## 0.11.41

Der Kopfbereich der Startseite war seit jeher dasselbe Bild: rundes Foto links, Text rechts, darunter die Sozial-Knöpfe. Sechs Änderungen:

- 🎯 **Handlungsaufrufe.** Bis zu zwei Knöpfe im Kopfbereich (Profil-Reiter), der erste in der Akzentfarbe. Ziel darf eine Sprungmarke der Startseite sein („#kontakt“), eine eigene Adresse („/seite/anfahrt“), eine fremde Seite oder „mailto:“. Bisher führte von dort **jeder** Knopf von der Seite weg — es gab nichts, was den Besucher auf ihr weiterbrachte.
- 🖼️ **Drei Fassungen des Kopfbereichs** (Design → Kopfbereich): nebeneinander wie bisher, **zentriert** (Logo über dem Namen — die übliche Form, wenn ein Verein oder eine Firma dahintersteht) oder **Bannerbild** (Bild über die volle Breite, abgedunkelt, Text darüber).
- ⭕ **Die Form des Bildes ist wählbar.** Rund war fest verdrahtet: Ein Vereins- oder Firmenlogo im Querformat verlor links und rechts alles. Neu: rund, abgerundet oder **unbeschnitten** — letzteres behält das Seitenverhältnis.
- 🏢 **Strukturierte Daten sagen nicht mehr immer „Person".** Neu wählbar: Person, Organisation/Verein oder lokales Geschäft. Bei „lokales Geschäft" wandern Adresse, Öffnungszeiten und Koordinaten aus dem Abschnitt „Standort" mit in die Auszeichnung — die Grundlage dafür, dass eine Suchmaschine daraus einen Eintrag mit Karte macht.
- 🐛 **Doppelte Zeilenabstände in der Kurzvorstellung.** Der Text lief durch die Markdown-Aufbereitung, die aus einem Zeilenumbruch bereits einen Umbruch macht — und wurde zusätzlich mit `pre-line` gesetzt, was den verbliebenen Umbruch **noch einmal** anzeigte. Jede Zeile stand doppelt abgesetzt.
- ⚡ **Schnellerer Bildaufbau.** Das Profilbild ist auf der Startseite fast immer das Bild, an dem Google die Ladezeit misst. Es bekommt jetzt feste Maße (kein Springen des Layouts beim Laden) und Vorrang beim Abruf; außerdem nutzt es wie alle anderen Bilder den gepflegten Alternativtext. Und fehlt der Name, steht jetzt der Seitentitel in der Überschrift statt „MyPage".

## 0.11.40

- 🧹 **System-Reiter: einheitliche Kopfzeilen.** Drei der sechzehn Kästen trugen ein Symbol vor dem Namen (Systemzustand, Alternativtexte, Zwei-Faktor), die übrigen dreizehn nicht — beim Überfliegen sprang das ins Auge, ohne etwas zu bedeuten. Die drei Symbole sind entfernt, alle Kopfzeilen sehen jetzt gleich aus.

## 0.11.39

Ein Scanner aus einem Rechenzentrum probierte zwanzig Adressen durch — `/Blog`, `/BLOG`, `/SITE`, `/bak`, `/BACKUP`, `/old-site`, `/2021`, `/WWW` — und stand mit jeder Zeile in der 404-Liste, **trotz** gesetzter Haken „Bots ausblenden" und „Sonden ausblenden". Jede Zeile trug obendrein die Marke „eigener Link". Drei Ursachen, drei Änderungen:

- 🤖 **Die 404-Liste sah nur die Browserkennung.** Der Besucherzähler stuft eine Adresse aus einem Rechenzentrum längst als Bot ein, diese Liste nicht — sie glaubte dem „Safari · iOS", das der Scanner angab. Jetzt gilt hier dieselbe Regel.
- 🏢 **netcup fehlte in der Liste der Rechenzentren.** 118 Netze des Anbieters (AS197540) sind ergänzt, damit greift die Bot-Einstufung überhaupt erst. Betrifft auch den Besucherzähler: Zugriffe von dort zählen nicht mehr als Besuch.
- 🕵️ **Neue Sondenmuster: die vergessene Kopie.** Als Sonde gelten jetzt auch Adressen, unter denen Scanner eine alte Fassung der Seite vermuten — `bak`, `bac`, `bk`, `backup`, `old`, `old-site`, `alt`, `site`, `sito`, `sitio`, `www`, `web`, `new`, `temp`, `tmp`, `test`, `dev`, `staging`, `beta`, `demo`, `main`, `home`, `shop`, `store`, `cms`, `portal`, `dump`, `db`, `sql` — sowie **Jahreszahlen** wie `/2021`. Nur als ganzer Pfad aus einem Stück: `/seite/mein-backup` bleibt eine normale Adresse, und Namen, die MyPage selbst vergibt (`blog`, `projekte`, `uploads`), stehen bewusst nicht auf der Liste.
- 🔗 **„Eigener Link" nur noch, wenn es einer sein kann.** Zeigt die Verweis-Kopfzeile auf **genau die** Adresse, die gerade abgerufen wird, ist sie gefälscht — eine Seite, die es nicht gibt, kann keinen Link auf sich selbst tragen. Solche Zeilen gelten nicht mehr als eigener kaputter Verweis. Echte interne Verweise (Startseite → tote Adresse) sind davon nicht betroffen.

## 0.11.38

- 🖱️ **In der Vorschau ließ sich nichts anklicken.** Navigationsleiste, Blog, jeder Link — ein Klick tat nichts. Ursache: Der Rahmen lief seit 0.11.35 vollständig abgeschottet (`sandbox`), und weil die Vorschau jedem Link einen neuen Tab mitgibt, blockierte der Browser genau diese neuen Tabs wortlos. Der Rahmen erlaubt jetzt das Öffnen neuer Tabs — ein Klick führt zur echten Seite, die dort auch wieder mit Skripten läuft. Skripte **innerhalb** der Vorschau bleiben aus, daran ändert sich nichts.

## 0.11.37

- 🔢 **Neu: Zahlen & Fakten.** Kennzahlen nebeneinander — Mitglieder, Jahre, Projekte, Öffnungstage. Die Zahl darf Text sein („500+", „24/7", „~3 Mio."), Symbol und Bezeichnung sind optional.
- 🤝 **Neu: Partner.** Logos von Partnern, Sponsoren oder Kunden, wahlweise verlinkt. Alle Logos werden auf dieselbe Höhe gebracht, damit kein großes die kleinen daneben erschlägt; ohne Logo steht der Name da.
- 🎬 **Neu: Videos.** YouTube- und Vimeo-Videos mit Titel und Beschreibung. Das Video **lädt erst auf Klick** — vorher steht kein fremdes Skript auf der Seite. Adressen, die nicht erkannt werden, verwirft das Add-on beim Speichern, statt sie ungeprüft in einen Rahmen zu laden.
- 📄 **Neu: Downloads.** PDFs zum Herunterladen — Satzung, Preisliste, Speisekarte, Formular. Die Datei kommt immer als Download, nie im Browser geöffnet. Ausgeliefert wird ausschließlich, was im Abschnitt steht; ist der Abschnitt ausgeblendet oder auf Mitglieder beschränkt, gilt das auch für die Dateien. Der statische Export nimmt sie mit.
- 🧩 Alle vier verhalten sich wie die bestehenden Abschnitte: per Drag & Drop sortierbar, einzeln ausblendbar, auf Mitglieder beschränkbar, mit eigener Überschrift und eigenem Eintrag in der Navigationsleiste.

## 0.11.36

- ✏️ **Jeder Abschnitt darf jetzt heißen, wie er soll.** Bisher ließ sich nur beim Werdegang die Überschrift frei setzen — alle anderen trugen den Namen, den das Add-on vorgibt. Neu hat **jedes der 18 Module** im Reiter „Inhalte" ein Feld **Eigene Überschrift** (DE und EN, oben im jeweiligen Kasten). Damit heißt „Leistungen" beim Restaurant „Speisekarte", beim Verein „Was wir tun" und bei der Firma weiterhin „Leistungen" — ohne dass am Modul selbst etwas umbenannt wird. Leer lassen heißt wie bisher: Standardüberschrift.
- 🧭 **Die Navigationsleiste zieht mit.** Steht über dem Abschnitt „Speisekarte", steht auch in der Leiste „Speisekarte" und nicht mehr der Standardname.
- 🔁 **Der Werdegang zieht automatisch um.** Eine dort gesetzte Überschrift wandert beim ersten Laden in die neue Ablage — nichts nachzutragen. Die beiden bisherigen Felder verschwinden aus der Oberfläche, weil sie das neue Feldpaar doppeln würden.
- ℹ️ **Countdown und Freitext bleiben außen vor**: beide haben längst ein eigenes Titelfeld, ein zweites wäre nur eine Falle.

## 0.11.35

- 🖼️ **Vorschau lädt wieder — und jetzt auch über den Ingress.** Der Rahmen holte die Seite selbst von ihrer öffentlichen Adresse. Steht davor ein Reverse Proxy mit `X-Frame-Options: sameorigin` (Klickjacking-Schutz, der bleiben soll), verweigert der Browser die Anzeige; über den Ingress kommt hinzu, dass Port 17760 unter der Home-Assistant-Adresse nicht erreichbar sein muss. Neu rendert **der Admin die Seite selbst** — im selben Prozess, ohne Netz — und reicht sie als `srcdoc` in den Rahmen. Gleiche Herkunft, also greift keine der beiden Sperren.
- 🧯 **Regression aus 0.11.33 behoben.** Seit 0.11.33 hatte die eingetragene öffentliche URL Vorrang vor `Port 17760`. Beim **direkten** Aufruf des Admin-Panels (Port 17761) hatte die Vorschau vorher funktioniert und lief damit in genau diese Sperre. Der Rahmen hängt jetzt an keiner der beiden Adressen mehr.
- 🔒 **Ohne Skripte.** Die Vorschau läuft in einem `sandbox`-Rahmen: Skripte der öffentlichen Seite bleiben aus, damit sie aus der Admin-Herkunft heraus nichts anfassen können. Bilder, Schriften und Farben kommen weiterhin von der echten Seite (über ein eingefügtes `<base>`), Links im Rahmen öffnen einen neuen Tab. Der Besucherzähler zählt den eigenen Blick nicht mit.
- ℹ️ Läuft Home Assistant über **https** und ist keine öffentliche URL eingetragen, bleiben die Bilder leer — eine http-Quelle lädt der Browser in einer https-Seite nicht. Text, Aufbau und Farben stehen trotzdem.

## 0.11.34

- 🔤 **Hinweise nennen das Feld beim richtigen Namen.** Vorschau- und Systemzustand-Hinweis verwiesen auf „Öffentliche Adresse“ — so heißt die Zeile im Systemzustand, das Eingabefeld dagegen „Öffentliche URL (für SEO/Sitemap)“ und steht im Design-Reiter unter **Suchmaschinen**. Wer dem Hinweis folgte, suchte vergeblich. Jetzt steht überall der Weg dorthin.

## 0.11.33

- 🖼️ **Vorschau im Design-Reiter blieb über den Ingress grau.** Der Rahmen zeigte immer `Protokoll://<Host>:17760/` — über das Home-Assistant-Panel ist das die Adresse von Home Assistant, und dort ist Port 17760 nicht zwingend erreichbar; läuft HA über **https**, blockiert der Browser eine http-Seite im Rahmen ohnehin. Jetzt gilt: Ist unter **Design → Öffentliche Adresse** eine Adresse eingetragen, zeigt die Vorschau diese; sonst bleibt es beim Nachbarport. Dieselbe Adresse steht auch in den Slug-Hinweisen unter Seiten, Bibliothek und Formularen.
- 💬 **Statt grauer Fläche steht der Grund da.** Vor dem Laden prüft die Vorschau die Adresse (per `manifest.json`, damit der Besucherzähler nicht mitzählt). Scheitert der Abruf, erscheint anstelle des Rahmens ein Hinweis, was zu tun ist — bisher sah man nur ein leeres Feld.

## 0.11.32

- 🩺 **Systemzustand zeigt aufgeklappt alles.** Der Kasten blendete die unauffälligen Zeilen aus, bis man den Haken „alles anzeigen“ setzte — genau die Übersicht, wegen der man ihn öffnet, lag also hinter einem Klick. Jetzt gilt: zugeklappt steht in der Kopfzeile „alles in Ordnung“ bzw. die Zahl der Auffälligkeiten, aufgeklappt steht die **vollständige Liste** da. Haken und der erklärende Absatz darüber sind entfallen.

## 0.11.31

- 🕵️ **Mehr Sonden erkannt.** Drei Zeilen standen trotz gesetztem Haken in der Liste: `/.bod/.ll/`, `/assets/` und `/dist/manifest.json` — ein Scanner, der den Ausgabeordner eines JavaScript-Baukastens sucht. Neu gelten als Sonde: **jede Adresse, die mit einem Punkt beginnt** (`/.env`, `/.git/config`, `/.DS_Store`, `/.bod/.ll/`), **ein `manifest.json` in irgendeinem Unterordner** (das eigene liegt genau auf `/manifest.json`), die Ausgabeordner `/dist/`, `/assets/`, `/build/`, `/node_modules/` samt `package.json` und `composer.json` sowie verrutschte Sicherungen (`.sql`, `.bak`, `.old`, `.swp`, `.tar.gz`). `.zip` steht bewusst **nicht** dabei: Eine Mitgliederdatei darf so heißen.
- 📐 **Die Spalten der 404-Liste fluchten.** Zähler, Zeitpunkt und Adresse standen von Zeile zu Zeile woanders — eine um ein Zeichen kürzere IP, eine breitere Plakette oder ein Knopf weniger genügte. Ursache: Jede Zeile war eine eigene Flexbox und maß ihre Breiten selbst. Jetzt liegt die **ganze Liste in einem Raster**, alle Zeilen teilen sich dieselben Spalten. Auf schmalen Fenstern (unter 820 px) bricht sie wie bisher um.
- ℹ️ Die Einstufung entsteht weiterhin beim Anzeigen aus dem Pfad — die neuen Muster gelten damit **rückwirkend** für alles, was schon in der Liste steht.

## 0.11.30

- 🔒 **Die Login-Sperre war umgehbar.** Sie zählt Fehlversuche je Besucheradresse — und diese Adresse kam bisher aus den Kopfzeilen `X-Forwarded-For`, `X-Real-IP` und `CF-Connecting-IP`, die **jeder** Absender selbst setzen kann. Gemessen: dieselbe Adresse siebenmal → ab dem sechsten Versuch gesperrt; **zwölf Versuche mit zwölf erfundenen Adressen → keine Sperre.** Passwortraten war damit unbegrenzt möglich, sobald jemand den Admin-Port erreichte. Zwei Änderungen beheben das:
  - **Kopfzeilen nur noch von einem Zwischenglied.** Kommt die Verbindung aus einem privaten Netz (Reverse Proxy, Cloudflare-Tunnel, Docker-Gateway), zählt weiterhin die gemeldete Adresse — daran ändert sich für Besucherzähler und Statistik nichts. Bei einer **direkten** Verbindung zählt die echte Gegenstelle. Verglichen wird der Wert **vor** ProxyFix, also der tatsächliche Verbindungspartner.
  - **Zweite Sperre auf die Verbindung selbst**, ab 20 Fehlversuchen in zehn Minuten. Sie greift auch dort, wo die Kopfzeilen zu Recht geglaubt werden — etwa im eigenen LAN. Die Schwelle liegt bewusst höher als die fünf je Adresse: Hinter einem Proxy teilen sich alle Anmeldungen eine Gegenstelle, und ein Vertipper darf niemanden aussperren.
- 🔐 **`Secure` am Sitzungs-Cookie**, sobald die Anfrage über HTTPS kam — für Admin-Sitzung, 2FA-Zwischenschritt, vertrauenswürdiges Gerät und Mitglieder-Sitzung. Ohne das Flag schickt der Browser das Token auch über eine unverschlüsselte Verbindung; ein einziger versehentlicher `http://`-Aufruf gab es damit im Klartext preis. Fest auf `Secure` lässt es sich nicht setzen: Im Heimnetz läuft der Admin oft über `http`, dort käme das Cookie nie zurück.
- ⚙️ Neue Option **`trusted_proxies`** (leer lassen). Sie ersetzt die Vorgabe „alle privaten Adressen sind Zwischenglieder" durch eine ausdrückliche Liste — damit lässt sich auch das eigene LAN ausschließen, sodass wirklich nur der Proxy Adressen melden darf.
- 🧪 Drei weitere Prüfungen im Rauchtest: gefälschtes `X-Real-IP` bei direkter Verbindung, korrekte Übernahme hinter dem Proxy, und dass wechselnde Adressen in die Verbindungssperre laufen.
- 📄 `STANDALONE.md` korrigiert: Der Satz „Brute-Force-Schutz ist eingebaut" stimmte nur, solange niemand die Kopfzeile setzt.

## 0.11.29

- 🔒 **Sicherheitskorrektur: Der Admin ließ sich per Kopfzeile ohne Anmeldung öffnen.** Über das Home-Assistant-Panel (Ingress) meldet HA den Benutzer an, MyPage verlangte dort deshalb keine eigene Anmeldung — erkannt wurde dieser Weg bisher **allein an der Kopfzeile `X-Ingress-Path`**. Die kann jeder mitschicken, der Port 17761 erreicht: Ein einziges `curl` genügte für vollen Zugriff auf Inhalte, Einstellungen, Backup-Download und Benutzerverwaltung. Maßgeblich ist jetzt die **Absenderadresse**: Nur Anfragen aus dem Supervisor-Netz `172.30.32.0/23` gelten als Ingress, und die Prüfung sitzt vor der Auswertung von `X-Forwarded-For` — eine gefälschte Weiterleitungskette hilft nicht.
  - **Voraussetzung war Zugang zum Port 17761**, also zum lokalen Netz; aus dem Internet war er nur erreichbar, wenn er ausdrücklich weitergereicht wurde. Ein Browser konnte den Zugriff nicht nebenbei auslösen (eigene Kopfzeile ⇒ Preflight ⇒ blockiert). Wer den Admin ausschließlich über das HA-Panel benutzt, kann die Portfreigabe `17761` in der Add-on-Konfiguration ganz streichen — dann gibt es den direkten Weg gar nicht.
  - Neue Option **`ingress_trust_net`** für abweichende Aufbauten (HA Supervised in einem eigenen Docker-Netz). Leer lassen, solange das Panel funktioniert. Passt die Adresse nicht, erscheint im Panel der normale Login — ein Fehlurteil führt also zu „bitte anmelden", nie zu „darf alles". Abgewiesene Kopfzeilen stehen mit Adresse im Protokoll (höchstens stündlich je Adresse).
- 🔒 **Sicherheitskorrektur: `/api/uploads/cleanup` löschte ohne Anmeldung.** Als einzige von 314 Routen fehlte dort die Prüfung; ein POST entfernte ungenutzte Bilder und den Bild-Zwischenspeicher. Betroffen waren nur Dateien, die nirgends eingebunden sind — und es galt dieselbe Voraussetzung wie oben.
- 🧪 **Beide Fälle stehen jetzt im Rauchtest** und laufen bei jeder Änderung in der CI mit: Kopfzeile allein, Kopfzeile mit gefälschtem `X-Forwarded-For`, Adresse neben dem Supervisor-Netz, echter Ingress, Supervisor-Adresse ohne Kopfzeile — dazu drei schreibende Admin-Routen ohne Anmeldung.

## 0.11.28

- 🌍 **Die 404-Liste zeigt, woher der Aufruf kam.** Je Zeile steht jetzt die Adresse des letzten Aufrufs samt Landesflagge. Bei einer Sonde ist das die einzige Angabe, mit der sich etwas anfangen lässt: **sperren lässt sich eine Adresse, kein Pfad** — und zwar dort, wo es wirkt (CrowdSec, Firewall), nicht in MyPage.
- 🔢 **Bis zu fünf verschiedene Adressen je Pfad**, neueste zuerst. Steht „+4 weitere" daneben, nennt der Mauszeiger alle. Ein Scanner, der aus einem einzigen Rechenzentrum kommt, sieht damit anders aus als ein verteiltes Netz gekaperter Geräte.
- 🚫 **Bei Sonden entfällt „Weiterleitung anlegen".** `/xmlrpc.php` gab es hier nie, es gibt kein Ziel, auf das man sie legen könnte. Angeboten wird nur noch, was auch hilft.
- 🔒 Gespeichert werden **nur öffentliche Adressen** — das eigene Heimnetz und die internen Aufrufe von Home Assistant sagen nichts und füllten nur die Liste. Die Angaben liegen wie bisher in `stats.json` (im Backup) und verschwinden mit „Liste leeren" oder dem ✕ der Zeile.

## 0.11.27

- 🕵️ **Sonden werden als solche erkannt.** In der 404-Liste standen `/xmlrpc.php`, `/api/graphql`, `/asset-manifest.json` und `/static/manifest.json` — nichts davon gibt es hier, es sind Scanner auf der Suche nach WordPress, nach einer React-App oder nach einer GraphQL-Schnittstelle. Solche Aufrufe tragen jetzt die Marke **„Sonde"**, stehen ganz unten und sind über einen eigenen Haken **voreingestellt ausgeblendet**. Erkannt wird am Pfad (`.php`, `wp-`, `/.env`, `/.git/`, `/vendor/`, `phpmyadmin`, `/api/graphql` und weitere), nicht an der Browserkennung: Die fälscht jeder Scanner, den Pfad braucht er echt.
- 🚫 **Ein gefälschter Referer adelt keine Sonde mehr.** `/api/graphql` trug die Marke „eigener Link“ und stand damit **ganz oben** in der Liste — der Scanner hatte schlicht `https://…` deiner eigenen Website als Herkunft eingetragen. Bei einer Sonde wird diese Marke jetzt nicht mehr vergeben. Damit kann eine erfundene Kopfzeile keinen Scan über einen echten kaputten Verweis heben.
- 🔢 Die Zahl in der Kopfzeile zählt Sonden nicht mit: „1 von 6" heißt ein echter Fund, fünf Zeilen Grundrauschen.
- ℹ️ Die Einstufung entsteht beim Anzeigen aus dem Pfad, nicht beim Aufzeichnen. Deshalb gilt sie **rückwirkend** für alles, was schon in der Liste steht — und eine später erweiterte Musterliste ebenso.

## 0.11.26

- 🗂️ **Der Tab System ist aufgeräumt.** Sechzehn gleichrangige Kästen mit drei verschiedenen Klappmechaniken nebeneinander waren nicht mehr zu überblicken. Jetzt stehen sie in **sechs Gruppen** — Zustand & Diagnose, Dateien & Speicher, Datensicherung, Adressen, Betrieb, Zugang —, jeder Bereich klappt gleich (dieselbe Klappe wie im Design-Reiter), und welcher offen ist, merkt sich der Browser. Offen ist voreingestellt nur der **Systemzustand**; der **Wartungsmodus** klappt sich selbst auf, solange er aktiv ist. Die Seite ist damit **1579 statt 3402 Pixel** hoch.
- 🔢 **Zugeklappt heißt nicht blind.** In jeder Kopfzeile steht, was drinliegt: „0 Fehler, 3 Warnungen", „108 Einträge", „12 Bilder, davon 11 ohne Text". Die Zahlen kommen mit der Zustandsanzeige in **einem** Aufruf mit.
- ⚡ **Der Reiter lädt nur noch, was du ansiehst.** Bisher feuerte das Öffnen **acht** Aufrufe auf einmal — Protokoll, Admin-Protokoll, 2FA, Backups, frühere Stände, Dateien —, auch wenn niemand hinsah. Jetzt ist es **einer**; jeder Bereich holt sein Material beim ersten Aufklappen. Dateibrowser und Alternativtexte teilen sich dabei eine Ladung. Zwei weitere Aufrufe entfallen schon beim Anmelden: die **GitHub-Abfrage** und die Adressliste der Weiterleitungen laufen erst, wenn der jeweilige Bereich geöffnet wird.
- 🧵 **„Task queue depth is 3" ist damit erklärt und behoben.** Diese Meldung im neuen Protokoll kam von Waitress, nicht von MyPage: Es trafen mehr Anfragen gleichzeitig ein, als der Admin freie Threads hatte — genau die sieben Ladeaufrufe von oben bei vier Threads. Der Admin läuft jetzt wie der öffentliche Teil mit **acht Threads**, und den Schwall gibt es ohnehin nicht mehr.
- 🧭 Die Sprungleiste zeigt jetzt die **sechs Gruppen** statt sechzehn Einzelbereiche — sie passte auf keinen Bildschirm mehr und war selbst ein Teil des Problems.

## 0.11.25

- 📋 **Das Protokoll steht jetzt im Admin.** Warnungen und Fehler gingen bisher ausschließlich nach `stdout` und damit nur ins Add-on-Protokoll von Home Assistant. Neu im Tab **System** der Abschnitt **„Protokoll (Warnungen & Fehler)"** mit den letzten 300 Meldungen des laufenden Add-ons — misslungene Bildverkleinerung, abgebrochenes PDF-Rendern, eine beschädigte Datei in Quarantäne, ein weggebrochener SMB-Mount. Die Zustandsanzeige darüber deckt vier Bereiche ab; hier steht der Rest.
- 🔢 **Wiederholungen füllen die Liste nicht.** Dieselbe Meldung mehrfach hintereinander erhöht einen Zähler („×7"), statt sieben Zeilen zu erzeugen — sonst verdrängt eine Meldung im Sekundentakt alles andere. Ein Haken blendet die Warnungen aus und lässt nur Fehler stehen.
- 💾 **Übersteht den Neustart.** Der Puffer liegt in `logbuf.json` und wird beim Start zurückgelesen; beim Beenden über SIGTERM schreibt das Add-on ihn noch einmal weg. Gerade nach einem Neustart will man wissen, was kurz davor los war. Wie `health.json` liegt die Datei **nicht im Backup** — ein Protokoll von vorgestern gehört nicht in einen wiederhergestellten Stand.
- ℹ️ Absichtlich erst ab Stufe „Warnung": Auf der Stufe darunter meldet jeder Start ein Dutzend Zeilen Routine. Das vollständige Protokoll bleibt in Home Assistant unter Einstellungen → Add-ons → MyPage → Protokoll.

## 0.11.24

- 🩺 **Neu: „Systemzustand" ganz oben im Tab System.** Das Add-on schrieb Störungen bisher ausschließlich ins Log — an über hundert Stellen —, und dort schaut niemand nach. Ein abgelaufener GitHub-Token, ein stillschweigend gescheiterter Mailversand, ein ausgefallenes Backup: alles unsichtbar, bis es zufällig auffiel. Elf Prüfungen mit Ampelpunkt zeigen jetzt, was gerade nicht rundläuft — öffentliche Adresse, echte Besucher-Adresse, automatisches Backup, freier Speicherplatz, E-Mail-Versand, GitHub-Token, KI-Schlüssel, Bildverarbeitung, PDF-Erzeugung, Länderdaten und Indexierung.
- 🔕 **Voreingestellt steht dort nur, was auffällt.** Elf grüne Zeilen liest man nach der dritten Woche nicht mehr, und dann fällt auch die eine rote nicht mehr auf. „Alles anzeigen" blendet den Rest ein. Zu jeder auffälligen Zeile steht daneben, was sie für den Betrieb bedeutet und wo es einzustellen ist — nicht nur, dass etwas nicht stimmt.
- 🕓 **Störungen werden mit Zeitpunkt und Häufigkeit festgehalten** (`health.json`), Mailversand, GitHub-Abruf, Backup und Besucher-Adresse melden ihre Entwarnung selbst. Die Datei liegt **bewusst nicht im Backup**: Ein zurückgespielter Stand brächte sonst Warnungen von vorgestern mit, die längst behoben sind.

## 0.11.23

- 🎯 **Das Weiterleitungsziel wird ausgewählt, nicht getippt.** Das Zielfeld schlägt jetzt alle öffentlichen Adressen der Website vor: Start, Blog und einzelne Beiträge, eigene Seiten, Bibliothek, Reiseblog samt Reisetagen, Projekte und Formulare — jeweils mit dem Titel daneben. Tippen filtert, der Pfeil im Feld listet alles. Ein Beitragspfad wie `/blog/3061752ccc9f` war von Hand ohnehin nicht zu treffen. Eine fremde Adresse (`https://…`) lässt sich unverändert frei eintragen.
- 💡 **Vorschlag aus der 404-Liste.** Legst du dort eine Weiterleitung an, wird bei deutlicher Ähnlichkeit gleich ein Ziel eingetragen und angesagt: `/bibliothek/rhodos` schlägt `/bibliothek/rhodos-2` vor, und `/bibliothek/gran-canaria` findet auch `/bibliothek/grancanaria` trotz anderer Schreibweise. Verglichen wird nur das letzte Stück des Pfades und nur innerhalb desselben Bereichs — sonst hätte `/blog/alt` einen beliebigen Beitrag vorgeschlagen, bloß weil beide unter `/blog/` liegen. Passt nichts, bleibt das Feld leer: ein stillschweigend falsch eingetragenes Ziel wäre schlimmer als gar keines.

## 0.11.22

- 🔍 **Ins Leere laufende Aufrufe werden endlich sichtbar.** Rief ein Besucher eine Adresse auf, die es nicht gibt, bekam er die 404-Seite — und niemand erfuhr davon. Kein Zähler, kein Eintrag im Besucher-Log, nichts. Neu im Tab **System** die Liste **„Nicht gefunden (404)"**: nach Adresse gebündelt, häufigste zuerst, mit Anzahl, Zeitpunkt und Verweisgeber.
- 🏷️ **„Eigener Link" steht ganz oben.** Kam der Verweis von der eigenen Website, ist der kaputte Link auf der eigenen Seite — genau der Fall, der sich reparieren lässt, etwa nach dem Umbenennen einer Seite. Diese Zeilen stehen unabhängig von der Häufigkeit vorn. Bot-Aufrufe sind gekennzeichnet und standardmäßig ausgeblendet, aber **nicht verschluckt**: Wer still filtert, verliert genau die Zeile, die er sucht, wenn die Erkennung danebenliegt.
- ↪️ **Von der Fundstelle zur Reparatur in einem Zug.** Der Knopf „Weiterleitung anlegen" setzt die Adresse vorbefüllt in die Weiterleitungsliste direkt darunter; Ziel eintragen, speichern, fertig. Danach beantwortet das Add-on den Aufruf mit einer Umleitung — und eine Adresse mit eingerichteter Weiterleitung landet gar nicht erst wieder auf der Liste.
- 🧮 **Gebündelt statt Zeile für Zeile.** Tausend Versuche auf `/wp-login.php` ergeben einen Eintrag mit Zähler 1000, nicht tausend Einträge. Gemerkt werden höchstens 200 verschiedene Adressen; darüber fallen die am längsten nicht gesehenen heraus.

## 0.11.21

- 🔗 **Eine belegte Adresse wird nicht mehr stillschweigend umbenannt.** Wer bei einer eigenen Seite, einem Bibliothek-Eintrag oder einem Formular eine Adresse einträgt, die es schon gibt, bekam bisher wortlos eine Nummer angehängt — aus „rhodos" wurde „rhodos-2", ohne dass es jemand erfuhr. Man sucht seinen Eintrag danach an der falschen Stelle. Jetzt erscheint nach dem Speichern ein Hinweisfenster mit der Adresse, unter der er tatsächlich liegt. Bewusst ein Fenster zum Wegklicken und kein kurzer Einblendtext: Der verschwindet nach zwei Sekunden, und diese Meldung enthält etwas, das man sich merken muss.
- 🚧 Dasselbe gilt für **reservierte Adressen**: Eine Seite namens „blog" kann es nicht geben, weil die Adresse zum Blog gehört. Statt einer stillen Ersatzadresse steht der neue Name jetzt im Hinweis.
- 🧹 Die drei fast gleichen Adressvergaben für Seiten, Bibliothek und Formulare teilen sich intern nun eine Funktion — sie liefen inhaltlich auseinander, obwohl sie dasselbe tun sollten.

## 0.11.20

- 🔖 **Übersichtsseiten sagen Suchmaschinen jetzt, was auf ihnen steht.** Strukturierte Daten (schema.org) gab es bisher nur auf fünf Seitentypen — Startseite, Blog-Beitrag, Reisetag, Projekt und Bibliothek-Eintrag. Neu dazu: **eigene Seiten** als `WebPage` sowie **Blog-Übersicht, Bibliothek, Reiseblog-Übersicht und die Tagesliste einer Reise** als `ItemList` mit Titel und Adresse jedes Eintrags. Der Reiseblog war damit halb versorgt: Der einzelne Tag meldete sich, die Reise selbst schwieg.
- 📄 **Aufgeführt wird nur, was die Seite wirklich zeigt.** Auf Seite 3 der Blog-Übersicht stehen die Beiträge 21 bis 26 — mit genau diesen Platznummern, nicht wieder ab 1 und nicht der ganze Bestand. Ein Schlagwort- oder Suchfilter verkleinert die Liste entsprechend.
- 🚫 **Nichts davon geht raus, wenn die Indexierung abgeschaltet ist.** Die neuen Blöcke hängen an derselben Bedingung wie `canonical` und `hreflang`: Über eine Seite, die nicht in den Index soll, gibt es einer Suchmaschine auch nichts zu erzählen.
- ℹ️ **Was es *nicht* bringt:** `WebPage` und `ItemList` erzeugen **keinen** erweiterten Treffer mit Bildern oder Zusatzzeilen. Sie helfen Suchmaschinen und KI-Crawlern beim Verstehen der Seite. Für sichtbare Wirkung im Suchergebnis braucht es `LocalBusiness` und `Event` auf der Startseite — das steht weiterhin aus.
- 🧾 **Bestehende Beiträge brauchen nichts.** Der Block entsteht bei jedem Seitenaufruf aus den Feldern, die die Seite ohnehin anzeigt; gespeichert wird nichts. Ein Beitrag von vor drei Jahren hat ihn ab dem Update genauso wie einer von morgen.

## 0.11.19

- 📏 **Suchfeld und Haken stehen wieder auf einer Linie.** In der Leiste über dem Bilderraster saßen Eingabefeld und Kontrollkästchen auf unterschiedlicher Höhe: Beschriftungen sind im Admin Blöcke mit Abstand nach oben, und in einer Zeile wirkte der sich als Versatz aus. Beschriftungen in den Medien-Leisten haben jetzt keinen Außenabstand mehr und sind selbst eine Zeile aus Kästchen und Text.
- 🔤 **Suchfelder sehen aus wie die übrigen Eingabefelder.** `input type="search"` fehlte in der Grundregel des Admin-Stils, weshalb der Browser sie in seiner eigenen Größe mit eigenem Rahmen zeichnete. Betrifft neben der Mediensuche auch **„Option finden"** im Design-Reiter.
- 🏷️ **Die Plaketten auf den Kacheln überdecken sich nicht mehr.** „unbenutzt" saß rechts oben — genau dort, wo seit v0.11.18 das Auswahlkästchen sitzt; links stießen ✨ und die Etikettenzahl zusammen. Alle Plaketten stehen jetzt in einer Zeile links oben, brechen bei Bedarf um und lassen die Ecke des Kästchens frei.
- 📝 **Hinweistext über dem Datei-Raster stimmt wieder.** Dort stand noch, ein Linksklick öffne die Datei in einem neuen Tab — seit v0.11.17 öffnet er die Verwaltung. Jetzt beschreibt er, was die Kachel tatsächlich kann: Verwaltung, Auswahlkästchen, Rechtsklick zum Löschen, und dass eingebundene Dateien über „Ersetzen" statt über Löschen ausgetauscht werden.

## 0.11.18

- 📁 **Ordner in der Medienverwaltung.** Über dem Bilderraster im Tab **System → Dateien** steht jetzt eine Ordnerleiste mit *Alle*, *Unsortiert* und den angelegten Ordnern samt Anzahl. Ein Bild liegt in **genau einem** Ordner und trägt daneben **beliebig viele** Etiketten — der Ordner sagt, wo es liegt, das Etikett, was drauf ist. Eine Ebene, keine Unterordner.
- ☑️ **Mehrere Bilder auf einmal einsortieren.** Oben rechts auf jeder Kachel sitzt ein Auswahlkästchen; ein Klick daneben öffnet weiterhin den Verwaltungsdialog. Sobald etwas gewählt ist, erscheint *„n ausgewählt → Verschieben nach …"* mit den vorhandenen Ordnern und **Neuer Ordner …**. Ohne das wäre ein gewachsener Bestand nur über je einen Dialog zu sortieren — länger als das Suchen, das der Ordner ersparen soll.
- 🗂️ **Es wandert weiterhin keine einzige Datei.** Der Ordner ist eine Angabe in `uploads_meta.json` und existiert nur im Admin. Ein echtes Verschieben im Dateisystem würde jede Einbindung in Beiträgen, Seiten und Alben sowie jede bereits veröffentlichte Bildadresse zerreißen. Ein `/` im Ordnernamen wird deshalb auch zum Leerzeichen: er täuschte eine Verschachtelung vor, die es nicht gibt.

## 0.11.18

- 📁 **Ordner in der Medienverwaltung.** Über dem Bilderraster im Tab **System → Dateien** steht jetzt eine Ordnerleiste mit *Alle*, *Unsortiert* und den angelegten Ordnern samt Anzahl. Ein Bild liegt in **genau einem** Ordner und trägt daneben **beliebig viele** Etiketten — der Ordner sagt, wo es liegt, das Etikett, was drauf ist. Eine Ebene, keine Unterordner.
- ☑️ **Mehrere Bilder auf einmal einsortieren.** Oben rechts auf jeder Kachel sitzt ein Auswahlkästchen; ein Klick daneben öffnet weiterhin den Verwaltungsdialog. Sobald etwas gewählt ist, erscheint *„n ausgewählt → Verschieben nach …"* mit den vorhandenen Ordnern und **Neuer Ordner …**. Ohne das wäre ein gewachsener Bestand nur über je einen Dialog zu sortieren — das dauerte länger als das Suchen, das der Ordner ersparen soll.
- 🗂️ **Es wandert weiterhin keine einzige Datei.** Der Ordner ist eine Angabe in `uploads_meta.json` und existiert nur im Admin. Ein echtes Verschieben im Dateisystem würde jede Einbindung in Beiträgen, Seiten und Alben sowie jede bereits veröffentlichte Bildadresse zerreißen. Ein `/` im Ordnernamen wird deshalb auch zum Leerzeichen: er täuschte eine Verschachtelung vor, die es nicht gibt.

## 0.11.17

- 🔎 **Die Medienverwaltung lässt sich durchsuchen.** Dateinamen sind zufällige Kennungen und damit unsuchbar — das Suchfeld im Tab **System → Dateien** greift deshalb auf alles zu, was ein Mensch selbst vergeben hat: **Herkunftsname, Etiketten, Alternativtexte und die Stellen, an denen das Bild eingebunden ist**. Alle eingegebenen Wörter müssen vorkommen. Dazu zwei Haken (*nur KI-erzeugte*, *nur unbenutzte*) und eine Etiketten-Leiste zum Eingrenzen. Auch der Dialog **„Bild wählen"** hat das Suchfeld.
- 🏷️ **Herkunftsname und Etiketten je Datei.** Neu hochgeladene Bilder merken sich, wie die Datei hieß, als sie vom Rechner kam („Sommerfest 2026.jpg"); bei älteren lässt sich der Name von Hand nachtragen. Dazu bis zu acht frei wählbare Etiketten. Beides dient allein dem Wiederfinden — abgelegt bleibt jede Datei unter ihrer Kennung, denn der Dateiname steckt in jeder Einbindung und in bereits veröffentlichten Adressen. **Ordner gibt es bewusst nicht:** sie würden genau diese Adressen zerreißen, Etiketten nicht.
- 🧭 **„Verwendet in".** Ein Klick auf eine Kachel öffnet den Dialog *Datei verwalten* und zeigt, wo das Bild überhaupt steckt — Beitrag, Seite, Projekt, Album, Bibliothek, Reiseblog —, jeweils mit Sprunglink. Die Frage „kann das weg?" war bisher nur mit *unbenutzt* oder *benutzt* zu beantworten, ohne zu sagen, wo.
- 🔁 **Bilder ersetzen, ohne sie neu zu verlinken.** Der Knopf *Ersetzen* tauscht den Inhalt aus und behält den Dateinamen: jede Einbindung zeigt danach ohne weiteres Zutun auf das neue Bild — ein falsch beschnittenes Foto in zwölf Beiträgen ist damit ein Vorgang statt zwölf. Nur für WebP-Dateien (also alles, was das Add-on selbst abgelegt hat); die KI-Kennzeichnung bleibt erhalten, weil sie im Dateinamen steckt. Browser zeigen die alte Fassung unter Umständen bis zu einen Tag weiter, Strg+Shift+R hilft.
- 🧹 **Der Bild-Zwischenspeicher wird endlich aufgeräumt.** Beim Ausliefern entstehen Kopien mit eingebranntem Wasserzeichen oder KI-Kennzeichnung. Die überlebten bisher das Bild, zu dem sie gehören: aus ihrem Namen ließ sich der Bezug nicht zurückrechnen, also fand sie niemand wieder. Sie heißen jetzt nach dem Bild, **„Ungenutzte Bilder aufräumen" nimmt die verwaisten mit** (auch die aus der Zeit davor), und beim Ersetzen oder Löschen eines Bildes fliegen seine Fassungen sofort raus — sonst käme nach dem Ersetzen weiter das alte Bild.

## 0.11.16

- 📄 **Der Blog blättert.** Bisher rendete `/blog` **alle** veröffentlichten Beiträge in eine einzige Seite — bei zweihundert Beiträgen mehrere Megabyte, und das bei jedem Aufruf. Jetzt stehen dort 10 Beiträge je Seite, darunter eine Blätterleiste mit Zurück/Weiter und Seitenzahlen (bei vielen Seiten mit Auslassung, damit die Leiste nicht über den Bildschirm hinauswächst). Suche und Schlagwort-Filter wandern beim Blättern mit. **Sitemap und RSS-Feed führen unverändert alle Beiträge** — die Begrenzung gilt nur für die Anzeige.
- 🔗 **Seite 2 ist für Google eine eigene Seite.** Jede Blätterseite trägt ihre eigene kanonische Adresse sowie `rel="prev"`/`rel="next"`; eine Seitenzahl jenseits des Bestandes ergibt eine 404-Seite statt beliebig vieler Adressen mit demselben Inhalt. Gefilterte Ansichten (`?tag=`, `?q=`) bleiben wie bisher auf `/blog` kanonisiert.
- ⚡ **Unveränderte Seiten werden nicht mehr übertragen.** Die öffentlichen Seiten bekommen einen Fingerabdruck (ETag) und `Cache-Control: public, max-age=0, must-revalidate`. Beim zweiten Aufruf antwortet das Add-on mit einem leeren „304 — unverändert", statt die ganze Seite erneut zu schicken. Gebaut wird die Seite weiterhin bei jedem Aufruf, sodass eine gerade gespeicherte Änderung sofort draußen ist. Seiten von angemeldeten Mitgliedern bekommen stattdessen `private, no-store` und landen in keinem gemeinsamen Zwischenspeicher.

## 0.11.15

- 🔒 **Die Links in der SEO-Übersicht prüfen die öffentliche Adresse.** Das Feld „Öffentliche Adresse“ im Design-Tab ist freier Text; sein Inhalt wurde bisher ungeprüft zum Ziel der Links neben jedem Eintrag. Ein Wert mit `javascript:` davor wäre damit beim Klick als Code gelaufen. Verlinkt wird jetzt nur noch, was als `http://`- oder `https://`-Adresse lesbar ist — bei allem anderen entfällt der Link, die Übersicht bleibt sonst unverändert.

## 0.11.14

- 🗣️ **Du oder Sie — die Anrede der KI-Texte ist einstellbar.** Im Design-Tab unter „Sprache & Feeds“ steht jetzt **Anrede in KI-Texten**. Die Wahl hängt an jedem Auftrag ans Modell: SEO-Beschreibungen, Texte aus dem KI-Studio und Reiseberichte. Ohne Vorgabe siezt Gemini auf Deutsch von sich aus, auch wenn die übrige Website durchweg duzt. Vorgabe bleibt **Sie**, damit sich an vorhandenen Abläufen nichts ändert; englische Fassungen bleiben beim neutralen „you“.
- 🔄 **Nach dem Speichern in der SEO-Übersicht ist der Rest des Admins sofort auf Stand.** Bisher hielt der Browser den alten Inhalt: die frisch gesetzte Beschreibung tauchte im Dialog eines Bibliothek-Eintrags erst nach Strg+R auf — und wäre beim nächsten Speichern dieses Eintrags wieder überschrieben worden. Umgekehrt lädt die Übersicht jetzt neu, sobald ein Beitrag, eine Seite oder ein Eintrag gespeichert wurde.
- 📐 **Gleich hohe Knöpfe in der SEO-Übersicht.** „Beschreibungen speichern“ stand groß neben zwei kleinen, und die Symbole ✦ und ⟳ zogen die Zeile zusätzlich schief.

## 0.11.13

- 🗂️ **Der Design-Reiter ist sortiert.** Aus einem Block mit rund fünfzig Optionen sind zehn aufklappbare Gruppen geworden: Vorlagen, Marke & Aussehen, Startseite & Navigation, Banner, Sprache & Feeds, Suchmaschinen, Bereiche an und aus, Mitglieder & Newsletter, Knöpfe & Links, Spielereien & Effekte. Offen startet nur die erste; welche du aufklappst, merkt sich der Browser.
- 🔎 **„Option finden".** Das Suchfeld oben im Reiter filtert über alle Beschriftungen und Hinweistexte, klappt die passenden Gruppen auf und blendet den Rest aus — man kennt den Namen einer Option, selten die Gruppe, in die sie einsortiert wurde.
- 🧭 **Sprungleiste wie in System und Einstellungen.** Chips unter der Kopfzeile, der sichtbare Bereich ist markiert.
- 💾 **Ein Speichern-Knopf, der unten klebt.** Er speichert wie bisher den ganzen Reiter, auch die zugeklappten Gruppen — an den Feldern selbst und an dem, was gespeichert wird, ändert sich nichts.

## 0.11.12

- ⚙️ **Einstellungen sitzen jetzt als Zahnrad in der Kopfzeile** — neben Sprachwahl, Design-Umschalter und Abmelden, wie in TUIWatch. Aus der Reiterleiste sind sie damit raus: die war mit sechzehn Einträgen die längste Zeile im Haus und musste seitlich gescrollt werden. Der Reiter selbst ist unverändert, nur der Weg dorthin ist kürzer; das Zahnrad färbt sich, solange er offen ist.

## 0.11.11

- 🔽 **Die SEO-Übersicht startet zugeklappt.** Der Design-Reiter ist ohnehin lang; die Liste aller Beschreibungen hängt ihm sonst noch einmal dieselbe Länge an. Ein Klick auf die Überschrift klappt sie auf — und erst dann fragt der Browser die Daten überhaupt ab.

## 0.11.10

- 🔍 **SEO-Beschreibung von der KI schreiben lassen.** Neben der Snippet-Vorschau steht in den Dialogen für Blog-Beitrag, eigene Seite und Bibliothek-Eintrag — und im Design-Tab für die Startseite — der Knopf **„✦ KI-Beschreibung"**. Er fasst den vorhandenen Fließtext zu einem Satz zusammen, in der Sprache, die in der Vorschau gewählt ist, mit Ziellänge 120–155 Zeichen. Bisher war der einzige Rückfall der Textanfang: er beginnt mitten in der Einleitung und hört mitten im Satz auf. Ist die Fassung einer Sprache noch leer, geht die vorhandene andere in die Anfrage — geschrieben wird trotzdem in der gewählten Sprache. Der Knopf erscheint nur mit hinterlegtem Gemini-Schlüssel.
- 📋 **Alle SEO-Beschreibungen an einer Stelle.** Im Design-Tab listet der neue Bereich **„Alle SEO-Beschreibungen"** Startseite, Beiträge, Seiten und Bibliothek-Einträge untereinander — mit Zeichenzähler, Link auf die Seite und dem Hinweis, was Google heute ohne eigenes Feld ausliefert. Der Filter **„Nur ohne eigene Beschreibung"** zeigt die Lücken, **„Leere per KI füllen"** arbeitet sie der Reihe nach ab. Geändert wird im Formular, geschrieben erst mit **„Beschreibungen speichern"** — ein Vorschlag der KI landet also nie ungeprüft auf der Platte. Bei Blog-Beiträgen geht nach dem Speichern wie gewohnt ein IndexNow-Ping raus.

## 0.11.9

- 🔍 **Der Prompt des letzten Laufs ist einsehbar.** Unter dem Bericht (und im Rückblick) steht jetzt ein zugeklappter Kasten mit genau dem Text, der an die KI ging. Das beantwortet die häufigste Frage zum Ergebnis — „warum steht das Abendessen nicht im Text?" — in Sekunden: ein leeres Feld landet gar nicht erst im Prompt, und das sieht man dort sofort. Die Routen haben den Prompt schon immer mitgeliefert, die Oberfläche hat ihn nur weggeworfen.
- 📷 **Datum und Ort aus dem Foto.** Beim Hochladen eines Bildes im Reise-Wizard liest das Add-on Aufnahmedatum und GPS aus, bevor es die Metadaten verwirft. Das Datum wandert direkt ins Formular — aber nur, wenn dort noch keines steht. Die Koordinaten werden **angezeigt, nicht verschickt**: erst ein Klick auf „📍 Ort nachschlagen" fragt bei OpenStreetMap nach dem Ortsnamen. Die Koordinaten eines privaten Fotos ungefragt an einen fremden Dienst zu geben wäre das Gegenteil dessen, was das Entfernen der Metadaten bezweckt.
- 🔒 **An der Datenschutzzusage ändert sich nichts.** Die abgelegte Bilddatei bleibt wie bisher metadatenfrei (WebP, ohne EXIF neu kodiert). Ausgelesen wird vor dem Verwerfen, und das Ergebnis geht einzig an den Browser zurück, der die Datei gerade hochgeladen hat — gespeichert wird davon nichts.

## 0.11.8

- 📖 **Reise-Rückblick — der Text über die ganze Reise.** Bisher war die Reise-Seite nur eine Liste der Tage. Der Rückblick steht jetzt darüber: erzeugt aus den fertigen Tagesberichten (kein Tag-für-Tag-Protokoll, sondern der Bogen der Reise), frei editierbar, mit denselben Knöpfen zum Überarbeiten wie der Tagesbericht. Er wird **getrennt freigegeben** — ohne Haken bleibt er ein Entwurf und die Seite sieht aus wie bisher. Der Anrisstext des Rückblicks wird zur Beschreibung der Reise-Seite und zum Text auf der Kachel in der Übersicht; die Reise-Seite steht damit auch in der Suche. Zu finden im Reiseblog-Reiter über **📖 Rückblick** neben „Neuer Reisetag".
- 🏠 **Wetter aus Home Assistant übernehmen.** Im Schritt „Wetter" holt ein Knopf Wetterlage, Temperatur und Windstärke für das Datum des Reisetags: für heute den aktuellen Zustand, für einen vergangenen Tag den Verlauf aus dem Recorder (Zustand um die Mittagszeit; die Aufbewahrung reicht standardmäßig zehn Tage zurück). Die Entität wird **je Reise** im Reise-Dialog gewählt — dort stehen alle `weather.*`-Entitäten der Installation zur Auswahl. Wichtig: eine Wetter-Entität misst dort, wo sie eingerichtet ist. Für ein Ziel im Ausland vorher in Home Assistant eine Entität für diesen Ort anlegen.
- 🐳 **Unter Docker ohne Home Assistant bleibt davon alles unsichtbar** — kein Auswahlfeld im Reise-Dialog, kein Knopf im Wetter-Schritt. Eine Schaltfläche, die nur „geht hier nicht" sagen kann, ist schlimmer als keine.
- 🌫️ **Zwei Wetterlagen mehr: „neblig" und „Schneefall".** Home Assistant meldet beides als eigenen Zustand, und ohne Entsprechung im Formular wäre das Feld leer geblieben. Was sich nicht sauber zuordnen lässt, wird weiterhin **nicht** geraten: der Rohwert steht dann als Hinweis daneben und die Lage wird von Hand gewählt.

## 0.11.7

- ✨ **Reisebericht überarbeiten statt neu erzeugen.** Im Tages-Wizard steht unter „Bericht" jetzt derselbe Werkzeugkasten wie im KI-Studio: **Kürzer**, **Länger**, **Feinschliff** und ein Feld für einen freien Änderungswunsch. Bisher gab es nur „Reisebericht erstellen" — wer mit dem Text unzufrieden war, musste ihn komplett neu würfeln lassen und verlor dabei jede Zeile, die er danach von Hand geändert hatte. Das Überarbeiten schickt genau die Fassung mit, die gerade in den Feldern steht.
- 🌍 **Eine Sprache allein überarbeiten.** Bei zweisprachigen Reisen lässt sich wählen, ob beide Fassungen drankommen oder nur die deutsche bzw. englische — das halbiert die Kosten, wenn nur eine Seite hakt. Die andere Fassung bleibt unangetastet.
- ↶ **Zurücknehmen.** Nach jedem Lauf steht die vorherige Fassung eine Taste weit entfernt; ein missratener Durchgang kostet also nichts. Beim Wechsel auf einen anderen Tag wird sie verworfen.
- 🚫 **Auch beim Überarbeiten wird nichts dazuerfunden.** „Länger" und der freie Wunsch bekommen die Tagesdaten als einzige erlaubte Quelle mitgeliefert; „Kürzer" und „Feinschliff" sehen nur den vorhandenen Text, damit sie den Umfang nicht heimlich aufblähen.

## 0.11.6

- 📰 **`managingEditor` im Feed korrigiert.** Dort stand der Profilname — RSS verlangt an dieser Stelle eine E-Mail-Adresse, Feed-Validatoren melden das als Fehler. Die Adresse dorthin zu schreiben kam nicht in Frage: Die Website zeigt sie bewusst nur zerlegt, um Adress-Sammler abzuwehren. Der Autor steht jetzt als `<atom:author>` im Kanal und `<dc:creator>` je Eintrag — beides gültig und ohne Adresse.
- 🔗 **Relative Links aus importierten GitHub-READMEs zeigen nicht mehr ins Leere.** `[FileBox](filebox/)` landete im Feed-Leser auf dessen eigener Adresse und auf der Projektseite unter `/p/filebox/`. Solche Links werden jetzt auf das Repository umgebogen (`/blob/HEAD/…` für Dateien, `/tree/HEAD/…` für Ordner, `/raw/HEAD/…` für Bilder) — im Feed **und** auf der Projektseite, wo sie genauso kaputt waren.
- 📅 **Projekte haben im Feed jetzt ein Datum**: den letzten Push des Repositories. Bisher standen sie ohne `<pubDate>` darin; Leser, die selbst sortieren, schoben sie ans Ende oder stempelten sie beim ersten Abruf auf „jetzt" — und damit über die Blogbeiträge. Das Datum kommt beim Import mit und wird vom stündlichen Sterne-Abgleich nachgezogen, füllt sich also auch für früher importierte Projekte von selbst.

## 0.11.5

- 🛡️ **Fehlermeldungen der Schlüssel-Funktionen sagen nicht mehr, was intern schiefging.** Die Routen gaben den Text der Ausnahme direkt zurück (CodeQL: *Information exposure through an exception*). Übersetzt wird jetzt in feste Codes — sichtbar ändert sich nichts, die Meldungen im Browser sind dieselben.

## 0.11.4

- 🔒 **Der Schlüssel liegt nicht mehr neben den Einstellungen.** `settings.key` wandert beim ersten Start automatisch vom Add-on-Konfigurationsordner ins private Add-on-Verzeichnis (`/data`, dort wo auch `options.json` liegt). Der Konfigurationsordner ist über den Samba-Share einsehbar — Schloss und Schlüssel nebeneinander waren damit keine echte Verschlüsselung. Zu tun ist nichts, `settings.json` bleibt wo sie ist.
- 🐳 **Im Standalone-Betrieb bleibt alles wie bisher.** Dort ist `/data` nur containerintern und nach einem `docker compose down` weg — der Schlüssel bliebe also nicht erhalten. MyPage unterscheidet die beiden Fälle am Supervisor-Token.

## 0.11.3

- 🔑 **Schlüssel sichern — neu im Reiter Einstellungen.** Bisher blieb `settings.key` im Add-on, und ein Restore auf einer frischen Installation ließ die Zugangsdaten leer. Jetzt lässt sich der Schlüssel einzeln herunterladen: verpackt mit einer **Passphrase**, die du eingibst (scrypt, 32 MB je Rateversuch). Die Datei darf deshalb neben dem Backup liegen — ohne Passphrase ist sie wertlos. Zurückspielen geht über denselben Bereich.
- 🛡️ **Vor Export und Import wird das Admin-Passwort erneut abgefragt**, bei aktivem 2FA zusätzlich der Code. Nach fünf Fehlversuchen ist die Funktion 5 Minuten gesperrt, jeder Vorgang landet im Audit-Log. Ein Klartext-Download ohne Passphrase gibt es bewusst nicht — der würde die Verschlüsselung wieder aufheben.
- 🩹 **Kein Zufallsschlüssel mehr beim bloßen Lesen.** Fehlte `settings.key`, legte schon der erste Lesezugriff einen neuen an — der später eingespielte echte Schlüssel galt dann als „fremd" und wurde abgelehnt. Erzeugt wird jetzt nur noch, wenn wirklich etwas zu verschlüsseln ist.

## 0.11.2

- 🧹 **Die alten Optionen sind aus der HA-Konfigurationsseite verschwunden.** Sie standen in 0.11.0/0.11.1 nur noch da, damit der Supervisor sie nicht wegwirft, bevor die einmalige Übernahme sie lesen konnte. Das ist erledigt — übrig bleiben `username`, `password` und `session_hours` als Notzugang. Alles andere: Admin-Panel → **Einstellungen**.

## 0.11.1

- 🐛 **Startschleife nach dem Update auf 0.11.0 behoben.** Das Startskript las die SMB-Felder mit `jq` aus der neuen `settings.json` — die es beim allerersten Start noch gar nicht gibt. `jq` beendet sich auf einer fehlenden Datei mit Code 2, und wegen `set -e` starb daran das ganze Skript, bevor MyPage überhaupt anlief: Add-on im Fehlerzustand, im Protokoll nur die Startzeile in Endlosschleife. Fehlende oder defekte Dateien werden jetzt sauber übergangen.
- 🛡️ **Ein nicht beschreibbarer Datenordner kostet nicht mehr den Start.** Lässt sich `settings.json` beim ersten Start nicht anlegen, läuft MyPage mit den Werten aus `options.json` weiter und schreibt eine Warnung, statt abzubrechen. Beim Speichern aus der Oberfläche kommt in dem Fall eine Fehlermeldung statt eines stillen Verlusts.

## 0.11.0

- ⚙️ **Neuer Reiter „Einstellungen" im Admin-Panel.** Mailversand, Telegram, GitHub-Token, KI-Keys, SMB-Speicher, Besucherzähler und Backup-Aufbewahrung stellst du ab sofort dort ein statt in den Add-on-Optionen. Damit ist MyPage auch [ohne Home Assistant](STANDALONE.md) bequem konfigurierbar — unter Docker gab es dafür bisher nur einen Texteditor.
- 🔐 **Tokens und Passwörter liegen jetzt verschlüsselt.** Gespeichert wird in `settings.json`, die geheimen Felder mit einem eigenen Schlüssel (`settings.key`) verschlüsselt. Der Browser bekommt sie nie zu sehen (nur „gesetzt"/„nicht gesetzt"), das Protokoll nennt nur den Feldnamen. Bisher standen sie im Klartext in `options.json` — und damit in jedem Backup.
- 💾 **Das MyPage-Backup enthält `settings.json`, aber nicht `settings.key`.** Wer das ZIP in die Hände bekommt, kann die Zugangsdaten nicht lesen. Preis: Nach einem Restore auf einer frischen Installation müssen sie einmal neu eingetragen werden.
- 🔁 **Die bisherigen Optionen werden beim ersten Start automatisch übernommen** — nichts abtippen. In der HA-Konfiguration bleiben nur `username`, `password` und `session_hours`: der Notzugang, falls man sich über die Oberfläche aussperrt. Die übrigen Optionen stehen dort noch, wirken aber nicht mehr.
- ⚡ **Fast alles greift sofort**, ohne Neustart — auch Upload-Grenze und Bot-Netze. Nur die SMB-Felder brauchen einen Neustart, wenn beim Start noch keine Freigabe eingerichtet war; die Oberfläche sagt es.
## 0.10.50

- 🧳 **Die Snippet-Vorschau gibt es jetzt auch im Reisebericht.** Reisetage stehen in der Sitemap und werden indexiert, hatten aber als einziger öffentlicher Seitentyp keine Vorschau. Im Schritt *Bericht* steht sie unter den Textfeldern und zeigt Titel, Adresse (`/reiseblog/<reise>/<tag>`) und Beschreibung — aus dem **Anrisstext**, ersatzweise aus dem Auszug des Berichts.
- 🌐 **Der Sprachumschalter kennt die Reisesprachen.** Eine Reise, die nur auf Deutsch geführt wird, zeigt keinen EN-Knopf mehr — anders als bei Beiträgen und Seiten, wo immer beide Fassungen möglich sind.
- ℹ️ Die Reise-Übersicht `/reiseblog/<slug>` bekommt bewusst **keine** eigene Vorschau: ihre Beschreibung ist der Anrisstext des ersten veröffentlichten Tages und damit genau das, was dessen Vorschau schon anzeigt.

## 0.10.49

- 🔎 **Snippet-Vorschau: der Google-Treffer, bevor es Google tut.** Unter den SEO-Feldern steht jetzt eine Vorschau des Suchergebnisses — im **Design-Tab** für die Startseite und in den Dialogen für **Blog-Beitrag**, **eigene Seite** und **Bibliothek-Eintrag**. Zwei Zähler zeigen die Länge von Titel (Ziel 20–60 Zeichen) und Beschreibung (Ziel 120–160): grün passt, gelb ist zu kurz, rot wird von Google gekürzt. Die Vorschau kürzt genauso wie Google — am letzten Wortende vor der Grenze, nicht mitten im Wort.
- 🔗 **Sie zeigt auch, was passiert, wenn du nichts einträgst.** Ohne eigenen SEO-Text greift dieselbe Rückfallkette wie auf der Seite: eigenes Feld → Auszug der ersten 155 Zeichen → Beschreibung der Startseite → Tagline → Bio. Das war bisher nur im Quelltext zu sehen.
- 🌐 **DE/EN-Umschalter** je Vorschau — die englische Fassung eines Beitrags hat eine eigene Beschreibung und damit einen eigenen Treffer.
- 📚 **SEO.md korrigiert.** Dort stand, die Bestätigung der Search Console per Meta-Tag ginge in MyPage nicht und man solle den Reverse-Proxy bemühen. Die Felder dafür gibt es im Design-Tab — die Anleitung nennt jetzt den richtigen Weg.

## 0.10.48

- ⏮️ **Frühere Stände: einen versehentlich gelöschten Text zurückholen, ohne ein Backup einzuspielen.** Vor jeder Änderung sichert MyPage den bisherigen Stand der Seiteninhalte. Im Tab **System → Frühere Stände** stehen sie mit Zeitpunkt und den geänderten Abschnitten („Profil, Design“) und lassen sich einzeln **zurückholen**, herunterladen oder löschen. Beim Zurückholen wird der aktuelle Stand vorher selbst zum Stand — ein Fehlgriff ist also wieder rückgängig zu machen.
- ⚙️ **Neue Option `revision_keep`** (Standard 20, `0` schaltet es ab). Die Stände liegen unter `addon_configs/<slug>_mypage/revisions/` und sind — wie die automatischen Backups — bewusst nicht Teil des Backup-ZIPs.
- ℹ️ **Was ein Stand umfasst:** nur die Seiteninhalte (Profil, Projekte, Blog, Seiten, Design, Rechtstexte, Formulare, Bibliothek). Mitglieder, Nachrichten, Reiseblog, Umfragen und Statistik liegen in eigenen Dateien und bleiben beim Zurückholen unberührt. Stände unter 90 Sekunden Abstand werden zusammengefasst, und Änderungen, die nur vom Besuch der Seite kommen (Slot-Jackpot, Tipp-Statistik), erzeugen gar keinen Stand.

## 0.10.47

- ✏️ **Der Markdown-Editor hängt jetzt an allen Feldern, die Markdown können.** Bisher stand im Code eine Liste der Feld-Namen — wer ein neues Textfeld anlegte, musste daran denken, es dort nachzutragen. Genau das ging schief: **Impressum**, **Datenschutz**, **Bibliothek-Einleitung** und die **KI-Textausgabe** werden auf der Seite als Markdown dargestellt, im Admin gab es dazu aber keinen Bearbeiten-Knopf mit Werkzeugleiste und Vorschau. Diese vier (je DE/EN) haben ihn jetzt.
- 🧩 **Neue Wiederholfelder bekommen den Editor von allein.** Zeilen, die erst beim Bearbeiten entstehen — FAQ-Antworten, Tipps — melden sich selbst an, statt an jeder Stelle einzeln angemeldet zu werden. Künftige Felder brauchen nur noch die Markierung am Feld selbst.

## 0.10.46

- 🕵️ **Scanner werden jetzt am Verhalten erkannt, nicht mehr nur an der Herkunft.** Die Netzliste aus 0.10.45 hat die Cloud-Anbieter erwischt, aber Scanner mieten sich auch in Mobilfunk- und Endkundennetzen ein — die blieben als Ein-Seiten-Aufrufe stehen. Neue Regel: ein Aufruf, kein Referrer, **keine Sprachangabe**. Jeder Browser schickt `Accept-Language` mit; wer ohne Sprache genau eine Seite abholt und nie wiederkommt, klopft Adressen ab. Solche Sitzungen sind aus dem Explorer draußen, solange der Bot-Schalter aus ist — und unter der Tabelle steht, wie viele es waren.
- 🩹 **Lücken in der Netzliste geschlossen.** Amazon (54.160–54.255, weitere 52er-Blöcke) und Alibaba (198.11.128.0/18) fehlten und schickten weiter „Firefox · macOS" aus den Vereinigten Staaten.

## 0.10.45

- 🤖 **Cloud-Scanner werden jetzt als Bot erkannt.** Im Explorer standen reihenweise Sitzungen mit einem einzigen Aufruf und ohne Verweildauer — angeblich „Safari · iOS" aus Singapur, Indonesien oder Indien. Es sind Scanner aus Rechenzentren, die eine Handy-Browserkennung vortäuschen und deshalb an der bisherigen Prüfung (Textsuche in der Browserkennung) vorbeikamen. Aufrufe aus den Netzen der großen Anbieter (AWS, Azure, Google, Tencent, Alibaba, Oracle, DigitalOcean, Hetzner, OVH, Linode, Vultr, Scaleway) zählen jetzt als Bot und sind damit standardmäßig aus den Zahlen draußen — über den Bot-Schalter bleiben sie sichtbar. Die Prüfung greift auch rückwirkend beim Auswerten, die bereits archivierten Monate werden also mitbereinigt.
- ⚙️ **Neue Option `visit_bot_nets`** für eigene IP-Netze in CIDR-Schreibweise, die zusätzlich als Bot gelten sollen.
- 🕒 **Verweildauer „0 s" heißt jetzt „–".** Bei nur einem Seitenaufruf gibt es keinen zweiten Zeitstempel — es ist keine gemessene Null, sondern schlicht unbekannt.
- 🧹 Der Datenschutz-Hinweis unter der Sitzungstabelle im Explorer ist entfallen.

## 0.10.44

- 🐛 **Der Sortierpfeil im Explorer war ein leeres Kästchen.** Die Oberflächenschrift hat keine Pfeilzeichen — der Pfeil wird jetzt als kleines Dreieck gezeichnet und ist damit überall sichtbar.

## 0.10.43

- ↕️ **Die Tabellen im Explorer lassen sich jetzt sortieren.** Ein Klick auf eine Spaltenüberschrift sortiert aufsteigend, der nächste absteigend — ein Pfeil im Kopf zeigt, wonach gerade sortiert wird. Gilt für „Sitzungen“ und „Wiederkehrende Besucher“. Zahlen und Datumsspalten starten absteigend (das Interessante steht oben), Text aufsteigend. IP-Adressen werden nach Zahlenwert einsortiert, nicht als Text — `9.0.0.1` steht also vor `10.0.0.1`.

## 0.10.42

- 🔑 **GitHub-Token wird jetzt geprüft — im Admin unter System.** Neue Karte unter den Home-Assistant-Sensoren: sie zeigt, ob der in den Add-on-Einstellungen hinterlegte Token gültig ist, zu welchem Konto er gehört, wann er abläuft (mit Warnung ab 14 Tagen Restlaufzeit) und wie viel vom Stunden-Kontingent noch frei ist. Bisher fiel ein abgelaufener Token gar nicht auf: das stündliche Sterne-Update hat die Absage von GitHub still verschluckt, und der Repo-Import meldete nur ein allgemeines „GitHub nicht erreichbar“.
- 📬 **Der Wochenrückblick nennt die Restlaufzeit des Tokens** — als zusätzliche Zeile in Benachrichtigung und E-Mail, damit ein anstehender Ablauf nicht übersehen wird. Ohne hinterlegten Token bleibt die Zeile weg.
- 🐛 Wird das Sterne-Update von GitHub mit 401 oder 403 abgewiesen, steht das jetzt als Warnung im Protokoll, statt spurlos zu verschwinden.

## 0.10.41

- 🗖 **Bearbeiten-Fenster lassen sich jetzt maximieren.** Oben rechts in jedem Dialog sitzt ein Knopf wie bei einem Fenster in Windows: einmal klicken macht das Fenster über den ganzen Bildschirm, noch einmal klicken stellt die alte Größe wieder her. Lange Formulare wie „Neuer Beitrag" oder ein Reisetag sind so deutlich angenehmer auszufüllen — die Textfelder werden dabei mitgezogen. Die Wahl merkt sich der Browser pro Dialog.
- 🐛 **Vorschau von Beiträgen lief auf Fehler 500.** Die Vorschau-Adressen des Admin (`/preview/blog/…`, und ebenso Seite, Bibliothek und Reisetag) rendern dieselben Vorlagen wie die öffentliche Seite, hatten aber deren Jinja-Filter nicht — `abs_url` aus der Vorschaukarte für geteilte Links fehlte, und damit brach die ganze Seite ab.
- 🅰️ **Die gewählte Schriftart gilt jetzt auch in der Vorschau.** Sie kam aus einem Kontext, den nur die öffentliche Anwendung kannte; die Vorschau stand deshalb immer in der Systemschrift.

## 0.10.40

- 📊 **Datenvolumen wird jetzt mitgezählt.** Neue Kacheln „Volumen heute“ und „Volumen 30 Tage“ in der Statistik, dazu ein Tagesbalken mit getrennten Werten für Besucher und Bots. Gezählt wird an der Server-Schnittstelle — jede Antwort samt Kopfzeilen, Uploads getrennt als Eingang, abgebrochene Downloads nur mit dem tatsächlich ausgelieferten Teil.
- 🏠 Zwei neue Sensoren: `sensor.mypage_traffic_today` und `sensor.mypage_traffic_total` (jeweils MB).
- 📬 **Der wöchentliche Rückblick nennt das Volumen der Woche** samt Trend gegenüber der Vorwoche — wie schon bei den Aufrufen.
- ℹ️ Zur Einordnung: Das ist das, was MyPage ausliefert, nicht die Last auf der Leitung. Ein vorgelagerter Reverse Proxy komprimiert selbst und legt TLS obendrauf. Geschrieben wird einmal pro Minute, nicht bei jeder Anfrage.

## 0.10.39

- 🛡️ **PDF-Import: Fehlerkennung kommt jetzt aus einer festen Zuordnung.** Die Antwort enthielt schon vorher nur eigene Kennungen (`no_text`, `too_many_pages`, sonst `unreadable`), der Ausnahmetext konnte also nie nach außen gelangen. Die Prüfung lief aber über den Text selbst, und die Code-Analyse konnte das nicht erkennen (CodeQL `py/stack-trace-exposure`). Der Text dient nun ausschließlich als Schlüssel, hinausgegeben wird ein fester Wert.

## 0.10.38

- 🌍 **Länder-Erkennung läuft jetzt lokal** — statt jede Besucher-IP bei ipapi.is nachzuschlagen (Tageslimit, „Free Tier limit exceeded“, Besucher-IPs beim Dienst), hält das Add-on eine eigene Tabelle „IP-Bereich → Land“. Quelle ist **DB-IP Lite** (*IP Geolocation by DB-IP*, CC BY 4.0), Rückfallebene sind die Delegationsdateien der fünf Regional Internet Registries. **Keine Besucher-IP verlässt das Add-on mehr**, kein Konto, kein Schlüssel, kein Limit.
- 🧮 **Fehlende Länder werden nachgetragen** — stündlich im Besucher-Log und nach jeder Tabellen-Erneuerung auch in den Monatsdateien des Besucher-Archivs. Einträge, die während der alten Limit-Ausfälle leer blieben, füllen sich damit von selbst.
- ⚙️ **Optionen:** `geoip_lookup` und `geoip_api_key` entfallen, neu ist `geoip_offline` (**Standard: an**). Die Tabelle liegt unter `/config/geoip/ranges.tsv.gz` (rund 10 MB), wird wöchentlich erneuert und überlebt Neustarts; im Betrieb kostet sie gut 20 MB Arbeitsspeicher, ein Lookup wenige Mikrosekunden.
- 📄 Neue `LICENSE.md` mit der von DB-IP verlangten Namensnennung; der Hinweis steht zusätzlich in der Admin-Statistik unter der Länder-Verteilung.

## 0.10.37
- 🔤 **Impressum und Datenschutz werden jetzt richtig dargestellt.** Beide Seiten gaben den Text als reinen Fließtext aus — alles in einer Größe, ohne Überschriften, ohne Fettschrift, und Zeichen wie `##` standen wörtlich auf der Seite. Sie laufen jetzt durch dieselbe Aufbereitung wie Beiträge und eigene Seiten: Überschriften in vier Ebenen, Aufzählungen, Fettschrift und Links. Reiner Fließtext bleibt dabei unverändert stehen.
- ✂️ **Lange Rechtstexte wurden beim Speichern stillschweigend abgeschnitten.** Die Grenze lag bei 20 000 Zeichen; eine ausführliche Datenschutzerklärung ist schnell doppelt so lang und brach dann mitten im Satz ab, ohne dass es irgendwo stand. Die Grenze liegt jetzt bei 150 000 Zeichen, und wird sie doch erreicht, sagt es das Speichern deutlich.
- 🅰️ Die eingestellte Schriftart gilt jetzt auch auf den Rechtsseiten — sie waren die einzigen der Website, die in der Systemschrift standen.
- 🏷️ Bringt der Text eine eigene Hauptüberschrift mit (aus einem Generator-PDF etwa), erscheint sie nicht mehr doppelt.

## 0.10.36
- 📄 **Impressum und Datenschutz lassen sich jetzt aus einem PDF übernehmen.** Wer seine Rechtstexte bei einem Generator wie e-Recht24 erstellt, bekommt sie als PDF — und musste sie bisher abtippen. Dabei ging jede Auszeichnung verloren: Überschriften wurden zu normalen Zeilen, Fettschrift und Aufzählungen verschwanden. Über jedem Textfeld sitzt jetzt ein Knopf „Aus PDF".
- 🎯 **Die Struktur kommt exakt an, nicht geraten.** Viele Generatoren legen den fertigen Quelltext unsichtbar ins PDF hinein — genau der wird gelesen. Überschriftenebenen, Aufzählungen und Links landen dadurch punktgenau im Text. Nur wenn ein PDF das nicht mitbringt, wird die Gliederung aus Schriftgröße und -schnitt geschätzt; dann sagt das Fenster das auch dazu.
- 👀 **Vorschau vor dem Übernehmen.** Links steht der Text, rechts die Fassung, wie sie später auf der Seite aussieht — gerendert mit derselben Funktion wie die echte Seite. Korrigieren kann man schon dort, danach im Feld sowieso. „Ersetzen" überschreibt, „Anhängen" ergänzt, gespeichert wird erst mit „Speichern".
- 🧭 Wer das Datenschutz-PDF versehentlich ins Impressum-Feld lädt oder ein englisches PDF ins deutsche Feld, bekommt einen Hinweis — aufgehalten wird er nicht.

## 0.10.35
- 🗓️ **Das Besucher-Archiv behält jetzt standardmäßig einen Monat statt zwölf.** Wer länger auswerten will, stellt `visit_file_keep` einfach höher — bestehende Einstellungen bleiben unverändert.

## 0.10.34
- 🧭 **Neuer Reiter „Explorer": das Besucher-Archiv wird lesbar.** Jeder Aufruf wandert bisher in eine CSV-Datei je Monat — vollständig, aber als Tabellenblatt mit tausenden Zeilen praktisch nicht zu gebrauchen. Der Explorer liest dieselben Dateien und macht daraus vier Ansichten, ohne dass jemand die CSV noch öffnen muss.
- 👣 **Man sieht jetzt den Weg, nicht nur den Klick.** Aufrufe derselben Adresse mit derselben Browserkennung, höchstens 30 Minuten auseinander, gelten als eine Sitzung. Ein Klick auf „Weg ansehen" öffnet die Zeitleiste: Startseite → Blog → welcher Beitrag → wie lange dort, Schritt für Schritt. Statt `/blog/cdef03b01404` steht der Beitragstitel da.
- 🚪 **Wo Besucher ankommen und wo sie abspringen.** Häufigste Einstiegs- und Ausstiegsseiten, die häufigsten Seitenfolgen und die Absprungrate — also der Anteil der Besuche, die nach einer einzigen Seite endeten.
- 🕓 **Wann sie kommen**, als Raster aus Wochentag und Stunde, und **wer wiederkommt**: gleiche Adresse und gleicher Browser an mindestens zwei verschiedenen Tagen, mit der Zahl der Besuche und der meistbesuchten Seite.
- 🤖 Suchmaschinen-Bots bleiben standardmäßig draußen — ein einziger Googlebot-Durchlauf würde sonst die Wege-Tabelle und die Absprungrate übernehmen. Ein Knopf schaltet sie dazu.
- 🔌 **Das Archiv lässt sich jetzt aus dem Admin einschalten.** Bisher ging das nur über die Add-on-Option `visit_file_log`; wer sie nicht kannte, hatte einen leeren Reiter und keinen Hinweis. Der Explorer erklärt den Zustand jetzt und bietet einen Knopf. Die Add-on-Option funktioniert unverändert weiter und hat Vorrang. Wird das Archiv wieder ausgeschaltet, bleiben die bereits aufgezeichneten Monate durchsuchbar — mit einem Hinweis, dass nichts mehr dazukommt.
- ⚙️ Unter der Haube: das Auswerten steckt in einem eigenen Modul (`visitexplorer.py`) mit 58 Tests. Große Dateien werden zeilensparsam gelesen und je Monat zwischengespeichert, damit der Reiter auch bei sechsstelligen Zeilenzahlen zügig aufgeht.

## 0.10.33
- 🔎 **Die Besucherliste lässt sich jetzt filtern.** Bisher standen echte Besucher und Suchmaschinen-Crawler bunt gemischt untereinander, und wer nur wissen wollte „wer war heute neu da?", musste die Abzeichen von Hand durchsuchen. Über der Tabelle sitzen jetzt drei Knöpfe: „Alle", „Nur Neu" und „Nur Bots".
- 🔢 Daneben steht, wie viele Zeilen der Filter übrig lässt (z. B. `7 / 50`); passt keine, sagt die Tabelle das statt leer zu bleiben. Der Filter arbeitet rein im Browser — kein Neuladen, keine zusätzliche Abfrage.

## 0.10.32
- 🖼️ **Geteilte Links zeigen jetzt wieder ein Bild.** In WhatsApp, Discord, Slack oder X kam nur ein grauer Kasten mit Text an: die Vorschaubild-Adresse war ein Pfad ohne Domain, und diese Dienste holen das Bild von außen — dort gibt es nichts, woran ein `/uploads/…` hängen könnte. Alle Vorschaubilder werden jetzt mit voller Adresse gemeldet.
- 🔗 Dazu kommen die bisher ganz fehlenden Angaben: die Adresse der Seite selbst, der Seitentyp, der Seitenname, die Sprache und eine eigene Karte für X. Ohne eigenes Bild springt das Profilbild ein — eine Karte mit Absender ist besser als keine.
- 🌍 **Die Sitemap nennt jetzt beide Sprachfassungen.** Die englische Fassung unter `?lang=en` stand nirgends in der Sitemap und wurde entsprechend selten gefunden. Jede gemeldete Adresse führt jetzt ihre Sprachvarianten mit auf.
- 📇 **Ausführlichere strukturierte Daten.** Blog-Beiträge, Bibliothek und Reisetage melden zusätzlich Bild, Beschreibung, Sprache und die zugehörige Adresse; Projektseiten hatten bisher gar keine und beschreiben sich jetzt als Quellcode-Projekt samt Repository und Programmiersprache.

## 0.10.31
- 🧭 **Der System-Reiter hat jetzt auch eine Sprungleiste.** Elf Bereiche untereinander — von der Zwei-Faktor-Anmeldung über Backups und Dateien bis zu den Sensoren — hießen bisher: scrollen und suchen. Oben im Reiter steht jetzt dieselbe Leiste wie im KI-Reiter, ein Klick springt hin.
- 📌 Sie klebt beim Scrollen unter der Kopfzeile, der Bereich, in dem man gerade steht, hebt sich hervor. Bei aufklappbaren Bereichen („Dateien", „Alt-Texte") steht die reine Überschrift im Chip, ohne Pfeil und Zähler.
- ♻️ Unter der Haube gibt es die Leiste nur noch einmal statt zweimal: Ein Reiter bekommt sie, indem seine Bereiche mit `data-jump-panel` markiert werden.

## 0.10.30
- 🎯 **Die Sprungleiste markierte nach dem Sprung den falschen Bereich.** Ein Klick auf „Bild-Studio" scrollte richtig hin, die Hervorhebung blieb aber einen Chip weiter links stehen. Die Höhe der Leiste war fest angenommen statt gemessen — der angesprungene Bereich kam damit ein paar Pixel unterhalb der Linie zu stehen, an der die Leiste den aktuellen Abschnitt ablieste.
- 🔲 **Kein greller Kasten mehr um den geklickten Knopf.** Der Fokusring des Browsers blieb nach dem Sprung liegen. Bei Bedienung per Tastatur ist er weiterhin da, jetzt in den Farben der Oberfläche.
- ⬇️ Der letzte Bereich („Übersetzen") lässt sich jetzt auch markieren — am Seitenende kann er nicht mehr bis unter die Leiste geschoben werden, das gilt nun trotzdem als angekommen.

## 0.10.29
- 🧭 **Der KI-Reiter hat eine Sprungleiste bekommen.** Sechs Bereiche untereinander — Einstellungen, Verbrauch, Bild-Studio, Logo-Designer, Text-Studio, Übersetzen — hießen bisher: scrollen und suchen. Oben im Reiter steht jetzt eine Leiste mit allen sechs, ein Klick springt hin.
- 📌 Die Leiste klebt beim Scrollen unter der Kopfzeile, ist also auch mitten im Bild-Studio noch da. Der Bereich, in dem man gerade steht, hebt sich hervor.
- 📱 Funktioniert per Fingertipp genauso wie mit der Maus. Bereiche, die ohne Gemini-Schlüssel ausgeblendet sind, fehlen auch in der Leiste; die Beschriftungen stammen aus den Überschriften und sind damit automatisch in beiden Sprachen richtig.

## 0.10.28
- 💸 **„Für dieses Modell ist kein Preis hinterlegt" stand da, obwohl Preise gepflegt waren.** Die Kostenschätzung im Bild-Studio und beim Text lief los, bevor die Modell-Auswahlfelder gefüllt waren — die Modellliste kommt von Google und braucht länger als der Verbrauch aus der eigenen Datei. Ohne gewähltes Modell fand die Schätzung erwartungsgemäß keinen Preis und meldete das auch. Erst „Speichern" in den Preisen ließ sie erneut rechnen, deshalb erschien der Betrag genau dann.
- ✅ Die Schätzung rechnet jetzt zusätzlich, sobald die Modelle stehen, und schreibt gar nichts, solange noch kein Modell gewählt ist.

## 0.10.27
- 📐 **Die Bibliothek auf der Startseite lässt sich jetzt schmaler stellen.** Die großen Bildkarten nahmen bislang gut die halbe Bildschirmhöhe ein, ohne Alternative. Im Tab *Bibliothek* steht nun **Darstellung auf der Startseite** mit fünf Möglichkeiten:
  - **Große Karten (Karussell)** — wie bisher, bleibt eingestellt.
  - **Bildkacheln mit Titel im Bild** — der Titel liegt auf dem Bild statt darunter; halbe Höhe, das Bild bleibt groß.
  - **Kleine Karten mit Bild links** — Karte quer, Vorschaubild neben dem Titel.
  - **Liste** — kein Karussell mehr: eine Zeile je Eintrag, alle auf einen Blick, ohne seitliches Scrollen.
  - **Klappzeile** — nur noch eine Zeile mit Name und Anzahl; das Karussell öffnet sich auf Klick.
- 🔎 Schlagwort-Leiste, „Zur Übersicht →" und der Mitglieder-Schutz arbeiten in allen fünf Varianten gleich. Die Einstellung gilt **nur für den Anriss auf der Startseite**, die Übersicht unter `/bibliothek` bleibt unverändert.

## 0.10.26
- 📏 **Auswahlfelder und Knöpfe stehen wieder auf einer Linie.** Ein Knopf bringt 16 px Abstand nach oben mit — gedacht für Knöpfe **unter** einem Formular. Steht er neben einem Feld, schob dieser Abstand die ganze Zeile nach unten, und die Nachbarspalte lag höher. Am deutlichsten im neuen Übersetzen-Bereich („Eintrag" und „Feld" versetzt), aber dieselbe Schieflage steckte in jeder Zeile mit einem großen Knopf — Prompt speichern, Entwurf speichern, Überarbeiten, Text ins Studio holen.
- ↔️ Auswahlfelder in solchen Zeilen füllen jetzt die freie Breite, statt sich auf ihren Inhalt zu schrumpfen, und der Knopf daneben bricht nicht mehr in zwei Zeilen um.

## 0.10.25
- 🩹 **Übersetzen lud nur die Überschrift.** Die Feldauswahl stand nach dem Wählen eines Eintrags auf „Titel" — der ersten Option — und „Laden" holte folgerichtig nur die Überschrift. Vorbelegt ist jetzt der **Fließtext**; Titel und SEO-Beschreibung bleiben in derselben Auswahl.
- 👀 **Eintrag und Feld stehen jetzt nebeneinander, jedes mit eigener Beschriftung.** Vorher hingen beide Auswahlfelder ohne Unterscheidung in einer Zeile, und dass es überhaupt eine Feldauswahl gibt, war leicht zu übersehen. Bei „freie Eingabe" verschwindet sie ganz.

## 0.10.24
- 🌐 **Eigener Übersetzen-Bereich im KI-Tab.** Die 🌐-Knöpfe in den Formularen konnten immer nur DE→EN und immer nur ihr eigenes Formular. Neu: **freier Text** oder ein **vorhandener Eintrag** als Quelle — Blogbeitrag, Projekt, Bibliothek-Eintrag oder Seite, dazu das Feld (Titel, SEO-Beschreibung, Text …). „Laden" holt die Fassung in der Ausgangssprache, also bei „Englisch → Deutsch" die englische.
- ↔️ **Beide Richtungen**, DE→EN und EN→DE, und **„⇅ Richtung tauschen"** dreht Richtung und Texte gleich mit — praktisch für die Gegenprobe.
- 🔒 **Zurückgeschrieben wird nichts**: das Ergebnis steht zum Kopieren da, das Original bleibt unangetastet. Für das direkte Füllen im Beitrag gibt es weiterhin den 🌐-Knopf im jeweiligen Formular.
- 🆓 Der Bereich ist **auch ohne Gemini-Schlüssel sichtbar** — MyMemory braucht keinen. Welcher Anbieter gerade übersetzt, steht dabei; mit Gemini zählt jeder Durchgang aufs Textkontingent. Höchstens 20.000 Zeichen am Stück.

## 0.10.23
- 📂 **Auch „Dateien" im Tab System klappt jetzt zusammen.** Bei 91 Bildern war der Abschnitt der mit Abstand längste des Tabs. Stehen bleibt eine Zeile mit der Bilanz — „91 Bilder, 4 PDFs" —, ein Klick auf die Überschrift öffnet ihn.
- ⚡ Die Kacheln werden **erst beim Aufklappen gebaut**. Vorher lud jeder Besuch des Tabs alle Vorschaubilder mit, auch wenn man wegen etwas ganz anderem dort war.

## 0.10.22
- 📂 **Der Alternativtext-Bereich klappt zusammen.** Bei vielen Bildern schob er den Tab System endlos in die Länge. Stehen bleibt eine Zeile mit Überschrift und Zähler — „34 Bilder, davon 12 ohne Text" —, ein Klick öffnet den Editor. Zugeklappt werden die Zeilen samt Vorschaubildern gar nicht erst gebaut.
- 🔔 **Rückmeldung im Banner wie im KI-Tab.** Der KI-Knopf war bisher stumm: klicken, warten, hoffen. Jetzt meldet das Banner oben „Alternativtext wird erzeugt …", danach „steht im Feld — noch speichern", und beim Sammellauf den Fortschritt „Bild 3 von 12 …". Fehler stehen ebenfalls dort statt in einer kurzen Einblendung — mit Grund und länger lesbar.
- 🧯 Bricht der Sammellauf ab (etwa am Stundenlimit), bleibt die Fehlermeldung stehen und **das bis dahin Erzeugte wird trotzdem gespeichert**.

## 0.10.21
- 🏷️ **Alternativtexte für Bilder — bisher hatte MyPage gar keine.** Jedes hochgeladene Bild ging ohne `alt` nach draußen: für Screenreader nicht vorhanden, für Suchmaschinen stumm. Im Tab **System** steht unter dem Datei-Browser jetzt je Bild ein Feld für Deutsch und Englisch; standardmäßig sind nur die Bilder ohne Text eingeblendet.
- 🔗 **Der Text hängt an der Datei, nicht am Beitrag** — dasselbe Bild zeigt in Beitrag, Projekt und Bibliothek dasselbe. Er wirkt bei Titelbildern und Galerien in Beiträgen, Projekten, Bibliothek, Reiseblog und auf der Startseite. In Markdown füllt er nur leere Klammern: `![](…)` bekommt ihn, `![eigener Text](…)` behält deinen. Fehlt die gewünschte Sprache, gilt die andere.
- ✦ **Mit Gemini erzeugen:** je Bild ein KI-Knopf, dazu „Alle fehlenden erzeugen" (der Reihe nach, wegen des Stundenlimits). Der Vorschlag landet erst im Feld und wird mit „Speichern" übernommen — ein danebengegangener lässt sich vorher ändern. Der Prompt hält die Texte kurz und sachlich: keine Einleitung wie „Bild von", keine Vermutungen über Namen oder Orte.
- 🗄️ Gespeichert in `uploads_meta.json`, **im Backup und in der Wiederherstellung enthalten**. Wird ein Bild gelöscht oder weggeräumt, verschwindet sein Alternativtext mit. Umgekehrt schützt ein Alternativtext eine Datei **nicht** vor dem Aufräumen — sonst fände „Ungenutzte Bilder aufräumen" nie wieder eine Waise.

## 0.10.20
- 📥 **Vorhandene Texte lassen sich ins Studio holen.** Bisher ging es nur in eine Richtung: erzeugen und übernehmen. Wer einen alten Beitrag überarbeiten, ihm die englische Fassung nachziehen oder eine SEO-Beschreibung nachtragen wollte, musste kopieren. Die Auswahl oben im Text-Studio listet **alle Blogbeiträge, Projekte und Bibliothek-Einträge**; „Laden" füllt die Ergebnisfelder, Textart und Sprachwahl stellen sich passend ein.
- 🔒 **Das Original bleibt unangetastet.** Zurückgeschrieben wird erst über „Übernehmen", und dabei entsteht ein neuer Eintrag — der alte wird nicht ersetzt. Ein geöffneter Entwurf wird beim Laden gelöst, damit Speichern nichts Fremdes überschreibt; „↶ Vorherige Fassung" macht das Laden rückgängig.
- ⚠️ Nicht ganz verlustfrei: ein **Projekt hat nur einen Titel** für beide Sprachen, der steht danach in beiden Titelfeldern.

## 0.10.19
- 💾 **Prompt-Bibliothek im Bild-Studio.** Das Text-Studio kann Entwürfe speichern, das Bild-Studio konnte es nicht — ein mühsam zurechtgefeilter Prompt war nach dem Neuladen weg. **„Prompt speichern"** legt Beschreibung, Anzahl, Seitenverhältnis und Vorlagenbild unter einem Namen ab, **„📂 Übernehmen"** holt alles zurück ins Studio. Ohne Namen werden die ersten Wörter genommen; derselbe Name überschreibt den Eintrag, statt eine zweite Zeile anzulegen.
- 🗄️ Gespeichert wird in einer eigenen Datei `ai_prompts.json` im Add-on-Konfigurationsordner, höchstens 100 Einträge, **im Backup und in der Wiederherstellung enthalten**.
- 🧹 **Ein in der Bibliothek hinterlegtes Vorlagenbild gilt als benutzt** und wird von „Speicher aufräumen" nicht mehr als verwaist gelöscht.

## 0.10.18
- 💰 **Was der nächste Lauf kostet, steht jetzt unter dem Knopf.** Bisher sah man den Preis erst hinterher im Verbrauchs-Bereich. Bild-Studio und Logo-Designer zeigen „≈ 0,16 $ für 4 Bilder", das Text-Studio eine Schätzung samt genannter Annahme („bei rund 800 Wörtern Ausgabe") — abgerechnet wird nach Tokens, die vorher niemand kennt, und eine nackte Zahl wäre hier eine erfundene.
- 🔁 Die Anzeige rechnet **live** mit: Länge, Sprachen, Thema, Modellwechsel und Bildanzahl schlagen sofort durch. Gerechnet wird mit denselben Preisen wie im Verbrauchs-Bereich, eigene Werte schlagen die Vorgaben. Ist für ein Modell kein Preis hinterlegt, steht dort der Hinweis statt einer Zahl.

## 0.10.17
- 📐 **Seitenverhältnis steht jetzt im Bild-Studio**, direkt neben „Anzahl". Bisher lag es nur oben in den Einstellungen: zum Wechseln musste man hochscrollen und speichern, obwohl es bei jedem Lauf einzeln mitgeschickt wird. Beide Felder zeigen denselben Wert und ziehen einander nach; dauerhaft gespeichert wird er weiterhin nur oben.
- ↻ **„Variation" an gespeicherten Bildern.** Ein Klick setzt das Bild als Vorlage und startet sofort einen neuen Lauf mit derselben Beschreibung — statt „Als Vorlage", hochscrollen, „Erzeugen". Nur an gespeicherten Bildern, ein Entwurf hat noch keine taugliche Adresse.
- ↶ **„Vorherige Fassung" im Text-Studio.** Ein zweiter Lauf, eine Überarbeitung oder ein geöffneter Entwurf haben die Felder bisher still überschrieben. Der Knopf holt den Stand davor zurück und führt mit demselben Klick wieder vorwärts. Eine Stufe, nur in der geöffneten Seite — nichts wird gespeichert.
- 🔎 **Suche und Sortierung in der Entwurfsliste.** Ab fünf Entwürfen erscheinen ein Suchfeld (Name und Textart) und die Sortierung nach neueste / älteste / Name A–Z. Reine Anzeige, ohne weiteren Aufruf.

## 0.10.16
- 🗂️ **Übernehmen richtet sich jetzt nach der Textart.** Das Studio kennt fünf Textarten, konnte das Ergebnis aber nur an den Blog weiterreichen — eine Projektbeschreibung musste man von Hand hinüberkopieren. Neu: **„Als Projekt übernehmen"** (SEO-Beschreibung wird Kurzbeschreibung, Fließtext die lange, unveröffentlicht), **„Als Bibliothek-Eintrag übernehmen"** (unsichtbar geschaltet) und bei „nur SEO" **„In die Website-SEO übernehmen"**, das die Beschreibung in beide Felder im Design-Tab einträgt und dorthin springt — gespeichert wird sie dort mit „Speichern". Der Weg zum Blogbeitrag bleibt immer offen, veröffentlicht wird auf keinem Weg automatisch.
- ✂️ **Überarbeiten statt neu erzeugen.** Bisher gab es nur „nochmal", und das warf jede Handarbeit im Formular weg. Unter dem Ergebnis stehen jetzt **„Kürzer"**, **„Länger"**, **„Feinschliff"** und ein freies Feld für einen eigenen Änderungswunsch. Der vorhandene Text geht mit in die Anfrage und kommt vollständig überarbeitet zurück.
- 🇩🇪 **Eine einzelne Sprache überarbeiten.** Die Auswahl „Beide / Nur Deutsch / Nur Englisch" erzeugt nur die gewählte Fassung neu; die andere bleibt unangetastet — ein Korrekturlauf kostet damit die Hälfte. Maßgeblich ist, was wirklich in den Feldern steht: ohne englischen Text gibt es auch nichts auf Englisch zu kürzen.
- 📌 **„Immer beachten" — Dauervorgaben für jeden Text.** Ein Feld in den KI-Einstellungen (bis 800 Zeichen), dessen Inhalt bei jedem Textlauf mitgeht, auch beim Überarbeiten: „Leser duzen", „keine Emojis", „Produktname immer als MyPage schreiben". Leer lassen schaltet es ab.

## 0.10.15
- 📁 **Vorhandene Logo-Sätze klappen jetzt zusammen.** Jeder Satz zeigte alle Vorschaubilder auf einmal — bei mehreren Sätzen war der Logo-Designer damit endlos lang. Zu sehen ist nun je Satz eine Zeile mit Name, Dateizahl und den Knöpfen „Alle als ZIP", „Größen neu rechnen" und „Löschen"; ein Klick auf den Namen zeigt die Dateien, ein zweiter versteckt sie wieder.
- 🔓 **Frisch gespeicherte, eingelesene und neu gerechnete Sätze klappen von selbst auf** — das Ergebnis will man sofort sehen. Welche Sätze offen sind, bleibt auch dann erhalten, wenn sich die Liste zwischendurch neu aufbaut.

## 0.10.14
- ↺ **„Zurücksetzen" im KI-Tab — in allen drei Studios.** Wer einen gespeicherten Entwurf geöffnet hatte und danach etwas Neues anfangen wollte, kam bisher nur über das Neuladen der Seite (Strg+R) zu leeren Feldern zurück. Der neue Knopf steht jeweils direkt neben „Erzeugen".
- 📝 **Text-Studio:** leert Thema, Titel, SEO-Beschreibung, beide Textfassungen, Schlagwörter und den Entwurfsnamen und stellt Textart, Tonfall, Länge, Sprachen und Schreibweise auf die Vorgaben zurück. Ein geöffneter Entwurf wird gelöst, damit das nächste Speichern nicht den alten Eintrag überschreibt.
- 🖼️ **Bild-Studio:** leert Beschreibung, Anzahl und Vorlagenbild. 🏷️ **Logo-Designer:** zusätzlich Name, freies Maß, Zielformate und Freistellen zurück auf den Ausgangszustand.
- 🔒 **Gelöscht wird dabei nichts** — gespeicherte Entwürfe, die erzeugten Bilder im Ergebnis-Streifen und fertige Logo-Sätze bleiben stehen. Stehen noch Eingaben im Formular, fragt der Knopf vorher nach.

## 0.10.13
- 💾 **Das Text-Studio kann Entwürfe speichern.** Bisher lebte ein erzeugter Text nur im Formular: ein zweiter Durchgang, ein Tabwechsel oder das Neuladen der Seite haben ihn ersatzlos verworfen — bezahlt war der Aufruf trotzdem. Neu unter dem Ergebnis: **„💾 Entwurf speichern"** mit Namensfeld (leer = der Titel wird genommen) und darunter die Liste **„Gespeicherte Entwürfe"** mit Textart, Sprachen, Zeichenzahl und Datum. **„Öffnen"** holt alles zurück ins Studio, **„Löschen"** entfernt den Eintrag.
- 🔁 **Mitgespeichert werden auch die Eingaben** — Thema, Textart, Tonfall, Länge, Sprachen und die Wahl „eigenständig schreiben / übersetzen". Ein geöffneter Entwurf lässt sich damit ohne Abtippen neu erzeugen, etwa mit einem anderen Modell oder Tonfall.
- ♻️ Solange ein Entwurf geöffnet ist, **überschreibt** Speichern genau diesen Eintrag, statt bei jedem Klick eine weitere Kopie anzulegen; der Merker „geöffnet" steht in der Liste. **„✕ Lösen"** beendet die Verbindung — danach entsteht beim nächsten Speichern ein neuer Eintrag.
- 🗄️ Entwürfe liegen in einer **eigenen Datei** `ai_drafts.json` im Add-on-Konfigurationsordner (nicht in `site.json`, die bei jedem Admin-Speichern komplett neu geschrieben wird) und sind **im Backup und in der Wiederherstellung enthalten**. Höchstens 200 Entwürfe, danach fällt der jeweils älteste heraus. Öffentlich wird davon nichts: ein Entwurf erscheint weder im Blog noch in Suche oder Feed, bis er über „Als Blogbeitrag übernehmen" ein Beitrag wird und dort veröffentlicht wird.

## 0.10.12
- 🛡️ **Dieselbe CodeQL-Meldung, dritter Anlauf — jetzt ohne Umweg.** Der Fehlercode des Preiskatalogs gilt als aus Googles Antwort stammend, und die Markierung überlebt jede Weiterverarbeitung: weder das Nachschlagen im Wörterbuch (0.10.10) noch das Holen aus einer Konstantenliste (0.10.11) hat sie abgestreift. Jetzt wird gar kein Wert mehr übergeben, sondern die Meldung ausgewählt — im Log steht nur noch fester Text („Abrechnung im Google-Projekt nicht aktiviert", „Schlüssel zurückgewiesen", „kein passender Dienst im Katalog"). Aussagekräftiger als der Code ist es obendrein. Code und Klartextgrund bekommt der Admin unverändert in der Antwort.

## 0.10.11
- 🛡️ **Nachtrag zu 0.10.10:** Eine der fünf CodeQL-Meldungen kam wieder — der Fehlercode des Preiskatalogs steht selbst unter Verdacht. Er entsteht durch Nachschlagen mit einem Schlüssel aus Googles Antwort, und die kam auf eine Anfrage mit dem Abrechnungs-Schlüssel; damit gilt auch das Nachschlage-Ergebnis als aus der Antwort stammend, obwohl es nur eines von vier festen Wörtern sein kann. Der Code wird jetzt vor dem Loggen aus einer festen Liste geholt statt aus der Variablen — nachweislich eine Konstante, und ein unbekannter Code landet als `unbekannt` im Log statt ungeprüft.

## 0.10.10
- 🛡️ **Fünf CodeQL-Meldungen behoben.**
  - **Pfad aus einem Anfragewert (2×, `py/path-injection`):** Die Spielregeln wurden aus `game_<spiel>_rules_<sprache>.md` zusammengesetzt, und die Sprache kommt seit 0.10.9 auch aus `?lang=` in der Adresszeile — also direkt vom Aufrufer in einen Dateinamen. Die Sprache wird jetzt auf eines von zwei festen Kürzeln zurückgeführt, bevor sie einen Pfad berührt, und der Pfad zusätzlich über `safe_join` gebaut. Ein Wert wie `?lang=../../etc/passwd` landet damit auf den deutschen Regeln statt irgendwo im Dateisystem.
  - **Antwortdaten des Abrechnungs-Katalogs im Log (3×, `py/clear-text-logging-sensitive-data`):** Der Abruf der Google-Preise geht mit dem Abrechnungs-Schlüssel raus; alles, was zurückkommt, gilt damit als schutzbedürftig. Aus dem Log fliegen die gelesenen Dienstnamen und Googles Klartext-Begründung. Zu sehen ist beides weiterhin — es steht im Preise-Bereich des Admin, wo es hingehört, statt in einer Datei, die beim Support-Fall mitgeschickt wird.
- Am Verhalten ändert sich nichts: Spielregeln laden weiter in beiden Sprachen (alle neun Spiele geprüft), und die Preisabfrage meldet Fehler unverändert im Admin.

## 0.10.9
- 🌍 **Suchmaschinen bekamen auf einer deutschen Seite die englische Fassung.** Ohne Sprach-Cookie entschied bisher die Kopfzeile `Accept-Language` — und Googlebot schickt keine. Der Rückfall lautete `en`, also sah Google `<html lang="en">`, englischen Titel und englische Beschreibung, und bewertete die Seite entsprechend für deutsche Suchanfragen. Neu: **Standardsprache der Website** unter *Design* (Vorgabe **Deutsch**). Die Reihenfolge lautet jetzt `?lang=` → Cookie → Einstellung; die Browser-Einstellung entscheidet nur noch, wenn die Einstellung ausdrücklich auf *Automatisch* steht.
  - Besucher schalten weiter über die Sprachumschaltung um, und die Wahl bleibt im Cookie gespeichert. Wer das alte Verhalten will, stellt *Automatisch* ein — dann bleibt aber der Suchmaschinen-Nachteil.
- 🔗 **`<link rel="canonical">` gab es auf keiner einzigen Seite.** Jetzt auf allen indexierbaren öffentlichen Seiten, **ohne Filter- und Suchparameter**: `/blog`, `/blog?tag=x` und `/blog?q=y` melden alle `/blog` als die eine richtige Adresse, statt die Signale auf drei fast gleiche Seiten zu verteilen.
- 🈯 **`hreflang`-Angaben** verbinden die deutsche und die englische Fassung jeder Seite (`?lang=de` / `?lang=en`, dazu `x-default`). Damit ist beiden Fassungen eine feste Adresse zugeordnet — vorher gab es überhaupt keine, unter der sich eine bestimmte Sprache verlässlich abrufen ließ.
- 🧊 **`Vary: Cookie` und `Content-Language` fehlten.** Ohne `Vary` darf jeder Zwischenspeicher — nginx, Cloudflare, ein Firmen-Proxy — die erste Fassung, die durch ihn hindurchgeht, für alle festhalten. Bei zwei Sprachen auf derselben Adresse hieß das: kommt der Suchmaschinen-Roboter zuerst, sehen danach auch Besucher dessen Fassung. Steht die Standardsprache auf *Automatisch*, kommt zusätzlich `Vary: Accept-Language` dazu.
- Hinweis zu „Gefunden – zurzeit nicht indexiert" in der Search Console: Das heißt, dass Google die Adresse kennt, aber noch nicht abgerufen hat — eine Entscheidung von Google, kein Fehler der Seite. Die Punkte oben nehmen ihr die technischen Gründe; erzwingen lässt sich die Indexierung nur über *URL-Prüfung → Indexierung beantragen*. Am meisten bringt das für `/blog`, weil erst diese Seite alle Beiträge verlinkt.

## 0.10.8
- 🔒 **Mitglieder-only-Beiträge standen ungefiltert im RSS-Feed.** Der Feed prüfte die Sperre gar nicht und lieferte jedem 300 Zeichen des Textes — bei kurzen Beiträgen also alles. Die Website zeigt Gästen an derselben Stelle höchstens die *halbe* Textlänge. Jetzt stehen gesperrte Beiträge, Reisen und Bibliothek-Einträge mit Titel und Adresse im Feed, aber ohne Text und ohne Bild; an der Stelle des Anrisses steht der Hinweis auf die Anmeldung.
- 🐛 **`&` erschien im Feed als `&amp;`.** Der Text wurde zweimal maskiert: einmal beim Markdown-Rendern, einmal beim Zusammenbauen des XML. Aus „Rum & Cola" wurde im Reader wörtlich „Rum &amp;amp; Cola". Betraf auch die **Meta-Descriptions** der Seiten — dieselbe Hilfsfunktion, derselbe Fehler.
- 🐛 **Spitze Klammern im Text verschwanden.** Der Ausdruck zum Entfernen der HTML-Tags fraß alles zwischen `<` und `>`; aus „Platzhalter `<Name>` einsetzen" wurde „Platzhalter einsetzen". Jetzt werden nur die Tags entfernt, die tatsächlich aus dem Markdown stammen.
- 📰 **Der Feed enthält jetzt Reisetage** — bisher nur Blogbeiträge. Projekte und Bibliothek-Einträge lassen sich unter *Design* einzeln zuschalten; sie ändern sich selten und würden den Feed beim Einschalten einmalig mit Altbestand fluten. Projekte erscheinen nur mit Detailseite und ohne Datum, also am Ende.
- 🖼️ **Volltext, Bild und Schlagwörter im Feed.** Neu je Eintrag: `<content:encoded>` mit dem ganzen Beitrag (Bild- und Link-Adressen absolut), `<enclosure>` mit dem Titelbild und `<category>` je Schlagwort. Statt eines mitten im Wort abgeschnittenen Anrisses steht jetzt die gepflegte SEO-Beschreibung im `<description>`, sonst ein an der Wortgrenze gekürzter Auszug.
- 🌍 **Die Feed-Sprache ist einstellbar** (*Design → Sprache des RSS-Feeds*) statt vom Browser des Abrufers abzuhängen. Ein Feed-Leser holt dieselbe Adresse für alle seine Nutzer und schickt meist gar keine Sprachkennung — bisher entschied das den Inhalt. Die andere Fassung gibt es unter `/feed.xml?lang=en`.
- 🕛 **Zeitstempel auf 12:00 UTC** statt Mitternacht: bei `00:00` stand ein Beitrag für jeden Leser westlich von Greenwich unter dem **Vortag**. Mehrere Einträge desselben Tages werden um je eine Minute versetzt, damit ihre Reihenfolge im Reader feststeht.
- ⚡ **`ETag` und `Cache-Control`**: ein unveränderter Feed kommt als `304` zurück statt jedes Mal komplett.
- 📭 **Ohne Beiträge liefert der Feed einen gültigen leeren Feed statt 404.** Ein 404 heißt für einen Reader „kaputt", und manche tragen einen so gemeldeten Feed dauerhaft aus. Aus demselben Grund ist der Feed jetzt **immer** im Seitenkopf verlinkt.
- Dazu die üblichen Kanal-Angaben, die bisher fehlten: `<language>`, `<lastBuildDate>`, `<atom:link rel="self">`, `<generator>`, `<ttl>`, Kanal-Logo und Herausgeber.

## 0.10.7
- 🎚️ **Ein abgeschaltetes Modul verschwindet jetzt auch aus dem Admin.** Stehen **Reiseblog** oder **Formulare** unter *Design → Module* auf NEIN, sind nicht mehr nur Abschnitt, Navi-Einträge und Seiten auf der Website weg — es verschwinden auch der **Reiter** und der **Abschnitt unter *Inhalte***. Bisher pflegte man dort weiter Inhalte, die nirgends ankamen, und der Schalter blieb für alles folgenlos, was man täglich sieht.
  - **Nichts wird gelöscht.** Reisen, Tage, Formulare und eingegangene Antworten bleiben gespeichert; auch **Position und Augen-Zustand** des Abschnitts bleiben erhalten und kommen beim Einschalten unverändert zurück.
  - Wer gerade auf einem Reiter steht, den er abschaltet, landet automatisch wieder im Design-Tab.
  - **Zum Vorbereiten muss der Schalter nicht aus:** ein Reisetag ohne „veröffentlichen" und ein Formular ohne „aktiv" gehen ohnehin nicht online. Die Hinweistexte an beiden Schaltern sagen das jetzt.
  - Zu beachten: **Werkseinstellung des Reiseblogs ist NEIN** — sein Reiter erscheint also erst, wenn er unter *Design → Module* eingeschaltet wird.

## 0.10.6
- 🏷️ **Logo-Designer im KI-Tab.** Erzeugt fertige Logo-Sätze in exakten Pixelmaßen: Home-Assistant-Add-on (`icon.png` 256×256, `logo.png` 250×100), PWA (`icon-192`, `icon-512`, `apple-touch-icon`), Favicon (`favicon.ico` mit 16/32/48 in einer Datei) und Link-Vorschaubild (`og-image.png` 1200×630). Dazu ein freies Maß von 16 bis 4096 px.
  - **Die Maße rechnet MyPage, nicht die KI.** Gemini kennt nur Seitenverhältnisse — der Entwurf entsteht quadratisch und wird je Ziel zugeschnitten und mittig eingepasst. Die Vorlage bleibt als `source.png` liegen, weitere Größen lassen sich später **ohne neuen KI-Aufruf** nachziehen.
  - **Eigener Ablageort:** `logos/<name>/` im Add-on-Konfigurationsordner, also direkt über den Share erreichbar — nicht bei den Uploads. Dort würde aus jedem Logo ein WebP mit höchstens 1600 px **und** eingebrannter KI-Kennzeichnung; beides macht ein Logo unbrauchbar. Die Herkunft steht stattdessen unsichtbar in den PNG-Textfeldern und in `prompt.txt`.
  - **Hintergrund freistellen** (Standard an, vier Stufen): entfernt den vom Bildrand aus zusammenhängenden einfarbigen Grund. Geschlossene Flächen im Motiv — das Auge eines Maskottchens, die Fläche in einem „O" — bleiben erhalten.
  - **Auch ohne Gemini-Schlüssel nutzbar:** „Eigenes Bild einlesen" schickt ein vorhandenes Bild durch dieselbe Aufbereitung. Damit lassen sich zu einem längst gezeichneten Icon die fehlenden Größen nachziehen. Ohne Schlüssel zeigt der KI-Tab nur noch dieses eine Panel.
  - Herausholen per Einzeldownload, als ZIP über den ganzen Satz — oder gar nicht, weil die Dateien ohnehin im Share-Ordner liegen. Logo-Sätze sind **Teil des Backups**.

## 0.10.5
- 💶 **Ausgaben stehen jetzt im Tagesbericht** — Kategorie, Zweck und Betrag als Aufstellung, darunter die Summe. Auf der Reise-Seite zusätzlich die Summe der ganzen Reise. Getrennt je Währung, nicht umgerechnet: ein geratener Wechselkurs wäre eine erfundene Zahl. Nur veröffentlichte Tage zählen mit — sonst stünde dort ein Betrag, den kein sichtbarer Tag erklärt.
  - Gesteuert vom vorhandenen Schalter **„Preise im Bericht nennen"** je Reise. Wer der KI verbietet, über Geld zu schreiben, will es auch nicht als Tabelle auf derselben Seite haben.
- 🌦️ **Die Auswahllisten sind übersetzt.** Wetter, Wind, Art des Erlebnisses, Empfehlung, Verkehrsmittel, Mahlzeit, Kategorie des Moments und der Ausgabe standen auf Englisch bisher **auf Deutsch** da — im Admin wie im Tagesbericht. Gespeichert wird weiterhin der deutsche Klartext, weil er Teil des Prompts ist; übersetzt wird nur die Beschriftung.
- 🖼️ **Eigene Bildunterschrift je Foto** im Wizard-Schritt *Fotos*. Sie schlägt die der KI — und ist der einzige Weg, ein Foto **ohne Hinweis** zu beschriften: für die schreibt die KI gar keine.
- 📋 **Formulare haben einen Abschnitt auf der Startseite.** Er lässt sich unter *Inhalte* einsortieren und ausblenden wie jeder andere. Steht er in der Navigationsleiste, entfallen dort die einzelnen Formular-Links — sonst stünde erst „Formulare" und daneben nochmal jedes einzelne.
- 🔧 **Der Schalter *Formulare* unter Design → Module wirkte nicht.** Er sollte die Formulare auf der Website ein- und ausblenden, wurde öffentlich aber nirgends abgefragt: die Seiten unter `/formular/…` blieben erreichbar und die Navi-Einträge stehen. Jetzt greift er — auch für das Absenden.
- ✳️ **Pflichtfelder im Reise-Wizard sind mit `*` gekennzeichnet** (Reisetag und Datum). Der Satz „Nur diese beiden Felder sind Pflicht" stand unter vier Feldern, ohne zu verraten, welche beiden gemeint waren.

## 0.10.4
- 🌍 **Der Reiseblog ist jetzt öffentlich sichtbar.** Drei neue Seiten: die Übersicht aller Reisen (`/reiseblog`), die Tage einer Reise (`/reiseblog/<reise>`) und der Tagesbericht selbst (`/reiseblog/<reise>/<tag>`) — aufgebaut wie die Bibliothek, mit Bildergalerie, Blättern zwischen den Tagen, SEO-Angaben und Druckansicht.
- 🔒 **Nichts steht ungefragt im Netz.** Ein Tag erscheint erst mit dem Haken **„Tag veröffentlichen"** im letzten Wizard-Schritt — und auch dann nur, wenn er einen Bericht hat. Eine freigegebene Seite ohne Text wäre eine Seite mit Datum und sonst nichts.
- 🏷️ **Reisen und Tage haben feste Adressen.** Die Adresse einer Reise lässt sich im Reise-Dialog frei wählen; leer gelassen wird sie aus dem Namen gebildet. Einmal vergeben bleibt sie bestehen, auch wenn die Reise später umbenannt wird — sonst führte jeder geteilte Link ins Leere.
- 👥 **Eine Reise kann auf Mitglieder beschränkt werden.** Die Sperre gilt für die ganze Reise: Titel und Anrisstexte bleiben sichtbar, die Berichte nicht. Eine Reise halb zu zeigen ergäbe eine Geschichte mit Löchern.
- 🏠 **Der Abschnitt auf der Startseite ist damit aktiv** — sichtbar, sobald der Reiseblog freigegeben ist und mindestens ein Tag veröffentlicht wurde. Position und Sichtbarkeit wie gehabt unter *Inhalte*.
- 🔎 **Sitemap, Volltextsuche, IndexNow und der statische Export** kennen den Reiseblog jetzt ebenfalls; Entwürfe bleiben in allen vier Fällen außen vor.
- 👁️ **Vorschau je Reisetag** im Reiter *Reiseblog* — zeigt auch noch nicht freigegebene Tage, damit man vor dem Veröffentlichen sieht, was tatsächlich herauskommt.
- 🖼️ **Bildunterschriften hingen am falschen Foto**, sobald ein Foto ohne Hinweis dazwischenlag: die KI schreibt nur zu Fotos **mit** Hinweis eine Unterschrift, zugeordnet wurde aber über die volle Fotoliste. Betrifft die Anzeige im Wizard und jetzt auch die öffentliche Galerie.
- Bei zweisprachigen Reisen lassen sich die Bildunterschriften jetzt in **beiden Sprachen** bearbeiten — vorher nur auf Deutsch.

## 0.10.3
- 🗂️ **Die Reiter *Reiseblog* und *Formulare* sind jetzt immer sichtbar.** Die Schalter unter Design steuern ab sofort die **Website**, nicht den Reiter — sonst liesse sich nichts vorbereiten, bevor der Bereich online geht.
- 🧭 **Formulare stehen jetzt ebenfalls unter *Inhalte*** und lassen sich dort einsortieren und ausblenden, genau wie der Reiseblog.
- 💾 **Ein gescheitertes Speichern im Reiseblog blieb unbemerkt.** Drei Stellen konnten still versagen und einen eingetippten Tag verlieren, während die Oberfläche nichts oder sogar „Gespeichert“ meldete:
  - Ein **Schreibfehler auf der Platte** wurde nur ins Log geschrieben, die Antwort lautete trotzdem „ok“. Jetzt meldet der Server einen Fehler.
  - Ein **Netzfehler** (Add-on gerade neu gestartet, WLAN weg) löste gar keine Meldung aus. Jetzt bleibt der Dialog offen, es erscheint eine rote Meldung, und der lokale Entwurf bleibt ausdrücklich liegen.
  - Eine **abgelaufene Anmeldung** sah aus wie ein beliebiger Fehler. Jetzt steht da, dass man sich neu anmelden und dann erneut speichern soll.
- Die Rückfrage nach einem gespeicherten Zwischenstand kommt nur noch, wenn der Entwurf überhaupt Inhalt hat.

## 0.10.2
- 🖥️ **Das Admin-Panel nutzt jetzt die Breite des Fensters.** Die Arbeitsfläche war auf 1100 px festgenagelt — auf einem breiten Bildschirm blieb links und rechts alles leer, während Tabellen, Kachelraster und der Reise-Wizard unnötig scrollten. Nach oben bei 1900 px gedeckelt, damit Textzeilen nicht unlesbar lang werden.
- Große Dialoge (Markdown-Editor, Reise-Wizard) wachsen mit bis 1400 px, normale Dialoge bis 760 px — jeweils höchstens 94 % der Fensterbreite, damit auf dem Handy nichts übersteht.

## 0.10.1
- ⚙️ **Reiseblog und Formulare lassen sich ab- und anschalten** (Design → Module). Ein Reiter, der zu einem ungenutzten Modul gehört, ist nur Ballast. Der Reiseblog startet **aus**, Formulare bleiben **an**, damit bestehende Installationen ihren Reiter behalten.
- 🧭 **Der Reiseblog lässt sich unter *Inhalte* einsortieren und ausblenden** wie jeder andere Abschnitt. Auf der Startseite erscheint er erst mit den öffentlichen Seiten — bis dahin wäre die Sprungmarke ein Verweis ins Leere.
- 📅 **Datumsfelder zeigen wieder einen Kalender.** Ohne `color-scheme` zeichnete der Browser Symbol und Auswahlfenster hell auf dunklem Grund — das Kalendersymbol war praktisch unsichtbar. Betrifft auch Beitragsdatum und Countdown.
- Das Sinnbild am Reiter *Reiseblog* ist weg.

## 0.10.0
- 🧳 **Neues Modul Reiseblog** (Tab *Reiseblog*). Unterwegs ein paar Stichpunkte erfassen — den Tagesbericht schreibt die KI daraus. Bewusst getrennt vom normalen Blog, mit eigenem Datenmodell und eigener Speicherung.
- **Wizard mit acht Schritten** statt eines langen Formulars: Tag & Ort, Wetter, Erlebnisse, Essen, Eindrücke, Momente & Ausgaben, Fotos & Notizen, Bericht. **Pflicht sind nur Tagesnummer und Datum.** Leere Felder tauchen im Prompt gar nicht erst auf — sonst stünde dort „Wetter: —“ und das Modell dichtet etwas dazu.
- **Schreibvorgaben je Reise** (Stil, Perspektive, Länge, Humor, Sprache, ob Preise, praktische Hinweise und Bewertungen genannt werden) — einmal einstellen, gilt für alle Tage.
- Erzeugt **Titel, Anrisstext, Fließtext, Schlagwörter und Bildunterschriften**, auf Wunsch **deutsch und englisch in einem Durchgang**. Alles danach frei editierbar.
- Die **vorherigen Reisetage** gehen als Kurzfassung mit in den Prompt, damit sich die Berichte nicht wiederholen.
- **Zwischenstand wird laufend lokal gesichert.** Erfasst wird das unterwegs im Hotel-WLAN; ein Verbindungsabbruch nach zwanzig Minuten Tippen soll die Eingabe nicht kosten.
- Eigene Datei **`travel.json`**, im Backup und in der Wiederherstellung enthalten. Wichtig dabei: **Aufräumen und Löschschutz lesen sie mit** — sonst hätte „Speicher aufräumen“ jedes Reisefoto für verwaist gehalten und gelöscht.
- Noch **nicht öffentlich sichtbar**: die Berichte entstehen und werden im Admin verwaltet, die öffentlichen Seiten folgen als nächster Schritt.

## 0.9.20
- 🔍 **Fehlgeschlagene KI-Anfragen sagen jetzt, woran es lag.** Im Add-on-Log stand der Grund längst (`PROHIBITED_CONTENT`, „enthielt kein Bild“), im Admin kam nur „Die Anfrage ist fehlgeschlagen“ an. Googles Abbruchgrund steht jetzt **in der Oberfläche**.
- Liefert Gemini statt eines Bildes eine **Erklärung im Text** — der häufigste Fall bei einer stillen Absage — wird sie angezeigt statt weggeworfen. Genau daran erkennt man, welches Wort in der Beschreibung gestört hat.
- Der Fall „200, aber kein Bild“ hatte in der Oberfläche **gar keine eigene Meldung** und fiel auf den allgemeinen Fehlertext zurück. Er hat jetzt einen: die Beschreibung wurde vermutlich als unzulässig eingestuft, ohne dass es als Ablehnung gemeldet wird.
- Das Log nennt zusätzlich `finish_reason` und `block_reason` — beide fehlten bisher genau in dem Zweig, in dem sie gebraucht werden.
- Gilt für **Bild-Studio, Text-Studio und den Knopf im Bibliothek-Editor**. Letzterer hatte eine eigene, kürzere Fehlerliste und kannte den Fall gar nicht.

## 0.9.19
- 🗂️ **Neuer Datei-Browser im Tab *System*.** Zeigt alle hochgeladenen **Bilder** und die **PDFs der Bibliothek** mit Datum, Größe und der Plakette „unbenutzt“. Bisher liess sich nur im Rutsch aufräumen — sehen, was da liegt, ging gar nicht.
- **Linksklick öffnet** die Datei in einem neuen Tab. PDFs erscheinen dabei inline (mit `sandbox` und `nosniff`); öffentlich bleiben sie weiterhin reine Downloads.
- **Rechtsklick löscht**, nach Nachfrage. Bewusst das Kontextmenü: ein Fehlklick in einem Raster aus hunderten Kacheln darf keine Datei kosten. Eingebundene Dateien bleiben geschützt.
- ✨ **Kontrollkästchen „Nur KI-erzeugte Bilder“** — im neuen Browser und im Medien-Browser hinter jedem „Bild wählen“. KI-Kacheln tragen zusätzlich ein Sternchen.

## 0.9.18
- 🚫 **Ein nicht mehr existierendes Modell meldet sich jetzt als solches.** Wer noch einen Modellnamen aus einer früheren Version gespeichert hatte, bekam bei jeder Anfrage nur „Die Anfrage ist fehlgeschlagen“ — obwohl Google klar mit 404 antwortet. Die Meldung nennt jetzt den Namen und verweist auf die Einstellungen.
- Im Auswahlfeld wird ein gespeichertes Modell, das Google **nicht listet**, als „nicht in Googles Liste“ gekennzeichnet. Wählbar bleibt es — die Live-Abfrage kann ausfallen, dann soll die eigene Einstellung nicht verlorengehen — aber es ist nun erkennbar.
- Hintergrund: die Vorgabeliste enthielt bis v0.9.12 geratene Namen (`gemini-3-pro`, `gemini-3-flash`). Wer einen davon gespeichert hat, muss im Tab *KI* einmal ein gültiges Modell wählen und speichern.

## 0.9.17
- 💸 **Die Preis-Abfrage zog Sondertarife heran.** Google führt Stapelverarbeitung, zwischengespeicherte Eingaben, feinabgestimmte Modelle und Recherche-Aufschläge als eigene Posten — MyPage löst nichts davon aus. Ein solcher Posten als Normaltarif ergab eine Summe, die zu niedrig ist und deshalb nicht auffällt (im Test: 0,05 statt 0,90 je Mio. Eingabe-Tokens). Diese Zeilen bleiben jetzt draußen.
- Bleiben mehrere Kandidaten übrig, **gewinnt der höchste**. Unter dem Normaltarif zu liegen ist der gefährliche Irrtum — eine zu hohe Summe fällt auf, eine zu niedrige nicht.
- **Bildmodelle werden nur noch über den Posten je Bild befüllt.** Vorher konnte ein Token-Posten daneben landen und nach dem Speichern **doppelt** zählen — einmal je Bild aus der Vorgabe, einmal je Token aus dem Abruf.

## 0.9.16
- 🐞 **Die Preis-Abfrage trug Unsinn ein.** Sie prüfte zuerst auf „image“ und hielt damit „Gemini 3 Flash **Image Input** Tokens“ — den Aufschlag für ein Bild als *Eingabe* — für den Preis eines erzeugten Bildes. Ergebnis: jedes Textmodell bekam einen Bildpreis, und bei Bildmodellen überschrieb der falsche Wert die brauchbare Vorgabe.
- Erkannt wird jetzt in der richtigen Reihenfolge: **Ausgabe vor Eingabe vor Bild**. Posten mit Bild-, Video- oder Audio-*Eingabe* bleiben ganz draußen — Google rechnet sie getrennt ab, und die Preistabelle bildet diese Dimension nicht ab. Sie als Textpreis zu buchen wäre schlicht falsch.
- Bei **Bildmodellen** landen die Ausgabe-Tokens jetzt als Ausgabepreis statt als Preis je Bild. Google rechnet dort in Tokens, und die Verbrauchszählung führt für diese Modelle ebenfalls Ausgabe-Tokens — das rechnet sich von selbst zusammen.
- Ein eingetragener Preis ersetzt die Vorgabe jetzt **nur in der jeweiligen Spalte**. Vorher verlor man mit einem einzelnen Eintrag die Vorgabewerte der anderen Spalten — das Ergebnis wäre eine zu niedrige Summe gewesen, die niemandem auffällt.
- Kommt derselbe Posten mehrfach vor (Google führt Stufen und Regionen getrennt), gilt der erste Treffer statt des zufällig letzten.

## 0.9.15
- 🔎 **Die Preis-Abfrage fand den Dienst nicht.** Sie verglich den Namen im Preiskatalog buchstabengetreu mit „Generative Language API“ — wie Google den Dienst dort nennt, ist aber nirgends zugesichert. Gesucht wird jetzt unscharf nach „generative language“ und „gemini“, und **alle** passenden Dienste werden durchsucht statt nur des ersten.
- **„Nichts gefunden“ war zweideutig** und stand sowohl für „Dienst nicht gefunden“ als auch für „Dienst gefunden, aber keine Posten-Bezeichnung passte“ — zwei völlig verschiedene Ursachen. Die Meldungen sind jetzt getrennt und nennen die Zahlen: wie viele Dienste gelesen wurden bzw. welche Dienste durchsucht und wie viele Posten gefunden wurden.
- Passt keine Bezeichnung, zeigt der Tab jetzt **einen Auszug der echten Posten-Namen** von Google. Daran lässt sich erkennen, wie Google die Modelle benennt — statt vor einem „nichts gefunden“ ohne Anhaltspunkt zu stehen.

## 0.9.14
- ⬇ **„Preise bei Google abfragen“ ist zurück — jetzt mit eigenem Schlüssel.** In v0.9.13 hatte ich den Knopf entfernt in der Annahme, der Preiskatalog von Google Cloud nehme nur OAuth. Das war falsch: er akzeptiert sehr wohl einen API-Schlüssel — nur nicht den aus AI Studio, denn der ist auf die Generative Language API beschränkt.
- Neue Option **`gemini_billing_key`**: ein zweiter Schlüssel aus einem Projekt, in dem die **Cloud Billing API** freigeschaltet ist. Ist er nicht gesetzt, bleibt der Knopf unsichtbar — er könnte ohne ihn nur scheitern.
- Die Dienstliste wird jetzt **vollständig durchgeblättert**. Vorher holte ein einzelner Aufruf die erste Seite; Google liefert mehrere tausend Dienste seitenweise, der gesuchte Eintrag wäre schlicht verfehlt worden.
- Treffer landen weiterhin **nur in den Feldern**, gespeichert wird erst auf Klick — Google beschreibt seine Posten im Fließtext, die Zuordnung zum Modell ist geraten.

## 0.9.13
- 💰 **Die Preistabelle deckt jetzt alle gängigen Gemini-Modelle ab** — 13 Einträge mit den Listenpreisen von [ai.google.dev/pricing](https://ai.google.dev/pricing), Textmodelle je Mio. Tokens, Bildmodelle je erzeugtem Bild. Damit rechnet die Kostenspalte für die üblichen Fälle ohne jede Eingabe.
- ❌ **Der Knopf „Preise bei Google abfragen" ist wieder raus.** Er sollte den Preiskatalog von Google Cloud anzapfen, aber der verlangt ein OAuth-Konto statt eines API-Schlüssels — mit einem Gemini-Key ist er nicht erreichbar. Der Weg war eine Sackgasse und kostete nur Einrichtungsschritte, die nichts brachten.
- Die Rückfall-Liste der Textmodelle nannte Namen, die es so nicht gibt (`gemini-3-pro`, `gemini-3-flash`); sie führt jetzt die tatsächlich gelisteten. Sie greift ohnehin nur, wenn die Live-Abfrage bei Google scheitert.

## 0.9.12
- 🔍 Die Preis-Abfrage hängt Googles Grund-Code jetzt an **jede** Fehlermeldung an, nicht nur an unbekannte. „Schlüssel abgelehnt" hat zwei Ursachen mit völlig verschiedenen Schritten — `API_KEY_INVALID` (Schlüssel taugt nicht) und `API_KEY_SERVICE_BLOCKED` (Schlüssel ist auf andere Dienste beschränkt). Ohne den Code war nicht zu erkennen, welche vorliegt.

## 0.9.11
- 🔍 **Die Fehlermeldung der Preis-Abfrage sagt jetzt die Wahrheit.** Bisher wurde *jeder* 403 von Google als „Cloud Billing API nicht freigeschaltet" gedeutet — auch „API-Keys werden von diesem Dienst nicht unterstützt". Wer der Meldung folgte, schaltete Dienste frei, die gar nicht das Problem waren.
- Ausgewertet wird jetzt ausschließlich der `reason` aus Googles Antwort. Neuer eigener Fall: **der Preiskatalog nimmt womöglich nur OAuth und keinen API-Schlüssel** — dann sagt die Meldung genau das und rät zur Eingabe von Hand, statt in die Irre zu führen.
- Unbekannte Gründe werden **im Klartext angehängt** (`Der Preiskatalog war nicht erreichbar. (REASON)`), statt hinter einer allgemeinen Meldung zu verschwinden.

## 0.9.10
- 💰 **Die Preistabelle ist vorbelegt.** Für bekannte Gemini-Modelle sind die Listenpreise von Google hinterlegt; sie stehen grau im Feld und werden gerechnet, ohne dass du etwas eintippen musst. Bisher blieb die Kostenspalte leer, bis man alles von Hand eingetragen hatte. Ein selbst eingetragener Wert schlägt die Vorgabe weiterhin.
- Die Vorgaben sind **bewusst unvollständig**: Google benennt Modelle laufend um, und ein geratener Preis wäre schlimmer als eine leere Zeile — die fragt nach, eine falsche Zahl nicht. Eine neue Spalte sagt je Modell, ob gerade *Vorgabe*, *eigener Wert* oder *kein Vorgabepreis* gilt.
- ⬇ **Neuer Knopf „Preise bei Google abfragen".** Holt die Posten aus dem öffentlichen Preiskatalog von Google Cloud und trägt die Treffer in die Felder ein — gespeichert wird erst mit „Speichern", denn Google beschreibt seine Posten im Fließtext und die Zuordnung zum Modell ist geraten. Braucht die **Cloud Billing API** im Google-Cloud-Projekt; ist sie aus oder der Schlüssel eingeschränkt, sagt die Meldung genau das.
- **Beträge jetzt in US-Dollar** statt Euro — Google weist seine Preise so aus, die Euro-Beschriftung war schlicht falsch.
- 🎨 Zahlen-, Datums- und Datum/Zeit-Felder waren im Admin **weiß statt dunkel**: die CSS-Regel führte nur `text`, `email` und `url` auf. Betraf neben der Preistabelle auch das Beitragsdatum und den Countdown-Zeitpunkt.

## 0.9.9
- 🎠 **Die Entwürfe im Bild-Studio stehen jetzt in einem waagerechten Streifen mit Pfeilen** statt in einem Raster. Bisher blieb jeder Durchgang untereinander stehen und schob Text-Studio und Verbrauch immer weiter nach unten — nach ein paar Versuchen war der Tab meterlang. Alle Entwürfe der Sitzung bleiben zum Vergleich erhalten, brauchen aber nur noch eine Zeile.
- **Neue Zeile darunter sagt, wie viele es sind** und wie viele davon schon gespeichert wurden. Vorher war nicht erkennbar, ob links noch etwas aus dem Bild gescrollt ist.
- 🗑 **Löschen-Knopf für gespeicherte Bilder.** Gefällt ein Bild nach dem Speichern doch nicht, ließ es sich bisher nur über *System → Speicher aufräumen* wieder entfernen — und auch das nur im Rutsch. Der Knopf sitzt jetzt direkt an der Karte.
  - **Eingebundene Bilder bleiben tabu**: steckt die Datei irgendwo in `site.json`, verweigert das Add-on das Löschen mit einem Hinweis, statt einem Beitrag oder Bibliothek-Eintrag das Bild unter den Füßen wegzuziehen. Geprüft wird mit demselben Vorkommen-Scan wie beim Aufräumen.

## 0.9.8
- 💶 **Verbrauchsanzeige im Tab *KI*.** Bisher gab es nur Stundenlimits — die verhindern Ausreißer, sagen aber nichts darüber, was der Monat gekostet hat. Jede Anfrage wird jetzt nach **Monat und Modell** festgehalten: Aufrufe, erzeugte Bilder sowie Ein- und Ausgabe-Tokens, direkt aus der Antwort von Google. Denk-Tokens zählen zur Ausgabe, weil sie so abgerechnet werden; abgelehnte und leere Antworten zählen mit, weil sie die Eingabe genauso kosten.
- **Preise trägst du selbst ein** (€ je Mio. Tokens rein/raus und € je Bild, je Modell) — daraus rechnet der Tab die Kosten je Modell und die Monatssumme. Die Gemini-API liefert keine Preise, und eine fest eingebaute Tabelle wäre nach der nächsten Google-Anpassung still falsch. Ohne Preis bleibt es bei den reinen Token-Zahlen.
- Gespeichert in `ai_usage.json` (24 Monate, im Backup enthalten), Monatswähler für die letzten 12 Monate.
- **Es bleibt eine Schätzung**, und das steht auch so im Tab: Freikontingente, Rundungen und Preisänderungen kennt das Add-on nicht. Die echten Kosten sind mit dem Gemini-Key nicht abrufbar — der berechtigt nur zum Modellaufruf. Ein Link neben der Überschrift führt zur Abrechnung bei Google.

## 0.9.7
- 🐛 **Kein Gemini-Aufruf kam durch.** Bilder, Texte und die Modellliste scheiterten alle mit „Cannot send a request, as the client has been closed" und erreichten Google nie. Der Client hatte im neuen KI-Tab keine feste Referenz mehr, wurde mitten im Aufruf eingesammelt, und sein Destruktor schloss die Verbindung. Er wird jetzt zwischengespeichert (neu aufgebaut, wenn sich der API-Key ändert) und an jeder Aufrufstelle festgehalten.
- 🔒 Die Adresse des **Vorlagenbilds** im Bild-Studio wird nicht mehr aus dem Eingabefeld zurückgelesen, sondern intern gehalten und vor der Verwendung gegen die Form einer eigenen Upload-Adresse geprüft (CodeQL `js/xss-through-dom`).
- 🔇 `google-genai` meldete bei **jeder** Anfrage „AFC is enabled with max remote calls: 10" ins Add-on-Log — eine Einstellung, die MyPage gar nicht nutzt. Nur noch Warnungen, wie schon bei fontTools.

## 0.9.6
- ✦ **Neuer Tab „KI" im Admin-Panel** — sichtbar nur, wenn ein `gemini_api_key` hinterlegt ist. Bisher steckte die KI-Bilderzeugung ausschließlich im Bibliothek-Editor und konnte nur Titelbilder für genau diesen einen Eintrag liefern.
- 🖼️ **Bild-Studio**: Beschreibung, **Stil-Bausteine** zum Anklicken (Fotorealistisch, Illustration, Flat/Vektor, 3D-Render, Aquarell, Retro), **bis zu 4 Entwürfe** je Anfrage und ein optionales **Vorlagenbild** aus den eigenen Uploads, das abgewandelt statt neu erfunden wird.
  - Entwürfe liegen zunächst **nur zwischengespeichert** auf dem Server und sind **nicht öffentlich abrufbar**. Erst „Speichern" legt sie in den Uploads ab — mit KI-Kennzeichnung, wie gehabt auf 1600 px verkleinert und ohne Metadaten. „Verwerfen" löscht sofort, unbestätigte Entwürfe verfallen nach einer Stunde. Ausschuss landet damit nicht mehr in der Bildersammlung.
- 📝 **Text-Studio**: erzeugt **Titel, SEO-Beschreibung, Fließtext in Markdown und Schlagwörter** aus Thema und Stichpunkten — mit Textart (Blogartikel, Kurzmeldung, Projektbeschreibung, Bibliothek-Zusammenfassung, nur SEO), Tonfall und Länge.
  - **Deutsch und Englisch in einem Durchgang**, wahlweise **jede Fassung eigenständig geschrieben** (idiomatischer) oder die englische **aus der deutschen übersetzt** (gleiche Gliederung).
  - Das Ergebnis ist vor der Übernahme editierbar. „Als Blogbeitrag übernehmen" öffnet den Beitrags-Dialog **als Entwurf** — veröffentlicht wird nichts automatisch. „Titelbild dazu vorbereiten" füllt das Bild-Studio passend zum Text.
- 🌐 **Übersetzung wahlweise über Gemini** statt MyMemory — einstellbar im neuen Tab, wirkt auf **alle 🌐-Knöpfe im Admin**. Gemini übersetzt den Text am Stück statt in 450-Zeichen-Häppchen und lässt Markdown, Links und Code-Blöcke intakt. Scheitert die Anfrage, springt MyMemory automatisch ein.
- ⚙️ **Modell-Auswahl kommt live von Google** (stündlich zwischengespeichert): neue Modelle stehen ohne Add-on-Update zur Verfügung. Die Auswahl im Tab **überschreibt** `gemini_image_model` und `gemini_image_ratio`, ein Modellwechsel braucht also keinen Neustart mehr.
- Getrennte Stundenlimits: **20 Bilder**, **60 Textanfragen**. Das verbrauchte Kontingent steht sichtbar im Tab.

## 0.9.5
- 🧹 **Neuer Knopf „Ungenutzte PDFs aufräumen"** unter *System → Speicher aufräumen*. Bisher erfasste das Aufräumen nur den Bilder-Ordner — verwaiste Bibliothek-PDFs waren dort weder sichtbar noch löschbar, und ein PDF ist deutlich größer als ein Bild.
- Im Normalbetrieb räumt die Bibliothek selbst auf (neu gerendert, PDF-Modus gewechselt, Eintrag gelöscht). Der Knopf fängt die Fälle ab, die daran vorbeigehen: ein **abgebrochenes Rendern** zwischen Schreiben der Datei und Eintragen in `site.json`, oder eine **Wiederherstellung aus einem Backup mit weniger Einträgen**.
- Erkannt wird wie bei den Bildern über einen Vorkommen-Scan in `site.json`; gelöscht wird erst nach Rückfrage mit Anzahl und Größe. Beide Aufräum-Werkzeuge sind getrennt — eines fasst den Ordner des anderen nie an.

## 0.9.4
- ⏳ **Die PDF-Erzeugung zeigt sich jetzt.** Beim Speichern eines Bibliothek-Eintrags mit „Aus dem Text erzeugen" erscheint oben ein **Banner mit Spinner** („PDF wird erzeugt …"), das stehen bleibt, bis das Rendern durch ist — danach wird es **grün** („PDF erzeugt.") oder **rot** mit dem Grund. Bisher passierte sichtbar nichts und der Ausgang stand nur im Add-on-Log oder für 2 Sekunden im Toast.
- Der **Speichern-Knopf ist währenddessen gesperrt** — das Rendern läuft im selben Request, ein zweiter Klick hätte es unnötig noch einmal angestoßen.
- Gleiches beim **Kopieren** eines Eintrags: die Kopie erbt die PDF-Einstellung und rendert mit, das war bisher genauso unsichtbar.
- Fehlermeldungen bleiben **7 Sekunden** stehen (Erfolg 3,5) — bei „PDF-Erzeugung ist auf diesem System nicht verfügbar" ist der Text zu lang für einen kurzen Einblender.
- Ohne PDF-Erzeugung bleibt alles wie gehabt: kurzer Toast „Gespeichert", kein Banner.

## 0.9.3
- ⚙️ **„Bilder schützen" ist jetzt auch im Tab *Bibliothek* bedienbar.** Seit v0.9.2 wirkt die Einstellung auf Bibliothek-Bilder, ließ sich aber nur unter *Inhalt → Fotoalben* umstellen — dort sucht sie niemand, der gerade an der Bibliothek arbeitet. Schalter und Wasserzeichen-Text stehen nun in beiden Bereichen.
- Es bleibt **eine** Einstellung: eine Änderung an der einen Stelle erscheint sofort an der anderen. Der Hinweistext unter den Feldern sagt das ausdrücklich, damit niemand zwei getrennte Schalter vermutet.

## 0.9.2
- ⚖️ **KI-erzeugte Bilder werden gekennzeichnet.** Bilder aus „✨ Bild generieren" tragen beim Ausliefern den eingebrannten Hinweis **„KI generiert"** (auf der englischen Seite „AI generated"). Das erfüllt die Transparenzpflicht für KI-Inhalte und ist deshalb **bewusst nicht abschaltbar** — anders als das Wasserzeichen, das eine Komfortfunktion bleibt.
  - Die Kennzeichnung erscheint auch beim **direkten Aufruf der Bildadresse** und im **erzeugten PDF**. Sonst wäre der Download des PDF oder ein Rechtsklick der einfachste Weg, sie loszuwerden.
  - Erkannt wird ein KI-Bild am Dateinamen (Endung `-ai`, z. B. `a1b2…-ai.webp`). Der Marker steckt bewusst im Dateinamen statt in einer Liste: so übersteht er Backup und Wiederherstellung und gilt auch, wenn dasselbe Bild in mehreren Einträgen benutzt wird. Wer eine Datei außerhalb des Add-ons umbenennt, verliert die Kennzeichnung.
- 🖼️ **„Bilder schützen" wirkt jetzt auch in der Bibliothek.** Bisher betraf das Wasserzeichen nur die Fotoalben; ist die Option an, erscheint es nun ebenso im **Titelbild und in den Bildern im Text** eines Bibliothek-Eintrags — auch im erzeugten PDF. Eingebundene Fremd-URLs bleiben unangetastet. Rechtsklick-Sperre bleibt weiterhin den Alben vorbehalten.
- Sind beide Fälle zusammen gegeben, stehen sie als **eine Zeile** unten rechts: `@deine-domain.de · KI generiert`.
- Ändert sich der Wasserzeichen-Text, werden **PDFs von Bibliothek-Einträgen neu erzeugt** — vorher hätte ein unveränderter Text weiter das alte PDF mit dem alten Wasserzeichen geliefert.

## 0.9.1
- 🖼️ **Medien-Browser: bereits hochgeladene Bilder auswählen, statt sie erneut hochzuladen.** Überall, wo bisher „Hochladen" stand, heißt der Knopf jetzt **„Bild wählen"** und öffnet eine Galerie aller vorhandenen Bilder — neueste zuerst, mit Datum und Dateigröße. Ein Klick übernimmt das Bild ins Feld. Wer doch etwas Neues braucht: **„Neues Bild hochladen"** in derselben Galerie führt zum gewohnten Dateidialog.
- Verfügbar bei **Titelbild der Bibliothek, Beitrags- und Projektbild, Favicon, Karten-Bild, Mitglieder-Avatar, Team-Fotos, Fotoalben** und im **Markdown-Editor**: Der Bild-Knopf fragt weiterhin nach einer URL — bleibt das Feld leer, kommt jetzt die Galerie statt sofort der Dateidialog.
- Bilder, die **nirgends verwendet** werden, tragen in der Galerie die Plakette „unbenutzt" — praktisch, um vor dem Aufräumen im Tab *System* zu sehen, was übrig ist. Gelöscht wird dabei nichts.
- Aus Rücksicht auf große Sammlungen zeigt die Galerie die **neuesten 300 Bilder** und nennt in der Kopfzeile die Gesamtzahl. Abgebrochene 0-Byte-Uploads werden übersprungen, damit keine kaputten Kacheln erscheinen.

## 0.9.0
- ✨ **Titelbild eines Bibliothek-Eintrags von der KI erzeugen lassen.** Neben dem Bild-Feld sitzt ein Knopf **„Bild generieren"**, der ein Feld mit einer **vorgeschlagenen Bildbeschreibung aus Titel, Kategorie, Schlagwörtern und Kurzbeschreibung** des Eintrags öffnet. Trägt der Eintrag das Schlagwort „Rhodos", steht es im Vorschlag und das Bild passt dazu. Die Beschreibung ist frei änderbar; das fertige Bild wird sofort als Titelbild eingetragen. Gespeichert ist der Eintrag damit noch nicht — dazu braucht es weiterhin „Speichern".
- **Der Knopf erscheint nur, wenn ein Key hinterlegt ist.** Neue Optionen `gemini_api_key` (Key auf [aistudio.google.com](https://aistudio.google.com)), `gemini_image_model` und `gemini_image_ratio` (Standard `16:9`). Ohne Key bleibt alles wie bisher. **Bildgenerierung ist bei Google je nach Modell kostenpflichtig** — deshalb sind höchstens 20 Bilder pro Stunde möglich und die Beschreibung ist auf 1200 Zeichen begrenzt, damit nicht versehentlich ein ganzer Artikel an eine Bezahl-API geht.
- Warum Google und nicht Claude: Anthropic-Modelle erzeugen keine Bilder. Gemini ist bereits in der TUIWatch-App eingebunden, das Muster ließ sich übernehmen.
- Das erzeugte Bild läuft durch **dieselbe Verarbeitung wie jeder Upload** — auf 1600 px verkleinert, als WebP gespeichert, ohne Metadaten. Es liegt lokal unter `/uploads/` und nie als Google-Adresse im Eintrag; sonst würde die PDF-Erzeugung scheitern, die aus Sicherheitsgründen nur lokale Dateien lädt.
- Ein KI-Bild entsteht beim Klick auf „Erzeugen", nicht erst beim Speichern. Schließt du den Dialog, ohne zu speichern, **bleibt die Datei zunächst liegen** — genau wie ein von Hand hochgeladenes Bild. Sie verschwindet über „Unbenutzte Uploads aufräumen" im Tab *System*; von allein löscht das Add-on nie etwas.
- Lehnt die KI eine Beschreibung ab, sagt der Admin das ausdrücklich („Bitte die Beschreibung anpassen") statt einen allgemeinen Fehler zu zeigen — bei einer Ablehnung hilft nur eine andere Formulierung, kein erneuter Versuch.

## 0.8.19
- 🐛 Fix: Im **PDF eines Bibliothek-Eintrags** stand vor dem Kategorienamen ein leeres Kästchen. Ursache war das Emoji-Symbol der Kategorie: der Druck-Zeichensatz (DejaVu) enthält keine Emoji, und der PDF-Erzeuger setzt für ein unbekanntes Zeichen ein Kästchen. Im Browser fällt das nicht auf, weil der dort vorhandene System-Zeichensatz einspringt. Das Symbol entfällt im PDF jetzt, die Kopfzeile lautet nur noch `Kategoriename · Datum` — in der Weboberfläche bleibt das Symbol wie gehabt.
- Neu erzeugt wird ein PDF weiterhin nur beim **Speichern** des Eintrags. Damit Layout-Änderungen künftig überhaupt greifen, fließt jetzt eine Layout-Kennung in die Zwischenspeicher-Prüfsumme ein — vorher blieb bei unverändertem Text das alte PDF bestehen, obwohl das Layout ein anderes war.

## 0.8.18
- 🗂️ **Dauerhaftes Besucher-Archiv als Datei** (neue Option `visit_file_log`, Standard: aus). Das Besucher-Log im Admin ist ein Ringpuffer und zeigt nur die neuesten 500 Aufrufe — ist die Option an, wird jeder Aufruf zusätzlich unter `addon_configs/XXX_mypage/visits/visits-JJJJ-MM.csv` festgehalten, eine Datei je Monat, über den Share direkt erreichbar.
- **Format bewusst Excel-tauglich**: CSV mit Semikolon als Trennzeichen und UTF-8-BOM — per Doppelklick korrekt in Spalten und mit richtigen Umlauten. Spalten: `datum`, `ip`, `land`, `browser`, `system`, `pfad`, `referrer`, `sprache`, `bot`, `neuer_besucher`, `user_agent`. Semikolons und Anführungszeichen in Referrer und User-Agent werden maskiert.
- Neue Option **`visit_file_keep`**: wie viele Monatsdateien aufbewahrt werden (0–120, Standard 12; `0` = unbegrenzt). Aufgeräumt wird beim Anlegen einer neuen Monatsdatei.
- Geschrieben werden — wie im Admin-Log — nur **öffentliche IPs**. Das Archiv ist bewusst **nicht** Teil des Backups: es würde jedes Backup mit der Zeit aufblähen.
- Der Datenschutz-Grund für „Standard: aus": IP-Adressen sind personenbezogene Daten; ein zeitlich unbegrenztes Archiv soll bewusst eingeschaltet werden.
- Dokumentiert: die Liste im Admin zeigt immer höchstens die neuesten 500 Einträge, auch wenn `visit_log_max` höher steht — die übrigen fließen weiter in Referrer-, Browser-, Länder- und Top-Seiten-Auswertung.

## 0.8.17
- 🐛 **Fix: echte Besucher-IP kam seit v0.8.10 nicht mehr an.** Waitress entfernt `X-Forwarded-*`-Kopfzeilen standardmäßig, bevor die Anwendung sie sieht (`clear_untrusted_proxy_headers=True`). Hinter Reverse Proxy oder Cloudflare Tunnel blieb dadurch nur noch die Adresse des letzten Zwischenglieds übrig — im Home-Assistant-Setup für **alle** Besucher dasselbe Docker-Gateway (`172.30.32.1`). Die vorhandene ProxyFix-Auswertung lief ins Leere, weil die Kopfzeilen gar nicht mehr da waren. Waitress reicht sie jetzt durch.
  - Nebenwirkung des Fehlers, die damit ebenfalls behoben ist: **Brute-Force-Sperre und Rate-Limits** rechneten alle Besucher als eine einzige IP — fünf Fehlversuche irgendeines Besuchers hätten alle anderen mitgesperrt.
- **Besucher-IP wird robuster ermittelt**: `CF-Connecting-IP`, `True-Client-IP`, `X-Real-IP`, dann die erste **öffentliche** Adresse aus `X-Forwarded-For`. Zwischenglieder hängen ihre eigenen, privaten Adressen an die Kette an — die werden jetzt übersprungen statt als Besucher gezählt.
- 📊 **Besucher-Log zeigt nur noch öffentliche IPs.** Aufrufe aus dem Heimnetz und die internen Zugriffe von Home Assistant selbst sagen nichts über Besucher aus und füllten die Liste. Die Aufrufzähler laufen unverändert weiter.
- Kommt gar keine öffentliche Adresse an, steht **einmal pro Stunde** eine Meldung im Add-on-Log — inklusive der tatsächlich vorhandenen Proxy-Kopfzeilen. Ohne sie wäre nur zu sehen, dass das Besucher-Log leer bleibt, nicht warum.

## 0.8.16
- 🐛 Fix: Der Schalter **„In der Navigation zeigen"** der Bibliothek blieb auf der Startseite wirkungslos, solange der Abschnitt dort sichtbar war — die Sprungmarke kam aus der Abschnitts-Navigation und ignorierte den Schalter. Jetzt gilt er überall: aus heißt aus.

## 0.8.15
- 🏷️ **Schlagwort-Filter jetzt auch im Startseiten-Abschnitt.** Unter der Überschrift der Sammlung steht eine Chip-Reihe mit allen Schlagwörtern der angerissenen Einträge; ein Klick filtert die Kacheln **ohne Neuladen** der Startseite. Bisher gab es die Filter nur auf `/bibliothek`.
- 🔗 **Weg zur Übersicht.** Der Link unter dem Abschnitt („Zur Übersicht →") erschien bisher nur, wenn es mehr Einträge gab als angerissen — bei wenigen Einträgen führte von der Startseite also **gar nichts** zu `/bibliothek`. Er steht jetzt immer da und übernimmt ein gewähltes Schlagwort (`/bibliothek?tag=…`), damit auch Treffer außerhalb des Anrisses erreichbar sind.
- Ist der Bibliothek-Abschnitt im Tab *Inhalt* ausgeblendet oder auf Mitglieder beschränkt, erscheint die Sammlung in der Navigation jetzt als **echter Link** auf `/bibliothek` statt als Sprungmarke ins Leere. Steht der Abschnitt sichtbar auf der Startseite, bleibt es beim Anker — nicht beides.
- Fix: In der Chip-Reihe standen Schlagwörter, die sich nur in der Groß-/Kleinschreibung unterschieden, doppelt („Griechenland" und „griechenland"). Startseite und Übersicht fassen sie jetzt gleich zusammen.

## 0.8.14
- 📋 **Bibliothek: Kopieren-Knopf je Eintrag.** Legt ein Duplikat direkt hinter dem Original an — mit Text, Bild, Kategorie, Schlagwörtern und PDF-Einstellung, aber **als Entwurf** (eine Kopie wird fast immer noch überarbeitet und stünde sonst sofort ein zweites Mal öffentlich und in der Sitemap). Der Titel bekommt je Sprache das passende Suffix („(Kopie)" / „(copy)"), der Dialog öffnet sich gleich zum Bearbeiten. Ein hochgeladenes PDF wird als **eigene Datei** kopiert — sonst hätte das Löschen des einen Eintrags dem anderen die Datei weggenommen.
- 🏷️ **Bibliothek: Schlagwort-Filter auf der Übersicht.** Unter den Kategorie-Chips steht jetzt eine Reihe mit allen vergebenen Schlagwörtern; ein Klick filtert die Kacheln, ein erneuter Klick hebt den Filter auf. Kategorie, Schlagwort und Suchfeld lassen sich frei kombinieren, jeder Chip behält die übrigen Filter bei. Groß-/Kleinschreibung wird zusammengefasst. Auf der Eintragsseite sind die Schlagwörter jetzt Links auf die gefilterte Übersicht.
- 🎠 **Bibliothek auf der Startseite als Karussell.** Der Abschnitt scrollt seitwärts wie die Fotoalben (mit Pfeilen, Snap und Touch-Wischen), statt bei vielen Einträgen die Startseite in die Länge zu ziehen. Es werden bis zu 12 Kacheln angerissen (vorher 6), darüber führt „Alle anzeigen →" auf `/bibliothek`. Die Übersichtsseite selbst bleibt ein umbrechendes Raster.

## 0.8.13
- 🐛 Fix: In den Dialogen **Eintrag bearbeiten** (Bibliothek), **Seite** und **Formular** schob eine lange Adresse (Slug) das Layout auseinander — die Vorschau-URL unter dem Feld ist eine umbruchlose Zeichenkette, und Grid-Spalten schrumpfen von sich aus nicht unter ihren Inhalt (`min-width: auto`). Die linke Spalte wuchs mit jedem getippten Zeichen, die rechte („Kategorie", „Veröffentlicht", „Nur für Mitglieder") wanderte aus dem Dialog. Spalten dürfen jetzt schrumpfen (`min-width: 0`), Hinweistexte brechen um (`overflow-wrap: anywhere`).

## 0.8.12
- 🔒 Fix: Bei Bibliothek-Einträgen mit **Nur für Mitglieder** stand der gesperrte Text in der Meta-Description (`<meta name="description">` und `og:description`) — er wurde aus dem vollen Markdown gebildet statt aus dem Anriss. Damit wären die ersten ~155 Zeichen im Suchmaschinen-Snippet und in Link-Vorschauen gelandet. Jetzt wie bei eigenen Seiten aus dem bereits gekürzten Anriss.
- fontTools protokollierte bei jeder PDF-Erzeugung jeden Teilschritt der Schrift-Optimierung auf INFO („glyf pruned", „GDEF pruned", …) — pro PDF dutzende Zeilen im Add-on-Log. Auf WARNING gesetzt.

## 0.8.11
- 📚 **Neues Modul „Bibliothek".** Eine Sammlung eigenständiger Markdown-Dokumente mit frei wählbaren Kategorien — gedacht für alles, was kein Blog-Beitrag und keine einzelne Seite ist: Reiseführer, Kochrezepte, Anleitungen, Handbücher. Übersicht unter `/bibliothek` (Karten-Raster mit Kategorie-Chips und Suchfeld), Einzeleintrag unter `/bibliothek/<slug>`. Neuer Admin-Tab **Bibliothek**.
- **Name und Kategorien sind frei wählbar.** Der Anzeigename der Sammlung wird im Admin gesetzt (DE/EN, leer = „Bibliothek"), die Kategorien legst du selbst an — dieselbe Installation kann die Sammlung also „Reiseführer" nennen und darin „Reisen", „Kochen" und „Technik" führen. Kategorien haben ein frei wählbares Emoji und lassen sich per Drag & Drop sortieren, Einträge ebenso.
- **Je Eintrag:** Titel, Kurzbeschreibung, Titelbild, Schlagwörter, Markdown-Text (DE/EN, gleicher Editor mit Live-Vorschau wie Blog und Seiten), eigene SEO-Beschreibung, Entwurfs-Status und der 🔒-Schalter **Nur für Mitglieder** (Gäste sehen dann nur einen Anriss).
- 📄 **PDF je Eintrag — wahlweise erzeugt oder hochgeladen.** Im Modus *„Aus dem Text erzeugen"* rendert das Add-on beim Speichern ein PDF aus dem Markdown (Deckblatt-Kopf, Seitenzahlen, Tabellen, Code-Blöcke) und bietet es zum Download an; alternativ lädst du ein eigenes PDF hoch (max. 25 MB). Erzeugte PDFs werden über einen Fingerabdruck des Quelltexts zwischengespeichert — unveränderte Einträge werden beim Speichern nicht neu gerendert.
- **Drucken geht immer.** Jede Eintragsseite hat einen Druck-Knopf mit eigenem Druck-Stylesheet (ohne Navigation, Fußzeile und Knöpfe, mit ausgeschriebenen Links) — auch ohne serverseitige PDF-Erzeugung lässt sich so ein sauberes PDF speichern.
- **Sichtbar für Suchmaschinen wie der Blog:** veröffentlichte Einträge landen in `sitemap.xml`, im IndexNow-Ping, in der Volltextsuche und im statischen Export (inklusive der PDF-Dateien). Einzeleinträge liefern strukturierte Daten (`schema.org/Article`). Mitglieder-Einträge erscheinen in der Suche wie gehabt nur als Titel mit 🔒, ohne Textvorschau.
- **Startseite:** Die Bibliothek ist ein eigener Startseiten-Abschnitt (die ersten sechs Einträge als Karten) und lässt sich im Tab *Inhalt* wie jeder andere Abschnitt sortieren, ausblenden oder auf Mitglieder beschränken.
- **Sicherheit:** PDFs liegen in einem eigenen Ordner (`docs/`) und werden **ausschließlich** über eine eigene Route mit `Content-Disposition: attachment` und `X-Content-Type-Options: nosniff` ausgeliefert — nie inline über die offene `/uploads/`-Route. Uploads werden zusätzlich am Dateikopf (`%PDF-`) geprüft, nicht nur an der Endung. Der PDF-Renderer bekommt einen eigenen URL-Fetcher, der nur lokale `/uploads/`-Dateien lädt und **jede** externe Adresse ablehnt (sonst wäre ein Bild-Link im Markdown ein SSRF-Weg in interne Dienste).
- PDFs werden im Backup mitgesichert und beim Wiederherstellen — nach Prüfung des Dateikopfs — zurückgeschrieben.
- Neue Abhängigkeit `weasyprint` (plus `pango`/`libffi` im Image) für die PDF-Erzeugung. Fehlt sie, startet das Add-on unverändert und der Modus *„Aus dem Text erzeugen"* meldet das im Admin — Druck-Knopf und PDF-Upload funktionieren weiterhin.

## [0.8.10.1] - 2026-08-05

chore(deps): bump cryptography from 48.0.1 to 50.0.0 in /mypage


## 0.8.10
- ⚙️ **Produktions-Webserver (Waitress) statt Flask-Entwicklungsserver.** Beide Ports liefen bisher über den in Flask eingebauten Werkzeug-Server, der ausdrücklich nicht für den Produktivbetrieb gedacht ist: er legt **pro Verbindung einen Thread** an — ohne Obergrenze — und kennt weder Verbindungslimit noch Timeout für hängende Verbindungen. Gemessen im Vergleich: bei 300 gleichzeitigen Zugriffen brauchte Werkzeug **301 Threads**, Waitress konstant **21** (fester Thread-Pool mit Warteschlange davor, 8 Threads öffentlich / 4 im Admin). Der Ressourcenverbrauch ist damit gedeckelt statt offen.
- Tempo und Verhalten bleiben im Alltag gleich (Durchsatz ~40–60 Seiten/s, begrenzt durch Python selbst, nicht durch den Server); unter hoher Last antwortet Waitress etwas zügiger (bei 200 gleichzeitig: 53,5 statt 40,1 Anfragen/s). Keine Anfrage schlug in den Tests fehl.
- Der `Server`-Header entfällt (`ident=None`) — vorher standen dort Werkzeug- und Python-Version.
- Das Upload-Limit wird an Waitress durchgereicht, damit große Dateien nicht schon vom Webserver abgewiesen werden, bevor die konfigurierte Grenze (`user_upload_max_mb`) greift.

## 0.8.9
- 💾 **Automatische tägliche Backups.** Das Add-on legt einmal pro Tag dasselbe vollständige ZIP wie der Download-Button automatisch unter `addon_configs/<slug>_mypage/autobackup/` ab (`mypage-auto-JJJJ-MM-TT.zip`). Die neue Option **`auto_backup_keep`** steuert, wie viele Stände aufbewahrt werden (Standard 7, `0` = aus); ältere werden automatisch gelöscht. Damit gibt es endlich einen sauberen Vorgängerstand, wenn eine Datei beschädigt wird oder etwas versehentlich gelöscht wurde — bisher existierte nur das manuelle Backup.
- Neues Panel **„Automatische Backups"** im Tab *System*: vorhandene Stände mit Datum und Größe, einzeln herunterladbar und löschbar, plus Knopf **„Jetzt sichern"**. Vollständig DE/EN lokalisiert, inklusive der Beschreibung der neuen Option in den Add-on-Einstellungen.
- Der Zip-Aufbau ist jetzt eine gemeinsame Funktion (`write_backup_zip()`) für Download und Auto-Backup — beide können nicht mehr auseinanderlaufen. Das Backup selbst wird atomar geschrieben (`.tmp` + `os.replace`), es wird also nie ein halb geschriebenes Archiv sichtbar. Der `autobackup/`-Ordner ist bewusst **nicht** Teil des Backup-Inhalts, sonst würde jedes Backup alle Vorgänger mitschleppen.

## 0.8.8
- 🛡️ **Datenverlust-Schutz: alle Kerndateien werden jetzt atomar geschrieben.** Bisher kürzte jedes Speichern die Zieldatei erst auf 0 Byte — starb der Prozess in diesem Moment (z. B. SIGKILL beim Add-on-Stop, wie bis v0.8.2 bei jedem Update), blieb eine halbe oder leere Datei zurück. Neuer Helfer `_atomic_write_json()` schreibt erst vollständig in eine `.tmp`-Datei (inkl. `fsync`) und benennt dann per `os.replace()` um: es existiert immer entweder der alte oder der neue Stand, nie etwas dazwischen. Betrifft `site.json`, `stats.json`, `messages.json`, `comments.json`, `polls.json`, `dm.json`, `subscribers.json`, `users.json`, `sessions.json`, `user_sessions.json` und `admin_2fa.json` (Spielstände waren bereits atomar).
- 🛡️ **Beschädigte Dateien setzen die Seite nicht mehr still zurück.** Zuvor lieferte `load_site()` bei defekter `site.json` kommentarlos die Standardwerte und der nächste Speichervorgang — z. B. aus dem stündlichen GitHub-Sterne-Thread — schrieb diese Defaults endgültig fest: **alle Inhalte, Projekte und Einstellungen weg, im Log nur eine Warnung.** Jetzt wird die defekte Datei als `<name>.corrupt-<zeitstempel>` zur Seite gelegt, als `ERROR` protokolliert und eine persistente Home-Assistant-Benachrichtigung ausgelöst. Gilt ebenso für die übrigen Kerndateien; bei `admin_2fa.json` ist das zusätzlich sicherheitsrelevant, weil eine unlesbare Datei 2FA als deaktiviert gelten ließ.
- Die Dateirechte `0600` für `admin_2fa.json` werden jetzt auf der `.tmp`-Datei **vor** dem Umbenennen gesetzt — vorher gab es ein kurzes Fenster mit Standardrechten.

## 0.8.7
- Fix: trust2fa-Cookie wird jetzt mit `itsdangerous.URLSafeTimedSerializer` signiert (Flask `SECRET_KEY` in `secret.key`) statt den rohen Token direkt zu speichern — genau der Fix, den GitHubs eigener CodeQL-Autofix für Alert #193 vorgeschlagen hat. Der 0.8.6-Versuch (Token 1:1 wie beim session-Cookie speichern) hat den Alert nicht behoben.

## 0.8.6
- Fix: trust2fa-Speicherung auf das gleiche Muster wie normale Admin-Sessions umgestellt (Zufalls-Token als Dict-Key in `admin_2fa.json`, mit Ablaufzeit) statt Hash-Vergleich. Der 0.8.5-Versuch (Fernet-Verschlüsselung des Cookie-Werts) wurde von CodeQL trotzdem als „clear-text storage of sensitive data" erkannt (neuer Alert #193) — CodeQL erkennt die Hash-Vergleich-Formel als Credential-Muster, unabhängig von der Verschlüsselung. Das jetzige Muster entspricht exakt dem seit Jahren unauffälligen `session`-Cookie.

## 0.8.5
- (zurückgenommen) trust2fa-Cookie mit Fernet verschlüsselt — siehe 0.8.6.

## 0.8.4
- 🔐 **2FA: „Dieses Gerät merken"** — Checkbox beim Code-Schritt (default an) legt ein 30 Tage gültiges Geräte-Cookie an (`trust2fa`); danach fragt der direkte Login (Port 17761) auf diesem Gerät nur noch Benutzername/Passwort ab. Deaktivieren oder Neueinrichten von 2FA verwirft alle gemerkten Geräte automatisch.

## 0.8.3
- map: `addon_config` → `app_config` (Home-Assistant-Supervisor hat `addon_config` seit 2026.07 als Legacy-Name markiert, neuer Name ist `app_config`).

## 0.8.2

- Fix: Add-on beendete sich bei jedem Stop/Update mit Exit-Code 137 (SIGKILL statt sauberem Stop) — der Flask-Prozess läuft als PID 1 ohne eigenes Init-System, ohne Signal-Handler ignoriert der Kernel bei PID 1 unbehandelte Signale wie SIGTERM. `init: false` → `init: true` in `config.yaml` sorgt für ein echtes Mini-Init als PID 1, zusätzlich fängt ein neuer `SIGTERM`-Handler (`os._exit(0)`, alle Hintergrund-Threads sind daemon) das Signal sauber ab und beendet den Prozess mit Exit-Code 0.

## 0.8.1

- Fix: Abgelaufene Admin-Session wurde nicht erkannt: `refreshPlaying()` ignorierte 401-Antworten still, „Wer spielt"-Anzeige blieb eingefroren statt zum Login weiterzuleiten

## 0.8.0

- 🗳️ **Neue Startseiten-Sektion: Umfrage** — Eine Frage mit 2–5 Antwortoptionen (DE/EN), gepflegt im Inhalte-Tab. Mitglieder stimmen mit ihrem Konto ab, Gäste anonym per Cookie — jeder hat genau eine Stimme und kann sie jederzeit ändern. Nach der Abstimmung erscheint ein **Balkendiagramm** mit Prozentwerten, Stimmenzahl und der eigenen Auswahl (✓), ohne Neuladen der Seite. Die Sektion lässt sich wie üblich per Drag & Drop anordnen, ausblenden oder auf „nur Mitglieder" stellen; im Admin gibt es einen Button **„Ergebnisse zurücksetzen"**. Die Stimmen liegen getrennt von den Inhalten in `polls.json`.
- 🏆 **Bestenliste für die Spiele** — Neue Seite im Mitgliederbereich: **Gesamtwertung** (Siege, Partien, Quote über alle 9 Spiele) plus aufklappbare **Rangliste je Spiel** (Top 10), mit Medaillen für die ersten drei und hervorgehobener eigener Zeile. Gezählt werden alle bereits aufgezeichneten Partien — die Liste ist also ab der ersten Sekunde gefüllt.
- 🏅 **Erfolge im Mitgliederbereich** — Zwölf Abzeichen, live aus vorhandenen Daten berechnet (keine extra Speicherung): Erste Partie, 25/100 Partien, Erster Sieg, 10/50 Siege, Allrounder (jedes Spiel gespielt), Blog-Kommentare, erste Nachricht, erste Datei, ein Jahr Mitgliedschaft. Noch offene Abzeichen werden ausgegraut mit Fortschritt (z. B. „7 / 25") angezeigt.
- 🦊 **Mau Mau: Spieler-Kartenflug in Firefox sichtbar** — Wie zuvor bei 66 und 20 ab (v0.7.31) startete die Flug-Animation der eigenen Karte in Firefox nicht (Karte sprang ohne Übergang auf den Ablagestapel). Vor dem Start wird jetzt ein Reflow erzwungen; die KI-Flüge waren nicht betroffen.

## 0.7.66

- ⏱️ **Countdown-Größe einstellbar** — Im Countdown-Abschnitt lässt sich jetzt über ein Auswahlfeld **Klein / Mittel / Groß** wählen. Der gesamte Block (Ziffern, Kacheln, Abstände, Labels und optionales Bild) wird dabei proportional skaliert. „Mittel" bleibt der bisherige Standard, sodass bestehende Seiten unverändert aussehen.

## 0.7.65

- ✍️ **Neues Freitext-Modul** — Ein frei gestaltbarer Startseiten-Abschnitt: Über den eingebauten **Markdown-Editor** lassen sich beliebig **Text und Bilder** einfügen (Formatierung, Listen, Tabellen, Links, Bild-Upload per Klick). Die **Überschrift ist optional** (DE/EN) — bleibt sie leer, wird keine Titelzeile angezeigt und der Inhalt gestaltet sich komplett selbst. Der Block lässt sich wie jede andere Sektion **per Drag & Drop anordnen, aus-/einblenden** und auf „nur Mitglieder" stellen.

## 0.7.64

- 🃏 **20 AB — Regeln verfeinert** — Drei Anpassungen beim Reizen: (1) Bei der **„Nächste Karte"** als Trumpf müssen jetzt nur noch alle mitspielen, wenn ein **Kreuz** gezogen wird — bei jeder anderen Farbe wird **normal gereizt**, man darf also aussteigen. (2) **Aussteigen nach Aussteigen verboten:** Wer in einer Runde passt, **muss die nächste Runde mitspielen**. (3) **Punkte-Sperre:** Wer **weniger als 6 Punkte** hat, **darf nicht mehr aussteigen**. KI und Bedienung (Passen-Button wird ausgeblendet) halten sich daran; Regeltexte (DE/EN) ergänzt.

## 0.7.63

- 📖 **Blog: Lesezeit & ähnliche Beiträge** — Jeder Beitrag zeigt jetzt neben dem Datum eine geschätzte **Lesezeit** (≈200 Wörter/Min). Unter dem Beitrag erscheint außerdem ein Block **„Ähnliche Beiträge"** mit bis zu drei verwandten Beiträgen, ermittelt über gemeinsame Schlagwörter (nach Anzahl gemeinsamer Tags und Datum). Hat ein Beitrag keine Tags oder keine Verwandten, bleibt der Block aus. Für Mitglieder-only-Anrisse wird nichts angezeigt.
- 💾 **Mitglieder-Speicher: Warnfarben & Prozentanzeige** — Der Speicherbalken im persönlichen Bereich zeigt jetzt die **Auslastung in Prozent** und färbt sich ab 80 % **orange** bzw. ab 95 % **rot**; zusätzlich erscheint ein kurzer Hinweis, wenn der Speicher fast voll ist.
- 📊 **Wöchentlicher Statistik-Rückblick** — Optionaler Schalter im **Design-Tab** („Wöchentlicher Rückblick", Standard aus): Montags ab 8 Uhr verschickt MyPage eine Zusammenfassung der Vorwoche (Aufrufe inkl. Trend ggü. Vorwoche, eindeutige Besucher, Top-Seite, neue Mitglieder und neue Nachrichten) als **Home-Assistant-Benachrichtigung** und — falls SMTP eingerichtet ist — zusätzlich **per E-Mail**. Höchstens einmal pro Kalenderwoche.
- 🛡️ **DSGVO-Self-Service für Mitglieder** — Im Profil gibt es jetzt zwei neue Funktionen: **„Meine Daten exportieren"** lädt ein ZIP mit allen eigenen Daten (Kontodaten, hochgeladene Dateien, eigene Blog-Kommentare, gesendete Nachrichten, Profilbild) — Art. 15/20 DSGVO. **„Konto löschen"** entfernt nach Passwort-Bestätigung das Konto und alle eigenen Dateien unwiderruflich (Art. 17 DSGVO) und meldet das Mitglied ab.

## 0.7.62

- 📱 **Chicago — kompaktes Querformat-Layout (kein Scrollen mehr)** — Auf dem Handy passt das Spielfeld jetzt auf eine Seite: Bei niedriger Höhe werden Spieler-Chips, Würfel, Punkte und Buttons verdichtet, der Halten-Hinweis ausgeblendet, und das Ansage- bzw. Richtungs-Panel schwebt mittig ein, statt die Ansicht in die Höhe zu treiben. Kein Hoch-/Runterscrollen mehr während der Partie.

## 0.7.61

- 🎲 **Chicago — „Zur Wahl" (Richtung offen lassen)** — Bleibt der Vorleger mit einem **Fish** stehen (keine 1, keine 6 — ein reiner Mittelwert), darf er die Richtung **offen lassen** statt selbst hoch/tief anzusagen. Dann legt der **nächste Spieler vor seinem ersten Wurf** „hoch" oder „tief" fest — und das gilt für die ganze Runde. Die KI beherrscht beides: sie gibt als harter Vorleger bei einem mittleren Fish die Wahl ab und entscheidet als Folgespieler die Richtung. Regeltexte (DE/EN) ergänzt.

## 0.7.60

- 🎲 **Chicago — 6→1-Umwandlung nur innerhalb eines Wurfs** — Zwei Sechser dürfen nur dann in eine 1 umgewandelt werden (und drei Sechser nur dann automatisch zu zwei Einsern), wenn sie **im selben Wurf** fallen. Lag schon eine 6 und im nächsten Wurf kommt eine dazu, zählt das **nicht** mehr. Gilt für Mensch (Button erscheint nicht) und KI; Regeltexte ergänzt.

## 0.7.59

- 📱 **Kniffel & Chicago — Startbildschirm auf Mobilgeräten scrollbar** — Der Startbildschirm zentrierte den Inhalt in einem fixen Container und schnitt ihn auf kleinen/Querformat-Displays oben ab, ohne Scrollmöglichkeit. Jetzt ist er **scrollbar** (zentriert bei genug Platz, scrollt bei Überlauf) und wird auf niedrigen Viewports zusätzlich **kompakter** dargestellt.

## 0.7.58

- 🔒 **Sicherheit** — CodeQL-Alerts geschlossen: Path-Injection bei Avatar- und DM-Anhang-Pfaden auf `safe_join` umgestellt, Open-Redirect bei den Nachrichten-Weiterleitungen über `_safe_next` (Pfad-Neuaufbau) entschärft. Außerdem `cryptography` auf 48.0.1 angehoben (OpenSSL- und SECT-Kurven-Schwachstellen).

## 0.7.57

- 🃏 **20 ab — Handsortierung korrigiert** — Innerhalb einer Farbe wird die Hand jetzt nach der echten Rangfolge sortiert (Ass > König > Dame > Bube > 10 > 9 > 8 > 7). Vorher stand die **10 fälschlich rechts vom König** (Reihenfolge versehentlich von 66 übernommen). Die Stich-Wertung war immer schon korrekt — nur die Anzeige war falsch.

## 0.7.56

- 🎉 **Konfetti-Regen bei Gewinn in den Kartenspielen** — Wie beim Glücksrad regnet es jetzt auch bei **66, 20 ab, Schwimmen, Mau Mau und Präsident** Konfetti, wenn man selbst gewinnt (bei Schwimmen zusätzlich beim Turniersieg, bei 66 beim Match-Sieg). Respektiert „Reduzierte Bewegung".

## 0.7.55

- 🎲 **Chicago — gleicher Wert ist echter Gleichstand („Mit ist Shit")** — Der Vergleich nutzt jetzt den **angezeigten Gesamtwert** (z. B. „12") statt der einzelnen Würfel-Kombination. Dadurch sind zwei gleiche Anzeigen (z. B. 6·4·2 und 5·4·3 = beide 12) ein **echter Gleichstand** → der **spätere** Spieler verliert — unabhängig von Würfel-Kombination **und Wurfzahl** (eine 12 in einem Wurf schlägt eine 12 in zwei Würfen nicht). Vorher konnte eine „bessere" 12 die andere schlagen.

## 0.7.54

- 🤖 **Chicago — alleine wieder bis zu 3 KI** — Die KI-Auswahl reicht jetzt bis **3** (alleine also 1–3 KI wie früher). Gesamtgrenze bleibt **5 Spieler**, daher bei 3 Menschen weiterhin max 2 KI. Die Bierfilze skalieren automatisch mit (immer Spielerzahl + 1): 4 Spieler = 5 Filze, 5 Spieler = 6 Filze.

## 0.7.53

- 👥 **Chicago — Hotseat: bis zu 3 Menschen am selben Gerät** — Neben dir können jetzt **1–2 weitere menschliche Spieler** am selben PC mitspielen (insgesamt **2–5 Spieler**, KI weiter optional, max 2 KI). Auf dem Startbildschirm wählst du „Menschliche Spieler" und „KI-Gegner"; wer dran ist, steht oben („… ist dran"), danach gibt man das Gerät weiter.
- ✏️ **Chicago — eigene Namen für menschliche Spieler** — Jeder Mensch bekommt einen **eigenen Namen** (Felder auf dem Startbildschirm), **jederzeit änderbar** über ⚙ Einstellungen. Mit Namen heißt es korrekt in der **3. Person** („Beate gewinnt", „Beate bekommt einen Bierfilz"); der namenlose Spieler 1 bleibt wie gewohnt „Du gewinnst/bekommst". Namen werden sicher dargestellt (kein HTML).
- 📊 **Statistik weiterhin nur für Spieler 1** (`Du`) — wie gewünscht unverändert.

## 0.7.52

- 🎲 **Chicago — „Mit ist Shit" bei Gleichstand korrigiert** — Bei gleichem Wurf (z. B. beide 12 groß) verlor fälschlich der **frühere** Spieler. Richtig ist: Wer **gleichzieht, ist „mit" und damit Shit** — also verliert der **spätere** Spieler in der Reihenfolge. Würfelst du als Vorleger 12 und die KI zieht mit 12 gleich, verliert jetzt die **KI** (und umgekehrt). Betrifft die Ermittlung des Runden-Verlierers (Phase 1 & 2), hoch wie tief.

## 0.7.51

- 👤 **„Mein Profil" als Accordion** — die Profil-Karte (Name, E-Mail-Sprache, Nachrichten-Empfang, Verzeichnis/Avatar, Passwort ändern) ist jetzt **aufklappbar** und standardmässig **zugeklappt** — das verkürzt den Mitgliederbereich weiter. Der Zustand wird gemerkt (localStorage). Nach dem **Speichern** (oder bei einem Fehler, z. B. falsches Passwort) klappt das Profil **automatisch auf**, damit die Rückmeldung sichtbar ist.

## 0.7.50

- 🎲 **Chicago — nur 1 und 6 dürfen stehen bleiben** — Beim Halten zwischen den Würfen können jetzt **nur 1en und 6en** liegen bleiben; **2–5 wandern immer zurück in den Becher** und werden neu geworfen. Gilt für dich **und** die KI, ist in den Spielregeln ergänzt und der Halte-Hinweis wurde angepasst.
- 📊 **Chicago — „Chicago"-Zähler in der Statistik** — Die Statistik auf dem Startbildschirm zeigt neben Spiele/Siege/Niederlagen jetzt einen vierten Wert **„Chicago"**: wie oft du per Chicago (drei 1er) gewonnen hast.

## 0.7.49

- ⏸ **Kniffel & Chicago — echte Pause (wie Glücksrad)** — Wird der Tab in den Hintergrund geschoben, pausiert das Spiel jetzt automatisch: laufende Wartezeiten, KI-Züge und die Würfelbecher-Animation werden **eingefroren** und beim Zurückkehren exakt dort fortgesetzt (kein Vorspringen mehr, kein Auseinanderlaufen von Anzeige und echtem Spielstand). Zusätzlich ein **manueller Pause-Button** ⏸ in der Kopfzeile (auch per Taste **P**); fortsetzen per Klick auf die Pause-Anzeige, den Button oder P. Während der Pause ist alles stumm.

## 0.7.48

- 🤖 **Chicago — KI sagt jetzt chancenoptimal an (inkl. „klein")** — Bisher sagte die KI als Vorleger nie „klein" an und ließ damit starke Tief-Ansagen liegen. Jetzt bewertet sie alle Kombinationen aus Wertung (groß/klein/ohne 1) und Richtung (hoch/tief) über die tatsächliche Gegner-Schlagwahrscheinlichkeit und nimmt die am schwersten zu schlagende Ansage. Beispiel: **1·1·2** wird als **„4 tief (klein)"** angesagt (nur durch Chicago schlagbar) statt „202 hoch (groß)". Mit einer 6 bleibt es bei der natürlichen Lesart, z. B. **6·2·4 → „66 hoch (ohne 1)"**.
- 🪧 **Chicago — Ansage zeigt immer die Wertung** — In der „Zu schlagen"-Zeile stand bei „groß" bisher kein Wertungs-Wort (nur „… (hoch)"). Jetzt steht die Wertung immer dabei, z. B. „Zu schlagen: 12 auf 3 (tief · groß)", damit klar ist, wie 1 und 6 zählen.

## 0.7.47

- 🐛 **Chicago — Grammatik in den Bierfilz-Bannern** — Wenn DU einen Bierfilz bekamst oder abwarfst, stand fälschlich „Du bekommt einen Bierfilz" / „Du wirft einen Bierfilz ab". Jetzt korrekt in der 2. Person: „Du bekommst einen Bierfilz" / „Du wirfst einen Bierfilz ab" (KI bleibt „… bekommt/wirft"). DE und EN. Kniffel wurde geprüft — Sieg-/Niederlagentexte waren bereits korrekt.

## 0.7.46

- 🎉 **Kniffel — Konfettiregen beim Sieg** — Gewinnt der Spieler, regnet es jetzt Konfetti (wie beim Glücksrad und Chicago), zusammen mit dem Gewinn-Sound.

## 0.7.45

- 🪧 **Chicago — Hinweise als Mitte-Banner statt schneller Toast** — Vorlage (Ansage), Bierfilz-Aufnahme/-Abwurf und ein KI-Chicago erscheinen jetzt als großes Banner in der Bildschirmmitte, das **langsam nach oben ausfliegt**, statt eines schnellen kleinen Hinweises oben. Eigene Bierfilz-Aufnahme wird rot, Abwurf/Vorlage golden hervorgehoben. Die Anzeigedauer skaliert mit dem **Tempo-Regler** (Pausen), damit der Hinweis bei langsamerem Spiel länger steht.

## 0.7.44

- 🎲 **Chicago — „ohne 1" nur bei einer 6** — Die Ansage „ohne 1" unterscheidet sich von „klein" nur durch die 6 (zählt 60 statt 6). Ohne eine 6 im Wurf ist sie identisch mit „klein" und damit sinnlos (z. B. 3 4 1: groß 107, klein 8, ohne 1 8). Der Knopf und die Vorschau zeigen „ohne 1" jetzt nur noch, wenn tatsächlich eine 6 dabei ist. Die KI hat das ohnehin schon so gehandhabt.

## 0.7.43

- 🔌 **Kniffel & Chicago: „Hier übernehmen" repariert** — Nach dem Schließen/Beenden eines Spiels und erneutem Öffnen erschien teils der Hinweis „Auf anderem Gerät aktiv", und der **„Übernehmen"**-Knopf funktionierte nicht (man musste ~30 s warten und neu laden). Ursache: Nach der Übernahme wurde die gerade frisch beanspruchte Session **sofort erneut** angefragt und dabei als „fremd gesperrt" gewertet. Die Übernahme lädt den Spielstand jetzt direkt, ohne doppeltes Beanspruchen — wie bei den Kartenspielen.

## 0.7.42

- 🎉 **Chicago — Sieg-Banner mit Konfetti, wenn DU Chicago würfelst** — Würfelt der Spieler drei 1er, hat er sofort gewonnen. Statt nur eines Hinweises erscheint nun ein **Sieg-Banner** mit **Gewinn-Sound** und **Konfettiregen** (wie beim Glücksrad): „CHICAGO! — Gewonnen nach X Runden". Danach die Wahl: **„KIs weiter zuschauen"** (die Runde/das Spiel läuft normal weiter) oder **„Spiel beenden"** (sofort Schluss, Sieg wird gewertet).

## 0.7.41

- 🤖 **Chicago — KI spielt jetzt wertungs- & richtungsbewusst** — Bisher hielt die KI stur 1er/6er und sagte als Vorleger immer „gross" an. Jetzt richtet sie ihr **Halten** nach der angesagten Wertung (groß/klein/**ohne 1**) **und** Richtung (hoch/tief) aus und **sagt selbst sinnvoll an**: mit einer 1 → *gross hoch*, mit 6 aber ohne 1 → **ohne 1 hoch** (nimmt den Gegnern die starke 100), bei niedrigen Augen → *gross tief*. Schwierigkeitsgrade greifen wieder spürbar (leicht zufälliger, mittel reizt nicht alles aus, schwer spielt optimal inkl. 6er-Trick nur wenn es passt).
- 🗣️ **„Zu schlagen" zeigt die Wertung** — bei einer „ohne 1"- oder „klein"-Ansage steht sie jetzt mit in der Klammer, z. B. **„Zu schlagen: 69 auf 3 (hoch · ohne 1)"**.

## 0.7.40

- 🎲 **Chicago — neue Ansage „Ohne 1"** — Der Vorleger kann jetzt zusätzlich zu *groß* (1 = 100, 6 = 60) und *klein* (1 = 1, 6 = 6) auch **„ohne 1"** ansagen: dann zählt die **1** in der ganzen Runde **nur 1** (statt 100), die **6** bleibt **60**. **Chicago (drei 1er)** ist davon ausgenommen und gewinnt weiterhin sofort. Die Ansage-Auswahl zeigt alle drei Wertungen mit der jeweils tatsächlichen Punktzahl, und die laufende Ansage weist *„ohne 1"* bzw. *„klein"* für die Mitspieler aus.

## 0.7.39

- 🗂️ **Spiele im Mitgliederbereich gruppiert** — die lange Liste einzelner Karten ist jetzt in **drei aufklappbare Kategorien** (Accordion) gegliedert: **Kartenspiele** (66, Schnapsen 20-Ab, Schwimmen, Mau-Mau, Präsident), **Quizspiele** (Jeopardy, Glücksrad) und **Würfelspiele** (Kniffel, Chicago). Innerhalb jeder Kategorie liegen die Spiele als kompakte Kacheln (Icon, Titel, Kurzbeschreibung) im 2-spaltigen Raster — auf dem Handy einspaltig. Der **auf-/zugeklappte Zustand wird pro Kategorie gemerkt** (localStorage). Standardmässig sind die Kartenspiele offen, der Rest zugeklappt — das verkürzt die Seite deutlich.

## 0.7.38

- 🎲 **Chicago — drei Korrekturen:**
  - **Becher-Animation sauber** — ab und zu (v. a. beim 3. Wurf) blitzten die Würfel kurz auf dem Tisch auf, **bevor** der Becher wackelte. Das Ausgangsbild wird jetzt vor dem Schütteln festgeschrieben (gehaltene Würfel sichtbar, alle anderen verdeckt).
  - **Chicago = sofort gewonnen** — wer **drei 1er** würfelt, ist **sofort gerettet** und raus; die übrigen Spieler spielen die Runde regulär zu Ende (**„Mit ist Shit"** bleibt). Beim Spieler wird automatisch stehengeblieben (keine Ansage/kein Re-Roll nötig), mit Jubel-Hinweis und Sound — auch für die KI.
  - **Mehr Sound** — **negativer** Klang, wenn man selbst einen **Bierfilz aufnimmt**, ein **leicht positiver**, wenn eine **KI** einen Filz bekommt, und ein **positiver** beim **Abwurf** eines Filzes.

## 0.7.37

- 🎲 **Chicago-Verbesserungen** — Würfel können **innerhalb eines Wurfs** an- und wieder **abgewählt** werden; **sobald erneut gewürfelt** wird, sind die gehaltenen Würfel fix (kein Zurück in den Becher). Beim **Stehenbleiben** wird die **tatsächliche Punktzahl** angezeigt (gross/klein direkt als Auswahl, z. B. „161" / „7"), zusätzlich live unter den Würfeln. **„Zu schlagen"** zeigt jetzt korrekt die **Ansage des Vorlegers, fix für die ganze Runde** (statt sich mit jedem KI-Wurf zu ändern). Die **restlichen Bierfilze** stehen im Phasen-Badge. Der Begriff „Fish" wurde entfernt — solche Würfe erscheinen einfach als Punktzahl.
- 🃏 **Button-Darstellung korrigiert (Kniffel & Chicago)** — Die Buttons **„Schließen"** (Spielende) und **„Zurücksetzen"** (Einstellungen) erhielten die fehlende Basis-Stilklasse und werden nun korrekt dargestellt.

## 0.7.36

- 🔧 **Kniffel & Chicago vollständig integriert** — Beide Würfelspiele waren in zentralen Registern noch nicht eingetragen. Jetzt nachgezogen: **Admin-Anzeige „wer spielt gerade"** (Benutzerliste), **Home-Assistant-Sensoren** (`sensor.mypage_aktiv_kniffel` / `…_chicago` + Gesamtübersicht) und — am wichtigsten — die **Backup-Aufnahme**: Spielstände/Verläufe von Kniffel und Chicago werden nun in Sicherungen ein- und zurückgespielt (vorher fehlten sie im Backup-Filter). Die Spielregeln (📖) waren bereits angebunden.

## 0.7.35

- 🎲 **Neues Spiel: Chicago (Tschigg)** — Der Kneipen-Würfelklassiker gegen **2–3 KI** (Schwierigkeit wählbar). Mit **3 Würfeln** und bis zu 3 Würfen; **1 = 100, 6 = 60**. Der **Vorleger** bestimmt das **Wurf-Limit der Runde** und sagt **hoch/tief** sowie die Wertung (**gross/klein**) an. Mit **Becher-Tricks** (zwei 6er → eine 1; drei 6er → zwei 1er), **Chicago** (drei 1er = sofort gerettet) und **Fish**, Regel **„Mit ist Shit"**. **Bierfilz-Match (n+1)**: Phase 1 sammelt der Schlechteste, Phase 2 wirft der Beste ab — wer zuletzt Filze hat, verliert. Würfelbecher-Animation, Bierfilz-Anzeige, Ansage-UI, Spielende-Dialog, Statistik, Regeln DE/EN, Menü-Kachel, Tab-/Geräte-Schutz — alles server-autoritativ & fortsetzbar.

## 0.7.34

- 🛠️ **Startfehler behoben** — Das Add-on startete in v0.7.33 nicht (`ModuleNotFoundError: game_kniffel`), weil die neuen Dateien `game_dice.py`, `game_kniffel.py` und die Kniffel-Regeln **nicht ins Docker-Image kopiert** wurden (das Dockerfile listet jedes Spielmodul einzeln auf). Die fehlenden `COPY`-Zeilen wurden ergänzt.

## 0.7.33

- 🎲 **Neues Spiel: Kniffel** — Der Würfelklassiker gegen **1–2 KI-Gegner** (Schwierigkeit Leicht/Mittel/Schwer). Pro Zug bis zu **dreimal würfeln**, beliebige Würfel **halten** und in eines der **13 Felder** eintragen — mit **63er-Bonus** und **Kniffel-Bonus** (inkl. Joker). Server-autoritativ und seed-deterministisch (manipulationssicher, auf jedem Gerät fortsetzbar). Highlights:
  - **Würfelbecher-Animation**: Becher erscheint, **schüttelt**, **kippt um** und die Würfel **fallen** mit Bounce und Zufalls-Streuung auf den Tisch — Tempo über die **Würfeldauer** einstellbar, dazu Regler für **Pause zwischen Aktionen**, **KI-Geschwindigkeit** und **Sound** (materialechtes Würfel-„Tok" statt Pieptöne).
  - **Wertungsblock** zentral neben den Würfeln (auf schmalen/niedrigen Schirmen als ein-/ausklappbares Overlay), **Spielende-Dialog** mit Endklassement, **Statistik** (Spiele/Siege/Niederlagen/Bestwert) auf dem Startbildschirm.
  - **Tab-/Geräte-Schutz** wie bei den anderen Spielen, Regeln-Doku DE/EN, vollständig lokalisiert.

## 0.7.32

- 🧹 **Aufgeräumte Benutzerliste** — Die Aktions-Buttons pro Konto sind jetzt durchgehend **kompakte Icons** statt teils Text: „Passwort" → 🔑, „Quota" → 💾, „Freigeben" → ✅. Der **Sprach-Knopf** zeigt nur noch **DE/EN** (ohne 🌐-Kugel). Die Beschriftung steckt jeweils im **Mouseover-Tooltip** — so passt die Zeile auch bei vielen Optionen wieder sauber nebeneinander.

## 0.7.31

- 🃏 **Kartenflug des Spielers in Firefox repariert (66 & 20AB)** — Auf manchen Browsern (v. a. **Firefox**, auch auf älteren Tablets) **sprang die selbst gespielte Karte ohne Flug-Animation sofort auf den Tisch**, während die KI-Karten korrekt flogen. Ursache: Der Spieler-Flug stieß die CSS-Transition nur per `requestAnimationFrame` an — Firefox fasst „Klon erscheint" und „Ziel gesetzt" dann zu einem Schritt zusammen, sodass kein Flug entsteht. Jetzt wird (wie bei den bereits funktionierenden KI-Flügen) vor dem Start ein **Reflow erzwungen**, damit die Startposition zuverlässig festgeschrieben wird. Betrifft Spieler-Flug, Stich-Einzug und Trumpf-/Bube-Tausch in beiden Spielen.

## 0.7.30

- 🌐 **Zweisprachige Mitglieder-Mails (DE/EN)** — Jedes Mitglied hat jetzt ein **Sprachfeld** (Deutsch/Englisch), das bestimmt, in welcher Sprache **alle automatischen E-Mails** ankommen: Zugangsdaten/Willkommen, neues Passwort, Passwort-Zurücksetzen, E-Mail-Bestätigung, „Konto besteht bereits", Konto-Freischaltung, Kommentar-Antworten und die Postfach-Erinnerung. Bei der **Selbst-Registrierung** wird die Sprache automatisch aus der gewählten Seitensprache übernommen; beim **Anlegen im Admin** ist sie wählbar und lässt sich jederzeit über den neuen **🌐-Knopf** in der Benutzerliste umschalten. Mitglieder können ihre Mail-Sprache zudem **selbst im Profil** einstellen. Sämtliche Mailtexte liegen nun lokalisiert in `de.json`/`en.json`.

## 0.7.29

- 🃏 **Präsident: klarerer Spiel-Hinweis & hilfreichere Tipps** — Der verwirrende Platzhalter „Gleichen Rang wählen, dann Spielen drücken" wurde ersetzt durch **„Karte(n) antippen, dann ‚Spielen' – mehrere nur gleichen Werts"**. Die **💡 Tipp-Funktion** wurde von Grund auf überarbeitet: Statt überwiegend „Passen" zu empfehlen, folgt sie jetzt einer echten Strategie (kleine Karten zuerst loswerden, beim Ausspielen **Paare/Drillinge** legen um Gegner zum Passen zu zwingen, günstig überbieten statt zu passen, hohe Karten für die Endphase aufsparen, Gegner blockieren die kurz vorm Ausspielen stehen). Jeder Tipp zeigt zusätzlich eine **kurze Begründung** an (z. B. „— niedrige Karten zuerst loswerden", „— hohe Karten für später aufsparen").

## 0.7.28

- 📱 **Mobile Admin-Ansicht korrigiert** — Im **Benutzer-Tab** (und allen anderen Listen wie Projekte, Seiten, Formulare, Alben, Dateien) lagen auf schmalen Bildschirmen die vielen Aktions-Buttons über dem Namen und waren nicht bedienbar. Die Listenzeilen werden auf Handys jetzt **vertikal gestapelt**: Name/Info oben, die Aktions-Buttons darunter mit **Umbruch** — alles wieder antippbar. Zudem wird im **mobilen Admin-Header** der Schriftzug „MyPage" ausgeblendet (das Haus-Icon bleibt), damit mehr Platz für die Tab-Navigation bleibt.

## 0.7.27

- 🔍 **Volltextsuche** — Eine neue, optionale Suche durchsucht **Blog-Beiträge, Projekte und Seiten** (Titel, Inhalt und Tags, jeweils DE & EN). Ist sie im Design-Tab aktiviert, erscheint ein **Suchfeld im Kopfbereich** der Startseite; die Ergebnisseite (`/suche`) zeigt pro Treffer die Art (Beitrag/Projekt/Seite), den Titel und einen **Auszug mit hervorgehobenen Suchbegriffen**. **Mitglieder-Inhalte** (gesperrte Beiträge/Seiten) erscheinen für Gäste nur als Titel mit 🔒, **ohne Inhalts-Vorschau** — Mitglieder sehen nach Anmeldung die volle Vorschau. Die Suchseite ist auf `noindex` gesetzt.

## 0.7.26

- 📎 **Verschlüsselte Datei-Anhänge in Nachrichten** — Mitglieder können an eine Nachricht eine **Datei anhängen** (max. 25 MB; Bilder, PDF, Office-Dokumente, Archive, Audio/Video). Anhänge werden — wie der Nachrichtentext — **mit Fernet verschlüsselt** auf der Platte abgelegt (`dm_files/`) und nur für die Gesprächsteilnehmer beim Download wieder entschlüsselt; sie werden immer als Datei-Download ausgeliefert (nie inline ausgeführt). Eine Nachricht darf auch **nur aus einem Anhang** bestehen. Beim endgültigen Löschen einer Nachricht wird die Anhang-Datei mitentfernt; Backups sichern die verschlüsselten Anhänge mit.

## 0.7.25

- 📢 **Admin-Rundnachricht an alle Mitglieder** — Im Benutzer-Tab kannst du eine **Ankündigung** verfassen, die im **Postfach aller Mitglieder** landet (verschlüsselt wie normale Nachrichten). Sie erscheint als Unterhaltung mit deinem Seitentitel und 📢-Markierung; Mitglieder können sie lesen und für sich löschen, aber **nicht beantworten**. Setzt aktivierte Mitglieder-Nachrichten voraus.

## 0.7.24

- 👥 **Mitglieder-Verzeichnis (opt-in)** — Mitglieder können sich freiwillig mit **Avatar** und **Kurzvorstellung** in einem internen Verzeichnis zeigen, damit man weiß, wem man schreibt. Sichtbarkeit steuert jedes Mitglied selbst im Profil (Standard: verborgen). Vom Verzeichnis führt ein **„Schreiben"-Knopf** direkt in die Nachrichten (sofern das Mitglied Nachrichten empfängt). Avatare werden quadratisch zugeschnitten, auf 256 px verkleinert und **ohne EXIF-Metadaten** als JPEG gespeichert. Global im Design-Tab ein-/ausschaltbar; das Verzeichnis ist nur für eingeloggte Mitglieder sichtbar.

## 0.7.23

- 🐛 **2FA: Backup-Codes wurden nach dem Einrichten nicht angezeigt** — Nach dem Aktivieren (und beim Neu-Erzeugen) wurden die Backup-Codes sofort wieder ausgeblendet, weil die anschließende Status-Aktualisierung sie überdeckte. Reihenfolge korrigiert: Status zuerst, Codes danach — sie bleiben jetzt sichtbar. Wer 2FA bereits aktiviert hat, holt sich über **„Backup-Codes neu erzeugen"** einen sichtbaren Satz.

## 0.7.22

- 🔔 **HA-Benachrichtigung bei neuer Mitglieder-Nachricht** — Optionaler Schalter (Design-Tab): Bekommt ein Mitglied eine neue Nachricht, erhält der **Betreiber** sofort eine Home-Assistant-Benachrichtigung — ohne Inhalt, je Empfänger zusammengefasst (gleiche Notification-ID, kein Zuspammen). Standard aus; greift nur unter Home Assistant.

## 0.7.21

- 🔐 **Zwei-Faktor-Authentifizierung (2FA) für den Admin** — Der direkte Login (Port 17761) lässt sich optional mit einem zeitbasierten Einmalcode (TOTP, RFC 6238) absichern. Einrichtung im Tab **System → 2FA**: QR-Code scannen (Google Authenticator, Aegis, 1Password …) oder Geheimnis manuell eintragen, mit einem Code bestätigen — danach verlangt der Login nach Benutzername/Passwort zusätzlich den Code. Es gibt **10 einmalige Backup-Codes** (für den Fall eines verlorenen Geräts), neu erzeugbar. **Über Home Assistant (Ingress) ist 2FA bewusst nicht erforderlich**, da HA die Authentifizierung dort bereits übernimmt. Das TOTP-Verfahren ist mit der Standardbibliothek umgesetzt; Secret und (gehashte) Backup-Codes liegen in `admin_2fa.json` und werden vom Backup mitgesichert.

## 0.7.20

- 🗑 **Nachrichten löschen** — Mitglieder können einzelne Nachrichten (✕ an der Sprechblase) oder eine ganze Unterhaltung (🗑 in der Kopfzeile) löschen. Das Löschen wirkt **nur für einen selbst** — die Gegenseite behält ihre Sicht; erst wenn beide gelöscht haben (oder ein Konto entfernt wurde), wird der Eintrag endgültig aus `dm.json` entfernt.
- ⏰ **Erinnerungs-Mail bei ungelesenen Nachrichten** — Bleibt eine neue Nachricht **3 Stunden ungelesen**, bekommt der Empfänger eine **E-Mail** (sofern Mailserver + öffentliche URL gesetzt). Die Mail enthält **bewusst keinen Inhalt und keinen Absender** — nur einen Hinweis und den **Link zum Postfach**. Pro ungelesener Nachricht wird höchstens **einmal** erinnert; ein Hintergrund-Dienst prüft das alle 15 Minuten.

## 0.7.19

- ✉️ **Mitglieder-Nachrichten (verschlüsselt)** — Eingeloggte Mitglieder können sich im geschützten Bereich gegenseitig private Nachrichten schreiben: neues **Postfach** mit Unterhaltungen, Ungelesen-Zähler und Empfänger-Auswahl per **durchsuchbarem Dropdown** (zeigt nur Mitglieder, die Nachrichten empfangen). Die **Nachrichtentexte werden verschlüsselt** auf der Platte gespeichert (Fernet/AES, Schlüssel in `dm.key`) — Metadaten wie Zeitstempel bleiben für die Listenansicht im Klartext. **Pro Mitglied abschaltbar**: jedes Mitglied kann den Empfang im eigenen Profil deaktivieren, der Admin kann es zusätzlich pro Mitglied erzwingen. Global im Design-Tab ein-/ausschaltbar. **Backup/Restore** sichern `dm.json` und `dm.key` mit, sodass verschlüsselte Nachrichten nach einer Wiederherstellung lesbar bleiben.

## 0.7.18

- 🔒 **CodeQL: Open-Redirect-Warnungen behoben** — Beim Absenden eines Blog-Kommentars wird das Redirect-Ziel jetzt aus dem **validierten Beitrag** (`post['id']`) statt direkt aus dem URL-Parameter gebildet. Funktional identisch, aber ohne Taint-Fluss von der Anfrage in `redirect()` (2 MEDIUM-Findings).

## 0.7.17

- ✏️ **Markdown-Editor an weiteren Feldern** — Der Editor-Button (Werkzeugleiste + Live-Vorschau) ist jetzt überall verfügbar, wo Text als Markdown gerendert wird: **Wartungsmodus-Text**, **Formular-Danke-Text**, **Login-Nachricht je Benutzer** und **Standort-Öffnungszeiten** (zusätzlich zu Blog, Seiten, Projekten, Bio, Newsletter, Formular-Einleitung, Tipps und FAQ-Antworten).

## 0.7.16

- 💅 **Design-Vorlagen einzeilig & scrollbar** — Die Vorlagen-Galerie im Design-Tab bricht nicht mehr auf mehrere Zeilen um, sondern bleibt eine Zeile mit horizontalem Scrollen und denselben Rand-Pfeilen wie die Admin-Tableiste (zeigen an, dass links/rechts weitere Vorlagen sind).

## 0.7.15

- ⏳ **Countdown auch im Wartungsmodus** — Ist ein Countdown eingerichtet, erscheint er jetzt zusätzlich auf der „Seite im Aufbau"-Vollbildseite (Wartungsmodus) — fertige Coming-Soon-Seite inkl. „Benachrichtige mich"-Newsletter-Button, der dort auch während des Wartungsmodus funktioniert. (Countdown-Markup intern in ein wiederverwendbares Partial ausgelagert.)
- ◀▶ **Admin-Tableiste: Scroll-Pfeile** — Passt die Tab-Navigation nicht in die Breite, erscheinen an den Rändern dezente Pfeile mit Verlauf, die anzeigen, dass links/rechts weitere Tabs sind (klickbar zum Scrollen). Der aktive Tab wird beim Wechsel automatisch in den sichtbaren Bereich gerückt.

## 0.7.14

- ⏳ **Countdown-Sektion** — Neuer Startseiten-Abschnitt, der sichtbar auf ein Zieldatum/-zeit herunterzählt (Eröffnung, Launch, Veranstaltung …). Kacheln für Tage/Stunden/Minuten/Sekunden im Karten-Stil mit Akzentfarbe, theme-bewusst — passt sich automatisch ans gewählte Design an. Konfigurierbar: Überschrift, Untertitel und optionales Bild darüber (alle DE/EN), frei wählbarer „Es ist soweit!"-Text bei Ablauf, und ein **optionaler „Benachrichtige mich"-Button**, über den Besucher ihre E-Mail fürs Newsletter-Abo hinterlegen (mit Bestätigung direkt auf der Startseite). Wie jede Sektion: per Drag sortierbar, ein-/ausblendbar, sogar „nur für Mitglieder". Leeres Zieldatum = Abschnitt aus.

## 0.7.13

- 🐳 **Standalone-Betrieb dokumentiert** — MyPage lässt sich auch ohne Home Assistant als reiner Docker-Container betreiben. Neu im Repo: `docker-compose.yml`, `options.example.json` und eine Schritt-für-Schritt-Anleitung **[STANDALONE.md](STANDALONE.md)** / **[STANDALONE.en.md](STANDALONE.en.md)** (inkl. Konfigurations-Tabelle, HTTPS via Caddy, Updates/Backup, Sicherheitshinweise). Keine Code-Änderung — die HA-Funktionen (Sensoren/Notifications/Ingress) waren schon immer optional und werden ohne `SUPERVISOR_TOKEN` übersprungen.

## 0.7.12

- 🔗 **Teilen-Buttons auch auf Projekt-Detailseiten** — Die im Design-Tab aktivierbaren Teilen-Buttons erscheinen jetzt nicht nur unter Blog-Beiträgen, sondern auch am Ende von Projekt-Detailseiten (`/p/<id>`).

## 0.7.11

- ↪️ **Weiterleitungen (301/302)** — Neuer Bereich im System-Tab: alte/geänderte Adressen dauerhaft (301) oder temporär (302) auf eine neue Adresse umleiten (interner Pfad oder vollständige URL). Greift bewusst nur für nicht (mehr) existierende Pfade, sodass echte Seiten nie überschrieben werden. Ideal nach Slug-Änderungen, damit alte Links/Lesezeichen weiter funktionieren. Regeln liegen in `site.json` (im Backup).

## 0.7.10

- 🔗 **Teilen-Buttons unter Blog-Beiträgen** — Im Design-Tab aktivierbar (Standard aus). Zeigt unter jedem Beitrag Buttons für **WhatsApp, X, Facebook, LinkedIn, E-Mail** und **Link kopieren** sowie auf Mobilgeräten den nativen Teilen-Dialog. Datenschutzfreundlich: reine Share-Links, kein Tracking-Skript, es wird nichts von Drittanbietern nachgeladen.

## 0.7.9

- 🔎 **Search-Console-Verifizierung** — Im Design-Tab zwei neue (optionale) Felder für den **Google-Search-Console-** und **Bing-Webmaster-Code**. MyPage setzt daraus das passende Meta-Tag in den Kopf der Startseite (HTML-Tag-Methode). Man kann auch das ganze Meta-Tag einfügen — der Code wird herausgelesen und auf unbedenkliche Zeichen gefiltert. Leer = nichts passiert.

## 0.7.8

- 🔒 **Fotoalben nur für Mitglieder** — Wie bei Blog/Seiten gibt es jetzt je Album einen Schalter „🔒 Nur für Mitglieder". Gäste sehen statt der Fotos eine Schloss-Karte (Titel + Anzahl + Login-Link); die Bild-Adressen des Albums werden für sie nicht ausgeliefert. Eingeloggte Mitglieder sehen das Album normal. Im statischen Export bleiben gesperrte Alben außen vor.

## 0.7.7

- 💅 **Admin-Tableiste einzeilig** — Durch die neuen Tabs (Seiten, Formulare) brach die Navigationsleiste im Admin-Panel auf zwei Zeilen um. Sie bleibt jetzt auf einer Linie und wird bei Platzmangel horizontal scrollbar.

## 0.7.6

- 🔒 **Mitglieder-only-Inhalte** — Blog-Beiträge, eigene Seiten und ganze Startseiten-Sektionen lassen sich auf **angemeldete Mitglieder** beschränken. Beiträge/Seiten: Schalter „🔒 Nur für Mitglieder" im Editor; Gäste sehen in der Liste ein Schloss und auf der Seite nur Titel + kurzen Anriss + „Zum Mitglieder-Login" (Kommentare/Galerie/Video verborgen), Mitglieder sehen alles. Sektionen: neues Schloss-Symbol je Abschnitt im Tab „Inhalt" — für Gäste komplett ausgeblendet (inkl. Navigation), für Mitglieder sichtbar. Der Anriss zeigt höchstens die Hälfte des Textes, sodass auch kurze Inhalte geschützt bleiben; Export/Suchmaschinen sehen nichts Geschütztes.

## 0.7.5

- 📢 **Ankündigungs-Banner** — Eine schmale Hinweisleiste ganz oben auf allen öffentlichen Seiten (z. B. „Sommerfest am 12.7.!"). Text in DE/EN, optionaler Link (URL oder interner Pfad) mit eigenem Link-Text, in Akzentfarbe. Wahlweise **schließbar** (Besucher kann es ausblenden; bei geändertem Text erscheint es erneut). Einstellbar im Design-Tab.

## 0.7.4

- 🧾 **Formular-Baukasten** — Neben dem einen Kontaktformular lassen sich jetzt **beliebige Formulare** anlegen (Veranstaltungs-Anmeldung, Umfrage, Anfrage …). Neuer Admin-Tab **„Formulare"** mit Feld-Editor: Feldtypen **Text, mehrzeilig, E-Mail, Telefon, Zahl, Datum, Auswahl (Dropdown), Auswahl (Radio), Kontrollkästchen**, je Feld DE/EN-Bezeichnung, Platzhalter, Pflicht-Schalter und Optionen; Felder per Drag sortierbar. Einleitung & Danke-Text in Markdown (DE/EN). Jedes Formular ist unter `/formular/<slug>` erreichbar (optionaler Navi-Eintrag, Entwurf/Veröffentlicht, Vorschau). **Einsendungen** erscheinen im Tab „Nachrichten" (mit 📋-Markierung und allen Feldern) und lösen — je Formular abschaltbar — dieselbe Benachrichtigung wie das Kontaktformular aus (E-Mail/Telegram/HA). Spam-Schutz wie gehabt: Honeypot, Rechen-Captcha und Rate-Limit.

## 0.7.3

- 🎨 **Design-Vorlagen (1-Klick-Stile)** — Oben im Design-Tab gibt es jetzt eine Galerie fertiger Vorlagen: **Elegant Dunkel, Hell & Clean, Verspielt, Tech Neon, Magazin, Natur Warm** und **Standard**. Jede Kachel zeigt eine Mini-Vorschau ihres Looks; ein Klick setzt **Modus, Akzentfarbe, Schrift und Layout** auf einmal. Die Felder werden nur gefüllt — erst „Speichern" wendet die Vorlage an, sodass man gefahrlos durchprobieren kann. Eigenes CSS bleibt unangetastet.

## 0.7.2

- 🧹 **Speicher aufräumen** — Neuer Knopf im System-Tab entfernt hochgeladene Bilder, die in keinem Beitrag, keiner Seite, keinem Projekt und keinem Album mehr verwendet werden (z. B. nach dem Löschen einer Seite). Vor dem Löschen werden Anzahl und freigegebener Speicher angezeigt; **geteilte Bilder bleiben erhalten** (es wird über alle Verweise geprüft). Die Aktion landet im Audit-Log.
- ✍️ **Markdown-Editor auch im Newsletter** — Das Newsletter-Textfeld hat jetzt denselben Editor mit Werkzeugleiste und Live-Vorschau wie Blog und Seiten.

## 0.7.1

- 🖼️ **Markdown-Editor: Bilder, Tabellen & mehr** — Die Werkzeugleiste hat drei neue Knöpfe: **Bild** (URL eingeben **oder** leer lassen und eine Datei direkt hochladen → wird optimiert und um Metadaten/GPS bereinigt), **Tabelle** (fügt eine Vorlage ein) und **Trennlinie**. Die Live-Vorschau zeigt Bilder, Tabellen und Trennlinien jetzt mit an. Damit Tabellen und Codeblöcke auch auf der öffentlichen Seite korrekt erscheinen, sind die Markdown-Erweiterungen `tables` und `fenced_code` aktiviert (gilt für Blog, eigene Seiten, Projekt-Details und Bio).

## 0.7.0

- 📄 **Eigene Seiten** — Neben Startseite und Blog lassen sich jetzt **eigenständige Unterseiten** anlegen (z. B. „Über uns", „Anfahrt", „Vereinsordnung"). Jede Seite hat eine eigene Adresse unter `/seite/<slug>` und Inhalt in **Markdown** (DE/EN, gleicher Editor mit Live-Vorschau wie beim Blog). Pro Seite: frei wählbare Adresse (oder automatisch aus dem Titel; reservierte/doppelte werden umgangen), Schalter **„In der Navigation zeigen"** und **Veröffentlicht/Entwurf** (Entwürfe nur über die Admin-Vorschau sichtbar). Reihenfolge per Drag & Drop. Sichtbare Seiten landen automatisch in `sitemap.xml` und im statischen Export; die Daten liegen in `site.json` (im Backup). Neuer Admin-Tab **„Seiten"**.

## 0.6.161

- 🔐 **Bild-Uploads: EXIF-Orientierung + Metadaten entfernt** — Hochgeladene Bilder werden jetzt vor dem Speichern korrekt nach ihrer EXIF-Orientierung gedreht (Handy-Hochkant-Fotos erscheinen richtig herum), und beim WebP-Re-Encode werden sämtliche Metadaten verworfen — inklusive eines evtl. eingebetteten **GPS-Standorts**. (GIFs bleiben für die Animation unverändert.)

## 0.6.160

- 👁 **Aufrufe je Blog-Beitrag** — Jeder Beitrag zählt jetzt seine Aufrufe (ohne Bots). Die Zahl steht im Admin in der Beitragsliste und erscheint dezent neben dem Datum auf der Beitragsseite. Zähler in `stats.json` (im Backup).
- 💅 **Reaktions-Buttons: Emoji zentriert** — Ohne Zähler (0 Reaktionen) saßen die Emojis durch das leere Zähler-Feld leicht links; jetzt sind sie sauber mittig, das Zähler-Feld erscheint erst ab der ersten Reaktion.

## 0.6.159

- 💬 **Kommentar-Antworten & Autor-Benachrichtigung** — Mitglieder können jetzt auf Blog-Kommentare antworten (Antwort-Threads, eine Ebene eingerückt). Antwortet jemand auf einen Kommentar, erhält dessen Autor – sofern ein Mailserver konfiguriert ist – eine E-Mail mit Vorschau und Link zur Diskussion (nicht bei Antwort auf den eigenen Kommentar).

## 0.6.158

- 📰 **Newsletter / Blog-Abo** — Besucher können den Newsletter auf der Blog-Seite abonnieren (Double-Opt-in: Eintrag → Bestätigungs-Mail → bestätigt). Im Blog-Tab schreibst du eine Nachricht (Betreff + Markdown) und sendest sie an alle bestätigten Abonnenten; jede Mail enthält einen Abmelde-Link. Abonnentenliste mit Anzahl und Einzel-Löschen. Schutz: Honeypot, Rate-Limit, keine E-Mail-Enumeration. Aktivierbar im Design-Tab (Standard aus); benötigt SMTP + öffentliche URL. Liste in `subscribers.json` (im Backup).

## 0.6.157

- 🛡️ **Admin-Protokoll (Audit-Log)** — Im System-Tab werden jetzt sicherheitsrelevante Admin-Aktionen mit Zeitpunkt und IP protokolliert: erfolgreiche und fehlgeschlagene Logins, Benutzer angelegt/gelöscht/freigegeben, Passwort/Quota/Spiele geändert, Einstellungen gespeichert und Backup eingespielt. Die letzten 500 Einträge liegen in `audit.json` und werden im Backup mitgesichert.

## 0.6.156

- 🔔 **„Offene Freigaben" in Home Assistant** — Neuer Sensor `sensor.mypage_pending_approvals` zeigt, wie viele selbst-registrierte (E-Mail-bestätigte) Konten auf deine Freigabe warten. Solange welche offen sind, bleibt zusätzlich eine **stehende HA-Benachrichtigung** sichtbar; sie verschwindet automatisch, sobald alles freigegeben ist. Aktualisiert sofort bei Bestätigung/Freigabe (sonst alle 2 Min).

## 0.6.155

- 👤 **Mitglieder: eigenes Profil** — Eingeloggte Mitglieder können im Bereich jetzt einen **Anzeigenamen** setzen (wird z. B. bei Blog-Kommentaren verwendet) und ihr **Passwort selbst ändern** (mit Eingabe des aktuellen Passworts). Beim Passwortwechsel bleibt die aktuelle Sitzung bestehen, andere Geräte werden abgemeldet.
- ℹ️ Hinweis: Die volle Breite des „Anzeigename"-Felds im Registrierungsformular ist seit 0.6.154 behoben — dafür muss das Add-on auf ≥ 0.6.154 aktualisiert sein.

## 0.6.154

- 💅 **Registrierung & Benutzerliste — kleine UI-Korrekturen** — Das Feld „Anzeigename" im Registrierungsformular ist jetzt so breit wie die übrigen Felder (das Captcha-Feld bleibt bewusst kompakt). In der Admin-Benutzerliste steht der Status selbst-registrierter Konten nicht mehr als langer Text in der Info-Zeile, sondern als kompaktes Badge direkt beim Namen (🆕 unbestätigt / ⏳ wartet auf Freigabe) — spart Platz und ist klarer.

## 0.6.153

- 📖 **Doku: eigener Abschnitt „Selbst-Registrierung"** — In DOCS.md ist die Selbst-Registrierung jetzt als ausführlicher, eigener Abschnitt beschrieben (Aktivieren, zweistufiger Ablauf, Vorgaben für neue Konten, Schutzmaßnahmen) statt nur als kurze Notiz.

## 0.6.152

- 🆕 **Selbst-Registrierung für Mitglieder** — Besucher können sich (wenn aktiviert) über „Konto erstellen" auf der Login-Seite selbst anmelden. Zweistufig: erst **E-Mail-Bestätigung** (Link, 24 h gültig), dann **Admin-Freigabe** (Button „Freigeben" in der Benutzerliste). Selbst-registrierte Konten starten ohne Spielezugang und mit einstellbarer Standard-Quota. Schutz: Captcha, Honeypot, Rate-Limit, keine E-Mail-Enumeration; HA-Benachrichtigung bei jeder Registrierung. Aktivierbar im Design-Tab (Standard aus); benötigt SMTP + öffentliche URL.

## 0.6.151

- 📖 **Dokumentation erweitert (DE/EN)** — DOCS.md und beide READMEs (DE/EN) dokumentieren jetzt die neuen Funktionen: Blog-Suche & Tags, Kommentare/Reaktionen, Self-Service-Passwort-Reset, abschaltbare Spiele pro Mitglied, Top-Seiten-Statistik, Spiel-Sensoren und Home-Assistant-Benachrichtigungen (inkl. neuer Option `ha_notify`).

## 0.6.150

- 🎮 **Spiele pro Mitglied abschaltbar** — In der Benutzerverwaltung gibt es jetzt pro Mitglied einen Schalter (🕹️/🚫), mit dem sich die Spiele für dieses Konto sperren lassen. Gesperrte Mitglieder sehen im Bereich keine Spiel-Kacheln mehr, und Spiel-Seiten/-APIs sind serverseitig blockiert (der Dateibereich bleibt normal nutzbar).
- 🧹 **Benutzerverwaltung aufgeräumt** — Die Buttons „Dateien" und „Login-Nachricht" sind jetzt platzsparend nur noch als Symbol mit Tooltip dargestellt.

## 0.6.149

- 💬 **Blog: Kommentare & Reaktionen für Mitglieder** — Angemeldete Mitglieder können Blog-Beiträge kommentieren und mit Emoji reagieren (👍 ❤️ 😄 🎉 👏, eine Reaktion pro Person, umschaltbar). Aktivierbar über einen neuen Schalter in den Design-Einstellungen (Standard: aus). Im Admin gibt es unter „Nachrichten" eine Moderationsliste, in der sich einzelne Kommentare löschen lassen; bei neuen Kommentaren kommt zusätzlich eine HA-Benachrichtigung. Kommentare werden im Backup mitgesichert.

## 0.6.148

- 📊 **Statistik: Top-Seiten** — Das Statistik-Dashboard zeigt jetzt zusätzlich die meistbesuchten Seiten (aus den letzten Aufrufen, ohne Bots). Für Blog-Beiträge und Projekt-Detailseiten wird der Titel angezeigt statt nur der Pfad.
- 🏷️ **Add-on-Option `ha_notify` beschriftet** — Die in 0.6.146 ergänzte Option zeigte im HA-Konfigurations-UI nur den Schlüssel; jetzt mit Name und Beschreibung (DE/EN).

## 0.6.147

- 🔎 **Blog: Suche & Schlagwörter (Tags)** — Beiträge können jetzt im Admin mit Schlagwörtern versehen werden (komma-getrennt, max. 8). Auf der Blog-Seite gibt es ein **Suchfeld** (durchsucht Titel, Text und Tags in DE+EN) und **Tag-Filter-Chips**; Suche und Tag lassen sich kombinieren. Auf jeder Beitragsseite werden die Tags angezeigt und verlinken auf die gefilterte Blog-Ansicht. Geplante/Entwurfs-Beiträge tauchen weder in der Suche noch in der Tag-Liste auf.

## 0.6.146

- 🔔 **Home-Assistant-Benachrichtigungen** — MyPage meldet sich jetzt aktiv in HA (persistente Benachrichtigung): bei **neuer Kontaktnachricht** (mit Absender + Vorschau) und bei **verdächtigen Anmeldeversuchen** (wenn eine IP wegen zu vieler Fehllogins gesperrt wird). Wiederholungen derselben IP überschreiben dieselbe Meldung statt zu spammen. Abschaltbar über die neue Add-on-Option `ha_notify` (Standard: an). Ergänzt die bestehenden Telegram-/E-Mail-Hinweise und die HA-Sensoren.

## 0.6.145

- 🔑 **Mitglieder: Passwort selbst zurücksetzen** — Auf der Login-Seite gibt es jetzt „Passwort vergessen?". Das Mitglied gibt seine E-Mail ein und bekommt einen zeitlich begrenzten Link (1 Stunde gültig), über den es ein neues Passwort setzen kann — ganz ohne Admin. Aus Sicherheitsgründen: immer dieselbe neutrale Rückmeldung (keine Rückschlüsse, ob eine E-Mail existiert), Token nur einmal verwendbar, Rate-Limit pro IP, und nach dem Zurücksetzen werden alle bestehenden Sitzungen beendet. Der Link erscheint nur, wenn E-Mail-Versand (SMTP) und die öffentliche URL konfiguriert sind.

## 0.6.144

- ⏱️ **Glücksrad-Finale: Zeitablauf wird sauber aufgelöst** — Läuft im Finale die Zeit ab, ohne dass gelöst wurde, passierte bisher nichts (die leere Eingabe wurde verschluckt, der Timeout nie festgeschrieben). Jetzt ertönt ein negativer Sound, anschließend deckt sich die Lösung langsam auf, und das Spiel wird beendet.
- 🔁 **Glücksrad-Finale: Countdown läuft serverautoritativ weiter** — Verlässt man das Spiel im Finale und kommt zurück, startet der Countdown nicht mehr von vorn, sondern macht mit der verbleibenden Zeit weiter (war die Zeit schon abgelaufen, wird sofort aufgelöst).

## 0.6.143

- 🎯 **Glücksrad: Start-Auslosung bleibt stehen** — Beim „Wer fängt an?" zu Spielbeginn drehen alle drei (Spieler, Lisa, Max) reihum. Bisher verschwand der erdrehte Betrag, sobald der nächste dran war. Jetzt zeigt eine feste Tafel die Beträge **aller** Spieler und füllt sich, bis alle drei gedreht haben. Erst wenn der Startspieler feststeht (kurz hervorgehoben) oder bei Gleichstand verschwindet die Tafel wieder. Wird nur zur Start-Auslosung angezeigt.

## 0.6.142

- 🖥️ **Glücksrad: neue Kategorie „Computer & IT"** — 20 neue Begriffe rund um Computer und IT (z. B. FESTPLATTE, ARBEITSSPEICHER, ZWISCHENABLAGE, HAUPTPLATINE, EINGABEAUFFORDERUNG). Bewusst echte deutsche Wörter, die sich vom englischen Begriff unterscheiden — nicht einfach das englische Wort.

## 0.6.141

- 🔒 **Sicherheit: CodeQL-Pfadwarnungen behoben** — Alle Spielstand-Dateipfade (66, 20 AB, Schwimmen, Mau-Mau, Präsident, Jeopardy, Glücksrad, Sitzungs-Log) werden jetzt über `safe_under`/`safe_join` zusammengesetzt statt direkt per f-String. Funktional unverändert (die UID war bereits regex-validiert), beseitigt aber die als „uncontrolled data in path expression" geflaggten Stellen.

## 0.6.140

- ⏸️ **Glücksrad: echte Pause (friert sofort ein)** — Bisher lief der gerade laufende Zug (Rad drehen, Buchstaben aufdecken) noch komplett zu Ende, bevor die Pause griff. Jetzt wird **sofort an Ort und Stelle eingefroren**: Das Rad hält mitten im Dreh an, die Buchstaben-Aufdeckung stoppt, Wartezeiten merken sich ihre Restzeit. Beim Fortsetzen läuft alles **genau dort** weiter (kein Springen zum Ergebnis). Gilt für Pause-Button, Leertaste und Auto-Pause beim Tab-Wechsel; auch Münzwurf und Finale-Countdown pausieren mit.

## 0.6.139

- ⏸️ **Glücksrad: Auto-Pause im Hintergrund** — Verlässt man den Tab/das Fenster, geht das Spiel jetzt automatisch in die normale Pause (Overlay) und ist stumm. Fortgesetzt wird **nur manuell** über den Pause-Button bzw. die Leertaste — kein automatisches Weiterlaufen mehr. Ein ReSync ist dabei nicht nötig, weil im Pausenzustand serverseitig nichts passiert.
- 💬 **Glücksrad: Hinweis beim Vokalkauf der KI** — Kauft Lisa oder Max einen Vokal, erscheint jetzt der Hinweis „… kauft einen Vokal (−250 €)" (vorher wurde er vom Treffer/Fehlversuch sofort überschrieben).
- 🔁 **Glücksrad: Rundensieger fängt die nächste Runde an** — Bisher rotierte der Startspieler stur. Jetzt beginnt die nächste Runde immer der, der die letzte gewonnen hat.

## 0.6.138

- ↩️ **Glücksrad: „neutrale Geldzahl"-Rad zurückgenommen** — Das in 0.6.137 eingeführte Verhalten, das Rad zwischen Aktionen auf eine Geldzahl springen zu lassen, war Murks und ist wieder raus. Das Rad verhält sich wie zuvor. (Der Ton-/Hintergrund-Fix aus 0.6.137 bleibt erhalten.)

## 0.6.137

- 🐛 **Glücksrad: Rad zeigt kein irreführendes Sonderfeld mehr** — Das Rad blieb nach einem RISIKO-/BANKROTT-/AUSSETZEN-Dreh auf diesem Sonderfeld stehen. Löste danach ein Spieler das Rätsel (ohne zu drehen!), sah es aus wie „dreht RISK/Bankrott → löst → gewinnt". Jetzt wird das Dreh-Ergebnis nur noch angezeigt, **solange der Spieler darauf reagiert** (Konsonant/Vokal wählen, Risiko, Extraleben); danach ruht das Rad auf einer neutralen Geldzahl. Ein altes Sonderfeld kann nie mehr so wirken, als hätte es den Zug oder das Lösen entschieden.
- 🔇 **Glücksrad: kein Ton im Hintergrund-Tab** — Wechselt man in einen anderen Tab/Fenster, ist das Spiel jetzt wirklich pausiert und **komplett stumm** (vorher liefen Sounds weiter). Beim Zurückkehren geht es synchron weiter.

## 0.6.136

- 🐛 **Glücksrad: Desync im Hintergrund-Tab behoben** — Lief das Spielfenster im Hintergrund (anderes Fenster/Tab im Vordergrund), drosselte der Browser die Animations-Timer so stark, dass das Rad auf einem alten Frame hängenblieb (z. B. BANKROTT), während Tafel und Punkte schon weiter waren — es sah aus, als würde die KI „auf Bankrott drehen und trotzdem gewinnen". Jetzt **pausiert die KI, solange der Tab verborgen ist** (man verpasst nichts), und beim Zurückkehren wird der Zustand **hart vom Server synchronisiert** und das Rad auf die echte Position gesetzt. Das Rad spiegelt zudem immer den tatsächlichen Spielzustand und kann nicht mehr auf einem Geister-Frame hängen.

## 0.6.135

- 🎭 **Glücksrad: Spannung beim KI-Lösen wirklich überall** — Der Hinweis „🧠 {Name} versucht zu lösen …" erscheint jetzt zuverlässig, egal wie ein KI-Gegner (Lisa/Max) die Runde gewinnt (geraten oder durch Komplettieren), inkl. langsamem Aufdecken. Die KI rät außerdem etwas früher, sodass mehrere Buchstaben spannend nacheinander aufgehen. Auch das **Finale der KI** wird jetzt mit Einblendung und langsamem Aufdecken gezeigt (vorher sprang es sofort zum Ergebnis).
- 🎉 **Konfetti nur noch beim eigenen Sieg** — Gewinnt ein KI-Gegner eine Runde, das Finale oder das Spiel, gibt es kein Konfetti/Jubel mehr — das bleibt jetzt dem Spieler vorbehalten.

## 0.6.134

- 🎭 **Glücksrad: Spannung beim Lösen** — Versucht ein KI-Gegner (Lisa/Max) zu lösen, blendet sich jetzt „🧠 {Name} versucht zu lösen …" ein; bei richtiger Lösung gehen anschließend **alle Buchstaben langsam nacheinander auf** (statt sofort), dann Jubel/Konfetti. Bei falschem Versuch erscheint die Einblendung mit der Auflösung. Löst der Mensch korrekt, wird die Lösung ebenfalls Buchstabe für Buchstabe aufgedeckt.

## 0.6.133

- 🐛 **Glücksrad: Hänger, wenn die KI eine Runde gewinnt** — Der „Weiter"-Button erschien nur, wenn der Mensch am Zug war; gewann die KI die Runde, blieb das Spiel stehen. Der Button wird jetzt bei jedem Rundenende angezeigt, sodass es immer weitergeht.

## 0.6.132

- 🎭 **Glücksrad: Spannung beim Aufdecken** — Bei mehreren Treffern (z. B. 5× derselbe Buchstabe) erschien der Gewinn (5×5000 = 25000 €) sofort im Spielerpanel, noch bevor die Buchstaben nacheinander auf der Tafel auftauchten. Jetzt wird das Rundenkonto **erst nach dem Aufdecken** aktualisiert — für Spieler und KI gleichermaßen.

## 0.6.131

- 🎲 **Jeopardy: frische Spiele statt Wiederholungen** — Aufeinanderfolgende Partien meiden jetzt die zuletzt gesehenen Inhalte (pro Mitglied gespeichert): **keine Kategorie kommt zwei Spiele in Folge** vor, und zuletzt gezeigte **Fragen werden ~5 Spiele lang nicht wiederholt** (auch das Final-Jeopardy meidet sie). Ist der Pool erschöpft, wird sauber zurückgefallen. Je mehr Kategorien der Pool hat (aktuell 12), desto abwechslungsreicher wird zusätzlich die Auswahl.

## 0.6.130

- 🐛 **Glücksrad: gewonnene Spiele wurden als Niederlage gezählt** — Der Sieger wurde im Verlauf falsch gespeichert (`'p'`/`'a'` statt des numerischen Index), wodurch die Statistik trotz Sieg „0 Siege" und im Verlauf „💀 ? (0 €)" zeigte. Der Sieger wird nun korrekt als Index abgelegt; Sieg-/Niederlagezählung und Verlauf (🏆/💀 + Name/Betrag) stimmen wieder. Bereits gespeicherte Alt-Einträge werden dank Abwärtskompatibilität ebenfalls richtig angezeigt.
- 🎯 **Glücksrad: keine Kategorie doppelt pro Spiel** — War eine Kategorie (z. B. „Essen & Trinken") schon dran, kommt sie im selben Spiel nicht noch einmal — auch die Finalrunde zieht eine eigene, neue Kategorie.

## 0.6.129

- 📖 **Glücksrad: Regeln-Button im Spiel** — Die Spielregeln lassen sich jetzt direkt aus dem Spiel öffnen: über einen 📖-Button in der Lobby (neben Statistik/Einstellungen) und ein 📖-Symbol oben im Spielbereich. Sie erscheinen in einem Modal (DE/EN, per Esc/✕ schließbar).
- 🔤 **Glücksrad: Buchstabenleiste in 2 gleichmäßigen Zeilen** — Statt A–Y in einer Zeile mit einsam umbrechendem „Z" liegt das Alphabet nun sauber als 13 + 13 (A–M / N–Z) vor.

## 0.6.128

- 🎡 **Neues Mitglieder-Spiel: Glücksrad** — Dreh das Rad, rate Buchstaben und löse das Wort-Rätsel gegen zwei KI-Gegner (Lisa & Max). Mit Qualifikationsdrehung, Spezialfeldern (Bankrott, Aussetzen, Risiko 50:50, Extraleben), Vokal-Kauf, 3 Runden und großem Finale (R S T L N E gratis, Bonus verdoppelt das Konto). 300 zweisprachige Rätsel (DE/EN) in 10 Kategorien, drei Schwierigkeitsgrade, Statistik/Verlauf, Cross-Device-Schutz und Handy-Querformat wie die übrigen Spiele.
- 🎯 **Jeopardy: Fragen-Pool stark erweitert** — von 87 auf **359 zweisprachige Clues** und von 6 auf **12 Kategorien** (neu: Musik, Serien & TV, Tierwelt, Mythologie, Computer & IT, Kunst), jeweils sauber über easy/medium/hard verteilt. Dank des Zufalls-Boards (v0.6.127) sorgt das für deutlich mehr Abwechslung pro Partie.

## 0.6.127

- 🎲 **Jeopardy: beliebig viele Kategorien möglich** — Das Board zieht jetzt pro Spiel **6 zufällige** Kategorien aus allen im Fragen-Pool vorhandenen (statt aus einer fest verdrahteten 6er-Liste). Neue Kategorien lassen sich damit **rein über `data/quiz_pool.json`** ergänzen, ganz ohne Code-Änderung — mehr Kategorien = mehr Abwechslung pro Partie. Dazu eine Pflege-Anleitung unter `data/QUIZ_POOL_GUIDE.md`.

## 0.6.126

- 🔔 **Jeopardy: Buzzer-Hinweis größer & für beide gleich** — Der „wer hat gebuzzert"-Hinweis ist jetzt ein großer, gut sichtbarer Banner (deutlich größere Schrift, breiter) — und gilt nun auch für den **Spieler** („🔔 Du warst zuerst dran!", grün), nicht nur für die KI (gold). Anzeigedauer einheitlich **2 Sekunden** (zentrale Konstante `BUZZ_BANNER_MS`). Der Spieler-Banner ist klick-durchlässig, du kannst also sofort antworten.

## 0.6.125

- 🤖 **Jeopardy: KI-Buzzer mit eigenem Sound & deutlichem Hinweis** — Buzzert die KI schneller (oder schnappt sich einen verstrichenen Clue), ertönt jetzt ein tiefer Game-Show-Doppel-Honk (statt des Spieler-Sounds), und ein gut sichtbarer Hinweis „🤖 Die KI war schneller!" blendet sich für 2 Sekunden ein, **bevor** die KI antwortet — vorher ging das zu schnell vorbei. Der Spieler-Buzzer (heller „Lock-in"-Sound) bleibt unverändert.

## 0.6.124

- 🎵 **Jeopardy: Musik nur auf dem Board + kräftigerer Buzzer-Sound** — Die Hintergrundmusik spielt jetzt nur noch auf dem Auswahl-Board (und Startbildschirm) und **pausiert automatisch, sobald ein Clue offen ist**, damit Buzzer-Ticker und Antwort-Sounds nicht übertönt werden; danach läuft sie weiter. Der Buzzer hat einen neuen, deutlich hörbaren „Lock-in"-Sound (aufsteigender Sweep + heller Bestätigungs-Ping) statt des bisher zu leisen Zweitons.

## 0.6.123

- 🐛 **Jeopardy: Reveal zeigt jetzt die echte Punkteänderung** — Bei einer falschen Antwort, die sonst niemand übernahm, stand fälschlich „Niemand bekommt Punkte", obwohl der Punktwert sehr wohl abgezogen wurde. Das Reveal zeigt nun pro Clue die tatsächliche Differenz (z. B. „❌ Du −400" bzw. „🤖 KI −600"); „Niemand bekommt Punkte" erscheint nur noch, wenn sich wirklich nichts ändert (alle haben verstreichen lassen).

## 0.6.122

- 🎵 **Jeopardy: Buzzer-Ticker & optionale Theme-Musik** — Beim Erscheinen eines Clues läuft jetzt ein **Ticker, der mit dem Countdown immer schneller (und höher) wird** (rein per Web-Audio, kein Asset) und beim Buzzern/Verstreichen stoppt. Außerdem kann eine **Hintergrundmelodie** abgespielt werden, umschaltbar über den 🔊-Button (gemerkt). Aus urheberrechtlichen Gründen wird **keine** Musik mitgeliefert: Wer mag, legt eine eigene Datei `jeopardy_theme.m4a` in den Add-on-Konfigurationsordner (Details in der Doku) – fehlt sie, läuft das Spiel ohne Musik weiter.

## 0.6.121

- 🎯 **Neues Mitglieder-Spiel „Jeopardy"** — ein Wissens-Quiz-Duell gegen die KI auf einem klassischen Board (6 Kategorien × 5 Werte 200–1000). Highlights: **Buzzer-Rennen** (schneller drücken als die KI, deren Reaktionszeit & Trefferquote vom Schwierigkeitsgrad abhängt), **Daily Double** (verstecktes Feld mit Einsatz) und **Final Jeopardy** (beide setzen geheim auf den letzten Clue). Server-autoritativ: der Server kennt die Antworten, der Client nie. Inklusive Statistik, HA-Sensor (Live „wer spielt"), Fortsetzen über Geräte hinweg und DE/EN. Erreichbar als Kachel im Mitgliederbereich. Der Fragen-Pool (zweisprachig) basiert teilweise auf der Open Trivia Database (CC BY-SA 4.0), übersetzt und kuratiert.

## 0.6.120

- 🃏 **20 AB: Animation beim KI-Kartentausch** — tauscht eine KI Karten, blenden die getauschten Karten jetzt langsam aus und neue blenden langsam wieder ein (mit Sound), statt nur einer Textmeldung. Berücksichtigt „Reduzierte Bewegung".

## 0.6.119

- 🤔 **Fangfragen: 20 weitere Fragen (jetzt 50) + bessere Lesbarkeit** — der Fragenpool ist von 30 auf 50 Scherz- und Fangfragen gewachsen (u. a. „Was hat ein Auge, kann aber nicht sehen?", „Was ist voller Löcher, hält aber trotzdem Wasser?"), alle DE/EN. Außerdem behoben: Die Antwort-Buttons waren im Dark Mode kaum lesbar (heller Text auf hellem Grund), weil nicht vorhandene CSS-Variablen genutzt wurden. Sie verwenden jetzt die echten Theme-Farben (`--surf2`/`--border`/`--text`); richtige Antwort wird grün, falsche rot hervorgehoben — bei gut lesbarem Text in beiden Themes.

## 0.6.118

- 🤔 **Neues Mini-Game „Fangfragen"** — ein Quiz mit 30 klassischen Scherz- und Fangfragen (Welche Monate haben 28 Tage? Welche Enten laufen auf zwei Beinen? …) als Multiple Choice mit 4 Antworten. Richtige Antwort = ein Punkt, Bestwert wird lokal gespeichert. Fragen und Antworten sind komplett DE/EN lokalisiert, Reihenfolge der Fragen und Antwortoptionen werden bei jedem Durchgang neu gemischt. Erreichbar über den Footer-Link „🎮 Mini Games" (muss in den Design-Optionen aktiviert sein).
- 🃏 **20 AB: mehr Pause nach KI-Reizentscheidung** — nach „KI Links/Rechts spielt/passt" kommt jetzt — wie schon bei Trumpfansage und Kartentausch — die eingestellte Liegezeit als Extra-Pause, damit man die Entscheidung in Ruhe sieht.

## 0.6.117

- 🔊 **20 AB: ergebnisabhängiger Rundensound** — beim Rundenergebnis (Zwischenrunden) klingt es jetzt je nach deinem Ausgang unterschiedlich: gewonnen (Stiche geholt, Punkte runter) = aufsteigend positiv, „Überschuss prallt zurück" = „Boing"-Abpraller, verloren (0 Stiche, +5) = Sad Trombone, gepasst = dezenter neutraler Ton. Am Spielende übernimmt weiterhin der Sieg-/Niederlage-Sound.

## 0.6.116

- 🐛 **20 AB: Fortsetzen hängt bei „KI überlegt…"** — verließ man eine Partie, während die KI am Zug war, blieb sie nach dem Wiedereinstieg stehen, weil die KI-Schleife nicht neu gestartet wurde. `resumeGame()` stößt jetzt `advanceAI()` an (bzw. zeigt das Rundenergebnis / die Auslosung, falls man dort fortsetzt) — wie bei Schwimmen, Mau Mau und Präsident.

## 0.6.115

- 🃏 **20 AB: Verbesserungen** — (1) Kein Sound mehr beim Rundenergebnis. (2) Mehr Pause nach KI-Trumpfansage und (3) nach KI-Kartentausch — jeweils mit der eingestellten Liegezeit aus den Optionen, damit man die Ansage/den Tausch in Ruhe sieht. (4) Handsortierung wie bei 66: zuerst nach Farbe, dann nach Wert, und der Trumpf liegt immer ganz rechts an.

## 0.6.114

- 🐛 **Schwimmen: weitere „Du"-Grammatikfehler korrigiert** — „Du schwimmt!" → „Du schwimmst!", „Du ausgeschieden!" → „Du bist ausgeschieden!" und im Log „Du Klopft!" → „Du Klopfst!". Schwimmt/ausgeschieden jetzt korrekt für Spieler, KI (Einzahl) und Mehrzahl, zudem lokalisiert (vorher fest deutsch). Komplette „Du"-Durchsicht: alle übrigen Stellen (Sieg, Turnier, KI-Anzeigen, Klopf-Status aus v0.6.113) waren bereits korrekt.

## 0.6.113

- 🐛 **Schwimmen: Grammatikfehler „Du hat geklopft!" korrigiert** — wenn der Spieler selbst klopfte, zeigte die Status-Anzeige „Du hat geklopft!". Jetzt korrekt „Du hast geklopft!" (eigene `_you`-Variante; KI bleibt „… hat geklopft!"). Alle übrigen „Du"-Stellen geprüft — Sieg-/Turnier-Texte und KI-Anzeigen waren bereits korrekt.

## 0.6.112

- 🐛 **Mau Mau & Präsident: „Spiel fortsetzen" nach Spielende ausblenden** — war eine Partie beendet (und es wurde keine neue gestartet), erschien auf dem Startbildschirm fälschlich noch der „Spiel fortsetzen"-Button. Jetzt wird er bei beendetem Spiel ausgeblendet — wie bereits bei 66, 20 AB und Schwimmen.

## 0.6.111

- 🧠 **66: stärkere KI, dreht jetzt sinnvoll zu** — die KI drehte den Talon praktisch nie zu (alte Bedingung zu streng). Neu: bei „Schwer" dreht sie zu, sobald sie den Partie-Sieg **erzwingen** kann (Suche mit perfekter Information, nutzt ihre starke Endspiel-Logik); bei „Mittel" eine verbesserte Heuristik. Zusätzlich schont die KI jetzt König/Dame einer noch nicht angesagten Hochzeit, und „Mittel" spielt etwas weniger zufällig. Gilt für beide Varianten (Standard & Andys Oma). In Simulationen (je 150–200 Matches, neue vs. alte KI) gewinnt die neue KI deutlich: Schwer 58 %/66 % (Standard/Oma), Mittel 55 %/53 % — und dreht ~3× häufiger zu.

## 0.6.110

- 📱 **66: Handy-Optimierung (Querformat)** — als letztes der fünf Kartenspiele auch 66 fürs Smartphone optimiert: „Bitte Gerät drehen"-Hinweis im Hochformat, kompaktes Querformat-Layout (Karten an die Höhe gekoppelt, schlanke Top-Leiste, kompaktes Auslosen-Modal), Startbildschirm oben ausgerichtet + scrollbar, angetippte Karten ohne Hochklappen (Ring statt Anheben). Damit sind alle fünf Spiele (66, 20 AB, Schwimmen, Mau Mau, Präsident) im Querformat handytauglich.

## 0.6.109

- 📱 **Schwimmen & 20 AB: Handy-Optimierung (Querformat)** — wie Mau Mau/Präsident: „Bitte Gerät drehen"-Hinweis im Hochformat, kompaktes Querformat-Layout (Karten an die Höhe gekoppelt, schlanke Top-/Scorebar, Gegner-/Tischkarten verkleinert), Startbildschirm oben ausgerichtet + scrollbar (nichts mehr abgeschnitten), und ausgewählte/angetippte Karten werden nicht mehr angehoben (kein Abschneiden), sondern mit Ring markiert. Damit sind alle fünf Kartenspiele fürs Smartphone optimiert.

## 0.6.108

- 📱 **Handy (Mau Mau & Präsident): Startbildschirm & Kartenauswahl gefixt** — im Querformat wurde der Startbildschirm oben/unten abgeschnitten; er ist jetzt oben ausgerichtet und bei Bedarf scrollbar (nichts mehr abgeschnitten). Außerdem klappten ausgewählte/angetippte Karten nach oben und wurden im niedrigen Hand-Streifen abgeschnitten — auf dem Handy werden sie jetzt nicht mehr angehoben, sondern mit einem goldenen Ring markiert.

## 0.6.107

- 📱 **Präsident: Handy-Optimierung (Querformat)** — wie Mau Mau: „Bitte Gerät drehen"-Hinweis im Hochformat, kompaktes Querformat-Layout (kleinere Karten an die Höhe gekoppelt, schlanke Top-/Scorebar mit Rollen, Stich-Bereich verkleinert, Hand und Tausch-Ansicht als einreihiger scrollbarer Streifen) — passt ohne Überlappen auch mit 10 Handkarten aufs Display.

## 0.6.106

- 📱 **Mau Mau: Handy-Optimierung (Pilot)** — auf dem Smartphone wird das Spiel jetzt im Querformat gespielt: Im Hochformat erscheint ein „Bitte Gerät drehen"-Hinweis (DE/EN), im Querformat ist das Layout kompakt und passt ohne Überlappen aufs Display (kleinere Karten, Top-Leiste/Stapel an die Höhe gekoppelt, große Hand bleibt in einer scrollbaren Reihe). Die anderen vier Spiele folgen nach Freigabe.

## 0.6.105

- 🐛 **Mau Mau: Grammatik im Runden-/Spielende-Dialog** — „Du gewinnt die Runde!" war falsch; für den Spieler heißt es jetzt korrekt „Du gewinnst die Runde!" (2. Person), für die KI weiterhin „KI 1 gewinnt die Runde!". Gilt für Rundenende und Spielende, DE und EN.

## 0.6.104

- 🔊 **Mau Mau: Mischsound auch beim Neumischen** — wenn der Nachziehstapel leer ist und die abgelegten Karten neu gemischt werden, ertönt jetzt zuerst der Mischsound, bevor der Stapel neu aufgebaut wird.

## 0.6.103

- 🔊 **Mau Mau: Reihenfolge beim Austeilen korrigiert** — der Stapel in der Mitte (Nachzieh-/Ablagestapel) erschien vor dem Mischsound. Jetzt stimmt die Reihenfolge: erst Mischsound, dann baut sich der Stapel in der Mitte auf, danach werden die Handkarten verteilt.

## 0.6.102

- 🐛 **Mau Mau: Button „gespielte Karten" beim Laden sichtbar** — bei aktivierter Option war der Button (📋) erst sichtbar, nachdem man die Optionen einmal geöffnet und geschlossen hatte. Die Sichtbarkeit wird jetzt schon beim Spielstart aus der gespeicherten Einstellung übernommen (Präsident war bereits korrekt).

## 0.6.101

- 🐛 **66: Undo nach Trumpf-Bube-Tausch / Zudrehen korrigiert** — wer den Trumpf-Buben tauscht (oder den Talon zudreht) und danach eine Karte spielt, bekam beim Undo nur das Kartenspielen zurück; Tausch bzw. Zudrehen blieben bestehen. Jetzt nimmt Undo die ganze Spielerrunde zurück (Bube/Talon wieder im Ausgangszustand). Gleiche Ursachenklasse wie der Mau-Mau-Buben-Bug (Folgeschritt überschrieb den Undo-Stand). 20 AB, Schwimmen und Präsident wurden mitgeprüft — dort tritt das Muster nicht auf (Undo nur für einzelne, zugbeendende Aktionen).

## 0.6.100

- 🐛 **Mau Mau: Undo nach Bube + Farbwunsch korrigiert** — wer einen Buben spielt und eine Farbe wünscht, konnte den Zug zwar rückgängig machen, aber der Bube blieb in der Mitte liegen und der „wünscht…"-Zustand hing fest. Jetzt legt Undo den Buben wieder auf die Hand und hebt den Farbwunsch komplett auf (der Wunsch-Schritt überschreibt den Undo-Stand des Buben-Zugs nicht mehr).

## 0.6.99

- 🔊 **Kartenmisch-Sound jetzt auch bei 66, 20 AB & Schwimmen** — vor dem Aufbau der Hand ertönt der ~1 s lange Misch-Sound (bei 66 zusätzlich zum bestehenden Auslosen-Drumroll, direkt vor dem Austeilen). Damit haben alle fünf Kartenspiele denselben Sound beim Spielstart und jeder neuen Runde. Nur bei aktiviertem Ton.

## 0.6.98

- 🔊 **Mau Mau & Präsident: Kartenmisch-Sound beim Austeilen** — bei jedem neuen Spiel und jeder neuen Runde ertönt jetzt erst ein ~1 s langer Misch-Sound, bevor sich der Kartenstapel aufbaut. Nur bei aktiviertem Ton; bei reduzierter Bewegung/abgeschaltetem Ton ohne Verzögerung.

## 0.6.97

- 🎲 **Zwei neue Mitglieder-Kartenspiele: Mau Mau & Präsident** — beide gegen zwei KI-Gegner, mit drei Schwierigkeitsgraden, Spielstand-Speicherung pro Mitglied, Cross-Device-Session-Schutz, Undo, Regeln (DE/EN) und Statistik. Mau Mau mit Sonderkarten (7 ziehen, 8 aussetzen, Bube Farbwunsch, Ass Richtungswechsel); Präsident mit Rängen, Überbieten, Revolution und Kartentausch.
- 📊 **Admin & HA-Sensoren erweitert** — die neuen Spiele erscheinen im Admin-Panel (Live-Status, Statistik, Sitzungs-Log) und in den Home-Assistant-Spiel-Sensoren (`sensor.mypage_aktiv_maumau`, `sensor.mypage_aktiv_praesident`).

## 0.6.96

- 🧩 **66-Startbildschirm: Layout korrigiert** — die Statistik wird jetzt komplett in einer Reihe dargestellt (die feste Maximalbreite der Startbox hatte das 6er-Raster auf 5+1 umgebrochen), und der „Zum Mitgliederbereich"-Button sitzt nun immer unten, unterhalb der Statistik (wie bei 20 AB/Schwimmen).

## 0.6.95

- 🕒 **Admin: Sitzungs-Verlauf auf 100 erhöht** — das Sitzungs-Log speichert jetzt bis zu 100 Spielsitzungen pro Mitglied (vorher 50) und das Spiele-Fenster zeigt entsprechend bis zu 100 (vorher 30) an.

## 0.6.94

- 📊 **66: Statistik auf dem Startbildschirm** — wie bei 20 AB und Schwimmen zeigt jetzt auch der 66-Startbildschirm eine Übersicht (Spiele, Siege, Niederlagen, Siegquote, aktuelle Serie, beste Serie), berechnet aus dem Spielverlauf.

## 0.6.93

- 🟡 **20 AB: goldener Trumpf-Rahmen wieder sichtbar** — die Trumpfkarten auf der eigenen Hand sollten (wie bei 66) golden umrandet sein, was beim Knoll-Deck nicht zu sehen war: die Markierung nutzte nur `border-color`, Knoll-Karten haben aber gar keinen Rahmen. Jetzt wird der Trumpf wie bei 66 per Gold-`box-shadow`-Ring markiert, der auf beiden Decks greift.

## 0.6.92

- 🏠 **Home-Assistant-Sensoren für den Live-Spielstatus** — das Add-on meldet jetzt zusätzlich, wer gerade spielt:
  - `binary_sensor.mypage_spielt_jemand` (an/aus, sobald ≥1 Mitglied spielt; Attribut `count`),
  - `sensor.mypage_spieler_aktiv` (Anzahl; Attribute: Liste `spieler` mit Name/Spiel/seit + `pro_spiel`-Aufschlüsselung),
  - `sensor.mypage_aktiv_66` / `_20ab` / `_schwimmen` (Anzahl je Spiel + Namensliste).
  Aktualisierung alle 30 s plus Sofort-Push bei Spielstart/-ende. Die Gesamtzahl der Mitglieder gibt es bereits als `sensor.mypage_members`. (Nur aktiv mit `SUPERVISOR_TOKEN`, d. h. im echten HA-Betrieb.)

## 0.6.91

- 🔄 **Admin: Live-Spielstatus aktualisiert sich automatisch** — die grün/grau-Bubble in der Benutzerliste wurde bisher nur beim Tab-Wechsel neu geladen. Jetzt pollt das Panel alle 10 s einen leichten Status-Endpoint und aktualisiert nur die Bubbles (kein Neuaufbau der Liste, nichts „springt"); das Polling läuft nur, solange der Benutzer-Tab offen und sichtbar ist.

## 0.6.90

- 🟢 **Admin: Live-Spielstatus & Spielstatistik pro Mitglied** — in der Benutzerliste zeigt eine Status-Bubble vor der E-Mail, ob jemand gerade spielt (grün, pulsierend, inkl. Spiel + „seit …") oder inaktiv ist (grau). Der Journal-Button ist jetzt nur noch ein Icon (Platz gespart), dafür gibt es einen neuen 🎮-Button: Er öffnet ein Fenster mit der Spielstatistik (Partien, Siege, zuletzt gespielt — aus dem Spielverlauf) sowie einem Verlauf der letzten Spielsitzungen.
- 🕒 **Persistentes Sitzungs-Log** — Start und Ende jeder Spielsitzung (66 / 20 AB / Schwimmen) werden dauerhaft pro Mitglied festgehalten (`gsessions_<uid>.json`), inkl. Grund (beendet / Timeout / Übernahme). Überlebt Add-on-Neustarts und ist in Backups enthalten.

## 0.6.89

- 👁️ **Schwimmen: Turnier-Auswahl „Anzahl Spiele" wieder lesbar** — im Aufklappmenü auf dem Startbildschirm waren „5 Spiele" und „7 Spiele" kaum erkennbar (dunkelgrau auf dunklem Grund, erst beim Markieren sichtbar). Das Auswahlfeld hatte einen durchscheinenden Hintergrund, wodurch die nicht markierten Optionen unleserlich wurden. Jetzt undurchsichtiger dunkler Grund mit hellem Text. Zusätzlich ist die Beschriftung jetzt zweisprachig („Spiele" / „games") statt fest deutsch.

## 0.6.88

- 🌐 **66: Spielregeln jetzt zweisprachig (DE/EN)** — bisher gab es nur eine deutsche Regel-Datei (`66_REGELN.md`), die auch im englischen Bereich angezeigt wurde. Jetzt liefert `/api/66/rules` die Regeln sprachabhängig aus `game_66_rules_de.md` bzw. `game_66_rules_en.md` (mit DE-Fallback) — wie bereits bei 20 AB und Schwimmen. Die ausführliche deutsche Fassung (inkl. „Andys Oma"-Variante) wurde vollständig ins Englische übersetzt.

## 0.6.87

- 🔓 **Session-Sperre wird beim Schließen sofort freigegeben** — beim Beenden eines Spiels über „✕" (oder „Zurück") wurde die Geräte-Session bisher nicht aktiv freigegeben; der `beforeunload`-Beacon greift beim Schließen im iframe nicht zuverlässig. Folge: ein sofortiger Neustart meldete fälschlich „auf einem anderen Gerät aktiv" (bis der 30-Sekunden-Timeout ablief). `closeGame()` gibt die Sperre jetzt explizit per `release`-Beacon frei (66, 20 AB, Schwimmen).
- 🃏 **20 AB: „Gespielte Karten" nutzt jetzt die Knoll-Karten** — die Übersicht der gespielten/verbleibenden Karten zeigte selbstgebaute Text-Kärtchen statt der Knoll-SVGs. Jetzt werden – wie bei 66 – die echten Kartenbilder gerendert (mit Markierung Hand/Tisch/verbraucht).

## 0.6.86

- 🎴 **Schwimmen: Animation beim Tischwechsel** — wenn alle passen, wurde die neue Mitte bisher nur kurz angeleuchtet, die Karten erschienen aber schlagartig. Jetzt werden die drei alten Tischkarten zum Stapel weggewischt und die drei neuen einzeln vom Deckzentrum eingeteilt (mit Austeil-Sound), genau wie beim Rundenstart — sowohl wenn der Spieler als auch wenn die KI das letzte Passen auslöst. Respektiert „Bewegung reduzieren".

## 0.6.85

- ↶ **66: Zug zurücknehmen funktioniert jetzt** — der Undo-Button (und die Taste „U") war im Client vorhanden, aber die Server-Route fehlte, sodass nichts passierte. Jetzt wird vor jedem Spielerzug ein Schnappschuss abgelegt und `/api/66/undo` stellt den Stand vor dem letzten Zug wieder her — analog zu 20 AB und Schwimmen. Undo ist (wie bisher im Client vorgesehen) nur auf den Stufen Leicht/Mittel verfügbar.

## 0.6.84

- 🃏 **20 AB: Spielerhand zeigt jetzt die Knoll-Karten** — die eigene Hand wurde fälschlich als einfache Text-Karten gerendert (`playerCardHtml` ignorierte das Kartendeck), während die KI-Karten korrekt als Knoll-SVGs erschienen. Jetzt nutzt die Spielerhand dasselbe Knoll-Deck.
- 🚫 **20 AB & Schwimmen: „Nein" am Spielende** — das Spielende-Fenster bot nur „Neues Spiel". Wie bei 66 gibt es jetzt zusätzlich „Nein", das das Fenster nur schließt, sodass der Endstand sichtbar bleibt.

## 0.6.83

- 🎬 **Startbildschirm für alle drei Spiele vereinheitlicht** — auch 66 zeigt jetzt beim Öffnen einen Startbildschirm mit Schwierigkeitswahl (Leicht/Mittel/Schwer/Adaptiv) und Regelvariante (Standard/Oma) statt sofort eine Partie zu starten. Ein laufendes Spiel lässt sich über „Fortsetzen" weiterspielen. `/api/66/state` legt nicht mehr automatisch ein Spiel an.
- 🔙 **„Zum Mitgliederbereich"-Button auf allen Startbildschirmen** — von 66, 20 AB und Schwimmen kommt man jetzt direkt aus dem Startbildschirm zurück zur Übersicht (der Overlay verdeckte zuvor den Schließen-Button der Topbar).
- 🧱 **Z-Index korrigiert** — Tab-/Geräte-Hinweise (Session-Schutz) liegen nun zuverlässig über dem Startbildschirm, sodass „Hier übernehmen" auch dort bedienbar ist.

## 0.6.82

- 🛠️ **Docker-Build-Fix** — der Dockerfile kopierte noch `game66.py` (in 0.6.81 zu `game_66.py` umbenannt) und nicht die neuen Spielmodule/Regeldateien. Jetzt werden `game_66.py`, `game_20ab.py`, `game_schwimmen.py` sowie die `game_*_rules_{de,en}.md` ins Image kopiert.

## 0.6.81

- 🎴 **Zwei neue Mitglieder-Kartenspiele: 20 AB und Schwimmen** — beide spielen server-autoritativ gegen zwei KI-Gegner, sind voll auf Deutsch/Englisch lokalisiert und erscheinen als eigene Kacheln im Mitgliederbereich (Vollfenster-Iframe wie 66). Spielstand, Verlauf und Statistik werden pro Mitglied gespeichert; Schwimmen zusätzlich mit Turniermodus. Spielregeln liegen als Markdown (DE/EN) vor und werden in der Spielseite eingeblendet.
- 🃏 **Karten 7/8/9 ergänzt** — das Knoll-Deck enthält jetzt auch 7er, 8er und 9er (für 20 AB und Schwimmen).
- 🔒 **Cross-Device-Session-Schutz für alle drei Spiele** — zusätzlich zum bestehenden Tab-Schutz (ein Browser) verhindert ein Session-Guard jetzt paralleles Spielen desselben Spielstands auf mehreren Geräten/Browsern: Beim Laden wird die Session beansprucht (Heartbeat alle 15 s, automatische Freigabe nach 30 s ohne Lebenszeichen oder beim Schließen). Ein anderes Gerät kann per „Hier übernehmen" übernehmen; gesperrte Aktionen liefern HTTP 423.
- 🧹 **Einheitliche Dateinamen** — das 66-Spiel heißt nun konsistent `game_66.py` / `game_66.html` (analog `game_20ab`, `game_schwimmen`). URLs und Funktionsnamen unverändert.

## 0.6.80

- 💅 **66: „Gespielte Karten"-Fenster kompakter & zentriert** — das Modal war fix 620px breit, wodurch die Karten linksbündig mit viel Leerraum standen. Jetzt passt sich die Box an den Karteninhalt an und die Kartenreihen sind horizontal zentriert. Im Browser verifiziert (Box ~405px statt 620, Inhalt mittig).

## 0.6.79

- 🐛 **66: Erster Talon-Nachzug wurde manchmal nicht animiert** — beim Nachziehen erschien die Karte des ersten Ziehers gelegentlich sofort am Stapel (ohne Flug), nur der zweite Nachzug war animiert. Ursache: Der Flug lud das Kartenbild frisch per `src` — je nach Decode-/Cache-Timing startete die CSS-Transition dann nicht. Jetzt wird (wie beim Spielerkarten-Flug) die bereits dekodierte Stapelkarte geklont und die Startposition vor dem Flug per Reflow festgeschrieben, sodass die Animation zuverlässig startet.

## 0.6.78

- ❓ **66: Rückfrage beim Wechsel von Schwierigkeit/Regeln** — das Umstellen der KI-Schwierigkeit (oder der Regeln) startet ein neues Match. Vorher passierte das sofort und ohne Vorwarnung; jetzt erscheint dieselbe Sicherheitsabfrage wie beim Neu-Button („Laufendes Match aufgeben und neu beginnen?"). Bei Abbruch bleibt das laufende Spiel erhalten. Das erneute Wählen der **bereits aktiven** Stufe löst keine Rückfrage (und kein neues Spiel) aus. Im Browser verifiziert.

## 0.6.77

- 🎬 **66: Nachziehen vom Talon jetzt nacheinander sichtbar** — nach einem Stich zieht zuerst der **Stichgewinner** eine Karte vom Talon, dann der andere — als **zwei getrennte Animationen**. Vorher liefen beide Nachzüge gleichzeitig (und direkt danach spielte die KI), wodurch der Nachzug der KI optisch unterging und nur der eigene sichtbar war. Im Browser verifiziert (zwei sequenzielle Flüge, Gewinner zuerst, beide Richtungen sichtbar).

## 0.6.76

- 🩹 **66: Talon springt nicht mehr beim letzten Stich** — der Talon-Stapel verschob sich vertikal, wenn der „letzte Stich" ein-/ausgeblendet wurde (z. B. während ein Stich auf dem Tisch liegt). Ursache: Der Bereich wurde per `display:none` ein-/ausgeklappt, wodurch die zentrierte Spielfeldmitte sprang. Jetzt bleibt der Platz reserviert (feste `min-height`); nur die Karten darin werden ein-/ausgeblendet. Im Browser verifiziert (Talon-Position identisch in beiden Zuständen).

## 0.6.75

- 🗂️ **66: Trumpf beim Sortieren immer rechts** — bei aktivierter Hand-Sortierung stehen die **Trumpfkarten jetzt immer ganz rechts** (höchster Trumpf außen), unabhängig von der Farbe — vorher wurden sie nach Farbe einsortiert und konnten in der Mitte landen. Der **goldene Rahmen** um die Trumpfkarten bleibt unverändert erhalten. Im Browser verifiziert.

## 0.6.74

- ⚡ **66: Trumpf-Buben-Tausch-Animation flüssiger** — der Tausch wirkte träge und ruckelte. Zwei Ursachen behoben: (1) `flyExchange` erzeugte zwei **frische `<img>`** und wartete auf deren `load`-Event (bis 200 ms Startverzögerung) bzw. dekodierte das SVG erst während der Animation (Ruckeln) — jetzt werden die **bereits gerenderten Karten geklont** (wie bei der Spielerkarte), plus `will-change:transform`. (2) Vor der Animation lag ein **toter Leerlauf** (~475 ms) im Frame-Player — für den Tausch entfernt, die Animation schließt jetzt direkt an. Im Browser verifiziert (Tausch läuft sauber, Klone werden korrekt aufgeräumt).

## 0.6.73

- 🐛 **66: Talon-Stapel fehlte beim Spielstart** — nach „Neues Spiel" bzw. dem Neu-Button (↻) war der verdeckte Kartenstapel im Talon unsichtbar und tauchte erst nach einem harten Reload (Strg+R) auf. Ursache: `clearBoard()` setzte den Stapel auf `visibility:hidden`, aber `render()` stellte nur die Trumpfkarte wieder her, nicht den Stapel. Jetzt wird auch `#stock-back` zurückgesetzt. Im Browser verifiziert (sichtbar nach Deal **und** nach Neu-Button, ohne Reload).

## 0.6.72

- 🎮 **66: Großes Update — KI, UX & Animationen überarbeitet.** Umfassende Überarbeitung des Kartenspiels:
  - **Stärkere KI** — neues Fähigkeiten-System mit festen Stärkestufen (easy=35, medium=65, hard=100, adaptive passt sich an): Card-Counting, Gegner-Handschätzung, sichere Asse, smarteres Schmieren, punktestandbewusstes Stechen und ein Minimax-Endspiel (perfektes Spiel in Phase 2, nur auf hard).
  - **Animationen behoben** — Kartengeben läuft jetzt auch beim ersten Laden, KI-Karte fliegt zuverlässig zur Mitte, Trumpf-Sichtbarkeit nach Tausch korrigiert, eigene Auslos-Zeremonie („wer fängt an") mit 3D-Kartenflip, Zudreh-Animation.
  - **Neue UX** — Toast-Einblendungen bei KI-Aktionen, vollständige **Tastatur-Steuerung** (1–5, E, Z, J/N, U, P, L, Esc), Inline-Hochzeitsabfrage statt Browser-Dialog, „letzter Stich" auf dem Feld, Übersicht „gespielte Karten", **Undo** (easy/medium), synthetische **Soundeffekte** und Mobile-Optimierung.
  - 🌍 **Vollständig zweisprachig (DE/EN)** — alle 36 neuen UI-Texte (Tastatur-Hints, Toasts, Einstellungen, Rang-Namen, Banner) in `de.json` **und** `en.json` ergänzt; der Spielverlauf-Log bleibt pro Eintrag bilingual. Im echten Browser (Playwright) verifiziert: Seite lädt fehlerfrei in DE+EN, Züge laufen durch, keine JS-Fehler.

## 0.6.71

- ✨ **66: KI-Karte fliegt jetzt wie deine** — die ausgespielte KI-Karte wird jetzt **genauso animiert wie die Spielerkarte**: Sie klont die echte (verdeckte) Karte aus der KI-Hand und lässt sie auf den Tisch fliegen — kein Bild-Nachladen, kein wackeliges Container-Rechteck mehr. Beim Landen wird die Karte aufgedeckt. Im echten Browser verifiziert (KI-Karte startet oben in der KI-Hand und fliegt sichtbar zur Mitte).

## 0.6.70

- ⏪ **66: Revert auf Stand 0.6.65** — die Animations-Experimente aus 0.6.66–0.6.69 (Kartengeben-Animation, KI-Eröffnungs-Flug, Trumpftausch-Flug) werden vollständig zurückgenommen. Spiellogik und Oberfläche entsprechen wieder 0.6.65 (inkl. Hochzeitswert-Anzeige). Die bestehende KI-Kartenanimation im Spielverlauf bleibt erhalten.

## 0.6.69

- 🐛 **66: KI-Karte fliegt jetzt zuverlässig** — die ausgespielte KI-Karte startet ihren Flug nun von einer **echten (verdeckten) Karte** der KI-Hand — genau wie deine Karte von ihrer Handposition fliegt. Vorher startete sie vom Hand-Container, der je nach Zustand Breite 0 hatte → kein Flug. Notfall-Start ist der Talon.

## 0.6.68

- 🐛 **66: Austeil- & KI-Karten-Animation wirklich behoben** (im echten Browser mit Playwright getestet): Beim Austeilen wurden **nur die 5 Karten des Spielers** animiert — die 5 KI-Karten fielen aus, weil der leere KI-Handbereich auf Breite 0 zusammenfällt und der Kartenflug dann verworfen wurde. Jetzt werden **alle 10 Karten** über stabile Zielpunkte mittig über jedem Platz ausgeteilt. Dadurch fliegt auch die **erste KI-Karte** beim Partiebeginn zuverlässig ein (vorher zufällig mal ja, mal nein).

## 0.6.67

- 🐛 **66: Austeil- & KI-Eröffnungs-Animation zuverlässig** — Fix zu 0.6.66: Die Animationen hingen davon ab, dass der Server-Teil neu gestartet wurde, und die KI-Eröffnung wurde nur animiert, wenn der Spieler Vorhand war (wirkte zufällig). Eine neue Partie wird jetzt rein clientseitig erkannt: Die Karten werden immer animiert ausgeteilt, und die erste KI-Karte fliegt zuverlässig in die Mitte — egal, wer gibt.

## 0.6.66

- 🎬 **66: Mehr Animationen** — drei flüssigere Abläufe:
  - **Kartengeben animiert** — zu Beginn jeder Partie werden die Karten jetzt nacheinander vom Talon in beide Hände ausgeteilt.
  - **KI-Eröffnung fliegt ein** — legt die KI als Erste eine Karte in die Mitte (Partiebeginn), ist die Karte jetzt animiert, genau wie beim Nachziehen im Stich.
  - **Trumpf-Bube tauschen animiert** — beim Tauschen fliegt der Bube zum Trumpfplatz und die aufgedeckte Karte in die Hand (Spieler **und** KI).

## 0.6.65

- 🐛 **66: Hochzeitskarte flackert nicht mehr** — Fix zu 0.6.63/0.6.64: Beim Ansagen entfiel ein überflüssiges Zwischenbild mit leerem Tisch. Die Hochzeitskarte fliegt jetzt in die Mitte und **bleibt dort liegen** (samt Wert), statt kurz zu verschwinden und wieder aufzutauchen.

## 0.6.64

- 🐛 **66: Hochzeitskarte wieder sichtbar** — Fix zu 0.6.63: Die ausgespielte Hochzeitskarte wurde durch das Wert-Abzeichen nicht mehr auf dem Tisch angezeigt. Der Wert (20/40) liegt jetzt als reines Overlay über der Karte, ohne das Tisch-Layout zu verändern.

## 0.6.63

- 💍 **66: Hochzeitswert auf dem Tisch** — wird eine **Hochzeit** ausgespielt (von dir oder der KI), erscheint jetzt **über der ausgespielten Karte** der Wert **20** bzw. **40 (Trumpf)** als goldenes Abzeichen. Reine optische Anzeige — sie erscheint unabhängig davon, ob die Hochzeit schon zählt (also auch ohne ersten Stich).

## 0.6.62

- 🗂️ **66: Hand sortieren** — neuer **„⇅ Sortieren"-Button** (links neben „Zudrehen") ordnet dein Blatt nach Wertigkeit: zuerst nach **Farbe** (Kreuz, Karo, Herz, Pik), dann nach **Kartenwert** (Bube, Dame, König, 10, Ass). Die Einstellung ist ein **Umschalter** und bleibt gespeichert; der **blaue Rahmen** der zuletzt vom Talon gezogenen Karte bleibt dabei erhalten.

## 0.6.61

- ✨ **66: Gewinnerkarte blinkt** — sobald ein voller Stich auf dem Tisch liegt, **blinkt die Karte auf, die den Stich gewonnen hat** (grüner Schein), bevor die Karten zum Gewinner fliegen — so erkennt man auf einen Blick, welche Karte gestochen hat. Der goldene Rahmen der KI-Karte bleibt dabei erhalten.

## 0.6.60

- 🪽 **66: Stich fliegt zum Gewinner** — wenn ein voller Stich nach der Liegezeit abgeräumt wird, **fliegen die beiden Karten jetzt animiert** zum Spieler, der den Stich gewonnen hat (zu deiner bzw. zur KI-Stichanzeige), statt einfach zu verschwinden. Dadurch ist auf einen Blick erkennbar, wer den Stich geholt hat.
- 🎨 **66: Trumpf-Farbsymbol in echter Farbe** — das Farbsymbol bei „verbleibende Karten · Trumpf" wird jetzt in der **passenden Spielfarbe** dargestellt (♦/♥ rot, ♠/♣ schwarz, mit weißem Halo zur besseren Lesbarkeit auf dem Filz) statt durchgehend weiß. Per **Mouseover** erscheint zudem der Farbname (Kreuz, Karo, Herz, Pik).

## 0.6.59

- 🔵 **66: Gezogene Karte markiert** — die zuletzt **vom Talon nachgezogene Karte** erhält in deinem Blatt einen **blauen Rand**, damit du sie sofort erkennst. Der Rand verschwindet automatisch, sobald du die nächste Karte ausspielst.

## 0.6.58

- 🎨 **66: Trumpf-Symbol besser erkennbar** — ♠/♣ wurden je nach System als dickes schwarzes Emoji dargestellt und waren auf dem grünen Filz kaum zu sehen. Jetzt werden alle Farbsymbole als **Text** gerendert (♠/♣ in Weiß, ♦/♥ in hellem Rot) und sind klar lesbar.

## 0.6.57

- 💾 **Spielstände im Backup** — die 66-**Spielstände und der Verlauf** (`games/66_<uid>.json`, `games/66hist_<uid>.json`) werden jetzt **mit gesichert und wiederhergestellt** (Admin → Backup/Restore). So gehen laufende Partien und die Historie bei einem Wiederherstellen nicht verloren. Beim Restore werden nur gültige Spieldateinamen akzeptiert (abgesichert gegen Zip-Slip/Fremddateien).

## 0.6.56

- 🔎 **66: Bessere Lesbarkeit am Stapel** — die Anzeige von **Trumpf** und **verbleibenden Talon-Karten** unter dem Stapel ist jetzt **deutlich größer**; rote Trumpffarben (♦/♥) werden farbig dargestellt.
- 🟡 **KI-Karte hervorgehoben** — die von der **KI gespielte Karte** auf dem Tisch erhält jetzt einen **goldenen Rahmen** (auch schon während des Einfliegens), damit man auf einen Blick erkennt, was die KI gelegt hat.

## 0.6.55

- 🐛 **66: KI-Kartenanimation sichtbar gemacht** — die Flugbewegung der **KI-Karte** fehlte, weil das Kartenbild beim Start des Flugs teils noch nicht geladen war (eine „unsichtbare" Karte flog, die Karte erschien erst am Ende). Jetzt startet der Flug erst, **wenn das Bild geladen ist**, und alle Karten-SVGs werden beim Öffnen **vorgeladen**, damit die Animation sofort flüssig läuft.

## 0.6.54

- 🔀 **66: Mehr-Tab-Schutz** — ist das Spiel bereits in einem Browser-Tab offen und du öffnest es in einem **weiteren Tab**, übernimmt der neue Tab und der **alte wird getrennt** (pausiert). Der getrennte Tab zeigt einen Hinweis mit **„Hier weiterspielen"**, um die Kontrolle zurückzuholen. So kommen sich zwei Tabs nicht mehr in die Quere (z. B. doppelte Anzeigen). Umgesetzt über `BroadcastChannel`; dein Spielstand bleibt server­seitig sicher gespeichert.

## 0.6.53

- 🐛 **66: Auslosung erscheint nicht mehr mitten im Spiel** — die „Wer beginnt?"-Anzeige wird jetzt nur noch **ganz zu Beginn** (vor dem ersten Stich) und **einmal pro Browser** gezeigt. Vorher konnte sie in einem **zweiten Tab** (oder nach einem Reload) während der laufenden ersten Partie noch einmal auftauchen.

## 0.6.52

- ✨ **66: Mehr Kartenanimationen** — jetzt fliegt auch die **Karte der KI** sichtbar vom Gegnerblatt auf den Tisch, und beim **Nachziehen vom Talon** fliegen die Karten vom Stapel in die Hände (vorher nur die selbst gespielte Karte). Respektiert „Bewegung reduzieren".
- 🎚 **Größere Tempo-Spannen**: Bewegungsdauer der Karte bis **1 s**, Liegezeit eines Stichs bis **10 s** einstellbar.
- 🧠 Klareres Icon für das Schwierigkeits-Menü (das bisherige Symbol wurde auf manchen Systemen falsch dargestellt).

## 0.6.51

- ⚙ **66: Animations-Tempo einstellbar** — über das neue ⚙-Menü lassen sich die **Bewegungsdauer der Karte** und die **Liegezeit eines Stichs** per Schieberegler frei einstellen (statt fest verdrahtet). Die Werte werden **im Browser gespeichert** und gelten ab dem nächsten Zug; ein Klick auf „Zurücksetzen" stellt die Standardwerte wieder her.

## 0.6.50

- 🏅 **66: Spielverlauf** — über das neue 🏅-Menü siehst du deine **letzten beendeten Matches** mit **Datum & Uhrzeit**, **Endstand** (Bummerl), **Regelvariante**, **Schwierigkeitsgrad** und Anzahl der Partien. Wird pro Benutzer gespeichert (lokal, **nicht** auf dem SMB-Share, max. 50 Einträge) und ist geräteübergreifend abrufbar. Datum/Uhrzeit werden in deiner lokalen Zeitzone angezeigt.
- 📖 **66: Spielregeln in der UI** — das 📖-Menü zeigt die kompletten Regeln (inkl. „Andys Oma" und Schwierigkeitsgrade) direkt im Spiel, gerendert aus dem mitgelieferten Regel-Dokument.
- ✅ Neue Endpoints `GET /api/66/history` und `GET /api/66/rules`; Match-Ende wird einmalig (ohne Doppelzählung) aufgezeichnet. End-to-End getestet.

## 0.6.49

- 🎚 **66: KI-Schwierigkeitsgrade** — über das neue 🎚-Menü wählbar: **Leicht**, **Mittel**, **Schwer** und **Adaptiv**. Ein Wechsel der Schwierigkeit startet (wie beim Regelwechsel) ein **neues Match**. Leicht/Mittel lassen die KI mit steigender Wahrscheinlichkeit unbedacht spielen, Schwer spielt durchgehend nach bester Strategie.
- 🤖 **Adaptiver Modus**: Die KI passt sich laufend an — **gewinnst du eine Partie, wird sie stärker; verlierst du, wird sie schwächer**. Die aktuelle Stärke wird oben als Prozentwert angezeigt. So bleibt es spannend, egal wie gut man spielt.
- ✅ Erweitert um Tests für alle Schwierigkeitsgrade (Epsilon je Level, adaptive Anpassung in beide Richtungen samt Grenzen, Invarianten-Playouts pro Level).

## 0.6.48

- 🃏 **66: zweite Regelvariante „Andys Oma"** — über das neue ⚖-Menü umschaltbar (ein Regelwechsel startet ein neues Match). Dabei wird **kein vorzeitiges Ausmelden** gespielt: Es geht **immer bis zum Ende**, dann wird gezählt — wer 66+ hat gewinnt, sonst der **letzte Stich**. Spielpunkte wie gewohnt (0 → 3, < 33 → 2, ≥ 33 → 1); Zudreher muss 66 schaffen, sonst 3 für den Gegner. Die bisherigen Standardregeln bleiben unverändert wählbar.
- 🎲 **Auslosen zu Spielbeginn**: Jeder zieht eine Karte, die höhere beginnt — bei Gleichrang entscheidet die Farbe (**Kreuz < Karo < Herz < Pik**). Wird kurz angezeigt. In Folgepartien spielt weiterhin der **Gewinner der letzten Partie** aus.
- ✨ **Karten-Fluganimation**: Eine angeklickte Handkarte **fliegt jetzt sichtbar auf den Tisch** (statt einfach zu erscheinen) — deutlich übersichtlicher. Respektiert „Bewegung reduzieren".
- ✅ Regelwerk erweitert und durch Tests abgesichert (Standard **und** Oma je tausende Playouts, Auslos-Logik, Wertungen) sowie End-to-End-Routentests (Varianten, Auslosen).

## 0.6.47

- 🎬 **66: Stiche werden jetzt animiert abgespielt.** Bisher sprang die Anzeige nach einem Stich sofort zum Endzustand — die gespielten Karten waren kaum zu sehen. Der Server liefert pro Zug nun eine Folge von **Zwischenbildern**, die der Client mit kurzen Pausen abspielt: der **volle Stich (deine Karte + die der KI) bleibt ~1,25 s sichtbar liegen**, bevor abgeräumt wird; Karten auf dem Tisch werden sanft eingeblendet. Eingaben sind während der Animation gesperrt. Respektiert „Bewegung reduzieren".

## 0.6.46

- 🃏 **Neues Mitglieder-Spiel: 66 (Sechsundsechzig)** — das klassische Stichspiel gegen eine **KI**. Nur für angemeldete Benutzer (im persönlichen Bereich), öffnet sich als **Vollfenster-Iframe** (kein Browser-Vollbild). 20-Karten-Variante (ohne Neuner, je 5 Karten): Hochzeiten (20/40), Trumpf-Bube tauschen, Zudrehen, Ausmelden bei 66 Augen; Wertung 1/2/3 Spielpunkte, Match (Bummerl) bis 7.
- 💾 **Server-autoritativ & geräteübergreifend**: Regelwerk und KI laufen auf dem Server, **jeder Zug wird gespeichert** (lokal im `addon_config`, **nicht** auf dem SMB-Share) — auf einem anderen Gerät weiterspielen ist möglich. Die KI-Hand bleibt serverseitig verborgen (kein Mogeln).
- 🎴 **Kartendeck austauschbar**: mitgeliefertes, gemeinfreies Deck (*Vector Playing Cards*, Byron Knoll) als SVG unter `/cards/<deck>/…`; weitere Decks später per Ordner ergänzbar.
- ✅ Abgesichert durch ein Test-Harness (Regel-Invarianten, Wertung, tausende Zufalls-Playouts) und End-to-End-Routentests (inkl. geräteübergreifendem Fortsetzen). Voll DE/EN lokalisiert.

## 0.6.45

- 🎴 Video Poker: Nach dem Tauschen werden die **gewinnenden Karten golden hervorgehoben**, die übrigen abgedunkelt — so ist auf einen Blick klar, *warum* eine Hand gewonnen hat (z. B. welches Paar). Die Bewertung selbst war korrekt; „Buben oder besser" erfordert weiterhin ein echtes Paar ab Bube (über alle 2,6 Mio. Hände verifiziert).

## 0.6.44

- 🔔 Slot-Jackpot: Beim Jackpot (3× 7️⃣) ertönt jetzt eine **Casino-Klingel** (metallisches „dring-dring" per Web Audio) und das **Spielfenster wackelt**. Respektiert „Bewegung reduzieren" (kein Wackeln).
- 🧪 **Jackpot-Simulation**: Bei geöffnetem Slot einfach **`jackpot` tippen** → Klingel + Wackeln + 777-Anzeige als Vorschau, **ohne** Auszahlung (Guthaben/Jackpot bleiben unberührt). Praktisch zum Vorführen des Effekts.

## 0.6.43

- 🎴 **Neues 7. Mini-Game: Video Poker (Jacks or Better)** — Geben → Karten antippen zum Halten → Tauschen → werten. Klassische Gewinntabelle (×Einsatz): Royal Flush 250, Straight Flush 50, Vierling 25, Full House 9, Flush 6, Straße 4, Drilling 3, Zwei Paare 2, Buben oder besser 1. Einsatz 10, Aufladen-Button wie bei Slot/17+4 (nur bei leerem Konto), Guthaben in `localStorage`. Voll DE/EN lokalisiert. Damit sind es **7 Mini-Games** 🍀.

## 0.6.42

- 🎰 Slot: Neue, symbolabhängige Gewinntabelle und realistischere Auszahlquote (~62 % bei Basis-Jackpot, steigend mit dem progressiven Jackpot). Neues 8. Symbol **🚫 Niete** (zahlt nie) senkt die Trefferquote. Auszahlungen (Paar = Walze 1+2 gleich von links / Drilling = alle drei): 🍒🍋 20/50 · 🍉 30/80 · 🔔⭐ 40/100 · 💎 50/200 · 7️⃣ 100/Jackpot. Gewinnbetrag wird jetzt dynamisch je Symbol im Hinweis angezeigt.

## 0.6.41

- 🃏 17+4 (Blackjack): Gleicher Aufladen-Fix wie beim Slot. Der „🔄 Aufladen"-Button erscheint jetzt **nur bei leerem Konto** (Guthaben unter dem Einsatz von 10) und das Guthaben wird beim Öffnen **nicht mehr automatisch** auf 100 zurückgesetzt — ein vorhandener Spielstand bleibt erhalten.

## 0.6.40

- 🐛 Einblend-Effekte: Die Auswahl (Einblenden / Hochgleiten / Zoom / Unschärfe) sah optisch immer gleich aus. Ursache: Bei aktivem Stagger (Standard) wurden die Inhaltsblöcke auf reines Einblenden gezwungen, sodass nur die kaum sichtbare Kartenbewegung den Unterschied trug. Jetzt wirkt der gewählte Effekt auf **allen Blöcken** (Überschriften, Hero, Inhalte) — die Effekte sind klar unterscheidbar. Bei Stagger bleiben nur die Karten-Container selbst ruhig (via `:has()`), während ihre Kacheln den Effekt nacheinander tragen.

## 0.6.39

- ✨ **Werdegang-Überschrift frei konfigurierbar**: Im Werdegang-Tab lässt sich jetzt eine eigene Überschrift (DE/EN) vergeben — z. B. „Unsere Geschichte", „Meilensteine" oder „Über den Verein". Sie erscheint dann sowohl als Abschnittsüberschrift als auch im Navigationsmenü. Bleibt das Feld leer, wird wie bisher „Werdegang" verwendet. Der Tab-Name im Admin bleibt „Werdegang".

## 0.6.38

- 🐛 Einblend-Effekte: Animation griff nur beim oberen Bereich (Hero), der Rest der Seite blieb statisch. Ursache: nur der Kopfbereich ist ein `<section>`, die übrigen Blöcke (Überschriften, Projekt-/Service-/Galerie-Raster usw.) sind direkte `main`-Kinder. Reveal zielt jetzt auf **alle Inhaltsblöcke** (`main > *`) — damit blenden Überschriften und Abschnitte beim Scrollen ebenfalls ein, Stagger inklusive.

## 0.6.37

- ✨ **Einblend-Effekte** für die öffentliche Seite (neu im Design-Bereich): Inhalte erscheinen animiert beim Öffnen und beim Scrollen. Auswählbar: **Aus** (Standard), **Sanftes Einblenden**, **Einblenden + Hochgleiten**, **Zoom** oder **Unschärfe → scharf**. Zusätzlich optionaler **Stagger** – Kacheln/Karten eines Abschnitts erscheinen leicht versetzt nacheinander. Abhängigkeitsfrei (reines CSS + `IntersectionObserver`), flackerfrei (Vorbereitung vor dem ersten Rendern) und **barrierefrei**: Wer im System „Bewegung reduzieren" aktiviert hat oder kein JavaScript nutzt, sieht alle Inhalte sofort ohne Animation.

## 0.6.36

- ✨ **Markdown-Editor jetzt als Overlay-Fenster mit Live-Vorschau**: Statt der Toolbar direkt am Feld gibt es nun einen **„✏️ Bearbeiten"-Button**. Ein Klick öffnet ein Editor-Fenster **im selben Tab** (wie die Mini-Games) — **Editor links, gerenderte Vorschau rechts**. Markierst du Text und klickst z. B. **Fett**, erscheint er sofort fett in der Vorschau. „Übernehmen" schreibt das Markdown zurück ins Feld, „Abbrechen"/Esc verwirft. Eigener, abhängigkeitsfreier Markdown-Renderer (Überschriften, Fett/Kursiv, Listen, Zitate, Code, Links); HTML wird escaped und unsichere Links (z. B. `javascript:`) werden verworfen.

## 0.6.35

- ✍️ **Markdown-Editor** für alle längeren Textfelder (Blog-Text, Projekt-Beschreibung, Bio, Tipps, FAQ-Antworten): Mini-Toolbar mit **Fett, Kursiv, Überschrift, Aufzählung, nummerierte Liste, Zitat, Code, Link** und einem **Emoji-Picker** (😀) — „wie ein Mini-Office", erzeugt sauberes Markdown direkt im Textfeld.
- 🌐 **Übersetzer-Button überschreibt nichts mehr**: „DE → EN" füllt jetzt nur noch **leere** englische Felder; vorhandene englische Texte bleiben unangetastet. Ist die Admin-Sprache bereits **EN**, wird der Button gar nicht mehr angezeigt.

## 0.6.34

- 🎰 Slot-Fixes: Der „🔄 Aufladen"-Button erscheint jetzt **nur bei leerem Konto** (zuvor überschrieb er auch ein vorhandenes Guthaben mit 100). Das Guthaben bleibt beim Öffnen erhalten (kein automatisches Zurücksetzen mehr). Einsatz von **5 auf 10** erhöht.

## 0.6.33

- 🔒 Sicherheit (CodeQL HIGH, Reflected XSS): Die IndexNow-Keyfile-Route gibt nun den **serverseitig gespeicherten** Schlüssel zurück statt des Werts aus der URL — der Eingabe-Taint fließt nicht mehr in die Antwort. Verhalten unverändert (war durch die `[a-f0-9]{32}`-Prüfung ohnehin nicht ausnutzbar).

## 0.6.32

- 🌍 Admin-Panel: letzte hartcodierten deutschen Beispiel-Platzhalter lokalisiert (Wasserzeichen, Adresse, Absender-Mail, Markdown-Hinweis) — folgen jetzt der Admin-Sprache (DE/EN). Die sprachspezifischen „(DE)/(EN)"-Beispiele bleiben bewusst.

## 0.6.31

- 🌍 Weitere hartcodierte DE-Texte lokalisiert: aria-labels (Zurück/Weiter/Schließen) auf Startseite & Blog-Beitrag, die Easter-Egg-Standardtexte und der Konsolen-Gruß folgen jetzt der Seitensprache (DE/EN).

## 0.6.30

- 🌍 **Mini Games zweisprachig**: Alle Spieltexte (Buttons, Punkte/Score, Gewinn-/Verlustmeldungen, 17+4 usw.) folgen jetzt der Seitensprache (DE/EN) — waren vorher fest auf Deutsch.

## 0.6.29

- 🃏 **17+4** (Blackjack) als sechstes Mini-Game: gegen den Dealer, Karte ziehen / halten, Guthaben mit Einsatz (Gewinn +10, Blackjack +15), Dealer zieht bis 17. Mit „🔄 Aufladen".

## 0.6.28

- 🎰 Slot-Auszahlungen angehoben: Zwei Gleiche **+50**, Dreierpasch **+200**.
- 💰 **Progressiver Jackpot** (serverseitig, für alle Besucher gemeinsam): startet bei **500**, jeder Spin erhöht ihn um **1**; wer **777** trifft, gewinnt den aktuellen Stand, danach springt er zurück auf 500. Wird in der `site.json` gespeichert.

## 0.6.27

- 🎰 Slot Machine: Leeres Guthaben wird beim Öffnen automatisch wieder auf 100 gesetzt, plus ein **„🔄 Aufladen"-Button** für jederzeit frisches Guthaben — man bleibt also nie stecken.
- 🔊 **Sound bei Gewinn**: kleine Tonfolge je nach Gewinn (Jackpot > Dreierpasch > Zwei Gleiche), erzeugt per Web Audio — keine externen Dateien.

## 0.6.26

- 🐞 **Snake-Fix**: Trifft die Schlange den Rand oder sich selbst, kommt jetzt **Game Over** (mit Bestwert) und ein **Neustart** per Leertaste/Tippen — vorher lief das Spiel einfach weiter.
- 🎰 **Slot Machine** als fünftes Mini-Game: Drehen kostet Guthaben, **777 = Jackpot**, drei gleiche = großer Gewinn, die zwei linken gleich = kleiner Gewinn. Guthaben wird lokal gespeichert.

## 0.6.25

- 🎮 **Mini Games**: Optionaler Footer-Link „Mini Games" (Design-Tab, Standard: aus) öffnet ein kleines Menü mit vier selbst gehosteten Spielen — **Snake**, **Dino-Runner**, **Pong** (gegen KI) und **Foto-Memory** (nutzt automatisch deine Fotoalbum-Bilder, sonst Emojis). Highscores für Snake/Dino werden lokal im Browser gespeichert. Keine externen Libraries.

## 0.6.24

- 🐞 Easter-Egg-Fix: Tastatur-Eggs (Konami, „matrixx") lösen nicht mehr aus, während man in einem Eingabefeld (z. B. Kontaktformular) tippt. Das Matrix-Wort wurde zudem auf „matrixx" geändert.

## 0.6.23

- 🔎 **Meta-Description für alle Seiten**: Blog-Beiträge, Blog-Liste und Projekt-Detailseiten bekommen jetzt eine eigene `<meta name="description">` (+ og:description) — bei Beiträgen automatisch aus den ersten ~155 Zeichen des Textes, bei Projekten aus der Beschreibung, bei der Blog-Liste aus der Seitenbeschreibung. So zeigt Google überall einen sinnvollen Snippet statt zusammengewürfeltem Seitentext.
- ✏️ Optionales **SEO-Feld je Beitrag** (DE/EN) im Bearbeiten-Dialog — leer = automatischer Auszug.

## 0.6.22

- 🔎 **Bessere Google-Snippets**: Neues Feld **SEO-Beschreibung** (DE/EN) im Design-Tab. Ist es leer, nutzt MyPage automatisch Tagline → „Über mich"-Auszug → Name als Meta-Description (`<meta name="description">`, og:description und strukturierte Daten). So zeigt Google eine echte Beschreibung statt der Navigations-Labels.

## 0.6.21

- 💅 Admin-Panel: mehr vertikaler Abstand, wenn nach einem Hinweistext direkt das nächste Feld folgt (z. B. IndexNow-Hinweis → Favicon) — sauberere Trennung der Blöcke.

## 0.6.20

- 💅 Admin-Panel: größerer horizontaler Abstand zwischen den zweispaltigen Feldern (14 → 36 px) — übersichtlicher, vor allem im Design-Tab.

## 0.6.19

- 🥚 **Easter Eggs** (Design-Tab, Standard: aus) — versteckte Spielereien für Besucher:
  - **Konami-Code** (↑↑↓↓←→←→ B A) → Konfetti + frei einstellbare Nachricht
  - **Avatar 5× klicken** → kleine Drehung + geheime Zweit-Tagline (einstellbar)
  - Wort **„matrix"** tippen → kurzer grüner Code-Regen
  - freundlicher **Gruß in der Browser-Konsole** (F12)

## 0.6.18

- 🙈 **Schalter „Von Suchmaschinen indexieren lassen"** (Design-Tab, Standard: **an**). Auf *Nein* gestellt, bittet die Seite alle Suchmaschinen, sie nicht aufzunehmen: `noindex, nofollow`-Meta auf allen öffentlichen Seiten, `robots.txt` mit `Disallow: /`, und IndexNow pausiert automatisch. Praktisch für private Seiten, die nicht öffentlich gefunden werden sollen.

## 0.6.17

- 📝 **IndexNow-Status im Add-on-Log**: Jede Meldung an Bing wird jetzt protokolliert — beim Senden („sende N URL(s)") und mit dem Ergebnis inkl. verständlicher Deutung der Bing-Antwort (HTTP 200/202 = ok, 403/422 = Key-/Domain-Problem usw.). Log-Texte in ASCII, damit sie überall sauber erscheinen.

## 0.6.16

- 🚀 **IndexNow (Bing)**: Neue Option im Design-Tab. Wenn aktiv, benachrichtigt MyPage **Bing** (und Partner wie DuckDuckGo/Ecosia) automatisch, sobald du einen Beitrag oder ein Projekt veröffentlichst — für schnellere Indexierung. Der nötige Schlüssel wird automatisch erzeugt und unter `https://deine-domain.de/<key>.txt` ausgeliefert. Zusätzlich ein Button „Jetzt an Bing melden", der alle öffentlichen URLs (Startseite, Projekt-Detailseiten, Blog) auf einmal übermittelt. Voraussetzung: öffentliche URL gesetzt. (Google nutzt IndexNow nicht — dort weiterhin Sitemap/Search Console.)

## 0.6.15

- 🔍 **Suchmaschinen-Crawler im Besucher-Log erkennbar**: Bekannte Bots (Googlebot, Bingbot, DuckDuckBot, Applebot, GPTBot u. a.) werden jetzt namentlich angezeigt statt nur „Bot". Über dem Log steht außerdem „Zuletzt von Suchmaschinen besucht: Googlebot (Datum) · Bingbot (Datum) …" — so siehst du auf einen Blick, wann Google zuletzt da war.

## 0.6.14

- 🔎 **Sitemap mit `<lastmod>`**: Startseite, `/blog` und Blog-Beiträge tragen jetzt ein Änderungsdatum — hilft Suchmaschinen beim Crawlen. (Hinweis: Die Sitemap ist bewusst kompakt, weil die meisten Inhalte auf der Startseite liegen; eigene URLs gibt es nur für Projekte **mit Detailseite** und Blog-Beiträge.)

## 0.6.13

- 🐞 **Fix: Tipp-Statistik zeigt echte Werte.** „zuletzt gezeigt" und „wie oft" waren zuvor nur **rechnerische Projektionen** (so, als hätte es die Tipps schon immer gegeben) — daher Datumsangaben in der Vergangenheit und unmögliche Zahlen bei frisch angelegten Tipps. Jetzt bekommt jeder Tipp eine ID, und die **tatsächliche** Anzeige wird festgehalten (einmal pro Tag). Neue Tipps zeigen ehrlich „noch nicht gezeigt"; angezeigt wird „zuletzt gezeigt: \<Datum\> · an N Tag(en) gezeigt".

## 0.6.12

- 📥 **Tipps importieren**: Neuer „Importieren"-Button im Tipp-Bereich — ein JSON-Array einfügen, die Tipps werden an die Liste angehängt (überschreibt nichts). Das JSON wird beim Import auf Gültigkeit geprüft; ungültige Eingaben werden mit Hinweis abgelehnt.
- 📊 Beim Tipp-Hinweis jetzt zusätzlich **„wie oft gezeigt"** (Häufigkeit im Fenster: 365 Tage bzw. 52 Wochen) — praktisch, um bei Zufalls-Auswahl die Verteilung zu sehen.

## 0.6.11

- 💡 **Tipps: Rotations-Einstellungen** im Kopf des Tipp-Bereichs: **Täglich** (Überschrift „Tipp des Tages") oder **Wöchentlich** (Überschrift „Tipp der Woche"), plus **Zufalls-Schalter** (zufällige, aber für alle Besucher gleiche Auswahl pro Tag/Woche statt der Reihe nach).
- 🕖 Pro Tipp ein **„zuletzt gezeigt"-Hinweis** im Admin (aus der Rotation berechnet).
- 🌐 **DE→EN-Übersetzer-Button** auch im Tipp-Bereich.

## 0.6.10

- 🐞 **Fix (wirklich diesmal): Sortieren im Inhalt-Tab speichert.** Beim Ziehen hing die Pointer-Capture am Griff *innerhalb* des verschobenen Elements — beim Verschieben im DOM ging die Capture verloren, `pointerup` feuerte nicht mehr und die Reihenfolge wurde nicht gespeichert. `pointermove`/`pointerup` laufen jetzt über `document` und bleiben dadurch stabil (Maus + Touch).

## 0.6.9

- 🐞 **Fix: Sortieren im Inhalt-Tab wird wieder gespeichert.** Die Akkordeon-Bereiche nutzten `<details>/<summary>` mit interaktiven Elementen (Auge-/Sortier-Griff) im `<summary>` — das ist ungültiges HTML und störte die Drag-&-Drop-Events. Umbau auf ein eigenes Klapp-Element (`acc-head`/`acc-body`); Drag-&-Drop speichert jetzt zuverlässig, und die Barrierefreiheits-Warnung („interactive element within summary") ist behoben.

## 0.6.8

- 💡 **Tipp des Tages**: Neuer Inhaltsbereich — pflege eine Liste von Tipps (DE/EN, Markdown), auf der Startseite wird täglich automatisch einer angezeigt (rotiert deterministisch übers Datum, für alle Besucher gleich). Sortier- und ausblendbar wie die anderen Bereiche.

## 0.6.7

- 👁 **Blog-Vorschau im Admin**: Jeder Beitrag hat jetzt einen „Vorschau"-Button — auch **Entwürfe** und **geplante** Beiträge lassen sich im finalen Layout ansehen, bevor sie veröffentlicht sind (öffnet in neuem Tab, login-geschützt, mit Vorschau-Hinweisleiste).

## 0.6.6

- 🔤 **Schriftart gilt jetzt überall**: Die gewählte Schrift (inkl. eigenem Font-Upload) wird nicht mehr nur auf der Startseite, sondern auf allen öffentlichen Seiten angewendet — Blog-Liste & -Beiträge, Projekt-Detailseiten, Impressum/Datenschutz, Mitglieder-Bereich, Wartungs-, 404- und Fehlerseiten.

## 0.6.5

- 🧱 **Gestaltete Fehlerseiten** für **403** (kein Zugriff), **413** (Datei zu groß) und **500** (Serverfehler) — passend zum bestehenden 404-Design, zweisprachig (DE/EN), auf der öffentlichen Seite und im Admin-Panel. Statt der nackten Standard-Fehlerseite gibt es jetzt eine klare Meldung mit Zurück-/Startseite-Link.

## 0.6.4

- 🔒 Sicherheit (CodeQL HIGH): YouTube-Hostprüfung beim Video-Embed gehärtet — exakter Domain-Abgleich (`youtube.com`/`*.youtube.com`) statt Substring, damit z. B. `evilyoutube.com` nicht mehr akzeptiert wird.

## 0.6.3

- 🔎 **Vorschau im Admin-Panel**: Klick auf eine Mini-Kachel (Bilder bei Blog, Alben und Projekten) zeigt das Bild größer in einer Vorschau (begrenzte Größe, nicht volle Auflösung). Drag & Drop zum Sortieren bleibt unverändert.

## 0.6.2

- 🔍 **Fotos zoomen**: Klick auf ein Bild in Fotoalben (Diashow) und in Blog-Beiträgen öffnet es groß; ein weiterer Klick schaltet auf volle Auflösung um (scroll-/schwenkbar), um Details zu sehen.
- 🌓 **Auge-Symbol** (Bereich ein-/ausblenden) jetzt als SVG-Icon — im Dark Mode klar erkennbar.
- 📊 **Referrer-Statistik** filtert lokale/private Adressen (192.168.x.x, 10.x, `*.local`, `localhost` …) aus — interne Aufrufe verfälschen die Liste nicht mehr.

## 0.6.1

- 👁 **Bereiche ein-/ausblenden**: Über das Auge-Symbol am Akkordeon-Bereich lässt sich ein Bereich von der Startseite ausblenden — der Inhalt bleibt erhalten und kann jederzeit wieder eingeblendet werden. Ausgeblendete Bereiche verschwinden auch aus der Navigationsleiste.
- 📱 **Sortieren jetzt auch auf Touch-/Mobilgeräten** (Umstellung auf Pointer-Events).
- 🐞 Fix: 404 für `/favicon.ico` im Admin-Panel.

## 0.6.0

- 🔀 **Flexible Reihenfolge der Startseite**: Die Abschnitte lassen sich im Admin-Panel (Tab „Inhalt“) per Drag & Drop am Griff (⠿) sortieren – die Startseite übernimmt die Reihenfolge sofort. Der Kopf mit Bild bleibt immer oben, das Kontaktformular immer unten.
- Auch **Projekte** und **Blog** lassen sich positionieren (bearbeitet werden sie weiterhin in ihren eigenen Tabs).
- Die Navigationsleiste folgt automatisch der gewählten Reihenfolge.

## 0.5.1

- 🐞 Fix: Der „Speichern"-Button im Inhalt-Tab erschien als großer leerer Kasten — jetzt eine schlichte rechtsbündige Leiste.

## 0.5.0

- ✨ **Neue Inhalts-Bereiche für mehr Zielgruppen** (alle DE/EN, sortierbar):
  - **Leistungen / Angebote** — Karten mit Symbol, Beschreibung und optionalem Preis.
  - **Referenzen / Kundenstimmen** — Zitat, Name, Funktion und optionalem Foto.
  - **Team** — Personen mit Foto, Funktion und Kurzbeschreibung.
  - **Veranstaltungen** — kommende Termine mit Datum, Ort und Link.
  - **Standort & Öffnungszeiten** — Adresse, Zeiten und optionale Karte (datenschutzfreundlich via OpenStreetMap, lädt erst auf Klick) + „Auf Karte öffnen"-Link.
- 📅 **Buchungs-/Termin-Button** im Hero (frei konfigurierbarer Link, z. B. Calendly) — unter Design.
- 🗂 **Inhalt-Tab als Akkordeon**: alle Bereiche sind jetzt einklappbar — kein endloses Scrollen mehr.
- Die neuen Bereiche erscheinen automatisch in der Navigationsleiste, sobald sie Inhalt haben.

## 0.4.2

- 🧭 **Navigationsleiste im Kopf**: Sprungmarken zu den vorhandenen Bereichen (News, Blog, Projekte, Skills, Fotos, Werdegang, Links, FAQ, Kontakt) — es erscheinen nur Bereiche, die auch Inhalt haben. Sanftes Scrollen, sticky am oberen Rand. Im Admin-Panel unter Design ein-/ausschaltbar.

## 0.4.1

- 🖼 **Bild-Galerie für Blog-Beiträge**: mehrere Bilder pro Beitrag (Mehrfach-Upload, per Drag & Drop sortierbar). Auf der Beitragsseite horizontal scrollbar mit Pfeil-Buttons (wie das Album-Karussell), Klick öffnet das Bild groß (Lightbox).

## 0.4.0

- ❓ **FAQ-Bereich**: aufklappbare Fragen & Antworten (Markdown) auf der Startseite, im Inhalte-Tab pflegbar und sortierbar
- ☕ **Support-/Spenden-Button**: frei konfigurierbarer Link (z. B. Buy Me a Coffee, Ko-fi, PayPal, GitHub Sponsors, Patreon) als Button im Profilkopf — Icon wird automatisch aus der URL erkannt
- 🎬 **Video-Einbettung** (YouTube/Vimeo) in Projekt-Detailseiten und Blog-Beiträgen — **datenschutzfreundlich**: das Video wird erst auf Klick geladen (kein YouTube-Request vorab), Einbettung über youtube-nocookie.com

## 0.3.7

- ↕️ **Werdegang und Aktuelles sortierbar**: ↑/↓-Pfeile pro Eintrag (wie bei Linksammlung, Projekten und Alben) — damit sind jetzt alle Inhaltslisten umsortierbar

## 0.3.6

- 🤖 **Captcha im Kontaktformular**: einfache Rechenaufgabe („7 + 3 = ?") gegen automatisierten Spam — zusätzlich zu Honeypot und Rate-Limit. Stateless per signiertem Token (kein externer Dienst, DSGVO-freundlich), Aufgabe ist 10 Minuten gültig und wird nach jedem Versuch erneuert.

## 0.3.5

- 🔧 Robustere Übersetzung: Eine ungültige `translate_email` (MyMemory antwortet „INVALID EMAIL") lässt die Übersetzung nicht mehr scheitern — es wird automatisch auf das anonyme Limit zurückgefallen und eine Warnung geloggt.

## 0.3.4

- ↕️ **Linksammlung sortierbar**: ↑/↓-Pfeile pro Eintrag zum Verschieben (wie bei Projekten und Alben)

## 0.3.3

- 🔗 **Automatische Social-Media-Icons** bei „Weitere Links": Das passende Symbol wird anhand der URL erkannt — unterstützt GitHub, GitLab, Instagram, TikTok, Facebook, LinkedIn, YouTube, X/Twitter, Mastodon, Telegram, Discord, WhatsApp, Bluesky, Xing, Twitch und Reddit. Unbekannte Links bekommen ein neutrales Link-Symbol.

## 0.3.2

- 🏠 **Mehr HA-Sensoren**: `binary_sensor.mypage_storage_online` (SMB-Speicher erreichbar — ideal für Ausfall-Alarm), `binary_sensor.mypage_maintenance` (Wartungsmodus an/aus) sowie Content-Zähler `sensor.mypage_projects`, `_posts`, `_albums`

## 0.3.1

- 🏠 **Vier neue HA-Sensoren**: `sensor.mypage_user_storage` (belegter Speicher aller Mitglieder-Dateien in MB), `sensor.mypage_failed_logins` (fehlgeschlagene Logins der letzten 24 h), `sensor.mypage_messages` (Kontaktnachrichten), `sensor.mypage_members` (Benutzeranzahl)

## 0.3.0

- 🌐 **Auto-Übersetzung DE→EN** per Klick (MyMemory, kostenlos, kein API-Key): Button „🌐 DE→EN übersetzen" in Profil, Projekt-, Blog- und Album-Dialog füllt die englischen Felder automatisch aus den deutschen. Lange Texte werden automatisch aufgeteilt; Ergebnis bleibt editierbar zum Nachbessern. Optionale Add-on-Option `translate_email` erhöht das kostenlose Tageslimit.

## 0.2.2

- 🔧 Fix Schriftauswahl: Die Anführungszeichen im Font-Namen wurden HTML-escaped (`&#39;`) und damit ungültig — die gewählte Schrift griff nicht. Jetzt korrekt eingebunden.

## 0.2.1

- 🔤 **5 zusätzliche Web-Schriften** (Inter, Poppins, Montserrat, Lato, Merriweather) — selbst gehostet, kein externer Request. Die bisherigen System-Schriften bleiben erhalten
- ⬆️ **Eigene Schrift hochladen** (WOFF2/WOFF/TTF/OTF) im Design-Tab — wird selbst ausgeliefert und als Schriftart wählbar
- 🖱 **Drag & Drop** zum Umsortieren der Bilder im Fotoalbum (im Album-Dialog)

## 0.2.0

- 📝 **Entwurf/Veröffentlicht-Status** für Blog-Beiträge und Projekte: Entwürfe sind öffentlich unsichtbar, im Admin mit Badge markiert
- 🕒 **Geplante Beiträge**: Ein veröffentlichter Blog-Beitrag mit Datum in der Zukunft erscheint automatisch erst ab diesem Tag (Badge „Geplant")
- 📡 **RSS-Feed** unter `/feed.xml` (nur sichtbare Beiträge) — mit Auto-Discovery-Link im `<head>`
- 📱 **PWA**: Die Seite ist installierbar (Manifest + Service Worker, eigenes Icon, Offline-Grundfunktion)
- 🔤 **Schriftart-Auswahl** im Design-Tab (System, Klassisch, Weich, Serife, Monospace) — alles System-Fonts, kein externer Request
- 🎨 **Eigenes CSS-Feld** im Design-Tab für individuelle Anpassungen (`</`-Ausbruch wird neutralisiert)

## 0.1.24

- 🔒 **Sicherheitshärtung (CodeQL #136, #142–149, #153)**:
  - Alle Dateipfade aus Eingaben laufen jetzt über `werkzeug.safe_join` (`safe_under`-Helfer) — Path-Traversal/Zip-Slip an Upload, Download, Restore, Speicherort-Browser und Wasserzeichen-Route ausgeschlossen
  - Benutzer-IDs werden vor der Pfadbildung gegen ein striktes Muster geprüft
  - E-Mail-Validierung auf eine ReDoS-sichere Regex umgestellt (kein katastrophales Backtracking mehr — 40k-Zeichen-Stresstest < 2 ms)

## 0.1.23

- 📊 Statistik: Die Kacheln „Länder" und „Letzte Besucher" werden bei vielen Einträgen auf eine sinnvolle Höhe begrenzt und per „Mehr/Weniger anzeigen"-Button auf- und zugeklappt (Button erscheint nur bei Überlauf, mit sanftem Ausblend-Verlauf am unteren Rand).

## 0.1.22

- 🔗 **Linksammlung**: Links zu anderen Seiten mit Titel und Beschreibung (DE/EN), Verwaltung im Inhalte-Tab. Auf der Startseite erscheint ein Button, der ein Overlay mit allen Links öffnet — ein Klick öffnet die Zielseite in einem neuen Tab (`rel="noopener"`). Hält die Startseite schlank.

## 0.1.21

- 🎠 **Fotoalben als horizontales Karussell**: Alben liegen jetzt in einer Reihe zum seitlichen Durchscrollen statt in mehreren Zeilen untereinander — kompakter und übersichtlicher. Mit Pfeil-Buttons (Desktop), Scroll-Snap, angeschnittener nächster Karte als Hinweis und natürlichem Wischen auf Touch. Pfeile erscheinen nur, wenn es mehr Alben gibt als in die Reihe passen.

## 0.1.20

- 🛡 **Bildschutz für Fotoalben**: Schalter „Bilder schützen" im Alben-Bereich. Aktiv brennt MyPage ein **Wasserzeichen** (frei einstellbarer Text, Vorgabe `© deine-domain.de`) in alle Album-Bilder ein und deaktiviert Rechtsklick/Ziehen. Das Wasserzeichen wird dynamisch beim Ausliefern erzeugt (mit Cache) — eine Textänderung wirkt sofort auf alle Bilder. Hinweis: vollständiger Download-Schutz ist im Web technisch nicht möglich (Screenshots), das Wasserzeichen ist der eigentliche Schutz.

## 0.1.19

- 📸 **Fotoalben**: neuer Bereich auf der Startseite (zwischen Skills und Werdegang). Alben mit Titel und Beschreibung (DE/EN), Bilder per Mehrfach-Upload. Ein Klick öffnet eine **Diashow** mit weichem Ausblend-Effekt, Autoplay, Vor/Zurück, Play/Pause und Tastatursteuerung (Pfeile, Leertaste, Esc). Verwaltung im Inhalte-Tab. Bilder werden wie alle Uploads automatisch verkleinert und als WebP gespeichert (Pillow).

## 0.1.18

- 🔒 **Sicherheitsfix**: Bei einem Passwortwechsel (Admin-Reset, „Zugangsdaten erneut senden" oder neues Passwort setzen) werden jetzt alle bestehenden Sitzungen des Benutzers beendet. Vorher blieb ein bereits eingeloggter Browser trotz geändertem Passwort weiter angemeldet.

## 0.1.17

- 📋 **Login-Ereignisse im Add-on-Log**: erfolgreiche, fehlgeschlagene und gesperrte Mitglieder-Anmeldungen werden mit E-Mail und IP protokolliert (Brute-Force-Schutz war bereits aktiv: 5 Fehlversuche → 15 Min. IP-Sperre, auch das Sperren wird geloggt)
- ✉ **Abweichender Absender für Zugangs-Mails**: Im Benutzer-Tab lässt sich ein Alias (z. B. `noreply@…`) für Willkommens-/Passwort-Mails hinterlegen, während Kontaktnachrichten weiter über die Standard-Adresse laufen. Zusätzlich neue Option `smtp_from` als globaler Standard-Absender
- 💬 **Begrüßungsnachricht pro Benutzer**: Der Admin kann jedem Benutzer eine Nachricht (Markdown) hinterlegen, die nach der Anmeldung im persönlichen Bereich angezeigt wird

## 0.1.16

- 🔧 Hotfix: fehlender `import tempfile` ließ den SMB-Mount fehlschlagen („name 'tempfile' is not defined")

## 0.1.15

- 🔧 **Journal repariert**: Die CodeQL-Autofixes (0.1.14.1–0.1.14.3) waren gegen veraltete Dateistände erzeugt und hatten Journal, `noserverino`-SMB-Fix, Referrer-Filter und konfigurierbare Log-Limits mit zurückgedreht — alles wiederhergestellt
- ✅ CodeQL #150 sauber neu angewendet: Passwortgenerator nutzt Rejection-Sampling (kein Modulo-Bias)
- ✅ CodeQL #139 gründlicher gelöst: SMB-Zugangsdaten landen **nie mehr auf der Platte** — weder in app.py (anonymes Tempfile + vererbter Filedescriptor, inkl. `pass_fds`-Fix des Autofix-Bugs) noch in run.sh (der Mount passiert jetzt komplett in app.py)

## [0.1.14.3] - 2026-06-11

Fix  Clear-text storage of sensitive information mypage #139


## [0.1.14.2] - 2026-06-11

Fix: Clear-text storage of sensitive information #139


## [0.1.14.1] - 2026-06-11

Fix: Creating biased random numbers from a cryptographically secure source #150


## 0.1.14

- ⚙️ **Limits konfigurierbar**: neue Optionen `visit_log_max` (Besucher-Log, 50–10000, Standard 500) und `user_journal_max` (Journal pro Benutzer, 20–1000, Standard 100)
- Die Log-Ansicht im Statistik-Tab zeigt jetzt bis zu 500 Einträge (vorher fix 100), abhängig vom konfigurierten Limit

## 0.1.13

- 📊 Referrer-Filter erweitert: alle Subdomains der eigenen Domain (`*.gizmonet.de`) werden gefiltert — per sicherem Suffix-Vergleich, nicht Substring

## 0.1.12

- 📊 Top-Referrer: eigene Domain wird herausgefiltert (interne Navigation ist kein Referrer) — es bleiben nur echte externe Quellen. Voraussetzung: öffentliche URL im Design-Tab ist gesetzt

## 0.1.11

- 📜 **Benutzer-Journal**: neuer Button pro Benutzer — Anmeldungen, Up-/Downloads, Löschungen und Admin-Aktionen mit Zeit, Datei und IP (letzte 100 Einträge)
- 🕐 **Letzter Login** (Zeit + IP) in der Benutzerzeile
- 💾 `users.json` ist jetzt Teil von Backup & Restore

## 0.1.10

- 🎯 **Echte Ursache der stale handles gefunden**: Die FritzBox liefert über SMB instabile Inode-Nummern — ESTALE trat deshalb sogar direkt nach einem Upload auf. Mount jetzt mit **`noserverino`** (Client vergibt eigene, stabile Inode-Nummern)

## 0.1.9

- 🔧 SMB-Mount jetzt mit **`cache=none`** (+ `actimeo=1`): kein Handle-/Seiten-Caching mehr — stale file handles auf FritzBox-Shares werden damit an der Wurzel verhindert

## 0.1.8

- 🔧 **Stale-Handle-Fix, Stufe 2** (Remount reichte nicht immer):
  - Stufe 1: Dentry-/Inode-Cache-Drop — entwertet stale Handles, ohne den Mount anzufassen (Uploads gingen ja immer, nur Reads alter Dateien hingen)
  - Stufe 2: Force-Unmount (`-f -l`) statt nur lazy, Mount wird erst als Erfolg gemeldet, wenn der Share wirklich antwortet
  - Download-Retry wartet und verifiziert den Dateizugriff (bis zu 2 Remount-Zyklen) statt blind sofort erneut zu lesen

## 0.1.7

- 🔧 **Fix „Stale file handle" (Errno 116)** bei Downloads vom FritzBox-SMB: bei stale Handles wird automatisch neu gemountet und der Download sofort wiederholt
- Watchdog prüft jetzt den aktiven Ordner statt nur der Mount-Wurzel (erkennt tote Verbindungen zuverlässiger)
- Mount mit `actimeo=5` (weniger Attribut-Caching → weniger stale Handles)
- Dateiliste im Mitglieder-Bereich wirft bei Speicherfehlern keine 500 mehr, sondern zeigt die Offline-Meldung

## 0.1.6

- 🔧 **Fix Download-Fehler 500** im Mitglieder-Bereich: Downloads laufen jetzt über einen robusten Pfad (expliziter Datei-Check, kein Conditional-Handling auf CIFS); Fehlerursachen landen ab sofort im Add-on-Log
- 🔧 Fix: Dateien mit Kollisions-Suffix waren nicht herunterladbar/löschbar (Klammern überlebten die Namensprüfung nicht) — neue Uploads nutzen `name_1.ext`
- `/favicon.ico` liefert jetzt das eingestellte Favicon bzw. den Avatar (kein 404-Rauschen mehr in der Konsole)

## 0.1.5

- ✉ **„Zugangsdaten erneut senden"-Button** pro Benutzer: erzeugt ein neues Passwort und verschickt die Willkommens-Mail erneut (mit Sicherheitsabfrage; das alte Passwort wird ungültig)

## 0.1.4

- 📧 Willkommens-Mail: Login-Link nutzt die öffentliche URL aus dem Design-Tab (`https://deine-domain/bereich`); fehlt sie, wird die Zeile weggelassen statt ein verwirrendes „/bereich" zu zeigen
- ⚠ Warnung beim Benutzer-Anlegen/Passwort-Reset, wenn die öffentliche URL noch nicht gesetzt ist
- Mail-Text verständlicher formuliert („persönlicher Dateibereich")

## 0.1.3

- 🔧 Fix Ordner-Browser: Auswahl sprang nach dem Speichern auf die Basis zurück; jetzt bleibt der Browser im gewählten Ordner stehen und der **aktive Ordner** wird dauerhaft separat angezeigt

## 0.1.2

- 📁 **Admin kann Benutzern Dateien hinterlegen**: neuer „Dateien"-Button pro Benutzer (auflisten, hochladen, herunterladen, löschen)
- 🎲 **Passwortgenerator** beim Anlegen und Zurücksetzen (8 Zeichen, Groß/Klein/Zahlen, keine Sonderzeichen, keine verwechselbaren Zeichen)
- 📂 **Speicherort wählbar**: Ordner-Browser im Benutzer-Tab — Unterordner auf dem SMB-Share (oder lokal) festlegen
- 🔄 **SMB-Watchdog**: prüft jede Minute und verbindet nach FritzBox-/NAS-Neustart automatisch neu (`soft`-Mount gegen Hänger)
- 🚫 **Kein Fallback mehr auf lokalen Speicher**: Ist der SMB-Speicher weg, geht der Dateibereich offline — Benutzer und Admin sehen eine klare Meldung statt versehentlich lokal gespeicherter Dateien

## 0.1.1

- 🔧 **Fix SMB-Mount** („Permission denied"): eigenes AppArmor-Profil mit mount/umount-Rechten (wie bei FileBox)

## 0.1.0

- 🔐 **Persönlicher Bereich** (`/bereich`, Login-Link im Footer): Multi-User-Dateiablage zum einfachen Teilen
  - Benutzername = E-Mail-Adresse, Passwörter nur als scrypt-Hash gespeichert
  - Neuer Admin-Tab „Benutzer": anlegen, löschen, Passwort zurücksetzen, Speicher-Quota pro Benutzer
  - 📧 Automatische **Willkommens-Mail** mit Zugangsdaten beim Anlegen (wenn SMTP konfiguriert), ebenso bei Passwort-Reset
  - Jeder Benutzer sieht nur seine eigenen Dateien; Uploads zählen gegen die Quota; Downloads immer als Attachment (kein XSS)
  - Brute-Force-Schutz wie beim Admin-Login, eigene Session-Cookies
- 💾 **Optionaler SMB-Mount**: Mitglieder-Dateien auf eine Netzwerk-Freigabe legen statt auf die SD-Karte (`smb_server`, `smb_share`, `smb_user`, `smb_password`); bei Mount-Fehler automatischer Fallback auf lokalen Speicher
- Neue Option `user_upload_max_mb` (Standard 200) als Upload-Limit pro Datei

## 0.0.8

- 🌐 **Exakte Länder-Erkennung per GeoIP** (ipapi.is) — neue Optionen `geoip_lookup` (Standard: aus, da Besucher-IPs an den Dienst übertragen werden) und `geoip_api_key` (optional, ohne Key ~1.000 Lookups/Tag frei)
- Hintergrund-Worker mit IP-Cache (max. 20 Lookups/Minute, jede IP nur einmal), private IPs werden nie gesendet; bestehende Log-Einträge ohne Land werden nachgetragen

## 0.0.7

- 📧 **E-Mail-Benachrichtigung** bei neuen Kontaktnachrichten (SMTP, analog zu GitPulse) — neue Optionen `smtp_host`, `smtp_port`, `smtp_user`, `smtp_password`, `smtp_to`, `smtp_tls`
- Benachrichtigungen (Telegram + E-Mail) blockieren das Kontaktformular nicht mehr (Versand im Hintergrund)

## 0.0.6

- 🌍 **Länder-Statistik**: Verteilung mit Flagge und Ländername im Statistik-Tab, Flagge auch im Besucher-Log
- Erkennung über Cloudflare-Header (`CF-IPCountry`) oder näherungsweise über die Browser-Sprache (NGINX & Co., keine GeoIP-Datenbank nötig)

## 0.0.5

- GitHub-Import: Benutzername wird automatisch aus dem Profil vorbefüllt, neutrale Platzhalter

## 0.0.4

- 🔢 **Fix Besucherzähler**: Der öffentliche Zähler zeigt jetzt eindeutige Besucher (pro Tag dedupliziert) — ein Browser-Refresh zählt nicht mehr hoch
- 🎨 **Layout-Themes**: Projekte als Karten, Liste oder Minimal-Ansicht
- 📰 **Blog**: Beiträge mit Markdown unter `/blog`, die neuesten drei auf der Startseite — neuer Admin-Tab
- 🏠 **Home-Assistant-Sensoren**: Aufrufe/Besucher (gesamt + heute) als `sensor.mypage_*` in HA
- 📥 **README-Import**: Beim GitHub-Import optional das README als Detailtext übernehmen
- 🌗 **Auto-Theme**: folgt auf Wunsch der Systemeinstellung des Besuchers
- 🚫 **Eigene 404-Seite** im Seiten-Design
- 🔍 **SEO**: `sitemap.xml`, `robots.txt` mit Sitemap-Verweis, JSON-LD (Person + BlogPosting), Feld „Öffentliche URL"
- 📦 **Statischer Export**: komplette Seite als HTML-Paket (z. B. für GitHub Pages)
- 🖼 **Bild-Optimierung**: Uploads werden auf max. 1600 px verkleinert und als WebP gespeichert
- 📊 Statistik: neue Karte „Besucher gesamt"

## 0.0.3

- 🛠 **Wartungsmodus**: Schalter im neuen System-Tab — öffentliche Seite zeigt einen Hinweis (HTTP 503), Admin bleibt erreichbar
- 👁 **Live-Vorschau** der öffentlichen Seite im Design-Tab
- ✍️ **Markdown** in Bio, Projekt-Detailtexten und Wartungshinweis
- 🛡 **E-Mail-Schutz**: Adresse wird erst im Browser zusammengesetzt (Spam-Bots sehen sie nicht im HTML)
- ⭐ **Favicon-Upload** in den Design-Einstellungen
- 📚 **Neue Sektionen**: Skills (Chips), Werdegang (Timeline), Aktuelles (News-Liste) — neuer Tab „Inhalte"
- 📄 **Projekt-Detailseiten** (`/p/<id>`) mit Markdown-Text und Bilder-Galerie inkl. Lightbox
- 📊 **Statistik erweitert**: Top-Referrer und Browser-Verteilung, Pfad im Besucher-Log
- 💾 **Backup & Restore**: Inhalte, Statistik, Nachrichten und Uploads als ZIP sichern/einspielen
- 📨 **Kontaktformular** mit Honeypot-Spamschutz und Rate-Limit; Nachrichten im neuen Tab „Nachrichten", optional Telegram-Benachrichtigung (neue Optionen `telegram_bot_token`, `telegram_chat_id`)

## 0.0.2

- ⚖️ Neuer Tab „Rechtliches": Impressum und Datenschutzerklärung (DE/EN) pflegbar
- Links erscheinen automatisch im Footer der öffentlichen Seite (`/impressum`, `/datenschutz`), sobald Text eingetragen ist

## 0.0.1

- 🎉 Erstveröffentlichung
- Öffentliche Homepage auf Port 17760 (Profil, Projektkarten, Social-Links, DE/EN, Hell/Dunkel)
- Admin-Panel auf Port 17761 mit Login, Brute-Force-Schutz und HA-Ingress-Unterstützung
- GitHub-Import: Repos per Klick übernehmen, Sterne werden stündlich aktualisiert
- Design-Einstellungen: Akzentfarbe, Standard-Theme, Seitentitel, Footer
- Besucherzähler mit Tagesstatistik und Besucher-Log (Zeit, IP, Browser, Sprache, Referrer, Bot-Erkennung)
- Bild-Uploads für Avatar und Projekt-Screenshots
