#!/usr/bin/env python3
"""Generates the nginx reverse-proxy config from /data/options.json at startup."""
import ipaddress
import json
import os
import re
import subprocess

import addon_hosts

CONFIG_PATH = '/data/options.json'
# Getrennte Listener: der Ingress-Port ist absichtlich NICHT unter "ports:"
# gemappt und damit nur vom Supervisor erreichbar. Nur dort darf der Header
# X-Ingress-Path geglaubt werden - er kommt sonst vom Client und waere als
# Erkennungsmerkmal fuer "HA hat schon authentifiziert" faelschbar.
INGRESS_PORT = 8099
LAN_PORT = 17770

# Der Ingress-Port ist zwar nicht nach aussen gemappt, liegt aber im
# hassio-Netz (172.30.32.0/23) - jedes andere Add-on koennte dort anklopfen
# und mit selbstgesetztem X-Ingress-Path die Anmeldung umgehen.
# Ingress-Anfragen kommen ausschliesslich vom Supervisor, deshalb genau der.
DEFAULT_INGRESS_TRUSTED = '172.30.32.2/32'
SPLIT_RE = r'[,' + chr(92) + 's]+'
NL_CHAR = chr(10)
NGINX_CONF   = '/etc/nginx/http.d/messenger-portal.conf'

# Draggable back-to-portal button injected into every proxied page.
# IMPORTANT: no single quotes allowed (nginx sub_filter uses them as delimiters).
BACK_BTN = (
    # Tinte mit den drei Messenger-Streifen wie im Symbol. Kleine Bildschirme:
    # nur der Pfeil statt ausblenden, sonst fehlt dort der Weg zurueck.
    '<style>#mp-back{position:fixed;bottom:18px;right:18px;z-index:2147483647;'
    'box-sizing:border-box;height:44px;min-width:44px;padding:0 14px 6px 10px;'
    'display:flex;align-items:center;justify-content:center;gap:6px;'
    'border-radius:4px;color:#fff;cursor:grab;user-select:none;touch-action:none;'
    'background:linear-gradient(#00804a 2px,#2aabee 2px 4px,#2c6bed 4px) bottom/100% 6px no-repeat #0b2a3f;'
    'box-shadow:0 0 0 1px rgba(234,241,244,.4),0 8px 24px rgba(11,42,63,.3);'
    'font:600 14px/1 Figtree,system-ui,sans-serif}'
    '#mp-back:focus-visible{outline:2px solid #fff;outline-offset:-4px}'
    '#mp-back>*{pointer-events:none}'
    '@media(max-width:600px),(max-height:480px){'
    '#mp-back{padding:0 0 6px}#mp-back .mp-lbl{display:none}}</style>'
    '<div id="mp-back" role="link" tabindex="0" aria-label="Portal">'
    '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" '
    'stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">'
    '<path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg>'
    '<span class="mp-lbl">Portal</span></div>'
    '<script>(function(){'
    'var b=document.getElementById("mp-back");if(!b)return;'
    'var dragged=false,sx,sy,sr,sb;'
    'function gs(prop){var v=parseInt(b.style[prop],10);return isNaN(v)?18:v;}'
    # Position immer in den sichtbaren Bereich klemmen - eine auf einem grossen
    # Bildschirm gespeicherte Position liegt sonst ausserhalb des Fensters.
    'function fit(r,bt){'
    'var mw=Math.max(0,window.innerWidth-b.offsetWidth),'
    'mh=Math.max(0,window.innerHeight-b.offsetHeight);'
    'b.style.right=Math.min(Math.max(0,r),mw)+"px";'
    'b.style.bottom=Math.min(Math.max(0,bt),mh)+"px";}'
    'function save(){try{localStorage.setItem("mp-bp",'
    'JSON.stringify({r:b.style.right,b:b.style.bottom}));}catch(e){}}'
    'function refit(){fit(gs("right"),gs("bottom"));}'
    # Gelesen-Stand ans Portal melden, sobald der Messenger verlassen wird -
    # was im Chat gelesen wurde, soll im Portal (auf allen Geraeten) nicht
    # mehr als neu leuchten. __MP_SLUG__ setzt proxy_block je Messenger ein.
    'function mrUrl(){var p=location.pathname,i=p.indexOf("/proxy/__MP_SLUG__/");'
    'return i<0?null:p.slice(0,i)+"/api/mark-read";}'
    'function mr(){try{var u=mrUrl();if(!u)return;'
    'var d=new URLSearchParams({icon:"__MP_SLUG__"});'
    'if(!(navigator.sendBeacon&&navigator.sendBeacon(u,d)))'
    'fetch(u,{method:"POST",body:d,keepalive:true}).catch(function(){});}catch(e){}}'
    # Zurueck-Knopf: Meldung abwarten (max. 1,5 s), sonst fragt das Portal
    # seinen Status ab, bevor der Gelesen-Stand angekommen ist.
    'var going=false;'
    'function home(){if(going)return;going=true;var done=false;'
    'function go(){if(done)return;done=true;window.location.href="../../";}'
    'try{var u=mrUrl();if(!u)return go();'
    'fetch(u,{method:"POST",body:new URLSearchParams({icon:"__MP_SLUG__"}),keepalive:true})'
    '.then(go,go);setTimeout(go,1500);}catch(e){go();}}'
    'window.addEventListener("pagehide",mr);'
    'document.addEventListener("visibilitychange",function(){'
    'if(document.visibilityState==="hidden")mr();});'
    'var p=null;try{p=JSON.parse(localStorage.getItem("mp-bp")||"null");}catch(e){}'
    'if(p){fit(parseInt(p.r,10)||0,parseInt(p.b,10)||0);}'
    # Ohne gespeicherte Position auf dem Handy nicht ueber den Senden-Knopf legen
    'else if(window.innerWidth<=600){fit(6,Math.round(window.innerHeight*0.4));}'
    'window.addEventListener("resize",refit);'
    'window.addEventListener("load",refit);'
    'b.addEventListener("mousedown",function(e){'
    'dragged=false;sx=e.clientX;sy=e.clientY;sr=gs("right");sb=gs("bottom");'
    'b.style.cursor="grabbing";e.preventDefault();});'
    'document.addEventListener("mousemove",function(e){'
    'if(sx===undefined)return;'
    'var dx=sx-e.clientX,dy=sy-e.clientY;'
    'if(Math.abs(dx)+Math.abs(dy)>5)dragged=true;'
    'if(dragged)fit(sr+dx,sb+dy);});'
    'document.addEventListener("mouseup",function(){'
    'if(sx===undefined)return;b.style.cursor="grab";'
    'if(dragged)save();sx=undefined;});'
    'b.addEventListener("click",function(e){'
    'if(dragged){e.preventDefault();}else{home();}});'
    'b.addEventListener("touchstart",function(e){'
    'var t=e.touches[0];dragged=false;sx=t.clientX;sy=t.clientY;'
    'sr=gs("right");sb=gs("bottom");},{passive:true});'
    'document.addEventListener("touchmove",function(e){'
    'if(sx===undefined)return;var t=e.touches[0],dx=sx-t.clientX,dy=sy-t.clientY;'
    'if(Math.abs(dx)+Math.abs(dy)>5)dragged=true;'
    'if(dragged){fit(sr+dx,sb+dy);e.preventDefault();}}'
    ',{passive:false});'
    'document.addEventListener("touchend",function(){'
    'if(sx===undefined)return;'
    'if(dragged)save();else home();sx=undefined;});'
    'b.addEventListener("keydown",function(e){if(e.key==="Enter")home();});'
    'document.addEventListener("keydown",function(e){'
    'if(e.altKey&&e.shiftKey&&(e.key==="h"||e.key==="H")){'
    'e.preventDefault();home();}});'
    '})();</script></body>'
)


def detect_gateway() -> str:
    try:
        out = subprocess.check_output(['ip', 'route', 'show', 'default'],
                                      text=True, stderr=subprocess.DEVNULL)
        for token, value in zip(out.split(), out.split()[1:]):
            if token == 'via':
                return value
    except Exception:
        pass
    return '172.30.32.2'


def ingress_allowlist(config: dict) -> list:
    """Wer den Ingress-Listener ansprechen darf.

    Voreinstellung ist der Supervisor allein. Weitere Netze nur, wenn sie
    ausdruecklich in ingress_trusted stehen - und niemals ein Praefix der
    Laenge 0, das waere dieselbe Luecke mit mehr Schritten.
    """
    raw = str(config.get('ingress_trusted') or '').strip()
    if not raw:
        return [DEFAULT_INGRESS_TRUSTED]

    entries = []
    for part in re.split(SPLIT_RE, raw):
        if not part:
            continue
        try:
            net = ipaddress.ip_network(part, strict=False)
        except ValueError:
            print(f'[WARN] ingress_trusted: "{part}" ist keine gueltige IP oder '
                  f'CIDR-Angabe - uebergangen')
            continue
        if net.prefixlen == 0:
            print(f'[WARN] ingress_trusted: "{part}" wuerde jede Adresse '
                  f'zulassen - abgelehnt')
            continue
        entries.append(str(net))

    if not entries:
        print('[WARN] ingress_trusted enthaelt keinen brauchbaren Eintrag - '
              'benutze die Voreinstellung')
        return [DEFAULT_INGRESS_TRUSTED]
    return entries


def var_name(slug: str) -> str:
    """nginx-Variablenname aus einem Slug - nur [a-z0-9_] ist dort erlaubt."""
    return 'mp_' + re.sub(r'[^a-z0-9_]', '_', slug.lower())


def proxy_block(slug: str, name: str, host: str, port: int) -> str:
    prefix = f'/proxy/{slug}/'
    var = var_name(slug)
    back_btn = BACK_BTN.replace('__MP_SLUG__', slug)
    return f"""
    # ── {slug} ──────────────────────────────────────────
    location {prefix} {{
        auth_request /auth-check;
        error_page 401 = @login_redirect;
        error_page 502 503 504 = @offline_{slug};

        # Ziel als Variable + resolver: so loest nginx den Namen erst beim
        # Request auf. Sonst verweigert nginx den Start, solange das Add-on
        # aus ist (alle Messenger stehen auf boot: manual) - mit Variable
        # landet der Fall stattdessen wie gewohnt auf @offline_{slug}.
        set                     ${var} "{host}:{port}";
        rewrite                 ^{prefix}(.*)$ /$1 break;
        proxy_pass              http://${var};
        proxy_http_version      1.1;
        proxy_set_header        Host              $http_host;
        proxy_set_header        X-Real-IP         $remote_addr;
        proxy_set_header        X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header        X-Forwarded-Proto $scheme;
        proxy_set_header        Accept-Encoding   "";

        # WebSocket
        proxy_set_header        Upgrade    $http_upgrade;
        proxy_set_header        Connection $connection_upgrade;
        proxy_read_timeout      86400s;
        proxy_send_timeout      86400s;

        # Rewrite absolute paths in HTML/JS responses
        sub_filter_once  off;
        # text/html filtert sub_filter immer, es hier zu nennen erzeugt nur
        # die Warnung 'duplicate MIME type "text/html"' bei jedem nginx-Start.
        sub_filter_types text/javascript application/javascript application/json;
        sub_filter 'href="/'   'href="{prefix}';
        sub_filter 'src="/'    'src="{prefix}';
        sub_filter 'action="/' 'action="{prefix}';
        sub_filter "href='/"   "href='{prefix}";
        sub_filter "src='/"    "src='{prefix}";
        sub_filter 'fetch("/'  'fetch("{prefix}';
        sub_filter "fetch('/"  "fetch('{prefix}";
        sub_filter '"url":"/'  '"url":"{prefix}';
        sub_filter 'url: "/'   'url: "{prefix}';
        sub_filter "url: '/"   "url: '{prefix}";

        # Inject back-to-portal button
        sub_filter '</body>' '{back_btn}';
    }}

    location @offline_{slug} {{
        rewrite            ^ /proxy-offline break;
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   X-Messenger-Name  "{name}";
        proxy_set_header   X-Messenger-Icon  "{slug}";
        proxy_set_header   Cookie            $http_cookie;
        proxy_set_header   Host              $host;
    }}
"""


def main():
    try:
        with open(CONFIG_PATH) as f:
            config = json.load(f)
    except Exception as e:
        print(f'[WARN] Could not read {CONFIG_PATH}: {e} – using defaults')
        config = {}

    configured = config.get('internal_host', '').strip()
    if configured:
        fallback = configured
        print(f'[INFO] internal_host aus Config: {fallback}')
    else:
        fallback = detect_gateway()
        print(f'[INFO] internal_host auto-erkannt (Gateway): {fallback}')

    # Bevorzugt wird der Container-Hostname aus der Supervisor-API: der bleibt
    # auch dann erreichbar, wenn das Add-on seinen Host-Port nicht mehr
    # veroeffentlicht. Der HA-Host bleibt Notnagel.
    prefix = addon_hosts.lookup()
    if prefix:
        print(f'[INFO] Add-on-Praefix "{prefix}" - Messenger werden ueber ihren '
              f'Container-Namen angesprochen')
    else:
        print('[WARN] Kein Add-on-Praefix vom Supervisor - benutze den HA-Host')

    messengers = [m for m in config.get('messengers', []) if m.get('enabled', True)]
    targets = [
        (m['icon'].lower(), m['name'],
         addon_hosts.resolve_host(m['icon'], fallback, configured), m['port'])
        for m in messengers
        if m.get('icon') and m.get('port')
    ]

    proxy_blocks = ''.join(proxy_block(*t) for t in targets)

    resolvers = addon_hosts.nameservers()
    print(f'[INFO] nginx-resolver: {resolvers}')

    allow = ingress_allowlist(config)
    print(f'[INFO] Ingress-Listener nimmt nur von: {", ".join(allow)}')

    conf = f"""# Auto-generated by gen_nginx.py – do not edit manually

map $http_upgrade $connection_upgrade {{
    default  upgrade;
    ''       close;
}}

# Meldet ein vorgeschalteter Proxy HTTPS, das an Flask weitergeben - sonst
# saehe das Portal immer nur das eigene http und koennte das Session-Cookie
# nie als "Secure" setzen. Luegt ein Aufrufer hier, schadet er nur sich
# selbst: sein Browser schickt das Cookie dann ueber http nicht mehr mit.
map $http_x_forwarded_proto $mp_proto {{
    default  $scheme;
    https    https;
}}
{server_block(INGRESS_PORT, '$http_x_ingress_path', proxy_blocks, resolvers, allow)}
{server_block(LAN_PORT, '""', proxy_blocks, resolvers)}
"""

    os.makedirs(os.path.dirname(NGINX_CONF), exist_ok=True)
    with open(NGINX_CONF, 'w', encoding='utf-8') as f:
        f.write(conf)
    print(f'[INFO] nginx config written → {NGINX_CONF}')
    print(f'[INFO] Ingress-Listener auf {INGRESS_PORT}, LAN-Listener auf {LAN_PORT}')
    for slug, _name, thost, tport in targets:
        print(f'[INFO]   /proxy/{slug}/ -> http://{thost}:{tport}/')


def server_block(listen: int, ingress: str, proxy_blocks: str, resolvers: str,
                 allow: list = None) -> str:
    """Ein server-Block. `ingress` ist der Ausdruck, den nginx als
    X-Ingress-Path weiterreicht: auf dem Ingress-Port die Kopfzeile des
    Supervisors, auf dem LAN-Port die leere Zeichenkette. `allow`
    schraenkt zusaetzlich ein, von welchen Adressen der Block annimmt."""
    acl = ''
    if allow:
        rules = NL_CHAR.join(f'    allow {a};' for a in allow)
        acl = (
            NL_CHAR + '    # Nur diese Adressen duerfen die Ingress-Erkennung ausloesen.'
            + NL_CHAR + '    # Sonst koennte jedes andere Add-on im hassio-Netz die Anmeldung'
            + NL_CHAR + '    # mit einem selbstgesetzten X-Ingress-Path umgehen.'
            + NL_CHAR + rules + NL_CHAR + '    deny all;' + NL_CHAR)
    return f"""
server {{
    listen {listen};
{acl}
    # Namen werden zur Laufzeit aufgeloest (siehe proxy_block)
    resolver {resolvers} valid=30s ipv6=off;

    # Default (1m) is too small for pasted screenshots/media uploads
    # forwarded to proxied messenger add-ons (e.g. WhatsApp send-media).
    client_max_body_size 64m;

    # ── Internal session check ────────────────────────────
    location = /auth-check {{
        internal;
        proxy_pass              http://127.0.0.1:5000/auth-check;
        proxy_pass_request_body off;
        proxy_set_header        Content-Length  "";
        proxy_set_header        Cookie          $http_cookie;
        proxy_set_header        X-Real-IP       $remote_addr;
        proxy_set_header        X-Ingress-Path  {ingress};
    }}

    location @login_redirect {{
        return 302 /login;
    }}

    # ── Suppress logs for polling endpoints ──────────────
    location = /health {{
        access_log off;
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   Host $host;
    }}

    location = /status {{
        access_log off;
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   Host           $host;
        proxy_set_header   Cookie         $http_cookie;
        proxy_set_header   X-Ingress-Path {ingress};
    }}

    # ── Status-Ablage: Handy-Videos sind oft groesser als 64 MB ──
    location = /api/status-queue/upload {{
        client_max_body_size 1024m;
        proxy_request_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   Host              $host;
        proxy_set_header   Cookie            $http_cookie;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $mp_proto;
        proxy_set_header   X-Ingress-Path    {ingress};
    }}

    # ── Flask app (login, portal, static) ────────────────
    location / {{
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $mp_proto;
        proxy_set_header   X-Ingress-Path    {ingress};
    }}
{proxy_blocks}
}}
"""


if __name__ == '__main__':
    main()
