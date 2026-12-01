# CrowdPanel

A web interface for a running CrowdSec installation: see who is banned, ban an
address by hand, lift a ban that was set by mistake, browse alerts and look up a
single IP address — everything that would otherwise need `cscli` on the command
line.

CrowdPanel does not ship CrowdSec itself. It expects an existing installation,
for example the CrowdSec add-on, and talks to its Local API.

---

## What CrowdPanel does — and what it does not

Everything runs through the CrowdSec Local API (LAPI). That covers:

- list, filter and lift active decisions
- create new decisions: a single IP, a CIDR range, a whole country or a whole
  network (AS)
- browse alerts from the last hours to weeks, with their events and source
- look up an IP address: active decisions, alert history, allowlist hits
- view allowlists

What `cscli bouncers list`, `cscli machines list` and `cscli hub list` show is
not available through the LAPI. Those commands read CrowdSec's local database and
configuration directory. For that, CrowdPanel mounts the Home Assistant
configuration directory **read-only** and reports sensors through the Core API
(see [Security](#security)). If you would rather not grant these permissions, use
**CrowdPanel Lite**. Home Assistant's own ban list `ip_bans.yaml` is left out; it
is only read when Home Assistant starts and has nothing to do with CrowdSec.

---

## Setup

### Step 1 — create a machine account in CrowdSec

CrowdPanel signs in to the LAPI the same way `cscli` does: as a **machine**. A
bouncer key is not enough — bouncers may only read decisions, not create or
delete them.

First find the name of the CrowdSec container:

```sh
docker ps --format '{{.Names}}' | grep -i crowdsec
```

Then create the account. `CFG` points at the CrowdSec add-on's config file:

```sh
CS=app_xxxxxxxx_crowdsec
CFG=/config/.storage/crowdsec/config/config.yaml
PW=$(openssl rand -hex 22)
docker exec $CS cscli -c $CFG machines add crowdpanel --password "$PW" -f -
echo "$PW"
```

> **The `-c $CFG` is mandatory.** Without it `cscli` writes to `/etc/crowdsec`,
> which is a different, empty database. The account would be created there, the
> running LAPI would never know about it, and CrowdPanel would get an
> "auth_failed" despite a correct password.

> **The `-f -` is mandatory too, and `--force` is the wrong answer.** Without
> `-f`, `cscli` wants to write the new credentials to
> `local_api_credentials.yaml` and stops because that file already exists. That
> file is how CrowdSec itself signs in to its own LAPI — overwriting it with
> `--force` points the local agent at the new account and breaks log processing.
> `-f -` prints the credentials to standard output instead and leaves the file
> alone.

`openssl rand -hex 22` produces 44 characters without `+`, `/` or `=`, so nothing
gets lost when copying.

Check that the account arrived:

```sh
docker exec $CS cscli -c $CFG machines list
```

`crowdpanel` must show up with a tick under "Validated".

### Step 2 — find the LAPI address

`http://127.0.0.1:8080` only works if CrowdSec publishes its ports on the host.
When CrowdSec runs as an add-on in its own container, its **hostname** is the
right address:

```sh
docker inspect -f '{{.Config.Hostname}}' $CS
```

The result looks like `424ccef4-crowdsec`, making the LAPI
`http://424ccef4-crowdsec:8080`. The leading part is the add-on repository's id
and differs between installations — read the real value instead of copying this
one.

> **Do not enter an IP address.** The container IP (`172.30.33.x`, found with
> `docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' $CS`)
> only works until the next restart. Docker hands out a new one on every start,
> and restarting Home Assistant restarts every add-on container. After that
> `lapi_url` points nowhere and CrowdPanel reports "LAPI cannot be reached". The
> hostname stays stable.

### Step 3 — set the options

| Option | Value |
|---|---|
| `lapi_url` | `http://424ccef4-crowdsec:8080` |
| `machine_id` | `crowdpanel` |
| `machine_password` | the password from step 1 |
| `password` | your own password instead of `changeme123` |

Start the add-on. The log then says:

```
[INFO] CrowdSec LAPI reachable at http://424ccef4-crowdsec:8080 (7 ms)
```

If a warning shows up instead, the [troubleshooting](#troubleshooting) table helps.

---

## Access and sign-in

CrowdPanel is reachable two ways, with different protection:

**Through the Home Assistant sidebar (Ingress).** Home Assistant has already
signed the user in before the request even reaches the add-on, so CrowdPanel does
not ask for a username and password again.

**Through the direct port 17797.** Here CrowdPanel signs you in itself, using
`username` and `password` from the options. After five failed attempts within ten
minutes, signing in is blocked for 15 minutes.

### Two-factor sign-in

Under *Settings* a second factor can be switched on for the direct port (TOTP,
like any authenticator app).

1. press *Enable* — a QR code appears
2. scan it with your authenticator app, or type the secret in by hand
3. enter the code it shows and confirm
4. write down the ten backup codes — they are shown **this one time only**

The QR code is generated inside the add-on. The secret never leaves the server and
is never sent to a third-party service.

Each backup code works exactly once. At sign-in a backup code can be entered
instead of the time-based code. "Trust this device for 30 days" skips the second
step on that browser; the cookie set for it is signed.

Through Ingress the second factor has no effect — there Home Assistant signs you in.

---

## The tabs

### Overview

Number of active decisions, detections of the last 24 hours, blocklist updates,
the split by type, origin, country and scenario.

Like the CrowdSec console, the **Active decisions** tile counts only this
instance's own decisions (origin `crowdsec` and `cscli`). Entries from subscribed
blocklists are shown in small print below — otherwise they make up 99 % of the
number and hide what this instance blocked itself.

Plus two displays that show a trend instead of a snapshot:

**History** — one bar per day over the period from `history_days` (seven by
default). The bright part is detections, the grey one blocklist updates. "134
detections in 24 hours" says nothing on its own; only next to the previous days
does it become visible whether something is building up. With the
[alert archive](#alert-archive) the history reaches as far back as
`history_days` allows — without it, only as far as CrowdSec keeps its alerts.

**Bouncers** — who fetches the decisions and when they last did. That is the most
important operational question there is: a bouncer that has not pulled for
minutes is not enforcing anything either. If the last pull is more than ten
minutes ago, or the account is revoked, the row turns red. Machines live under
*Settings* for space reasons.

Both are read from CrowdSec's SQLite file, by default `data/crowdsec.db` next to
the configuration directory; other paths via `crowdsec_db`. It is opened
read-only, and only name, type, version, address and timestamps are served —
**keys and passwords never leave the server**, those columns are not even read.

If the database is not found, the rest of the overview is unaffected.

### Attack map

The overview carries a world map with one dot per source address of the last 24
hours. Dot size follows the number of detections; hovering shows address,
country, network and the most frequent scenario. A click jumps to the alert list
filtered on that address.

The dots come from real coordinates. CrowdSec carries `latitude` and `longitude`
in every alert, filled in by the parser **`crowdsecurity/geoip-enrich`** in stage
`s02-enrich`. Without it the map stays empty and says so:

```sh
docker exec $CS cscli -c $CFG parsers install crowdsecurity/geoip-enrich
```

It is a **parser**, not a collection — `collections install` answers with
`can't find … in collections`.

Then restart CrowdSec. Alerts that already exist do not gain coordinates
retroactively — the map fills up with detections arriving afterwards.

What never reaches the map:

- **Blocklist synchronisations.** A single sync brings tens of thousands of
  entries with no location and would bury everything else.
- **Coordinates `0/0`.** CrowdSec writes those when the enrichment found
  nothing. A dot in the Gulf of Guinea would be an invention.
- **More than 400 addresses.** Beyond that the list is cut by detection count;
  the footer then states how many are shown.

**Zoom and pan.** The mouse wheel or a two-finger gesture magnifies up to
sixteen times, dragging moves the view, a double-click or the `⟲` button resets
it. The dots keep their size while doing so — they stand for the number of
detections, not for the zoom level. The chosen view survives the automatic
refresh: whoever zoomed in on Sao Paulo does not get the whole world back every
thirty seconds. Zooming happens around the mouse pointer, and dragging stops at
the edge of the map.

A dot measures three to six pixels depending on the number of detections. So it
can still be hit, a transparent target of twenty-two pixels sits on top of it —
measured in pixels, not in map units, so it is the same size on a phone as on a
desktop and at every zoom level. The dot lights up as soon as the pointer is on
it.

**Your own location.** With `server_lat` and `server_lon` set, CrowdPanel draws
a blue dot with a ring at that spot — the reference point all those red dots aim
at. `server_label` names it in the tooltip and in the footer, for example `Home`
or `Falkenstein data centre`. The coordinates come from the configuration and
are never looked up: your public address does not travel to some third-party geo
service just so a dot can sit on the map. Two decimal places locate a place to
about a kilometre; anyone wanting to give away less rounds coarsely.

Both fields default to `0`, and `0/0` counts — as it does for alerts — as “not
filled in”: as long as nothing is entered there, the dot stays away. Coordinates
for your own place come from any map on the web; in Home Assistant they sit
under *Settings → System → General* next to the location.

The outlines ship as `static/world.svg`, generated from Natural Earth 1:110m
(public domain, see [LICENSE.md](LICENSE.md)). Nothing is fetched from the
internet. The projection is Web Mercator — the same one every online map uses,
and therefore the one the eye expects. The conversion still fits on one line, so
the map needs no mapping library; the same formula lives in the generator script
and in the front-end.

### Decisions

The table shows every active decision with value, scope, type, scenario, origin,
country, network and remaining time.

- **Search** filters the listed rows by value, scenario, country and network.
- **Scope**, **type** and **origin** are passed straight to the LAPI.
- **Unban** lifts exactly that one decision.
- **Lift all filtered** lifts exactly the listed rows, one after another. It never
  deletes more than what is on screen — on purpose, so a filter cannot
  accidentally take half the ban list with it. Above 200 entries CrowdPanel
  declines and asks for a narrower filter.

Clicking a column heading sorts; a second click reverses it. On narrow screens
scope, scenario, origin and network drop out so that value, type, country,
remaining time and the button stay readable without sideways scrolling.

The table shows at most as many rows as `page_size` allows, with the full count
next to it. That is not pedantry: subscribe to the community blocklists and you
quickly reach 30,000 active decisions, which do not all belong in one table.
**Origin** sorts that out at once — `crowdsec` are the attacks this instance
detected itself, `cscli` the ones created by hand, `CAPI` and `lists` come from
outside.

> Unbanning has two routes with different reach. The button in the row uses the
> decision id and hits exactly that one entry. Unbanning by IP instead also lifts
> a covering range — that is CrowdSec's own behaviour, identical to
> `cscli decisions delete --ip`.
>
> For **country** and **network (AS)** there is no bulk filter; the LAPI offers
> none. Those decisions can only be lifted from the row.

### New ban

| Scope | Value | Example |
|---|---|---|
| `Ip` | a single address | `198.51.100.7` |
| `Range` | a CIDR range | `198.51.100.0/24` |
| `Country` | two-letter country code | `CN` |
| `AS` | network number without prefix | `64500` |

**Type** is `ban` (block) or `captcha` (show a captcha first). `captcha` only does
something if the bouncer has a captcha configured — in NPMplus for example through
`crowdsec_captcha_provider`. Without that setup, `captcha` does nothing at all.

**Duration** comes from the list or is typed in freely, in Go format: `30m`, `4h`,
`1h30m`, `168h`. CrowdSec has no unlimited ban; the longest preset is one year
(`8760h`).

**Reason** becomes the alert message and shows up in the alert list later.

> Decisions are created with origin `cscli`, not with an origin of their own.
> Bouncers and the CrowdSec console filter on known origins, and an unknown one
> could be silently ignored. That the decision came from CrowdPanel is recorded in
> the scenario text instead: `manual 'ban' from 'crowdpanel'`.

### Alerts

What CrowdSec detected, whether or not it turned into a decision.

The **view** filter decides how the list is built:

- **single** — one row per alert, in chronological order
- **by IP** — one row per source IP as in the CrowdSec console: number of alerts
  and time span of the session, the scenarios with hit counts (`42x vpatch-env-access`),
  country, network, last occurrence and the active decisions of that address
  (clicking "Active: n" opens them in the Decisions tab). Clicking the row expands
  the single alerts, each with its own **Details** button
- **by scenario** — one row per pattern, with the addresses involved and their hit
  counts; expandable as well

Grouping is usually what you want. Out of a hundred single rows it becomes visible
that forty-eight of them come from the same address and trigger three different
attack patterns — that is how a real attacker is told apart from a false positive,
which keeps reporting the same one scenario.

Every row with a source address carries a **Ban** button. It only asks for duration
and reason, so the address never has to be typed out.

The **kind** filter starts on "detections only". The reason: CrowdSec also
reports every refresh of a subscribed blocklist as an alert — scenario
`update : +15000/-0 IPs`, no events, 15,000 decisions attached. That is not an
attack but a sync, and among real detections it is only noise. They stay
reachable through "blocklist updates only" or "everything", and carry a
*blocklist* tag in the table. The overview counts the two separately. *Details*
fetches the full alert with its first 20 events and their fields — that is where
you see which log line triggered the alert.

### Alerts cannot be deleted

CrowdSec only allows deleting alerts from a trusted address — by default
`127.0.0.1`, meaning from inside the CrowdSec container. Over the LAPI it answers
"access forbidden from this IP". CrowdPanel therefore does not offer it. To clean
up, do it where it is allowed:

```sh
docker exec $CS cscli -c $CFG alerts list --origin cscli
docker exec $CS cscli -c $CFG alerts delete --origin cscli
```

Lifting a decision never deletes its alert, by the way — the alert is the record
that something happened, the decision is only what followed from it.

### Check IP

One field for an address or a range. The result: every active decision for it, the
alert history, and whether the address is on an allowlist.

That includes decisions which merely cover the address — a banned range it falls
inside. The LAPI only matches literally, so CrowdPanel runs the containment test
itself; the result matches what `cscli decisions list --ip` shows.

The allowlist part matters: if an address is on an allowlist, **no** decision
applies to it — not even one just created by hand.

### Allowlists

This tab shows two things that are easily confused in CrowdSec.

**Allowlists** live in the CrowdSec database and prevent the decision: an alert
is raised, but no decision applies. They take effect at once for every bouncer.
The LAPI only hands them out — creating and changing them is `cscli allowlists`
only, the API offers no route for it.

**Whitelists** are parser files and act one step earlier, while the log line is
being read. A line from a listed address raises no alert at all. CrowdPanel reads
the YAML files straight from
`/homeassistant/.storage/crowdsec/config/parsers/s02-enrich` and shows them in
full, with their modification date. If they live elsewhere, the `whitelist_dir`
option points at them.

Both are display only. For the whitelists, the Home Assistant configuration
directory is mapped into the add-on **read-only**; CrowdPanel writes nothing
there and could not. Symlinks leading out of the directory are skipped, and files
over 256 KB are not shown.

How often a whitelist actually applied is not in the files but in the metrics:

```sh
docker exec $CS cscli -c $CFG metrics | grep -A15 -i whitelist
```

The "Whitelisted" column is the interesting one: it counts the lines really
dropped, not how often the rule was merely evaluated.

---

## How this fits with the other pieces

CrowdSec has three parts, and CrowdPanel sits exactly in the middle:

| Part | Job | Who does it |
|---|---|---|
| Input | read logs and detect attacks | CrowdSec add-on (acquisition) |
| Decision | manage and serve decisions | CrowdSec engine with LAPI |
| Output | enforce decisions | bouncers, for example inside NPMplus |

CrowdPanel talks to the middle only. It replaces no bouncer and reads no logs — it
only changes which decisions the middle holds. The bouncer picks the change up at
its next pull, usually within seconds.

**About country blocking in NPMplus:** the `geo_mode` filter there works inside
nginx and acts one layer earlier, before CrowdSec sees anything. Banning a country
through CrowdPanel is a different thing: that decision applies to **every** bouncer
attached to the same LAPI. Both at once is possible but usually unnecessary — for a
permanently blocked country the nginx route is cheaper, for a quick ban that takes
effect everywhere the CrowdPanel route is better.

---

### Hub

Shows what CrowdSec has loaded: collections, parsers, postoverflows, scenarios,
AppSec configs and rules, each marked as coming from the hub or from you. Parsers
and postoverflows are broken down by stage.

This is read from the CrowdSec configuration directory, by default
`/homeassistant/.storage/crowdsec/config`; if it lives elsewhere, the
`crowdsec_dir` option points at it. Hub items there are symlinks into a directory
inside the CrowdSec container — CrowdPanel cannot reach the target and therefore
takes the name from the link itself.

**Versions and update hints are deliberately absent.** `cscli` derives them by
hashing each file and looking it up in the hub index, and that index also lives
inside the container. For the green ticks and `update-available`, keep using:

```sh
docker exec $CS cscli -c $CFG hub list
docker exec $CS cscli -c $CFG hub upgrade
```

---

### Metrics

CrowdSec keeps its own counters on everything passing through it, served in the
Prometheus text format — the very source `cscli metrics` builds its tables from.
This tab shows the same in the browser:

| Table | Answers |
|---|---|
| Data sources | Are log lines arriving at all, and how many does CrowdSec fail to parse? |
| Parsers | Which parser fires, which one runs dry? |
| Scenarios | Which scenario actually triggers, which one is merely loaded? |
| Whitelists | How often did an exception apply — and for what reason? |
| LAPI routes / per machine / per bouncer | Who asks how often, and does a bouncer receive any decisions at all? |
| AppSec | Requests and blocks per engine, plus the rules that hit |
| Active decisions / Alerts | CrowdSec's own count, broken down by reason, origin and action |
| Timings | Average parsing, bucket and LAPI time in milliseconds |
| Caches | Size of the internal caches |

All counters run since CrowdSec started and reset to zero on a restart. They are
totals, not rates.

**The counters have to be opened up first.** By default CrowdSec listens on
`127.0.0.1` only, so inside its own container. CrowdPanel runs in a different one
and cannot reach it that way.

This is **not an add-on option** — Prometheus does not appear in the CrowdSec
add-on's options at all. The setting lives in CrowdSec's own `config.yaml` under
`/config/.storage/crowdsec/config/config.yaml`. The section is already there;
only one line changes:

```yaml
prometheus:
  enabled: true
  level: full
  listen_addr: 0.0.0.0   # ← instead of 127.0.0.1
  listen_port: 6060
```

The easiest way is the **CrowdSec add-on's web terminal**, where `yq` is already
installed:

```sh
yq eval -i '.prometheus.listen_addr = "0.0.0.0"'   /config/.storage/crowdsec/config/config.yaml
```

Then restart the CrowdSec add-on and check from the same terminal:

```sh
curl -s localhost:6060/metrics | head -5
```

The file survives: the add-on copies it into the configuration directory on the
very first start only, later starts leave it alone. The single file rewritten on
every start is `acquis.yaml`.

Port 6060 does **not** have to be published to the host. CrowdPanel talks to the
container over the Docker network, just like it does with the LAPI on 8080 — all
that is needed is CrowdSec listening on every address.

Without further configuration CrowdPanel uses the host from `lapi_url` on port
6060; if the endpoint lives elsewhere, put the full address into
`prometheus_url` (`http://…:6060` or `http://…/metrics` directly).

While nothing is reachable the tab stays visible and explains exactly this step
instead of just sitting empty.

## Home Assistant sensors

With `ha_sensors` on (the default), CrowdPanel reports these entities to Home
Assistant:

| Entity | Meaning |
|---|---|
| `sensor.crowdpanel_decisions` | all active decisions, subscribed blocklists included |
| `sensor.crowdpanel_decisions_local` | only origins `crowdsec` and `cscli` — what this instance detected itself, plus what you created by hand |
| `sensor.crowdpanel_alerts_24h` | detections of the last 24 hours, blocklist refreshes excluded |
| `binary_sensor.crowdpanel_lapi` | whether the LAPI is reachable |
| `sensor.crowdpanel_bouncers` | number of real bouncers (derived child entries and revoked ones excluded) |
| `sensor.crowdpanel_bouncers_stale` | how many of them stopped pulling; the `bouncers` attribute names them |
| `sensor.crowdpanel_bouncer_<name>` | one per bouncer, the state is the time of its last pull (`device_class: timestamp`) |
| `binary_sensor.crowdpanel_bouncer_<name>` | the same bouncer as a problem entity: `on` when it stopped pulling (`device_class: problem`) |
| `binary_sensor.crowdpanel_bouncers` | `on` as soon as any bouncer stopped pulling |

Every bouncer appears twice: once as a timestamp for display ("8 seconds ago")
and once as a binary sensor with `device_class: problem`. The second one is the
one for automations — Home Assistant surfaces it as a problem on its own, and a
trigger on `to: 'on'` needs no date arithmetic in a template.
`binary_sensor.crowdpanel_bouncers` folds them all into one alert.

The bouncer sensors answer whether the decisions are still being enforced at all.
A bouncer that has not pulled for more than 10 minutes counts as silently gone:
its `stale` attribute turns `true` and it is counted in
`sensor.crowdpanel_bouncers_stale`. A bouncer that stops pulling reports nothing
by itself — without a sensor nobody notices. The entity name comes from the
bouncer name, so `firewall-bouncer` becomes
`sensor.crowdpanel_bouncer_firewall_bouncer`. Derived child entries
(`derived: true`) get an entity too, but never count as gone — for them an old
timestamp is normal. When a bouncer disappears from CrowdSec, CrowdPanel removes
its entity on the next round.

Since the bouncers come from the CrowdSec database, these sensors need a readable
path to `crowdsec.db` — the same one the overview uses (see `crowdsec_db`). With
none reachable they are quietly skipped.

The second one is the interesting one. The total swings by thousands with every
blocklist refresh and says nothing about your situation; the local decisions are a
small, meaningful number. An automation that reports a sudden rise belongs on that
sensor.

`ha_sensor_interval` controls the period (default 300 seconds). Every update queries
the LAPI, so with very many decisions a larger value is worth it.

If Home Assistant rejects the sensors, it is logged **once** in the add-on log — not
again after that, so a misconfiguration cannot flood the log.

## Options

| Option | Default | Meaning |
|---|---|---|
| `username` | `admin` | username for the direct port |
| `password` | `changeme123` | password for the direct port — change it |
| `session_hours` | `24` | how long a sign-in stays valid, in hours |
| `lapi_url` | `http://127.0.0.1:8080` | address of the CrowdSec LAPI |
| `machine_id` | empty | name of the machine account |
| `machine_password` | empty | password of the machine account |
| `lapi_tls_verify` | `true` | verify the TLS certificate; only turn off for self-signed `https` |
| `prometheus_url` | empty | address of the CrowdSec metrics; empty means the host from `lapi_url` on port 6060 |
| `default_ban_duration` | `4h` | preselected duration in the form |
| `refresh_interval` | `30` | seconds between automatic refreshes, `0` turns it off |
| `page_size` | `100` | how many rows the tables show at most |
| `whitelist_dir` | empty | whitelist parser directory, only if auto-detection fails |
| `crowdsec_dir` | empty | CrowdSec configuration directory, only if auto-detection fails |
| `crowdsec_db` | empty | CrowdSec database, only if auto-detection fails |
| `history_days` | `7` | how many days the history covers (up to 3650 with the archive) |
| `archive_enabled` | `true` | keep the alert archive at `/data/alerts.db` |
| `archive_days` | `365` | how long the archive keeps detections, `0` = unlimited |
| `archive_backfill_days` | `30` | how far back the very first sync reaches |
| `archive_interval` | `300` | seconds between two syncs with the LAPI |
| `server_lat` | `0` | latitude of your own location for the dot on the map, `0/0` means “not filled in” |
| `server_lon` | `0` | longitude of your own location, only effective together with `server_lat` |
| `server_label` | empty | label for that dot, otherwise "This server" |
| `ha_sensors` | `true` | report sensors to Home Assistant |
| `ha_sensor_interval` | `300` | seconds between two sensor updates |
| `verbose_log` | `false` | extra lines in the log |

---

## Alert archive

CrowdSec clears out its database after a few weeks. What disappears there cannot
be fetched from the LAPI any more — up to version 0.5.6 it was gone from
CrowdPanel as well. The archive therefore writes every detection once into its
own SQLite file at `/data/alerts.db` and answers the questions about the past
itself.

**What comes from the archive:** history, attack map, the alert list (for
“detections") and the history of an address under *Check IP*. Each of these
answers names its origin in the JSON field `source` — `archive` or `lapi`.

**What still comes live from the LAPI:** active decisions, the overview figures,
bouncers, allowlists, hub and metrics. That is the current state, and it belongs
where it is made.

**What the archive stores:** one row per detection with timestamp, scenario,
address, country, AS name, coordinates, event count. Of a blocklist
synchronisation only the id and the timestamp remain — enough for the second bar
in the history. Its ten thousand decisions would be the reason the file grows,
and say nothing.

A row is about 200 bytes. At fifty detections a day that is three megabytes a
year; at a thousand a day, about seventy. `archive_days` caps the retention,
one year by default, `0` removes the cap.

**How it is filled:** a background thread asks the LAPI every
`archive_interval` seconds (300 by default) for everything since the newest
known alert, with two hours of overlap. Duplicates fall away over the alert id.

On the very first run the query reaches back `archive_backfill_days` days (30 by
default). The LAPI never returns more than a thousand alerts in one answer,
though — so the first run picks up at most the thousand newest. Whatever
CrowdSec has already forgotten by then cannot be recovered anyway. From then on
nothing is lost as long as the add-on runs.

**When it does not work:** if the file cannot be created — full disk, missing
permissions — the add-on logs a warning and keeps answering from the LAPI. The
same goes for `archive_enabled: false`. In both cases the interface looks like
it did before, only the history does not reach further back than CrowdSec's own
retention.

The state of the archive is shown on the *Settings* tab: row count, oldest and
newest entry, last sync, file size, retention.

**Backup:** `/data/alerts.db` does not belong in a backup. Its content is
observation, not configuration — if the file is lost the archive rebuilds
itself, and what is gone is the past, not a feature. Anyone who wants to keep
the history anyway backs up the three files `alerts.db`, `alerts.db-wal` and
`alerts.db-shm` together and with the add-on stopped.

---

## Paths

| Path | Content |
|---|---|
| `/data/options.json` | the options, written by Home Assistant |
| `/data/sessions.json` | open sign-ins |
| `/data/twofa.json` | 2FA secret, backup codes, trusted devices (mode 600) |
| `/data/secret.key` | signing key for cookies (mode 600) |
| `/data/alerts.db` | the alert archive, plus `-wal` and `-shm` while running |

Everything lives in `/data` and therefore not in a browsable share folder. To reset
two-factor sign-in, delete `twofa.json` and restart the add-on.

---

## Troubleshooting

| Message | Cause | Fix |
|---|---|---|
| Machine credentials are missing | `machine_id` or `machine_password` empty | do step 1 of the setup |
| LAPI cannot be reached | wrong address or port | check the hostname with `docker inspect -f '{{.Config.Hostname}}' $CS`, do not guess `127.0.0.1` |
| LAPI cannot be reached, worked before | `lapi_url` holds a container IP (`172.30.33.x`) that changed on restart | switch `lapi_url` to the hostname, e.g. `http://424ccef4-crowdsec:8080` |
| The machine credentials were rejected | machine created in the wrong database | run `cscli` again with `-c $CFG`; verify with `machines list` |
| The LAPI address is not an http(s) address | typo, missing `http://` | fix `lapi_url` |
| Decision created but the bouncer lets it through | bouncer has not pulled yet, or the address is on an allowlist | open *Check IP* and read the allowlist line |
| Request rejected, reload the page | session or form expired | reload the page |

More detail is in the add-on log. With `verbose_log: true` lines about setting up
and tearing down the LAPI connection are added.

### About speed

On an instance with community blocklists, the LAPI's answer to "all active
decisions" is several megabytes. CrowdPanel therefore holds it for 15 seconds and
shares it between Overview and Decisions; every change drops the cache at once, so
a lifted ban disappears without delay. On a tab switch the browser first paints the
data it already has and reloads afterwards — which is why switching feels instant
even though the fresh numbers arrive a moment later.

---

## Security

- Through Ingress, Home Assistant signs you in; on the direct port CrowdPanel does
  it itself. Both routes grant the same rights — whoever reaches the interface may
  ban and unban.
- State-changing requests need a signed CSRF marker and a matching sender. No
  foreign page in the browser can lift a ban.
- Passwords and the machine password appear in no log line and in no answer from
  the interface.
- Every input is validated before it reaches the LAPI: addresses and ranges through
  `ipaddress`, country codes and network numbers through fixed patterns, durations
  through the Go time format. Anything invalid is rejected with an error and never
  passed on.
- The add-on calls no external service and runs no programs.

### Add-on permissions — and CrowdPanel Lite

CrowdPanel is granted two permissions beyond the CrowdSec API:

| Permission | Used for |
|---|---|
| `homeassistant_config:ro` | Whitelist parsers, hub inventory, bouncers and machines from `/homeassistant/.storage/crowdsec` |
| `homeassistant_api` | Reporting sensors to Home Assistant |

Even read-only, this lets the add-on see the whole Home Assistant configuration,
including `secrets.yaml` and `.storage`. A flaw in CrowdPanel would therefore
expose more than just CrowdSec.

**CrowdPanel Lite** is the same program from the same image, packaged as a
separate add-on without these two permissions and with the direct port switched
off. Decisions, alerts, history and archive, the attack map, IP lookup,
allowlists and metrics remain. Missing are the whitelist files, the Hub tab, the
bouncer and machine list (requests per bouncer are still shown on the Metrics
tab) and the Home Assistant sensors. Both add-ons can be installed side by side;
they do not share data or options.
