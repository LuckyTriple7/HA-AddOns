# NetToolbox

**Network and mail diagnostics for Home Assistant** · [Deutsch](README.md)

DNS lookups, propagation checks, reverse DNS, DNSSEC, and a full mail health
check (SPF/DKIM/DMARC/MTA-STS/TLS-RPT/BIMI). The checks query DNS, mail and web
servers directly, with no lookup service in between. Only the IP lookup (ip-api.com),
the subdomain search (api.ctlogs.dev) and, if set up, domain availability (Cloudflare)
use third-party services, and they only see the IP or domain being looked up.

## 🤖 Set it up with your own AI – no Home Assistant needed

> [!TIP]
> **Copy the prompt below into ChatGPT, Claude, Gemini or any other AI assistant.**
> It guides you through the whole Docker installation, one step at a time, in your language.

**What you need first**

- A computer or server that stays on, with **Docker** and **Docker Compose v2** (amd64 or arm64)
- Free port **17798**
- Only for access from the internet: a **domain** and a reverse proxy with HTTPS
- An AI assistant, ideally one that can open web pages (otherwise it will ask you to paste the linked files)

**The prompt** (use the copy button in the top right corner of the box)

```text
You are my patient setup assistant. Help me install NetToolbox with Docker, without Home Assistant.
NetToolbox is a self-hosted web tool for network, DNS, website and mail diagnostics.

HOW TO WORK
- First ask which language I prefer, then use it for everything.
- Give me one step per message with at most one command block. Wait for my result before you continue.
- Before you start, read these files. They are the source of truth and override your own knowledge:
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/nettoolbox/README.en.md
  https://raw.githubusercontent.com/LuckyTriple7/HA-AddOns/dev/nettoolbox/docker-compose.yml
- If you cannot open them, say so and ask me to paste them. Never guess options, ports, paths or menu names.
- Assume I am a beginner: say where to type each command and what I should see afterwards.
- Never ask me to send you passwords, tokens or API keys. Remind me to remove them before I paste logs or files.
- Ask me before anything that deletes or overwrites data, opens a port or changes a firewall.

FACTS
- Image: ghcr.io/luckytriple7/nettoolbox:latest. I do not need the source code.
- The web interface runs on port 17798. Inside the container the port is fixed, only the left side of the mapping may change.
- All data is in ./data next to the compose file.
- On the first start NetToolbox creates ./data/options.json with a random password for the user "admin". The password is only in this file, never in the log.
- Changes to options.json take effect immediately, without a restart.
- The worker options are optional. Leave them empty unless I run a second instance.

STEPS
1. Ask me: which computer or server and operating system, whether I use plain Docker Compose, Dockge or Portainer, and whether I want to reach it only at home or also from the internet.
2. Check the requirements: Docker and Docker Compose v2 work, the processor is amd64 or arm64, there is enough free disk space, and the ports are not in use.
3. Create a folder for the stack and put the compose file from the link above into it.
4. Start it with "docker compose up -d" and check that the container becomes healthy.
5. Let me read the password from ./data/options.json myself, restrict the file with "chmod 600" (on Linux) and sign in at http://<server>:17798.
6. Only if I want access from the internet: put a reverse proxy with HTTPS in front and enter its address in the option "trusted_proxies". Never expose port 17798 over plain HTTP.
7. Show me how to update: "docker compose pull", then "docker compose up -d".
8. Explain the backup: copy the ./data folder and store it safely, it contains the password.

IF SOMETHING FAILS
- Ask for "docker compose ps" and the last 50 log lines first, then find the cause. Do not suggest random fixes or a reinstall.
- Sign-in fails: check that ./data/options.json exists and is valid JSON.

When everything works, give me a short summary: address, folder, how to update, how to back up.
```

## Features

- **Full report** — enter one domain, ten checks on a single sheet, a score for eight
  categories (domain, DNS, website, mail, security, SEO, technology, WordPress — each built
  from the score its own check already computes), Markdown export

- **DNS** — every common record type (including CNAME and SRV at the apex), all standard types
  in one pass, TXT, SOA with a name-server sync check
- **Subdomain search** — every name under a domain that ever appeared in a public
  certificate (Certificate Transparency), with certificate count, time range and live
  resolution per name; finds hosts switched off long ago. Works without signing up, an
  optional free API key can be stored.
- **Record generators** — build SPF, DMARC, DKIM, MTA-STS and TLS-RPT records straight from
  input fields, no network lookup and no daily quota. DKIM can generate a fresh 2048-bit RSA key
  pair in the browser's backend on request — the private key is shown once and never stored.
- **WordPress hardening** — detects an install and checks its version against the current
  release, exposed configuration backup files, xmlrpc.php, usernames via the REST API, and
  directory listing — with its own 0-100 score
- **Mail health** — SPF (including RFC 7208 lookup count and include-chain resolution), DKIM
  (key strength, common selectors are guessed), DMARC (policy, report addresses, foreign-domain
  authorisation), MTA-STS (policy file checked against the real MX records), TLS-RPT, BIMI — with
  its own 0-100 score
- **Propagation** — the same query against eight public resolvers at once
- **DNS snapshot** — record the zone and later compare it against now or a second
  snapshot; shows what changed since a migration
- **Reverse DNS / MX** — PTR with forward confirmation, MX servers with addresses and reverse
  names
- **Blocklists** — an IP checked against 15 public DNSBL/RBL lists in parallel, with reason text
- **SSL/TLS** — certificate chain (including a missing intermediate), expiry, hostname
  coverage, negotiated TLS version, CAA against the actual issuer
- **DANE/TLSA** — TLSA records of the MX servers against their real certificate, with DNSSEC state
- **Whois/RDAP** — registrar, registration/expiry dates, name servers; RDAP first, WHOIS fallback for TLDs without RDAP (e.g. .de)
- **Domain availability** — via your own Cloudflare account (Registrar API, with both
  registration and renewal price), more reliable than a WHOIS "no match"; twelve TLDs to pick
  from, plus a search box over IANA's full TLD list (refreshed daily, never baked into the
  image) for any other, up to 20 at once — a made-up TLD is rejected right in the browser. For
  any TLD Cloudflare doesn't carry (e.g. .de, .eu, .it — Cloudflare sells none of them), the same
  RDAP/WHOIS chain the Whois tab uses kicks in automatically, looked up live per TLD rather than
  from a fixed table; with no Cloudflare account, that chain runs for every TLD. A Cloudflare
  Account ID + API token in Settings (read-only permission is enough) make it more reliable and
  add the price
- **HTTP headers** — redirect chain, security headers, HTTP/3 advertisement (Alt-Svc)
- **Bot/crawler protection test** — fetches a page under a chosen identity (default, browser for
  comparison, Googlebot, Bingbot, GPTBot, ClaudeBot, CCBot, custom User-Agent) and checks the
  response against known protection systems: Anubis (proof-of-work, confirmed live against its
  own reference deployment), Cloudflare's JS challenge, plus a few well-known WAF block pages. No
  browser, no solving the challenge — sees exactly what a real crawler would too
- **SEO check** — title, description, headings, canonical, Open Graph, JSON-LD, images
  without alt text, robots.txt, sitemap, mixed content — with its own 0–100 score
- **Technology detection** — what a site is built with: CMS, shop, framework, JavaScript and
  CSS libraries, web server, CDN/WAF, measurement and marketing services, consent tooling,
  payment and support widgets, plus the DNS side (nameserver provider, mail provider,
  services per SPF). Every hit names its evidence (header, cookie, meta tag, referenced file)
  and how certain it is. Only the delivered response is judged — technology that JavaScript
  loads in the browser stays invisible, and history or market share as offered by paid
  services is not available here.
  - **Cookies and third-party hosts**: which cookies the response sets (lifetime, Secure,
    HttpOnly, SameSite, scope — never the value itself) and which foreign hosts the page
    loads from. Again only what the server sends: whatever JavaScript sets later in the
    browser appears in no header.
  - 169 built-in fingerprints ship with the add-on (MIT, like the add-on itself). In the
    **settings** the community-maintained dataset (formerly Wappalyzer, **GPL-3.0**) can be
    requested on top: around 5000 technologies, about 3 MB fetched, roughly 1 MB in the data
    folder. It is deliberately **not shipped** but downloaded by your own instance — the
    licence is stated next to the switch, the weekly refresh can be turned off, and one click
    removes the data again.
- **Mail header analysis** — paste a received mail's header: Received chain with per-hop
  delay, the receiving side's SPF/DKIM/DMARC verdict, alignment check
- **SMTP** — a domain is enough, the mail server is found through its MX record; banner, EHLO
  capabilities, STARTTLS, open-relay test (never actually delivers mail)
- **Operator / software detection** — operator from the MX names (Microsoft 365, Google, IONOS, STRATO …), MTA software from the SMTP banner (Postfix, Exim, Exchange …)
- **HTTP/3 (QUIC)** — a real handshake over UDP/443, not just the Alt-Svc advertisement
- **Ping / Traceroute** — via the container's own system tools
- **Port check** — 20 well-known services or your own ports and ranges, telling open / closed / filtered apart;
  plus an IPv4/IPv6 comparison that exposes one-sided outages (can be switched off)
- **IP lookup** — location, provider and AS number of an IP (ip-api.com), including your own public IP;
  for a domain also the hosting: web server (or the CDN in front of it), DNS and mail provider
- **DNSSEC** — DS/DNSKEY status, whether the resolver validated the answer (AD flag)
- **Monitoring** — check domains/IPs automatically at a chosen interval (TLS expiry, blocklists,
  mail health), notification by email or Telegram on a state change; SMTP/Telegram set up via
  the gear icon in the header, not the add-on options
- **Root-server worker** *(optional)* — a home instance can hand its checks to a second instance
  on a root server, where port 25 is open and blocklists answer. Running NetToolbox on the root
  server in the first place makes this unnecessary — see
  [Do I need the root-server worker?](#do-i-need-the-root-server-worker)
- **Home Assistant entities** — every monitor as a sensor (`sensor.nettoolbox_<name>`) plus
  summary sensors, so states can be used on dashboards and in automations
- **User accounts** *(outside Ingress)* — the operator creates further accounts, each with
  its own password and its own history. The initial password arrives by welcome email and
  must be changed on first sign-in; blocking, deleting and resetting work at any time.
  Settings and monitors stay with the operator. Behind Ingress the operator is always signed
  in — Home Assistant has already authenticated there.
  - **Per-account modules** — which tabs an account may use is set per account; what is off
    does not show up and is rejected server-side as well.
  - **Per-account daily quota** — e.g. 10 queries a day across all enabled modules, a full
    report counting as one. 0 means unlimited.
  - **Per-account log** — the operator sees who checked what, and can clear it.
  - The welcome email carries a **sign-in link**. If accounts are created through Home
    Assistant, set the public address once in the settings — the Ingress address leads
    to no sign-in page.
- **Login protection outside Ingress** — 5 failed attempts within 10 minutes block the IP
  for 15 minutes, and the block survives an add-on restart. On request NetToolbox reports
  every block and/or every successful login, each event choosing email and/or Telegram
  (Settings → *Login*). The message names the address that was used and the caller's IP.
  None of this applies behind Ingress — Home Assistant authenticates there itself.
- **Console** (terminal icon in the header, admins only) — a live view of what the
  add-on is doing: every check with its target, level and duration, every monitor run,
  every failure. The *Details* switch adds every DNS query and every HTTP fetch on top —
  no restart needed, for debugging a running add-on.
- History, rate limiting, dark/light · DE/EN · HA Ingress

## Quick start

1. Install the add-on, change `password` in the options
2. That's it — every check works right away. The worker options are **optional** and only
   needed for the special case described in the next section.

## Ports

| Port | Purpose |
|------|---------|
| 17798 | NetToolbox web UI (direct, sign-in required) |

If a reverse proxy sits in front of port 17798, put its address into the `trusted_proxies`
option. Only then does the visitor address from `X-Forwarded-For` count for the login lockout.

## Do I need the root-server worker?

Short answer: **usually not.** The worker solves exactly one problem, and it is a problem of an
ordinary home connection:

- **Outbound port 25 is blocked** — most consumer ISPs block it, which makes SMTP tests
  impossible.
- **Blocklists stay silent** — Spamhaus and other DNSBLs often refuse to answer queries coming
  from consumer IPs and large public resolvers.

If a root server with a fixed IPv4 and an open port 25 is available, a second NetToolbox
instance there can take over the checks — the home instance asks, the root server executes.

**The decision in one line:**

| Setup | What to configure |
|-------|-------------------|
| A single instance, wherever it runs (including directly on the root server) | **nothing.** Leave every `worker_*` option empty or `false` — the status pill reads "Local", which is the intended state |
| A home instance **and** a second one on the root server | configure both sides, see below |

Running NetToolbox on the root server in the first place means it already probes from exactly
the connection that matters. There is nothing to hand off.

### Setting it up when both instances run

The token is the only access control, so it has to exist on **both** sides. Without
`worker_enabled` the `/worker/info` and `/worker/probe` endpoints stay switched off and answer
with `worker_disabled` — the client then only ever gets an error back.

**1. On the root server** (the instance doing the work):

```json
"worker_enabled": true,
"worker_token": "<output of: openssl rand -hex 32>"
```

**2. At home in the Home Assistant add-on** (the instance asking) under *Settings → Add-ons →
NetToolbox → Configuration*:

| Option | Value |
|--------|-------|
| `worker_url` | base address of the root server **without a path**, e.g. `https://nettoolbox.example.com` |
| `worker_token` | the same random value as above |
| `worker_tls_verify` | leave at `true` as long as a real certificate is in place |
| `worker_enabled` | stays `false` here — the home instance is a client, not a worker |

The status pill in the header then reads "Worker connected" (at home) and "Worker mode" (on the
root server).

> **Security:** the token travels as an `X-Nettoolbox-Token` header on every request. Over plain
> `http://` it crosses the internet in the clear, and whoever holds it can use the root server as
> a scanner. Put the worker behind a reverse proxy with TLS instead of exposing port 17798
> directly.

## Standalone (without Home Assistant, e.g. with Dockge)

The same image also runs without the Supervisor — see [docker-compose.yml](docker-compose.yml):

```sh
docker compose up -d
```

On first start NetToolbox creates `data/options.json` itself, with a randomly generated password
for the `admin` user. **That password is only ever written to the file, never to the log** —
container logs are too easy to read and kept for too long:

```sh
cat ./data/options.json
```

Every option from the section above is set in that same file, under the same names. Changes take
effect immediately, no restart needed: the file is re-read whenever its timestamp changes.

Since the password and the token sit in there in the clear: `chmod 600 ./data/options.json`.

### With Dockge, step by step

Dockge keeps every stack under `/opt/stacks/<stackname>/`, so the `./data` volume from the
compose file ends up in `/opt/stacks/nettoolbox/data/`.

1. Create a new stack `nettoolbox` in Dockge, paste the contents of
   [docker-compose.yml](docker-compose.yml), then **Deploy**.
2. The first start creates `/opt/stacks/nettoolbox/data/options.json` with a random password for
   `admin`.
3. Open that file — through the **terminal** Dockge offers for each stack (it starts in the
   stack directory on the host), or over SSH:
   ```sh
   cat /opt/stacks/nettoolbox/data/options.json     # read the password
   vi  /opt/stacks/nettoolbox/data/options.json     # edit
   ```
4. Tighten the permissions, since the password and the token sit in there in the clear:
   ```sh
   chmod 600 /opt/stacks/nettoolbox/data/options.json
   ```
5. Sign in at `http://<server>:17798` with `admin` and the password you just read.

### Setting the worker options in options.json

Only needed when a home instance exists that should hand its checks over here — see
[Do I need the root-server worker?](#do-i-need-the-root-server-worker). This instance is then the
**executing** side:

First generate a token:

```sh
openssl rand -hex 32
```

Its output goes into `worker_token`:

```json
{
  "username": "admin",
  "password": "<your password>",
  "worker_enabled": true,
  "worker_token": "<the 64 characters from openssl>",
  "worker_url": ""
}
```

`worker_url` stays empty here — the address goes on the *asking* side, i.e. in the Home
Assistant add-on. Saving is enough, no restart of the stack required.

For the opposite direction, where this standalone instance hands its checks to a worker, put
`worker_url` and `worker_token` here instead and leave `worker_enabled` at `false`.
