# CrowdPanel Lite

**CrowdSec control panel with least privilege** · [Deutsch](README.md)

The same program as [CrowdPanel](../crowdpanel/), packaged as a separate add-on
without access to the Home Assistant configuration and without the Core API.
CrowdPanel Lite only talks to the CrowdSec Local API (LAPI) and its Prometheus
endpoint, and stores data in `/data` only.

## What stays, what goes

| Feature | CrowdPanel | Lite |
|---|:-:|:-:|
| View, create and lift decisions | ✅ | ✅ |
| Alerts, history, alert archive, attack map | ✅ | ✅ |
| IP lookup, allowlists | ✅ | ✅ |
| Metrics incl. AppSec and requests per bouncer | ✅ | ✅ |
| Ingress, PWA, two-factor sign-in | ✅ | ✅ |
| Whitelist parsers (files) | ✅ | – |
| Hub tab | ✅ | – |
| Bouncer and machine list with last pull | ✅ | – |
| Home Assistant sensors | ✅ | – |

## Permissions

| | CrowdPanel | Lite |
|---|---|---|
| `map: homeassistant_config:ro` | yes | **no** |
| `homeassistant_api` | yes | **no** |
| Direct port 17797 | on | **off** (can be enabled in the network settings) |

Both add-ons can be installed side by side; they do not share data or options.
The version number is always the same as CrowdPanel's.

## Documentation

Setup and differences: **[DOCS.en.md](DOCS.en.md)** · every tab and option in
detail: [CrowdPanel documentation](../crowdpanel/DOCS.en.md)
