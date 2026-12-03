'use strict';
const _logBuffer = [];
const _LOG_MAX = 300;
// Ortszeit, nicht UTC — die Konsole liest ein Mensch
const _ts = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} `
       + `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
function _logSilent(level, msg) {
  const lvl = level || 'DEBUG';
  // Gleiche Form wie die echten Konsolenzeilen, damit in der Weboberflaeche
  // nicht die eine Haelfte einen Zeitstempel hat und die andere nicht
  _logBuffer.push({ ts: Date.now(), level: lvl, msg: '[' + lvl + '] [' + _ts() + '] ' + msg });
  if (_logBuffer.length > _LOG_MAX) _logBuffer.shift();
}
(function () {
  const _lmap = { log:'INFO', warn:'WARN', error:'ERROR' };
  ['log','warn','error'].forEach(m => {
    const orig = console[m].bind(console);
    console[m] = (...a) => {
      let level = _lmap[m]||'INFO', out;
      if (a.length && typeof a[0] === 'string') {
        const match = a[0].match(/^(\[(INFO|WARN|ERROR|DEBUG)\])(.*)/s);
        if (match) {
          level = match[2];
          const rest = match[3].trimStart();
          out = `[${level}] [${_ts()}]${rest?' '+rest:''}`;
          orig(out, ...a.slice(1));
        } else {
          out = `[${level}] [${_ts()}] ${a[0]}`;
          orig(out, ...a.slice(1));
        }
      } else { out = `[${level}] [${_ts()}]`; orig(out, ...a); }
      _logBuffer.push({ ts: Date.now(), level, msg: out+(a.length>1?' '+a.slice(1).map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '):'') });
      if (_logBuffer.length > _LOG_MAX) _logBuffer.shift();
    };
  });
})();
const express = require('express');
const QRCode = require('qrcode');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 64 * 1024 * 1024 } });

const rateLimit = require('express-rate-limit');
const deleteRateLimit = rateLimit({ windowMs: 60_000, limit: 30 });
const cleanupRateLimit = rateLimit({ windowMs: 60_000, limit: 5 });
// Einmal beim Start erzeugen — express-rate-limit verbietet das Anlegen im
// Request-Handler (ERR_ERL_CREATED_IN_REQUEST_HANDLER)
const mutatingRateLimit = rateLimit({ windowMs: 60_000, limit: 200 });

const app = express();
// Hinter dem HA-Ingress-Reverse-Proxy (genau ein Hop) — sonst warnt
// express-rate-limit über das X-Forwarded-For-Header (ERR_ERL_UNEXPECTED_X_FORWARDED_FOR)
app.set('trust proxy', 1);
app.use(express.json());
// Express 5 laesst req.body ohne JSON-Body undefined (Express 4: {}); Routen destrukturieren es direkt.
app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); });
// Empfangs-Webhook von signal-cli-rest-api (siehe "Empfang" weiter unten)
const RECEIVE_TOKEN = process.env.RECEIVE_TOKEN || '';
const RECEIVE_PATH = '/internal/receive/' + RECEIVE_TOKEN;
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  // Nach einem Neustart liefert der Daemon den Rueckstau in einem Schwung —
  // das Limit wuerde Nachrichten verwerfen
  if (req.path.startsWith('/internal/receive/')) return next();
  return mutatingRateLimit(req, res, next);
});
app.use((req, res, next) => {
  // /internal/receive/ traegt das Geheimnis im Pfad und gehoert nicht in die Konsole
  if (req.path === '/api/logs' || req.path.startsWith('/api/media/') || req.path === '/api/status' || req.path.startsWith('/internal/receive/')) return next();
  const t0 = Date.now();
  res.on('finish', () => _logSilent('DEBUG', `API ${req.method} ${req.path} → ${res.statusCode} (${Date.now()-t0}ms)`));
  next();
});

const PORT = process.env.PORT || 3000;
const SIGNAL_API = process.env.SIGNAL_API_URL || 'http://localhost:8080';
const WEBHOOK_INCOMING = process.env.WEBHOOK_INCOMING || '';
let PHONE_NUMBER = process.env.PHONE_NUMBER || '';
const DARK_MODE = process.env.DARK_MODE === 'true';
const DEBUG = process.env.DEBUG_MODE === 'true';
const DOWNLOAD_MEDIA = process.env.DOWNLOAD_MEDIA === 'true';
const MEDIA_MAX_MB = Math.max(parseInt(process.env.MEDIA_MAX_MB || '500', 10), 50);
const HA_NOTIFY = process.env.HA_NOTIFICATIONS === 'true';
const HA_PRIVACY = process.env.HA_NOTIFICATIONS_PRIVACY === 'true';
const SEND_READ_RECEIPTS = process.env.SEND_READ_RECEIPTS !== 'false';
const KEEP_DELETED = process.env.KEEP_DELETED === 'true';
// SUPERVISOR_TOKEN wird vom Supervisor automatisch injiziert (homeassistant_api: true) —
// kein manuell eingetragener Token mehr nötig.
const SUPERVISOR_TOKEN = process.env.SUPERVISOR_TOKEN || '';
const MEDIA_DIR = '/config/media/';
function dbg(...args) { if (DEBUG) console.log('[DEBUG]', ...args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a)))); }
console.log('[INFO] ── Configuration ──────────────────────────────────');
console.log(`[INFO]   phone_number           = ${PHONE_NUMBER ? 'set' : 'not set'}`);
console.log(`[INFO]   signal_api_url         = ${SIGNAL_API}`);
console.log(`[INFO]   dark_mode              = ${DARK_MODE}`);
console.log(`[INFO]   download_media         = ${DOWNLOAD_MEDIA}`);
console.log(`[INFO]   media_max_mb           = ${MEDIA_MAX_MB}`);
console.log(`[INFO]   debug_mode             = ${DEBUG}`);
console.log(`[INFO]   ha_notifications       = ${HA_NOTIFY}`);
console.log(`[INFO]   ha_notifications_priv  = ${HA_PRIVACY}`);
console.log(`[INFO]   home_assistant_api     = ${SUPERVISOR_TOKEN ? 'available' : 'not available'}`);
console.log(`[INFO]   webhook_incoming       = ${WEBHOOK_INCOMING ? WEBHOOK_INCOMING : 'not set'}`);
console.log('[INFO] ─────────────────────────────────────────────────────');

let status = 'starting'; // starting | not-linked | linked | error
let lastError = '';
let lastReceivedMsg = null; // { timestamp, iso, chatId, chatName, contact, preview }
// Laufende Nummer eingehender Nachrichten (genau die, die lastReceivedMsg
// setzen). Das Messenger Portal merkt sich die Nummer beim Lesen und zeigt die
// Differenz als Zahl ungelesener Nachrichten - ohne Uhren zu vergleichen.
const RECEIVED_SEQ_FILE = '/config/received_seq.json';
let receivedSeq = 0;
try { receivedSeq = Number(JSON.parse(fs.readFileSync(RECEIVED_SEQ_FILE, 'utf8')).seq) || 0; } catch (e) {}
let _receivedSeqTimer = null;
function bumpReceivedSeq() {
  receivedSeq++;
  if (_receivedSeqTimer) return;
  _receivedSeqTimer = setTimeout(() => {
    _receivedSeqTimer = null;
    try { fs.writeFileSync(RECEIVED_SEQ_FILE, JSON.stringify({ seq: receivedSeq })); } catch (e) {}
  }, 2000);
}
let qrSvg = null;      // inline SVG if API returns text URI
let qrUri = null;      // raw sgnl:// URI (if API returns text)
let qrDataUrl = null;  // data URL if API returns image directly
let qrFetching = false;

const chatMap = new Map();           // chatId -> { id, name, phone, lastMsg, lastTime }
const messagesByChatId = new Map();  // chatId -> Message[]
const seenMsgIds = new Set();

// Stummgeschaltete Chats: wie in der Handy-App. Sie rutschen ans Ende der Liste,
// zaehlen nicht zur Ungelesen-Summe (Messenger Portal) und loesen weder die
// HA-Benachrichtigung noch einen neuen "last received" aus. Der Zaehler am Chat
// selbst laeuft weiter (grau). Rein lokal — Signal selbst bekommt davon nichts mit.
const MUTED_FILE = '/config/muted_chats.json';
const mutedChats = new Set();
try {
  if (fs.existsSync(MUTED_FILE)) {
    const arr = JSON.parse(fs.readFileSync(MUTED_FILE, 'utf8'));
    if (Array.isArray(arr)) arr.forEach(id => { if (id) mutedChats.add(String(id)); });
  }
} catch (e) { console.warn('[WARN] muted_chats.json nicht lesbar'); }
function saveMutedChats() {
  try { fs.writeFileSync(MUTED_FILE, JSON.stringify([...mutedChats])); return true; }
  catch (e) { console.error('[ERROR] muted_chats.json:', e.message); return false; }
}

const CHATS_FILE = '/config/chats.json';
const MESSAGES_FILE = '/config/messages.json';

function normPhone(num) {
  if (!num) return '';
  const s = String(num).trim().replace(/[\s-]/g, '');
  if (s.startsWith('+')) return s;
  if (s.startsWith('00')) return '+' + s.slice(2);
  if (/^\d{7,15}$/.test(s)) return '+' + s;
  return s;
}

function loadFromDisk() {
  try {
    if (fs.existsSync(CHATS_FILE)) {
      const data = JSON.parse(fs.readFileSync(CHATS_FILE, 'utf8'));
      for (const [k, v] of Object.entries(data)) chatMap.set(k, v);
      console.log(`[INFO] Loaded ${chatMap.size} chats from disk`);
    }
  } catch (e) { console.error('[ERROR] loadChats from disk:', e.message); }
  try {
    if (fs.existsSync(MESSAGES_FILE)) {
      const data = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
      for (const [k, v] of Object.entries(data)) {
        messagesByChatId.set(k, v);
        v.forEach(m => seenMsgIds.add(m.id));
      }
      console.log(`[INFO] Loaded messages for ${messagesByChatId.size} chats from disk`);
    }
  } catch (e) { console.error('[ERROR] loadMessages from disk:', e.message); }

  // Normalize phone-number keys to consistent +prefix (fixes duplicate chats after restarts)
  for (const [k, v] of [...chatMap.entries()]) {
    const nk = normPhone(k);
    if (nk !== k && !chatMap.has(nk)) { chatMap.set(nk, { ...v, id: nk }); chatMap.delete(k); }
  }
  for (const [k, v] of [...messagesByChatId.entries()]) {
    const nk = normPhone(k);
    if (nk !== k && !messagesByChatId.has(nk)) { messagesByChatId.set(nk, v); messagesByChatId.delete(k); }
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(CHATS_FILE, JSON.stringify(Object.fromEntries(chatMap)));
      fs.writeFileSync(MESSAGES_FILE, JSON.stringify(Object.fromEntries(messagesByChatId)));
    } catch (e) { console.error('[ERROR] saveToDisk:', e.message); }
  }, 5000);
}

async function checkStatus() {
  try {
    const aboutRes = await fetch(`${SIGNAL_API}/v1/about`, { signal: AbortSignal.timeout(5000) });
    if (!aboutRes.ok) throw new Error('API not responding');

    const accountsRes = await fetch(`${SIGNAL_API}/v1/accounts`, { signal: AbortSignal.timeout(5000) });
    if (!accountsRes.ok) { status = 'not-linked'; return; }

    const accounts = await accountsRes.json();
    const list = Array.isArray(accounts)
      ? accounts.map(a => (typeof a === 'string' ? a : a.number)).filter(Boolean)
      : [];

    lastError = '';
    if (list.length === 0) { status = 'not-linked'; return; }

    if (!PHONE_NUMBER) PHONE_NUMBER = normPhone(list[0]);

    if (status !== 'linked') {
      status = 'linked';
      qrSvg = null;
      qrUri = null;
      qrDataUrl = null;
      console.log('[INFO] Signal account linked');
      if (DEBUG) console.log('[DEBUG] Debug-Modus aktiv');
      loadContacts();
      loadGroups();
    }
  } catch (e) {
    // Auch aus 'linked' heraus auf Fehler gehen — sonst meldet /api/status weiter
    // eine Verbindung, obwohl signal-cli-rest-api nicht mehr antwortet
    if (status === 'starting' || status === 'linked') status = 'error';
    lastError = String(e.message || e);
  }
}

async function fetchQR() {
  if (qrFetching) return;
  qrFetching = true;
  try {
    console.log('[INFO] Requesting QR code from signal-cli-rest-api...');
    const r = await fetch(`${SIGNAL_API}/v1/qrcodelink?device_name=HomeAssistant`, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw new Error(`HTTP ${r.status}: ${body}`);
    }
    const contentType = r.headers.get('content-type') || '';
    console.log('[INFO] QR response content-type:', contentType);
    if (contentType.includes('image/')) {
      // API returns a ready-made QR image — use it directly
      const buf = Buffer.from(await r.arrayBuffer());
      qrDataUrl = `data:${contentType.split(';')[0]};base64,` + buf.toString('base64');
      qrSvg = null;
      qrUri = null;
      console.log('[INFO] QR image ready (' + buf.length + ' bytes)');
    } else {
      // API returns sgnl:// URI as text — generate QR ourselves
      qrUri = (await r.text()).trim();
      qrSvg = await QRCode.toString(qrUri, { type: 'svg', errorCorrectionLevel: 'L', margin: 2 });
      qrDataUrl = null;
      console.log('[INFO] QR URI received:', qrUri.substring(0, 60) + '...');
    }
  } catch (e) {
    console.error('[ERROR] QR fetch failed:', e.message);
    lastError = 'QR-Code Fehler: ' + String(e.message || e);
  }
  qrFetching = false;
  // Retry after 5s if still no QR
  if (!qrSvg && !qrDataUrl && status === 'not-linked') {
    setTimeout(fetchQR, 5000);
  }
}

async function loadContacts() {
  if (!PHONE_NUMBER) return;
  try {
    const r = await fetch(`${SIGNAL_API}/v1/contacts/${encodeURIComponent(PHONE_NUMBER)}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return;
    const contacts = await r.json();
    if (!Array.isArray(contacts)) return;
    let changed = false;
    for (const c of contacts) {
      const num = normPhone(c.number || c.phone);
      if (!num || num === PHONE_NUMBER) continue;
      if (!chatMap.has(num)) {
        chatMap.set(num, { id: num, name: c.name || num, phone: num, lastMsg: '', lastTime: 0, ...(c.uuid ? { uuid: c.uuid } : {}) });
        changed = true;
      } else {
        const chat = chatMap.get(num);
        if (c.name && chat.name !== c.name) { chat.name = c.name; changed = true; }
        // uuid braucht /api/avatar fuer das Profilbild
        if (c.uuid && chat.uuid !== c.uuid) { chat.uuid = c.uuid; changed = true; }
      }
      // Fuer die Kontaktinfo (Klick aufs Profilbild): Signal-Profilname, Info-Text, Benutzername
      const chat = chatMap.get(num);
      const profileName = (c.profile_name || [c.profile?.given_name, c.profile?.lastname].filter(Boolean).join(' ')).trim();
      const extra = { profileName, about: c.profile?.about || '', username: c.username || '' };
      for (const [k, v] of Object.entries(extra)) {
        if ((chat[k] || '') !== v) { if (v) chat[k] = v; else delete chat[k]; changed = true; }
      }
    }
    // Laeuft alle 2 Minuten — nur schreiben, wenn sich etwas geaendert hat
    if (changed) scheduleSave();
  } catch (e) {
    console.error('[ERROR] loadContacts:', e.message);
  }
}

async function loadGroups() {
  if (!PHONE_NUMBER) return;
  try {
    const r = await fetch(`${SIGNAL_API}/v1/groups/${encodeURIComponent(PHONE_NUMBER)}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return;
    const groups = await r.json();
    if (!Array.isArray(groups)) return;
    let changed = false;
    for (const g of groups) {
      const id = g.id || g.internal_id;
      if (!id) continue;
      if (!chatMap.has(id)) {
        chatMap.set(id, { id, name: g.name || 'Gruppe', phone: '', lastMsg: '', lastTime: 0, isGroup: true });
        changed = true;
      }
      // Umbenennung und Beschreibung uebernehmen (Kontaktinfo der Gruppe)
      const chat = chatMap.get(id);
      if (g.name && chat.name !== g.name) { chat.name = g.name; changed = true; }
      if ((chat.description || '') !== (g.description || '')) {
        if (g.description) chat.description = g.description; else delete chat.description;
        changed = true;
      }
    }
    if (changed) scheduleSave();
  } catch (e) {
    console.error('[ERROR] loadGroups:', e.message);
  }
}

// Reaktionen: msg.reactions = { <Nummer des Reagierenden>: Emoji }. Signal
// erlaubt pro Person genau eine Reaktion, eine neue ersetzt die alte.
function findTargetMsg(chatId, ts, author) {
  const msgs = messagesByChatId.get(chatId) || [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    const mTs = Number(m.fromMe ? (m.signalTimestamp || m.timestamp) : m.timestamp);
    if (mTs === ts && (!author || normPhone(m.from) === author)) return m;
  }
  return null;
}

function applyReaction(chatId, reactor, r) {
  const ts = Number(r.targetSentTimestamp);
  const author = normPhone(r.targetAuthorNumber || r.targetAuthor || '');
  const target = findTargetMsg(chatId, ts, author.startsWith('+') ? author : '');
  if (!target) { dbg(`reaction: Zielnachricht ${ts} in ${chatId} nicht gefunden`); return; }
  target.reactions = target.reactions || {};
  if (r.isRemove) delete target.reactions[reactor];
  else if (r.emoji) target.reactions[reactor] = r.emoji;
  if (!Object.keys(target.reactions).length) delete target.reactions;
  scheduleSave();
}

// Erwaehnungen: signal-cli liefert im Text U+FFFC als Platzhalter, dazu
// mentions [{number, uuid, start, length}]. Hier wird daraus "@Name".
function mentionName(number, uuid) {
  const n = normPhone(number || '');
  if (n === PHONE_NUMBER) return 'Ich';
  const chat = (n && chatMap.get(n)) || (uuid && [...chatMap.values()].find(c => c.uuid === uuid));
  return (chat && chat.name) || n || 'Unbekannt';
}
function applyMentions(text, mentions) {
  let out = text;
  // Von hinten ersetzen, damit die Positionen davor gueltig bleiben
  for (const m of [...mentions].sort((a, b) => b.start - a.start)) {
    if (typeof m.start !== 'number' || typeof m.length !== 'number') continue;
    out = out.slice(0, m.start) + '@' + mentionName(m.number, m.uuid) + out.slice(m.start + m.length);
  }
  return out;
}

function applyEdit(chatId, author, ts, data) {
  const target = findTargetMsg(chatId, Number(ts), author);
  if (!target) { dbg(`edit: Zielnachricht ${ts} in ${chatId} nicht gefunden`); return; }
  let text = data.message || '';
  if (Array.isArray(data.mentions) && data.mentions.length) text = applyMentions(text, data.mentions);
  target.body = text;
  target.edited = true;
  scheduleSave();
}

// "Fuer alle loeschen" durch den Absender. Mit keep_deleted bleibt der Inhalt
// sichtbar und bekommt nur eine Markierung, sonst ersetzt ein Hinweis den Text.
function applyRemoteDelete(chatId, author, ts) {
  const target = findTargetMsg(chatId, Number(ts), author);
  if (!target) { dbg(`remoteDelete: Zielnachricht ${ts} in ${chatId} nicht gefunden`); return; }
  target.deleted = true;
  if (!KEEP_DELETED) {
    target.body = '';
    delete target.attIds;
    delete target.mediaFile;
    delete target.quotedMsg;
    delete target.reactions;
  }
  scheduleSave();
}

function markReadOnPhone(list) {
  let changed = false;
  for (const r of list) {
    const author = normPhone(r.senderNumber || r.sender || '');
    for (const [chatId, msgs] of messagesByChatId) {
      const m = msgs.find(x => !x.fromMe && Number(x.timestamp) === Number(r.timestamp) && (!author || normPhone(x.from) === author));
      if (!m) continue;
      if (!m.readSent) { m.readSent = true; changed = true; }
      // Ungelesen-Zaehler: nur was nach der gelesenen Nachricht kam, bleibt offen
      const c = chatMap.get(chatId);
      if (c && c.unread) {
        const left = msgs.filter(x => !x.fromMe && Number(x.timestamp) > Number(r.timestamp)).length;
        if (left < c.unread) { c.unread = left; changed = true; }
      }
      break;
    }
  }
  if (changed) scheduleSave();
}

// Chat-ID einer Gruppe wie bei signal-cli-rest-api (/v1/groups liefert "id"):
// "group." + Base64 der internen ID, die signal-cli selbst schon Base64 ausgibt
function groupChatIdOf(internalId) {
  return 'group.' + Buffer.from(String(internalId), 'utf8').toString('base64');
}

function processEnvelope(envelope) {
  const env = envelope.envelope || envelope;

  // Lesebestätigungen / Zustellbestätigungen
  const rm = env.receiptMessage;
  if (rm && Array.isArray(rm.timestamps) && rm.timestamps.length > 0) {
    const ackLevel = rm.isRead ? 2 : rm.isDelivery ? 1 : 0;
    if (ackLevel > 0) {
      dbg(`receiptMessage: ackLevel=${ackLevel} timestamps=${rm.timestamps.join(',')}`);
      for (const ts of rm.timestamps) updateMsgAck(ts, ackLevel);
      scheduleSave();
    }
    return;
  }

  // Am Handy gelesen: keine eigene Lesebestaetigung mehr fuer diese Nachrichten
  const readOnPhone = env.syncMessage?.readMessages;
  if (Array.isArray(readOnPhone) && readOnPhone.length) { markReadOnPhone(readOnPhone); return; }

  // Am Handy gepostete eigene Story: das Handy schickt sie verknuepften
  // Geraeten als Sync-Nachricht — fuer die Liste "Meine laufenden Storys"
  const sentStory = env.syncMessage?.sentStoryMessage;
  if (sentStory) { noteSyncedStory(sentStory, env.timestamp); return; }

  // Sync-Nachrichten: vom eigenen Gerät (Handy) gesendete Nachrichten
  const sm = env.syncMessage?.sentMessage;

  // Gruppennachricht: Chat ist die Gruppe, nicht der Absender. Bis 1.6.x
  // landeten Gruppennachrichten im Privatchat des Absenders.
  // Bei Bearbeitungen steckt groupInfo in editMessage.dataMessage
  const edit = sm ? sm.editMessage : env.editMessage;
  const groupInfo = sm ? (sm.groupInfo || edit?.dataMessage?.groupInfo) : (env.dataMessage?.groupInfo || edit?.dataMessage?.groupInfo);
  const groupChatId = groupInfo && groupInfo.groupId ? groupChatIdOf(groupInfo.groupId) : '';

  let dm, chatId, isOwn, senderName, source;
  if (sm) {
    const dest = groupChatId || normPhone(sm.destinationNumber || sm.destination);
    if (!dest) { dbg('processEnvelope: syncMessage ohne Ziel, übersprungen'); return; }
    dm = { message: sm.message || '', timestamp: sm.timestamp, attachments: sm.attachments || [], quote: sm.quote, reaction: sm.reaction,
      remoteDelete: sm.remoteDelete, mentions: sm.mentions };
    chatId = dest;
    isOwn = true;
    source = PHONE_NUMBER;
    senderName = PHONE_NUMBER;
  } else {
    dm = env.dataMessage;
    source = normPhone(env.sourceNumber || env.source);
    isOwn = source === PHONE_NUMBER;
    chatId = groupChatId || source;
    senderName = env.sourceName || source;
  }

  // Reaktion (auch eigene vom Handy): an die Zielnachricht haengen, keine eigene Bubble
  if (dm && dm.reaction) { applyReaction(chatId, isOwn ? PHONE_NUMBER : source, dm.reaction); return; }
  // Bearbeitung und "Fuer alle loeschen" durch den Absender (auch eigene vom Handy)
  if (edit && edit.dataMessage) { applyEdit(chatId, source, edit.targetSentTimestamp, edit.dataMessage); return; }
  if (dm && dm.remoteDelete) { applyRemoteDelete(chatId, source, dm.remoteDelete.targetTimestamp || dm.remoteDelete.timestamp); return; }
  if (dm && dm.message && Array.isArray(dm.mentions) && dm.mentions.length) dm = { ...dm, message: applyMentions(dm.message, dm.mentions) };

  const hasText = !!(dm && dm.message);
  const hasAttachments = !!(dm && Array.isArray(dm.attachments) && dm.attachments.length > 0);
  dbg(`processEnvelope: isOwn=${isOwn} hasDataMessage=${!!dm} hasText=${hasText} hasAttachments=${hasAttachments} body="${(dm?.message||'').slice(0,60)}"`);
  if (!dm || !chatId || (!hasText && !hasAttachments)) { dbg(`processEnvelope: skipping — no dataMessage, chatId, or content`); return; }

  const msgId = `${isOwn ? PHONE_NUMBER : source}_${dm.timestamp}`;
  if (seenMsgIds.has(msgId)) { dbg(`processEnvelope: duplicate skipped ${msgId}`); return; }
  seenMsgIds.add(msgId);
  const isVoice = hasAttachments && dm.attachments.some(a => (a.contentType || '').startsWith('audio/'));
  const isVideo = !isVoice && hasAttachments && dm.attachments.some(a => (a.contentType || '').startsWith('video/'));
  const msgType = isVoice ? 'voice' : isVideo ? 'video' : hasAttachments ? 'photo' : 'text';
  const previewText = dm.message || (isVoice ? '🎵 Sprachnachricht' : isVideo ? '📹 Video' : hasAttachments ? '📷 Foto' : '');

  const attIds = hasAttachments
    ? dm.attachments.filter(a => a.id).map(a => ({ id: a.id, ct: a.contentType || 'image/jpeg' }))
    : undefined;
  const msgFrom = isOwn ? PHONE_NUMBER : source;
  let quotedMsg = null;
  if (dm.quote) {
    quotedMsg = {
      body: (dm.quote.text || dm.quote.message || '').slice(0, 100),
      contact: normPhone(dm.quote.author) === PHONE_NUMBER ? 'Ich' : (dm.quote.author || ''),
    };
  }
  const videoAtt = isVideo ? dm.attachments.find(a => (a.contentType || '').startsWith('video/')) : null;
  const videoSize = videoAtt ? (videoAtt.size || 0) : undefined;
  const msg = { id: msgId, from: msgFrom, body: dm.message || '', timestamp: dm.timestamp, fromMe: isOwn, type: msgType, attIds, videoSize, quotedMsg };
  if (isOwn) { msg.ack = 0; msg.signalTimestamp = dm.timestamp; }
  // In Gruppen steht der Absender an jeder Nachricht, der Chat-Name ist die Gruppe
  if (groupChatId && !isOwn) msg.author = senderName;

  if (DOWNLOAD_MEDIA && hasAttachments) {
    for (const att of dm.attachments) {
      if (att.id && !(att.contentType || '').startsWith('video/')) downloadAttachment(att.id, att.contentType || 'image/jpeg', msgId);
    }
  }

  _logSilent('DEBUG', `signal-cli msg: from=${senderName||chatId} type=${msgType} fromMe=${isOwn}${dm.message?' "'+dm.message.slice(0,60)+'"':''}`);
  if (!messagesByChatId.has(chatId)) messagesByChatId.set(chatId, []);
  messagesByChatId.get(chatId).push(msg);

  if (!chatMap.has(chatId)) {
    chatMap.set(chatId, groupChatId
      ? { id: chatId, name: groupInfo.groupName || 'Gruppe', phone: '', lastMsg: previewText, lastTime: dm.timestamp, lastFromMe: isOwn, isGroup: true }
      : { id: chatId, name: senderName, phone: chatId, lastMsg: previewText, lastTime: dm.timestamp, lastFromMe: isOwn });
  } else {
    const chat = chatMap.get(chatId);
    chat.lastMsg = groupChatId && !isOwn ? `${senderName}: ${previewText}` : previewText;
    chat.lastTime = dm.timestamp;
    chat.lastFromMe = isOwn;
    if (groupChatId) { if (groupInfo.groupName) chat.name = groupInfo.groupName; }
    else if (senderName && senderName !== chatId) chat.name = senderName;
  }
  const chatName = chatMap.get(chatId)?.name || senderName;
  // Zaehler fuer die Bubble in der Chatliste; Oeffnen des Chats setzt ihn zurueck
  if (!isOwn) { const c = chatMap.get(chatId); c.unread = (c.unread || 0) + 1; }

  scheduleSave();

  dbg(`processEnvelope: stored msgId=${msgId} fromMe=${isOwn}`);

  if (!isOwn && !mutedChats.has(chatId)) {
    bumpReceivedSeq();
    lastReceivedMsg = {
      timestamp: dm.timestamp,
      iso: new Date(dm.timestamp).toISOString(),
      chatId,
      chatName,
      contact: senderName,
      type: msgType,
      preview: previewText,
    };
    sendHANotification(groupChatId ? `${senderName} (${chatName})` : senderName, dm.message || previewText);
  }

  if (WEBHOOK_INCOMING && !isOwn) {
    dbg('Firing incoming webhook');
    fetch(WEBHOOK_INCOMING, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // from bleibt der Absender (so war es bei Gruppen schon immer); chat und
      // group sagen, wohin die Nachricht gehoert
      body: JSON.stringify({ from: source, name: senderName, message: dm.message || previewText, type: msgType, timestamp: dm.timestamp,
        chat: chatId, ...(groupChatId ? { group: chatName } : {}) }),
    }).catch(() => {});
  }
}

// ── Empfang ──────────────────────────────────────────────────────────
// signal-cli laeuft als Daemon (json-rpc), signal-cli-rest-api schickt jede
// empfangene Nachricht per POST hierher (RECEIVE_WEBHOOK_URL in run.sh).
// Frueher fragte ein 10-Sekunden-Poll GET /v1/receive ab; im alten native-Modus
// startete dafuer jedes Mal ein neuer signal-cli-Prozess, der seine
// Bibliotheken nach /tmp entpackte und account.db schrieb — gemessen 26 MB/s
// Schreiblast im Dauerbetrieb.
//
// Der UI-Port kennt keine Anmeldung, deshalb doppelt abgesichert: nur von
// localhost und nur mit dem Geheimnis im Pfad, das run.sh bei jedem Start neu
// wuerfelt. Ohne das koennte jeder mit Zugriff auf den Port Nachrichten
// unterschieben.
if (RECEIVE_TOKEN) {
  const expectedPath = Buffer.from(RECEIVE_PATH);
  const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  app.post('/internal/receive/:token', (req, res) => {
    const got = Buffer.from(req.path);
    if (!loopback.has(req.socket.remoteAddress) || got.length !== expectedPath.length || !crypto.timingSafeEqual(got, expectedPath)) {
      return res.status(404).json({ error: 'not_found' });
    }
    // Immer 200 — bei einem Fehlerstatus protokolliert signal-cli-rest-api nur
    // einen Fehler, die Nachricht kaeme trotzdem kein zweites Mal
    res.json({ ok: true });
    try {
      const envelope = req.body?.params || req.body;
      if (!envelope || !envelope.envelope) return;
      _logSilent('INFO', 'signal-cli receive: 1 envelope');
      processEnvelope(envelope);
    } catch (e) { console.error('[ERROR] receive:', e.message); }
  });
} else {
  console.error('[ERROR] RECEIVE_TOKEN fehlt — es werden keine Nachrichten empfangen.');
}

async function downloadAttachment(attId, contentType, msgId) {
  try {
    const ext = contentType.includes('webm') ? 'webm' : contentType.startsWith('video/') ? 'mp4' : contentType.includes('ogg') ? 'ogg' : contentType.includes('aac') ? 'aac' : contentType.includes('mpeg') ? 'mp3' : contentType.includes('png') ? 'png' : contentType.includes('gif') ? 'gif' : contentType.includes('webp') ? 'webp' : 'jpg';
    const filename = `${msgId.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    const filepath = path.resolve(MEDIA_DIR, filename);
    if (!filepath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return;
    if (fs.existsSync(filepath)) { updateMsgMedia(msgId, filename); scheduleSave(); return; }
    _logSilent('DEBUG', `signal-cli downloadAttachment: start ${filename}`);
    const _t0 = Date.now();
    const r = await fetch(`${SIGNAL_API}/v1/attachments/${encodeURIComponent(attId)}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.warn(`[WARN] Attachment download failed: HTTP ${r.status}`); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(filepath, buf);
    _logSilent('DEBUG', `signal-cli downloadAttachment: ok ${filename} ${(buf.length/1024).toFixed(1)}KB in ${Date.now()-_t0}ms`);
    updateMsgMedia(msgId, filename);
    scheduleSave();
  } catch (e) {
    console.error('[ERROR] downloadAttachment:', e.message);
  }
}

function updateMsgMedia(msgId, filename) {
  for (const [, msgs] of messagesByChatId) {
    const msg = msgs.find(m => m.id === msgId);
    if (msg) { msg.mediaFile = filename; break; }
  }
}

// Sprache der HA-Benachrichtigung folgt der in Home Assistant eingestellten
// Sprache (GET /api/config → language). Bis zur ersten Antwort oder wenn die
// Abfrage scheitert, bleibt es beim bisherigen Deutsch.
const HA_NOTIFY_TEXT = {
  de: { newMsg: 'Neue Nachricht', photo: '📷 Foto' },
  en: { newMsg: 'New message', photo: '📷 Photo' },
  es: { newMsg: 'Nuevo mensaje', photo: '📷 Foto' },
};
let _haLang = 'de';
function refreshHALanguage() {
  if (!HA_NOTIFY || !SUPERVISOR_TOKEN) return;
  const req = require('http').get('http://supervisor/core/api/config', {
    headers: { 'Authorization': `Bearer ${SUPERVISOR_TOKEN}` }, timeout: 10000,
  }, (res) => {
    let data = '';
    res.setEncoding('utf8');
    res.on('data', c => { if (data.length < 65536) data += c; });
    res.on('end', () => {
      if (res.statusCode !== 200) { dbg(`HA language: HTTP ${res.statusCode}`); return; }
      try {
        const code = String(JSON.parse(data).language || '').toLowerCase().slice(0, 2);
        const next = HA_NOTIFY_TEXT[code] ? code : 'en';
        if (next !== _haLang) console.log(`[INFO] HA notification language: ${next}`);
        _haLang = next;
      } catch (e) { dbg('HA language: invalid response'); }
    });
  });
  req.on('timeout', () => req.destroy());
  req.on('error', e => dbg('HA language request error: ' + e.message));
}
refreshHALanguage();
setInterval(refreshHALanguage, 6 * 60 * 60 * 1000).unref();

function sendHANotification(senderName, body) {
  if (!HA_NOTIFY || !SUPERVISOR_TOKEN) {
    if (HA_NOTIFY && !SUPERVISOR_TOKEN) console.warn('[WARN] HA_NOTIFICATIONS: SUPERVISOR_TOKEN not available (homeassistant_api missing?)');
    return;
  }
  const preview = (body || '').length > 200 ? body.slice(0, 200) + '…' : (body || '');
  const payload = JSON.stringify(HA_PRIVACY ? {
    title: 'Signal',
    message: HA_NOTIFY_TEXT[_haLang].newMsg,
    notification_id: 'signal_new_message',
  } : {
    title: `Signal: ${senderName}`,
    message: preview || HA_NOTIFY_TEXT[_haLang].photo,
    notification_id: 'signal_new_message',
  });
  const http = require('http');
  const req = http.request('http://supervisor/core/api/services/persistent_notification/create', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SUPERVISOR_TOKEN}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  }, (res) => {
    res.resume();
    if (res.statusCode !== 200) console.warn(`[WARN] HA notification returned HTTP ${res.statusCode}`);
  });
  req.on('error', e => console.warn('[WARN] HA notification error:', e.message));
  req.write(payload);
  req.end();
  console.log('[INFO] HA notification: Signal sent');
}

// Zeitstempel aus der Antwort von /v2/send. Im Daemon-Betrieb (json-rpc) kommt
// ein Array [{"timestamp":"…"}], sonst ein Objekt. Lese- und Zustellbestaetigungen
// tragen genau diesen Wert — mit dem Date.now()-Ersatz passten sie nie, und es
// blieb bei einem Haekchen.
function sendTimestamp(result) {
  const entry = Array.isArray(result) ? result[0] : result;
  const ts = Number(entry && entry.timestamp);
  return ts > 0 ? ts : Date.now();
}

function updateMsgAck(signalTs, ackLevel) {
  for (const msgs of messagesByChatId.values()) {
    for (const msg of msgs) {
      if (msg.signalTimestamp === signalTs && msg.fromMe) {
        if ((msg.ack || 0) < ackLevel) {
          msg.ack = ackLevel;
          dbg(`ACK updated: signalTs=${signalTs} → ack=${ackLevel}`);
        }
        return;
      }
    }
  }
  dbg(`ACK: kein Match für signalTs=${signalTs}`);
}

// --- API ---

app.get('/api/status', (req, res) => {
  res.json({ status, phone: PHONE_NUMBER, error: lastError });
});

app.get('/api/qr', async (req, res) => {
  if (status === 'linked') return res.json({ status: 'linked' });
  if (!qrSvg && !qrDataUrl && !qrFetching) fetchQR();
  res.json({ svg: qrSvg, dataUrl: qrDataUrl, uri: qrUri, status, error: (!qrSvg && !qrDataUrl && !qrFetching) ? lastError : null });
});

app.get('/api/chats', (req, res) => {
  const chats = Array.from(chatMap.values())
    .map(c => mutedChats.has(c.id) ? { ...c, muted: true } : c)
    .sort((a, b) => (!!a.muted - !!b.muted) || ((b.lastTime || 0) - (a.lastTime || 0)));
  res.json(chats);
});

app.post('/api/chat-mute', (req, res) => {
  const chatId = String(req.body?.chatId || '');
  if (!chatId || chatId.length > 200) return res.status(400).json({ error: 'chatId required' });
  const muted = req.body?.muted !== false;
  if (muted) mutedChats.add(chatId); else mutedChats.delete(chatId);
  if (!saveMutedChats()) return res.status(500).json({ error: 'save failed' });
  _logSilent('INFO', `chat-mute: ${chatId} → ${muted ? 'stumm' : 'laut'}`);
  res.json({ success: true, chatId, muted });
});

app.get('/api/stats', (req, res) => {
  const { chat: chatId } = req.query;
  if (!chatId) return res.json({});
  const msgs = messagesByChatId.get(chatId) || [];
  const sent = msgs.filter(m => m.fromMe).length;
  const received = msgs.filter(m => !m.fromMe).length;
  const photos = msgs.filter(m => m.type === 'photo').length;
  const first = msgs.length ? Math.min(...msgs.map(m => m.timestamp)) : null;
  res.json({ total: msgs.length, sent, received, photos, first });
});

// Initial nur die neuesten N senden (große Chats nicht komplett rendern);
// ältere lädt das Frontend per ?before nach, Sprung-Fenster per ?around
const INITIAL_MSG_LIMIT = 60;
app.get('/api/messages/:chatId', (req, res) => {
  const all = messagesByChatId.get(req.params.chatId) || [];
  const limit = Math.min(Math.max(parseInt(req.query.limit || INITIAL_MSG_LIMIT, 10) || INITIAL_MSG_LIMIT, 1), 200);
  if (req.query.before) {
    const beforeTs = Number(req.query.before);
    return res.json(all.filter(m => Number(m.timestamp) < beforeTs).slice(-limit));
  }
  if (req.query.around) {
    const aroundTs = Number(req.query.around);
    const half = Math.floor(limit / 2);
    let idx = all.findIndex(m => Number(m.timestamp) >= aroundTs);
    if (idx === -1) idx = all.length - 1;
    return res.json(all.slice(Math.max(0, idx - half), Math.min(all.length, idx + half + 1)));
  }
  res.json(all.slice(-limit));
});

// Volltextsuche über den gesamten gecachten Verlauf (neueste zuerst)
app.get('/api/search/:chatId', (req, res) => {
  const q = (req.query.q || '').toString().trim().toLowerCase();
  if (!q) return res.json([]);
  const all = messagesByChatId.get(req.params.chatId) || [];
  const out = [];
  for (let i = all.length - 1; i >= 0 && out.length < 300; i--) {
    const m = all[i];
    if (m.body && m.body.toLowerCase().includes(q)) out.push({ id: m.id, timestamp: m.timestamp });
  }
  res.json(out);
});

// Summe der Ungelesen-Zaehler fuers Messenger Portal
function totalUnread() {
  let n = 0;
  for (const c of chatMap.values()) if (c.unread > 0 && !mutedChats.has(c.id)) n += c.unread;
  return n;
}

app.get('/api/last-received', (req, res) => {
  const { chat: chatId } = req.query;
  if (chatId) {
    const msgs = (messagesByChatId.get(chatId) || []).filter(m => !m.fromMe);
    if (!msgs.length) return res.json(null);
    const last = msgs[msgs.length - 1];
    const chat = chatMap.get(chatId);
    return res.json({
      timestamp: last.timestamp,
      iso: new Date(last.timestamp).toISOString(),
      chatId,
      chatName: chat?.name || chatId,
      contact: chat?.name || chatId,
      type: last.type || 'text',
      preview: last.body || (last.type === 'video' ? '📹 Video' : last.type === 'photo' ? '📷 Foto' : last.type === 'voice' ? '🎵 Sprachnachricht' : '[Medien]'),
    });
  }
  res.json(lastReceivedMsg ? { ...lastReceivedMsg, seq: receivedSeq, unread: totalUnread() } : null);
});

app.get('/api/export/:chatId', (req, res) => {
  const chatId = decodeURIComponent(req.params.chatId);
  const xl = ['de', 'en', 'es'].includes(req.query.lang) ? req.query.lang : 'de';
  const isEn = xl === 'en', isEs = xl === 'es';
  const loc = isEs ? 'es-ES' : isEn ? 'en-GB' : 'de-DE';
  const chat = chatMap.get(chatId);
  const msgs = messagesByChatId.get(chatId) || [];
  const chatName = chat ? (chat.name || chatId) : chatId;
  const escH = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const exportDate = new Date().toLocaleString(loc, { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  const meLabel = isEs ? 'Yo' : isEn ? 'Me' : 'Du';
  const exportedLabel = isEs ? 'Exportado el' : isEn ? 'Exported on' : 'Exportiert am';
  const messagesLabel = isEs ? 'mensajes' : isEn ? 'messages' : 'Nachrichten';
  let lastDate = '';
  const msgsHtml = msgs.map(m => {
    const tsNum = Number(m.timestamp);
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    const d = new Date(tsMs);
    const dateStr = d.toLocaleDateString(loc, { weekday:'long', day:'2-digit', month:'long', year:'numeric' });
    const time = d.toLocaleTimeString(loc, { hour:'2-digit', minute:'2-digit' });
    let sep = '';
    if (dateStr !== lastDate) { sep = `<div class="day-sep">${escH(dateStr)}</div>`; lastDate = dateStr; }
    let content = '';
    if (m.type === 'voice') {
      content = `<span style="opacity:0.6">🎵 ${isEs ? 'Mensaje de voz' : isEn ? 'Voice message' : 'Sprachnachricht'}</span>`;
    } else if (m.mediaFile) {
      const fp = MEDIA_DIR + m.mediaFile;
      if (fs.existsSync(fp)) {
        const ext = m.mediaFile.split('.').pop().toLowerCase();
        const mime = ext==='png'?'image/png':ext==='webp'?'image/webp':ext==='gif'?'image/gif':'image/jpeg';
        content = `<img src="data:${mime};base64,${fs.readFileSync(fp).toString('base64')}" style="max-width:280px;max-height:280px;border-radius:6px;display:block;">`;
      } else { content = isEn ? '📷 Photo' : '📷 Foto'; }
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
    } else if (m.type === 'document' && m.filename) {
      content = `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:22px">📄</span><span style="font-weight:500">${escH(m.filename)}</span></div>`;
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
    } else {
      content = escH(m.body||'').replace(/\n/g,'<br>');
    }
    const sender = m.fromMe ? meLabel : escH(chatName);
    return `${sep}<div class="msg ${m.fromMe?'out':'in'}"><div class="bubble"><div class="meta"><span class="sender">${sender}</span><span class="time">${time}</span></div><div class="content">${content}</div></div></div>`;
  }).join('\n');
  const html = `<!DOCTYPE html><html lang="${xl}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat: ${escH(chatName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#e5ddd5;min-height:100vh;padding:16px}h1{text-align:center;font-size:18px;color:#333;padding:12px 0 4px}.export-info{text-align:center;font-size:12px;color:#888;margin-bottom:16px}.day-sep{text-align:center;margin:12px 0;font-size:12px;color:#666;background:rgba(255,255,255,.6);border-radius:8px;display:inline-block;padding:2px 10px;width:100%}.msg{display:flex;margin:3px 0}.msg.in{justify-content:flex-start}.msg.out{justify-content:flex-end}.bubble{max-width:70%;padding:7px 10px;border-radius:8px;font-size:14px;line-height:1.45;word-break:break-word}.msg.in .bubble{background:#fff;border-bottom-left-radius:2px}.msg.out .bubble{background:#d1e3ff;border-bottom-right-radius:2px}.meta{display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:12px}.sender{font-weight:600;color:#3a76f0}.msg.out .sender{color:#2960d6}.time{color:#999;flex-shrink:0}@media print{body{background:#fff}.msg.out .bubble{background:#ddeeff}}</style></head><body><h1>${escH(chatName)}</h1><p class="export-info">${exportedLabel} ${exportDate} &bull; ${msgs.length} ${messagesLabel}</p>${msgsHtml}</body></html>`;
  const fname = `signal_${chatName.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)}_${new Date().toISOString().slice(0,10)}.html`;
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Disposition',`attachment; filename="${fname}"`);
  res.send(html);
});

app.get('/api/media/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[\w.-]+$/.test(filename)) return res.status(400).send('Invalid filename');
  const filepath = path.resolve(MEDIA_DIR, filename);
  if (!filepath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return res.status(400).send('Invalid filename');
  if (!fs.existsSync(filepath)) return res.status(404).send('Not found');
  const ext = filename.split('.').pop().toLowerCase();
  const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', ogg: 'audio/ogg', aac: 'audio/aac', mp3: 'audio/mpeg' };
  res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
  // Dateiname leitet sich aus der stabilen Message-ID ab → Inhalt ändert sich nie
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  fs.createReadStream(filepath).pipe(res);
});

function enforceMediaLimit() {
  const limitBytes = MEDIA_MAX_MB * 1024 * 1024;
  const targetBytes = limitBytes * 0.8;
  let current = 0, files = [];
  try {
    for (const f of fs.readdirSync(MEDIA_DIR)) {
      const fp = `${MEDIA_DIR}${f}`;
      try { const st = fs.statSync(fp); files.push({ fp, size: st.size, mtime: st.mtimeMs }); current += st.size; } catch(e) {}
    }
  } catch(e) { return; }
  if (current <= limitBytes) return;
  files.sort((a, b) => a.mtime - b.mtime);
  let freed = 0;
  for (const f of files) {
    if (current - freed <= targetBytes) break;
    try { fs.unlinkSync(f.fp); freed += f.size; console.log(`[INFO] Media-Limit: gelöscht ${f.fp} (${(f.size/1024/1024).toFixed(1)} MB)`); } catch(e) {}
  }
  if (freed) console.log(`[INFO] Media-Limit: ${(freed/1024/1024).toFixed(1)} MB freigegeben (Limit: ${MEDIA_MAX_MB} MB)`);
}

function getDirSize(dir) {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) total += getDirSize(full);
      else if (entry.isFile()) { try { total += fs.statSync(full).size; } catch (e) {} }
    }
  } catch (e) {}
  return total;
}

app.get('/api/logs', (req, res) => {
  const since = parseInt(req.query.since || '0', 10);
  res.json(since ? _logBuffer.filter(e => e.ts > since) : _logBuffer);
});

// Rekursiver Sync-Scan über /config — kurz cachen, damit der Event-Loop nicht blockiert
let _storageCache = null;
const STORAGE_CACHE_MS = 15000;
app.get('/api/storage', (req, res) => {
  if (_storageCache && Date.now() - _storageCache.ts < STORAGE_CACHE_MS) {
    return res.json(_storageCache.data);
  }
  const bytes = getDirSize('/config');
  const mediaBytes = getDirSize(MEDIA_DIR);
  const mediaMb = mediaBytes / 1024 / 1024;
  const data = {
    bytes, mb: (bytes / 1024 / 1024).toFixed(1),
    mediaMb: mediaMb.toFixed(1),
    limitMb: MEDIA_MAX_MB,
    mediaPct: Math.round((mediaMb / MEDIA_MAX_MB) * 100),
  };
  _storageCache = { ts: Date.now(), data };
  res.json(data);
});

app.post('/api/cleanup-media', cleanupRateLimit, (req, res) => {
  try {
    const referenced = new Set();
    for (const msgs of messagesByChatId.values())
      for (const m of msgs)
        if (m.mediaFile) referenced.add(m.mediaFile);
    const files = fs.readdirSync(MEDIA_DIR);
    let count = 0, freed = 0;
    for (const f of files) {
      if (!referenced.has(f)) {
        const fp = MEDIA_DIR + f;
        try { freed += fs.statSync(fp).size; fs.unlinkSync(fp); count++; } catch(e) {}
      }
    }
    res.json({ deleted: count, freedMb: (freed / (1024 * 1024)).toFixed(1) });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/fetch-video', async (req, res) => {
  const { msgId } = req.body;
  if (!msgId) return res.status(400).json({ error: 'msgId required' });
  let storedMsg = null;
  for (const msgs of messagesByChatId.values()) { storedMsg = msgs.find(m => m.id === msgId); if (storedMsg) break; }
  if (!storedMsg) return res.status(404).json({ error: 'Nachricht nicht gefunden' });
  if (storedMsg.mediaFile) return res.json({ success: true, mediaFile: storedMsg.mediaFile });
  if (!storedMsg.attIds || !storedMsg.attIds.length) return res.status(400).json({ error: 'Keine Anhang-IDs gespeichert' });
  try {
    const att = storedMsg.attIds.find(a => (a.ct || '').startsWith('video/')) || storedMsg.attIds[0];
    if (storedMsg.videoSize && storedMsg.videoSize > MEDIA_MAX_MB * 1024 * 1024) {
      return res.status(413).json({ error: `Video zu groß (${(storedMsg.videoSize/1024/1024).toFixed(1)} MB, max ${MEDIA_MAX_MB} MB)` });
    }
    await downloadAttachment(att.id, att.ct, msgId);
    if (!storedMsg.mediaFile) return res.status(500).json({ error: 'Download fehlgeschlagen' });
    res.json({ success: true, mediaFile: storedMsg.mediaFile });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/fetch-media/:chatId', async (req, res) => {
  if (!DOWNLOAD_MEDIA) return res.status(400).json({ error: 'download_media not enabled' });
  const msgs = messagesByChatId.get(req.params.chatId) || [];
  const pending = msgs.filter(m => !m.mediaFile && m.attIds && m.attIds.length > 0);
  res.json({ total: pending.length });
  (async () => {
    let count = 0;
    for (const m of pending) {
      for (const att of m.attIds) {
        await downloadAttachment(att.id, att.ct, m.id);
        if (m.mediaFile) count++;
      }
      await new Promise(r => setTimeout(r, 400));
    }
    console.log(`[INFO] fetch-media: ${count}/${pending.length} Fotos nachgeladen für ${req.params.chatId}`);
  })();
});

// Nachrichten kommen seit 1.6.33 per Webhook; die Route bleibt fuer die
// Oberflaeche und fremde Aufrufer bestehen
app.post('/api/poll', (req, res) => {
  res.json({ ok: true });
});

app.post('/api/send', async (req, res) => {
  const { to, message } = req.body;
  const mentions = cleanMentions(req.body.mentions, message);
  if (!to || !message) return res.status(400).json({ error: 'Missing to/message' });
  try {
    dbg(`Sending message: "${message.slice(0,60)}${message.length>60?'…':''}"`);
    const r = await fetch(`${SIGNAL_API}/v2/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, number: PHONE_NUMBER, recipients: [to], ...(mentions ? { mentions } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await r.json();
    if (!r.ok) return res.status(500).json({ error: result });

    const signalTs = sendTimestamp(result);
    const msgId = `${PHONE_NUMBER}_${signalTs}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      const msg = { id: msgId, from: PHONE_NUMBER, body: message, timestamp: signalTs, fromMe: true, ack: 0, signalTimestamp: signalTs };
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push(msg);
      if (!chatMap.has(to)) {
        chatMap.set(to, { id: to, name: to, phone: to, lastMsg: message, lastTime: Date.now() });
      } else {
        const chat = chatMap.get(to);
        chat.lastMsg = message;
        chat.lastTime = Date.now();
        chat.lastFromMe = true;
      }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.post('/api/reply', async (req, res) => {
  const { to, message, quoteTimestamp, quoteAuthor, quoteBody } = req.body;
  const mentions = cleanMentions(req.body.mentions, message);
  if (!to || !message) return res.status(400).json({ error: 'Missing to/message' });
  try {
    const r = await fetch(`${SIGNAL_API}/v2/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Feldnamen laut signal-cli-rest-api; bis 1.6.x stand hier quote: {…}, das
      // die API ignorierte — beim Empfaenger kam die Antwort ohne Zitat an
      body: JSON.stringify({ message, number: PHONE_NUMBER, recipients: [to], quote_timestamp: Number(quoteTimestamp), quote_author: quoteAuthor, quote_message: quoteBody || '', ...(mentions ? { mentions } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await r.json();
    if (!r.ok) return res.status(500).json({ error: result });
    const signalTs = sendTimestamp(result);
    const msgId = `${PHONE_NUMBER}_${signalTs}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      const storedQuote = quoteBody ? { body: quoteBody.slice(0, 100), contact: normPhone(quoteAuthor) === PHONE_NUMBER ? 'Ich' : (quoteAuthor || '') } : undefined;
      const msg = { id: msgId, from: PHONE_NUMBER, body: message, timestamp: signalTs, fromMe: true, ack: 0, signalTimestamp: signalTs, quotedMsg: storedQuote };
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push(msg);
      if (!chatMap.has(to)) {
        chatMap.set(to, { id: to, name: to, phone: to, lastMsg: message, lastTime: signalTs, lastFromMe: true });
      } else {
        const chat = chatMap.get(to);
        chat.lastMsg = message; chat.lastTime = signalTs; chat.lastFromMe = true;
      }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

app.post('/api/forward', async (req, res) => {
  const { msgId, to } = req.body;
  if (!msgId || !to) return res.status(400).json({ error: 'msgId and to required' });
  let origMsg = null;
  for (const msgs of messagesByChatId.values()) { origMsg = msgs.find(m => m.id === msgId); if (origMsg) break; }
  if (!origMsg) return res.status(404).json({ error: 'Message not found' });
  try {
    let payload;
    if ((origMsg.type === 'photo' || origMsg.type === 'voice' || origMsg.type === 'video') && origMsg.mediaFile) {
      const fp = MEDIA_DIR + origMsg.mediaFile;
      if (fs.existsSync(fp)) {
        const ext = origMsg.mediaFile.split('.').pop();
        const mimeMap = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', ogg: 'audio/ogg', mp3: 'audio/mpeg' };
        payload = { message: origMsg.body || '', number: PHONE_NUMBER, recipients: [to], base64_attachments: [`data:${mimeMap[ext] || 'image/jpeg'};base64,${fs.readFileSync(fp).toString('base64')}`] };
      }
    }
    if (!payload) payload = { message: origMsg.body || '', number: PHONE_NUMBER, recipients: [to] };
    const r = await fetch(`${SIGNAL_API}/v2/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(30000) });
    if (!r.ok) return res.status(500).json({ error: await r.json() });
    const result = await r.json();
    const signalTs = sendTimestamp(result);
    const newMsgId = `${PHONE_NUMBER}_${signalTs}`;
    if (!seenMsgIds.has(newMsgId)) {
      seenMsgIds.add(newMsgId);
      const preview = origMsg.body || (origMsg.type === 'video' ? '📹 Video' : origMsg.type === 'photo' ? '📷 Foto' : origMsg.type === 'voice' ? '🎵 Sprachnachricht' : '');
      const newMsg = { id: newMsgId, from: PHONE_NUMBER, body: origMsg.body || '', timestamp: signalTs, fromMe: true, ack: 0, signalTimestamp: signalTs, type: origMsg.type || 'text', mediaFile: origMsg.mediaFile || null };
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push(newMsg);
      if (!chatMap.has(to)) {
        chatMap.set(to, { id: to, name: to, phone: to, lastMsg: preview, lastTime: signalTs, lastFromMe: true });
      } else {
        const chat = chatMap.get(to); chat.lastMsg = preview; chat.lastTime = signalTs; chat.lastFromMe = true;
      }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

// ── Eigene Story ("Meine Story") ─────────────────────────────────────────────
// signal-cli-rest-api kennt keinen Story-Endpunkt. signal-cli selbst kann es
// seit 0.14.6 (sendStory) — der Daemon, den die REST-API startet, nimmt
// JSON-RPC auf 127.0.0.1:6001 an (siehe jsonrpc2-helper.go der REST-API).
const SIGNAL_JSONRPC_PORT = parseInt(process.env.SIGNAL_JSONRPC_PORT || '6001', 10);

function signalRpc(method, params, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const sock = require('net').connect(SIGNAL_JSONRPC_PORT, '127.0.0.1');
    let buf = '';
    const done = (err, val) => { clearTimeout(timer); sock.destroy(); err ? reject(err) : resolve(val); };
    const timer = setTimeout(() => done(new Error(`signal-cli ${method}: Zeitüberschreitung`)), timeoutMs);
    sock.on('connect', () => sock.write(JSON.stringify({ jsonrpc: '2.0', method, params, id }) + '\n'));
    // Auf derselben Verbindung schickt der Daemon auch Empfangsmeldungen —
    // nur die Antwort mit unserer id zaehlt
    sock.on('data', chunk => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
        let msg; try { msg = JSON.parse(line); } catch (e) { continue; }
        if (msg.id !== id) continue;
        if (msg.error) return done(new Error(msg.error.message || JSON.stringify(msg.error)));
        return done(null, msg.result);
      }
    });
    sock.on('error', e => done(new Error(`signal-cli nicht erreichbar (${e.code || e.message})`)));
  });
}

const statusTemplates = require('./status_templates').register(app, {
  upload, deleteRateLimit, file: '/config/status_templates.json', dir: '/config/status_templates',
});

// Selbst gepostete Storys merken: signal-cli fuehrt keine Liste der eigenen
// Storys. Bilder bleiben als Vorschau liegen, alles verfaellt nach 24 Stunden.
const MY_STORIES_FILE = '/config/my_stories.json';
const MY_STORIES_DIR = '/config/my_stories';
const STORY_TTL_MS = 24 * 60 * 60 * 1000;

function loadMyStories() {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(MY_STORIES_FILE, 'utf8')); } catch (e) {}
  if (!Array.isArray(list)) list = [];
  const now = Date.now();
  const keep = list.filter(s => now - s.date < STORY_TTL_MS);
  if (keep.length !== list.length) {
    for (const s of list) if (!keep.includes(s) && s.file) fs.rm(path.join(MY_STORIES_DIR, s.file), { force: true }, () => {});
    saveMyStories(keep);
  }
  return keep;
}
function saveMyStories(list) {
  try { fs.writeFileSync(MY_STORIES_FILE, JSON.stringify(list)); }
  catch (e) { console.error('[ERROR] my_stories speichern:', e.message); }
}

// Story vom Handy (syncMessage.sentStoryMessage) in die eigene Liste. Gruppen-
// Storys bleiben aussen vor; Bilder werden fuer die Vorschau geladen
async function noteSyncedStory(st, envTs) {
  if (!st || st.groupId) return;
  const ts = Number(envTs) || Date.now();
  if (Date.now() - ts >= STORY_TTL_MS || loadMyStories().some(s => s.date === ts)) return;
  const entry = { id: String(ts), date: ts, type: 'photo', file: null, caption: '' };
  const text = st.textAttachment, att = st.fileAttachment;
  if (text) {
    entry.type = 'text';
    entry.caption = String(text.text || '').slice(0, 300);
  } else if (att) {
    const ct = String(att.contentType || '');
    entry.type = ct.startsWith('video/') ? 'video' : 'photo';
    entry.caption = String(att.caption || '').slice(0, 300);
    if (entry.type === 'photo' && att.id) {
      try {
        const r = await fetch(`${SIGNAL_API}/v1/attachments/${encodeURIComponent(att.id)}`, { signal: AbortSignal.timeout(30000) });
        if (r.ok) {
          const ext = ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
          fs.mkdirSync(MY_STORIES_DIR, { recursive: true });
          fs.writeFileSync(path.join(MY_STORIES_DIR, ts + ext), Buffer.from(await r.arrayBuffer()));
          entry.file = ts + ext;
        }
      } catch (e) { dbg('Story-Vorschau laden:', e.message); }
    }
  } else return;
  const list = loadMyStories();
  if (list.some(s => s.date === ts)) return;
  saveMyStories([...list, entry]);
  _logSilent('INFO', `Eigene Story vom Handy übernommen (${entry.type})`);
}

app.post('/api/my-status/media', upload.single('file'), async (req, res) => {
  let f = req.file;
  if (!f && req.body?.templateFile) f = statusTemplates.readMedia(String(req.body.templateFile));
  if (!f) return res.status(400).json({ error: 'file required' });
  const { mimetype, buffer, originalname } = f;
  if (!/^(image|video)\//.test(mimetype || '')) return res.status(400).json({ error: 'only image or video allowed' });
  // signal-cli laeuft als UID 1000 und liest die Datei selbst — daher /tmp, lesbar
  const ext = (path.extname(originalname || '').toLowerCase().match(/^\.[a-z0-9]{1,5}$/) || [''])[0];
  const fp = path.join('/tmp', `story-${crypto.randomUUID()}${ext}`);
  try {
    fs.writeFileSync(fp, buffer, { mode: 0o644 });
    const result = await signalRpc('sendStory', { account: PHONE_NUMBER, attachment: fp });
    const ts = Number(result?.timestamp) || Date.now();
    const isImage = /^image\//.test(mimetype);
    const entry = { id: String(ts), date: ts, type: isImage ? 'photo' : 'video', file: null };
    if (isImage) {
      try {
        fs.mkdirSync(MY_STORIES_DIR, { recursive: true });
        entry.file = `${ts}${ext || '.jpg'}`;
        fs.writeFileSync(path.join(MY_STORIES_DIR, entry.file), buffer);
      } catch (e) { entry.file = null; }
    }
    saveMyStories([...loadMyStories(), entry]);
    _logSilent('INFO', `Eigene Story gepostet (${mimetype}, ${Math.round(buffer.length / 1024)} KB)`);
    res.json({ success: true, timestamp: ts });
  } catch (e) {
    console.warn(`[WARN] Story posten: ${e.message}`);
    res.status(500).json({ error: 'Story posten fehlgeschlagen' });
  } finally {
    fs.rm(fp, { force: true }, () => {});
  }
});

app.get('/api/my-status', (req, res) => {
  const stories = loadMyStories()
    .map(s => ({ id: s.id, date: s.date, expires: s.date + STORY_TTL_MS, caption: s.caption || '', type: s.type, thumb: !!s.file }))
    .sort((a, b) => b.date - a.date);
  res.json({ stories });
});

app.get('/api/my-status/thumb/:id', (req, res) => {
  const s = loadMyStories().find(x => x.id === req.params.id);
  if (!s || !s.file || !/^[\w.-]+$/.test(s.file)) return res.status(404).end();
  const fp = path.resolve(MY_STORIES_DIR, s.file);
  if (!fp.startsWith(path.resolve(MY_STORIES_DIR) + path.sep) || !fs.existsSync(fp)) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(fp);
});

// Eigenes Profil: Name, Info-Text, Info-Emoji. signal-cli hat keinen Befehl
// "eigenes Profil lesen" — listContacts mit der eigenen Nummer liefert es,
// sonst greift die zuletzt hier gespeicherte Fassung.
const MY_PROFILE_FILE = '/config/my_profile.json';
const PROFILE_FIELDS = ['givenName', 'familyName', 'about', 'aboutEmoji'];

app.get('/api/me', async (req, res) => {
  let local = {};
  try { local = JSON.parse(fs.readFileSync(MY_PROFILE_FILE, 'utf8')) || {}; } catch (e) {}
  let remote = null;
  try {
    const list = await signalRpc('listContacts', { account: PHONE_NUMBER, recipient: [PHONE_NUMBER], allRecipients: true }, 15000);
    const self = (Array.isArray(list) ? list : []).find(c => c && c.number === PHONE_NUMBER);
    if (self && self.profile) remote = self.profile;
  } catch (e) { dbg('listContacts (self):', e.message); }
  const out = { number: PHONE_NUMBER };
  for (const f of PROFILE_FIELDS) out[f] = (remote && remote[f]) || local[f] || '';
  res.json(out);
});

app.post('/api/me/profile', async (req, res) => {
  const p = {};
  for (const f of PROFILE_FIELDS) p[f] = String(req.body?.[f] || '').trim().slice(0, f === 'about' ? 140 : f === 'aboutEmoji' ? 8 : 64);
  if (!p.givenName) return res.status(400).json({ error: 'Vorname fehlt' });
  try {
    await signalRpc('updateProfile', { account: PHONE_NUMBER, ...p }, 30000);
    try { fs.writeFileSync(MY_PROFILE_FILE, JSON.stringify(p)); } catch (e) {}
    _logSilent('INFO', 'Eigenes Profil geändert');
    res.json({ success: true });
  } catch (e) {
    console.warn(`[WARN] Profil speichern: ${e.message}`);
    res.status(500).json({ error: 'Profil speichern fehlgeschlagen' });
  }
});

app.post('/api/send-media', upload.single('file'), async (req, res) => {
  const { to, caption } = req.body;
  if (!to || !req.file) return res.status(400).json({ error: 'Missing to/file' });
  try {
    const { mimetype, buffer, originalname } = req.file;
    const dataUri = `data:${mimetype};filename=${encodeURIComponent(originalname)};base64,${buffer.toString('base64')}`;
    const r = await fetch(`${SIGNAL_API}/v2/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: caption || '', number: PHONE_NUMBER, recipients: [to], base64_attachments: [dataUri] }),
      signal: AbortSignal.timeout(30000),
    });
    const result = await r.json();
    if (!r.ok) return res.status(500).json({ error: result });

    const safeName = originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const isImg = mimetype.startsWith('image/');
    const signalTs = sendTimestamp(result);
    const msgId = `${PHONE_NUMBER}_${signalTs}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      let mediaFile = null;
      if (isImg && DOWNLOAD_MEDIA) {
        enforceMediaLimit();
        const fname = `${signalTs}_${safeName}`;
        const fpath = path.resolve(MEDIA_DIR, fname);
        if (!fpath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) throw new Error('Invalid media path');
        fs.writeFileSync(fpath, buffer);
        mediaFile = fname;
      }
      const msg = isImg
        ? { id: msgId, from: PHONE_NUMBER, body: caption || '', type: 'photo', timestamp: signalTs, signalTimestamp: signalTs, fromMe: true, ack: 0, attIds: [], mediaFile }
        : { id: msgId, from: PHONE_NUMBER, body: caption || '', type: 'document', filename: safeName, timestamp: signalTs, signalTimestamp: signalTs, fromMe: true, ack: 0, attIds: [], mediaFile: null };
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push(msg);
      if (chatMap.has(to)) {
        chatMap.get(to).lastMsg = caption || (isImg ? '📷 Foto' : safeName);
        chatMap.get(to).lastTime = signalTs;
        chatMap.get(to).lastFromMe = true;
      }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.post('/api/qr/refresh', (req, res) => {
  qrSvg = null;
  qrUri = null;
  qrDataUrl = null;
  fetchQR();
  res.json({ ok: true });
});

app.delete('/api/messages/:chatId/:msgId', deleteRateLimit, async (req, res) => {
  const { chatId, msgId } = req.params;
  dbg(`Deleting message ${msgId}`);
  // Always remove locally so the message disappears from the UI
  const msgs = messagesByChatId.get(chatId);
  let deleted = null;
  if (msgs) {
    const idx = msgs.findIndex(m => m.id === msgId);
    if (idx !== -1) { deleted = msgs.splice(idx, 1)[0]; seenMsgIds.delete(msgId); scheduleSave(); }
  }
  // "Fuer alle loeschen" ueber DELETE /v1/remote-delete. Bis 1.6.34 ging das an
  // /v2/send mit deleteForEveryone — das Feld kennt signal-cli-rest-api nicht,
  // beim Empfaenger blieb die Nachricht stehen. Nur eigene Nachrichten: fremde
  // kann Signal nicht fuer alle loeschen. Gruppen-IDs (group.…) erkennt die API selbst.
  if (status === 'linked' && deleted && deleted.fromMe) {
    try {
      const rawTs = Number(deleted.signalTimestamp) || parseInt(msgId.split('_').pop(), 10);
      const tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
      const r = await fetch(`${SIGNAL_API}/v1/remote-delete/${encodeURIComponent(PHONE_NUMBER)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient: chatId, timestamp: tsMs }),
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        _logSilent('INFO', `remote-delete ok (ts=${tsMs})`);
      } else {
        const t = await r.text().catch(() => '');
        console.warn(`[WARN] Für alle löschen fehlgeschlagen: HTTP ${r.status} ${t.trim().slice(0, 200)}`);
      }
    } catch (e) {
      console.warn('[WARN] Für alle löschen fehlgeschlagen:', e.message);
    }
  }
  res.json({ success: true });
});

// ── Kontaktinfo (Klick aufs Profilbild) ──────────────────────────────
// Nur Felder aus der zwischengespeicherten Kontakt-/Gruppenliste, kein eigener
// Aufruf an signal-cli
app.get('/api/contact/:chatId', (req, res) => {
  const chat = chatMap.get(req.params.chatId);
  if (!chat) return res.status(404).json({ error: 'not_found' });
  const msgs = messagesByChatId.get(chat.id) || [];
  res.json({
    id: chat.id,
    name: chat.name || chat.id,
    isGroup: !!chat.isGroup,
    number: chat.isGroup ? '' : (chat.phone || chat.id),
    profileName: chat.profileName || '',
    username: chat.username || '',
    about: chat.about || '',
    description: chat.description || '',
    total: msgs.length,
    first: msgs.length ? msgs[0].timestamp : null,
  });
});

// ── Gruppenmitglieder und Erwaehnungen ───────────────────────────────
// /v1/groups/{n}/{id} liefert members als Nummer oder, ohne bekannte Nummer, als
// UUID. Namen kommen aus der Kontaktliste. 10 Minuten zwischengespeichert.
const _participantsCache = new Map();
app.get('/api/participants/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  const chat = chatMap.get(chatId);
  if (!chat || !chat.isGroup || !PHONE_NUMBER) return res.json([]);
  const hit = _participantsCache.get(chatId);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return res.json(hit.list);
  try {
    const r = await fetch(`${SIGNAL_API}/v1/groups/${encodeURIComponent(PHONE_NUMBER)}/${encodeURIComponent(chatId)}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return res.json([]);
    const g = await r.json();
    const admins = new Set((g.admins || []).map(normPhone));
    const list = (g.members || []).map(m => {
      const isNum = /^\+?\d{6,15}$/.test(String(m));
      const number = isNum ? normPhone(m) : '';
      return { number, uuid: isNum ? '' : m, name: mentionName(number, isNum ? '' : m), admin: admins.has(normPhone(m)) };
    }).filter(p => p.number !== PHONE_NUMBER)
      .sort((a, b) => a.name.localeCompare(b.name));
    _participantsCache.set(chatId, { at: Date.now(), list });
    res.json(list);
  } catch (e) {
    res.json([]);
  }
});

// Von der Oberflaeche: [{start, length, author}]; nur gueltige Bereiche im Text
function cleanMentions(list, text) {
  if (!Array.isArray(list) || !list.length || typeof text !== 'string') return null;
  const out = list.filter(m => m && Number.isInteger(m.start) && Number.isInteger(m.length) && m.start >= 0 && m.length > 0
    && m.start + m.length <= text.length && typeof m.author === 'string' && m.author)
    .slice(0, 50).map(m => ({ start: m.start, length: m.length, author: m.author }));
  return out.length ? out : null;
}

// ── Reaktionen ───────────────────────────────────────────────────────
// emoji leer = eigene Reaktion entfernen
app.post('/api/react', async (req, res) => {
  const { chatId, msgId, emoji } = req.body;
  const msg = (messagesByChatId.get(chatId) || []).find(m => m.id === msgId);
  if (!msg) return res.status(404).json({ error: 'not_found' });
  const own = msg.reactions && msg.reactions[PHONE_NUMBER];
  const remove = !emoji;
  if (remove && !own) return res.json({ success: true });
  try {
    const r = await fetch(`${SIGNAL_API}/v1/reactions/${encodeURIComponent(PHONE_NUMBER)}`, {
      method: remove ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: chatId,
        reaction: remove ? own : emoji,
        target_author: msg.fromMe ? PHONE_NUMBER : msg.from,
        timestamp: Number(msg.fromMe ? (msg.signalTimestamp || msg.timestamp) : msg.timestamp),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      console.warn(`[WARN] Reaktion fehlgeschlagen: HTTP ${r.status} ${t.trim().slice(0, 200)}`);
      return res.status(500).json({ error: 'react_failed' });
    }
    msg.reactions = msg.reactions || {};
    if (remove) delete msg.reactions[PHONE_NUMBER];
    else msg.reactions[PHONE_NUMBER] = emoji;
    if (!Object.keys(msg.reactions).length) delete msg.reactions;
    scheduleSave();
    res.json({ success: true });
  } catch (e) {
    console.warn('[WARN] Reaktion fehlgeschlagen:', e.message);
    res.status(500).json({ error: 'react_failed' });
  }
});

// ── Lesebestaetigungen senden ────────────────────────────────────────
// Die Oberflaeche meldet, wenn ein Chat sichtbar offen ist. Bestaetigt werden
// hoechstens die letzten 20 noch nicht bestaetigten fremden Nachrichten; aeltere
// gelten als erledigt, damit nach dem Update keine Lawine an Quittungen rausgeht.
const READ_RECEIPT_BATCH = 20;
app.post('/api/read/:chatId', async (req, res) => {
  res.json({ success: true });
  const rc = chatMap.get(req.params.chatId);
  if (rc && rc.unread) { rc.unread = 0; scheduleSave(); }
  if (!SEND_READ_RECEIPTS || status !== 'linked') return;
  const msgs = messagesByChatId.get(req.params.chatId) || [];
  const pending = msgs.filter(m => !m.fromMe && !m.readSent);
  if (!pending.length) return;
  pending.forEach(m => { m.readSent = true; });
  scheduleSave();
  for (const m of pending.slice(-READ_RECEIPT_BATCH)) {
    try {
      const r = await fetch(`${SIGNAL_API}/v1/receipts/${encodeURIComponent(PHONE_NUMBER)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient: m.from, receipt_type: 'read', timestamp: Number(m.timestamp) }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) dbg(`receipt ${m.id}: HTTP ${r.status}`);
    } catch (e) { dbg(`receipt ${m.id}: ${e.message}`); }
  }
});

// ── Profilbilder ─────────────────────────────────────────────────────
// Zwischengespeichert unter /config/avatars, einmal am Tag neu geholt. Ohne
// Bild antwortet die Route 404 und die Oberflaeche zeigt die Initiale.
const AVATAR_DIR = '/config/avatars/';
const AVATAR_TTL_MS = 24 * 60 * 60 * 1000;
const _avatarInflight = new Map();
function _imgType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}
async function fetchAvatar(chatId, file, noneFile) {
  const chat = chatMap.get(chatId);
  if (!chat || !PHONE_NUMBER) return;
  const url = chat.isGroup
    ? `${SIGNAL_API}/v1/groups/${encodeURIComponent(PHONE_NUMBER)}/${encodeURIComponent(chatId)}/avatar`
    : `${SIGNAL_API}/v1/contacts/${encodeURIComponent(PHONE_NUMBER)}/${encodeURIComponent(chat.uuid || chatId)}/avatar`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    if (buf && buf.length && _imgType(buf)) {
      fs.writeFileSync(file, buf);
      try { fs.unlinkSync(noneFile); } catch (e) {}
    } else {
      fs.writeFileSync(noneFile, '');
      try { fs.unlinkSync(file); } catch (e) {}
    }
  } catch (e) { dbg(`avatar ${chatId}: ${e.message}`); }
}
app.get('/api/avatar/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (!chatMap.has(chatId)) return res.status(404).end();
  try { fs.mkdirSync(AVATAR_DIR, { recursive: true }); } catch (e) {}
  const key = crypto.createHash('sha1').update(chatId).digest('hex');
  const file = path.join(AVATAR_DIR, key + '.img');
  const noneFile = path.join(AVATAR_DIR, key + '.none');
  const age = (f) => { try { return Date.now() - fs.statSync(f).mtimeMs; } catch (e) { return Infinity; } };
  if (Math.min(age(file), age(noneFile)) > AVATAR_TTL_MS) {
    if (!_avatarInflight.has(chatId)) {
      _avatarInflight.set(chatId, fetchAvatar(chatId, file, noneFile).finally(() => _avatarInflight.delete(chatId)));
    }
    await _avatarInflight.get(chatId);
  }
  try {
    const buf = fs.readFileSync(file);
    res.set('Cache-Control', 'private, max-age=3600');
    res.type(_imgType(buf) || 'application/octet-stream').send(buf);
  } catch (e) {
    res.status(404).end();
  }
});

app.post('/api/logout', async (req, res) => {
  res.json({ success: true });
  try {
    await fetch(`${SIGNAL_API}/v1/unregister/${encodeURIComponent(PHONE_NUMBER)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delete_account: false }),
    });
  } catch (e) {}
  PHONE_NUMBER = process.env.PHONE_NUMBER || '';
  status = 'not-linked';
  qrSvg = null;
  qrUri = null;
  qrDataUrl = null;
  chatMap.clear();
  messagesByChatId.clear();
  seenMsgIds.clear();
  try { fs.unlinkSync(CHATS_FILE); } catch (e) {}
  try { fs.unlinkSync(MESSAGES_FILE); } catch (e) {}
  fetchQR();
});

// --- UI ---

// Muss vor der Seiten-Route stehen: die leitet alles ausser / und /api um
app.get('/mystatus.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(MYSTATUS_JS);
});

app.get('/{*splat}', (req, res) => {
  if (req.path !== '/' && !req.path.startsWith('/api')) {
    return res.redirect(req.baseUrl + '/');
  }
  res.send(getHtml());
});

const _SVG = {
  volume:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volumeOff: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  moon:      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  sun:       '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  disk:      '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;flex-shrink:0"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  download:  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  imageOn:   '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  imageOff:  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  trash:     '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  chevUp:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
  chevDown:  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevLeft:  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  search:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  x:         '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  smile:     '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  paperclip: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  globe:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  doc:       '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  fwd:       '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>',
  react:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  reply:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
};

// Status-Editor der Oberflaeche (mystatus.js, identisch im Telegram-Add-on).
// Signal-Storys nehmen keinen Text zum Bild; Videos laut Signal bis 30 s.
const MYSTATUS_JS = fs.readFileSync(path.join(__dirname, 'mystatus.js'), 'utf8');
const MYSTATUS_V = crypto.createHash('sha1').update(MYSTATUS_JS).digest('hex').slice(0, 10);
const MS_CFG = {
  name: 'Signal', accent: '#3a76f0', caption: false, video: true, videoMaxSec: 30,
  storyPrivacy: false, liveLocal: true, liveEdit: false, liveDelete: false, privacy: false,
  profile: { fields: ['givenName', 'familyName', 'about', 'aboutEmoji'], aboutMax: 140 },
};

function getHtml() {
  return `<!DOCTYPE html>
<html lang="de" class="${DARK_MODE ? 'dark' : 'light'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>Signal</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; height: var(--app-height, 100dvh); display: flex; flex-direction: column; background: #f0f2f5; color: #111; }

#spinner-overlay { display: flex; flex-direction: column; align-items: center; justify-content: center; position: fixed; inset: 0; background: #1b1c22; z-index: 100; gap: 20px; }
#spinner-overlay .spinner { width: 48px; height: 48px; border: 4px solid #3a76f8; border-top-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
#spinner-text { color: #fff; font-size: 16px; text-align: center; padding: 0 24px; }

#qr-overlay { display: none; flex-direction: column; align-items: center; justify-content: center; position: fixed; inset: 0; background: #1b1c22; z-index: 99; gap: 14px; padding: 24px; overflow-y: auto; }
#qr-overlay h2 { color: #fff; font-size: 20px; }
#qr-overlay p { color: #aaa; text-align: center; font-size: 14px; max-width: 360px; line-height: 1.5; }
#qr-img { background: white; padding: 12px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 14px; color: #666; }
#qr-img svg { width: 300px; height: 300px; display: block; }
#qr-uri { font-size: 10px; color: #555; word-break: break-all; max-width: 360px; text-align: center; }
#qr-refresh-btn { background: #3a76f8; color: white; border: none; padding: 8px 20px; border-radius: 8px; cursor: pointer; font-size: 14px; }
#qr-refresh-btn:hover { background: #2960d6; }

#topbar { display: none; align-items: center; background: #2c6bed; color: #fff; padding: 0 16px; height: 56px; gap: 8px; flex-shrink: 0; }
#topbar h1 { font-size: 18px; flex: 1; }
#topbar .phone { font-size: 13px; color: rgba(255,255,255,0.75); }
#storage-info { font-size: 12px; opacity: 0.6; white-space: nowrap; }
.scroll-btn { background: none; border: 1px solid rgba(255,255,255,0.4); color: #fff; padding: 4px 8px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; opacity: 0.6; }
.scroll-btn:hover { opacity: 1; }
#photo-toggle-btn { background: none; border: 1px solid rgba(255,255,255,0.4); color: rgba(255,255,255,0.7); padding: 4px 8px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
#photo-toggle-btn.active { border-color: #fff; color: #fff; background: rgba(255,255,255,0.15); }
#logout-btn, #topbar-back { background: none; border: none; color: rgba(255,255,255,0.6); cursor: pointer; padding: 6px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
#logout-btn:hover { color: #f15c5c; }
#topbar-back { display: none; }
#topbar-back:hover { color: rgba(255,255,255,0.9); }
.msg-img { width: 100%; height: auto; max-height: 360px; border-radius: 8px; cursor: zoom-in; display: block; }
.bubble.photo-bubble { padding: 0; overflow: hidden; max-width: 280px; }
.photo-placeholder { color: #3a76f8; }
.bubble-doc { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
.bubble-doc .doc-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.bubble-doc .doc-name { font-size: 13px; word-break: break-all; font-weight: 500; }

#main { display: none; flex: 1; overflow: hidden; }

#sidebar { width: 360px; min-width: 280px; background: #fff; display: flex; flex-direction: column; border-right: 1px solid #e0e0e0; }
#search-wrap { padding: 8px 12px; border-bottom: 1px solid #e0e0e0; }
#search-input { width: 100%; padding: 8px 12px; border-radius: 20px; border: none; background: #f0f2f5; font-size: 14px; outline: none; }
#chat-list { flex: 1; overflow-y: auto; }
.chat-item { display: flex; align-items: center; padding: 12px 16px; cursor: pointer; gap: 12px; border-bottom: 1px solid #f5f5f5; }
.chat-item:hover { background: #f5f5f5; }
.chat-item.active { background: #e9edf5; }
.avatar { width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 18px; color: white; flex-shrink: 0; }
.chat-info { flex: 1; overflow: hidden; }
.chat-name { font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-preview { font-size: 13px; color: #999; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
.chat-time { font-size: 12px; color: #999; white-space: nowrap; }
.chat-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.unread-badge { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #3a76f8; color: #fff; font-size: 12px; font-weight: 600; line-height: 20px; text-align: center; }

#chat-panel { flex: 1; display: flex; flex-direction: column; background: #e5ddd5; }
#chat-header { background: #1b1b21; color: #fff; padding: 12px 16px; display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
#back-btn { display: none; background: none; border: none; color: #fff; cursor: pointer; padding: 0 8px 0 0; align-items: center; justify-content: center; }
#ch-name { font-weight: 600; font-size: 16px; }
#ch-phone { font-size: 12px; color: #aaa; }
#ch-stats { font-size: 11px; color: rgba(255,255,255,0.55); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#chat-mute-btn { background: none; border: 1px solid rgba(255,255,255,0.25); color: rgba(255,255,255,0.65); padding: 5px 8px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; transition: color 0.15s, border-color 0.15s; }
#chat-mute-btn:hover { border-color: rgba(255,255,255,0.8); color: #fff; }
#chat-mute-btn.on, #chat-mute-btn.on:hover { border-color: #f0a500; color: #f0a500; }
.chat-item.muted .chat-name, .chat-item.muted .chat-preview { opacity: 0.55; }
.chat-item.muted .avatar { opacity: 0.6; }
.chat-muted-icon { display: inline-flex; opacity: 0.6; }
.chat-muted-icon svg { width: 13px; height: 13px; }
.unread-badge.muted { background: #7d8a96 !important; color: #fff !important; }
.chat-list-muted-sep { padding: 10px 16px 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #8a96a3; display: flex; align-items: center; gap: 6px; }
.chat-list-muted-sep svg { width: 12px; height: 12px; }
#fetch-media-btn, #export-btn, #msg-search-btn { background: none; border: 1px solid rgba(255,255,255,0.25); color: rgba(255,255,255,0.65); padding: 5px 8px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 12px; white-space: nowrap; transition: color 0.15s, border-color 0.15s; }
#fetch-media-btn { margin-left: auto; }
#export-btn { ${DOWNLOAD_MEDIA ? '' : 'margin-left: auto;'} }
#fetch-media-btn:hover, #export-btn:hover { border-color: rgba(255,255,255,0.8); color: #fff; }
#fetch-media-btn:disabled { opacity: 0.4; cursor: default; }
#msg-search-btn:hover { border-color: rgba(255,255,255,0.8); color: #fff; }
#msg-search-btn.active { color: #3a76f8; border-color: #3a76f8; }
#messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 4px; }
#no-chat { flex: 1; display: flex; align-items: center; justify-content: center; color: #999; font-size: 15px; }
.bubble { max-width: 65%; padding: 8px 12px; border-radius: 8px; font-size: 14px; line-height: 1.4; word-break: break-word; }
.bubble.in { background: #fff; border-bottom-left-radius: 2px; }
.bubble.out { background: #d1e3ff; border-bottom-right-radius: 2px; }
.bubble-row { display: flex; align-items: center; gap: 6px; }
.bubble-row.out { justify-content: flex-end; }
.bubble-row.in { justify-content: flex-start; }
.bubble-row.out .del-btn { order: -1; }
/* Optimistisch gerenderte Bubble: sofort sichtbar, ausgegraut bis der Server bestätigt */
.bubble-row.pending .bubble { opacity: 0.55; }
.bubble-row.pending:hover .del-btn, .bubble-row.pending:hover .fwd-btn, .bubble-row.pending:hover .reply-btn { display: none; }
.msg-pending { font-size: 11px; margin-left: 3px; vertical-align: middle; opacity: 0.8; }
.del-btn { display: none; background: none; border: none; cursor: pointer; display: none; align-items: center; justify-content: center; padding: 4px 6px; border-radius: 6px; flex-shrink: 0; }
.bubble-row:hover .del-btn { display: inline-flex; }
html.dark .del-btn { color: rgba(233,237,239,0.6); }
html.light .del-btn { color: rgba(0,0,0,0.4); }
.del-btn:hover { color: #e74c3c !important; }
.fwd-btn, .reply-btn { display: none; background: none; border: none; cursor: pointer; align-items: center; justify-content: center; padding: 4px 6px; border-radius: 6px; flex-shrink: 0; }
.bubble-row:hover .fwd-btn, .bubble-row:hover .reply-btn { display: inline-flex; }
html.dark .fwd-btn, html.dark .reply-btn { color: rgba(134,150,160,0.85); }
html.light .fwd-btn, html.light .reply-btn { color: rgba(0,0,0,0.4); }
.fwd-btn:hover { color: #3a76f8 !important; }
.reply-btn:hover { color: #3a76f8 !important; }
.quoted-block { border-left: 3px solid #3a76f8; background: rgba(58,118,248,0.08); border-radius: 4px; padding: 4px 8px; margin-bottom: 5px; overflow: hidden; }
.quoted-sender { font-size: 11px; font-weight: 600; color: #3a76f8; margin-bottom: 1px; }
.quoted-text { font-size: 12px; color: #999; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
html.dark .quoted-text { color: rgba(134,150,160,0.85); }
#reply-bar { display: none; background: #e8eef4; border-left: 3px solid #3a76f8; padding: 6px 16px; align-items: center; gap: 10px; flex-shrink: 0; }
html.dark #reply-bar { background: #1a2533; }
#reply-bar.active { display: flex; }
.reply-bar-content { flex: 1; overflow: hidden; }
#reply-bar-sender { font-size: 11px; font-weight: 600; color: #3a76f8; }
#reply-bar-text { font-size: 12px; color: #999; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#reply-close { background: none; border: none; color: #999; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 4px; flex-shrink: 0; }
#reply-close:hover { color: #e74c3c; }
#fwd-modal { display: none; position: fixed; inset: 0; z-index: 400; background: rgba(0,0,0,0.6); align-items: center; justify-content: center; }
#fwd-modal.open { display: flex; }
.fwd-modal-box { background: #202c33; border-radius: 12px; padding: 20px; max-width: 400px; width: 92%; max-height: 70vh; display: flex; flex-direction: column; box-shadow: 0 8px 32px rgba(0,0,0,0.5); }
html.light .fwd-modal-box { background: #fff; }
.fwd-modal-box h3 { font-size: 15px; font-weight: 600; margin-bottom: 12px; color: #e9edef; }
html.light .fwd-modal-box h3 { color: #111; }
#fwd-search { width: 100%; background: #2a3942; border: none; border-radius: 8px; padding: 8px 12px; color: #e9edef; font-size: 14px; outline: none; margin-bottom: 10px; }
html.light #fwd-search { background: #f0f2f5; color: #111; }
#fwd-search::placeholder { color: #8696a0; }
#fwd-chat-list { flex: 1; overflow-y: auto; }
.fwd-chat-item { display: flex; align-items: center; gap: 10px; padding: 8px 12px; cursor: pointer; border-radius: 8px; }
.fwd-chat-item:hover { background: #2a3942; }
html.light .fwd-chat-item:hover { background: #f0f2f5; }
.fwd-chat-item-name { font-size: 14px; color: #e9edef; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
html.light .fwd-chat-item-name { color: #111; }
.fwd-modal-cancel { margin-top: 12px; background: #2a3942; color: #e9edef; border: none; border-radius: 8px; padding: 8px 18px; font-size: 14px; cursor: pointer; width: 100%; }
html.light .fwd-modal-cancel { background: #e0e0e0; color: #111; }
.fwd-modal-cancel:hover { background: #3d5259; }
.bubble-time { font-size: 11px; color: #999; text-align: right; margin-top: 2px; }
.bubble-author { font-size: 12px; font-weight: 600; color: #3a76f8; margin-bottom: 2px; }
.avatar { position: relative; overflow: hidden; }
.avatar-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.react-btn { display: none; background: none; border: none; cursor: pointer; align-items: center; justify-content: center; padding: 4px 6px; border-radius: 6px; flex-shrink: 0; }
.bubble-row:hover .react-btn { display: inline-flex; }
html.dark .react-btn { color: rgba(134,150,160,0.85); }
html.light .react-btn { color: rgba(0,0,0,0.4); }
.react-btn:hover { color: #3a76f8 !important; }
#reaction-picker { position: fixed; z-index: 300; border-radius: 28px; padding: 6px 10px; display: none; gap: 2px; box-shadow: 0 2px 16px rgba(0,0,0,0.3); background: #fff; border: 1px solid #d9dbdf; }
html.dark #reaction-picker { background: #1f2c34; border-color: #2a3942; }
#reaction-picker button { background: none; border: none; font-size: 24px; cursor: pointer; padding: 3px 4px; border-radius: 50%; line-height: 1; transition: transform .1s; }
#reaction-picker button:hover { transform: scale(1.3); }
.reactions-bar { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 4px; }
.reaction-badge { display: inline-flex; align-items: center; gap: 2px; border-radius: 10px; padding: 1px 7px; font-size: 13px; cursor: pointer; border: 1px solid #d9dbdf; background: #f0f2f5; color: #111; }
html.dark .reaction-badge { background: #1f2c34; border-color: #2a3942; color: #e9edef; }
.reaction-badge.own { border-color: #3a76f8; }
.deleted-msg { font-style: italic; opacity: 0.7; }
.deleted-badge { font-size: 11px; opacity: 0.7; margin-top: 3px; }
.edited-label { font-style: italic; }
.bubble-row.deleted .react-btn, .bubble-row.deleted .reply-btn, .bubble-row.deleted .fwd-btn { display: none !important; }
#members-modal { display: none; position: fixed; inset: 0; z-index: 400; background: rgba(0,0,0,0.6); align-items: center; justify-content: center; }
#members-modal.open { display: flex; }
#members-list { overflow-y: auto; }
#members-title { font-size: 15px; font-weight: 600; margin-bottom: 12px; color: #e9edef; }
html.light #members-title { color: #111; }
.member-item { display: flex; align-items: center; gap: 10px; padding: 6px 2px; }
.member-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #e9edef; font-size: 14px; }
html.light .member-name { color: #111; }
.member-num { font-size: 12px; opacity: 0.6; }
.member-admin { font-size: 11px; color: #3a76f8; border: 1px solid #3a76f8; border-radius: 8px; padding: 0 6px; }
.chat-item .avatar { cursor: pointer; }
#contact-modal { display: none; position: fixed; inset: 0; z-index: 450; background: rgba(0,0,0,0.65); align-items: center; justify-content: center; }
#contact-modal.open { display: flex; }
.contact-modal-box { border-radius: 16px; padding: 28px 24px 20px; max-width: 320px; width: 90%; max-height: 80vh; overflow-y: auto; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 8px 32px rgba(0,0,0,0.5); background: #202c33; color: #e9edef; }
html.light .contact-modal-box { background: #fff; color: #111; }
.contact-modal-pic { position: relative; width: 96px; height: 96px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; font-size: 36px; font-weight: 600; color: #fff; flex-shrink: 0; }
.contact-modal-pic .avatar-img { cursor: zoom-in; }
.contact-modal-name { font-size: 18px; font-weight: 600; text-align: center; }
.contact-modal-number { font-size: 14px; color: #3a76f8; font-weight: 500; }
.contact-modal-sub { font-size: 13px; opacity: 0.65; text-align: center; }
.contact-modal-about { font-size: 13px; opacity: 0.8; text-align: center; max-width: 260px; word-break: break-word; white-space: pre-wrap; }
#cm-members { width: 100%; }
#cm-members:empty, .contact-modal-sub:empty, .contact-modal-about:empty, .contact-modal-number:empty { display: none; }
#mention-dropdown { position: fixed; z-index: 300; display: none; max-height: 260px; overflow-y: auto; border-radius: 10px; background: #233138; border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 2px 12px rgba(0,0,0,0.3); }
html.light #mention-dropdown { background: #fff; border-color: #ddd; }
.mention-item { padding: 8px 12px; cursor: pointer; font-size: 14px; color: #e9edef; }
html.light .mention-item { color: #111; }
.mention-item.active, .mention-item:hover { background: #2a3942; }
html.light .mention-item.active, html.light .mention-item:hover { background: #f0f2f5; }
.msg-ack { font-size: 11px; margin-left: 2px; vertical-align: middle; }
.ack-1, .ack-2 { color: rgba(0,0,0,0.4); }
.ack-3 { color: #3a76f8; }
html.dark .ack-1, html.dark .ack-2 { color: rgba(134,150,160,0.85); }
html.dark .ack-3 { color: #53bdeb; }
.day-sep { text-align: center; margin: 8px 0; }
.day-sep span { background: rgba(255,255,255,0.8); padding: 4px 12px; border-radius: 12px; font-size: 12px; color: #666; }

#input-bar { background: #f0f2f5; padding: 8px 16px; display: flex; gap: 8px; align-items: flex-end; flex-shrink: 0; position: relative; }
#emoji-picker { display: none; flex-direction: column; position: absolute; bottom: 100%; left: 0; right: 0; background: #fff; border-top: 1px solid #e0e0e0; padding: 8px 10px; height: 280px; z-index: 20; box-shadow: 0 -2px 8px rgba(0,0,0,0.08); }
#emoji-picker.open { display: flex; }
#emoji-search { width: 100%; box-sizing: border-box; padding: 6px 10px; margin-bottom: 6px; border: none; border-radius: 8px; background: #f0f2f5; color: #111; font-size: 14px; outline: none; flex: 0 0 auto; }
#emoji-search::placeholder { color: #999; }
#emoji-tabs { display: flex; gap: 2px; overflow-x: auto; flex: 0 0 auto; margin-bottom: 6px; scrollbar-width: none; }
#emoji-tabs::-webkit-scrollbar { display: none; }
.emoji-tab { background: none; border: none; font-size: 20px; cursor: pointer; padding: 4px 6px; border-radius: 8px; line-height: 1; opacity: 0.55; flex: 0 0 auto; }
.emoji-tab.active { opacity: 1; background: #e7e7e7; }
.emoji-grid { display: flex; flex-wrap: wrap; gap: 2px; align-content: flex-start; overflow-y: auto; flex: 1 1 auto; }
.emoji-empty { color: #999; font-size: 13px; padding: 12px; }
.emoji-btn { background: none; border: none; font-size: 22px; cursor: pointer; padding: 3px 5px; border-radius: 6px; line-height: 1; }
.emoji-btn:hover { background: #f0f2f5; }
#emoji-toggle { background: none; border: none; cursor: pointer; padding: 6px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
#emoji-toggle:hover { background: rgba(0,0,0,0.08); }
#input-bar #attach-btn { background: none; border: none; cursor: pointer; padding: 6px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #888; }
#input-bar #attach-btn:hover { background: rgba(0,0,0,0.08); }
#attach-bar { display: none; align-items: center; gap: 10px; padding: 6px 16px; font-size: 13px; background: #e8eef4; border-top: 1px solid #d0d8e0; color: #333; }
#attach-bar.visible { display: flex; }
#attach-bar .attach-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#attach-bar .attach-clear { background: none; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; color: #e74c3c; padding: 2px 6px; border-radius: 4px; flex-shrink: 0; }
#file-input { display: none; }
html.dark #input-bar #attach-btn { color: #8696a0; }
html.dark #attach-bar { background: #1a2533; border-color: #2a3942; color: #c1c9d4; }
#msg-input { flex: 1; padding: 10px 14px; border-radius: 20px; border: none; background: #fff; font-size: 14px; outline: none; resize: none; max-height: 120px; overflow-y: auto; font-family: inherit; }
#send-btn { width: 40px; height: 40px; border-radius: 50%; border: none; background: #3a76f8; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
#send-btn:hover { background: #2960d6; }

/* ── Nachrichtensuche ── */
#msg-search-bar { display: none; align-items: center; gap: 8px; padding: 6px 12px; flex-shrink: 0; background: #161b22; border-bottom: 1px solid rgba(255,255,255,0.08); }
#msg-search-bar.open { display: flex; }
#msg-search-input { flex: 1; border: none; border-radius: 16px; padding: 6px 12px; font-size: 13px; outline: none; font-family: inherit; background: #2a3942; color: #e9edef; }
#msg-search-input::placeholder { color: #8696a0; }
#msg-search-count { font-size: 12px; color: rgba(255,255,255,0.6); white-space: nowrap; min-width: 40px; text-align: right; }
.msg-search-nav-btn { background: none; border: none; color: rgba(255,255,255,0.6); cursor: pointer; padding: 4px; border-radius: 4px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.msg-search-nav-btn:hover { color: #fff; background: rgba(255,255,255,0.1); }
#msg-search-close { background: none; border: none; color: rgba(255,255,255,0.5); cursor: pointer; padding: 4px; border-radius: 4px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
#msg-search-close:hover { color: #e74c3c; }
.msg-highlight { background: rgba(255,235,59,0.35); border-radius: 3px; }
.msg-highlight-active { background: rgba(255,165,0,0.6); border-radius: 3px; outline: 1px solid rgba(255,165,0,0.9); }

@media (max-width: 768px) {
  #sidebar { width: 100%; max-width: 100%; border-right: none; }
  #chat-panel { display: none; }
  #back-btn { display: none !important; }
  body.chat-open #sidebar { display: none; }
  body.chat-open #chat-panel { display: flex; }
  #lang-btn { display: none !important; }
  #topbar { gap: 6px; }
  #topbar .phone { display: none; }
  #ch-stats { white-space: normal; font-size: 10px; overflow: visible; text-overflow: unset; }
  body.chat-open #topbar h1 { display: none; }
  body.chat-open #topbar-back { display: inline-flex; margin-right: auto; }
}

html.dark body { background: #0b141a; color: #e9edef; }
html.dark #sidebar { background: #111b21; border-color: #2a3942; }
html.dark #search-wrap { border-color: #2a3942; }
html.dark #search-input { background: #2a3942; color: #e9edef; }
html.dark .chat-item { border-color: #1e2b32; }
html.dark .chat-item:hover { background: #202c33; }
html.dark .chat-item.active { background: #2a3942; }
html.dark .chat-name { color: #e9edef; }
html.dark .chat-preview { color: #8696a0; }
html.dark .chat-time { color: #8696a0; }
html.dark #chat-panel { background: #0b141a; }
html.dark .bubble.in { background: #202c33; color: #e9edef; }
html.dark .bubble.out { background: #1d3c8a; color: #e9edef; }
html.dark .bubble-time { color: rgba(134,150,160,0.85); }
html.dark .day-sep span { background: rgba(17,27,33,0.9); color: #8696a0; }
html.dark #no-chat { color: #8696a0; }
html.dark #input-bar { background: #202c33; }
html.dark #msg-input { background: #2a3942; color: #e9edef; }
html.dark #emoji-picker { background: #202c33; border-color: #2a3942; }
html.dark .emoji-btn:hover { background: #2a3942; }
html.dark #emoji-toggle { color: #8696a0; }

#chat-filter { display: flex; border-bottom: 1px solid #e0e0e0; background: #fff; }
.filter-tab { flex: 1; padding: 8px 4px; font-size: 12px; text-align: center; cursor: pointer; border: none; background: none; color: #666; border-bottom: 2px solid transparent; transition: all 0.15s; }
.filter-tab.active { color: #3a76f8; border-bottom-color: #3a76f8; font-weight: 600; }
.filter-tab:hover { background: #f5f5f5; }
html.dark #chat-filter { background: #111b21; border-color: #2a3942; }
html.dark .filter-tab { color: #8696a0; }
html.dark .filter-tab.active { color: #3a76f8; border-bottom-color: #3a76f8; }
html.dark .filter-tab:hover { background: #202c33; }
.avatar.type-group { font-size: 20px; }
#logout-modal { display:none; position:fixed; inset:0; z-index:500; background:rgba(0,0,0,0.6); align-items:center; justify-content:center; }
#logout-modal.open { display:flex; }
.logout-modal-box { background:#1b1b21; border-radius:12px; padding:24px; max-width:360px; width:90%; box-shadow:0 8px 32px rgba(0,0,0,0.5); }
html.light .logout-modal-box { background:#fff; }
.logout-modal-box p { color:#e9edef; font-size:14px; line-height:1.6; margin-bottom:20px; }
html.light .logout-modal-box p { color:#111; }
.logout-modal-actions { display:flex; justify-content:flex-end; gap:10px; }
.logout-modal-actions button { padding:8px 18px; border-radius:8px; border:none; font-size:14px; cursor:pointer; }
.logout-modal-no { background:#2a3942; color:#e9edef; }
html.light .logout-modal-no { background:#e0e0e0; color:#111; }
.logout-modal-no:hover { background:#3d5259; }
.logout-modal-yes { background:#f15c5c; color:#fff; }
.logout-modal-yes:hover { background:#d94444; }
/* ── Offline-Banner ── */
#offline-banner { display:none; position:fixed; inset:0; z-index:800; background:rgba(0,0,0,0.72); backdrop-filter:blur(4px); -webkit-backdrop-filter:blur(4px); flex-direction:column; align-items:center; justify-content:center; gap:14px; }
.ob-icon { font-size:44px; animation:ob-pulse 1.8s ease-in-out infinite; }
.ob-title { font-size:16px; font-weight:600; color:#e9edef; }
.ob-sub { font-size:13px; color:#8696a0; }
.ob-reload { background:#2a3942; border:1px solid #3d5259; color:#e9edef; border-radius:8px; padding:8px 22px; font-size:13px; cursor:pointer; margin-top:4px; }
.ob-reload:hover { background:#3d5259; border-color:#5a7a87; }
@keyframes ob-pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
</style>
</head>
<body>

<div id="spinner-overlay">
  <div class="spinner"></div>
  <div id="spinner-text" data-i18n="spinnerStart">Starte Signal…</div>
</div>

<div id="qr-overlay">
  <h2 data-i18n="qrTitle">Signal verknüpfen</h2>
  <p data-i18n="qrInstr">Signal öffnen → Einstellungen → Verknüpfte Geräte → Gerät hinzufügen → QR-Code scannen</p>
  <div id="qr-img" data-i18n="qrLoading">Lade QR-Code…</div>
  <button id="qr-refresh-btn" onclick="refreshQR()" data-i18n="qrRefreshBtn">QR-Code neu laden</button>
  <p id="qr-uri"></p>
</div>

<div id="topbar">
  <button id="topbar-back" onclick="closeChat()" title="Zurück" data-i18n-title="btnBack"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><polyline points="15 18 9 12 15 6"/></svg></button>
  <h1 ondblclick="sigConsoleToggle()" style="cursor:default;user-select:none;" title="Doppelklick: Console" data-i18n-title="consoleHint">Signal</h1>
  <button id="theme-btn" onclick="toggleTheme()" title="Dark / Light Mode" style="background:none;border:none;cursor:pointer;padding:4px 2px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.75;color:inherit;"></button>
  <span class="phone" id="my-phone"></span>
  <span id="storage-info"></span>
  ${DOWNLOAD_MEDIA ? `<button id="photo-toggle-btn" class="active" onclick="togglePhotos()" data-i18n-title="photosOn" title="Medien AN">${_SVG.imageOn}</button>` : ''}
  ${DOWNLOAD_MEDIA ? `<button class="scroll-btn" onclick="cleanupMedia()" data-i18n-title="cleanupTitle" title="Verwaiste Mediendateien löschen">${_SVG.trash}</button>` : ''}
  <button class="scroll-btn" onclick="scrollMsgs(\'top\')" data-i18n-title="btnScrollUp" title="Nach oben">${_SVG.chevUp}</button>
  <button class="scroll-btn" onclick="scrollMsgs(\'bottom\')" data-i18n-title="btnScrollDown" title="Nach unten">${_SVG.chevDown}</button>
  <button id="lang-btn" class="scroll-btn" onclick="switchLang()" title="Sprache / Language / Idioma" style="gap:4px;padding:0 8px;">${_SVG.globe} DE</button>
  <button id="logout-btn" onclick="confirmLogout()" data-i18n-title="btnLogout" title="Abmelden"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></button>
</div>

<div id="main">
  <div id="sidebar">
    <div id="search-wrap">
      <input id="search-input" type="text" placeholder="Suchen…" data-i18n-pl="searchPlaceholder" oninput="filterChats(this.value)">
    </div>
    <div id="chat-filter">
      <button class="filter-tab active" onclick="setFilter('all')" data-filter="all" data-i18n="filterAll">Alle</button>
      <button class="filter-tab" onclick="setFilter('private')" data-filter="private" data-i18n="filterPrivate">Privat</button>
      <button class="filter-tab" onclick="setFilter('group')" data-filter="group" data-i18n="filterGroups">Gruppen</button>
    </div>
    <div id="chat-list"></div>
  </div>
  <div id="chat-panel">
    <div id="chat-header">
      <button id="back-btn" onclick="closeChat()">${_SVG.chevLeft}</button>
      <div class="avatar" id="ch-avatar" style="width:36px;height:36px;font-size:14px;background:#3a76f8">?</div>
      <div style="flex:1;overflow:hidden">
        <div id="ch-name" data-i18n="noChatSelected">Kein Chat ausgewählt</div>
        <div id="ch-phone"></div>
        <div id="ch-stats"></div>
      </div>
      ${DOWNLOAD_MEDIA ? `<button id="fetch-media-btn" onclick="fetchMedia()" data-i18n-title="fetchMediaTitle" title="Fehlende Fotos herunterladen">${_SVG.download}</button>` : ''}
      <button id="members-btn" onclick="showMembers()" data-i18n-title="membersTitle" title="Mitglieder" style="display:none">👥</button>
      <button id="chat-mute-btn" onclick="toggleChatMute()" title="">${_SVG.volume}</button>
      <button id="msg-search-btn" onclick="toggleMsgSearch()" data-i18n-title="msgSearchTitle" title="In Nachrichten suchen">${_SVG.search}</button>
      <button id="export-btn" onclick="exportChat()" data-i18n-title="ttExport" title="Chat exportieren">${_SVG.disk}</button>
    </div>
    <div id="msg-search-bar">
      <input id="msg-search-input" type="text" placeholder="Nachrichten durchsuchen…" data-i18n-pl="msgSearchPlaceholder" oninput="onMsgSearchInput()" onkeydown="if(event.key==='Enter'){stepMsgSearch(event.shiftKey?-1:1);}if(event.key==='Escape'){closeMsgSearch();}">
      <span id="msg-search-count"></span>
      <button class="msg-search-nav-btn" onclick="stepMsgSearch(-1)" title="Vorheriger Treffer" data-i18n-title="searchPrev">${_SVG.chevUp}</button>
      <button class="msg-search-nav-btn" onclick="stepMsgSearch(1)" title="Nächster Treffer" data-i18n-title="searchNext">${_SVG.chevDown}</button>
      <button id="msg-search-close" onclick="closeMsgSearch()">${_SVG.x}</button>
    </div>
    <div id="messages"><div id="no-chat" data-i18n="noChatSelected">Wähle einen Chat aus der Liste</div></div>
    <div id="reply-bar">
      <div class="reply-bar-content">
        <div id="reply-bar-sender"></div>
        <div id="reply-bar-text"></div>
      </div>
      <button id="reply-close" onclick="clearReply()">${_SVG.x}</button>
    </div>
    <div id="attach-bar">
      ${_SVG.paperclip}
      <span class="attach-name" id="attach-name"></span>
      <button class="attach-clear" onclick="clearAttach()" title="Entfernen" data-i18n-title="attachRemove">${_SVG.x}</button>
    </div>
    <div id="input-bar">
      <div id="emoji-picker">
        <input id="emoji-search" type="text" data-i18n-pl="emojiSearch" placeholder="Suchen…" oninput="onEmojiSearch(this.value)">
        <div id="emoji-tabs"></div>
        <div class="emoji-grid" id="emoji-grid"></div>
      </div>
      <input type="file" id="file-input" onchange="onFileSelected(this)">
      <button id="emoji-toggle" onclick="toggleEmojiPicker(event)" data-i18n-title="emojiTitle" title="Emoji">${_SVG.smile}</button>
      <button id="attach-btn" onclick="document.getElementById('file-input').click()" data-i18n-title="attachTitle" title="Datei anhängen">${_SVG.paperclip}</button>
      <textarea id="msg-input" rows="1" placeholder="Nachricht…" data-i18n-pl="msgPlaceholder" onkeydown="handleKey(event)" oninput="autoResize(this)"></textarea>
      <button id="send-btn" onclick="sendMsg()">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg>
      </button>
    </div>
  </div>
</div>

<script>
    (function() {
      function setAppHeight() {
        var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        document.documentElement.style.setProperty('--app-height', h + 'px');
      }
      if (window.visualViewport) window.visualViewport.addEventListener('resize', setAppHeight);
      window.addEventListener('resize', setAppHeight);
      setAppHeight();
    })();

const LANG = {
  de: {
    spinnerStart: 'Starte Signal…', spinnerConnect: 'Verbinde…', spinnerLogout: 'Abmelden…',
    spinnerError: (e) => 'Fehler: ' + e,
    qrTitle: 'Signal verknüpfen',
    qrInstr: 'Signal öffnen → Einstellungen → Verknüpfte Geräte → Gerät hinzufügen → QR-Code scannen',
    qrLoading: 'Lade QR-Code…', qrLoadingLong: 'Lade QR-Code… (kann bis zu 60s dauern)',
    qrError: (e) => 'Fehler: ' + e, qrRefreshBtn: 'QR-Code neu laden',
    photosOn: 'Medien AN', photosOff: 'Medien AUS',
    cleanupTitle: 'Verwaiste Mediendateien löschen',
    btnScrollUp: 'Nach oben', btnScrollDown: 'Nach unten', btnLogout: 'Abmelden',
    logoutConfirmMsg: 'Möchtest du dich wirklich abmelden?', btnYes: 'Ja', btnNo: 'Nein',
    searchPlaceholder: 'Suchen…', noChatSelected: 'Wähle einen Chat aus der Liste',
    noMessages: 'Noch keine Nachrichten',
    btnFetchMedia: '📥', fetchMediaTitle: 'Fehlende Fotos herunterladen',
    fetchMediaLoading: '⏳ Lade…', fetchMediaDone: '✓ Alle geladen',
    fetchMediaCount: (n) => '⏳ ' + n + ' Fotos…',
    msgPlaceholder: 'Nachricht…', btnDelete: 'Löschen', btnReact: 'Reagieren', signalName: 'Signal-Name', reactionRemove: 'Klicken zum Entfernen', deletedMsg: 'Diese Nachricht wurde gelöscht', deletedBadge: 'vom Absender gelöscht', edited: 'bearbeitet', membersTitle: 'Mitglieder', admin: 'Admin', noMembers: 'Keine Mitglieder gefunden', ttReply: 'Antworten', ttForward: 'Weiterleiten', emojiTitle: 'Emoji', attachTitle: 'Datei anhängen', ttExport: 'Chat als HTML exportieren',
    emojiSearch:'Suchen…', emojiNone:'Keine Treffer', emojiRecent:'Zuletzt', emojiCatSmileys:'Smileys & Personen', emojiCatAnimals:'Tiere & Natur', emojiCatFood:'Essen & Trinken', emojiCatActivity:'Aktivitäten', emojiCatTravel:'Reisen & Orte', emojiCatObjects:'Objekte', emojiCatSymbols:'Symbole', emojiCatFlags:'Flaggen',
    errSend: (e) => 'Fehler: ' + e,
    statsMsg: 'Nachrichten', statsSince: 'seit',
    cleanupConfirm: 'Verwaiste Mediendateien löschen (nicht mehr referenzierte Fotos)?',
    cleanupSuccess: (c, mb) => c + ' Datei(en) gelöscht, ' + mb + ' MB freigegeben.',
    cleanupError: (e) => 'Fehler beim Cleanup: ' + e,
    filterAll: 'Alle', filterPrivate: 'Privat', filterGroups: 'Gruppen',
    offlineTitle: 'Verbindung unterbrochen', offlineSub: 'Stelle Verbindung wieder her…', offlineReload: 'Neu laden',
    ttMuteOff: 'Chat stummschalten — rutscht ans Listenende, keine Benachrichtigung, zählt nicht mehr bei neuen Nachrichten', ttMuteOn: 'Chat ist stummgeschaltet — Klick hebt die Stummschaltung auf', mutedSection: 'Stummgeschaltet',
    msgSearchTitle: 'In Nachrichten suchen',
    voiceMsg: '🎵 Sprachnachricht', photoMsg: '📷 Foto', videoMsg: '📹 Video', errShort: 'Fehler',
    fwdTitle: '↪ Weiterleiten an…', fwdSearch: '🔍 Chat suchen…', btnCancel: 'Abbrechen', btnBack: 'Zurück', consoleHint: 'Doppelklick: Console',
    msgSearchPlaceholder: 'Nachrichten durchsuchen…', searchPrev: 'Vorheriger Treffer', searchNext: 'Nächster Treffer', attachRemove: 'Entfernen', consoleFilter: 'Text filtern…',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Gesamt /config: ' + mb + ' MB\\nMedienordner: ' + mediaMb + ' MB von ' + at + ' MB (' + pct + '%)\\nAuto-Delete startet bei ' + at + ' MB → löscht auf ' + to + ' MB',
  },
  en: {
    spinnerStart: 'Starting Signal…', spinnerConnect: 'Connecting…', spinnerLogout: 'Logging out…',
    spinnerError: (e) => 'Error: ' + e,
    qrTitle: 'Link Signal',
    qrInstr: 'Open Signal → Settings → Linked Devices → Link a Device → Scan QR code',
    qrLoading: 'Loading QR code…', qrLoadingLong: 'Loading QR code… (may take up to 60s)',
    qrError: (e) => 'Error: ' + e, qrRefreshBtn: 'Reload QR code',
    photosOn: 'Media ON', photosOff: 'Media OFF',
    cleanupTitle: 'Delete orphaned media files',
    btnScrollUp: 'Scroll up', btnScrollDown: 'Scroll down', btnLogout: 'Log out',
    logoutConfirmMsg: 'Do you really want to log out?', btnYes: 'Yes', btnNo: 'No',
    searchPlaceholder: 'Search…', noChatSelected: 'Select a chat from the list',
    noMessages: 'No messages yet',
    btnFetchMedia: '📥', fetchMediaTitle: 'Download missing photos',
    fetchMediaLoading: '⏳ Loading…', fetchMediaDone: '✓ All loaded',
    fetchMediaCount: (n) => '⏳ ' + n + ' photos…',
    msgPlaceholder: 'Message…', btnDelete: 'Delete', btnReact: 'React', signalName: 'Signal name', reactionRemove: 'Click to remove', deletedMsg: 'This message was deleted', deletedBadge: 'deleted by sender', edited: 'edited', membersTitle: 'Members', admin: 'Admin', noMembers: 'No members found', ttReply: 'Reply', ttForward: 'Forward', emojiTitle: 'Emoji', attachTitle: 'Attach file', ttExport: 'Export chat as HTML',
    emojiSearch:'Search…', emojiNone:'No results', emojiRecent:'Recent', emojiCatSmileys:'Smileys & People', emojiCatAnimals:'Animals & Nature', emojiCatFood:'Food & Drink', emojiCatActivity:'Activities', emojiCatTravel:'Travel & Places', emojiCatObjects:'Objects', emojiCatSymbols:'Symbols', emojiCatFlags:'Flags',
    errSend: (e) => 'Error: ' + e,
    statsMsg: 'messages', statsSince: 'since',
    cleanupConfirm: 'Delete orphaned media files (photos no longer referenced)?',
    cleanupSuccess: (c, mb) => c + ' file(s) deleted, ' + mb + ' MB freed.',
    cleanupError: (e) => 'Cleanup error: ' + e,
    filterAll: 'All', filterPrivate: 'Private', filterGroups: 'Groups',
    offlineTitle: 'Connection lost', offlineSub: 'Reconnecting…', offlineReload: 'Reload',
    ttMuteOff: 'Mute chat — moves to the end of the list, no notifications, no longer counted for new messages', ttMuteOn: 'Chat is muted — click to unmute', mutedSection: 'Muted',
    msgSearchTitle: 'Search in messages',
    voiceMsg: '🎵 Voice message', photoMsg: '📷 Photo', videoMsg: '📹 Video', errShort: 'Error',
    fwdTitle: '↪ Forward to…', fwdSearch: '🔍 Search chat…', btnCancel: 'Cancel', btnBack: 'Back', consoleHint: 'Double-click: console',
    msgSearchPlaceholder: 'Search messages…', searchPrev: 'Previous match', searchNext: 'Next match', attachRemove: 'Remove', consoleFilter: 'Filter text…',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Total /config: ' + mb + ' MB\\nMedia folder: ' + mediaMb + ' MB of ' + at + ' MB (' + pct + '%)\\nAuto-delete starts at ' + at + ' MB → cleans to ' + to + ' MB',
  },
  es: {
    spinnerStart: 'Iniciando Signal…', spinnerConnect: 'Conectando…', spinnerLogout: 'Cerrando sesión…',
    spinnerError: (e) => 'Error: ' + e,
    qrTitle: 'Vincular Signal',
    qrInstr: 'Abre Signal → Ajustes → Dispositivos vinculados → Vincular nuevo dispositivo → Escanear código QR',
    qrLoading: 'Cargando código QR…', qrLoadingLong: 'Cargando código QR… (puede tardar hasta 60 s)',
    qrError: (e) => 'Error: ' + e, qrRefreshBtn: 'Recargar código QR',
    photosOn: 'Multimedia ACTIVADO', photosOff: 'Multimedia DESACTIVADO',
    cleanupTitle: 'Eliminar archivos multimedia huérfanos',
    btnScrollUp: 'Ir arriba', btnScrollDown: 'Ir abajo', btnLogout: 'Cerrar sesión',
    logoutConfirmMsg: '¿Seguro que quieres cerrar sesión?', btnYes: 'Sí', btnNo: 'No',
    searchPlaceholder: 'Buscar…', noChatSelected: 'Selecciona un chat de la lista',
    noMessages: 'Aún no hay mensajes',
    btnFetchMedia: '📥', fetchMediaTitle: 'Descargar las fotos que faltan',
    fetchMediaLoading: '⏳ Cargando…', fetchMediaDone: '✓ Todo cargado',
    fetchMediaCount: (n) => '⏳ ' + n + ' fotos…',
    msgPlaceholder: 'Mensaje…', btnDelete: 'Eliminar', btnReact: 'Reaccionar', signalName: 'Nombre en Signal', reactionRemove: 'Haz clic para quitarla', deletedMsg: 'Este mensaje se ha eliminado', deletedBadge: 'eliminado por el remitente', edited: 'editado', membersTitle: 'Miembros', admin: 'Admin', noMembers: 'No se han encontrado miembros', ttReply: 'Responder', ttForward: 'Reenviar', emojiTitle: 'Emoji', attachTitle: 'Adjuntar archivo', ttExport: 'Exportar chat como HTML',
    emojiSearch:'Buscar…', emojiNone:'Sin resultados', emojiRecent:'Recientes', emojiCatSmileys:'Emoticonos y personas', emojiCatAnimals:'Animales y naturaleza', emojiCatFood:'Comida y bebida', emojiCatActivity:'Actividades', emojiCatTravel:'Viajes y lugares', emojiCatObjects:'Objetos', emojiCatSymbols:'Símbolos', emojiCatFlags:'Banderas',
    errSend: (e) => 'Error: ' + e,
    statsMsg: 'mensajes', statsSince: 'desde',
    cleanupConfirm: '¿Eliminar archivos multimedia huérfanos (fotos que ya no se usan)?',
    cleanupSuccess: (c, mb) => c + ' archivo(s) eliminado(s), ' + mb + ' MB liberados.',
    cleanupError: (e) => 'Error en la limpieza: ' + e,
    filterAll: 'Todos', filterPrivate: 'Privados', filterGroups: 'Grupos',
    offlineTitle: 'Conexión perdida', offlineSub: 'Reconectando…', offlineReload: 'Recargar',
    ttMuteOff: 'Silenciar chat — pasa al final de la lista, sin notificaciones, ya no cuenta para mensajes nuevos', ttMuteOn: 'Chat silenciado — haz clic para quitar el silencio', mutedSection: 'Silenciados',
    msgSearchTitle: 'Buscar en los mensajes',
    voiceMsg: '🎵 Mensaje de voz', photoMsg: '📷 Foto', videoMsg: '📹 Vídeo', errShort: 'Error',
    fwdTitle: '↪ Reenviar a…', fwdSearch: '🔍 Buscar chat…', btnCancel: 'Cancelar', btnBack: 'Atrás', consoleHint: 'Doble clic: consola',
    msgSearchPlaceholder: 'Buscar mensajes…', searchPrev: 'Resultado anterior', searchNext: 'Resultado siguiente', attachRemove: 'Quitar', consoleFilter: 'Filtrar texto…',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Total /config: ' + mb + ' MB\\nCarpeta multimedia: ' + mediaMb + ' MB de ' + at + ' MB (' + pct + '%)\\nEl borrado automático empieza en ' + at + ' MB → reduce a ' + to + ' MB',
  },
};
const _browserLang = (() => { const l = (navigator.language || '').toLowerCase(); return l.startsWith('de') ? 'de' : l.startsWith('es') ? 'es' : 'en'; })();
let lang = localStorage.getItem('signal_lang') || _browserLang;
if (!LANG[lang]) lang = 'en';
// ── Nachrichtensuche ──────────────────────────────────────────────────────────
// _msgSearchMatches: serverseitige Treffer [{id, timestamp}] (neueste zuerst)
let _msgSearchMatches = [], _msgSearchIdx = -1, _msgSearchQuery = '', _searchTimer = null;
// Pagination: aktuell geladene Nachrichten je Chat; ältere werden beim
// Hochscrollen nachgeladen. _historyMode pausiert den Live-Poll beim Treffer-Sprung.
const _view = {}, _oldestTs = {}, _noMoreOlder = {}, _historyMode = {};
let _loadingOlder = false;
function toggleMsgSearch() {
  const bar = document.getElementById('msg-search-bar');
  if (!bar) return;
  if (bar.classList.contains('open')) { closeMsgSearch(); return; }
  bar.classList.add('open');
  document.getElementById('msg-search-btn').classList.add('active');
  const inp = document.getElementById('msg-search-input');
  if (inp) { inp.value = ''; inp.focus(); }
  _msgSearchMatches = []; _msgSearchIdx = -1;
  updateMsgSearchCount();
}
function closeMsgSearch() {
  const bar = document.getElementById('msg-search-bar');
  if (bar) bar.classList.remove('open');
  const btn = document.getElementById('msg-search-btn');
  if (btn) btn.classList.remove('active');
  const inp = document.getElementById('msg-search-input');
  if (inp) inp.value = '';
  clearTimeout(_searchTimer);
  clearMsgHighlights();
  _msgSearchMatches = []; _msgSearchIdx = -1; _msgSearchQuery = '';
  updateMsgSearchCount();
  exitHistoryMode(); // zurück in den Live-Modus, falls ein altes Verlauf-Fenster offen war
}
function exitHistoryMode() {
  const cid = selectedChatId;
  if (cid && _historyMode[cid]) {
    _historyMode[cid] = false;
    _view[cid] = null; _oldestTs[cid] = null; _noMoreOlder[cid] = false;
    _lastMsgFingerprint[cid] = '';
    loadMessages(cid, true);
  }
}
function clearMsgHighlights() {
  document.querySelectorAll('#messages .msg-highlight, #messages .msg-highlight-active').forEach(function(el) {
    const parent = el.parentNode;
    if (parent) { parent.replaceChild(document.createTextNode(el.textContent), el); parent.normalize(); }
  });
}
function updateMsgSearchCount() {
  const el = document.getElementById('msg-search-count');
  if (!el) return;
  el.textContent = _msgSearchMatches.length === 0 ? '' : (_msgSearchIdx + 1) + ' / ' + _msgSearchMatches.length;
}
// Serverseitige Suche über den gesamten Verlauf (debounced)
function onMsgSearchInput() {
  const inp = document.getElementById('msg-search-input');
  if (!inp) return;
  const q = inp.value.trim();
  _msgSearchQuery = q;
  clearTimeout(_searchTimer);
  clearMsgHighlights();
  if (!q) { _msgSearchMatches = []; _msgSearchIdx = -1; updateMsgSearchCount(); return; }
  _searchTimer = setTimeout(async function() {
    if (!selectedChatId) return;
    try {
      const results = await fetch(api('/api/search/' + encodeURIComponent(selectedChatId) + '?q=' + encodeURIComponent(q))).then(r => r.json());
      _msgSearchMatches = Array.isArray(results) ? results : [];
      _msgSearchIdx = _msgSearchMatches.length ? 0 : -1;
      updateMsgSearchCount();
      if (_msgSearchMatches.length) jumpToResult(0);
    } catch(e) {}
  }, 250);
}
function highlightInNode(node, qLow, q) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent;
    const idx = text.toLowerCase().indexOf(qLow);
    if (idx === -1) return;
    const before = document.createTextNode(text.slice(0, idx));
    const mark = document.createElement('mark');
    mark.className = 'msg-highlight';
    mark.textContent = text.slice(idx, idx + q.length);
    const after = document.createTextNode(text.slice(idx + q.length));
    const parent = node.parentNode;
    parent.insertBefore(before, node); parent.insertBefore(mark, node); parent.insertBefore(after, node); parent.removeChild(node);
    highlightInNode(after, qLow, q);
    return;
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    if (node.classList && (node.classList.contains('bubble-time') || node.classList.contains('quoted-block'))) return;
    Array.from(node.childNodes).forEach(function(child) { highlightInNode(child, qLow, q); });
  }
}
// Zu einem Treffer springen: geladen → markieren+scrollen, sonst Verlauf-Fenster laden
async function jumpToResult(idx) {
  const r = _msgSearchMatches[idx];
  if (!r || !selectedChatId) return;
  clearMsgHighlights();
  let row = document.querySelector('.bubble-row[data-msgid="' + r.id + '"]');
  if (!row) {
    try {
      const win = await fetch(api('/api/messages/' + encodeURIComponent(selectedChatId) + '?around=' + r.timestamp + '&limit=60')).then(r => r.json());
      if (Array.isArray(win) && win.length) {
        _view[selectedChatId] = win;
        _oldestTs[selectedChatId] = win[0].timestamp;
        _noMoreOlder[selectedChatId] = false;
        _historyMode[selectedChatId] = true;
        renderMessages(win);
        row = document.querySelector('.bubble-row[data-msgid="' + r.id + '"]');
      }
    } catch(e) {}
  }
  if (row) {
    const bubble = row.querySelector('.bubble');
    if (bubble && _msgSearchQuery) highlightInNode(bubble, _msgSearchQuery.toLowerCase(), _msgSearchQuery);
    const mark = row.querySelector('.msg-highlight');
    if (mark) mark.className = 'msg-highlight-active';
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}
function stepMsgSearch(dir) {
  if (_msgSearchMatches.length === 0) return;
  _msgSearchIdx = (_msgSearchIdx + dir + _msgSearchMatches.length) % _msgSearchMatches.length;
  updateMsgSearchCount();
  jumpToResult(_msgSearchIdx);
}

function t(key) { const v = LANG[lang][key]; return (typeof v === 'function' || v === undefined) ? (LANG.de[key] || key) : v; }
function tf(key, ...args) { const v = LANG[lang][key]; return typeof v === 'function' ? v(...args) : (LANG.de[key] ? LANG.de[key](...args) : key); }
function locale() { return lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB'; }
function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-pl]').forEach(el => { el.placeholder = t(el.dataset.i18nPl); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  const lb = document.getElementById('lang-btn');
  if (lb) lb.innerHTML = '${_SVG.globe} ' + lang.toUpperCase();
  document.documentElement.lang = lang;
  const fmb = document.getElementById('fetch-media-btn');
  if (fmb && !fmb.disabled) fmb.innerHTML = '${_SVG.download}';
  const ptb = document.getElementById('photo-toggle-btn');
  if (ptb) ptb.title = document.getElementById('photo-toggle-btn').classList.contains('active') ? t('photosOn') : t('photosOff');
}
function switchLang() {
  lang = lang === 'de' ? 'en' : lang === 'en' ? 'es' : 'de';
  localStorage.setItem('signal_lang', lang);
  applyLang();
}
function applyTheme() {
  var isDark = document.documentElement.classList.contains('dark');
  var btn = document.getElementById('theme-btn');
  if (btn) btn.innerHTML = isDark ? '${_SVG.sun}' : '${_SVG.moon}';
}
function toggleTheme() {
  var html = document.documentElement;
  var nowDark = html.classList.contains('dark');
  html.classList.toggle('dark', !nowDark);
  html.classList.toggle('light', nowDark);
  localStorage.setItem('signal_theme', nowDark ? 'light' : 'dark');
  applyTheme();
}
(function() {
  var saved = localStorage.getItem('signal_theme');
  if (saved) { document.documentElement.classList.remove('dark', 'light'); document.documentElement.classList.add(saved); }
  applyTheme();
})();

const BASE = location.pathname.replace(/\\/$/, '');
let currentStatus = '';
let selectedChatId = null;
let allChats = [];
let currentFilter = 'all';
let _lastMsgFingerprint = {};
let lastSeenTime = JSON.parse(localStorage.getItem('signal_last_seen') || '{}');
let showPhotos = ${DOWNLOAD_MEDIA} && localStorage.getItem('signal_show_photos') !== 'false';

function api(path) { return BASE + path; }

function showSpinner(msg) {
  document.getElementById('spinner-overlay').style.display = 'flex';
  document.getElementById('spinner-text').textContent = msg || t('spinnerConnect');
  document.getElementById('topbar').style.display = 'none';
  document.getElementById('main').style.display = 'none';
  document.getElementById('qr-overlay').style.display = 'none';
  currentStatus = '';
}

function showQR() {
  document.getElementById('spinner-overlay').style.display = 'none';
  document.getElementById('qr-overlay').style.display = 'flex';
  document.getElementById('topbar').style.display = 'none';
  document.getElementById('main').style.display = 'none';
  loadQR();
}

function showMain(phone) {
  document.getElementById('spinner-overlay').style.display = 'none';
  document.getElementById('qr-overlay').style.display = 'none';
  document.getElementById('topbar').style.display = 'flex';
  document.getElementById('main').style.display = 'flex';
  document.getElementById('my-phone').textContent = phone || '';
  if (phone) MY_NUMBER = phone;
}
let MY_NUMBER = '';

let qrInterval = null;

function loadQR() {
  fetch(api('/api/qr'))
    .then(r => r.json())
    .then(d => {
      if (d.status === 'linked') { refresh(); return; }
      const el = document.getElementById('qr-img');
      const uriEl = document.getElementById('qr-uri');
      if (d.dataUrl) {
        // API returned PNG image directly — display as-is
        el.innerHTML = '<img src="' + d.dataUrl + '" style="width:300px;height:300px;image-rendering:pixelated;">';
      } else if (d.svg) {
        // API returned text URI — our generated SVG
        el.innerHTML = d.svg;
        const svg = el.querySelector('svg');
        if (svg) { svg.style.width = '300px'; svg.style.height = '300px'; }
      } else if (d.error) {
        el.textContent = tf('qrError', d.error);
      } else {
        el.textContent = t('qrLoadingLong');
      }
      if (uriEl) uriEl.textContent = d.uri ? 'URI: ' + d.uri.substring(0, 40) + '…' : '';
    }).catch(() => {});
  if (!qrInterval) qrInterval = setInterval(loadQR, 5000);
}

function refreshQR() {
  const el = document.getElementById('qr-img');
  el.textContent = t('qrLoading');
  document.getElementById('qr-uri').textContent = '';
  // Tell server to fetch a fresh QR code
  fetch(api('/api/qr/refresh'), { method: 'POST' }).catch(() => {});
  setTimeout(loadQR, 1000);
}

let _offlineFails = 0;
function showOfflineBanner() { document.getElementById('offline-banner').style.display = 'flex'; }
function hideOfflineBanner() { document.getElementById('offline-banner').style.display = 'none'; }

async function refresh() {
  try {
    const d = await fetch(api('/api/status')).then(r => r.json());
    _offlineFails = 0;
    if (navigator.onLine !== false) hideOfflineBanner();
    if (d.status === currentStatus) return;
    currentStatus = d.status;

    if (d.status === 'starting') {
      showSpinner(t('spinnerStart'));
    } else if (d.status === 'not-linked') {
      if (qrInterval) { clearInterval(qrInterval); qrInterval = null; }
      showQR();
    } else if (d.status === 'linked') {
      if (qrInterval) { clearInterval(qrInterval); qrInterval = null; }
      showMain(d.phone);
      loadChats();
    } else if (d.status === 'error') {
      showSpinner(tf('spinnerError', d.error));
    }
  } catch (e) {
    _offlineFails++;
    if (_offlineFails >= 3) showOfflineBanner();
  }
}

// Im Hintergrund (Tab versteckt) nicht weiterpollen — spart Last/Requests
setInterval(() => { if (!document.hidden) refresh(); }, 3000);
if (!navigator.onLine) showOfflineBanner();
refresh();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refresh();
  if (currentStatus === 'linked') loadChats(); // sofort nachziehen beim Zurückkehren
  markChatRead(selectedChatId);
});
window.addEventListener('online', () => { _offlineFails = 0; refresh(); });
window.addEventListener('offline', () => showOfflineBanner());
// Hochscrollen → ältere Nachrichten nachladen
document.getElementById('messages').addEventListener('scroll', function() {
  if (this.scrollTop < 80) loadOlder();
}, { passive: true });

// Chat list
const COLORS = ['#e53935','#8e24aa','#1e88e5','#00897b','#43a047','#fb8c00','#d81b60','#6d4c41'];
function avatarColor(s) {
  let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) & 0xffff;
  return COLORS[h % COLORS.length];
}
function avatarInitial(s) { return (String(s || '?')).charAt(0).toUpperCase(); }

function formatTime(ts) {
  if (!ts) return '';
  const n = Number(ts);
  const d = new Date(n > 1e12 ? n : n * 1000);
  if (!Number.isFinite(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' });
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function formatText(s) {
  let html = String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\\n/g,'<br>');
  html = html.replace(/((https?:\\/\\/|www\\.)[^\\s<>"&]+)/gi, function(m) {
    let url = m.replace(/[.,!?;:)]+$/, '');
    const trail = m.slice(url.length);
    const href = url.startsWith('www.') ? 'https://' + url : url;
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" style="color:#53bdeb;text-decoration:underline;">' + url + '</a>' + trail;
  });
  return html;
}

function ackMark(ack) {
  if (ack >= 2) return '<span class="msg-ack ack-3">✓✓</span>';
  if (ack === 1) return '<span class="msg-ack ack-2">✓✓</span>';
  if (ack === 0) return '<span class="msg-ack ack-1">✓</span>';
  return '';
}

async function loadChats() {
  try {
    const chats = await fetch(api('/api/chats')).then(r => r.json());
    allChats = chats;
    applyChatMuteState();
    renderChats(chats);
    if (selectedChatId) loadMessages(selectedChatId);
  } catch (e) {}
}
// Im Hintergrund pausieren — treibt Liste + offenen Chat
setInterval(() => { if (!document.hidden) loadChats(); }, 5000);

function setFilter(f) {
  currentFilter = f;
  document.querySelectorAll('.filter-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.filter === f));
  renderChats(allChats);
}

// Profilbild ueber der Initiale; fehlt es (404), entfernt onerror das <img>
function avatarImg(id) {
  return '<img class="avatar-img" loading="lazy" alt="" src="' + api('/api/avatar/' + encodeURIComponent(id)) + '" onerror="this.remove()">';
}
function chatAvatar(c) {
  if (c.isGroup) return \`<div class="avatar type-group" style="background:#3a76f0">👥\${avatarImg(c.id)}</div>\`;
  return \`<div class="avatar" style="background:\${avatarColor(c.name || c.id)}">\${avatarInitial(c.name || c.id)}\${avatarImg(c.id)}</div>\`;
}

// ── Reaktionen ──
const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
function reactionsBar(m) {
  if (!m.reactions) return '';
  const counts = {};
  Object.values(m.reactions).forEach(e => { counts[e] = (counts[e] || 0) + 1; });
  const own = m.reactions[MY_NUMBER];
  const badges = Object.entries(counts).map(([e, n]) =>
    '<span class="reaction-badge' + (own === e ? ' own' : '') + '" data-msgid="' + escHtml(m.id) + '" data-emoji="' + escHtml(e) + '"'
    + (own === e ? ' title="' + escHtml(t('reactionRemove')) + '"' : '') + '>' + e + (n > 1 ? ' ' + n : '') + '</span>').join('');
  return '<div class="reactions-bar">' + badges + '</div>';
}
async function sendReaction(msgId, emoji) {
  const chatId = selectedChatId;
  const msg = (_view[chatId] || []).find(x => x.id === msgId);
  // Gleiches Emoji noch einmal = Reaktion zuruecknehmen
  if (msg && msg.reactions && msg.reactions[MY_NUMBER] === emoji) emoji = '';
  await fetch(api('/api/react'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId, msgId, emoji }) }).catch(() => null);
  loadMessages(chatId, true);
}
function openReactionPicker(btn) {
  let picker = document.getElementById('reaction-picker');
  if (!picker) {
    picker = document.createElement('div');
    picker.id = 'reaction-picker';
    picker.innerHTML = QUICK_REACTIONS.map(e => '<button data-emoji="' + e + '">' + e + '</button>').join('');
    document.body.appendChild(picker);
    picker.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-emoji]');
      if (!b) return;
      picker.style.display = 'none';
      sendReaction(picker.dataset.msgid, b.dataset.emoji);
    });
  }
  picker.dataset.msgid = btn.dataset.msgid;
  picker.style.display = 'flex';
  const r = btn.getBoundingClientRect();
  const w = picker.offsetWidth, h = picker.offsetHeight;
  picker.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  picker.style.top = (r.top - h - 6 < 8 ? r.bottom + 6 : r.top - h - 6) + 'px';
}
document.addEventListener('click', ev => {
  const picker = document.getElementById('reaction-picker');
  if (picker && picker.style.display !== 'none' && !ev.target.closest('#reaction-picker') && !ev.target.closest('.react-btn')) picker.style.display = 'none';
  const btn = ev.target.closest('.react-btn');
  if (btn) { ev.stopPropagation(); openReactionPicker(btn); return; }
  const badge = ev.target.closest('.reaction-badge[data-emoji]');
  if (badge) sendReaction(badge.dataset.msgid, badge.dataset.emoji);
});

// Lesebestaetigungen: nur wenn der Chat wirklich sichtbar offen ist
function markChatRead(chatId) {
  if (!chatId || document.hidden || chatId !== selectedChatId) return;
  fetch(api('/api/read/' + encodeURIComponent(chatId)), { method: 'POST' }).catch(() => {});
}

// ── Gruppenmitglieder & Erwaehnungen ──
const _participants = {};
async function getParticipants(chatId) {
  if (_participants[chatId]) return _participants[chatId];
  try {
    const list = await fetch(api('/api/participants/' + encodeURIComponent(chatId))).then(r => r.json());
    _participants[chatId] = Array.isArray(list) ? list : [];
  } catch (e) { _participants[chatId] = []; }
  return _participants[chatId];
}
async function showMembers() {
  const chatId = selectedChatId;
  let modal = document.getElementById('members-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'members-modal';
    modal.innerHTML = '<div class="fwd-modal-box"><h3 id="members-title"></h3><div id="members-list"></div></div>';
    modal.addEventListener('click', ev => { if (ev.target === modal) modal.classList.remove('open'); });
    document.body.appendChild(modal);
  }
  const list = await getParticipants(chatId);
  document.getElementById('members-title').textContent = t('membersTitle') + ' (' + (list.length + 1) + ')';
  document.getElementById('members-list').innerHTML = list.length
    ? list.map(p => '<div class="member-item"><div class="avatar" style="width:32px;height:32px;font-size:13px;background:' + avatarColor(p.name) + '">'
        + escHtml(avatarInitial(p.name)) + (p.number ? avatarImg(p.number) : '') + '</div><div class="member-name">' + escHtml(p.name)
        + (p.number && p.number !== p.name ? '<div class="member-num">' + escHtml(p.number) + '</div>' : '') + '</div>'
        + (p.admin ? '<span class="member-admin">' + escHtml(t('admin')) + '</span>' : '') + '</div>').join('')
    : '<div class="member-num">' + escHtml(t('noMembers')) + '</div>';
  modal.classList.add('open');
}

// ── Kontaktinfo: Klick aufs Profilbild (Chatliste und Chat-Kopf) ──
async function openContactInfo(chatId) {
  let modal = document.getElementById('contact-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'contact-modal';
    modal.innerHTML = '<div class="contact-modal-box"><div class="contact-modal-pic" id="cm-pic"></div>'
      + '<div class="contact-modal-name" id="cm-name"></div><div class="contact-modal-sub" id="cm-profile"></div>'
      + '<div class="contact-modal-number" id="cm-number"></div><div class="contact-modal-sub" id="cm-username"></div>'
      + '<div class="contact-modal-about" id="cm-about"></div><div class="contact-modal-sub" id="cm-stats"></div>'
      + '<div id="cm-members"></div></div>';
    modal.addEventListener('click', ev => { if (ev.target === modal) modal.classList.remove('open'); });
    document.body.appendChild(modal);
  }
  const chat = allChats.find(c => c.id === chatId) || { id: chatId, name: chatId };
  const pic = document.getElementById('cm-pic');
  pic.style.background = chat.isGroup ? '#3a76f0' : avatarColor(chat.name || chat.id);
  pic.innerHTML = (chat.isGroup ? '👥' : escHtml(avatarInitial(chat.name || chat.id))) + avatarImg(chatId);
  const img = pic.querySelector('img');
  if (img) img.addEventListener('click', () => openImg(img.src));
  ['cm-profile', 'cm-number', 'cm-username', 'cm-about', 'cm-stats', 'cm-members'].forEach(id => { document.getElementById(id).textContent = ''; });
  document.getElementById('cm-name').textContent = chat.name || chat.id;
  modal.classList.add('open');
  let d;
  try { d = await fetch(api('/api/contact/' + encodeURIComponent(chatId))).then(r => r.json()); } catch (e) { return; }
  if (!d || d.error) return;
  document.getElementById('cm-name').textContent = d.name;
  // Signal-Profilname nur zeigen, wenn er vom gespeicherten Namen abweicht
  if (d.profileName && d.profileName !== d.name) document.getElementById('cm-profile').textContent = t('signalName') + ': ' + d.profileName;
  if (d.number) document.getElementById('cm-number').textContent = d.number;
  if (d.username) document.getElementById('cm-username').textContent = '@' + d.username;
  document.getElementById('cm-about').textContent = d.isGroup ? d.description : d.about;
  if (d.total) document.getElementById('cm-stats').textContent = d.total + ' ' + t('statsMsg')
    + (d.first ? '  ·  ' + t('statsSince') + ' ' + new Date(Number(d.first)).toLocaleDateString(locale()) : '');
  if (d.isGroup) {
    const list = await getParticipants(chatId);
    if (list.length) document.getElementById('cm-members').innerHTML = '<div class="member-num" style="margin:8px 0 4px">'
      + escHtml(t('membersTitle')) + ' (' + (list.length + 1) + ')</div>'
      + list.map(p => '<div class="member-item"><div class="member-name">' + escHtml(p.name) + '</div>'
        + (p.admin ? '<span class="member-admin">' + escHtml(t('admin')) + '</span>' : '') + '</div>').join('');
  }
}
// Avatar in der Chatliste: Kontaktinfo statt Chat oeffnen
document.addEventListener('click', ev => {
  const av = ev.target.closest('.chat-item .avatar');
  if (!av) return;
  ev.stopPropagation();
  ev.preventDefault();
  openContactInfo(av.closest('.chat-item').dataset.chatid);
}, true);

// @-Vorschlaege im Eingabefeld (nur Gruppen). Ausgewaehlte Namen werden gemerkt
// und beim Senden zu mentions [{start, length, author}].
let _mentionTracked = [], _mentionHits = [], _mentionAt = -1, _mentionSel = 0;
function hideMentions() {
  const d = document.getElementById('mention-dropdown');
  if (d) d.style.display = 'none';
  _mentionHits = []; _mentionAt = -1;
}
async function onMentionInput(el) {
  const chat = allChats.find(c => c.id === selectedChatId);
  if (!chat || !chat.isGroup) return hideMentions();
  const pos = el.selectionStart;
  const before = el.value.slice(0, pos);
  const at = before.lastIndexOf('@');
  if (at < 0 || (at > 0 && before.charCodeAt(at - 1) > 32)) return hideMentions();
  const q = before.slice(at + 1).toLowerCase();
  for (let i = 0; i < q.length; i++) if (q.charCodeAt(i) <= 32) return hideMentions();
  const list = await getParticipants(chat.id);
  _mentionHits = list.filter(p => p.name.toLowerCase().includes(q) || (p.number || '').includes(q)).slice(0, 8);
  if (!_mentionHits.length) return hideMentions();
  _mentionAt = at; _mentionSel = 0;
  let d = document.getElementById('mention-dropdown');
  if (!d) {
    d = document.createElement('div');
    d.id = 'mention-dropdown';
    d.addEventListener('mousedown', ev => {
      const it = ev.target.closest('.mention-item');
      if (it) { ev.preventDefault(); pickMention(Number(it.dataset.i)); }
    });
    document.body.appendChild(d);
  }
  d.innerHTML = _mentionHits.map((p, i) => '<div class="mention-item' + (i === _mentionSel ? ' active' : '') + '" data-i="' + i + '">'
    + escHtml(p.name) + (p.number ? ' <span class="member-num">' + escHtml(p.number) + '</span>' : '') + '</div>').join('');
  const r = el.getBoundingClientRect();
  d.style.display = 'block';
  d.style.left = r.left + 'px';
  d.style.width = Math.min(320, r.width) + 'px';
  d.style.top = (r.top - d.offsetHeight - 6) + 'px';
}
function pickMention(i) {
  const p = _mentionHits[i];
  const el = document.getElementById('msg-input');
  if (!p || _mentionAt < 0) return hideMentions();
  const pos = el.selectionStart;
  const ins = '@' + p.name + ' ';
  el.value = el.value.slice(0, _mentionAt) + ins + el.value.slice(pos);
  const caret = _mentionAt + ins.length;
  el.setSelectionRange(caret, caret);
  _mentionTracked.push({ name: p.name, author: p.number || p.uuid });
  hideMentions();
  el.focus();
}
function mentionKey(e) {
  if (!_mentionHits.length) return false;
  const d = document.getElementById('mention-dropdown');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    _mentionSel = (_mentionSel + (e.key === 'ArrowDown' ? 1 : _mentionHits.length - 1)) % _mentionHits.length;
    d.querySelectorAll('.mention-item').forEach((n, i) => n.classList.toggle('active', i === _mentionSel));
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(_mentionSel); return true; }
  if (e.key === 'Escape') { hideMentions(); return true; }
  return false;
}
// Positionen im endgueltigen Text (UTF-16 wie bei Signal); jede gemerkte
// Erwaehnung zaehlt nur einmal
function buildMentions(text) {
  const out = [];
  const used = new Set();
  for (const m of _mentionTracked) {
    const needle = '@' + m.name;
    let from = 0, idx;
    while ((idx = text.indexOf(needle, from)) !== -1) {
      if (!used.has(idx)) { used.add(idx); out.push({ start: idx, length: needle.length, author: m.author }); break; }
      from = idx + 1;
    }
  }
  return out.length ? out : undefined;
}
document.getElementById('msg-input').addEventListener('input', e => onMentionInput(e.target));
document.getElementById('msg-input').addEventListener('blur', () => setTimeout(hideMentions, 150));

function renderChats(chats) {
  const q = document.getElementById('search-input').value.toLowerCase();
  let filtered = q ? chats.filter(c => (c.name||'').toLowerCase().includes(q) || (c.phone||'').includes(q)) : chats;
  if (currentFilter === 'group') filtered = filtered.filter(c => c.isGroup);
  if (currentFilter === 'private') filtered = filtered.filter(c => !c.isGroup);
  const el = document.getElementById('chat-list');
  const _sepIdx = filtered.some(c => !c.muted) ? filtered.findIndex(c => c.muted) : -1;
  const _sepHtml = '<div class="chat-list-muted-sep">${_SVG.volumeOff}<span>' + escHtml(t('mutedSection')) + '</span></div>';
  el.innerHTML = filtered.map((c, i) => {
    if (c.id === selectedChatId) lastSeenTime[c.id] = Math.max(lastSeenTime[c.id] || 0, c.lastTime || 0);
    const unread = c.id !== selectedChatId && c.unread > 0 ? (c.unread > 99 ? '99+' : String(c.unread)) : '';
    return (i === _sepIdx ? _sepHtml : '') + \`
    <div class="chat-item\${c.id === selectedChatId ? ' active' : ''}\${c.muted ? ' muted' : ''}" data-chatid="\${escHtml(c.id)}" onclick="openChatById(this.dataset.chatid)">
      \${chatAvatar(c)}
      <div class="chat-info">
        <div class="chat-name">\${escHtml(c.name || c.id)}</div>
        <div class="chat-preview">\${escHtml(c.lastMsg || '')}</div>
      </div>
      <div class="chat-meta">
        <div class="chat-time">\${formatTime(c.lastTime)}</div>
        <div style="display:flex;align-items:center;gap:4px;">\${c.muted ? '<span class="chat-muted-icon">${_SVG.volumeOff}</span>' : ''}\${unread ? '<div class="unread-badge' + (c.muted ? ' muted' : '') + '">' + unread + '</div>' : ''}</div>
      </div>
    </div>\`;
  }).join('');
}

function exportChat() {
  if (!selectedChatId) return;
  window.location.href = api('/api/export/' + encodeURIComponent(selectedChatId) + '?lang=' + lang);
}

function filterChats() {
  renderChats(allChats);
}

// ── Stummschalten ──
// Der Server liefert muted an jedem Chat und sortiert die Stummen ans Ende;
// hier wird nur sofort lokal nachgezogen, damit der Klick ohne Poll wirkt.
function sortChatsMuted(chats) {
  return chats.sort((a, b) => (!!a.muted - !!b.muted) || ((b.lastTime || 0) - (a.lastTime || 0)));
}
function applyChatMuteState() {
  const btn = document.getElementById('chat-mute-btn');
  if (!btn) return;
  const chat = selectedChatId ? allChats.find(c => c.id === selectedChatId) : null;
  const on = !!(chat && chat.muted);
  btn.classList.toggle('on', on);
  btn.innerHTML = on ? '${_SVG.volumeOff}' : '${_SVG.volume}';
  btn.title = on ? t('ttMuteOn') : t('ttMuteOff');
}
async function toggleChatMute() {
  if (!selectedChatId) return;
  const chatId = selectedChatId;
  const chat = allChats.find(c => c.id === chatId);
  const muted = !(chat && chat.muted);
  const setLocal = (v) => {
    const c = allChats.find(x => x.id === chatId);
    if (c) c.muted = v;
    sortChatsMuted(allChats);
    applyChatMuteState();
    renderChats(allChats);
  };
  setLocal(muted);
  try {
    const r = await fetch(api('/api/chat-mute'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, muted }),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
  } catch (e) {
    setLocal(!muted);
    alert(e.message || String(e));
  }
}

function openChatById(chatId) {
  const chat = allChats.find(c => c.id === chatId);
  if (chat) openChat(chat);
}

function openChat(chat) {
  closeMsgSearch();
  selectedChatId = chat.id;
  lastSeenTime[chat.id] = chat.lastTime || Date.now();
  localStorage.setItem('signal_last_seen', JSON.stringify(lastSeenTime));
  chat.unread = 0;
  markChatRead(chat.id);
  document.body.classList.add('chat-open');
  clearAttach();
  document.getElementById('ch-name').textContent = chat.name || chat.id;
  document.getElementById('ch-stats').textContent = '';
  const ph = chat.phone || '';
  document.getElementById('ch-phone').textContent = /^\\+?\\d{7,15}$/.test(ph) ? ph : '';
  const av = document.getElementById('ch-avatar');
  av.onclick = null;
  if (chat.isGroup) {
    av.textContent = '👥';
    av.style.background = '#3a76f0';
    av.style.fontSize = '18px';
  } else {
    av.textContent = avatarInitial(chat.name || chat.id);
    av.style.background = avatarColor(chat.name || chat.id);
    av.style.fontSize = '14px';
  }
  av.insertAdjacentHTML('beforeend', avatarImg(chat.id));
  av.onclick = () => openContactInfo(chat.id);
  av.style.cursor = 'pointer';
  document.getElementById('members-btn').style.display = chat.isGroup ? '' : 'none';
  _mentionTracked = [];
  hideMentions();
  renderChats(allChats);
  applyChatMuteState();
  _lastMsgFingerprint[chat.id] = '';
  _view[chat.id] = null; _oldestTs[chat.id] = null; _noMoreOlder[chat.id] = false; _historyMode[chat.id] = false; // Pagination/Verlauf zurücksetzen
  loadMessages(chat.id, true);
}

function closeChat() {
  closeMsgSearch();
  document.body.classList.remove('chat-open');
  selectedChatId = null;
  clearAttach();
}

function msgFingerprint(msgs) {
  if (!msgs || !msgs.length) return '';
  const last = msgs[msgs.length - 1];
  const videoKey = msgs.filter(m => m.type === 'video').map(m => m.id + ':' + (m.mediaFile || '0')).join('|');
  const ackKey = msgs.filter(m => m.fromMe).reduce((s, m) => s + (m.ack || 0), 0);
  // Reaktionen vor ackKey: eine geaenderte Reaktion braucht ein volles Neuzeichnen
  const reactKey = msgs.filter(m => m.reactions).map(m => m.id + '=' + Object.values(m.reactions).join('')).join('|');
  return msgs.length + ':' + last.id + ':' + (last.mediaFile || '') + ':' + videoKey + ':' + reactKey + ':' + ackKey;
}

function updateAckMarksInPlace(msgs) {
  msgs.filter(m => m.fromMe).forEach(m => {
    const row = document.querySelector(\`.bubble-row[data-msgid="\${escHtml(m.id)}"]\`);
    if (!row) return;
    const timeEl = row.querySelector('.bubble-time');
    if (!timeEl) return;
    const tsMs = Number(m.timestamp) > 1e12 ? Number(m.timestamp) : Number(m.timestamp) * 1000;
    const time = new Date(tsMs).toLocaleTimeString(locale(), {hour: '2-digit', minute: '2-digit'});
    timeEl.innerHTML = time + ackMark(m.ack ?? -1);
  });
}

async function loadMessages(chatId, forceRender = false) {
  if (!chatId) return;
  // Im Verlauf-Modus (Suchtreffer-Sprung) den Live-Poll nicht rendern lassen
  if (_historyMode[chatId] && !forceRender) return;
  try {
    const recent = await fetch(api('/api/messages/' + encodeURIComponent(chatId))).then(r => r.json());
    if (chatId !== selectedChatId) return; // Chat zwischenzeitlich gewechselt
    const fp = msgFingerprint(recent);
    if (!forceRender && _lastMsgFingerprint[chatId] === fp) return;
    const prev = _lastMsgFingerprint[chatId] || '';
    _lastMsgFingerprint[chatId] = fp;
    markChatRead(chatId);
    // Nur ACK geändert? In-Place-Update statt Full-Re-Render
    if (!forceRender && prev && fp.slice(0, fp.lastIndexOf(':')) === prev.slice(0, prev.lastIndexOf(':'))) {
      updateAckMarksInPlace(recent);
      return;
    }
    // Bereits per Hochscrollen geladene ältere Nachrichten erhalten, nur den
    // neuesten Teil auffrischen
    let view = _view[chatId];
    if (view && view.length && recent.length) {
      const cut = Number(recent[0].timestamp);
      view = view.filter(m => Number(m.timestamp) < cut).concat(recent);
    } else {
      view = recent;
    }
    _view[chatId] = view;
    _oldestTs[chatId] = view.length ? view[0].timestamp : null;
    renderMessages(view);
    updateChatStats(chatId);
  } catch (e) {}
}

// Ältere Nachrichten beim Hochscrollen aus dem Cache nachladen und vorne anfügen
async function loadOlder() {
  const chatId = selectedChatId;
  if (!chatId || _loadingOlder || _noMoreOlder[chatId]) return;
  const view = _view[chatId];
  if (!view || !view.length) return;
  _loadingOlder = true;
  try {
    const before = view[0].timestamp;
    const older = await fetch(api('/api/messages/' + encodeURIComponent(chatId) + '?before=' + before + '&limit=60')).then(r => r.json());
    if (!Array.isArray(older) || !older.length) { _noMoreOlder[chatId] = true; return; }
    const have = new Set(_view[chatId].map(m => m.id));
    const add = older.filter(m => !have.has(m.id));
    if (!add.length) { _noMoreOlder[chatId] = true; return; }
    _view[chatId] = add.concat(_view[chatId]);
    _oldestTs[chatId] = _view[chatId][0].timestamp;
    if (older.length < 60) _noMoreOlder[chatId] = true;
    renderMessages(_view[chatId], { preserveScroll: true });
  } catch(e) {} finally { _loadingOlder = false; }
}

async function updateChatStats(chatId) {
  if (chatId !== selectedChatId) return;
  try {
    const s = await fetch(api('/api/stats?chat=' + encodeURIComponent(chatId))).then(r => r.json());
    const sinceStr = s.first ? new Date(s.first).toLocaleDateString(locale()) : '';
    const photoStr = s.photos ? '  📷 ' + s.photos : '';
    document.getElementById('ch-stats').textContent =
      s.total + ' ' + t('statsMsg') + '  ↑ ' + s.sent + '  ↓ ' + s.received + photoStr + (sinceStr ? '  ' + t('statsSince') + ' ' + sinceStr : '');
  } catch(e) {}
}

// Optimistisches Senden: eigene, noch nicht vom Server bestätigte Nachrichten
// je Chat. Werden ausgegraut ans Ende gehängt und nach der Server-Antwort
// entfernt (dann kommt die echte Nachricht aus dem Poll).
const _pendingSend = {};
let _pendingSeq = 0;

function dropPending(chatId, tmpId) {
  const arr = _pendingSend[chatId];
  if (!arr) return;
  const i = arr.findIndex(p => p.tmpId === tmpId);
  if (i >= 0) arr.splice(i, 1);
}

function renderMessages(msgs, opts) {
  const el = document.getElementById('messages');
  msgs = msgs || [];
  const _pend = _pendingSend[selectedChatId] || [];
  if (!msgs.length && !_pend.length) { el.innerHTML = '<div id="no-chat">' + t('noMessages') + '</div>'; return; }
  const preserve = opts && opts.preserveScroll; // beim Vorne-Anfügen (Hochscrollen) Position halten
  const _prevH = el.scrollHeight, _prevT = el.scrollTop;
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  let lastDate = '';
  const _rowsHtml = msgs.map(m => {
    const tsNum = Number(m.timestamp);
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    const d = new Date(Number.isFinite(tsMs) && tsMs > 0 ? tsMs : Date.now());
    const dateStr = d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    let sep = '';
    if (dateStr !== lastDate) { sep = \`<div class="day-sep"><span>\${dateStr}</span></div>\`; lastDate = dateStr; }
    const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    const ack = m.fromMe ? ackMark(m.ack ?? -1) : '';
    let content;
    if (m.deleted && !m.body && !m.mediaFile) {
      content = '<span class="deleted-msg">🚫 ' + escHtml(t('deletedMsg')) + '</span>';
    } else if (m.type === 'voice' && m.mediaFile) {
      content = \`<audio controls style="min-width:220px;max-width:280px;width:100%" src="\${api('/api/media/'+encodeURIComponent(m.mediaFile))}"></audio>\`;
      if (m.body) content += \`<div>\${formatText(m.body)}</div>\`;
    } else if (m.type === 'voice') {
      content = '<span class="photo-placeholder">' + t('voiceMsg') + '</span>';
    } else if (m.type === 'video') {
      if (m.mediaFile) {
        content = \`<video controls style="max-width:280px;max-height:360px;display:block;border-radius:8px" src="\${api('/api/media/'+encodeURIComponent(m.mediaFile))}"></video>\`;
      } else {
        const sz = m.videoSize || 0;
        const mb = sz ? ' · ' + (sz/1024/1024).toFixed(1) + ' MB' : '';
        content = \`<span class="photo-placeholder" data-msgid="\${escHtml(m.id)}" onclick="fetchVideo(this)" style="cursor:pointer;opacity:0.85;user-select:none;text-decoration:underline">⬇ Video herunterladen\${mb}</span>\`;
      }
      if (m.body) content += \`<div>\${formatText(m.body)}</div>\`;
    } else if (m.mediaFile) {
      content = showPhotos
        ? \`<img class="msg-img" src="\${api('/api/media/'+encodeURIComponent(m.mediaFile))}" onclick="openImg(this.src)" alt="Foto">\`
        : '<span class="photo-placeholder">' + t('photoMsg') + '</span>';
      if (m.body) content += \`<div>\${formatText(m.body)}</div>\`;
    } else if (m.type === 'photo' && (m.attIds && m.attIds.length > 0)) {
      content = '<span class="photo-placeholder">' + t('photoMsg') + '</span>';
      if (m.body) content += \`<div>\${formatText(m.body)}</div>\`;
    } else if (m.type === 'document' && m.filename) {
      content = \`<div class="bubble-doc"><span class="doc-icon">${_SVG.doc}</span><span class="doc-name">\${escHtml(m.filename)}</span></div>\`;
      if (m.body) content += \`<div style="margin-top:4px;font-size:13px">\${formatText(m.body)}</div>\`;
    } else {
      content = formatText(m.body || '');
    }
    const quotedHtml = m.quotedMsg ? \`<div class="quoted-block"><div class="quoted-sender">\${escHtml(m.quotedMsg.contact||'')}</div><div class="quoted-text">\${escHtml(m.quotedMsg.body||'')}</div></div>\` : '';
    const chatForReply = allChats.find(c => c.id === selectedChatId);
    const replyContact = m.fromMe ? 'Ich' : (m.author || chatForReply?.name || selectedChatId || '');
    // Gruppen: Absender ueber der Bubble, sonst weiss man nicht, wer schreibt
    const authorHtml = (!m.fromMe && m.author) ? \`<div class="bubble-author">\${escHtml(m.author)}</div>\` : '';
    const reactHtml = reactionsBar(m);
    const replyPreview = escHtml((m.body || (m.type==='voice'?t('voiceMsg'):m.type==='video'?t('videoMsg'):m.type==='photo'?t('photoMsg'):'')).slice(0,60));
    const isMediaBubble = !!m.mediaFile && m.type !== 'voice' && m.type !== 'document';
    // Vom Absender geloescht (mit keep_deleted bleibt der Inhalt, dazu eine Markierung)
    const delBadge = (m.deleted && (m.body || m.mediaFile)) ? '<div class="deleted-badge">🚫 ' + escHtml(t('deletedBadge')) + '</div>' : '';
    const editedLabel = m.edited ? '<span class="edited-label">' + escHtml(t('edited')) + '</span> ' : '';
    return sep + \`<div class="bubble-row \${m.fromMe ? 'out' : 'in'}\${m.deleted ? ' deleted' : ''}" data-msgid="\${escHtml(m.id)}" data-chatid="\${escHtml(selectedChatId)}"><div class="bubble \${m.fromMe ? 'out' : 'in'}\${isMediaBubble ? ' photo-bubble' : ''}">\${authorHtml}\${quotedHtml}\${content}\${delBadge}<div class="bubble-time">\${editedLabel}\${time}\${ack}</div>\${reactHtml}</div><button class="react-btn" data-msgid="\${escHtml(m.id)}" title="\${t('btnReact')}">${_SVG.react}</button><button class="del-btn" title="\${t('btnDelete')}">${_SVG.x}</button><button class="fwd-btn" data-msgid="\${escHtml(m.id)}" title="\${t('ttForward')}">${_SVG.fwd}</button><button class="reply-btn" data-msgid="\${escHtml(m.id)}" data-contact="\${escHtml(replyContact)}" data-preview="\${replyPreview}" data-from="\${escHtml(m.from||'')}" data-ts="\${m.timestamp}" title="\${t('ttReply')}">${_SVG.reply}</button></div>\`;
  }).join('');
  // Noch nicht bestätigte eigene Nachrichten ausgegraut ans Ende hängen
  let _pendHtml = '';
  _pend.forEach(p => {
    const pd = new Date(p.timestamp);
    const pDateStr = pd.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    let pSep = '';
    if (pDateStr !== lastDate) { pSep = \`<div class="day-sep"><span>\${pDateStr}</span></div>\`; lastDate = pDateStr; }
    const pTime = pd.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    const pQuoted = p.quoted
      ? \`<div class="quoted-block"><div class="quoted-sender">\${escHtml(p.quoted.contact||'')}</div><div class="quoted-text">\${escHtml(p.quoted.preview||'')}</div></div>\`
      : '';
    _pendHtml += pSep + \`<div class="bubble-row out pending" data-pendingid="\${escHtml(p.tmpId)}"><div class="bubble out">\${pQuoted}\${formatText(p.body)}<div class="bubble-time">\${pTime}<span class="msg-pending">🕓</span></div></div></div>\`;
  });
  el.innerHTML = _rowsHtml + _pendHtml;
  if (preserve) el.scrollTop = _prevT + (el.scrollHeight - _prevH);
  else if (atBottom || _pend.length) el.scrollTop = el.scrollHeight;
}

let _attachFile = null;
let _replyMsgId = null, _replyFrom = null, _replyTs = null, _replyBody = null;

function setReply(msgId, contact, preview, from, ts) {
  _replyMsgId = msgId; _replyFrom = from; _replyTs = ts; _replyBody = preview;
  document.getElementById('reply-bar-sender').textContent = contact;
  document.getElementById('reply-bar-text').textContent = preview;
  document.getElementById('reply-bar').classList.add('active');
  document.getElementById('msg-input').focus();
}
function clearReply() {
  _replyMsgId = null; _replyFrom = null; _replyTs = null; _replyBody = null;
  document.getElementById('reply-bar').classList.remove('active');
}

async function fetchVideo(el) {
  const msgId = el.dataset.msgid;
  if (!msgId) return;
  el.textContent = '⏳';
  el.style.cursor = 'default';
  el.onclick = null;
  try {
    const r = await fetch(api('/api/fetch-video'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgId })
    }).then(r => r.json());
    if (r.mediaFile) {
      _lastMsgFingerprint[selectedChatId] = '';
      await loadMessages(selectedChatId);
    } else {
      el.textContent = '❌ ' + (r.error || t('errShort'));
    }
  } catch(e) { el.textContent = '❌ ' + t('errShort'); }
}

let _fwdMsgId = null;
function openFwdModal(msgId) {
  _fwdMsgId = msgId;
  document.getElementById('fwd-search').value = '';
  renderFwdList(allChats);
  document.getElementById('fwd-modal').classList.add('open');
  setTimeout(() => document.getElementById('fwd-search').focus(), 50);
}
function closeFwdModal() { document.getElementById('fwd-modal').classList.remove('open'); _fwdMsgId = null; }
function filterFwdChats() {
  const q = document.getElementById('fwd-search').value.toLowerCase();
  renderFwdList(q ? allChats.filter(c => (c.name||'').toLowerCase().includes(q)) : allChats);
}
function renderFwdList(chats) {
  const list = document.getElementById('fwd-chat-list');
  list.innerHTML = chats.map(c => {
    const bg = avatarColor(c.name||c.id);
    return \`<div class="fwd-chat-item" onclick="forwardTo('\${escHtml(c.id)}')"><div class="avatar" style="width:34px;height:34px;font-size:13px;background:\${bg};flex-shrink:0">\${avatarInitial(c.name||c.id)}</div><div class="fwd-chat-item-name">\${escHtml(c.name||c.id)}</div></div>\`;
  }).join('');
}
async function forwardTo(chatId) {
  const msgId = _fwdMsgId;
  closeFwdModal();
  if (!msgId) return;
  try {
    await fetch(api('/api/forward'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msgId, to: chatId }) });
    if (chatId === selectedChatId) await loadMessages(selectedChatId);
    await loadChats();
  } catch(e) { console.error('Forward error:', e.message); }
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function attachFile(file) {
  if (!file) return;
  _attachFile = file;
  document.getElementById('attach-name').textContent = file.name + ' (' + formatFileSize(file.size) + ')';
  document.getElementById('attach-bar').classList.add('visible');
}

function onFileSelected(input) {
  attachFile(input.files[0]);
  input.value = '';
}

function clearAttach() {
  _attachFile = null;
  document.getElementById('attach-bar').classList.remove('visible');
  document.getElementById('attach-name').textContent = '';
}

async function sendFile(chatId, caption) {
  const fd = new FormData();
  fd.append('to', chatId);
  fd.append('caption', caption || '');
  fd.append('file', _attachFile, _attachFile.name);
  clearAttach();
  await fetch(api('/api/send-media'), { method: 'POST', body: fd });
}

async function sendMsg() {
  if (!selectedChatId) return;
  const inp = document.getElementById('msg-input');
  const text = inp.value.trim();
  if (_attachFile) {
    inp.value = ''; inp.style.height = '';
    try {
      await sendFile(selectedChatId, text);
      fetch(api('/api/poll'), { method: 'POST' });
      await loadMessages(selectedChatId);
      await loadChats();
    } catch (e) { alert(tf('errSend', e.message)); }
    return;
  }
  if (!text) return;
  const replyId = _replyMsgId, replyFrom = _replyFrom, replyTs = _replyTs, replyBody = _replyBody;
  const replyQuoted = replyId
    ? { contact: document.getElementById('reply-bar-sender').textContent, preview: replyBody }
    : null;
  clearReply();
  inp.value = '';
  inp.style.height = '';
  // Bubble sofort ausgegraut anzeigen, statt auf den Roundtrip zu warten
  const chatId = selectedChatId;
  const tmpId = 'p' + (++_pendingSeq);
  (_pendingSend[chatId] = _pendingSend[chatId] || []).push({ tmpId, body: text, timestamp: Date.now(), quoted: replyQuoted });
  renderMessages(_view[chatId] || []);
  try {
    const endpoint = replyId ? api('/api/reply') : api('/api/send');
    const payload = replyId
      ? { to: chatId, message: text, quoteTimestamp: Number(replyTs), quoteAuthor: replyFrom, quoteBody: replyBody, mentions: buildMentions(text) }
      : { to: chatId, message: text, mentions: buildMentions(text) };
    _mentionTracked = [];
    const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json()).catch(() => null);
    dropPending(chatId, tmpId);
    if (!r || !r.success) {
      // Fehlgeschlagen: Platzhalter weg, Text zurück ins Eingabefeld
      if (chatId === selectedChatId) { inp.value = text; renderMessages(_view[chatId] || []); }
      alert(tf('errSend', (r && typeof r.error === 'string') ? r.error : ''));
      return;
    }
    lastSeenTime[chatId] = Date.now();
    localStorage.setItem('signal_last_seen', JSON.stringify(lastSeenTime));
    fetch(api('/api/poll'), { method: 'POST' });
    await loadMessages(chatId, true);
    await loadChats();
  } catch (e) {
    dropPending(chatId, tmpId);
    if (chatId === selectedChatId) { inp.value = text; renderMessages(_view[chatId] || []); }
    alert(tf('errSend', e.message));
  }
}

function confirmLogout() {
  document.getElementById('logout-modal').classList.add('open');
  applyLang();
}
function closeLogoutModal() {
  document.getElementById('logout-modal').classList.remove('open');
}
async function logout() {
  closeLogoutModal();
  showSpinner(t('spinnerLogout'));
  await fetch(api('/api/logout'), { method: 'POST' }).catch(() => {});
}

function scrollMsgs(dir) {
  const el = document.getElementById('messages');
  if (!el) return;
  el.scrollTop = dir === 'top' ? 0 : el.scrollHeight;
}

async function loadStorage() {
  try {
    const d = await fetch(api('/api/storage')).then(r => r.json());
    const el = document.getElementById('storage-info');
    if (!el) return;
    el.textContent = '💾 ' + d.mb + ' MB';
    if (d.mediaMb !== undefined) {
      const autoAt = d.limitMb, autoTo = Math.round(d.limitMb * 0.8);
      el.title = tf('storageTitle', d.mb, d.mediaMb, autoAt, d.mediaPct, autoTo);
    }
  } catch(e) {}
}
loadStorage();
setInterval(loadStorage, 60000);

async function cleanupMedia() {
  if (!confirm(t('cleanupConfirm'))) return;
  try {
    const d = await fetch(api('/api/cleanup-media'), { method: 'POST' }).then(r => r.json());
    alert(tf('cleanupSuccess', d.deleted, d.freedMb));
    loadStorage();
  } catch(e) { alert(tf('cleanupError', e.message)); }
}

async function fetchMedia() {
  const btn = document.getElementById('fetch-media-btn');
  if (!btn || !selectedChatId) return;
  btn.disabled = true;
  btn.textContent = t('fetchMediaLoading');
  try {
    const d = await fetch(api('/api/fetch-media/' + encodeURIComponent(selectedChatId)), { method: 'POST' }).then(r => r.json());
    if (!d.total) {
      btn.textContent = t('fetchMediaDone');
      setTimeout(() => { btn.disabled = false; btn.innerHTML = '${_SVG.download}'; }, 2500);
      return;
    }
    btn.textContent = tf('fetchMediaCount', d.total);
    let polls = 0;
    const iv = setInterval(async () => {
      await loadMessages(selectedChatId);
      polls++;
      if (polls >= 20) { clearInterval(iv); btn.disabled = false; btn.innerHTML = '${_SVG.download}'; }
    }, 2000);
  } catch(e) { btn.disabled = false; btn.innerHTML = '${_SVG.download}'; }
}

function togglePhotos() {
  showPhotos = !showPhotos;
  localStorage.setItem('signal_show_photos', showPhotos ? 'true' : 'false');
  const btn = document.getElementById('photo-toggle-btn');
  if (btn) { btn.innerHTML = showPhotos ? '${_SVG.imageOn}' : '${_SVG.imageOff}'; btn.title = showPhotos ? t('photosOn') : t('photosOff'); btn.classList.toggle('active', showPhotos); }
  if (selectedChatId) loadMessages(selectedChatId);
}

function openImg(src) {
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:999;display:flex;align-items:center;justify-content:center;cursor:zoom-out;';
  const img = document.createElement('img');
  img.src = src;
  img.style.cssText = 'max-width:90%;max-height:90%;border-radius:8px;object-fit:contain;';
  ov.appendChild(img);
  ov.onclick = () => document.body.removeChild(ov);
  document.body.appendChild(ov);
}

async function deleteMsg(chatId, msgId) {
  try {
    await fetch(api('/api/messages/'+encodeURIComponent(chatId)+'/'+encodeURIComponent(msgId)), {method:'DELETE'});
    _lastMsgFingerprint[chatId] = '';
    await loadMessages(chatId);
  } catch(e) {}
}
document.getElementById('messages').addEventListener('click', e => {
  const del = e.target.closest('.del-btn');
  if (del) { const row = del.closest('.bubble-row'); if (row) deleteMsg(row.dataset.chatid, row.dataset.msgid); return; }
  const fwd = e.target.closest('.fwd-btn');
  if (fwd) { openFwdModal(fwd.dataset.msgid); return; }
  const rpl = e.target.closest('.reply-btn');
  if (rpl) { setReply(rpl.dataset.msgid, rpl.dataset.contact, rpl.dataset.preview, rpl.dataset.from, rpl.dataset.ts); return; }
});

function handleKey(e) {
  if (mentionKey(e)) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); }
}
function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

const EMOJI_RECENT_KEY = 'signal_emoji_recent';
const EMOJI_CAT_ICON = { recent:'🕐', smileys:'😀', animals:'🐻', food:'🍔', activity:'⚽', travel:'🚗', objects:'💡', symbols:'❤️', flags:'🏳️' };
const EMOJI_CAT_I18N = { recent:'emojiRecent', smileys:'emojiCatSmileys', animals:'emojiCatAnimals', food:'emojiCatFood', activity:'emojiCatActivity', travel:'emojiCatTravel', objects:'emojiCatObjects', symbols:'emojiCatSymbols', flags:'emojiCatFlags' };
const EMOJI_CATS = [
  { key:'smileys', items:[
    ['😀','grinsen grin happy'],['😃','freuen smiley'],['😄','lachen happy'],['😁','strahlen beam'],['😆','laugh lol'],['😅','schwitzen sweat lachen'],['🤣','rofl rolling lachen'],['😂','lachen tränen joy'],['🙂','lächeln slight'],['🙃','upside kopf'],['😉','zwinkern wink'],['😊','froh blush'],['😇','engel halo angel'],['🥰','verliebt love herzen'],['😍','herzaugen heart eyes love'],['🤩','begeistert star struck'],['😘','kuss kiss'],['😗','küssen kiss'],['☺️','lächeln relaxed'],['😚','kuss closed'],['😙','kuss smiling'],['🥲','träne happy tear'],['😋','lecker yum'],['😛','zunge tongue'],['😜','zwinkern zunge wink'],['🤪','albern zany verrückt'],['😝','zunge squint'],['🤑','geld money mund'],['🤗','umarmen hug'],['🤭','kichern giggle hand'],['🤫','psst shush leise'],['🤔','nachdenken think denken'],['🤐','reißverschluss zipper'],['🤨','augenbraue raised skeptisch'],['😐','neutral'],['😑','ausdruckslos expressionless'],['😶','sprachlos no mouth'],['😏','schmunzeln smirk'],['😒','genervt unamused'],['🙄','augen rollen eyeroll'],['😬','grimasse grimace'],['🤥','lüge lying'],['😌','zufrieden relieved'],['😔','nachdenklich pensive traurig'],['😪','müde sleepy'],['🤤','sabbern drool'],['😴','schlafen sleep zzz'],['😷','maske mask krank'],['🤒','fieber krank thermometer'],['🤕','verletzt bandage'],['🤢','übel nauseated'],['🤮','kotzen vomit erbrechen'],['🤧','niesen sneeze'],['🥵','heiß hot schwitzen'],['🥶','kalt cold frieren'],['🥴','benommen woozy betrunken'],['😵','schwindel dizzy'],['🤯','explodiert mind blown schock'],['🤠','cowboy'],['🥳','party feiern hut'],['😎','sonnenbrille cool'],['🤓','nerd brille'],['🧐','monokel'],['😕','verwirrt confused'],['😟','besorgt worried'],['🙁','traurig frown'],['☹️','traurig frown'],['😮','überrascht open mouth'],['😯','still hushed'],['😲','erstaunt astonished'],['😳','errötet flushed peinlich'],['🥺','bettelnd pleading puppy'],['😦','stirnrunzeln frowning'],['😧','angst anguished'],['😨','ängstlich fearful'],['😰','schweiß angst anxious'],['😥','enttäuscht sad'],['😢','weinen cry traurig'],['😭','heulen sob weinen'],['😱','schrei scream angst'],['😖','verzweifelt confounded'],['😣','ausdauer persevere'],['😞','enttäuscht disappointed'],['😓','niedergeschlagen downcast'],['😩','müde weary'],['😫','erschöpft tired'],['🥱','gähnen yawn müde'],['😤','dampf triumph wütend'],['😡','wütend rage rot'],['😠','sauer angry'],['🤬','fluchen swearing'],['😈','teufel devil lächeln'],['👿','imp böse teufel'],['💀','totenkopf skull'],['☠️','totenkopf skull gefahr'],['💩','kacke poop haufen'],['🤡','clown'],['👹','oger ogre'],['👺','goblin'],['👻','geist ghost halloween'],['👽','alien ufo'],['👾','monster invader'],['🤖','roboter robot'],['😺','katze grin cat'],['😸','katze freude cat'],['😹','katze tränen cat'],['😻','katze verliebt cat love'],['😼','katze schmunzeln cat'],['😽','katze kuss cat'],['🙀','katze schock cat'],['😿','katze weinen cat'],['😾','katze schmollen cat'],
    ['👋','winken wave hallo'],['🤚','hand raised'],['🖐️','hand fingers'],['✋','stop hand'],['🖖','vulkan spock'],['👌','okay ok perfekt'],['🤌','finger pinched italienisch'],['🤏','wenig pinch klein'],['✌️','victory peace sieg'],['🤞','daumen drücken crossed glück'],['🤟','love you finger'],['🤘','rock metal'],['🤙','ruf mich call'],['👈','links left'],['👉','rechts right'],['👆','hoch up'],['🖕','mittelfinger'],['👇','runter down'],['☝️','zeigefinger up'],['👍','daumen hoch thumbsup gut like'],['👎','daumen runter thumbsdown dislike'],['✊','faust fist'],['👊','schlag punch faust'],['🤛','faust links'],['🤜','faust rechts'],['👏','klatschen clap applaus'],['🙌','hände hoch raised feiern'],['👐','offene hände open'],['🤲','handflächen palms'],['🤝','handschlag handshake deal'],['🙏','danke beten pray bitte'],['✍️','schreiben writing'],['💅','nägel nails'],['🤳','selfie'],['💪','muskel muscle stark'],
    ['👶','baby'],['🧒','kind child'],['👦','junge boy'],['👧','mädchen girl'],['🧑','person'],['👨','mann man'],['👩','frau woman'],['🧓','senior alt'],['👴','opa grandpa'],['👵','oma grandma'],['🙅','nein no'],['🙆','okay ja'],['💁','info desk hand'],['🙋','melden hand frage'],['🙇','verbeugen bow sorry'],['🤦','facepalm'],['🤷','schulterzucken shrug keine ahnung'],['👮','polizist police'],['🕵️','detektiv spy'],['💂','wache guard'],['👷','bauarbeiter worker helm'],['🤴','prinz prince'],['👸','prinzessin princess'],['👳','turban'],['🧕','kopftuch'],['🤵','smoking tuxedo'],['👰','braut bride'],['🤰','schwanger pregnant'],['🤱','stillen'],['👼','engel baby angel'],['🎅','weihnachtsmann santa'],['🤶','weihnachtsfrau'],['🦸','held hero'],['🦹','schurke villain'],['🧙','zauberer mage'],['🧚','fee fairy'],['🧛','vampir vampire'],['🧜','meerjungfrau mermaid'],['🧝','elf'],['🧞','dschinn genie'],['🧟','zombie'],['💆','massage'],['💇','friseur haircut'],['🚶','gehen walk'],['🏃','rennen run'],['💃','tänzerin dancer'],['🕺','tänzer dancing'],['🧘','yoga meditation'],['🛀','baden bath'],['👭','frauen hand'],['👫','paar hand couple'],['👬','männer hand'],['💏','kuss paar couple'],['💑','liebe paar couple'],['👪','familie family'],['🗣️','sprechen speaking'],['👤','silhouette'],['👥','silhouetten'],['👣','fußspuren footprints'],
  ]},
  { key:'animals', items:[
    ['🐶','hund dog'],['🐱','katze cat'],['🐭','maus mouse'],['🐹','hamster'],['🐰','hase rabbit bunny'],['🦊','fuchs fox'],['🐻','bär bear'],['🐼','panda'],['🐨','koala'],['🐯','tiger'],['🦁','löwe lion'],['🐮','kuh cow'],['🐷','schwein pig'],['🐽','schweinenase pig'],['🐸','frosch frog'],['🐵','affe monkey'],['🙈','nichts sehen affe monkey'],['🙉','nichts hören affe monkey'],['🙊','nichts sagen affe monkey'],['🐒','affe monkey'],['🐔','huhn chicken'],['🐧','pinguin penguin'],['🐦','vogel bird'],['🐤','küken chick'],['🐣','schlüpfen hatch küken'],['🦆','ente duck'],['🦅','adler eagle'],['🦉','eule owl'],['🦇','fledermaus bat'],['🐺','wolf'],['🐗','wildschwein boar'],['🐴','pferd horse'],['🦄','einhorn unicorn'],['🐝','biene bee'],['🐛','raupe caterpillar'],['🦋','schmetterling butterfly'],['🐌','schnecke snail'],['🐞','marienkäfer ladybug'],['🐜','ameise ant'],['🦗','grille cricket'],['🕷️','spinne spider'],['🕸️','spinnennetz web'],['🦂','skorpion scorpion'],['🐢','schildkröte turtle'],['🐍','schlange snake'],['🦎','eidechse lizard'],['🦖','t-rex dino'],['🦕','dino dinosaurier'],['🐙','krake octopus'],['🦑','tintenfisch squid'],['🦐','garnele shrimp'],['🦀','krabbe crab'],['🐡','kugelfisch fish'],['🐠','fisch tropical'],['🐟','fisch fish'],['🐬','delfin dolphin'],['🐳','wal whale'],['🦈','hai shark'],['🐊','krokodil crocodile'],['🐆','leopard'],['🦓','zebra'],['🦍','gorilla'],['🦧','orang utan'],['🐘','elefant elephant'],['🦛','nilpferd hippo'],['🦏','nashorn rhino'],['🐪','kamel camel'],['🦒','giraffe'],['🦘','känguru kangaroo'],['🐂','stier ox'],['🐄','kuh cow'],['🐑','schaf sheep'],['🦙','lama'],['🐐','ziege goat'],['🦌','hirsch deer'],['🐕','hund dog'],['🐩','pudel poodle'],['🐈','katze cat'],['🐓','hahn rooster'],['🦃','truthahn turkey'],['🦚','pfau peacock'],['🦜','papagei parrot'],['🦢','schwan swan'],['🦩','flamingo'],['🕊️','taube dove frieden'],['🦝','waschbär raccoon'],['🦨','stinktier skunk'],['🦦','otter'],['🦥','faultier sloth'],['🐀','ratte rat'],['🐿️','eichhörnchen squirrel'],['🦔','igel hedgehog'],
    ['🌵','kaktus cactus'],['🎄','tannenbaum christmas tree'],['🌲','baum tree tanne'],['🌳','laubbaum tree'],['🌴','palme palm'],['🌱','setzling sprout'],['🌿','kräuter herb'],['☘️','klee shamrock'],['🍀','glücksklee clover vierblättrig'],['🎍','bambus'],['🍃','blätter leaves wind'],['🍂','laub fallen herbst'],['🍁','ahorn maple'],['🌾','reis ähre'],['🌷','tulpe tulip'],['🌹','rose'],['🥀','welke rose'],['🌺','hibiskus hibiscus'],['🌸','kirschblüte blossom'],['🌼','blume flower'],['🌻','sonnenblume sunflower'],['🌞','sonne sun gesicht'],['🌝','mond face moon'],['🌛','mond sichel moon'],['🌜','mond moon'],['🌚','neumond moon'],['🌕','vollmond full moon'],['🌙','mond crescent moon'],['⭐','stern star'],['🌟','glitzerstern star'],['✨','funkeln sparkles glitzer'],['⚡','blitz lightning'],['☄️','komet comet'],['💫','schwindel star dizzy'],['🔥','feuer fire'],['🌪️','tornado wirbel'],['🌈','regenbogen rainbow'],['☀️','sonne sun'],['⛅','wolke sonne cloud'],['☁️','wolke cloud'],['🌧️','regen rain'],['⛈️','gewitter storm'],['❄️','schneeflocke snowflake'],['☃️','schneemann snowman'],['⛄','schneemann snowman'],['💨','dampf wind'],['💧','tropfen drop wasser'],['💦','schweiß sweat tropfen'],['☔','regenschirm umbrella'],['🌊','welle wave meer'],['🌍','erde europa earth globus'],['🌎','erde amerika earth'],['🌏','erde asien earth'],
  ]},
  { key:'food', items:[
    ['🍏','apfel grün apple'],['🍎','apfel rot apple'],['🍐','birne pear'],['🍊','orange mandarine'],['🍋','zitrone lemon'],['🍌','banane banana'],['🍉','wassermelone melon'],['🍇','trauben grapes'],['🍓','erdbeere strawberry'],['🫐','blaubeere blueberry'],['🍈','melone melon'],['🍒','kirsche cherry'],['🍑','pfirsich peach'],['🥭','mango'],['🍍','ananas pineapple'],['🥥','kokosnuss coconut'],['🥝','kiwi'],['🍅','tomate tomato'],['🍆','aubergine eggplant'],['🥑','avocado'],['🥦','brokkoli broccoli'],['🥬','salat lettuce'],['🥒','gurke cucumber'],['🌶️','chili pepper scharf'],['🌽','mais corn'],['🥕','karotte carrot'],['🧄','knoblauch garlic'],['🧅','zwiebel onion'],['🥔','kartoffel potato'],['🥐','croissant'],['🥯','bagel'],['🍞','brot bread'],['🥖','baguette'],['🥨','brezel pretzel'],['🧀','käse cheese'],['🥚','ei egg'],['🍳','spiegelei fried egg'],['🧈','butter'],['🥞','pfannkuchen pancakes'],['🧇','waffel waffle'],['🥓','speck bacon'],['🥩','steak fleisch meat'],['🍗','hähnchen drumstick chicken'],['🍖','fleisch meat'],['🌭','hotdog'],['🍔','burger hamburger'],['🍟','pommes fries'],['🍕','pizza'],['🥪','sandwich'],['🥙','döner wrap kebab'],['🧆','falafel'],['🌮','taco'],['🌯','burrito'],['🥗','salat salad'],['🥘','pfanne paella'],['🍝','spaghetti pasta nudeln'],['🍜','ramen nudeln noodles suppe'],['🍲','eintopf stew suppe'],['🍛','curry reis'],['🍣','sushi'],['🍱','bento box'],['🥟','teigtasche dumpling'],['🍤','garnele tempura shrimp'],['🍚','reis rice'],['🍘','reiscracker'],['🍥','fischkuchen'],['🍡','dango spieß'],['🍧','eis shaved'],['🍨','eis icecream becher'],['🍦','softeis icecream'],['🥧','kuchen pie'],['🧁','cupcake muffin'],['🍰','kuchen cake torte'],['🎂','geburtstag birthday cake torte'],['🍮','pudding flan'],['🍭','lutscher lollipop'],['🍬','bonbon candy süßigkeit'],['🍫','schokolade chocolate'],['🍿','popcorn'],['🍩','donut'],['🍪','keks cookie'],['🌰','kastanie chestnut'],['🥜','erdnuss peanut'],['🍯','honig honey'],['🥛','milch milk'],['🍼','babyflasche bottle'],['☕','kaffee coffee tee'],['🍵','tee tea grün'],['🧃','saftpäckchen juice'],['🥤','softdrink cola becher'],['🧋','bubble tea'],['🍶','sake'],['🍺','bier beer'],['🍻','prost beers'],['🥂','sekt champagne anstoßen'],['🍷','wein wine rotwein'],['🥃','whisky'],['🍸','cocktail martini'],['🍹','tropisch drink cocktail'],['🧉','mate'],['🍾','champagner sekt flasche'],['🥄','löffel spoon'],['🍴','besteck fork messer'],['🍽️','teller plate essen'],['🥢','stäbchen chopsticks'],['🧂','salz salt'],
  ]},
  { key:'activity', items:[
    ['⚽','fußball soccer'],['🏀','basketball'],['🏈','football'],['⚾','baseball'],['🥎','softball'],['🎾','tennis'],['🏐','volleyball'],['🏉','rugby'],['🥏','frisbee'],['🎱','billard pool'],['🪀','jojo yoyo'],['🏓','tischtennis pingpong'],['🏸','badminton'],['🏒','eishockey hockey'],['🏑','feldhockey hockey'],['🥍','lacrosse'],['🏏','cricket'],['🥅','tor goal netz'],['⛳','golf flag'],['🪁','drachen kite'],['🏹','bogen archery pfeil'],['🎣','angeln fishing'],['🤿','tauchen diving maske'],['🥊','boxhandschuh boxing'],['🥋','kampfsport judo karate'],['🛹','skateboard'],['🛼','rollschuh skate'],['🛷','schlitten sled'],['⛸️','schlittschuh skate'],['🥌','curling'],['🎿','ski'],['⛷️','skifahren ski'],['🏂','snowboard'],['🏋️','hantel gewichtheben weight'],['🤼','ringen wrestle'],['🤸','turnen cartwheel'],['⛹️','dribbeln basketball'],['🤺','fechten fencing'],['🏇','pferderennen horse'],['🧘','yoga meditation'],['🏄','surfen surf'],['🏊','schwimmen swim'],['🤽','wasserball waterpolo'],['🚣','rudern row boot'],['🧗','klettern climb'],['🚵','mountainbike bike'],['🚴','radfahren cycle bike'],['🏆','pokal trophy sieg'],['🥇','gold medaille first'],['🥈','silber medaille second'],['🥉','bronze medaille third'],['🏅','medaille medal'],['🎖️','orden military medaille'],['🎗️','schleife ribbon'],['🎫','ticket'],['🎟️','eintritt admission'],['🎪','zirkus circus zelt'],['🤹','jonglieren juggle'],['🎭','theater masken masks'],['🩰','ballett ballet'],['🎨','kunst palette malen art'],['🎬','film clapper klappe'],['🎤','mikrofon mic singen'],['🎧','kopfhörer headphone'],['🎼','noten music'],['🎹','klavier piano keyboard'],['🥁','trommel drum schlagzeug'],['🎷','saxofon sax'],['🎺','trompete trumpet'],['🎸','gitarre guitar'],['🪕','banjo'],['🎻','geige violin'],['🎲','würfel dice'],['♟️','schach chess'],['🎯','dartscheibe target ziel'],['🎳','bowling'],['🎮','gamepad controller zocken'],['🕹️','joystick'],['🎰','spielautomat slot'],['🧩','puzzle'],['🎉','party tada konfetti'],['🎊','konfetti ball'],['🎈','luftballon balloon'],['🎁','geschenk gift present'],['🎀','schleife bow'],['🪄','zauberstab wand magie'],['🎆','feuerwerk fireworks'],['🎇','wunderkerze sparkler'],['🧨','böller firecracker'],['🎃','kürbis halloween pumpkin'],['🎏','karpfen flag koi'],['🎐','windspiel'],['🧧','glücksgeld red envelope'],
  ]},
  { key:'travel', items:[
    ['🚗','auto car'],['🚕','taxi'],['🚙','suv jeep auto'],['🚌','bus'],['🏎️','rennwagen racing auto'],['🚓','polizeiauto police'],['🚑','krankenwagen ambulance'],['🚒','feuerwehr fire truck'],['🚐','van bus'],['🚚','lkw truck'],['🚛','sattelschlepper truck'],['🚜','traktor tractor'],['🛴','roller scooter tret'],['🚲','fahrrad bike'],['🛵','motorroller scooter'],['🏍️','motorrad motorcycle'],['🚨','sirene light alarm'],['🚀','rakete rocket'],['🛸','ufo'],['🛰️','satellit satellite'],['🚁','hubschrauber helicopter'],['✈️','flugzeug plane fliegen'],['🛫','start takeoff'],['🛬','landung landing'],['🛩️','kleinflugzeug plane'],['💺','sitz seat'],['🚂','dampflok locomotive zug'],['🚄','schnellzug bullet train'],['🚅','shinkansen zug'],['🚆','zug train'],['🚇','u-bahn metro subway'],['🚉','bahnhof station'],['🚊','straßenbahn tram'],['🚝','einschienenbahn monorail'],['🚞','bergbahn zug'],['🚋','tram waggon'],['🚎','oberleitungsbus trolley'],['🚢','schiff ship'],['⛴️','fähre ferry'],['🛳️','kreuzfahrt cruise schiff'],['🛥️','motorboot boot'],['🚤','schnellboot speedboat'],['⛵','segelboot sailboat'],['🛶','kanu canoe'],['⚓','anker anchor'],['⛽','tankstelle fuel benzin'],['🚧','baustelle construction'],['🚦','ampel traffic light'],['🚥','ampel traffic'],['🗺️','landkarte map karte'],['🗿','moai statue'],['🗽','freiheitsstatue liberty'],['🗼','turm tokyo tower'],['🏰','schloss castle'],['🏯','burg japan castle'],['🏟️','stadion stadium'],['🎡','riesenrad ferris wheel'],['🎢','achterbahn rollercoaster'],['🎠','karussell carousel'],['⛲','brunnen fountain'],['⛱️','sonnenschirm beach'],['🏖️','strand beach'],['🏝️','insel island'],['🏜️','wüste desert'],['🌋','vulkan volcano'],['⛰️','berg mountain'],['🏔️','schneeberg mountain'],['🗻','fuji berg'],['🏕️','camping zelt tent'],['⛺','zelt tent'],['🏠','haus house'],['🏡','haus garten home'],['🏘️','häuser houses'],['🏗️','baustelle building crane'],['🏭','fabrik factory'],['🏢','bürogebäude office'],['🏬','kaufhaus mall'],['🏥','krankenhaus hospital'],['🏦','bank'],['🏨','hotel'],['🏪','kiosk store laden'],['🏫','schule school'],['⛪','kirche church'],['🕌','moschee mosque'],['🕍','synagoge synagogue'],['🛕','tempel temple'],['⛩️','schrein shrine torii'],['🌁','nebel foggy'],['🌃','nacht stadt night city'],['🏙️','skyline city stadt'],['🌆','sonnenuntergang dusk stadt'],['🌇','sonnenaufgang sunrise'],['🌉','brücke bridge nacht'],['🌌','milchstraße galaxy sterne'],['🌠','sternschnuppe shooting star'],
  ]},
  { key:'objects', items:[
    ['⌚','uhr watch armbanduhr'],['📱','handy phone smartphone'],['📲','handy pfeil call'],['💻','laptop notebook'],['⌨️','tastatur keyboard'],['🖥️','computer desktop pc'],['🖨️','drucker printer'],['🖱️','maus mouse computer'],['💽','minidisc'],['💾','diskette floppy speichern save'],['💿','cd'],['📀','dvd'],['📼','videokassette tape'],['📷','kamera camera foto'],['📸','kamera blitz camera'],['📹','videokamera camcorder'],['🎥','filmkamera movie'],['📽️','projektor projector'],['🎞️','filmrolle film'],['📞','telefon phone hörer'],['☎️','telefon phone'],['📟','pager'],['📠','fax'],['📺','fernseher tv'],['📻','radio'],['🎙️','mikrofon studio mic'],['🧭','kompass compass'],['⏱️','stoppuhr stopwatch'],['⏰','wecker alarm clock'],['⌛','sanduhr hourglass'],['⏳','sanduhr läuft hourglass'],['📡','satellitenschüssel antenna'],['🔋','batterie battery akku'],['🔌','stecker plug strom'],['💡','glühbirne idea bulb licht'],['🔦','taschenlampe flashlight'],['🕯️','kerze candle'],['🧯','feuerlöscher extinguisher'],['🛢️','ölfass barrel'],['💸','geld fliegt money'],['💵','dollar geld'],['💶','euro geld'],['💷','pfund pound'],['🪙','münze coin'],['💰','geldsack money bag'],['💳','kreditkarte card'],['💎','diamant gem juwel'],['⚖️','waage balance justice'],['🪜','leiter ladder'],['🧰','werkzeugkasten toolbox'],['🔧','schraubenschlüssel wrench'],['🔨','hammer'],['🛠️','werkzeug tools'],['⛏️','spitzhacke pick'],['🔩','schraube nut bolt'],['⚙️','zahnrad gear einstellung'],['🧱','ziegel brick mauer'],['⛓️','kette chain'],['🧲','magnet'],['🔫','wasserpistole gun pistole'],['💣','bombe bomb'],['🔪','messer knife'],['🗡️','dolch dagger'],['⚔️','schwerter swords'],['🛡️','schild shield'],['🚬','zigarette cigarette'],['⚰️','sarg coffin'],['🏺','amphore vase'],['🔮','glaskugel crystal ball'],['🧿','nazar amulett'],['💈','barbier pole'],['🔭','teleskop telescope'],['🔬','mikroskop microscope'],['🕳️','loch hole'],['💊','pille pill medizin'],['💉','spritze syringe impfung'],['🩸','blut blood'],['🩹','pflaster bandaid'],['🩺','stethoskop arzt'],['🌡️','thermometer fieber'],['🧬','dna'],['🦠','mikrobe virus'],['🧪','reagenzglas test tube'],['🧹','besen broom'],['🧺','korb basket wäsche'],['🧻','klopapier toilet roll'],['🚽','toilette wc klo'],['🚿','dusche shower'],['🛁','badewanne bath'],['🧼','seife soap'],['🪥','zahnbürste toothbrush'],['🧽','schwamm sponge'],['🪒','rasierer razor'],['🧴','lotion flasche'],['🔑','schlüssel key'],['🗝️','schlüssel alt key'],['🚪','tür door'],['🪑','stuhl chair'],['🛋️','sofa couch'],['🛏️','bett bed'],['🧸','teddy teddybär bear'],['🖼️','bild gemälde frame'],['🛍️','einkauf bags shopping'],['🛒','einkaufswagen cart'],['📦','paket box karton'],['📫','briefkasten mailbox'],['📜','schriftrolle scroll'],['📄','dokument document seite'],['📊','balkendiagramm chart'],['📈','steigend trend up chart'],['📉','fallend trend down chart'],['📋','klemmbrett clipboard'],['📌','pinnnadel pushpin'],['📍','ort location pin standort'],['📎','büroklammer clip'],['📏','lineal ruler'],['📐','geodreieck triangle'],['✂️','schere scissors'],['🗑️','papierkorb trash müll'],['🔒','schloss zu lock gesperrt'],['🔓','schloss auf unlock'],['📔','notizbuch notebook'],['📕','buch rot book'],['📗','buch grün book'],['📘','buch blau book'],['📙','buch orange book'],['📚','bücher books'],['📖','offenes buch open book lesen'],['🔖','lesezeichen bookmark'],['🏷️','etikett label tag'],['✏️','bleistift pencil'],['✒️','füller pen'],['🖊️','kugelschreiber pen'],['🖌️','pinsel brush'],['🖍️','wachsmalstift crayon'],['📝','notiz memo schreiben'],['🔍','lupe search suche'],['🔎','lupe rechts search'],
  ]},
  { key:'symbols', items:[
    ['❤️','herz rot heart liebe love'],['🧡','herz orange heart'],['💛','herz gelb heart'],['💚','herz grün heart'],['💙','herz blau heart'],['💜','herz lila heart'],['🖤','herz schwarz black heart'],['🤍','herz weiß white heart'],['🤎','herz braun brown heart'],['💔','gebrochenes herz broken heart'],['❣️','herz ausruf heart'],['💕','zwei herzen hearts'],['💞','kreisende herzen hearts'],['💓','pochendes herz heart'],['💗','wachsendes herz heart'],['💖','funkelndes herz sparkle heart'],['💘','herz pfeil cupid amor'],['💝','herz schleife heart gift'],['💟','herz deko heart'],['☮️','frieden peace'],['✝️','kreuz cross christlich'],['☪️','halbmond stern islam'],['🕉️','om hinduismus'],['✡️','davidstern judentum'],['☯️','yin yang'],['🛐','gebetsstätte worship'],['⛎','schlangenträger ophiuchus'],['♈','widder aries'],['♉','stier taurus'],['♊','zwilling gemini'],['♋','krebs cancer'],['♌','löwe leo'],['♍','jungfrau virgo'],['♎','waage libra'],['♏','skorpion scorpio'],['♐','schütze sagittarius'],['♑','steinbock capricorn'],['♒','wassermann aquarius'],['♓','fische pisces'],['⚛️','atom science'],['☢️','radioaktiv radioactive'],['☣️','biogefahr biohazard'],['✴️','stern acht star'],['❌','kreuz x falsch'],['⭕','kreis rot o'],['🛑','stopp stop'],['⛔','verboten no entry'],['🚫','verboten prohibited'],['💯','hundert hundred prozent'],['💢','wut anger zorn'],['♨️','heiße quelle hot spring'],['🔞','ab 18 adult'],['📵','kein handy no phone'],['❗','ausrufezeichen exclamation'],['❓','frage question fragezeichen'],['❔','frage weiß question'],['‼️','doppel ausruf exclamation'],['⁉️','ausruf frage interrobang'],['💲','dollar zeichen'],['™️','trademark marke'],['©️','copyright'],['®️','registered'],['🔚','ende end'],['🔙','zurück back'],['🔛','an on'],['🔝','oben top'],['🔜','bald soon'],['✅','häkchen check grün ok'],['☑️','kästchen check'],['✔️','haken check'],['❎','kreuz grün cross'],['➕','plus addieren'],['➖','minus'],['➗','geteilt divide'],['✖️','mal multiply'],['♾️','unendlich infinity'],['🔘','radiobutton'],['🔱','dreizack trident'],['⚠️','warnung warning achtung'],['🔰','anfänger beginner'],['♻️','recycling recycle'],['✳️','stern grün asterisk'],['❇️','funkeln stern sparkle'],['🔴','roter kreis red circle'],['🟠','oranger kreis orange'],['🟡','gelber kreis yellow'],['🟢','grüner kreis green'],['🔵','blauer kreis blue'],['🟣','lila kreis purple'],['⚫','schwarzer kreis black'],['⚪','weißer kreis white'],['🟤','brauner kreis brown'],['🔺','dreieck rot hoch triangle'],['🔻','dreieck rot runter triangle'],['🔶','raute orange diamond'],['🔷','raute blau diamond'],['🟥','rotes quadrat red square'],['🟧','oranges quadrat'],['🟨','gelbes quadrat'],['🟩','grünes quadrat green'],['🟦','blaues quadrat blue'],['🟪','lila quadrat'],['⬛','großes schwarz black square'],['⬜','großes weiß white square'],['🟫','braunes quadrat'],
    ['⬆️','pfeil hoch up arrow'],['↗️','pfeil rechts oben arrow'],['➡️','pfeil rechts right arrow'],['↘️','pfeil rechts unten arrow'],['⬇️','pfeil runter down arrow'],['↙️','pfeil links unten arrow'],['⬅️','pfeil links left arrow'],['↖️','pfeil links oben arrow'],['↕️','pfeil hoch runter arrow'],['↔️','pfeil links rechts arrow'],['↩️','pfeil zurück arrow'],['↪️','pfeil weiter arrow'],['🔃','pfeile uhrzeiger reload'],['🔄','pfeile gegen refresh'],['🔀','mischen shuffle'],['🔁','wiederholen repeat loop'],['🔂','einmal wiederholen repeat'],['▶️','play abspielen'],['⏸️','pause'],['⏹️','stopp stop'],['⏺️','aufnahme record'],['⏭️','nächster next'],['⏮️','vorheriger previous'],['⏩','schneller fast forward'],['⏪','zurück rewind'],['🔼','dreieck hoch up'],['🔽','dreieck runter down'],
    ['0️⃣','null zero'],['1️⃣','eins one'],['2️⃣','zwei two'],['3️⃣','drei three'],['4️⃣','vier four'],['5️⃣','fünf five'],['6️⃣','sechs six'],['7️⃣','sieben seven'],['8️⃣','acht eight'],['9️⃣','neun nine'],['🔟','zehn ten'],['#️⃣','raute hash'],['*️⃣','stern asterisk'],['🔢','zahlen numbers'],['🔤','abc buchstaben letters'],
    ['🆗','ok okay'],['🆕','neu new'],['🆒','cool'],['🆙','up'],['🆓','gratis free'],['🛗','aufzug elevator lift'],['🚹','herren wc men'],['🚺','damen wc women'],['🚻','toilette restroom wc'],['♿','rollstuhl wheelchair'],['🅿️','parken parking'],['🚮','mülleimer litter'],['🔆','hell bright'],['🔅','dunkel dim'],['📶','signal empfang'],['🔈','lautsprecher leise speaker'],['🔉','lautsprecher mittel speaker'],['🔊','lautsprecher laut speaker'],['🔇','stumm mute'],['🔔','glocke bell benachrichtigung'],['🔕','glocke aus mute'],['📣','megafon megaphone'],['📢','lautsprecher announce'],['💬','sprechblase chat speech'],['💭','gedankenblase thought'],['🗯️','wutblase anger speech'],['♠️','pik spades karten'],['♥️','herz hearts karten'],['♦️','karo diamonds karten'],['♣️','kreuz clubs karten'],['🃏','joker karte'],['🀄','mahjong'],['🎴','spielkarte hanafuda'],
  ]},
  { key:'flags', items:[
    ['🏳️','weiße flagge white flag'],['🏴','schwarze flagge black flag'],['🏁','zielflagge checkered finish'],['🚩','dreiecksflagge red flag'],['🏳️‍🌈','regenbogenflagge pride rainbow'],['🏴‍☠️','piratenflagge pirate'],['🇩🇪','deutschland germany'],['🇦🇹','österreich austria'],['🇨🇭','schweiz switzerland'],['🇫🇷','frankreich france'],['🇮🇹','italien italy'],['🇪🇸','spanien spain'],['🇵🇹','portugal'],['🇬🇧','großbritannien uk england'],['🇮🇪','irland ireland'],['🇳🇱','niederlande netherlands holland'],['🇧🇪','belgien belgium'],['🇱🇺','luxemburg luxembourg'],['🇩🇰','dänemark denmark'],['🇸🇪','schweden sweden'],['🇳🇴','norwegen norway'],['🇫🇮','finnland finland'],['🇮🇸','island iceland'],['🇵🇱','polen poland'],['🇨🇿','tschechien czech'],['🇸🇰','slowakei slovakia'],['🇭🇺','ungarn hungary'],['🇬🇷','griechenland greece'],['🇹🇷','türkei turkey'],['🇷🇺','russland russia'],['🇺🇦','ukraine'],['🇺🇸','usa amerika america'],['🇨🇦','kanada canada'],['🇲🇽','mexiko mexico'],['🇧🇷','brasilien brazil'],['🇦🇷','argentinien argentina'],['🇯🇵','japan'],['🇨🇳','china'],['🇰🇷','südkorea korea'],['🇮🇳','indien india'],['🇦🇺','australien australia'],['🇳🇿','neuseeland new zealand'],['🇿🇦','südafrika south africa'],['🇪🇬','ägypten egypt'],['🇦🇪','emirate uae dubai'],['🇸🇦','saudi arabien saudi'],['🇮🇱','israel'],['🇪🇺','europa eu europe'],
  ]},
];

let _emojiActiveCat = 'smileys';
function emojiRecentList() { try { return JSON.parse(localStorage.getItem(EMOJI_RECENT_KEY) || '[]'); } catch(e) { return []; } }
function pushEmojiRecent(emoji) {
  let list = emojiRecentList().filter(e => e !== emoji);
  list.unshift(emoji);
  if (list.length > 30) list = list.slice(0, 30);
  try { localStorage.setItem(EMOJI_RECENT_KEY, JSON.stringify(list)); } catch(e) {}
}
function emojiCatItems(key) {
  if (key === 'recent') return emojiRecentList().map(e => [e, '']);
  const c = EMOJI_CATS.find(c => c.key === key);
  return c ? c.items : [];
}
function renderEmojiGrid(items) {
  const grid = document.getElementById('emoji-grid');
  grid.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'emoji-empty';
    empty.textContent = t('emojiNone');
    grid.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const it of items) {
    const btn = document.createElement('button');
    btn.className = 'emoji-btn';
    btn.type = 'button';
    btn.textContent = it[0];
    btn.onclick = () => insertEmoji(it[0]);
    frag.appendChild(btn);
  }
  grid.appendChild(frag);
}
function setEmojiCat(key) {
  _emojiActiveCat = key;
  document.querySelectorAll('#emoji-tabs .emoji-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.cat === key));
  renderEmojiGrid(emojiCatItems(key));
  const grid = document.getElementById('emoji-grid');
  if (grid) grid.scrollTop = 0;
}
function buildEmojiTabs() {
  const tabs = document.getElementById('emoji-tabs');
  if (!tabs) return;
  tabs.innerHTML = '';
  const keys = [];
  if (emojiRecentList().length) keys.push('recent');
  for (const c of EMOJI_CATS) keys.push(c.key);
  for (const key of keys) {
    const b = document.createElement('button');
    b.className = 'emoji-tab' + (key === _emojiActiveCat ? ' active' : '');
    b.type = 'button';
    b.dataset.cat = key;
    b.textContent = EMOJI_CAT_ICON[key];
    b.title = t(EMOJI_CAT_I18N[key]);
    b.onclick = (ev) => { ev.stopPropagation(); const s = document.getElementById('emoji-search'); if (s) s.value = ''; setEmojiCat(key); };
    tabs.appendChild(b);
  }
}
function onEmojiSearch(q) {
  q = (q || '').trim().toLowerCase();
  if (!q) { setEmojiCat(_emojiActiveCat); return; }
  document.querySelectorAll('#emoji-tabs .emoji-tab').forEach(tab => tab.classList.remove('active'));
  const seen = new Set();
  const hits = [];
  for (const c of EMOJI_CATS) {
    for (const it of c.items) {
      if (seen.has(it[0])) continue;
      if (it[0] === q || it[1].indexOf(q) !== -1) { hits.push(it); seen.add(it[0]); }
    }
  }
  renderEmojiGrid(hits);
}

function toggleEmojiPicker(evt) {
  evt.stopPropagation();
  const pk = document.getElementById('emoji-picker');
  const opening = !pk.classList.contains('open');
  pk.classList.toggle('open');
  if (opening) {
    const s = document.getElementById('emoji-search'); if (s) s.value = '';
    if (_emojiActiveCat === 'recent' && !emojiRecentList().length) _emojiActiveCat = 'smileys';
    buildEmojiTabs();
    setEmojiCat(_emojiActiveCat);
  }
}

function insertEmoji(emoji) {
  const inp = document.getElementById('msg-input');
  const start = inp.selectionStart;
  const end = inp.selectionEnd;
  inp.value = inp.value.slice(0, start) + emoji + inp.value.slice(end);
  inp.selectionStart = inp.selectionEnd = start + emoji.length;
  inp.focus();
  autoResize(inp);
  pushEmojiRecent(emoji);
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('#emoji-picker') && e.target.id !== 'emoji-toggle') {
    document.getElementById('emoji-picker').classList.remove('open');
  }
});

document.getElementById('msg-input').addEventListener('paste', function(e) {
  var items = (e.clipboardData && e.clipboardData.items) || [];
  for (var i = 0; i < items.length; i++) {
    if (items[i].type.indexOf('image/') === 0) {
      e.preventDefault();
      var blob = items[i].getAsFile();
      var ext = items[i].type.split('/')[1].replace('jpeg', 'jpg');
      attachFile(new File([blob], 'bild.' + ext, { type: items[i].type }));
      return;
    }
  }
});

applyLang();
</script>
<div id="fwd-modal">
  <div class="fwd-modal-box">
    <h3 data-i18n="fwdTitle">↪ Weiterleiten an…</h3>
    <input type="text" id="fwd-search" placeholder="🔍 Chat suchen…" data-i18n-pl="fwdSearch" oninput="filterFwdChats()">
    <div id="fwd-chat-list"></div>
    <button class="fwd-modal-cancel" onclick="closeFwdModal()" data-i18n="btnCancel">Abbrechen</button>
  </div>
</div>
<div id="logout-modal">
  <div class="logout-modal-box">
    <p data-i18n="logoutConfirmMsg">Möchtest du dich wirklich abmelden?</p>
    <div class="logout-modal-actions">
      <button class="logout-modal-no" data-i18n="btnNo" onclick="closeLogoutModal()">Nein</button>
      <button class="logout-modal-yes" data-i18n="btnYes" onclick="logout()">Ja</button>
    </div>
  </div>
</div>
<div id="offline-banner">
  <div class="ob-icon">📡</div>
  <div class="ob-title" data-i18n="offlineTitle">Verbindung unterbrochen</div>
  <div class="ob-sub" data-i18n="offlineSub">Stelle Verbindung wieder her…</div>
  <button class="ob-reload" onclick="window.location.reload()" data-i18n="offlineReload">Neu laden</button>
</div>
  <style>
    #sig-console{display:none;position:fixed;bottom:80px;right:20px;width:560px;height:340px;background:#0d1117;border:1px solid #30363d;border-radius:8px;z-index:9999;flex-direction:column;font-family:monospace;font-size:12px;box-shadow:0 8px 32px rgba(0,0,0,0.6);resize:both;overflow:hidden;min-width:320px;min-height:180px;}
    #sig-console.open{display:flex;}
    #sig-console-header{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:#161b22;border-bottom:1px solid #30363d;flex-shrink:0;cursor:move;user-select:none;border-radius:7px 7px 0 0;}
    #sig-console-title{color:#8b949e;font-size:11px;font-weight:600;letter-spacing:.05em;}
    #sig-console-close{background:none;border:none;color:#8b949e;cursor:pointer;font-size:14px;padding:2px 6px;line-height:1;}
    #sig-console-close:hover{color:#f85149;}
    #sig-console-filter{display:flex;align-items:center;gap:4px;padding:4px 8px;background:#0f1319;border-bottom:1px solid #30363d;flex-shrink:0;flex-wrap:wrap;}
    #sig-console-filter button{background:none;border:1px solid #30363d;color:#6e7681;font:inherit;font-size:10px;padding:1px 6px;border-radius:4px;cursor:pointer;letter-spacing:.04em;}
    #sig-console-filter button:hover{border-color:#6e7681;}
    #sig-console-filter button.on[data-lvl=ERROR]{color:#f85149;border-color:#f85149;}
    #sig-console-filter button.on[data-lvl=WARN]{color:#d29922;border-color:#d29922;}
    #sig-console-filter button.on[data-lvl=INFO]{color:#3fb950;border-color:#3fb950;}
    #sig-console-filter button.on[data-lvl=DEBUG]{color:#8b949e;border-color:#8b949e;}
    #sig-console-search{flex:1;min-width:70px;background:#161b22;border:1px solid #30363d;color:#c9d1d9;font:inherit;font-size:10px;padding:2px 6px;border-radius:4px;}
    #sig-console-search:focus{outline:none;border-color:#6e7681;}
    #sig-console-count{color:#6e7681;font-size:10px;white-space:nowrap;}
    #sig-console-body{flex:1;overflow-y:auto;padding:6px 10px;line-height:1.6;}
    #sig-console-body::-webkit-scrollbar{width:5px;}#sig-console-body::-webkit-scrollbar-thumb{background:#30363d;border-radius:3px;}
    .sgc-info{color:#3fb950;}.sgc-warn{color:#d29922;}.sgc-error{color:#f85149;}.sgc-debug{color:#6e7681;}
    @media(max-width:767px){#sig-console{display:none!important;}}
  </style>
  <div id="sig-console">
    <div id="sig-console-header">
      <span id="sig-console-title">⬛ CONSOLE — Signal · signal-cli</span>
      <button id="sig-console-close" onclick="sigConsoleToggle()">✕</button>
    </div>
    <div id="sig-console-filter">
      <button data-lvl="ERROR" class="on">ERROR</button>
      <button data-lvl="WARN" class="on">WARN</button>
      <button data-lvl="INFO" class="on">INFO</button>
      <button data-lvl="DEBUG" class="on">DEBUG</button>
      <input id="sig-console-search" type="text" placeholder="Text filtern…" data-i18n-pl="consoleFilter">
      <span id="sig-console-count"></span>
    </div>
    <div id="sig-console-body"></div>
  </div>
  <script>
    (function(){
      var _open=false,_lastTs=0,_timer=null;
      var panel=document.getElementById('sig-console');
      var header=document.getElementById('sig-console-header');
      var body=document.getElementById('sig-console-body');
      var _dx=0,_dy=0,_drag=false;
      header.addEventListener('mousedown',function(e){
        if(e.target.id==='sig-console-close')return;
        _drag=true;_dx=e.clientX-panel.offsetLeft;_dy=e.clientY-panel.offsetTop;e.preventDefault();
      });
      document.addEventListener('mousemove',function(e){
        if(!_drag)return;
        panel.style.left=Math.max(0,Math.min(e.clientX-_dx,window.innerWidth-panel.offsetWidth))+'px';
        panel.style.top=Math.max(0,Math.min(e.clientY-_dy,window.innerHeight-panel.offsetHeight))+'px';
        panel.style.right='auto';panel.style.bottom='auto';
      });
      document.addEventListener('mouseup',function(){_drag=false;});
      function sigConsoleToggle(){
        if(window.innerWidth<768)return;
        _open=!_open;panel.classList.toggle('open',_open);
        if(_open){_poll();_timer=setInterval(_poll,2000);}
        else{clearInterval(_timer);_timer=null;}
      }
      window.sigConsoleToggle=sigConsoleToggle;
      function _cls(l){return l==='WARN'?'sgc-warn':l==='ERROR'?'sgc-error':l==='DEBUG'?'sgc-debug':'sgc-info';}

      // Alle Zeilen aufheben, damit ein Filterwechsel auch auf bereits
      // eingetroffene Meldungen wirkt und nicht erst auf die naechsten
      var _all=[],_MAXKEEP=1500;
      var _levels={ERROR:true,WARN:true,INFO:true,DEBUG:true};
      try{
        var saved=JSON.parse(localStorage.getItem('sig_console_levels')||'null');
        if(saved)['ERROR','WARN','INFO','DEBUG'].forEach(function(l){if(l in saved)_levels[l]=!!saved[l];});
      }catch(e){}
      var _search='';
      var searchEl=document.getElementById('sig-console-search');
      var countEl=document.getElementById('sig-console-count');

      function _matches(e){
        if(!_levels[e.level])return false;
        if(_search&&e.msg.toLowerCase().indexOf(_search)<0)return false;
        return true;
      }
      function _render(){
        var atBottom=body.scrollHeight-body.scrollTop-body.clientHeight<40;
        body.textContent='';
        var shown=0;
        _all.forEach(function(e){
          if(!_matches(e))return;
          shown++;
          var line=document.createElement('div');
          line.className=_cls(e.level);
          line.textContent=e.msg;
          body.appendChild(line);
        });
        countEl.textContent=shown+'/'+_all.length;
        if(atBottom)body.scrollTop=body.scrollHeight;
      }
      Array.prototype.forEach.call(document.querySelectorAll('#sig-console-filter button'),function(btn){
        var lvl=btn.dataset.lvl;
        btn.classList.toggle('on',!!_levels[lvl]);
        btn.addEventListener('click',function(){
          _levels[lvl]=!_levels[lvl];
          btn.classList.toggle('on',_levels[lvl]);
          try{localStorage.setItem('sig_console_levels',JSON.stringify(_levels));}catch(e){}
          _render();
        });
      });
      searchEl.addEventListener('input',function(){_search=searchEl.value.trim().toLowerCase();_render();});

      async function _poll(){
        try{
          var entries=await fetch(api('/api/logs')+'?since='+_lastTs).then(function(r){return r.json();});
          if(!entries.length)return;
          entries.forEach(function(e){
            _lastTs=Math.max(_lastTs,e.ts);
            _all.push(e);
          });
          if(_all.length>_MAXKEEP)_all.splice(0,_all.length-_MAXKEEP);
          _render();
        }catch(e){}
      }
    })();
  </script>
<script>window.MS_CFG=${JSON.stringify(MS_CFG)};</script>
<script src="mystatus.js?v=${MYSTATUS_V}"></script>
</body>
</html>`;
}

process.on('unhandledRejection', (reason) => {
  console.error('[ERROR] Unhandled rejection:', reason?.message || reason);
});

async function init() {
  console.log('[INFO] Signal UI starting...');
  try { fs.mkdirSync(MEDIA_DIR, { recursive: true }); } catch (e) {}
  loadFromDisk();
  try {
    let best = null;
    for (const [chatId, msgs] of messagesByChatId.entries()) {
      if (mutedChats.has(chatId)) continue;
      for (const m of msgs) {
        if (!m.fromMe && (!best || m.timestamp > best.timestamp)) {
          const chat = chatMap.get(chatId);
          best = {
            timestamp: m.timestamp,
            iso: new Date(m.timestamp).toISOString(),
            chatId,
            chatName: chat?.name || chatId,
            contact: chat?.name || chatId,
            preview: m.body || (m.type === 'photo' ? '📷 Foto' : '[Medien]'),
          };
        }
      }
    }
    if (best) lastReceivedMsg = best;
  } catch (e) { console.error('[ERROR] lastReceivedMsg init:', e.message); }
  let retries = 30;
  while (retries-- > 0) {
    try {
      const r = await fetch(`${SIGNAL_API}/v1/about`, { signal: AbortSignal.timeout(3000) });
      if (r.ok) break;
    } catch (e) {}
    await new Promise(r => setTimeout(r, 2000));
  }
  await checkStatus();
  if (status === 'not-linked') fetchQR();
  if (status === 'linked') { loadContacts(); loadGroups(); }

  // Fast poll only when not yet linked, slow otherwise (accounts call blocks 1-2s in signal-cli)
  setInterval(() => {
    if (status !== 'linked') checkStatus();
  }, 5000);
  setInterval(() => {
    if (status === 'linked') checkStatus(); // detect unexpected unlink
  }, 60000);

  setInterval(() => { if (status === 'linked') { loadContacts(); loadGroups(); } }, 120000);
}

// Sauberer Exit bei SIGTERM (HA-Supervisor-Stop/Update) — ohne eigenen Handler
// ignoriert der Kernel bei PID 1 (siehe run.sh: `exec node server.js`) unbehandelte
// Signale wie SIGTERM, der Supervisor musste nach Timeout hart killen (exit 137)
// bzw. beschwert sich bei init:true ohne Handler zu Recht ("should trap SIGTERM
// ... exit with code 0"). Der signal-cli-rest-api-Prozess (/entrypoint.sh) wird
// von run.sh vor dem `exec` gestartet, nicht von server.js via child_process —
// server.js hat also kein Handle darauf und muss ihn nicht separat beenden;
// er wird beim Container-Stop vom Docker-Runtime mitbeendet.
function _handleShutdown(sig) {
  console.log(`[INFO] ${sig} empfangen, beende sauber...`);
  process.exit(0);
}
process.on('SIGTERM', () => _handleShutdown('SIGTERM'));
process.on('SIGINT', () => _handleShutdown('SIGINT'));

app.listen(PORT, () => {
  console.log(`[INFO] Signal UI listening on port ${PORT}`);
  init();
});

// ── REST-API auf eigenem Port ────────────────────────────────────────
// Der UI-Port bedient Oberflaeche und API gemeinsam und kennt keine
// Authentifizierung — die Weboberflaeche ruft ihre eigenen /api/-Routen ja aus
// dem Browser auf. Sein Schutz ist deshalb, dass er nicht veroeffentlicht wird:
// Zugriff ueber HA-Ingress oder das MessengerPortal.
//
// Wer die REST-API von aussen braucht, bekommt sie hier — und nur hier:
// ausschliesslich /api/*, ausschliesslich mit Token. Die Oberflaeche gibt es
// ueber diesen Port auch mit gueltigem Token nicht, sonst waere er wieder ein
// zweiter, gleichwertiger Weg auf alles.
const API_PORT    = parseInt(process.env.API_PORT || '17787', 10);
const API_ENABLED = process.env.API_ENABLED === 'true';
const API_TOKEN   = process.env.API_TOKEN || '';

if (API_ENABLED && !API_TOKEN) {
  console.error(`[ERROR] api_enabled ist gesetzt, aber api_token ist leer — die REST-API auf Port ${API_PORT} startet nicht. Ein offener Port ohne Token waere genau die Luecke, die dieser Port schliessen soll.`);
} else if (API_ENABLED) {
  const expected = Buffer.from(`Bearer ${API_TOKEN}`);
  const apiApp = express();
  apiApp.set('trust proxy', 1);
  apiApp.use((req, res, next) => {
    if (!req.path.startsWith('/api/')) return res.status(404).json({ error: 'not_found' });
    const got = Buffer.from(req.headers.authorization || '');
    // timingSafeEqual wirft bei ungleicher Laenge — deshalb erst vergleichen,
    // dann pruefen. Kein ===, das verraet ueber die Laufzeit den Token.
    if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) {
      _logSilent('WARN', `REST-API: Zugriff ohne gueltigen Token abgelehnt (${req.method} ${req.path}, ${req.ip})`);
      return res.status(401).json({ error: 'unauthorized' });
    }
    next();
  });
  apiApp.use(app);
  apiApp.listen(API_PORT, () => console.log(`[INFO] REST-API auf Port ${API_PORT} (Token erforderlich)`));
}
