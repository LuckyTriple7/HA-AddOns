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
  return (chat && chat.name && chat.name !== n && chat.name) || authorName(n || uuid) || n || 'Unbekannt';
}
// Wer nur in Gruppen schreibt, hat keinen eigenen Chat; sein Name steht an den Nachrichten
function authorName(from) {
  if (!from) return;
  for (const msgs of messagesByChatId.values()) {
    const m = msgs.findLast(m => m.from === from && m.author && m.author !== from);
    if (m) return m.author;
  }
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
      contact: mentionName(dm.quote.authorNumber || dm.quote.author, dm.quote.authorUuid || dm.quote.author),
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
    } else if (m.type === 'video') {
      content = `<span style="opacity:0.6">📹 ${isEs ? 'Vídeo' : 'Video'}</span>`;
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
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
    const sender = m.fromMe ? meLabel : escH(m.author || chatName);
    return `${sep}<div class="msg ${m.fromMe?'out':'in'}"><div class="bubble"><div class="meta"><span class="sender">${sender}</span><span class="time">${time}</span></div><div class="content">${content}</div></div></div>`;
  }).join('\n');
  const html = `<!DOCTYPE html><html lang="${xl}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat: ${escH(chatName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font:16px/1.45 system-ui,sans-serif;background:#eef2f4;color:#0b2a3f;max-width:860px;margin:0 auto;padding:24px 16px}h1{font-size:24px;line-height:1.2}.export-info{font-size:14px;color:#48606f;margin:4px 0 24px}.day-sep{text-align:center;margin:20px 0 8px;font-size:13px;font-weight:600}.msg{display:flex;margin:8px 0}.msg.out{justify-content:flex-end}.bubble{max-width:78%;padding:9px 14px;border-radius:4px;background:#fff;overflow-wrap:anywhere}.msg.out .bubble{background:#cfdffb}.meta{display:flex;justify-content:space-between;gap:16px;font-size:13px}.sender{font-weight:600}.time{flex-shrink:0}@media print{body{background:#fff}.bubble{border:1px solid #d5dde2}}</style></head><body><h1>${escH(chatName)}</h1><p class="export-info">${exportedLabel} ${exportDate} &bull; ${msgs.length} ${messagesLabel}</p>${msgsHtml}</body></html>`;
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
      const storedQuote = quoteBody ? { body: quoteBody.slice(0, 100), contact: mentionName(quoteAuthor, quoteAuthor) } : undefined;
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
    }).sort((a, b) => a.name.localeCompare(b.name));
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

// Beide Routen muessen vor der Seiten-Route stehen: die leitet alles ausser / und /api um
app.get('/mystatus.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(MYSTATUS_JS);
});

app.use('/fonts', express.static(path.join(__dirname, 'fonts'), { maxAge: '30d' }));

app.get('/{*splat}', (req, res) => {
  if (req.path !== '/' && !req.path.startsWith('/api')) {
    return res.redirect(req.baseUrl + '/');
  }
  res.send(getHtml());
});

// Lucide, Strichstärke 1.75 (wie im WhatsApp-Add-on)
const _SVG = {
  moon:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  sun:        '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  disk:       '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;flex-shrink:0"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  imageOn:    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  trash:      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  volume:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volumeOff:  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  imageSlash: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="4.5" y1="19.5" x2="19.5" y2="4.5"/></svg>',
  chevUp:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
  chevDown:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevLeft:   '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  download:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  x:          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  smile:      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  doc:        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  chat:       '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
  search:     '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  send:       '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"/><path d="M6 12h16"/></svg>',
  wifiOff:    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/></svg>',
  eraser:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>',
  ban:        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
  user:       '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  users:      '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  check:      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  checks:     '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
  clock:      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  more:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
  info:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  languages:  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
  logout:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/></svg>',
  refresh:    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
  plus:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  listChecks: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/></svg>',
  arrowDown:  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>',
  arrowTop:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14"/><path d="m18 13-6-6-6 6"/><path d="M12 7v14"/></svg>',
  reply:      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 18v-2a4 4 0 0 0-4-4H4"/><path d="m9 17-5-5 5-5"/></svg>',
  forward:    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m15 17 5-5-5-5"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>',
  story:      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="9" stroke-dasharray="11 3.1"/></svg>',
};

// Status-Editor der Oberflaeche (mystatus.js, identisch im Telegram-Add-on).
// Signal-Storys nehmen keinen Text zum Bild; Videos laut Signal bis 30 s.
const MYSTATUS_JS = fs.readFileSync(path.join(__dirname, 'mystatus.js'), 'utf8');
const MYSTATUS_V = crypto.createHash('sha1').update(MYSTATUS_JS).digest('hex').slice(0, 10);
const MS_CFG = {
  name: 'Signal', accent: '#2c6bed', caption: false, video: true, videoMaxSec: 30,
  storyPrivacy: false, liveLocal: true, liveEdit: false, liveDelete: false, privacy: false,
  profile: { fields: ['givenName', 'familyName', 'about', 'aboutEmoji'], aboutMax: 140 },
};

function getHtml() {
  return `<!DOCTYPE html>
<html lang="de" class="${DARK_MODE ? 'dark' : 'light'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
  <title>Signal</title>
  <style>
    @font-face { font-family: Figtree; font-weight: 400 700; font-display: swap; src: url("fonts/figtree-latin-ext.woff2") format("woff2");
      unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
    @font-face { font-family: Figtree; font-weight: 400 700; font-display: swap; src: url("fonts/figtree-latin.woff2") format("woff2");
      unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }

    /* ── Add-on-Farbe: nur dieser Block unterscheidet WhatsApp, Telegram und Signal ── */
    :root     { --app: #2c6bed; --app-ink: #fff; --app-on: #fff; --app-on-ink: #1f5bc4; --app-hover: rgba(6,24,36,0.2); --cta: #2c6bed; --cta-ink: #fff; --app-text: #1f5bc4; }
    html.dark { --app: #1b3f87; --app-ink: #e8effd; --app-on: #d9e5fd; --app-on-ink: #11295c; --app-hover: rgba(232,239,253,0.14); --cta: #82abf8; --cta-ink: #06122e; --app-text: #a3c1fa; }

    /* ── Gemeinsame Farben ── */
    :root {
      --ground: #eef2f4; --surface: #fff; --fill: #eef2f4; --fill-2: #dde5e9; --line: #d5dde2; --edge: #7c919e;
      --ink: #0b2a3f; --ink-2: #48606f; --danger: #c2301c; --danger-ink: #fff; --danger-soft: #fbe3df;
      --warn: #ffe2ad; --warn-ink: #5a3600; --mark: #ffd23c; --mark-ink: #0b2a3f; --layer: 0 8px 24px rgba(11,42,63,0.2);
      --mix: #fff; --mine-mix: 45%; --row-mix: 28%;
      color-scheme: light;
    }
    html.dark {
      --ground: #0d1a22; --surface: #13242f; --fill: #1c3240; --fill-2: #274252; --line: #223845; --edge: #6d8796;
      --ink: #eaf1f4; --ink-2: #a5b8c3; --danger: #ff8a76; --danger-ink: #2b0904; --danger-soft: #4a211c;
      --warn: #4d3710; --warn-ink: #ffe2ad; --layer: 0 8px 24px rgba(0,0,0,0.45);
      --mix: #13242f; --mine-mix: 34%; --row-mix: 20%;
      color-scheme: dark;
    }

    /* ── Chatfarben: avatarColor() vergibt 1–8 je Name ── */
    [data-c="1"] { --c: #a5cd39; --on-c: #0b2a3f; }
    [data-c="2"] { --c: #f39a1f; --on-c: #0b2a3f; }
    [data-c="3"] { --c: #5fb7e5; --on-c: #0b2a3f; }
    [data-c="4"] { --c: #ffd23c; --on-c: #0b2a3f; }
    [data-c="5"] { --c: #ee8a72; --on-c: #0b2a3f; }
    [data-c="6"] { --c: #0072b1; --on-c: #fff; }
    [data-c="7"] { --c: #00804a; --on-c: #fff; }
    [data-c="8"] { --c: #45b5a6; --on-c: #0b2a3f; }
    [data-c] {
      --head: var(--c); --head-ink: var(--on-c);
      --mine: color-mix(in srgb, var(--c) var(--mine-mix), var(--mix));
      --row: color-mix(in srgb, var(--c) var(--row-mix), var(--mix));
      --s1: color-mix(in srgb, var(--c) 80%, #fff); --s2: color-mix(in srgb, var(--c) 62%, #fff);
      --s3: color-mix(in srgb, var(--c) 44%, #fff); --s4: color-mix(in srgb, var(--c) 26%, #fff);
    }
    html.dark [data-c] {
      --head: color-mix(in srgb, var(--c) 26%, var(--mix)); --head-ink: var(--ink);
      --s1: color-mix(in srgb, var(--c) 42%, var(--mix)); --s2: color-mix(in srgb, var(--c) 58%, var(--mix));
      --s3: color-mix(in srgb, var(--c) 76%, var(--mix)); --s4: var(--c);
    }

    /* ── Grundlagen ── Schriftgrößen: 13, 14, 16, 20, 24 ── */
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scrollbar-color: var(--edge) transparent; scrollbar-width: thin; accent-color: var(--cta); -webkit-text-size-adjust: 100%; }
    body {
      font: 400 16px/1.45 Figtree, system-ui, sans-serif; background: var(--ground); color: var(--ink);
      height: var(--app-height, 100dvh); display: flex; flex-direction: column; overflow: hidden;
      -webkit-font-smoothing: antialiased; -webkit-tap-highlight-color: transparent;
    }
    button, input, textarea, select { font: inherit; color: inherit; }
    button { cursor: pointer; }
    button:disabled { cursor: default; opacity: 0.5; }
    h1, h2 { line-height: 1.2; text-wrap: balance; }
    svg { flex-shrink: 0; display: block; }
    ::selection { background: var(--mark); color: var(--mark-ink); }
    :focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }

    .btn, .icon-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-shrink: 0;
      min-height: 44px; border: 0; border-radius: 4px; background: var(--fill); color: var(--ink);
      font-size: 14px; font-weight: 600; transition: background-color 0.15s ease, color 0.15s ease;
    }
    .btn { padding: 0 16px; }
    .icon-btn { width: 44px; background: none; }
    .btn svg, .icon-btn svg { width: 20px; height: 20px; }
    .btn:hover:not(:disabled), .icon-btn:hover:not(:disabled) { background: var(--fill-2); }
    .btn.primary { background: var(--cta); color: var(--cta-ink); }
    .btn.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--cta) 86%, var(--ink)); }
    .btn.danger { background: var(--danger); color: var(--danger-ink); }
    .btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger) 86%, var(--ink)); }
    .btn.plate { background: var(--surface); }
    .btn.plate:hover:not(:disabled), .btn.plate.active { background: var(--ink); color: var(--surface); }

    input[type=text], textarea {
      width: 100%; min-height: 44px; padding: 10px 14px; border: 0; border-radius: 4px; background: var(--fill); font-size: 16px;
    }
    input::placeholder, textarea::placeholder { color: var(--ink-2); opacity: 1; }
    input[type=text]:focus, textarea:focus { outline: 2px solid var(--ink); outline-offset: -2px; }

    .tabs { display: flex; flex-wrap: wrap; gap: 4px; }
    .tabs button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 4px; background: none; color: var(--ink-2); font-size: 14px; font-weight: 500; transition: background-color 0.15s ease; }
    .tabs button:hover { background: var(--fill); color: var(--ink); }
    .tabs button.active { background: var(--ink); color: var(--surface); }

    .stripes { display: flex; }
    .stripes i { width: 72px; height: 100%; }
    .stripes i:nth-child(1) { background: var(--s1); }
    .stripes i:nth-child(2) { background: var(--s2); }
    .stripes i:nth-child(3) { background: var(--s3); }
    .stripes i:nth-child(4) { background: var(--s4); }

    .avatar {
      position: relative; width: 48px; height: 48px; flex-shrink: 0; border: 0; border-radius: 4px; overflow: hidden;
      display: flex; align-items: center; justify-content: center; background: var(--c, var(--fill-2)); color: var(--on-c, var(--ink));
      font-size: 16px; font-weight: 600; user-select: none;
    }
    .avatar img { position: absolute; inset: 3px; width: calc(100% - 6px); height: calc(100% - 6px); object-fit: cover; border-radius: 2px; display: block; }

    /* ── Aufbau: Leiste, Liste, Chat ── */
    #main { flex: 1; min-height: 0; display: flex; }

    .rail { width: 88px; flex-shrink: 0; flex-direction: column; gap: 8px; padding: 16px 8px; background: var(--app); color: var(--app-ink); overflow-y: auto; scrollbar-width: none; }
    .rail button {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 60px; flex-shrink: 0;
      border: 0; border-radius: 4px; background: none; font-size: 13px; font-weight: 500; line-height: 1.2; transition: background-color 0.15s ease;
    }
    .rail button svg { width: 22px; height: 22px; }
    .rail button:hover { background: var(--app-hover); }
    .rail button.active, .rail button.active:hover { background: var(--app-on); color: var(--app-on-ink); font-weight: 600; }
    .rail button:focus-visible { outline-color: var(--app-ink); outline-offset: -3px; }
    .rail button.active:focus-visible { outline-color: var(--app-on-ink); }
    .rail #app-menu-btn { margin-top: auto; }

    #sidebar { width: 376px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column; background: var(--surface); }
    #sidebar-header { padding: 20px 20px 12px; flex-shrink: 0; }
    #sidebar-header h1 { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
    #search-wrap { position: relative; margin-top: 12px; }
    #search { padding: 0 48px 0 44px; }
    #search-ico { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--ink-2); pointer-events: none; }
    #search-ico svg { width: 20px; height: 20px; }
    #search-clear { display: none; position: absolute; right: 0; top: 0; }
    #search-clear.show { display: inline-flex; }
    #chat-filter { margin-top: 12px; }

    #chat-list { flex: 1; min-height: 0; overflow-y: auto; }
    .chat-item { position: relative; display: flex; align-items: center; gap: 12px; min-height: 72px; padding: 12px 20px; cursor: pointer; transition: background-color 0.15s ease; }
    .chat-item:hover { background: var(--fill); }
    .chat-item.active { background: var(--row, var(--fill)); }
    .chat-item:focus-visible { outline-offset: -3px; }
    .chat-info { flex: 1; min-width: 0; }
    .chat-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-preview { font-size: 14px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-item.unread .chat-preview, .chat-item.active .chat-preview, .chat-item.active .chat-time { color: var(--ink); }
    .chat-item.unread .chat-preview { font-weight: 500; }
    .chat-meta { align-self: stretch; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .chat-time { font-size: 14px; color: var(--ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .chat-badges { display: flex; align-items: center; gap: 6px; }
    .chat-muted-icon { color: var(--ink-2); }
    .chat-muted-icon svg { width: 14px; height: 14px; }
    .unread-badge { min-width: 22px; padding: 1px 6px; border-radius: 4px; background: var(--ink); color: var(--surface); font-size: 13px; font-weight: 700; text-align: center; font-variant-numeric: tabular-nums; }
    .unread-badge.muted { background: none; color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--edge); }
    .chat-item.muted .chat-name { font-weight: 500; color: var(--ink-2); }
    .chat-item.muted .avatar { filter: saturate(0.35); }
    .chat-list-muted-sep { display: flex; align-items: center; gap: 8px; padding: 24px 20px 8px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
    .chat-list-muted-sep svg { width: 16px; height: 16px; }
    .no-chats { padding: 32px 20px; color: var(--ink-2); font-size: 14px; text-align: center; }

    /* ── Chat ── */
    #chat-panel { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; position: relative; }
    #chat-header { position: relative; display: flex; flex-shrink: 0; height: 80px; padding: 0 24px; align-items: center; gap: 14px; background: var(--head, var(--surface)); color: var(--head-ink, var(--ink)); overflow: hidden; }
    #chat-header .stripes { position: absolute; top: 0; right: 0; height: 100%; }
    #chat-header .stripes i { animation: stripe-in 0.42s cubic-bezier(0.16, 1, 0.3, 1) backwards; }
    #chat-header .stripes i:nth-child(2) { animation-delay: 0.04s; }
    #chat-header .stripes i:nth-child(3) { animation-delay: 0.08s; }
    #chat-header .stripes i:nth-child(4) { animation-delay: 0.12s; }
    @keyframes stripe-in { from { transform: translateX(288px); } }
    #chat-header .avatar { background: var(--surface); color: var(--ink); }
    #chat-header :focus-visible { outline-color: currentColor; }
    #back-btn { display: none; color: inherit; margin-left: -12px; }
    #back-btn:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
    #back-btn svg { width: 24px; height: 24px; }
    #ch-info { flex: 1; min-width: 0; margin-right: 56px; } /* lange Namen enden vor den Streifen */
    #ch-name { font-size: 20px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #ch-phone { font-size: 14px; font-variant-numeric: tabular-nums; }
    #ch-phone:empty { display: none; }
    .ch-actions { position: relative; display: flex; gap: 8px; }

    #msg-search-bar { display: none; align-items: center; gap: 4px; padding: 8px 24px; background: var(--surface); flex-shrink: 0; }
    #msg-search-bar.open { display: flex; }
    #msg-search-input { flex: 1; min-width: 0; }
    #msg-search-count { min-width: 64px; font-size: 14px; color: var(--ink-2); text-align: center; font-variant-numeric: tabular-nums; }
    #msg-search-nav { display: flex; align-items: center; }

    #chat-panel[data-c] #welcome, #chat-panel:not([data-c]) > :not(#welcome) { display: none; }
    #welcome { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px; color: var(--ink-2); text-align: center; }
    .bands { display: flex; height: 96px; border-radius: 4px; overflow: hidden; }
    .bands i { width: 24px; background: var(--c); }

    #messages { flex: 1; min-height: 0; display: flex; overflow-y: auto; overscroll-behavior: contain; padding: 20px 32px; flex-direction: column; gap: 8px; }
    #messages > :first-child { margin-top: auto; }
    .date-sep { align-self: center; margin: 12px 0 4px; padding: 4px 12px; border-radius: 4px; background: var(--fill-2); font-size: 13px; font-weight: 600; }
    .empty-msg { margin: auto; color: var(--ink-2); }

    .bubble-wrap { width: 100%; display: flex; flex-direction: column; align-items: flex-start; }
    .bubble-wrap.out { align-items: flex-end; }
    .contact-name { display: none; margin-bottom: 2px; font-size: 13px; font-weight: 600; color: var(--ink-2); }
    #messages.group .contact-name { display: block; }
    /* 116px = Platz für die drei Aktionen daneben */
    .bubble-row-inner { position: relative; max-width: min(560px, 78%, calc(100% - 116px)); min-width: 0; }
    .bubble { max-width: 100%; padding: 9px 14px; border-radius: 4px; background: var(--surface); overflow-wrap: anywhere; }
    .bubble::after { content: ''; display: block; clear: both; }
    .bubble-wrap.out .bubble { background: var(--mine, var(--fill-2)); }
    .bubble a { color: inherit; text-underline-offset: 2px; text-decoration-thickness: 1px; }
    .bubble a:hover { text-decoration-thickness: 2px; }
    .bubble .time { float: right; display: inline-flex; align-items: center; gap: 4px; margin: 4px 0 0 14px; font-size: 13px; color: color-mix(in srgb, var(--ink) 88%, transparent); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .msg-ack { display: inline-flex; border-radius: 2px; }
    .msg-ack svg, .msg-pending svg { width: 16px; height: 16px; }
    .ack-2 { background: var(--ink); color: var(--surface); padding: 0 1px; }
    .bubble-wrap.pending .bubble { opacity: 0.6; }
    .bubble-wrap.pending .msg-acts { display: none; }
    .quoted-block { margin: 0 -6px 8px; padding: 8px 10px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 9%, transparent); overflow: hidden; }
    .quoted-sender { font-size: 13px; font-weight: 600; }
    .quoted-text { font-size: 14px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .bubble-deleted { display: inline-flex; align-items: center; gap: 6px; color: color-mix(in srgb, var(--ink) 78%, transparent); }
    .bubble-deleted svg { width: 16px; height: 16px; }
    .deleted-notice { display: block; clear: both; margin-top: 6px; font-size: 13px; font-weight: 600; color: color-mix(in srgb, var(--ink) 78%, transparent); }
    .bubble video { display: block; max-width: min(280px, 100%); max-height: 360px; border-radius: 2px; }
    .bubble audio { display: block; width: 280px; max-width: 100%; }
    .bubble-text-btn + .time { margin-top: 10px; }
    .bubble-text-btn { border: 0; background: none; min-height: 32px; font-weight: 600; text-align: left; text-decoration: underline; text-underline-offset: 2px; }
    .bubble-document { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px; margin: -2px -6px 0; border-radius: 2px; }
    .doc-info { flex: 1; min-width: 0; }
    .doc-name { display: block; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bubble.bubble-photo { padding: 4px; max-width: 320px; }
    .bubble-photo .msg-img { display: block; width: 100%; height: auto; max-height: 360px; object-fit: cover; border-radius: 2px; cursor: zoom-in; }
    .bubble-photo .quoted-block { margin: 0 0 4px; }
    .bubble-photo .caption, .bubble-photo .deleted-notice, .bubble-photo .photo-placeholder { padding: 6px 8px 0; margin: 0; }
    .bubble-photo .time { margin: 4px 6px 2px; }
    .photo-placeholder { display: none; }
    body.hide-photos :is(.msg-img, .bubble video) { display: none; }
    body.hide-photos .photo-placeholder { display: inline-block; }
    .msg-highlight, .msg-highlight-active { border-radius: 2px; background: var(--mark); color: var(--mark-ink); }
    .bubble:has(.msg-highlight-active) { outline: 4px solid var(--mark); }

    /* Aktionen neben der Nachricht: erscheinen bei Zeiger, Antippen oder Tastaturfokus */
    .msg-acts { position: absolute; top: 50%; left: 100%; padding: 0 4px; transform: translateY(-50%); z-index: 2; display: flex; opacity: 0; pointer-events: none; transition: opacity 0.12s ease; }
    .bubble-wrap.out .msg-acts { left: auto; right: 100%; }
    .bubble-row-inner:hover .msg-acts, .msg-acts:focus-within { opacity: 1; pointer-events: auto; }
    .msg-acts .icon-btn { width: 36px; min-height: 36px; color: var(--ink-2); }
    .msg-acts .icon-btn:hover { color: var(--ink); }
    .msg-acts.off, #messages.delete-mode .msg-acts { display: none; }
    .reactions-bar { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .reaction-badge { display: inline-flex; align-items: center; min-height: 28px; padding: 0 8px; border: 1px solid transparent; border-radius: 4px; background: var(--surface); font-size: 14px; cursor: pointer; user-select: none; }
    .reaction-badge.own { border-color: var(--ink); font-weight: 600; }
    .reaction-badge:hover { background: var(--fill-2); }

    #messages.delete-mode .bubble-wrap { cursor: pointer; }
    #messages.delete-mode .bubble { pointer-events: none; }
    .bubble-wrap.selected .bubble { outline: 3px solid var(--danger); background: var(--danger-soft) !important; }

    .scroll-anchor { position: relative; z-index: 3; }
    #scroll-down { display: none; position: absolute; right: 24px; bottom: 16px; background: var(--surface); box-shadow: var(--layer); }
    #scroll-down.show { display: inline-flex; }

    /* ── Eingabe ── */
    #reply-bar, #attach-bar { display: none; align-items: center; gap: 12px; padding: 8px 12px 0 24px; background: var(--surface); flex-shrink: 0; }
    #reply-bar.active, #attach-bar.active { display: flex; }
    .reply-bar-content, .attach-preview { flex: 1; min-width: 0; padding: 8px 12px; border-radius: 4px; background: var(--mine, var(--fill)); }
    .attach-preview { display: flex; align-items: center; gap: 12px; }
    #reply-bar-sender, #attach-name { font-size: 14px; font-weight: 600; }
    #reply-bar-text, #attach-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
    #reply-bar-text { font-size: 14px; }
    #attach-size { font-size: 13px; }
    .attach-info { min-width: 0; }
    #attach-thumb { display: none; width: 48px; height: 48px; object-fit: cover; border-radius: 2px; }

    #send-bar, #select-bar { position: relative; display: flex; flex-shrink: 0; align-items: flex-end; gap: 8px; padding: 16px 24px; background: var(--surface); }
    #msg-input { flex: 1; min-width: 0; min-height: 48px; max-height: 144px; padding: 12px 16px; resize: none; line-height: 1.5; }
    #send-bar > .icon-btn, #send-btn { min-height: 48px; }
    #send-bar > .icon-btn { width: 48px; }
    #send-bar > .icon-btn svg { width: 24px; height: 24px; }
    #send-btn { padding: 0 20px; font-size: 16px; }
    #select-bar { display: none; align-items: center; }
    #select-count { flex: 1; font-weight: 600; }
    body.selecting :is(#send-bar, #reply-bar, #attach-bar) { display: none; }
    body.selecting #select-bar { display: flex; }

    #emoji-picker { display: none; flex-direction: column; gap: 8px; position: absolute; left: 24px; bottom: calc(100% + 8px); width: min(440px, calc(100% - 48px)); height: 340px; max-height: 56vh; padding: 12px; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); z-index: 20; }
    #emoji-picker.open { display: flex; }
    #emoji-search { flex-shrink: 0; }
    #emoji-tabs { display: flex; flex-shrink: 0; overflow-x: auto; scrollbar-width: none; }
    .emoji-tab, .emoji-btn { border: 0; border-radius: 4px; background: none; line-height: 1; }
    .emoji-tab { flex: 1; min-width: 40px; height: 40px; font-size: 20px; }
    .emoji-tab.active { background: var(--fill-2); }
    .emoji-grid { flex: 1; display: grid; grid-template-columns: repeat(auto-fill, minmax(42px, 1fr)); align-content: start; overflow-y: auto; }
    .emoji-btn { height: 42px; font-size: 24px; }
    .emoji-tab:hover, .emoji-btn:hover { background: var(--fill); }
    .emoji-empty { grid-column: 1 / -1; padding: 12px; font-size: 14px; color: var(--ink-2); }

    /* ── Ebenen: Menüs, Reaktionen, Erwähnungen ── */
    .menu { position: fixed; inset: auto; width: max-content; min-width: 260px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow-y: auto; padding: 8px; border: 0; border-radius: 4px; background: var(--surface); color: var(--ink); box-shadow: var(--layer); }
    .menu button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 8px 12px; border: 0; border-radius: 4px; background: none; font-size: 16px; text-align: left; }
    .menu button svg { width: 20px; height: 20px; }
    .menu button:hover { background: var(--fill); }
    .menu button:focus-visible { outline-offset: -2px; }
    .menu button.danger { color: var(--danger); }
    .menu button.danger:hover { background: var(--danger-soft); }
    .menu hr { margin: 8px 12px; border: 0; border-top: 1px solid var(--line); }
    .menu-note { display: flex; align-items: center; gap: 8px; padding: 8px 12px; font-size: 14px; color: var(--ink-2); white-space: pre-line; }
    .menu-value { margin-left: auto; padding-left: 24px; font-size: 14px; font-weight: 600; }
    .status-dot { width: 10px; height: 10px; flex-shrink: 0; border-radius: 50%; background: var(--ink-2); }
    .status-dot.connected { background: var(--cta); }
    #reaction-picker { position: fixed; z-index: 300; gap: 2px; padding: 4px; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); }
    #reaction-picker button { width: 44px; height: 44px; border: 0; border-radius: 4px; background: none; font-size: 24px; line-height: 1; }
    #reaction-picker button:hover { background: var(--fill-2); }
    #mention-dropdown { position: fixed; z-index: 200; max-height: 264px; overflow-y: auto; padding: 8px; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); }
    .mention-item { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 4px 12px; border-radius: 4px; cursor: pointer; }
    .mention-item.active, .mention-item:hover { background: var(--fill); }
    .mention-item .avatar { width: 32px; height: 32px; font-size: 14px; }
    .mention-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* ── Dialoge: ein Aufbau für alle (Kopf, Inhalt, Fuß) ── */
    .dlg { margin: auto; width: min(480px, calc(100vw - 32px)); max-width: none; max-height: none; border: 0; border-radius: 4px; background: var(--surface); color: var(--ink); overflow: hidden; }
    .dlg::backdrop, #lightbox::backdrop { background: rgba(6,24,36,0.62); }
    .dlg-box { display: flex; flex-direction: column; max-height: calc(var(--app-height, 100dvh) - 48px); }
    .dlg-head { position: relative; display: flex; align-items: center; gap: 16px; min-height: 64px; padding: 8px 12px 8px 24px; flex-shrink: 0; background: var(--app); color: var(--app-ink); overflow: hidden; }
    .dlg[data-c] .dlg-head { background: var(--head); color: var(--head-ink); }
    .dlg-head h2 { flex: 1; min-width: 0; font-size: 20px; font-weight: 700; overflow-wrap: anywhere; }
    .dlg-head .icon-btn { color: inherit; }
    .dlg-head .icon-btn:hover { background: color-mix(in srgb, currentColor 16%, transparent); }
    .dlg-head :focus-visible { outline-color: currentColor; }
    .dlg-body { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 24px; display: flex; flex-direction: column; gap: 16px; }
    .dlg-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 12px 24px 20px; flex-shrink: 0; }
    .note { font-size: 14px; color: var(--ink-2); }
    #ask { width: min(420px, calc(100vw - 32px)); }
    #ask .dlg-body { padding-top: 28px; }
    #ask-text { white-space: pre-line; overflow-wrap: anywhere; }
    #ask .dlg-foot { justify-content: flex-end; }

    /* Kontaktinfo */
    #contact-modal .avatar { width: 96px; height: 96px; font-size: 24px; }
    .contact-top { display: flex; align-items: center; gap: 20px; }
    .contact-top > div:last-child { min-width: 0; overflow-wrap: anywhere; }
    .contact-modal-number { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .contact-modal-sub { font-size: 14px; color: var(--ink-2); }
    #contact-modal .avatar img { cursor: zoom-in; }
    #contact-modal .dlg-body > :empty, .contact-top > div:last-child > :empty { display: none; }
    #cm-about { overflow-wrap: anywhere; }
    #cm-stats { font-size: 14px; }
    #cm-members h3 { margin-bottom: 4px; font-size: 14px; font-weight: 600; }
    .member-item { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 4px 0; }
    #contact-modal .member-item .avatar { width: 32px; height: 32px; font-size: 14px; }
    .member-item > div:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 500; }
    .member-num { font-size: 13px; font-weight: 400; color: var(--ink-2); font-variant-numeric: tabular-nums; }
    .member-admin { padding: 2px 8px; border-radius: 2px; background: var(--fill-2); font-size: 13px; font-weight: 600; }

    /* Weiterleiten */
    .fwd-chat-item { display: flex; align-items: center; gap: 12px; min-height: 56px; margin: 0 -12px; padding: 8px 12px; border-radius: 4px; cursor: pointer; }
    .fwd-chat-item:hover { background: var(--fill); }
    .fwd-chat-item .avatar { width: 40px; height: 40px; font-size: 14px; }
    .fwd-chat-item > div:last-child { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
    .scroll-list { min-height: 160px; max-height: 50vh; overflow-y: auto; padding: 0 12px; margin: 0 -12px; }

    #lightbox { margin: auto; max-width: none; max-height: none; border: 0; background: none; cursor: zoom-out; }
    #lightbox img { display: block; max-width: 94vw; max-height: 92vh; object-fit: contain; border-radius: 4px; }

    /* ── Story-Editor: mystatus.js bleibt wie in Telegram, hier nur das Aussehen ── */
    .rail #mys-open { gap: 4px; }
    html:root body #mys-modal { --bg: var(--surface); --fg: var(--ink); --mut: var(--ink-2); --bd: var(--line); --in: var(--fill); --acc: var(--cta); background: rgba(6,24,36,0.62); }
    #mys-modal .mys-box { width: min(480px, calc(100vw - 32px)); border-radius: 4px; font: 400 16px/1.45 Figtree, system-ui, sans-serif; }
    #mys-modal .mys-head { min-height: 64px; padding: 8px 12px 8px 24px; border: 0; background: var(--app); color: var(--app-ink); }
    #mys-modal .mys-head h3 { font-size: 20px; }
    #mys-modal .mys-x { width: 44px; height: 44px; border-radius: 4px; color: inherit; }
    #mys-modal .mys-x:hover { background: color-mix(in srgb, currentColor 16%, transparent); }
    #mys-modal .mys-body { flex: 1; min-height: 0; gap: 16px; padding: 20px 24px; }
    #mys-modal .mys-tabs button { min-height: 36px; padding: 0 12px; border: 0; border-radius: 4px; font-size: 14px; font-weight: 500; }
    #mys-modal .mys-tabs button:hover { background: var(--fill); color: var(--ink); }
    #mys-modal .mys-tabs button.active { background: var(--ink); color: var(--surface); }
    #mys-modal .mys-pane { gap: 12px; }
    #mys-modal .mys-label { margin-top: 4px; font-size: 14px; color: var(--ink); text-transform: none; letter-spacing: 0; }
    #mys-modal :is(.mys-hint, .mys-sub) { font-size: 13px; }
    #mys-modal :is(.mys-in, .mys-area, .mys-sel) { min-height: 44px; border: 0; border-radius: 4px; }
    #mys-modal .mys-btn { min-height: 44px; padding: 0 16px; border-radius: 4px; font-size: 14px; }
    #mys-modal .mys-btn.primary { color: var(--cta-ink); }
    #mys-modal .mys-btn.ghost { border: 0; background: var(--fill); }
    #mys-modal .mys-btn.ghost:hover { background: var(--fill-2); }
    #mys-modal .mys-sw { width: 36px; height: 36px; border: 0; }
    #mys-modal .mys-sw.active { outline: 3px solid var(--ink); outline-offset: 2px; }
    #mys-modal :is(.mys-colors, .mys-fonts) { gap: 8px; }
    #mys-modal input[type=color] { width: 44px; height: 36px; padding: 0; border: 0; background: none; cursor: pointer; }
    #mys-modal .mys-font { min-width: 48px; height: 40px; border: 0; }
    #mys-modal .mys-font.active { background: var(--ink); color: var(--surface); box-shadow: none; }
    #mys-modal #mys-file { padding: 0; background: none; font-size: 14px; }
    #mys-file::file-selector-button { min-height: 44px; margin-right: 12px; padding: 0 16px; border: 0; border-radius: 4px; background: var(--fill); color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
    #mys-modal .mys-prev { box-shadow: none; }
    #mys-modal .mys-msg { padding: 12px 16px; font-size: 14px; }
    #mys-modal .mys-msg.ok { background: var(--fill); }
    #mys-modal .mys-msg.err { background: var(--warn); color: var(--warn-ink); }
    /* mystatus.js schreibt ✕ und 🗑 als Text, hier stehen die Symbole der Oberfläche */
    #mys-modal :is(.mys-x, .mys-ico) { display: grid; place-content: center; font-size: 0; }
    #mys-modal :is(.mys-x, .mys-ico)::before { content: ""; width: 20px; height: 20px; background: currentColor; mask: var(--ico) center / contain no-repeat; }
    #mys-modal .mys-x { --ico: url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23000%22 stroke-width=%221.75%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Cline x1=%2218%22 y1=%226%22 x2=%226%22 y2=%2218%22/%3E%3Cline x1=%226%22 y1=%226%22 x2=%2218%22 y2=%2218%22/%3E%3C/svg%3E"); }
    #mys-modal .mys-ico { --ico: url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23000%22 stroke-width=%221.75%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Cpolyline points=%223 6 5 6 21 6%22/%3E%3Cpath d=%22M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6%22/%3E%3Cpath d=%22M10 11v6%22/%3E%3Cpath d=%22M14 11v6%22/%3E%3Cpath d=%22M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2%22/%3E%3C/svg%3E"); }
    #mys-modal :is(.mys-sw, .mys-font, .mys-item, .mys-thumb, .mys-prev, .mys-media, .mys-msg) { border-radius: 4px; }
    #mys-modal .mys-item { border: 0; background: var(--fill); padding: 8px; }
    #mys-modal .mys-ico { min-width: 40px; height: 40px; border-radius: 4px; }
    #mys-modal .mys-ico:hover { background: var(--danger-soft); color: var(--danger); }
    #mys-modal .mys-actions { padding: 12px 24px 20px; border: 0; }

    /* ── Start, QR-Code, Verbindung ── */
    .overlay { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px; background: var(--ground); text-align: center; overflow-y: auto; }
    .overlay .stripes { height: 72px; border-radius: 4px; overflow: hidden; }
    .overlay .stripes i { width: 32px; animation: stripe-run 1.6s ease-in-out infinite; }
    .overlay .stripes i:nth-child(1) { background: #0072b1; }
    .overlay .stripes i:nth-child(2) { background: #5fb7e5; animation-delay: 0.16s; }
    .overlay .stripes i:nth-child(3) { background: #a5cd39; animation-delay: 0.32s; }
    .overlay .stripes i:nth-child(4) { background: #ffd23c; animation-delay: 0.48s; }
    @keyframes stripe-run { 0%, 60%, 100% { transform: none; } 30% { transform: translateY(-50%); } }
    .qr-card { display: flex; align-items: center; gap: 40px; max-width: 720px; padding: 32px; border-radius: 4px; background: var(--surface); text-align: left; }
    .qr-card h2 { font-size: 24px; font-weight: 700; }
    .qr-card ol { margin: 16px 0 0 20px; display: flex; flex-direction: column; gap: 8px; }
    .qr-card li::marker { font-weight: 700; }
    .qr-card .btn { margin-top: 24px; }
    .overlay.failed > :not(.qr-card), .overlay:not(.failed) > #fail-card { display: none; }
    #fail-card { max-width: 560px; }
    #fail-card p { margin-top: 12px; overflow-wrap: anywhere; }
    #qr-img { flex-shrink: 0; display: grid; place-items: center; width: 264px; min-height: 264px; padding: 12px; background: #fff; color: #0b2a3f; border-radius: 4px; text-align: center; overflow-wrap: anywhere; }
    #qr-img :is(img, svg) { display: block; width: 240px; height: 240px; image-rendering: pixelated; }
    #offline-banner { flex-shrink: 0; padding: 12px 24px; background: var(--warn); color: var(--warn-ink); font-size: 14px; }
    #offline-banner { display: none; align-items: center; gap: 12px; position: relative; z-index: 101; }
    #offline-banner b { font-weight: 700; }
    #offline-banner .btn { margin-left: auto; }

    /* ── Handy: Liste oder Chat, Leiste unten ── */
    @media (max-width: 1023px) {
      #sidebar { width: 320px; }
      #chat-header { padding: 0 16px; }
      #ch-info { margin-right: 4px; }
      #chat-header .stripes i { width: 30px; }
      #messages { padding: 16px; }
      #send-bar, #select-bar { padding: 12px 16px; }
      #emoji-picker { left: 16px; width: calc(100% - 32px); max-width: 440px; }
      .ch-actions .btn { width: 44px; padding: 0; }
      .ch-actions .btn span, #send-btn span { display: none; }
      #send-btn { width: 48px; padding: 0; }
    }
    /* rechts oder links der Nachricht bleibt Platz für die drei Aktionen */
    @media (min-width: 769px) { .bubble-row-inner { max-width: min(560px, 78%, calc(100% - 116px)); } }
    @media (max-width: 768px) and (max-height: 700px) { #mys-modal .mys-prev { width: 135px; height: 240px; } }
    @media (max-width: 768px) {
      #main { flex-direction: column; }
      .rail { order: 3; width: 100%; flex-direction: row; gap: 0; padding: 4px 4px calc(4px + env(safe-area-inset-bottom)); overflow: hidden; }
      .rail button { flex: 1 1 0; min-width: 0; min-height: 56px; gap: 2px; }
      .rail #app-menu-btn { margin: 0; }
      #sidebar { width: 100%; flex: 1; }
      #sidebar-header { padding: 16px 16px 8px; }
      .chat-item { padding-left: 16px; padding-right: 16px; }
      #chat-panel { display: none; }
      body.chat-open #sidebar, body.chat-open .rail { display: none !important; }
      body.chat-open #chat-panel { display: flex; }
      #back-btn { display: inline-flex; }
      #chat-header { height: 64px; padding: 0 12px; gap: 10px; }
      #chat-header .avatar { width: 40px; height: 40px; font-size: 14px; }
      #ch-name { font-size: 16px; }
      #ch-phone { font-size: 13px; }
      #msg-search-bar { padding: 8px 4px 8px 12px; }
      #msg-search-count { min-width: 48px; }
      .bubble-row-inner { max-width: 86%; }
      .msg-acts { top: auto; bottom: calc(100% - 6px); left: 0; padding: 0; transform: none; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); }
      .bubble-wrap.out .msg-acts { right: 0; }
      .msg-acts .icon-btn { width: 44px; min-height: 44px; }
      #scroll-down { right: 12px; bottom: 12px; }
      #send-bar { gap: 0; padding: 8px 8px calc(8px + env(safe-area-inset-bottom)) 4px; }
      #send-bar > .icon-btn { width: 44px; }
      #send-btn { margin-left: 8px; }
      #select-bar { padding-bottom: calc(12px + env(safe-area-inset-bottom)); }
      #reply-bar, #attach-bar { padding: 8px 4px 0 12px; }
      #emoji-picker { left: 8px; width: calc(100% - 16px); }
      .dlg { width: 100%; margin: auto 0 0; border-radius: 4px 4px 0 0; }
      #ask { width: calc(100% - 32px); margin: auto; border-radius: 4px; }
      .dlg-head { padding-left: 16px; }
      .dlg-body { padding: 16px; }
      .dlg-foot { padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); }
      .rail #mys-open { gap: 2px; }
      #mys-modal .mys-box { width: 100vw; height: var(--app-height, 100dvh); max-height: none; border-radius: 0; }
      #mys-modal .mys-actions { flex-wrap: wrap; padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
      .qr-card { flex-direction: column; gap: 24px; padding: 24px; }
      #offline-banner { padding: 10px 16px; }
    }
    @media (max-width: 400px) { .rail button { font-size: 12px; } }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }

    /* ── Console (Doppelklick auf den Titel) ── */
    #sig-console{display:none;position:fixed;bottom:80px;right:20px;width:560px;height:340px;background:#0d1117;border:1px solid #30363d;border-radius:8px;z-index:9999;flex-direction:column;font-family:monospace;font-size:12px;box-shadow: 0 8px 24px rgba(0,0,0,0.3);resize:both;overflow:hidden;min-width:320px;min-height:180px;}
    #sig-console.open{display:flex;}
    #sig-console-header{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:#161b22;border-bottom:1px solid #30363d;flex-shrink:0;cursor:move;user-select:none;border-radius: 8px 7px 0 0;}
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
    #sig-console-search{flex:1;min-width:70px;min-height:0;background:#161b22;border:1px solid #30363d;color:#c9d1d9;font:inherit;font-size:10px;padding:2px 6px;border-radius:4px;}
    #sig-console-search:focus{outline:none;border-color:#6e7681;}
    #sig-console-count{color:#6e7681;font-size:10px;white-space:nowrap;}
    #sig-console-body{flex:1;overflow-y:auto;padding:6px 10px;line-height:1.6;}
    #sig-console-body::-webkit-scrollbar{width:5px;}#sig-console-body::-webkit-scrollbar-thumb{background:#30363d;border-radius: 4px;}
    .sgc-info{color:#3fb950;}.sgc-warn{color:#d29922;}.sgc-error{color:#f85149;}.sgc-debug{color:#6e7681;}
    @media(max-width:767px){#sig-console{display:none!important;}}
  </style>
</head>
<body>

<div id="spinner-overlay" class="overlay">
  <div class="stripes" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <p id="spinner-text" role="status" data-i18n="spinnerStart">Starte Signal…</p>
  <div class="qr-card" id="fail-card" role="alert">
    <div>
      <h2 data-i18n="failTitle">Signal antwortet nicht</h2>
      <p data-i18n="failHelp">Das Add-on versucht es alle paar Sekunden erneut. Bleibt es dabei, starte das Add-on in Home Assistant neu.</p>
      <p class="note" id="fail-cause"></p>
      <button class="btn" onclick="window.location.reload()">${_SVG.refresh}<span data-i18n="offlineReload">Neu laden</span></button>
    </div>
  </div>
</div>

<div id="qr-overlay" class="overlay" style="display:none;">
  <div class="qr-card">
    <div id="qr-img" role="status" data-i18n="qrLoading">Lade QR-Code…</div>
    <div>
      <h2 data-i18n="qrTitle">Mit dem Handy verbinden</h2>
      <ol>
        <li data-i18n="qrStep1">Öffne Signal auf deinem Handy</li>
        <li data-i18n="qrStep2">Einstellungen → Gekoppelte Geräte → Neues Gerät koppeln</li>
        <li data-i18n="qrStep3">Scanne den QR-Code</li>
      </ol>
      <button class="btn" onclick="refreshQR()">${_SVG.refresh}<span data-i18n="qrRefreshBtn">QR-Code neu laden</span></button>
    </div>
  </div>
</div>

<div id="offline-banner" role="status">
  ${_SVG.wifiOff}
  <div><b data-i18n="offlineTitle">Verbindung unterbrochen</b> <span data-i18n="offlineSub">Stelle Verbindung wieder her…</span></div>
  <button class="btn" onclick="window.location.reload()" data-i18n="offlineReload">Neu laden</button>
</div>

<div id="main" style="display:none;">

  <nav id="topbar" class="rail" style="display:none;" aria-label="Signal">
    <button class="active" aria-current="page" onclick="setFilter('all')">${_SVG.chat}<span data-i18n="navChats">Chats</span></button>
    <button id="mys-open" onclick="msOpenMyStatus()">${_SVG.story}<span data-i18n="navStory">Story</span></button>
    <button id="app-menu-btn" popovertarget="app-menu">${_SVG.more}<span data-i18n="navMore">Mehr</span></button>
  </nav>

  <div id="sidebar">
    <div id="sidebar-header">
      <h1 ondblclick="sigConsoleToggle()" title="Doppelklick: Console" data-i18n-title="consoleHint" data-i18n="navChats">Chats</h1>
      <div id="search-wrap">
        <span id="search-ico">${_SVG.search}</span>
        <input type="text" id="search" data-i18n-pl="searchChats" placeholder="Name oder Nummer" oninput="filterChats()" enterkeyhint="search">
        <button id="search-clear" class="icon-btn" onclick="clearChatSearch()" data-i18n-title="searchClear" title="Suche leeren">${_SVG.x}</button>
      </div>
      <div id="chat-filter" class="tabs">
        <button class="filter-tab active" data-filter="all" onclick="setFilter('all')" data-i18n="filterAll">Alle</button>
        <button class="filter-tab" data-filter="private" onclick="setFilter('private')" data-i18n="filterPrivate">Privat</button>
        <button class="filter-tab" data-filter="group" onclick="setFilter('group')" data-i18n="filterGroups">Gruppen</button>
      </div>
    </div>
    <div id="chat-list"><div class="no-chats" data-i18n="loadingChats">Lade Chats…</div></div>
  </div>

  <div id="chat-panel">
    <div id="welcome">
      <div class="bands" aria-hidden="true"><i data-c="6"></i><i data-c="3"></i><i data-c="7"></i><i data-c="1"></i><i data-c="4"></i><i data-c="2"></i><i data-c="5"></i><i data-c="8"></i></div>
      <p data-i18n="welcomeMsg">Wähle einen Chat aus der Liste</p>
    </div>
    <div id="chat-header">
      <div class="stripes" id="ch-stripes" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <button id="back-btn" class="icon-btn" onclick="closeChat()" data-i18n-title="btnBack" title="Zurück">${_SVG.chevLeft}</button>
      <button class="avatar" id="ch-avatar" onclick="openContactInfo(selectedChatId)"></button>
      <div id="ch-info">
        <div id="ch-name"></div>
        <div id="ch-phone"></div>
      </div>
      <div class="ch-actions">
        <button id="msg-search-btn" class="btn plate" onclick="toggleMsgSearch()" data-i18n-title="ttMsgSearch" title="Nachrichten durchsuchen">${_SVG.search}<span data-i18n="actSearch">Suchen</span></button>
        <button id="chat-menu-btn" class="btn plate" popovertarget="chat-menu" data-i18n-title="navMore" title="Mehr">${_SVG.more}<span data-i18n="navMore">Mehr</span></button>
      </div>
    </div>
    <div id="msg-search-bar">
      <input id="msg-search-input" type="text" data-i18n-pl="msgSearchPlaceholder" placeholder="Suchen…" oninput="onMsgSearchInput()" onkeydown="if(event.key==='Enter')stepMsgSearch(event.shiftKey?-1:1);if(event.key==='Escape')closeMsgSearch();">
      <span id="msg-search-count" role="status"></span>
      <div id="msg-search-nav">
        <button class="icon-btn" onclick="stepMsgSearch(1)" title="Vorheriger Treffer" data-i18n-title="searchPrev" disabled>${_SVG.chevUp}</button>
        <button class="icon-btn" onclick="stepMsgSearch(-1)" title="Nächster Treffer" data-i18n-title="searchNext" disabled>${_SVG.chevDown}</button>
      </div>
      <button class="icon-btn" onclick="closeMsgSearch()" data-i18n-title="btnClose" title="Schließen">${_SVG.x}</button>
    </div>
    <div id="messages"></div>
    <div class="scroll-anchor"><button id="scroll-down" class="icon-btn" onclick="scrollMsgs('bottom')" data-i18n-title="btnScrollDown" title="Nach unten">${_SVG.arrowDown}</button></div>
    <div id="reply-bar">
      <div class="reply-bar-content">
        <div id="reply-bar-sender"></div>
        <div id="reply-bar-text"></div>
      </div>
      <button class="icon-btn" onclick="clearReply()" data-i18n-title="btnCancel" title="Abbrechen">${_SVG.x}</button>
    </div>
    <div id="attach-bar">
      <div class="attach-preview">
        <img id="attach-thumb" alt="">
        <span id="attach-icon">${_SVG.doc}</span>
        <div class="attach-info">
          <span id="attach-name"></span>
          <span id="attach-size"></span>
        </div>
      </div>
      <button class="icon-btn" onclick="clearAttach()" data-i18n-title="attachRemove" title="Auswahl entfernen">${_SVG.x}</button>
    </div>
    <div id="send-bar">
      <input type="file" id="file-input" style="display:none;" onchange="onFileSelected(this)">
      <div id="emoji-picker">
        <input id="emoji-search" type="text" data-i18n-pl="emojiSearch" placeholder="Suchen…" oninput="onEmojiSearch(this.value)">
        <div id="emoji-tabs"></div>
        <div class="emoji-grid" id="emoji-grid"></div>
      </div>
      <button id="attach-btn" class="icon-btn" onclick="document.getElementById('file-input').click()" data-i18n-title="btnAttach" title="Datei anhängen">${_SVG.plus}</button>
      <button id="emoji-toggle" class="icon-btn" onclick="toggleEmojiPicker(event)" data-i18n-title="btnEmoji" title="Emoji">${_SVG.smile}</button>
      <textarea id="msg-input" rows="1" data-i18n-pl="msgInput" placeholder="Nachricht…" onkeydown="handleKey(event)" oninput="autoResize(this)"></textarea>
      <button id="send-btn" class="btn primary" onclick="sendMsg()" data-i18n-title="btnSend" title="Senden">${_SVG.send}<span data-i18n="btnSend">Senden</span></button>
    </div>
    <div id="select-bar">
      <span id="select-count" role="status"></span>
      <button class="btn" onclick="exitDeleteMode()" data-i18n="btnCancel">Abbrechen</button>
      <button id="select-delete" class="btn danger" onclick="confirmDeleteSelected()">${_SVG.trash}<span data-i18n="ttDelete">Löschen</span></button>
    </div>
  </div>
</div>

<div id="app-menu" class="menu" popover>
  <button id="theme-btn" onclick="toggleTheme()"></button>
  <button onclick="switchLang()">${_SVG.languages}<span data-i18n="navLang">Sprache</span><span class="menu-value" id="lang-btn">Deutsch</span></button>
  ${DOWNLOAD_MEDIA ? `<button id="photo-toggle" onclick="togglePhotos()"></button>` : ''}
  <hr>
  <div class="menu-note"><span class="status-dot connected"></span><span id="status-text"></span></div>
  <div class="menu-note" id="storage-info"></div>
  <hr>
  ${DOWNLOAD_MEDIA ? `<button class="danger" onclick="cleanupMedia()">${_SVG.eraser}<span data-i18n="btnCleanup">Verwaiste Mediendateien löschen</span></button>` : ''}
  <button class="danger" onclick="confirmLogout()">${_SVG.logout}<span data-i18n="btnLogout">Abmelden</span></button>
</div>

<div id="chat-menu" class="menu" popover>
  <button id="chat-info-btn" onclick="openContactInfo(selectedChatId)"></button>
  ${DOWNLOAD_MEDIA ? `<button id="fetch-media-btn" onclick="fetchMedia()">${_SVG.imageOn}<span data-i18n="actFetchMedia">Fehlende Fotos laden</span></button>` : ''}
  <button id="chat-mute-btn" onclick="toggleChatMute()"></button>
  <button onclick="scrollMsgs('top')">${_SVG.arrowTop}<span data-i18n="btnScrollUp">Nach oben</span></button>
  <button onclick="exportChat()" data-i18n-title="ttExport" title="Chat als HTML exportieren">${_SVG.download}<span data-i18n="actExport">Chat exportieren</span></button>
  <hr>
  <button class="danger" onclick="enterDeleteMode()">${_SVG.listChecks}<span data-i18n="actSelect">Nachrichten zum Löschen auswählen</span></button>
</div>

<dialog id="ask" class="dlg" aria-labelledby="ask-text">
  <form method="dialog" class="dlg-box">
    <div class="dlg-body"><p id="ask-text"></p></div>
    <div class="dlg-foot">
      <button class="btn" id="ask-no" value="" data-i18n="btnCancel">Abbrechen</button>
      <button class="btn primary" id="ask-yes" value="ok"></button>
    </div>
  </form>
</dialog>

<dialog id="contact-modal" class="dlg" aria-labelledby="cm-name" onclick="if(event.target===this)closeDlg('contact-modal')">
  <div class="dlg-box">
    <div class="dlg-head">
      <h2 id="cm-name"></h2>
      <button class="icon-btn" onclick="closeDlg('contact-modal')" data-i18n-title="btnClose" title="Schließen">${_SVG.x}</button>
    </div>
    <div class="dlg-body">
      <div class="contact-top">
        <div class="avatar" id="cm-pic"></div>
        <div>
          <div class="contact-modal-number" id="cm-number"></div>
          <div class="contact-modal-sub" id="cm-username"></div>
          <div class="contact-modal-sub" id="cm-profile"></div>
        </div>
      </div>
      <div id="cm-about"></div>
      <div id="cm-stats"></div>
      <div id="cm-members"></div>
    </div>
  </div>
</dialog>

<dialog id="fwd-modal" class="dlg" aria-labelledby="fwd-title" onclick="if(event.target===this)closeDlg('fwd-modal')">
  <div class="dlg-box">
    <div class="dlg-head">
      <h2 id="fwd-title" data-i18n="fwdTitle">Weiterleiten an</h2>
      <button class="icon-btn" onclick="closeDlg('fwd-modal')" data-i18n-title="btnClose" title="Schließen">${_SVG.x}</button>
    </div>
    <div class="dlg-body">
      <input type="text" id="fwd-search" data-i18n-pl="searchForward" placeholder="Chat suchen" oninput="renderFwdList()">
      <div id="fwd-chat-list" class="scroll-list"></div>
    </div>
  </div>
</dialog>

<dialog id="lightbox" onclick="this.close()"><img alt=""></dialog>
  <div id="sig-console">
    <div id="sig-console-header">
      <span id="sig-console-title">Console · Signal</span>
      <button id="sig-console-close" onclick="sigConsoleToggle()" aria-label="Console schließen">${_SVG.x}</button>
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
<div id="reaction-picker" style="display:none"></div>
<div id="mention-dropdown" style="display:none"></div>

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

// Wörter wie im WhatsApp-Add-on; App-Beschriftungen (qrStep2) aus den Sprachdateien von Signal-Android
const LANG = {
  de: {
    navChats: 'Chats', navStory: 'Story', navMore: 'Mehr', navLang: 'Sprache', langName: 'Deutsch', themeLight: 'Helles Design', themeDark: 'Dunkles Design',
    photosShow: 'Medien überall anzeigen', photosHide: 'Medien überall ausblenden', btnCleanup: 'Verwaiste Mediendateien löschen', btnLogout: 'Abmelden', statusConnected: 'Verbunden',
    actSearch: 'Suchen', actInfo: 'Kontaktinfo', actGroupInfo: 'Gruppeninfo und Mitglieder', actFetchMedia: 'Fehlende Fotos laden', actMute: 'Stummschalten', actUnmute: 'Stummschaltung aufheben',
    actExport: 'Chat exportieren', actSelect: 'Nachrichten zum Löschen auswählen', btnSend: 'Senden', btnOk: 'OK', btnClose: 'Schließen', btnCancel: 'Abbrechen', btnBack: 'Zurück',
    btnScrollUp: 'Nach oben', btnScrollDown: 'Nach unten', btnAttach: 'Datei anhängen', btnEmoji: 'Emoji', attachRemove: 'Auswahl entfernen', attachCaption: 'Bildunterschrift (optional)…',
    ttReact: 'Reagieren', ttForward: 'Weiterleiten', ttReply: 'Antworten', ttDelete: 'Löschen', ttMsgSearch: 'Nachrichten durchsuchen', ttExport: 'Chat als HTML exportieren',
    ttRemoveReaction: 'Klicken zum Entfernen', ttAddReaction: 'Klicken zum Reagieren',
    ttMuteOff: 'Chat stummschalten — rutscht ans Listenende, keine Benachrichtigung, zählt nicht mehr bei neuen Nachrichten', ttMuteOn: 'Chat ist stummgeschaltet — Klick hebt die Stummschaltung auf',
    searchChats: 'Name oder Nummer', searchClear: 'Suche leeren', filterAll: 'Alle', filterPrivate: 'Privat', filterGroups: 'Gruppen', mutedSection: 'Stummgeschaltet',
    loadingChats: 'Lade Chats…', noChats: 'Keine Chats', welcomeMsg: 'Wähle einen Chat aus der Liste', noMessages: 'Noch keine Nachrichten', today: 'Heute', yesterday: 'Gestern', me: 'Ich',
    msgInput: 'Nachricht…', msgPending: 'Wird gesendet', msgDeleted: 'Diese Nachricht wurde gelöscht', msgDeletedNotice: 'Vom Absender gelöscht', edited: 'bearbeitet',
    ackSent: 'Gesendet', ackDelivered: 'Zugestellt', ackRead: 'Gelesen', photo: 'Foto', video: 'Video', voiceMsg: 'Sprachnachricht', mediaGeneric: 'Medien', videoDownload: 'Video herunterladen', loading: 'Lädt…',
    msgSearchPlaceholder: 'Suchen…', msgSearchNoResult: 'Keine Treffer', searchPrev: 'Vorheriger Treffer', searchNext: 'Nächster Treffer',
    me: 'Ich', signalName: 'Signal-Name', membersTitle: 'Mitglieder', admin: 'Admin', statsMsg: 'Nachrichten', statsSince: 'seit',
    statsLine: (s, r, p) => s + ' gesendet, ' + r + ' empfangen' + (p ? ', ' + p + (p === 1 ? ' Foto' : ' Fotos') : ''),
    fwdTitle: 'Weiterleiten an', searchForward: 'Chat suchen',
    selectCount: (n) => n === 0 ? 'Nachrichten antippen' : n === 1 ? '1 Nachricht ausgewählt' : n + ' Nachrichten ausgewählt',
    deleteConfirm: (n) => n + (n === 1 ? ' Nachricht' : ' Nachrichten') + ' wirklich löschen?\\nEigene Nachrichten verschwinden auch beim Empfänger, fremde nur hier.',
    deleteLeft: (n) => n === 1 ? '1 Nachricht wurde nicht gelöscht.' : n + ' Nachrichten wurden nicht gelöscht.', deleteLimit: 'Es gehen höchstens 30 pro Minute. Versuche es gleich noch einmal.',
    fetchMediaDone: 'In diesem Chat fehlen keine Fotos.', fetchMediaCount: (n) => n === 1 ? '1 Foto wird geladen und erscheint gleich im Chat.' : n + ' Fotos werden geladen und erscheinen nach und nach im Chat.',
    cleanupConfirm: 'Verwaiste Mediendateien löschen (nicht mehr referenzierte Fotos)?', cleanupDone: (c, mb) => c + ' Datei(en) gelöscht, ' + mb + ' MB freigegeben.',
    logoutConfirmMsg: 'Wirklich abmelden? Danach musst du den QR-Code neu scannen.',
    sendFailed: (e) => 'Nicht gesendet' + (e ? ': ' + e : '.') + '\\nDein Text steht wieder im Eingabefeld.', msError: (e) => 'Fehler: ' + e,
    spinnerStart: 'Starte Signal…', spinnerConnect: 'Verbinde…', spinnerLogout: 'Abmelden…',
    failTitle: 'Signal antwortet nicht', failHelp: 'Das Add-on versucht es alle paar Sekunden erneut. Bleibt es dabei, starte das Add-on in Home Assistant neu.',
    qrTitle: 'Mit dem Handy verbinden', qrStep1: 'Öffne Signal auf deinem Handy', qrStep2: 'Einstellungen → Gekoppelte Geräte → Neues Gerät koppeln', qrStep3: 'Scanne den QR-Code',
    qrLoading: 'Lade QR-Code…', qrLoadingLong: 'Lade QR-Code… (kann bis zu 60 s dauern)', qrRefreshBtn: 'QR-Code neu laden',
    offlineTitle: 'Verbindung unterbrochen', offlineSub: 'Stelle Verbindung wieder her…', offlineReload: 'Neu laden', consoleHint: 'Doppelklick: Console', consoleFilter: 'Text filtern…',
    emojiSearch:'Suchen…', emojiNone:'Keine Treffer', emojiRecent:'Zuletzt', emojiCatSmileys:'Smileys & Personen', emojiCatAnimals:'Tiere & Natur', emojiCatFood:'Essen & Trinken', emojiCatActivity:'Aktivitäten', emojiCatTravel:'Reisen & Orte', emojiCatObjects:'Objekte', emojiCatSymbols:'Symbole', emojiCatFlags:'Flaggen',
    storageShort: (mb, media, at) => mb + ' MB belegt' + (at ? ', davon Medien ' + media + ' von ' + at + ' MB' : ''),
    storageTitle: (mb, mediaMb, at, pct, to) => 'Gesamt /config: ' + mb + ' MB\\nMedienordner: ' + mediaMb + ' MB von ' + at + ' MB (' + pct + '%)\\nAuto-Delete startet bei ' + at + ' MB, löscht auf ' + to + ' MB',
  },
  en: {
    navChats: 'Chats', navStory: 'Story', navMore: 'More', navLang: 'Language', langName: 'English', themeLight: 'Light theme', themeDark: 'Dark theme',
    photosShow: 'Show media everywhere', photosHide: 'Hide media everywhere', btnCleanup: 'Delete orphaned media files', btnLogout: 'Log out', statusConnected: 'Connected',
    actSearch: 'Search', actInfo: 'Contact info', actGroupInfo: 'Group info and members', actFetchMedia: 'Load missing photos', actMute: 'Mute', actUnmute: 'Unmute',
    actExport: 'Export chat', actSelect: 'Select messages to delete', btnSend: 'Send', btnOk: 'OK', btnClose: 'Close', btnCancel: 'Cancel', btnBack: 'Back',
    btnScrollUp: 'Scroll up', btnScrollDown: 'Scroll down', btnAttach: 'Attach file', btnEmoji: 'Emoji', attachRemove: 'Remove selection', attachCaption: 'Caption (optional)…',
    ttReact: 'React', ttForward: 'Forward', ttReply: 'Reply', ttDelete: 'Delete', ttMsgSearch: 'Search messages', ttExport: 'Export chat as HTML',
    ttRemoveReaction: 'Click to remove', ttAddReaction: 'Click to react',
    ttMuteOff: 'Mute chat — moves to the end of the list, no notifications, no longer counted for new messages', ttMuteOn: 'Chat is muted — click to unmute',
    searchChats: 'Name or number', searchClear: 'Clear search', filterAll: 'All', filterPrivate: 'Private', filterGroups: 'Groups', mutedSection: 'Muted',
    loadingChats: 'Loading chats…', noChats: 'No chats', welcomeMsg: 'Select a chat from the list', noMessages: 'No messages yet', today: 'Today', yesterday: 'Yesterday', me: 'Me',
    msgInput: 'Message…', msgPending: 'Sending', msgDeleted: 'This message was deleted', msgDeletedNotice: 'Deleted by sender', edited: 'edited',
    ackSent: 'Sent', ackDelivered: 'Delivered', ackRead: 'Read', photo: 'Photo', video: 'Video', voiceMsg: 'Voice message', mediaGeneric: 'Media', videoDownload: 'Download video', loading: 'Loading…',
    msgSearchPlaceholder: 'Search…', msgSearchNoResult: 'No results', searchPrev: 'Previous match', searchNext: 'Next match',
    me: 'Me', signalName: 'Signal name', membersTitle: 'Members', admin: 'Admin', statsMsg: 'messages', statsSince: 'since',
    statsLine: (s, r, p) => s + ' sent, ' + r + ' received' + (p ? ', ' + p + (p === 1 ? ' photo' : ' photos') : ''),
    fwdTitle: 'Forward to', searchForward: 'Search chat',
    selectCount: (n) => n === 0 ? 'Tap messages' : n === 1 ? '1 message selected' : n + ' messages selected',
    deleteConfirm: (n) => 'Really delete ' + n + ' message' + (n === 1 ? '' : 's') + '?\\nYour own messages also disappear for the recipient, others only here.',
    deleteLeft: (n) => n === 1 ? '1 message was not deleted.' : n + ' messages were not deleted.', deleteLimit: 'The limit is 30 per minute. Try again shortly.',
    fetchMediaDone: 'No photos are missing in this chat.', fetchMediaCount: (n) => n === 1 ? '1 photo is loading and will appear in the chat shortly.' : n + ' photos are loading and will appear in the chat one by one.',
    cleanupConfirm: 'Delete orphaned media files (photos no longer referenced)?', cleanupDone: (c, mb) => c + ' file(s) deleted, ' + mb + ' MB freed.',
    logoutConfirmMsg: 'Really log out? You will have to scan the QR code again.',
    sendFailed: (e) => 'Not sent' + (e ? ': ' + e : '.') + '\\nYour text is back in the input field.', msError: (e) => 'Error: ' + e,
    spinnerStart: 'Starting Signal…', spinnerConnect: 'Connecting…', spinnerLogout: 'Logging out…',
    failTitle: 'Signal is not responding', failHelp: 'The add-on retries every few seconds. If this keeps up, restart the add-on in Home Assistant.',
    qrTitle: 'Connect your phone', qrStep1: 'Open Signal on your phone', qrStep2: 'Settings → Linked devices → Link a new device', qrStep3: 'Scan the QR code',
    qrLoading: 'Loading QR code…', qrLoadingLong: 'Loading QR code… (may take up to 60 s)', qrRefreshBtn: 'Reload QR code',
    offlineTitle: 'Connection lost', offlineSub: 'Reconnecting…', offlineReload: 'Reload', consoleHint: 'Double-click: console', consoleFilter: 'Filter text…',
    emojiSearch:'Search…', emojiNone:'No results', emojiRecent:'Recent', emojiCatSmileys:'Smileys & People', emojiCatAnimals:'Animals & Nature', emojiCatFood:'Food & Drink', emojiCatActivity:'Activities', emojiCatTravel:'Travel & Places', emojiCatObjects:'Objects', emojiCatSymbols:'Symbols', emojiCatFlags:'Flags',
    storageShort: (mb, media, at) => mb + ' MB used' + (at ? ', media ' + media + ' of ' + at + ' MB' : ''),
    storageTitle: (mb, mediaMb, at, pct, to) => 'Total /config: ' + mb + ' MB\\nMedia folder: ' + mediaMb + ' MB of ' + at + ' MB (' + pct + '%)\\nAuto-delete starts at ' + at + ' MB, cleans to ' + to + ' MB',
  },
  es: {
    navChats: 'Chats', navStory: 'Historia', navMore: 'Más', navLang: 'Idioma', langName: 'Español', themeLight: 'Tema claro', themeDark: 'Tema oscuro',
    photosShow: 'Mostrar multimedia en todas partes', photosHide: 'Ocultar multimedia en todas partes', btnCleanup: 'Eliminar archivos multimedia huérfanos', btnLogout: 'Cerrar sesión', statusConnected: 'Conectado',
    actSearch: 'Buscar', actInfo: 'Info. del contacto', actGroupInfo: 'Info. y miembros del grupo', actFetchMedia: 'Cargar las fotos que faltan', actMute: 'Silenciar', actUnmute: 'Dejar de silenciar',
    actExport: 'Exportar chat', actSelect: 'Seleccionar mensajes para eliminar', btnSend: 'Enviar', btnOk: 'Aceptar', btnClose: 'Cerrar', btnCancel: 'Cancelar', btnBack: 'Atrás',
    btnScrollUp: 'Ir arriba', btnScrollDown: 'Ir abajo', btnAttach: 'Adjuntar archivo', btnEmoji: 'Emoji', attachRemove: 'Quitar selección', attachCaption: 'Pie de foto (opcional)…',
    ttReact: 'Reaccionar', ttForward: 'Reenviar', ttReply: 'Responder', ttDelete: 'Eliminar', ttMsgSearch: 'Buscar en los mensajes', ttExport: 'Exportar chat como HTML',
    ttRemoveReaction: 'Haz clic para quitarla', ttAddReaction: 'Haz clic para reaccionar',
    ttMuteOff: 'Silenciar chat — pasa al final de la lista, sin notificaciones, ya no cuenta para mensajes nuevos', ttMuteOn: 'Chat silenciado — haz clic para quitar el silencio',
    searchChats: 'Nombre o número', searchClear: 'Borrar búsqueda', filterAll: 'Todos', filterPrivate: 'Privados', filterGroups: 'Grupos', mutedSection: 'Silenciados',
    loadingChats: 'Cargando chats…', noChats: 'No hay chats', welcomeMsg: 'Selecciona un chat de la lista', noMessages: 'Aún no hay mensajes', today: 'Hoy', yesterday: 'Ayer', me: 'Yo',
    msgInput: 'Mensaje…', msgPending: 'Enviando', msgDeleted: 'Se eliminó este mensaje', msgDeletedNotice: 'Eliminado por el remitente', edited: 'editado',
    ackSent: 'Enviado', ackDelivered: 'Entregado', ackRead: 'Leído', photo: 'Foto', video: 'Vídeo', voiceMsg: 'Mensaje de voz', mediaGeneric: 'Multimedia', videoDownload: 'Descargar vídeo', loading: 'Cargando…',
    msgSearchPlaceholder: 'Buscar…', msgSearchNoResult: 'Sin resultados', searchPrev: 'Resultado anterior', searchNext: 'Resultado siguiente',
    me: 'Yo', signalName: 'Nombre en Signal', membersTitle: 'Miembros', admin: 'Admin', statsMsg: 'mensajes', statsSince: 'desde',
    statsLine: (s, r, p) => s + ' enviados, ' + r + ' recibidos' + (p ? ', ' + p + (p === 1 ? ' foto' : ' fotos') : ''),
    fwdTitle: 'Reenviar a', searchForward: 'Buscar chat',
    selectCount: (n) => n === 0 ? 'Toca los mensajes' : n === 1 ? '1 mensaje seleccionado' : n + ' mensajes seleccionados',
    deleteConfirm: (n) => '¿Seguro que quieres eliminar ' + n + (n === 1 ? ' mensaje' : ' mensajes') + '?\\nTus mensajes también desaparecen para el destinatario, los ajenos solo aquí.',
    deleteLeft: (n) => n === 1 ? 'No se eliminó 1 mensaje.' : 'No se eliminaron ' + n + ' mensajes.', deleteLimit: 'El límite es de 30 por minuto. Vuelve a intentarlo en un momento.',
    fetchMediaDone: 'En este chat no falta ninguna foto.', fetchMediaCount: (n) => n === 1 ? 'Se está cargando 1 foto; aparecerá en el chat enseguida.' : 'Se están cargando ' + n + ' fotos; irán apareciendo en el chat.',
    cleanupConfirm: '¿Eliminar archivos multimedia huérfanos (fotos que ya no se usan)?', cleanupDone: (c, mb) => c + ' archivo(s) eliminado(s), ' + mb + ' MB liberados.',
    logoutConfirmMsg: '¿Seguro que quieres cerrar sesión? Después tendrás que volver a escanear el código QR.',
    sendFailed: (e) => 'No enviado' + (e ? ': ' + e : '.') + '\\nTu texto vuelve a estar en el campo de mensaje.', msError: (e) => 'Error: ' + e,
    spinnerStart: 'Iniciando Signal…', spinnerConnect: 'Conectando…', spinnerLogout: 'Cerrando sesión…',
    failTitle: 'Signal no responde', failHelp: 'El complemento lo vuelve a intentar cada pocos segundos. Si sigue así, reinicia el complemento en Home Assistant.',
    qrTitle: 'Conecta tu móvil', qrStep1: 'Abre Signal en tu móvil', qrStep2: 'Ajustes → Dispositivos vinculados → Vincular un nuevo dispositivo', qrStep3: 'Escanea el código QR',
    qrLoading: 'Cargando código QR…', qrLoadingLong: 'Cargando código QR… (puede tardar hasta 60 s)', qrRefreshBtn: 'Recargar código QR',
    offlineTitle: 'Conexión perdida', offlineSub: 'Reconectando…', offlineReload: 'Recargar', consoleHint: 'Doble clic: consola', consoleFilter: 'Filtrar texto…',
    emojiSearch:'Buscar…', emojiNone:'Sin resultados', emojiRecent:'Recientes', emojiCatSmileys:'Emoticonos y personas', emojiCatAnimals:'Animales y naturaleza', emojiCatFood:'Comida y bebida', emojiCatActivity:'Actividades', emojiCatTravel:'Viajes y lugares', emojiCatObjects:'Objetos', emojiCatSymbols:'Símbolos', emojiCatFlags:'Banderas',
    storageShort: (mb, media, at) => mb + ' MB ocupados' + (at ? ', multimedia ' + media + ' de ' + at + ' MB' : ''),
    storageTitle: (mb, mediaMb, at, pct, to) => 'Total /config: ' + mb + ' MB\\nCarpeta multimedia: ' + mediaMb + ' MB de ' + at + ' MB (' + pct + '%)\\nEl borrado automático empieza en ' + at + ' MB y reduce a ' + to + ' MB',
  },
};
const _browserLang = (() => { const l = (navigator.language || '').toLowerCase(); return l.startsWith('de') ? 'de' : l.startsWith('es') ? 'es' : 'en'; })();
let lang = localStorage.getItem('signal_lang') || _browserLang;
if (!LANG[lang]) lang = 'en';

const BASE = location.pathname.replace(/\\/$/, '');
function api(path) { return BASE + path; }
const msgList = document.getElementById('messages');
let currentStatus = '';
let selectedChatId = null;
let allChats = [];
let currentFilter = 'all';
let MY_NUMBER = '';
let _lastMsgFingerprint = {};
// Aktuell geladene Nachrichten je Chat; ältere werden beim Hochscrollen nachgeladen.
// _historyMode pausiert den Live-Poll beim Treffer-Sprung.
const _view = {}, _noMoreOlder = {}, _historyMode = {};
let _loadingOlder = false;

function t(key) { const v = LANG[lang][key]; return (typeof v === 'function' || v === undefined) ? (LANG.de[key] || key) : v; }
function tf(key, ...args) { const v = LANG[lang][key]; return typeof v === 'function' ? v(...args) : (LANG.de[key] ? LANG.de[key](...args) : key); }
function locale() { return lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB'; }
function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-pl]').forEach(el => { el.placeholder = t(el.dataset.i18nPl); el.setAttribute('aria-label', el.placeholder); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.dataset.i18nTitle);
    if (!el.textContent.trim()) el.setAttribute('aria-label', el.title);
  });
  document.getElementById('lang-btn').textContent = t('langName');
  document.documentElement.lang = lang;
  applyTheme();
  applyPhotoState();
  applyChatMenu();
  applyAccount();
  loadStorage();
  if (allChats.length) renderChats(allChats);
  if (selectedChatId) renderMessages(_view[selectedChatId]);
}
function switchLang() {
  lang = lang === 'de' ? 'en' : lang === 'en' ? 'es' : 'de';
  localStorage.setItem('signal_lang', lang);
  applyLang();
}
// Menüpunkt mit wechselndem Zustand; der lange Hinweis bleibt als Tooltip
function menuItem(id, icon, label, title) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.innerHTML = icon + '<span>' + escHtml(label) + '</span>';
  btn.title = title || '';
}
function applyTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  menuItem('theme-btn', isDark ? '${_SVG.sun}' : '${_SVG.moon}', t(isDark ? 'themeLight' : 'themeDark'));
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
})();

// ── Dialoge ── showModal() übernimmt Fokus, Escape und Hintergrund
function openDlg(id) { const d = document.getElementById(id); if (!d.open) d.showModal(); }
function closeDlg(id) { document.getElementById(id).close(); }

// Rückfrage (Promise<boolean>); ohne yesLabel eine reine Meldung mit OK
let _askDone = null;
function ask(text, yesLabel, danger) {
  const d = document.getElementById('ask'), yes = document.getElementById('ask-yes');
  if (_askDone) _askDone(false); // eine ältere, offene Frage gilt als abgelehnt
  document.getElementById('ask-text').textContent = text;
  document.getElementById('ask-no').style.display = yesLabel ? '' : 'none';
  yes.textContent = yesLabel || t('btnOk');
  yes.className = 'btn ' + (danger ? 'danger' : 'primary');
  d.returnValue = '';
  openDlg('ask');
  return new Promise(resolve => { _askDone = resolve; });
}
function say(text) { return ask(text); }
document.getElementById('ask').addEventListener('close', function() {
  if (_askDone) _askDone(this.returnValue === 'ok');
  _askDone = null;
});

// ── Menüs ── öffnen am auslösenden Knopf, zur Bildschirmmitte hin
document.querySelectorAll('.menu').forEach(menu => {
  const btn = document.querySelector('[popovertarget="' + menu.id + '"]');
  menu.addEventListener('beforetoggle', e => {
    if (e.newState !== 'open') return;
    const r = btn.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    const left = r.left < W / 2, below = r.top < H / 2;
    menu.style.left = left ? r.left + 'px' : 'auto';
    menu.style.right = left ? 'auto' : W - r.right + 'px';
    menu.style.top = below ? r.bottom + 8 + 'px' : 'auto';
    menu.style.bottom = below ? 'auto' : H - r.top + 8 + 'px';
    menu.style.maxHeight = (below ? H - r.bottom : r.top) - 16 + 'px';
  });
  // composedPath: der Knopf kann seine Beschriftung beim Klick schon ausgetauscht haben (menuItem)
  menu.addEventListener('click', e => { if (e.composedPath().some(n => n.tagName === 'BUTTON') && menu.matches(':popover-open')) menu.hidePopover(); });
});

// Klickbare Zeilen sind auch mit der Tastatur bedienbar
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute('role') === 'button') { e.preventDefault(); e.target.click(); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  document.getElementById('emoji-picker').classList.remove('open');
  closeReactionPicker();
  if (isDeleteMode) exitDeleteMode();
});

// ── Nachrichtensuche ── Treffer kommen vom Server [{id, timestamp}], neueste zuerst
let _msgSearchMatches = [], _msgSearchIdx = -1, _msgSearchQuery = '', _searchTimer = null;
function toggleMsgSearch() {
  const bar = document.getElementById('msg-search-bar');
  if (bar.classList.contains('open')) { closeMsgSearch(); return; }
  bar.classList.add('open');
  document.getElementById('msg-search-btn').classList.add('active');
  document.getElementById('msg-search-input').focus();
}
function closeMsgSearch() {
  document.getElementById('msg-search-bar').classList.remove('open');
  document.getElementById('msg-search-btn').classList.remove('active');
  document.getElementById('msg-search-input').value = '';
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
    _view[cid] = null; _noMoreOlder[cid] = false;
    _lastMsgFingerprint[cid] = '';
    atBottom = true;
    loadMessages(cid, true);
  }
}
function clearMsgHighlights() {
  msgList.querySelectorAll('.msg-highlight, .msg-highlight-active').forEach(function(el) {
    const parent = el.parentNode;
    if (parent) { parent.replaceChild(document.createTextNode(el.textContent), el); parent.normalize(); }
  });
}
function updateMsgSearchCount() {
  const n = _msgSearchMatches.length;
  document.getElementById('msg-search-count').textContent = n ? (_msgSearchIdx + 1) + ' / ' + n : _msgSearchQuery ? t('msgSearchNoResult') : '';
  document.querySelectorAll('#msg-search-nav button').forEach(b => { b.disabled = !n; });
}
// Serverseitige Suche über den gesamten Verlauf (debounced)
function onMsgSearchInput() {
  const q = document.getElementById('msg-search-input').value.trim();
  _msgSearchQuery = q;
  clearTimeout(_searchTimer);
  clearMsgHighlights();
  if (!q) { _msgSearchMatches = []; _msgSearchIdx = -1; updateMsgSearchCount(); return; }
  _searchTimer = setTimeout(async function() {
    const chatId = selectedChatId;
    if (!chatId) return;
    try {
      const results = await fetch(api('/api/search/' + encodeURIComponent(chatId) + '?q=' + encodeURIComponent(q))).then(r => r.json());
      if (chatId !== selectedChatId || q !== _msgSearchQuery) return; // überholt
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
    if (node.classList && (node.classList.contains('time') || node.classList.contains('quoted-block'))) return;
    Array.from(node.childNodes).forEach(function(child) { highlightInNode(child, qLow, q); });
  }
}
function msgRow(id) { return [...msgList.querySelectorAll('.bubble-wrap')].find(w => w.dataset.msgid === id); }
// Zu einem Treffer springen: geladen → markieren+scrollen, sonst Verlauf-Fenster laden
async function jumpToResult(idx) {
  const hit = _msgSearchMatches[idx], chatId = selectedChatId;
  if (!hit || !chatId) return;
  clearMsgHighlights();
  atBottom = false;
  let row = msgRow(hit.id);
  if (!row) {
    try {
      const win = await fetch(api('/api/messages/' + encodeURIComponent(chatId) + '?around=' + hit.timestamp + '&limit=60')).then(r => r.json());
      if (chatId !== selectedChatId) return;
      if (Array.isArray(win) && win.length) {
        _view[chatId] = win;
        _noMoreOlder[chatId] = false;
        _historyMode[chatId] = true;
        renderMessages(win);
        row = msgRow(hit.id);
      }
    } catch(e) {}
  }
  if (row) {
    const bubble = row.querySelector('.bubble');
    if (bubble && _msgSearchQuery) highlightInNode(bubble, _msgSearchQuery.toLowerCase(), _msgSearchQuery);
    const mark = row.querySelector('.msg-highlight');
    if (mark) mark.className = 'msg-highlight-active';
    row.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  }
}
function stepMsgSearch(dir) {
  if (_msgSearchMatches.length === 0) return;
  _msgSearchIdx = (_msgSearchIdx + dir + _msgSearchMatches.length) % _msgSearchMatches.length;
  updateMsgSearchCount();
  jumpToResult(_msgSearchIdx);
}

// ── Start, QR-Code, Verbindung ──
function showSpinner(msg, failed) {
  const ov = document.getElementById('spinner-overlay');
  ov.style.display = 'flex';
  ov.classList.toggle('failed', !!failed);
  const el = document.getElementById(failed ? 'fail-cause' : 'spinner-text'), text = msg || t('spinnerConnect');
  if (el.textContent !== text) el.textContent = text;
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
  if (phone) MY_NUMBER = phone;
  applyAccount();
}
function applyAccount() { document.getElementById('status-text').textContent = t('statusConnected') + (MY_NUMBER ? ' · ' + MY_NUMBER : ''); }

let qrInterval = null;

function loadQR() {
  fetch(api('/api/qr'))
    .then(r => r.json())
    .then(d => {
      if (d.status === 'linked') { refresh(); return; }
      const el = document.getElementById('qr-img');
      if (d.dataUrl) el.innerHTML = '<img src="' + escHtml(d.dataUrl) + '" alt="QR-Code">';
      else if (d.svg) el.innerHTML = d.svg; // vom eigenen Server erzeugt
      else el.textContent = d.error ? tf('msError', d.error) : t('qrLoadingLong');
    }).catch(() => {});
  if (!qrInterval) qrInterval = setInterval(loadQR, 5000);
}

function refreshQR() {
  document.getElementById('qr-img').textContent = t('qrLoading');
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
    if (qrInterval && d.status !== 'starting') { clearInterval(qrInterval); qrInterval = null; }

    if (d.status === 'starting') showSpinner(t('spinnerStart'));
    else if (d.status === 'not-linked') showQR();
    else if (d.status === 'linked') { showMain(d.phone); loadChats(); }
    else if (d.status === 'error') showSpinner(tf('msError', d.error), true);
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

// ── Scrollen ──
let atBottom = true, _lastTop = 0;
msgList.addEventListener('scroll', () => {
  // Wächst der Inhalt, feuert das Ereignis auch; nur echtes Hochscrollen verlässt das Ende
  if (msgList.scrollTop + msgList.clientHeight >= msgList.scrollHeight - 30) atBottom = true;
  else if (msgList.scrollTop < _lastTop) atBottom = false;
  _lastTop = msgList.scrollTop;
  if (msgList.scrollTop < 80) loadOlder();
  document.getElementById('scroll-down').classList.toggle('show', !atBottom);
}, { passive: true });
// Nachgeladene Bilder oder die Bildschirmtastatur ändern die Höhe; wer am Ende steht, bleibt am Ende
function stickToBottom() { if (atBottom) msgList.scrollTop = msgList.scrollHeight; }
msgList.addEventListener('load', stickToBottom, true);
msgList.addEventListener('loadedmetadata', stickToBottom, true);
new ResizeObserver(stickToBottom).observe(msgList);
function scrollMsgs(dir) { msgList.scrollTop = dir === 'top' ? 0 : msgList.scrollHeight; }

// ── Texte und Farben ──
// Jeder Name bekommt fest eine der acht Chatfarben (CSS: [data-c])
function avatarColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return 1 + Math.abs(h) % 8;
}
function avatarInitials(name) {
  const p = name.trim().split(/\\s+/);
  return (p.length >= 2 ? [...p[0]][0] + [...p[1]][0] : [...p[0]].slice(0, 2).join('')).toUpperCase();
}
function fmtNum(n) { return Number(n).toLocaleString(locale(), { maximumFractionDigits: 1 }); }
function isSameDay(a, b) { return a.toDateString() === b.toDateString(); }
function fmtDay(ts, opts) {
  const d = new Date(ts), now = new Date(), y = new Date();
  y.setDate(now.getDate() - 1);
  return isSameDay(d, now) ? t('today') : isSameDay(d, y) ? t('yesterday') : d.toLocaleDateString(locale(), opts);
}
function fmtTime(ts) { return new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }); }
function formatTime(ts) {
  const ms = toMs(ts);
  if (!ms) return '';
  return isSameDay(new Date(ms), new Date()) ? fmtTime(ms) : fmtDay(ms, { day: '2-digit', month: '2-digit' });
}
function toMs(ts) { const n = Number(ts); return n > 1e12 ? n : n * 1000 || 0; }

// Auch für Attribute sicher: ohne die Anführungszeichen könnte eine Nachricht aus data-… ausbrechen
function escHtml(s) {
  return String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
}
function formatText(s) {
  let html = String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\\n/g,'<br>');
  html = html.replace(/((https?:\\/\\/|www\\.)[^\\s<>"&]+)/gi, function(m) {
    let url = m.replace(/[.,!?;:)]+$/, '');
    const trail = m.slice(url.length);
    const href = url.startsWith('www.') ? 'https://' + url : url;
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + url + '</a>' + trail;
  });
  return html;
}

// Signal: 0 = gesendet, 1 = zugestellt, ab 2 = gelesen
function ackMark(ack) {
  if (!(ack >= 0)) return '';
  const label = escHtml(t(ack >= 2 ? 'ackRead' : ack === 1 ? 'ackDelivered' : 'ackSent'));
  return '<span class="msg-ack ack-' + Math.min(ack, 2) + '" role="img" aria-label="' + label + '" title="' + label + '">'
    + (ack >= 1 ? '${_SVG.checks}' : '${_SVG.check}') + '</span>';
}

// ── Chatliste ──
async function loadChats() {
  try {
    allChats = await fetch(api('/api/chats')).then(r => r.json());
    applyChatMenu();
    renderChats(allChats);
    if (selectedChatId) loadMessages(selectedChatId);
  } catch (e) {}
}
// Im Hintergrund pausieren — treibt Liste + offenen Chat
setInterval(() => { if (!document.hidden) loadChats(); }, 5000);

function setFilter(f) {
  currentFilter = f;
  document.querySelectorAll('.filter-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === f);
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === f));
  });
  renderChats(allChats);
}

// Profilbild über den Initialen; fehlt es (404), entfernt onerror das <img>
function avatarImg(id) {
  return '<img loading="lazy" alt="" src="' + api('/api/avatar/' + encodeURIComponent(id)) + '" onerror="this.remove()">';
}
const initialsHtml = name => /^\\+?\\d+$/.test(name) ? '${_SVG.user}' : escHtml(avatarInitials(name));
function avatarInner(c) { return (c.isGroup ? '${_SVG.users}' : initialsHtml(c.name || c.id)) + avatarImg(c.id); }

let _chatListHtml = '';
function renderChats(chats) {
  const q = document.getElementById('search').value.toLowerCase();
  const filtered = chats.filter(c => (!q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q))
    && (currentFilter === 'all' || (currentFilter === 'group') === !!c.isGroup));
  // Trenner vor den stummgeschalteten Chats, sobald es auch laute gibt
  const sepIdx = filtered.some(c => !c.muted) ? filtered.findIndex(c => c.muted) : -1;
  const html = filtered.map((c, i) => {
    const unread = c.id !== selectedChatId && c.unread > 0 ? (c.unread > 99 ? '99+' : String(c.unread)) : '';
    return (i === sepIdx ? '<div class="chat-list-muted-sep">${_SVG.volumeOff}<span>' + escHtml(t('mutedSection')) + '</span></div>' : '') + \`
    <div class="chat-item\${c.id === selectedChatId ? ' active' : ''}\${c.muted ? ' muted' : ''}\${unread ? ' unread' : ''}" role="button" tabindex="0" data-c="\${avatarColor(c.name || c.id)}" data-chatid="\${escHtml(c.id)}" onclick="openChatById(this.dataset.chatid)">
      <div class="avatar">\${avatarInner(c)}</div>
      <div class="chat-info">
        <div class="chat-name">\${escHtml(c.name || c.id)}</div>
        <div class="chat-preview">\${escHtml(c.lastMsg || '')}</div>
      </div>
      <div class="chat-meta">
        <div class="chat-time">\${formatTime(c.lastTime)}</div>
        <div class="chat-badges">\${c.muted ? '<span class="chat-muted-icon">${_SVG.volumeOff}</span>' : ''}\${unread ? '<div class="unread-badge' + (c.muted ? ' muted' : '') + '">' + unread + '</div>' : ''}</div>
      </div>
    </div>\`;
  }).join('') || '<div class="no-chats">' + escHtml(t('noChats')) + '</div>';
  if (html === _chatListHtml) return; // nichts Neues: Bilder, Zeiger und Fokus bleiben, wie sie sind
  _chatListHtml = html;
  const list = document.getElementById('chat-list');
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.chatid : null;
  list.innerHTML = html;
  if (focused) [...list.children].find(x => x.dataset.chatid === focused)?.focus({ preventScroll: true });
}
function filterChats() {
  document.getElementById('search-clear').classList.toggle('show', !!document.getElementById('search').value);
  renderChats(allChats);
}
function clearChatSearch() {
  const inp = document.getElementById('search');
  inp.value = '';
  inp.focus();
  filterChats();
}
// Profilbild in der Chatliste: Kontaktinfo statt Chat öffnen
document.addEventListener('click', ev => {
  const av = ev.target.closest('.chat-item .avatar');
  if (!av) return;
  ev.stopPropagation();
  ev.preventDefault();
  openContactInfo(av.closest('.chat-item').dataset.chatid);
}, true);

function exportChat() {
  if (!selectedChatId) return;
  window.location.href = api('/api/export/' + encodeURIComponent(selectedChatId) + '?lang=' + lang);
}

// ── Stummschalten ──
// Der Server liefert muted an jedem Chat und sortiert die Stummen ans Ende;
// hier wird nur sofort lokal nachgezogen, damit der Klick ohne Poll wirkt.
function sortChatsMuted(chats) {
  return chats.sort((a, b) => (!!a.muted - !!b.muted) || ((b.lastTime || 0) - (a.lastTime || 0)));
}
function applyChatMenu() {
  const chat = allChats.find(c => c.id === selectedChatId);
  const on = !!(chat && chat.muted), info = t(chat && chat.isGroup ? 'actGroupInfo' : 'actInfo');
  menuItem('chat-info-btn', '${_SVG.info}', info);
  menuItem('chat-mute-btn', on ? '${_SVG.volume}' : '${_SVG.volumeOff}', t(on ? 'actUnmute' : 'actMute'), t(on ? 'ttMuteOn' : 'ttMuteOff'));
  const av = document.getElementById('ch-avatar');
  av.title = info;
  av.setAttribute('aria-label', info);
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
    applyChatMenu();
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
    setLocal(!muted); // Server hat es nicht angenommen
    say(tf('msError', e.message || String(e)));
  }
}

// ── Chat öffnen und schließen ──
function openChatById(chatId) {
  const chat = allChats.find(c => c.id === chatId);
  if (chat) openChat(chat);
}

function openChat(chat) {
  exitDeleteMode();
  clearReply();
  clearAttach();
  closeMsgSearch();
  selectedChatId = chat.id;
  chat.unread = 0;
  markChatRead(chat.id);
  document.body.classList.add('chat-open');
  const name = chat.name || chat.id, ph = chat.phone || '';
  document.getElementById('chat-panel').dataset.c = avatarColor(name);
  // Streifen bei jedem Chatwechsel neu einlaufen lassen
  const stripes = document.getElementById('ch-stripes');
  stripes.replaceWith(stripes.cloneNode(true));
  document.getElementById('ch-name').textContent = name;
  document.getElementById('ch-phone').textContent = ph !== name && /^\\+?\\d{7,15}$/.test(ph) ? ph : '';
  document.getElementById('ch-avatar').innerHTML = avatarInner(chat);
  document.getElementById('scroll-down').classList.remove('show');
  msgList.classList.toggle('group', !!chat.isGroup);
  msgList.innerHTML = '';
  atBottom = true;
  _mentionTracked = [];
  hideMentions();
  renderChats(allChats);
  applyChatMenu();
  _lastMsgFingerprint[chat.id] = '';
  _view[chat.id] = null; _noMoreOlder[chat.id] = false; _historyMode[chat.id] = false; // Pagination/Verlauf zurücksetzen
  loadMessages(chat.id, true);
}

function closeChat() {
  exitDeleteMode();
  clearReply();
  clearAttach();
  closeMsgSearch();
  document.body.classList.remove('chat-open');
  delete document.getElementById('chat-panel').dataset.c;
  selectedChatId = null;
  renderChats(allChats);
}

// Lesebestaetigungen: nur wenn der Chat wirklich sichtbar offen ist
function markChatRead(chatId) {
  if (!chatId || document.hidden || chatId !== selectedChatId) return;
  fetch(api('/api/read/' + encodeURIComponent(chatId)), { method: 'POST' }).catch(() => {});
}

// ── Kontaktinfo ── über das Profilbild (Liste und Chat-Kopf) und das Menü
const _participants = {};
async function getParticipants(chatId) {
  if (_participants[chatId]) return _participants[chatId];
  try {
    const list = await fetch(api('/api/participants/' + encodeURIComponent(chatId))).then(r => r.json());
    _participants[chatId] = Array.isArray(list) ? list : [];
  } catch (e) { _participants[chatId] = []; }
  return _participants[chatId];
}
async function openContactInfo(chatId) {
  const chat = allChats.find(c => c.id === chatId);
  if (!chat) return;
  const dlg = document.getElementById('contact-modal');
  const set = (id, text) => { document.getElementById(id).textContent = text || ''; };
  dlg.dataset.c = avatarColor(chat.name || chat.id);
  dlg.dataset.chatid = chatId; // Antworten zu einem anderen Kontakt verwerfen
  ['cm-number', 'cm-username', 'cm-profile', 'cm-about', 'cm-stats', 'cm-members'].forEach(id => set(id));
  set('cm-name', chat.name || chat.id);
  const pic = document.getElementById('cm-pic');
  pic.innerHTML = avatarInner(chat);
  const img = pic.querySelector('img');
  img.alt = chat.name || chat.id;
  img.tabIndex = 0;
  img.setAttribute('role', 'button');
  img.onclick = () => openLightbox(img.src);
  openDlg('contact-modal');

  const get = (path) => fetch(api(path)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const [d, s] = await Promise.all([get('/api/contact/' + encodeURIComponent(chatId)), get('/api/stats?chat=' + encodeURIComponent(chatId))]);
  if (dlg.dataset.chatid !== chatId) return;
  if (d.name) set('cm-name', d.name);
  // Signal-Profilname nur zeigen, wenn er vom gespeicherten Namen abweicht
  if (d.profileName && d.profileName !== d.name) set('cm-profile', t('signalName') + ': ' + d.profileName);
  if (d.number !== d.name) set('cm-number', d.number);
  if (d.username) set('cm-username', '@' + d.username);
  set('cm-about', d.isGroup ? d.description : d.about);
  if (s.total) document.getElementById('cm-stats').innerHTML = '<b>' + s.total + ' ' + escHtml(t('statsMsg')) + '</b>'
    + (s.first ? ' ' + escHtml(t('statsSince')) + ' ' + escHtml(fmtDay(toMs(s.first)).toLowerCase()) : '')
    + '<br>' + escHtml(tf('statsLine', s.sent, s.received, s.photos));
  if (!chat.isGroup) return;
  const list = await getParticipants(chatId);
  if (!list.length || dlg.dataset.chatid !== chatId) return;
  document.getElementById('cm-members').innerHTML = '<h3>' + escHtml(t('membersTitle')) + ' (' + list.length + ')</h3>'
    + list.map(p => '<div class="member-item" data-c="' + avatarColor(p.name) + '"><div class="avatar">' + initialsHtml(p.name) + (p.number ? avatarImg(p.number) : '') + '</div>'
      + '<div>' + escHtml(p.number === MY_NUMBER ? t('me') : p.name) + (p.number && p.number !== p.name ? '<div class="member-num">' + escHtml(p.number) + '</div>' : '') + '</div>'
      + (p.admin ? '<span class="member-admin">' + escHtml(t('admin')) + '</span>' : '') + '</div>').join('');
}
function openLightbox(src) {
  document.querySelector('#lightbox img').src = src;
  openDlg('lightbox');
}

// ── Erwähnungen ── @-Vorschläge im Eingabefeld (nur Gruppen). Ausgewählte Namen
// werden gemerkt und beim Senden zu mentions [{start, length, author}].
let _mentionTracked = [], _mentionHits = [], _mentionAt = -1, _mentionSel = 0;
function hideMentions() {
  document.getElementById('mention-dropdown').style.display = 'none';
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
  const list = (await getParticipants(chat.id)).filter(p => p.number !== MY_NUMBER);
  if (chat.id !== selectedChatId || el.selectionStart !== pos) return; // inzwischen weitergetippt
  _mentionHits = list.filter(p => p.name.toLowerCase().includes(q) || (p.number || '').includes(q)).slice(0, 8);
  if (!_mentionHits.length) return hideMentions();
  _mentionAt = at; _mentionSel = 0;
  const d = document.getElementById('mention-dropdown');
  d.innerHTML = _mentionHits.map((p, i) => '<div class="mention-item' + (i === _mentionSel ? ' active' : '') + '" data-i="' + i + '" data-c="' + avatarColor(p.name) + '">'
    + '<span class="avatar">' + initialsHtml(p.name) + '</span><span class="mention-name">' + escHtml(p.name)
    + (p.number && p.number !== p.name ? ' <span class="member-num">' + escHtml(p.number) + '</span>' : '') + '</span></div>').join('');
  const r = el.getBoundingClientRect();
  d.style.display = 'block';
  d.style.left = r.left + 'px';
  d.style.width = Math.min(360, r.width) + 'px';
  d.style.bottom = (window.innerHeight - r.top + 8) + 'px';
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
  autoResize(el);
  el.focus();
}
function mentionKey(e) {
  if (!_mentionHits.length) return false;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    _mentionSel = (_mentionSel + (e.key === 'ArrowDown' ? 1 : _mentionHits.length - 1)) % _mentionHits.length;
    document.querySelectorAll('.mention-item').forEach((n, i) => n.classList.toggle('active', i === _mentionSel));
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
document.getElementById('mention-dropdown').addEventListener('mousedown', ev => {
  const it = ev.target.closest('.mention-item');
  if (it) { ev.preventDefault(); pickMention(Number(it.dataset.i)); }
});
document.getElementById('msg-input').addEventListener('input', e => onMentionInput(e.target));
document.getElementById('msg-input').addEventListener('blur', () => setTimeout(hideMentions, 150));

// ── Nachrichten laden ──
// Alles außer den Häkchen; readSent ist reine Buchführung des Servers
function msgFingerprint(msgs) {
  return JSON.stringify(msgs.map(({ ack, readSent, ...m }) => m)) + ':' + msgs.reduce((s, m) => s + (m.ack || 0), 0);
}
function timeHtml(m) {
  return '<span class="time">' + (m.edited ? escHtml(t('edited')) + ' ' : '') + fmtTime(toMs(m.timestamp) || Date.now()) + (m.fromMe ? ackMark(m.ack ?? -1) : '') + '</span>';
}
function updateAckMarksInPlace(msgs) {
  msgs.filter(m => m.fromMe).forEach(m => {
    const timeEl = msgRow(m.id)?.querySelector('.time');
    if (timeEl) timeEl.outerHTML = timeHtml(m);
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
    const acksOnly = !forceRender && prev && fp.slice(0, fp.lastIndexOf(':')) === prev.slice(0, prev.lastIndexOf(':'));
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
    if (acksOnly) updateAckMarksInPlace(recent);
    else renderMessages(view);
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
    const older = await fetch(api('/api/messages/' + encodeURIComponent(chatId) + '?before=' + view[0].timestamp + '&limit=60')).then(r => r.json());
    if (!Array.isArray(older) || !older.length) { _noMoreOlder[chatId] = true; return; }
    if (chatId !== selectedChatId) return;
    const have = new Set(_view[chatId].map(m => m.id));
    const add = older.filter(m => !have.has(m.id));
    if (!add.length) { _noMoreOlder[chatId] = true; return; }
    _view[chatId] = add.concat(_view[chatId]);
    if (older.length < 60) _noMoreOlder[chatId] = true;
    renderMessages(_view[chatId], { preserveScroll: true });
  } catch(e) {} finally { _loadingOlder = false; }
}

// ── Nachrichten anzeigen ──
function previewText(m) { return m.body || (m.type === 'voice' ? t('voiceMsg') : m.type === 'video' ? t('video') : m.type === 'photo' ? t('photo') : m.filename || ''); }
function quotedHtml(contact, body) {
  return '<div class="quoted-block"><div class="quoted-sender">' + escHtml(contact === 'Ich' ? t('me') : contact || '') + '</div><div class="quoted-text">' + escHtml(body || t('mediaGeneric')) + '</div></div>';
}
function contentHtml(m) {
  const src = m.mediaFile ? api('/api/media/' + encodeURIComponent(m.mediaFile)) : '';
  const text = m.body ? '<div class="caption">' + formatText(m.body) + '</div>' : '';
  if (m.deleted && !m.body && !m.mediaFile) return '<span class="bubble-deleted">${_SVG.ban}' + escHtml(t('msgDeleted')) + '</span>';
  if (m.type === 'voice') return src ? '<audio controls src="' + src + '"></audio>' + text : escHtml(t('voiceMsg'));
  if (m.type === 'video') {
    const mb = m.videoSize ? ' · ' + fmtNum(m.videoSize / 1048576) + ' MB' : '';
    return (src ? '<span class="photo-placeholder">' + escHtml(t('video')) + '</span><video controls src="' + src + '"></video>'
      : '<button class="bubble-text-btn" onclick="fetchVideo(this)">' + escHtml(t('videoDownload')) + mb + '</button>') + text;
  }
  if (src) return '<span class="photo-placeholder">' + escHtml(t('photo')) + '</span><img class="msg-img" src="' + src + '" alt="' + escHtml(t('photo')) + '" role="button" tabindex="0" onclick="openLightbox(this.src)">' + text;
  if (m.type === 'photo' && (m.attIds && m.attIds.length > 0)) return escHtml(t('photo')) + text;
  if (m.type === 'document' && m.filename) return '<div class="bubble-document">${_SVG.doc}<div class="doc-info"><span class="doc-name">' + escHtml(m.filename) + '</span></div></div>' + text;
  return formatText(previewText(m));
}
function reactionsBar(m) {
  if (!m.reactions) return '';
  const counts = {};
  Object.values(m.reactions).forEach(e => { counts[e] = (counts[e] || 0) + 1; });
  const own = m.reactions[MY_NUMBER];
  return '<div class="reactions-bar">' + Object.entries(counts).map(([e, n]) =>
    '<button class="reaction-badge' + (own === e ? ' own' : '') + '" data-emoji="' + escHtml(e) + '" title="' + escHtml(t(own === e ? 'ttRemoveReaction' : 'ttAddReaction')) + '">' + escHtml(e) + (n > 1 ? ' ' + n : '') + '</button>').join('') + '</div>';
}
// Aktionen neben einer Nachricht: reagieren, weiterleiten, antworten
function msgActs(m) {
  return '<div class="msg-acts' + (m.deleted ? ' off' : '') + '">' + [['react-btn', 'ttReact', '${_SVG.smile}'], ['fwd-btn', 'ttForward', '${_SVG.forward}'], ['reply-btn', 'ttReply', '${_SVG.reply}']].map(([cls, key, icon]) =>
    '<button class="icon-btn ' + cls + '" title="' + escHtml(t(key)) + '" aria-label="' + escHtml(t(key)) + '">' + icon + '</button>').join('') + '</div>';
}
function messageHtml(m) {
  const photo = m.mediaFile && !['voice', 'video', 'document'].includes(m.type);
  return '<div class="bubble-wrap ' + (m.fromMe ? 'out' : 'in') + '" data-msgid="' + escHtml(m.id) + '">'
    // Gruppen: Absender über der Bubble, sonst weiß man nicht, wer schreibt
    + (!m.fromMe && m.author ? '<div class="contact-name">' + escHtml(m.author) + '</div>' : '')
    + '<div class="bubble-row-inner"><div class="bubble' + (photo ? ' bubble-photo' : '') + '">'
    + (m.quotedMsg ? quotedHtml(m.quotedMsg.contact, m.quotedMsg.body) : '') + contentHtml(m)
    // Vom Absender gelöscht (mit keep_deleted bleibt der Inhalt, dazu eine Markierung)
    + (m.deleted && (m.body || m.mediaFile) ? '<span class="deleted-notice">' + escHtml(t('msgDeletedNotice')) + '</span>' : '')
    + timeHtml(m) + '</div>' + msgActs(m) + '</div>' + reactionsBar(m) + '</div>';
}

// Optimistisches Senden: eigene, noch nicht vom Server bestätigte Nachrichten
// je Chat. Werden ausgegraut ans Ende gehängt und nach der Server-Antwort
// entfernt (dann kommt die echte Nachricht aus dem Poll).
const _pendingSend = {};
let _pendingSeq = 0;
function dropPending(chatId, tmpId) {
  _pendingSend[chatId] = (_pendingSend[chatId] || []).filter(p => p.tmpId !== tmpId);
}
function pendingHtml(p) {
  return '<div class="bubble-wrap out pending"><div class="bubble-row-inner"><div class="bubble">' + (p.reply ? quotedHtml(p.reply.contact, p.reply.preview) : '') + formatText(p.body)
    + '<span class="time">' + fmtTime(p.timestamp) + '<span class="msg-pending" role="img" aria-label="' + escHtml(t('msgPending')) + '" title="' + escHtml(t('msgPending')) + '">${_SVG.clock}</span></span></div></div></div>';
}

function renderMessages(msgs, opts) {
  msgs = msgs || [];
  const pend = _pendingSend[selectedChatId] || [];
  if (!msgs.length && !pend.length) { msgList.innerHTML = '<div class="empty-msg">' + escHtml(t('noMessages')) + '</div>'; return; }
  const prevH = msgList.scrollHeight, prevT = msgList.scrollTop;
  let lastDate = '';
  const daySep = (ts) => {
    const day = fmtDay(toMs(ts) || Date.now(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (day === lastDate) return '';
    lastDate = day;
    return '<div class="date-sep">' + escHtml(day) + '</div>';
  };
  msgList.innerHTML = msgs.map(m => daySep(m.timestamp) + messageHtml(m)).join('') + pend.map(p => daySep(p.timestamp) + pendingHtml(p)).join('');
  if (isDeleteMode) markSelectable();
  if (opts && opts.preserveScroll) msgList.scrollTop = prevT + (msgList.scrollHeight - prevH); // beim Vorne-Anfügen Position halten
  else msgList.scrollTop = atBottom ? msgList.scrollHeight : prevT;
}

// ── Klicks in der Nachrichtenliste ──
msgList.addEventListener('click', e => {
  const wrap = e.target.closest('.bubble-wrap');
  if (!wrap || !wrap.dataset.msgid) return;
  const id = wrap.dataset.msgid;
  if (isDeleteMode) {
    if (!selectedMsgs.delete(id)) selectedMsgs.add(id);
    markSelectable();
    updateDeleteBar();
    return;
  }
  const hit = e.target.closest('.react-btn, .fwd-btn, .reply-btn, .reaction-badge');
  if (!hit) return;
  if (hit.matches('.react-btn')) openReactionPicker(hit, id);
  else if (hit.matches('.fwd-btn')) openFwdModal(id);
  else if (hit.matches('.reaction-badge')) sendReaction(id, hit.dataset.emoji);
  else {
    const m = (_view[selectedChatId] || []).find(x => x.id === id);
    const chat = allChats.find(c => c.id === selectedChatId);
    if (m) setReply({ contact: m.fromMe ? t('me') : (m.author || chat?.name || selectedChatId), preview: previewText(m).slice(0, 60), from: m.from || '', ts: m.timestamp });
  }
});

// ── Reaktionen ──
const reactionPicker = document.getElementById('reaction-picker');
reactionPicker.innerHTML = ['👍', '❤️', '😂', '😮', '😢', '🙏'].map(e => '<button data-emoji="' + e + '" title="' + e + '">' + e + '</button>').join('');
function closeReactionPicker() { reactionPicker.style.display = 'none'; }
function openReactionPicker(btn, msgId) {
  reactionPicker.dataset.msgid = msgId;
  reactionPicker.style.display = 'flex';
  const r = btn.getBoundingClientRect();
  const w = reactionPicker.offsetWidth, h = reactionPicker.offsetHeight;
  reactionPicker.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  reactionPicker.style.top = (r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8) + 'px';
}
reactionPicker.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) return;
  closeReactionPicker();
  sendReaction(reactionPicker.dataset.msgid, b.dataset.emoji);
});
document.addEventListener('click', ev => {
  if (!ev.target.closest('#reaction-picker, .react-btn')) closeReactionPicker();
});
async function sendReaction(msgId, emoji) {
  const chatId = selectedChatId;
  const msg = (_view[chatId] || []).find(x => x.id === msgId);
  // Gleiches Emoji noch einmal = Reaktion zuruecknehmen
  if (msg && msg.reactions && msg.reactions[MY_NUMBER] === emoji) emoji = '';
  await fetch(api('/api/react'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId, msgId, emoji }) }).catch(() => null);
  loadMessages(chatId, true);
}

// ── Löschen ── nur über die Auswahl, nie neben Alltagsaktionen
let isDeleteMode = false;
const selectedMsgs = new Set();
function enterDeleteMode() {
  isDeleteMode = true;
  selectedMsgs.clear();
  msgList.classList.add('delete-mode');
  markSelectable();
  updateDeleteBar();
}
function exitDeleteMode() {
  if (!isDeleteMode) return;
  isDeleteMode = false;
  selectedMsgs.clear();
  msgList.classList.remove('delete-mode');
  msgList.querySelectorAll('.bubble-wrap').forEach(w => {
    w.classList.remove('selected');
    ['role', 'tabindex', 'aria-pressed'].forEach(a => w.removeAttribute(a));
  });
  updateDeleteBar();
}
function markSelectable() {
  msgList.querySelectorAll('.bubble-wrap[data-msgid]').forEach(w => {
    const on = selectedMsgs.has(w.dataset.msgid);
    w.classList.toggle('selected', on);
    w.setAttribute('role', 'button');
    w.tabIndex = 0;
    w.setAttribute('aria-pressed', String(on));
  });
}
function updateDeleteBar() {
  document.body.classList.toggle('selecting', isDeleteMode);
  document.getElementById('select-count').textContent = tf('selectCount', selectedMsgs.size);
  document.getElementById('select-delete').disabled = !selectedMsgs.size;
}
async function confirmDeleteSelected() {
  const chatId = selectedChatId, ids = [...selectedMsgs];
  if (!await ask(tf('deleteConfirm', ids.length), t('ttDelete'), true)) return;
  exitDeleteMode();
  ids.forEach(id => msgRow(id)?.classList.add('pending'));
  // Beim ersten Fehler aufhören und den Rest melden; der Server nimmt 30 Löschungen pro Minute an
  const gone = new Set();
  let why = '';
  for (const id of ids) {
    try {
      const r = await fetch(api('/api/messages/' + encodeURIComponent(chatId) + '/' + encodeURIComponent(id)), { method: 'DELETE' });
      if (!r.ok) throw new Error(r.status === 429 ? t('deleteLimit') : tf('msError', 'HTTP ' + r.status));
      gone.add(id);
    } catch (e) { why = e.message; break; }
  }
  if (_view[chatId]) _view[chatId] = _view[chatId].filter(m => !gone.has(m.id));
  if (chatId === selectedChatId && _historyMode[chatId]) renderMessages(_view[chatId]);
  else await loadMessages(chatId, true);
  if (why) say(tf('deleteLeft', ids.length - gone.size) + ' ' + why);
}

// ── Antworten, Weiterleiten, Anhängen, Senden ──
let _attachFile = null;
let _reply = null; // { contact, preview, from, ts }

function setReply(reply) {
  _reply = reply;
  document.getElementById('reply-bar-sender').textContent = reply.contact;
  document.getElementById('reply-bar-text').textContent = reply.preview;
  document.getElementById('reply-bar').classList.add('active');
  document.getElementById('msg-input').focus();
}
function clearReply() {
  _reply = null;
  document.getElementById('reply-bar').classList.remove('active');
}

async function fetchVideo(btn) {
  btn.disabled = true;
  btn.textContent = t('loading');
  try {
    const r = await fetch(api('/api/fetch-video'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgId: btn.closest('.bubble-wrap').dataset.msgid })
    }).then(r => r.json());
    if (!r.mediaFile) throw new Error(errText(r));
    await loadMessages(selectedChatId, true);
  } catch(e) {
    btn.textContent = tf('msError', e.message);
    btn.disabled = false;
  }
}
// Antworten der Signal-API stecken als { error: { error: '…' } } in der eigenen
function errText(r) {
  const e = r && r.error;
  return typeof e === 'string' ? e : (e && typeof e.error === 'string') ? e.error : '';
}

let _fwdMsgId = null;
function openFwdModal(msgId) {
  _fwdMsgId = msgId;
  document.getElementById('fwd-search').value = '';
  renderFwdList();
  openDlg('fwd-modal');
  document.getElementById('fwd-search').focus();
}
function renderFwdList() {
  const q = document.getElementById('fwd-search').value.toLowerCase();
  document.getElementById('fwd-chat-list').innerHTML = allChats.filter(c => (c.name || c.id).toLowerCase().includes(q)).map(c =>
    '<div class="fwd-chat-item" role="button" tabindex="0" data-c="' + avatarColor(c.name || c.id) + '" data-chatid="' + escHtml(c.id) + '" onclick="forwardTo(this.dataset.chatid)"><div class="avatar">' + avatarInner(c) + '</div><div>' + escHtml(c.name || c.id) + '</div></div>'
  ).join('') || '<div class="no-chats">' + escHtml(t('noChats')) + '</div>';
}
async function forwardTo(chatId) {
  closeDlg('fwd-modal');
  try {
    const r = await fetch(api('/api/forward'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msgId: _fwdMsgId, to: chatId }) }).then(r => r.json());
    if (!r.success) throw new Error(errText(r));
    await loadChats();
  } catch(e) { say(tf('msError', e.message)); }
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return fmtNum(bytes / 1024) + ' KB';
  return fmtNum(bytes / 1048576) + ' MB';
}
function attachFile(file) {
  if (!file) return;
  clearAttach();
  _attachFile = file;
  const thumb = document.getElementById('attach-thumb'), isImg = file.type.startsWith('image/');
  thumb.style.display = isImg ? 'block' : 'none';
  document.getElementById('attach-icon').style.display = isImg ? 'none' : 'block';
  if (isImg) thumb.src = URL.createObjectURL(file);
  document.getElementById('attach-name').textContent = file.name;
  document.getElementById('attach-size').textContent = formatFileSize(file.size);
  document.getElementById('attach-bar').classList.add('active');
  const inp = document.getElementById('msg-input');
  inp.placeholder = t('attachCaption');
  inp.focus();
}
function onFileSelected(input) {
  attachFile(input.files[0]);
  input.value = '';
}
function clearAttach() {
  _attachFile = null;
  const thumb = document.getElementById('attach-thumb');
  if (thumb.src) { URL.revokeObjectURL(thumb.src); thumb.removeAttribute('src'); }
  document.getElementById('attach-bar').classList.remove('active');
  document.getElementById('msg-input').placeholder = t('msgInput');
}

async function sendMsg() {
  const inp = document.getElementById('msg-input');
  const chatId = selectedChatId, text = inp.value.trim(), file = _attachFile;
  if (!chatId || (!text && !file)) return;
  const reply = file ? null : _reply; // die Signal-API nimmt Anhänge nicht als Antwort an
  let url = '/api/send-media', body, headers;
  if (file) {
    body = new FormData();
    body.append('to', chatId);
    body.append('caption', text);
    body.append('file', file, file.name);
    clearAttach();
  } else {
    url = reply ? '/api/reply' : '/api/send';
    headers = { 'Content-Type': 'application/json' };
    body = JSON.stringify({ to: chatId, message: text, mentions: buildMentions(text),
      ...(reply ? { quoteTimestamp: Number(reply.ts), quoteAuthor: reply.from, quoteBody: reply.preview } : {}) });
    clearReply();
    _mentionTracked = [];
  }
  inp.value = '';
  autoResize(inp);
  // Gesendet wird ans Ende: aus einem alten Verlauf-Fenster zurück in den Live-Modus
  if (_historyMode[chatId]) { _historyMode[chatId] = false; _view[chatId] = null; }
  // Bubble sofort ausgegraut anzeigen, statt auf den Roundtrip zu warten
  const tmpId = ++_pendingSeq;
  (_pendingSend[chatId] = _pendingSend[chatId] || []).push({ tmpId, body: [file && file.name, text].filter(Boolean).join('\\n'), timestamp: Date.now(), reply });
  atBottom = true;
  renderMessages(_view[chatId]);
  let r;
  try { r = await fetch(api(url), { method: 'POST', headers, body }).then(r => r.json()); }
  catch (e) { r = { error: e.message }; }
  dropPending(chatId, tmpId);
  if (!r || !r.success) {
    // Fehlgeschlagen: Platzhalter weg, alles zurück ins Eingabefeld
    if (chatId === selectedChatId) {
      renderMessages(_view[chatId]);
      if (!inp.value) { inp.value = text; autoResize(inp); }
      if (reply) setReply(reply);
      if (file) attachFile(file);
    }
    say(tf('sendFailed', errText(r)));
    return;
  }
  await loadMessages(chatId, true);
  await loadChats();
}

// ── App-Menü ──
async function confirmLogout() {
  if (!await ask(t('logoutConfirmMsg'), t('btnLogout'), true)) return;
  showSpinner(t('spinnerLogout'));
  await fetch(api('/api/logout'), { method: 'POST' }).catch(() => {});
}

async function loadStorage() {
  try {
    const d = await fetch(api('/api/storage')).then(r => r.json());
    const el = document.getElementById('storage-info');
    el.innerHTML = '${_SVG.disk}' + escHtml(tf('storageShort', fmtNum(d.mb), fmtNum(d.mediaMb), d.limitMb));
    if (d.mediaMb !== undefined) el.title = tf('storageTitle', fmtNum(d.mb), fmtNum(d.mediaMb), d.limitMb, d.mediaPct, Math.round(d.limitMb * 0.8));
  } catch(e) {}
}
setInterval(loadStorage, 60000);

async function cleanupMedia() {
  if (!await ask(t('cleanupConfirm'), t('ttDelete'), true)) return;
  try {
    const r = await fetch(api('/api/cleanup-media'), { method: 'POST' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    say(tf('cleanupDone', d.deleted, fmtNum(d.freedMb)));
    loadStorage();
  } catch(e) { say(tf('msError', e.message)); }
}

async function fetchMedia() {
  const btn = document.getElementById('fetch-media-btn'), chatId = selectedChatId;
  if (!chatId) return;
  btn.disabled = true;
  try {
    const d = await fetch(api('/api/fetch-media/' + encodeURIComponent(chatId)), { method: 'POST' }).then(r => r.json());
    say(d.total ? tf('fetchMediaCount', d.total) : t('fetchMediaDone'));
  } catch(e) { say(tf('msError', e.message)); }
  btn.disabled = false; // geladene Fotos holt der normale 5-Sekunden-Poll in den Chat
}

function applyPhotoState() {
  const hidden = document.body.classList.contains('hide-photos');
  menuItem('photo-toggle', hidden ? '${_SVG.imageOn}' : '${_SVG.imageSlash}', t(hidden ? 'photosShow' : 'photosHide'));
}
function togglePhotos() {
  const hidden = document.body.classList.toggle('hide-photos');
  localStorage.setItem('signal_show_photos', hidden ? 'false' : 'true');
  applyPhotoState();
}
document.body.classList.toggle('hide-photos', !${DOWNLOAD_MEDIA} || localStorage.getItem('signal_show_photos') === 'false');

function handleKey(e) {
  if (mentionKey(e)) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); }
}
function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 144) + 'px';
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
  <script>
    (function(){
      var _open=false,_lastTs=0,_timer=null;
      var panel=document.getElementById('sig-console');
      var header=document.getElementById('sig-console-header');
      var body=document.getElementById('sig-console-body');
      var _dx=0,_dy=0,_drag=false;
      header.addEventListener('mousedown',function(e){
        if(e.target.closest('#sig-console-close'))return;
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
