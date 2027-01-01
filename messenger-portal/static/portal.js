// Gemeinsames Verhalten der Seiten mit Leiste: Menü, Dialoge, Design, Sprache,
// Benachrichtigungen, Status-Spiegel und Konsole. Texte und Adressen stehen in window.MP.
const T = MP.t;
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'i');
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-' + name);
  s.appendChild(u);
  return s;
}
// Baut ein Element; Kinder sind Text oder Knoten, fremder Text wird nie zu HTML
function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter(k => k !== null && k !== undefined && k !== ''));
  return e;
}
const fmtClock = ms => new Date(ms).toLocaleTimeString(MP.locale, { hour: '2-digit', minute: '2-digit' });

// ── Menüs ── öffnen am auslösenden Knopf, zur Bildschirmmitte hin
function placeMenu(menu, btn) {
  const r = btn.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const left = r.left < W / 2, below = r.top < H / 2;
  menu.style.left = left ? r.left + 'px' : 'auto';
  menu.style.right = left ? 'auto' : W - r.right + 'px';
  menu.style.top = below ? r.bottom + 8 + 'px' : 'auto';
  menu.style.bottom = below ? 'auto' : H - r.top + 8 + 'px';
  menu.style.maxHeight = (below ? H - r.bottom : r.top) - 16 + 'px';
}
$('app-menu').addEventListener('beforetoggle', e => {
  if (e.newState === 'open') placeMenu(e.target, document.querySelector('[popovertarget="app-menu"]'));
});
$('app-menu').addEventListener('click', e => { if (e.target.closest('button')) $('app-menu').hidePopover(); });

// ── Dialoge ──
document.addEventListener('click', e => {
  const open = e.target.closest('[data-open]');
  if (open) $(open.dataset.open).showModal();
  if (e.target.closest('[data-close]') || e.target.matches('dialog')) e.target.closest('dialog').close();
});
// Rückfrage vor dem Löschen; der Fokus liegt auf „Abbrechen“
function ask(text, yesLabel) {
  const d = $('ask');
  $('ask-text').textContent = text;
  $('ask-yes').textContent = yesLabel;
  d.returnValue = '';
  d.showModal();
  return new Promise(resolve => d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true }));
}

// ── Design und Sprache ──
$('theme-item').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('mp-theme', next);
});
document.querySelectorAll('.langs a').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();   // auf dieser Seite bleiben statt zurück zum Start
  fetch(a.href).finally(() => location.reload());
}));

// ── Browser-Benachrichtigungen ──
const NOTIF_ENABLED_KEY = 'mp-notif-enabled', NOTIF_SNOOZE_KEY = 'mp-notif-snooze';
const notifSupported = 'Notification' in window;
let notifEnabled = store.get(NOTIF_ENABLED_KEY) === 'true';
let snoozedUntil = parseInt(store.get(NOTIF_SNOOZE_KEY) || '0', 10) || 0;

function snoozed() {
  if (snoozedUntil && Date.now() >= snoozedUntil) { snoozedUntil = 0; store.del(NOTIF_SNOOZE_KEY); }
  return snoozedUntil > 0;
}
function notifAllowed() {
  return notifSupported && notifEnabled && Notification.permission === 'granted' && !snoozed();
}
function notifText() {
  if (Notification.permission === 'denied') return T.notif_denied;
  if (!notifEnabled || Notification.permission !== 'granted') return T.notif_status_off;
  return snoozed() ? T.notif_status_snoozed.replace('{time}', fmtClock(snoozedUntil)) : T.notif_status_active;
}
function notifButton(label, cls, fn) {
  const b = el('button', 'btn ' + cls, label);
  b.type = 'button';
  b.onclick = async () => { await fn(); renderNotif(); $('notif-body').querySelector('button')?.focus(); };
  return b;
}
function setNotif(on) {
  notifEnabled = on;
  store.set(NOTIF_ENABLED_KEY, String(on));
  if (!on) setSnooze(0);
}
function setSnooze(until) {
  snoozedUntil = until;
  if (until) store.set(NOTIF_SNOOZE_KEY, String(until)); else store.del(NOTIF_SNOOZE_KEY);
}
function renderNotif() {
  $('notif-value').textContent = notifText();
  const body = $('notif-body'), perm = Notification.permission;
  body.textContent = '';
  if (perm === 'denied') {
    body.append(el('p', 'strong', T.notif_denied), el('p', 'muted', T.notif_denied_hint));
  } else if (perm === 'default' || !notifEnabled) {
    body.append(el('p', '', T.notif_request_hint), el('div', 'acts', notifButton(T.notif_enable, 'primary', async () => {
      if (perm === 'granted' || await Notification.requestPermission() === 'granted') setNotif(true);
    })));
  } else {
    body.append(el('p', 'strong', notifText()));
    if (snoozed()) {
      body.append(el('div', 'acts', notifButton(T.notif_unsnooze, 'primary', () => setSnooze(0))));
    } else {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(8, 0, 0, 0);
      body.append(el('p', 'muted', T.notif_snooze_for), el('div', 'acts',
        notifButton(T.notif_snooze_1h, '', () => setSnooze(Date.now() + 3600000)),
        notifButton(T.notif_snooze_4h, '', () => setSnooze(Date.now() + 4 * 3600000)),
        notifButton(T.notif_snooze_tomorrow, '', () => setSnooze(tomorrow.getTime()))));
    }
    body.append(el('div', 'acts', notifButton(T.notif_disable, '', () => setNotif(false))));
  }
}
if (notifSupported) {
  $('notif-item').hidden = false;
  renderNotif();
  $('app-menu').addEventListener('beforetoggle', renderNotif);   // Stummschalten kann inzwischen abgelaufen sein
}

// ── Status-Spiegel ──
function renderMirror(data) {
  if (!data || !data.targets) return;
  let anyOn = false;
  document.querySelectorAll('[data-mirror]').forEach(cb => {
    const st = data.targets[cb.dataset.mirror] || {};
    cb.checked = !!st.enabled;
    anyOn = anyOn || cb.checked;
    const last = document.querySelector('[data-mirror-last="' + cb.dataset.mirror + '"]');
    const err = st.last_error === 'no_media' ? T.mirror_no_media : st.last_error ? T.mirror_err : '';
    last.textContent = !st.enabled ? ''
      : err || (st.last_ok ? T.mirror_last_ok.replace('{time}', new Date(st.last_ok).toLocaleString(MP.locale)) : T.mirror_never);
    last.classList.toggle('strong', !!(st.enabled && err));
  });
  $('mirror-err').textContent = anyOn && data.error ? T.mirror_wa_unreachable : '';
  $('mirror-err').hidden = !$('mirror-err').textContent;
  $('mirror-value').textContent = anyOn ? T.on : T.off;
}
if ($('mirror-dlg')) {
  const load = () => fetch(MP.mirrorUrl, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(renderMirror).catch(() => {});
  document.querySelectorAll('[data-mirror]').forEach(cb => cb.addEventListener('change', () => {
    fetch(MP.mirrorUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [cb.dataset.mirror]: cb.checked }),
    }).then(r => r.ok ? r.json() : Promise.reject()).then(renderMirror).catch(load);
  }));
  document.querySelector('[data-open="mirror-dlg"]').addEventListener('click', load);
  load();
}

// ── Konsole ──
(function () {
  const panel = $('mp-console'), head = $('mp-console-header'), body = $('mp-console-body');
  const search = $('mp-console-search'), MAX = 1500;
  const levels = { ERROR: true, WARNING: true, INFO: true, DEBUG: true };
  try { Object.assign(levels, JSON.parse(store.get('mp_console_levels') || '{}')); } catch (e) {}
  let all = [], lastTs = 0, timer = null, drag = null;

  head.addEventListener('mousedown', e => {
    if (e.target.closest('button')) return;
    drag = { x: e.clientX - panel.offsetLeft, y: e.clientY - panel.offsetTop };
    e.preventDefault();
  });
  document.addEventListener('mousemove', e => {
    if (!drag) return;
    panel.style.left = Math.max(0, Math.min(e.clientX - drag.x, innerWidth - panel.offsetWidth)) + 'px';
    panel.style.top = Math.max(0, Math.min(e.clientY - drag.y, innerHeight - panel.offsetHeight)) + 'px';
    panel.style.right = panel.style.bottom = 'auto';
  });
  document.addEventListener('mouseup', () => { drag = null; });

  // Python kennt WARNING und CRITICAL: auf die vier Schalter abbilden
  const bucket = l => l === 'WARN' ? 'WARNING' : l === 'CRITICAL' ? 'ERROR' : l in levels ? l : 'INFO';
  const CLS = { ERROR: 'mpc-error', WARNING: 'mpc-warn', INFO: 'mpc-info', DEBUG: 'mpc-debug' };
  function render() {
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    const needle = search.value.trim().toLowerCase();
    const shown = all.filter(e => levels[bucket(e.level)] && e.msg.toLowerCase().includes(needle));
    body.replaceChildren(...shown.map(e => el('div', CLS[bucket(e.level)], e.msg)));
    $('mp-console-count').textContent = shown.length + '/' + all.length;
    if (atBottom) body.scrollTop = body.scrollHeight;
  }
  async function poll() {
    try {
      const fresh = await fetch(MP.logsUrl + '?since=' + lastTs).then(r => r.json());
      if (!fresh.length) return;
      lastTs = Math.max(lastTs, ...fresh.map(e => e.ts));
      all = all.concat(fresh).slice(-MAX);
      render();
    } catch (e) {}
  }
  function setOpen(on) {
    panel.classList.toggle('open', on);
    store.set('mp-console-open', on ? '1' : '0');
    clearInterval(timer);
    if (on) { poll(); timer = setInterval(poll, 3000); }
  }
  document.querySelectorAll('#mp-console-filter button').forEach(b => {
    const show = () => { b.classList.toggle('on', levels[b.dataset.lvl]); b.setAttribute('aria-pressed', levels[b.dataset.lvl]); };
    show();
    b.onclick = () => {
      levels[b.dataset.lvl] = !levels[b.dataset.lvl];
      store.set('mp_console_levels', JSON.stringify(levels));
      show(); render();
    };
  });
  search.addEventListener('input', render);
  $('mp-console-close').onclick = () => setOpen(false);
  $('console-item').onclick = () => setOpen(!panel.classList.contains('open'));
  if (store.get('mp-console-open') === '1' && innerWidth > 768) setOpen(true);
})();

if ('serviceWorker' in navigator) navigator.serviceWorker.register(MP.swUrl).catch(() => {});
