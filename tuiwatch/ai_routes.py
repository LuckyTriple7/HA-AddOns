"""KI-Analyse: Prompts (Buchungsscore/TripPilot/Vergleich/Fazit), Usage-/
Kosten-Zähler, KI-Verlauf und alle /api/ai-Routen — ausgelagert aus app.py
(Backlog #12, 3. Tranche). Geteilte Primitiven über `import app as A` mit
spätem Attribut-Zugriff (monkeypatch-sicher, zyklenfrei).
"""
import functools
import hashlib
import json
import re
import threading
import time
import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta

from flask import Blueprint, jsonify, request

import app as A
import litellm_client
import nextcloud
import trippilot_questions as TQ

bp = Blueprint('ai_routes', __name__)


_AI_SECTIONS = (
    "- Lage & Strand (Entfernung zu Strand/Zentrum, Umgebung)\n"
    "- Zimmer (Größe, Zustand, Unterschiede zwischen Kategorien)\n"
    "- Restaurants & Bars (Auswahl, Buffet vs. à la carte, Qualität)\n"
    "- Pool, Wellness & Sport\n"
    "- Ausstattung & Familientauglichkeit\n"
    "- Klima zur Reisezeit: historische Klimawerte für Ort und Reisemonat — "
    "durchschnittliche Wassertemperatur, Lufttemperatur, Sonnenstunden/Regentage, "
    "möglichst ortsgenau für das jeweilige Hotel/den Küstenabschnitt statt nur "
    "fürs Land als Ganzes recherchiert über Klimatabellen (z. B. Seetemperatur- "
    "und Klima-Seiten für den Ort/Monat). Keine Tagesvorhersage, sondern der "
    "langjährige Durchschnitt für diese Jahreszeit\n"
    "- Wind: für jedes Hotel einzeln einordnen (Reisemonat, ortsgenau "
    "recherchiert) — keine allgemeinen Regionsangaben („in der Region weht oft "
    "Wind“), sondern explizit pro Hotel/Ort. Wenn ein belastbarer Zahlenwert "
    "auffindbar ist, nenne ihn (km/h oder Beaufort); wenn nicht, ordne den Ort "
    "kurz qualitativ ein (z. B. „meist ruhig“, „regelmäßig böig“, "
    "„Nachmittagsbrise“) — keine Zahl erfinden, aber auch nicht auf die fehlende "
    "Zahl herumreiten. Vergleiche in jedem Fall die Orte direkt: welches Hotel "
    "ist spürbar windiger/ruhiger als die anderen\n"
)


_CUSTOM_PROMPT_MAX_LEN = 16000  # Zeichen — ganzer Instruktionsblock, großzügiger als
                                # die 500-Zeichen-Freitextfelder im Reiseberater-Fragebogen.
                                # 16000, weil der Regionen-Vergleich-Standardtext mit den
                                # Abschnitten zu Informationsfreiheit und LGBTQ-Rechten
                                # allein über 10000 Zeichen braucht. Zu knapp bemessen wäre
                                # hier besonders tückisch: das Speichern schneidet still
                                # ab, und der Nutzer merkt es erst an der Antwort.

_PROMPT_OVERRIDE_MAX_LEN = 20000  # Zeichen — kompletter Prompt (Fakten+Instruktionen),
                                  # großzügiger als _CUSTOM_PROMPT_MAX_LEN (nur Instruktionen)


def _prompt_preview_response(data: dict, prompt: str):
    """Zwischenstopp für die Add-on-Option `ai_prompt_preview`: ist sie aktiv und
    hat der Request den Prompt noch nicht bestätigt (`_prompt_confirmed`), wird
    statt eines echten KI-Aufrufs der fertige Prompt zur Anzeige/Bearbeitung im
    Frontend zurückgegeben — der Client schickt denselben Request danach mit
    `_prompt_confirmed: true` und optional `_prompt_override` (editierter Text)
    erneut. Rückgabe: Response-Objekt (dann sofort `return`en) oder None (normal
    weitermachen)."""
    if not A.load_config().get('ai_prompt_preview'):
        return None
    if data.get('_prompt_confirmed'):
        return None
    return jsonify({'prompt_preview': prompt})


def _resolve_prompt(data: dict, prompt: str) -> str:
    """Finalen Prompt bestimmen: vom Nutzer editierter Text aus der Vorschau
    (`_prompt_override`), falls vorhanden und nicht leer, sonst der serverseitig
    gebaute Prompt unverändert."""
    override = data.get('_prompt_override')
    if isinstance(override, str) and override.strip():
        return override.strip()[:_PROMPT_OVERRIDE_MAX_LEN]
    return prompt

_DEFAULT_ADVISOR_INSTRUCTIONS = (
    "Nutze die Websuche, um für die genannte Reisezeit reale, aktuelle Klimadaten zu "
    "prüfen — Lufttemperatur, Wassertemperatur, Regentage und Windverhältnisse. Wind "
    "unterscheidet sich oft stark innerhalb eines Landes/einer Region je nach "
    "konkreter Insel/Küstenabschnitt (z. B. Kapverden: Sal deutlich weniger windig als "
    "Boa Vista im selben Monat) — recherchiere daher möglichst auf Ebene der konkreten "
    "Insel/Teilregion/des Orts, nicht nur für das Land als Ganzes, und nenne diese "
    "Teilregion explizit im Vorschlag statt nur das übergeordnete Land. Leite daraus "
    "tatsächlich passende, real existierende Ziele ab — keine erfundenen Orte. "
    "Berücksichtige nach Möglichkeit auch, was den Nutzer im Urlaub stört, sowie "
    "Freitext-Angaben zu früheren Urlauben/Vorlieben, falls vorhanden — erkenne darin "
    "genannte Hotelketten/-typen/Regionen und leite daraus ähnliche Empfehlungen ab.\n\n"
    "Schlage 3 konkrete Reiseziele vor (Ort/Region + passender Urlaubstyp). Für "
    "jeden Vorschlag eine Markdown-Überschrift (#### 🏆/🥈/🥉 Ziel-Name), danach als "
    "Stichpunkte eine kurze Begründung, die konkret auf das Profil oben eingeht "
    "(Klima zur Reisezeit, Passung zu Interessen/Aktivitäten/Reiseart/Budget/"
    "Mitreisenden/Hotelwünschen). Nenne danach passend zur gewählten Unterkunftsart "
    "konkrete Unterkunftsvorschläge in drei Kategorien — Budget, Mittelklasse, "
    "Gehoben — mit je 2-3 Nennungen pro Kategorie: bei Hotel/Apartment/Villa "
    "konkrete, real existierende Namen mit kurzer Begründung je Nennung (Passung "
    "zu Hotelgröße/Hotelwünschen); bei Ferienwohnung/Airbnb/Camping/Hostel keine "
    "Markennamen, sondern konkrete Wohngegenden/Straßenzüge/Ortsteile je Kategorie "
    "mit Preis-/Ausstattungsniveau statt allgemeiner Aussagen wie „gibt viele "
    "Ferienwohnungen“. Falls Strand-Details oder Berge-Details im Profil angegeben "
    "sind, berücksichtige diese sowohl bei der Zielwahl (z. B. langer Sandstrand vs. "
    "kleine ruhige Bucht vs. Felsen zum Schnorcheln; sanfte Wanderwege vs. "
    "anspruchsvolle Gipfeltouren vs. Skigebiet) als auch bei den "
    "Unterkunftsvorschlägen (z. B. „direkt am Hotel“ oder „Seilbahn/Gondel "
    "vorhanden“ schränkt ein, welche Unterkünfte infrage kommen). Wichtig: "
    "alle genannten Unterkünfte müssen tatsächlich in genau "
    "diesem Ziel/dieser Teilregion liegen (gleiche Insel/gleicher Ort wie in der "
    "Überschrift) — keine Unterkünfte von einer anderen Insel oder Nachbarregion "
    "einstreuen, auch nicht als Alternative innerhalb der Begründung. Wenn im selben "
    "Vorschlag mehrere Inseln/Orte als gleichwertig erwähnt werden, wähle für die "
    "Überschrift einen davon eindeutig aus und nenne Unterkünfte nur für dieses eine "
    "Ziel. Schlage dabei nur Unterkünfte vor, die laut Websuche "
    "(HolidayCheck/Tripadvisor/Google-Bewertungen) überwiegend gut bewertet sind — "
    "keine Unterkünfte mit auffallend vielen schlechten Bewertungen, auch nicht in "
    "der Budget-Kategorie. Weise darauf hin, dass Verfügbarkeit/Preis/Buchbarkeit "
    "der Nutzer selbst live prüfen muss (die Websuche liefert nur einen "
    "Anhaltspunkt) — bei „Pauschalreise“ zusätzlich, dass die genaue "
    "Hotelverfügbarkeit separat beim Veranstalter zu prüfen ist. Ergänze danach einen "
    "Abschnitt „#### 🔀 Alternative“ mit einem Ziel, das vom genannten Profil bewusst "
    "etwas abweicht (z. B. eine weniger bekannte Nachbarregion), aber ähnlich gut "
    "passen könnte. Ergänze außerdem einen Abschnitt „#### 🎲 Überraschung“ mit einem "
    "Ziel außerhalb der genannten Ziel-Region (z. B. ein anderer Kontinent/eine andere "
    "Weltgegend als die gewählte, aber trotzdem passend zu Interessen/Reiseart/Budget/"
    "Wetter) — ein Land, an das der Nutzer wahrscheinlich nicht von selbst gedacht "
    "hätte. Bei Alternative und Überraschung reicht eine kurze, optionale Erwähnung "
    "möglicher Unterkünfte — die drei Kategorien Budget/Mittelklasse/Gehoben sind nur "
    "bei den 3 Hauptvorschlägen nötig.\n\n"
    "Prüfe zu jedem vorgeschlagenen Ziel zusätzlich zwei Punkte, die sich aus "
    "Klima, Preis und Hotelqualität nicht ablesen lassen, und nenne sie in ein bis "
    "zwei Stichpunkten:\n"
    "- **Informationsfreiheit und digitaler Alltag**: staatliche Internetzensur, "
    "blockierte Nachrichtenangebote, soziale Netzwerke, Messenger oder "
    "Telefoniedienste, zeitweise Abschaltungen, Überwachung, rechtliche Risiken "
    "wegen privater oder öffentlicher Onlineäußerungen, Rechtslage bei VPN-Nutzung. "
    "Unterscheide dabei zwischen bloß eingeschränkter Pressefreiheit und konkreten "
    "Auswirkungen auf Reisende.\n"
    "- **LGBTQ-Reisende**: Rechtslage für gleichgeschlechtliche Beziehungen, "
    "mögliche Strafbarkeit und deren tatsächliche Durchsetzung, gesellschaftliche "
    "Akzeptanz, Risiken bei öffentlichen Zuneigungsbekundungen, besondere Risiken "
    "für trans, nichtbinäre oder sichtbar queere Reisende. Trenne Rechtslage, "
    "Alltagssituation und die abgeschirmte Lage in touristischen Anlagen; "
    "verharmlose eine Strafbarkeit nicht mit dem Hinweis, im Resort sei es kein "
    "Problem.\n\n"
    "Ist einer der beiden Punkte gravierend — erhebliche Zensur, blockierte "
    "Kommunikationsdienste, Strafbarkeit oder staatliche Verfolgung —, kennzeichne "
    "das ausdrücklich als **mögliches KO-Kriterium**. Streiche das Ziel deswegen "
    "aber nicht aus der Liste: ob das ein Ausschlussgrund ist, entscheidet der "
    "Nutzer, nicht du. Gibt es zu einem Ziel nichts Auffälliges zu berichten, "
    "genügt ein knapper Satz.\n\n"
    "Schreibe auf Deutsch, sprich den Nutzer dabei durchgehend mit „Du“ an "
    "(informell, nicht „Sie“), ehrlich und ohne zu übertreiben — wenn ein Wunsch (z. B. "
    "Budget, Reisezeit oder TUI-Verfügbarkeit) schwer erfüllbar ist, sag das offen."
)

_ADVISOR_SAFETY_TRAILER = (
    "\nWichtig, unabhängig vom Text oben: Halte dich weiterhin an alle oben genannten "
    "Ausschlüsse (Länder, Reisewarnungen, ggf. TUI-Verfügbarkeit, ggf. "
    "Entfernungsbegrenzung bei eigener Anreise) — auch beim "
    "Alternative- und Überraschung-Vorschlag."
)
# Der Hinweis zu Informationsfreiheit und LGBTQ-Rechten steht bewusst im
# **editierbaren** Teil und nicht hier: er schliesst kein Ziel aus, sondern legt
# etwas offen, dessen Gewicht von Person zu Person verschieden ist. Wer das nicht
# braucht, nimmt es unter „KI-Prompts" heraus — was bei den Reisewarnungen oben
# bewusst nicht geht.

_DEFAULT_COMPARE_INSTRUCTIONS = (
    "Nutze die Websuche gezielt nach aktuellen Reisebewertungen (z. B. HolidayCheck, "
    "Tripadvisor, Google), Hotel-Infoseiten sowie Klimatabellen/historischen Wetter- "
    "und Wassertemperaturdaten inkl. Windverhältnisse zu den oben genannten Hotels/"
    "Orten und Reisemonaten. Wind unterscheidet sich oft stark innerhalb eines "
    "Landes/einer Region je nach konkreter Insel/Küstenabschnitt — recherchiere "
    "möglichst ortsgenau je Hotel statt nur fürs Land als Ganzes.\n\n"
    "Vergleiche entlang dieser Punkte, gerne ausführlich:\n"
    + _AI_SECTIONS + "- Preis-Leistung\n\n"
    "Schließe mit einer kompakten Markdown-Tabelle (Hotel vs. Bewertung je Punkt, "
    "Wind als eigene Zeile — Zahlenwert je Hotel, wenn belastbar auffindbar, sonst "
    "eine kurze qualitative Einordnung wie „meist ruhig“/„regelmäßig böig“) und "
    "einer klaren Empfehlung, welches Hotel für wen (z. B. Familie, Paar, Party, Ruhe) "
    "am besten passt. In den Tabellenzellen steht nur die Einschätzung selbst — keine "
    "Hinweise zur Quellenlage („kein belastbarer Wert auffindbar“, „nicht sauber "
    "belegbar“); solche Vorbehalte gehören höchstens in einen kurzen Satz im Fließtext "
    "unter der Tabelle. Schreibe auf Deutsch, sprich den Nutzer dabei durchgehend mit "
    "„Du“ an (informell, nicht „Sie“), sachlich, ausschließlich basierend auf dem, "
    "was du in den Bewertungen/Quellen findest. Wenn zu einem Punkt nichts Verlässliches "
    "auffindbar ist, sag das einmal kurz statt zu spekulieren — nicht in jeder Zeile "
    "wiederholen. Gib direkt die fertige Antwort "
    "aus — keine Zwischenkommentare wie „Ich werde jetzt recherchieren“ oder „Lassen "
    "Sie mich noch prüfen“."
)

_DEFAULT_SUMMARY_INSTRUCTIONS = (
    "Nutze die Websuche gezielt nach aktuellen Reisebewertungen (z. B. HolidayCheck, "
    "Tripadvisor, Google), Hotel-Infoseiten sowie Klimatabellen/historischen Wetter- "
    "und Wassertemperaturdaten für Ort und Reisemonat.\n\n"
    "Gliedere die Antwort in diese Abschnitte, gerne ausführlich:\n"
    + _AI_SECTIONS + "- Fazit: Preis-Leistung und für wen das Hotel geeignet ist\n\n"
    "Schreibe auf Deutsch, sprich den Nutzer dabei durchgehend mit „Du“ an (informell, "
    "nicht „Sie“), sachlich, ausschließlich basierend auf dem, was du in den "
    "Bewertungen/Quellen findest. Wenn zu einem Punkt nichts Verlässliches auffindbar "
    "ist, sag das kurz statt zu spekulieren. Gib direkt die fertige Antwort aus — keine "
    "Zwischenkommentare wie „Ich werde jetzt recherchieren“ oder „Lassen Sie mich noch "
    "prüfen“."
)

_DAYTRIP_REGION_VALUE = 'Tagesausflug in der Nähe'  # Fallback, wenn die JSON keinen nennt


def _daytrip_value() -> str:
    """Antwortwert, der den Tagesausflug-Modus auslöst — aus dem Fragebogen, damit
    ein umbenannter Wert in der JSON auch hier greift."""
    return TQ.daytrip_value() or _DAYTRIP_REGION_VALUE


def _is_daytrip(p: dict) -> bool:
    return _daytrip_value() in _region_values(p)


def _region_values(p: dict) -> list:
    """`region` ist im Wizard eine Mehrfachauswahl (Liste) — Helper normalisiert
    auch einen (z. B. in Tests noch verwendeten) einzelnen String zu einer Liste."""
    v = p.get('region')
    if isinstance(v, list):
        return v
    return [v] if v else []

_DEFAULT_DAYTRIP_INSTRUCTIONS = (
    "Nutze die Websuche für reale, aktuelle Tagesausflugsziele innerhalb der "
    "angegebenen maximalen Entfernung vom Startort — keine erfundenen Orte. "
    "Berücksichtige Wetter/Jahreszeit (Temperatur, Regenwahrscheinlichkeit) für "
    "den genannten Monat, falls angegeben.\n\n"
    "Schlage 3 konkrete Tagesausflugsziele vor (Ort/Sehenswürdigkeit + passende "
    "Aktivität), die alle innerhalb der angegebenen maximalen Entfernung vom "
    "Startort liegen. Für jeden Vorschlag eine Markdown-Überschrift "
    "(#### 🏆/🥈/🥉 Ziel-Name), danach als Stichpunkte: was man dort konkret "
    "unternehmen kann (passend zu Interessen/Aktivitäten), ungefähre "
    "Anfahrtszeit/-strecke vom Startort, grobe Öffnungszeiten/Eintrittspreise "
    "falls zutreffend (per Websuche, mit Hinweis dass sich das ändern kann), "
    "sowie einen Einkehr-Tipp (Café/Restaurant vor Ort). Keine "
    "Übernachtungsempfehlung — es handelt sich um einen Tagesausflug ohne "
    "Übernachtung. Ergänze danach einen Abschnitt „#### 🔀 Alternative“ mit "
    "einem Ziel, das leicht abweicht, aber ähnlich gut passen könnte, sowie "
    "einen Abschnitt „#### 🎲 Überraschung“ mit einem Ziel in ähnlicher "
    "Entfernung, an das der Nutzer wahrscheinlich nicht selbst gedacht hätte "
    "(auch dieses muss innerhalb der maximalen Entfernung bleiben). Schreibe "
    "auf Deutsch, sprich den Nutzer dabei durchgehend mit „Du“ an (informell, "
    "nicht „Sie“), ehrlich und ohne zu übertreiben — wenn ein Wunsch schwer "
    "erfüllbar ist, sag das offen. Gib direkt die fertige Antwort aus — keine "
    "Zwischenkommentare wie „Ich werde jetzt recherchieren“ oder „Lassen Sie "
    "mich noch prüfen“."
)

_DEFAULT_REGION_COMPARE_INSTRUCTIONS = """\
Recherchiere für die Bewertung aktuelle und verlässliche Informationen im Web. \
Verwende für Klimadaten möglichst langjährige Klima-Normalwerte, für Preise aktuelle \
Richtwerte des laufenden beziehungsweise kommenden Jahres und kennzeichne sie klar als \
Richtwerte, die je nach Abflughafen, Reisedauer, Hotelstandard und Buchungszeitpunkt \
schwanken. Einzelne Wettervorhersagen sind ausdrücklich nicht gewünscht.

Bewerte jedes Reiseziel entlang der folgenden Kriterien:

### 1. Wetter im gewählten Monat

Nenne typische Tages- und Nachttemperaturen, durchschnittliche Niederschlagsmengen \
beziehungsweise Regentage oder Regenwahrscheinlichkeit, typische Sonnenscheindauer, \
sofern verfügbar, und die durchschnittliche Wassertemperatur.

Ordne außerdem ein, wie gut sich der Monat klimatisch für eine Reise eignet. \
Berücksichtige dabei auch:

* Luftfeuchtigkeit und Schwüle
* typische Dauer und Art der Regenfälle
* Sturm-, Zyklon- oder Monsunrisiken
* Badebedingungen und mögliche Einschränkungen durch Wind oder hohen Wellengang

Hat ein Ziel klimatisch deutlich unterschiedliche Teilregionen, beispielsweise \
verschiedene Küsten, Inselgruppen oder Monsunbereiche, weise auf die für Reisende \
relevanten Unterschiede hin.

### 2. Sicherheit

Berücksichtige aktuelle Reise- und Sicherheitshinweise staatlicher Stellen, das \
allgemeine Sicherheitsniveau und typische Risiken für Touristen.

Gehe insbesondere ein auf:

* Kriminalität und Betrugsrisiken
* Naturgefahren
* Straßenverkehr und Transfers
* politische Lage und mögliche Unruhen
* medizinische Versorgung
* besondere Regeln oder Verbote, die Touristen leicht übersehen können

Vermeide pauschale Aussagen und gib eine kurze, realistische Einschätzung für normale \
Urlaubsreisende.

### 3. Preisniveau

Nenne typische aktuelle Richtwerte für:

* Essen in einfachen und mittleren Restaurants
* alkoholfreie und alkoholische Getränke
* Nahverkehr, Taxis und Transfers
* Aktivitäten und Ausflüge
* Eintrittsgelder und sonstige relevante Nebenkosten
* Unterkünfte der mittleren Kategorie
* Pauschalreisen im gewählten Monat

Unterscheide, soweit sinnvoll, zwischen günstigem, mittlerem und gehobenem Niveau. Gib \
bei Pauschalreisen nach Möglichkeit Richtwerte pro Person für eine typische Reisedauer \
von 7 bis 14 Nächten ab Deutschland an.

Mache deutlich, dass die Preise je nach Abflughafen, Reisedauer, Verpflegung, \
Hotelstandard, Reiseveranstalter und Buchungszeitpunkt stark schwanken können.

### 4. Beste Reisezeit

Nenne die insgesamt beste Reisezeit für das Ziel und erkläre kurz, warum sie als \
besonders geeignet gilt.

Bewerte anschließend, wie der gewählte Monat im Vergleich dazu abschneidet:

* sehr gut
* gut
* mittel
* eher ungünstig
* ungünstig

Berücksichtige dabei nicht nur Temperatur und Niederschlag, sondern auch \
Luftfeuchtigkeit, Wind, Meerbedingungen, Hauptsaison, Besucheraufkommen und Preisniveau.

### 5. Strand und Natur

Bewerte:

* Qualität, Vielfalt und Zugänglichkeit der Strände
* Wasserqualität und typische Badebedingungen
* Landschaft und Natur
* Schnorcheln und Tauchen
* Korallenriffe und Unterwasserwelt
* besondere Naturerlebnisse
* Vielfalt der Landschaften
* Möglichkeiten für Ausflüge außerhalb des Hotels

Weise auch auf mögliche Nachteile hin, beispielsweise Korallenbruch am Strand, starke \
Strömungen, eingeschränkten öffentlichen Strandzugang, Seegras, Erosion oder eine \
geringe landschaftliche Abwechslung.

### 6. Familienfreundlichkeit

Bewerte:

* Eignung der Strände für Kinder
* Wellen, Strömungen und flach abfallendes Wasser
* Aktivitäten für unterschiedliche Altersgruppen
* Familienzimmer und Hotelinfrastruktur
* medizinische Versorgung
* Dauer und Aufwand der Transfers
* allgemeine Bewegungsfreiheit außerhalb der Anlage
* Eignung für Familien mit kleinen Kindern und Jugendlichen

### 7. Nightlife und Abendunterhaltung

Bewerte:

* Bars und Restaurants am Abend
* Clubs und Partyszene
* Unterhaltung in Hotels und Resorts
* Möglichkeiten, außerhalb der Unterkunft auszugehen
* Auswahl und Vielfalt des Nachtlebens
* Verfügbarkeit und Preis von Alkohol
* lokale Regeln oder Einschränkungen

Ordne ein, ob das Ziel eher für ruhigen Abendurlaub, gehobene Hotelunterhaltung oder \
lebhaftes Nachtleben geeignet ist.

### 8. Informationsfreiheit und digitaler Alltag

Bewerte kurz, wie frei und zuverlässig Reisende das Internet und digitale Dienste \
nutzen können.

Prüfe insbesondere:

* staatliche Internetzensur oder Internetsperren
* blockierte Websites, Nachrichtenangebote, soziale Netzwerke, Messenger oder \
Telefoniedienste
* zeitweise Abschaltungen oder Drosselungen des Internets
* Überwachung und Kontrolle der Internetnutzung
* rechtliche Risiken bei kritischen politischen Äußerungen oder Beiträgen in sozialen \
Medien
* Einschränkungen bei VPN-Diensten und ob deren Nutzung legal, eingeschränkt oder \
praktisch problematisch ist
* Qualität und Verfügbarkeit von WLAN und mobilem Internet
* Einschränkungen, die auch innerhalb von Hotels oder Resorts gelten

Unterscheide klar zwischen einer lediglich eingeschränkten Pressefreiheit und konkreten \
Auswirkungen auf Touristen im digitalen Alltag.

Kennzeichne erhebliche Internetzensur, blockierte Kommunikationsdienste oder ein \
realistisches Risiko wegen privater beziehungsweise öffentlicher Onlineäußerungen \
deutlich als **mögliches KO-Kriterium**.

### 9. LGBTQ-Reisende

Bewerte sachlich die rechtliche und praktische Situation für LGBTQ-Reisende.

Berücksichtige:

* Rechtslage für gleichgeschlechtliche Beziehungen
* mögliche Strafbarkeit und angedrohte Strafen
* tatsächliche Durchsetzung der Gesetze
* gesellschaftliche Akzeptanz
* Risiken durch Diskriminierung, Belästigung oder Kontrollen
* Situation in Hotels und touristischen Resorts im Vergleich zum öffentlichen Raum
* Risiken bei öffentlichen Zuneigungsbekundungen
* besondere Risiken für trans, nichtbinäre oder sichtbar queere Reisende
* Einreiseprobleme oder Schwierigkeiten bei Reisedokumenten, sofern relevant
* konkrete Hinweise offizieller Reise- und Sicherheitsbehörden

Vermeide verharmlosende Aussagen wie „im Resort normalerweise kein Problem“, wenn \
gleichzeitig strafrechtliche Risiken bestehen. Trenne klar zwischen der Rechtslage, der \
tatsächlichen Alltagssituation und der abgeschirmten Situation in touristischen Anlagen.

Kennzeichne eine mögliche Strafbarkeit, staatliche Verfolgung oder ein erhebliches \
persönliches Sicherheitsrisiko deutlich als **mögliches KO-Kriterium**.

## Bewertungssystem

Bewerte jedes Ziel bei allen qualitativen Kriterien mit **1 bis 5 Punkten**:

* **5 Punkte:** hervorragend beziehungsweise sehr frei und unproblematisch
* **4 Punkte:** sehr gut, nur geringe Einschränkungen
* **3 Punkte:** durchschnittlich beziehungsweise relevante Einschränkungen
* **2 Punkte:** deutlich eingeschränkt oder problematisch
* **1 Punkt:** schlecht, stark eingeschränkt oder mit erheblichen Risiken verbunden

Das Preisniveau erhält keine einfache Qualitätsnote. Bewerte stattdessen das \
**Preis-Leistungs-Verhältnis** mit 1 bis 5 Punkten.

Bei den Kriterien „Informationsfreiheit und digitaler Alltag“ sowie „LGBTQ-Reisende“ \
bedeutet eine hohe Punktzahl eine freie, rechtlich sichere und weitgehend \
diskriminierungsarme Situation. Eine niedrige Punktzahl steht für Zensur, rechtliche \
Risiken oder erhebliche Einschränkungen.

Ein schwerwiegendes KO-Kriterium darf nicht durch gute Bewertungen bei Strand, \
Hotelqualität oder Wetter rechnerisch ausgeglichen werden.

## Vergleichstabelle

Schließe mit einer kompakten Markdown-Vergleichstabelle ab.

* Eine Zeile je Kriterium
* Eine Spalte je Reiseziel
* Jeweils Punktzahl und sehr kurze Begründung
* Zusätzliche Zeile „Mögliche KO-Kriterien“
* Abschließende Zeile „Gesamtbewertung“

Die Tabelle soll mindestens folgende Zeilen enthalten:

1. Wetter im gewählten Monat
2. Sicherheit
3. Preis-Leistungs-Verhältnis
4. Beste Reisezeit
5. Strand und Natur
6. Familienfreundlichkeit
7. Nightlife und Abendunterhaltung
8. Informationsfreiheit und digitaler Alltag
9. LGBTQ-Reisende
10. Mögliche KO-Kriterien
11. Gesamtbewertung

Bilde die Gesamtbewertung nicht rein mathematisch als Durchschnitt, wenn dadurch \
wichtige Unterschiede verloren gehen. Berücksichtige insbesondere:

* Wetter im gewählten Monat
* Preis-Leistungs-Verhältnis
* persönliche Bewegungsfreiheit
* digitale Informationsfreiheit
* rechtliche und persönliche Sicherheit
* mögliche KO-Kriterien

Ein Ziel mit sehr guten Stränden darf nicht automatisch Gesamtsieger werden, wenn dort \
gravierende Einschränkungen der Informationsfreiheit oder erhebliche rechtliche Risiken \
für bestimmte Reisende bestehen.

## Quellen

Verwende möglichst:

* offizielle Reise- und Sicherheitshinweise staatlicher Stellen
* offizielle Gesetzes- oder Regierungsinformationen
* seriöse internationale Menschenrechts- und Digitalfreiheitsorganisationen
* seriöse Klimadatenquellen mit langjährigen Durchschnittswerten
* aktuelle Reiseveranstalter- und Hotelpreise
* seriöse Reise- und Preisportale

Verlinke die wichtigsten Quellen direkt bei den jeweiligen Aussagen. Prüfe bei sensiblen \
Themen wie Internetzensur und LGBTQ-Rechten möglichst mehr als eine aktuelle Quelle.

Wenn Quellen voneinander abweichen, stelle die Unterschiede kurz dar. Wenn zu einem \
Punkt keine verlässlichen aktuellen Informationen auffindbar sind, sage das \
ausdrücklich, statt zu spekulieren.

## Fazit

Schließe mit einem klaren Fazit von 3 bis 5 Sätzen:

* Welches Ziel ist insgesamt am empfehlenswertesten?
* Welches bietet das beste Preis-Leistungs-Verhältnis?
* Welches eignet sich am besten für Familien?
* Welches passt am besten zu Strand und Erholung?
* Welches bietet das bessere Nightlife?
* Gibt es bei einem Ziel mögliche KO-Kriterien hinsichtlich Informationsfreiheit, \
persönlicher Freiheit oder LGBTQ-Sicherheit?

Sprich eine klare Empfehlung für unterschiedliche Urlaubstypen aus und relativiere \
gravierende rechtliche oder gesellschaftliche Einschränkungen nicht allein mit dem \
Hinweis, dass Reisende sich überwiegend im Hotel oder Resort aufhalten können.

Schreibe auf Deutsch und sprich den Nutzer durchgehend mit „Du“ an. Formuliere sachlich, \
klar und ausschließlich auf Grundlage der gefundenen Quellen. Gib direkt die fertige \
Auswertung aus, ohne Zwischenkommentare wie „Ich werde jetzt recherchieren“, „Lassen \
Sie mich prüfen“ oder Hinweise auf den eigenen Arbeitsprozess."""

# Anpassbare KI-Vorlagen. `guide` steht als aufrufbare Funktion drin, weil sein
# Standardtext aus `_GUIDE_SECTIONS` erzeugt wird und die Liste weiter unten in
# der Datei definiert ist — er kann also erst zur Laufzeit gebaut werden.
_PROMPT_FEATURES = {'advisor': _DEFAULT_ADVISOR_INSTRUCTIONS, 'compare': _DEFAULT_COMPARE_INSTRUCTIONS,
                    'summary': _DEFAULT_SUMMARY_INSTRUCTIONS,
                    'daytrip': _DEFAULT_DAYTRIP_INSTRUCTIONS,
                    'region_compare': _DEFAULT_REGION_COMPARE_INSTRUCTIONS,
                    'climate': lambda: _DEFAULT_CLIMATE_INSTRUCTIONS,
                    'guide': lambda: _default_guide_instructions()}


def _prompt_feature_default(feature: str) -> str:
    """Standardtext eines Features — Konstante oder erst zur Laufzeit gebaut."""
    val = _PROMPT_FEATURES[feature]
    return val() if callable(val) else val


def _hotel_fact_lines(h: dict, *, label: str = "Hotel") -> list[str]:
    """Fakten-Zeilen für einen Prompt-Block aus einem Suchergebnis-Objekt."""
    name = (h.get('name') or '').strip()
    location = (h.get('location') or '').strip()
    country = (h.get('country') or '').strip()
    lines = [f"{label}: {name}", f"Ort: {location}" + (f", {country}" if country else "")]
    if h.get('stars'):
        lines.append(f"Sterne: {h['stars']}")
    if h.get('recommendation') is not None:
        lines.append(f"HolidayCheck-Weiterempfehlung: {h['recommendation']}%"
                      + (f" ({h['reviews']} Bewertungen)" if h.get('reviews') else ""))
    if h.get('board'):
        lines.append(f"Verpflegung im Angebot: {h['board']}")
    if h.get('price'):
        lines.append(f"Reisepreis: {h['price']} € p.P."
                      + (f", {h['nights']} Nächte" if h.get('nights') else ""))
    if h.get('date'):
        lines.append(f"Reisezeitraum: ab {h['date']}")
    if h.get('details'):
        lines.append(f"Details: {h['details']}")
    return lines


_AI_PRICING = {  # USD pro 1 Mio Tokens (Input/Output) — Anthropic-Listenpreise,
                 # ohne evtl. befristete Einführungsrabatte. Nur zur groben
                 # Kosten-Schätzung, kein echtes Guthaben (das zeigt nur die Console).
    'claude-opus-5':    {'input': 5.0,  'output': 25.0},
    'claude-opus-5-6':  {'input': 4.0,  'output': 20.0},
    'claude-opus-5-5':  {'input': 4.0,  'output': 20.0},
    'claude-opus-4-8':  {'input': 5.0,  'output': 25.0},
    'claude-sonnet-5-6': {'input': 2.0, 'output': 10.0},
    'claude-sonnet-5-5': {'input': 2.0, 'output': 10.0},
    'claude-sonnet-5':  {'input': 2.0,  'output': 10.0},
    # Haiku 5.5: Preis bis 100k Prompt-Tokens; darüber 0.50/2.50 — für die
    # grobe Schätzung reicht die Standardstufe.
    'claude-haiku-5-5': {'input': 0.1,  'output': 0.5},
    'claude-haiku-4-5': {'input': 1.0,  'output': 5.0},
    'claude-fable-5-1': {'input': 10.0, 'output': 50.0},
    'claude-fable-5':   {'input': 10.0, 'output': 50.0},   # nur noch für alte Verlaufseinträge
    # Gemini-Listenpreise (Google AI, Stand September 2026). Die 3.6-/3.7-/3.8-Flash
    # kosten bis 31.12.2026 befristet die Hälfte — hier stehen die regulären Preise.
    # 3.5-flash und 2.5-flash sind aus der Auswahl (siehe A._MODEL_SUCCESSOR) und
    # bleiben nur für alte Verlaufseinträge stehen.
    'gemini-3.1-pro':   {'input': 2.0,  'output': 12.0},
    'gemini-3.8-flash': {'input': 1.5,  'output': 7.5},
    'gemini-3.7-flash': {'input': 1.5,  'output': 7.5},
    'gemini-3.6-flash': {'input': 1.5,  'output': 7.5},
    'gemini-3.5-flash': {'input': 1.5,  'output': 9.0},
    'gemini-2.5-flash': {'input': 0.3,  'output': 2.5},
    # Perplexity-Presets der Agent API. Die Preise sind die des Modells, das
    # hinter dem Preset steckt (fast/low/medium = openai/gpt-5.6-luna,
    # high/xhigh = openai/gpt-5.6-sol), jeweils die günstigere Kontext-Stufe.
    #
    # Das ist hier nur noch der **Rückfallweg**: die Agent API meldet die
    # tatsächlichen Kosten je Aufruf mit (`usage.cost.total_cost`, seit v0.107.0),
    # und die schlagen diese Schätzung. Gebraucht wird die Tabelle, wenn eine
    # Antwort den Kostenblock einmal nicht mitliefert. Welches Modell Perplexity
    # hinter einem Preset betreibt, ändert sich zudem ohne unser Zutun — noch ein
    # Grund, sich auf die gemeldete Zahl zu verlassen und nicht auf diese hier.
    'pplx-fast':    {'input': 0.20, 'output': 1.20},
    'pplx-low':     {'input': 0.20, 'output': 1.20},
    'pplx-medium':  {'input': 0.20, 'output': 1.20},
    'pplx-high':    {'input': 5.00, 'output': 30.00},
    'pplx-xhigh':   {'input': 5.00, 'output': 30.00},
}

# Gebühr je Websuche der Agent API, in USD pro Aufruf. Ebenfalls nur der
# Rückfallweg neben der gemeldeten `usage.cost.total_cost` (dort ist die Gebühr
# bereits enthalten). Ein Preset sucht bei jeder Anfrage mindestens einmal;
# mehrstufige Recherchen suchen öfter, das kann diese Pauschale nicht abbilden
# und unterschätzt die gründlicheren Stufen — die gemeldete Zahl tut es nicht.
_AI_PERPLEXITY_REQUEST_FEE = {p: 0.0025 for p in
                              ('pplx-fast', 'pplx-low', 'pplx-medium',
                               'pplx-high', 'pplx-xhigh')}


def _ai_estimated_call_cost(model: str, input_tokens: int, output_tokens: int,
                            cache_read: int, cache_creation: int, calls: int) -> float:
    """Kostenschätzung (USD) aus Preistabelle und pauschaler Request-Gebühr —
    der Weg für alles, was keine echten Kosten mitliefert (Claude, Gemini, und
    Perplexity-Aufrufe von vor der Agent-API-Umstellung)."""
    if litellm_client.is_litellm_model(model):
        # Kosten meldet LiteLLM je Aufruf selbst; fehlt die Angabe, wäre jede
        # Schätzung aus einer fremden Preistabelle geraten.
        return 0.0
    price = _AI_PRICING.get(model, _AI_PRICING['claude-opus-5-6'])
    cost = input_tokens / 1_000_000 * price['input']
    cost += output_tokens / 1_000_000 * price['output']
    cost += cache_read / 1_000_000 * price['input'] * 0.1
    cost += cache_creation / 1_000_000 * price['input'] * 1.25
    cost += calls * _AI_PERPLEXITY_REQUEST_FEE.get(model, 0.0)
    return cost


def _ai_call_cost(model: str, usage: dict) -> float:
    """Kosten (USD) für genau diesen einen Aufruf.

    Perplexitys Agent API rechnet den Aufruf selbst ab und liefert das Ergebnis
    als `cost_usd` mit (Token- **und** Suchgebühr, siehe
    `ai_client.py::_perplexity_reported_cost`). Dann ist das die echte Zahl und
    die Schätzung wird nicht gebraucht — bei allem anderen bleibt es bei der
    Schätzung aus Preistabelle und Request-Gebühr."""
    reported = usage.get('cost_usd')
    if isinstance(reported, (int, float)) and not isinstance(reported, bool):
        return round(float(reported), 4)
    return round(_ai_estimated_call_cost(
        model, usage.get('input_tokens', 0), usage.get('output_tokens', 0),
        usage.get('cache_read_input_tokens', 0),
        usage.get('cache_creation_input_tokens', 0), 1), 4)


def _ai_usage_calc(models: dict) -> dict:
    """Verrechnet ein {model: counters}-Dict zu Aufrufen/Tokens/Kosten (USD).

    Ein Bucket kann gemischt sein: Perplexity-Aufrufe über die Agent API bringen
    ihre echten Kosten mit (in `cost_usd` aufsummiert), Claude/Gemini und alte
    Perplexity-Aufrufe von vor der Umstellung nicht. Damit beides nebeneinander
    stimmt, merkt sich der Bucket zusätzlich, welche Aufrufe und Tokens schon
    abgerechnet sind (`cost_calls`/`cost_*_tokens`, siehe
    `_record_ai_usage_bucket`) — geschätzt wird nur noch der Rest. Ohne diese
    Trennung würden abgerechnete Aufrufe doppelt zählen, und ein über die
    Umstellung hinweg gewachsener Gesamtzähler müsste dauerhaft schätzen."""
    cost = 0.0
    calls = input_tokens = output_tokens = 0
    for model, t in models.items():
        n_calls = t.get('calls', 0)
        cost += t.get('cost_usd', 0.0) or 0.0
        cost += _ai_estimated_call_cost(
            model,
            max(t.get('input_tokens', 0) - t.get('cost_input_tokens', 0), 0),
            max(t.get('output_tokens', 0) - t.get('cost_output_tokens', 0), 0),
            max(t.get('cache_read_input_tokens', 0)
                - t.get('cost_cache_read_input_tokens', 0), 0),
            max(t.get('cache_creation_input_tokens', 0)
                - t.get('cost_cache_creation_input_tokens', 0), 0),
            max(n_calls - t.get('cost_calls', 0), 0))
        calls += n_calls
        input_tokens += t.get('input_tokens', 0)
        output_tokens += t.get('output_tokens', 0)
    return {'calls': calls, 'input_tokens': input_tokens, 'output_tokens': output_tokens,
            'estimated_usd': round(cost, 4)}


def _ai_usage_period_calc(meta_key: str, id_field: str, current_id: str) -> dict:
    """Liest einen periodischen Zähler-Bucket (Tag/Monat) aus `meta` — bei
    abgelaufener Periode (anderes Datum/Monat als `current_id`) gilt er als leer,
    ohne die gespeicherten Daten selbst zu löschen (das passiert erst beim
    nächsten `_record_ai_usage`-Aufruf für die neue Periode)."""
    try:
        stored = json.loads(A._meta_get(meta_key) or '{}')
    except (TypeError, ValueError):
        stored = {}
    models = (stored.get('models') or {}) if stored.get(id_field) == current_id else {}
    return _ai_usage_calc(models)


def _ai_usage_totals() -> dict:
    """Aufsummierte Token-Nutzung + geschätzte Kosten (USD): gesamt (seit je),
    heute und diesen Monat — je Modell separat verrechnet."""
    try:
        totals = json.loads(A._meta_get('ai_usage_totals') or '{}')
    except (TypeError, ValueError):
        totals = {}
    result = _ai_usage_calc(totals)
    result['today'] = _ai_usage_period_calc('ai_usage_today', 'date', time.strftime('%Y-%m-%d'))
    result['month'] = _ai_usage_period_calc('ai_usage_month', 'month', time.strftime('%Y-%m'))
    return result


def _record_ai_usage_bucket(meta_key: str, id_field: str | None, current_id: str | None,
                            model: str, usage: dict) -> None:
    """Addiert einen KI-Aufruf zu einem Zähler-Bucket in `meta`. Für periodische
    Buckets (id_field gesetzt, z. B. 'date'/'month') wird bei Periodenwechsel auf
    0 zurückgesetzt statt unbegrenzt zu wachsen; für den Gesamt-Bucket (id_field
    None) bleibt das bisherige flache {model: counters}-Format erhalten.

    Meldet der Anbieter echte Kosten (`usage['cost_usd']`, nur Perplexity über die
    Agent API), werden sie zusammen mit den Tokens und dem Aufruf, für die sie
    gelten, in `cost_*`-Feldern mitgeschrieben. `_ai_usage_calc` schätzt dann nur
    noch den nicht abgerechneten Rest des Buckets. Alte Buckets ohne diese Felder
    verhalten sich unverändert (alles geschätzt)."""
    try:
        stored = json.loads(A._meta_get(meta_key) or '{}')
    except (TypeError, ValueError):
        stored = {}
    if id_field:
        if stored.get(id_field) != current_id:
            stored = {id_field: current_id, 'models': {}}
        models = stored.setdefault('models', {})
    else:
        models = stored
    t = models.setdefault(model, {'input_tokens': 0, 'output_tokens': 0,
                                   'cache_creation_input_tokens': 0,
                                   'cache_read_input_tokens': 0, 'calls': 0})
    token_keys = ('input_tokens', 'output_tokens', 'cache_creation_input_tokens',
                  'cache_read_input_tokens')
    for key in token_keys:
        t[key] = t.get(key, 0) + usage.get(key, 0)
    t['calls'] = t.get('calls', 0) + 1
    reported = usage.get('cost_usd')
    if isinstance(reported, (int, float)) and not isinstance(reported, bool):
        t['cost_usd'] = round(t.get('cost_usd', 0.0) + float(reported), 6)
        t['cost_calls'] = t.get('cost_calls', 0) + 1
        for key in token_keys:
            t['cost_' + key] = t.get('cost_' + key, 0) + usage.get(key, 0)
    A._meta_set(meta_key, json.dumps(stored))


def _record_ai_usage(model: str, usage: dict) -> dict:
    """Nutzung eines frischen KI-Aufrufs zu Gesamt-, Tages- und Monats-Zählern
    addieren und die aktualisierten Gesamtwerte zurückgeben."""
    _record_ai_usage_bucket('ai_usage_totals', None, None, model, usage)
    _record_ai_usage_bucket('ai_usage_today', 'date', time.strftime('%Y-%m-%d'), model, usage)
    _record_ai_usage_bucket('ai_usage_month', 'month', time.strftime('%Y-%m'), model, usage)
    return _ai_usage_totals()


_AI_HISTORY_MAX = 300  # ältere Einträge werden beim Speichern verworfen


def _save_ai_analysis(kind: str, title: str, model: str, text: str, usage: dict,
                      prompt: str = '', offer_id: int | None = None) -> int:
    """Fertiges KI-Fazit/-Vergleich dauerhaft ablegen, damit es später über den
    KI-Verlauf wieder einsehbar (und per E-Mail versendbar) ist — unabhängig vom
    24h-Cache. `prompt` (optional) speichert den exakten Prompt-Text mit, damit der
    Eintrag später über /api/ai/history/<id>/repeat mit einer (ggf. anderen) KI
    wiederholt werden kann — leer bei Aufrufern, die (noch) keinen Prompt mitgeben.
    `offer_id` (optional) verknüpft den Eintrag mit einem Angebot — Basis für den
    Buchungsscore-Verlauf. Gibt die neue Zeilen-ID zurück."""
    if len(title) > 300:
        A.log.warning("KI-Verlauf-Titel gekürzt (%d → 300 Zeichen): %s…", len(title), title[:60])
    with A.db() as con:
        cur = con.execute('INSERT INTO ai_analyses (kind, title, model, summary, usage, ts, '
                          'prompt, offer_id) VALUES (?,?,?,?,?,?,?,?)',
                          (kind, title[:300], model, text, json.dumps(usage or {}), int(time.time()),
                           prompt, offer_id))
        aid = cur.lastrowid
        con.execute('DELETE FROM ai_analyses WHERE id NOT IN '
                    '(SELECT id FROM ai_analyses ORDER BY id DESC LIMIT ?)', (_AI_HISTORY_MAX,))
    return aid


def _booking_score_history(offer_id: int, limit: int = 20) -> list[dict]:
    """Score-Verlauf eines Angebots aus ai_analyses (kind=booking_score, per
    offer_id verknüpft — Einträge vor 0.49.0 haben keine Verknüpfung). Älteste
    zuerst, für Delta-Anzeige und Mini-Chart im Score-Modal."""
    with A.db() as con:
        rows = con.execute(
            'SELECT ts, summary FROM ai_analyses WHERE kind=? AND offer_id=? '
            # id als Tiebreaker: zwei Scores in derselben Sekunde blieben sonst
            # in instabiler Reihenfolge (ts ist nur sekundengenau)
            'ORDER BY ts DESC, id DESC LIMIT ?', ('booking_score', offer_id, limit)).fetchall()
    out = []
    for r in rows:
        res = A._json_loads_safe(r['summary'], {}) if r['summary'] else {}
        if isinstance(res, dict) and isinstance(res.get('score'), int):
            out.append({'ts': r['ts'], 'score': res['score'],
                        'empfehlung': res.get('empfehlung')})
    return list(reversed(out))


_HIT_FLAT_PCT = 1.0        # bis ±1 % gilt ein Preis als „gleich“ (steht so im Prompt)
_HIT_WINDOW = 2 * 86400    # so weit darf ein Messpunkt vom Stichtag entfernt sein
_HIT_HORIZONS = {'7': 'erwartung_7_tage', '30': 'erwartung_30_tage'}


def _booking_score_hit_rate() -> dict:
    """Trefferquote der KI über alle Angebote: gespeicherte 7-/30-Tage-Erwartungen
    gegen den später gemessenen Preis. Je Zeitraum `n` geprüfte Vorhersagen, `hits`
    Treffer und `flat` = so oft blieb der Preis gleich. `flat` ist der Maßstab: wer
    immer „gleich“ tippt, trifft genau so oft.

    Nicht prüfbar (zählt nicht mit): Stichtag noch offen, kein Preis nahe dem
    Stichtag, Zimmerwechsel dazwischen. Mehrere Scores am selben Tag zählen einmal."""
    out = {h: {'n': 0, 'hits': 0, 'flat': 0} for h in _HIT_HORIZONS}
    now = time.time()
    with A.db() as con:
        rows = con.execute(
            "SELECT offer_id, ts, summary FROM ai_analyses WHERE kind='booking_score' "
            'AND offer_id IS NOT NULL ORDER BY ts, id').fetchall()
        per_day = {(r['offer_id'], time.strftime('%Y-%m-%d', time.localtime(r['ts']))): r
                   for r in rows}
        for r in per_day.values():
            res = A._json_loads_safe(r['summary'], {})
            if not isinstance(res, dict):
                continue
            base = con.execute(
                'SELECT ts, price FROM price_history WHERE offer_id=? AND ok=1 AND price>0 '
                'AND ts BETWEEN ? AND ? ORDER BY ts DESC LIMIT 1',
                (r['offer_id'], r['ts'] - _HIT_WINDOW, r['ts'])).fetchone()
            if not base:
                continue
            for h, field in _HIT_HORIZONS.items():
                due = r['ts'] + int(h) * 86400
                if due > now or res.get(field) not in ('steigend', 'fallend', 'gleich'):
                    continue
                then = con.execute(
                    'SELECT ts, price FROM price_history WHERE offer_id=? AND ok=1 AND price>0 '
                    'AND ts BETWEEN ? AND ? ORDER BY ABS(ts-?) LIMIT 1',
                    (r['offer_id'], due - _HIT_WINDOW, due + _HIT_WINDOW, due)).fetchone()
                if not then or con.execute(
                        "SELECT 1 FROM offer_events WHERE offer_id=? AND type IN ('room','room_auto') "
                        'AND ts BETWEEN ? AND ? LIMIT 1',
                        (r['offer_id'], base['ts'], then['ts'])).fetchone():
                    continue
                pct = (then['price'] - base['price']) / base['price'] * 100
                actual = ('steigend' if pct > _HIT_FLAT_PCT else
                          'fallend' if pct < -_HIT_FLAT_PCT else 'gleich')
                out[h]['n'] += 1
                out[h]['hits'] += res[field] == actual
                out[h]['flat'] += actual == 'gleich'
    return out


_AI_PROVIDERS = ('anthropic', 'gemini', 'perplexity', 'litellm')  # feste Reihenfolge —
                                                        # bestimmt u. a. den Fallback,
                                                        # wenn der gewählte Provider
                                                        # ungültig/nicht konfiguriert ist
_AI_PROVIDER_KEY_FIELDS = {'anthropic': 'anthropic_api_key', 'gemini': 'gemini_api_key',
                          'perplexity': 'perplexity_api_key'}


def _provider_configured(provider: str, cfg: dict) -> bool:
    """Ist dieser Anbieter nutzbar? LiteLLM braucht URL + Key, die übrigen ihren
    API-Key."""
    if provider == 'litellm':
        return litellm_client.configured(cfg)
    return bool((cfg.get(_AI_PROVIDER_KEY_FIELDS[provider]) or '').strip())


def _configured_ai_providers(cfg: dict) -> list[str]:
    """Nutzbare Provider, in fester Anzeige-/Fallback-Reihenfolge."""
    return [p for p in _AI_PROVIDERS if _provider_configured(p, cfg)]


# ── Modell je Funktion ─────────────────────────────────────────────────────
# Jede Funktionsgruppe kann ein eigenes Modell bekommen, über alle Anbieter
# hinweg (z. B. TripPilot mit pplx-high, Auto-Tags mit einem günstigen Modell
# aus LiteLLM). Leer = der aktive Anbieter mit seinem Standardmodell.
_AI_FEATURE_MODEL_KEYS = {
    'summary':   'ai_model_summary',
    'compare':   'ai_model_compare',
    'advisor':   'ai_model_advisor',
    'ask':       'ai_model_ask',
    'guide':     'ai_model_guide',
    'analysis':  'ai_model_analysis',
    'auto_tags': 'ai_model_auto_tags',
    'digest':    'ai_model_digest',
    'trips':     'ai_model_trips',
}
_AI_PROVIDER_LABEL = {'anthropic': 'Claude', 'gemini': 'Gemini',
                      'perplexity': 'Perplexity', 'litellm': 'LiteLLM'}


def _resolve_model_choice(choice: str) -> tuple[str, str] | None:
    """Gespeicherte Modellauswahl → (Provider, Modell) oder None, wenn das Modell
    keinem Anbieter (mehr) zuzuordnen ist."""
    model = A._MODEL_SUCCESSOR.get(choice, choice)
    if litellm_client.is_litellm_model(model):
        return 'litellm', model
    if model in A._GEMINI_MODELS:
        return 'gemini', model
    if model in A._PERPLEXITY_MODELS:
        return 'perplexity', model
    model = A._PERPLEXITY_PRESET_FOR_SONAR.get(model, model)
    if model in A._PERPLEXITY_MODELS:
        return 'perplexity', model
    if model in A._AI_MODELS:
        return 'anthropic', model
    return None


def _feature_model_override(feature: str | None, cfg: dict) -> tuple[str, str] | None:
    """(Provider, Modell) aus `ai_model_<feature>`, wenn gesetzt und nutzbar."""
    key = _AI_FEATURE_MODEL_KEYS.get(feature or '')
    choice = (cfg.get(key) or '').strip() if key else ''
    if not choice:
        return None
    resolved = _resolve_model_choice(choice)
    if resolved and _provider_configured(resolved[0], cfg):
        return resolved
    A.log.info("KI-Modell für %s (%s) nicht nutzbar — nehme den aktiven Anbieter",
               feature, choice)
    return None


def _ai_model_catalog(cfg: dict, *, force: bool = False) -> dict:
    """Alle Modelle der nutzbaren Anbieter für die Auswahllisten in den
    Einstellungen: [{id, label, provider, web_search, schema}] plus Fehlercode
    der LiteLLM-Abfrage (None = in Ordnung oder nicht eingerichtet)."""
    configured = _configured_ai_providers(cfg)
    models: list[dict] = []
    static = (('anthropic', A._AI_MODELS), ('gemini', A._GEMINI_MODELS),
              ('perplexity', A._PERPLEXITY_MODELS))
    for provider, names in static:
        if provider not in configured:
            continue
        for name in names:
            models.append({'id': name, 'label': f"{_AI_PROVIDER_LABEL[provider]} · {name}",
                           'provider': provider, 'web_search': True, 'schema': True})
    litellm_error = None
    if litellm_client.configured(cfg):
        found, litellm_error = litellm_client.list_models(cfg, force=force)
        for m in found:
            models.append({'id': m['id'], 'label': f"LiteLLM · {m['name']}",
                           'provider': 'litellm', 'web_search': m['web_search'],
                           'schema': m['schema']})
    return {'models': models, 'litellm_error': litellm_error}


# ── Hintergrund-Aufträge ───────────────────────────────────────────────────
# Eine gründliche Perplexity-Stufe recherchiert minutenlang. Bleibt die Antwort
# so lange in einer offenen HTTP-Verbindung hängen, gibt der Browser (bzw. der
# Ingress-Proxy davor) vorher auf: der Nutzer sieht „fehlgeschlagen", während der
# Server in Ruhe zu Ende rechnet und das Ergebnis im KI-Verlauf ablegt. Bezahlt,
# fertig — und trotzdem als Fehler dargestellt.
#
# Deshalb: Schickt der Aufrufer `_async: true` mit, läuft die Route in einem
# Thread und die Anfrage kommt sofort mit einer Auftragsnummer zurück. Das
# Ergebnis holt das Frontend über `/api/ai/job/<id>` ab. Die Routen selbst müssen
# dafür nichts wissen — der Dekorator `ai_async` erledigt es.
_AI_JOBS: dict = {}
_AI_JOBS_LOCK = threading.Lock()
_AI_JOB_TTL = 3600          # fertige Ergebnisse so lange zum Abholen bereithalten
_AI_JOB_MAX = 50            # Obergrenze, damit vergessene Aufträge nicht auflaufen


def _ai_jobs_prune(now: float) -> None:
    """Abgelaufene Aufträge wegräumen (nur unter gehaltenem Lock aufrufen).

    Zusätzlich zur Frist eine harte Obergrenze: ein Frontend, das ein Ergebnis nie
    abholt (Tab geschlossen), soll den Speicher nicht langsam volllaufen lassen."""
    for jid in [j for j, v in _AI_JOBS.items() if now - v['ts'] > _AI_JOB_TTL]:
        _AI_JOBS.pop(jid, None)
    if len(_AI_JOBS) > _AI_JOB_MAX:
        for jid in sorted(_AI_JOBS, key=lambda j: _AI_JOBS[j]['ts'])[:-_AI_JOB_MAX]:
            _AI_JOBS.pop(jid, None)


def ai_async(fn):
    """Route wahlweise im Hintergrund ausführen (`_async: true` im Request-JSON).

    Ohne das Feld verhält sich die Route unverändert — ältere Frontends und die
    Tests laufen also weiter wie bisher.

    Der Thread braucht einen eigenen Request-Kontext: die Routen lesen
    `request.get_json()` und prüfen die Anmeldung über Header/Cookie
    (`A._require_api`). Beides wird vor dem Start eingesammelt und im Thread mit
    `test_request_context` originalgetreu nachgebaut — sonst liefe die Route dort
    ohne Anfrage und ohne Anmeldung."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        data = request.get_json(silent=True) or {}
        if not data.get('_async'):
            return fn(*args, **kwargs)
        jid = uuid.uuid4().hex
        path, headers = request.path, dict(request.headers)
        root = request.script_root

        def run():
            t0 = time.monotonic()
            try:
                # SCRIPT_NAME muss mit: `_is_ingress()` prueft `request.script_root`,
                # und im Thread laeuft die Ingress-Middleware nicht mit, die ihn
                # sonst aus dem X-Ingress-Path-Header setzt. Ohne ihn antwortet die
                # Route mit 401, obwohl der urspruengliche Aufruf angemeldet war.
                # `environ_overrides` statt `environ_base`, weil der Builder
                # SCRIPT_NAME sonst aus dem Pfad neu berechnet und ueberschreibt.
                with A.app.test_request_context(
                        path, method='POST', json=data, headers=headers,
                        environ_overrides={'SCRIPT_NAME': root} if root else None):
                    # Cookies stecken bereits im Cookie-Header aus `headers` —
                    # `request.cookies` selbst ist unveraenderlich.
                    rv = fn(*args, **kwargs)
                    body, code = _ai_job_normalize(rv)
            except Exception as e:                      # noqa: BLE001 — Thread-Ende
                A.log.error("KI-Hintergrundauftrag fehlgeschlagen (%s): %s: %s",
                            path, type(e).__name__, e)
                body, code = json.dumps({'error': 'failed'}), 500
            dur = time.monotonic() - t0
            if code >= 400:
                # Fehlerantworten der Routen sind kurze JSON-Objekte ohne Geheimnisse
                # ({'error': 'no_api_key', …}) — der Grund gehört ins Log.
                A.log.warning("KI-Auftrag %s (%s) fertig mit HTTP %s nach %.1f s: %s",
                              jid[:8], path, code, dur, (body or '')[:300])
            else:
                A.log.info("KI-Auftrag %s (%s) fertig nach %.1f s", jid[:8], path, dur)
            with _AI_JOBS_LOCK:
                _AI_JOBS[jid] = {'ts': time.time(), 'done': True,
                                 'body': body, 'code': code}

        with _AI_JOBS_LOCK:
            _ai_jobs_prune(time.time())
            _AI_JOBS[jid] = {'ts': time.time(), 'done': False, 'body': None, 'code': None}
        A.log.info("KI-Auftrag %s gestartet: %s", jid[:8], path)
        A._spawn(run)
        return jsonify({'job': jid}), 202
    return wrapper


def _ai_job_normalize(rv):
    """Rückgabewert einer Route in (JSON-Text, Statuscode) übersetzen — Flask lässt
    `Response`, `(Response, code)` und `(dict, code)` gleichermaßen zu."""
    code = 200
    if isinstance(rv, tuple):
        rv, code = rv[0], (rv[1] if len(rv) > 1 else 200)
    if hasattr(rv, 'get_data'):
        return rv.get_data(as_text=True), code
    return json.dumps(rv), code


@bp.route('/api/ai/job/<job_id>', methods=['GET'])
def api_ai_job(job_id):
    """Ergebnis eines Hintergrundauftrags abholen.

    Solange er läuft: `{'job_status': 'running'}` mit 202 — der Aufrufer fragt
    später erneut. Ist er fertig, kommt exakt die Antwort, die die Route selbst
    erzeugt hätte (Text und Statuscode unverändert durchgereicht), und der Auftrag
    wird verworfen: er ist abgeholt, ein zweites Mal braucht ihn niemand."""
    if (err := A._require_api()):
        return err
    with _AI_JOBS_LOCK:
        job = _AI_JOBS.get(job_id)
        if job and job['done']:
            _AI_JOBS.pop(job_id, None)
    if not job:
        # Typisch nach einem Neustart: der Browser fragt nach einem Auftrag, den
        # es nicht mehr gibt. Die Anzeige räumt sich darauf hin ab.
        A.log.info("KI-Auftrag %s abgefragt, aber unbekannt (abgeholt, abgelaufen "
                   "oder vor einem Neustart gestartet)", str(job_id)[:8])
        return jsonify({'error': 'not_found'}), 404
    if not job['done']:
        return jsonify({'job_status': 'running'}), 202
    return A.app.response_class(job['body'], status=job['code'],
                                mimetype='application/json')


def _provider_for_model(model: str) -> str:
    """Umkehrung von `_ai_config_for`: welcher Provider bedient dieses Modell —
    für Folgefragen (`/api/ai/history/<id>/followup`), die mit demselben Modell
    weiterlaufen müssen, das die ursprüngliche Antwort gegeben hat (nicht
    zwangsläufig der gerade aktive Standard-Provider)."""
    model = A._MODEL_SUCCESSOR.get(model, model)
    if litellm_client.is_litellm_model(model):
        return 'litellm'
    if model in A._GEMINI_MODELS:
        return 'gemini'
    if model in A._PERPLEXITY_MODELS:
        return 'perplexity'
    return 'anthropic'


def _is_mcp_model(model: str) -> bool:
    """Über den MCP-Server gespeichert (mcp_server._model_name): nur ein Name für
    die Anzeige, kein aufrufbares Modell."""
    return model == 'MCP' or (model or '').endswith(' (MCP)')


def _followup_config(model: str) -> tuple:
    """(API-Key, Modell) für Folgefragen: das Modell des Eintrags, bei per MCP
    gespeicherten Einträgen das für Vergleiche eingestellte."""
    if _is_mcp_model(model):
        return _ai_config('compare')
    return _ai_config_for(_provider_for_model(model))[0], model


def _ai_active_provider(cfg: dict | None = None) -> str:
    """Welcher Provider ('anthropic'/'gemini'/'perplexity') gerade aktiv ist. Ist
    nur ein API-Key hinterlegt, gilt automatisch dieser (verhindert die Falle,
    dass z. B. `gemini_api_key` gesetzt, aber `ai_provider` noch auf 'anthropic'
    steht, und die KI-Features fälschlich inaktiv bleiben). Sind mehrere Keys
    gesetzt, entscheidet der zuletzt per Footer-Umschalter gewählte Provider
    (`meta` Key `ai_provider_active`), sonst der Add-on-Standard `ai_provider`
    — beide nur gültig, wenn sie auch tatsächlich konfiguriert sind, sonst
    Fallback auf den ersten konfigurierten Provider in `_AI_PROVIDERS`-Reihenfolge."""
    cfg = cfg or A.load_config()
    configured = _configured_ai_providers(cfg)
    if len(configured) > 1:
        active = A._meta_get('ai_provider_active')
        if active not in configured:
            active = cfg.get('ai_provider')
            if active not in configured:
                active = configured[0]
        return active
    if configured:
        return configured[0]
    return cfg.get('ai_provider') or 'anthropic'


def _ai_config_for(provider: str) -> tuple[str, str]:
    """(api_key, model) aus den Add-on-Optionen für einen bestimmten Provider —
    model fällt jeweils auf das Flaggschiff-Modell zurück, falls leer oder
    ungültig. `A._ai_request()` erkennt anhand des Modellnamens (siehe
    `A._AI_MODELS`/`A._GEMINI_MODELS`/`A._PERPLEXITY_MODELS`), welchen Provider
    es ansprechen muss. Auch für /api/ai/history/<id>/repeat nutzbar, wo der
    Nutzer die KI unabhängig vom gerade aktiven Provider wählt."""
    cfg = A.load_config()
    if provider == 'litellm':
        if not litellm_client.configured(cfg):
            return '', ''
        choice = (cfg.get('litellm_model') or '').strip()
        if choice and not litellm_client.is_litellm_model(choice):
            choice = litellm_client.PREFIX + choice
        if not choice:
            # Kein Standardmodell gewählt: das erste freigegebene nehmen, statt
            # die KI-Funktionen still auszuschalten.
            found, _err = litellm_client.list_models(cfg)
            choice = found[0]['id'] if found else ''
        if not choice:
            return '', ''
        return litellm_client.api_key(cfg), choice
    if provider == 'gemini':
        api_key = (cfg.get('gemini_api_key') or '').strip()
        model = cfg.get('gemini_model') or 'gemini-3.1-pro'
        model = A._MODEL_SUCCESSOR.get(model, model)
        if model not in A._GEMINI_MODELS:
            model = 'gemini-3.1-pro'
        return api_key, model
    if provider == 'perplexity':
        api_key = (cfg.get('perplexity_api_key') or '').strip()
        model = cfg.get('perplexity_model') or ''
        # Alte Sonar-Auswahl auf das entsprechende Preset heben, statt sie als
        # ungültig zu verwerfen — sonst landete jede bestehende Installation
        # kommentarlos auf dem Standard und verlöre die eingestellte Stufe.
        model = A._PERPLEXITY_PRESET_FOR_SONAR.get(model, model)
        if model not in A._PERPLEXITY_MODELS:
            model = 'pplx-low'
        return api_key, model
    api_key = (cfg.get('anthropic_api_key') or '').strip()
    model = cfg.get('anthropic_model') or 'claude-opus-5-6'
    model = A._MODEL_SUCCESSOR.get(model, model)
    if model not in A._AI_MODELS:
        model = 'claude-opus-5-6'
    return api_key, model


def _ai_config(feature: str | None = None):
    """(api_key, model) für eine Funktion: das dort eingestellte Modell (siehe
    `_AI_FEATURE_MODEL_KEYS`), sonst der gerade aktive Provider (siehe
    `_ai_active_provider`) mit seinem Standardmodell."""
    cfg = A.load_config()
    override = _feature_model_override(feature, cfg)
    if override:
        provider, model = override
        api_key, _default = _ai_config_for(provider)
        return api_key, model
    return _ai_config_for(_ai_active_provider(cfg))


def _ai_model_label(model: str) -> str:
    """Anzeigename „Anbieter (Modell)“ für Ladetexte, z. B. „LiteLLM (qwen-flash)“."""
    if _is_mcp_model(model):
        return model
    return (f"{_AI_PROVIDER_LABEL[_provider_for_model(model)]} "
            f"({litellm_client.strip_prefix(model)})")


def _ai_names(cfg: dict) -> dict:
    """Welches Modell antwortet: je Funktion (`_AI_FEATURE_MODEL_KEYS`) und je
    eingerichtetem Anbieter (dessen Standardmodell, für „Wiederholen“)."""
    models = {f: _ai_config(f)[1] for f in _AI_FEATURE_MODEL_KEYS}
    models.update({p: _ai_config_for(p)[1] for p in _configured_ai_providers(cfg)})
    return {k: _ai_model_label(m) for k, m in models.items() if m}


_AI_TAG_VOCAB = [
    "Familie", "Strand", "Party & Nachtleben", "Ruhe & Erholung", "Wellness & Spa",
    "Sport & Aktiv", "Luxus", "Budget", "Alleinreisende", "Kultur & Sightseeing",
    "Adults Only", "Golf",
]
_AI_TAG_SCHEMA = {
    "type": "object",
    "properties": {"tags": {"type": "array", "items": {"type": "string"}}},
    "required": ["tags"], "additionalProperties": False,
}


def _ai_auto_tags(h: dict, api_key: str, model: str) -> list | None:
    """2-4 passende Schlagworte aus einer festen Liste für ein Angebot vergeben
    (structured output, kein Websuche nötig). None bei jedem Fehler."""
    prompt = (
        "Vergib 2 bis 4 passende Schlagworte für folgendes Hotel/Reise-Angebot, "
        "ausschließlich aus dieser Liste (exakten Wortlaut übernehmen):\n"
        + ", ".join(_AI_TAG_VOCAB) + "\n\n"
        + "\n".join(_hotel_fact_lines(h)) + "\n\n"
        "Wähle nur Schlagworte, die durch die Fakten wirklich gestützt sind (z. B. "
        "'Familie' nur bei Hinweisen auf Kinderclub/Familienhotel, 'Party & "
        "Nachtleben' nur bei entsprechender Lage/Ausstattung). Lieber weniger, aber "
        "treffende Tags als geraten."
    )
    text, usage, code = A._ai_request(api_key, model, prompt, max_tokens=300,
                                    log_ctx="Auto-Tags", use_web_search=False,
                                    output_schema=_AI_TAG_SCHEMA)
    if code or not text:
        return None
    try:
        tags = [t for t in json.loads(text).get('tags', []) if t in _AI_TAG_VOCAB][:4]
    except (ValueError, AttributeError):
        return None
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    _record_ai_usage(model, usage)
    return tags


@bp.route('/api/ai/auto-tags', methods=['POST'])
def api_ai_auto_tags():
    """Vergibt automatisch Tags für 1..N ausgewählte Angebote (Sammelaktion) —
    ergänzt bestehende Tags, überschreibt sie nicht."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('auto_tags')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    ids = data.get('ids')
    if not isinstance(ids, list) or not ids:
        return jsonify({'error': 'invalid'}), 400
    want = {int(i) for i in ids if str(i).isdigit()}
    offers_by_id = {o['id']: o for o in A._collect_offers() if o['id'] in want}
    results = {}
    for oid, o in offers_by_id.items():
        h = {'name': o.get('label') or o.get('hotel'), 'location': o.get('location'),
             'country': o.get('country'), 'stars': o.get('stars'),
             'recommendation': o.get('recommendation'), 'reviews': o.get('rating_count'),
             'price': o.get('price'), 'details': o.get('details')}
        tags = _ai_auto_tags(h, api_key, model)
        if tags is None:
            continue
        merged = list(dict.fromkeys((o.get('tags') or []) + tags))
        with A.db() as con:
            con.execute('UPDATE offers SET tags=? WHERE id=?',
                        (json.dumps(merged, ensure_ascii=False), oid))
        results[oid] = merged
    return jsonify({'results': results})


_BOOKING_SCORE_SCHEMA = {
    "type": "object",
    "properties": {
        "score": {"type": "integer"},
        "empfehlung": {"type": "string", "enum": ["jetzt_buchen", "beobachten", "warten"]},
        "vertrauen": {"type": "integer"},
        "erwartung_7_tage": {"type": "string", "enum": ["steigend", "fallend", "gleich"]},
        "erwartung_30_tage": {"type": "string", "enum": ["steigend", "fallend", "gleich"]},
        "begruendung": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "text": {"type": "string"},
                    "typ": {"type": "string", "enum": ["daten", "annahme"]},
                },
                "required": ["text", "typ"], "additionalProperties": False,
            },
        },
    },
    "required": ["score", "empfehlung", "vertrauen", "erwartung_7_tage",
                 "erwartung_30_tage", "begruendung"],
    "additionalProperties": False,
}

_BOOKING_SCORE_INSTRUCTIONS = (
    "Score 0-100: 0 = auf keinen Fall jetzt buchen, 100 = sehr guter Buchungszeitpunkt.\n"
    f"Erwartung für 7/30 Tage: 'gleich' heißt höchstens {_HIT_FLAT_PCT:g} % Abweichung vom "
    "heutigen Preis, darüber 'steigend' bzw. 'fallend'.\n"
    "Berücksichtige u. a. Preisentwicklung, Änderungsgeschwindigkeit, Abstand zu "
    "Tiefst-/Höchstpreis, Saison, Tage bis Abflug, Wochentag, deutsche Schulferien "
    "(grob, aus deinem Wissen), sowie ggf. per Websuche gefundene aktuelle Nachrichten "
    "oder besondere Ereignisse zum Reiseziel/Veranstalter.\n"
    "Wichtig zur Gewichtung: die Saisonalität aus dem Preiskalender (falls angegeben) "
    "zeigt nur, welcher Reisemonat für DIESES Hotel relativ zu anderen Monaten "
    "günstiger/teurer ist — das ist KEINE Vorhersage, wie sich der Preis für genau "
    "diesen Termin bis zum Abflug noch entwickelt, und rechtfertigt für sich allein "
    "kein 'jetzt buchen'. Je länger die Vorlaufzeit (Tage bis Abreise), desto weniger "
    "Gewicht sollte diese saisonale Einordnung bekommen und desto mehr zählen "
    "Preistrend/Markttrend als Signal für JETZT. Bei langer Vorlaufzeit gilt zusätzlich "
    "die allgemeine Erfahrung, dass Frühbucher bei Pauschalreisen meist im Vorteil sind "
    "(Preise tendieren dazu, näher am Abflug bei sinkender Verfügbarkeit zu steigen) — "
    "das spricht eher FÜR ein frühes Buchen, auch wenn der aktuelle Reisemonat laut "
    "Kalender nur durchschnittlich und nicht der günstigste ist. Nutze die volle "
    "Monatsliste (falls angegeben) für den direkten Vergleich zweier beliebiger "
    "Reisemonate — verlasse dich NICHT nur auf günstigsten/teuersten Monat, wenn der "
    "Zielmonat oder Vergleichsmonat keiner der beiden Extreme ist. Monate mit wenigen "
    "Terminen (z. B. nur 1-2, etwa bei wöchentlichem statt täglichem Flugrhythmus) "
    "sind ein schwächeres Signal als gut belegte Monate — werte sie trotzdem als "
    "typ='daten', aber vorsichtiger.\n"
    "Der Vorjahresvergleich (falls angegeben) ist ein stärkeres Signal als die reine "
    "Saisonalität: er zeigt echte Kalenderpreise für denselben Reisemonat ein Jahr "
    "früher, der bei langer Vorlaufzeit oft schon näher am eigenen Abflug liegt. Der "
    "Vergleich ist bewusst MONATSBEZOGEN (Ø-Preis über den ganzen Monat) — erwarte "
    "KEINE taggenaue Übereinstimmung mit dem exakten Reisedatum und bewerte das Fehlen "
    "einer taggenauen Entsprechung NICHT als fehlendes/unsicheres Signal oder Grund, "
    "'vertrauen' zu senken; die Monatsebene ist die vorgesehene und für sich genommen "
    "ausreichende Vergleichsbasis und zählt als typ='daten'. Interpretiere ihn aber "
    "vorsichtig, nicht als reines Nachfragesignal: Pauschalreisen "
    "werden ohnehin Jahr für Jahr etwas teurer (allgemeine Preissteigerung, grob "
    "einstelliger Prozentbereich p. a. aus deinem Wissen) — ziehe diesen Sockel gedanklich "
    "ab, bevor du den Rest als Nachfrage-/Knappheitssignal wertest. Zusätzlich liegt der "
    "Vorjahresmonat näher am Abflug als der Zielmonat, was laut obiger Frühbucher-Logik "
    "für sich allein schon einen Aufschlag erklären kann — die beiden Effekte lassen sich "
    "aus den Zahlen allein nicht sauber trennen, werte den Vergleich daher als groben "
    "Hinweis, nicht als exakten Prozentwert. Ist die Abweichung deutlich größer als plausible "
    "Inflation + Vorlaufzeit-Effekt erklären würden, prüfe per Websuche, ob politische, "
    "wirtschaftliche oder sonstige aktuelle Ereignisse (z. B. Währung, Treibstoffkosten, "
    "Sicherheitslage, Kapazitätsänderungen von Airline/Veranstalter) am Reiseziel eine "
    "Erklärung liefern, und nenne sie in der Begründung (typ='annahme', falls per Websuche "
    "gefunden). Nach dieser Einordnung: bleibt ein klarer Aufschlag, spricht das für frühes "
    "Buchen; liegt der Zielmonat auf/unter dem Vorjahreswert, eher für Beobachten/Warten. "
    "Gewichte das Gesamtsignal ähnlich stark wie den eigenen Preistrend.\n"
    "Die Preisbewegungen im Preiskalender (falls angegeben) sind echte beobachtete "
    "Änderungen je Abreisetag dieses Hotels/Zimmers: Steigen viele Termine auf breiter "
    "Front, ist Warten riskant (spricht für JETZT buchen); fallen viele, kann Warten "
    "sich lohnen. Gewichte dieses Signal ähnlich stark wie den eigenen Preistrend.\n"
    "Kennzeichne JEDEN Punkt in der Begründung mit typ='daten' (aus den oben gelieferten "
    "Zahlen ableitbar — dazu zählt auch die Saisonalität aus dem Preiskalender, falls "
    "angegeben: das sind echte abgefragte Preise, keine Schätzung) oder typ='annahme' "
    "(dein allgemeines Wissen, Saison-Erfahrung oder Websuche-Ergebnis, ohne harte "
    "Zahlen aus diesem Angebot). Senke 'vertrauen', wenn viele Punkte 'annahme' statt "
    "'daten' sind. Erfinde keine konkreten Preise oder Ereignisse, die du nicht "
    "wirklich gefunden hast."
)


def _calendar_seasonal_summary(cal: dict) -> dict | None:
    """Grobe Saisonalität aus einem bereits abgerufenen Preiskalender dieses Hotels/
    Zimmers (`calendar_cache`, siehe `A._run_calendar`) — echte Daten (tatsächlich
    abgefragte Preise je Abreisetag über ~18 Monate), keine Schätzung. None, wenn
    noch kein Kalender abgerufen wurde oder zu wenige Tage für eine Monatsaufteilung
    vorliegen. Löst selbst KEINEN neuen (teuren) Kalender-Abruf aus."""
    days = cal.get('days') or []
    if len(days) < 30:
        return None
    by_month: dict[str, list] = defaultdict(list)
    for d in days:
        by_month[d['date'][:7]].append(d['price'])
    # Für Angebote mit wöchentlichem statt täglichem Abflugrhythmus (z. B. nur
    # Sonntagsflüge) hat ein Monat oft nur 2-4 Termine insgesamt — die Schwelle
    # >= 3 gilt daher nur für Günstigster/Teuerster-Monat (Ausreißer-Schutz bei
    # der Extremwert-Auswahl), NICHT für die volle Monatsliste unten, sonst
    # fehlen ganze Monate (inkl. evtl. des Zielmonats) komplett aus dem Prompt.
    monthly = {m: round(sum(p) / len(p)) for m, p in by_month.items() if len(p) >= 3}
    if len(monthly) < 3:
        return None
    cheapest_month = min(monthly, key=monthly.get)
    priciest_month = max(monthly, key=monthly.get)
    result = {
        'cheapest_month': cheapest_month, 'cheapest_month_avg': monthly[cheapest_month],
        'priciest_month': priciest_month, 'priciest_month_avg': monthly[priciest_month],
        'tracked_price': cal.get('tracked_price'), 'tracked_date': cal.get('tracked_date'),
        'overall_cheapest_price': cal.get('cheapest_price'),
        'overall_cheapest_date': cal.get('cheapest_date'),
        # Volle Monatsliste (alle Monate mit mind. 1 Termin, nicht nur die zwei
        # Extreme) — sonst sieht die KI z. B. nicht, dass zwei mittlere Monate
        # 200 € auseinanderliegen, wenn keiner von beiden zufällig der
        # günstigste/teuerste im ganzen Kalender ist. Tage-Anzahl mitgeben,
        # damit die KI dünn belegte Monate (wenig Termine) vorsichtiger
        # gewichtet als gut belegte.
        'monthly': sorted((m, round(sum(p) / len(p)), len(p)) for m, p in by_month.items()),
    }
    # Vorjahresvergleich: der Kalender deckt heute bis weit über den Zieltermin hinaus
    # ab (siehe fetch_calendar) — bei >12 Monaten Vorlauf liegt der Zielmonat des
    # Vorjahres (z. B. Sept. 2026 für einen Zieltermin Sept. 2027) oft schon mit im
    # Fenster und ist DEUTLICH näher am eigenen Abflug als der Zieltermin selbst.
    # Das ist ein echtes Signal, wie sich diese Saison preislich entwickelt, statt nur
    # OB der Zielmonat an sich (über alle Jahre gemittelt) günstig/teuer ist.
    tracked_ym = (cal.get('tracked_date') or '')[:7]
    if tracked_ym and tracked_ym in monthly:
        result['target_month'] = tracked_ym
        result['target_month_avg'] = monthly[tracked_ym]
        try:
            prior_ym = f"{int(tracked_ym[:4]) - 1:04d}-{tracked_ym[5:7]}"
        except ValueError:
            prior_ym = None
        if prior_ym and prior_ym in monthly:
            result['prior_year_month'] = prior_ym
            result['prior_year_month_avg'] = monthly[prior_ym]
    return result


def _offer_booking_facts(con, offer_id: int) -> dict | None:
    """Fakten für den KI-Buchungsscore eines einzelnen Angebots: aktueller Preis,
    Preisspanne, eigener Trend (`A._trend_for`), Markttrend/-index seiner Destination
    (`A._market_trend`/`A._market_index`) sowie — falls bereits abgerufen — die
    Saisonalität aus dem gespeicherten Preiskalender dieses Hotels/Zimmers
    (`_calendar_seasonal_summary`). None, wenn das Angebot noch nie erfolgreich
    geprüft wurde (kein Preis vorhanden)."""
    o = con.execute('SELECT * FROM offers WHERE id=?', (offer_id,)).fetchone()
    if not o:
        return None
    last = con.execute(
        'SELECT * FROM price_history WHERE offer_id=? AND ok=1 AND price IS NOT NULL '
        'ORDER BY ts DESC LIMIT 1', (offer_id,)).fetchone()
    if not last:
        return None
    stats = con.execute(
        'SELECT MIN(price) mn, MAX(price) mx, COUNT(*) c FROM price_history '
        'WHERE offer_id=? AND ok=1 AND price IS NOT NULL', (offer_id,)).fetchone()
    region = o['region'] or ''
    seasonal = None
    cal_row = con.execute('SELECT data FROM calendar_cache WHERE offer_id=?', (offer_id,)).fetchone()
    if cal_row:
        try:
            seasonal = _calendar_seasonal_summary(json.loads(cal_row['data']))
        except (ValueError, TypeError):
            seasonal = None
    # Abreisedatum + Tage bis Abreise selbst berechnen (nicht der KI überlassen) —
    # live beobachtet: ohne explizites "heutiges Datum" im Prompt verschätzte sich
    # die KI bei der Vorlaufzeit um Jahre (hielt "2027" fälschlich für ~3 Jahre
    # entfernt statt gut 1 Jahr).
    nights = A.duration_from_url(o['url'])
    departure_date, departure_days = '', None
    if o['return_date']:
        try:
            ret = date.fromisoformat(o['return_date'][:10])
            dep = ret - timedelta(days=nights) if nights else ret
            departure_date = dep.isoformat()
            departure_days = (dep - date.today()).days
        except ValueError:
            pass
    moves = A._calendar_moves(con, offer_id)
    return {
        'hotel': o['label'] or o['hotel'] or f"Angebot #{offer_id}",
        'details': o['details'] or '', 'region': region, 'country': o['country'] or '',
        'stars': o['stars'], 'rating': o['rating'], 'rating_count': o['rating_count'],
        'recommendation': o['recommendation'], 'return_date': o['return_date'] or '',
        'departure_date': departure_date, 'departure_days': departure_days,
        'target_price': o['target_price'], 'booked_price': o['booked_price'],
        'booked_other_room': (o['booked_room'] or '') if A.booked_room_differs(o) else '',
        'price': last['price'], 'min_price': stats['mn'], 'max_price': stats['mx'],
        'samples': stats['c'],
        'own_trend': A._trend_for(con, offer_id),
        'region_trend': A._market_trend(con, region=region) if region else None,
        'region_index': A._market_index(con, region=region) if region else None,
        'seasonal': seasonal,
        # Booking-Kurve des Preisbarometers: wie sich Preise über die Vorlaufzeit
        # bewegen, plus die daraus hochgerechnete Restbewegung bis zur Abreise. Als
        # fertige Zahl im Prompt, damit die KI nicht selbst eine Saisonkurve schätzt —
        # dieselbe Linie wie bei allen anderen Fakten hier.
        'booking_window': _booking_window_facts(con, o),
        # Größte Kalender-Bewegungen (calendar_history) wie bei der KI-Kalenderanalyse:
        # breite Anstiege über viele Reisetermine = Warten riskant, breite Rückgänge =
        # Warten kann sich lohnen — direktes Signal für "jetzt buchen oder warten?".
        'calendar_moves': A._calendar_top_moves(moves, limit=8),
        'calendar_breadth': _calendar_breadth(moves),
    }


def _calendar_breadth(moves: dict) -> dict | None:
    """Wie viele künftige Reisetage zuletzt teurer bzw. günstiger wurden (letzte 14 Tage).
    Die größten Einzelbewegungen allein sagen nicht, ob der ganze Kalender steigt."""
    today, since = date.today().isoformat(), time.time() - 14 * 86400
    recent = [mv['delta'] for d, mv in moves.items() if d >= today and mv['ts'] >= since]
    if not recent:
        return None
    return {'up': sum(1 for x in recent if x > 0), 'down': sum(1 for x in recent if x < 0)}


def _few_offers(t: dict) -> str:
    """Warnhinweis für den Prompt, wenn ein „Markttrend“ nur aus ein, zwei Angeboten stammt."""
    n = t.get('offers') or 0
    return f"; nur {n} Angebot{'' if n == 1 else 'e'}, also kein Marktsignal" if 0 < n < 3 else ''


def _booking_window_facts(con, o) -> dict | None:
    """Booking-Kurve und Ampel der Messreihe, zu der dieses Angebot gehört.

    Zieht bewusst nur schon Berechnetes aus `market_basket` — kein zusätzlicher
    Netzabruf, keine zweite Rechnung. None, wenn das Preisbarometer für dieses
    Reiseziel noch keine belastbare Kurve hat."""
    import market_basket as MB
    if not MB._booking_enabled():
        return None
    try:
        key = MB.basket_key_for_offer(con, o['url'], o['region'], o['return_date'])
        if not key:
            return None
        sig = MB.booking_signal(con, key)
    except Exception as e:
        A.log.debug("Booking-Kurve für Angebot %s nicht ermittelbar: %s", o['id'], e)
        return None
    if not sig or not sig.get('ampel'):
        return None
    curve = [{'window': b['label'], 'pct': b['pct']}
             for b in MB.booking_curve(con) if b['rate'] is not None]
    comps = sig.get('components') or {}
    # Beobachteter Tiefpunkt aus abgeschlossenen Messreihen — die Gegenprobe zur
    # gepoolten Kurve, und die einzige Zahl hier, die aus echten Ausgängen stammt.
    try:
        tr = MB.trough_stats(con)
    except Exception:
        tr = {}
    return {'basket': key, 'ampel': sig['ampel'], 'score': sig['score'],
            'days_to_dep': sig['days_to_dep'], 'curve': curve,
            'expected_pct': (comps.get('expected') or {}).get('pct'),
            'rank': (comps.get('position') or {}).get('rank'),
            'rank_days': (comps.get('position') or {}).get('n'),
            'trough': tr if tr.get('ready') else None}


def _calendar_outlook_facts(con, offer_id: int) -> dict | None:
    """Fakten für die KI-Kalenderanalyse: Monatsdurchschnitte (schwellenfrei, auch bei
    wenig Daten — anders als `_calendar_seasonal_summary`, das für den Buchungsscore
    harte Mindestschwellen braucht) + größte Bewegungen aus calendar_history. None
    ohne abgerufenen Kalender."""
    o = con.execute('SELECT label, hotel FROM offers WHERE id=?', (offer_id,)).fetchone()
    if not o:
        return None
    cal_row = con.execute('SELECT data FROM calendar_cache WHERE offer_id=?', (offer_id,)).fetchone()
    if not cal_row:
        return None
    try:
        cal = json.loads(cal_row['data'])
    except (ValueError, TypeError):
        return None
    days = cal.get('days') or []
    if not days:
        return None
    by_month: dict[str, list] = defaultdict(list)
    for d in days:
        by_month[d['date'][:7]].append(d['price'])
    monthly = sorted((m, round(sum(p) / len(p)), len(p)) for m, p in by_month.items())
    moves = A._calendar_top_moves(A._calendar_moves(con, offer_id), limit=8)
    return {
        'hotel': o['label'] or o['hotel'] or f"Angebot #{offer_id}",
        'duration': cal.get('duration'),
        'tracked_date': cal.get('tracked_date'), 'tracked_price': cal.get('tracked_price'),
        'cheapest_date': cal.get('cheapest_date'), 'cheapest_price': cal.get('cheapest_price'),
        'monthly': monthly, 'moves': moves,
    }


_CALENDAR_OUTLOOK_INSTRUCTIONS = (
    "Fasse die Preisentwicklung im Kalender kurz zusammen und gib eine Empfehlung, "
    "wann eine Buchung günstig bzw. teuer ist. Gliedere die Antwort so:\n"
    "- Kurzer Absatz (2-3 Sätze) zum allgemeinen Preisniveau, und falls Daten vorhanden "
    "zu auffälligen Preisänderungen.\n"
    "- Abschnitt \"Günstige Monate\" als Liste (Monat + ca. Preis).\n"
    "- Abschnitt \"Teure Monate\" als Liste (Monat + ca. Preis).\n"
    "- Abschnitt \"Empfehlung\": 1-2 Sätze konkrete Handlungsempfehlung.\n\n"
    "Nutze ausschließlich die unten gelieferten Daten — keine Websuche, keine erfundenen "
    "Zahlen. Schreibe auf Deutsch, sprich den Nutzer mit „Du“ an, fasse dich kurz "
    "(insgesamt max. ~180 Wörter). Gib direkt die fertige Antwort aus, kein Vorspann."
)


def _calendar_outlook_prompt(facts: dict) -> str:
    lines = [f"Heutiges Datum: {date.today().isoformat()}", f"Hotel: {facts['hotel']}"]
    if facts.get('duration'):
        lines.append(f"Reisedauer: {facts['duration']} Nächte")
    if facts.get('tracked_date'):
        lines.append(f"Preis im aktuell gewählten Reisezeitraum: {facts['tracked_price']} € "
                      f"(am {facts['tracked_date']})")
    if facts.get('cheapest_date'):
        lines.append(f"Günstigster Einzeltermin im gesamten Kalender: "
                      f"{facts['cheapest_price']} € (am {facts['cheapest_date']})")
    lines.append("Monatsdurchschnittspreise im Kalender (Ø-Preis, Anzahl Tage mit Daten):")
    for m, avg, n in facts['monthly']:
        lines.append(f"- {A._month_name_de(m)}: Ø {avg} € ({n} Tage)")
    if facts['moves']:
        lines.append("Größte Preisänderungen seit dem jeweils letzten bekannten Wert "
                      "für dieses Reisedatum:")
        for mv in facts['moves']:
            arrow = "gestiegen" if mv['delta'] > 0 else "gefallen"
            lines.append(f"- {mv['date']}: {mv['prev_price']} € -> {mv['price']} € "
                         f"({arrow} um {abs(mv['delta'])} €)")
    else:
        lines.append("Bisher wurden noch keine Preisänderungen im Kalender aufgezeichnet.")
    return ("Du bist ein Reisepreis-Analyst. Analysiere den Preiskalender dieser "
            "Pauschalreise.\n\n" + "\n".join(lines) + "\n\n" + _CALENDAR_OUTLOOK_INSTRUCTIONS)


def _booking_score_prompt(facts: dict) -> str:
    """Baut den Buchungsscore-Prompt für ein einzelnes Angebot aus dessen eigenen
    (bereits vorgerechneten) Fakten — keine rohen Preislisten, damit die KI nicht
    selbst (fehleranfällig) einen Trend aus Rohdaten ableiten muss."""
    lines = [f"Heutiges Datum: {date.today().isoformat()}", f"Hotel: {facts['hotel']}"]
    if facts['details']:
        lines.append(f"Details: {facts['details']}")
    if facts['region'] or facts['country']:
        lines.append(f"Reiseziel: {facts['region']}"
                      + (f", {facts['country']}" if facts['country'] else ''))
    if facts['stars']:
        lines.append(f"Sterne: {facts['stars']}")
    if facts['rating'] is not None:
        lines.append(f"Bewertung: {facts['rating']}"
                      + (f" ({facts['rating_count']} Bewertungen)" if facts['rating_count'] else ''))
    if facts['recommendation'] is not None:
        lines.append(f"Weiterempfehlung: {facts['recommendation']}%")
    lines.append(f"Aktueller Preis: {facts['price']:.0f} €")
    if facts['min_price'] is not None and facts['max_price'] is not None:
        lines.append(f"Bisher beobachteter Preisbereich: {facts['min_price']:.0f} – "
                      f"{facts['max_price']:.0f} € ({facts['samples']} Messpunkte)")
    if facts['return_date']:
        lines.append(f"Rückreisedatum: {facts['return_date']}")
    if facts.get('departure_date'):
        dd = facts.get('departure_days')
        extra = (f" — das sind {dd} Tage bzw. rund {dd / 30.44:.1f} Monate bis Abreise, "
                 f"ausgehend vom heutigen Datum oben" if dd is not None else '')
        lines.append(f"Geschätztes Abreisedatum: {facts['departure_date']}{extra}")
    if facts['target_price']:
        lines.append(f"Wunschpreis des Nutzers: {facts['target_price']:.0f} €")
    if facts['booked_price']:
        other = facts.get('booked_other_room')
        lines.append(f"Bereits gebuchter Vergleichspreis: {facts['booked_price']:.0f} €"
                     + (f" (gilt für das Zimmer {other}; verfolgt wird gerade ein anderes "
                        f"Zimmer, die Preise sind nicht direkt vergleichbar)" if other else ''))
    t = facts['own_trend']
    if t:
        lines.append(f"Eigener Preistrend (letzte Messpunkte dieses Angebots): "
                      f"{t['dir']} ({t['pct']:+.1f} %)")
    rt = facts['region_trend']
    if rt:
        lines.append(f"Markttrend der Destination (14 Tage, alle getrackten Angebote): "
                      f"{rt['dir']} ({rt['pct']:+.1f} %, {rt['n']} Datenpunkte{_few_offers(rt)})")
    ri = facts['region_index']
    if ri:
        lines.append(f"Markt-Index der Destination seit Aufzeichnungsbeginn: "
                      f"{ri['index']} ({ri['pct']:+.1f} %, {ri['n']} Datenpunkte{_few_offers(ri)})")
    s = facts['seasonal']
    if s:
        lines.append(
            f"Saisonalität aus dem gespeicherten Preiskalender dieses Hotels/Zimmers "
            f"(echte abgefragte Preise je Abreisetag, ~18 Monate): günstigster Monat "
            f"{s['cheapest_month']} (Ø {s['cheapest_month_avg']} €), teuerster Monat "
            f"{s['priciest_month']} (Ø {s['priciest_month_avg']} €)"
            + (f"; günstigster Einzeltermin im Kalender {s['overall_cheapest_date']} "
               f"({s['overall_cheapest_price']} €)" if s.get('overall_cheapest_date') else '')
            + (f"; Preis im aktuell gewählten Reisezeitraum laut Kalender "
               f"{s['tracked_price']} € (am {s['tracked_date']})" if s.get('tracked_price') else ''))
        if s.get('monthly'):
            lines.append("Monatsdurchschnittspreise im Kalender (Ø-Preis, Anzahl Termine — "
                          "alle Monate, für direkten Vergleich beliebiger Reisemonate "
                          "untereinander, nicht nur der beiden Extreme oben):")
            for m, avg, n in s['monthly']:
                lines.append(f"- {A._month_name_de(m)}: Ø {avg} € ({n} Termine)")
        if s.get('prior_year_month_avg'):
            yoy_pct = ((s['target_month_avg'] - s['prior_year_month_avg'])
                       / s['prior_year_month_avg'] * 100)
            lines.append(
                f"Vorjahresvergleich (echte Kalenderdaten, gleicher Reisemonat ein Jahr "
                f"früher — der liegt bei so langer Vorlaufzeit oft schon näher am eigenen "
                f"Abflug und zeigt, wie sich diese Saison preislich entwickelt): "
                f"{A._month_name_de(s['prior_year_month'])} lag im Schnitt bei "
                f"{s['prior_year_month_avg']} €, {A._month_name_de(s['target_month'])} "
                f"(Zielmonat) aktuell im Schnitt bei {s['target_month_avg']} € "
                f"({yoy_pct:+.1f} %).")
    cb = facts.get('calendar_breadth')
    if cb:
        lines.append(f"Preiskalender dieses Hotels/Zimmers, Breite der Bewegung in den letzten "
                      f"14 Tagen: {cb['up']} künftige Reisetage teurer, {cb['down']} günstiger.")
    mv = facts.get('calendar_moves') or []
    if mv:
        ups = sum(1 for m in mv if m['delta'] > 0)
        lines.append(f"Größte Preisbewegungen im Preiskalender dieses Hotels/Zimmers "
                      f"(je Abreisetag, seit dem jeweils letzten bekannten Wert; "
                      f"{ups} von {len(mv)} gestiegen):")
        for m in mv:
            arrow = "gestiegen" if m['delta'] > 0 else "gefallen"
            lines.append(f"- Abreise {m['date']}: {m['prev_price']} € -> {m['price']} € "
                         f"({arrow} um {abs(m['delta'])} €)")
    bw = facts.get('booking_window')
    if bw:
        ampel_de = {'green': 'günstiger Zeitpunkt', 'yellow': 'neutral',
                    'red': 'eher warten'}
        lines.append(
            f"Booking-Kurve des Preisbarometers für die Messreihe „{bw['basket']}“ "
            f"(aus täglich neu ausgeführten Suchen, gemessen über die Vorlaufzeit): "
            f"Ampel {ampel_de.get(bw['ampel'], bw['ampel'])} (Score {bw['score']:+.2f} "
            f"auf einer Skala von -1 bis +1), noch {bw['days_to_dep']} Tage bis Abreise.")
        if bw.get('expected_pct') is not None:
            lines.append(
                f"Aus dieser Kurve hochgerechnete Preisbewegung von heute bis zur "
                f"Abreise: {bw['expected_pct']:+.1f} % (positiv = Preise steigen "
                f"voraussichtlich noch, also eher jetzt buchen).")
        if bw.get('rank') is not None:
            lines.append(
                f"Der heutige Marktpreis liegt im Perzentil {bw['rank']:.0f} des bisher "
                f"beobachteten Verlaufs dieser Messreihe ({bw['rank_days']} Tage; "
                f"0 = so günstig wie noch nie, 100 = Höchststand, 50 = auch bei "
                f"unverändertem Preis).")
        if bw.get('curve'):
            lines.append("Typische Marktbewegung je Vorlauf-Fenster (Prozent über das "
                          "gesamte Fenster, gepoolt über alle Messreihen):")
            for b in bw['curve']:
                lines.append(f"- {b['window']} vor Abreise: {b['pct']:+.1f} %")
        tr = bw.get('trough')
        if tr:
            lines.append(
                f"Beobachtete Tiefpunkte aus {tr['n']} abgeschlossenen Messreihen "
                f"(rueckblickend ausgewertet, nicht prognostiziert): am guenstigsten war "
                f"es im Median {tr['median_dte']} Tage vor Abreise, die mittlere Haelfte "
                f"der Faelle lag zwischen {tr['p25_dte']} und {tr['p75_dte']} Tagen vor "
                f"Abreise."
                + (f" Wer den Tiefpunkt verpasst hat, zahlte bis zum Ende der Beobachtung "
                   f"im Median {tr['median_gain']:+.1f} % mehr."
                   if tr.get('median_gain') is not None else ""))
    return ("Du bist ein Reisepreis-Analyst. Bewerte den aktuellen Preis dieser "
            "Pauschalreise und berechne einen Buchungsscore.\n\n" + "\n".join(lines)
            + "\n\n" + _BOOKING_SCORE_INSTRUCTIONS)


def _region_outlook_prompt(region: str, trend: dict | None, index: dict | None) -> str:
    """Buchungsscore-Prompt für eine ganze Destination (kein bestimmtes Hotel) — nur
    aus dem regionalen Markttrend/-index, ohne Angebots-Details."""
    lines = [f"Heutiges Datum: {date.today().isoformat()}", f"Reiseziel: {region}"]
    if trend:
        lines.append(f"Markttrend (14 Tage, alle aktuell getrackten Angebote dieser "
                      f"Destination): {trend['dir']} ({trend['pct']:+.1f} %, "
                      f"{trend['n']} Datenpunkte{_few_offers(trend)})")
    if index:
        lines.append(f"Markt-Index seit Aufzeichnungsbeginn: {index['index']} "
                      f"({index['pct']:+.1f} %, {index['n']} Datenpunkte{_few_offers(index)})")
    return ("Du bist ein Reisepreis-Analyst. Schätze allgemein ein, ob jetzt ein guter "
            "Zeitpunkt ist, eine Pauschalreise in dieses Reiseziel zu buchen — "
            "unabhängig von einem bestimmten Hotel.\n\n" + "\n".join(lines)
            + "\n\n" + _BOOKING_SCORE_INSTRUCTIONS)


def _hotel_summary_prompt(hotel: dict, instructions: str) -> str:
    """Baut den KI-Fazit-Prompt: feste Hotel-Fakten + (ggf. vom Nutzer angepasste)
    Instruktionen."""
    facts = ("Erstelle eine ausführliche, ehrliche Einschätzung zu folgendem Hotel:\n\n"
             + "\n".join(_hotel_fact_lines(hotel)))
    return facts + "\n\n" + instructions


@bp.route('/api/ai/hotel-summary', methods=['POST'])
@ai_async
def api_ai_hotel_summary():
    """Ausführliche KI-Einschätzung zu einem Hotel aus den Suchergebnissen (Lage,
    Zimmer, Gastronomie, Pool, Ausstattung, Fazit) — Claude durchsucht dafür live
    das Web nach Bewertungen. Gecacht je Hotel (giataId), um wiederholte teure
    Abrufe beim erneuten Öffnen zu vermeiden."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('summary')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'invalid'}), 400
    instructions = A._prompt_instructions('summary', _DEFAULT_SUMMARY_INSTRUCTIONS)
    instr_hash = hashlib.sha1(instructions.encode('utf-8')).hexdigest()[:10]
    giata = data.get('giata')
    cache_key = f'{instr_hash}:' + (str(giata) if giata else name.lower())
    with A._ai_cache_lock:
        cached = A._ai_summary_cache.get(cache_key)
    if cached and time.time() - cached['ts'] < A._AI_SUMMARY_TTL:
        A.log.info("KI-Fazit %s aus dem Zwischenspeicher (kein KI-Aufruf)", name)
        return jsonify({'summary': cached['summary'], 'usage': cached.get('usage'),
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True})

    prompt = _hotel_summary_prompt(data, instructions)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=4096, log_ctx=f"KI-Fazit {name}")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('single', name, model, text, usage, prompt)
    with A._ai_cache_lock:
        A._ai_summary_cache[cache_key] = {'summary': text, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


def _ai_score_request(prompt: str, model: str, api_key: str, log_ctx: str):
    """Ruft die KI mit dem Buchungsscore-Schema + Websuche auf und parst das Ergebnis.
    Rückgabe: (result_dict, usage, None) oder (None, None, (jsonify(...), status))."""
    # 2048 statt 1024: mit Websuche zählt auch der Zwischentext des Modells (zwischen
    # den Suchaufrufen) zum Output-Budget — bei 1024 wurde das Structured-Output-JSON
    # live abgeschnitten (stop_reason=max_tokens, beide Provider 200 OK, UI nur
    # "fehlgeschlagen"). Gemini bekommt zusätzlich die Thinking-Reserve obendrauf.
    text, usage, code = A._ai_request(api_key, model, prompt, max_tokens=2048,
                                    log_ctx=log_ctx, use_web_search=True,
                                    output_schema=_BOOKING_SCORE_SCHEMA)
    if code == 'failed':
        return None, None, (jsonify({'error': 'ai_failed'}), 502)
    if code == 'refused':
        return None, None, (jsonify({'error': 'ai_refused'}), 502)
    if code == 'empty' or not text:
        return None, None, (jsonify({'error': 'ai_empty'}), 502)
    try:
        result = json.loads(text)
    except ValueError:
        A.log.warning("Buchungsscore (%s): KI-Antwort kein gültiges JSON "
                    "(%d Zeichen): %.200s", log_ctx, len(text), text)
        return None, None, (jsonify({'error': 'ai_empty'}), 502)
    return result, usage, None


@bp.route('/api/ai/calendar-outlook/<int:offer_id>', methods=['POST'])
@ai_async
def api_ai_calendar_outlook(offer_id: int):
    """KI-Zusammenfassung des Preiskalenders eines Angebots (günstige/teure Monate,
    Preisänderungen) — reiner Markdown-Fließtext, keine Websuche (nur lokale
    Kalenderdaten), daher ohne Sonderfall für Claude/Gemini nutzbar. 6h gecacht."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('analysis')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    cached = A._calendar_outlook_cache.get(offer_id)
    if cached and time.time() - cached['ts'] < A._BOOKING_SCORE_TTL:
        return jsonify({'summary': cached['summary'], 'usage': cached.get('usage'),
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True})
    with A.db() as con:
        if not con.execute('SELECT 1 FROM offers WHERE id=?', (offer_id,)).fetchone():
            return jsonify({'error': 'not_found'}), 404
        cal_row = con.execute('SELECT ts FROM calendar_cache WHERE offer_id=?', (offer_id,)).fetchone()
    if not cal_row or time.time() - cal_row['ts'] >= A._CALENDAR_FRESH_SECONDS:
        A._run_calendar(offer_id)   # wie im Buchungsscore: fehlenden/alten Kalender einmalig auffrischen
    with A.db() as con:
        facts = _calendar_outlook_facts(con, offer_id)
    if facts is None:
        return jsonify({'error': 'no_data'}), 400
    prompt = _calendar_outlook_prompt(facts)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=700,
                                log_ctx=facts['hotel'], use_web_search=False)
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('calendar_outlook', facts['hotel'], model, text, usage, prompt)
    A._calendar_outlook_cache[offer_id] = {'summary': text, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


@bp.route('/api/ai/booking-score/<int:offer_id>', methods=['POST'])
@ai_async
def api_ai_booking_score(offer_id: int):
    """KI-Buchungsscore für ein einzelnes getracktes Angebot — auf Anfrage (kostet
    Websuche-Aufrufe), 6h je Angebot gecacht."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('analysis')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    with A._ai_cache_lock:
        cached = A._booking_score_cache.get(offer_id)
    if cached and time.time() - cached['ts'] < A._BOOKING_SCORE_TTL:
        return jsonify({'result': cached['result'], 'usage': cached['usage'],
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True,
                        'history': _booking_score_history(offer_id),
                        'hit_rate': _booking_score_hit_rate()})
    with A.db() as con:
        facts = _offer_booking_facts(con, offer_id)
    if facts is None:
        return jsonify({'error': 'no_price'}), 400
    with A.db() as con:
        cal_row = con.execute('SELECT ts FROM calendar_cache WHERE offer_id=?', (offer_id,)).fetchone()
    if not cal_row or time.time() - cal_row['ts'] >= A._CALENDAR_FRESH_SECONDS:
        # Fehlender/veralteter Preiskalender wird für den Buchungsscore vorher
        # aufgefrischt (synchron, nur für Angebote mit Preis — sonst lohnt sich der
        # Abruf nicht) — nicht bei jedem Aufruf, nur wenn er fehlt oder älter als
        # A._CALENDAR_FRESH_SECONDS ist. Facts danach neu laden, damit die frische
        # Saisonalität im Prompt landet.
        A._run_calendar(offer_id)
        with A.db() as con:
            facts = _offer_booking_facts(con, offer_id)
    prompt = _booking_score_prompt(facts)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    result, usage, err = _ai_score_request(prompt, model, api_key, facts['hotel'])
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('booking_score', facts['hotel'], model,
                            json.dumps(result, ensure_ascii=False), usage, prompt,
                            offer_id=offer_id)
    with A._ai_cache_lock:
        A._booking_score_cache[offer_id] = {'result': result, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'result': result, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False,
                    'history': _booking_score_history(offer_id),
                    'hit_rate': _booking_score_hit_rate()})


@bp.route('/api/ai/region-outlook', methods=['POST'])
@ai_async
def api_ai_region_outlook():
    """KI-Einschätzung für eine ganze Destination (kein bestimmtes Hotel) aus deren
    Markttrend/-index — auf Anfrage, 6h je Region gecacht."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('analysis')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    region = (data.get('region') or '').strip()
    if not region:
        return jsonify({'error': 'invalid'}), 400
    cached = A._region_outlook_cache.get(region)
    if cached and time.time() - cached['ts'] < A._BOOKING_SCORE_TTL:
        return jsonify({'result': cached['result'], 'usage': cached['usage'],
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True})
    with A.db() as con:
        trend = A._market_trend(con, region=region)
        index = A._market_index(con, region=region)
    if trend is None and index is None:
        return jsonify({'error': 'no_data'}), 400
    prompt = _region_outlook_prompt(region, trend, index)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    result, usage, err = _ai_score_request(prompt, model, api_key, region)
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('region_outlook', region, model,
                            json.dumps(result, ensure_ascii=False), usage, prompt)
    A._region_outlook_cache[region] = {'result': result, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'result': result, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


_BOARD_LABELS = {'AI': 'All Inclusive', 'VP': 'Vollpension', 'HP': 'Halbpension',
                 'BB': 'Frühstück', 'OV': 'ohne Verpflegung'}

# ── Klimatabelle je Reiseziel ─────────────────────────────────────────────────
# Strukturiert statt Fließtext: als JSON lässt sich die Tabelle sortiert rendern,
# der Reisemonat hervorheben und später weiterverwenden (z. B. im Reisezeit-Check).
# Ein Markdown-Block wäre nur einmal lesbar und nicht auswertbar.
_CLIMATE_SCHEMA = {
    "type": "object",
    "properties": {
        "months": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "monat": {"type": "integer"},
                    "temp_tag": {"type": "number"},
                    "temp_nacht": {"type": "number"},
                    "wasser": {"type": "number"},
                    "sonnenstunden": {"type": "number"},
                    "regentage": {"type": "integer"},
                    "hinweis": {"type": "string"},
                },
                "required": ["monat", "temp_tag", "temp_nacht", "wasser",
                             "sonnenstunden", "regentage", "hinweis"],
                "additionalProperties": False,
            },
        },
        "beste_monate": {"type": "array", "items": {"type": "integer"}},
        "zusammenfassung": {"type": "string"},
    },
    "required": ["months", "beste_monate", "zusammenfassung"],
    "additionalProperties": False,
}


_DEFAULT_CLIMATE_INSTRUCTIONS = (
    "Je Monat: durchschnittliche Tageshöchsttemperatur und Nachttemperatur in °C, "
    "durchschnittliche Wassertemperatur in °C, Sonnenstunden pro Tag, Regentage "
    "im Monat. Dazu ein kurzer Hinweis (höchstens acht Wörter) für Besonderes wie "
    "Regenzeit, Hurrikansaison, Passatwind, Hitze oder Hochsaison — sonst leer "
    "lassen.\n\n"
    "Nenne außerdem die aus Wetter-Sicht besten Reisemonate und eine "
    "Zusammenfassung in zwei bis drei Sätzen (Klimatyp, Regenzeit, "
    "Badesaison).\n\n"
    "Nutze langjährige Klima-Normalwerte (Klimamittel), keine Vorhersage für ein "
    "einzelnes Jahr. Suche die Werte im Web und stütze dich auf gängige "
    "Klimatabellen. Wo für das Ziel keine Wassertemperatur sinnvoll ist "
    "(Binnenland), trage 0 ein und schreibe es in den Hinweis."
)


def _climate_prompt(label: str) -> str:
    """Fester Kopf (Reiseziel und die zwölf Monate) + editierbarer Teil.

    Die Zwölf-Monats-Vorgabe bleibt fest: die Klimatabelle im UI rechnet mit genau
    zwölf Einträgen, und eine Vorlage, die das ändert, würde die Anzeige
    zerlegen — die Route weist Antworten mit weniger Monaten ohnehin zurück."""
    instructions = A._prompt_instructions('climate', _DEFAULT_CLIMATE_INSTRUCTIONS)
    return (
        f"Stelle mir das Klima für {label} als Jahresübersicht zusammen — für alle "
        "zwölf Monate, Januar (1) bis Dezember (12), jeder Monat genau einmal.\n\n"
        + instructions
    )


def _linkify_citations_in_place(result: dict, urls: list | None) -> None:
    """Perplexity setzt Quellen-Marker wie „[7][11]" auch in die Textfelder einer
    strukturierten Antwort. Dort können sie beim Abruf nicht verlinkt werden (das
    würde den JSON-String zerstören), also passiert es hier nach dem Parsen — sonst
    bliebe im Klima-Fenster toter Text stehen.

    Laeuft auch ohne Quellenliste: dann wird nicht verlinkt, aber reine
    Maschinen-Marker werden trotzdem entfernt. Der frühere Ausstieg an dieser
    Stelle war der Grund, warum „cite[16][19]" in Antworten ohne mitgelieferte
    Quellen stehen blieb. Bei Claude und Gemini gibt es solche Marker nicht,
    dort ändert das nichts."""
    from ai_client import _perplexity_linkify_citations
    if isinstance(result.get('zusammenfassung'), str):
        result['zusammenfassung'] = _perplexity_linkify_citations(
            result['zusammenfassung'], urls)
    for m in (result.get('months') or []):
        if isinstance(m, dict) and isinstance(m.get('hinweis'), str):
            m['hinweis'] = _perplexity_linkify_citations(m['hinweis'], urls)


def _stored_usage(raw):
    """Gespeicherte `usage` eines Klimatabellen-/Reisefuehrer-Aufrufs zurueckgeben.

    Leer bei allem, was vor der `usage`-Spalte entstanden ist -- dort ist schlicht
    nicht mehr feststellbar, was der Aufruf gekostet hat, und dann steht im Fenster
    bewusst nichts statt einer erfundenen Zahl."""
    if not raw:
        return None
    try:
        u = json.loads(raw)
    except ValueError:
        return None
    return u if isinstance(u, dict) and u else None


def _climate_load(giata: int):
    with A.db() as con:
        row = con.execute('SELECT label, ts, model, data, usage FROM climate WHERE giata=?',
                          (giata,)).fetchone()
    if not row:
        return None
    try:
        data = json.loads(row['data'])
    except ValueError:
        return None
    out = {'giata': giata, 'label': row['label'], 'ts': row['ts'],
           'model': row['model'], 'data': data}
    if (u := _stored_usage(row['usage'])):
        out['usage'] = u
    return out


@bp.route('/api/climate', methods=['GET'])
def api_climate_list():
    """Alle gespeicherten Klimatabellen (ohne die Monatsdaten) — für den Zugriff von
    der Hauptseite aus, wo kein Reiseziel aus der Suchmaske vorliegt."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        rows = con.execute('SELECT giata, label, ts FROM climate '
                           'ORDER BY label COLLATE NOCASE').fetchall()
    return jsonify({'items': [dict(r) for r in rows]})


@bp.route('/api/climate/<int:giata>', methods=['GET'])
def api_climate_get(giata: int):
    """Gespeicherte Klimatabelle eines Reiseziels — **ohne** KI-Aufruf. Die Suchmaske
    fragt hier bei jedem Suchlauf an; das muss kostenlos sein. Fehlt die Tabelle,
    kommt `{'found': False}` und der Client entscheidet, ob er sie erzeugen lässt."""
    if (err := A._require_api()):
        return err
    got = _climate_load(giata)
    if not got:
        return jsonify({'found': False, 'giata': giata})
    # `got` bringt die `usage` des Aufrufs mit, der die Tabelle erzeugt hat -- das
    # ist die Zahl, die hier interessiert. Die Gesamtsumme steht in der Fusszeile
    # der Oberflaeche und hat in diesem Fenster nichts zu suchen.
    return jsonify(dict(got, found=True))


@bp.route('/api/ai/climate', methods=['POST'])
@ai_async
def api_ai_climate():
    """Klimatabelle für ein Reiseziel per KI erzeugen und dauerhaft speichern.

    Liegt sie schon vor, wird sie unverändert zurückgegeben — Klima-Normalwerte
    ändern sich nicht, ein erneuter Aufruf wäre reine Geldverbrennung. `refresh: true`
    erzwingt eine Neuberechnung (Knopf im Klima-Fenster)."""
    if (err := A._require_api()):
        return err
    data = request.get_json(silent=True) or {}
    try:
        giata = int(data.get('giata'))
    except (TypeError, ValueError):
        return jsonify({'error': 'no_dest'}), 400
    label = (data.get('label') or '').strip()
    if not data.get('refresh'):
        if (got := _climate_load(giata)):
            return jsonify(dict(got, found=True, cached=True))
    if not label:
        return jsonify({'error': 'no_dest'}), 400
    api_key, model = _ai_config('guide')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    prompt = _climate_prompt(label)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, code = A._ai_request(api_key, model, prompt, max_tokens=3000,
                                      log_ctx=f"Klimatabelle {label}",
                                      use_web_search=True, output_schema=_CLIMATE_SCHEMA)
    if code == 'failed':
        return jsonify({'error': 'ai_failed'}), 502
    if code == 'refused':
        return jsonify({'error': 'ai_refused'}), 502
    if code == 'empty' or not text:
        return jsonify({'error': 'ai_empty'}), 502
    try:
        result = json.loads(text)
    except ValueError:
        A.log.warning("Klimatabelle %s: KI-Antwort kein gültiges JSON (%d Zeichen): %.200s",
                      label, len(text), text)
        return jsonify({'error': 'ai_empty'}), 502
    months = [m for m in (result.get('months') or []) if isinstance(m, dict)]
    if len(months) < 12:
        A.log.warning("Klimatabelle %s: nur %d Monate geliefert", label, len(months))
        return jsonify({'error': 'ai_empty'}), 502
    _linkify_citations_in_place(result, (usage or {}).pop('citation_urls', None))
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    ts = int(time.time())
    with A.db() as con:
        con.execute('INSERT OR REPLACE INTO climate (giata, label, ts, model, data, usage) '
                    'VALUES (?,?,?,?,?,?)',
                    (giata, label, ts, model, json.dumps(result, ensure_ascii=False),
                     json.dumps(usage, ensure_ascii=False)))
    A.log.info("Klimatabelle für %s (%s) gespeichert", label, giata)
    return jsonify({'found': True, 'cached': False, 'giata': giata, 'label': label,
                    'ts': ts, 'model': model, 'data': result,
                    'usage': usage, 'totals': totals})


@bp.route('/api/climate/<int:giata>/email', methods=['POST'])
def api_climate_email(giata: int):
    """Gespeicherte Klimatabelle per E-Mail verschicken. Kein KI-Aufruf — verschickt
    wird ausschließlich, was schon in der Datenbank liegt."""
    if (err := A._require_api()):
        return err
    if not A.smtp_configured():
        return jsonify({'error': 'smtp_not_configured'}), 400
    data = request.get_json(silent=True) or {}
    to = (data.get('to') or A.load_config().get('smtp_to') or '').strip()
    if not to:
        return jsonify({'error': 'no_recipient'}), 400
    got = _climate_load(giata)
    if not got:
        return jsonify({'error': 'not_found'}), 404
    months_hl = [int(m) for m in (data.get('months') or []) if str(m).isdigit()]
    import email_search
    html = email_search.climate_html(got['label'], got['data'], months_hl=months_hl)
    try:
        A.send_email(f"TUIWatch – Klima {got['label']}", html, to)
    except Exception as e:
        A.log.error("Klima-E-Mail fehlgeschlagen: %s", e)
        return jsonify({'error': 'send_failed'}), 502
    A.log.info("Klimatabelle %s an %s gesendet", got['label'], to)
    return jsonify({'sent': True, 'to': to})


@bp.route('/api/climate/<int:giata>', methods=['DELETE'])
def api_climate_delete(giata: int):
    """Gespeicherte Klimatabelle verwerfen (der nächste Abruf erzeugt sie neu)."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        n = con.execute('DELETE FROM climate WHERE giata=?', (giata,)).rowcount
    return jsonify({'deleted': n})


# ── Reiseführer je Reiseziel ──────────────────────────────────────────────────
# Dieselbe Bauart wie die Klimatabelle: einmal je Ziel von der KI erzeugt, dauerhaft
# gespeichert, Auffrischen nur auf Knopfdruck. Ein Reiseführer ist der teuerste
# Einzelaufruf im Add-on (siehe _GUIDE_SECTIONS, dazu zwanzig Vokabeln) — ihn bei jedem
# Öffnen neu zu erzeugen wäre nicht vertretbar.
#
# Bewusst eine generische Abschnittsstruktur statt vierzehn benannter Felder: die
# Abschnitte sind inhaltlich völlig verschieden (Vokabelliste, Notrufnummern,
# Verhaltensregeln), ein Schema mit festen Feldern je Abschnitt wäre riesig und
# müsste bei jeder Prompt-Änderung mitgezogen werden. `label` bleibt leer, wo ein
# Punkt keine Bezeichnung hat (Don't Dos, Insider-Tipps).
_GUIDE_SCHEMA = {
    "type": "object",
    "properties": {
        "sections": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "titel": {"type": "string"},
                    "einleitung": {"type": "string"},
                    "punkte": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "label": {"type": "string"},
                                "text": {"type": "string"},
                                "volatil": {"type": "boolean"},
                            },
                            "required": ["label", "text", "volatil"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["titel", "einleitung", "punkte"],
                "additionalProperties": False,
            },
        },
        "zusammenfassung": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["sections", "zusammenfassung"],
    "additionalProperties": False,
}

_GUIDE_SECTIONS = (
    ("Allgemeine Informationen",
     "Land; Hauptstadt (falls relevant); Sprache(n); Währung; aktueller Wechselkurs "
     "zum Euro; Zeitzone; Flugzeit ab Deutschland; Landesvorwahl; Steckdosen-Typ und "
     "Netzspannung"),
    ("Einreise",
     "Benötigte Dokumente; Visum erforderlich?; Gültigkeitsanforderungen für den "
     "Reisepass; Zollbestimmungen; besondere Einreisehinweise"),
    ("Klima",
     "Beste Reisezeit; Temperaturen nach Jahreszeit; Wassertemperaturen; Regenzeit; "
     "Windverhältnisse; UV-Index"),
    ("Gesundheit",
     "Trinkwasser; empfohlene Impfungen; Mücken; Apotheken; medizinische Versorgung"),
    ("Geld",
     "Kartenzahlung üblich?; Bargeld sinnvoll?; Geldautomaten; Trinkgeld-Empfehlungen; "
     "Preisniveau im Vergleich zu Deutschland"),
    ("Mobilität",
     "Mietwagen sinnvoll?; öffentliche Verkehrsmittel; Taxi; Uber/Bolt vorhanden?; "
     "Verkehrsregeln"),
    ("Internet & Kommunikation", "Mobilfunknetz; eSIM verfügbar?; WLAN; Roaming"),
    ("Informationsfreiheit & digitaler Alltag",
     "Staatliche Internetzensur oder Sperren; blockierte Websites, Nachrichtenangebote, "
     "soziale Netzwerke, Messenger oder Telefoniedienste; zeitweise Abschaltungen oder "
     "Drosselungen; Überwachung der Internetnutzung; rechtliche Risiken bei kritischen "
     "Äußerungen oder Beiträgen in sozialen Medien; VPN-Nutzung legal oder eingeschränkt?; "
     "gelten Einschränkungen auch im Hotel oder Resort? Unterscheide klar zwischen bloß "
     "eingeschränkter Pressefreiheit und konkreten Auswirkungen auf Touristen. Kennzeichne "
     "erhebliche Zensur, blockierte Kommunikationsdienste oder ein realistisches Risiko "
     "wegen Onlineäußerungen ausdrücklich als mögliches KO-Kriterium."),
    ("Sicherheit",
     "Allgemeine Sicherheitslage; typische Betrugsmaschen; Gegenden, die man meiden "
     "sollte; Verhalten bei Notfällen"),
    ("LGBTQ-Reisende",
     "Rechtslage für gleichgeschlechtliche Beziehungen; mögliche Strafbarkeit und "
     "angedrohte Strafen; tatsächliche Durchsetzung; gesellschaftliche Akzeptanz; Risiken "
     "durch Diskriminierung, Belästigung oder Kontrollen; Situation in Hotels und Resorts "
     "im Vergleich zum öffentlichen Raum; Risiken bei öffentlichen Zuneigungsbekundungen; "
     "besondere Risiken für trans, nichtbinäre oder sichtbar queere Reisende; "
     "Einreiseprobleme oder Schwierigkeiten bei Reisedokumenten; Hinweise offizieller "
     "Reise- und Sicherheitsbehörden. Trenne Rechtslage, Alltagssituation und die "
     "abgeschirmte Lage in touristischen Anlagen; verharmlose eine Strafbarkeit nicht mit "
     "dem Hinweis, im Resort sei es kein Problem. Kennzeichne Strafbarkeit, staatliche "
     "Verfolgung oder ein erhebliches persönliches Sicherheitsrisiko ausdrücklich als "
     "mögliches KO-Kriterium."),
    ("Kultur & Etikette",
     "Begrüßung; Kleidung; Fotografieren; religiöse Besonderheiten; Verhalten in "
     "Restaurants; Umgang mit Einheimischen"),
    ("Don't Dos",
     "Mindestens 10 Dinge, die Touristen möglichst vermeiden sollten, jeweils mit "
     "kurzer Begründung. `label` bleibt leer, die Begründung gehört in `text`."),
    ("Insider-Tipps",
     "10 Tipps, die viele Reiseführer nicht erwähnen; typische regionale "
     "Spezialitäten; lokale Getränke; Souvenirs; schöne Aussichtspunkte; weniger "
     "bekannte Ausflugsziele"),
    ("Praktische Informationen",
     "Notrufnummern; Öffnungszeiten; Feiertage; Stromausfälle häufig?; "
     "Leitungswasser; Sonnenuntergang je nach Jahreszeit"),
    ("Nützliche Wörter",
     "Genau 20 wichtige Wörter und Redewendungen. `label` = Wort in der Landessprache, "
     "`text` = deutsche Übersetzung (bei Bedarf mit Aussprachehilfe)."),
)


def _default_guide_instructions() -> str:
    """Editierbarer Teil des Reiseführer-Prompts: Abschnittskatalog und Regeln.

    Aus `_GUIDE_SECTIONS` erzeugt statt doppelt gepflegt — die Anzahl steht damit
    nie im Widerspruch zur Liste. Wer den Text überschreibt, bestimmt die
    Abschnitte selbst; das Antwortschema (`_GUIDE_SCHEMA`) ist bewusst offen und
    schreibt keine feste Zahl vor."""
    secs = '\n'.join(f"{i}. {t}\n   {d}" for i, (t, d) in enumerate(_GUIDE_SECTIONS, 1))
    return (
        f"Liefere genau die folgenden {len(_GUIDE_SECTIONS)} Abschnitte in dieser "
        "Reihenfolge und mit genau diesen Titeln. `einleitung` ist ein einleitender "
        "Satz (darf leer bleiben), `punkte` sind die Einzelangaben: `label` die "
        "Bezeichnung, `text` die Angabe.\n\n"
        f"{secs}\n\n"
        "Dazu `zusammenfassung`: höchstens 15 Stichpunkte mit allen wichtigen "
        "Informationen.\n\n"
        "Setze `volatil` auf true bei allem, was sich kurzfristig ändern kann — "
        "Einreisebestimmungen, Wechselkurs, Preise, Impfvorgaben, Sicherheitslage. "
        "Sonst false. Suche aktuelle Informationen im Web."
    )


def _guide_prompt(label: str) -> str:
    """Fester Kopf (Rolle und Reiseziel) + editierbarer Kriterienkatalog — wie beim
    Regionen-Vergleich. Das Reiseziel gehört bewusst NICHT in den editierbaren
    Teil: es kommt aus der Auswahl und wäre in einer Vorlage ein Fehler."""
    instructions = A._prompt_instructions('guide', _default_guide_instructions())
    return (
        "Du bist ein erfahrener Reiseberater.\n\n"
        f"Erstelle für das Reiseziel „{label}\" einen kompakten, aber informativen "
        "Reiseführer.\n\n" + instructions
    )


def _guide_linkify_in_place(result: dict, urls: list | None) -> None:
    """Wie `_linkify_citations_in_place`, nur für die Reiseführer-Struktur — sonst
    stünden Perplexitys Quellen-Marker („[7]") als toter Text in jedem Abschnitt.

    Laeuft ebenfalls ohne Quellenliste — siehe `_linkify_citations_in_place`."""
    from ai_client import _perplexity_linkify_citations

    def lk(s):
        return _perplexity_linkify_citations(s, urls) if isinstance(s, str) else s

    result['zusammenfassung'] = [lk(s) for s in (result.get('zusammenfassung') or [])]
    for sec in (result.get('sections') or []):
        if not isinstance(sec, dict):
            continue
        sec['einleitung'] = lk(sec.get('einleitung'))
        for p in (sec.get('punkte') or []):
            if isinstance(p, dict):
                p['text'] = lk(p.get('text'))


def _guide_load(giata: int):
    with A.db() as con:
        row = con.execute('SELECT label, ts, model, data, usage FROM guide WHERE giata=?',
                          (giata,)).fetchone()
    if not row:
        return None
    try:
        data = json.loads(row['data'])
    except ValueError:
        return None
    out = {'giata': giata, 'label': row['label'], 'ts': row['ts'],
           'model': row['model'], 'data': data}
    if (u := _stored_usage(row['usage'])):
        out['usage'] = u
    return out


@bp.route('/api/guide', methods=['GET'])
def api_guide_list():
    """Alle gespeicherten Reiseführer (ohne Inhalt) — für die Übersicht."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        rows = con.execute('SELECT giata, label, ts FROM guide '
                           'ORDER BY label COLLATE NOCASE').fetchall()
    return jsonify({'items': [dict(r) for r in rows]})


@bp.route('/api/guide/<int:giata>', methods=['GET'])
def api_guide_get(giata: int):
    """Gespeicherter Reiseführer — **ohne** KI-Aufruf. Die zum Ziel gespeicherte
    Klimatabelle kommt mit, sie wird im selben Fenster angezeigt."""
    if (err := A._require_api()):
        return err
    got = _guide_load(giata)
    if not got:
        return jsonify({'found': False, 'giata': giata})
    # `usage` des erzeugenden Aufrufs kommt aus `got` -- siehe api_climate_get.
    return jsonify(dict(got, found=True,
                        climate=(_climate_load(giata) or {}).get('data')))


@bp.route('/api/ai/guide', methods=['POST'])
@ai_async
def api_ai_guide():
    """Reiseführer per KI erzeugen und dauerhaft speichern. Liegt er vor, kommt er
    unverändert zurück; `refresh: true` erzwingt eine Neuerstellung."""
    if (err := A._require_api()):
        return err
    data = request.get_json(silent=True) or {}
    try:
        giata = int(data.get('giata'))
    except (TypeError, ValueError):
        return jsonify({'error': 'no_dest'}), 400
    label = (data.get('label') or '').strip()
    if not data.get('refresh'):
        if (got := _guide_load(giata)):
            return jsonify(dict(got, found=True, cached=True,
                                climate=(_climate_load(giata) or {}).get('data')))
    if not label:
        return jsonify({'error': 'no_dest'}), 400
    api_key, model = _ai_config('guide')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein KI-API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    prompt = _guide_prompt(label)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    # 12000 statt der 3000 der Klimatabelle: alle _GUIDE_SECTIONS plus zwanzig Vokabeln
    # sprengen jedes kleinere Budget, und eine abgeschnittene Antwort ist kein
    # gültiges JSON — der Aufruf wäre komplett verloren.
    text, usage, code = A._ai_request(api_key, model, prompt, max_tokens=12000,
                                      log_ctx=f"Reiseführer {label}",
                                      use_web_search=True, output_schema=_GUIDE_SCHEMA)
    if code == 'failed':
        return jsonify({'error': 'ai_failed'}), 502
    if code == 'refused':
        return jsonify({'error': 'ai_refused'}), 502
    if code == 'empty' or not text:
        return jsonify({'error': 'ai_empty'}), 502
    try:
        result = json.loads(text)
    except ValueError:
        A.log.warning("Reiseführer %s: KI-Antwort kein gültiges JSON (%d Zeichen): %.200s",
                      label, len(text), text)
        return jsonify({'error': 'ai_empty'}), 502
    sections = [s for s in (result.get('sections') or []) if isinstance(s, dict)]
    if len(sections) < 5:
        A.log.warning("Reiseführer %s: nur %d Abschnitte geliefert", label, len(sections))
        return jsonify({'error': 'ai_empty'}), 502
    _guide_linkify_in_place(result, (usage or {}).pop('citation_urls', None))
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    ts = int(time.time())
    with A.db() as con:
        con.execute('INSERT OR REPLACE INTO guide (giata, label, ts, model, data, usage) '
                    'VALUES (?,?,?,?,?,?)',
                    (giata, label, ts, model, json.dumps(result, ensure_ascii=False),
                     json.dumps(usage, ensure_ascii=False)))
    A.log.info("Reiseführer für %s (%s) gespeichert — %d Abschnitte", label, giata,
               len(sections))
    return jsonify({'found': True, 'cached': False, 'giata': giata, 'label': label,
                    'ts': ts, 'model': model, 'data': result,
                    'climate': (_climate_load(giata) or {}).get('data'),
                    'usage': usage, 'totals': totals})


@bp.route('/api/guide/<int:giata>/email', methods=['POST'])
def api_guide_email(giata: int):
    """Gespeicherten Reiseführer per E-Mail verschicken — inklusive Klimatabelle,
    sofern eine gespeichert ist. Kein KI-Aufruf."""
    if (err := A._require_api()):
        return err
    if not A.smtp_configured():
        return jsonify({'error': 'smtp_not_configured'}), 400
    data = request.get_json(silent=True) or {}
    to = (data.get('to') or A.load_config().get('smtp_to') or '').strip()
    if not to:
        return jsonify({'error': 'no_recipient'}), 400
    got = _guide_load(giata)
    if not got:
        return jsonify({'error': 'not_found'}), 404
    import email_search
    html = email_search.guide_html(got['label'], got['data'],
                                   climate=(_climate_load(giata) or {}).get('data'))
    try:
        A.send_email(f"TUIWatch – Reiseführer {got['label']}", html, to)
    except Exception as e:
        A.log.error("Reiseführer-E-Mail fehlgeschlagen: %s", e)
        return jsonify({'error': 'send_failed'}), 502
    A.log.info("Reiseführer %s an %s gesendet", got['label'], to)
    return jsonify({'sent': True, 'to': to})


@bp.route('/api/guide/<int:giata>', methods=['DELETE'])
def api_guide_delete(giata: int):
    """Gespeicherten Reiseführer verwerfen (der nächste Abruf erzeugt ihn neu)."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        n = con.execute('DELETE FROM guide WHERE giata=?', (giata,)).rowcount
    return jsonify({'deleted': n})


def _search_advice_prompt(d: dict) -> str:
    """Prompt für den Reisezeit-Check aus der Suchmaske: taugt der gewählte Zeitraum
    für dieses Ziel, wie liegt er preislich, und was wären ähnliche Alternativen.

    Die Suchmaske weiß nichts über Klima oder Saison — genau deshalb ist das eine
    KI-Frage. Mitgegeben werden nur die Eckdaten der Suche und, falls schon gesucht
    wurde, eine kurze Preisstatistik der Treffer: ohne die könnte die KI zum
    Preisniveau nur allgemein herumraten, mit ihr kann sie den konkreten Zeitraum
    einordnen."""
    dest = (d.get('dest') or '').strip() or 'das gewählte Reiseziel'
    start, end = (d.get('start') or '').strip(), (d.get('end') or '').strip()
    lines = [f"Reiseziel: {dest}"]
    if start and end:
        lines.append(f"Gewünschter Reisezeitraum: {start} bis {end}")
    elif start:
        lines.append(f"Gewünschter Reisebeginn: {start}")
    if d.get('duration'):
        lines.append(f"Reisedauer: {d['duration']}"
                     + (" (exakt dieser Zeitraum)" if d.get('exact') else " Nächte"))
    if d.get('travellers'):
        lines.append(f"Reisende: {d['travellers']}")
    if (d.get('airport_label') or d.get('airport')):
        lines.append(f"Abflughafen: {d.get('airport_label') or d.get('airport')}")
    boards = [_BOARD_LABELS.get(str(b), str(b)) for b in (d.get('boards') or [])]
    if boards:
        lines.append("Verpflegung: " + ", ".join(boards))
    if d.get('min_stars'):
        lines.append(f"Mindestens {d['min_stars']} Sterne")
    if d.get('min_recommend'):
        lines.append(f"Mindestens {d['min_recommend']} % Weiterempfehlung")
    if d.get('direct'):
        lines.append("Nur Direktflüge")
    if d.get('adults_only'):
        lines.append("Nur Erwachsenenhotels")
    stats = d.get('results') or {}
    if stats.get('count'):
        s = [f"{stats['count']} Treffer"]
        if stats.get('total'):
            s.append(f"von {stats['total']} in der Region")
        if stats.get('min_price'):
            s.append(f"günstigster {A._eur(stats['min_price'])} p. P.")
        if stats.get('median_price'):
            s.append(f"Median {A._eur(stats['median_price'])}")
        if stats.get('max_price'):
            s.append(f"teuerster {A._eur(stats['max_price'])}")
        lines.append("Aktuelle Suchtreffer: " + ", ".join(s))
    return (
        "Ich plane folgende Reise und habe sie so in meiner Suchmaske stehen:\n\n"
        + "\n".join(f"- {x}" for x in lines) + "\n\n"
        "Bitte prüfe das und antworte auf Deutsch, sprich mich durchgehend mit „Du“ "
        "an (informell, nicht „Sie“). Gliedere die Antwort mit diesen Überschriften:\n\n"
        "**1. Reisezeit** — Taugt der gewählte Zeitraum für dieses Ziel? Gehe auf "
        "Regen-/Trockenzeit, Temperaturen (Luft und Wasser), Luftfeuchtigkeit, Wind "
        "sowie Hurrikan-/Monsun-/Zyklonsaison ein, soweit für das Ziel relevant. "
        "Nenne konkrete Werte statt Allgemeinplätzen.\n"
        "**2. Saison und Preisniveau** — Ist der Zeitraum Haupt-, Neben- oder "
        "Zwischensaison? Welche Monate sind an diesem Ziel erfahrungsgemäß die "
        "Schnäppchenmonate, und wie viel günstiger sind sie grob gegenüber der "
        "Hauptsaison? Achte auf Schulferien und Feiertage in Deutschland sowie auf "
        "lokale Feiertage/Großereignisse, die Preise oder Verfügbarkeit treiben.\n"
        "**3. Besserer Zeitraum?** — Falls ein anderer Termin für dasselbe Ziel "
        "deutlich mehr fürs Geld böte oder wetterseitig klar besser wäre, nenne ihn "
        "konkret (Monat, gern mit Kalenderwoche) und sag, was er bringt. Passt der "
        "gewählte Zeitraum schon gut, sag das ebenso klar, statt um jeden Preis eine "
        "Alternative zu konstruieren.\n"
        "**4. Ähnliche Ziele** — Nenne 2 bis 4 Alternativziele mit vergleichbarem "
        "Charakter (Flugzeit ab dem genannten Abflughafen, Klima zur gewählten Zeit, "
        "Preisniveau, Art des Urlaubs) und schreibe je Ziel einen Satz, worin es sich "
        "vom Wunschziel unterscheidet — Vor- UND Nachteil.\n\n"
        "Nutze die Websuche für alles Saison-, Wetter- und Preisabhängige. Sag klar, "
        "worauf sich deine Angaben stützen; wo du unsicher bist, sag es offen statt "
        "zu spekulieren. Keine Hotelempfehlungen — es geht um Zeitraum und Ziel."
    )


@bp.route('/api/ai/search-advice', methods=['POST'])
@ai_async
def api_ai_search_advice():
    """Reisezeit-Check direkt aus der Suchmaske: Klima/Saison zum gewählten Zeitraum,
    Schnäppchenmonate und ähnliche Alternativziele. Die Eckdaten kommen vom Frontend
    (Maskenstand plus optional eine Preisstatistik der aktuellen Treffer), nicht aus
    der DB — die Suche wird ja nicht persistiert."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('analysis')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    dest = (data.get('dest') or '').strip()
    if not dest:
        return jsonify({'error': 'no_dest'}), 400
    prompt = _search_advice_prompt(data)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=2500,
                                  log_ctx="Reisezeit-Check")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    title = dest + (f" ({data['start']}–{data['end']})"
                    if data.get('start') and data.get('end') else '')
    aid = _save_ai_analysis('search_advice', title, model, text, usage, prompt)
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid,
                    'cached': False})


def _ai_ask_general(question: str, data: dict, api_key: str, model: str):
    """Allgemeine Reisefrage — zu Regionen, Ländern, Reisezeiten, Einreise,
    Verkehrsmitteln, allem was (noch) nicht im Portfolio steckt.

    Anders als die Portfolio-Frage bekommt die KI hier keine Angebotsliste,
    sondern muss auf Websuche und Allgemeinwissen zurückgreifen. Die Betonung im
    Prompt liegt deshalb auf Aktualität und auf dem offenen Eingeständnis von
    Unsicherheit: Einreiseregeln, Preise und Öffnungszeiten ändern sich, und eine
    selbstbewusst formulierte veraltete Auskunft wäre hier schädlicher als ein
    ehrliches „das solltest du kurz vor der Reise gegenprüfen"."""
    home = (A.load_config().get('trippilot_home_location') or '').strip()
    prompt = (
        f"Allgemeine Reisefrage: {question}\n\n"
        + (f"Mein Heimatort ist {home} — nutze das für Fragen zu Anreise, Flugzeit "
           "oder Entfernung.\n\n" if home else "")
        + "Beantworte die Frage auf Deutsch, sprich mich durchgehend mit „Du“ an "
        "(informell, nicht „Sie“). Nutze die Websuche für alles, was sich ändern "
        "kann — Einreise- und Visabestimmungen, Impfempfehlungen, Feiertage, "
        "Wetter- und Klimadaten der Saison, Preisniveau, aktuelle Lage vor Ort. "
        "Sag klar dazu, worauf sich deine Angabe stützt und wie aktuell sie ist; "
        "bei Regeln, die sich häufig ändern (Einreise, Gesundheit), weise darauf "
        "hin, dass sie kurz vor Reiseantritt gegenzuprüfen sind. Wenn du etwas "
        "nicht verlässlich weißt, sag das offen, statt zu spekulieren. "
        "Antworte strukturiert und knapp — Überschriften und Aufzählungen statt "
        "langer Fließtexte. Es geht ausdrücklich NICHT um meine bereits "
        "getrackten Angebote; empfiehl keine konkreten Hotelbuchungen, es sei "
        "denn, ich frage danach."
    )
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=1800,
                                  log_ctx="Allgemeine Reisefrage")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('ask_general', question, model, text, usage, prompt)
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid,
                    'cached': False})


@bp.route('/api/ai/ask', methods=['POST'])
@ai_async
def api_ai_ask():
    """Freitext-Frage. Zwei Ausprägungen über `scope`:

    * `portfolio` (Standard) — Frage über die aktuell getrackten Angebote: Preis,
      Ort, Sterne/Weiterempfehlung, Trend, Wunschpreis, Tags werden mitgeschickt.
    * `general` — allgemeine Reisefrage ohne Portfolio-Bezug (Region, Land,
      Reisezeit, Einreise, Verkehrsmittel …). Bewusst OHNE die Angebotsliste: sie
      wäre für solche Fragen nur Ballast, würde Tokens kosten und die Antwort
      unnötig auf die eigenen Hotels lenken. Braucht deshalb auch keine Angebote —
      die Frage lässt sich mit leerem Portfolio genauso stellen."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('ask')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    question = (data.get('question') or '').strip()
    if not question:
        return jsonify({'error': 'invalid'}), 400
    if (data.get('scope') or 'portfolio') == 'general':
        return _ai_ask_general(question, data, api_key, model)
    offers = [o for o in A._collect_offers() if not o.get('archived')]
    if not offers:
        return jsonify({'error': 'no_offers'}), 400

    def nm(o):
        return o.get('label') or o.get('hotel') or f"Angebot #{o['id']}"

    lines = []
    for o in offers:
        parts = [nm(o)]
        if o.get('location'):
            parts.append(o['location'])
        if o.get('stars'):
            parts.append(f"{o['stars']}★")
        if o.get('recommendation') is not None:
            parts.append(f"{o['recommendation']}% Weiterempfehlung")
        if o.get('price') is not None:
            parts.append(f"{A._eur(o['price'])} p.P.")
        if o.get('delta'):
            parts.append(f"Δ letzte Prüfung {A._eur(o['delta'])}")
        if o.get('target_price'):
            parts.append(f"Wunschpreis {A._eur(o['target_price'])}")
        if o.get('return_date'):
            parts.append(f"Rückreise {o['return_date']}")
        if o.get('tags'):
            parts.append("Tags: " + ", ".join(o['tags']))
        lines.append("- " + " · ".join(str(p) for p in parts))

    prompt = (
        "Hier ist mein aktuelles Portfolio getrackter Reisen/Hotels bei TUIWatch:\n\n"
        + "\n".join(lines) + "\n\n"
        f"Frage dazu: {question}\n\n"
        "Antworte auf Deutsch, sprich den Nutzer dabei durchgehend mit „Du“ an "
        "(informell, nicht „Sie“), konkret. Für alles, was die obigen Daten "
        "bereits enthalten (Preis, Ort, Sterne, Trend, Wunschpreis, Tags), nenne "
        "die betroffenen Hotels beim Namen und stütze dich ausschließlich auf "
        "diese Daten — erfinde hier nichts dazu. Betrifft die Frage etwas, das "
        "die Daten nicht abdecken (z. B. Klima/Wetter zur Reisezeit, "
        "Sehenswürdigkeiten, aktuelle Ereignisse am Ort), nutze die Websuche und "
        "beantworte es trotzdem, statt nur auf fehlende Daten zu verweisen. Wenn "
        "auch die Websuche keine verlässliche Antwort liefert, sag das offen "
        "statt zu spekulieren."
    )
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=1500, log_ctx="Portfolio-Frage")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('ask', question, model, text, usage, prompt)
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


@bp.route('/api/ai/prompt-settings', methods=['GET', 'POST'])
def api_ai_prompt_settings():
    """Eigene KI-Prompt-Vorlagen für Reiseberater/Hotelvergleich einsehen/speichern.
    GET liefert je Feature Default-Text + gespeicherten Custom-Text + Enabled-Flag;
    POST speichert je Feature unabhängig (toleriert Teil-Updates)."""
    if (err := A._require_api()):
        return err
    if request.method == 'GET':
        return jsonify({
            feature: {
                'default': _prompt_feature_default(feature),
                'enabled': A._meta_get(f'custom_prompt_{feature}_enabled') == '1',
                'text': A._meta_get(f'custom_prompt_{feature}_text') or '',
            }
            for feature in _PROMPT_FEATURES
        })
    data = request.get_json(silent=True) or {}
    for feature in _PROMPT_FEATURES:
        fdata = data.get(feature)
        if not isinstance(fdata, dict):
            continue
        text = (fdata.get('text') or '').strip()[:_CUSTOM_PROMPT_MAX_LEN]
        A._meta_set(f'custom_prompt_{feature}_enabled', '1' if fdata.get('enabled') else '0')
        A._meta_set(f'custom_prompt_{feature}_text', text)
    return jsonify({'saved': True})


@bp.route('/api/ai/provider', methods=['GET', 'POST'])
def api_ai_provider():
    """Status/Umschalter für den aktiven KI-Anbieter. GET liefert, welcher
    Provider gerade aktiv ist und ob überhaupt umgeschaltet werden kann (nur
    möglich, wenn mindestens 2 der 3 API-Keys hinterlegt sind — sonst bestimmt
    automatisch der eine vorhandene Key den Provider, siehe
    `_ai_active_provider`). POST wechselt den aktiven Provider (nur erlaubt,
    wenn der Ziel-Provider auch konfiguriert ist) und persistiert die Wahl in
    `meta`. `both_configured` bleibt aus Kompatibilitätsgründen erhalten
    (bedeutet jetzt „mind. 2 von 3 konfiguriert"); `configured_providers` ist
    die neue, vollständige Liste fürs Frontend."""
    if (err := A._require_api()):
        return err
    cfg = A.load_config()
    configured = _configured_ai_providers(cfg)
    multi = len(configured) > 1
    if request.method == 'POST':
        provider = (request.get_json(silent=True) or {}).get('provider')
        if provider not in _AI_PROVIDERS:
            return jsonify({'error': 'invalid_provider'}), 400
        if not multi or provider not in configured:
            return jsonify({'error': 'not_both_configured'}), 400
        A._meta_set('ai_provider_active', provider)
    return jsonify({'active': _ai_active_provider(cfg), 'both_configured': multi,
                    'configured_providers': configured, 'names': _ai_names(cfg),
                    'anthropic_configured': 'anthropic' in configured,
                    'gemini_configured': 'gemini' in configured,
                    'perplexity_configured': 'perplexity' in configured,
                    'litellm_configured': 'litellm' in configured})


@bp.route('/api/ai/models')
def api_ai_models():
    """Modelle aller nutzbaren Anbieter für die Auswahllisten „Modell je
    Funktion“ und „LiteLLM-Standardmodell“. `?refresh=1` lädt die LiteLLM-Liste
    neu statt aus dem 10-Minuten-Zwischenspeicher."""
    if (err := A._require_api()):
        return err
    force = request.args.get('refresh') in ('1', 'true')
    return jsonify(_ai_model_catalog(A.load_config(), force=force))


# Felder/Labels/Typen kommen aus derselben JSON wie der Wizard im Frontend
# (trippilot_questions) — sonst würde eine dort ergänzte Frage beim Absenden
# still verworfen. Absichtlich Funktionen statt Modul-Konstanten: die Datei ist
# zur Laufzeit editierbar, ein einmal gelesenes Tupel wäre sofort veraltet.
# Reihenfolge der Fragen = Reihenfolge der Profilzeilen im Prompt.
_advisor_fields = TQ.fields              # Mehrfachauswahl -> Liste (max. 15 x 40 Zeichen)
_advisor_list_fields = TQ.list_fields    # Freitext        -> max. 500 Zeichen
_advisor_text_fields = TQ.text_fields    # Einfachauswahl  -> max. 60 Zeichen
_advisor_labels = TQ.labels

_ADVISOR_VALUE_MAXLEN = 40
_ADVISOR_LIST_MAXLEN = 15
_ADVISOR_TEXT_MAXLEN = 500
_ADVISOR_CHOICE_MAXLEN = 60


def _advisor_prompt(p: dict, prev_dna: dict | None = None) -> str:
    """Baut den Reiseberater-Prompt aus dem kompletten Profil (Region/Interessen/
    Reiseart/Budget/Reisezeit/Wetter/Aktivitäten/Unterkunft/Hotelwünsche/Flug/
    Abneigungen/Freitext) — freie KI-Empfehlung, nicht auf eigene Angebote
    beschränkt, mit Websuche für reale/aktuelle Klimadaten. `prev_dna` (optional)
    ist das aus früheren Anfragen gespeicherte Reise-DNA-Profil (Zusatzkontext).
    Ist `region` der Tagesausflug-Wert des Fragebogens, wird stattdessen ein
    Tagesausflug ohne Übernachtung geplant (eigener Instruktionstext, keine
    TUI/Unterkunfts-Klauseln, keine Reise-DNA)."""
    is_daytrip = _is_daytrip(p)
    labels = _advisor_labels()
    lines = ["Ein Nutzer sucht per Reiseberater-Fragebogen sein nächstes Urlaubsziel. "
             "Sein Profil:\n"]
    for key in _advisor_fields():
        val = p.get(key)
        if isinstance(val, list):
            val = ", ".join(str(v).strip() for v in val if str(v).strip())
        if val:
            lines.append(f"- {labels.get(key, key)}: {val}")
    if not is_daytrip and _profile_has(p, 'travel_type',
                                       _semantic('package_tour', _DEFAULT_PACKAGE_TOUR)):
        lines.append(
            "\nWichtig: Der Nutzer will eine Pauschalreise (Flug + Hotel) buchen. "
            "Empfehle Ziele/Regionen, die gängige Veranstalter (z. B. TUI, DER "
            "Touristik, FTI) im Programm haben — grob per Websuche plausibilisieren, "
            "aber keine übertrieben strikte Einzelprüfung verlangen."
        )
    if not is_daytrip and (p.get('excluded_countries') or p.get('excluded_countries_other')):
        lines.append(
            "\nWichtig: Schlage unter keinen Umständen Ziele in den oben unter "
            "„Kommt nicht in Frage“/„Weitere ausgeschlossene Länder“ genannten "
            "Ländern/Regionen vor — auch nicht als Alternative."
        )
    if not is_daytrip and _profile_has(p, 'arrival_mode',
                                       _semantic('self_arrival', _DEFAULT_SELF_ARRIVAL)):
        transport = p.get('arrival_mode')
        lines.append(
            "\nWichtig: Der Nutzer reist eigenständig mit "
            f"{transport} an, nicht mit dem Flugzeug. Schlage "
            "ausschließlich Ziele vor, die vom angegebenen Startort aus "
            "innerhalb der angegebenen maximalen Entfernung/Fahrzeit realistisch "
            "erreichbar sind (Fahrstrecke/-zeit per Websuche grob abschätzen) — "
            "das gilt auch für den 🔀 Alternative-Vorschlag. Der Abschnitt "
            "🎲 Überraschung darf in diesem Fall KEIN anderes Land/keinen "
            "anderen Kontinent vorschlagen, sondern muss ebenfalls innerhalb "
            "der Fahrdistanz bleiben — wähle stattdessen ein Ziel in "
            "Reichweite, an das der Nutzer wahrscheinlich nicht selbst gedacht "
            "hätte. Bei „Pauschalreise“ gemeinsam mit eigener Anreise "
            "weise darauf hin, dass viele Pauschalreisen einen Flug "
            "beinhalten und das Angebot an reinen Fahr-Pauschalreisen "
            "eingeschränkter sein kann."
        )
    if prev_dna and not is_daytrip:
        dna_line = ", ".join(f"{label} {value}%" for label, value in prev_dna.items())
        lines.append(
            f"\nZusatzkontext aus früheren Reiseberater-Anfragen dieses Nutzers "
            f"(Reise-DNA, grobe Tendenz, nicht überbewerten): {dna_line}."
        )
    if not is_daytrip:
        lines.append(
            "\nUnabhängig von den Angaben oben: Prüfe für jedes in Betracht gezogene "
            "Land per Websuche, ob aktuell eine Reisewarnung oder ein Sicherheitshinweis "
            "des Auswärtigen Amts (oder vergleichbare offizielle Warnung) besteht, und "
            "schlage solche Länder nicht vor, außer der Nutzer hat sie oben ausdrücklich "
            "gewünscht (z. B. als Ziel-Region genannt)."
        )
    if is_daytrip:
        lines.append("\n" + A._prompt_instructions('daytrip', _DEFAULT_DAYTRIP_INSTRUCTIONS))
    else:
        lines.append("\n" + A._prompt_instructions('advisor', _DEFAULT_ADVISOR_INSTRUCTIONS))
    lines.append(_ADVISOR_SAFETY_TRAILER)
    return "\n".join(lines)


# Welche Antwortwerte welche Bedeutung tragen, steht im `semantics`-Block der
# Fragen-JSON — sonst wäre jede Umbenennung einer Option ein stiller Ausfall
# (Reise-DNA auf Sockelwert, Prompt-Klauseln futsch). Diese Vorgaben greifen
# nur, solange eine Datei ohne `semantics`-Block im Einsatz ist.
_DEFAULT_PACKAGE_TOUR = ('Pauschalreise',)
_DEFAULT_SELF_ARRIVAL = ('Auto', 'Bus', 'Bahn')
_DEFAULT_DNA = {
    '🌴 Strand': {'interests': ['🌴 Strand'],
                 'hotel_wishes': ['direkte Strandlage', 'Sandstrand', 'Hausriff'],
                 'sea': ['28°C+ (tropisch warm)', '24–27°C (angenehm warm)'],
                 'beach_detail': ['Feinsandig', 'Weitläufig, kilometerlang', 'Direkt am Hotel']},
    '🏛️ Kultur': {'interests': ['🏛️ Kultur'], 'activities': ['Museen', 'Fotografieren']},
    '🎉 Nachtleben': {'interests': ['🎉 Nachtleben']},
    '⛰️ Aktiv': {'interests': ['🚶 Wandern', '🚴 Radfahren', '⛰️ Berge'],
                'activities': ['Wandern', 'Mountainbike', 'Skifahren', 'Surfen', 'Golf',
                               'Reiten', 'Segeln', 'Klettern', 'Tennis', 'Kajak/SUP'],
                'berge_detail': ['Anspruchsvolle Gipfeltouren', 'Skigebiet (Winter)']},
    '🍹 Entspannung': {'interests': ['🍹 Entspannung'], 'hotel_wishes': ['Spa', 'Ruhe']},
    '🍽️ Kulinarik': {'interests': ['🍽️ Essen'], 'activities': ['Kulinarik', 'Wein']},
    '👨‍👩‍👧 Familie': {'interests': ['👨‍👩‍👧 Familie'], 'companions': ['Familie'],
                    'hotel_wishes': ['Familienhotel', 'Kinderpool', 'Rutschen']},
    '💰 Preisbewusst': {'budget': ['bis 500 €', '500–1000 €']},
}


def _semantic(name: str, default):
    val = TQ.semantics().get(name)
    return val if val else default


def _profile_has(p: dict, key: str, vals) -> bool:
    """Trifft einer der Werte auf die (Einzel- oder Mehrfach-)Antwort zu?"""
    v = p.get(key)
    if isinstance(v, list):
        return any(x in v for x in vals)
    return v in vals


def _advisor_dna_scores(p: dict) -> dict:
    """Deterministisches Reise-DNA-Profil aus den Fragebogen-Antworten (kein
    zusätzlicher KI-Call) — je Kategorie ein grober 0-100-Score. Jede Frage
    liefert höchstens ein Signal, egal wie viele ihrer Werte passen."""
    dna = _semantic('dna', None) or _DEFAULT_DNA
    scores = {}
    for label, groups in dna.items():
        if not isinstance(groups, dict):
            continue
        hits = sum(1 for key, vals in groups.items()
                   if isinstance(vals, list) and _profile_has(p, key, vals))
        scores[label] = min(100, 15 + 35 * hits)
    return scores


def _advisor_dna_update(new_scores: dict) -> dict:
    """Verschmilzt neue DNA-Werte mit dem gespeicherten Profil (gleitender
    Mittelwert) und persistiert sie in `meta`, damit sich das Profil über
    mehrere Reiseberater-Anfragen hinweg stabilisiert statt bei jedem Aufruf
    komplett neu zu sein."""
    try:
        prev = json.loads(A._meta_get('travel_dna') or '{}')
    except (TypeError, ValueError):
        prev = {}
    prev_scores = prev.get('scores') or {}
    merged = {label: val if label not in prev_scores else round((prev_scores[label] + val) / 2)
              for label, val in new_scores.items()}
    A._meta_set('travel_dna', json.dumps(
        {'scores': merged, 'count': (prev.get('count') or 0) + 1, 'updated_ts': int(time.time())},
        ensure_ascii=False))
    return merged


def _advisor_dna_table(scores: dict) -> str:
    rows = "\n".join(f"| {label} | {value}% |" for label, value in scores.items())
    return f"\n\n#### 🧬 Deine Reise-DNA\n| Kategorie | Ausprägung |\n|---|---|\n{rows}\n"


@bp.route('/api/trippilot/questions')
def api_trippilot_questions():
    """Fragebogen für den TripPilot-Wizard. `source` sagt, ob die Nutzerdatei
    unter /config/trippilot greift oder die Auslieferungsversion; `errors` sind
    Probleme in einer fehlerhaften Nutzerdatei, damit die Oberfläche sie
    anzeigen kann statt sie nur ins Log zu schreiben."""
    if (err := A._require_api()):
        return err
    q = TQ.load()
    return jsonify({'steps': q['steps'], 'daytrip_value': _daytrip_value(),
                    'source': q['source'], 'errors': q['errors'],
                    'path': TQ.QUESTIONS_PATH})


@bp.route('/api/trippilot/editor', methods=['GET', 'POST'])
def api_trippilot_editor():
    """GUI-Editor für den Fragebogen (Rechtsklick auf den TripPilot-Knopf).

    GET liefert das Dokument so, wie es in `questions.json` steht — bewusst
    auch mit Validierungsfehlern, denn wer eine kaputte Datei reparieren will,
    muss sie sehen; würde der Editor stattdessen die Auslieferungsversion
    zeigen, ersetzte ein Speichern die eigenen Fragen unbemerkt. Dazu kommt der
    Auslieferungsstand für den Zurücksetzen-Knopf.

    POST validiert und schreibt nur bei null Fehlern: eine über die Oberfläche
    erzeugte Datei kann den Wizard also nie auf die Notversion zurückwerfen."""
    if (err := A._require_api()):
        return err
    if request.method == 'POST':
        data = (request.get_json(silent=True) or {}).get('data')
        if not isinstance(data, dict):
            return jsonify({'errors': ['Es wurde kein JSON-Objekt übergeben']}), 400
        if (errors := TQ.save(data)):
            return jsonify({'errors': errors}), 400
        return jsonify({'saved': True, 'errors': []})

    raw = TQ.user_raw()
    resp = {'bundled': TQ.bundled(), 'path': TQ.QUESTIONS_PATH}
    if raw is None:
        # Datei fehlt (dann ist das kein Fehler, sie wird beim Speichern
        # angelegt) oder ist nicht mal gültiges JSON — dann kann nur der
        # Auslieferungsstand als Startpunkt dienen, und das muss dranstehen.
        resp.update({'data': resp['bundled'], 'source': 'bundled',
                     'errors': (['questions.json ist kein gültiges JSON — angezeigt wird der '
                                 'Auslieferungsstand. Speichern überschreibt die Datei.']
                                if TQ.user_exists() else [])})
    else:
        resp.update({'data': raw, 'source': 'user', 'errors': TQ.validate(raw)})
    return jsonify(resp)


@bp.route('/api/ai/travel-advisor', methods=['POST'])
@ai_async
def api_ai_travel_advisor():
    """KI-Reiseberater: aus einem kurzen Profil (Region, Interessen, Reiseart,
    Budget, Reisezeit, Wetterwünsche) schlägt Claude 3 passende Ziele vor — freie
    Empfehlung aus KI-Wissen + Websuche, unabhängig vom eigenen Angebots-Portfolio."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('advisor')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return jsonify({'error': 'invalid'}), 400
    profile = {}
    list_fields, text_fields = _advisor_list_fields(), _advisor_text_fields()
    for key in _advisor_fields():
        val = data.get(key)
        if key in list_fields:
            if isinstance(val, list):
                profile[key] = [str(v).strip()[:_ADVISOR_VALUE_MAXLEN]
                                for v in val if str(v).strip()][:_ADVISOR_LIST_MAXLEN]
        elif key in text_fields:
            if isinstance(val, str) and val.strip():
                profile[key] = val.strip()[:_ADVISOR_TEXT_MAXLEN]
        elif isinstance(val, str) and val.strip():
            profile[key] = val.strip()[:_ADVISOR_CHOICE_MAXLEN]
    if not any(profile.values()):
        return jsonify({'error': 'invalid'}), 400

    try:
        prev_dna = (json.loads(A._meta_get('travel_dna') or '{}')).get('scores') or {}
    except (TypeError, ValueError):
        prev_dna = {}
    prompt = _advisor_prompt(profile, prev_dna)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    title = ', '.join(_region_values(profile)) or 'TripPilot'
    if profile.get('month'):
        title += ' · ' + profile['month']
    if profile.get('interests'):
        title += ' · ' + ', '.join(profile['interests'][:3])
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=3072, log_ctx='TripPilot')
    if err:
        return err
    dna = {}
    if not _is_daytrip(profile):
        dna = _advisor_dna_update(_advisor_dna_scores(profile))
        text += _advisor_dna_table(dna)
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    aid = _save_ai_analysis('advisor', title, model, text, usage, prompt)
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'dna': dna,
                    'cached': False})


def _compare_prompt(hotels: list[dict], instructions: str) -> str:
    """Baut den Hotelvergleichs-Prompt: feste Hotel-Fakten-Blöcke + (ggf. vom
    Nutzer angepasste) Instruktionen."""
    blocks = ["\n".join(_hotel_fact_lines(h, label=f"Hotel {i}"))
              for i, h in enumerate(hotels, 1)]
    facts = ("Vergleiche ausführlich die folgenden Hotels für eine Reiseentscheidung:\n\n"
             + "\n\n".join(blocks))
    return facts + "\n\n" + instructions


@bp.route('/api/ai/hotel-compare', methods=['POST'])
@ai_async
def api_ai_hotel_compare():
    """Vergleicht 2–5 Hotels aus den Suchergebnissen in einem KI-Aufruf: gleiche
    Kriterien wie beim Einzel-Fazit, plus Vergleichstabelle und Empfehlung, welches
    Hotel für wen (Familie, Paar, Ruhe, …) am besten passt."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('compare')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    hotels = [h for h in (data.get('hotels') or [])
              if isinstance(h, dict) and (h.get('name') or '').strip()][:5]
    if len(hotels) < 2:
        return jsonify({'error': 'invalid'}), 400

    instructions = A._prompt_instructions('compare', _DEFAULT_COMPARE_INSTRUCTIONS)
    instr_hash = hashlib.sha1(instructions.encode('utf-8')).hexdigest()[:10]
    cache_key = (f'cmp:{instr_hash}:'
                 + '|'.join(sorted(str(h.get('giata') or (h.get('name') or '').lower())
                                   for h in hotels)))
    with A._ai_cache_lock:
        cached = A._ai_summary_cache.get(cache_key)
    if cached and time.time() - cached['ts'] < A._AI_SUMMARY_TTL:
        return jsonify({'summary': cached['summary'], 'usage': cached.get('usage'),
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True})

    prompt = _compare_prompt(hotels, instructions)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=6144,
                                log_ctx=f"Vergleich {len(hotels)} Hotels")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    title = ' · '.join(h.get('name', '') for h in hotels)
    aid = _save_ai_analysis('compare', title, model, text, usage, prompt)
    with A._ai_cache_lock:
        A._ai_summary_cache[cache_key] = {'summary': text, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


# Kein gemeinsames Util fürs Add-on vorhanden — jedes Modul, das Monatsnamen braucht,
# definiert sie separat (email_search.py, price_calendar.py, market_basket.py).
_MONTHS_DE = ('Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August',
              'September', 'Oktober', 'November', 'Dezember')


def _region_compare_max_tokens(n_regions: int) -> int:
    """Ausgabe-Budget fuer einen Regionen-Vergleich.

    Grundstock fuer Tabelle, Fazit und Quellen plus ein Anteil je Ziel. Die Zahl
    ist grosszuegig gewaehlt: ein zu knappes Budget schneidet die Antwort mitten
    im Text ab, und der Aufruf ist trotzdem voll bezahlt — zu viel Budget kostet
    dagegen nichts, weil nur tatsaechlich erzeugte Tokens abgerechnet werden.
    Die Deckelung schuetzt nur davor, ein Modell-Limit zu ueberschreiten."""
    return min(6000 + 4000 * max(n_regions, 1), 40000)


def _region_compare_prompt(regions: list[dict], month: str, instructions: str) -> str:
    """Baut den Regionen-Vergleichs-Prompt: feste Zielliste (Fakten, wie bei
    `_compare_prompt`) + editierbarer Kriterienkatalog (`instructions`)."""
    names = "\n".join(f"{i}. {r['label']}" for i, r in enumerate(regions, 1))
    facts = (f"Vergleiche die folgenden Reiseziele als Entscheidungshilfe für eine "
             f"Reise im {month}:\n\n" + names)
    return facts + "\n\n" + instructions


@bp.route('/api/ai/region-compare', methods=['POST'])
@ai_async
def api_ai_region_compare():
    """Vergleicht 2–5 Reiseziele/Regionen für einen gewählten Monat: Wetter,
    Sicherheit, Preisniveau, beste Reisezeit, Strand/Natur, Familien-/
    Nightlife-Eignung, kurzes Fazit — als Markdown inkl. Vergleichstabelle, wie
    beim Hotelvergleich (api_ai_hotel_compare), aber mit Websuche für aktuelle
    Preis-/Sicherheitsinfos statt neuer TUI-Hotelsuche (Regionen liefert die
    TUI-API nur als {giata, label, level} ohne Wetter-/Sicherheits-/Preisdaten)."""
    if (err := A._require_api()):
        return err
    api_key, model = _ai_config('compare')
    if not api_key:
        return jsonify({'error': 'no_api_key',
                        'note': 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt'}), 400
    data = request.get_json(silent=True) or {}
    regions = [r for r in (data.get('regions') or [])
               if isinstance(r, dict) and (r.get('label') or '').strip()][:5]
    if len(regions) < 2:
        return jsonify({'error': 'invalid'}), 400
    try:
        month_num = int(data.get('month'))
        assert 1 <= month_num <= 12
    except (TypeError, ValueError, AssertionError):
        return jsonify({'error': 'invalid'}), 400
    month_label = _MONTHS_DE[month_num - 1]

    instructions = A._prompt_instructions('region_compare', _DEFAULT_REGION_COMPARE_INSTRUCTIONS)
    instr_hash = hashlib.sha1(instructions.encode('utf-8')).hexdigest()[:10]
    cache_key = (f'regcmp:{instr_hash}:' + str(month_num) + ':'
                 + '|'.join(sorted(str(r.get('giata') or (r.get('label') or '').lower())
                                    for r in regions)))
    with A._ai_cache_lock:
        cached = A._ai_summary_cache.get(cache_key)
    if cached and time.time() - cached['ts'] < A._AI_SUMMARY_TTL:
        return jsonify({'summary': cached['summary'], 'usage': cached.get('usage'),
                        'totals': _ai_usage_totals(), 'id': cached.get('id'), 'cached': True})

    prompt = _region_compare_prompt(regions, month_label, instructions)
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    # Der Bedarf waechst mit der Anzahl der Ziele: je Ziel neun Kriterien in
    # Fliesstext, dazu Tabelle und Fazit. Feste 8192 reichten dafuer nicht — bei
    # fuenf Zielen brach die Antwort nach dem dritten ab, und was fehlte, sah man
    # der Ausgabe nicht an.
    text, usage, err = A._ai_call(api_key, model, prompt,
                                max_tokens=_region_compare_max_tokens(len(regions)),
                                log_ctx=f"Regionen-Vergleich {len(regions)} Ziele ({month_label})")
    if err:
        return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    title = ' · '.join(r.get('label', '') for r in regions) + ' · ' + month_label
    aid = _save_ai_analysis('region_compare', title, model, text, usage, prompt)
    with A._ai_cache_lock:
        A._ai_summary_cache[cache_key] = {'summary': text, 'usage': usage, 'id': aid, 'ts': time.time()}
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid, 'cached': False})


def _ai_md_to_html(text: str) -> str:
    """Sehr einfacher Markdown→HTML-Renderer fürs E-Mail-Layout (Überschriften,
    Listen, Tabellen, **fett**) — spiegelt die JS-Variante `aiMdLite` im Frontend."""
    def esc(s):
        return A._esc_html(s)

    def inline(s):
        # [n](url) -> anklickbare Zitat-Nummer (Perplexity), vor **bold** wie im
        # JS-Pendant aiInline — sonst stört Fettdruck rund um eine Zitat-Klammer
        # die Link-Erkennung.
        s = re.sub(r'\[(\d+)\]\((https?://[^\s")]+)\)',
                   r'<a href="\2" style="color:#0b65d8;text-decoration:none">[\1]</a>', s)
        return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)

    def row(l):
        return [inline(c.strip()) for c in l.strip().strip('|').split('|')]

    lines = esc(text).split('\n')
    html, in_list, i = [], False, 0

    def close_list():
        nonlocal in_list
        if in_list:
            html.append('</ul>')
            in_list = False

    while i < len(lines):
        line = lines[i].strip()
        if not line:
            close_list()
            i += 1
            continue
        if line.startswith('|') and i + 1 < len(lines) \
                and re.match(r'^\|?[\s:|-]+\|?$', lines[i + 1].strip()):
            close_list()
            header = row(line)
            body_rows, j = [], i + 2
            while j < len(lines) and lines[j].strip().startswith('|'):
                body_rows.append(row(lines[j]))
                j += 1
            html.append('<table style="width:100%;border-collapse:collapse;'
                        'margin:8px 0 16px;font-size:13px"><thead><tr>'
                        + ''.join(f'<th style="text-align:left;padding:6px 8px;'
                                 f'border-bottom:1px solid #ddd;color:#777">{c}</th>'
                                 for c in header)
                        + '</tr></thead><tbody>'
                        + ''.join('<tr>' + ''.join(
                            f'<td style="padding:6px 8px;border-bottom:1px solid #eee">{c}</td>'
                            for c in r) + '</tr>' for r in body_rows)
                        + '</tbody></table>')
            i = j
            continue
        h = re.match(r'^#{1,4}\s+(.*)', line)
        b = re.match(r'^[-*]\s+(.*)', line)
        if h:
            close_list()
            html.append(f'<h3 style="margin:18px 0 6px;color:#10243e;font-size:15px">'
                        f'{inline(h.group(1))}</h3>')
        elif b:
            if not in_list:
                html.append('<ul style="margin:0;padding-left:18px;color:#333;font-size:14px">')
                in_list = True
            html.append(f'<li style="margin:4px 0">{inline(b.group(1))}</li>')
        else:
            close_list()
            html.append(f'<p style="margin:0 0 10px;color:#333;font-size:14px;'
                        f'line-height:1.45">{inline(line)}</p>')
        i += 1
    close_list()
    return ''.join(html)


@bp.route('/api/ai/email', methods=['POST'])
def api_ai_email():
    """Eine gespeicherte KI-Analyse (Fazit oder Vergleich, per ID aus `ai_analyses`)
    als HTML-Mail versenden — funktioniert für frische wie für Verlaufs-Ergebnisse,
    da beide immer eine ID haben. Empfänger optional aus dem Nextcloud-Adressbuch
    (bestehender `/api/contacts`-Autocomplete im UI)."""
    if (err := A._require_api()):
        return err
    if not A.smtp_configured():
        return jsonify({'error': 'smtp_not_configured'}), 400
    data = request.get_json(silent=True) or {}
    to = (data.get('to') or A.load_config().get('smtp_to') or '').strip()
    if not to:
        return jsonify({'error': 'no_recipient'}), 400
    aid = data.get('id')
    with A.db() as con:
        row = con.execute('SELECT * FROM ai_analyses WHERE id=?', (aid,)).fetchone() if aid else None
    if not row:
        return jsonify({'error': 'not_found'}), 404
    kind_label = 'KI-Vergleich' if row['kind'] == 'compare' else 'KI-Fazit'
    subject = f"TUIWatch — {kind_label}: {row['title']}"[:200]
    html = (
        '<div style="font-family:system-ui,Arial,sans-serif;max-width:640px;margin:0 auto">'
        f'<h2 style="color:#10243e">🤖 {kind_label}</h2>'
        f'<p style="color:#555;font-size:13px">{A._esc_html(row["title"])}</p>'
        + _ai_md_to_html(row['summary'])
        + '</div>'
    )
    try:
        A.send_email(subject, html, to)
    except Exception as e:
        A.log.error("KI-Analyse-E-Mail fehlgeschlagen: %s", e)
        return jsonify({'error': 'send_failed'}), 502
    A.log.info("KI-Analyse #%s per E-Mail an %s gesendet", aid, to)
    return jsonify({'sent': True, 'to': to})


@bp.route('/api/ai/history', methods=['GET'])
def api_ai_history():
    """Liste bisheriger KI-Fazits/-Vergleiche (neueste zuerst) für den KI-Verlauf."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        rows = con.execute(
            'SELECT id, kind, title, model, ts, substr(summary,1,160) AS preview, '
            "CASE WHEN prompt!='' THEN 1 ELSE 0 END AS has_prompt "
            'FROM ai_analyses ORDER BY id DESC LIMIT ?', (_AI_HISTORY_MAX,)).fetchall()
    return jsonify({'items': [dict(r) for r in rows]})


@bp.route('/api/ai/history/<int:aid>', methods=['GET'])
def api_ai_history_get(aid: int):
    """Vollständigen gespeicherten Analyse-Eintrag laden (fürs erneute Anzeigen)."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        row = con.execute('SELECT * FROM ai_analyses WHERE id=?', (aid,)).fetchone()
    if not row:
        return jsonify({'error': 'not_found'}), 404
    d = dict(row)
    try:
        d['usage'] = json.loads(d.get('usage') or '{}')
    except (TypeError, ValueError):
        d['usage'] = {}
    # Wer Folgefragen beantwortet, nicht zwingend der Urheber
    d['model_label'] = _ai_model_label(_followup_config(d['model'])[1]) if d.get('model') else ''
    return jsonify(d)


@bp.route('/api/ai/history/<int:aid>', methods=['DELETE'])
def api_ai_history_delete(aid: int):
    if (err := A._require_api()):
        return err
    with A.db() as con:
        con.execute('DELETE FROM ai_analyses WHERE id=?', (aid,))
    # Buchungsscore/Region-Ausblick/Fazit-Zusammenfassungen werden bis zu 6h im
    # Prozess-Speicher gecacht (unabhängig von ai_analyses) — ohne Invalidierung
    # hier würde ein erneuter Klick nach dem Löschen aus dem KI-Verlauf denselben,
    # eigentlich gelöschten Stand aus dem Cache wieder anzeigen.
    with A._ai_cache_lock:
        for cache in (A._booking_score_cache, A._region_outlook_cache, A._ai_summary_cache):
            for key in [k for k, v in cache.items() if v.get('id') == aid]:
                del cache[key]
    return jsonify({'ok': True})


# max_tokens/use_web_search je Markdown-Kind (1:1 aus den jeweiligen Original-Routen
# übernommen) — für api_ai_history_repeat unten. booking_score/region_outlook sind
# NICHT hier drin, die laufen strukturiert über _ai_score_request (eigenes, festes
# max_tokens=1024/use_web_search=True).
_AI_RETRY_MARKDOWN_CONFIG = {
    'single': {'max_tokens': 4096, 'use_web_search': True},
    'calendar_outlook': {'max_tokens': 700, 'use_web_search': False},
    'ask': {'max_tokens': 1500, 'use_web_search': True},
    'ask_general': {'max_tokens': 1800, 'use_web_search': True},
    'search_advice': {'max_tokens': 2500, 'use_web_search': True},
    'advisor': {'max_tokens': 3072, 'use_web_search': True},
    'compare': {'max_tokens': 6144, 'use_web_search': True},
    'region_compare': {'max_tokens': 8192, 'use_web_search': True},
}


@bp.route('/api/ai/history/<int:aid>/repeat', methods=['POST'])
@ai_async
def api_ai_history_repeat(aid: int):
    """Wiederholt einen gespeicherten KI-Verlaufseintrag mit gewähltem Provider —
    schickt den eingefrorenen Prompt erneut, speichert das Ergebnis als NEUEN
    Verlaufseintrag (Original bleibt unverändert erhalten). Bei kind='advisor'
    (TripPilot) fehlt in der Wiederholung die angehängte Reise-DNA-Tabelle — die wird
    deterministisch aus dem Fragebogen-Zustand berechnet, der hier nicht gespeichert
    ist, nur der fertige Prompt-Text."""
    if (err := A._require_api()):
        return err
    data = request.get_json(silent=True) or {}
    provider = data.get('provider')
    if provider not in _AI_PROVIDERS:
        return jsonify({'error': 'invalid_provider'}), 400
    with A.db() as con:
        row = con.execute('SELECT kind, title, prompt FROM ai_analyses WHERE id=?',
                          (aid,)).fetchone()
    if not row:
        return jsonify({'error': 'not_found'}), 404
    if not row['prompt']:
        return jsonify({'error': 'no_prompt',
                        'note': 'Dieser Eintrag wurde vor der Wiederholen-Funktion gespeichert.'}), 400
    api_key, model = _ai_config_for(provider)
    if not api_key:
        return jsonify({'error': 'no_api_key'}), 400
    kind, title, prompt = row['kind'], row['title'], row['prompt']
    if (preview := _prompt_preview_response(data, prompt)):
        return preview
    prompt = _resolve_prompt(data, prompt)
    if kind in ('booking_score', 'region_outlook'):
        result, usage, err = _ai_score_request(prompt, model, api_key, title)
        if err:
            return err
        text = json.dumps(result, ensure_ascii=False)
    else:
        rcfg = _AI_RETRY_MARKDOWN_CONFIG.get(kind, {'max_tokens': 2048, 'use_web_search': True})
        result = None
        text, usage, err = A._ai_call(api_key, model, prompt, max_tokens=rcfg['max_tokens'],
                                    log_ctx=title, use_web_search=rcfg['use_web_search'])
        if err:
            return err
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    new_id = _save_ai_analysis(kind, title, model, text, usage, prompt)
    out = {'usage': usage, 'totals': totals, 'id': new_id}
    out.update({'result': result} if result is not None else {'summary': text})
    return jsonify(out)


_AI_FOLLOWUP_MAX_LEN = 2000  # Zeichen — Freitext-Folgefrage, großzügiger als übliche Formfelder
_AI_FOLLOWUP_UNSUPPORTED_KINDS = ('booking_score', 'region_outlook')  # strukturiertes JSON,
                                                                       # keine Konversation


def _ai_followup_messages(row) -> list[dict]:
    """Turn-Historie für eine Folgefrage: bereits gespeicherte Konversation
    (`conversation`-Spalte, JSON-Array) fortsetzen — bei Einträgen ohne bisherige
    Folgefrage wird sie einmalig aus dem eingefrorenen `prompt`+`summary` der
    Erstantwort rekonstruiert (die beiden existieren für jeden Eintrag mit
    `has_prompt`, die Konversation selbst erst ab der ersten Folgefrage)."""
    try:
        conv = json.loads(row['conversation'] or '[]')
    except (TypeError, ValueError):
        conv = []
    if not isinstance(conv, list) or not conv:
        conv = [{"role": "user", "content": row['prompt']},
                {"role": "assistant", "content": row['summary']}]
    return conv


# Wie aiKindLabel() in app.js; nicht aufgeführte Arten (Hotel-Fazit) heißen „Fazit“.
_AI_KIND_LABELS = {
    'compare': 'Vergleich', 'ask': 'Portfolio-Frage', 'ask_general': 'Reisefrage',
    'search_advice': 'Reisezeit-Check', 'advisor': 'TripPilot',
    'region_compare': 'Regionen-Vergleich', 'calendar_outlook': 'Kalender-Analyse',
}


def _save_note(kind: str, title: str, ts: int, model: str, body: str):
    """Markdown mit Frontmatter in den Notizen-Ordner legen → fertige Route-Antwort."""
    if not A.nc_notes_configured():
        return jsonify({'error': 'not_configured'}), 400
    when = datetime.fromtimestamp(ts)
    # json.dumps: gültiger YAML-String, egal welche Sonderzeichen im Modellnamen stehen
    head = (f"---\ncreated: {when:%Y-%m-%d %H:%M}\ntags:\n  - tuiwatch\n"
            f"art: {json.dumps(kind, ensure_ascii=False)}\n"
            f"modell: {json.dumps(_ai_model_label(model) if model else '', ensure_ascii=False)}\n---\n")
    cfg = A.load_config()
    ok, detail = nextcloud.save_note(
        cfg['nc_notes_url'].strip(), cfg['nc_user'].strip(), cfg['nc_app_password'].strip(),
        f"{when:%Y-%m-%d} {kind} {title}", f"{head}{body.strip()}\n")
    if not ok:
        return jsonify({'error': 'save_failed', 'note': detail}), 502
    return jsonify({'saved': True, 'name': detail})


def _ai_note_body(row, kind: str, title: str) -> str:
    # Eintrag 0 ist der Prompt, 1 die Antwort, danach Folgefragen und ihre Antworten
    parts = [('## Frage\n\n' if m.get('role') == 'user' else '') + (m.get('content') or '')
             for m in _ai_followup_messages(row)[1:]]
    return f"# {kind}: {title}\n\n" + '\n\n'.join(p.strip() for p in parts)


@bp.route('/api/ai/history/<int:aid>/note', methods=['POST'])
def api_ai_history_note(aid: int):
    """Gespeicherte Analyse samt Folgefragen als Markdown-Notiz in den Nextcloud-Ordner
    (`nc_notes_url`, z. B. ein Obsidian-Vault) legen."""
    if (err := A._require_api()):
        return err
    with A.db() as con:
        row = con.execute('SELECT * FROM ai_analyses WHERE id=?', (aid,)).fetchone()
    if not row:
        return jsonify({'error': 'not_found'}), 404
    if row['kind'] in _AI_FOLLOWUP_UNSUPPORTED_KINDS:
        return jsonify({'error': 'unsupported_kind'}), 400
    kind = _AI_KIND_LABELS.get(row['kind'], 'Fazit')
    title = ' '.join((row['title'] or '').split())
    return _save_note(kind, title, row['ts'], row['model'], _ai_note_body(row, kind, title))


@bp.route('/api/<any(climate, guide):what>/<int:giata>/note', methods=['POST'])
def api_destination_note(what: str, giata: int):
    """Klimatabelle bzw. Reiseführer als Notiz ablegen. Den Markdown-Text schickt die
    Oberfläche mit (climateMarkdown/guideMarkdown in app.js), Ziel, Datum und Modell
    kommen aus der Datenbank."""
    if (err := A._require_api()):
        return err
    md = (request.get_json(silent=True) or {}).get('markdown')
    if not isinstance(md, str) or not md.strip() or len(md) > 200_000:
        return jsonify({'error': 'invalid'}), 400
    got = _climate_load(giata) if what == 'climate' else _guide_load(giata)
    if not got:
        return jsonify({'error': 'not_found'}), 404
    return _save_note('Klimatabelle' if what == 'climate' else 'Reiseführer',
                      got['label'], got['ts'], got.get('model') or '', md)


@bp.route('/api/ai/history/<int:aid>/followup', methods=['POST'])
@ai_async
def api_ai_history_followup(aid: int):
    """Stellt eine Folgefrage zu einem bestehenden KI-Verlaufseintrag — echte
    Konversation (bisheriger Prompt + Antwort(en) + neue Frage), anders als
    „🔁 Wiederholen“, das nur denselben alten Prompt erneut verschickt.
    Ergänzt den bestehenden Eintrag um die neue Runde (statt einen neuen Eintrag
    anzulegen, damit der KI-Verlauf nicht mit einem Eintrag pro Folgefrage
    zumüllt) und antwortet mit demselben Modell/Provider, das die ursprüngliche
    Antwort gegeben hat (nicht zwangsläufig der aktuell aktive Standard-
    Provider) — funktioniert bei allen 3 Anbietern (Claude/Gemini/Perplexity
    unterstützen alle Mehrfach-Turn-Konversationen, siehe
    `ai_client.py::_ai_request_messages`). Nicht bei strukturierten Ergebnissen
    (Buchungsscore/Region-Ausblick — reines JSON statt Fließtext, siehe
    `_AI_FOLLOWUP_UNSUPPORTED_KINDS`)."""
    if (err := A._require_api()):
        return err
    data = request.get_json(silent=True) or {}
    question = (data.get('question') or '').strip()
    if not question or len(question) > _AI_FOLLOWUP_MAX_LEN:
        return jsonify({'error': 'invalid'}), 400
    with A.db() as con:
        row = con.execute('SELECT kind, title, model, prompt, summary, conversation '
                          'FROM ai_analyses WHERE id=?', (aid,)).fetchone()
    if not row:
        return jsonify({'error': 'not_found'}), 404
    if row['kind'] in _AI_FOLLOWUP_UNSUPPORTED_KINDS:
        return jsonify({'error': 'unsupported_kind'}), 400
    if not row['prompt'] or not row['summary']:
        return jsonify({'error': 'no_prompt',
                        'note': 'Dieser Eintrag hat keine gespeicherte Konversation.'}), 400
    api_key, model = _followup_config(row['model'])
    if not api_key:
        return jsonify({'error': 'no_api_key'}), 400
    if (preview := _prompt_preview_response(data, question)):
        return preview
    question = _resolve_prompt(data, question)
    messages = _ai_followup_messages(row)
    messages.append({"role": "user", "content": question})
    rcfg = _AI_RETRY_MARKDOWN_CONFIG.get(row['kind'], {'max_tokens': 2048, 'use_web_search': True})
    text, usage, err = A._ai_call_messages(api_key, model, messages, max_tokens=rcfg['max_tokens'],
                                         log_ctx=row['title'], use_web_search=rcfg['use_web_search'])
    if err:
        return err
    messages.append({"role": "assistant", "content": text})
    usage['estimated_usd'] = _ai_call_cost(model, usage)
    totals = _record_ai_usage(model, usage)
    with A.db() as con:
        con.execute('UPDATE ai_analyses SET summary=?, model=?, usage=?, conversation=?, ts=? WHERE id=?',
                    (text, model, json.dumps(usage), json.dumps(messages, ensure_ascii=False),
                     int(time.time()), aid))
    return jsonify({'summary': text, 'usage': usage, 'totals': totals, 'id': aid})


_dest_cache: dict = {}     # parent → {parentName, items}
_airports_cache: list = []  # einmalig geladen
_contacts_cache: list = []  # Nextcloud-Adressbuch, gecacht bis ?refresh=1

