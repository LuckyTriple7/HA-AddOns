# VIE-Flugtafel — Scraping-Notizen

Pendant zu [SCRAPING_STR.md](SCRAPING_STR.md), [SCRAPING_FRA.md](SCRAPING_FRA.md),
[SCRAPING_MUC.md](SCRAPING_MUC.md) und [SCRAPING_FKB.md](SCRAPING_FKB.md), für den
optionalen Flugplan ab/nach Wien-Schwechat (VIE, `enable_vie_flights`). Code:
[vie_flights_client.py](vie_flights_client.py).

## Herkunft

Wien veröffentlicht **keinen Saisonflugplan**: keine Flugplan-Seite, kein PDF, keine
Zielliste. `/flugplan` und ähnliche Pfade leiten auf `/passagiere` um (Stand 16.12.2026).
Es gibt nur die Abflug-/Ankunftstafel unter `/passagiere/ankunft__abflug/abfluege`.

Die Seite (CMS „JArt", `<base href="/jart/prj3/va/">`) rendert die Tafel per
Handlebars im Browser. Die Daten holt `resources/_main/main.js` in `$.flugdaten`
über `$.jartJSonFile.open(...)` aus zwei statischen JSON-Dateien. Kein Auth, kein
Cookie, kein Referer nötig; ein nackter `requests.get` liefert 200.

## Endpunkte

```
GET https://viennaairport.com/jart/prj3/va/data/flights/out.json   (Abflüge, ~300 KB)
GET https://viennaairport.com/jart/prj3/va/data/flights/inc.json   (Ankünfte, ~260 KB)
```

Antwort: `{"monitor": {"type": …, "sendDate": …, "stale": …, "departure": [ … ]}}`.
**Die Liste heißt in beiden Dateien `departure`**, auch bei den Ankünften. Der Client
nimmt deshalb die erste Liste unter `monitor`, statt auf den Namen zu bauen.

Ein Eintrag (gekürzt):

```json
{"fn": "FR 689", "schedule": "2026-12-16T06:00:00.000",
 "scheduledatetime": "2026-12-16T05:00:00Z",
 "status": {"code": "AIR", "description": "airborne"},
 "codeshares": [{"fn": "LH 6397", "airline": "Lufthansa"}],
 "aircraft": {"type": "320", "description": "Airbus 320"},
 "airline": {"name": "Ryanair", "iataCode": "FR", "icaoCode": "RYR"},
 "destinations": [{"name": "Madrid Barajas Airport", "nameDE": "Madrid", "iataCode": "MAD",
                   "city": {"nameDE": "Madrid", "country": {"nameDE": "Spanien"}}}]}
```

- `schedule` ist **Ortszeit Wien** ohne Zone, `scheduledatetime` UTC. Genutzt wird
  `schedule` (Datum + HH:MM), weil der Wochentag in Ortszeit zählt.
- Ankünfte tragen `origins` statt `destinations`, dazu `belt` statt `gate`/`checkin`.
- `destinations`/`origins` hat bei Flügen mit Zwischenlandung zwei Einträge. Der
  Client nimmt jeden als eigenes Ziel.
- Statuscodes live gesehen: `PLN`, `AIR`, `BLO`, `CLS`, `DEL`, `CNX` (gestrichen),
  bei Ankünften `EST`, `BLI`, `APP`, `LDG`. Nur `CNX` wird verworfen.
- Etwa 60 % der Einträge haben Codeshares. Gespeichert wird nur die operierende
  Flugnummer `fn`.
- Frachtflüge (UPS, …) stehen mit auf der Tafel und werden nicht gefiltert.

## Horizont und Sammeln

Die Tafel reicht vom laufenden Tag bis etwa 24 Stunden voraus (live: 267 Abflüge am
16.12., 85 am 17.12. bis 10:05). Einen Datumsparameter gibt es nicht. Der Client
ruft alle sechs Stunden ab und merkt sich jede Beobachtung
(`Datum|Richtung|Flugnummer|IATA`) in `/data/vie_board_flights.json`, 14 Tage lang
(`ROLLING_DAYS`). Daraus entsteht je Richtung, Flugnummer, Ziel und Uhrzeit eine Zeile
mit Wochentagsraster in der Zeilenform von `fkb_flights_client`. `date_from`/`date_till`
sind der beobachtete Zeitraum, keine amtliche Gültigkeit.

## Wartung

Bricht der Abruf, zuerst prüfen, ob `main.js` noch `data/flights/out.json` lädt:

```
curl -s https://viennaairport.com/jart/prj3/va/resources/_main/main.js | grep -o 'data/flights/[a-z]*\.json'
```
