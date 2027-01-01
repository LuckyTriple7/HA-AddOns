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
const http = require('http');
const { TelegramClient, Api } = require('teleproto');
const { StringSession } = require('teleproto/sessions');
const { NewMessage, Raw } = require('teleproto/events');
const { CustomFile } = require('teleproto/client/uploads');
const { generateRandomLong } = require('teleproto/Helpers');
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
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  return mutatingRateLimit(req, res, next);
});
app.use((req, res, next) => {
  if (req.path === '/api/logs' || req.path.startsWith('/api/media/') || req.path === '/api/status') return next();
  const t0 = Date.now();
  res.on('finish', () => _logSilent('DEBUG', `API ${req.method} ${req.path} → ${res.statusCode} (${Date.now()-t0}ms)`));
  next();
});

const PORT = parseInt(process.env.PORT || '3000', 10);
const API_ID = parseInt(process.env.API_ID || '0', 10);
const API_HASH = process.env.API_HASH || '';
const PHONE_NUMBER = process.env.PHONE_NUMBER || '';
const WEBHOOK_INCOMING = process.env.WEBHOOK_INCOMING || '';
const DARK_MODE = process.env.DARK_MODE !== 'false';
const DOWNLOAD_MEDIA = process.env.DOWNLOAD_MEDIA === 'true';
const MEDIA_MAX_MB = Math.max(parseInt(process.env.MEDIA_MAX_MB || '500', 10), 50);
const VIDEO_MAX_MB  = Math.max(parseInt(process.env.VIDEO_MAX_MB  || '50',  10), 1);
const FETCH_LIMIT = Math.min(Math.max(parseInt(process.env.FETCH_LIMIT || '50', 10), 1), 300);
// Wie viele Nachrichten initial ans Frontend gehen — bei großen Chats (tausende)
// werden sonst alle übertragen und gerendert. Ältere lädt das Frontend beim
// Hochscrollen per ?before=<timestamp> nach.
const INITIAL_MSG_LIMIT = 60;
const DEBUG = process.env.DEBUG_MODE === 'true';
const HA_NOTIFY = process.env.HA_NOTIFICATIONS === 'true';
const HA_PRIVACY = process.env.HA_NOTIFICATIONS_PRIVACY === 'true';
const HA_NOTIFY_SKIP_BOTS = process.env.HA_NOTIFY_SKIP_BOTS === 'true';
// SUPERVISOR_TOKEN wird vom Supervisor automatisch injiziert (homeassistant_api: true) —
// kein manuell eingetragener Token mehr nötig.
const SUPERVISOR_TOKEN = process.env.SUPERVISOR_TOKEN || '';
function dbg(...args) { if (DEBUG) console.log('[DEBUG]', ...args); }

const GRAMJS_VERSION = require('./node_modules/teleproto/package.json').version;
console.log(`[INFO] teleproto v${GRAMJS_VERSION}`);
console.log('[INFO] ── Configuration ──────────────────────────────────');
console.log(`[INFO]   api_id                 = ${API_ID ? 'set' : 'not set'}`);
console.log(`[INFO]   api_hash               = ${API_HASH ? 'set' : 'not set'}`);
console.log(`[INFO]   phone_number           = ${PHONE_NUMBER ? 'set' : 'not set'}`);
console.log(`[INFO]   dark_mode              = ${DARK_MODE}`);
console.log(`[INFO]   download_media         = ${DOWNLOAD_MEDIA}`);
console.log(`[INFO]   media_max_mb           = ${MEDIA_MAX_MB}`);
console.log(`[INFO]   video_max_mb           = ${VIDEO_MAX_MB}`);
console.log(`[INFO]   debug_mode             = ${DEBUG}`);
console.log(`[INFO]   ha_notifications       = ${HA_NOTIFY}`);
console.log(`[INFO]   ha_notifications_priv  = ${HA_PRIVACY}`);
console.log(`[INFO]   ha_notify_skip_bots    = ${HA_NOTIFY_SKIP_BOTS}`);
console.log(`[INFO]   home_assistant_api     = ${SUPERVISOR_TOKEN ? 'available' : 'not available'}`);
console.log(`[INFO]   fetch_limit            = ${FETCH_LIMIT}`);
console.log(`[INFO]   webhook_incoming       = ${WEBHOOK_INCOMING ? WEBHOOK_INCOMING : 'not set'}`);
console.log('[INFO] ─────────────────────────────────────────────────────');

const SESSION_FILE = '/config/session.txt';
const CHATS_FILE = '/config/chats.json';
const MESSAGES_FILE = '/config/messages.json';
const MEDIA_DIR = '/config/media';
const AUTO_RELOAD_FILE = '/config/auto_reload.json';
const HIDDEN_CHATS_FILE = '/config/hidden_chats.json';
const CUSTOM_CMD_FILE = '/config/custom_commands.json';
// ── State ─────────────────────────────────────────────────────────────────────

let status = 'starting'; // starting | awaiting_code | awaiting_password | connected | error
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
let myId = '';
let myName = '';
let codeResolver = null;
let passwordResolver = null;

const chatMap = new Map();
const messagesByChatId = new Map();
const seenMsgIds = new Set();
// Von Hand aus der Liste entfernte Chats (z. B. verlassene Kanäle). Der
// Dialog-Abgleich legt sie nicht neu an; eine neue Nachricht holt sie zurück
const hiddenChats = new Set();
try {
  if (fs.existsSync(HIDDEN_CHATS_FILE)) {
    const arr = JSON.parse(fs.readFileSync(HIDDEN_CHATS_FILE, 'utf8'));
    if (Array.isArray(arr)) arr.forEach(id => hiddenChats.add(String(id)));
  }
} catch (e) { console.warn('[WARN] hidden_chats.json nicht lesbar'); }
function saveHiddenChats() {
  try { fs.writeFileSync(HIDDEN_CHATS_FILE, JSON.stringify([...hiddenChats])); return true; }
  catch (e) { console.error('[ERROR] hidden_chats.json:', e.message); return false; }
}
// Stummgeschaltete Chats: wie in der Handy-App. Sie rutschen ans Ende der Liste,
// zaehlen nicht zur Ungelesen-Summe (Messenger Portal) und loesen weder die
// HA-Benachrichtigung noch einen neuen "last received" aus. Der Zaehler am Chat
// selbst laeuft weiter (grau). Rein lokal — Telegram selbst bekommt davon nichts mit.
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
// Kürzlich gelöschte Nachrichten je Chat (msgId → Zeitpunkt). Ein Neuladen,
// das vor dem Löschen bei Telegram angefragt wurde, liefert sie sonst zurück
// und schreibt sie wieder in den Cache
const recentDeletes = new Map();
const RECENT_DELETE_MS = 120000;
function noteDeleted(chatId, msgIds) {
  let m = recentDeletes.get(chatId);
  if (!m) { m = new Map(); recentDeletes.set(chatId, m); }
  const now = Date.now();
  for (const id of msgIds) m.set(id, now);
}
function purgeRecentDeletes(chatId) {
  const m = recentDeletes.get(chatId);
  if (!m) return;
  const now = Date.now();
  for (const [id, ts] of m) if (now - ts > RECENT_DELETE_MS) m.delete(id);
  if (!m.size) { recentDeletes.delete(chatId); return; }
  const msgs = messagesByChatId.get(chatId);
  if (!msgs) return;
  const remain = msgs.filter(x => !m.has(x.id));
  if (remain.length === msgs.length) return;
  msgs.forEach(x => { if (m.has(x.id)) seenMsgIds.delete(x.id); });
  messagesByChatId.set(chatId, remain);
  scheduleSave();
}
const peerMap = new Map(); // chatId (str) -> entity (in-memory, lost on restart)

// ── Tipp-Anzeige ("tippt …") ──────────────────────────────────────────────────
// Telegram wiederholt die Aktion etwa alle 5 s, solange jemand tippt; ohne
// neues Update gilt sie nach TYPING_TTL als beendet (wie in der App).
const TYPING_TTL = 6000;
const typingByChatId = new Map(); // chatId -> Map(userId -> expiresAt)
const typingNames = new Map();    // userId -> Anzeigename (für Gruppen)

function setTyping(chatId, userId, active) {
  let users = typingByChatId.get(chatId);
  if (!active) {
    if (users) { users.delete(userId); if (!users.size) typingByChatId.delete(chatId); }
    return;
  }
  if (!users) { users = new Map(); typingByChatId.set(chatId, users); }
  users.set(userId, Date.now() + TYPING_TTL);
}

async function resolveTypingName(userId, peer) {
  if (typingNames.has(userId) || !client) return;
  const known = chatMap.get(userId);
  if (known?.name) { typingNames.set(userId, known.name); return; }
  typingNames.set(userId, '');
  try {
    typingNames.set(userId, getEntityName(await client.getEntity(peer)));
  } catch (e) { dbg(`typing: Name fuer ${userId} nicht aufloesbar: ${e.message}`); }
}

// Absender einer Gruppennachricht; in Privatchats und Kanälen steht er schon im Chatnamen
function senderOf(rawMsg) {
  if (rawMsg.out || rawMsg.post || !rawMsg.fromId || rawMsg.peerId?.className === 'PeerUser') return '';
  return getEntityName(rawMsg.sender) || typingNames.get(String(rawMsg.senderId)) || '';
}

function quoteOf(rawMsg, chatId) {
  if (!rawMsg.replyTo?.replyToMsgId) return null;
  const q = messagesByChatId.get(chatId)?.find(m => m.id === `${chatId}_${rawMsg.replyTo.replyToMsgId}`);
  return q ? { body: (q.body || '').slice(0, 100), contact: q.fromMe ? 'Ich' : (q.sender || chatMap.get(chatId)?.name || chatId) } : null;
}

function handleTypingUpdate(update) {
  let chatId, userId;
  if (update.className === 'UpdateUserTyping') {
    chatId = userId = String(update.userId || '');
  } else if (update.className === 'UpdateChatUserTyping' || update.className === 'UpdateChannelUserTyping') {
    chatId = String(update.chatId || update.channelId || '');
    userId = String(update.fromId?.userId || '');
  } else return false;
  if (!chatId || !userId) return true;
  const action = update.action?.className;
  if (action === 'SendMessageTypingAction') {
    setTyping(chatId, userId, true);
    if (chatId !== userId) resolveTypingName(userId, update.fromId);
  } else if (action === 'SendMessageCancelAction') {
    setTyping(chatId, userId, false);
  }
  return true;
}

// ── Zuletzt online ────────────────────────────────────────────────────────────
// Telegram liefert den Status mit jedem User-Objekt (Dialogliste, getEntity) und
// meldet Aenderungen als UpdateUserStatus. Wer die genaue Zeit verbirgt,
// erscheint nur grob: kuerzlich / innerhalb einer Woche / eines Monats.
const presenceByUser = new Map();   // userId -> { state, at, expires, seenAt }
const _presenceFetching = new Set();
const PRESENCE_REFRESH_MS = 60_000;

function notePresence(userId, s) {
  if (!userId) return;
  let p;
  switch (s && s.className) {
    case 'UserStatusOnline':    p = { state: 'online', expires: (s.expires || 0) * 1000 }; break;
    case 'UserStatusOffline':   p = { state: 'offline', at: (s.wasOnline || 0) * 1000 }; break;
    case 'UserStatusRecently':  p = { state: 'recently' }; break;
    case 'UserStatusLastWeek':  p = { state: 'lastWeek' }; break;
    case 'UserStatusLastMonth': p = { state: 'lastMonth' }; break;
    default:                    p = { state: 'longAgo' };
  }
  p.seenAt = Date.now();
  presenceByUser.set(String(userId), p);
}

function currentPresence(userId) {
  const p = presenceByUser.get(userId);
  if (!p) return null;
  // "online" laeuft ab, wenn Telegram nichts Neues meldet
  if (p.state === 'online' && p.expires && p.expires < Date.now()) return { state: 'offline', at: p.expires };
  return { state: p.state, at: p.at || null };
}

async function refreshPresence(chatId) {
  if (_presenceFetching.has(chatId) || status !== 'connected') return;
  _presenceFetching.add(chatId);
  try {
    const u = await client.getEntity(peerMap.get(chatId) || chatId);
    if (u && u.className === 'User') notePresence(chatId, u.status);
  } catch (e) { dbg(`presence ${chatId}: ${e.message}`); }
  finally { _presenceFetching.delete(chatId); }
}

function isPersonChat(chatId) {
  if (chatId === myId) return false;
  const ent = peerMap.get(chatId);
  if (ent) return ent.className === 'User' && !ent.bot && !ent.self;
  const c = chatMap.get(chatId);
  return !!c && c.chatType === 'private' && !c.isBot;
}

// ── Persistence ───────────────────────────────────────────────────────────────

function loadFromDisk() {
  try {
    if (fs.existsSync(CHATS_FILE)) {
      const data = JSON.parse(fs.readFileSync(CHATS_FILE, 'utf8'));
      for (const [k, v] of Object.entries(data)) chatMap.set(k, v);
      console.log(`[INFO] Loaded ${chatMap.size} chats from disk`);
    }
  } catch (e) { console.error('[ERROR] loadChats:', e.message); }
  try {
    if (fs.existsSync(MESSAGES_FILE)) {
      const data = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
      for (const [k, v] of Object.entries(data)) {
        messagesByChatId.set(k, v);
        v.forEach(m => seenMsgIds.add(m.id));
      }
      console.log(`[INFO] Loaded messages for ${messagesByChatId.size} chats from disk`);
    }
  } catch (e) { console.error('[ERROR] loadMessages:', e.message); }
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

// ── Telegram client ───────────────────────────────────────────────────────────

const savedSession = fs.existsSync(SESSION_FILE)
  ? fs.readFileSync(SESSION_FILE, 'utf8').trim()
  : '';

const session = new StringSession(savedSession);
const client = new TelegramClient(session, API_ID, API_HASH, { connectionRetries: 5 });

function getEntityName(entity) {
  if (!entity) return '';
  if (entity.firstName !== undefined) {
    return [entity.firstName, entity.lastName].filter(Boolean).join(' ')
      || entity.username || String(entity.id);
  }
  return entity.title || entity.username || String(entity.id);
}

function getEntityId(entity) {
  return String(entity.id);
}

function getEntityType(entity) {
  if (!entity) return 'private';
  if (entity.bot === true) return 'bot';
  if (entity.className === 'Chat') return 'group';
  if (entity.className === 'Channel') return entity.megagroup ? 'group' : 'channel';
  return 'private';
}

function addMsg(chatId, msg) {
  if (seenMsgIds.has(msg.id)) { dbg(`addMsg: duplicate skipped ${msg.id}`); return false; }
  seenMsgIds.add(msg.id);
  dbg(`addMsg: chatId=${chatId} fromMe=${msg.fromMe} type=${msg.type||'text'} body="${(msg.body||'').slice(0,60)}"`);
  if (!messagesByChatId.has(chatId)) messagesByChatId.set(chatId, []);
  const msgs = messagesByChatId.get(chatId);
  msgs.push(msg);
  msgs.sort((a, b) => a.timestamp - b.timestamp);
  return true;
}

async function downloadMedia(rawMsg, msgId) {
  try {
    const mediaClass = rawMsg.media?.className;
    if (!mediaClass || mediaClass === 'MessageMediaEmpty') return null;
    const safeId = msgId.replace(/-/g, 'm');
    let ext = 'jpg';
    if (mediaClass === 'MessageMediaDocument') {
      const mime = rawMsg.media.document?.mimeType || '';
      const attrs = rawMsg.media.document?.attributes || [];
      const isVoice = attrs.some(a => a.className === 'DocumentAttributeAudio' && a.voice);
      const isVideo = !isVoice && (attrs.some(a => a.className === 'DocumentAttributeVideo') || mime.startsWith('video/'));
      if (isVoice) {
        ext = 'ogg';
      } else if (isVideo) {
        const fileSize = rawMsg.media.document?.size || 0;
        if (fileSize > VIDEO_MAX_MB * 1024 * 1024) return null;
        ext = mime === 'video/webm' ? 'webm' : mime === 'video/ogg' ? 'ogv' : 'mp4';
      } else if (mime.startsWith('image/')) {
        ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
      } else {
        return null;
      }
    } else if (mediaClass !== 'MessageMediaPhoto') {
      return null;
    }
    const filePath = path.resolve(MEDIA_DIR, `${safeId}.${ext}`);
    if (!filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return null;
    if (!fs.existsSync(filePath)) {
      _logSilent('DEBUG', `teleproto downloadMedia: start ${safeId}.${ext}`);
      enforceMediaLimit();
      const t0 = Date.now();
      const buf = await client.downloadMedia(rawMsg, { workers: 1 });
      if (buf) {
        fs.writeFileSync(filePath, buf);
        _logSilent('DEBUG', `teleproto downloadMedia: ok ${safeId}.${ext} ${(buf.length/1024).toFixed(1)}KB in ${Date.now()-t0}ms`);
      } else {
        _logSilent('WARN', `teleproto downloadMedia: no data for ${safeId}.${ext}`);
      }
    }
    return fs.existsSync(filePath) ? `${safeId}.${ext}` : null;
  } catch (e) {
    _logSilent('ERROR', `teleproto downloadMedia: failed ${msgId} — ${e.message}`);
    console.error('[ERROR] downloadMedia:', e.message);
    return null;
  }
}

// Sprache der HA-Benachrichtigung folgt der in Home Assistant eingestellten
// Sprache (GET /api/config → language). Bis zur ersten Antwort oder wenn die
// Abfrage scheitert, bleibt es beim bisherigen Deutsch.
const HA_NOTIFY_TEXT = {
  de: { newMsg: 'Neue Nachricht', photo: 'Foto' },
  en: { newMsg: 'New message', photo: 'Photo' },
  es: { newMsg: 'Nuevo mensaje', photo: 'Foto' },
};
let _haLang = 'de';
function refreshHALanguage() {
  if (!HA_NOTIFY || !SUPERVISOR_TOKEN) return;
  const req = http.get('http://supervisor/core/api/config', {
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

function sendHANotification(chatId, senderName, body) {
  if (!HA_NOTIFY) return;
  if (!SUPERVISOR_TOKEN) {
    console.warn('[WARN] HA_NOTIFICATIONS: SUPERVISOR_TOKEN not available (homeassistant_api missing?)');
    return;
  }
  const safeId = chatId.replace(/[^a-zA-Z0-9]/g, '_');
  const preview = (body || '').length > 200 ? body.slice(0, 200) + '…' : (body || '');
  const payload = JSON.stringify(HA_PRIVACY ? {
    title: 'Telegram',
    message: HA_NOTIFY_TEXT[_haLang].newMsg,
    notification_id: 'telegram_new_message',
  } : {
    title: `Telegram: ${senderName}`,
    message: preview || HA_NOTIFY_TEXT[_haLang].photo,
    notification_id: `telegram_${safeId}`,
  });
  console.log(`[INFO] HA notification: Telegram${HA_PRIVACY ? '' : `: ${senderName}`}`);
  const req = http.request('http://supervisor/core/api/services/persistent_notification/create', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SUPERVISOR_TOKEN}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  }, (res) => {
    res.resume();
    if (res.statusCode === 200) {
      dbg('HA notification OK (HTTP 200)');
    } else {
      console.warn(`[WARN] HA notification returned HTTP ${res.statusCode}`);
    }
  });
  req.on('error', e => console.warn('[WARN] HA notification request error:', e.message));
  req.write(payload);
  req.end();
}

// Bot-Tastaturen (Inline-Buttons unter der Nachricht, z. B. „Approve / Deny",
// und Antwort-Tastaturen) in ein speicherbares Format bringen. Callback-Daten
// werden base64-kodiert abgelegt und beim Klick an den Bot zurückgeschickt.
function extractButtons(rawMsg) {
  const rm = rawMsg.replyMarkup;
  if (!rm || (rm.className !== 'ReplyInlineMarkup' && rm.className !== 'ReplyKeyboardMarkup')) return undefined;
  const inline = rm.className === 'ReplyInlineMarkup';
  const rows = (rm.rows || []).map(r => (r.buttons || []).map(b => {
    const btn = { text: b.text || '' };
    // teleproto liefert Buttons als KeyboardInlineButton { text, type } mit
    // InlineButtonType*-Untertyp; ältere Layer direkt als KeyboardButton*
    const ty = b.type && typeof b.type === 'object' ? b.type : b;
    const cls = (ty.className || '').replace(/^(InlineButtonType|KeyboardButton)/, '');
    if (!inline) btn.kind = 'reply';
    else if (cls === 'Callback') { btn.kind = 'callback'; btn.data = ty.data ? Buffer.from(ty.data).toString('base64') : ''; }
    else if (cls === 'Url' || cls === 'UrlAuth') { btn.kind = 'url'; btn.url = ty.url || ''; }
    else if (cls === 'Copy') { btn.kind = 'copy'; btn.copy = ty.copyText || ''; }
    else { btn.kind = 'unsupported'; dbg(`extractButtons: nicht unterstützter Button-Typ ${ty.className || '?'}`); }
    return btn;
  })).filter(r => r.length);
  return rows.length ? rows : undefined;
}

// Telegram liefert Formatierung getrennt vom Text als Entities (Offset/Länge in
// UTF-16-Einheiten, passt 1:1 zu JS-Strings); kompakt für den Client ablegen
const _ENT_TYPES = {
  MessageEntityBold: 'b', MessageEntityItalic: 'i', MessageEntityUnderline: 'u', MessageEntityStrike: 's',
  MessageEntityCode: 'code', MessageEntityPre: 'pre', MessageEntityTextUrl: 'url',
  MessageEntitySpoiler: 'spoiler', MessageEntityBlockquote: 'quote',
};
function extractEntities(rawMsg) {
  const out = [];
  for (const e of (rawMsg.entities || [])) {
    const t = _ENT_TYPES[e.className];
    if (!t || !(e.length > 0)) continue;
    const ent = { t, o: e.offset, l: e.length };
    if (t === 'pre' && e.language) ent.lang = String(e.language).slice(0, 40);
    if (t === 'url' && e.url) ent.url = String(e.url);
    out.push(ent);
  }
  return out.length ? out : undefined;
}

// Bearbeitete Nachricht (Bots streamen Antworten oder tauschen Buttons aus) im
// Cache nachziehen
function applyMessageEdit(rawMsg) {
  const peer = rawMsg.peerId;
  const chatId = String(peer?.userId || peer?.chatId || peer?.channelId || '');
  if (!chatId) return;
  const stored = messagesByChatId.get(chatId)?.find(m => m.id === `${chatId}_${rawMsg.id}`);
  if (!stored) return;
  if (typeof rawMsg.message === 'string' && (rawMsg.message || stored.type === 'text')) stored.body = rawMsg.message;
  if (typeof rawMsg.message === 'string') { const ents = extractEntities(rawMsg); if (ents) stored.ents = ents; else delete stored.ents; }
  const buttons = extractButtons(rawMsg);
  if (buttons) stored.buttons = buttons; else delete stored.buttons;
  stored.editTs = (rawMsg.editDate || Math.floor(Date.now() / 1000)) * 1000;
  const chat = chatMap.get(chatId);
  const all = messagesByChatId.get(chatId);
  if (chat && all[all.length - 1] === stored && stored.body) chat.lastMsg = stored.body;
  scheduleSave();
  dbg(`Message edit: ${stored.id} buttons=${buttons ? buttons.flat().length : 0} body="${(stored.body || '').slice(0, 60)}"`);
}

async function processMessage(rawMsg, chatId, chatName, source = 'unknown') {
  const hasText = !!(rawMsg.message);
  const hasMedia = rawMsg.media && rawMsg.media.className && rawMsg.media.className !== 'MessageMediaEmpty';
  dbg(`processMessage [${source}]: chatId=${chatId} id=${rawMsg.id} fromMe=${rawMsg.out} class=${rawMsg.className||'?'} action=${rawMsg.action?.className||'none'} hasText=${hasText} hasMedia=${hasMedia} body="${(rawMsg.message||'').slice(0,60)}"`);
  if (!hasText && !hasMedia) { dbg(`processMessage [${source}]: skipping — no text and no media`); return; }
  if (hiddenChats.has(chatId)) {
    // Nachladen im Hintergrund holt einen entfernten Chat nicht zurück,
    // eine echte neue Nachricht (oder Weiterleitung dorthin) schon
    if (source === 'fetchMessages') return;
    hiddenChats.delete(chatId);
    saveHiddenChats();
    console.log(`[INFO] Chat ${chatId} wieder in der Liste (neue Nachricht)`);
  }

  const fromMe = rawMsg.out || false;
  const ts = (rawMsg.date || 0) * 1000;
  const msgId = `${chatId}_${rawMsg.id}`;

  if (seenMsgIds.has(msgId)) {
    // Buttons trotzdem auffrischen (Bot hat sie evtl. getauscht oder ältere
    // Cache-Einträge kennen sie noch nicht)
    const stored = messagesByChatId.get(chatId)?.find(m => m.id === msgId);
    if (stored) {
      const buttons = extractButtons(rawMsg);
      if (JSON.stringify(buttons) !== JSON.stringify(stored.buttons)) {
        if (buttons) stored.buttons = buttons; else delete stored.buttons;
        stored.editTs = Date.now();
        scheduleSave();
      }
      // Formatierung nachziehen (Cache-Einträge vor 1.7.23 kennen sie noch nicht)
      const ents = rawMsg.message ? extractEntities(rawMsg) : undefined;
      if (JSON.stringify(ents) !== JSON.stringify(stored.ents)) {
        if (ents) stored.ents = ents; else delete stored.ents;
        stored.editTs = Date.now();
        scheduleSave();
      }
      // Absender und Zitat nachziehen (Cache-Einträge vor 2.0.1 kennen den Absender nicht)
      const extra = { sender: senderOf(rawMsg), quotedMsg: quoteOf(rawMsg, chatId) };
      for (const k in extra) {
        if (!extra[k] || JSON.stringify(extra[k]) === JSON.stringify(stored[k])) continue;
        stored[k] = extra[k];
        stored.editTs = Date.now();
        scheduleSave();
      }
    }
    dbg(`processMessage [${source}]: duplicate skipped ${msgId}`);
    return;
  }
  seenMsgIds.add(msgId);

  let type = 'text';
  let mediaFile = null;
  let videoSize = 0;
  if (hasMedia) {
    const mc = rawMsg.media?.className;
    const attrs = rawMsg.media?.document?.attributes || [];
    const isVoice = mc === 'MessageMediaDocument' && attrs.some(a => a.className === 'DocumentAttributeAudio' && a.voice);
    const isImage = !isVoice && (mc === 'MessageMediaPhoto' ||
      (mc === 'MessageMediaDocument' && rawMsg.media.document?.mimeType?.startsWith('image/')));
    const isVideo = !isVoice && !isImage && mc === 'MessageMediaDocument' &&
      rawMsg.media.document?.mimeType?.startsWith('video/');
    if (isVoice) {
      type = 'voice';
      if (DOWNLOAD_MEDIA) mediaFile = await downloadMedia(rawMsg, msgId);
    } else if (isImage) {
      type = 'photo';
      if (DOWNLOAD_MEDIA) mediaFile = await downloadMedia(rawMsg, msgId);
    } else if (isVideo) {
      type = 'video';
      videoSize = rawMsg.media?.document?.size || 0;
      if (DOWNLOAD_MEDIA && source === 'NewMessage') {
        mediaFile = await downloadMedia(rawMsg, msgId);
      }
    }
  }

  const body = rawMsg.message || (type === 'photo' && !mediaFile ? 'Foto' : type === 'video' ? 'Video' : '');
  const preview = body || (type === 'photo' ? 'Foto' : '[Medien]');

  const msgReactions = {};
  let msgMyReaction = null;
  for (const r of (rawMsg.reactions?.results || [])) {
    const em = r.reaction?.emoticon;
    if (em && r.count > 0) msgReactions[em] = r.count;
  }
  for (const rr of (rawMsg.reactions?.recentReactions || [])) {
    if (rr.self) { msgMyReaction = rr.reaction?.emoticon || null; break; }
  }

  if (!messagesByChatId.has(chatId)) messagesByChatId.set(chatId, []);
  const msgs = messagesByChatId.get(chatId);
  const quotedMsg = quoteOf(rawMsg, chatId);
  const msgObj = { id: msgId, from: fromMe ? myId : chatId, body, type, mediaFile, videoSize: videoSize || undefined, timestamp: ts, fromMe, ack: fromMe ? 1 : 0, quotedMsg, groupedId: rawMsg.groupedId ? rawMsg.groupedId.toString() : undefined };
  const sender = senderOf(rawMsg);
  if (sender) msgObj.sender = sender;
  if (Object.keys(msgReactions).length) msgObj.reactions = msgReactions;
  if (msgMyReaction) msgObj.myReaction = msgMyReaction;
  const buttons = extractButtons(rawMsg);
  if (buttons) msgObj.buttons = buttons;
  if (rawMsg.message) { const ents = extractEntities(rawMsg); if (ents) msgObj.ents = ents; }
  if (rawMsg.editDate) msgObj.editTs = rawMsg.editDate * 1000;
  if (fromMe && source === 'NewMessage') recordRecentCmd(chatId, rawMsg.message);
  msgs.push(msgObj);
  msgs.sort((a, b) => a.timestamp - b.timestamp);
  _logSilent('DEBUG', `teleproto msg [${source}]: id=${rawMsg.id} from=${chatName} type=${type} fromMe=${fromMe}${body?' "'+body.slice(0,60)+'"':''}`);

  if (!chatMap.has(chatId)) {
    chatMap.set(chatId, { id: chatId, name: chatName, phone: '', lastMsg: preview, lastTime: ts });
  } else {
    const chat = chatMap.get(chatId);
    if (ts >= (chat.lastTime || 0)) { chat.lastMsg = preview; chat.lastTime = ts; }
  }
  // Zaehler fuer die Bubble in der Chatliste; Oeffnen des Chats setzt ihn zurueck
  if (!fromMe && source === 'NewMessage') { const c = chatMap.get(chatId); c.unread = (c.unread || 0) + 1; }
  scheduleSave();

  if (!fromMe && source === 'NewMessage') {
    const isBot = chatMap.get(chatId)?.isBot;
    const skipBot = HA_NOTIFY_SKIP_BOTS && isBot;
    dbg(`HA-Notification check [${source}]: msgId=${msgId} isBot=${isBot} skipBot=${skipBot} body="${(body||'').slice(0,60)}"`);
    if (!skipBot && !mutedChats.has(chatId)) {
      bumpReceivedSeq();
      lastReceivedMsg = {
        timestamp: ts,
        iso: new Date(ts).toISOString(),
        chatId,
        chatName,
        contact: chatName,
        type,
        preview,
      };
      sendHANotification(chatId, chatName, body || (type === 'photo' ? 'Foto' : ''));
    }
  }
  if (WEBHOOK_INCOMING && !fromMe) {
    dbg(`Firing incoming webhook: ${WEBHOOK_INCOMING}`);
    fetch(WEBHOOK_INCOMING, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: chatId, name: chatName, message: body || '[Foto]', type, timestamp: ts }),
    }).catch(() => {});
  }
}

async function loadDialogs() {
  if (status !== 'connected') return;
  const stale = [];
  try {
    let changed = false;
    const dialogs = await Promise.race([
      client.getDialogs({ limit: 50 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout after 15s')), 15000)),
    ]);
    for (const dialog of dialogs) {
      if (!dialog.entity) continue;
      const entity = dialog.entity;
      const chatId = getEntityId(entity);
      const name = getEntityName(entity);
      peerMap.set(chatId, entity);
      if (hiddenChats.has(chatId)) continue;
      if (entity.className === 'User' && !entity.bot && !entity.self) notePresence(chatId, entity.status);
      const isBot = entity.bot === true;
      const chatType = getEntityType(entity);
      if (!chatMap.has(chatId) || !chatMap.get(chatId).lastTime) {
        chatMap.set(chatId, {
          id: chatId, name, phone: '',
          lastMsg: dialog.message?.message || '',
          lastTime: (dialog.message?.date || 0) * 1000,
          isBot, chatType,
          unread: dialog.unreadCount || 0,
        });
        changed = true;
      } else {
        const c = chatMap.get(chatId);
        // Umbenennungen (Bots, Kontakte, Gruppen) aus Telegram übernehmen,
        // sonst bleibt der gespeicherte alte Name dauerhaft stehen.
        if (name && c.name !== name) { c.name = name; changed = true; }
        if (c.isBot !== isBot || c.chatType !== chatType) { c.isBot = isBot; c.chatType = chatType; changed = true; }
        // Ungelesen-Zaehler: anfangs von Telegram uebernehmen, danach nur
        // senken (z. B. waehrend eines Neustarts am Handy gelesen)
        const nativeUnread = dialog.unreadCount || 0;
        if (c.unread === undefined || nativeUnread < c.unread) { c.unread = nativeUnread; changed = true; }
      }
      // Nachrichten, die während eines Ausfalls oder Neustarts ankamen, liefert kein
      // Update-Event nach. Liegt die letzte Nachricht des Dialogs hinter dem Cache,
      // wird der Chat im Hintergrund nachgeladen.
      const topId = dialog.message?.id || 0;
      const cached = messagesByChatId.get(chatId);
      if (topId && cached?.length) {
        const maxCachedId = cached.reduce((mx, m) => Math.max(mx, parseInt(String(m.id).split('_').pop(), 10) || 0), 0);
        if (topId > maxCachedId) stale.push(chatId);
      }
    }
    // Laeuft jede Minute — nur schreiben, wenn sich etwas geaendert hat. Bisher
    // wurde messages.json (gemessen 3,7 MB) jedes Mal komplett neu geschrieben,
    // rund 13 GB am Tag
    if (changed) scheduleSave();
  } catch (e) { console.error('[ERROR] loadDialogs:', e.message); }
  if (stale.length) catchUpChats(stale);
}

let _catchingUp = false;
async function catchUpChats(chatIds) {
  if (_catchingUp) return;
  _catchingUp = true;
  try {
    console.log(`[INFO] Lade fehlende Nachrichten nach für ${chatIds.length} Chat(s)`);
    for (const chatId of chatIds) {
      if (status !== 'connected') break;
      await fetchMessages(chatId, 100);
    }
  } finally { _catchingUp = false; }
}

async function fetchMessages(chatId, limit = FETCH_LIMIT) {
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return;
    _logSilent('DEBUG', `teleproto getMessages: chatId=${chatId} limit=${limit}`);
    const msgs = await client.getMessages(entity, { limit });
    _logSilent('DEBUG', `teleproto getMessages: got ${msgs.length} messages for ${chatId}`);
    const chatName = chatMap.get(chatId)?.name || chatId;
    // Älteste zuerst, damit ein Zitat die zitierte Nachricht schon findet
    for (const msg of [...msgs].reverse()) processMessage(msg, chatId, chatName, 'fetchMessages');
    return true;
  } catch (e) { console.error('[ERROR] fetchMessages:', e.message); }
}

const AUTH_ERR_RE = /AUTH_KEY_UNREGISTERED|AUTH_KEY_INVALID|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED|AUTH_KEY_DUPLICATED/i;
let _handlersRegistered = false;

async function startClient() {
  if (!API_ID || !API_HASH || !PHONE_NUMBER) {
    status = 'error';
    lastError = 'Please set api_id, api_hash and phone_number in the add-on configuration';
    return;
  }
  try {
    // teleproto.start() prüft die Session per checkAuthorization(), das JEDEN Fehler
    // schluckt — ein Netzwerkfehler sieht dort aus wie „nicht angemeldet" und startet
    // den SMS-Login, der dann ewig auf einen Code wartet. Mit gespeicherter Session
    // deshalb selbst prüfen: nur echte Auth-Fehler führen in den Login-Flow.
    let authorized = false;
    if (savedSession || fs.existsSync(SESSION_FILE)) {
      await client.connect();
      try {
        await client.invoke(new Api.updates.GetState());
        authorized = true;
      } catch (e) {
        if (!AUTH_ERR_RE.test(e.message || '')) throw e;
        console.warn('[WARN] Session ungültig (%s) — neuer Login nötig', e.message);
      }
    }
    if (!authorized) await client.start({
      phoneNumber: async () => PHONE_NUMBER,
      phoneCode: async () => {
        status = 'awaiting_code';
        console.log('[INFO] Waiting for SMS/app code...');
        return new Promise(resolve => { codeResolver = resolve; });
      },
      password: async () => {
        status = 'awaiting_password';
        console.log('[INFO] Waiting for 2FA password...');
        return new Promise(resolve => { passwordResolver = resolve; });
      },
      onError: (err) => {
        console.error('[ERROR] Auth:', err.message);
        lastError = err.message;
      },
    });

    fs.writeFileSync(SESSION_FILE, String(client.session.save()));

    const me = await client.getMe();
    myId = String(me.id);
    myName = getEntityName(me);
    status = 'connected';
    lastError = '';
    console.log(`[INFO] Connected as ${myName} (${myId})`);

    // startClient() läuft bei Auto-Retry mehrfach — Handler nur einmal registrieren
    if (!_handlersRegistered) {
    _handlersRegistered = true;
    client.addEventHandler(async (event) => {
      try {
        const msg = event.message;
        if (!msg) return;
        dbg(`NewMessage event: id=${msg.id} class=${msg.className||'?'} action=${msg.action?.className||'none'} fromMe=${msg.out} reactions=${msg.reactions?.results?.length||0} body="${(msg.message||'').slice(0,60)}"`);
        const chat = await msg.getChat();
        const chatId = getEntityId(chat);
        const chatName = getEntityName(chat);
        if (!peerMap.has(chatId)) peerMap.set(chatId, chat);
        if (chatMap.has(chatId)) {
          const c = chatMap.get(chatId);
          c.isBot = chat.bot === true;
          c.chatType = getEntityType(chat);
        }
        // Kurz-Updates aus einfachen Gruppen bringen den Absender nicht mit
        if (!msg.out && msg.fromId && !msg.sender) await resolveTypingName(String(msg.senderId), msg.fromId);
        await processMessage(msg, chatId, chatName, 'NewMessage');
      } catch (e) { dbg(`NewMessage handler error: ${e.message}`); }
    }, new NewMessage({}));

    client.addEventHandler((update) => {
      if (handleTypingUpdate(update)) return;
      if (update.className === 'UpdateUserStatus') {
        notePresence(String(update.userId), update.status);
        return;
      }
      if (update.className === 'UpdateEditMessage' || update.className === 'UpdateEditChannelMessage') {
        if (update.message) applyMessageEdit(update.message);
        return;
      }
      // Auf einem anderen Geraet gelesen: Zaehler fuer die Chatliste angleichen
      if (update.className === 'UpdateReadHistoryInbox' || update.className === 'UpdateReadChannelInbox') {
        const p = update.peer;
        const readId = String(update.channelId || p?.userId || p?.chatId || p?.channelId || '');
        const rc = readId && chatMap.get(readId);
        const left = update.stillUnreadCount;
        if (rc && typeof left === 'number' && rc.unread !== left) { rc.unread = left; scheduleSave(); }
        return;
      }
      const peer = update.peer;
      const chatId = String(peer?.userId || peer?.chatId || peer?.channelId || '');
      if (!chatId) return;

      if (update.className === 'UpdateReadHistoryOutbox') {
        const maxId = update.maxId;
        const msgs = messagesByChatId.get(chatId);
        if (!msgs) return;
        let changed = false;
        msgs.forEach(m => {
          if (!m.fromMe || m.ack >= 3) return;
          const rawId = parseInt(m.id.split('_').pop(), 10);
          if (rawId <= maxId) { m.ack = 3; changed = true; }
        });
        if (changed) dbg(`UpdateReadHistoryOutbox: chatId=${chatId} maxId=${update.maxId}`);
      }

      if (update.className === 'UpdateMessageReactions') {
        const msgId = `${chatId}_${update.msgId}`;
        const msgs = messagesByChatId.get(chatId);
        if (!msgs) return;
        const msg = msgs.find(m => m.id === msgId);
        if (!msg) return;
        const newReactions = {};
        for (const r of (update.reactions?.results || [])) {
          const emoticon = r.reaction?.emoticon;
          if (emoticon && r.count > 0) newReactions[emoticon] = r.count;
        }
        msg.reactions = newReactions;
        scheduleSave();
        dbg(`UpdateMessageReactions: ${msgId} → ${JSON.stringify(newReactions)}`);
      }
    }, new Raw({}));
    }

    await loadDialogs();
    console.log(`[INFO] ${chatMap.size} dialogs loaded`);
    if (DEBUG) console.log('[DEBUG] Debug-Modus aktiv');
  } catch (e) {
    status = 'error';
    lastError = e.message;
    console.error('[ERROR] startClient:', e.message);
  }
}

// ── API ───────────────────────────────────────────────────────────────────────

app.get('/api/status', (req, res) => {
  res.json({ status, name: myName, id: myId, error: lastError });
});

app.post('/api/submit-code', (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Code fehlt' });
  if (!codeResolver) return res.status(400).json({ error: 'Kein Code erwartet' });
  codeResolver(String(code).trim());
  codeResolver = null;
  status = 'starting';
  res.json({ ok: true });
});

app.post('/api/submit-password', (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Passwort fehlt' });
  if (!passwordResolver) return res.status(400).json({ error: 'Kein Passwort erwartet' });
  passwordResolver(password);
  passwordResolver = null;
  status = 'starting';
  res.json({ ok: true });
});

app.post('/api/reconnect', async (req, res) => {
  res.json({ ok: true });
  codeResolver = null;
  passwordResolver = null;
  status = 'starting';
  lastError = '';
  try { await client.disconnect(); } catch (e) {}
  setTimeout(startClient, 1000);
});

// Alle Chats nachladen — holt je Chat die letzten 100 Nachrichten und ergänzt,
// was fehlt. Anders als ?refresh=1 wird der Cache nicht geleert.
let _refreshingAll = false;
app.post('/api/refresh-all', mutatingRateLimit, async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'not connected' });
  if (_refreshingAll) return res.status(409).json({ error: 'already running' });
  _refreshingAll = true;
  const countAll = () => [...messagesByChatId.values()].reduce((sum, a) => sum + a.length, 0);
  const before = countAll();
  const ids = [...chatMap.keys()];
  console.log(`[INFO] Alle Chats nachladen: ${ids.length} Chat(s)`);
  try {
    await loadDialogs();
    for (const chatId of ids) {
      if (status !== 'connected') break;
      await fetchMessages(chatId, 100);
    }
  } finally { _refreshingAll = false; }
  const added = countAll() - before;
  console.log(`[INFO] Alle Chats nachgeladen: ${added} neue Nachricht(en)`);
  res.json({ ok: true, chats: ids.length, added });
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

// Chat in der Oberflaeche geoeffnet: Ungelesen-Zaehler zuruecksetzen (nur lokal,
// Telegram bekommt keine Lesebestaetigung)
app.post('/api/seen/:chatId', (req, res) => {
  const c = chatMap.get(String(req.params.chatId));
  if (c && c.unread) { c.unread = 0; scheduleSave(); }
  res.json({ ok: true });
});

app.get('/api/typing/:chatId', (req, res) => {
  const chatId = String(req.params.chatId);
  const users = typingByChatId.get(chatId);
  const now = Date.now();
  const names = [];
  if (users) {
    for (const [userId, expiresAt] of users) {
      if (expiresAt <= now) { users.delete(userId); continue; }
      names.push(userId === chatId ? '' : (typingNames.get(userId) || ''));
    }
    if (!users.size) typingByChatId.delete(chatId);
  }
  // Online-Status nur bei Personen; laeuft mit der Tipp-Abfrage mit, solange
  // der Chat offen ist. Spaetestens jede Minute frisch von Telegram holen
  let presence = null;
  if (isPersonChat(chatId)) {
    const p = presenceByUser.get(chatId);
    if (!p || now - p.seenAt > PRESENCE_REFRESH_MS) refreshPresence(chatId);
    presence = currentPresence(chatId);
  }
  res.json({ typing: names.length > 0, names: names.filter(Boolean), presence });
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

const senderBackfilled = new Set(); // chatIds
app.get('/api/messages/:chatId', async (req, res) => {
  const { chatId } = req.params;
  const limit = Math.min(Math.max(parseInt(req.query.limit || INITIAL_MSG_LIMIT, 10) || INITIAL_MSG_LIMIT, 1), 200);

  // Pagination: ältere (bereits gecachte) Nachrichten vor `before` — reine
  // Cache-Abfrage ohne Telegram-Roundtrip, fürs Nachladen beim Hochscrollen
  if (req.query.before) {
    const beforeTs = Number(req.query.before);
    const all = messagesByChatId.get(chatId) || [];
    const older = all.filter(m => m.timestamp < beforeTs);
    return res.json(older.slice(-limit));
  }

  // Sprung-Fenster: Nachrichten rund um `around` (für „zu Suchtreffer springen")
  if (req.query.around) {
    const aroundTs = Number(req.query.around);
    const all = messagesByChatId.get(chatId) || [];
    const half = Math.floor(limit / 2);
    let idx = all.findIndex(m => m.timestamp >= aroundTs);
    if (idx === -1) idx = all.length - 1;
    const start = Math.max(0, idx - half);
    const end = Math.min(all.length, idx + half + 1);
    return res.json(all.slice(start, end));
  }

  if (req.query.refresh === '1' && status === 'connected') {
    const prevMsgs = messagesByChatId.get(chatId) || [];
    const savedData = new Map(prevMsgs.map(m => [m.id, { reactions: m.reactions, myReaction: m.myReaction, mediaFile: m.mediaFile || null, videoSize: m.videoSize }]));
    prevMsgs.forEach(m => seenMsgIds.delete(m.id));
    messagesByChatId.delete(chatId);
    if (!await fetchMessages(chatId)) {
      // Abruf gescheitert: bisherigen Verlauf behalten statt den Chat zu leeren
      const arrived = (messagesByChatId.get(chatId) || []).filter(m => !savedData.has(m.id));
      messagesByChatId.set(chatId, prevMsgs.concat(arrived));
      prevMsgs.forEach(m => seenMsgIds.add(m.id));
      return res.status(502).json({ error: 'Telegram not reachable' });
    }
    purgeRecentDeletes(chatId);
    for (const m of (messagesByChatId.get(chatId) || [])) {
      const saved = savedData.get(m.id);
      if (!saved) continue;
      if (!m.myReaction && saved.myReaction) m.myReaction = saved.myReaction;
      if ((!m.reactions || !Object.keys(m.reactions).length) && Object.keys(saved.reactions || {}).length) m.reactions = saved.reactions;
      if (!m.mediaFile && saved.mediaFile) m.mediaFile = saved.mediaFile; // heruntergeladene Videos behalten
      if (!m.videoSize && saved.videoSize) m.videoSize = saved.videoSize;
    }
    return res.json((messagesByChatId.get(chatId) || []).slice(-limit));
  }
  const existing = messagesByChatId.get(chatId) || [];
  if (!messagesByChatId.has(chatId) && status === 'connected') {
    await fetchMessages(chatId);
    purgeRecentDeletes(chatId);
    return res.json((messagesByChatId.get(chatId) || []).slice(-limit));
  }
  // Ältere Cache-Einträge ohne Absender einmal je Start im Hintergrund ergänzen
  if (status === 'connected' && !senderBackfilled.has(chatId) && chatMap.get(chatId)?.chatType === 'group'
      && existing.slice(-100).some(m => !m.fromMe && !m.sender)) {
    senderBackfilled.add(chatId);
    fetchMessages(chatId, Math.min(existing.length, 100)).then(() => purgeRecentDeletes(chatId));
  }
  res.json(existing.slice(-limit));
});

// Volltextsuche über den gesamten gecachten Verlauf eines Chats (neueste zuerst)
app.get('/api/search/:chatId', (req, res) => {
  const { chatId } = req.params;
  const q = (req.query.q || '').toString().trim().toLowerCase();
  if (!q) return res.json([]);
  const all = messagesByChatId.get(chatId) || [];
  const out = [];
  for (let i = all.length - 1; i >= 0 && out.length < 300; i--) {
    const m = all[i];
    if (m.body && m.body.toLowerCase().includes(q)) out.push({ id: m.id, timestamp: m.timestamp });
  }
  res.json(out);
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
    const d = new Date(m.timestamp);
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
    } else if (m.type === 'photo' && m.mediaFile) {
      const fp = `${MEDIA_DIR}/${m.mediaFile}`;
      if (fs.existsSync(fp)) {
        const ext = m.mediaFile.split('.').pop().toLowerCase();
        const mime = ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
        content = `<img src="data:${mime};base64,${fs.readFileSync(fp).toString('base64')}" style="max-width:280px;max-height:280px;border-radius:6px;display:block;">`;
      } else { content = isEs ? 'Foto' : isEn ? 'Photo' : 'Foto'; }
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
    } else if (m.type === 'document' && m.filename) {
      content = `<div style="display:flex;align-items:center;gap:8px"><span style="font-size:22px">📄</span><span style="font-weight:500">${escH(m.filename)}</span></div>`;
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
    } else {
      content = escH(m.body||'').replace(/\n/g,'<br>');
    }
    const sender = m.fromMe ? meLabel : escH(m.sender || chatName);
    return `${sep}<div class="msg ${m.fromMe?'out':'in'}"><div class="bubble"><div class="meta"><span class="sender">${sender}</span><span class="time">${time}</span></div><div class="content">${content}</div></div></div>`;
  }).join('\n');
  const html = `<!DOCTYPE html><html lang="${xl}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat: ${escH(chatName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font:16px/1.45 system-ui,sans-serif;background:#eef2f4;color:#0b2a3f;max-width:860px;margin:0 auto;padding:24px 16px}h1{font-size:24px;line-height:1.2}.export-info{font-size:14px;color:#48606f;margin:4px 0 24px}.day-sep{text-align:center;margin:20px 0 8px;font-size:13px;font-weight:600}.msg{display:flex;margin:8px 0}.msg.out{justify-content:flex-end}.bubble{max-width:78%;padding:9px 14px;border-radius:4px;background:#fff;overflow-wrap:anywhere}.msg.out .bubble{background:#b7dbfd}.meta{display:flex;justify-content:space-between;gap:16px;font-size:13px}.sender{font-weight:600}.time{flex-shrink:0}@media print{body{background:#fff}.bubble{border:1px solid #d5dde2}}</style></head><body><h1>${escH(chatName)}</h1><p class="export-info">${exportedLabel} ${exportDate} &bull; ${msgs.length} ${messagesLabel}</p>${msgsHtml}</body></html>`;
  const fname = `telegram_${chatName.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)}_${new Date().toISOString().slice(0,10)}.html`;
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Disposition',`attachment; filename="${fname}"`);
  res.send(html);
});

app.post('/api/send', async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) return res.status(400).json({ error: 'to und message erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    let entity = peerMap.get(to);
    if (!entity) { await loadDialogs(); entity = peerMap.get(to); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });

    dbg(`Sending message to ${to}: "${message.slice(0,60)}${message.length>60?'…':''}"`);
    const result = await client.sendMessage(entity, { message });
    recordRecentCmd(to, message);
    const msgId = `${to}_${result.id}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      const ts = Date.now();
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push({ id: msgId, from: myId, body: message, timestamp: ts, fromMe: true, ack: 1 });
      if (chatMap.has(to)) { chatMap.get(to).lastMsg = message; chatMap.get(to).lastTime = ts; }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/reply', async (req, res) => {
  const { to, message, replyToTgId } = req.body;
  if (!to || !message) return res.status(400).json({ error: 'to und message erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    let entity = peerMap.get(to);
    if (!entity) { await loadDialogs(); entity = peerMap.get(to); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const result = await client.sendMessage(entity, { message, replyTo: replyToTgId ? Number(replyToTgId) : undefined });
    recordRecentCmd(to, message);
    const msgId = `${to}_${result.id}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      const ts = Date.now();
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push({ id: msgId, from: myId, body: message, timestamp: ts, fromMe: true, ack: 1 });
      if (chatMap.has(to)) { chatMap.get(to).lastMsg = message; chatMap.get(to).lastTime = ts; }
      scheduleSave();
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/forward', async (req, res) => {
  const { msgId, to } = req.body;
  if (!msgId || !to) return res.status(400).json({ error: 'msgId und to erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    // Album: alle IDs mit Komma, in einer Anfrage und aufsteigend, sonst zerfällt es in Einzelbilder
    const ids = msgId.split(',');
    const tgMsgIds = ids.map(id => parseInt(id.split('_').pop(), 10)).sort((a, b) => a - b);
    const fromChatId = ids[0].split('_').slice(0, -1).join('_');
    let fromEntity = peerMap.get(fromChatId);
    if (!fromEntity) { await loadDialogs(); fromEntity = peerMap.get(fromChatId); }
    let toEntity = peerMap.get(to);
    if (!toEntity) { await loadDialogs(); toEntity = peerMap.get(to); }
    if (!fromEntity || !toEntity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    await client.forwardMessages(toEntity, { messages: tgMsgIds, fromPeer: fromEntity });
    try {
      const latest = await client.getMessages(toEntity, { limit: tgMsgIds.length });
      for (const m of [...latest].reverse()) await processMessage(m, to, chatMap.get(to)?.name || to, 'Forward');
    } catch(e) { console.log('[WARN] forward getMessages:', e.message); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/fetch-video', async (req, res) => {
  const { msgId } = req.body;
  if (!msgId) return res.status(400).json({ error: 'msgId required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  const parts = msgId.split('_');
  const tgId = parseInt(parts.pop(), 10);
  const chatId = parts.join('_');
  const msgs = messagesByChatId.get(chatId);
  const storedMsg = msgs?.find(m => m.id === msgId);
  if (!storedMsg) return res.status(404).json({ error: 'Nachricht nicht gefunden' });
  if (storedMsg.mediaFile) return res.json({ success: true, mediaFile: storedMsg.mediaFile });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const tgMsgs = await client.getMessages(entity, { ids: [tgId] });
    if (!tgMsgs?.[0]) return res.status(404).json({ error: 'TG-Nachricht nicht gefunden' });
    const rawTgMsg = tgMsgs[0];
    const fileSize = rawTgMsg.media?.document?.size || 0;
    if (fileSize > VIDEO_MAX_MB * 1024 * 1024) {
      return res.status(413).json({ error: `Video zu groß (${(fileSize/1024/1024).toFixed(1)} MB, max ${VIDEO_MAX_MB} MB)` });
    }
    const mediaFile = await Promise.race([
      downloadMedia(rawTgMsg, msgId),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout nach 25s')), 25000)),
    ]);
    if (!mediaFile) return res.status(500).json({ error: 'Download fehlgeschlagen' });
    storedMsg.mediaFile = mediaFile;
    scheduleSave();
    res.json({ success: true, mediaFile });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/delete-video', deleteRateLimit, (req, res) => {
  const { msgId } = req.body;
  if (!msgId) return res.status(400).json({ error: 'msgId required' });
  const parts = msgId.split('_');
  parts.pop();
  const chatId = parts.join('_');
  const msgs = messagesByChatId.get(chatId);
  const storedMsg = msgs?.find(m => m.id === msgId);
  if (!storedMsg) return res.status(404).json({ error: 'Nachricht nicht gefunden' });
  if (storedMsg.mediaFile) {
    const fp = `${MEDIA_DIR}/${storedMsg.mediaFile}`;
    try { fs.unlinkSync(fp); } catch(e) {}
    storedMsg.mediaFile = null;
    scheduleSave();
  }
  res.json({ success: true });
});

app.post('/api/send-media', upload.single('file'), async (req, res) => {
  const { to, caption } = req.body;
  if (!to || !req.file) return res.status(400).json({ error: 'to und file erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    let entity = peerMap.get(to);
    if (!entity) { await loadDialogs(); entity = peerMap.get(to); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });

    const { originalname, mimetype, buffer } = req.file;
    const isImg = mimetype.startsWith('image/');
    const safeName = originalname.replace(/[^a-zA-Z0-9._-]/g, '_');

    const result = await client.sendFile(entity, {
      file: new CustomFile(safeName, buffer.length, '', buffer),
      caption: caption || '',
      forceDocument: !isImg,
    });

    const msgId = `${to}_${result.id}`;
    if (!seenMsgIds.has(msgId)) {
      seenMsgIds.add(msgId);
      const ts = Date.now();
      let mediaFile = null;
      if (isImg && DOWNLOAD_MEDIA) {
        const fname = `${ts}_${safeName}`;
        const fpath = path.resolve(MEDIA_DIR, fname);
        if (!fpath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) throw new Error('Invalid media path');
        fs.writeFileSync(fpath, buffer);
        mediaFile = fname;
      }
      const msgObj = isImg
        ? { id: msgId, from: myId, body: caption || '', type: 'photo', mediaFile, timestamp: ts, fromMe: true, ack: 1 }
        : { id: msgId, from: myId, body: caption || '', type: 'document', filename: safeName, timestamp: ts, fromMe: true, ack: 1 };
      if (!messagesByChatId.has(to)) messagesByChatId.set(to, []);
      messagesByChatId.get(to).push(msgObj);
      if (chatMap.has(to)) {
        chatMap.get(to).lastMsg = caption || (isImg ? 'Foto' : safeName);
        chatMap.get(to).lastTime = ts;
      }
      scheduleSave();
    }

    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Eigene Storys, Profil, Datenschutz (Oberflaeche: mystatus.js) ────────────
// Telegram-Storys brauchen immer ein Foto oder Video; Text-Storys malt die
// Oberflaeche vorher als Bild. Videos brauchen Laenge und Abmessungen — die
// liest der Browser aus dem Video und schickt sie mit (duration, w, h).
const statusTemplates = require('./status_templates').register(app, {
  upload, deleteRateLimit, file: '/config/status_templates.json', dir: '/config/status_templates',
});

// Map statt Objekt: Schluessel kommen aus der Anfrage, ein Objekt liesse auch
// geerbte Namen wie "constructor" durch
const STORY_PRIVACY = new Map([
  ['contacts', () => [new Api.InputPrivacyValueAllowContacts()]],
  ['all',      () => [new Api.InputPrivacyValueAllowAll()]],
  ['close',    () => [new Api.InputPrivacyValueAllowCloseFriends()]],
]);

// Telegram-Fehlercodes (z. B. STORIES_TOO_MUCH) sind selbst sprechend und
// enthalten keine Interna — alles andere bleibt im Log
function tgErr(res, e, what) {
  const code = e && typeof e.errorMessage === 'string' && /^[A-Z0-9_]+$/.test(e.errorMessage) ? e.errorMessage : null;
  console.warn(`[WARN] ${what}: ${e && e.message}`);
  res.status(500).json({ error: code || `${what} fehlgeschlagen` });
}

app.post('/api/my-status/media', upload.single('file'), async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  let f = req.file;
  if (!f && req.body?.templateFile) f = statusTemplates.readMedia(String(req.body.templateFile));
  if (!f) return res.status(400).json({ error: 'file required' });
  const { originalname, mimetype, buffer } = f;
  const isVideo = /^video\//.test(mimetype || '');
  if (!isVideo && !/^image\//.test(mimetype || '')) return res.status(400).json({ error: 'only image or video allowed' });
  const privacy = STORY_PRIVACY.get(String(req.body?.privacy || '')) || STORY_PRIVACY.get('contacts');
  try {
    const safeName = String(originalname || 'story').replace(/[^a-zA-Z0-9._-]/g, '_');
    const file = await client.uploadFile({ file: new CustomFile(safeName, buffer.length, '', buffer), workers: 1 });
    let media;
    if (isVideo) {
      const duration = Number(req.body?.duration);
      const w = parseInt(req.body?.w, 10), h = parseInt(req.body?.h, 10);
      if (!(duration > 0) || !(w > 0) || !(h > 0)) return res.status(400).json({ error: 'video metadata missing' });
      media = new Api.InputMediaUploadedDocument({
        file, mimeType: mimetype,
        attributes: [new Api.DocumentAttributeVideo({ supportsStreaming: true, duration, w, h })],
      });
    } else {
      media = new Api.InputMediaUploadedPhoto({ file });
    }
    await client.invoke(new Api.stories.SendStory({
      peer: new Api.InputPeerSelf(),
      media,
      caption: typeof req.body?.caption === 'string' ? req.body.caption : '',
      privacyRules: privacy(),
      randomId: generateRandomLong(),
    }));
    console.log(`[INFO] Eigene Story gepostet (${mimetype}, ${Math.round(buffer.length / 1024)} KB)`);
    res.json({ success: true });
  } catch (e) {
    tgErr(res, e, 'Story posten');
  }
});

async function myStories() {
  const r = await client.invoke(new Api.stories.GetPeerStories({ peer: new Api.InputPeerSelf() }));
  return (r.stories?.stories || []).filter(s => s.className === 'StoryItem');
}

app.get('/api/my-status', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const stories = (await myStories()).map(s => ({
      id: s.id,
      date: s.date * 1000,
      expires: s.expireDate * 1000,
      caption: s.caption || '',
      type: s.media?.className === 'MessageMediaDocument' ? 'video' : 'photo',
      views: s.views ? s.views.viewsCount : undefined,
      thumb: true,
    })).sort((a, b) => b.date - a.date);
    res.json({ stories });
  } catch (e) {
    tgErr(res, e, 'Storys laden');
  }
});

// Vorschaubilder der eigenen Storys, kurz im Speicher gehalten
const _storyThumbs = new Map();
app.get('/api/my-status/thumb/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id || status !== 'connected') return res.status(404).end();
  try {
    let buf = _storyThumbs.get(id);
    if (!buf) {
      const s = (await myStories()).find(x => x.id === id);
      if (!s) return res.status(404).end();
      const doc = s.media?.document;
      buf = await client.downloadMedia(s.media, doc ? { thumb: Math.max(0, (doc.thumbs?.length || 1) - 1) } : {});
      if (!buf || !buf.length) return res.status(404).end();
      _storyThumbs.set(id, buf);
      if (_storyThumbs.size > 30) _storyThumbs.delete(_storyThumbs.keys().next().value);
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(buf);
  } catch (e) {
    dbg(`Story-Vorschau ${id}: ${e.message}`);
    res.status(404).end();
  }
});

app.post('/api/my-status/edit', async (req, res) => {
  const id = parseInt(req.body?.id, 10);
  if (!id || typeof req.body?.caption !== 'string') return res.status(400).json({ error: 'id and caption required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    await client.invoke(new Api.stories.EditStory({ peer: new Api.InputPeerSelf(), id, caption: req.body.caption }));
    res.json({ success: true });
  } catch (e) {
    tgErr(res, e, 'Story bearbeiten');
  }
});

app.post('/api/my-status/delete', deleteRateLimit, async (req, res) => {
  const id = parseInt(req.body?.id, 10);
  if (!id) return res.status(400).json({ error: 'id required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    await client.invoke(new Api.stories.DeleteStories({ peer: new Api.InputPeerSelf(), id: [id] }));
    _storyThumbs.delete(id);
    console.log(`[INFO] Eigene Story ${id} gelöscht`);
    res.json({ success: true });
  } catch (e) {
    tgErr(res, e, 'Story löschen');
  }
});

app.get('/api/me', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const me = await client.getMe();
    const full = await client.invoke(new Api.users.GetFullUser({ id: new Api.InputUserSelf() }));
    res.json({
      id: String(me.id), firstName: me.firstName || '', lastName: me.lastName || '',
      username: me.username || '', phone: me.phone || '', premium: !!me.premium,
      about: full.fullUser?.about || '',
    });
  } catch (e) {
    tgErr(res, e, 'Profil laden');
  }
});

app.post('/api/me/profile', async (req, res) => {
  const firstName = String(req.body?.firstName || '').trim().slice(0, 64);
  if (!firstName) return res.status(400).json({ error: 'FIRSTNAME_INVALID' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const me = await client.invoke(new Api.account.UpdateProfile({
      firstName,
      lastName: String(req.body?.lastName || '').trim().slice(0, 64),
      about: String(req.body?.about || '').slice(0, 140),
    }));
    myName = getEntityName(me) || myName;
    console.log('[INFO] Eigenes Profil geändert');
    res.json({ success: true });
  } catch (e) {
    tgErr(res, e, 'Profil speichern');
  }
});

// Datenschutz: je Bereich Alle / Kontakte / Niemand. Ausnahmen (einzelne
// Personen oder Gruppen) bleiben beim Umstellen erhalten.
const PRIVACY_KEYS = new Map([
  ['phone',    () => new Api.InputPrivacyKeyPhoneNumber()],
  ['lastSeen', () => new Api.InputPrivacyKeyStatusTimestamp()],
  ['photo',    () => new Api.InputPrivacyKeyProfilePhoto()],
  ['about',    () => new Api.InputPrivacyKeyAbout()],
  ['forwards', () => new Api.InputPrivacyKeyForwards()],
  ['calls',    () => new Api.InputPrivacyKeyPhoneCall()],
  ['invites',  () => new Api.InputPrivacyKeyChatInvite()],
]);
const EXCEPTION_RULES = ['PrivacyValueAllowUsers', 'PrivacyValueDisallowUsers', 'PrivacyValueAllowChatParticipants',
  'PrivacyValueDisallowChatParticipants', 'PrivacyValueAllowCloseFriends', 'PrivacyValueAllowPremium',
  'PrivacyValueAllowBots', 'PrivacyValueDisallowBots'];

function privacyLevel(rules) {
  const names = rules.map(r => r.className);
  return names.includes('PrivacyValueAllowAll') ? 'all' : names.includes('PrivacyValueAllowContacts') ? 'contacts' : 'nobody';
}

async function getPrivacyRules(key) {
  return (await client.invoke(new Api.account.GetPrivacy({ key: PRIVACY_KEYS.get(key)() }))).rules || [];
}

app.get('/api/privacy', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const items = [];
    for (const key of PRIVACY_KEYS.keys()) {
      const rules = await getPrivacyRules(key);
      items.push({ key, value: privacyLevel(rules), exceptions: rules.filter(r => EXCEPTION_RULES.includes(r.className)).length });
    }
    res.json({ items });
  } catch (e) {
    tgErr(res, e, 'Datenschutz laden');
  }
});

app.post('/api/privacy', async (req, res) => {
  const key = String(req.body?.key || ''), value = req.body?.value;
  if (!PRIVACY_KEYS.has(key) || !['all', 'contacts', 'nobody'].includes(value)) return res.status(400).json({ error: 'key/value invalid' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const old = await getPrivacyRules(key);
    const rules = [];
    const users = async (ids) => Promise.all(ids.map(id => client.getInputEntity(id)));
    for (const r of old) {
      switch (r.className) {
        case 'PrivacyValueAllowUsers': rules.push(new Api.InputPrivacyValueAllowUsers({ users: await users(r.users) })); break;
        case 'PrivacyValueDisallowUsers': rules.push(new Api.InputPrivacyValueDisallowUsers({ users: await users(r.users) })); break;
        case 'PrivacyValueAllowChatParticipants': rules.push(new Api.InputPrivacyValueAllowChatParticipants({ chats: r.chats })); break;
        case 'PrivacyValueDisallowChatParticipants': rules.push(new Api.InputPrivacyValueDisallowChatParticipants({ chats: r.chats })); break;
        case 'PrivacyValueAllowCloseFriends': rules.push(new Api.InputPrivacyValueAllowCloseFriends()); break;
        case 'PrivacyValueAllowPremium': rules.push(new Api.InputPrivacyValueAllowPremium()); break;
        case 'PrivacyValueAllowBots': rules.push(new Api.InputPrivacyValueAllowBots()); break;
        case 'PrivacyValueDisallowBots': rules.push(new Api.InputPrivacyValueDisallowBots()); break;
        default: break;   // Grundregel wird unten neu gesetzt
      }
    }
    rules.push(value === 'all' ? new Api.InputPrivacyValueAllowAll()
      : value === 'contacts' ? new Api.InputPrivacyValueAllowContacts()
      : new Api.InputPrivacyValueDisallowAll());
    await client.invoke(new Api.account.SetPrivacy({ key: PRIVACY_KEYS.get(key)(), rules }));
    console.log(`[INFO] Datenschutz ${key} → ${value}`);
    res.json({ success: true });
  } catch (e) {
    tgErr(res, e, 'Datenschutz speichern');
  }
});

app.delete('/api/messages/:chatId/:msgId', deleteRateLimit, async (req, res) => {
  const { chatId, msgId } = req.params;
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const ids = msgId.split(','); // Album: alle Fotos einer Blase auf einmal
    dbg(`Deleting message ${msgId} in chat ${chatId}`);
    await client.deleteMessages(entity, ids.map(id => parseInt(id.split('_').pop(), 10)), { revoke: true });
    noteDeleted(chatId, ids);
    const msgs = messagesByChatId.get(chatId);
    for (const id of msgs ? ids : []) {
      const idx = msgs.findIndex(m => m.id === id);
      if (idx !== -1) { msgs.splice(idx, 1); seenMsgIds.delete(id); scheduleSave(); }
    }
    // Vorschau in der Chatliste auf die jetzt letzte Nachricht zurücksetzen
    const chat = chatMap.get(chatId);
    if (chat) {
      const last = msgs && msgs[msgs.length - 1];
      chat.lastMsg = last ? (last.body || (last.type === 'photo' ? 'Foto' : '[Medien]')) : '';
      if (last) chat.lastTime = last.timestamp;
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Leert einen Chat dauerhaft (auch auf Telegram-Seite): löscht alle Nachrichten
// außer der neuesten. In Kanälen/Supergruppen ohne Adminrechte nur eigene.
app.post('/api/clear-chat/:chatId', deleteRateLimit, async (req, res) => {
  const { chatId } = req.params;
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const onlyOwn = entity.className === 'Channel' && !entity.creator && !entity.adminRights;
    const ids = [];
    let keepId = 0;
    let offsetId = 0;
    for (;;) {
      const batch = await client.getMessages(entity, { limit: 100, offsetId });
      if (!batch.length) break;
      for (const m of batch) {
        if (!keepId) { keepId = m.id; continue; }
        if (onlyOwn && !m.out) continue;
        ids.push(m.id);
      }
      offsetId = batch[batch.length - 1].id;
      if (batch.length < 100) break;
    }
    dbg(`clear-chat ${chatId}: keep=${keepId} delete=${ids.length} onlyOwn=${onlyOwn}`);
    for (let i = 0; i < ids.length; i += 100) {
      await client.deleteMessages(entity, ids.slice(i, i + 100), { revoke: true });
    }
    const keepKey = `${chatId}_${keepId}`;
    const deleted = new Set(ids.map(id => `${chatId}_${id}`));
    noteDeleted(chatId, deleted);
    const msgs = messagesByChatId.get(chatId);
    if (msgs) {
      const remain = [];
      for (const m of msgs) {
        const gone = onlyOwn ? deleted.has(m.id) : m.id !== keepKey;
        if (!gone) { remain.push(m); continue; }
        seenMsgIds.delete(m.id);
        if (m.mediaFile) {
          const fp = path.resolve(MEDIA_DIR, m.mediaFile);
          if (fp.startsWith(path.resolve(MEDIA_DIR) + path.sep)) { try { fs.unlinkSync(fp); } catch (e) {} }
        }
      }
      messagesByChatId.set(chatId, remain);
      scheduleSave();
    }
    res.json({ success: true, deleted: ids.length, onlyOwn });
  } catch (e) {
    console.error('[ERROR] clear-chat:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// Chat nur aus der Liste des Add-ons entfernen (Telegram bleibt unberührt):
// Eintrag, Nachrichten-Cache und heruntergeladene Medien werden gelöscht
app.post('/api/hide-chat/:chatId', deleteRateLimit, (req, res) => {
  const chatId = String(req.params.chatId || '');
  if (!/^-?[0-9]{1,20}$/.test(chatId)) return res.status(400).json({ error: 'Ungueltige Chat-ID' });
  hiddenChats.add(chatId);
  if (!saveHiddenChats()) return res.status(500).json({ error: 'Speichern fehlgeschlagen' });
  const msgs = messagesByChatId.get(chatId) || [];
  const mediaRoot = path.resolve(MEDIA_DIR) + path.sep;
  for (const m of msgs) {
    seenMsgIds.delete(m.id);
    if (m.mediaFile) {
      const fp = path.resolve(MEDIA_DIR, m.mediaFile);
      if (fp.startsWith(mediaRoot)) { try { fs.unlinkSync(fp); } catch (e) {} }
    }
  }
  messagesByChatId.delete(chatId);
  chatMap.delete(chatId);
  purgeRecentDeletes(chatId);
  if (autoReloadChats.delete(chatId)) {
    try { fs.writeFileSync(AUTO_RELOAD_FILE, JSON.stringify([...autoReloadChats])); } catch (e) {}
  }
  scheduleSave();
  console.log(`[INFO] Chat ${chatId} aus der Liste entfernt (${msgs.length} Nachricht(en) aus dem Cache)`);
  res.json({ success: true, removed: msgs.length });
});

// Auto-Neuladen pro Chat: Zustand serverseitig, damit alle Geräte denselben sehen
let autoReloadChats = new Set();
try {
  if (fs.existsSync(AUTO_RELOAD_FILE)) {
    const arr = JSON.parse(fs.readFileSync(AUTO_RELOAD_FILE, 'utf8'));
    if (Array.isArray(arr)) autoReloadChats = new Set(arr.map(String));
  }
} catch (e) { console.warn('[WARN] auto_reload.json nicht lesbar'); }

app.get('/api/auto-reload', (req, res) => {
  res.json({ chats: [...autoReloadChats] });
});

app.post('/api/auto-reload/:chatId', mutatingRateLimit, (req, res) => {
  const chatId = String(req.params.chatId || '');
  if (!/^-?[0-9]{1,20}$/.test(chatId)) return res.status(400).json({ error: 'Ungueltige Chat-ID' });
  const on = req.body?.on === true;
  if (on) autoReloadChats.add(chatId); else autoReloadChats.delete(chatId);
  try { fs.writeFileSync(AUTO_RELOAD_FILE, JSON.stringify([...autoReloadChats])); }
  catch (e) { return res.status(500).json({ error: 'Speichern fehlgeschlagen' }); }
  res.json({ chats: [...autoReloadChats] });
});

// Eigene Befehle pro Chat: angeheftete (vom Nutzer gepflegt) und zuletzt
// gesendete (automatisch). Serverseitig, damit alle Geräte dieselben sehen
const RECENT_CMD_MAX = 20;
const customCmds = new Map(); // chatId -> { pinned: [{ text, desc, insert }], recent: [text] }
const isChatId = id => /^-?[0-9]{1,20}$/.test(id);
function cleanCmdText(s) {
  if (typeof s !== 'string') return '';
  s = s.trim();
  return s.length > 1 && s.length <= 300 && s.startsWith('/') && !s.includes('\n') ? s : '';
}
function sanitizePinned(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const p of arr.slice(0, 100)) {
    const text = cleanCmdText(p?.text);
    if (!text || out.some(o => o.text === text)) continue;
    out.push({ text, desc: typeof p.desc === 'string' ? p.desc.trim().slice(0, 100) : '', insert: p.insert === true });
  }
  return out;
}
function sanitizeRecent(arr) {
  return Array.isArray(arr) ? [...new Set(arr.map(cleanCmdText).filter(Boolean))].slice(0, RECENT_CMD_MAX) : [];
}
try {
  if (fs.existsSync(CUSTOM_CMD_FILE)) {
    const obj = JSON.parse(fs.readFileSync(CUSTOM_CMD_FILE, 'utf8')) || {};
    for (const [k, v] of Object.entries(obj)) {
      if (isChatId(k) && v && typeof v === 'object') customCmds.set(k, { pinned: sanitizePinned(v.pinned), recent: sanitizeRecent(v.recent) });
    }
  }
} catch (e) { console.warn('[WARN] custom_commands.json nicht lesbar'); }
function saveCustomCmds() {
  try { fs.writeFileSync(CUSTOM_CMD_FILE, JSON.stringify(Object.fromEntries(customCmds))); return true; }
  catch (e) { console.warn('[WARN] custom_commands.json nicht schreibbar'); return false; }
}
function cmdEntry(chatId) {
  let entry = customCmds.get(chatId);
  if (!entry) { entry = { pinned: [], recent: [] }; customCmds.set(chatId, entry); }
  return entry;
}
// Gesendeten Befehl im Verlauf nach vorne holen (auch aus der Telegram-App)
function recordRecentCmd(chatId, message) {
  const text = cleanCmdText(message);
  if (!text || !isChatId(String(chatId))) return;
  const entry = cmdEntry(String(chatId));
  entry.recent = [text, ...entry.recent.filter(r => r !== text)].slice(0, RECENT_CMD_MAX);
  saveCustomCmds();
}

app.get('/api/custom-commands/:chatId', (req, res) => {
  const chatId = String(req.params.chatId || '');
  if (!isChatId(chatId)) return res.status(400).json({ error: 'Ungueltige Chat-ID' });
  if (!customCmds.has(chatId)) {
    // Erstaufruf: Verlauf aus den bereits geladenen eigenen Nachrichten vorbelegen
    const own = (messagesByChatId.get(chatId) || []).filter(m => m.fromMe).sort((a, b) => b.timestamp - a.timestamp);
    const recent = sanitizeRecent(own.map(m => m.body));
    if (!recent.length) return res.json({ pinned: [], recent: [] });
    cmdEntry(chatId).recent = recent;
    saveCustomCmds();
  }
  res.json(customCmds.get(chatId));
});

app.put('/api/custom-commands/:chatId/pinned', mutatingRateLimit, (req, res) => {
  const chatId = String(req.params.chatId || '');
  if (!isChatId(chatId)) return res.status(400).json({ error: 'Ungueltige Chat-ID' });
  const entry = cmdEntry(chatId);
  entry.pinned = sanitizePinned(req.body?.pinned);
  if (!saveCustomCmds()) return res.status(500).json({ error: 'Speichern fehlgeschlagen' });
  res.json(entry);
});

app.post('/api/custom-commands/:chatId/recent/remove', mutatingRateLimit, (req, res) => {
  const chatId = String(req.params.chatId || '');
  if (!isChatId(chatId)) return res.status(400).json({ error: 'Ungueltige Chat-ID' });
  const entry = cmdEntry(chatId);
  const text = String(req.body?.text || '');
  entry.recent = entry.recent.filter(r => r !== text);
  if (!saveCustomCmds()) return res.status(500).json({ error: 'Speichern fehlgeschlagen' });
  res.json(entry);
});

app.post('/api/react', async (req, res) => {
  const { msgId, reaction } = req.body;
  if (!msgId) return res.status(400).json({ error: 'msgId erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  try {
    const parts = msgId.split('_');
    const rawId = parseInt(parts[parts.length - 1], 10);
    const chatId = parts.slice(0, -1).join('_');
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const reactionList = reaction ? [new Api.ReactionEmoji({ emoticon: reaction })] : [];
    await client.invoke(new Api.messages.SendReaction({ peer: entity, msgId: rawId, reaction: reactionList }));
    const msgs = messagesByChatId.get(chatId);
    if (msgs) {
      const msg = msgs.find(m => m.id === msgId);
      if (msg) {
        if (!msg.reactions) msg.reactions = {};
        const prev = msg.myReaction;
        if (prev) { msg.reactions[prev] = Math.max(0, (msg.reactions[prev] || 1) - 1); if (!msg.reactions[prev]) delete msg.reactions[prev]; }
        msg.myReaction = reaction || null;
        if (reaction) msg.reactions[reaction] = (msg.reactions[reaction] || 0) + 1;
        scheduleSave();
      }
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Inline-Button einer Bot-Nachricht drücken (Callback an den Bot)
app.post('/api/bot-callback', mutatingRateLimit, async (req, res) => {
  const { msgId } = req.body || {};
  const row = parseInt(req.body?.row, 10), col = parseInt(req.body?.col, 10);
  if (!msgId || !Number.isInteger(row) || !Number.isInteger(col)) return res.status(400).json({ error: 'msgId, row, col erforderlich' });
  if (status !== 'connected') return res.status(503).json({ error: 'Nicht verbunden' });
  const parts = String(msgId).split('_');
  const rawId = parseInt(parts[parts.length - 1], 10);
  const chatId = parts.slice(0, -1).join('_');
  const stored = messagesByChatId.get(chatId)?.find(m => m.id === msgId);
  const btn = stored?.buttons?.[row]?.[col];
  if (!btn || btn.kind !== 'callback') return res.status(404).json({ error: 'Button nicht gefunden' });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Chat nicht gefunden' });
    const answer = await client.invoke(new Api.messages.GetBotCallbackAnswer({
      peer: entity, msgId: rawId, data: Buffer.from(btn.data || '', 'base64'),
    }));
    dbg(`bot-callback: ${msgId} [${row},${col}] "${btn.text}" → alert=${!!answer?.alert} msg="${answer?.message || ''}"`);
    res.json({ success: true, message: answer?.message || '', alert: !!answer?.alert, url: answer?.url || '' });
  } catch (e) {
    // Bots, die den Callback nicht beantworten, liefern nach einigen Sekunden
    // BOT_RESPONSE_TIMEOUT — die Aktion selbst ist dann trotzdem angekommen.
    if (/BOT_RESPONSE_TIMEOUT/.test(e.message || '')) return res.json({ success: true, message: '' });
    console.error('[ERROR] bot-callback:', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/reactions/:chatId', (req, res) => {
  const msgs = messagesByChatId.get(req.params.chatId) || [];
  const result = {};
  for (const m of msgs) {
    if ((m.reactions && Object.keys(m.reactions).length) || m.myReaction) {
      result[m.id] = { reactions: m.reactions || {}, myReaction: m.myReaction || null };
    }
  }
  res.json(result);
});

// Summe der Ungelesen-Zaehler fuers Messenger Portal; Bots zaehlen nicht mit,
// wenn sie auch keine Benachrichtigung ausloesen
function totalUnread() {
  let n = 0;
  for (const c of chatMap.values()) if (c.unread > 0 && !(HA_NOTIFY_SKIP_BOTS && c.isBot) && !mutedChats.has(c.id)) n += c.unread;
  return n;
}

app.get('/api/last-received', (req, res) => {
  const { chat: chatId } = req.query;
  if (chatId) {
    const msgs = (messagesByChatId.get(chatId) || []).filter(m => !m.fromMe && !m.deleted);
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
      preview: last.body || (last.type === 'photo' ? 'Foto' : last.type === 'video' ? 'Video' : last.type === 'voice' ? 'Sprachnachricht' : '[Medien]'),
    });
  }
  res.json(lastReceivedMsg ? { ...lastReceivedMsg, seq: receivedSeq, unread: totalUnread() } : null);
});

app.post('/api/logout', async (req, res) => {
  res.json({ success: true });
  try { await client.destroy(); } catch (e) {}
  [SESSION_FILE, CHATS_FILE, MESSAGES_FILE].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} });
  chatMap.clear(); messagesByChatId.clear(); seenMsgIds.clear(); peerMap.clear();
  myId = ''; myName = ''; codeResolver = null; passwordResolver = null;
  status = 'starting'; lastError = '';
  setTimeout(startClient, 1000);
});

setInterval(loadDialogs, 60000);

// ── Keep-alive: erkennt silent TCP-Drops und reconnectet automatisch ──────────
let _reconnecting = false;
setInterval(async () => {
  if (status !== 'connected' || _reconnecting) return;
  try {
    await Promise.race([
      client.getMe(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('ping timeout')), 10000)),
    ]);
    _logSilent('INFO', `teleproto Keep-alive OK — connected chats=${chatMap.size} msgs=${[...messagesByChatId.values()].reduce((s,a)=>s+a.length,0)}`);
  } catch (e) {
    if (status !== 'connected') return; // zwischenzeitlich geändert
    console.warn('[WARN] Keep-alive fehlgeschlagen (%s) — reconnecting…', e.message);
    _reconnecting = true;
    status = 'starting';
    try { await client.disconnect(); } catch (_) {}
    try {
      await client.connect();
      const me = await client.getMe();
      myId   = String(me.id);
      myName = getEntityName(me);
      status = 'connected';
      _reconnecting = false;
      console.log('[INFO] Reconnected als %s', myName);
      await loadDialogs();
    } catch (err) {
      console.error('[ERROR] Reconnect fehlgeschlagen: %s', err.message);
      status = 'error';
      lastError = err.message;
      _reconnecting = false;
    }
  }
}, 30000);

// ── Auto-Retry: Netzwerk-Aussetzer (ENETUNREACH …) selbst heilen ─────────────
const RETRY_BASE_MS = 15000;
const RETRY_MAX_MS  = 300000;
const NET_ERR_RE = /ENETUNREACH|EHOSTUNREACH|ENETDOWN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|EPIPE|timeout|timed out|socket|not connected|disconnect/i;
let _retryDelay  = RETRY_BASE_MS;
let _nextRetryAt = 0;

setInterval(async () => {
  if (status === 'connected') { _retryDelay = RETRY_BASE_MS; _nextRetryAt = 0; return; }
  if (status !== 'error' || _reconnecting) return;
  if (codeResolver || passwordResolver) return;
  // Auth-/Konfigfehler nicht endlos wiederholen — nur Netzwerkprobleme
  if (!NET_ERR_RE.test(lastError || '')) return;
  if (Date.now() < _nextRetryAt) return;

  _reconnecting = true;
  console.warn('[WARN] Auto-Retry nach Netzwerkfehler (%s) …', lastError);
  status = 'starting';
  try { await client.disconnect(); } catch (_) {}
  try { await startClient(); } finally { _reconnecting = false; }

  if (status === 'connected') {
    _retryDelay = RETRY_BASE_MS; _nextRetryAt = 0;
    console.log('[INFO] Auto-Retry erfolgreich');
  } else {
    _nextRetryAt = Date.now() + _retryDelay;
    console.warn('[WARN] Auto-Retry fehlgeschlagen — nächster Versuch in %ss', Math.round(_retryDelay / 1000));
    _retryDelay = Math.min(_retryDelay * 2, RETRY_MAX_MS);
  }
}, 10000);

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

function enforceMediaLimit() {
  const limitBytes = MEDIA_MAX_MB * 1024 * 1024;
  const targetBytes = limitBytes * 0.8; // auf 80% des Limits zurückschneiden
  let current = 0;
  let files = [];
  try {
    for (const f of fs.readdirSync(MEDIA_DIR)) {
      const fp = `${MEDIA_DIR}/${f}`;
      try {
        const st = fs.statSync(fp);
        files.push({ fp, size: st.size, mtime: st.mtimeMs });
        current += st.size;
      } catch(e) {}
    }
  } catch(e) { return; }
  if (current <= limitBytes) return;
  // Älteste zuerst löschen
  files.sort((a, b) => a.mtime - b.mtime);
  let freed = 0;
  for (const f of files) {
    if (current - freed <= targetBytes) break;
    try { fs.unlinkSync(f.fp); freed += f.size; console.log(`[INFO] Media-Limit: gelöscht ${f.fp} (${(f.size/1024/1024).toFixed(1)} MB)`); } catch(e) {}
  }
  console.log(`[INFO] Media-Limit: ${(freed/1024/1024).toFixed(1)} MB freigegeben (Limit: ${MEDIA_MAX_MB} MB)`);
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
        const fp = `${MEDIA_DIR}/${f}`;
        try { freed += fs.statSync(fp).size; fs.unlinkSync(fp); count++; } catch(e) {}
      }
    }
    res.json({ deleted: count, freedMb: (freed / (1024 * 1024)).toFixed(1) });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/media/:filename', (req, res) => {
  const { filename } = req.params;
  if (!/^[\w.-]+$/.test(filename)) return res.status(400).end();
  const filePath = path.resolve(MEDIA_DIR, filename);
  if (!filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return res.status(400).end();
  if (!fs.existsSync(filePath)) return res.status(404).end();
  const ext = filename.split('.').pop();
  const mime = ext==='webp'?'image/webp':ext==='png'?'image/png':ext==='ogg'?'audio/ogg':ext==='mp4'?'video/mp4':ext==='webm'?'video/webm':ext==='ogv'?'video/ogg':'image/jpeg';
  res.setHeader('Content-Type', mime);
  // Dateiname leitet sich aus der stabilen Message-ID ab → Inhalt ändert sich nie
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.sendFile(filePath);
});

// ── Avatar + Kontaktinfo ──────────────────────────────────────────────────────

const tgAvatarCache   = new Map(); // chatId → { buf: Buffer|null, ts: number }
const tgAvatarPending = new Map(); // chatId → Promise

app.get('/api/avatar/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  const cached = tgAvatarCache.get(chatId);
  if (cached !== undefined && Date.now() - cached.ts < 3600000) {
    if (!cached.buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(cached.buf);
  }
  if (status !== 'connected') return res.status(503).end();
  if (tgAvatarPending.has(chatId)) {
    try {
      const buf = await tgAvatarPending.get(chatId);
      if (!buf) return res.status(404).end();
      res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(buf);
    } catch { return res.status(404).end(); }
  }
  const promise = (async () => {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) throw new Error('not found');
    const buf = await client.downloadProfilePhoto(entity, { isBig: false });
    return (buf && buf.length) ? buf : null;
  })();
  tgAvatarPending.set(chatId, promise);
  promise.then(() => tgAvatarPending.delete(chatId), () => tgAvatarPending.delete(chatId));
  try {
    const buf = await promise;
    tgAvatarCache.set(chatId, { buf: buf || null, ts: Date.now() });
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch(e) {
    tgAvatarCache.set(chatId, { buf: null, ts: Date.now() });
    res.status(404).end();
  }
});

// Bot-Befehle (/start, /help …) eines Chats — bei Bots direkt, in Gruppen von
// allen Bots der Gruppe. Kurz gecacht, weil sich die Liste selten ändert.
const BOT_CMD_TTL = 10 * 60 * 1000;
const botCommandsCache = new Map(); // chatId -> { at, commands }

async function fetchBotCommands(entity) {
  let infos = [];
  if (entity.className === 'User') {
    if (!entity.bot) return [];
    const full = await client.invoke(new Api.users.GetFullUser({ id: entity }));
    if (full.fullUser?.botInfo) infos = [full.fullUser.botInfo];
  } else if (entity.className === 'Channel') {
    const full = await client.invoke(new Api.channels.GetFullChannel({ channel: entity }));
    infos = full.fullChat?.botInfo || [];
  } else if (entity.className === 'Chat') {
    const full = await client.invoke(new Api.messages.GetFullChat({ chatId: entity.id }));
    infos = full.fullChat?.botInfo || [];
  }
  const seen = new Set();
  const commands = [];
  for (const info of infos) {
    for (const c of (info.commands || [])) {
      if (!c.command || seen.has(c.command)) continue;
      seen.add(c.command);
      commands.push({ command: c.command, description: c.description || '' });
    }
  }
  return commands;
}

app.get('/api/bot-commands/:chatId', async (req, res) => {
  const chatId = String(req.params.chatId);
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  const cached = botCommandsCache.get(chatId);
  if (cached && Date.now() - cached.at < BOT_CMD_TTL) return res.json({ commands: cached.commands });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.json({ commands: [] });
    const commands = await fetchBotCommands(entity);
    botCommandsCache.set(chatId, { at: Date.now(), commands });
    res.json({ commands });
  } catch (e) {
    dbg(`bot-commands ${chatId}: ${e.message}`);
    res.json({ commands: [] });
  }
});

app.get('/api/contact/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    let entity = peerMap.get(chatId);
    if (!entity) { await loadDialogs(); entity = peerMap.get(chatId); }
    if (!entity) return res.status(404).json({ error: 'Not found' });
    let bio = '';
    try {
      if (entity.className === 'User') {
        const full = await client.invoke(new Api.users.GetFullUser({ id: entity }));
        bio = full.fullUser?.about || '';
      } else if (entity.className === 'Channel' || entity.className === 'Chat') {
        const full = await client.invoke(new Api.channels.GetFullChannel({ channel: entity })).catch(() => null);
        bio = full?.fullChat?.about || '';
      }
    } catch(e) {}
    const picBuf = await client.downloadProfilePhoto(entity, { isBig: false }).catch(() => null);
    const name = entity.firstName ? [entity.firstName, entity.lastName].filter(Boolean).join(' ') : (entity.title || chatId);
    res.json({
      id: chatId,
      name,
      firstName: entity.firstName || '',
      lastName: entity.lastName || '',
      username: entity.username || '',
      phone: entity.phone || '',
      about: bio,
      hasProfilePic: !!(picBuf && picBuf.length),
      chatType: entity.className === 'Channel' ? (entity.megagroup ? 'group' : 'channel') : entity.className === 'Chat' ? 'group' : 'private',
    });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ── UI ────────────────────────────────────────────────────────────────────────

// Muss vor der Seiten-Route stehen: die leitet alles ausser / und /api um
app.get('/mystatus.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(MYSTATUS_JS);
});

app.get('/fonts/:file', (req, res) => {
  if (!/^figtree-latin(-ext)?\.woff2$/.test(req.params.file)) return res.status(404).end();
  res.sendFile(req.params.file, { root: path.join(__dirname, 'fonts'), maxAge: '30d', immutable: true });
});

app.get('/{*splat}', (req, res) => {
  if (req.path !== '/' && !req.path.startsWith('/api')) return res.redirect(req.baseUrl + '/');
  res.send(getHtml());
});

const _ic = (p) => '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const _SVG = {
  volume:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volumeOff: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  moon:      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  sun:       '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  disk:      '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;flex-shrink:0"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  imageOn:   '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  imageOff:  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  copy:      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  eyeOff:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  trash:     '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  chevUp:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
  chevDown:  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevLeft:  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  download:  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  search:    '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  refresh:   '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  x:         '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  smile:     '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  paperclip: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  globe:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  doc:       '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  fwd:       '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>',
  send: '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>',
  users: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  megaphone: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>',
  bot: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>',
  wifiOff: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/></svg>',
  clock: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  chat:     _ic('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'),
  story:    _ic('<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="9" stroke-dasharray="11 3.1"/>'),
  more:     _ic('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
  info:     _ic('<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>'),
  logout:   _ic('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  repeat:   _ic('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
  listChecks: _ic('<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>'),
  arrowTop: _ic('<path d="M5 3h14"/><path d="m18 13-6-6-6 6"/><path d="M12 7v14"/>'),
  arrowDown: _ic('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
  check:    _ic('<path d="M19 7 10 16l-5-5"/>'),
  checks:   _ic('<path d="M17 6 7.5 16 3 11.5M21.5 9.5 14 17l-1.5-1.5"/>'),
  plus:     _ic('<path d="M12 5v14M5 12h14"/>'),
  slash:    _ic('<path d="M15 4 9 20"/>'),
  star:     _ic('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>'),
  starOn:   _ic('<path fill="currentColor" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>'),
  history:  _ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>'),
  pencil:   _ic('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>'),
  ext:      _ic('<path d="M7 7h10v10M7 17 17 7"/>'),
  reply:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
};

// Status-Editor der Oberflaeche (mystatus.js, identisch im Signal-Add-on)
const MYSTATUS_JS = fs.readFileSync(path.join(__dirname, 'mystatus.js'), 'utf8');
const MYSTATUS_V = crypto.createHash('sha1').update(MYSTATUS_JS).digest('hex').slice(0, 10);
const MS_CFG = {
  name: 'Telegram', accent: '#2aabee', caption: true, captionMax: 200, video: true, videoMaxSec: 60,
  storyPrivacy: true, liveEdit: true, liveDelete: true, privacy: true,
  profile: { fields: ['firstName', 'lastName', 'about'], aboutMax: 140 },
};

function getHtml() {
  return `<!DOCTYPE html>
<html lang="de" class="${DARK_MODE ? 'dark' : 'light'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>Telegram</title>
<style>
@font-face { font-family: Figtree; font-weight: 400 700; font-display: swap; src: url("fonts/figtree-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: Figtree; font-weight: 400 700; font-display: swap; src: url("fonts/figtree-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }

/* ── Add-on-Farbe: nur dieser Block unterscheidet WhatsApp, Telegram und Signal ── */
:root     { --app: #2aabee; --app-ink: #0b2a3f; --app-on: #fff; --app-on-ink: #0b2a3f; --cta: #2aabee; --cta-ink: #0b2a3f; --app-text: #0b669c; }
html.dark { --app: #2b5278; --app-ink: #fff; --app-on: #e9eff4; --app-on-ink: #0b2a3f; --cta: #2aabee; --cta-ink: #0b2a3f; --app-text: #7fcdf6; }

/* ── Gemeinsame Farben ── */
:root { --ground: #eef2f4; --surface: #fff; --fill: #eef2f4; --fill-2: #dde5e9; --line: #d5dde2; --edge: #7c919e; --ink: #0b2a3f; --ink-2: #48606f; --danger: #c2301c; --danger-ink: #fff; --danger-soft: #fbe3df; --warn: #ffe2ad; --warn-ink: #5a3600; --mark: #ffd23c; --mark-ink: #0b2a3f; --layer: 0 8px 24px rgba(11,42,63,0.2); --mix: #fff; --mine-mix: 45%; --row-mix: 28%; color-scheme: light; }
html.dark { --ground: #0d1a22; --surface: #13242f; --fill: #1c3240; --fill-2: #274252; --line: #223845; --edge: #6d8796; --ink: #eaf1f4; --ink-2: #a5b8c3; --danger: #ff8a76; --danger-ink: #2b0904; --danger-soft: #4a211c; --warn: #4d3710; --warn-ink: #ffe2ad; --layer: 0 8px 24px rgba(0,0,0,0.45); --mix: #13242f; --mine-mix: 34%; --row-mix: 20%; color-scheme: dark; }

/* Nachtblau aus Telegram */
html.dark { --ground: #0e1621; --surface: #17212b; --fill: #242f3d; --fill-2: #314052; --line: #2b3a4a; --edge: #71869a; --mix: #17212b; }

/* ── Chatfarben: Kontaktfarben aus Telegram Desktop (colors.palette, historyPeer*UserpicBg); avatarColor() vergibt 1–8 je Name ── */
[data-c="1"] { --c: #ff845e; } [data-c="2"] { --c: #9ad164; } [data-c="3"] { --c: #e5ca77; } [data-c="4"] { --c: #5caffa; }
[data-c="5"] { --c: #b694f9; } [data-c="6"] { --c: #ff8aac; } [data-c="7"] { --c: #5bcbe3; } [data-c="8"] { --c: #febb5b; }
[data-c] { --on-c: #0b2a3f; }
[data-c] { --head: var(--c); --head-ink: var(--on-c); --mine: color-mix(in srgb, var(--c) var(--mine-mix), var(--mix)); --row: color-mix(in srgb, var(--c) var(--row-mix), var(--mix)); --s1: color-mix(in srgb, var(--c) 80%, #fff); --s2: color-mix(in srgb, var(--c) 62%, #fff); --s3: color-mix(in srgb, var(--c) 44%, #fff); --s4: color-mix(in srgb, var(--c) 26%, #fff); }
html.dark [data-c] { --head: color-mix(in srgb, var(--c) 26%, var(--mix)); --head-ink: var(--ink); --s1: color-mix(in srgb, var(--c) 42%, var(--mix)); --s2: color-mix(in srgb, var(--c) 58%, var(--mix)); --s3: color-mix(in srgb, var(--c) 76%, var(--mix)); --s4: var(--c); }

/* ── Grundlagen ── Schriftgrößen: 13, 14, 16, 20, 24 ── */
* { box-sizing: border-box; margin: 0; padding: 0; }
html { scrollbar-color: var(--edge) transparent; scrollbar-width: thin; accent-color: var(--cta); -webkit-text-size-adjust: 100%; }
body { font: 400 16px/1.45 Figtree, system-ui, sans-serif; background: var(--ground); color: var(--ink); height: var(--app-height, 100dvh); display: flex; flex-direction: column; overflow: hidden; -webkit-font-smoothing: antialiased; -webkit-tap-highlight-color: transparent; }
button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: 0.5; }
h1, h2 { line-height: 1.2; text-wrap: balance; }
svg { flex-shrink: 0; display: block; }
::selection { background: var(--mark); color: var(--mark-ink); }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.btn, .icon-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-shrink: 0; min-height: 44px; border: 0; border-radius: 4px; background: var(--fill); color: var(--ink); font-size: 14px; font-weight: 600; transition: background-color 0.15s ease, color 0.15s ease; }
.btn { padding: 0 16px; }
.icon-btn { width: 44px; background: none; }
.btn svg, .icon-btn svg { width: 20px; height: 20px; }
.btn:hover:not(:disabled), .icon-btn:hover:not(:disabled) { background: var(--fill-2); }
.btn.primary { background: var(--cta); color: var(--cta-ink); }
.btn.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--cta) 86%, var(--ink)); }
.btn.danger { background: var(--danger); color: var(--danger-ink); }
.btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger) 86%, var(--ink)); }
.btn.danger-quiet { color: var(--danger); background: none; }
.btn.danger-quiet:hover:not(:disabled) { background: var(--danger-soft); }
.btn.plate { background: var(--surface); }
.btn.plate:hover:not(:disabled), .btn.plate.active { background: var(--ink); color: var(--surface); }
input[type=text], textarea, select { width: 100%; min-height: 44px; padding: 10px 14px; border: 0; border-radius: 4px; background: var(--fill); font-size: 16px; }
select { text-overflow: ellipsis; }
input::placeholder, textarea::placeholder { color: var(--ink-2); opacity: 1; }
input[type=text]:focus, textarea:focus, select:focus { outline: 2px solid var(--ink); outline-offset: -2px; }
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
.avatar { position: relative; width: 48px; height: 48px; flex-shrink: 0; border: 0; border-radius: 4px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: var(--c, var(--fill-2)); color: var(--on-c, var(--ink)); font-size: 16px; font-weight: 600; user-select: none; }
.avatar img { position: absolute; inset: 3px; width: calc(100% - 6px); height: calc(100% - 6px); object-fit: cover; border-radius: 2px; display: block; }

/* ── Aufbau: Leiste, Liste, Chat ── */
#main { flex: 1; min-height: 0; display: flex; }
.rail { width: 88px; flex-shrink: 0; flex-direction: column; gap: 8px; padding: 16px 8px; background: var(--app); color: var(--app-ink); overflow-y: auto; scrollbar-width: none; }
.rail button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 60px; flex-shrink: 0; border: 0; border-radius: 4px; background: none; font-size: 13px; font-weight: 500; line-height: 1.2; transition: background-color 0.15s ease; }
.rail button svg { width: 22px; height: 22px; }
.rail button:hover { background: color-mix(in srgb, var(--app-ink) 16%, transparent); }
.rail button.active { background: var(--app-on); color: var(--app-on-ink); font-weight: 600; }
.rail button:focus-visible { outline-color: var(--app-ink); outline-offset: -3px; }
.rail button.active:focus-visible { outline-color: var(--app-on-ink); }
.rail #app-menu-btn { margin-top: auto; }
#sidebar { width: 376px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column; background: var(--surface); }
#sidebar-header { padding: 20px 20px 12px; flex-shrink: 0; }
#sidebar-header h1 { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
#search-wrap { position: relative; margin-top: 12px; }
#search-input { padding: 0 48px 0 44px; }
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

/* ── Chat ── */
#chat-panel { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; position: relative; }
#chat-header { position: relative; flex-shrink: 0; height: 80px; padding: 0 24px; align-items: center; gap: 14px; background: var(--head, var(--surface)); color: var(--head-ink, var(--ink)); overflow: hidden; }
#chat-header .stripes { position: absolute; top: 0; right: 0; height: 100%; }
#ch-info { margin-right: 56px; } /* lange Namen enden vor den Streifen */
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
#ch-info { flex: 1; min-width: 0; }
#ch-name { font-size: 20px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ch-sub { font-size: 14px; font-variant-numeric: tabular-nums; }
#ch-sub:empty { display: none; }
.ch-actions { position: relative; display: flex; gap: 8px; }
#msg-search-bar { display: none; align-items: center; gap: 4px; padding: 8px 24px; background: var(--surface); flex-shrink: 0; }
#msg-search-bar.open { display: flex; }
#msg-search-input { flex: 1; min-width: 0; }
#msg-search-count { min-width: 64px; font-size: 14px; color: var(--ink-2); text-align: center; font-variant-numeric: tabular-nums; }
#msg-search-nav { display: flex; align-items: center; }
#no-chat-wrap { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px; color: var(--ink-2); text-align: center; }
.bands { display: flex; height: 96px; border-radius: 4px; overflow: hidden; }
.bands i { width: 24px; background: var(--c); }
#messages { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 20px 32px; flex-direction: column; gap: 8px; }
#messages > :first-child { margin-top: auto; }
.day-sep { align-self: center; margin: 12px 0 4px; padding: 4px 12px; border-radius: 4px; background: var(--fill-2); font-size: 13px; font-weight: 600; }
.empty-msg { margin: auto; color: var(--ink-2); }
.bubble-row { width: 100%; display: flex; flex-direction: column; align-items: flex-start; }
.bubble-row.out { align-items: flex-end; }
.bubble-row-inner { position: relative; max-width: min(560px, 78%); min-width: 0; }
.bubble { max-width: 100%; padding: 9px 14px; border-radius: 4px; background: var(--surface); overflow-wrap: anywhere; }
.bubble::after { content: ''; display: block; clear: both; }
.bubble-row.out .bubble { background: var(--mine, var(--fill-2)); }
.bubble a { color: inherit; text-underline-offset: 2px; text-decoration-thickness: 1px; }
.bubble a:hover { text-decoration-thickness: 2px; }
.bubble-time { float: right; display: inline-flex; align-items: center; gap: 4px; margin: 4px 0 0 14px; font-size: 13px; color: color-mix(in srgb, var(--ink) 88%, transparent); white-space: nowrap; font-variant-numeric: tabular-nums; }
.msg-ack { display: inline-flex; border-radius: 2px; }
.msg-ack svg, .msg-pending svg { width: 16px; height: 16px; }
.ack-3 { background: var(--ink); color: var(--surface); padding: 0 1px; }
.bubble-row.pending .bubble { opacity: 0.6; }
.bubble-row.pending .msg-acts { display: none; }
.quoted-block { margin: 0 -6px 8px; padding: 8px 10px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 9%, transparent); overflow: hidden; }
.quoted-sender, .bubble-sender { font-size: 13px; font-weight: 600; }
.bubble-sender { margin-bottom: 2px; }
.photo-bubble .bubble-sender { margin: 4px 8px 6px; }
.quoted-text { font-size: 14px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bubble audio { display: block; width: 280px; max-width: 100%; }
.bubble-text-btn { border: 0; background: none; min-height: 32px; font-weight: 600; text-align: left; text-decoration: underline; text-underline-offset: 2px; }
.video-row { display: flex; align-items: flex-end; gap: 4px; }
.video-row video { display: block; max-width: min(280px, 100%); max-height: 360px; min-width: 0; border-radius: 2px; }
.video-row .icon-btn:hover { color: var(--danger); background: var(--danger-soft); }
.bubble-doc { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px; margin: -2px -6px 0; border-radius: 2px; }
.bubble a.bubble-doc { text-decoration: none; }
.bubble-doc.doc-link { cursor: pointer; }
.bubble-doc.doc-link:hover { background: color-mix(in srgb, var(--ink) 9%, transparent); }
.doc-info { flex: 1; min-width: 0; }
.doc-name { display: block; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.doc-hint { display: block; font-size: 13px; }
.photo-bubble { padding: 4px; max-width: 320px; }
.photo-bubble .msg-img { display: block; width: 100%; height: auto; max-height: 360px; object-fit: cover; border-radius: 2px; cursor: zoom-in; }
.photo-bubble .quoted-block { margin: 0 0 4px; }
.photo-bubble .photo-caption, .photo-bubble .photo-placeholder { padding: 6px 8px 0; margin: 0; }
.photo-bubble .bubble-time { margin: 4px 6px 2px; }
.photo-placeholder { display: none; }
body.hide-photos .msg-img, body.hide-photos video { display: none !important; }
body.hide-photos .photo-placeholder { display: inline-block; }
.msg-highlight { outline: 2px solid var(--mark); }
.msg-highlight-active { outline: 4px solid var(--mark); background: var(--mark) !important; color: var(--mark-ink); }

/* Aktionen neben der Nachricht: erscheinen bei Zeiger, Antippen oder Tastaturfokus */
.msg-acts { position: absolute; top: 50%; left: 100%; padding: 0 4px; transform: translateY(-50%); z-index: 2; display: flex; opacity: 0; pointer-events: none; transition: opacity 0.12s ease; }
.bubble-row.out .msg-acts { left: auto; right: 100%; }
.bubble-row-inner:hover .msg-acts, .msg-acts:focus-within { opacity: 1; pointer-events: auto; }
.msg-acts .icon-btn { width: 36px; min-height: 36px; color: var(--ink-2); }
.msg-acts .icon-btn:hover { color: var(--ink); }
.msg-acts.off, #messages.delete-mode .msg-acts { display: none; }
.reactions-bar { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.reaction-badge { display: inline-flex; align-items: center; min-height: 28px; padding: 0 8px; border: 1px solid transparent; border-radius: 4px; background: var(--surface); font-size: 14px; cursor: pointer; user-select: none; }
.reaction-badge.own { border-color: var(--ink); font-weight: 600; }
.reaction-badge:hover { background: var(--fill-2); }
#messages.delete-mode .bubble-row { cursor: pointer; }
#messages.delete-mode .bubble { pointer-events: none; }
.bubble-row.selected .bubble { outline: 3px solid var(--danger); background: var(--danger-soft) !important; }
.scroll-anchor { position: relative; z-index: 3; }
#scroll-down { display: none; position: absolute; right: 24px; bottom: 16px; background: var(--surface); box-shadow: var(--layer); }
#scroll-down.show { display: inline-flex; }

/* ── Eingabe ── */
#reply-bar, #attach-bar { display: none; align-items: center; gap: 12px; padding: 8px 12px 0 24px; background: var(--surface); flex-shrink: 0; }
#reply-bar.active, #attach-bar.active { display: flex; }
.reply-bar-content { flex: 1; min-width: 0; padding: 8px 12px; border-radius: 4px; background: var(--mine, var(--fill)); }
#reply-bar-sender, #attach-name { font-size: 14px; font-weight: 600; }
#reply-bar-text, #attach-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
#reply-bar-text { font-size: 14px; }
#input-bar, #select-bar { position: relative; flex-shrink: 0; align-items: flex-end; gap: 8px; padding: 16px 24px; background: var(--surface); }
#msg-input { flex: 1; min-width: 0; min-height: 48px; max-height: 144px; padding: 12px 16px; resize: none; line-height: 1.5; }
#input-bar > .icon-btn, #send-btn { min-height: 48px; }
#input-bar > .icon-btn { width: 48px; }
#input-bar > .icon-btn svg { width: 24px; height: 24px; }
#send-btn { padding: 0 20px; font-size: 16px; }
#select-bar { display: none; align-items: center; }
#select-count { flex: 1; font-weight: 600; }
body.selecting #input-bar { display: none !important; }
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

/* ── Ebenen: Menüs, Reaktionen ── */
.menu { position: fixed; inset: auto; width: max-content; min-width: 260px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow-y: auto; padding: 8px; border: 0; border-radius: 4px; background: var(--surface); color: var(--ink); box-shadow: var(--layer); }
.menu button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 8px 12px; border: 0; border-radius: 4px; background: none; font-size: 16px; text-align: left; }
.menu button svg { width: 20px; height: 20px; }
.menu button:hover { background: var(--fill); }
.menu button:focus-visible { outline-offset: -2px; }
.menu button.on { font-weight: 600; }
.menu button.danger { color: var(--danger); }
.menu button.danger:hover { background: var(--danger-soft); }
.menu hr { margin: 8px 12px; border: 0; border-top: 1px solid var(--line); }
.menu-note { display: flex; align-items: center; gap: 8px; padding: 8px 12px; font-size: 14px; color: var(--ink-2); white-space: pre-line; }
.menu-value { margin-left: auto; padding-left: 24px; font-size: 14px; font-weight: 600; }
#reaction-picker { position: fixed; z-index: 300; gap: 2px; padding: 4px; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); }
#reaction-picker button { width: 44px; height: 44px; border: 0; border-radius: 4px; background: none; font-size: 24px; line-height: 1; }
#reaction-picker button:hover { background: var(--fill-2); }

/* ── Dialoge: ein Aufbau für alle (Kopf, Inhalt, Fuß) ── */
.dlg { margin: auto; width: min(480px, calc(100vw - 32px)); max-width: none; max-height: none; border: 0; border-radius: 4px; background: var(--surface); color: var(--ink); overflow: hidden; }
.dlg.wide { width: min(820px, calc(100vw - 32px)); }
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
.dlg-foot .note { flex: 1 1 120px; }
.dlg-foot .push { margin-right: auto; }
.note { font-size: 14px; color: var(--ink-2); }
.field { display: flex; flex-direction: column; gap: 6px; }
.field-row { display: flex; gap: 8px; }
.field-row > input { flex: 1; min-width: 0; }
.label { font-size: 14px; font-weight: 600; }
#ask { width: min(420px, calc(100vw - 32px)); }
#ask .dlg-body { padding-top: 28px; }
#ask-text { white-space: pre-line; overflow-wrap: anywhere; }
#ask .dlg-foot { justify-content: flex-end; }

/* Kontaktinfo */
#contact-modal .avatar { width: 96px; height: 96px; font-size: 24px; }
.contact-top { display: flex; align-items: center; gap: 20px; }
.contact-top > div:last-child { min-width: 0; overflow-wrap: anywhere; }
.contact-modal-number { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
.contact-modal-about:empty, .contact-modal-stats { display: none; }
.contact-modal-stats.has-items { display: block; }
.contact-modal-stats { font-size: 14px; }

/* Weiterleiten */
.fwd-chat-item { display: flex; align-items: center; gap: 12px; min-height: 56px; margin: 0 -12px; padding: 8px 12px; border-radius: 4px; cursor: pointer; }
.fwd-chat-item:hover { background: var(--fill); }
.fwd-chat-item .avatar { width: 40px; height: 40px; font-size: 14px; }
.fwd-chat-item > div:last-child { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }

textarea { min-height: 88px; resize: vertical; }
#lightbox { margin: auto; max-width: none; max-height: none; border: 0; background: none; cursor: zoom-out; }
#lightbox img { display: block; max-width: 94vw; max-height: 92vh; object-fit: contain; border-radius: 4px; }

/* ── Start, Anmeldung, Verbindung ── */
.overlay { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px; background: var(--ground); text-align: center; overflow-y: auto; }
.overlay .stripes { height: 72px; border-radius: 4px; overflow: hidden; }
.overlay .stripes i { width: 32px; animation: stripe-run 1.6s ease-in-out infinite; }
.overlay .stripes i:nth-child(1) { background: #2aabee; }
.overlay .stripes i:nth-child(2) { background: #5bcbe3; animation-delay: 0.16s; }
.overlay .stripes i:nth-child(3) { background: #9ad164; animation-delay: 0.32s; }
.overlay .stripes i:nth-child(4) { background: #febb5b; animation-delay: 0.48s; }
@keyframes stripe-run { 0%, 60%, 100% { transform: none; } 30% { transform: translateY(-50%); } }
#offline-banner { flex-shrink: 0; padding: 12px 24px; background: var(--warn); color: var(--warn-ink); font-size: 14px; }
#offline-banner { display: none; align-items: center; gap: 12px; position: relative; z-index: 101; }
#offline-banner b { font-weight: 700; }
#offline-banner .btn { margin-left: auto; }

/* ── Nur Telegram: Kopfzeile, Formatierung, Bot-Knöpfe, Befehle, Anmeldung, Story ── */
#ch-avatar { cursor: pointer; }
.avatar > svg { width: 22px; height: 22px; }
#contact-modal .avatar > svg { width: 40px; height: 40px; }
#ch-presence, #ch-stats, #ch-typing { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ch-typing, #ch-presence:empty, #ch-presence:not(:empty) ~ #ch-stats, #chat-header.typing :is(#ch-presence, #ch-stats) { display: none; }
#chat-header.typing #ch-typing { display: block; font-weight: 600; }
#ch-presence.is-online::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; background: currentColor; }
.typing-dots span { animation: typing-dot 1.2s infinite; }
.typing-dots span:nth-child(2) { animation-delay: .2s; }
.typing-dots span:nth-child(3) { animation-delay: .4s; }
@keyframes typing-dot { 0%, 60%, 100% { opacity: .25; } 30% { opacity: 1; } }
#reaction-picker { display: none; }
#messages { overflow-x: hidden; }
svg { stroke-width: 1.75; }
.filter-tab { white-space: nowrap; }
#chat-filter button { padding: 0 10px; }
.spinner { width: 32px; height: 32px; margin: auto; border: 3px solid var(--cta); border-top-color: transparent; border-radius: 50%; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
#messages { transition: opacity 0.15s ease; }
#messages.loading { opacity: 0.45; }
.menu button.busy svg { animation: spin .7s linear infinite; }
.menu button > span:not(.menu-value) { min-width: 0; }
.menu small { display: block; font-size: 13px; line-height: 1.35; color: var(--ink-2); }
.menu-note b { font-size: 16px; color: var(--ink); overflow-wrap: anywhere; }

.doc-name { white-space: normal; overflow-wrap: anywhere; }
.album { display: grid; grid-template-columns: repeat(2, minmax(0, 148px)); gap: 4px; }
.album > * { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 2px; }
.album .msg-img { cursor: zoom-in; }
.album-gap { display: grid; place-items: center; background: color-mix(in srgb, var(--ink) 9%, transparent); }
.media-note { margin-top: 6px; }
.code-block { margin: 6px 0; border-radius: 2px; background: color-mix(in srgb, var(--ink) 9%, transparent); overflow: hidden; }
.code-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 12px 0; font-size: 13px; font-weight: 600; }
.code-copy { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; border: 0; background: none; font-weight: 600; }
.code-copy:hover { text-decoration: underline; text-underline-offset: 2px; }
.code-block pre { padding: 4px 12px 10px; overflow-x: auto; white-space: pre; overflow-wrap: normal; }
.code-block pre, .code-inline { font: 14px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.code-inline { padding: 1px 5px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 9%, transparent); cursor: copy; }
.code-inline:hover, .code-inline.copied { background: color-mix(in srgb, var(--ink) 20%, transparent); }
.tg-quote { margin: 6px 0; padding: 6px 10px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 9%, transparent); }
.tg-spoiler { border-radius: 2px; background: currentColor; cursor: pointer; transition: background-color .2s; }
.tg-spoiler.revealed { background: color-mix(in srgb, var(--ink) 9%, transparent); }
.msg-highlight, .msg-highlight-active { outline: none; border-radius: 2px; background: color-mix(in srgb, var(--mark) 60%, transparent); color: inherit; }
.msg-highlight-active { outline: 2px solid var(--mark); background: var(--mark) !important; color: var(--mark-ink); }
.bot-kb { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; min-width: min(300px, 74vw); }
.bot-kb-row { display: flex; gap: 4px; }
.bot-kb-btn { flex: 1; min-width: 0; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 10px; border: 0; border-radius: 4px; background: var(--mine, var(--fill-2)); font-size: 14px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; transition: background-color .15s ease; }
.bot-kb-btn svg { width: 16px; height: 16px; }
.bot-kb-btn:hover { background: color-mix(in srgb, var(--ink) 12%, var(--mine, var(--fill-2))); }
.bot-kb-btn.busy { opacity: .5; cursor: progress; }
.bot-kb-btn.disabled { opacity: .5; cursor: not-allowed; }
.bubble-row.deleting { pointer-events: none; }
#messages.delete-mode :is(.bot-kb, .reactions-bar) { pointer-events: none; }
.attach-box { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 4px; background: var(--mine, var(--fill)); }
.attach-box svg { width: 20px; height: 20px; }
#cmd-toggle:not(.has-cmds) { color: var(--ink-2); }
#cmd-list { display: none; position: absolute; left: 24px; bottom: calc(100% + 8px); width: min(560px, calc(100% - 48px)); max-height: min(340px, 50vh); overflow-y: auto; padding: 8px; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); z-index: 21; }
#cmd-list.open { display: block; }
.cmd-item { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 4px 4px 4px 12px; border-radius: 4px; cursor: pointer; }
.cmd-item:hover, .cmd-item.active { background: var(--fill); }
.cmd-kind { width: 20px; color: var(--ink-2); }
.cmd-kind svg, .cmd-item .icon-btn svg { width: 18px; height: 18px; }
.cmd-name { max-width: 60%; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cmd-desc { flex: 1; min-width: 0; font-size: 14px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cmd-item .icon-btn { width: 36px; min-height: 36px; color: var(--ink-2); }
.cmd-check { display: flex; gap: 12px; align-items: flex-start; font-size: 14px; cursor: pointer; }
.cmd-check input { width: 20px; height: 20px; flex-shrink: 0; }
.cmd-error, .auth-error { font-size: 14px; font-weight: 600; color: var(--danger); }
.cmd-error:empty { display: none; }
.auth-error { display: none; }
#fwd-chat-list { min-height: 160px; max-height: 50vh; overflow-y: auto; padding: 0 12px; margin: 0 -12px; }
.fwd-chat-item { width: calc(100% + 24px); border: 0; background: none; text-align: left; }
.contact-modal-stats { display: block; color: var(--ink-2); }
:is(#contact-modal-sub, #contact-modal-number, #contact-modal-about, #contact-modal-stats):empty { display: none; }
.list-empty { padding: 32px 20px; color: var(--ink-2); font-size: 14px; text-align: center; }
.login { display: flex; flex-direction: column; align-items: stretch; gap: 16px; width: min(420px, 100%); border-radius: 4px; background: var(--surface); text-align: left; overflow: hidden; }
.login-head { display: flex; align-items: center; gap: 16px; padding: 20px 28px; background: #2aabee; color: #0b2a3f; }
.login-head svg { width: 32px; height: 32px; }
.login-head h2 { font-size: 20px; font-weight: 700; }
.login-body { display: flex; flex-direction: column; gap: 16px; padding: 8px 28px 28px; }
.login-body p { overflow-wrap: anywhere; }
.login-body input { width: 100%; min-height: 52px; padding: 10px 14px; border: 0; border-radius: 4px; background: var(--fill); font-size: 20px; font-variant-numeric: tabular-nums; }
.login-body input:focus { outline: 2px solid var(--ink); outline-offset: -2px; }

.rail #mys-open { gap: 4px; }

/* Story-Seite: mystatus.js ist mit dem Signal-Add-on gleich und bleibt unverändert */
html:root body #mys-modal { --bg: var(--surface); --fg: var(--ink); --mut: var(--ink-2); --bd: var(--line); --in: var(--fill); --acc: var(--cta); background: rgba(6,24,36,0.62); }
#mys-modal .mys-box { width: min(480px, calc(100vw - 32px)); border-radius: 4px; font: 400 16px/1.45 Figtree, system-ui, sans-serif; }
#mys-modal .mys-head { min-height: 64px; padding: 8px 12px 8px 24px; border: 0; background: var(--app); color: var(--app-ink); }
#mys-modal .mys-head h3 { font-size: 20px; }
#mys-modal .mys-x { width: 44px; height: 44px; border-radius: 4px; color: inherit; }
#mys-modal .mys-x:hover { background: color-mix(in srgb, currentColor 16%, transparent); }
#mys-modal .mys-body { gap: 16px; padding: 20px 24px; }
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
#mys-modal .mys-sw { width: 36px; height: 36px; }
#mys-modal :is(.mys-sw, .mys-font, .mys-item, .mys-thumb, .mys-prev, .mys-media, .mys-msg) { border-radius: 4px; }
#mys-modal .mys-item { border: 0; background: var(--fill); padding: 8px; }
#mys-modal .mys-ico { min-width: 40px; height: 40px; border-radius: 4px; }
#mys-modal .mys-ico:hover { background: var(--fill-2); }
#mys-modal .mys-actions { padding: 12px 24px 20px; border: 0; }

/* ── Handy: Liste oder Chat, Leiste unten ── */

@media (max-width: 1023px) {
  #sidebar { width: 320px; }
  #chat-header { padding: 0 16px; }
  #chat-header .stripes i { width: 30px; }
  #ch-info { margin-right: 0; }
  #messages { padding: 16px; }
  #input-bar, #select-bar { padding: 12px 16px; }
  #emoji-picker { left: 16px; width: calc(100% - 32px); max-width: 440px; }
  .ch-actions .btn { width: 44px; padding: 0; }
  .ch-actions .btn span, #send-btn span { display: none; }
  #send-btn { width: 48px; padding: 0; }
}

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
  #ch-sub { font-size: 13px; }
  #msg-search-bar { padding: 8px 4px 8px 12px; }
  #msg-search-count { min-width: 48px; }
  .bubble-row-inner { max-width: 86%; }
  .msg-acts { top: auto; bottom: calc(100% - 6px); left: 0; padding: 0; transform: none; border-radius: 4px; background: var(--surface); box-shadow: var(--layer); }
  .bubble-row.out .msg-acts { right: 0; }
  .msg-acts .icon-btn { width: 44px; min-height: 44px; }
  #scroll-down { right: 12px; bottom: 12px; }
  #input-bar { gap: 0; padding: 8px 8px calc(8px + env(safe-area-inset-bottom)) 4px; }
  #input-bar > .icon-btn { width: 44px; }
  #send-btn { margin-left: 8px; }
  #select-bar { padding-bottom: calc(12px + env(safe-area-inset-bottom)); }
  #reply-bar, #attach-bar { padding: 8px 4px 0 12px; }
  #emoji-picker { left: 8px; width: calc(100% - 16px); }
  .dlg, .dlg.wide { width: 100%; margin: auto 0 0; border-radius: 4px 4px 0 0; }
  #ask { width: calc(100% - 32px); margin: auto; border-radius: 4px; }
  .dlg-head { padding-left: 16px; }
  .dlg-body { padding: 16px; }
  .dlg-foot { padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); }
  #offline-banner { padding: 10px 16px; }
}

@media (max-width: 400px) {
  .rail button { font-size: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
/* Platz für die drei Aktionsknöpfe neben der Blase */
@media (min-width: 769px) { .bubble-row-inner { max-width: min(560px, 78%, calc(100% - 116px)); } }
@media (min-width: 769px) and (max-width: 1023px), (max-width: 370px) { #chat-filter button { padding: 0 7px; } }
@media (max-width: 1023px) { #cmd-list { left: 16px; width: calc(100% - 32px); } }
@media (max-width: 768px) {
  #cmd-list { left: 8px; width: calc(100% - 16px); }
  #input-bar > .icon-btn { width: 40px; }
  .rail #mys-open { gap: 2px; }
  #mys-modal .mys-box { width: 100vw; border-radius: 0; }
  #mys-modal .mys-actions { flex-wrap: wrap; padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
}
</style>
</head>
<body>

<div id="overlay-spinner" class="overlay">
  <div class="stripes" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <p id="spinner-text" role="status" data-i18n="spinnerConnect">Verbinde mit Telegram…</p>
</div>

<div id="overlay-code" class="overlay" style="display:none">
  <form class="login" onsubmit="event.preventDefault();submitCode()">
    <div class="login-head">${_SVG.send}<h2><label for="code-input" data-i18n="codeTitle">Code eingeben</label></h2></div>
    <div class="login-body">
      <p data-i18n="codeInstr">Telegram hat einen Code an deine App oder per SMS gesendet.</p>
      <input id="code-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="12345">
      <div class="auth-error" id="code-error" role="alert"></div>
      <button class="btn primary" data-i18n="btnConfirm">Bestätigen</button>
    </div>
  </form>
</div>

<div id="overlay-password" class="overlay" style="display:none">
  <form class="login" onsubmit="event.preventDefault();submitPassword()">
    <div class="login-head">${_SVG.send}<h2><label for="pw-input" data-i18n="pwTitle">2-Faktor-Passwort</label></h2></div>
    <div class="login-body">
      <p data-i18n="pwInstr">Dein Konto ist durch ein Cloud-Passwort geschützt.</p>
      <input id="pw-input" type="password" autocomplete="current-password" placeholder="Passwort" data-i18n-pl="pwPlaceholder">
      <div class="auth-error" id="pw-error" role="alert"></div>
      <button class="btn primary" data-i18n="btnConfirm">Bestätigen</button>
    </div>
  </form>
</div>

<div id="overlay-error" class="overlay" style="display:none">
  <div class="login">
    <div class="login-head">${_SVG.send}<h2 data-i18n="overlayErrorTitle">Fehler</h2></div>
    <div class="login-body">
      <p id="error-text" role="alert"></p>
      <button class="btn primary" onclick="reconnect()" data-i18n="btnReconnect">Erneut verbinden</button>
    </div>
  </div>
</div>

<div id="offline-banner" role="status">
  ${_SVG.wifiOff}
  <div><b data-i18n="offlineTitle">Verbindung unterbrochen</b> <span data-i18n="offlineSub">Stelle Verbindung wieder her…</span></div>
  <button class="btn" onclick="window.location.reload()" data-i18n="offlineReload">Neu laden</button>
</div>

<div id="main">
  <nav id="topbar" class="rail" aria-label="Telegram">
    <button class="active" aria-current="page" onclick="closeChat()">${_SVG.chat}<span data-i18n="navChats">Chats</span></button>
    <button id="mys-open" onclick="msOpenMyStatus()">${_SVG.story}<span data-i18n="navStory">Story</span></button>
    <button id="app-menu-btn" popovertarget="app-menu">${_SVG.more}<span data-i18n="navMore">Mehr</span></button>
  </nav>

  <div id="sidebar">
    <div id="sidebar-header">
      <h1 ondblclick="tgConsoleToggle()" data-i18n="navChats" data-i18n-title="consoleHint">Chats</h1>
      <div id="search-wrap">
        <span id="search-ico">${_SVG.search}</span>
        <input id="search-input" type="text" enterkeyhint="search" placeholder="Suchen…" data-i18n-pl="searchPlaceholder" oninput="filterChats()">
        <button id="search-clear" class="icon-btn" onclick="clearChatSearch()" data-i18n-title="searchClear">${_SVG.x}</button>
      </div>
      <div id="chat-filter" class="tabs">
        <button class="filter-tab active" data-filter="all" onclick="setFilter('all')" data-i18n="filterAll">Alle</button>
        <button class="filter-tab" data-filter="private" onclick="setFilter('private')" data-i18n="filterPrivate">Privat</button>
        <button class="filter-tab" data-filter="group" onclick="setFilter('group')" data-i18n="filterGroups">Gruppen</button>
        <button class="filter-tab" data-filter="channel" onclick="setFilter('channel')" data-i18n="filterChannels">Kanäle</button>
        <button class="filter-tab" data-filter="bot" onclick="setFilter('bot')" data-i18n="filterBots">Bots</button>
      </div>
    </div>
    <div id="chat-list"></div>
  </div>

  <div id="chat-panel">
    <div id="no-chat-wrap">
      <div class="bands" aria-hidden="true"><i data-c="4"></i><i data-c="7"></i><i data-c="2"></i><i data-c="3"></i><i data-c="8"></i><i data-c="1"></i><i data-c="6"></i><i data-c="5"></i></div>
      <p data-i18n="noChatSelected">Wähle einen Chat aus der Liste</p>
    </div>
    <div id="chat-header" style="display:none">
      <div class="stripes" id="ch-stripes" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <button id="back-btn" class="icon-btn" onclick="closeChat()" data-i18n-title="btnBack">${_SVG.chevLeft}</button>
      <button class="avatar" id="ch-avatar" onclick="openSelectedContact()" data-i18n-title="actInfo"></button>
      <div id="ch-info">
        <div id="ch-name"></div>
        <div id="ch-sub">
          <div id="ch-presence"></div>
          <div id="ch-stats"></div>
          <div id="ch-typing"><span id="ch-typing-text"></span><span class="typing-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></div>
        </div>
      </div>
      <div class="ch-actions">
        <button id="msg-search-btn" class="btn plate" onclick="toggleMsgSearch()" data-i18n-title="msgSearchTitle">${_SVG.search}<span data-i18n="actSearch">Suchen</span></button>
        <button id="chat-menu-btn" class="btn plate" popovertarget="chat-menu" data-i18n-title="navMore">${_SVG.more}<span data-i18n="navMore">Mehr</span></button>
      </div>
    </div>
    <div id="msg-search-bar">
      <input id="msg-search-input" type="text" placeholder="Nachrichten durchsuchen…" data-i18n-pl="msgSearchPlaceholder" oninput="onMsgSearchInput()" onkeydown="if(event.key==='Enter'){stepMsgSearch(event.shiftKey?-1:1);}if(event.key==='Escape'){closeMsgSearch();}">
      <span id="msg-search-count" role="status"></span>
      <div id="msg-search-nav">
        <button class="icon-btn" onclick="stepMsgSearch(1)" data-i18n-title="searchPrev">${_SVG.chevUp}</button>
        <button class="icon-btn" onclick="stepMsgSearch(-1)" data-i18n-title="searchNext">${_SVG.chevDown}</button>
      </div>
      <button id="msg-search-close" class="icon-btn" onclick="closeMsgSearch()" data-i18n-title="btnClose">${_SVG.x}</button>
    </div>
    <div id="messages" style="display:none"></div>
    <div class="scroll-anchor"><button id="scroll-down" class="icon-btn" onclick="scrollMsgs('bottom')" data-i18n-title="btnScrollDown">${_SVG.arrowDown}</button></div>
    <div id="reply-bar">
      <div class="reply-bar-content">
        <div id="reply-bar-sender"></div>
        <div id="reply-bar-text"></div>
      </div>
      <button id="reply-close" class="icon-btn" onclick="clearReply()" data-i18n-title="cmdCancel">${_SVG.x}</button>
    </div>
    <div id="attach-bar">
      <div class="attach-box">${_SVG.paperclip}<span id="attach-name"></span></div>
      <button class="icon-btn" onclick="clearAttach()" data-i18n-title="attachRemove">${_SVG.x}</button>
    </div>
    <div id="input-bar" style="display:none">
      <div id="emoji-picker">
        <input id="emoji-search" type="text" data-i18n-pl="emojiSearch" placeholder="Suchen…" oninput="onEmojiSearch(this.value)">
        <div id="emoji-tabs"></div>
        <div class="emoji-grid" id="emoji-grid"></div>
      </div>
      <div id="cmd-list"></div>
      <input type="file" id="file-input" style="display:none" onchange="onFileSelected(this)">
      <button id="attach-btn" class="icon-btn" onclick="document.getElementById('file-input').click()" data-i18n-title="attachTitle">${_SVG.plus}</button>
      <button id="emoji-toggle" class="icon-btn" onclick="toggleEmojiPicker(event)" data-i18n-title="emojiTitle">${_SVG.smile}</button>
      <button id="cmd-toggle" class="icon-btn" onclick="toggleCmdList(event)" data-i18n-title="cmdTitle">${_SVG.slash}</button>
      <textarea id="msg-input" rows="1" placeholder="Nachricht…" data-i18n-pl="msgPlaceholder" onkeydown="handleKey(event)" oninput="autoResize(this);onCmdInput()"></textarea>
      <button id="send-btn" class="btn primary" onclick="sendMsg()" data-i18n-title="btnSend">${_SVG.send}<span data-i18n="btnSend">Senden</span></button>
    </div>
    <div id="select-bar">
      <span id="select-count" role="status"></span>
      <button class="btn" onclick="exitDeleteMode()" data-i18n="cmdCancel">Abbrechen</button>
      <button id="select-delete" class="btn danger" onclick="confirmDeleteSelected()">${_SVG.trash}<span data-i18n="btnDelete">Löschen</span></button>
    </div>
  </div>
</div>

<div id="app-menu" class="menu" popover>
  <div class="menu-note"><b id="my-name"></b></div>
  <button id="theme-btn" data-keep onclick="toggleTheme()"></button>
  <button id="lang-btn" data-keep onclick="switchLang()"></button>
  ${DOWNLOAD_MEDIA ? `<button id="photo-toggle" data-keep onclick="togglePhotos()"></button>` : ''}
  <button id="refresh-all-btn" data-keep onclick="refreshAllChats()">${_SVG.refresh}<span data-i18n="btnReloadAll">Alle Chats nachladen</span></button>
  <hr>
  <div class="menu-note" id="storage-info"></div>
  <hr>
  ${DOWNLOAD_MEDIA ? `<button class="danger" onclick="cleanupMedia()">${_SVG.trash}<span data-i18n="cleanupTitle">Verwaiste Mediendateien löschen</span></button>` : ''}
  <button class="danger" id="logout-btn" onclick="confirmLogout()">${_SVG.logout}<span data-i18n="btnLogout">Abmelden</span></button>
</div>

<div id="chat-menu" class="menu" popover>
  <button onclick="openSelectedContact()">${_SVG.info}<span data-i18n="actInfo">Info</span></button>
  <button id="chat-mute-btn" onclick="toggleChatMute()"></button>
  <button id="refresh-btn" onclick="refreshChat()">${_SVG.refresh}<span data-i18n="btnReload">Chat neu laden</span></button>
  <button id="auto-reload-btn" data-keep onclick="toggleAutoReload()"></button>
  <button onclick="scrollMsgs('top')">${_SVG.arrowTop}<span data-i18n="btnScrollUp">Nach oben</span></button>
  <button id="export-btn" onclick="exportChat()">${_SVG.download}<span data-i18n="ttExport">Chat als HTML exportieren</span></button>
  <hr>
  <button id="hide-chat-btn" class="danger" onclick="hideChat()">${_SVG.eyeOff}<span><span data-i18n="hideChat">Aus Liste entfernen</span><small data-i18n="hideNote">Nur hier, in Telegram bleibt der Chat</small></span></button>
  <button id="delete-mode-btn" class="danger" onclick="enterDeleteMode()">${_SVG.listChecks}<span><span data-i18n="deleteMode">Nachrichten zum Löschen auswählen</span><small data-i18n="deletesInTg">Löscht auch in Telegram</small></span></button>
  <button id="clear-chat-btn" class="danger" onclick="clearChat()">${_SVG.trash}<span><span data-i18n="clearChat">Chat leeren</span><small data-i18n="clearNote">Löscht auch in Telegram alles außer der letzten Nachricht</small></span></button>
</div>

<dialog id="ask" class="dlg" aria-labelledby="ask-text">
  <form method="dialog" class="dlg-box">
    <div class="dlg-body"><p id="ask-text"></p></div>
    <div class="dlg-foot">
      <button class="btn" id="ask-no" value="" data-i18n="cmdCancel">Abbrechen</button>
      <button class="btn primary" id="ask-yes" value="ok"></button>
    </div>
  </form>
</dialog>

<dialog id="contact-modal" class="dlg" aria-labelledby="contact-modal-name" onclick="if(event.target===this)closeContactModal()">
  <div class="dlg-box">
    <div class="dlg-head">
      <h2 id="contact-modal-name"></h2>
      <button class="icon-btn" onclick="closeContactModal()" data-i18n-title="btnClose">${_SVG.x}</button>
    </div>
    <div class="dlg-body">
      <div class="contact-top">
        <div class="avatar" id="contact-modal-pic"></div>
        <div>
          <div class="contact-modal-number" id="contact-modal-sub"></div>
          <div class="contact-modal-number" id="contact-modal-number"></div>
          <div class="contact-modal-stats" id="contact-modal-stats"></div>
        </div>
      </div>
      <p class="contact-modal-about" id="contact-modal-about"></p>
    </div>
  </div>
</dialog>

<dialog id="cmd-modal" class="dlg" aria-labelledby="cmd-modal-title" onclick="if(event.target===this)closeCmdDialog()">
  <div class="dlg-box">
    <div class="dlg-head">
      <h2 id="cmd-modal-title"></h2>
      <button class="icon-btn" onclick="closeCmdDialog()" data-i18n-title="btnClose">${_SVG.x}</button>
    </div>
    <div class="dlg-body">
      <label class="field"><span class="label" data-i18n="cmdFieldText">Befehl (Parameter erlaubt)</span><input type="text" id="cmd-f-text" maxlength="300" placeholder="/befehl parameter" data-i18n-pl="cmdPlaceholder" onkeydown="cmdDialogKey(event)"></label>
      <label class="field"><span class="label" data-i18n="cmdFieldDesc">Beschreibung</span><input type="text" id="cmd-f-desc" maxlength="100" onkeydown="cmdDialogKey(event)"></label>
      <label class="cmd-check"><input type="checkbox" id="cmd-f-insert"><span data-i18n="cmdFieldInsert">Nur ins Eingabefeld einfügen, nicht sofort senden</span></label>
      <div class="cmd-error" id="cmd-f-error" role="alert"></div>
    </div>
    <div class="dlg-foot">
      <button class="btn danger-quiet push" id="cmd-f-del" onclick="deleteCmdDialog()" data-i18n="btnDelete">Löschen</button>
      <button class="btn" style="margin-left:auto" onclick="closeCmdDialog()" data-i18n="cmdCancel">Abbrechen</button>
      <button class="btn primary" onclick="saveCmdDialog()" data-i18n="cmdSave">Speichern</button>
    </div>
  </div>
</dialog>

<dialog id="fwd-modal" class="dlg" aria-labelledby="fwd-title" onclick="if(event.target===this)closeFwdModal()">
  <div class="dlg-box">
    <div class="dlg-head">
      <h2 id="fwd-title" data-i18n="fwdTitle">Weiterleiten an…</h2>
      <button class="icon-btn" onclick="closeFwdModal()" data-i18n-title="btnClose">${_SVG.x}</button>
    </div>
    <div class="dlg-body">
      <input type="text" id="fwd-search" placeholder="Chat suchen" data-i18n-pl="fwdSearch" oninput="filterFwdChats()">
      <div id="fwd-chat-list"></div>
    </div>
  </div>
</dialog>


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
    spinnerConnect: 'Verbinde mit Telegram…', spinnerLogout: 'Melde ab…',
    codeTitle: 'Code eingeben',
    codeInstr: 'Telegram hat einen Code an deine App oder per SMS gesendet.',
    pwTitle: '2-Faktor-Passwort', pwInstr: 'Dein Konto ist durch ein Cloud-Passwort geschützt.',
    btnConfirm: 'Bestätigen', overlayErrorTitle: 'Fehler', btnReconnect: 'Erneut verbinden',
    unknownError: 'Unbekannter Fehler',
    
    copyCode: 'Code kopieren', copied: 'Kopiert',
    videoDownload: 'Video herunterladen', videoTooBig: 'Video zu groß (höchstens ${VIDEO_MAX_MB} MB)',
    cleanupTitle: 'Verwaiste Mediendateien löschen',
    btnReload: 'Chat neu laden', btnReloadAll: 'Alle Chats nachladen',
    reloadAllDone: (n, c) => n + ' neue Nachricht(en) aus ' + c + ' Chats nachgeladen.',
    reloadAllError: (e) => 'Nachladen fehlgeschlagen: ' + e,
    btnScrollUp: 'Nach oben', btnScrollDown: 'Nach unten', ttExport: 'Chat als HTML exportieren',
    filterAll: 'Alle', filterPrivate: 'Privat', filterGroups: 'Gruppen', filterChannels: 'Kanäle', filterBots: 'Bots',
    btnLogout: 'Abmelden', logoutConfirmMsg: 'Möchtest du dich wirklich abmelden?', 
    searchPlaceholder: 'Suchen…',
    noChatSelected: 'Wähle einen Chat aus der Liste', noMessages: 'Noch keine Nachrichten',
    emojiTitle: 'Emoji', msgPlaceholder: 'Nachricht…', attachTitle: 'Datei anhängen', cmdTitle: 'Befehle',
    cmdAdd: 'Eigenen Befehl anlegen…', cmdEdit: 'Bearbeiten', cmdPin: 'Als eigenen Befehl merken', cmdForget: 'Aus dem Verlauf entfernen',
    cmdAddTitle: 'Eigener Befehl', cmdEditTitle: 'Befehl bearbeiten', cmdFieldText: 'Befehl (Parameter erlaubt)', cmdFieldDesc: 'Beschreibung',
    cmdFieldInsert: 'Nur ins Eingabefeld einfügen, nicht sofort senden', cmdSave: 'Speichern', cmdCancel: 'Abbrechen',
    cmdErrSlash: 'Der Befehl muss mit / beginnen', cmdErrDup: 'Diesen Befehl gibt es schon', cmdErrSave: 'Speichern fehlgeschlagen',
    emojiSearch:'Suchen…', emojiNone:'Keine Treffer', emojiRecent:'Zuletzt', emojiCatSmileys:'Smileys & Personen', emojiCatAnimals:'Tiere & Natur', emojiCatFood:'Essen & Trinken', emojiCatActivity:'Aktivitäten', emojiCatTravel:'Reisen & Orte', emojiCatObjects:'Objekte', emojiCatSymbols:'Symbole', emojiCatFlags:'Flaggen',
    btnDelete: 'Löschen', btnReact: 'Reagieren', kbError: 'Button fehlgeschlagen: ', kbUnsupported: 'Dieser Button-Typ wird hier nicht unterstützt', reactionRemove: 'Klicken zum Entfernen',
    clearChat: 'Chat leeren',
    clearChatConfirm: (name) => 'Alle Nachrichten in „' + name + '“ außer der letzten dauerhaft löschen?\\n\\nDas löscht sie auch in Telegram (soweit möglich für beide Seiten) und lässt sich nicht rückgängig machen.',
    clearChatDone: (n, own) => n + (n===1?' Nachricht':' Nachrichten') + ' gelöscht.' + (own ? '\\nOhne Adminrechte nur eigene Nachrichten.' : ''),
    clearChatError: 'Chat leeren fehlgeschlagen: ',
    hideChat: 'Aus Liste entfernen',
    hideChatConfirm: (name) => '„' + name + '“ aus der Liste entfernen?\\n\\nDer Verlauf im Add-on und heruntergeladene Medien werden gelöscht. In Telegram ändert sich nichts. Kommt eine neue Nachricht, erscheint der Chat wieder.',
    hideChatError: 'Entfernen fehlgeschlagen: ',
    deleteMode: 'Nachrichten zum Löschen auswählen', deleteConfirm: (n) => n + (n===1?' Nachricht':' Nachrichten') + ' wirklich löschen?\\n\\nSie verschwinden auch in Telegram, soweit möglich für beide Seiten.',
    cleanupConfirm: 'Verwaiste Mediendateien löschen (nicht mehr referenzierte Fotos)?',
    cleanupSuccess: (c, mb) => c + ' Datei(en) gelöscht, ' + mb + ' MB freigegeben.',
    cleanupError: (e) => 'Fehler beim Cleanup: ' + e,
    statsMsg: 'Nachrichten', statsSince: 'seit', statsPhotos: 'Fotos',
    typing: 'tippt', typingOne: 'tippt', typingMany: 'tippen', typingAnd: 'und',
    presOnline: 'online', presToday: x => 'zuletzt online heute um ' + x, presYesterday: x => 'zuletzt online gestern um ' + x,
    presDate: (d, x) => 'zuletzt online am ' + d + ' um ' + x, presRecently: 'zuletzt kürzlich online',
    presLastWeek: 'zuletzt innerhalb einer Woche online', presLastMonth: 'zuletzt innerhalb eines Monats online', presLongAgo: 'zuletzt vor langer Zeit online',
    offlineTitle: 'Verbindung unterbrochen', offlineSub: 'Stelle Verbindung wieder her…', offlineReload: 'Neu laden',
    mutedSection: 'Stummgeschaltet',
    msgSearchTitle: 'In Nachrichten suchen', msgSearchPlaceholder: 'Nachrichten durchsuchen…',
    btnClose: 'Schließen', fwdTitle: 'Weiterleiten an…', fwdSearch: 'Chat suchen…', pwPlaceholder: 'Passwort', btnBack: 'Zurück', consoleHint: 'Doppelklick: Console',
    searchPrev: 'Vorheriger Treffer', searchNext: 'Nächster Treffer', attachRemove: 'Entfernen', cmdPlaceholder: '/befehl parameter', videoDeleteDisk: 'Video von Disk löschen', consoleFilter: 'Text filtern…',
    voiceMsg: 'Sprachnachricht', photoMsg: 'Foto', videoMsg: 'Video', btnForward: 'Weiterleiten', btnReplyMsg: 'Antworten', errShort: 'Fehler',
    navChats: 'Chats', navStory: 'Story', navMore: 'Mehr', navTheme: 'Design', themeDark: 'Dunkel', themeLight: 'Hell', navLang: 'Sprache', navMedia: 'Bilder und Videos', stateOn: 'An', stateOff: 'Aus', actSearch: 'Suchen', actInfo: 'Info', actAuto: 'Alle 10 s neu laden', actMute: 'Stummschalten', actUnmute: 'Stummschaltung aufheben', muteNote: 'Ans Listenende, ohne Benachrichtigung', hideNote: 'Nur hier, in Telegram bleibt der Chat', deletesInTg: 'Löscht auch in Telegram', clearNote: 'Löscht auch in Telegram alles außer der letzten Nachricht', selected: (n) => n ? n + ' ausgewählt' : 'Nachrichten auswählen', btnSend: 'Senden', searchClear: 'Suche leeren', noChats: 'Keine Chats gefunden', today: 'Heute', yesterday: 'Gestern', ackSent: 'Gesendet', ackRead: 'Gelesen', sending: 'Wird gesendet', unread: 'ungelesen', me: 'Ich', videoDeleteAsk: 'Dieses Video vom Speicher löschen? Im Chat bleibt die Nachricht stehen.', reloadFailed: 'Telegram ist gerade nicht erreichbar. Der bisherige Verlauf bleibt stehen.', statsSent: 'gesendet', statsReceived: 'empfangen',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Speicher gesamt: ' + mb + ' MB\\nMedien: ' + mediaMb + ' von ' + at + ' MB (' + pct + ' %)\\nDarüber löscht das Add-on alte Medien bis auf ' + to + ' MB',
  },
  en: {
    spinnerConnect: 'Connecting to Telegram…', spinnerLogout: 'Logging out…',
    codeTitle: 'Enter code',
    codeInstr: 'Telegram sent a code to your app or via SMS.',
    pwTitle: '2-Factor Password', pwInstr: 'Your account is protected by a cloud password.',
    btnConfirm: 'Confirm', overlayErrorTitle: 'Error', btnReconnect: 'Reconnect',
    unknownError: 'Unknown error',
    
    copyCode: 'Copy code', copied: 'Copied',
    videoDownload: 'Download video', videoTooBig: 'Video too large (max ${VIDEO_MAX_MB} MB)',
    cleanupTitle: 'Delete orphaned media files',
    btnReload: 'Reload chat', btnReloadAll: 'Reload all chats',
    reloadAllDone: (n, c) => n + ' new message(s) loaded from ' + c + ' chats.',
    reloadAllError: (e) => 'Reload failed: ' + e,
    btnScrollUp: 'Scroll up', btnScrollDown: 'Scroll down', ttExport: 'Export chat as HTML',
    filterAll: 'All', filterPrivate: 'Private', filterGroups: 'Groups', filterChannels: 'Channels', filterBots: 'Bots',
    btnLogout: 'Log out', logoutConfirmMsg: 'Do you really want to log out?', 
    searchPlaceholder: 'Search…',
    noChatSelected: 'Select a chat from the list', noMessages: 'No messages yet',
    emojiTitle: 'Emoji', msgPlaceholder: 'Message…', attachTitle: 'Attach file', cmdTitle: 'Commands',
    cmdAdd: 'Add custom command…', cmdEdit: 'Edit', cmdPin: 'Save as custom command', cmdForget: 'Remove from history',
    cmdAddTitle: 'Custom command', cmdEditTitle: 'Edit command', cmdFieldText: 'Command (parameters allowed)', cmdFieldDesc: 'Description',
    cmdFieldInsert: 'Only insert into the input field, do not send right away', cmdSave: 'Save', cmdCancel: 'Cancel',
    cmdErrSlash: 'The command must start with /', cmdErrDup: 'This command already exists', cmdErrSave: 'Saving failed',
    emojiSearch:'Search…', emojiNone:'No results', emojiRecent:'Recent', emojiCatSmileys:'Smileys & People', emojiCatAnimals:'Animals & Nature', emojiCatFood:'Food & Drink', emojiCatActivity:'Activities', emojiCatTravel:'Travel & Places', emojiCatObjects:'Objects', emojiCatSymbols:'Symbols', emojiCatFlags:'Flags',
    btnDelete: 'Delete', btnReact: 'React', kbError: 'Button failed: ', kbUnsupported: 'This button type is not supported here', reactionRemove: 'Click to remove',
    clearChat: 'Clear chat',
    clearChatConfirm: (name) => 'Permanently delete all messages in "' + name + '" except the last one?\\n\\nThis also deletes them in Telegram (for both sides where possible) and cannot be undone.',
    clearChatDone: (n, own) => n + ' message' + (n===1?'':'s') + ' deleted.' + (own ? '\\nWithout admin rights only your own messages.' : ''),
    clearChatError: 'Clearing chat failed: ',
    hideChat: 'Remove from list',
    hideChatConfirm: (name) => 'Remove "' + name + '" from the list?\\n\\nThe add-on history and downloaded media are deleted. Nothing changes in Telegram. If a new message arrives, the chat reappears.',
    hideChatError: 'Removing failed: ',
    deleteMode: 'Select messages to delete', deleteConfirm: (n) => 'Really delete ' + n + ' message' + (n===1?'':'s') + '?\\n\\nThey are also deleted in Telegram, for both sides where possible.',
    cleanupConfirm: 'Delete orphaned media files (photos no longer referenced)?',
    cleanupSuccess: (c, mb) => c + ' file(s) deleted, ' + mb + ' MB freed.',
    cleanupError: (e) => 'Cleanup error: ' + e,
    statsMsg: 'messages', statsSince: 'since', statsPhotos: 'photos',
    typing: 'typing', typingOne: 'is typing', typingMany: 'are typing', typingAnd: 'and',
    presOnline: 'online', presToday: x => 'last seen today at ' + x, presYesterday: x => 'last seen yesterday at ' + x,
    presDate: (d, x) => 'last seen ' + d + ' at ' + x, presRecently: 'last seen recently',
    presLastWeek: 'last seen within a week', presLastMonth: 'last seen within a month', presLongAgo: 'last seen a long time ago',
    offlineTitle: 'Connection lost', offlineSub: 'Reconnecting…', offlineReload: 'Reload',
    mutedSection: 'Muted',
    msgSearchTitle: 'Search in messages', msgSearchPlaceholder: 'Search messages…',
    btnClose: 'Close', fwdTitle: 'Forward to…', fwdSearch: 'Search chat…', pwPlaceholder: 'Password', btnBack: 'Back', consoleHint: 'Double-click: console',
    searchPrev: 'Previous match', searchNext: 'Next match', attachRemove: 'Remove', cmdPlaceholder: '/command parameter', videoDeleteDisk: 'Delete video from disk', consoleFilter: 'Filter text…',
    voiceMsg: 'Voice message', photoMsg: 'Photo', videoMsg: 'Video', btnForward: 'Forward', btnReplyMsg: 'Reply', errShort: 'Error',
    navChats: 'Chats', navStory: 'Story', navMore: 'More', navTheme: 'Theme', themeDark: 'Dark', themeLight: 'Light', navLang: 'Language', navMedia: 'Photos and videos', stateOn: 'On', stateOff: 'Off', actSearch: 'Search', actInfo: 'Info', actAuto: 'Reload every 10 s', actMute: 'Mute', actUnmute: 'Unmute', muteNote: 'Moves to the end of the list, no notifications', hideNote: 'Only here, the chat stays in Telegram', deletesInTg: 'Also deletes in Telegram', clearNote: 'Also deletes everything but the last message in Telegram', selected: (n) => n ? n + ' selected' : 'Select messages', btnSend: 'Send', searchClear: 'Clear search', noChats: 'No chats found', today: 'Today', yesterday: 'Yesterday', ackSent: 'Sent', ackRead: 'Read', sending: 'Sending', unread: 'unread', me: 'Me', videoDeleteAsk: 'Delete this video from storage? The message stays in the chat.', reloadFailed: 'Telegram is not reachable right now. The existing history is kept.', statsSent: 'sent', statsReceived: 'received',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Total storage: ' + mb + ' MB\\nMedia: ' + mediaMb + ' of ' + at + ' MB (' + pct + '%)\\nAbove that, the add-on deletes old media down to ' + to + ' MB',
  },
  es: {
    spinnerConnect: 'Conectando con Telegram…', spinnerLogout: 'Cerrando sesión…',
    codeTitle: 'Introducir código',
    codeInstr: 'Telegram ha enviado un código a tu aplicación o por SMS.',
    pwTitle: 'Contraseña en dos pasos', pwInstr: 'Tu cuenta está protegida con una contraseña en la nube.',
    btnConfirm: 'Confirmar', overlayErrorTitle: 'Error', btnReconnect: 'Volver a conectar',
    unknownError: 'Error desconocido',
    
    copyCode: 'Copiar código', copied: 'Copiado',
    videoDownload: 'Descargar vídeo', videoTooBig: 'Vídeo demasiado grande (máx. ${VIDEO_MAX_MB} MB)',
    cleanupTitle: 'Eliminar archivos multimedia huérfanos',
    btnReload: 'Recargar chat', btnReloadAll: 'Recargar todos los chats',
    reloadAllDone: (n, c) => n + ' mensaje(s) nuevo(s) cargado(s) de ' + c + ' chats.',
    reloadAllError: (e) => 'Error al recargar: ' + e,
    btnScrollUp: 'Ir arriba', btnScrollDown: 'Ir abajo', ttExport: 'Exportar chat como HTML',
    filterAll: 'Todos', filterPrivate: 'Privados', filterGroups: 'Grupos', filterChannels: 'Canales', filterBots: 'Bots',
    btnLogout: 'Cerrar sesión', logoutConfirmMsg: '¿Seguro que quieres cerrar sesión?', 
    searchPlaceholder: 'Buscar…',
    noChatSelected: 'Selecciona un chat de la lista', noMessages: 'Aún no hay mensajes',
    emojiTitle: 'Emoji', msgPlaceholder: 'Mensaje…', attachTitle: 'Adjuntar archivo', cmdTitle: 'Comandos',
    cmdAdd: 'Crear comando propio…', cmdEdit: 'Editar', cmdPin: 'Guardar como comando propio', cmdForget: 'Quitar del historial',
    cmdAddTitle: 'Comando propio', cmdEditTitle: 'Editar comando', cmdFieldText: 'Comando (se permiten parámetros)', cmdFieldDesc: 'Descripción',
    cmdFieldInsert: 'Solo insertar en el campo de texto, sin enviar de inmediato', cmdSave: 'Guardar', cmdCancel: 'Cancelar',
    cmdErrSlash: 'El comando debe empezar por /', cmdErrDup: 'Este comando ya existe', cmdErrSave: 'Error al guardar',
    emojiSearch:'Buscar…', emojiNone:'Sin resultados', emojiRecent:'Recientes', emojiCatSmileys:'Emoticonos y personas', emojiCatAnimals:'Animales y naturaleza', emojiCatFood:'Comida y bebida', emojiCatActivity:'Actividades', emojiCatTravel:'Viajes y lugares', emojiCatObjects:'Objetos', emojiCatSymbols:'Símbolos', emojiCatFlags:'Banderas',
    btnDelete: 'Eliminar', btnReact: 'Reaccionar', kbError: 'Error en el botón: ', kbUnsupported: 'Este tipo de botón no es compatible aquí', reactionRemove: 'Haz clic para quitarla',
    clearChat: 'Vaciar chat',
    clearChatConfirm: (name) => '¿Eliminar de forma permanente todos los mensajes de «' + name + '» excepto el último?\\n\\nTambién se eliminarán en Telegram (para ambas partes, si es posible) y no se puede deshacer.',
    clearChatDone: (n, own) => n + (n===1?' mensaje eliminado.':' mensajes eliminados.') + (own ? '\\nSin permisos de administrador, solo los mensajes propios.' : ''),
    clearChatError: 'Error al vaciar el chat: ',
    hideChat: 'Quitar de la lista',
    hideChatConfirm: (name) => '¿Quitar «' + name + '» de la lista?\\n\\nSe eliminan el historial del complemento y los archivos descargados. En Telegram no cambia nada. Si llega un mensaje nuevo, el chat vuelve a aparecer.',
    hideChatError: 'Error al quitar: ',
    deleteMode: 'Seleccionar mensajes para eliminar', deleteConfirm: (n) => '¿Seguro que quieres eliminar ' + n + (n===1?' mensaje':' mensajes') + '?\\n\\nTambién se eliminarán en Telegram, para ambas partes si es posible.',
    cleanupConfirm: '¿Eliminar archivos multimedia huérfanos (fotos que ya no se usan)?',
    cleanupSuccess: (c, mb) => c + ' archivo(s) eliminado(s), ' + mb + ' MB liberados.',
    cleanupError: (e) => 'Error en la limpieza: ' + e,
    statsMsg: 'mensajes', statsSince: 'desde', statsPhotos: 'fotos',
    typing: 'escribiendo', typingOne: 'está escribiendo', typingMany: 'están escribiendo', typingAnd: 'y',
    presOnline: 'en línea', presToday: x => 'últ. vez hoy a las ' + x, presYesterday: x => 'últ. vez ayer a las ' + x,
    presDate: (d, x) => 'últ. vez el ' + d + ' a las ' + x, presRecently: 'últ. vez recientemente',
    presLastWeek: 'últ. vez hace unos días', presLastMonth: 'últ. vez hace unas semanas', presLongAgo: 'últ. vez hace mucho tiempo',
    offlineTitle: 'Conexión perdida', offlineSub: 'Reconectando…', offlineReload: 'Recargar',
    mutedSection: 'Silenciados',
    msgSearchTitle: 'Buscar en los mensajes', msgSearchPlaceholder: 'Buscar mensajes…',
    btnClose: 'Cerrar', fwdTitle: 'Reenviar a…', fwdSearch: 'Buscar chat…', pwPlaceholder: 'Contraseña', btnBack: 'Atrás', consoleHint: 'Doble clic: consola',
    searchPrev: 'Resultado anterior', searchNext: 'Resultado siguiente', attachRemove: 'Quitar', cmdPlaceholder: '/comando parámetro', videoDeleteDisk: 'Eliminar vídeo del disco', consoleFilter: 'Filtrar texto…',
    voiceMsg: 'Mensaje de voz', photoMsg: 'Foto', videoMsg: 'Vídeo', btnForward: 'Reenviar', btnReplyMsg: 'Responder', errShort: 'Error',
    navChats: 'Chats', navStory: 'Historia', navMore: 'Más', navTheme: 'Tema', themeDark: 'Oscuro', themeLight: 'Claro', navLang: 'Idioma', navMedia: 'Fotos y vídeos', stateOn: 'Sí', stateOff: 'No', actSearch: 'Buscar', actInfo: 'Información', actAuto: 'Recargar cada 10 s', actMute: 'Silenciar', actUnmute: 'Quitar silencio', muteNote: 'Al final de la lista, sin notificaciones', hideNote: 'Solo aquí, el chat sigue en Telegram', deletesInTg: 'También elimina en Telegram', clearNote: 'También elimina en Telegram todo excepto el último mensaje', selected: (n) => n ? n + (n===1?' seleccionado':' seleccionados') : 'Selecciona mensajes', btnSend: 'Enviar', searchClear: 'Borrar búsqueda', noChats: 'No se han encontrado chats', today: 'Hoy', yesterday: 'Ayer', ackSent: 'Enviado', ackRead: 'Leído', sending: 'Enviando', unread: 'sin leer', me: 'Yo', videoDeleteAsk: '¿Eliminar este vídeo del almacenamiento? El mensaje se queda en el chat.', reloadFailed: 'Telegram no está disponible en este momento. El historial actual se conserva.', statsSent: 'enviados', statsReceived: 'recibidos',
    storageTitle: (mb, mediaMb, at, pct, to) => 'Almacenamiento total: ' + mb + ' MB\\nMultimedia: ' + mediaMb + ' de ' + at + ' MB (' + pct + ' %)\\nPor encima, el complemento elimina archivos antiguos hasta ' + to + ' MB',
  },
};
const _browserLang = (() => { const l = (navigator.language || '').toLowerCase(); return l.startsWith('de') ? 'de' : l.startsWith('es') ? 'es' : 'en'; })();
let lang = localStorage.getItem('tg_lang') || _browserLang;
if (!LANG[lang]) lang = 'en';
let isDeleteMode = false;
const selectedMsgs = new Set();
// Laufende Löschvorgänge: Auto-Neuladen pausiert, und ein Neuladen, das schon
// unterwegs war, verwirft sein (veraltetes) Ergebnis
let _deleting = 0, _deleteGen = 0;
// Rückfragen und Meldungen im eigenen Dialog; ohne Ja-Text ist es eine reine Meldung.
// Mehrere gleichzeitig kommen nacheinander.
let _askQueue = Promise.resolve();
function ask(text, yes, danger) {
  return _askQueue = _askQueue.then(() => new Promise(done => {
    const d = document.getElementById('ask'), y = document.getElementById('ask-yes');
    document.getElementById('ask-text').textContent = text;
    document.getElementById('ask-no').style.display = yes ? '' : 'none';
    y.textContent = yes || 'OK';
    y.className = 'btn ' + (danger ? 'danger' : 'primary');
    d.returnValue = '';
    d.addEventListener('close', () => done(d.returnValue === 'ok'), { once: true });
    d.showModal();
  }));
}
// Menüs am Knopf ausrichten; ein Klick schließt sie, außer bei Schaltern (data-keep)
document.querySelectorAll('.menu').forEach(menu => {
  menu.addEventListener('beforetoggle', e => {
    if (e.newState !== 'open') return;
    const r = document.querySelector('[popovertarget=' + menu.id + ']').getBoundingClientRect();
    const st = menu.style;
    st.top = st.right = st.bottom = st.left = 'auto';
    if (r.top > innerHeight / 2) st.bottom = (r.left < 100 ? innerHeight - r.bottom : innerHeight - r.top + 8) + 'px';
    else st.top = r.bottom + 8 + 'px';
    if (r.left < 100) st.left = r.right + 8 + 'px';
    else st.right = Math.max(8, innerWidth - r.right) + 'px';
  });
  menu.addEventListener('click', e => {
    // composedPath: der Knopf kann seine Beschriftung beim Klick schon ausgetauscht haben (setItem)
    const b = e.composedPath().find(n => n.tagName === 'BUTTON');
    if (b && !('keep' in b.dataset)) menu.hidePopover();
  });
});
// Menüpunkt mit Zustand: Symbol, Text, rechts der aktuelle Wert
function setItem(id, icon, label, value, note) {
  const b = document.getElementById(id);
  if (b) b.innerHTML = icon + '<span>' + escHtml(label) + (note ? '<small>' + escHtml(note) + '</small>' : '') + '</span>'
    + (value ? '<span class="menu-value">' + escHtml(value) + '</span>' : '');
}
function setRowsSelectable(on) {
  document.querySelectorAll('#messages .bubble-row[data-msgid]').forEach(r => {
    if (on) { r.tabIndex = 0; r.setAttribute('role', 'checkbox'); r.setAttribute('aria-checked', 'false'); }
    else { r.removeAttribute('tabindex'); r.removeAttribute('role'); r.removeAttribute('aria-checked'); }
  });
}
function enterDeleteMode() {
  isDeleteMode = true; selectedMsgs.clear(); updateSelectBar();
  setRowsSelectable(true);
  document.body.classList.add('selecting');
  document.getElementById('messages').classList.add('delete-mode');
}
function exitDeleteMode() {
  if (!isDeleteMode) return;
  isDeleteMode = false; selectedMsgs.clear();
  document.querySelectorAll('#messages .bubble-row.selected').forEach(function(r){ r.classList.remove('selected'); });
  setRowsSelectable(false);
  document.body.classList.remove('selecting');
  document.getElementById('messages').classList.remove('delete-mode');
  // Während der Auswahl wird nicht gezeichnet: beim nächsten Abruf nachholen
  if (selectedChatId) _lastMsgFingerprint[selectedChatId] = '';
}
// Ein Album ist eine Blase mit mehreren Nachrichten: alle IDs mit Komma
const rowIds = row => row.dataset.albumids || row.dataset.msgid;
function toggleSelected(row) {
  const id = rowIds(row), on = !selectedMsgs.has(id);
  if (on) selectedMsgs.add(id); else selectedMsgs.delete(id);
  row.classList.toggle('selected', on);
  row.setAttribute('aria-checked', on);
  updateSelectBar();
}
function updateSelectBar() {
  document.getElementById('select-count').textContent = tf('selected', selectedMsgs.size);
  document.getElementById('select-delete').disabled = !selectedMsgs.size;
}
async function deleteOnServer(chatId, ids) {
  const r = await fetch(api('/api/messages/'+encodeURIComponent(chatId)+'/'+encodeURIComponent(ids)), {method:'DELETE'}).catch(() => null);
  if (!r || !r.ok) return false;
  // Auch aus dem geladenen Verlauf nehmen: loadMessages behält dort alles, was älter als die neueste Seite ist
  const gone = ids.split(',');
  if (_view[chatId]) _view[chatId] = _view[chatId].filter(m => !gone.includes(m.id));
  return true;
}
async function confirmDeleteSelected() {
  var n = selectedMsgs.size;
  if (!n || !await ask(tf('deleteConfirm', n), t('btnDelete'), true)) return;
  var chatId = selectedChatId;
  var ids = Array.from(selectedMsgs);
  exitDeleteMode();
  _deleting++; _deleteGen++;
  try {
    await Promise.all(ids.map(function(id){ return deleteOnServer(chatId, id); }));
    await loadMessages(chatId);
    loadChats();
  } finally { _deleting--; }
}
// ── Nachrichtensuche ──────────────────────────────────────────────────────────
// _msgSearchMatches: serverseitige Treffer [{id, timestamp}] (neueste zuerst)
let _msgSearchMatches = [], _msgSearchIdx = -1, _msgSearchQuery = '', _searchTimer = null;
const _historyMode = {}; // chatId → true, wenn gerade ein altes Verlauf-Fenster angezeigt wird (Live-Poll pausiert)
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
// Verlauf-Modus verlassen → neueste Nachrichten wieder live laden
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
      const results = await fetch(api('/api/search/'+encodeURIComponent(selectedChatId)+'?q='+encodeURIComponent(q))).then(r=>r.json());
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
    if (node.classList && (node.classList.contains('bubble-time') || node.classList.contains('reactions-bar') || node.classList.contains('quoted-block') || node.classList.contains('bubble-sender'))) return;
    Array.from(node.childNodes).forEach(function(child) { highlightInNode(child, qLow, q); });
  }
}
// Zu einem Treffer springen: ist die Nachricht geladen → markieren+scrollen,
// sonst ein Verlauf-Fenster um sie laden (Live-Poll pausiert bis Suche zu)
async function jumpToResult(idx) {
  const r = _msgSearchMatches[idx];
  if (!r || !selectedChatId) return;
  clearMsgHighlights();
  let row = document.querySelector('.bubble-row[data-msgid="'+r.id+'"]');
  if (!row) {
    try {
      const win = await fetch(api('/api/messages/'+encodeURIComponent(selectedChatId)+'?around='+r.timestamp+'&limit=60')).then(r=>r.json());
      if (Array.isArray(win) && win.length) {
        _view[selectedChatId] = win;
        _oldestTs[selectedChatId] = win[0].timestamp;
        _noMoreOlder[selectedChatId] = false;
        _historyMode[selectedChatId] = true;
        renderMessages(win);
        row = document.querySelector('.bubble-row[data-msgid="'+r.id+'"]');
      }
    } catch(e) {}
  }
  if (row) {
    const bubble = row.querySelector('.bubble, .voice-wrap');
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
  document.querySelectorAll('[data-i18n-pl]').forEach(el => { el.placeholder = t(el.dataset.i18nPl); if (!el.labels || !el.labels.length) el.setAttribute('aria-label', el.placeholder); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); if (el.tagName === 'BUTTON') el.setAttribute('aria-label', el.title); });
  document.documentElement.lang = lang;
  setItem('lang-btn', '${_SVG.globe}', t('navLang'), lang.toUpperCase());
  applyTheme(); applyPhotos(); updateAutoReloadBtn(); applyChatMuteState();
}
function switchLang() {
  lang = lang === 'de' ? 'en' : lang === 'en' ? 'es' : 'de';
  localStorage.setItem('tg_lang', lang);
  applyLang();
  renderChats(allChats);
  if (selectedChatId) { renderMessages(_view[selectedChatId], { preserveScroll: true }); updateChatStats(selectedChatId); pollTyping(); }
}
function applyTheme() {
  var isDark = document.documentElement.classList.contains('dark');
  setItem('theme-btn', isDark ? '${_SVG.moon}' : '${_SVG.sun}', t('navTheme'), t(isDark ? 'themeDark' : 'themeLight'));
}
function toggleTheme() {
  var html = document.documentElement;
  var nowDark = html.classList.contains('dark');
  html.classList.toggle('dark', !nowDark);
  html.classList.toggle('light', nowDark);
  localStorage.setItem('tg_theme', nowDark ? 'light' : 'dark');
  applyTheme();
}
(function() {
  var saved = localStorage.getItem('tg_theme');
  if (saved) { document.documentElement.classList.remove('dark', 'light'); document.documentElement.classList.add(saved); }
})();

const BASE = location.pathname.replace(/\\/+$/, '');

// ── Avatar-System ─────────────────────────────────────────────────────────────
const _avatarState = new Map();
const _avatarUrl   = new Map();
const _avatarQueue = [];
let   _avatarActive = 0;
const AVATAR_CONCURRENCY = 1;

function applyAvatar(avEl, chatId) {
  const src = _avatarUrl.get(chatId);
  if (!src || avEl.querySelector('img[data-avatar]')) return;
  const i = document.createElement('img');
  i.setAttribute('data-avatar', '1');
  i.src = src;
  i.alt = '';
  avEl.textContent = '';
  avEl.appendChild(i);
}
function queueAvatars(chats) {
  for (const chat of chats) {
    if (!_avatarState.has(chat.id)) _avatarQueue.push(chat.id);
  }
  drainAvatarQueue();
}
function drainAvatarQueue() {
  while (_avatarQueue.length && _avatarActive < AVATAR_CONCURRENCY) {
    const chatId = _avatarQueue.shift();
    if (_avatarState.has(chatId)) { drainAvatarQueue(); return; }
    _avatarActive++;
    _avatarState.set(chatId, 'loading');
    const img = new Image();
    img.onload = () => {
      _avatarState.set(chatId, 'loaded'); _avatarUrl.set(chatId, img.src);
      document.querySelectorAll('[data-avid="'+chatId+'"]').forEach(el => applyAvatar(el, chatId));
      _avatarActive--; drainAvatarQueue();
    };
    img.onerror = () => { _avatarState.set(chatId, 'failed'); _avatarActive--; drainAvatarQueue(); };
    img.src = api('/api/avatar/' + encodeURIComponent(chatId));
  }
}

let currentStatus = '';
let selectedChatId = null;
let allChats = [];
let lastSeenTime = {};
let lastMsgCount = {};

function api(p) { return BASE + p; }

// Kontaktfarbe 1–8 je Name (Werte im Stylesheet unter [data-c])
function avatarColor(s) { let h=0; for(const c of String(s)) h=(h*31+c.charCodeAt(0))&0xffff; return h%8+1; }
function avatarInitial(s) {
  const w = String(s||'?').trim().split(/\\s+/).filter(x => /^[\\p{L}\\p{N}]/u.test(x));
  return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : w.length ? [...w[0]].slice(0, 2).join('') : [...String(s||'?').trim()][0] || '?').toUpperCase();
}
const TYPE_ICON = { group: '${_SVG.users}', channel: '${_SVG.megaphone}', bot: '${_SVG.bot}' };
function avatarContent(c) { return TYPE_ICON[c.chatType || (c.isBot ? 'bot' : '')] || escHtml(avatarInitial(c.name||c.id)); }

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts), days = daysAgo(d);
  if (days === 0) return d.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});
  if (days === 1) return t('yesterday');
  if (days > 1 && days < 7) return d.toLocaleDateString(locale(),{weekday:'short'});
  return d.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit'});
}
function daysAgo(d) { return Math.round((new Date().setHours(0,0,0,0) - new Date(d).setHours(0,0,0,0)) / 864e5); }
function dayLabel(d) {
  const days = daysAgo(d);
  return days === 0 ? t('today') : days === 1 ? t('yesterday') : d.toLocaleDateString(locale(),{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});
}
function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function _plainFmt(s) {
  let html = String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\\n/g,'<br>');
  html = html.replace(/((https?:\\/\\/|www\\.)[^\\s<>"&]+)/gi, function(m) {
    let url = m.replace(/[.,!?;:)]+$/, '');
    const trail = m.slice(url.length);
    const href = url.startsWith('www.') ? 'https://' + url : url;
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + url + '</a>' + trail;
  });
  return html;
}

function escAttr(s) { return escHtml(s).replace(/"/g,'&quot;'); }
function _wrapEnt(e, raw, inner) {
  if (e.t === 'pre') {
    const code = raw.replace(/^\\n+|\\n+$/g, '');
    return '<div class="code-block"><div class="code-head"><span>' + escHtml(e.lang || 'Code') + '</span>'
      + '<button type="button" class="code-copy" onclick="copyCode(this,event)">${_SVG.copy}<span>' + t('copyCode') + '</span></button></div>'
      + '<pre><code>' + escHtml(code) + '</code></pre></div>';
  }
  if (e.t === 'code') return '<code class="code-inline" title="' + t('copyCode') + '" onclick="copyInline(this,event)">' + escHtml(raw) + '</code>';
  if (e.t === 'url') {
    const ok = /^(https?:|tg:|mailto:)/i.test(e.url || '');
    const txt = escHtml(raw).replace(/\\n/g,'<br>');
    return ok ? '<a href="' + escAttr(e.url) + '" target="_blank" rel="noopener noreferrer">' + txt + '</a>' : txt;
  }
  const tags = { b: 'b', i: 'i', u: 'u', s: 's' };
  if (tags[e.t]) return '<' + tags[e.t] + '>' + inner() + '</' + tags[e.t] + '>';
  if (e.t === 'spoiler') return '<span class="tg-spoiler" onclick="this.classList.add(&quot;revealed&quot;);event.stopPropagation()">' + inner() + '</span>';
  if (e.t === 'quote') return '<blockquote class="tg-quote">' + inner() + '</blockquote>';
  return inner();
}
function formatText(s, ents) {
  s = String(s == null ? '' : s);
  if (!ents || !ents.length) return _plainFmt(s);
  const list = ents.filter(e => e && e.l > 0 && e.o >= 0 && e.o + e.l <= s.length)
    .sort((a, b) => a.o - b.o || b.l - a.l);
  function render(from, to, items) {
    let out = '', pos = from, i = 0;
    while (i < items.length) {
      const e = items[i];
      if (e.o < pos) { i++; continue; }
      const end = e.o + e.l, inner = [];
      let j = i + 1;
      while (j < items.length && items[j].o < end) { if (items[j].o + items[j].l <= end) inner.push(items[j]); j++; }
      // Blöcke bringen ihren eigenen Umbruch mit: angrenzenden Zeilenumbruch schlucken
      const block = e.t === 'pre' || e.t === 'quote';
      let before = s.slice(pos, e.o);
      if (block) before = before.replace(/\\n$/, '');
      out += _plainFmt(before) + _wrapEnt(e, s.slice(e.o, end), () => render(e.o, end, inner));
      pos = end; i = j;
      if (block && s[pos] === '\\n') pos++;
    }
    return out + _plainFmt(s.slice(pos, to));
  }
  return render(0, s.length, list);
}
function writeClipboard(text, done) {
  if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, () => {}); return; }
  const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (err) {}
  ta.remove();
}
function copyCode(btn, ev) {
  if (ev) ev.stopPropagation();
  const code = btn.closest('.code-block').querySelector('code').textContent;
  writeClipboard(code, () => { const sp = btn.querySelector('span'); sp.textContent = t('copied'); setTimeout(() => { sp.textContent = t('copyCode'); }, 1500); });
}
// Inline-Code per Klick kopieren; kurz gruen mit Haken als Rueckmeldung
function copyInline(el, ev) {
  if (ev) ev.stopPropagation();
  if (window.getSelection && String(window.getSelection()).length) return; // markierter Text: normal markieren lassen
  writeClipboard(el.textContent, () => {
    el.classList.add('copied');
    setTimeout(() => el.classList.remove('copied'), 1200);
  });
}

function scrollMsgs(dir) {
  const el = document.getElementById('messages');
  if (!el) return;
  el.scrollTop = dir === 'top' ? 0 : el.scrollHeight;
}
function updateScrollDown() {
  const el = document.getElementById('messages');
  document.getElementById('scroll-down').classList.toggle('show', !!selectedChatId && el.scrollHeight - el.scrollTop - el.clientHeight > 400);
}

async function loadStorage() {
  try {
    const d = await fetch(api('/api/storage')).then(r => r.json());
    const el = document.getElementById('storage-info');
    if (!el) return;
    el.textContent = d.mediaMb === undefined ? d.mb + ' MB' : tf('storageTitle', d.mb, d.mediaMb, d.limitMb, d.mediaPct, Math.round(d.limitMb * 0.8));
  } catch(e) {}
}
loadStorage();
setInterval(loadStorage, 60000);

function applyPhotos() {
  const off = document.body.classList.contains('hide-photos');
  setItem('photo-toggle', off ? '${_SVG.imageOff}' : '${_SVG.imageOn}', t('navMedia'), t(off ? 'stateOff' : 'stateOn'));
}
function togglePhotos() {
  const off = document.body.classList.toggle('hide-photos');
  localStorage.setItem('tg-hide-photos', off ? '1' : '');
  applyPhotos();
}
if (localStorage.getItem('tg-hide-photos')) document.body.classList.add('hide-photos');

async function cleanupMedia() {
  if (!await ask(t('cleanupConfirm'), t('btnDelete'), true)) return;
  try {
    const d = await fetch(api('/api/cleanup-media'), { method: 'POST' }).then(r => r.json());
    loadStorage();
    ask(tf('cleanupSuccess', d.deleted, d.freedMb));
  } catch(e) { ask(tf('cleanupError', e.message)); }
}

function ackMark(ack) {
  if (!ack) return '';
  const read = ack >= 3;
  return '<span class="msg-ack ack-' + (read ? 3 : 1) + '" role="img" aria-label="' + t(read ? 'ackRead' : 'ackSent') + '">' + (read ? '${_SVG.checks}' : '${_SVG.check}') + '</span>';
}

// ── Status polling ─────────────────────────────────────────────────────────────
let _offlineFails = 0;
function showOfflineBanner() { document.getElementById('offline-banner').style.display = 'flex'; }
function hideOfflineBanner() { document.getElementById('offline-banner').style.display = 'none'; }

async function refresh() {
  try {
    const d = await fetch(api('/api/status')).then(r=>r.json());
    _offlineFails = 0;
    if (navigator.onLine !== false) hideOfflineBanner();
    if (d.status === currentStatus) return;
    currentStatus = d.status;
    ['overlay-spinner','overlay-code','overlay-password','overlay-error','topbar','main'].forEach(id => {
      document.getElementById(id).style.display = 'none';
    });
    if (d.status==='starting') {
      document.getElementById('overlay-spinner').style.display = 'flex';
    } else if (d.status==='awaiting_code') {
      document.getElementById('overlay-code').style.display = 'flex';
      setTimeout(()=>document.getElementById('code-input').focus(), 100);
    } else if (d.status==='awaiting_password') {
      document.getElementById('overlay-password').style.display = 'flex';
      setTimeout(()=>document.getElementById('pw-input').focus(), 100);
    } else if (d.status==='error') {
      document.getElementById('overlay-error').style.display = 'flex';
      document.getElementById('error-text').textContent = d.error || t('unknownError');
    } else if (d.status==='connected') {
      document.getElementById('topbar').style.display = 'flex';
      document.getElementById('main').style.display = 'flex';
      document.getElementById('my-name').textContent = d.name || '';
      document.getElementById('my-name').title = d.id || '';
      loadChats();
    }
  } catch(e) {
    _offlineFails++;
    if (_offlineFails >= 3) showOfflineBanner();
  }
}
// Im Hintergrund (Tab versteckt) nicht weiterpollen — spart Last/Requests;
// visibilitychange unten aktualisiert sofort beim Zurückkehren
setInterval(() => { if (!document.hidden) refresh(); }, 2000);
if (!navigator.onLine) showOfflineBanner();
refresh();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refresh();
  if (currentStatus === 'connected') loadChats(); // sofort nachziehen beim Zurückkehren
});
window.addEventListener('online', () => { _offlineFails = 0; refresh(); });
window.addEventListener('offline', () => showOfflineBanner());
// Hochscrollen → ältere Nachrichten nachladen
document.getElementById('messages').addEventListener('scroll', function() {
  if (this.scrollTop < 80) loadOlder();
  _atBottom = this.scrollHeight - this.scrollTop - this.clientHeight < 120;
  updateScrollDown();
}, { passive: true });
// Wer am Ende steht, bleibt am Ende: auch wenn Bilder und Videos nachladen oder
// Antwortleiste, Suche und Bildschirmtastatur Platz wegnehmen
let _atBottom = true;
{
  const el = document.getElementById('messages');
  const stickToBottom = () => { if (_atBottom) el.scrollTop = el.scrollHeight; };
  el.addEventListener('load', stickToBottom, true);
  el.addEventListener('loadedmetadata', stickToBottom, true);
  new ResizeObserver(stickToBottom).observe(el);
}

// ── Auth ───────────────────────────────────────────────────────────────────────
async function submitCode() {
  const code = document.getElementById('code-input').value.trim();
  if (!code) return;
  const errEl = document.getElementById('code-error');
  errEl.style.display = 'none';
  try {
    const r = await fetch(api('/api/submit-code'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})}).then(r=>r.json());
    if (!r.ok) { errEl.textContent = r.error; errEl.style.display = 'block'; }
    else document.getElementById('code-input').value = '';
  } catch(e) {}
}

async function submitPassword() {
  const password = document.getElementById('pw-input').value;
  if (!password) return;
  const errEl = document.getElementById('pw-error');
  errEl.style.display = 'none';
  try {
    const r = await fetch(api('/api/submit-password'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})}).then(r=>r.json());
    if (!r.ok) { errEl.textContent = r.error; errEl.style.display = 'block'; }
    else document.getElementById('pw-input').value = '';
  } catch(e) {}
}

async function reconnect() {
  currentStatus = '';
  document.getElementById('overlay-error').style.display = 'none';
  document.getElementById('overlay-spinner').style.display = 'flex';
  await fetch(api('/api/reconnect'),{method:'POST'}).catch(()=>{});
}

async function confirmLogout() {
  if (await ask(t('logoutConfirmMsg'), t('btnLogout'), true)) logout();
}
async function logout() {
  currentStatus = '';
  document.getElementById('topbar').style.display = 'none';
  document.getElementById('main').style.display = 'none';
  document.getElementById('overlay-spinner').style.display = 'flex';
  document.getElementById('spinner-text').textContent = t('spinnerLogout');
  await fetch(api('/api/logout'),{method:'POST'}).catch(()=>{});
}

// ── Chats ──────────────────────────────────────────────────────────────────────
async function loadChats() {
  try {
    const chats = await fetch(api('/api/chats')).then(r=>r.json());
    chats.forEach(c => {
      if (!(c.id in lastSeenTime)) lastSeenTime[c.id] = c.lastTime || 0;
      else if (c.id === selectedChatId) lastSeenTime[c.id] = c.lastTime || lastSeenTime[c.id];
      if (c.id === selectedChatId && c.unread && !document.hidden) { markSeen(c.id); c.unread = 0; }
    });
    allChats = chats;
    applyChatMuteState();
    renderChats(chats);
    if (selectedChatId) loadMessages(selectedChatId);
  } catch(e) {}
}
// Im Hintergrund pausieren — refresh() ruft loadChats() nur beim Statuswechsel auf,
// dieses Intervall ist der eigentliche Treiber für Liste + offenen Chat
setInterval(() => { if (!document.hidden) loadChats(); }, 5000);

let currentFilter = 'all';
function setFilter(f) {
  currentFilter = f;
  document.querySelectorAll('.filter-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.filter === f));
  renderChats(allChats);
}

function chatAvatar(c) {
  return \`<div class="avatar" data-avid="\${escHtml(c.id)}">\${avatarContent(c)}</div>\`;
}

let _chatListHtml = '';
function renderChats(chats) {
  const q = document.getElementById('search-input').value.toLowerCase();
  document.getElementById('search-clear').classList.toggle('show', !!q);
  const filtered = chats.filter(c => {
    if (q && !(c.name||'').toLowerCase().includes(q)) return false;
    const type = c.chatType || (c.isBot ? 'bot' : 'private');
    if (currentFilter !== 'all' && type !== currentFilter) return false;
    return true;
  });
  const _sepIdx = filtered.some(c => !c.muted) ? filtered.findIndex(c => c.muted) : -1;
  const _sepHtml = '<div class="chat-list-muted-sep">${_SVG.volumeOff}<span>' + escHtml(t('mutedSection')) + '</span></div>';
  const html = filtered.map((c, i) => {
    const active = c.id === selectedChatId, unread = !active && c.unread > 0;
    return (i === _sepIdx ? _sepHtml : '') + \`
    <div class="chat-item\${active?' active':''}\${unread?' unread':''}\${c.muted?' muted':''}" data-c="\${avatarColor(c.name||c.id)}" data-id="\${escHtml(c.id)}" role="button" tabindex="0"\${active?' aria-current="true"':''} onclick="openChatById(this.dataset.id)">
      \${chatAvatar(c)}
      <div class="chat-info">
        <div class="chat-name">\${escHtml(c.name||c.id)}</div>
        <div class="chat-preview">\${escHtml(c.lastMsg||'')}</div>
      </div>
      <div class="chat-meta">
        <div class="chat-time">\${formatTime(c.lastTime)}</div>
        <div class="chat-badges">\${c.muted?'<span class="chat-muted-icon">${_SVG.volumeOff}</span>':''}\${unread?'<span class="unread-badge'+(c.muted?' muted':'')+'" aria-label="'+c.unread+' '+t('unread')+'">'+(c.unread>99?'99+':c.unread)+'</span>':''}</div>
      </div>
    </div>\`;
  }).join('') || (chats.length ? '<div class="list-empty">' + escHtml(t('noChats')) + '</div>' : '');
  // Unverändert: nicht neu zeichnen, sonst gehen Tastaturfokus und Scrollposition verloren
  if (html === _chatListHtml) return;
  _chatListHtml = html;
  const list = document.getElementById('chat-list');
  const focusId = list.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  list.innerHTML = html;
  if (focusId) [...list.children].find(el => el.dataset.id === focusId)?.focus({ preventScroll: true });
  // Gecachte Avatare sofort anwenden, Rest nachgelagert
  list.querySelectorAll('[data-avid]').forEach(el => {
    const id = el.getAttribute('data-avid');
    if (_avatarState.get(id) === 'loaded') applyAvatar(el, id);
  });
  setTimeout(() => queueAvatars(filtered), 300);
}

function filterChats() { renderChats(allChats); }
function clearChatSearch() {
  const inp = document.getElementById('search-input');
  inp.value = ''; inp.focus(); filterChats();
}
document.getElementById('chat-list').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('chat-item')) { e.preventDefault(); openChatById(e.target.dataset.id); }
});

// ── Stummschalten ──
// Der Server liefert muted an jedem Chat und sortiert die Stummen ans Ende;
// hier wird nur sofort lokal nachgezogen, damit der Klick ohne Poll wirkt.
function sortChatsMuted(chats) {
  return chats.sort((a, b) => (!!a.muted - !!b.muted) || ((b.lastTime || 0) - (a.lastTime || 0)));
}
function applyChatMuteState() {
  const chat = selectedChatId ? allChats.find(c => c.id === selectedChatId) : null;
  const on = !!(chat && chat.muted);
  setItem('chat-mute-btn', on ? '${_SVG.volume}' : '${_SVG.volumeOff}', t(on ? 'actUnmute' : 'actMute'), '', on ? '' : t('muteNote'));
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
    ask(t('errShort') + ': ' + (e.message || e));
  }
}

function openChatById(id) { const c = allChats.find(c=>c.id===id); if(c) openChat(c); }

function markSeen(id) { fetch(api('/api/seen/' + encodeURIComponent(id)), { method: 'POST' }).catch(()=>{}); }

function openChat(chat) {
  exitDeleteMode();
  closeMsgSearch();
  selectedChatId = chat.id;
  _lastMsgFingerprint[chat.id] = ''; // Chat-Wechsel → immer neu rendern
  _view[chat.id] = null; _oldestTs[chat.id] = null; _noMoreOlder[chat.id] = false; _historyMode[chat.id] = false; // Pagination/Verlauf zurücksetzen
  lastSeenTime[chat.id] = chat.lastTime || Date.now();
  if (chat.unread) { markSeen(chat.id); chat.unread = 0; }
  lastMsgCount[chat.id] = 0;
  document.body.classList.add('chat-open');
  document.getElementById('no-chat-wrap').style.display = 'none';
  document.getElementById('chat-header').style.display = 'flex';
  document.getElementById('messages').style.display = 'flex';
  document.getElementById('input-bar').style.display = 'flex';
  document.getElementById('chat-panel').dataset.c = avatarColor(chat.name || chat.id);
  const stripes = document.getElementById('ch-stripes');
  stripes.replaceWith(stripes.cloneNode(true)); // Streifen laufen bei jedem Chatwechsel neu ein
  updateAutoReloadBtn();
  clearAttach();
  clearReply();
  document.getElementById('ch-name').textContent = chat.name || chat.id;
  document.getElementById('ch-stats').textContent = '';
  document.getElementById('ch-presence').textContent = '';
  applyChatMuteState();
  document.getElementById('chat-header').classList.remove('typing');
  pollTyping();
  loadBotCommands(chat.id);
  const av = document.getElementById('ch-avatar');
  av.innerHTML = avatarContent(chat);
  av.setAttribute('data-avid', chat.id);
  if (_avatarState.get(chat.id) === 'loaded') applyAvatar(av, chat.id);
  else queueAvatars([chat]);
  renderChats(allChats);
  // Altes Chatfenster sofort leeren, damit nicht der vorherige Chat stehen bleibt.
  // Gecachte Nachrichten kommen praktisch sofort zurück (kein Spinner-Flackern);
  // nur bei der Erstöffnung (Live-Telegram-Fetch, mehrere Sekunden) erscheint nach
  // 200 ms ein Spinner. forceRender umgeht den Fingerprint-Guard, damit auch leere
  // Chats den Spinner wieder ersetzen.
  const _msgsEl = document.getElementById('messages');
  _msgsEl.innerHTML = '';
  const _openId = chat.id;
  const _spinTimer = setTimeout(() => {
    if (selectedChatId === _openId && !_msgsEl.children.length)
      _msgsEl.innerHTML = '<div class="spinner"></div>';
  }, 200);
  loadMessages(chat.id, true).finally(() => clearTimeout(_spinTimer));
}

function closeChat() {
  closeMsgSearch();
  exitDeleteMode();
  document.body.classList.remove('chat-open');
  selectedChatId = null;
  document.getElementById('no-chat-wrap').style.display = 'flex';
  document.getElementById('chat-header').style.display = 'none';
  document.getElementById('messages').style.display = 'none';
  document.getElementById('input-bar').style.display = 'none';
  delete document.getElementById('chat-panel').dataset.c;
  clearAttach();
  clearReply();
  updateScrollDown();
  renderChats(allChats);
}

function exportChat() {
  if (!selectedChatId) return;
  window.location.href = api('/api/export/' + encodeURIComponent(selectedChatId) + '?lang=' + lang);
}

async function clearChat() {
  if (!selectedChatId) return;
  var chatId = selectedChatId;
  var name = document.getElementById('ch-name').textContent || chatId;
  if (!await ask(tf('clearChatConfirm', name), t('clearChat'), true)) return;
  var btn = document.getElementById('clear-chat-btn');
  btn.disabled = true;
  _deleting++; _deleteGen++;
  try {
    var r = await fetch(api('/api/clear-chat/' + encodeURIComponent(chatId)), { method: 'POST' });
    var d = await r.json().catch(function(){ return {}; });
    if (!r.ok) { ask(t('clearChatError') + (d.error || r.status)); return; }
    delete _view[chatId]; delete _historyMode[chatId];
    await loadMessages(chatId, true);
    ask(tf('clearChatDone', d.deleted || 0, d.onlyOwn));
  } catch (e) {
    ask(t('clearChatError') + e.message);
  } finally { btn.disabled = false; _deleting--; }
}

async function hideChat() {
  if (!selectedChatId) return;
  var chatId = selectedChatId;
  var name = document.getElementById('ch-name').textContent || chatId;
  if (!await ask(tf('hideChatConfirm', name), t('attachRemove'), true)) return;
  var btn = document.getElementById('hide-chat-btn');
  btn.disabled = true;
  try {
    var r = await fetch(api('/api/hide-chat/' + encodeURIComponent(chatId)), { method: 'POST' });
    var d = await r.json().catch(function(){ return {}; });
    if (!r.ok) { ask(t('hideChatError') + (d.error || r.status)); return; }
    delete _view[chatId]; delete _historyMode[chatId];
    closeChat();
    await loadChats();
  } catch (e) {
    ask(t('hideChatError') + e.message);
  } finally { btn.disabled = false; }
}

// Auto-Neuladen pro Chat: Schalter im Chat-Menü; der Zustand liegt auf dem
// Server und gilt damit auf allen Geräten
const AUTO_RELOAD_MS = 10000;
let _autoReload = {};
let _autoReloadBusy = false;
try { localStorage.removeItem('tg_auto_reload'); } catch(e) {} // Altlast aus 1.7.19

function _setAutoReloadList(list) {
  _autoReload = {};
  (list || []).forEach(id => { _autoReload[id] = true; });
  updateAutoReloadBtn();
}

async function syncAutoReload() {
  try {
    const r = await fetch(api('/api/auto-reload'));
    if (r.ok) _setAutoReloadList((await r.json()).chats);
  } catch(e) {}
}

function updateAutoReloadBtn() {
  const on = !!(selectedChatId && _autoReload[selectedChatId]);
  setItem('auto-reload-btn', '${_SVG.repeat}', t('actAuto'), t(on ? 'stateOn' : 'stateOff'));
}

async function toggleAutoReload() {
  const cid = selectedChatId;
  if (!cid) return;
  const on = !_autoReload[cid];
  // Sofort umschalten, Server-Antwort gleicht danach ab
  if (on) _autoReload[cid] = true; else delete _autoReload[cid];
  updateAutoReloadBtn();
  try {
    const r = await fetch(api('/api/auto-reload/' + encodeURIComponent(cid)), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on })
    });
    if (r.ok) _setAutoReloadList((await r.json()).chats);
    else await syncAutoReload();
  } catch(err) { await syncAutoReload(); }
  if (on && _autoReload[cid] && selectedChatId === cid) refreshChat(true);
}

syncAutoReload();
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAutoReload(); });

setInterval(async () => {
  if (document.hidden) return;
  await syncAutoReload(); // Änderungen von anderen Geräten übernehmen
  const cid = selectedChatId;
  if (!cid || !_autoReload[cid] || isDeleteMode || _deleting || _historyMode[cid] || _autoReloadBusy) return;
  // Nicht neu laden, solange weiter oben im Verlauf gelesen wird
  const el = document.getElementById('messages');
  if (el.scrollHeight - el.scrollTop - el.clientHeight > 120) return;
  _autoReloadBusy = true;
  refreshChat(true).finally(() => { _autoReloadBusy = false; });
}, AUTO_RELOAD_MS);

async function refreshChat(silent) {
  if (!selectedChatId) return;
  const cid = selectedChatId;
  const gen = _deleteGen;
  if (silent !== true) document.getElementById('messages').classList.add('loading');
  try {
    const msgs = await fetch(api('/api/messages/'+encodeURIComponent(cid)+'?refresh=1')).then(r=>r.json());
    if (!Array.isArray(msgs)) throw new Error('refresh');
    if (cid !== selectedChatId) return; // Chat zwischenzeitlich gewechselt
    if (gen !== _deleteGen || _deleting) return; // währenddessen gelöscht: Stand veraltet
    _lastMsgFingerprint[selectedChatId] = '';
    _view[selectedChatId] = msgs;
    _oldestTs[selectedChatId] = msgs.length ? msgs[0].timestamp : null;
    _noMoreOlder[selectedChatId] = false;
    renderMessages(msgs);
  } catch(e) { if (silent !== true) ask(t('reloadFailed')); } finally {
    document.getElementById('messages').classList.remove('loading');
  }
}

async function refreshAllChats() {
  const btn = document.getElementById('refresh-all-btn');
  btn.disabled = true; btn.classList.add('busy');
  try {
    const r = await fetch(api('/api/refresh-all'), { method: 'POST' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || r.status);
    await loadChats();
    if (selectedChatId) { _lastMsgFingerprint[selectedChatId] = ''; await loadMessages(selectedChatId, true); }
    ask(tf('reloadAllDone', d.added, d.chats));
  } catch(e) { ask(tf('reloadAllError', e.message)); }
  btn.disabled = false; btn.classList.remove('busy');
}

// Fingerprint der letzten gerenderten Nachrichten — verhindert unnötige Re-Renders
const _lastMsgFingerprint = {};

// Pagination: aktuell geladene Nachrichten je Chat (älteste→neueste). Beim
// Hochscrollen werden ältere aus dem Cache nachgeladen und vorne ergänzt.
const _view = {};
const _oldestTs = {};
const _noMoreOlder = {};
let _loadingOlder = false;

function msgFingerprint(msgs) {
  if (!msgs || !msgs.length) return '';
  const last = msgs[msgs.length - 1];
  // Anzahl + letzte ID + Video-mediaFile + ACK-Summe (für sofortige Häkchen-Updates)
  const videoKey = msgs.filter(m => m.type === 'video').map(m => m.id + ':' + (m.mediaFile || '0')).join('|');
  const ackKey = msgs.filter(m => m.fromMe).reduce((s, m) => s + (m.ack || 0), 0);
  // Bearbeitungen (Bot-Streaming, ausgetauschte Buttons) müssen neu rendern
  const editKey = msgs.reduce((s, m) => s + (m.editTs || 0) + (m.buttons ? 1 : 0), 0);
  return msgs.length + ':' + last.id + ':' + (last.mediaFile || '') + ':' + videoKey + ':' + editKey + ':' + ackKey;
}

function updateAckMarksInPlace(msgs) {
  msgs.filter(m => m.fromMe).forEach(m => {
    const row = document.querySelector(\`.bubble-row[data-msgid="\${escHtml(m.id)}"]\`);
    if (!row) return;
    const timeEl = row.querySelector('.bubble-time');
    if (!timeEl) return;
    const d = new Date(m.timestamp);
    const time = d.toLocaleTimeString(locale(), {hour:'2-digit', minute:'2-digit'});
    timeEl.innerHTML = time + ackMark(m.ack || 0);
  });
}

async function loadMessages(chatId, forceRender = false) {
  if (!chatId) return;
  // Im Verlauf-Modus (Suchtreffer-Sprung) den Live-Poll nicht rendern lassen,
  // sonst würde das alte Fenster überschrieben
  if (_historyMode[chatId] && !forceRender) return;
  try {
    const recent = await fetch(api('/api/messages/'+encodeURIComponent(chatId))).then(r=>r.json());
    if (chatId !== selectedChatId) return; // Chat zwischenzeitlich gewechselt → nicht rendern
    if (!Array.isArray(recent)) return; // Serverfehler: bisherigen Stand stehen lassen
    const fp = msgFingerprint(recent);
    if (!forceRender && _lastMsgFingerprint[chatId] === fp) return; // nichts geändert
    const prev = _lastMsgFingerprint[chatId] || '';
    _lastMsgFingerprint[chatId] = fp;
    // Nur ACK geändert? In-Place-Update statt Full-Re-Render
    if (!forceRender && prev && fp.slice(0, fp.lastIndexOf(':')) === prev.slice(0, prev.lastIndexOf(':'))) {
      updateAckMarksInPlace(recent);
      return;
    }
    // Bereits per Hochscrollen geladene ältere Nachrichten erhalten, nur den
    // neuesten Teil auffrischen (neue Nachrichten, Häkchen, Reaktionen)
    let view = _view[chatId];
    if (view && view.length && recent.length) {
      const cut = recent[0].timestamp;
      view = view.filter(m => m.timestamp < cut).concat(recent);
    } else {
      view = recent;
    }
    _view[chatId] = view;
    _oldestTs[chatId] = view.length ? view[0].timestamp : null;
    renderMessages(view);
    if (window.pollReactions) window.pollReactions();
    updateChatStats(chatId);
  } catch(e) {}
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
    const older = await fetch(api('/api/messages/'+encodeURIComponent(chatId)+'?before='+before+'&limit=60')).then(r=>r.json());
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

// "tippt …" im Chat-Kopf — eigener kurzer Poll nur für den offenen Chat
let _typingBusy = false;
async function pollTyping() {
  const chatId = selectedChatId;
  const header = document.getElementById('chat-header');
  if (!chatId) { header.classList.remove('typing'); return; }
  if (_typingBusy) return;
  _typingBusy = true;
  try {
    const d = await fetch(api('/api/typing/'+encodeURIComponent(chatId))).then(r=>r.json());
    if (chatId !== selectedChatId) return;
    let text = t('typing');
    if (d.names && d.names.length === 1) text = d.names[0] + ' ' + t('typingOne');
    else if (d.names && d.names.length > 1) text = d.names.slice(0, 2).join(' ' + t('typingAnd') + ' ') + ' ' + t('typingMany');
    document.getElementById('ch-typing-text').textContent = text;
    header.classList.toggle('typing', !!d.typing);
    const pres = document.getElementById('ch-presence');
    pres.textContent = presenceText(d.presence);
    pres.classList.toggle('is-online', !!(d.presence && d.presence.state === 'online'));
  } catch(e) {} finally { _typingBusy = false; }
}
setInterval(() => { if (!document.hidden) pollTyping(); }, 1500);

function presenceText(p) {
  if (!p) return '';
  if (p.state === 'online') return t('presOnline');
  if (p.state === 'offline' && p.at) {
    const d = new Date(p.at), now = new Date(), y = new Date(now);
    y.setDate(now.getDate() - 1);
    const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return tf('presToday', time);
    if (d.toDateString() === y.toDateString()) return tf('presYesterday', time);
    const opts = d.getFullYear() === now.getFullYear() ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' };
    return tf('presDate', d.toLocaleDateString(locale(), opts), time);
  }
  return t({ recently: 'presRecently', lastWeek: 'presLastWeek', lastMonth: 'presLastMonth' }[p.state] || 'presLongAgo');
}

async function updateChatStats(chatId) {
  if (chatId !== selectedChatId) return;
  try {
    const s = await fetch(api('/api/stats?chat='+encodeURIComponent(chatId))).then(r=>r.json());
    if (chatId !== selectedChatId) return;
    const n = v => Number(v || 0).toLocaleString(locale());
    const since = s.first ? ' ' + t('statsSince') + ' ' + new Date(s.first).toLocaleDateString(locale()) : '';
    const total = n(s.total) + ' ' + t('statsMsg');
    document.getElementById('ch-stats').textContent = total;
    document.getElementById('contact-modal-stats').textContent = total + since + ', ' + n(s.sent) + ' ' + t('statsSent') + ', '
      + n(s.received) + ' ' + t('statsReceived') + (s.photos ? ', ' + n(s.photos) + ' ' + t(s.photos === 1 ? 'photoMsg' : 'statsPhotos') : '');
  } catch(e) {}
}

// Optimistisches Senden: eigene, noch nicht vom Server bestätigte Nachrichten
// je Chat. Werden von renderMessages ausgegraut ans Ende gehängt und nach der
// Server-Antwort wieder entfernt (dann kommt die echte Nachricht aus dem Poll).
const _pendingSend = {};
let _pendingSeq = 0;

function dropPending(chatId, tmpId) {
  const arr = _pendingSend[chatId];
  if (!arr) return;
  const i = arr.findIndex(function(p){ return p.tmpId === tmpId; });
  if (i >= 0) arr.splice(i, 1);
}

function renderMessages(msgs, opts) {
  if (isDeleteMode) return;
  const el = document.getElementById('messages');
  const _pend = _pendingSend[selectedChatId] || [];
  if ((!msgs||!msgs.length) && !_pend.length) { el.innerHTML='<div class="empty-msg">'+t('noMessages')+'</div>'; updateScrollDown(); return; }
  msgs = msgs || [];
  const preserve = opts && opts.preserveScroll; // beim Vorne-Anfügen (Hochscrollen) Position halten
  const _prevScrollHeight = el.scrollHeight;
  const _prevScrollTop = el.scrollTop;
  const wasAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  const prevCount = lastMsgCount[selectedChatId] || 0;
  lastMsgCount[selectedChatId] = msgs.length;
  // Album-Gruppierung: gleiche groupedId → gemeinsames Foto-Grid
  var _albumSeen = {}, _absorbed = {}, _items = [];
  for (var _i = 0; _i < msgs.length; _i++) {
    var _m = msgs[_i];
    if (_m.groupedId && _m.type === 'photo' && !_albumSeen[_m.groupedId]) {
      var _al = msgs.filter(function(am){ return am.groupedId === _m.groupedId && am.type === 'photo'; });
      _albumSeen[_m.groupedId] = true;
      _al.slice(1).forEach(function(am){ _absorbed[am.id] = true; });
      _items.push({ isAlbum: true, albumMsgs: _al, m: _al[0] });
    } else if (!_absorbed[_m.id]) {
      _items.push({ isAlbum: false, m: _m });
    }
  }
  let lastDate='', lastSender='';
  const _rowsHtml = _items.map(function(item) {
    var m = item.m;
    const d=new Date(m.timestamp);
    const dateStr=d.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit',year:'numeric'});
    let sep='';
    if(dateStr!==lastDate){sep=\`<div class="day-sep">\${dayLabel(d)}</div>\`;lastDate=dateStr;}
    const senderHtml = m.sender && (sep || m.sender !== lastSender) ? \`<div class="bubble-sender">\${escHtml(m.sender)}</div>\` : '';
    lastSender = m.sender || '';
    const time=d.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});
    let content='';
    const isPhoto = m.type==='photo'&&m.mediaFile;
    const isDoc = m.type==='document'&&m.filename;
    const isVoice = m.type==='voice';
    const isVideo = m.type==='video';
    const quotedHtml = m.quotedMsg ? \`<div class="quoted-block"><div class="quoted-sender">\${escHtml(m.quotedMsg.contact||'')}</div><div class="quoted-text">\${escHtml(m.quotedMsg.body||'')}</div></div>\` : '';
    if (item.isAlbum) {
      var _grid = item.albumMsgs.map(function(am){
        if (!am.mediaFile) return '<div class="album-gap">${_SVG.imageOn}</div>';
        return '<img class="msg-img" src="'+BASE+'/api/media/'+encodeURIComponent(am.mediaFile)+'" tabindex="0" role="button" alt="'+t('photoMsg')+'" loading="lazy" onclick="event.stopPropagation();openLightbox(this.src)">';
      }).join('');
      content = '<span class="photo-placeholder">'+item.albumMsgs.length+' '+t('statsPhotos')+'</span><div class="album">'+_grid+'</div>';
      var _cap = '', _capEnts; for (var _ci=item.albumMsgs.length-1;_ci>=0;_ci--){ if(item.albumMsgs[_ci].body){_cap=item.albumMsgs[_ci].body;_capEnts=item.albumMsgs[_ci].ents;break;} }
      if (_cap) content += '<div class="photo-caption">'+formatText(_cap,_capEnts)+'</div>';
    } else if(isVoice){
      content = m.mediaFile
        ? \`<audio controls src="\${BASE}/api/media/\${encodeURIComponent(m.mediaFile)}"></audio>\`
        : t('voiceMsg');
    } else if(isVideo){
      content = m.mediaFile
        ? \`<span class="photo-placeholder">\${t('videoMsg')}</span><div class="video-row"><video controls src="\${BASE}/api/media/\${encodeURIComponent(m.mediaFile)}"></video><button class="icon-btn" onclick="deleteVideo('\${escHtml(m.id)}')" title="\${t('videoDeleteDisk')}" aria-label="\${t('videoDeleteDisk')}">${_SVG.trash}</button></div>\`
        : (() => {
            const sz = m.videoSize || 0;
            const mb = sz ? ' · ' + (sz/1024/1024).toFixed(1) + ' MB' : '';
            const tooBig = sz > ${VIDEO_MAX_MB}*1024*1024;
            return tooBig
              ? \`\${t('videoTooBig')}\${mb}\`
              : \`<button class="bubble-text-btn" data-msgid="\${escHtml(m.id)}" onclick="fetchVideo(this)">\${t('videoDownload')}\${mb}</button>\`;
          })()
      if(m.mediaFile && m.body) content+=\`<div class="media-note">\${formatText(m.body,m.ents)}</div>\`;
    } else if(isPhoto){
      content=\`<span class="photo-placeholder">\${t('photoMsg')}</span><img class="msg-img" src="\${BASE}/api/media/\${encodeURIComponent(m.mediaFile)}" tabindex="0" role="button" alt="\${t('photoMsg')}" loading="lazy" onclick="event.stopPropagation();openLightbox(this.src)">\`;
      if(m.body) content+=\`<div class="photo-caption">\${formatText(m.body,m.ents)}</div>\`;
    } else if(isDoc){
      content=\`<div class="bubble-doc">${_SVG.doc}<div class="doc-info"><span class="doc-name">\${escHtml(m.filename)}</span></div></div>\`;
      if(m.body) content+=\`<div class="media-note">\${formatText(m.body,m.ents)}</div>\`;
    } else {
      content=formatText(m.body,m.ents);
    }
    const ack = m.fromMe ? ackMark(m.ack || 0) : '';
    // Album: Reactions aller Fotos zusammenführen
    var _reactSrc = m.reactions, _myReactSrc = m.myReaction;
    if (item.isAlbum) {
      var _merged = {};
      var _myMerged = null;
      item.albumMsgs.forEach(function(am){
        if (am.reactions) Object.entries(am.reactions).forEach(function(e){ _merged[e[0]] = (_merged[e[0]]||0) + e[1]; });
        if (am.myReaction && !_myMerged) _myMerged = am.myReaction;
      });
      _reactSrc = Object.keys(_merged).length ? _merged : null;
      _myReactSrc = _myMerged;
    }
    const reactBadges = _reactSrc ? Object.entries(_reactSrc).filter(function(e){return e[1]>0;}).map(function(e){var em=e[0],cnt=e[1],own=_myReactSrc===em;return '<button class="reaction-badge'+(own?' own':'')+'" data-emoji="'+em+'" data-own="'+own+'">'+em+(cnt>1?' '+cnt:'')+'</button>';}).join('') : '';
    const reactBar = reactBadges ? '<div class="reactions-bar">'+reactBadges+'</div>' : '';
    const kbHtml = (!item.isAlbum && m.buttons && m.buttons.length) ? '<div class="bot-kb">' + m.buttons.map(function(r, ri){
      return '<div class="bot-kb-row">' + r.map(function(b, ci){
        var cls = 'bot-kb-btn' + (b.kind === 'unsupported' ? ' disabled' : '');
        var tip = b.kind === 'url' ? escHtml(b.url || '') : b.kind === 'unsupported' ? t('kbUnsupported') : '';
        return '<button class="' + cls + '" data-kind="' + escHtml(b.kind || '') + '" data-row="' + ri + '" data-col="' + ci + '"' + (tip ? ' title="' + tip + '"' : '') + '>' + escHtml(b.text || '') + (b.kind === 'url' ? '${_SVG.ext}' : '') + '</button>';
      }).join('') + '</div>';
    }).join('') + '</div>' : '';
    const chatForReply = allChats.find(c=>c.id===selectedChatId);
    const replyContact = m.fromMe ? t('me') : (m.sender||chatForReply?.name||selectedChatId||'');
    const replyPreview = escAttr((m.body||(m.type==='voice'?t('voiceMsg'):m.type==='photo'?t('photoMsg'):m.type==='video'?t('videoMsg'):'')).slice(0,60));
    const tgMsgRawId = m.id.split('_').pop();
    const innerDiv = \`<div class="bubble\${isVoice?' voice-wrap':''}\${(isPhoto||item.isAlbum)?' photo-bubble':''}">\${senderHtml}\${quotedHtml}\${content}<span class="bubble-time">\${time}\${ack}</span></div>\`;
    var _albumAttr = item.isAlbum ? ' data-albumids="'+item.albumMsgs.map(function(am){return escHtml(am.id);}).join(',')+'"' : '';
    return sep+\`<div class="bubble-row \${m.fromMe?'out':'in'}" data-msgid="\${escHtml(m.id)}"\${_albumAttr} data-chatid="\${escHtml(selectedChatId)}"><div class="bubble-row-inner">\${innerDiv}\${kbHtml}\${reactBar}<div class="msg-acts"><button class="icon-btn react-btn"\${reactBadges?' style="display:none"':''} title="\${t('btnReact')}" aria-label="\${t('btnReact')}">${_SVG.smile}</button><button class="icon-btn fwd-btn" title="\${t('btnForward')}" aria-label="\${t('btnForward')}">${_SVG.fwd}</button><button class="icon-btn reply-btn" data-msgid="\${escHtml(m.id)}" data-contact="\${escAttr(replyContact)}" data-preview="\${replyPreview}" data-tgid="\${tgMsgRawId}" title="\${t('btnReplyMsg')}" aria-label="\${t('btnReplyMsg')}">${_SVG.reply}</button></div></div></div>\`;
  }).join('');
  // Noch nicht bestätigte eigene Nachrichten ganz unten anhängen (ausgegraut)
  let _pendHtml = '';
  _pend.forEach(function(p) {
    const pd = new Date(p.timestamp);
    const pDateStr = pd.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit',year:'numeric'});
    let pSep = '';
    if (pDateStr !== lastDate) { pSep = \`<div class="day-sep">\${dayLabel(pd)}</div>\`; lastDate = pDateStr; }
    const pTime = pd.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});
    const pQuoted = p.quoted
      ? \`<div class="quoted-block"><div class="quoted-sender">\${escHtml(p.quoted.contact||'')}</div><div class="quoted-text">\${escHtml(p.quoted.preview||'')}</div></div>\`
      : '';
    _pendHtml += pSep + \`<div class="bubble-row out pending" data-pendingid="\${escHtml(p.tmpId)}"><div class="bubble-row-inner"><div class="bubble">\${pQuoted}\${formatText(p.body)}<span class="bubble-time">\${pTime}<span class="msg-pending" role="img" aria-label="\${t('sending')}">${_SVG.clock}</span></span></div></div></div>\`;
  });
  el.innerHTML = _rowsHtml + _pendHtml;
  if (preserve) el.scrollTop = _prevScrollTop + (el.scrollHeight - _prevScrollHeight);
  else if (wasAtBottom || msgs.length > prevCount || _pend.length) el.scrollTop = el.scrollHeight;
  updateScrollDown();
}

let _attachFile = null;
let _replyMsgId = null, _replyTgId = null, _replyContact = null, _replyPreview = null;

function setReply(msgId, contact, preview, tgId) {
  _replyMsgId = msgId; _replyTgId = tgId; _replyContact = contact; _replyPreview = preview;
  document.getElementById('reply-bar-sender').textContent = contact;
  document.getElementById('reply-bar-text').textContent = preview;
  document.getElementById('reply-bar').classList.add('active');
  document.getElementById('msg-input').focus();
}
function clearReply() {
  _replyMsgId = null; _replyTgId = null; _replyContact = null; _replyPreview = null;
  document.getElementById('reply-bar').classList.remove('active');
}

async function fetchVideo(el) {
  const msgId = el.dataset.msgid;
  if (!msgId) return;
  el.textContent = '…';
  el.disabled = true;
  try {
    const r = await fetch(api('/api/fetch-video'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgId })
    }).then(r => r.json());
    if (r.success) {
      _lastMsgFingerprint[selectedChatId] = ''; // Cache invalidieren → forceRender
      await loadMessages(selectedChatId);
      loadStorage();
    } else {
      el.textContent = r.error || t('errShort');
      el.disabled = false;
    }
  } catch(e) {
    el.textContent = t('errShort');
    el.disabled = false;
  }
}

async function deleteVideo(msgId) {
  if (!await ask(t('videoDeleteAsk'), t('btnDelete'), true)) return;
  try {
    await fetch(api('/api/delete-video'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgId })
    });
    await loadMessages(selectedChatId);
    loadStorage();
  } catch(e) { console.error('deleteVideo:', e.message); }
}

function openSelectedContact() {
  const c = allChats.find(x => x.id === selectedChatId);
  if (c) openContactInfo(c);
}
async function openContactInfo(chat) {
  const el = id => document.getElementById('contact-modal' + id);
  const pic = el('-pic');
  el('').dataset.c = avatarColor(chat.name || chat.id);
  el('-name').textContent = chat.name || chat.id;
  ['-sub', '-number', '-about'].forEach(id => { el(id).textContent = ''; });
  pic.innerHTML = avatarContent(chat);
  pic.dataset.avid = chat.id;
  if (_avatarState.get(chat.id) === 'loaded') applyAvatar(pic, chat.id); else queueAvatars([chat]);
  el('').showModal();
  updateChatStats(chat.id);
  try {
    const d = await fetch(api('/api/contact/' + encodeURIComponent(chat.id))).then(r => r.json());
    if (pic.dataset.avid !== chat.id) return;
    if (d.name) el('-name').textContent = d.name;
    el('-sub').textContent = d.username ? '@' + d.username : '';
    el('-number').textContent = d.phone ? '+' + d.phone : '';
    el('-about').textContent = d.about || '';
  } catch(e) {}
}
function closeContactModal() { document.getElementById('contact-modal').close(); }

let _fwdMsgId = null;
function openFwdModal(msgId) {
  _fwdMsgId = msgId;
  document.getElementById('fwd-search').value = '';
  renderFwdList(allChats);
  document.getElementById('fwd-modal').showModal();
  document.getElementById('fwd-search').focus();
}
function closeFwdModal() { document.getElementById('fwd-modal').close(); _fwdMsgId = null; }
function filterFwdChats() {
  const q = document.getElementById('fwd-search').value.toLowerCase();
  renderFwdList(q ? allChats.filter(c=>(c.name||'').toLowerCase().includes(q)) : allChats);
}
function renderFwdList(chats) {
  const list = document.getElementById('fwd-chat-list');
  list.innerHTML = chats.map(c =>
    \`<button class="fwd-chat-item" data-c="\${avatarColor(c.name||c.id)}" data-id="\${escHtml(c.id)}" onclick="forwardTo(this.dataset.id)">\${chatAvatar(c)}<div>\${escHtml(c.name||c.id)}</div></button>\`
  ).join('') || '<div class="list-empty">' + escHtml(t('noChats')) + '</div>';
  list.querySelectorAll('[data-avid]').forEach(el => applyAvatar(el, el.dataset.avid));
}
async function forwardTo(chatId) {
  const msgId = _fwdMsgId;
  closeFwdModal();
  if (!msgId) return;
  try {
    const r = await fetch(api('/api/forward'), { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ msgId, to: chatId }) });
    if (r.ok && chatId === selectedChatId) { _lastMsgFingerprint[chatId] = ''; await loadMessages(chatId); }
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
  document.getElementById('attach-bar').classList.add('active');
}

function onFileSelected(input) {
  attachFile(input.files[0]);
  input.value = '';
}

function clearAttach() {
  _attachFile = null;
  document.getElementById('attach-bar').classList.remove('active');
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
      await loadMessages(selectedChatId);
      await loadChats();
    } catch(e) {}
    return;
  }
  if (!text) return;
  const replyId = _replyMsgId, replyTgId = _replyTgId;
  const replyQuoted = replyId ? { contact: _replyContact, preview: _replyPreview } : null;
  clearReply();
  inp.value=''; inp.style.height='';
  // Bubble sofort ausgegraut anzeigen, statt auf den Roundtrip zu warten
  const chatId = selectedChatId;
  const tmpId = 'p' + (++_pendingSeq);
  (_pendingSend[chatId] = _pendingSend[chatId] || []).push({ tmpId, body: text, timestamp: Date.now(), quoted: replyQuoted });
  renderMessages(_view[chatId] || []);
  try {
    const endpoint = replyId ? api('/api/reply') : api('/api/send');
    const payload = replyId
      ? { to: chatId, message: text, replyToTgId: replyTgId }
      : { to: chatId, message: text };
    const r = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(r=>r.json()).catch(function(){ return null; });
    dropPending(chatId, tmpId);
    if (!r || !r.success) {
      // Fehlgeschlagen: Platzhalter weg, Text zurück ins Eingabefeld
      if (chatId === selectedChatId) { inp.value = text; autoResize(inp); renderMessages(_view[chatId] || []); }
      return;
    }
    if (text.startsWith('/')) loadCustomCmds(chatId);
    await loadMessages(chatId, true);
    await loadChats();
  } catch(e) {
    dropPending(chatId, tmpId);
    if (chatId === selectedChatId) { inp.value = text; autoResize(inp); renderMessages(_view[chatId] || []); }
  }
}

function handleKey(e) {
  if (cmdListKey(e)) return;
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMsg();}
}

// Befehlsmenü über dem Eingabefeld, wie in der Telegram-App: eigene Befehle
// (★, pro Chat auf dem Server), zuletzt gesendete (↺) und vom Bot gemeldete.
// Erscheint beim Tippen von "/" am Anfang oder über den "/"-Knopf.
const RECENT_CMD_SHOWN = 8;
let _cmds = [], _cmdsChat = null, _cmdShown = [], _cmdActive = 0;
let _pinned = [], _recent = [];
async function loadBotCommands(chatId) {
  _cmds = []; _pinned = []; _recent = []; _cmdsChat = chatId; closeCmdList();
  const enc = encodeURIComponent(chatId);
  const [b, c] = await Promise.all([
    fetch(api('/api/bot-commands/'+enc)).then(r=>r.json()).catch(()=>({})),
    fetch(api('/api/custom-commands/'+enc)).then(r=>r.json()).catch(()=>({})),
  ]);
  if (chatId !== selectedChatId) return;
  _cmds = b.commands || [];
  _applyCustom(c);
}
async function loadCustomCmds(chatId) {
  try {
    const c = await fetch(api('/api/custom-commands/'+encodeURIComponent(chatId))).then(r=>r.json());
    if (chatId === selectedChatId) _applyCustom(c);
  } catch(e) {}
}
function _applyCustom(c) {
  _pinned = (c && c.pinned) || []; _recent = (c && c.recent) || [];
  document.getElementById('cmd-toggle').classList.toggle('has-cmds', _cmds.length + _pinned.length + _recent.length > 0);
}
function _cmdEntries(filter) {
  const f = (filter || '').toLowerCase();
  const hit = (text, desc) => !f || text.slice(1).toLowerCase().includes(f) || (desc || '').toLowerCase().includes(f);
  const out = [];
  _pinned.forEach((p, i) => { if (hit(p.text, p.desc)) out.push({ kind: 'pin', idx: i, text: p.text, desc: p.desc || '', insert: p.insert }); });
  // Was der Bot schon selbst im Menü anbietet oder angeheftet ist, nicht doppelt zeigen
  const botSet = new Set(_cmds.map(c => '/' + c.command.toLowerCase()));
  const pinSet = new Set(_pinned.map(p => p.text));
  let n = 0;
  for (const r of _recent) {
    if (n >= RECENT_CMD_SHOWN) break;
    if (pinSet.has(r) || (!r.includes(' ') && botSet.has(r.split('@')[0].toLowerCase()))) continue;
    n++;
    if (hit(r, '')) out.push({ kind: 'recent', text: r, desc: '' });
  }
  _cmds.forEach(c => { if (hit('/' + c.command, c.description)) out.push({ kind: 'bot', text: '/' + c.command, desc: c.description || '' }); });
  return out;
}
function _cmdFilter() { return document.getElementById('msg-input').value.replace(/^\\//, ''); }
function renderCmdList(filter) {
  const list = document.getElementById('cmd-list');
  _cmdShown = _cmdEntries(filter);
  if (_cmdActive >= _cmdShown.length) _cmdActive = 0;
  const kind = { pin: '${_SVG.starOn}', recent: '${_SVG.history}', bot: '${_SVG.slash}' };
  const actBtn = (act, key, icon) => '<button type="button" class="icon-btn" data-act="'+act+'" title="'+escAttr(t(key))+'" aria-label="'+escAttr(t(key))+'">'+icon+'</button>';
  list.innerHTML = _cmdShown.map((c, i) => {
    const acts = c.kind === 'pin'
      ? actBtn('edit', 'cmdEdit', '${_SVG.pencil}')
      : c.kind === 'recent'
        ? actBtn('pin', 'cmdPin', '${_SVG.star}') + actBtn('forget', 'cmdForget', '${_SVG.x}')
        : '';
    return '<div class="cmd-item'+(i===_cmdActive?' active':'')+'" data-idx="'+i+'"><span class="cmd-kind">'+kind[c.kind]+'</span><span class="cmd-name">'+escHtml(c.text)+'</span><span class="cmd-desc">'+escHtml(c.desc)+'</span>'+acts+'</div>';
  }).join('') + '<div class="cmd-item cmd-add" data-act="add"><span class="cmd-kind">${_SVG.plus}</span><span class="cmd-name">'+escHtml(t('cmdAdd'))+'</span></div>';
  list.classList.add('open');
}
function closeCmdList() { document.getElementById('cmd-list').classList.remove('open'); _cmdShown = []; _cmdActive = 0; }
function onCmdInput() {
  const v = document.getElementById('msg-input').value;
  const m = /^\\/(\\S*)$/.exec(v);
  if (m) renderCmdList(m[1]); else closeCmdList();
}
function toggleCmdList(e) {
  if (e) e.stopPropagation();
  if (document.getElementById('cmd-list').classList.contains('open')) { closeCmdList(); return; }
  _cmdActive = 0;
  renderCmdList('');
  // Änderungen von anderen Geräten nachziehen
  const chatId = selectedChatId;
  loadCustomCmds(chatId).then(() => { if (chatId === selectedChatId && document.getElementById('cmd-list').classList.contains('open')) renderCmdList(''); });
}
function pickCmd(idx) {
  const c = _cmdShown[idx];
  if (!c) return;
  closeCmdList();
  const inp = document.getElementById('msg-input');
  if (c.insert) { inp.value = c.text.endsWith(' ') ? c.text : c.text + ' '; autoResize(inp); inp.focus(); return; }
  inp.value = c.text;
  sendMsg();
}
function cmdListKey(e) {
  if (!document.getElementById('cmd-list').classList.contains('open')) return false;
  if (e.key === 'Escape') { closeCmdList(); return true; }
  if (!_cmdShown.length) { if (e.key === 'Enter') closeCmdList(); return false; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    _cmdActive = (_cmdActive + (e.key === 'ArrowDown' ? 1 : -1) + _cmdShown.length) % _cmdShown.length;
    renderCmdList(_cmdFilter());
    return true;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    const c = _cmdShown[_cmdActive];
    if (c) { const inp = document.getElementById('msg-input'); inp.value = c.text + ' '; closeCmdList(); }
    return true;
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    // Exakt getippter Befehl geht vor, solange nicht mit den Pfeiltasten gewählt wurde
    const typed = document.getElementById('msg-input').value.trim().toLowerCase();
    const exact = _cmdShown.findIndex(c => c.text.toLowerCase() === typed);
    pickCmd(_cmdActive === 0 && exact >= 0 ? exact : _cmdActive);
    return true;
  }
  return false;
}
document.getElementById('cmd-list').addEventListener('click', function(e) {
  const it = e.target.closest('.cmd-item');
  if (!it) return;
  const act = e.target.closest('[data-act]');
  if (act && act.dataset.act === 'add') {
    const v = document.getElementById('msg-input').value.trim();
    openCmdDialog(-1, v.startsWith('/') ? v : '/');
    return;
  }
  const c = _cmdShown[parseInt(it.dataset.idx, 10)];
  if (!c) return;
  if (act) {
    e.stopPropagation();
    if (act.dataset.act === 'edit') openCmdDialog(c.idx);
    else if (act.dataset.act === 'pin') openCmdDialog(-1, c.text);
    else if (act.dataset.act === 'forget') forgetRecentCmd(c.text);
    return;
  }
  pickCmd(parseInt(it.dataset.idx, 10));
});

// Dialog für eigene Befehle
let _cmdEditIdx = -1;
function openCmdDialog(idx, text) {
  closeCmdList();
  _cmdEditIdx = idx;
  const p = idx >= 0 ? _pinned[idx] : null;
  document.getElementById('cmd-modal-title').textContent = t(p ? 'cmdEditTitle' : 'cmdAddTitle');
  document.getElementById('cmd-f-text').value = p ? p.text : (text || '/');
  document.getElementById('cmd-f-desc').value = p ? (p.desc || '') : '';
  document.getElementById('cmd-f-insert').checked = p ? !!p.insert : false;
  document.getElementById('cmd-f-error').textContent = '';
  document.getElementById('cmd-f-del').style.display = p ? '' : 'none';
  document.getElementById('cmd-modal').showModal();
  document.getElementById(p || (text && text.length > 1) ? 'cmd-f-desc' : 'cmd-f-text').focus();
}
function closeCmdDialog() { document.getElementById('cmd-modal').close(); }
async function _savePinned(list) {
  const chatId = selectedChatId;
  const r = await fetch(api('/api/custom-commands/'+encodeURIComponent(chatId)+'/pinned'), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pinned: list })
  }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!r) return false;
  if (chatId === selectedChatId) _applyCustom(r);
  return true;
}
async function saveCmdDialog() {
  const err = document.getElementById('cmd-f-error');
  const text = document.getElementById('cmd-f-text').value.trim();
  if (text.length < 2 || !text.startsWith('/')) { err.textContent = t('cmdErrSlash'); return; }
  const list = _pinned.slice();
  if (list.some((p, i) => p.text === text && i !== _cmdEditIdx)) { err.textContent = t('cmdErrDup'); return; }
  const item = { text, desc: document.getElementById('cmd-f-desc').value.trim(), insert: document.getElementById('cmd-f-insert').checked };
  if (_cmdEditIdx >= 0) list[_cmdEditIdx] = item; else list.push(item);
  if (await _savePinned(list)) closeCmdDialog(); else err.textContent = t('cmdErrSave');
}
async function deleteCmdDialog() {
  if (_cmdEditIdx < 0) return;
  if (await _savePinned(_pinned.filter((p, i) => i !== _cmdEditIdx))) closeCmdDialog();
  else document.getElementById('cmd-f-error').textContent = t('cmdErrSave');
}
function cmdDialogKey(e) {
  if (e.key === 'Enter') { e.preventDefault(); saveCmdDialog(); }
}
async function forgetRecentCmd(text) {
  const chatId = selectedChatId;
  const r = await fetch(api('/api/custom-commands/'+encodeURIComponent(chatId)+'/recent/remove'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text })
  }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (r && chatId === selectedChatId) { _applyCustom(r); renderCmdList(_cmdFilter()); }
}
document.addEventListener('click', function(e) {
  if (!e.target.closest('#cmd-list') && !e.target.closest('#cmd-toggle')) closeCmdList();
});
function autoResize(el) { el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,120)+'px'; }

async function deleteMsg(chatId, msgId, row) {
  _deleting++; _deleteGen++;
  try {
    const [ok] = await Promise.all([
      deleteOnServer(chatId, msgId),
      row ? _vanishRow(row) : null,
    ]);
    if (!ok && chatId === selectedChatId) { renderMessages(_view[chatId] || []); return; } // fehlgeschlagen: Nachricht wieder zeigen
    await loadMessages(chatId);
    loadChats();
  } finally { _deleting--; }
}
// Löscheffekt wie in der Telegram-App: die Blase zerfällt von links nach
// rechts in Staub, danach schließt sich die Lücke
function _vanishRow(row) {
  const bubble = row.querySelector('.bubble, .voice-wrap') || row;
  const r = bubble.getBoundingClientRect();
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.querySelectorAll('button').forEach(b => { b.style.visibility = 'hidden'; });
  const collapse = () => new Promise(res => {
    const h = row.offsetHeight;
    row.style.overflow = 'hidden';
    const a = row.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = res; a.oncancel = res;
  });
  if (reduce || !r.width || !r.height || !bubble.animate) {
    if (!bubble.animate) return Promise.resolve();
    return bubble.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(collapse, collapse);
  }
  const SWEEP = 420;
  const cs = getComputedStyle(bubble);
  const rgb = v => { const m = (v || '').match(/[0-9.]+/g); return m && (m.length < 4 || +m[3] > 0) ? m.slice(0, 3).map(Number) : null; };
  const bg = rgb(cs.backgroundColor) || [140, 150, 160], fg = rgb(cs.color) || bg;
  const cv = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:500';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const step = Math.max(3, Math.sqrt(r.width * r.height / 900));
  const parts = [];
  for (let x = 0; x < r.width; x += step) for (let y = 0; y < r.height; y += step) {
    const c = Math.random() < 0.25 ? fg : bg;
    parts.push({ x: r.left + x, y: r.top + y, d: x / r.width * SWEEP + Math.random() * 60,
      vx: 0.02 + Math.random() * 0.07, vy: -(0.015 + Math.random() * 0.06), life: 450 + Math.random() * 400,
      s: 1.5 + Math.random() * 1.5, c: 'rgb(' + c.join(',') + ')' });
  }
  const t0 = performance.now();
  (function frame(now) {
    const el = now - t0; let alive = false;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      const t = el - p.d;
      if (t < 0) { alive = true; continue; }
      if (t > p.life) continue;
      alive = true;
      ctx.globalAlpha = 1 - t / p.life; ctx.fillStyle = p.c;
      ctx.fillRect(p.x + p.vx * t, p.y + p.vy * t - 0.00003 * t * t, p.s, p.s);
    }
    if (alive) requestAnimationFrame(frame); else cv.remove();
  })(t0);
  return bubble.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: SWEEP, easing: 'linear', fill: 'forwards' })
    .finished.then(collapse, collapse);
}
// Strg+Shift+Rechtsklick auf eine Nachricht löscht sie sofort (ohne Rückfrage);
// ein normaler Rechtsklick behält das Browsermenü
const _isQuickDelete = e => (e.ctrlKey || e.metaKey) && e.shiftKey;
// Shift+Maustaste würde sonst Text markieren
document.getElementById('messages').addEventListener('mousedown', e => {
  if (e.button === 2 && _isQuickDelete(e) && !isDeleteMode) e.preventDefault();
});
document.getElementById('messages').addEventListener('contextmenu', e => {
  if (!_isQuickDelete(e) || isDeleteMode) return;
  const row = e.target.closest('.bubble-row');
  if (!row || !row.dataset.msgid || row.classList.contains('deleting')) return;
  e.preventDefault();
  row.classList.add('deleting');
  deleteMsg(row.dataset.chatid || selectedChatId, rowIds(row), row);
});
document.getElementById('messages').addEventListener('click', e => {
  if (isDeleteMode) {
    var row = e.target.closest('.bubble-row');
    if (row && row.dataset.msgid) toggleSelected(row);
    return;
  }
  const fwd = e.target.closest('.fwd-btn');
  if (fwd) { openFwdModal(rowIds(fwd.closest('.bubble-row'))); return; }
  const rpl = e.target.closest('.reply-btn');
  if (rpl) { setReply(rpl.dataset.msgid, rpl.dataset.contact, rpl.dataset.preview, rpl.dataset.tgid); return; }
  const kb = e.target.closest('.bot-kb-btn');
  if (kb) { pressBotButton(kb); return; }
});

document.getElementById('messages').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (isDeleteMode && e.target.matches('.bubble-row[data-msgid]')) { e.preventDefault(); toggleSelected(e.target); }
  else if (!isDeleteMode && e.target.matches('.msg-img')) { e.preventDefault(); e.target.click(); }
});

async function pressBotButton(el) {
  const row = el.closest('.bubble-row');
  const msgId = row && row.dataset.msgid;
  if (!msgId || el.classList.contains('disabled') || el.classList.contains('busy')) return;
  const r = +el.dataset.row, c = +el.dataset.col;
  const m = (_view[selectedChatId] || []).find(function(x){ return x.id === msgId; });
  const b = m && m.buttons && m.buttons[r] && m.buttons[r][c];
  if (!b) return;
  if (b.kind === 'url') { if (/^https?:/i.test(b.url || '')) window.open(b.url, '_blank', 'noopener'); return; }
  if (b.kind === 'copy') { try { await navigator.clipboard.writeText(b.copy || ''); } catch(err) {} return; }
  if (b.kind === 'reply') {
    const inp = document.getElementById('msg-input');
    inp.value = b.text || '';
    sendMsg();
    return;
  }
  if (b.kind !== 'callback') return;
  el.classList.add('busy');
  try {
    const res = await fetch(api('/api/bot-callback'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgId: msgId, row: r, col: c })
    });
    const d = await res.json().catch(function(){ return {}; });
    if (!res.ok || !d.success) { ask(t('kbError') + (d.error || res.status)); return; }
    if (d.message) ask(d.message);
    if (d.url && /^https?:/i.test(d.url)) window.open(d.url, '_blank', 'noopener');
    _lastMsgFingerprint[selectedChatId] = '';
    await loadMessages(selectedChatId);
  } catch(err) {
    ask(t('kbError') + err.message);
  } finally {
    el.classList.remove('busy');
  }
}

// ── Emoji picker ───────────────────────────────────────────────────────────────
const EMOJI_RECENT_KEY = 'tg_emoji_recent';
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
function emojiRecentList(){ try { return JSON.parse(localStorage.getItem(EMOJI_RECENT_KEY) || '[]'); } catch(e) { return []; } }
function pushEmojiRecent(emoji){
  let list = emojiRecentList().filter(e => e !== emoji);
  list.unshift(emoji);
  if (list.length > 30) list = list.slice(0, 30);
  try { localStorage.setItem(EMOJI_RECENT_KEY, JSON.stringify(list)); } catch(e) {}
}
function emojiCatItems(key){
  if (key === 'recent') return emojiRecentList().map(e => [e, '']);
  const c = EMOJI_CATS.find(c => c.key === key);
  return c ? c.items : [];
}
function renderEmojiGrid(items){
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
    const b = document.createElement('button');
    b.className = 'emoji-btn';
    b.type = 'button';
    b.textContent = it[0];
    b.onclick = () => insertEmoji(it[0]);
    frag.appendChild(b);
  }
  grid.appendChild(frag);
}
function setEmojiCat(key){
  _emojiActiveCat = key;
  document.querySelectorAll('#emoji-tabs .emoji-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.cat === key));
  renderEmojiGrid(emojiCatItems(key));
  const grid = document.getElementById('emoji-grid');
  if (grid) grid.scrollTop = 0;
}
function buildEmojiTabs(){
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
    b.title = t(EMOJI_CAT_I18N[key]); b.setAttribute('aria-label', b.title);
    b.onclick = (ev) => { ev.stopPropagation(); const s = document.getElementById('emoji-search'); if (s) s.value = ''; setEmojiCat(key); };
    tabs.appendChild(b);
  }
}
function onEmojiSearch(q){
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
function toggleEmojiPicker(evt){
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
function insertEmoji(emoji){const inp=document.getElementById('msg-input');const s=inp.selectionStart,e=inp.selectionEnd;inp.value=inp.value.slice(0,s)+emoji+inp.value.slice(e);inp.selectionStart=inp.selectionEnd=s+emoji.length;inp.focus();autoResize(inp);pushEmojiRecent(emoji);}
document.addEventListener('click',e=>{if(!e.target.closest('#emoji-picker')&&!e.target.closest('#emoji-toggle'))document.getElementById('emoji-picker').classList.remove('open');});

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

// ── Reactions ─────────────────────────────────────────────────────────────────
(function(){
  const REACTION_EMOJIS = ['👍','👎','❤️','🔥','😂','😮','😢','🙏'];
  let pickerTargetMsgId = null;

  const picker = document.createElement('div');
  picker.id = 'reaction-picker';
  REACTION_EMOJIS.forEach(e => {
    const btn = document.createElement('button');
    btn.textContent = e; btn.title = e;
    btn.onclick = () => reactTo(e);
    picker.appendChild(btn);
  });
  document.body.appendChild(picker);

  document.addEventListener('click', ev => {
    if (!ev.target.closest('#reaction-picker') && !ev.target.closest('.react-btn')) {
      picker.style.display = 'none'; pickerTargetMsgId = null;
    }
  });

  document.getElementById('messages').addEventListener('click', ev => {
    const badge = ev.target.closest('.reaction-badge[data-emoji]');
    if (badge) {
      const row = badge.closest('.bubble-row');
      if (row) window.toggleReaction(row.dataset.msgid, badge.dataset.emoji, badge.dataset.own === 'true');
      return;
    }
    const btn = ev.target.closest('.react-btn');
    if (!btn) return;
    ev.stopPropagation();
    const row = btn.closest('.bubble-row');
    if (!row) return;
    const msgId = row.dataset.msgid;
    if (pickerTargetMsgId === msgId) { picker.style.display = 'none'; pickerTargetMsgId = null; return; }
    pickerTargetMsgId = msgId;
    picker.style.display = 'flex';
    picker.style.top = '-9999px'; picker.style.left = '-9999px';
    requestAnimationFrame(() => {
      const r = btn.getBoundingClientRect();
      const pw = picker.offsetWidth || 220, ph = picker.offsetHeight || 52;
      let top = r.top - ph - 8; if (top < 4) top = r.bottom + 8;
      let left = r.left + r.width / 2 - pw / 2;
      if (left < 4) left = 4;
      if (left + pw > window.innerWidth - 4) left = window.innerWidth - pw - 4;
      picker.style.top = top + 'px'; picker.style.left = left + 'px';
    });
  });

  async function reactTo(emoji) {
    if (!pickerTargetMsgId) return;
    const msgId = pickerTargetMsgId;
    picker.style.display = 'none'; pickerTargetMsgId = null;
    await fetch(api('/api/react'), {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ msgId, reaction: emoji }),
    }).catch(() => {});
    setTimeout(pollReactions, 600);
  }

  window.toggleReaction = async function(msgId, emoji, isOwn) {
    await fetch(api('/api/react'), {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ msgId, reaction: isOwn ? '' : emoji }),
    }).catch(() => {});
    setTimeout(pollReactions, 600);
  };

  async function pollReactions() {
    if (!selectedChatId) return;
    try {
      const data = await fetch(api('/api/reactions/'+encodeURIComponent(selectedChatId))).then(r=>r.json());
      updateReactionsInDOM(data);
    } catch(e) {}
  }
  window.pollReactions = pollReactions;
  setInterval(() => { if (selectedChatId) pollReactions(); }, 4000);

  function updateReactionsInDOM(map) {
    for (const row of document.querySelectorAll('#messages .bubble-row[data-msgid]')) {
      const msgId = row.dataset.msgid;
      const albumIds = row.dataset.albumids ? row.dataset.albumids.split(',').filter(Boolean) : [];
      let entry;
      if (albumIds.length > 1) {
        var _m2 = {}, _my2 = null;
        albumIds.forEach(function(aid){ var e=map[aid]; if(!e) return; Object.entries(e.reactions||{}).forEach(function(kv){ _m2[kv[0]]=(_m2[kv[0]]||0)+kv[1]; }); if(e.myReaction&&!_my2)_my2=e.myReaction; });
        entry = Object.keys(_m2).length ? { reactions: _m2, myReaction: _my2 } : null;
      } else { entry = map[msgId]; }
      let bar = row.querySelector('.reactions-bar');
      const reactBtn = row.querySelector('.react-btn');
      if (!entry || !Object.keys(entry.reactions).length) {
        if (bar) bar.remove();
        if (reactBtn) reactBtn.style.display = '';
        continue;
      }
      if (!bar) { bar = document.createElement('div'); bar.className = 'reactions-bar'; (row.querySelector('.bubble-row-inner') || row).appendChild(bar); }
      bar.innerHTML = '';
      for (const [emoji, count] of Object.entries(entry.reactions)) {
        if (!count) continue;
        const isOwn = entry.myReaction === emoji;
        const badge = document.createElement('button');
        badge.className = 'reaction-badge' + (isOwn ? ' own' : '');
        badge.title = isOwn ? t('reactionRemove') : emoji;
        badge.textContent = emoji + (count > 1 ? ' ' + count : '');
        badge.onclick = () => window.toggleReaction(msgId, emoji, isOwn);
        bar.appendChild(badge);
      }
      if (reactBtn) reactBtn.style.display = 'none';
    }
  }
})();

applyLang();

// Großbild
(function(){
  const lb = document.createElement('dialog'); lb.id = 'lightbox';
  const img = document.createElement('img'); lb.appendChild(img);
  document.body.appendChild(lb);
  window.openLightbox = src => { img.src = src; img.alt = t('photoMsg'); lb.showModal(); };
  lb.addEventListener('click', () => lb.close());
})();
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (isDeleteMode) exitDeleteMode();
  document.getElementById('emoji-picker').classList.remove('open');
});
</script>
  <style>
    #tg-console{display:none;position:fixed;bottom:80px;right:20px;width:560px;height:340px;background:#0d1117;border:1px solid #30363d;border-radius:8px;z-index:9999;flex-direction:column;font-family:monospace;font-size:12px;box-shadow:0 8px 32px rgba(0,0,0,0.6);resize:both;overflow:hidden;min-width:320px;min-height:180px;}
    #tg-console.open{display:flex;}
    #tg-console-header{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:#161b22;border-bottom:1px solid #30363d;flex-shrink:0;cursor:move;user-select:none;border-radius:7px 7px 0 0;}
    #tg-console-title{color:#8b949e;font-size:12px;font-weight:600;letter-spacing:.05em;}
    #tg-console-close{background:none;border:none;color:#8b949e;cursor:pointer;font-size:14px;padding:2px 6px;line-height:1;}
    #tg-console-close:hover{color:#f85149;}
    #tg-console-filter{display:flex;align-items:center;gap:4px;padding:4px 8px;background:#0f1319;border-bottom:1px solid #30363d;flex-shrink:0;flex-wrap:wrap;}
    #tg-console-filter button{background:none;border:1px solid #30363d;color:#8b949e;font:inherit;font-size:12px;padding:1px 6px;border-radius:4px;cursor:pointer;letter-spacing:.04em;}
    #tg-console-filter button:hover{border-color:#8b949e;}
    #tg-console-filter button.on[data-lvl=ERROR]{color:#f85149;border-color:#f85149;}
    #tg-console-filter button.on[data-lvl=WARN]{color:#d29922;border-color:#d29922;}
    #tg-console-filter button.on[data-lvl=INFO]{color:#3fb950;border-color:#3fb950;}
    #tg-console-filter button.on[data-lvl=DEBUG]{color:#c9d1d9;border-color:#c9d1d9;}
    #tg-console-search{flex:1;min-width:70px;background:#161b22;border:1px solid #30363d;color:#c9d1d9;font:inherit;font-size:12px;padding:2px 6px;border-radius:4px;}
    #tg-console-search:focus{outline:none;border-color:#8b949e;}
    #tg-console-count{color:#8b949e;font-size:12px;white-space:nowrap;}
    #tg-console-body{flex:1;overflow-y:auto;padding:6px 10px;line-height:1.6;}
    #tg-console-body::-webkit-scrollbar{width:5px;}#tg-console-body::-webkit-scrollbar-thumb{background:#30363d;border-radius:3px;}
    .tgc-info{color:#3fb950;}.tgc-warn{color:#d29922;}.tgc-error{color:#f85149;}.tgc-debug{color:#8b949e;}
    @media(max-width:767px){#tg-console{display:none!important;}}
  </style>
  <div id="tg-console">
    <div id="tg-console-header">
      <span id="tg-console-title">Telegram-Konsole</span>
      <button id="tg-console-close" onclick="tgConsoleToggle()" data-i18n-title="btnClose">${_SVG.x}</button>
    </div>
    <div id="tg-console-filter">
      <button data-lvl="ERROR" class="on">ERROR</button>
      <button data-lvl="WARN" class="on">WARN</button>
      <button data-lvl="INFO" class="on">INFO</button>
      <button data-lvl="DEBUG" class="on">DEBUG</button>
      <input id="tg-console-search" type="text" placeholder="Text filtern…" data-i18n-pl="consoleFilter">
      <span id="tg-console-count"></span>
    </div>
    <div id="tg-console-body"></div>
  </div>
  <script>
    applyLang();
    (function(){
      var _open=false,_lastTs=0,_timer=null;
      var panel=document.getElementById('tg-console');
      var header=document.getElementById('tg-console-header');
      var body=document.getElementById('tg-console-body');
      var _dx=0,_dy=0,_drag=false;
      header.addEventListener('mousedown',function(e){
        if(e.target.closest('#tg-console-close'))return;
        _drag=true;_dx=e.clientX-panel.offsetLeft;_dy=e.clientY-panel.offsetTop;e.preventDefault();
      });
      document.addEventListener('mousemove',function(e){
        if(!_drag)return;
        panel.style.left=Math.max(0,Math.min(e.clientX-_dx,window.innerWidth-panel.offsetWidth))+'px';
        panel.style.top=Math.max(0,Math.min(e.clientY-_dy,window.innerHeight-panel.offsetHeight))+'px';
        panel.style.right='auto';panel.style.bottom='auto';
      });
      document.addEventListener('mouseup',function(){_drag=false;});
      function tgConsoleToggle(){
        if(window.innerWidth<768)return;
        _open=!_open;panel.classList.toggle('open',_open);
        if(_open){_poll();_timer=setInterval(_poll,2000);}
        else{clearInterval(_timer);_timer=null;}
      }
      window.tgConsoleToggle=tgConsoleToggle;
      function _cls(l){return l==='WARN'?'tgc-warn':l==='ERROR'?'tgc-error':l==='DEBUG'?'tgc-debug':'tgc-info';}

      // Alle Zeilen aufheben, damit ein Filterwechsel auch auf bereits
      // eingetroffene Meldungen wirkt und nicht erst auf die naechsten
      var _all=[],_MAXKEEP=1500;
      var _levels={ERROR:true,WARN:true,INFO:true,DEBUG:true};
      try{
        var saved=JSON.parse(localStorage.getItem('tg_console_levels')||'null');
        if(saved)['ERROR','WARN','INFO','DEBUG'].forEach(function(l){if(l in saved)_levels[l]=!!saved[l];});
      }catch(e){}
      var _search='';
      var searchEl=document.getElementById('tg-console-search');
      var countEl=document.getElementById('tg-console-count');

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
      Array.prototype.forEach.call(document.querySelectorAll('#tg-console-filter button'),function(btn){
        var lvl=btn.dataset.lvl;
        btn.classList.toggle('on',!!_levels[lvl]);
        btn.addEventListener('click',function(){
          _levels[lvl]=!_levels[lvl];
          btn.classList.toggle('on',_levels[lvl]);
          try{localStorage.setItem('tg_console_levels',JSON.stringify(_levels));}catch(e){}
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
  console.error('[ERROR] Unhandled:', reason?.message || reason);
});

fs.mkdirSync(MEDIA_DIR, { recursive: true });
loadFromDisk();
try {
  let best = null;
  for (const [chatId, msgs] of messagesByChatId.entries()) {
    const chat = chatMap.get(chatId);
    if (HA_NOTIFY_SKIP_BOTS && chat?.isBot) continue;
    if (mutedChats.has(chatId)) continue;
    for (const m of msgs) {
      if (!m.fromMe && !m.deleted && (!best || m.timestamp > best.timestamp)) {
        best = {
          timestamp: m.timestamp,
          iso: new Date(m.timestamp).toISOString(),
          chatId,
          chatName: chat?.name || chatId,
          contact: chat?.name || chatId,
          type: m.type || 'text',
          preview: m.body || (m.type === 'photo' ? 'Foto' : m.type === 'video' ? 'Video' : m.type === 'voice' ? 'Sprachnachricht' : '[Medien]'),
        };
      }
    }
  }
  if (best) lastReceivedMsg = best;
} catch (e) { console.error('[ERROR] lastReceivedMsg init:', e.message); }
if (!DOWNLOAD_MEDIA) {
  try {
    const files = fs.readdirSync(MEDIA_DIR);
    files.forEach(f => { try { fs.unlinkSync(`${MEDIA_DIR}/${f}`); } catch (e) {} });
    if (files.length) console.log(`[INFO] Deleted ${files.length} cached media files (download_media=off)`);
  } catch (e) {}
  let dirty = false;
  for (const msgs of messagesByChatId.values()) {
    for (const m of msgs) {
      if (m.mediaFile) { m.mediaFile = null; dirty = true; }
    }
  }
  if (dirty) scheduleSave();
}

// ── Graceful shutdown ────────────────────────────────────────────────────────
// Ohne diesen Handler ist der Node-Prozess PID 1 im Container (kein Init-System
// im Dockerfile) — der Kernel ignoriert SIGTERM dann standardmäßig, wodurch der
// HA-Supervisor-Stop/Update erst nach Timeout mit SIGKILL (exit 137) endete.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[INFO] ${signal} empfangen, beende...`);
  // Timeout-Fallback, falls disconnect() hängt (z.B. tote Verbindung) — der
  // Supervisor soll nicht doch noch auf ein hartes SIGKILL warten müssen.
  const forceExit = setTimeout(() => {
    console.error('[ERROR] Shutdown-Timeout, erzwinge Exit');
    process.exit(0);
  }, 5000);
  forceExit.unref();
  try {
    if (saveTimer) clearTimeout(saveTimer);
    fs.writeFileSync(CHATS_FILE, JSON.stringify(Object.fromEntries(chatMap)));
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(Object.fromEntries(messagesByChatId)));
  } catch (e) { console.error('[ERROR] shutdown save:', e.message); }
  try { await client.disconnect(); } catch (e) { console.error('[ERROR] shutdown client.disconnect:', e.message); }
  clearTimeout(forceExit);
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

app.listen(PORT, () => {
  console.log(`[INFO] Telegram UI on port ${PORT}`);
  startClient();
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
const API_PORT    = parseInt(process.env.API_PORT || '17788', 10);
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
