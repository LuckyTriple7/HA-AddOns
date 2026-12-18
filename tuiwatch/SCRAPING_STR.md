# STR-Flugplan — Scraping-Notizen

Pendant zu [SCRAPING.md](SCRAPING.md) und [SCRAPING_CHECK24.md](SCRAPING_CHECK24.md),
aber für den optionalen Flugplan ab Stuttgart Airport (`enable_str_flights`).
Frankfurt hat seit v0.92.0 ein eigenes, bewusst getrenntes Gegenstück mit
anderem Datenmodell: [SCRAPING_FRA.md](SCRAPING_FRA.md).

## Herkunft

Quelle ist die Flugziele-Übersicht auf `stuttgart-airport.com/de/reisende-besucher/
reiseangebote/flugziele`. Diese Website selbst ist **nicht** direkt nutzbar: sie
sitzt hinter Akamai und blockt Cloud-/Rechenzentrums-IPs pauschal per Edge-Rule
(`errors.edgesuite.net`, HTTP 403 „Access Denied") — betrifft sowohl einfache
`requests`/curl-Calls als auch echten Headless-Chromium (Playwright), beide
identisch geblockt, noch bevor die Seite überhaupt rendert. Kein JS-Challenge,
kein Cookie-Bootstrap hilft. Seit 16.12.2026 gilt das auch von der Heim-IP aus:
nur ein echter Browser kommt durch (siehe „Abflugtafel" unten).

Die Flugziel-Liste ist auf der Seite **nicht** serverseitig gerendert, sondern
wird per JavaScript aus einem separaten Backend nachgeladen — per
Netzwerk-Mitschnitt eines echten Seitenaufrufs (Browser-DevTools, Network-Tab,
Filter/Zielflughafen umgestellt, um den Request zu isolieren) gefunden.

## `GetConnections` — Flugplan-API

```
GET https://fsg-datahub.azure-api.net/legacy/Flightplan/GetConnections
    ?pagesize=9999&page=1
    &from=nullT00:00:00.000Z&till=nullT23:59:00.000Z
    &type=Departure|Arrival
    &category=&airline=
    &airport=<IATA-Code, z. B. LPA>&country=<Ländername, GROSSBUCHSTABEN, z. B. SPANIEN UND KANARISCHE INSELN>
```

- **Kein Auth-Header nötig** — kein `Ocp-Apim-Subscription-Key`, kein
  `Authorization: Bearer`, trotz Azure-API-Management-Backend (Hostname
  `*.azure-api.net`). Live verifiziert: ein nackter `curl`-Call ganz ohne
  User-Agent/Referer liefert `200 OK` mit vollem JSON.
- **Kein CORS-Preflight** im Browser beobachtet, kein Referer serverseitig
  geprüft (Browser sendet ihn automatisch mit, das ist Standardverhalten,
  keine App-Logik) — reiner `requests.get()` reproduzierbar, kein Playwright
  nötig (anders als ursprünglich für die Haupt-Website vermutet).
- `airport`/`country` sind reine Filter-Query-Parameter — leer gelassen
  (`airport=&country=`) liefert die **komplette** Flugplan-Tabelle
  (`TotalItems: 2060` für `type=Departure`, live gemessen). `pagesize=9999`
  reicht, um alles in einer Seite zu bekommen (`TotalPages: 1`).
- `type=Arrival` liefert dieselbe Struktur für ankommende statt abgehende
  Flüge (z. B. 22 Einträge für `airport=LPA`).
- Response-Header: `Content-Type: application/json; charset=utf-8`,
  `Cache-Control: max-age=60`, `Server: Microsoft-IIS/10.0`.

Antwortform (gekürzt):

```json
{
  "CurrentPage": 1, "TotalPages": 1, "TotalItems": 21, "ItemsPerPage": 9999,
  "Items": [
    {
      "Type": "Departure", "Category": "Default",
      "Airline": {"Code": "EW", "Name": "EUROWINGS"},
      "FlightName": "2262",
      "Airport": {"Code": "LPA", "Name": "GRAN CANARIA",
                  "Country": "SPANIEN UND KANARISCHE INSELN",
                  "Latitude": null, "Longitude": null, "Altitude": null},
      "Weekdays": {"Monday": false, "Tuesday": false, "Wednesday": false,
                   "Thursday": false, "Friday": false, "Saturday": true, "Sunday": false},
      "Departure": "06:10", "Arrival": "09:45", "Via": null,
      "DateFrom": "2026-10-31T00:00:00", "DateTill": "2027-03-27T00:00:00"
    }
  ]
}
```

Ein `Items`-Eintrag = **eine Zeile im Saisonfahrplan**, nicht eine einzelne
Flugbewegung: `Weekdays` gibt an, an welchen Wochentagen der Flug im Zeitraum
`DateFrom`–`DateTill` verkehrt. Derselbe Zielflughafen taucht deshalb oft
mehrfach auf (unterschiedliche Wochentage/Saisonabschnitte je eigener Zeile).
`Via` ist bei Direktflügen `null`; bei Flügen mit Zwischenstopp **kein**
Code-String, sondern ein volles Airport-Objekt wie `Airport` selbst
(`{"Code": "LPA", "Name": "GRAN CANARIA", "Country": "...", ...}`) — live
verifiziert (7 von 4119 Einträgen im Gesamtdatensatz, u. a. Zwischenstopp
LPA). Ungeprüft durchgereicht crashte das Frontend beim Rendern (`esc()`
erwartet einen String, siehe Bugreport unten) — `str_flights_client.py`
extrahiert deshalb nur `Via.Code`.

## Client-Implementierung (`str_flights_client.py`)

- Holt beim ersten Aufruf **einmal** die komplette Liste (`Departure` +
  `Arrival`, ungefiltert) und hält sie 6 h im Prozess-Speicher (`_CACHE_TTL`).
  Alle Suchen (`search_connections()`) filtern danach rein clientseitig
  (Python) über den Cache — kein wiederholter Request ans Flughafen-Backend
  pro Tastenanschlag in der UI.
- Bei Fehlschlag beim Nachladen wird der letzte gültige Cache-Stand weiter
  ausgeliefert statt eines leeren Ergebnisses (Fail-Soft, analog anderen
  Cache-Stellen im Add-on).
- Suche matched Zielflughafen-Code, -Name **und** Land als ein
  Substring-Feld (z. B. „Spanien" findet auch „GRAN CANARIA" über das
  `Country`-Feld) — kein separates Autocomplete-API wie bei Check24 nötig,
  da die komplette Liste bereits lokal vorliegt.

## Abflugtafel (Flugzeugtyp) — nicht nutzbar

`GetConnections` liefert keinen Flugzeugtyp. Die Tafel unter
`/de/reisende-besucher/fliegen/ankunft-abflug` hätte ihn (Spalte „Flugzeugtyp",
IATA-Code wie `295`, Zelle `.flights-table__cell-aircraft`). Sie ist serverseitig
gerendertes HTML (heute, morgen, frühere Flüge), ohne eigenen JSON-Endpunkt.

Geprüft am 16.12.2026 von einer Heim-IP: `requests` (mit und ohne Browser-Header)
und Headless-Chromium über Playwright bekommen beide **HTTP 403** von Akamai. Nur
ein echter Browser kommt durch. Damit ist das kein IP-Block mehr, sondern
Bot-Erkennung; ein Sammler wie bei VIE (vie_flights_client.py) ist deshalb nicht
gebaut worden.

Ein Netzwerk-Mitschnitt im echten Browser (Claude in Chrome) fand keine
JSON-API: Tag- und Suchfilter arbeiten nur im Browser, Anfragen an `fsg-datahub`
gibt es auf der Tafel nicht. Die einzigen Nachlade-Pfade,
`/de/ajax/flights-table/next-flights?flightDirection=departure&limit=20` (höchstens
20 Flüge ab jetzt, HTML-Fragment mit Typ) und `/de/ajax/info-widget/flights-last-update`,
bekommen ohne Browser ebenfalls 403.

**Lösung seit 0.141.0:** Typ je Flugnummer statt je Flughafen. Die Flugseite
`https://airportinfo.live/de/flug/<iata-flugnummer>` (z. B. `x32168`) ist ohne Browser
abrufbar (robots.txt erlaubt `/de/flug/`) und enthält den Satz „Beim Flugzeugtyp handelt
es sich um eine Boeing 737-86J B738 von TUI fly." `str_flights_client.lookup_aircraft()`
liest Typ und ICAO-Code daraus (12 h Cache) und dient auch MUC und FKB über
`/api/seatmap?fn=`. Gilt nur für Flüge, die gerade im Umlauf sind; sonst fehlt der Satz.

## Risiko-Hinweis

Offener, unauthentifizierter Endpoint eines Drittanbieters (Flughafen
Stuttgart GmbH, nicht offiziell als öffentliches API dokumentiert) —
Wartungsrisiko bei Layout-/Backend-Änderungen wie bei TUI/Check24, aber kein
Anti-Bot-Umgehungsrisiko (kein Playwright, kein Browser-Fingerprinting nötig).
`enable_str_flights` bleibt trotzdem Opt-in (Default aus). Reine
Flugplan-Daten (Linienflüge), **keine** Pauschalreise-Preise — unabhängig von
TUI/Check24-Angeboten, keine Verknüpfung zu einzelnen Reisen.
