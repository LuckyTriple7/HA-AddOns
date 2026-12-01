# CrowdPanel Lite

CrowdPanel Lite is [CrowdPanel](https://github.com/LuckyTriple7/HA-AddOns/tree/main/crowdpanel)
with least privilege: the same image, but without access to the Home Assistant
configuration (`/homeassistant`) and without the Core API. It only talks to the
CrowdSec Local API (LAPI) and its Prometheus endpoint, and stores data in `/data`
only.

---

## Lite or CrowdPanel?

CrowdPanel mounts the Home Assistant configuration read-only to read the whitelist
parsers, the hub inventory and the bouncer list straight from CrowdSec's files, and
reports sensors through the Core API. Even read-only, an add-on can then see the
whole configuration, including `secrets.yaml` and `.storage`.

Lite does without. If you mostly manage decisions, browse alerts and read the
metrics, you lose nothing.

| Stays | Goes |
|---|---|
| View, create and lift decisions | Whitelist parsers (files) on the Allowlists tab |
| Alerts, history, alert archive, attack map | Hub tab |
| IP lookup, allowlists from the CrowdSec database | Bouncer and machine list with last pull |
| Metrics incl. AppSec, LAPI per bouncer and machine | Home Assistant sensors |
| Ingress, PWA, two-factor sign-in | |

Whether a bouncer is still pulling is shown in Lite on the **Metrics** tab under
“LAPI per bouncer”: the request count keeps rising while it works.

---

## Setup

The steps are the same as for CrowdPanel and described there in detail
([Setup](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/DOCS.en.md#setup)).
In short:

1. Create a machine account in CrowdSec:
   ```sh
   CS=$(docker ps --format '{{.Names}}' | grep -i crowdsec)
   CFG=/config/.storage/crowdsec/config/config.yaml
   PW=$(openssl rand -hex 22)
   docker exec $CS cscli -c $CFG machines add crowdpanel-lite --password "$PW" -f -
   echo "$PW"
   ```
   Both `-c $CFG` and `-f -` are required.
2. Enter `lapi_url`, `machine_id` and `machine_password` in the options.
   `127.0.0.1` only works if CrowdSec publishes its ports on the host — otherwise
   use the container address.
3. For the metrics, CrowdSec's Prometheus endpoint must be reachable
   (`prometheus_url`, default: host of the LAPI address, port 6060).
4. Start the add-on and open it from the sidebar.

If CrowdPanel is already running, Lite can use the same machine account. A
separate account, however, shows in CrowdSec which add-on created a decision.

---

## Access

Out of the box, Lite is only reachable through the Home Assistant sidebar
(Ingress). The direct port 17797 is off. If you need it, enter it under
**Network** in the add-on — then `username`, `password` and optionally two-factor
sign-in apply, exactly as in CrowdPanel. Change the default password
`changeme123` first.

---

## Options

All options match CrowdPanel's
([Options](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/DOCS.en.md#options)).
`whitelist_dir`, `crowdsec_dir`, `crowdsec_db`, `ha_sensors` and
`ha_sensor_interval` are missing, because Lite cannot reach those sources.

---

## Version

Lite uses CrowdPanel's image and therefore always carries the same version
number. What is new is listed in
[CrowdPanel's CHANGELOG](https://github.com/LuckyTriple7/HA-AddOns/blob/main/crowdpanel/CHANGELOG.md).
