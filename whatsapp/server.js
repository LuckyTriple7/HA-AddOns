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
(function () {
  const _levelMap = { log: 'INFO', warn: 'WARN', error: 'ERROR' };
  ['log','warn','error'].forEach(m => {
    const orig = console[m].bind(console);
    console[m] = (...a) => {
      let level = _levelMap[m] || 'INFO';
      let msg;
      if (a.length && typeof a[0] === 'string') {
        const match = a[0].match(/^(\[(INFO|WARN|ERROR|DEBUG)\])(.*)/s);
        if (match) {
          level = match[2];
          const rest = match[3].trimStart();
          msg = `[${level}] [${_ts()}]${rest ? ' ' + rest : ''}`;
          orig(msg, ...a.slice(1));
        } else {
          msg = `[${level}] [${_ts()}] ${a[0]}`;
          orig(msg, ...a.slice(1));
        }
      } else {
        msg = `[${level}] [${_ts()}]`;
        orig(msg, ...a);
      }
      _logBuffer.push({ ts: Date.now(), level, msg: msg + (a.length > 1 ? ' ' + a.slice(1).map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ') : '') });
      if (_logBuffer.length > _LOG_MAX) _logBuffer.shift();
    };
  });
})();

function _logSilent(level, msg) {
  const lvl = level || 'DEBUG';
  // Gleiche Form wie die echten Konsolenzeilen, damit in der Weboberflaeche
  // nicht die eine Haelfte einen Zeitstempel hat und die andere nicht
  _logBuffer.push({ ts: Date.now(), level: lvl, msg: '[' + lvl + '] [' + _ts() + '] ' + msg });
  if (_logBuffer.length > _LOG_MAX) _logBuffer.shift();
}

const { Client, NoAuth, MessageMedia, Location } = require('whatsapp-web.js');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 64 * 1024 * 1024 } });
const path = require('path');
const express = require('express');
const qrcode = require('qrcode');
const { ZipArchive } = require('archiver');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const fs = require('fs');
const crypto = require('crypto');
const { existsSync, rmSync } = fs;

const rateLimit = require('express-rate-limit');
const deleteRateLimit = rateLimit({ windowMs: 60_000, limit: 30 });
// Einmal beim Start erzeugen — express-rate-limit verbietet das Anlegen im
// Request-Handler (ERR_ERL_CREATED_IN_REQUEST_HANDLER)
const mutatingRateLimit = rateLimit({ windowMs: 60_000, limit: 200 });

// ── Chromium detection ────────────────────────────────────────────────────────

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
  ];
  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }
  return '/usr/bin/chromium-browser';
}

const CHROMIUM = findChromium();
const WA_VERSION = require('./node_modules/whatsapp-web.js/package.json').version;
console.log(`[INFO] whatsapp-web.js v${WA_VERSION}`);
console.log(`[INFO] Using Chromium: ${CHROMIUM}`);

// ── State ─────────────────────────────────────────────────────────────────────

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
  res.on('finish', () => {
    _logSilent('DEBUG', `API ${req.method} ${req.path} → ${res.statusCode} (${Date.now()-t0}ms)`);
  });
  next();
});

let qrCodeDataUrl = null;
let status = 'initializing';
let connectedPhone = null;
let waWebVersion = null; // Fassung von WhatsApp Web selbst, nicht der Bibliothek
let lastError = null;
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

const DARK_MODE = process.env.DARK_MODE !== 'false';
const DOWNLOAD_MEDIA = process.env.DOWNLOAD_MEDIA === 'true';
const MEDIA_MAX_MB = Math.max(parseInt(process.env.MEDIA_MAX_MB || '500', 10), 50);
const VIDEO_MAX_MB = Math.max(parseInt(process.env.VIDEO_MAX_MB || '50', 10), 1);
const KEEP_DELETED = process.env.KEEP_DELETED === 'true';
// off       — nie melden, "zuletzt online" bleibt dann meist leer
// temporary — nur waehrend einer Abfrage kurz verfuegbar, danach wieder abmelden
// always    — dauerhaft verfuegbar (man erscheint durchgehend online)
const PRESENCE_SCAN_MINUTES = Math.max(0, parseInt(process.env.PRESENCE_SCAN_MINUTES || '0', 10) || 0);
// Online-Glocke: alle N Minuten kurz pruefen; 0 = durchgehend (man ist dann dauernd online)
const PRESENCE_WATCH_MINUTES = (() => {
  const n = parseInt(process.env.PRESENCE_WATCH_MINUTES ?? '5', 10);
  return Number.isFinite(n) ? Math.min(60, Math.max(0, n)) : 5;
})();
const PRESENCE_MODE = (() => {
  const m = String(process.env.PRESENCE_MODE || '').toLowerCase();
  if (m === 'off' || m === 'temporary' || m === 'always') return m;
  return process.env.PRESENCE_ANNOUNCE === 'true' ? 'always' : 'temporary';
})();
const DEBUG = process.env.DEBUG_MODE === 'true';
const HA_NOTIFY = process.env.HA_NOTIFICATIONS === 'true';
const HA_PRIVACY = process.env.HA_NOTIFICATIONS_PRIVACY === 'true';
const HA_NOTIFY_SKIP_GROUPS = process.env.HA_NOTIFICATIONS_SKIP_GROUPS === 'true';
// SUPERVISOR_TOKEN wird vom Supervisor automatisch injiziert (homeassistant_api: true) —
// kein manuell eingetragener Token mehr nötig.
const SUPERVISOR_TOKEN = process.env.SUPERVISOR_TOKEN || '';
function dbg(...args) { if (DEBUG) console.log('[DEBUG]', ...args); }
if (DEBUG) console.log('[DEBUG] Debug-Modus aktiv');
const MEDIA_DIR = '/config/media';
// So oft wird ein fehlender Medien-Download wiederholt, danach gilt er als verloren
const MEDIA_MAX_TRIES = 3;
const INITIAL_CHATS = parseInt(process.env.INITIAL_CHATS || '30', 10);
const INITIAL_MESSAGES = parseInt(process.env.INITIAL_MESSAGES || '20', 10);
const WEBHOOK = process.env.WEBHOOK_INCOMING || '';
console.log('[INFO] ── Configuration ──────────────────────────────────');
console.log(`[INFO]   dark_mode              = ${DARK_MODE}`);
console.log(`[INFO]   download_media         = ${DOWNLOAD_MEDIA}`);
console.log(`[INFO]   media_max_mb           = ${MEDIA_MAX_MB}`);
console.log(`[INFO]   video_max_mb           = ${VIDEO_MAX_MB}`);
console.log(`[INFO]   keep_deleted           = ${KEEP_DELETED}`);
console.log(`[INFO]   presence_mode          = ${PRESENCE_MODE}`);
console.log(`[INFO]   presence_scan_minutes  = ${PRESENCE_SCAN_MINUTES || 'aus'}`);
console.log(`[INFO]   presence_watch_minutes = ${PRESENCE_WATCH_MINUTES || 'durchgehend'}`);
console.log(`[INFO]   debug_mode             = ${DEBUG}`);
console.log(`[INFO]   ha_notifications       = ${HA_NOTIFY}`);
console.log(`[INFO]   ha_notifications_priv  = ${HA_PRIVACY}`);
console.log(`[INFO]   ha_notify_skip_groups  = ${HA_NOTIFY_SKIP_GROUPS}`);
console.log(`[INFO]   home_assistant_api     = ${SUPERVISOR_TOKEN ? 'available' : 'not available'}`);
console.log(`[INFO]   initial_chats          = ${INITIAL_CHATS}`);
console.log(`[INFO]   initial_messages       = ${INITIAL_MESSAGES}`);
console.log(`[INFO]   webhook_incoming       = ${WEBHOOK ? WEBHOOK : 'not set'}`);
console.log('[INFO] ─────────────────────────────────────────────────────');
const chatMap = new Map();          // chatId -> { id, name, phone, lastMsg, lastTime, isGroup }
const lidNumberCache = new Map();   // '<lid>@lid' -> echte Rufnummer (siehe resolveChatNumbers)
const messagesByChatId = new Map(); // chatId -> Message[]
const seenIds = new Set();
// Dieselbe Nachricht kann unter zwei serialisierten IDs ankommen: Die ID enthaelt
// den Chatpartner ("false_<partner>_<id>") bzw. in Gruppen den Absender
// ("false_<gruppe>@g.us_<id>_<absender>"), und den liefert WhatsApp mal als @lid,
// mal als @c.us. Eindeutig ist nur fromMe + die eigentliche Nachrichten-ID;
// darueber wird zusaetzlich entdoppelt.
const seenCoreIds = new Set();
function msgCoreId(id) {
  const p = String(id || '').split('_');
  return p.length >= 3 && p[2] ? p[0] + '_' + p[2] : String(id || '');
}

const CHATS_FILE = '/config/chats.json';
const MESSAGES_FILE = '/config/messages.json';
const REACTIONS_FILE = '/config/reactions.json';
const STATUS_ARCHIVE_FILE = '/config/status_archive.json';
const statusArchiveByChatId = new Map(); // chatId -> [{id, type, body, mediaFile, timestamp}]
const archiveSeenIds = new Set();
const reactionsCache = new Map(); // msgId -> { emoji: [senderJid, ...] }

// Eigene Reaktionen werden unabhängig von JID-Formaten getrackt.
// Format: { msgId: emoji } — kein JID-Vergleich nötig.
const OWN_REACTIONS_FILE = '/config/ownreactions.json';
let myReactions = new Map(); // msgId -> emoji (leer = keine eigene Reaktion)

function normalizeJid(jid) {
  const m = String(jid).match(/^(\d+)/);
  return m ? m[1] + '@c.us' : '';
}

try {
  if (existsSync(REACTIONS_FILE)) {
    const data = JSON.parse(fs.readFileSync(REACTIONS_FILE, 'utf8'));
    for (const [msgId, reactions] of Object.entries(data)) {
      const clean = {};
      for (const [emoji, senders] of Object.entries(reactions)) {
        const deduped = [...new Set(senders.map(normalizeJid))].filter(Boolean);
        if (deduped.length) clean[emoji] = deduped;
      }
      if (Object.keys(clean).length) reactionsCache.set(msgId, clean);
    }
    console.log(`[INFO] Loaded reactions for ${reactionsCache.size} messages from disk`);
  }
} catch (e) { console.error('[ERROR] loadReactions:', e.message); }

try {
  if (existsSync(OWN_REACTIONS_FILE)) {
    const data = JSON.parse(fs.readFileSync(OWN_REACTIONS_FILE, 'utf8'));
    myReactions = new Map(Object.entries(data));
    console.log(`[INFO] Loaded own reactions for ${myReactions.size} messages from disk`);
  }
} catch (e) { console.error('[ERROR] loadOwnReactions:', e.message); }

try {
  if (existsSync(CHATS_FILE)) {
    const data = JSON.parse(fs.readFileSync(CHATS_FILE, 'utf8'));
    for (const chat of data) chatMap.set(chat.id, chat);
    console.log(`[INFO] Loaded ${chatMap.size} chats from disk`);
  }
} catch (e) { console.error('[ERROR] loadChats:', e.message); }

try {
  if (existsSync(MESSAGES_FILE)) {
    const data = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    let total = 0, dupesRemoved = 0;
    for (const [chatId, msgs] of Object.entries(data)) {
      // Doppelte Eintraege aus aelteren Versionen (siehe msgCoreId) zusammenfassen;
      // behalten wird der Eintrag mit geladenem Medium
      const byCore = new Map();
      for (const m of msgs) {
        const core = msgCoreId(m.id);
        const prev = byCore.get(core);
        if (!prev) byCore.set(core, m);
        else if (!prev.mediaFile && m.mediaFile) byCore.set(core, m);
      }
      const kept = msgs.filter(m => byCore.get(msgCoreId(m.id)) === m);
      if (kept.length !== msgs.length) {
        dupesRemoved += msgs.length - kept.length;
        for (const m of msgs) seenIds.add(m.id); // beide ID-Varianten als bekannt merken
      }
      messagesByChatId.set(chatId, kept);
      for (const m of kept) { seenIds.add(m.id); seenCoreIds.add(msgCoreId(m.id)); applyReactionsToMsg(m); }
      total += kept.length;
    }
    console.log(`[INFO] Loaded ${total} messages from disk`);
    if (dupesRemoved) console.log(`[INFO] Merged ${dupesRemoved} duplicate message entries (same message, different ID)`);
  }
} catch (e) { console.error('[ERROR] loadMessages:', e.message); }

try {
  if (existsSync(STATUS_ARCHIVE_FILE)) {
    const data = JSON.parse(fs.readFileSync(STATUS_ARCHIVE_FILE, 'utf8'));
    let total = 0;
    for (const [chatId, entries] of Object.entries(data)) {
      statusArchiveByChatId.set(chatId, entries);
      for (const e of entries) archiveSeenIds.add(e.id);
      total += entries.length;
    }
    console.log(`[INFO] Loaded ${total} archived status updates from disk`);
  }
} catch (e) { console.error('[ERROR] loadStatusArchive:', e.message); }

// ── Medien pro Chat abschalten ────────────────────────────────────────────────
// download_media gilt fuer alle Chats. Einzelne Chats (Werbe-Gruppen, Chats mit
// vielen grossen Videos) lassen sich hier davon ausnehmen — gemerkt wird nur,
// wer ausgenommen ist, damit ein neuer Chat automatisch der globalen Regel folgt.
const CHAT_MEDIA_FILE = '/config/chatmedia.json';
const mediaOffChats = new Set();

try {
  if (existsSync(CHAT_MEDIA_FILE)) {
    const data = JSON.parse(fs.readFileSync(CHAT_MEDIA_FILE, 'utf8'));
    const list = Array.isArray(data) ? data : (data.off || []);
    for (const id of list) if (typeof id === 'string' && id) mediaOffChats.add(id);
    if (mediaOffChats.size) console.log(`[INFO] Media download disabled for ${mediaOffChats.size} chat(s)`);
  }
} catch (e) { console.error('[ERROR] loadChatMedia:', e.message); }

function saveChatMedia() {
  try {
    fs.writeFileSync(CHAT_MEDIA_FILE, JSON.stringify([...mediaOffChats]));
  } catch (e) { console.error('[ERROR] saveChatMedia:', e.message); }
}

// Stummgeschaltete Chats: wie in der Handy-App. Sie rutschen ans Ende der Liste,
// zaehlen nicht zur Ungelesen-Summe (Messenger Portal) und loesen weder die
// HA-Benachrichtigung noch einen neuen "last received" aus. Der Zaehler am Chat
// selbst laeuft weiter (grau), damit man sieht, dass dort etwas liegt.
// Rein lokal — WhatsApp und das Handy bekommen davon nichts mit.
const MUTED_FILE = '/config/muted_chats.json';
const mutedChats = new Set();
try {
  if (existsSync(MUTED_FILE)) {
    const data = JSON.parse(fs.readFileSync(MUTED_FILE, 'utf8'));
    for (const id of (Array.isArray(data) ? data : [])) if (typeof id === 'string' && id) mutedChats.add(id);
    if (mutedChats.size) console.log(`[INFO] ${mutedChats.size} chat(s) muted`);
  }
} catch (e) { console.error('[ERROR] loadMutedChats:', e.message); }

function saveMutedChats() {
  try {
    fs.writeFileSync(MUTED_FILE, JSON.stringify([...mutedChats]));
  } catch (e) { console.error('[ERROR] saveMutedChats:', e.message); }
}

// Darf fuer diesen Chat ueberhaupt etwas geladen werden? Der globale Schalter
// bleibt die Obergrenze, der Chat-Schalter kann nur zusaetzlich abschalten.
function mediaAllowed(chatId) {
  return DOWNLOAD_MEDIA && !mediaOffChats.has(chatId);
}

try {
  let best = null;
  for (const [chatId, msgs] of messagesByChatId.entries()) {
    const chat = chatMap.get(chatId);
    if (HA_NOTIFY_SKIP_GROUPS && chat?.isGroup) continue;
    if (mutedChats.has(chatId)) continue;
    for (const m of msgs) {
      if (!m.fromMe && !m.deleted && (!best || m.timestamp > best.timestamp)) {
        best = {
          timestamp: m.timestamp,
          iso: new Date(m.timestamp).toISOString(),
          chatId,
          chatName: chat?.name || chatId,
          contact: m.contact || '',
          type: m.type || 'text',
          preview: m.type === 'location' ? (m.locName ? '📍 ' + m.locName : '📍 Standort') : m.type === 'video' ? '📹 Video' : m.type === 'voice' ? '🎵 Sprachnachricht' : m.body || (m.type === 'photo' ? '📷 Foto' : m.type === 'document' ? `📄 ${m.filename || 'Dokument'}` : '[Medien]'),
        };
      }
    }
  }
  if (best) lastReceivedMsg = best;
} catch (e) { console.error('[ERROR] lastReceivedMsg init:', e.message); }

let reactionsSaveTimer = null;
function saveReactions() {
  if (reactionsSaveTimer) clearTimeout(reactionsSaveTimer);
  reactionsSaveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(REACTIONS_FILE, JSON.stringify(Object.fromEntries(reactionsCache)));
      fs.writeFileSync(OWN_REACTIONS_FILE, JSON.stringify(Object.fromEntries(myReactions)));
    } catch (e) { console.error('[ERROR] saveReactions:', e.message); }
  }, 3000);
}

let msgsSaveTimer = null;
function saveMsgs() {
  if (msgsSaveTimer) clearTimeout(msgsSaveTimer);
  msgsSaveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(CHATS_FILE, JSON.stringify([...chatMap.values()]));
      const msgsObj = {};
      for (const [chatId, msgs] of messagesByChatId.entries()) msgsObj[chatId] = msgs;
      fs.writeFileSync(MESSAGES_FILE, JSON.stringify(msgsObj));
    } catch (e) { console.error('[ERROR] saveMsgs:', e.message); }
  }, 3000);
}

let statusArchiveSaveTimer = null;
function saveStatusArchive() {
  if (statusArchiveSaveTimer) clearTimeout(statusArchiveSaveTimer);
  statusArchiveSaveTimer = setTimeout(() => {
    try {
      const obj = {};
      for (const [chatId, entries] of statusArchiveByChatId.entries()) obj[chatId] = entries;
      fs.writeFileSync(STATUS_ARCHIVE_FILE, JSON.stringify(obj));
    } catch (e) { console.error('[ERROR] saveStatusArchive:', e.message); }
  }, 3000);
}

function applyReactionsToMsg(msg) {
  const saved = reactionsCache.get(msg.id);
  if (saved && Object.keys(saved).length) msg.reactions = { ...saved };
}

// Filtert Status-Updates, Broadcasts und WhatsApp-Channels (@newsletter = "Aktuelles"-Tab)
function isFilteredChat(chatId) {
  return chatId.endsWith('@broadcast') || chatId.endsWith('@newsletter');
}

function getChatMsgs(chatId) {
  if (!messagesByChatId.has(chatId)) messagesByChatId.set(chatId, []);
  return messagesByChatId.get(chatId);
}

// WhatsApp liefert im Feld contact.number nach der LID-Umstellung haeufig die LID
// statt der Rufnummer (14-15 Stellen). Bei @c.us-IDs ist der Teil vor dem @ die
// echte Rufnummer, deshalb hat der Vorrang; contact.number nur als Rueckfall und
// nie, wenn er der LID der Chat-ID entspricht.
function contactNumber(contact, chatId) {
  const id = chatId || contact?.id?._serialized || '';
  const lid = id.endsWith('@lid') ? id.split('@')[0] : '';
  const idUser = String(contact?.id?.user || '').replace(/\D/g, '');
  const numField = String(contact?.number || '').replace(/\D/g, '');
  for (const cand of [idUser, numField]) {
    if (cand.length >= 7 && cand.length <= 15 && cand !== lid) return cand;
  }
  return '';
}

// Bei @lid-Chats ist der Teil vor dem @ eine interne LID und keine Rufnummer —
// die stand sonst als "+127…" unter dem Chatnamen. Nur die aufgeloeste Nummer
// verwenden (siehe lidNumberCache), sonst lieber gar keine anzeigen.
function phoneForChat(chatId, rawUser) {
  const resolved = lidNumberCache.get(chatId);
  if (resolved) return resolved;
  if (chatId.endsWith('@lid')) return '';
  const digits = String(rawUser || '').replace(/\D/g, '');
  return digits.length >= 5 ? digits : '';
}

function upsertChat(chatId, { name, phone, isGroup }) {
  const clean = phone === undefined ? '' : phoneForChat(chatId, phone);
  if (!chatMap.has(chatId)) {
    chatMap.set(chatId, { id: chatId, name: name || chatId, phone: clean, isGroup: !!isGroup, lastMsg: '', lastTime: 0 });
  } else {
    const c = chatMap.get(chatId);
    if (name) c.name = name;
    // auch korrigieren, wenn schon eine (falsche LID-)Nummer drinsteht. Eine bereits
    // gespeicherte Nummer wird nie geleert — nach einem Neustart ist der Cache leer,
    // die Nummer aus chats.json aber gueltig; resolveChatNumbers() korrigiert Reste.
    if (clean && clean !== c.phone) c.phone = clean;
  }
}

function addMsg(chatId, msg) {
  const core = msgCoreId(msg.id);
  if (seenIds.has(msg.id) || seenCoreIds.has(core)) {
    seenIds.add(msg.id);
    // Bekannte Nachricht — aber der Haken kann inzwischen weiter sein. Beim Start
    // liest der Loader den aktuellen Stand von WhatsApp; den hier uebernehmen,
    // sonst bleibt ein waehrend der Auszeit gelesener Haken fuer immer grau.
    if (typeof msg.ack === 'number' && msg.ack > 0) {
      const stored = getChatMsgs(chatId).find(m => m.id === msg.id || msgCoreId(m.id) === core);
      if (stored && stored.fromMe && msg.ack > (stored.ack || 0)) {
        stored.ack = msg.ack;
        stored.ackUpdatedAt = Date.now();
        saveMsgs();
        dbg(`addMsg: ack ${msg.id} → ${msg.ack}`);
      }
    }
    dbg(`addMsg: duplicate skipped ${msg.id}`);
    return false;
  }
  seenIds.add(msg.id);
  seenCoreIds.add(core);
  dbg(`addMsg: chatId=${chatId} fromMe=${msg.fromMe} type=${msg.type} body="${(msg.body||'').slice(0,60)}"`);
  const msgs = getChatMsgs(chatId);
  applyReactionsToMsg(msg);
  msgs.push(msg);
  msgs.sort((a, b) => a.timestamp - b.timestamp);
  const chat = chatMap.get(chatId);
  if (chat && msg.timestamp >= (chat.lastTime || 0)) {
    const preview = msg.type === 'location' ? (msg.locName ? '📍 ' + msg.locName : '📍 Standort') : msg.type === 'voice' ? '🎵 Sprachnachricht' : msg.type === 'video' ? '📹 Video' : msg.body || (msg.type === 'photo' ? '📷 Foto' : msg.type === 'document' ? '📄 ' + (msg.filename || 'Dokument') : '[Medien]');
    chat.lastMsg = preview.length > 60 ? preview.slice(0, 60) + '…' : preview;
    chat.lastTime = msg.timestamp;
    chat.lastFromMe = !!msg.fromMe;
  }
  saveMsgs();
  return true;
}

// Dokumente: nur bekannte Endungen speichern/ausliefern (kein html/svg → kein XSS
// ueber den Add-on-Origin). Wert = Content-Type; inline = im Browser oeffnen.
const DOC_TYPES = {
  pdf: ['application/pdf', true],
  mp3: ['audio/mpeg', true], m4a: ['audio/mp4', true], aac: ['audio/aac', true], ogg: ['audio/ogg', true],
  opus: ['audio/ogg', true], wav: ['audio/wav', true], flac: ['audio/flac', true],
  mp4: ['video/mp4', true], webm: ['video/webm', true], mov: ['video/quicktime', true],
  jpg: ['image/jpeg', true], jpeg: ['image/jpeg', true], png: ['image/png', true], webp: ['image/webp', true], gif: ['image/gif', true],
  txt: ['text/plain; charset=utf-8', true], csv: ['text/csv; charset=utf-8', false],
  doc: ['application/msword', false], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', false],
  xls: ['application/vnd.ms-excel', false], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', false],
  ppt: ['application/vnd.ms-powerpoint', false], pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', false],
  odt: ['application/vnd.oasis.opendocument.text', false], ods: ['application/vnd.oasis.opendocument.spreadsheet', false],
  zip: ['application/zip', false], apk: ['application/vnd.android.package-archive', false],
};
function docExtOf(filename, mime) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(filename || ''));
  const ext = m ? m[1].toLowerCase() : '';
  if (DOC_TYPES[ext]) return ext;
  const byMime = Object.keys(DOC_TYPES).find(k => DOC_TYPES[k][0].split(';')[0] === String(mime || '').split(';')[0]);
  return byMime || 'bin';
}

async function downloadWAMedia(msg, msgId) {
  try {
    const safeId = msgId.replace(/[^a-zA-Z0-9]/g, '_');
    const mime = msg._data?.mimetype || '';
    const ext = msg.type === 'document' ? docExtOf(msg._data?.filename || msg.filename, mime) : msg.type === 'sticker' ? 'webp' : (msg.type === 'ptt' || msg.type === 'audio') ? 'ogg' : msg.type === 'video' ? (mime.includes('webm') ? 'webm' : 'mp4') : 'jpg';
    const filePath = path.resolve(MEDIA_DIR, `${safeId}.${ext}`);
    if (!filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return null;
    if (!existsSync(filePath)) {
      _logSilent('DEBUG', `downloadWAMedia: start ${safeId}.${ext} (${mime||'?'})`);
      const t0 = Date.now();
      const media = await msg.downloadMedia();
      if (media?.data) {
        fs.writeFileSync(filePath, Buffer.from(media.data, 'base64'));
        _logSilent('DEBUG', `downloadWAMedia: ok ${safeId}.${ext} ${(Buffer.from(media.data,'base64').length/1024).toFixed(1)}KB in ${Date.now()-t0}ms`);
        enforceMediaLimitThrottled(); // Speicherlimit auch beim Foto-/Auto-Download wahren
      } else {
        // WhatsApp liefert nichts mehr — bei aelteren Nachrichten ist das Medium
        // auf dem Server abgelaufen und kommt auch spaeter nicht zurueck
        _logSilent('WARN', `downloadWAMedia: WhatsApp liefert keine Daten mehr fuer ${safeId}.${ext} (Medium abgelaufen?)`);
      }
    } else {
      _logSilent('DEBUG', `downloadWAMedia: cached ${safeId}.${ext}`);
    }
    return existsSync(filePath) ? `${safeId}.${ext}` : null;
  } catch (e) {
    _logSilent('ERROR', `downloadWAMedia: failed ${msgId} — ${e.message}`);
    console.error('[ERROR] downloadWAMedia:', e.message);
    return null;
  }
}

// Lädt das Medium einer Nachricht im Hintergrund nach, wenn es zum Zeitpunkt
// der Erstellung noch nicht verfügbar war (typisch beim Weiterleiten: das
// message-Objekt aus message_create ist „stale" und liefert dauerhaft keine
// Daten — erst ein frisch via getMessageById geholtes Objekt funktioniert,
// genau wie nach einem Add-on-Neustart).
async function ensureMediaLater(chatId, msgId) {
  const delays = [1500, 2500, 4000, 6000, 8000, 10000, 12000];
  for (const d of delays) {
    await new Promise(r => setTimeout(r, d));
    const list = messagesByChatId.get(chatId);
    const stored = list && list.find(m => m.id === msgId);
    if (!stored || stored.mediaFile || stored.deleted) return; // schon da / weg / gelöscht
    try {
      const fresh = await client.getMessageById(msgId).catch(() => null);
      if (!fresh) continue;
      const file = await downloadWAMedia(fresh, msgId);
      if (file) {
        stored.mediaFile = file;
        stored.mediaUpdatedAt = Date.now();
        saveMsgs();
        _logSilent('INFO', `ensureMediaLater: media ready for ${msgId} after retry`);
        return;
      }
    } catch (e) { dbg('ensureMediaLater:', e.message); }
  }
  // Nach all diesen Versuchen ist das Medium praktisch sicher verloren — vormerken,
  // damit der naechste Start es nicht wieder von vorn probiert
  const list = messagesByChatId.get(chatId);
  const stored = list && list.find(m => m.id === msgId);
  if (stored && !stored.mediaFile) { stored.mediaTries = MEDIA_MAX_TRIES; saveMsgs(); }
  _logSilent('WARN', `ensureMediaLater: media still unavailable for ${msgId}`);
}

// ── WhatsApp Client ───────────────────────────────────────────────────────────

// Store Chromium profile directly in the persistent addon_config volume.
// Using NoAuth + userDataDir is more reliable than LocalAuth's copy mechanism
// which can fail silently on slow hardware and leave the session folder empty.
const SESSION_CHROMIUM_DIR = path.join(process.env.SESSION_DIR || '/data/session', 'chromium');

const client = new Client({
  authStrategy: new NoAuth(),
  authTimeoutMs: 0,
  puppeteer: {
    executablePath: CHROMIUM,
    userDataDir: SESSION_CHROMIUM_DIR,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--headless',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disk-cache-size=52428800',
      '--media-cache-size=52428800',
    ],
  },
});

client.on('qr', async (qr) => {
  console.log('[INFO] QR code received — scan with WhatsApp');
  status = 'waiting_for_scan';
  qrCodeDataUrl = await qrcode.toDataURL(qr, { width: 300 });
});

// Diagnose fuer den Haenger zwischen 'authenticated' und 'ready': whatsapp-web.js
// laedt dort seinen Hilfscode in die Seite und verschluckt Fehler dabei. Fehler der
// Seite gehen deshalb ins Log, und nach 90 s wird nachgesehen, woran es haengt.
const _diagPages = new WeakSet();
let _pageErrLogged = 0;
function attachPageDiagnostics() {
  const page = client.pupPage;
  if (!page || _diagPages.has(page)) return;
  _diagPages.add(page);
  page.on('pageerror', (err) => {
    if (_pageErrLogged >= 50) return;
    _pageErrLogged++;
    console.warn('[PAGE] pageerror: %s', String(err?.message || err).slice(0, 500));
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error' || _pageErrLogged >= 50) return;
    // Harmloses Rauschen der WhatsApp-Seite selbst
    if (/Content Security Policy directive .* is ignored when delivered in a report-only policy/.test(msg.text())) return;
    _pageErrLogged++;
    console.warn('[PAGE] console.error: %s', String(msg.text()).slice(0, 500));
  });
}

let _authWatchdog = null;
client.on('authenticated', () => {
  status = 'authenticated';
  qrCodeDataUrl = null;
  attachPageDiagnostics();
  clearTimeout(_authWatchdog);
  _authWatchdog = setTimeout(async () => {
    if (status !== 'authenticated' || !client.pupPage) return;
    let msg;
    try {
      const injected = await client.pupPage.evaluate(() => typeof window.WWebJS !== 'undefined');
      if (injected) {
        // Die Bibliothek hat window.WWebJS angelegt, ist danach aber gescheitert
        // und hat den Fehler verschluckt. Die restlichen Schritte bis 'ready'
        // hier einzeln nachholen: klappt es, laeuft das Add-on weiter, sonst
        // steht der Schritt samt Fehler im Log.
        let step = 'LoadUtils';
        try {
          const { LoadUtils } = require('whatsapp-web.js/src/util/Injected/Utils');
          await client.pupPage.evaluate(LoadUtils);
          step = 'ClientInfo';
          const ClientInfo = require('whatsapp-web.js/src/structures/ClientInfo');
          const InterfaceController = require('whatsapp-web.js/src/util/InterfaceController');
          client.info = new ClientInfo(client, await client.pupPage.evaluate(() => ({
            ...window.require('WAWebConnModel').Conn.serialize(),
            wid: window.require('WAWebUserPrefsMeUser').getMaybeMePnUser()
              || window.require('WAWebUserPrefsMeUser').getMaybeMeLidUser(),
          })));
          client.interface = new InterfaceController(client);
          step = 'attachEventListeners';
          await client.attachEventListeners();
          if (status !== 'authenticated') return;   // ready kam inzwischen doch
          console.warn('[WARN] Haengt nach authenticated: Schritte bis ready nachgeholt, ready wird selbst ausgeloest');
          client.emit('ready');
          try { client.authStrategy.afterAuthReady(); } catch (e) {}
          return;
        } catch (e) {
          msg = `Haengt nach authenticated: Hilfscode geladen, Schritt ${step} scheitert: `
            + String(e?.stack || e?.message || e).slice(0, 800);
        }
      } else {
        // Hilfscode selbst laden, um den Fehler zu sehen, den die Bibliothek verschluckt
        const { LoadUtils } = require('whatsapp-web.js/src/util/Injected/Utils');
        try {
          await client.pupPage.evaluate(LoadUtils);
          msg = 'Haengt nach authenticated: Hilfscode fehlte, Nachladen lief ohne Fehler durch';
        } catch (e) {
          msg = 'Haengt nach authenticated: Hilfscode laedt nicht: ' + String(e?.message || e).slice(0, 500);
        }
      }
    } catch (e) {
      msg = 'Haengt nach authenticated: Seite nicht auswertbar: ' + String(e?.message || e).slice(0, 300);
    }
    lastError = msg;
    console.error('[ERROR] %s', msg);
  }, 90000);
});

client.on('ready', async () => {
  clearTimeout(_authWatchdog);
  _reconnecting = false;
  _reconnectStartedAt = 0;
  _intentionalDisconnect = false;
  connectedPhone = (client.info?.wid?.user || '').replace(/:\d+$/, '') || null;
  status = 'connected';
  lastError = null;
  console.log(`[INFO] WhatsApp ready — phone: ${connectedPhone}`);

  // Welche Fassung von WhatsApp Web laeuft. Nuetzlich, weil sich daran
  // festmachen laesst, wann ein Umbau bei WhatsApp etwas hier zerlegt hat.
  try {
    waWebVersion = await client.getWWebVersion();
    console.log(`[INFO] WhatsApp Web ${waWebVersion} — whatsapp-web.js ${WA_VERSION}`);
  } catch (e) { dbg('getWWebVersion: ' + e.message); }

  try {
    const chats = await client.getChats();
    const recent = chats.slice(0, INITIAL_CHATS);
    console.log(`[INFO] Loading ${INITIAL_MESSAGES} messages from ${INITIAL_CHATS} chats`);
    for (const chat of recent) {
      const chatId = chat.id._serialized;
      if (isFilteredChat(chatId)) continue;
      // For 1:1 chats, prefer pushname over bare phone number
      let chatName = chat.name || chat.id.user;
      let chatPhone = chat.id.user;
      if (!chat.isGroup) {
        const ct = await client.getContactById(chatId).catch(() => null);
        chatName = ct?.name || ct?.pushname || chatName;
        // getContactById loest @lid zur echten Rufnummer auf
        const num = contactNumber(ct, chatId);
        if (num) {
          chatPhone = num;
          if (chatId.endsWith('@lid')) lidNumberCache.set(chatId, num);
        }
      }
      upsertChat(chatId, { name: chatName, phone: chatPhone, isGroup: chat.isGroup });
      // Ungelesen-Zaehler: anfangs von WhatsApp uebernehmen, danach nur senken
      const _uc = chatMap.get(chatId);
      const _native = chat.unreadCount > 0 ? chat.unreadCount : 0;
      if (_uc && (_uc.unread === undefined || _native < _uc.unread)) _uc.unread = _native;

      const msgs = await chat.fetchMessages({ limit: INITIAL_MESSAGES }).catch(() => []);
      for (const msg of msgs) {
        const isText = msg.type === 'chat' || msg.type === 'text';
        const isImage = msg.type === 'image' || msg.type === 'sticker';
        const isPtt = msg.type === 'ptt' || msg.type === 'audio';
        const isLoc = msg.type === 'location';
        const isVid = msg.type === 'video';
        if (!isText && !isImage && !isPtt && !isLoc && !isVid) continue;
        if (!msg.body && !isImage && !isPtt && !isLoc && !isVid) continue;
        let contactName = msg.fromMe ? 'Ich' : (chat.name || chat.id.user);
        if (!msg.fromMe && chat.isGroup) {
          const c = await msg.getContact().catch(() => null);
          contactName = c?.name || c?.pushname || msg.author?.replace('@c.us', '') || contactName;
        }
        let quotedMsg = null;
        if (msg.hasQuotedMsg) {
          try {
            const q = await msg.getQuotedMessage();
            if (q) quotedMsg = {
              body: (q.body || '').slice(0, 100),
              type: q.type,
              contact: q.fromMe ? 'Ich' : (q._data?.notifyName || (q.from || '').replace('@c.us', '')),
            };
          } catch(e) { dbg('getQuotedMessage:', e.message); }
        }
        addMsg(chatId, {
          id: msg.id._serialized,
          body: msg.body || '',
          type: isImage ? 'photo' : isPtt ? 'voice' : isLoc ? 'location' : isVid ? 'video' : 'text',
          locLat: isLoc ? (msg.location?.latitude ?? null) : null,
          locLng: isLoc ? (msg.location?.longitude ?? null) : null,
          locName: isLoc ? (msg.location?.description || '') : '',
          videoSize: isVid ? (msg._data?.size || 0) : undefined,
          mediaFile: null,
          timestamp: msg.timestamp * 1000,
          fromMe: msg.fromMe,
          contact: contactName,
          ack: msg.ack || 0,
          isForwarded: !!msg.isForwarded,
          forwardingScore: msg.forwardingScore || 0,
          quotedMsg,
        });
      }
    }
    const total = [...messagesByChatId.values()].reduce((s, a) => s + a.length, 0);
    console.log(`[INFO] Loaded ${total} messages from ${recent.length} chats`);
    saveMsgs();

    if (DOWNLOAD_MEDIA) {
      (async () => {
        const pending = [];
        let cachedPhotos = 0, cachedVoice = 0, cachedVideo = 0;
        // Ein abgelaufenes Medium liefert WhatsApp nie wieder aus. Ohne Gedaechtnis
        // versucht der Start es jedes Mal erneut — deshalb Fehlversuche zaehlen.
        let giveUp = 0;
        for (const [chatId, msgs] of messagesByChatId) {
          if (!mediaAllowed(chatId)) continue; // Chat mit abgeschalteten Medien
          for (const m of msgs) {
            if (m.type === 'photo' || m.type === 'voice') {
              if (m.mediaFile) { if (m.type === 'photo') cachedPhotos++; else cachedVoice++; }
              else if ((m.mediaTries || 0) >= MEDIA_MAX_TRIES) giveUp++;
              else pending.push({ chatId, m });
            } else if (m.type === 'video' && m.mediaFile) { cachedVideo++; }
          }
        }
        if (giveUp) {
          console.log(`[INFO] ${giveUp} Nachricht(en) ohne abrufbares Medium — nach ${MEDIA_MAX_TRIES} Versuchen `
            + 'wird es nicht erneut probiert (Medium bei WhatsApp abgelaufen)');
        }
        const cachedTotal = cachedPhotos + cachedVoice + cachedVideo;
        if (cachedTotal) {
          const parts = [];
          if (cachedPhotos) parts.push(cachedPhotos + ' photo(s)');
          if (cachedVoice)  parts.push(cachedVoice  + ' voice message(s)');
          if (cachedVideo)  parts.push(cachedVideo  + ' video(s)');
          console.log(`[INFO] ${cachedTotal} media file(s) on disk: ${parts.join(', ')}`);
        }
        if (!pending.length) return;
        console.log(`[INFO] Auto-downloading media for ${pending.length} message(s) in background…`);
        let count = 0, exhausted = 0;
        for (const { m } of pending) {
          try {
            const fullMsg = await client.getMessageById(m.id);
            if (!fullMsg || !fullMsg.hasMedia) {
              // Nachricht weg oder ohne Medienanhang — gar nicht erst weiter probieren
              m.mediaTries = MEDIA_MAX_TRIES;
              dbg(`auto-media: ${m.id} ohne abrufbares Medium — kein weiterer Versuch`);
            } else {
              const file = await downloadWAMedia(fullMsg, m.id);
              if (file) { m.mediaFile = file; m.mediaTries = 0; count++; }
              else m.mediaTries = (m.mediaTries || 0) + 1;
            }
          } catch (e) {
            m.mediaTries = (m.mediaTries || 0) + 1;
            dbg(`auto-media: error for ${m.id}: ${e.message}`);
          }
          if (!m.mediaFile && (m.mediaTries || 0) >= MEDIA_MAX_TRIES) exhausted++;
          await new Promise(r => setTimeout(r, 600));
        }
        console.log(`[INFO] Auto-download complete: ${count}/${pending.length} media file(s) downloaded`
          + (exhausted ? ` — ${exhausted} endgueltig ohne Medium, wird beim naechsten Start uebersprungen` : ''));
        // Auch ohne Erfolg sichern: die Zaehler sollen den Neustart ueberleben
        saveMsgs();
      })();
    }
  } catch (err) {
    console.warn('[WARN] Could not load recent messages:', err.message);
  }

  captureStatuses().catch(e => dbg('captureStatuses (ready):', e.message));
});

client.on('disconnected', (reason) => {
  status = 'disconnected';
  connectedPhone = null;
  lastError = reason;
  console.log(`[WARN] Disconnected: ${reason}`);
  setTimeout(() => doReconnect(`disconnected event: ${reason}`), 5000);
});

client.on('auth_failure', (msg) => {
  status = 'auth_failed';
  lastError = msg;
  console.error(`[ERROR] Auth failed: ${msg}`);
});

client.on('message', async (msg) => {
  dbg(`Incoming message: type=${msg.type} from=${msg.from} body="${(msg.body||'').slice(0,60)}"`);
  if (msg.isStatus || isFilteredChat(msg.from || '')) { dbg('Skipping status/newsletter update'); return; }
  const isText = msg.type === 'chat' || msg.type === 'text';
  const isImage = msg.type === 'image' || msg.type === 'sticker';
  const isDocument = msg.type === 'document';
  const isPtt = msg.type === 'ptt' || msg.type === 'audio';
  const isLocation = msg.type === 'location';
  const isVideo = msg.type === 'video';
  if (!isText && !isImage && !isDocument && !isPtt && !isLocation && !isVideo) { dbg(`Skipping unsupported type: ${msg.type}`); return; }
  if (!msg.body && !isImage && !isDocument && !isPtt && !isLocation && !isVideo) return;
  const chat = await msg.getChat().catch(() => null);
  const chatId = chat ? chat.id._serialized : msg.from;
  if (!chatId || isFilteredChat(chatId)) { dbg(`Skipping filtered chat: ${chatId}`); return; }
  const cachedChat = chatMap.get(chatId);
  if (!chat && !cachedChat) { dbg(`getChat() failed and chat unknown: ${chatId} — skipping`); return; }
  if (!chat) console.warn(`[WARN] getChat() failed for ${chatId} — using cached chat info`);
  const contact = await msg.getContact().catch(() => null);
  const contactName = contact?.name || contact?.pushname || msg.from.replace(/@[cg]\.us$/, '');
  upsertChat(chatId, {
    name: chat?.name || cachedChat?.name || contactName,
    phone: chat?.id.user || cachedChat?.phone || '',
    isGroup: chat?.isGroup ?? cachedChat?.isGroup ?? chatId.endsWith('@g.us'),
  });
  let type = 'text', mediaFile = null, filename = null, locLat = null, locLng = null, locName = '';
  if (isImage) {
    type = 'photo';
    if (mediaAllowed(chatId)) mediaFile = await downloadWAMedia(msg, msg.id._serialized);
  } else if (isDocument) {
    type = 'document';
    filename = msg._data?.filename || msg.filename || 'Dokument';
  } else if (isPtt) {
    type = 'voice';
    // Sprachnachrichten kommen sonst immer mit — ausser der Chat ist ausgenommen
    if (!mediaOffChats.has(chatId)) mediaFile = await downloadWAMedia(msg, msg.id._serialized);
  } else if (isLocation) {
    type = 'location';
    locLat = msg.location?.latitude ?? null;
    locLng = msg.location?.longitude ?? null;
    locName = msg.location?.description || '';
  } else if (isVideo) {
    type = 'video';
  }
  let quotedMsgData = null;
  if (msg.hasQuotedMsg) {
    try {
      const q = await msg.getQuotedMessage();
      if (q) quotedMsgData = {
        body: (q.body || '').slice(0, 100),
        type: q.type,
        contact: q.fromMe ? 'Ich' : (q._data?.notifyName || (q.from || '').replace('@c.us', '')),
      };
    } catch(e) { dbg('getQuotedMessage:', e.message); }
  }
  const added = addMsg(chatId, {
    id: msg.id._serialized,
    body: msg.body || '',
    type, mediaFile, filename,
    locLat, locLng, locName,
    videoSize: isVideo ? (msg._data?.size || 0) : undefined,
    timestamp: msg.timestamp * 1000,
    fromMe: false,
    contact: contactName,
    isForwarded: !!msg.isForwarded,
    forwardingScore: msg.forwardingScore || 0,
    quotedMsg: quotedMsgData,
  });
  _logSilent('DEBUG', `msg_in: from=${contactName} chat=${chatId} type=${type}${msg.body?' body="'+msg.body.slice(0,60)+'"':''}`);
  // Foto ohne Medium (typisch beim Weiterleiten) im Hintergrund nachladen
  if (added && type === 'photo' && mediaAllowed(chatId) && !mediaFile) {
    ensureMediaLater(chatId, msg.id._serialized);
  }
  if (added) {
    const _ci = chatMap.get(chatId);
    // Zaehler fuer die Bubble in der Chatliste; Oeffnen des Chats setzt ihn zurueck
    if (_ci) _ci.unread = (_ci.unread || 0) + 1;
    const isGroup = _ci?.isGroup ?? chatId.endsWith('@g.us');
    const skipGroup = HA_NOTIFY_SKIP_GROUPS && isGroup;
    if (!skipGroup && !mutedChats.has(chatId)) {
      bumpReceivedSeq();
      lastReceivedMsg = {
        timestamp: msg.timestamp * 1000,
        iso: new Date(msg.timestamp * 1000).toISOString(),
        chatId,
        chatName: _ci?.name || chatId,
        contact: contactName,
        type,
        preview: type === 'location' ? (locName ? '📍 ' + locName : '📍 Standort') : type === 'video' ? '📹 Video' : type === 'voice' ? '🎵 Sprachnachricht' : msg.body || (type === 'photo' ? '📷 Foto' : type === 'document' ? `📄 ${filename || 'Dokument'}` : '[Medien]'),
      };
      sendHANotification(chatId, contactName, msg.body || (type === 'photo' ? '📷 Foto' : ''));
    }
  }
  if (process.env.WEBHOOK_INCOMING) {
    dbg(`Firing incoming webhook: ${process.env.WEBHOOK_INCOMING}`);
    postWebhook(process.env.WEBHOOK_INCOMING, { from: msg.from, body: msg.body, type, timestamp: msg.timestamp });
  }
});

client.on('message_create', async (msg) => {
  dbg(`message_create: type=${msg.type} fromMe=${msg.fromMe} from=${msg.from} body="${(msg.body||'').slice(0,60)}"`);
  if (!msg.fromMe) return;
  if (msg.isStatus || isFilteredChat(msg.from || '')) return;
  const isText = msg.type === 'chat' || msg.type === 'text';
  const isImage = msg.type === 'image' || msg.type === 'sticker';
  const isDocument = msg.type === 'document';
  const isVideo = msg.type === 'video';
  if (!isText && !isImage && !isDocument && !isVideo) { dbg(`message_create: skipping type=${msg.type}`); return; }
  if (msg.__logged) return;
  const chat = await msg.getChat().catch(() => null);
  if (!chat) return;
  const chatId = chat.id._serialized;
  if (isFilteredChat(chatId)) return;
  upsertChat(chatId, { name: chat.name || msg.to.replace('@c.us', ''), phone: chat.id.user, isGroup: chat.isGroup });
  let type = 'text', mediaFile = null, filename = null;
  if (isImage) {
    type = 'photo';
    if (mediaAllowed(chatId)) mediaFile = await downloadWAMedia(msg, msg.id._serialized);
  } else if (isDocument) {
    type = 'document';
    filename = msg._data?.filename || msg.filename || 'Dokument';
  } else if (isVideo) {
    type = 'video';
  }
  let quotedMsgDataOut = null;
  if (msg.hasQuotedMsg) {
    try {
      const q = await msg.getQuotedMessage();
      if (q) quotedMsgDataOut = {
        body: (q.body || '').slice(0, 100),
        type: q.type,
        contact: q.fromMe ? 'Ich' : (q._data?.notifyName || (q.from || '').replace('@c.us', '')),
      };
    } catch(e) { dbg('getQuotedMessage:', e.message); }
  }
  addMsg(chatId, {
    id: msg.id._serialized,
    body: msg.body || '',
    type, mediaFile, filename,
    videoSize: isVideo ? (msg._data?.size || 0) : undefined,
    timestamp: msg.timestamp * 1000,
    fromMe: true,
    contact: 'Ich',
    ack: msg.ack || 1,
    isForwarded: !!msg.isForwarded,
    forwardingScore: msg.forwardingScore || 0,
    quotedMsg: quotedMsgDataOut,
  });
  // Foto ohne Medium (typisch beim Weiterleiten) im Hintergrund nachladen
  if (type === 'photo' && mediaAllowed(chatId) && !mediaFile) {
    ensureMediaLater(chatId, msg.id._serialized);
  }
});

function recordReaction(msgId, senderId, emoji) {
  if (!msgId || !senderId) return;
  for (const msgs of messagesByChatId.values()) {
    const msg = msgs.find(m => m.id === msgId);
    if (msg) {
      if (!msg.reactions) msg.reactions = {};
      const reactions = msg.reactions;
      for (const e of Object.keys(reactions)) {
        reactions[e] = reactions[e].filter(s => s !== senderId);
        if (!reactions[e].length) delete reactions[e];
      }
      if (emoji) {
        if (!reactions[emoji]) reactions[emoji] = [];
        if (!reactions[emoji].includes(senderId)) reactions[emoji].push(senderId);
      }
      dbg(`recordReaction: reactions[${msgId}] =`, JSON.stringify(msg.reactions));
      reactionsCache.set(msgId, { ...msg.reactions });
      saveReactions();
      break;
    }
  }
}

client.on('message_reaction', (reaction) => {
  const msgId = reaction.msgId?._serialized;
  const senderId = normalizeJid(reaction.senderId?._serialized || String(reaction.senderId || ''));
  const emoji = reaction.reaction || '';
  dbg(`message_reaction: msgId=${msgId} sender=${senderId} emoji="${emoji}"`);
  recordReaction(msgId, senderId, emoji);
});

function markDeleted(msgId) {
  if (!msgId) return false;
  for (const msgs of messagesByChatId.values()) {
    const stored = msgs.find(m => m.id === msgId);
    if (stored && !stored.deleted) {
      stored.deleted = true;
      stored.deletedAt = Date.now();
      if (!KEEP_DELETED) stored.body = ''; // body erhalten wenn KEEP_DELETED=true
      saveMsgs();
      return true;
    }
  }
  return false;
}

client.on('message_revoke_everyone', (msg, revokedMsg) => {
  const idA = revokedMsg?.id?._serialized;
  const idB = msg?.id?._serialized;
  console.log(`[INFO] message_revoke_everyone: msg=${idB} revokedMsg=${idA}`);
  const found = markDeleted(idA) || markDeleted(idB);
  if (!found) console.log(`[WARN] message_revoke_everyone: no stored message matched`);
});

client.on('message_revoke_me', (msg) => {
  const msgId = msg?.id?._serialized;
  console.log(`[INFO] message_revoke_me: msg=${msgId}`);
  const found = markDeleted(msgId);
  if (!found) console.log(`[WARN] message_revoke_me: no stored message matched`);
});

// Am Handy gelesen: WhatsApp meldet den gesunkenen Zaehler, die Bubble folgt
client.on('unread_count', (chat) => {
  const c = chat?.id?._serialized && chatMap.get(chat.id._serialized);
  const left = chat?.unreadCount > 0 ? chat.unreadCount : 0;
  if (c && c.unread && left < c.unread) { c.unread = left; saveMsgs(); }
});

client.on('message_ack', (msg, ack) => {
  const ackNames = {'-1':'error',0:'pending',1:'sent',2:'received',3:'read',4:'played'};
  _logSilent('DEBUG', `message_ack: ${msg.id._serialized} → ${ackNames[ack]||ack}`);
  // Ein Status mit ack -1 wurde vom WhatsApp-Server abgelehnt und erscheint auf
  // keinem Geraet — das faellt sonst niemandem auf, weil der Versand "gelingt"
  if (ack < 0 && String(msg.id?.remote || msg.to || '').includes('status@broadcast')) {
    console.warn(`[WARN] Eigener Status wurde vom Server abgelehnt (ack=${ack}, id=${msg.id._serialized}) — er erscheint auf keinem Geraet`);
  }
  const msgs = messagesByChatId.get(msg.to);
  if (msgs) {
    const stored = msgs.find(m => m.id === msg.id._serialized);
    if (stored) { stored.ack = ack; stored.ackUpdatedAt = Date.now(); saveMsgs(); return; }
  }
  for (const list of messagesByChatId.values()) {
    const stored = list.find(m => m.id === msg.id._serialized);
    if (stored) { stored.ack = ack; stored.ackUpdatedAt = Date.now(); saveMsgs(); break; }
  }
});

// ── Haken nachziehen ──────────────────────────────────────────────────────────
// message_ack kommt nur, solange das Add-on laeuft und verbunden ist. Wird eine
// Nachricht gelesen, waehrend es aus war, bleibt der Haken sonst fuer immer grau,
// obwohl er auf dem Handy blau ist. Deshalb regelmaessig direkt bei WhatsApp
// nachfragen — nur eigene Nachrichten, nur die juengsten, nur solange nicht
// gelesen.
const ACK_RESYNC_MINUTES = 5;
const ACK_RESYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ACK_RESYNC_BATCH = 25;
let _ackResyncRunning = false;

async function resyncAcks() {
  if (status !== 'connected' || _ackResyncRunning) return;
  _ackResyncRunning = true;
  try {
    const cutoff = Date.now() - ACK_RESYNC_MAX_AGE_MS;
    const pending = [];
    for (const msgs of messagesByChatId.values()) {
      for (const m of msgs) {
        if (!m.fromMe || m.deleted) continue;
        if ((m.timestamp || 0) < cutoff) continue;
        if ((m.ack || 0) >= 3) continue; // schon gelesen/abgespielt
        pending.push(m);
      }
    }
    if (!pending.length) return;
    pending.sort((a, b) => b.timestamp - a.timestamp);
    let changed = 0;
    for (const m of pending.slice(0, ACK_RESYNC_BATCH)) {
      try {
        const fresh = await client.getMessageById(m.id).catch(() => null);
        if (!fresh || typeof fresh.ack !== 'number') continue;
        if (fresh.ack > (m.ack || 0)) { m.ack = fresh.ack; m.ackUpdatedAt = Date.now(); changed++; }
      } catch (e) { dbg('resyncAcks:', e.message); }
      await new Promise(r => setTimeout(r, 200));
    }
    if (changed) {
      saveMsgs();
      _logSilent('DEBUG', `ack-resync: ${changed} von ${Math.min(pending.length, ACK_RESYNC_BATCH)} Haken nachgezogen`);
    }
  } finally {
    _ackResyncRunning = false;
  }
}

// Einmal kurz nach dem Start (holt nach, was waehrend der Auszeit gelesen wurde)
setTimeout(() => { resyncAcks().catch(e => dbg('resyncAcks:', e.message)); }, 60000);
setInterval(() => { resyncAcks().catch(e => dbg('resyncAcks:', e.message)); }, ACK_RESYNC_MINUTES * 60000);


client.on('call', (call) => {
  _logSilent('INFO', `Incoming call from ${call.from} — type=${call.isVideo?'video':'audio'} id=${call.id}`);
});

client.on('group_join', (notification) => {
  _logSilent('INFO', `group_join: ${notification.chatId} — ${notification.recipientIds?.join(', ')}`);
});

client.on('group_leave', (notification) => {
  _logSilent('INFO', `group_leave: ${notification.chatId} — ${notification.recipientIds?.join(', ')}`);
});

client.on('contact_changed', (msg, oldId, newId, isContact) => {
  _logSilent('INFO', `contact_changed: ${oldId} → ${newId} isContact=${isContact}`);
});

client.initialize().catch((err) => {
  lastError = String(err?.message || err);
  status = 'error';
  console.error('[ERROR] Init failed:', lastError);
});

// Puppeteer sometimes throws "No data found for resource" when WhatsApp
// intercepts network responses that are already gone — harmless, but would
// crash Node.js if unhandled.
process.on('unhandledRejection', (reason) => {
  const msg = reason?.message || String(reason);
  if (msg.includes('No data found for resource')) return;
  console.error('[ERROR] Unhandled rejection:', msg);
});

// ── Graceful shutdown ────────────────────────────────────────────────────────
// HA-Supervisor-Stop/Update sendet SIGTERM. Ohne eigenen Handler ignoriert der
// Kernel das bei PID 1 (siehe config.yaml init:true) — und selbst mit init:true
// würde Node ohne Handler sofort beenden, ohne Puppeteer/Chromium sauber zu
// schließen. Das hinterlässt SingletonLock-Dateien im Chromium-Profil
// (SESSION_CHROMIUM_DIR) und kann die Session korrumpieren → erneuter QR-Scan
// beim nächsten Start nötig. client.destroy() (NICHT client.logout()!) schließt
// Puppeteer/Chromium sauber, ohne die Session zu invalidieren — gleiches Muster
// wie doReconnect()/reinitClient() weiter unten.
let _shuttingDown = false;
async function gracefulShutdown(signal) {
  if (_shuttingDown) return;
  _shuttingDown = true;
  console.log(`[INFO] ${signal} empfangen, beende WhatsApp-Client sauber…`);
  const forceExit = setTimeout(() => {
    console.warn('[WARN] client.destroy() hing fest beim Shutdown — erzwinge Exit');
    process.exit(0);
  }, 8000);
  forceExit.unref();
  try {
    await client.destroy();
  } catch (e) {
    console.warn('[WARN] client.destroy() beim Shutdown fehlgeschlagen:', e.message);
  }
  clearTimeout(forceExit);
  process.exit(0);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ── Helpers ───────────────────────────────────────────────────────────────────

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
    title: 'WhatsApp',
    message: HA_NOTIFY_TEXT[_haLang].newMsg,
    notification_id: 'whatsapp_new_message',
  } : {
    title: `WhatsApp: ${senderName}`,
    message: preview || HA_NOTIFY_TEXT[_haLang].photo,
    notification_id: `whatsapp_${safeId}`,
  });
  console.log(`[INFO] HA notification: WhatsApp${HA_PRIVACY ? '' : `: ${senderName}`}`);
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

function postWebhook(url, data) {
  try {
    const parsed = new URL(url);
    const body = JSON.stringify(data);
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    });
    req.on('error', (e) => console.warn('[WARN] Webhook error:', e.message));
    req.write(body);
    req.end();
  } catch (e) {
    console.warn('[WARN] Invalid webhook URL:', e.message);
  }
}

function formatNumber(to) {
  if (to.includes('@')) return to;
  return `${to.replace(/[^0-9]/g, '')}@c.us`;
}

// ── API ───────────────────────────────────────────────────────────────────────

app.get('/api/status', (req, res) => {
  const myJid = connectedPhone ? normalizeJid(connectedPhone + '@c.us') : null;
  res.json({ status, phone: connectedPhone, myJid, error: lastError, waWeb: waWebVersion, lib: WA_VERSION });
});

app.get('/api/qr', (req, res) => {
  if (!qrCodeDataUrl) return res.status(404).json({ error: 'No QR code available' });
  res.json({ qr: qrCodeDataUrl });
});

app.get('/api/chats', (req, res) => {
  // Offene LID-Aufloesungen im Hintergrund nachziehen (No-op, sobald alles bekannt ist),
  // damit unter dem Chatnamen die echte Rufnummer steht und nicht die LID
  if (status === 'connected') resolveChatNumbers().catch(() => {});
  const list = [...chatMap.values()]
    .map(c => mutedChats.has(c.id) ? { ...c, muted: true } : c)
    .sort((a, b) => (!!a.muted - !!b.muted) || ((b.lastTime || 0) - (a.lastTime || 0)));
  res.json(list);
});

app.post('/api/chat-mute', (req, res) => {
  const chatId = String(req.body?.chatId || '');
  if (!chatId) return res.status(400).json({ error: 'chatId required' });
  const muted = req.body?.muted !== false;
  if (muted) mutedChats.add(chatId); else mutedChats.delete(chatId);
  saveMutedChats();
  _logSilent('INFO', `chat-mute: ${chatId} → ${muted ? 'stumm' : 'laut'}`);
  res.json({ success: true, chatId, muted });
});

// Chat in der Oberflaeche geoeffnet: Ungelesen-Zaehler zuruecksetzen (nur lokal,
// WhatsApp bekommt keine Lesebestaetigung)
app.post('/api/seen/:chatId', (req, res) => {
  const c = chatMap.get(String(req.params.chatId));
  if (c && c.unread) { c.unread = 0; saveMsgs(); }
  res.json({ ok: true });
});

app.get('/api/stats', (req, res) => {
  const { chat: chatId } = req.query;
  if (!chatId) return res.json({});
  const msgs = getChatMsgs(chatId);
  const sent = msgs.filter(m => m.fromMe).length;
  const received = msgs.filter(m => !m.fromMe).length;
  const photos = msgs.filter(m => m.type === 'photo').length;
  const first = msgs.length ? Math.min(...msgs.map(m => m.timestamp)) : null;
  res.json({ total: msgs.length, sent, received, photos, first });
});

// Pruefen, ob eine Rufnummer ueberhaupt bei WhatsApp ist — das kann die App
// nicht, ohne die Nummer zu speichern und ihr zu schreiben. Die Anfrage geht an
// WhatsApps Server, deshalb ein eigenes Limit gegen versehentliche Massenabfragen.
const checkNumberLimit = rateLimit({ windowMs: 60_000, limit: 20 });

app.get('/api/check-number', checkNumberLimit, async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  const raw = String(req.query.number || '');
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return res.status(400).json({ error: 'Rufnummer mit 7 bis 15 Ziffern erwartet', number: digits });
  }
  try {
    const wid = await client.getNumberId(digits);
    if (!wid) {
      console.log(`[INFO] Nummernpruefung ${digits}: nicht bei WhatsApp`);
      return res.json({ number: digits, exists: false });
    }
    const jid = wid._serialized || `${digits}@c.us`;
    const out = { number: digits, exists: true, jid, name: '', about: '', hasProfilePic: false };
    const contact = await client.getContactById(jid).catch(() => null);
    if (contact) {
      out.name = contact.name || contact.pushname || contact.shortName || '';
      out.isMyContact = contact.isMyContact === true;
      out.hasProfilePic = !!(await contact.getProfilePicUrl().catch(() => null));
      out.about = (await contact.getAbout().catch(() => null)) || '';
    }
    // Existiert schon ein Chat, kann die Oberflaeche direkt dorthin springen
    const index = buildChatIndex();
    out.chatId = index.get(jid) || index.get(digits) || null;
    console.log(`[INFO] Nummernpruefung ${digits}: bei WhatsApp${out.name ? ' (' + out.name + ')' : ''}`);
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Suche ueber alle Chats. Zwei Quellen: der eigene Nachrichtenspeicher (dort
// laesst sich anschliessend punktgenau hinspringen) und WhatsApps eigene Suche,
// die auch aelteres findet, was hier nie gespeichert wurde — solche Treffer sind
// als "nicht im Verlauf" gekennzeichnet und oeffnen nur den Chat.
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ results: [], total: 0, tooShort: true });
  const needle = q.toLowerCase();
  const limit = Math.min(Math.max(parseInt(req.query.limit || '80', 10) || 80, 10), 300);

  const results = [];
  const seen = new Set();
  for (const [chatId, msgs] of messagesByChatId.entries()) {
    if (isFilteredChat(chatId)) continue;
    const chat = chatMap.get(chatId);
    for (const m of msgs) {
      if (m.deleted) continue;
      const body = m.body || '';
      if (!body || !body.toLowerCase().includes(needle)) continue;
      seen.add(m.id);
      results.push({
        chatId, chatName: chat?.name || chatId.split('@')[0], isGroup: !!chat?.isGroup,
        msgId: m.id, body, timestamp: m.timestamp, fromMe: !!m.fromMe,
        contact: m.contact || '', local: true,
      });
    }
  }
  const localCount = results.length;

  let remoteCount = 0, remoteError = null;
  if (req.query.remote !== '0' && status === 'connected') {
    try {
      const found = await client.searchMessages(q, { page: 0, limit: 40 });
      for (const m of found || []) {
        const id = m.id?._serialized || '';
        const chatId = m.id?.remote || m.from || '';
        if (!id || !chatId || seen.has(id) || isFilteredChat(chatId)) continue;
        seen.add(id);
        remoteCount++;
        const chat = chatMap.get(chatId);
        results.push({
          chatId, chatName: chat?.name || chatId.split('@')[0], isGroup: chatId.endsWith('@g.us'),
          msgId: id, body: m.body || '', timestamp: (m.timestamp || 0) * 1000,
          fromMe: !!m.fromMe, contact: '', local: false,
        });
      }
    } catch (e) {
      remoteError = e.message;
      dbg(`searchMessages("${q}"): ${e.message}`);
    }
  }

  results.sort((a, b) => b.timestamp - a.timestamp);
  const total = results.length;
  console.log(`[INFO] Suche "${q}": ${total} Treffer (${localCount} aus dem Verlauf, ${remoteCount} zusaetzlich von WhatsApp)`);
  res.json({
    results: results.slice(0, limit), total, truncated: total > limit,
    localCount, remoteCount, remoteError,
  });
});

app.get('/api/messages', (req, res) => {
  const { chat: chatId, since, limit, before } = req.query;
  if (!chatId) return res.json([]);
  const msgs = getChatMsgs(chatId);
  const since_ts = parseInt(since || '0', 10);
  if (since_ts) {
    // Laufende Aktualisierung des offenen Chats — unveraendert eine Liste
    return res.json(msgs.filter(m => m.timestamp > since_ts || (m.deletedAt && m.deletedAt > since_ts) || (m.ackUpdatedAt && m.ackUpdatedAt > since_ts) || (m.mediaUpdatedAt && m.mediaUpdatedAt > since_ts)));
  }

  // Mit limit stueckweise laden: die juengsten n, aeltere spaeter ueber before.
  // Ohne limit bleibt es bei der vollstaendigen Liste, damit vorhandene Aufrufer
  // (Neuaufbau nach dem Loeschen) unveraendert funktionieren.
  const lim = Math.min(Math.max(parseInt(limit || '0', 10) || 0, 0), 500);
  if (!lim) return res.json(msgs);

  const beforeTs = parseInt(before || '0', 10);
  const pool = beforeTs ? msgs.filter(m => m.timestamp < beforeTs) : msgs;
  const slice = pool.slice(-lim);
  res.json({ messages: slice, more: pool.length > slice.length, total: msgs.length });
});

app.post('/api/send', async (req, res) => {
  const { to, message, mentions, displayBody } = req.body;
  if (!to || !message) return res.status(400).json({ error: 'to and message required' });
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  try {
    const jid = formatNumber(to);
    dbg(`Sending message to ${jid}: "${message.slice(0,60)}${message.length>60?'…':''}"`);
    // Erwähnungen: Body enthält @<nummer>, mentions = Liste der JIDs
    const opts = {};
    if (Array.isArray(mentions) && mentions.length) {
      opts.mentions = mentions.filter(m => typeof m === 'string' && m.endsWith('@c.us')).slice(0, 100);
    }
    const result = await client.sendMessage(jid, message, opts);
    if (!result) throw new Error('sendMessage returned no result');
    result.__logged = true;
    const targetChatId = jid;
    if (!chatMap.has(targetChatId)) {
      upsertChat(targetChatId, { name: to.replace('@c.us', '').replace('@g.us', ''), phone: to.replace('@c.us', '').replace('@g.us', '') });
    }
    addMsg(targetChatId, {
      id: result.id._serialized,
      body: message, // enthält @<nummer>; das Frontend löst zu @Name auf (wie bei eingehenden)
      timestamp: Date.now(),
      fromMe: true,
      contact: 'Ich',
      ack: 1,
    });
    res.json({ success: true, id: result.id._serialized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Gruppenmitglieder (für @-Erwähnungen) — JID, Nummer und Anzeigename
app.get('/api/participants/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (!chatId.endsWith('@g.us')) return res.json([]);
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const chat = await client.getChatById(chatId);
    const parts = (chat && chat.participants) || [];
    const myUser = (connectedPhone || '').replace(/:\d+$/, '');
    const out = [];
    for (const p of parts) {
      const jid = p.id?._serialized;
      const number = p.id?.user;
      if (!jid || !number || number === myUser) continue; // sich selbst nicht erwähnen
      let name = number;
      const c = await client.getContactById(jid).catch(() => null);
      if (c) name = c.name || c.pushname || c.verifiedName || c.shortName || number;
      out.push({ jid, number, name });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/send-media', upload.single('file'), async (req, res) => {
  const { to, caption } = req.body;
  if (!to || !req.file) return res.status(400).json({ error: 'to and file required' });
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  try {
    const jid = formatNumber(to);
    const mime = req.file.mimetype;
    const origName = req.file.originalname;
    const data = req.file.buffer.toString('base64');
    const media = new MessageMedia(mime, data, origName);
    const isImg = mime.startsWith('image/');
    const result = await client.sendMessage(jid, media, caption ? { caption } : {});
    if (!result) throw new Error('sendMessage returned no result');
    result.__logged = true;
    let mediaFile = null;
    if (isImg) {
      const safeId = result.id._serialized.replace(/[^a-zA-Z0-9]/g, '_');
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const filePath = path.resolve(MEDIA_DIR, `${safeId}.${ext}`);
      if (!filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return res.status(400).json({ error: 'Invalid path' });
      fs.writeFileSync(filePath, req.file.buffer);
      mediaFile = `${safeId}.${ext}`;
    } else {
      // Dokument (PDF, MP3 …) lokal behalten, damit es in der Oberflaeche
      // geoeffnet bzw. abgespielt werden kann
      const safeId = result.id._serialized.replace(/[^a-zA-Z0-9]/g, '_');
      const ext = docExtOf(origName, mime);
      const filePath = path.resolve(MEDIA_DIR, `${safeId}.${ext}`);
      if (filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) {
        try { fs.writeFileSync(filePath, req.file.buffer); mediaFile = `${safeId}.${ext}`; enforceMediaLimitThrottled(); }
        catch (e) { _logSilent('WARN', `send-media: Dokument nicht gespeichert — ${e.message}`); }
      }
    }
    if (!chatMap.has(jid)) {
      upsertChat(jid, { name: to.replace(/@[cg]\.us$/, ''), phone: to.replace(/@[cg]\.us$/, '') });
    }
    addMsg(jid, {
      id: result.id._serialized,
      body: caption || '',
      type: isImg ? 'photo' : 'document',
      mediaFile,
      filename: isImg ? null : origName,
      timestamp: Date.now(),
      fromMe: true,
      contact: 'Ich',
      ack: 1,
    });
    res.json({ success: true, id: result.id._serialized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

let _reconnecting = false;
let _intentionalDisconnect = false;
let _reconnectStartedAt = 0;

async function doReconnect(reason) {
  if (_reconnecting || _intentionalDisconnect) return;
  _reconnecting = true;
  _reconnectStartedAt = Date.now();
  status = 'initializing';
  connectedPhone = null;
  console.warn('[WARN] Auto-reconnect: %s', reason);
  try { await client.destroy(); } catch (e) {}
  ['SingletonLock', 'SingletonCookie', 'SingletonSocket'].forEach(f => {
    try { rmSync(path.join(SESSION_CHROMIUM_DIR, f), { force: true }); } catch(e) {}
  });
  client.initialize().catch(err => {
    lastError = String(err?.message || err);
    status = 'error';
    _reconnecting = false;
    console.error('[ERROR] Auto-reconnect failed:', lastError);
  });
}

// Keep-alive: erkennt hängende Puppeteer-Instanzen und stille Socket-Drops.
// getState() braucht einen eigenen Timeout — bei eingefrorenem Puppeteer kehrt
// der Aufruf sonst nie zurück und der Ausfall bliebe unbemerkt.
setInterval(async () => {
  if (status !== 'connected' || _reconnecting) return;
  try {
    const state = await Promise.race([
      client.getState(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('getState timeout after 30s')), 30000)),
    ]);
    if (state !== 'CONNECTED') {
      console.warn('[WARN] State check: state=%s — reconnecting…', state);
      doReconnect('state check: ' + state);
    } else {
      _logSilent('INFO', `Keep-alive OK — state=${state} chats=${chatMap.size} msgs=${[...messagesByChatId.values()].reduce((s,a)=>s+a.length,0)}`);
    }
  } catch (e) {
    console.warn('[WARN] State check failed (%s) — reconnecting…', e.message);
    doReconnect('state check error: ' + e.message);
  }
}, 60000);

// ── Auto-Retry: nicht dauerhaft auf 'error' stehen bleiben ───────────────────
// Schlägt client.initialize() im Reconnect fehl, bleibt der Status sonst für
// immer 'error' und nur ein Add-on-Neustart hilft.
const WA_RETRY_BASE_MS      = 15000;
const WA_RETRY_MAX_MS       = 300000;
const WA_RECONNECT_STUCK_MS = 180000;
let _waRetryDelay  = WA_RETRY_BASE_MS;
let _waNextRetryAt = 0;

setInterval(() => {
  if (status === 'connected') { _waRetryDelay = WA_RETRY_BASE_MS; _waNextRetryAt = 0; return; }

  // Hängender Reconnect (initialize() kehrt nie zurück) nach 3 Minuten freigeben
  if (_reconnecting && _reconnectStartedAt && Date.now() - _reconnectStartedAt > WA_RECONNECT_STUCK_MS) {
    console.warn('[WARN] Reconnect hängt seit %ss — Sperre aufgehoben',
                 Math.round((Date.now() - _reconnectStartedAt) / 1000));
    _reconnecting = false;
    _reconnectStartedAt = 0;
  }
  if (_reconnecting || _intentionalDisconnect) return;
  // Zustände, die auf den Nutzer warten, nicht automatisch wiederholen
  if (status !== 'error' && status !== 'disconnected') return;
  if (Date.now() < _waNextRetryAt) return;

  _waNextRetryAt = Date.now() + _waRetryDelay;
  console.warn('[WARN] Auto-Retry (status=%s, letzter Fehler: %s) — nächster Versuch in %ss',
               status, lastError || '—', Math.round(_waRetryDelay / 1000));
  _waRetryDelay = Math.min(_waRetryDelay * 2, WA_RETRY_MAX_MS);
  doReconnect('auto retry after status=' + status);
}, 10000);

// Sammelt aktuell laufende Statusmeldungen aller Kontakte dauerhaft ein, solange
// KEEP_DELETED aktiv ist — WhatsApp löscht Status nach 24h, unsere Kopie bleibt.
async function captureStatuses() {
  if (status !== 'connected' || !KEEP_DELETED) return;
  dbg('captureStatuses: run start');
  try {
    const broadcasts = await client.getBroadcasts();
    let dirty = false, newCount = 0;
    const chatsHit = new Set();
    for (const b of broadcasts) {
      const chatId = b.id?._serialized;
      if (!chatId || !b.msgs?.length) continue;
      for (const m of b.msgs) {
        const msgId = m.id._serialized || m.id.id;
        if (archiveSeenIds.has(msgId)) continue;
        const isImage = m.type === 'image';
        const isVideo = m.type === 'video';
        let mediaFile = null;
        if (DOWNLOAD_MEDIA && (isImage || isVideo)) {
          if (m.hasMedia) {
            mediaFile = await downloadWAMedia(m, msgId).catch(() => null);
            if (!mediaFile) dbg(`captureStatuses: Download fehlgeschlagen für ${msgId} (${m.type})`);
          } else {
            dbg(`captureStatuses: ${msgId} (${m.type}) ohne hasMedia — nicht ladbar`);
          }
        }
        if (!statusArchiveByChatId.has(chatId)) statusArchiveByChatId.set(chatId, []);
        statusArchiveByChatId.get(chatId).push({
          id: msgId,
          type: isImage ? 'photo' : isVideo ? 'video' : 'text',
          body: m.body || '',
          timestamp: m.timestamp * 1000,
          mediaFile,
        });
        archiveSeenIds.add(msgId);
        dirty = true;
        newCount++;
        chatsHit.add(chatId);
      }
    }
    if (dirty) {
      saveStatusArchive();
      _archiveOverviewCache = null;
      console.log(`[INFO] captureStatuses: ${newCount} neue Statusmeldung(en) von ${chatsHit.size} Kontakt(en) archiviert`);
    } else {
      dbg(`captureStatuses: nichts Neues (${broadcasts.length} live Broadcast(s) geprüft)`);
    }
  } catch (e) { console.warn('[WARN] captureStatuses:', e.message); }
}
setInterval(captureStatuses, 900000);

async function reinitClient() {
  _intentionalDisconnect = true;
  status = 'initializing';
  qrCodeDataUrl = null;
  connectedPhone = null;
  try { await client.destroy(); } catch(e) {}
  // Remove Chromium lock files before reinit
  ['SingletonLock', 'SingletonCookie', 'SingletonSocket'].forEach(f => {
    try { rmSync(path.join(SESSION_CHROMIUM_DIR, f), { force: true }); } catch(e) {}
  });
  setTimeout(() => {
    client.initialize().catch(err => {
      lastError = String(err?.message || err);
      status = 'error';
      console.error('[ERROR] Reinit failed:', lastError);
    });
  }, 1500);
}

app.post('/api/logout', async (req, res) => {
  res.json({ success: true });
  _intentionalDisconnect = true;
  try { await client.logout(); } catch(e) {}
  // Clear session so QR is shown on next init (not auto-reconnect)
  try { rmSync(SESSION_CHROMIUM_DIR, { recursive: true, force: true }); } catch(e) {}
  console.log('[INFO] Logged out — reinitializing…');
  await reinitClient();
});

app.get('/api/media/:filename', (req, res) => {
  const { filename } = req.params;
  if (!/^[\w.-]+$/.test(filename)) return res.status(400).end();
  const filePath = path.resolve(MEDIA_DIR, filename);
  if (!filePath.startsWith(path.resolve(MEDIA_DIR) + path.sep)) return res.status(400).end();
  if (!existsSync(filePath)) return res.status(404).end();
  const ext = filename.split('.').pop().toLowerCase();
  const dt = DOC_TYPES[ext];
  const mime = dt ? dt[0] : 'application/octet-stream';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!dt || !dt[1]) res.setHeader('Content-Disposition', 'attachment');
  // Dateiname leitet sich aus der stabilen Message-ID ab → Inhalt ändert sich nie
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.sendFile(filePath);
});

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

// Gedrosselt: höchstens alle 30 s das ganze Media-Verzeichnis scannen, damit
// häufige Downloads den Event-Loop nicht belasten.
let _lastMediaEnforce = 0;
function enforceMediaLimitThrottled() {
  const now = Date.now();
  if (now - _lastMediaEnforce < 30000) return;
  _lastMediaEnforce = now;
  try { enforceMediaLimit(); } catch (e) { console.error('[ERROR] enforceMediaLimit:', e.message); }
}

function enforceMediaLimit() {
  const limitBytes = MEDIA_MAX_MB * 1024 * 1024;
  const targetBytes = limitBytes * 0.8;
  let current = 0, files = [];
  try {
    for (const f of fs.readdirSync(MEDIA_DIR)) {
      const fp = `${MEDIA_DIR}/${f}`;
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
}

// Speicher-Scan ist ein rekursiver Sync-Walk über /config — kurz cachen, damit
// häufige Aufrufe den Event-Loop nicht blockieren.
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

app.get('/api/logs', (req, res) => {
  const since = parseInt(req.query.since || '0', 10);
  res.json(since ? _logBuffer.filter(e => e.ts > since) : _logBuffer);
});

app.post('/api/cleanup-media', (req, res) => {
  try {
    const referenced = new Set();
    for (const msgs of messagesByChatId.values())
      for (const m of msgs)
        if (m.mediaFile) referenced.add(m.mediaFile);
    for (const entries of statusArchiveByChatId.values())
      for (const e of entries)
        if (e.mediaFile) referenced.add(e.mediaFile);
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

app.post('/api/reset', async (req, res) => {
  res.json({ success: true });
  try { rmSync(SESSION_CHROMIUM_DIR, { recursive: true, force: true }); } catch(e) {}
  console.log('[INFO] Session reset — reinitializing…');
  await reinitClient();
});

app.post('/api/react', async (req, res) => {
  const { msgId, reaction } = req.body;
  if (!msgId) return res.status(400).json({ error: 'msgId required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const msg = await client.getMessageById(msgId);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    await msg.react(reaction || '');
    dbg(`/api/react: sent reaction="${reaction||''}" for msgId=${msgId}`);
    // Eigene Reaktion explizit tracken — kein JID-Vergleich nötig
    if (reaction) { myReactions.set(msgId, reaction); } else { myReactions.delete(msgId); }
    // Lokal sofort anwenden statt aufs message_reaction-Echo zu warten
    // (manche whatsapp-web.js-Versionen emittieren das Event nicht fuer eigene Reaktionen)
    const myJid = connectedPhone ? normalizeJid(connectedPhone + '@c.us') : null;
    if (myJid) recordReaction(msgId, myJid, reaction || '');
    saveReactions();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/reactions/:chatId', (req, res) => {
  const msgs = getChatMsgs(req.params.chatId);
  const result = {};
  for (const m of msgs) {
    if (!m.reactions || !Object.keys(m.reactions).length) continue;
    const ownEmoji = myReactions.get(m.id) || null;
    const entry = {};
    for (const [emoji, senders] of Object.entries(m.reactions)) {
      if (!senders.length) continue;
      entry[emoji] = { count: senders.length, own: emoji === ownEmoji };
    }
    if (Object.keys(entry).length) result[m.id] = entry;
  }
  res.json(result);
});


// Summe der Ungelesen-Zaehler fuers Messenger Portal; Gruppen zaehlen nicht mit,
// wenn sie auch keine Benachrichtigung ausloesen
function totalUnread() {
  let n = 0;
  for (const c of chatMap.values()) {
    const isGroup = c.isGroup ?? String(c.id).endsWith('@g.us');
    if (c.unread > 0 && !(HA_NOTIFY_SKIP_GROUPS && isGroup) && !mutedChats.has(c.id)) n += c.unread;
  }
  return n;
}

app.get('/api/last-received', (req, res) => {
  const { chat: chatId } = req.query;
  if (chatId) {
    const msgs = getChatMsgs(chatId);
    const received = msgs.filter(m => !m.fromMe && !m.deleted);
    if (!received.length) return res.json(null);
    const last = received[received.length - 1];
    const chat = chatMap.get(chatId);
    return res.json({
      timestamp: last.timestamp,
      iso: new Date(last.timestamp).toISOString(),
      chatId,
      chatName: chat?.name || chatId,
      contact: last.contact || '',
      type: last.type || 'text',
      preview: last.body || (last.type === 'photo' ? '📷 Foto' : last.type === 'document' ? `📄 ${last.filename || 'Dokument'}` : last.type === 'voice' ? '🎵 Sprachnachricht' : '[Medien]'),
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
    const tsMs = Number(m.timestamp) > 1e12 ? Number(m.timestamp) : Number(m.timestamp) * 1000;
    const d = new Date(tsMs);
    const dateStr = d.toLocaleDateString(loc, { weekday:'long', day:'2-digit', month:'long', year:'numeric' });
    const time = d.toLocaleTimeString(loc, { hour:'2-digit', minute:'2-digit' });
    let sep = '';
    if (dateStr !== lastDate) { sep = `<div class="day-sep">${escH(dateStr)}</div>`; lastDate = dateStr; }
    let content = '';
    if (m.type === 'video') {
      content = `<span style="opacity:0.6">📹 ${isEs ? 'Vídeo' : 'Video'}</span>`;
      if (m.body) content += `<div style="margin-top:4px">${escH(m.body)}</div>`;
    } else if (m.type === 'location' && m.locLat != null) {
      const mapsUrl = `https://maps.google.com/?q=${m.locLat},${m.locLng}`;
      const label = m.locName || `${parseFloat(m.locLat).toFixed(4)}, ${parseFloat(m.locLng).toFixed(4)}`;
      content = `<a href="${mapsUrl}" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:6px;text-decoration:none;color:inherit"><span>📍</span><span style="text-decoration:underline">${escH(label)}</span></a>`;
    } else if (m.type === 'voice') {
      content = `<span style="opacity:0.6">🎵 ${isEs ? 'Mensaje de voz' : isEn ? 'Voice message' : 'Sprachnachricht'}</span>`;
    } else if (m.mediaFile && m.type === 'photo') {
      const fp = `${MEDIA_DIR}/${m.mediaFile}`;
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
  const html = `<!DOCTYPE html><html lang="${xl}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat: ${escH(chatName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#e5ddd5;min-height:100vh;padding:16px}h1{text-align:center;font-size:18px;color:#333;padding:12px 0 4px}.export-info{text-align:center;font-size:12px;color:#888;margin-bottom:16px}.day-sep{text-align:center;margin:12px 0;font-size:12px;color:#666;background:rgba(255,255,255,.6);border-radius:8px;display:inline-block;padding:2px 10px;width:100%}.msg{display:flex;margin:3px 0}.msg.in{justify-content:flex-start}.msg.out{justify-content:flex-end}.bubble{max-width:70%;padding:7px 10px;border-radius:8px;font-size:14px;line-height:1.45;word-break:break-word}.msg.in .bubble{background:#fff;border-bottom-left-radius:2px}.msg.out .bubble{background:#d9fdd3;border-bottom-right-radius:2px}.meta{display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:12px}.sender{font-weight:600;color:#25D366}.msg.out .sender{color:#128c7e}.time{color:#999;flex-shrink:0}@media print{body{background:#fff}.msg.out .bubble{background:#e8f5e9}}</style></head><body><h1>${escH(chatName)}</h1><p class="export-info">${exportedLabel} ${exportDate} &bull; ${msgs.length} ${messagesLabel}</p>${msgsHtml}</body></html>`;
  const fname = `whatsapp_${chatName.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)}_${new Date().toISOString().slice(0,10)}.html`;
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Disposition',`attachment; filename="${fname}"`);
  res.send(html);
});

app.post('/api/messages/delete-batch', async (req, res) => {
  const { chatId, msgIds } = req.body;
  if (!chatId || !Array.isArray(msgIds) || !msgIds.length) return res.status(400).json({ error: 'chatId and msgIds required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  let deleted = 0;
  for (const msgId of msgIds) {
    try {
      const msg = await client.getMessageById(msgId).catch(() => null);
      if (msg) { await msg.delete(true).catch(e => console.log(`[WARN] delete-batch: ${e.message}`)); deleted++; }
      const msgs = messagesByChatId.get(chatId);
      if (msgs) { const s = msgs.find(m => m.id === msgId); if (s) { s.deleted = true; s.body = ''; } }
      await new Promise(r => setTimeout(r, 400));
    } catch(e) { console.log(`[WARN] delete-batch error for ${msgId}: ${e.message}`); }
  }
  saveMsgs();
  res.json({ success: true, deleted });
});

app.delete('/api/messages/:chatId/:msgId', async (req, res) => {
  const { chatId, msgId } = req.params;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    dbg(`Deleting message ${msgId} in chat ${chatId}`);
    const msg = await client.getMessageById(msgId).catch(() => null);
    if (msg) await msg.delete(true).catch(e => console.log(`[WARN] delete(true) failed: ${e.message}`));
    const msgs = messagesByChatId.get(chatId);
    if (msgs) {
      const stored = msgs.find(m => m.id === msgId);
      if (stored) { stored.deleted = true; stored.body = ''; saveMsgs(); }
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Medien pro Chat: Stand abfragen und umschalten ────────────────────────────
app.get('/api/chat-media', (req, res) => {
  res.json({ global: DOWNLOAD_MEDIA, off: [...mediaOffChats] });
});

// Laeuft nach dem Wiedereinschalten im Hintergrund: holt nach, was waehrend der
// abgeschalteten Zeit liegengeblieben ist.
const _backfillRunning = new Set();
async function backfillChatMedia(chatId) {
  if (_backfillRunning.has(chatId)) return;
  _backfillRunning.add(chatId);
  try {
    const msgs = messagesByChatId.get(chatId) || [];
    const pending = msgs.filter(m => (m.type === 'photo' || m.type === 'voice') && !m.mediaFile && !m.deleted);
    if (!pending.length) return;
    console.log(`[INFO] chat-media: Lade ${pending.length} Medium/Medien in ${chatId} nach`);
    let count = 0;
    for (const m of pending) {
      if (mediaOffChats.has(chatId)) break; // zwischenzeitlich wieder abgeschaltet
      try {
        const fullMsg = await client.getMessageById(m.id).catch(() => null);
        if (!fullMsg || !fullMsg.hasMedia) { m.mediaTries = MEDIA_MAX_TRIES; continue; }
        const file = await downloadWAMedia(fullMsg, m.id);
        if (file) { m.mediaFile = file; m.mediaTries = 0; count++; }
        else m.mediaTries = (m.mediaTries || 0) + 1;
      } catch (e) {
        m.mediaTries = (m.mediaTries || 0) + 1;
        dbg(`backfillChatMedia: ${m.id}: ${e.message}`);
      }
      await new Promise(r => setTimeout(r, 600));
    }
    saveMsgs();
    console.log(`[INFO] chat-media: ${count}/${pending.length} Medium/Medien in ${chatId} nachgeladen`);
  } finally {
    _backfillRunning.delete(chatId);
  }
}

app.post('/api/chat-media', (req, res) => {
  const chatId = String(req.body?.chatId || '');
  if (!chatId) return res.status(400).json({ error: 'chatId required' });
  const enabled = req.body?.enabled !== false;
  if (enabled) {
    const wasOff = mediaOffChats.delete(chatId);
    saveChatMedia();
    // Nur nachladen, wenn der Chat wirklich ausgenommen war — sonst laeuft der
    // Nachlauf bei jedem Klick los
    if (wasOff && DOWNLOAD_MEDIA && status === 'connected') {
      backfillChatMedia(chatId).catch(e => dbg('backfillChatMedia:', e.message));
    }
  } else {
    mediaOffChats.add(chatId);
    saveChatMedia();
  }
  _logSilent('INFO', `chat-media: ${chatId} → ${enabled ? 'an' : 'aus'}`);
  res.json({ success: true, chatId, enabled, global: DOWNLOAD_MEDIA });
});

app.post('/api/fetch-video', async (req, res) => {
  const { msgId, chatId } = req.body;
  if (!msgId || !chatId) return res.status(400).json({ error: 'msgId and chatId required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  const stored = getChatMsgs(chatId).find(m => m.id === msgId);
  if (!stored) return res.status(404).json({ error: 'Message not found' });
  if (stored.mediaFile) return res.json({ success: true, mediaFile: stored.mediaFile });
  try {
    const waMsg = await client.getMessageById(msgId).catch(() => null);
    if (!waMsg) return res.status(404).json({ error: 'WA message not found' });
    const videoBytes = waMsg._data?.size || 0;
    if (videoBytes > VIDEO_MAX_MB * 1024 * 1024) return res.status(413).json({ error: `too_large`, maxMb: VIDEO_MAX_MB });
    enforceMediaLimit();
    const mediaFile = await downloadWAMedia(waMsg, msgId);
    if (!mediaFile) return res.status(500).json({ error: 'Download failed' });
    stored.mediaFile = mediaFile;
    saveMsgs();
    res.json({ success: true, mediaFile });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/delete-video', deleteRateLimit, async (req, res) => {
  const { msgId, chatId } = req.body;
  if (!msgId || !chatId) return res.status(400).json({ error: 'msgId and chatId required' });
  const stored = getChatMsgs(chatId).find(m => m.id === msgId);
  if (stored?.mediaFile) {
    try { fs.unlinkSync(`${MEDIA_DIR}/${stored.mediaFile}`); } catch(e) {}
    stored.mediaFile = null;
    saveMsgs();
  }
  res.json({ success: true });
});

app.post('/api/send-location', async (req, res) => {
  const { to, lat, lng, locName } = req.body;
  if (!to || lat == null || lng == null) return res.status(400).json({ error: 'to, lat, lng required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const loc = new Location(parseFloat(lat), parseFloat(lng), locName || '');
    const result = await client.sendMessage(to, loc);
    if (!result) throw new Error('sendMessage returned no result');
    result.__logged = true;
    const ts = Date.now();
    addMsg(to, { id: result.id._serialized, body: '', type: 'location', locLat: parseFloat(lat), locLng: parseFloat(lng), locName: locName || '', timestamp: ts, fromMe: true });
    saveMsgs();
    res.json({ success: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/reply', async (req, res) => {
  const { quotedMsgId, chatId, message, mentions, displayBody } = req.body;
  if (!quotedMsgId || !chatId || !message) return res.status(400).json({ error: 'quotedMsgId, chatId and message required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const qMsg = await client.getMessageById(quotedMsgId);
    if (!qMsg) throw new Error('Quoted message not found');
    const opts = {};
    if (Array.isArray(mentions) && mentions.length) {
      opts.mentions = mentions.filter(m => typeof m === 'string' && m.endsWith('@c.us')).slice(0, 100);
    }
    const result = await qMsg.reply(message, undefined, opts);
    if (!result) throw new Error('reply returned no result');
    result.__logged = true;
    addMsg(chatId, {
      id: result.id._serialized,
      body: message, // @<nummer>; Frontend löst zu @Name auf
      timestamp: Date.now(),
      fromMe: true,
      contact: 'Ich',
      ack: 1,
    });
    res.json({ success: true, id: result.id._serialized });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/forward', async (req, res) => {
  const { msgId, to } = req.body;
  if (!msgId || !to) return res.status(400).json({ error: 'msgId and to required' });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const msg = await client.getMessageById(msgId);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    const chat = await client.getChatById(to);
    await msg.forward(chat);
    res.json({ success: true });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/delete-batch/:chatId', async (req, res) => {
  const { chatId } = req.params;
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.length) return res.json({ deleted: 0, failed: 0 });
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  let deleted = 0, failed = 0;
  for (const msgId of ids) {
    try {
      const msg = await client.getMessageById(msgId);
      if (msg) await msg.delete(true);
      const list = messagesByChatId.get(chatId);
      if (list) {
        const idx = list.findIndex(m => m.id === msgId);
        if (idx !== -1) { list.splice(idx, 1); seenIds.delete(msgId); }
      }
      deleted++;
    } catch(e) {
      dbg(`delete-batch: failed for ${msgId}: ${e.message}`);
      failed++;
    }
  }
  // Vorschautext in der Chat-Liste aktualisieren
  const remaining = messagesByChatId.get(chatId) || [];
  const chat = chatMap.get(chatId);
  if (chat) {
    if (remaining.length) {
      const last = remaining[remaining.length - 1];
      const preview = last.body || (last.type === 'photo' ? '📷 Foto' : '[Medien]');
      chat.lastMsg = preview.length > 60 ? preview.slice(0, 60) + '…' : preview;
      chat.lastTime = last.timestamp;
    } else {
      chat.lastMsg = '';
    }
  }
  saveMsgs();
  console.log(`[INFO] Spam-Löschung: ${deleted}/${ids.length} gelöscht in Chat ${chatId}`);
  res.json({ deleted, failed });
});

// ── Avatar + Kontaktinfo ──────────────────────────────────────────────────────

const avatarCache = new Map();    // chatId → { buf: Buffer, ts: number }
const avatarPending = new Map();  // chatId → Promise (dedup parallel requests)

app.get('/api/avatar/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  const cached = avatarCache.get(chatId);
  if (cached !== undefined && Date.now() - cached.ts < 3600000) {
    if (!cached.buf) return res.status(404).end(); // cached "no pic"
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(cached.buf);
  }
  if (status !== 'connected') return res.status(503).end();

  // Dedup: if another request for this chatId is already in-flight, wait for it
  if (avatarPending.has(chatId)) {
    try {
      const buf = await avatarPending.get(chatId);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(buf);
    } catch { return res.status(404).end(); }
  }

  const promise = (async () => {
    const contact = await client.getContactById(chatId);
    const picUrl = await contact.getProfilePicUrl();
    if (!picUrl) throw new Error('no pic');
    const r = await fetch(picUrl);
    if (!r.ok) throw new Error('fetch failed');
    const buf = Buffer.from(await r.arrayBuffer());
    avatarCache.set(chatId, { buf, ts: Date.now() });
    return buf;
  })();

  avatarPending.set(chatId, promise);
  promise.then(() => avatarPending.delete(chatId), () => avatarPending.delete(chatId));

  try {
    const buf = await promise;
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch(e) {
    avatarCache.set(chatId, { buf: null, ts: Date.now() }); // Mark as no-pic so we don't retry immediately
    res.status(404).end();
  }
});

// Adressbuch von WhatsApp Web — auch Kontakte ohne (mehr) Chatverlauf, damit man
// sie im Web-UI findet und anschreiben kann. getContacts() ist teuer, daher Cache;
// ?refresh=1 erzwingt einen Neuaufbau.
let _contactsCache = null;
const CONTACTS_CACHE_MS = 300000;

// WhatsApp fuehrt Chats inzwischen unter @lid-IDs, das Adressbuch aber unter
// @c.us — die Zahl vor dem @ ist bei @lid eine interne LID, nicht die Rufnummer.
// getContactById(<lid>) loest sie auf; Ergebnis dauerhaft merken (aendert sich nicht).
let _resolvingChatNumbers = false;
async function resolveChatNumbers() {
  if (_resolvingChatNumbers) return;
  const open = [...chatMap.keys()].filter(id => id.endsWith('@lid') && !lidNumberCache.has(id));
  if (!open.length) return;
  _resolvingChatNumbers = true;
  let dirty = false;
  try {
    await Promise.all(open.map(async id => {
      try {
        const c = await client.getContactById(id);
        const num = contactNumber(c, id);
        if (num) {
          lidNumberCache.set(id, num);
          const chat = chatMap.get(id);
          if (chat && chat.phone !== num) { chat.phone = num; dirty = true; }
        }
      } catch(e) { dbg(`resolveChatNumbers(${id}): ${e.message}`); }
    }));
  } finally {
    _resolvingChatNumbers = false;
  }
  if (dirty) saveMsgs(); // chats.json enthaelt die korrigierten Nummern
  dbg(`resolveChatNumbers: ${lidNumberCache.size} LID(s) aufgeloest`);
}

// Index ueber alle Einzelchats: Chat-ID und Rufnummer zeigen auf die Chat-ID,
// damit ein Adressbuch-Kontakt seinen Chat unabhaengig vom ID-Format findet.
function buildChatIndex() {
  const index = new Map();
  for (const [id, chat] of chatMap.entries()) {
    if (!id || isFilteredChat(id) || id.endsWith('@g.us') || (chat && chat.isGroup)) continue;
    index.set(id, id);
    const user = id.split('@')[0];
    if (/^\d{5,}$/.test(user) && !id.endsWith('@lid')) index.set(user, id);
    const lidNum = lidNumberCache.get(id);
    if (lidNum) index.set(lidNum, id);
    const phone = chat && chat.phone ? String(chat.phone).replace(/\D/g, '') : '';
    if (phone.length >= 5 && !id.endsWith('@lid')) index.set(phone, id);
  }
  return index;
}

app.get('/api/contacts', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  const fresh = !req.query.refresh && _contactsCache && Date.now() - _contactsCache.ts < CONTACTS_CACHE_MS;
  try {
    if (!fresh) {
      const all = await client.getContacts();
      const byId = new Map(); // Chat-ID -> Eintrag
      let cus = 0, lid = 0, other = 0, raw = 0;
      for (const c of all) {
        const id = c.id?._serialized;
        if (!id || c.isMe || c.isGroup || isFilteredChat(id) || id.endsWith('@g.us')) continue;
        if (!c.isMyContact) continue; // nur echtes Adressbuch, keine fremden Absender
        raw++;
        const number = contactNumber(c, id);
        const name = c.name || c.shortName || c.pushname || number || id.split('@')[0];
        const entry = { id, name, number, isGroup: false };
        const prev = byId.get(id);
        // Pro Person liefert WhatsApp mehrere Objekte mit derselben ID — den mit
        // brauchbarer Rufnummer behalten, sonst den ersten
        if (!prev) { byId.set(id, entry); if (id.endsWith('@c.us')) cus++; else if (id.endsWith('@lid')) lid++; else other++; }
        else if (!prev.number && number) byId.set(id, entry);
      }
      const contacts = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
      _contactsCache = { ts: Date.now(), contacts, kinds: { cus, lid, other, raw } };
    }
    // hasChat NICHT mitcachen: chatMap kann sich jederzeit aendern (und war beim
    // ersten Aufruf kurz nach dem Start womoeglich noch leer)
    await resolveChatNumbers();
    const index = buildChatIndex();
    const contacts = _contactsCache.contacts.map(c => {
      const chatId = index.get(c.id) || (c.number ? index.get(c.number) : null) || null;
      return { ...c, chatId, hasChat: !!chatId };
    });
    const data = {
      contacts,
      total: contacts.length,
      withoutChat: contacts.filter(c => !c.hasChat).length,
    };
    if (!fresh) {
      const k = _contactsCache.kinds;
      console.log(`[INFO] Adressbuch geladen: ${data.total} Kontakt(e) aus ${k.raw} Rohobjekten (${k.cus} @c.us, ${k.lid} @lid, ${k.other} sonstige), `
        + `${data.total - data.withoutChat} mit Chat; Chat-Index: ${index.size} Schluessel, ${lidNumberCache.size} LID(s) aufgeloest`);
    }
    res.json(data);
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/contact/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const contact = await client.getContactById(chatId);
    const picUrl = await contact.getProfilePicUrl().catch(() => null);
    const about = await contact.getAbout().catch(() => null);
    const rawId = contact.id?.user || chatId.split('@')[0];
    const number = /^\d{6,15}$/.test(rawId) ? rawId : '';
    const savedName = contact.name || contact.shortName || '';
    const waName = contact.pushname || '';
    res.json({
      id: chatId,
      name: savedName || waName || rawId,
      savedName,
      waName,
      number,
      about: about || '',
      isMyContact: contact.isMyContact || false,
      isBlocked: contact.isBlocked === true,
      hasProfilePic: !!picUrl,
    });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// Zusatzangaben zu einem Kontakt, die WhatsApp Web kennt, die App aber nicht
// (Geraetezahl) oder die eigene Aufrufe kosten (gemeinsame Gruppen). Bewusst ein
// eigener Endpunkt, damit das Kontaktfenster nicht langsamer aufgeht.
app.get('/api/contact/:chatId/extra', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (chatId.endsWith('@g.us')) return res.json({ commonGroups: [], deviceCount: null });
  const out = { commonGroups: [], deviceCount: null };
  try {
    const groups = await client.getCommonGroups(chatId).catch(() => []);
    for (const g of groups || []) {
      const id = g?._serialized || g?.id?._serialized || (typeof g === 'string' ? g : '');
      if (!id) continue;
      let name = chatMap.get(id)?.name || '';
      if (!name) {
        const chat = await client.getChatById(id).catch(() => null);
        name = chat?.name || id.split('@')[0];
      }
      out.commonGroups.push({ id, name });
    }
    out.commonGroups.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  } catch (e) { dbg(`commonGroups(${chatId}): ${e.message}`); }
  try {
    // Ein normales Konto mit einer Web-Sitzung meldet 2 (Telefon + Web)
    const n = await client.getContactDeviceCount(chatId);
    if (typeof n === 'number' && n > 0) out.deviceCount = n;
  } catch (e) { dbg(`deviceCount(${chatId}): ${e.message}`); }
  res.json(out);
});

// ── Blockieren ────────────────────────────────────────────────────────────────
// contact.block()/unblock() sind in der Bibliothek vorhanden und regeln die
// LID-Umrechnung selbst. Gruppen lassen sich nicht blockieren.

let _blockedCache = null;
const BLOCKED_CACHE_MS = 60000;

app.get('/api/blocked', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  // getBlockedContacts() holt pro Eintrag ein Kontaktobjekt aus der Seite — fuer
  // eine Anzeige, die staendig gebraucht wird, kurz zwischenspeichern
  if (!req.query.refresh && _blockedCache && Date.now() - _blockedCache.ts < BLOCKED_CACHE_MS) {
    return res.json({ contacts: _blockedCache.contacts, cached: true });
  }
  try {
    const list = await client.getBlockedContacts();
    const payload = {
      contacts: list.map(c => ({
        id: c.id?._serialized || '',
        name: c.name || c.pushname || c.shortName || c.id?.user || '',
        number: contactNumber(c, c.id?._serialized || ''),
      })).filter(c => c.id),
    };
    _blockedCache = { ts: Date.now(), contacts: payload.contacts };
    res.json(payload);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/contact/:chatId/block', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  if (chatId.endsWith('@g.us')) return res.status(400).json({ error: 'Gruppen lassen sich nicht blockieren' });
  try {
    const contact = await client.getContactById(chatId);
    if (!contact) throw new Error('Kontakt nicht gefunden');
    await contact.block();
    _blockedCache = null;
    console.log(`[INFO] Kontakt blockiert: ${chatId}`);
    res.json({ success: true, isBlocked: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/contact/:chatId/unblock', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  if (chatId.endsWith('@g.us')) return res.status(400).json({ error: 'Gruppen lassen sich nicht blockieren' });
  try {
    const contact = await client.getContactById(chatId);
    if (!contact) throw new Error('Kontakt nicht gefunden');
    await contact.unblock();
    _blockedCache = null;
    console.log(`[INFO] Blockierung aufgehoben: ${chatId}`);
    res.json({ success: true, isBlocked: false });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Zuletzt online ────────────────────────────────────────────────────────────
// whatsapp-web.js kann nur die eigene Praesenz senden, fremde nicht lesen.
// WhatsApp Web selbst fuehrt sie in der PresenceCollection: das Modell hat
// subscribe(), isOnline und darunter chatstate mit type, t (Zeitpunkt) und deny
// (Sichtbarkeit vom Kontakt verboten). Ohne Abo kommen keine Daten, deshalb erst
// abonnieren, dann kurz auf die Antwort warten.
// Eigene Verfuegbarkeit im Seiten-Kontext setzen. WhatsApp liefert fremde
// Praesenz nur an Geraete, die sich selbst als verfuegbar melden — man wird
// dadurch aber fuer die Kontakte sichtbar online.
async function setOwnPresence(available) {
  if (!client.pupPage) return false;
  try {
    return await client.pupPage.evaluate((av) => {
      try {
        const b = window.require('WAWebContactPresenceBridge');
        if (av) b.setPresenceAvailable(); else b.setPresenceUnavailable();
        return true;
      } catch (e) { return false; }
    }, available);
  } catch (e) { return false; }
}

// Zaehler statt einfachem An/Aus: zwei gleichzeitige Abfragen sollen sich nicht
// gegenseitig abmelden, und nach der letzten wird mit kurzer Karenz abgemeldet,
// damit schnelles Durchklicken nicht dauernd an- und ausschaltet.
let _presenceHolds = 0;
let _presenceOffTimer = null;
const PRESENCE_OFF_DELAY_MS = 2000;

async function holdOwnPresence() {
  if (_presenceOffTimer) { clearTimeout(_presenceOffTimer); _presenceOffTimer = null; }
  _presenceHolds++;
  if (_presenceHolds === 1) {
    const ok = await setOwnPresence(true);
    dbg(`presence: als verfuegbar gemeldet (${ok ? 'ok' : 'fehlgeschlagen'})`);
  }
}

function releaseOwnPresence() {
  _presenceHolds = Math.max(0, _presenceHolds - 1);
  if (_presenceHolds > 0) return;
  if (_presenceOffTimer) clearTimeout(_presenceOffTimer);
  _presenceOffTimer = setTimeout(async () => {
    _presenceOffTimer = null;
    if (_presenceHolds > 0) return;
    const ok = await setOwnPresence(false);
    dbg(`presence: wieder abgemeldet (${ok ? 'ok' : 'fehlgeschlagen'})`);
  }, PRESENCE_OFF_DELAY_MS);
}

app.get('/api/presence/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  if (chatId.endsWith('@g.us')) return res.json({ supported: false });
  // Ohne eigene "verfuegbar"-Meldung schickt WhatsApp keine fremde Praesenz
  const mode = req.query.announce === '1' ? 'always'
             : req.query.announce === '0' ? 'off'
             : PRESENCE_MODE;
  const announce = mode !== 'off';
  const temporary = mode === 'temporary';
  if (announce) await holdOwnPresence();
  try {
    const p = await client.pupPage.evaluate(async (chatId, waitMs) => {
      const out = { supported: true, how: null, isOnline: null, hasData: null,
                    stale: null, isSubscribed: null, type: null, t: null, deny: null, error: null };
      const read = (model) => {
        const cs = model.chatstate || {};
        out.isOnline = !!model.isOnline;
        out.hasData = !!model.hasData;
        out.stale = !!model.stale;
        out.isSubscribed = !!model.isSubscribed;
        out.type = cs.type != null ? cs.type : null;
        out.t = cs.t != null ? cs.t : null;
        out.deny = cs.deny != null ? !!cs.deny : null;
      };
      const settled = (model) => {
        const cs = model.chatstate || {};
        return !!model.hasData || cs.t != null || cs.deny != null || cs.type === 'available';
      };
      const waitFor = async (model, ms) => {
        const deadline = Date.now() + ms;
        while (Date.now() < deadline) {
          if (settled(model)) return true;
          await new Promise(r => setTimeout(r, 200));
        }
        return settled(model);
      };
      try {
        const wid = window.require('WAWebWidFactory').createWid(chatId);
        const PC = window.require('WAWebPresenceCollection').PresenceCollection;
        let model = PC.get(wid);
        if (!model) { try { model = await PC.find(wid); } catch (e) {} }
        if (!model) { out.error = 'keine Praesenz zu dieser ID'; return out; }

        // Das echte Abo: model.subscribe() ist nur ein collection.find() und
        // sendet nichts. Der Auftrag dafuer ist sendUserPresenceSubscription.
        try {
          await window.require('WAWebSendPresenceSubscriptionJob').sendUserPresenceSubscription(wid);
          out.how = 'sendUserPresenceSubscription';
        } catch (e) {
          out.error = 'subscription: ' + String((e && e.message) || e);
          try {
            if (typeof model.subscribe === 'function') { await model.subscribe(); out.how = 'model.subscribe'; }
          } catch (e2) {}
        }

        await waitFor(model, waitMs);
        read(model);
      } catch (e) {
        out.error = String((e && e.message) || e);
      }
      return out;
    }, chatId, 6000);

    // chatstate.t kommt in Sekunden — auf Millisekunden bringen, aber nur wenn es
    // plausibel ist (sonst lieber nichts anzeigen als eine erfundene Zeit)
    let lastSeen = null;
    if (typeof p.t === 'number' && p.t > 1000000000 && p.t < 1e12) lastSeen = p.t * 1000;
    else if (typeof p.t === 'number' && p.t >= 1e12) lastSeen = p.t;

    dbg(`presence(${chatId}): ${JSON.stringify(p)}`);
    res.json({
      supported: true,
      online: p.type === 'available' || p.isOnline === true,
      lastSeen,
      denied: p.deny === true,
      // Kein Zeitpunkt und keine Verweigerung: WhatsApp hat schlicht nichts geliefert
      unknown: !p.deny && lastSeen === null && p.type !== 'available',
      mode,
      raw: DEBUG ? p : undefined,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  } finally {
    if (announce && temporary) releaseOwnPresence();
  }
});

// ── Zuletzt-online-Übersicht ──────────────────────────────────────────────────
// Ein Rundlauf abonniert die Praesenz aller bekannten Einzelkontakte, wartet
// einmal auf die asynchronen Antworten und liest dann alle Modelle aus. Das ist
// deutlich sparsamer als eine Abfrage pro Kontakt — kostet aber die eigene
// Verfuegbarkeitsmeldung fuer die Dauer des Rundlaufs.
const PRESENCE_FILE = '/config/presence.json';
const PRESENCE_MAX_CONTACTS = 300;
const presenceCache = new Map(); // chatId -> { online, lastSeen, denied, ts }

try {
  if (existsSync(PRESENCE_FILE)) {
    const data = JSON.parse(fs.readFileSync(PRESENCE_FILE, 'utf8'));
    for (const [id, e] of Object.entries(data)) presenceCache.set(id, e);
    console.log(`[INFO] Loaded last-seen data for ${presenceCache.size} contacts from disk`);
  }
} catch (e) { console.error('[ERROR] loadPresence:', e.message); }

let presenceSaveTimer = null;
function savePresence() {
  if (presenceSaveTimer) clearTimeout(presenceSaveTimer);
  presenceSaveTimer = setTimeout(() => {
    try { fs.writeFileSync(PRESENCE_FILE, JSON.stringify(Object.fromEntries(presenceCache))); }
    catch (e) { console.error('[ERROR] savePresence:', e.message); }
  }, 3000);
}

// Alle Einzelkontakte, fuer die eine Praesenz sinnvoll ist: erst die mit Chat,
// danach das restliche Adressbuch, bis die Obergrenze erreicht ist.
function presenceCandidates() {
  const ids = [];
  const seen = new Set();
  const add = (id) => {
    if (!id || seen.has(id) || id.endsWith('@g.us') || isFilteredChat(id)) return;
    seen.add(id); ids.push(id);
  };
  for (const [id, chat] of chatMap.entries()) if (!chat?.isGroup) add(id);
  if (_contactsCache) for (const c of _contactsCache.contacts) add(c.chatId || c.id);
  return ids.slice(0, PRESENCE_MAX_CONTACTS);
}

let _presenceScanRunning = false;
let _presenceLastScan = 0;

async function scanPresence() {
  if (status !== 'connected' || !client.pupPage) return { scanned: 0, skipped: 'nicht verbunden' };
  if (_presenceScanRunning) return { scanned: 0, skipped: 'laeuft bereits' };
  const ids = presenceCandidates();
  if (!ids.length) return { scanned: 0, skipped: 'keine Kontakte' };

  _presenceScanRunning = true;
  const announce = PRESENCE_MODE !== 'off';
  if (announce) await holdOwnPresence();
  try {
    const t0 = Date.now();
    const raw = await client.pupPage.evaluate(async (ids, waitMs, chunk) => {
      const WF = window.require('WAWebWidFactory');
      const PC = window.require('WAWebPresenceCollection').PresenceCollection;
      const JOB = window.require('WAWebSendPresenceSubscriptionJob');
      const models = [];
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        try {
          const wid = WF.createWid(id);
          let m = PC.get(wid);
          if (!m) { try { m = await PC.find(wid); } catch (e) {} }
          if (!m) continue;
          models.push([id, m]);
          try { await JOB.sendUserPresenceSubscription(wid); } catch (e) {}
        } catch (e) {}
        // In Haeppchen, damit der Socket nicht in einem Rutsch geflutet wird
        if (chunk > 0 && (i + 1) % chunk === 0) await new Promise(r => setTimeout(r, 250));
      }
      // Einmal auf die asynchronen Antworten warten, dann alles auslesen
      await new Promise(r => setTimeout(r, waitMs));
      const out = {};
      for (const [id, m] of models) {
        const cs = m.chatstate || {};
        out[id] = {
          online: cs.type === 'available' || m.isOnline === true,
          t: cs.t != null ? cs.t : null,
          deny: cs.deny != null ? !!cs.deny : null,
          hasData: !!m.hasData,
        };
      }
      return out;
    }, ids, 9000, 25);

    let withData = 0;
    const now = Date.now();
    for (const [id, r] of Object.entries(raw || {})) {
      let lastSeen = null;
      if (typeof r.t === 'number' && r.t > 1000000000 && r.t < 1e12) lastSeen = r.t * 1000;
      else if (typeof r.t === 'number' && r.t >= 1e12) lastSeen = r.t;
      // Nichts erhalten? Alten Wert behalten statt ihn mit Leere zu ueberschreiben
      const prev = presenceCache.get(id);
      if (!r.hasData && lastSeen === null && r.deny === null && !r.online) {
        if (prev) presenceCache.set(id, { ...prev, checkedAt: now });
        continue;
      }
      withData++;
      presenceCache.set(id, {
        online: !!r.online,
        lastSeen: lastSeen !== null ? lastSeen : (prev ? prev.lastSeen : null),
        denied: r.deny === true,
        ts: now,
        checkedAt: now,
      });
    }
    savePresence();
    _presenceLastScan = now;
    console.log(`[INFO] Praesenz-Rundlauf: ${Object.keys(raw || {}).length} Kontakt(e) abgefragt, `
      + `${withData} mit Daten, ${Math.round((Date.now() - t0) / 1000)}s`);
    return { scanned: Object.keys(raw || {}).length, withData };
  } catch (e) {
    console.warn('[WARN] scanPresence:', e.message);
    return { scanned: 0, error: e.message };
  } finally {
    _presenceScanRunning = false;
    if (announce && PRESENCE_MODE === 'temporary') releaseOwnPresence();
  }
}

// ── Online-Glocke ─────────────────────────────────────────────────────────────
// Pro Kontakt im Chat-Kopf einschaltbar: geht der Kontakt online, gibt es eine
// HA-Benachrichtigung, ein HA-Ereignis (fuer Automationen, z. B. Push aufs Handy)
// und eine Browser-Meldung. WhatsApp schickt fremde Praesenz nur an Geraete, die
// selbst als verfuegbar gelten: solange eine Glocke an ist, erscheint man daher
// fuer die eigenen Kontakte online (ausser presence_mode = off, dann geht es nicht).
const PRESENCE_WATCH_FILE = '/config/presence_watch.json';
const PRESENCE_WATCH_MAX = 20;
const WATCH_POLL_MS = 15000;
const WATCH_RESUB_MS = 5 * 60 * 1000;
const presenceWatch = new Map(); // chatId -> { online: true|false|null, denied }
let presenceWatchEvents = [];    // { id, name, ts } — die letzten Online-Meldungen
try {
  if (existsSync(PRESENCE_WATCH_FILE)) {
    for (const id of JSON.parse(fs.readFileSync(PRESENCE_WATCH_FILE, 'utf8'))) {
      if (typeof id === 'string') presenceWatch.set(id, { online: null, denied: false });
    }
  }
} catch (e) { console.error('[ERROR] loadPresenceWatch:', e.message); }

function savePresenceWatch() {
  try { fs.writeFileSync(PRESENCE_WATCH_FILE, JSON.stringify([...presenceWatch.keys()])); }
  catch (e) { console.error('[ERROR] savePresenceWatch:', e.message); }
}

const WATCH_TEXT = {
  de: { online: (n) => `${n} ist jetzt online`, was: (n, t) => `${n} war um ${t} online`,
        generic: 'Ein Kontakt ist jetzt online', genericWas: 'Ein Kontakt war online', locale: 'de-DE' },
  en: { online: (n) => `${n} is online now`, was: (n, t) => `${n} was online at ${t}`,
        generic: 'A contact is online now', genericWas: 'A contact was online', locale: 'en-GB' },
  es: { online: (n) => `${n} está en línea ahora`, was: (n, t) => `${n} estuvo en línea a las ${t}`,
        generic: 'Un contacto está en línea ahora', genericWas: 'Un contacto estuvo en línea', locale: 'es-ES' },
};

function contactDisplayName(id) {
  const chat = chatMap.get(id);
  if (chat && chat.name) return chat.name;
  const c = _contactsCache && _contactsCache.contacts.find(x => x.id === id || x.chatId === id);
  return (c && (c.name || c.pushname)) || id.replace(/@.*$/, '');
}

function haPost(path, body) {
  if (!SUPERVISOR_TOKEN) return;
  const payload = JSON.stringify(body);
  const req = http.request('http://supervisor/core/api/' + path, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${SUPERVISOR_TOKEN}`, 'Content-Type': 'application/json',
               'Content-Length': Buffer.byteLength(payload) },
  }, (res) => { res.resume(); if (res.statusCode !== 200) console.warn(`[WARN] HA ${path}: HTTP ${res.statusCode}`); });
  req.on('error', e => console.warn(`[WARN] HA ${path}:`, e.message));
  req.write(payload);
  req.end();
}

// at = Zeitpunkt aus "zuletzt online", wenn der Kontakt zwischen zwei Checks
// online war und beim Check schon wieder weg ist; sonst ist er gerade online.
// Danach geht die Glocke fuer diesen Kontakt von selbst aus.
function notifyContactOnline(id, at) {
  const name = contactDisplayName(id);
  const ts = Date.now();
  presenceWatchEvents.push({ id, name, ts, at: at || null });
  if (presenceWatchEvents.length > 50) presenceWatchEvents = presenceWatchEvents.slice(-50);
  const tx = WATCH_TEXT[_haLang] || WATCH_TEXT.de;
  const time = at ? new Date(at).toLocaleTimeString(tx.locale, { hour: '2-digit', minute: '2-digit' }) : '';
  console.log(`[INFO] Online-Glocke: ${HA_PRIVACY ? 'Kontakt' : name} ${at ? 'war um ' + time : 'ist'} online — Glocke aus`);
  const safeId = id.replace(/[^a-zA-Z0-9]/g, '_');
  haPost('services/persistent_notification/create', {
    title: 'WhatsApp',
    message: HA_PRIVACY ? (at ? tx.genericWas : tx.generic) : (at ? tx.was(name, time) : tx.online(name)),
    notification_id: `whatsapp_online_${safeId}`,
  });
  const ev = { chat_id: id, online_now: !at, last_seen: at ? new Date(at).toISOString() : null };
  if (!HA_PRIVACY) ev.name = name;
  haPost('events/whatsapp_contact_online', ev);
  presenceWatch.delete(id);
  savePresenceWatch();
}

// presence_watch_minutes > 0: nur alle N Minuten kurz verfuegbar melden und
// nachsehen. 0 oder presence_mode always: durchgehend verfuegbar, alle 15 s.
const WATCH_LIVE = PRESENCE_MODE === 'always' || PRESENCE_WATCH_MINUTES === 0;
let _watchHeld = false;
let _watchBusy = false;
let _watchLastSub = 0;
let _watchLastRun = 0;

function releaseWatchPresence() {
  if (!_watchHeld) return;
  _watchHeld = false;
  _watchLastSub = 0;
  if (PRESENCE_MODE === 'temporary') releaseOwnPresence();
}

function lastSeenMs(t) {
  if (typeof t !== 'number') return null;
  if (t > 1000000000 && t < 1e12) return t * 1000;
  if (t >= 1e12) return t;
  return null;
}

async function presenceWatchTick(force) {
  if (_watchBusy) return;
  if (!presenceWatch.size || PRESENCE_MODE === 'off') { releaseWatchPresence(); return; }
  if (status !== 'connected' || !client.pupPage) { _watchLastSub = 0; return; }
  if (!WATCH_LIVE && force !== true && Date.now() - _watchLastRun < PRESENCE_WATCH_MINUTES * 60000) return;
  _watchBusy = true;
  let heldNow = false;
  try {
    const resub = !WATCH_LIVE || Date.now() - _watchLastSub > WATCH_RESUB_MS;
    if (WATCH_LIVE) {
      if (!_watchHeld) { await holdOwnPresence(); _watchHeld = true; }
      else if (resub) await setOwnPresence(true); // nach Neuverbindung erneut melden
    } else {
      await holdOwnPresence();
      heldNow = true;
    }
    const ids = [...presenceWatch.keys()];
    const raw = await client.pupPage.evaluate(async (ids, resub, waitMs) => {
      const WF = window.require('WAWebWidFactory');
      const PC = window.require('WAWebPresenceCollection').PresenceCollection;
      const JOB = window.require('WAWebSendPresenceSubscriptionJob');
      const models = [];
      for (const id of ids) {
        try {
          const wid = WF.createWid(id);
          let m = PC.get(wid);
          if (!m) { try { m = await PC.find(wid); } catch (e) {} }
          if (!m) continue;
          models.push([id, m]);
          if (resub) { try { await JOB.sendUserPresenceSubscription(wid); } catch (e) {} }
        } catch (e) {}
      }
      if (resub) await new Promise(r => setTimeout(r, waitMs));
      const out = {};
      for (const [id, m] of models) {
        const cs = m.chatstate || {};
        out[id] = { online: cs.type === 'available' || m.isOnline === true,
                    deny: cs.deny === true, hasData: !!m.hasData || cs.t != null,
                    t: cs.t != null ? cs.t : null };
      }
      return out;
    }, ids, resub, WATCH_LIVE ? 4000 : 6000);
    if (resub) _watchLastSub = Date.now();
    for (const [id, r] of Object.entries(raw || {})) {
      const w = presenceWatch.get(id);
      if (!w) continue;
      w.denied = r.deny;
      const seen = lastSeenMs(r.t);
      // Erst ein bekannter Stand macht eine Aenderung zur Meldung - wer beim
      // Einschalten schon online ist, loest nichts aus
      if (r.online && w.online === false) notifyContactOnline(id);
      else if (!r.online && w.online === false && seen && w.lastSeen && seen > w.lastSeen) notifyContactOnline(id, seen);
      if (!presenceWatch.has(id)) continue;
      if (r.online || r.hasData || r.deny) w.online = r.online;
      if (seen) w.lastSeen = Math.max(w.lastSeen || 0, seen);
    }
  } catch (e) {
    dbg('presenceWatchTick: ' + e.message);
  } finally {
    if (heldNow && PRESENCE_MODE === 'temporary') releaseOwnPresence();
    _watchLastRun = Date.now();
    _watchBusy = false;
  }
}
setInterval(presenceWatchTick, WATCH_POLL_MS);

app.get('/api/presence-watch', (req, res) => {
  const since = Number(req.query.since) || 0;
  const denied = {};
  for (const [id, w] of presenceWatch) if (w.denied || presenceCache.get(id)?.denied) denied[id] = true;
  res.json({
    ids: [...presenceWatch.keys()],
    watching: [...presenceWatch.keys()].map(id => ({ id, name: contactDisplayName(id) })),
    denied,
    events: presenceWatchEvents.filter(e => e.ts > since),
    now: Date.now(),
    mode: PRESENCE_MODE,
    live: WATCH_LIVE,
    minutes: WATCH_LIVE ? 0 : PRESENCE_WATCH_MINUTES,
  });
});

app.post('/api/presence-watch', (req, res) => {
  const chatId = typeof req.body?.chatId === 'string' ? req.body.chatId : '';
  const on = req.body?.on === true;
  if (!chatId || chatId.endsWith('@g.us') || isFilteredChat(chatId)) return res.status(400).json({ error: 'invalid_chat' });
  if (on) {
    if (PRESENCE_MODE === 'off') return res.status(409).json({ error: 'presence_off' });
    if (!presenceWatch.has(chatId) && presenceWatch.size >= PRESENCE_WATCH_MAX) return res.status(409).json({ error: 'too_many' });
    if (!presenceWatch.has(chatId)) presenceWatch.set(chatId, { online: null, denied: false });
    _watchLastSub = 0; // neuen Kontakt sofort abonnieren
    setTimeout(() => presenceWatchTick(true), 100); // Ausgangsstand sofort holen
  } else {
    presenceWatch.delete(chatId);
    setTimeout(presenceWatchTick, 100);
  }
  savePresenceWatch();
  res.json({ ok: true, ids: [...presenceWatch.keys()], denied: !!presenceCache.get(chatId)?.denied,
             live: WATCH_LIVE, minutes: WATCH_LIVE ? 0 : PRESENCE_WATCH_MINUTES });
});

app.get('/api/presence-overview', async (req, res) => {
  if (req.query.refresh === '1') await scanPresence();
  const index = status === 'connected' ? buildChatIndex() : new Map();
  const nameFor = (id) => {
    const chat = chatMap.get(id) || chatMap.get(index.get(id) || '');
    if (chat && chat.name) return chat.name;
    const c = _contactsCache && _contactsCache.contacts.find(x => x.id === id || x.chatId === id);
    return (c && c.name) || id.split('@')[0];
  };
  const contacts = [...presenceCache.entries()].map(([id, e]) => ({
    id, name: nameFor(id), online: !!e.online, lastSeen: e.lastSeen || null,
    denied: !!e.denied, checkedAt: e.checkedAt || e.ts || null,
  }));
  // Online zuerst, dann nach letztem Zeitpunkt, Unbekanntes ans Ende
  contacts.sort((a, b) => (b.online - a.online) || ((b.lastSeen || 0) - (a.lastSeen || 0))
    || a.name.localeCompare(b.name, 'de'));
  res.json({
    contacts,
    total: contacts.length,
    lastScan: _presenceLastScan || null,
    running: _presenceScanRunning,
    intervalMinutes: PRESENCE_SCAN_MINUTES,
    mode: PRESENCE_MODE,
  });
});

if (PRESENCE_SCAN_MINUTES > 0) {
  setInterval(() => { scanPresence().catch(() => {}); }, PRESENCE_SCAN_MINUTES * 60000);
  console.log(`[INFO] Praesenz-Rundlauf alle ${PRESENCE_SCAN_MINUTES} Minuten aktiv`);
}

app.get('/api/statuses-available', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const broadcasts = await client.getBroadcasts();
    const ids = broadcasts.filter(b => b.msgs && b.msgs.length).map(b => b.id._serialized);
    res.json({ ids });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/status/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    const broadcast = await client.getBroadcastById(chatId).catch(() => null);
    const raw = broadcast?.msgs || [];
    const msgs = [];
    for (const m of raw) {
      const isImage = m.type === 'image';
      const isVideo = m.type === 'video';
      let mediaFile = null;
      if (DOWNLOAD_MEDIA && (isImage || isVideo) && m.hasMedia) {
        mediaFile = await downloadWAMedia(m, m.id._serialized || m.id.id).catch(() => null);
      }
      msgs.push({
        id: m.id._serialized || m.id.id,
        type: isImage ? 'photo' : isVideo ? 'video' : 'text',
        body: m.body || '',
        timestamp: m.timestamp * 1000,
        mediaFile,
      });
    }
    res.json({ msgs });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Eigenes Profil + eigener Status ───────────────────────────────────────────
// WhatsApp kennt zwei verschiedene "Status": den 24h-Status (Story, laeuft ueber
// den Pseudo-Chat status@broadcast) und den Info-Text im Profil (setStatus).
// Beides haengt hier am selben "Mein Profil"-Eintrag im Kontakte-Reiter.

const STATUS_BROADCAST_JID = 'status@broadcast';
const STATUS_TEMPLATES_FILE = '/config/status_templates.json';
const STATUS_TPL_DIR = '/config/status_templates';
let statusTemplates = [];

try { fs.mkdirSync(STATUS_TPL_DIR, { recursive: true }); } catch (e) {}
try {
  if (existsSync(STATUS_TEMPLATES_FILE)) {
    const data = JSON.parse(fs.readFileSync(STATUS_TEMPLATES_FILE, 'utf8'));
    if (Array.isArray(data)) statusTemplates = data;
    console.log(`[INFO] Loaded ${statusTemplates.length} status template(s) from disk`);
  }
} catch (e) { console.error('[ERROR] loadStatusTemplates:', e.message); }

function saveStatusTemplates() {
  try {
    fs.writeFileSync(STATUS_TEMPLATES_FILE, JSON.stringify(statusTemplates));
  } catch (e) { console.error('[ERROR] saveStatusTemplates:', e.message); }
}

// Absoluter Pfad einer Vorlagendatei, oder null wenn der Name aus dem Verzeichnis ausbricht
function templateMediaPath(name) {
  if (!name || !/^[\w.-]+$/.test(name)) return null;
  const fp = path.resolve(STATUS_TPL_DIR, name);
  return fp.startsWith(path.resolve(STATUS_TPL_DIR) + path.sep) ? fp : null;
}

function myJid() {
  const wid = client.info?.wid?._serialized;
  if (wid) return wid;
  return connectedPhone ? normalizeJid(connectedPhone + '@c.us') : null;
}

// Wandelt Broadcast-Nachrichten in das Format der Statusliste im Frontend um
const MY_STATUS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
async function mapStatusMsgs(raw) {
  const msgs = [];
  for (const m of raw || []) {
    // Zurueckgezogene Meldungen bleiben in der WhatsApp-Web-Sammlung stehen —
    // sie gehoeren nicht in die Liste der laufenden Status
    if (m.type === 'revoked' || m.isRevoked === true || m.revokeTimestamp) continue;
    // ack -1 heisst: vom WhatsApp-Server abgelehnt. Solche Eintraege bleiben in
    // der Sammlung liegen, sind aber nie bei jemandem angekommen
    if (typeof m.ack === 'number' && m.ack < 0) continue;
    // Nach 24 Stunden laeuft ein Status ab; aeltere Eintraege sind Karteileichen
    const ts = (m.timestamp || 0) * 1000;
    if (ts && Date.now() - ts >= MY_STATUS_MAX_AGE_MS) continue;
    const isImage = m.type === 'image';
    const isVideo = m.type === 'video';
    let mediaFile = null;
    if (DOWNLOAD_MEDIA && (isImage || isVideo) && m.hasMedia) {
      mediaFile = await downloadWAMedia(m, m.id._serialized || m.id.id).catch(() => null);
    }
    msgs.push({
      id: m.id._serialized || m.id.id,
      type: isImage ? 'photo' : isVideo ? 'video' : 'text',
      body: m.body || '',
      timestamp: m.timestamp * 1000,
      mediaFile,
    });
  }
  return msgs.sort((a, b) => b.timestamp - a.timestamp);
}

app.get('/api/me', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  const jid = myJid();
  try {
    let about = '', name = '';
    if (jid) {
      const contact = await client.getContactById(jid).catch(() => null);
      if (contact) {
        name = contact.pushname || contact.name || '';
        about = await contact.getAbout().catch(() => null) || '';
      }
    }
    res.json({
      jid,
      number: connectedPhone || (jid ? jid.split('@')[0] : ''),
      name: name || client.info?.pushname || '',
      about,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Info-Text im Profil (nicht die 24h-Story)
app.post('/api/me/about', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  const about = typeof req.body?.about === 'string' ? req.body.about.slice(0, 139) : null;
  if (about === null) return res.status(400).json({ error: 'about required' });
  try {
    await client.setStatus(about);
    res.json({ success: true, about });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Eigene laufende Statusmeldungen (24h)
// WhatsApp fuehrt den eigenen Status unter der LID des Kontos, nicht unter der
// Rufnummer — getBroadcastById('<rufnummer>@c.us') findet ihn deshalb nicht und
// die Liste blieb leer, obwohl der Status auf dem Handy zu sehen war.
// Status.getMyStatus() liefert die richtige ID direkt aus WhatsApp Web.
let _myStatusIdCache = null;
async function myStatusChatId() {
  if (!client.pupPage) return _myStatusIdCache;
  try {
    const id = await client.pupPage.evaluate(() => {
      try {
        const st = window.require('WAWebCollections').Status.getMyStatus();
        return (st && st.id && st.id._serialized) || null;
      } catch (e) { return null; }
    });
    if (id && id !== _myStatusIdCache) {
      _myStatusIdCache = id;
      console.log(`[INFO] Eigener Status laeuft unter ${id}`);
    }
  } catch (e) { dbg('myStatusChatId: ' + e.message); }
  return _myStatusIdCache;
}

app.get('/api/my-status', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  try {
    // Reihenfolge: die von WhatsApp gemeldete Status-ID (LID), dann die Rufnummer
    const candidates = [];
    const own = await myStatusChatId();
    if (own) candidates.push(own);
    const jid = myJid();
    if (jid && !candidates.includes(jid)) candidates.push(jid);

    let raw = [];
    for (const id of candidates) {
      const b = await client.getBroadcastById(id).catch(() => null);
      if (b && b.msgs && b.msgs.length) { raw = b.msgs; break; }
    }
    if (!raw.length && candidates.length) {
      // Letzter Ausweg: in der Sammelliste nach einer der eigenen IDs suchen
      const users = candidates.map(c => c.split('@')[0]);
      const all = await client.getBroadcasts().catch(() => []);
      const mine = all.find(x => candidates.includes(x.id?._serialized) || users.includes(x.id?.user));
      if (mine && mine.msgs) raw = mine.msgs;
    }
    res.json({ msgs: await mapStatusMsgs(raw), chatId: candidates[0] || null });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Diagnose: zeigt, welche Felder die WhatsApp-Status-Aktionen tatsaechlich
// annehmen. Der Quelltext ist minifiziert, die destrukturierten Parameternamen
// bleiben aber lesbar — daran laesst sich z.B. ablesen, wie eine Link-Vorschau
// mitgegeben wird, ohne raten zu muessen.
app.get('/api/my-status/diag', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  try {
    const out = await client.pupPage.evaluate(() => {
      const src = (fn) => (typeof fn === 'function' ? String(fn).slice(0, 3000) : null);
      const safe = (fn) => { try { return fn(); } catch (e) { return 'FEHLER: ' + ((e && e.message) || e); } };
      const sendMod = safe(() => window.require('WAWebSendStatusMsgAction'));
      const gate = safe(() => window.require('WAWebStatusGatingUtils'));
      const flags = {};
      if (gate && typeof gate === 'object') {
        for (const k of Object.keys(gate)) {
          if (typeof gate[k] === 'function') flags[k] = safe(() => gate[k]());
          else flags[k] = gate[k];
        }
      }
      const my = safe(() => {
        const st = window.require('WAWebCollections').Status.getMyStatus();
        if (!st) return null;
        // Rohfelder mitgeben: daran laesst sich ablesen, woran eine auf dem Handy
        // geloeschte Statusmeldung zu erkennen ist
        const list = (st.msgs && st.msgs.getModelsArray ? st.msgs.getModelsArray() : (st.msgs || []));
        const msgs = [].slice.call(list, 0, 20).map((m) => {
          const out = {};
          for (const k of ['type', 'subtype', 'body', 't', 'ack', 'isRevoked', 'revokedTime', 'star',
                           'isNewMsg', 'invis', 'isSentByMe', 'stale', 'deleteTime', 'expireTimestamp']) {
            if (m && m[k] !== undefined) out[k] = typeof m[k] === 'object' ? JSON.stringify(m[k]).slice(0, 120) : m[k];
          }
          try { out.id = m.id && m.id._serialized; } catch (e) {}
          try { out.allKeys = Object.keys(m.attributes || m).slice(0, 60); } catch (e) {}
          return out;
        });
        return { id: st.id && st.id._serialized, total: st.totalCount, count: msgs.length, msgs };
      });
      return {
        myStatus: my,
        sendModuleKeys: sendMod && typeof sendMod === 'object' ? Object.keys(sendMod) : sendMod,
        sendStatusTextMsgAction: sendMod ? src(sendMod.sendStatusTextMsgAction) : null,
        sendStatusMediaMsgAction: sendMod ? src(sendMod.sendStatusMediaMsgAction) : null,
        gatingFlags: flags,
      };
    });
    if (req.query.deep === '1') out.deep = await probeStatusSource();
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Diagnose: Datenschutzeinstellungen ────────────────────────────────────────
// whatsapp-web.js kennt dafuer keine API. Ob WhatsApp Web selbst ein brauchbares
// Modul mitbringt ("wer sieht meinen Status / zuletzt online / Profilbild"),
// laesst sich nur an der laufenden Sitzung feststellen. Diese Sonde schaut nach
// und veraendert nichts: aufgerufen werden ausschliesslich Funktionen, deren
// Name mit get/is/has beginnt und die keine Parameter nehmen.
const PRIVACY_MODULE_CANDIDATES = [
  'WAWebPrivacySettings',
  'WAWebPrivacySettingsModel',
  'WAWebPrivacySettingsCollection',
  'WAWebPrivacySettingsBridge',
  'WAWebSetPrivacySettingsAction',
  'WAWebPrivacySettingsAction',
  'WAWebQueryPrivacySettingsJob',
  'WAWebSetPrivacyForOneCategoryAction',
  'WAWebSetPrivacyJob',
  'WAWebStatusPrivacySettingAction',
  'WAWebMexGetPrivacySetting',
  'WAWebMexGetPrivacyList',
  'WAWebApiPrivacyDisallowedList',
  'WAWebQueryPrivacyDisallowedListUtil',
  'WAWebStatusPrivacyContactsUtils',
  'WAWebPrivacyGatingUtils',
  'WAWebSchemaPrivacyDisallowedList',
  'WAWebWid',
  'WAWebLidMigrationUtils',
  // Kandidaten fuer den WA-Web-Umbau 2.3000.1047643939 (WAWebSetPrivacyForOneCategoryAction
  // und WAWebStatusPrivacyContactsUtils sind verschwunden) — noch unbestaetigt, nur zum Sondieren
  'WAWebPrivacyBridgeApi',
  'WAWebStatusSetAndSyncPrivacy',
  'WAWebStatusPrivacySettingSync',
  'WAWebSyncPrivacyDisallowedLists',
  'WAWebUserPrefsPrivacyMode',
  'WAWebHandlePrivacyModeChange',
];

async function probePrivacyModules() {
  return client.pupPage.evaluate(async (names) => {
    const sig = (fn) => {
      try {
        const s = String(fn);
        const i = s.indexOf(')');
        return s.slice(0, i > 0 ? i + 1 : 120).replace(/\s+/g, ' ').slice(0, 160);
      } catch (e) { return null; }
    };
    const out = {};
    for (const name of names) {
      let mod;
      try { mod = window.require(name); }
      catch (e) { out[name] = { found: false, error: String((e && e.message) || e).slice(0, 120) }; continue; }
      if (!mod) { out[name] = { found: false }; continue; }
      const entry = { found: true, keys: [], values: {} };
      let keys = [];
      try { keys = Object.keys(mod); } catch (e) {}
      entry.keys = keys.slice(0, 60);
      for (const k of keys.slice(0, 60)) {
        let v;
        try { v = mod[k]; } catch (e) { continue; }
        if (typeof v === 'function') {
          entry.values[k] = 'fn ' + sig(v);
          // Nur eindeutig lesende, parameterlose Funktionen wirklich aufrufen
          if (/^(get|is|has|read|query)/.test(k) && v.length === 0) {
            try {
              let r = v.call(mod);
              // getPrivacy() & Co. antworten asynchron — den Wert wirklich holen
              if (r && typeof r.then === 'function') {
                r = await Promise.race([r, new Promise(res2 => setTimeout(() => res2('ZEITUEBERSCHREITUNG'), 8000))]);
              }
              entry.values[k] += ' → ' + JSON.stringify(r).slice(0, 1500);
            } catch (e) { entry.values[k] += ' → FEHLER: ' + String((e && e.message) || e).slice(0, 120); }
          }
        } else if (v && typeof v === 'object') {
          // Klassen-Instanzen wie PrivacyBridgeApi tragen ihre Methoden auf dem
          // Prototyp, nicht als eigene Property — die landen nicht in JSON.stringify.
          // Nur bei echten Klassen-Instanzen nachsehen (Prototyp != Object.prototype),
          // sonst wird das bei einfachen {all:'all',...}-Objekten nur Object.prototype-Muell
          // (toString, hasOwnProperty, ...).
          try {
            const proto = Object.getPrototypeOf(v);
            if (proto && proto !== Object.prototype) {
              const own = [...new Set([...Object.getOwnPropertyNames(v), ...Object.getOwnPropertyNames(proto)])]
                .filter(n => n !== 'constructor' && !/^__/.test(n)).slice(0, 60);
              const nested = {};
              for (const nk of own) {
                let nv; try { nv = v[nk]; } catch (e) { continue; }
                nested[nk] = typeof nv === 'function' ? 'fn ' + sig(nv) : typeof nv;
              }
              if (Object.keys(nested).length) entry.values[k + '.__methods'] = nested;
            }
          } catch (e) {}
          try { entry.values[k] = 'obj ' + JSON.stringify(v).slice(0, 200); }
          catch (e) { entry.values[k] = 'obj [nicht serialisierbar]'; }
        } else {
          entry.values[k] = typeof v + ' ' + String(v).slice(0, 120);
        }
      }
      out[name] = entry;
    }
    // Sammlungen von WhatsApp Web mit "privacy" im Namen mitnehmen
    try {
      const col = window.require('WAWebCollections');
      out._collections = Object.keys(col).filter(k => /privacy|blocklist|status/i.test(k));
    } catch (e) { out._collections = 'FEHLER: ' + String((e && e.message) || e).slice(0, 120); }
    return out;
  }, PRIVACY_MODULE_CANDIDATES);
}

// Der zuverlaessige Weg an die echten Modulnamen: WhatsApp Web fuehrt seine
// Modulliste im Registry-Modul '__debug'. Der Bundle-Scan darunter bleibt als
// Ausweichweg, falls das Registry-Modul mal verschwindet.
async function listPrivacyModuleNames() {
  return client.pupPage.evaluate(() => {
    const pick = (obj) => {
      if (!obj || typeof obj !== 'object') return null;
      for (const key of ['modulesMap', 'modules', 'moduleMap', 'map']) {
        if (obj[key] && typeof obj[key] === 'object') return obj[key];
      }
      return null;
    };
    let reg = null, via = null;
    try { reg = pick(window.require('__debug')); if (reg) via = "require('__debug')"; } catch (e) {}
    if (!reg) { try { reg = pick(window.__debug); if (reg) via = 'window.__debug'; } catch (e) {} }
    if (!reg) return { via: null, total: 0, names: [], error: 'kein Registry-Modul gefunden' };
    let all = [];
    try { all = Object.keys(reg); } catch (e) { return { via, total: 0, names: [], error: String((e && e.message) || e) }; }
    const re = /privacy|lastseen|last_seen|readreceipt|read_receipt|profilepic|groupadd|group_add|onlinevisib/i;
    return { via, total: all.length, names: all.filter(n => re.test(n)).sort().slice(0, 200) };
  });
}

// Letzter Ausweg: nicht nur Modulnamen durchsuchen, sondern den Quelltext
// jeder Modul-Factory im Registry-Modul selbst nach alten Funktionsnamen
// durchsuchen. Ein Modul kann umbenannt sein — der Funktionsname im Inneren
// bleibt oft trotzdem gleich (er ist Teil der ueber Modulgrenzen hinweg
// genutzten Schnittstelle und wird von Minifiern seltener angefasst als
// der Modulname selbst).
async function scanModuleSourcesForText(needles) {
  return client.pupPage.evaluate((needles) => {
    const pick = (obj) => {
      if (!obj || typeof obj !== 'object') return null;
      for (const key of ['modulesMap', 'modules', 'moduleMap', 'map']) {
        if (obj[key] && typeof obj[key] === 'object') return obj[key];
      }
      return null;
    };
    let reg = null, via = null;
    try { reg = pick(window.require('__debug')); if (reg) via = "require('__debug')"; } catch (e) {}
    if (!reg) { try { reg = pick(window.__debug); if (reg) via = 'window.__debug'; } catch (e) {} }
    if (!reg) return { via: null, error: 'kein Registry-Modul gefunden' };

    const factoryOf = (entry) => {
      if (typeof entry === 'function') return entry;
      if (!entry || typeof entry !== 'object') return null;
      for (const k of ['factory', 'moduleFactory', 'fn', 'func', '_moduleFactory']) {
        if (typeof entry[k] === 'function') return entry[k];
      }
      for (const v of Object.values(entry)) if (typeof v === 'function') return v;
      return null;
    };

    let names = [];
    try { names = Object.keys(reg); } catch (e) { return { via, error: String((e && e.message) || e) }; }

    const found = [];
    let scanned = 0, noFactory = 0;
    let sampleKeys = null, sampleEntryType = null;
    for (const name of names) {
      let entry; try { entry = reg[name]; } catch (e) { continue; }
      if (sampleKeys === null && entry && typeof entry === 'object') { sampleKeys = Object.keys(entry).slice(0, 20); sampleEntryType = typeof entry; }
      const fn = factoryOf(entry);
      if (!fn) { noFactory++; continue; }
      let src; try { src = fn.toString(); } catch (e) { continue; }
      scanned++;
      for (const needle of needles) {
        const idx = src.indexOf(needle);
        if (idx !== -1) {
          found.push({ module: name, needle, snippet: src.slice(Math.max(0, idx - 100), idx + 250).replace(/\s+/g, ' ') });
        }
      }
      if (found.length > 60) break;
    }
    return { via, total: names.length, scanned, noFactory, sampleKeys, sampleEntryType, found };
  }, needles);
}

// WhatsApp Web laedt den Code der Einstellungsseiten erst nach, wenn jemand sie
// oeffnet (Module mit "Loadable" im Namen). Seit 2.3000.104764xxxx liegen die
// Datenschutz-Setter in so einem Nachlade-Bundle — im Browser da, sobald man
// die Einstellungen anklickt, in unserer Sitzung nie. Hier wird das Nachladen
// selbst ausgeloest: nur preload/load-Methoden, die Code holen, nichts aendern.
async function preloadPrivacyBundles(force = false) {
  return client.pupPage.evaluate(async (force) => {
    if (window.__haPrivacyPreloaded && !force) return { skipped: true };
    // __debug.modulesMap ist eine Momentaufnahme — fuer jeden Blick frisch holen
    const getReg = () => {
      try {
        const d = window.require('__debug');
        for (const key of ['modulesMap', 'modules', 'moduleMap', 'map']) {
          if (d && d[key] && typeof d[key] === 'object') return d[key];
        }
      } catch (e) {}
      return null;
    };
    const err = (e) => String((e && e.message) || e).slice(0, 200);
    const req = (n) => { try { return window.require(n) || null; } catch (e) { return null; } };
    const has = (n) => !!req(n);
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const withTimeout = (p, ms) => Promise.race([p, sleep(ms).then(() => 'ZEITUEBERSCHREITUNG')]);
    const PRIV = /privacy|lastseen|readreceipt|profilepic|groupadd|visibility/i;

    // Setter anhand seiner Exporte finden — der Modulname kann sich aendern
    const findSetter = () => {
      const direct = req('WAWebSetPrivacyForOneCategoryAction');
      if (direct) return { via: 'WAWebSetPrivacyForOneCategoryAction', mod: direct };
      const reg = getReg() || {};
      for (const n of Object.keys(reg)) {
        let ex; try { ex = reg[n] && reg[n].exports; } catch (e) { continue; }
        if (!ex && /Privacy.*(Action|Job|Bridge|Api|Utils)$/.test(n)) ex = req(n);
        if (ex && typeof ex.setPrivacyForOneCategory === 'function') return { via: n, mod: ex };
      }
      return null;
    };

    const before = new Set(Object.keys(getReg() || {}));
    const loadables = [...before].filter(n => /Loadable/.test(n) && /privacy/i.test(n));
    const out = { loadables, calls: [], render: [], sources: {} };

    // 1) Loadables mit preload()
    for (const name of loadables) {
      const mod = req(name);
      for (const k of Object.keys(mod || {})) {
        const c = mod[k];
        if (c && typeof c.preload === 'function') {
          try {
            const r = await withTimeout(Promise.resolve(c.preload()), 15000);
            out.calls.push({ at: name + '.' + k + '.preload', ok: r !== 'ZEITUEBERSCHREITUNG' });
          } catch (e) { out.calls.push({ at: name + '.' + k + '.preload', error: err(e) }); }
        }
      }
    }

    // 2) Loadables ohne preload(): unsichtbar in einem eigenen React-Root rendern.
    //    Das stoesst dasselbe Nachladen an wie ein Klick in der Oberflaeche; ein
    //    Renderfehler bleibt in diesem Root und beruehrt die WhatsApp-Oberflaeche nicht.
    const React = req('react');
    const domClient = ['ReactDOMClient', 'react-dom/client', 'ReactDOM', 'react-dom', 'ReactDOMComet']
      .map(n => ({ n, m: req(n) })).find(x => x.m && typeof x.m.createRoot === 'function');
    out.reactDom = domClient ? domClient.n : null;
    if (!findSetter() && React && domClient) {
      for (const name of loadables) {
        const mod = req(name);
        for (const k of Object.keys(mod || {})) {
          const Comp = mod[k];
          if (typeof Comp !== 'function' || typeof Comp.preload === 'function') continue;
          const entry = { at: name + '.' + k, errors: [] };
          const onErr = (ev) => { entry.errors.push(err(ev.error || ev.message)); ev.preventDefault && ev.preventDefault(); };
          window.addEventListener('error', onErr);
          const div = document.createElement('div');
          div.style.cssText = 'position:fixed;left:-9999px;top:0;width:400px;height:600px;overflow:hidden;';
          document.body.appendChild(div);
          let root = null;
          try {
            root = domClient.m.createRoot(div, { onUncaughtError: (e) => entry.errors.push(err(e)), onRecoverableError: (e) => entry.errors.push(err(e)) });
            root.render(React.createElement(Comp, { onClose: () => {}, onBack: () => {} }));
          } catch (e) { entry.errors.push(err(e)); }
          const t0 = Date.now();
          while (Date.now() - t0 < 12000 && !findSetter()) await sleep(400);
          entry.ms = Date.now() - t0;
          entry.setterFound = !!findSetter();
          try { root && root.unmount(); } catch (e) {}
          div.remove();
          window.removeEventListener('error', onErr);
          entry.errors = entry.errors.slice(0, 5);
          out.render.push(entry);
        }
      }
    }

    // 3) Wie laedt WhatsApp nach? Quelltext der Lade-Bausteine fuer die Diagnose
    for (const n of ['JSResourceForInteraction', 'WAWebLoadable', 'WAWebLazyLoadedRetriable']) {
      const m = req(n);
      if (!m) { out.sources[n] = null; continue; }
      const s = {};
      const vals = typeof m === 'function' ? { default: m } : m;
      for (const k of Object.keys(vals).slice(0, 6)) {
        try { s[k] = typeof vals[k] === 'function' ? String(vals[k]).replace(/\s+/g, ' ').slice(0, 700) : typeof vals[k]; } catch (e) {}
      }
      out.sources[n] = s;
    }

    // 4) Ergebnis: was ist neu, welche Setter gibt es jetzt
    const regAfter = getReg() || {};
    const added = Object.keys(regAfter).filter(n => !before.has(n));
    out.addedTotal = added.length;
    out.addedPrivacy = added.filter(n => PRIV.test(n)).sort().slice(0, 80);
    out.exportHits = [];
    for (const n of Object.keys(regAfter)) {
      let ex; try { ex = regAfter[n] && regAfter[n].exports; } catch (e) { continue; }
      if (!ex && out.addedPrivacy.includes(n)) ex = req(n);
      if (!ex || typeof ex !== 'object') continue;
      let keys = []; try { keys = Object.keys(ex); } catch (e) { continue; }
      const fns = keys.filter(k => /privacy/i.test(k) && /^set|ServerName|update|change/i.test(k));
      if (fns.length) out.exportHits.push({ module: n, fns: fns.slice(0, 10) });
      if (out.exportHits.length > 40) break;
    }
    const setter = findSetter();
    out.setter = setter ? { via: setter.via, keys: Object.keys(setter.mod).slice(0, 15) } : null;
    out.nowAvailable = {
      setter: !!setter,
      WAWebStatusPrivacyContactsUtils: has('WAWebStatusPrivacyContactsUtils'),
    };
    window.__haPrivacyPreloaded = true;
    return out;
  }, force);
}

// Vor jedem Schreibzugriff: fehlt ein Setter, die Einstellungs-Bundles nachladen.
// Hoechstens alle 5 Minuten neu versuchen, falls es gar nicht klappt.
let _privacyPreloadAt = 0;
// Laeuft das Nachladen schon, warten weitere Aufrufer (z. B. der Selbsttest)
// auf genau diesen Lauf, statt sofort weiterzumachen und das Modul faelschlich
// als fehlend zu melden. Das Nachladen dauert rund 15 Sekunden.
let _privacyPreloadPromise = null;
async function ensurePrivacyBundles() {
  if (_privacyPreloadPromise) { await _privacyPreloadPromise.catch(() => {}); return; }
  try {
    const missing = await client.pupPage.evaluate(() => {
      const req = (n) => { try { return window.require(n) || null; } catch (e) { return null; } };
      if (!req('WAWebStatusPrivacyContactsUtils')) return true;
      if (req('WAWebSetPrivacyForOneCategoryAction')) return false;
      let reg = null;
      try { const d = window.require('__debug'); reg = d && (d.modulesMap || d.modules); } catch (e) {}
      for (const n of Object.keys(reg || {})) {
        let ex; try { ex = reg[n] && reg[n].exports; } catch (e) { continue; }
        if (ex && typeof ex.setPrivacyForOneCategory === 'function') return false;
      }
      return true;
    });
    if (!missing || Date.now() - _privacyPreloadAt < 5 * 60 * 1000) return;
    _privacyPreloadAt = Date.now();
    _privacyPreloadPromise = preloadPrivacyBundles(true);
    let r;
    try { r = await _privacyPreloadPromise; } finally { _privacyPreloadPromise = null; }
    dbg('ensurePrivacyBundles:', JSON.stringify(r && r.nowAvailable));
  } catch (e) { dbg('ensurePrivacyBundles:', e.message); }
}

// Ausweichweg: die echten Namen aus den geladenen Bundles fischen.
async function scanPrivacyModuleNames() {
  return client.pupPage.evaluate(async () => {
    const deadline = Date.now() + 45000;
    const urls = new Set();
    for (const e of performance.getEntriesByType('resource')) {
      if (e.initiatorType === 'script' || /\.js(\?|$)/.test(e.name)) urls.add(e.name);
    }
    for (const sc of document.scripts) if (sc.src) urls.add(sc.src);
    const sameOrigin = [...urls].filter(u => { try { return new URL(u).origin === location.origin; } catch (e) { return false; } });
    const names = new Set();
    let scanned = 0, bytes = 0;
    const re = /WAWeb[A-Za-z0-9]*[Pp]rivacy[A-Za-z0-9]*/g;
    for (const url of sameOrigin) {
      if (Date.now() > deadline) break;
      let text = '';
      try { const r = await fetch(url); if (!r.ok) continue; text = await r.text(); }
      catch (e) { continue; }
      scanned++; bytes += text.length;
      let m;
      while ((m = re.exec(text)) !== null) { names.add(m[0]); if (names.size > 200) break; }
    }
    return { scannedFiles: scanned, scannedBytes: bytes, candidateFiles: sameOrigin.length, names: [...names].sort() };
  });
}

// GET /api/privacy/diag              — bekannte Modulnamen durchprobieren (schnell)
// GET /api/privacy/diag?scan=1       — zusaetzlich die Bundles nach echten Namen durchsuchen (dauert)
// GET /api/privacy/diag?scan=1&probeFound=1 — die gefundenen Namen gleich mit durchprobieren
// GET /api/privacy/diag?textscan=1   — Quelltext aller Modul-Factorys nach alten Funktionsnamen durchsuchen
app.get('/api/privacy/diag', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  if (req.query.lazy === '1') {
    try {
      return res.json({ lib: WA_VERSION, waWeb: waWebVersion, lazy: await preloadPrivacyBundles(true) });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }
  if (req.query.textscan === '1') {
    try {
      const needles = (req.query.needles ? String(req.query.needles).split(',') : [
        'privacyWebNameToServerName', 'setPrivacyForOneCategory', 'convertPrivacyListContactsToWids',
      ]).map(s => s.trim()).filter(Boolean);
      const result = await scanModuleSourcesForText(needles);
      return res.json({ lib: WA_VERSION, waWeb: waWebVersion, needles, textscan: result });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }
  try {
    const out = { lib: WA_VERSION, waWeb: waWebVersion, modules: await probePrivacyModules() };
    out.registry = await listPrivacyModuleNames();
    if (req.query.scan === '1') out.scan = await scanPrivacyModuleNames();
    {
      const found = [...(out.registry.names || []), ...((out.scan && out.scan.names) || [])];
      if (req.query.probeFound === '1' && found.length) {
        const extra = [...new Set(found)].filter(n => !PRIVACY_MODULE_CANDIDATES.includes(n)).slice(0, 40);
        out.probedFromScan = await client.pupPage.evaluate((names) => {
          const sig = (fn) => {
            try { const s = String(fn); const i = s.indexOf(')'); return s.slice(0, i > 0 ? i + 1 : 120).replace(/\s+/g, ' ').slice(0, 160); }
            catch (e) { return null; }
          };
          const out = {};
          for (const name of names) {
            try {
              const mod = window.require(name);
              if (!mod) { out[name] = 'leer'; continue; }
              const entry = {};
              for (const k of Object.keys(mod).slice(0, 40)) {
                let v; try { v = mod[k]; } catch (e) { continue; }
                entry[k] = typeof v === 'function' ? 'fn ' + sig(v) : typeof v;
              }
              out[name] = entry;
            } catch (e) { out[name] = 'FEHLER: ' + String((e && e.message) || e).slice(0, 120); }
          }
          return out;
        }, extra);
      }
    }
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Aktueller Stand der Datenschutzeinstellungen — reines Lesen.
// getPrivacy() liefert das, was WhatsApp Web selbst in seinen Einstellungen zeigt.
app.get('/api/privacy', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  try {
    const out = await client.pupPage.evaluate(async () => {
      const safe = async (fn) => { try { return await fn(); } catch (e) { return { error: String((e && e.message) || e).slice(0, 200) }; } };
      const settings = await safe(async () => window.require('WAWebQueryPrivacySettingsJob').getPrivacy());
      const values = await safe(async () => {
        const p = window.require('WAWebPrivacySettings');
        return { visibility: p.VISIBILITY, onlineVisibility: p.ONLINE_VISIBILITY, allNone: p.ALL_NONE, allContacts: p.ALL_CONTACTS, callAdd: p.CALL_ADD };
      });
      return { settings, allowedValues: values };
    });
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Was sich setzen laesst und mit welchen Werten. Die Namen sind die, die
// getPrivacy() zurueckgibt; WhatsApp Web rechnet sie selbst in seine
// Server-Namen um (privacyWebNameToServerName).
const PRIVACY_CATEGORIES = {
  lastSeen:       ['all', 'contacts', 'contact_blacklist', 'none'],
  online:         ['all', 'match_last_seen'],
  profilePicture: ['all', 'contacts', 'contact_blacklist', 'none'],
  about:          ['all', 'contacts', 'contact_blacklist', 'none'],
  readReceipts:   ['all', 'none'],
  groupAdd:       ['all', 'contacts', 'contact_blacklist'],
  callAdd:        ['all', 'known', 'contacts'],
};

// Datenschutzeinstellung aendern. Body: { name, value }
app.post('/api/privacy', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const name = String(req.body?.name || '');
  const value = String(req.body?.value || '');
  const allowed = PRIVACY_CATEGORIES[name];
  if (!allowed) return res.status(400).json({ error: 'unbekannte Kategorie', allowed: Object.keys(PRIVACY_CATEGORIES) });
  if (!allowed.includes(value)) return res.status(400).json({ error: 'unzulaessiger Wert', allowed });
  // "Meine Kontakte ausser ..." braucht die Ausnahmeliste als WhatsApp-IDs.
  // Die wird hier nicht gepflegt — lieber ehrlich ablehnen als eine leere Liste
  // schicken und damit still die bestehende Ausnahmeliste loeschen.
  if (value === 'contact_blacklist') {
    return res.status(400).json({ error: 'contact_blacklist_unsupported',
      hint: 'Die Ausnahmeliste laesst sich hier nicht pflegen — diese Einstellung nur am Handy aendern.' });
  }
  try {
    await ensurePrivacyBundles();
    const out = await client.pupPage.evaluate(async (name, value) => {
      const mod = (function findSetter() {
        try { const m = window.require('WAWebSetPrivacyForOneCategoryAction'); if (m) return m; } catch (e) {}
        let reg = null;
        try { const d = window.require('__debug'); reg = d && (d.modulesMap || d.modules); } catch (e) {}
        for (const n of Object.keys(reg || {})) {
          let ex; try { ex = reg[n] && reg[n].exports; } catch (e) { continue; }
          if (!ex && /Privacy.*(Action|Job|Bridge|Api|Utils)$/.test(n)) { try { ex = window.require(n); } catch (e) {} }
          if (ex && typeof ex.setPrivacyForOneCategory === 'function' && typeof ex.privacyWebNameToServerName === 'function') return ex;
        }
        return null;
      })();
      if (!mod) {
        return { ok: false, error: 'privacy_change_unavailable',
          hint: 'WhatsApp Web hat das noetige Modul entfernt (Umbau) — Datenschutz aendern geht hier gerade nicht, bitte am Handy aendern.' };
      }
      try {
        const serverName = mod.privacyWebNameToServerName(name);
        if (!serverName) return { ok: false, error: 'kein Server-Name fuer ' + name };
        await mod.setPrivacyForOneCategory({ name: serverName, value }, null);
        const settings = await window.require('WAWebQueryPrivacySettingsJob').getPrivacy();
        return { ok: true, serverName, settings };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e).slice(0, 300) };
      }
    }, name, value);
    if (!out.ok) return res.status(500).json({ error: out.error, hint: out.hint });
    // Ehrlich pruefen statt Erfolg zu behaupten: der neue Stand kommt frisch von WhatsApp
    const applied = out.settings && out.settings[name];
    _logSilent('INFO', `privacy: ${name} → ${value}${applied === value ? '' : ` (WhatsApp meldet ${applied})`}`);
    // Stand der Warnung im Portal sofort nachziehen, nicht erst in 6 Stunden
    if (_lastSelfCheck && !_lastSelfCheck.ok) runSelfCheck().catch(e => dbg('runSelfCheck:', e.message));
    res.json({ success: applied === value, name, value, applied, settings: out.settings });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Die Ausnahmeliste zu "Meine Kontakte, ausser ...". WhatsApp fuehrt sie pro
// Kategorie getrennt; die Typen stehen in WAWebSchemaPrivacyDisallowedList.
const DISALLOWED_TYPES = {
  lastSeen: 'LastSeen',
  about: 'About',
  profilePicture: 'ProfilePicture',
  groupAdd: 'GroupAdd',
};

// GET /api/privacy/disallowed?category=lastSeen — nur lesen
app.get('/api/privacy/disallowed', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const category = String(req.query.category || 'lastSeen');
  const typeName = DISALLOWED_TYPES[category];
  if (!typeName) return res.status(400).json({ error: 'unbekannte Kategorie', allowed: Object.keys(DISALLOWED_TYPES) });
  try {
    const out = await client.pupPage.evaluate(async (typeName) => {
      try {
        const schema = window.require('WAWebSchemaPrivacyDisallowedList');
        const type = schema.PrivacyDisallowedListType[typeName];
        if (type === undefined) {
          return { error: 'Typ nicht gefunden', known: Object.keys(schema.PrivacyDisallowedListType || {}) };
        }
        const util = window.require('WAWebQueryPrivacyDisallowedListUtil');
        const col = window.require('WAWebCollections');
        const result = await util.queryPrivacyDisallowedList(type);
        // Die Liste kommt als LID-Wids. Eine LID ist keine Rufnummer, deshalb hier
        // gleich Name und - wenn bekannt - Rufnummer dazuholen; sonst steht in der
        // Oberflaeche nur eine nichtssagende Zahlenkolonne.
        const entries = ((result && result.users) || []).map((w) => {
          const id = (w && (w._serialized || String(w))) || '';
          const out = { id, name: '', number: '' };
          try {
            const c = col.Contact.get(w) || col.Contact.get(id);
            if (c) {
              out.name = c.name || c.pushname || c.formattedName || c.verifiedName || '';
              // phoneNumber kommt je nach Fassung als Wid oder als '49…@c.us'
              const pn = c.phoneNumber || (c.id && c.id.user);
              if (pn) out.number = String(pn._serialized || pn).split('@')[0].replace(/^\+/, '');
            }
          } catch (e) {}
          if (!out.number) {
            try {
              const pn = window.require('WAWebLidMigrationUtils').toPn(w);
              if (pn) out.number = String(pn._serialized || pn).split('@')[0];
            } catch (e) {}
          }
          return out;
        });
        return {
          type: String(type),
          lidMigrated: util.isPrivacyDisallowedListTypeLidMigrated(),
          status: result && result.status,
          dhash: result && result.dhash,
          count: entries.length,
          entries,
        };
      } catch (e) {
        return { error: String((e && e.message) || e).slice(0, 300) };
      }
    }, typeName);
    if (out.error) return res.status(500).json(out);
    res.json({ category, ...out });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Ausnahmeliste aendern und die Kategorie dabei auf "contact_blacklist" stellen.
// Body: { category, add: [chatId...], remove: [chatId...] }
// WhatsApp pflegt die Liste schrittweise: setPrivacy bekommt nur die Aenderungen
// (users mit action add/remove) plus den dhash des aktuellen Standes. Die
// vollstaendige Liste danach braucht nur die lokale Spiegelung.
app.post('/api/privacy/disallowed', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const category = String(req.body?.category || '');
  const typeName = DISALLOWED_TYPES[category];
  if (!typeName) return res.status(400).json({ error: 'unbekannte Kategorie', allowed: Object.keys(DISALLOWED_TYPES) });
  const clean = (v) => Array.isArray(v) ? [...new Set(v.map(x => String(x || '')).filter(Boolean))].slice(0, 500) : [];
  const add = clean(req.body?.add);
  const remove = clean(req.body?.remove);
  if (!add.length && !remove.length) return res.status(400).json({ error: 'add oder remove erforderlich' });
  try {
    await ensurePrivacyBundles();
    const out = await client.pupPage.evaluate(async (category, typeName, add, remove) => {
      const ser = (w) => { try { return w && (w._serialized || String(w)); } catch (e) { return null; } };
      const setMod = (function findSetter() {
        try { const m = window.require('WAWebSetPrivacyForOneCategoryAction'); if (m) return m; } catch (e) {}
        let reg = null;
        try { const d = window.require('__debug'); reg = d && (d.modulesMap || d.modules); } catch (e) {}
        for (const n of Object.keys(reg || {})) {
          let ex; try { ex = reg[n] && reg[n].exports; } catch (e) { continue; }
          if (!ex && /Privacy.*(Action|Job|Bridge|Api|Utils)$/.test(n)) { try { ex = window.require(n); } catch (e) {} }
          if (ex && typeof ex.setPrivacyForOneCategory === 'function' && typeof ex.privacyWebNameToServerName === 'function') return ex;
        }
        return null;
      })();
      if (!setMod) {
        return { ok: false, error: 'privacy_change_unavailable',
          hint: 'WhatsApp Web hat das noetige Modul entfernt (Umbau) — Ausnahmeliste bearbeiten geht hier gerade nicht, bitte am Handy aendern.' };
      }
      try {
        const schema = window.require('WAWebSchemaPrivacyDisallowedList');
        const type = schema.PrivacyDisallowedListType[typeName];
        const util = window.require('WAWebQueryPrivacyDisallowedListUtil');
        const col = window.require('WAWebCollections');
        const serverName = setMod.privacyWebNameToServerName(category);
        if (!serverName) return { ok: false, error: 'kein Server-Name fuer ' + category };

        // WhatsApp erwartet Wid-Objekte, keine Zeichenketten. Statt selbst eine
        // Wid zu bauen, die vorhandene aus Kontakt oder Chat nehmen.
        const resolve = (id) => {
          try { const c = col.Contact.get(id); if (c && c.id) return c.id; } catch (e) {}
          try { const c = col.Chat.get(id); if (c && c.id) return c.id; } catch (e) {}
          // Kontakt nicht in den Sammlungen: Kennung selbst bauen (dieselbe
          // Fabrik, die die Praesenz-Abfrage schon nutzt)
          try { const w = window.require('WAWebWidFactory').createWid(id); if (w) return w; } catch (e) {}
          return null;
        };
        const unresolved = [];
        const addWids = [], removeWids = [];
        for (const id of add) { const w = resolve(id); if (w) addWids.push(w); else unresolved.push(id); }
        for (const id of remove) { const w = resolve(id); if (w) removeWids.push(w); else unresolved.push(id); }
        if (!addWids.length && !removeWids.length) return { ok: false, error: 'kein Kontakt aufloesbar', unresolved };

        const before = await util.queryPrivacyDisallowedList(type);
        const beforeUsers = (before && before.users) || [];
        const dhash = before && before.dhash;

        // Vollstaendige Liste nach der Aenderung — nur fuer die lokale Spiegelung
        const removeSet = new Set(removeWids.map(ser));
        const addSet = new Set(addWids.map(ser));
        const after = beforeUsers.filter(w => !removeSet.has(ser(w)) && !addSet.has(ser(w))).concat(addWids);

        const users = [
          ...addWids.map(wid => ({ action: 'add', wid })),
          ...removeWids.map(wid => ({ action: 'remove', wid })),
        ];
        await setMod.setPrivacyForOneCategory(
          { name: serverName, value: 'contact_blacklist', users, dhash }, after);

        const afterList = await util.queryPrivacyDisallowedList(type);
        const settings = await window.require('WAWebQueryPrivacySettingsJob').getPrivacy();
        return {
          ok: true,
          unresolved,
          added: addWids.map(ser),
          removed: removeWids.map(ser),
          list: ((afterList && afterList.users) || []).map(ser),
          status: afterList && afterList.status,
          settings,
        };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e).slice(0, 300) };
      }
    }, category, typeName, add, remove);
    if (!out.ok) return res.status(500).json(out);
    _logSilent('INFO', `privacy-list: ${category} +${out.added.length} -${out.removed.length} → ${out.list.length} Eintrag/Eintraege`);
    if (_lastSelfCheck && !_lastSelfCheck.ok) runSelfCheck().catch(e => dbg('runSelfCheck:', e.message));
    res.json({ success: true, category, ...out });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Selbsttest: haelt WhatsApp Web noch, worauf wir bauen? ────────────────────
// Das Add-on greift an mehreren Stellen in die Innereien von WhatsApp Web. Die
// benennt WhatsApp bei Umbauten gern um — dann bricht ein Teil weg, waehrend der
// Rest weiterlaeuft, und man merkt es erst, wenn man die Stelle zufaellig nutzt.
// Der Selbsttest prueft alle diese Stellen auf einmal und meldet, was fehlt.
// Aufgerufen wird dabei nichts — nur nachgesehen, ob es da ist.
const WA_INTERNALS = [
  { mod: 'WAWebCollections',                 need: ['Contact', 'Chat', 'Status'],                        feature: 'Kontakte, Chats, Status' },
  { mod: 'WAWebWidFactory',                  need: ['createWid'],                                        feature: 'Kennungen bauen' },
  { mod: 'WAWebLidMigrationUtils',           need: ['toLid', 'toPn'],                                    feature: 'LID/Rufnummer-Umrechnung' },
  { mod: 'WAWebPresenceCollection',          need: ['PresenceCollection'],                               feature: 'Zuletzt online' },
  { mod: 'WAWebSendPresenceSubscriptionJob', need: ['sendUserPresenceSubscription'],                     feature: 'Zuletzt online' },
  { mod: 'WAWebContactPresenceBridge',       need: ['setPresenceAvailable', 'setPresenceUnavailable'],   feature: 'eigene Verfuegbarkeit' },
  { mod: 'WAWebSendStatusMsgAction',         need: ['sendStatusTextMsgAction', 'sendStatusMediaMsgAction'], feature: 'Status posten' },
  { mod: 'WAWebStatusGatingUtils',           need: [],                                                   feature: 'Status-Schalter des Kontos', optional: true },
  { mod: 'WAWebQueryPrivacySettingsJob',     need: ['getPrivacy'],                                       feature: 'Datenschutz lesen' },
  { mod: 'WAWebSetPrivacyForOneCategoryAction', need: ['privacyWebNameToServerName', 'setPrivacyForOneCategory'], feature: 'Datenschutz aendern', byExports: true },
  { mod: 'WAWebPrivacySettings',             need: ['VISIBILITY', 'ONLINE_VISIBILITY', 'CALL_ADD'],      feature: 'zulaessige Datenschutz-Werte' },
  { mod: 'WAWebSchemaPrivacyDisallowedList', need: ['PrivacyDisallowedListType'],                        feature: 'Ausnahmeliste' },
  { mod: 'WAWebQueryPrivacyDisallowedListUtil', need: ['queryPrivacyDisallowedList', 'isPrivacyDisallowedListTypeLidMigrated'], feature: 'Ausnahmeliste lesen' },
  { mod: 'WAWebStatusPrivacySettingAction',  need: ['getStatusPrivacySetting', 'setStatusPrivacyAllowList', 'setStatusPrivacyDenyList', 'setStatusPrivacyContact'], feature: 'Status-Publikum' },
  { mod: '__debug',                          need: [],                                                   feature: 'Modulliste (Diagnose)', optional: true },
];

// ── Zweite Stufe: sieht das Ergebnis noch aus wie erwartet? ───────────────────
// Ein Modul kann da sein und trotzdem etwas anderes liefern als frueher — genau
// so kam damals die Umstellung von @c.us auf @lid bei den Chats. Deshalb hier
// nicht nur nachsehen, ob es die Funktion gibt, sondern sie lesend aufrufen und
// die Form der Antwort pruefen. Aufgerufen werden ausschliesslich Leser.
const KNOWN_JID_SUFFIXES = ['c.us', 'g.us', 'lid', 'broadcast', 'newsletter', 'bot', 'call', 's.whatsapp.net'];

async function runShapeCheck() {
  if (status !== 'connected' || !client.pupPage) return [];
  const inPage = await client.pupPage.evaluate(async (categories) => {
    const res = [];
    const add = (name, feature, ok, note) => res.push({ name, feature, ok, note });
    const jidOk = (id) => /@(c\.us|lid|g\.us)$/.test(String(id || ''));

    // 1) Datenschutzeinstellungen: erwartete Schluessel und bekannte Werte
    try {
      const cfg = await window.require('WAWebQueryPrivacySettingsJob').getPrivacy();
      if (!cfg || typeof cfg !== 'object') {
        add('privacySettings', 'Datenschutz lesen', false, 'getPrivacy() liefert kein Objekt');
      } else {
        const fehlend = Object.keys(categories).filter(k => cfg[k] === undefined);
        const fremd = [];
        for (const [k, erlaubt] of Object.entries(categories)) {
          const v = cfg[k];
          if (v !== undefined && !erlaubt.includes(v)) fremd.push(k + '=' + v);
        }
        add('privacySettings', 'Datenschutz lesen', fehlend.length === 0 && fremd.length === 0,
          [fehlend.length ? 'fehlende Felder: ' + fehlend.join(', ') : '',
           fremd.length ? 'unbekannte Werte: ' + fremd.join(', ') : ''].filter(Boolean).join(' · '));
      }
    } catch (e) { add('privacySettings', 'Datenschutz lesen', false, String((e && e.message) || e).slice(0, 140)); }

    // 2) Ausnahmeliste: {status, users, dhash} mit Kennungen in bekannter Form
    try {
      const schema = window.require('WAWebSchemaPrivacyDisallowedList');
      const type = schema.PrivacyDisallowedListType.LastSeen;
      const r = await window.require('WAWebQueryPrivacyDisallowedListUtil').queryPrivacyDisallowedList(type);
      if (!r || typeof r !== 'object') {
        add('disallowedList', 'Ausnahmeliste', false, 'Antwort ist kein Objekt');
      } else if (!Array.isArray(r.users)) {
        add('disallowedList', 'Ausnahmeliste', false, 'Feld users fehlt — Antwort hat jetzt: ' + Object.keys(r).join(', '));
      } else {
        const schlecht = r.users.filter(w => !jidOk(w && (w._serialized || String(w)))).length;
        add('disallowedList', 'Ausnahmeliste', schlecht === 0,
          schlecht ? schlecht + ' Eintrag/Eintraege in unbekannter Kennungsform' : '');
      }
    } catch (e) { add('disallowedList', 'Ausnahmeliste', false, String((e && e.message) || e).slice(0, 140)); }

    // 3) Status-Publikum: {setting, allowList, denyList}
    try {
      const cfg = await window.require('WAWebStatusPrivacySettingAction').getStatusPrivacySetting();
      if (!cfg || typeof cfg !== 'object') {
        add('statusPrivacy', 'Status-Publikum', false, 'Antwort ist kein Objekt');
      } else {
        const modus = String(cfg.setting ?? '');
        const listenDa = Array.isArray(cfg.allowList) && Array.isArray(cfg.denyList);
        const modusBekannt = /contact|deny|allow/i.test(modus);
        add('statusPrivacy', 'Status-Publikum', listenDa && modusBekannt,
          [!listenDa ? 'allowList/denyList fehlen — vorhanden: ' + Object.keys(cfg).join(', ') : '',
           !modusBekannt ? 'unbekannter Modus: ' + (modus || '(leer)') : ''].filter(Boolean).join(' · '));
      }
    } catch (e) { add('statusPrivacy', 'Status-Publikum', false, String((e && e.message) || e).slice(0, 140)); }

    return res;
  }, PRIVACY_CATEGORIES);

  // 4) Kennungsformen der eigenen Daten — hier faellt auf, wenn WhatsApp die
  //    Chats auf ein neues Format umstellt, so wie damals von @c.us auf @lid
  const suffixe = {};
  for (const id of chatMap.keys()) {
    const m = String(id).split('@')[1];
    if (m) suffixe[m] = (suffixe[m] || 0) + 1;
  }
  const unbekannt = Object.keys(suffixe).filter(x => !KNOWN_JID_SUFFIXES.includes(x));
  inPage.push({
    name: 'chatIdFormats',
    feature: 'Chat- und Kontaktkennungen',
    ok: unbekannt.length === 0,
    note: unbekannt.length ? 'neue Kennungsform: ' + unbekannt.join(', ') : '',
    detail: suffixe,
  });
  return inPage;
}

const WAWEB_STATE_FILE = '/config/waweb_state.json';
let _lastSelfCheck = null;

async function runSelfCheck() {
  if (status !== 'connected' || !client.pupPage) return null;
  // Nachlade-Module erst holen, sonst meldet der Test sie faelschlich als fehlend
  await ensurePrivacyBundles();
  const result = await client.pupPage.evaluate((specs) => {
    const out = [];
    for (const spec of specs) {
      let mod = null, err = null;
      try { mod = window.require(spec.mod); } catch (e) { err = String((e && e.message) || e).slice(0, 120); }
      // Umbenannte Module ueber ihre Exporte wiederfinden (so sucht sie auch der Schreibpfad)
      if (!mod && spec.byExports) {
        let reg = null;
        try { const d = window.require('__debug'); reg = d && (d.modulesMap || d.modules); } catch (e) {}
        for (const n of Object.keys(reg || {})) {
          let ex; try { ex = reg[n] && reg[n].exports; } catch (e) { continue; }
          if (!ex && /Privacy.*(Action|Job|Bridge|Api|Utils)$/.test(n)) { try { ex = window.require(n); } catch (e) {} }
          if (ex && spec.need.every(k => { try { return typeof ex[k] === 'function'; } catch (e) { return false; } })) { mod = ex; err = null; break; }
        }
      }
      if (!mod) { out.push({ ...spec, ok: false, reason: err ? 'Modul-Fehler: ' + err : 'Modul fehlt' }); continue; }
      const missing = spec.need.filter((k) => {
        try { return mod[k] === undefined || mod[k] === null; } catch (e) { return true; }
      });
      out.push({ ...spec, ok: missing.length === 0, missing });
    }
    return out;
  }, WA_INTERNALS);

  const broken = result.filter(r => !r.ok && !r.optional);
  const degraded = result.filter(r => !r.ok && r.optional);

  // Zweite Stufe nur, wenn die Bausteine ueberhaupt da sind — sonst scheitert
  // sie zwangslaeufig und meldet dasselbe Problem ein zweites Mal
  let shape = [];
  if (!broken.length) {
    try { shape = await runShapeCheck(); }
    catch (e) { dbg('runShapeCheck:', e.message); }
  }
  const changed = shape.filter(r => !r.ok);

  _lastSelfCheck = {
    ts: Date.now(),
    waWeb: waWebVersion,
    lib: WA_VERSION,
    ok: broken.length === 0 && changed.length === 0,
    checked: result.length,
    checkedShape: shape.length,
    broken: broken.map(r => ({ mod: r.mod, feature: r.feature, missing: r.missing, reason: r.reason })),
    degraded: degraded.map(r => ({ mod: r.mod, feature: r.feature, missing: r.missing, reason: r.reason })),
    changed: changed.map(r => ({ name: r.name, feature: r.feature, note: r.note })),
    shape,
  };
  if (broken.length) {
    console.warn(`[WARN] Selbsttest: ${broken.length} von ${result.length} Bausteinen fehlen — `
      + 'WhatsApp Web hat vermutlich umgebaut. Betroffen: '
      + broken.map(r => `${r.feature} (${r.mod}${r.missing && r.missing.length ? ': ' + r.missing.join(', ') : ''})`).join(' | '));
  } else if (changed.length) {
    console.warn('[WARN] Selbsttest: Bausteine sind alle da, aber WhatsApp antwortet anders als erwartet — '
      + changed.map(r => `${r.feature}: ${r.note}`).join(' | '));
  } else {
    console.log(`[INFO] Selbsttest: alle ${result.length} WhatsApp-Web-Bausteine vorhanden`
      + (shape.length ? `, ${shape.length} Antwortformen unveraendert` : '')
      + (degraded.length ? ` (${degraded.length} optionale fehlen)` : ''));
  }
  return _lastSelfCheck;
}

// Eine neue WhatsApp-Web-Fassung ist der Moment, in dem etwas wegbrechen kann —
// deshalb wird sie gemerkt und ein Wechsel deutlich ins Log geschrieben.
function noteWaWebVersion() {
  if (!waWebVersion) return;
  let prev = null;
  try {
    if (existsSync(WAWEB_STATE_FILE)) prev = JSON.parse(fs.readFileSync(WAWEB_STATE_FILE, 'utf8'));
  } catch (e) { dbg('noteWaWebVersion (lesen):', e.message); }
  if (prev && prev.waWeb && prev.waWeb !== waWebVersion) {
    console.log(`[INFO] WhatsApp Web hat sich geaendert: ${prev.waWeb} → ${waWebVersion} `
      + '— der Selbsttest sagt gleich, ob noch alles sitzt');
  }
  try {
    fs.writeFileSync(WAWEB_STATE_FILE, JSON.stringify({ waWeb: waWebVersion, lib: WA_VERSION, seen: Date.now() }));
  } catch (e) { dbg('noteWaWebVersion (schreiben):', e.message); }
}

// Kurz nach dem Start und danach alle sechs Stunden
setTimeout(() => { noteWaWebVersion(); runSelfCheck().catch(e => dbg('runSelfCheck:', e.message)); }, 90000);
setInterval(() => { runSelfCheck().catch(e => dbg('runSelfCheck:', e.message)); }, 6 * 60 * 60 * 1000);

// GET /api/selfcheck        — letztes Ergebnis (oder frisch, wenn noch keins da ist)
// GET /api/selfcheck?run=1  — jetzt pruefen
app.get('/api/selfcheck', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  try {
    const data = (req.query.run === '1' || !_lastSelfCheck) ? await runSelfCheck() : _lastSelfCheck;
    if (!data) return res.status(503).json({ error: 'keine Browser-Seite' });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Publikum der Statusmeldungen ──────────────────────────────────────────────
// Laeuft getrennt von den uebrigen Datenschutzeinstellungen: eigene Module,
// eigene Modi und — anders als bei "Zuletzt online" — wird die Liste immer
// vollstaendig gesetzt, nicht schrittweise.
//   Contact   = alle Kontakte
//   DenyList  = alle Kontakte ausser den genannten
//   AllowList = nur die genannten
app.get('/api/privacy/status', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const wantRaw = req.query.raw === '1';
  try {
    const out = await client.pupPage.evaluate(async (wantRaw) => {
      // Unbekannte Rueckgaben beschreiben statt blind serialisieren: WhatsApp
      // arbeitet mit Wid-Objekten, die Zyklen enthalten koennen.
      const describe = (v, depth) => {
        if (v === null || v === undefined) return v;
        const t = typeof v;
        if (t === 'string' || t === 'number' || t === 'boolean') return v;
        if (t === 'function') return 'fn';
        if (Array.isArray(v)) return depth <= 0 ? '[' + v.length + ' Eintraege]' : v.slice(0, 50).map(x => describe(x, depth - 1));
        const out = {};
        let own = [];
        try { own = Object.keys(v).slice(0, 40); } catch (e) {}
        for (const k of own) {
          try { out[k] = depth <= 0 ? String(v[k]).slice(0, 80) : describe(v[k], depth - 1); }
          catch (e) { out[k] = 'FEHLER'; }
        }
        for (const k of ['_serialized', 'user', 'server']) {
          if (out[k] === undefined && v[k] !== undefined) {
            try { out[k] = String(v[k]).slice(0, 80); } catch (e) {}
          }
        }
        try { out.__str = String(v).slice(0, 120); } catch (e) {}
        return out;
      };
      try {
        const act = window.require('WAWebStatusPrivacySettingAction');
        const col = window.require('WAWebCollections');
        const cfg = await act.getStatusPrivacySetting();
        // Die Rueckgabe ist { setting: 'deny-list' | 'allow-list' | ..., allowList, denyList }.
        // Beide Listen bleiben nebeneinander bestehen, deshalb die zum Modus
        // passende nehmen — sonst zeigt eine liegengebliebene Liste falsche Namen.
        const rawMode = String((cfg && (cfg.setting ?? cfg.type ?? cfg.mode)) ?? '');
        const lowMode = rawMode.toLowerCase();
        let rawList = [], listKey = null;
        if (cfg) {
          if (lowMode.includes('allow') && Array.isArray(cfg.allowList)) { rawList = cfg.allowList; listKey = 'allowList'; }
          else if (lowMode.includes('deny') && Array.isArray(cfg.denyList)) { rawList = cfg.denyList; listKey = 'denyList'; }
          else {
            // Unbekannte Fassung: erstes Feld mit gefuellter Liste
            for (const k of Object.keys(cfg)) {
              if (Array.isArray(cfg[k]) && cfg[k].length) { rawList = cfg[k]; listKey = k; break; }
            }
          }
        }
        const entries = rawList.map((w) => {
          const id = (w && (w._serialized || String(w))) || '';
          const out = { id, name: '', number: '' };
          try {
            const c = col.Contact.get(w) || col.Contact.get(id);
            if (c) {
              out.name = c.name || c.pushname || c.formattedName || c.verifiedName || '';
              const pn = c.phoneNumber || (c.id && c.id.user);
              if (pn) out.number = String(pn._serialized || pn).split('@')[0].replace(/^\+/, '');
            }
          } catch (e) {}
          if (!out.number && id.endsWith('@c.us')) out.number = id.split('@')[0];
          return out;
        });
        // Der Wert des Modus kommt aus einem Enum ('deny-list'), dessen
        // Schreibweise sich aendern kann — deshalb roh mitgeben und grob einordnen
        const raw = rawMode;
        const mode = lowMode.includes('allow') ? 'allow' : lowMode.includes('deny') ? 'deny' : 'contacts';
        const out = { ok: true, mode, raw, listKey, count: entries.length, entries };
        if (wantRaw) { out.cfgKeys = cfg ? Object.keys(cfg) : null; out.cfg = describe(cfg, 4); }
        return out;
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e).slice(0, 300) };
      }
    }, wantRaw);
    if (!out.ok) return res.status(500).json(out);
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/privacy/status — { mode: 'contacts' | 'deny' | 'allow', ids: [...] }
app.post('/api/privacy/status', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const mode = String(req.body?.mode || '');
  if (!['contacts', 'deny', 'allow'].includes(mode)) {
    return res.status(400).json({ error: 'mode muss contacts, deny oder allow sein' });
  }
  const ids = Array.isArray(req.body?.ids)
    ? [...new Set(req.body.ids.map(x => String(x || '')).filter(Boolean))].slice(0, 500) : [];
  if (mode !== 'contacts' && !ids.length) {
    return res.status(400).json({ error: 'ids erforderlich', hint: 'Ohne Kontakte waere die Einstellung wirkungslos.' });
  }
  try {
    const out = await client.pupPage.evaluate(async (mode, ids) => {
      try {
        const act = window.require('WAWebStatusPrivacySettingAction');
        if (mode === 'contacts') {
          await act.setStatusPrivacyContact();
        } else {
          const col = window.require('WAWebCollections');
          // WAWebStatusPrivacyContactsUtils.convertPrivacyListContactsToWids ist mit dem
          // WA-Web-Umbau 2.3000.1047643939 verschwunden — jedes Kontakt-Modell traegt seine
          // Wid aber schon selbst unter .id (wie ueberall sonst im Add-on genutzt), die
          // Umrechnung per Utility war also nur ein Umweg zum gleichen Wert.
          const models = [], unresolved = [];
          for (const id of ids) {
            let m = null;
            try { m = col.Contact.get(id); } catch (e) {}
            if (!m) { try { const ch = col.Chat.get(id); m = ch && ch.contact; } catch (e) {} }
            if (m) models.push(m); else unresolved.push(id);
          }
          if (!models.length) return { ok: false, error: 'kein Kontakt aufloesbar', unresolved };
          const wids = models.map(m => m.id).filter(Boolean);
          if (!wids.length) return { ok: false, error: 'keine WID ermittelbar', unresolved };
          if (mode === 'allow') await act.setStatusPrivacyAllowList(wids);
          else await act.setStatusPrivacyDenyList(wids);
          var _unresolved = unresolved;
        }
        const cfg = await act.getStatusPrivacySetting();
        const raw = String((cfg && (cfg.setting ?? cfg.type ?? cfg.mode)) ?? '');
        const low = raw.toLowerCase();
        return {
          ok: true,
          unresolved: typeof _unresolved === 'undefined' ? [] : _unresolved,
          mode: low.includes('allow') ? 'allow' : low.includes('deny') ? 'deny' : 'contacts',
          raw,
          count: ((cfg && (cfg.list || cfg.wids || cfg.contacts)) || []).length,
        };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e).slice(0, 300) };
      }
    }, mode, ids);
    if (!out.ok) return res.status(500).json(out);
    _logSilent('INFO', `status-privacy: ${mode} (${out.count} Kontakt/e)`);
    res.json({ success: out.mode === mode, ...out });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Der Quelltext einer Aktion steht in der Modulliste als Fabrikfunktion. Nur so
// laesst sich ablesen, welche Parameter z.B. WAWebSetPrivacyForOneCategoryAction
// erwartet — die exportierte Funktion selbst steckt hinter einem Babel-Mantel
// und gibt per toString() nichts her.
// GET /api/privacy/source?module=WAWebSetPrivacyForOneCategoryAction
app.get('/api/privacy/source', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: 'Not connected' });
  if (!client.pupPage) return res.status(503).json({ error: 'keine Browser-Seite' });
  const name = String(req.query.module || '');
  if (!/^[\w.]{3,120}$/.test(name)) return res.status(400).json({ error: 'module erforderlich' });
  const max = Math.min(Math.max(parseInt(req.query.max || '8000', 10) || 8000, 500), 60000);
  try {
    const out = await client.pupPage.evaluate((name, max) => {
      const pick = (obj) => {
        if (!obj || typeof obj !== 'object') return null;
        for (const key of ['modulesMap', 'modules', 'moduleMap', 'map']) {
          if (obj[key] && typeof obj[key] === 'object') return obj[key];
        }
        return null;
      };
      let reg = null;
      try { reg = pick(window.require('__debug')); } catch (e) {}
      if (!reg) { try { reg = pick(window.__debug); } catch (e) {} }
      if (!reg) return { error: 'kein Registry-Modul gefunden' };
      const entry = reg[name];
      if (!entry) return { error: 'Modul nicht in der Liste: ' + name };
      const out = { name, entryType: typeof entry, entryKeys: [] };
      try { out.entryKeys = typeof entry === 'object' ? Object.keys(entry).slice(0, 40) : []; } catch (e) {}
      // Fabrikfunktion suchen: je nach Fassung heisst sie anders
      let factory = typeof entry === 'function' ? entry : null;
      if (!factory) {
        for (const k of ['factory', 'f', 'fn', 'func', 'moduleFactory']) {
          if (entry && typeof entry[k] === 'function') { factory = entry[k]; out.factoryKey = k; break; }
        }
      }
      if (factory) { try { out.source = String(factory).slice(0, max); } catch (e) { out.source = 'FEHLER: ' + String((e && e.message) || e); } }
      // Zusaetzlich die exportierten Felder mit Signatur — manchmal reicht das schon
      try {
        const mod = window.require(name);
        const exp = {};
        for (const k of Object.keys(mod || {}).slice(0, 40)) {
          let v; try { v = mod[k]; } catch (e) { continue; }
          if (typeof v === 'function') {
            const s = String(v);
            exp[k] = 'fn(' + v.length + ') ' + s.replace(/\s+/g, ' ').slice(0, 300);
          } else if (v && typeof v === 'object') {
            try { exp[k] = 'obj ' + JSON.stringify(v).slice(0, 300); } catch (e) { exp[k] = 'obj'; }
          } else exp[k] = typeof v + ' ' + String(v).slice(0, 120);
        }
        out.exports = exp;
      } catch (e) { out.exports = 'FEHLER: ' + String((e && e.message) || e).slice(0, 160); }
      return out;
    }, name, max);
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Die Status-Aktionen liegen in WhatsApp Web hinter einem Babel-Mantel
// (function C(e,t){return b.apply(this,arguments)}), toString() zeigt also nichts.
// Der echte Quelltext steht aber in den geladenen Bundles — die durchsucht diese
// Sonde direkt in der Seite. Damit sieht man, welche Felder der zweite Parameter
// von sendStatusTextMsgAction erwartet, statt es zu raten.
async function probeStatusSource() {
  if (!client.pupPage) return { error: 'keine Browser-Seite' };
  try {
    return await client.pupPage.evaluate(async () => {
      const NEEDLE = 'sendStatusTextMsgAction';
      const deadline = Date.now() + 45000;
      const urls = new Set();
      for (const e of performance.getEntriesByType('resource')) {
        if (e.initiatorType === 'script' || /\.js(\?|$)/.test(e.name)) urls.add(e.name);
      }
      for (const sc of document.scripts) if (sc.src) urls.add(sc.src);

      const sameOrigin = [...urls].filter(u => { try { return new URL(u).origin === location.origin; } catch (e) { return false; } });
      const hits = [];
      let scanned = 0, bytes = 0;
      for (const url of sameOrigin) {
        if (Date.now() > deadline || hits.length >= 3) break;
        let text = '';
        try { const r = await fetch(url); if (!r.ok) continue; text = await r.text(); }
        catch (e) { continue; }
        scanned++; bytes += text.length;
        let from = 0;
        while (hits.length < 3) {
          const i = text.indexOf(NEEDLE, from);
          if (i < 0) break;
          hits.push({ url: url.split('/').pop().slice(0, 80), at: i, snippet: text.slice(Math.max(0, i - 400), i + 1600) });
          from = i + NEEDLE.length;
        }
      }
      return { scannedFiles: scanned, scannedBytes: bytes, candidateFiles: sameOrigin.length, hits };
    });
  } catch (e) {
    return { error: e.message };
  }
}

// whatsapp-web.js ruft beim Status-Versand
// window.require('WAWebStatusGatingUtils').canCheckStatusRankingPosterGating() auf.
// In neueren WhatsApp-Web-Versionen gibt es diese Funktion (oder das ganze Modul)
// nicht mehr, der Versand bricht dann mit "is not a function" ab. Deshalb wird
// window.require fuer genau dieses eine Modul umhuellt und die fehlende Funktion
// ergaenzt. Idempotent — laeuft vor jedem Statusversand, weil ein Reconnect die
// Seite neu laedt und den Shim verwirft.
let _statusShimLogged = false;
let _mediaShimLogged = false;
async function ensureStatusShims() {
  if (!client.pupPage) return;
  try {
    const info = await client.pupPage.evaluate(() => {
      const out = { gatingPatched: false, gatingHad: null, gatingKeys: [], mediaPatched: false, mediaNote: null };

      // ── 1) Fehlende Gating-Funktion ergaenzen ──────────────────────────────
      const MOD = 'WAWebStatusGatingUtils';
      const FN = 'canCheckStatusRankingPosterGating';
      try {
        const m = window.require(MOD);
        out.gatingHad = !!(m && typeof m[FN] === 'function');
        if (m) out.gatingKeys = Object.keys(m);
      } catch (e) { out.gatingHad = false; }
      if (!out.gatingHad) {
        if (!window.__waStatusGatingShim) {
          window.__waStatusGatingShim = true;
          const orig = window.require;
          window.require = function (name) {
            if (name === MOD) {
              let mod = null;
              try { mod = orig.apply(this, arguments); } catch (e) { mod = null; }
              if (!mod || typeof mod[FN] !== 'function') {
                // cannotBeRanked: false entspricht dem Normalfall ohne Gating-Pruefung
                const stub = () => false;
                // Erst am Originalmodul ergaenzen, damit Prototyp und Getter erhalten
                // bleiben; nur wenn das Modul eingefroren ist, eine Kopie zurueckgeben
                if (mod) { try { mod[FN] = stub; if (typeof mod[FN] === 'function') return mod; } catch (e) {} }
                return Object.assign({}, mod || {}, { [FN]: stub });
              }
              return mod;
            }
            return orig.apply(this, arguments);
          };
        }
        out.gatingPatched = true;
      }

      // ── 2) Aufrufform von sendStatusMediaMsgAction geradeziehen ────────────
      // WhatsApp erwartet ein Objekt:
      //   sendStatusMediaMsgAction({ beforeSend, funnelContext, mediaMsgData })
      // und liest daraus mediaMsgData.id. whatsapp-web.js ruft die Aktion aber
      // als (msgModel, mediaUpdate) auf — dann ist mediaMsgData undefiniert und
      // WhatsApp stirbt mit "Cannot read properties of undefined (reading 'id')".
      // Die Huelle erkennt die alte Aufrufform und setzt sie um; ein bereits
      // richtiger Aufruf geht unveraendert durch.
      try {
        const sm = window.require('WAWebSendStatusMsgAction');
        const fn = sm && sm.sendStatusMediaMsgAction;
        if (typeof fn !== 'function') {
          out.mediaNote = 'sendStatusMediaMsgAction fehlt';
        } else if (fn.__waMediaShim) {
          out.mediaPatched = true;
        } else if (fn.length > 1) {
          // Nimmt die Aktion mehr als einen Parameter, passt die alte Form doch
          out.mediaNote = 'nimmt ' + fn.length + ' Parameter — alte Aufrufform passt, nicht angefasst';
        } else {
          const wrapped = function (a, b) {
            if (a && typeof a === 'object' && a.mediaMsgData) return fn.call(this, a);
            // Neuere WhatsApp-Web-Versionen fuehren die id nicht mehr in
            // attributes, sondern nur noch als Getter am Modell; ohne sie
            // stirbt die Aktion mit "Data passed to getter must include an id
            // property (it's how we memoize)"
            let data = (a && a.attributes) || a;
            if (data && !data.id && a && a.id) data = Object.assign({}, data, { id: a.id });
            return fn.call(this, {
              mediaMsgData: data,
              beforeSend: (msgModel) => (typeof b === 'function' ? b(msgModel) : undefined),
            });
          };
          wrapped.__waMediaShim = true;
          try { sm.sendStatusMediaMsgAction = wrapped; } catch (e) {}
          out.mediaPatched = sm.sendStatusMediaMsgAction === wrapped;
          if (!out.mediaPatched) out.mediaNote = 'Modul liess sich nicht aendern';
        }
      } catch (e) {
        out.mediaNote = String((e && e.message) || e);
      }

      return out;
    });

    if (info && info.gatingPatched && !_statusShimLogged) {
      _statusShimLogged = true;
      console.warn('[WARN] WAWebStatusGatingUtils.canCheckStatusRankingPosterGating fehlt in dieser '
        + 'WhatsApp-Web-Version — Ersatzfunktion gesetzt. Vorhandene Modul-Exporte: '
        + ((info.gatingKeys || []).join(', ') || '(keine)'));
    }
    if (info && !_mediaShimLogged) {
      _mediaShimLogged = true;
      if (info.mediaPatched) {
        console.log('[INFO] sendStatusMediaMsgAction: Aufrufform von whatsapp-web.js wird umgesetzt');
      } else if (info.mediaNote) {
        console.warn('[WARN] sendStatusMediaMsgAction nicht angepasst: ' + info.mediaNote);
      }
    }
  } catch (e) {
    console.warn('[WARN] ensureStatusShims:', e.message);
  }
}

// Text-Status direkt ueber die WhatsApp-Aktion posten.
//
// whatsapp-web.js baut fuer Text-Status zwar ein Msg-Modell, uebergibt der Aktion
// aber nur { color, font, text } und wirft deren Rueckgabewert komplett weg. Ein
// abgelehnter Versand kam dadurch als Erfolg zurueck ("kein Status sichtbar").
// Direkt aufgerufen bekommen wir das echte Ergebnis und koennen es melden.
async function sendStatusTextDirect(text, bgHex, font) {
  if (!client.pupPage) return { ok: false, error: 'keine Browser-Seite' };
  return await client.pupPage.evaluate(async (text, bgHex, font) => {
    // Rueckgaben aus der Seite muessen JSON-tauglich sein
    const describe = (v) => {
      if (v === undefined) return { type: 'undefined' };
      if (v === null) return { type: 'null' };
      const type = typeof v;
      if (type !== 'object') return { type, value: String(v).slice(0, 200) };
      const out = { type: 'object', keys: Object.keys(v).slice(0, 30) };
      try { out.json = JSON.stringify(v).slice(0, 500); } catch (e) {}
      return out;
    };
    try {
      const mod = window.require('WAWebSendStatusMsgAction');
      if (!mod || typeof mod.sendStatusTextMsgAction !== 'function') {
        return { ok: false, error: 'sendStatusTextMsgAction fehlt', keys: mod ? Object.keys(mod) : [] };
      }
      // Denselben Chat aufloesen wie die Bibliothek, damit der Status-Thread existiert
      let chatOk = false;
      try {
        const chat = await window.WWebJS.getChat('status@broadcast', { getAsModel: false });
        chatOk = !!chat;
      } catch (e) {}

      let color = 0xff0a5f55;
      try {
        color = window.WWebJS.assertColor(bgHex);
      } catch (e) {
        const n = String(bgHex).replace('#', '');
        color = parseInt((n.length <= 6 ? 'FF' + n.padStart(6, '0') : n), 16);
      }

      const res = await mod.sendStatusTextMsgAction({ color, font, text });
      return { ok: true, chatOk, keys: Object.keys(mod), result: describe(res) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }, text, bgHex, font);
}

// Text-Status posten. fontStyle 0-7 und backgroundColor sind die WhatsApp-eigenen
// Optionen fuer Text-Stories (siehe WWebJS sendStatusTextMsgAction).
app.post('/api/my-status/text', async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) return res.status(400).json({ error: 'text required' });
  const bg = /^#[0-9a-fA-F]{6}$/.test(req.body?.backgroundColor || '') ? req.body.backgroundColor : '#0a5f55';
  const font = Math.min(Math.max(parseInt(req.body?.fontStyle ?? 0, 10) || 0, 0), 7);
  try {
    await ensureStatusShims();
    const direct = await sendStatusTextDirect(text, bg, font);
    dbg(`Text-Status: Aktion meldet ${JSON.stringify(direct)}`);
    if (direct && direct.ok) {
      console.log(`[INFO] Eigener Text-Status gepostet (${text.length} Zeichen, Farbe ${bg}, Font ${font})`);
      return res.json({ success: true, id: null, detail: direct.result || null });
    }
    // Faellt der Direktweg aus (Modul umbenannt o.ae.), den Bibliotheksweg versuchen
    console.warn('[WARN] Text-Status direkt fehlgeschlagen (%s) — versuche whatsapp-web.js', (direct && direct.error) || 'unbekannt');
    const result = await client.sendMessage(STATUS_BROADCAST_JID, text, {
      sendSeen: false,
      extra: { backgroundColor: bg, fontStyle: font },
    });
    if (!result) throw new Error((direct && direct.error) || 'sendMessage returned no result');
    if (result.__logged !== undefined) result.__logged = true;
    console.log(`[INFO] Eigener Text-Status gepostet (${text.length} Zeichen, Farbe ${bg}, Font ${font})`);
    res.json({ success: true, id: result.id?._serialized || null });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Bild-/Video-Status ueber WhatsApps eigenen Versandweg posten, so wie die
// Web-Oberflaeche: MediaPrep.sendToChat() baut die Nachrichtendaten selbst und
// ruft sendStatusMediaMsgAction in der passenden Form auf. whatsapp-web.js baut
// dagegen ein eigenes Msg-Modell, an dem WhatsApps Getter seit Oktober 2026 mit
// "Data passed to getter must include an id property" scheitern (getAsMms).
// stage sagt, wie weit es kam: nur vor 'send' darf der Bibliotheksweg folgen.
async function sendStatusMediaDirect(b64, mime, filename, caption) {
  if (!client.pupPage) return { ok: false, stage: 'page', error: 'keine Browser-Seite' };
  return await client.pupPage.evaluate(async (b64, mime, filename, caption) => {
    let stage = 'prep';
    try {
      const file = window.WWebJS.mediaInfoToFile({ data: b64, mimetype: mime, filename });
      const OpaqueData = window.require('WAWebMediaOpaqueData');
      const opaque = await OpaqueData.createFromData(file, file.type);
      const prep = window.require('WAWebPrepRawMedia').prepRawMedia(opaque, {});
      if (!prep || typeof prep.sendToChat !== 'function') return { ok: false, stage, error: 'MediaPrep.sendToChat fehlt' };
      await prep.waitForPrep();
      stage = 'chat';
      const chat = await window.WWebJS.getChat('status@broadcast', { getAsModel: false });
      if (!chat) return { ok: false, stage, error: 'Status-Chat nicht gefunden' };
      stage = 'send';
      const res = await prep.sendToChat({ chat, options: caption ? { caption } : {} });
      const OK = window.require('WAWebSendMsgResultAction').SendMsgResult.OK;
      const result = res && res.messageSendResult;
      if (result !== OK) return { ok: false, stage, error: 'messageSendResult ' + String(result) };
      const id = res.msg && res.msg.id ? String(res.msg.id._serialized || res.msg.id) : null;
      return { ok: true, stage, id };
    } catch (e) {
      return { ok: false, stage, error: String((e && (e.stack || e.message)) || e).slice(0, 2000) };
    }
  }, b64, mime, filename || 'status', caption || '');
}

// Bild-/Video-Status posten (optional mit Bildunterschrift)
app.post('/api/my-status/media', upload.single('file'), async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  const caption = typeof req.body?.caption === 'string' ? req.body.caption : '';
  let buffer = req.file?.buffer, mime = req.file?.mimetype, origName = req.file?.originalname;
  // Alternativ ein bereits gespeichertes Vorlagenbild verwenden
  if (!buffer && req.body?.templateFile) {
    const fp = templateMediaPath(req.body.templateFile);
    if (!fp || !existsSync(fp)) return res.status(400).json({ error: 'template media not found' });
    buffer = fs.readFileSync(fp);
    const ext = req.body.templateFile.split('.').pop().toLowerCase();
    mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'mp4' ? 'video/mp4' : 'image/jpeg';
    origName = req.body.templateFile;
  }
  if (!buffer) return res.status(400).json({ error: 'file required' });
  if (!/^(image|video)\//.test(mime || '')) return res.status(400).json({ error: 'only image or video allowed' });
  try {
    await ensureStatusShims();
    const direct = await sendStatusMediaDirect(buffer.toString('base64'), mime, origName, caption);
    dbg(`Medien-Status: Direktweg meldet ${JSON.stringify(direct)}`);
    if (direct.ok) {
      console.log(`[INFO] Eigener Medien-Status gepostet (${mime}, ${Math.round(buffer.length / 1024)} KB)`);
      return res.json({ success: true, id: direct.id || null });
    }
    // Ist der Versand schon losgelaufen, nicht noch einmal ueber die Bibliothek
    // schicken — sonst steht der Status womoeglich doppelt da
    if (direct.stage === 'send') throw new Error(direct.error || 'Status-Versand abgelehnt');
    console.warn('[WARN] Medien-Status direkt nicht moeglich (%s: %s) — versuche whatsapp-web.js',
      direct.stage || '?', direct.error || 'unbekannt');
    const media = new MessageMedia(mime, buffer.toString('base64'), origName);
    const result = await client.sendMessage(STATUS_BROADCAST_JID, media, {
      sendSeen: false,
      ...(caption ? { caption } : {}),
    });
    if (!result) throw new Error('sendMessage returned no result — Medientyp fuer Status nicht unterstuetzt?');
    console.log(`[INFO] Eigener Medien-Status gepostet (${mime}, ${Math.round(buffer.length / 1024)} KB)`);
    res.json({ success: true, id: result.id?._serialized || null });
  } catch (e) {
    // Voller Stack: die Bundle-Zeilen darin zeigen, welche WhatsApp-Funktion scheitert
    console.error('[ERROR] Medien-Status fehlgeschlagen: %s', String(e?.stack || e?.message || e).slice(0, 4000));
    res.status(500).json({ error: e.message });
  }
});

// Eigenen Status wieder zurueckziehen
app.post('/api/my-status/revoke', deleteRateLimit, async (req, res) => {
  if (status !== 'connected') return res.status(503).json({ error: `Not connected (status: ${status})` });
  const id = typeof req.body?.id === 'string' ? req.body.id : '';
  if (!id) return res.status(400).json({ error: 'id required' });
  try {
    await client.revokeStatusMessage(id);
    console.log(`[INFO] Eigener Status ${id} zurueckgezogen`);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// ── Status-Vorlagen ───────────────────────────────────────────────────────────

app.get('/api/status-templates', (req, res) => {
  res.json({ templates: statusTemplates });
});

app.post('/api/status-templates', upload.single('file'), (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  if (!name) return res.status(400).json({ error: 'name required' });
  const id = String(req.body?.id || '').trim();
  const existing = id ? statusTemplates.find(t => t.id === id) : null;
  if (id && !existing) return res.status(404).json({ error: 'template not found' });
  if (!existing && statusTemplates.length >= 100) return res.status(400).json({ error: 'too many templates' });

  const tpl = existing || { id: 'tpl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), createdAt: Date.now() };
  tpl.name = name;
  tpl.text = String(req.body?.text || '').slice(0, 700);
  tpl.backgroundColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.backgroundColor || '') ? req.body.backgroundColor : '#0a5f55';
  tpl.fontStyle = Math.min(Math.max(parseInt(req.body?.fontStyle ?? 0, 10) || 0, 0), 7);
  tpl.updatedAt = Date.now();

  if (req.file) {
    if (!/^(image|video)\//.test(req.file.mimetype || '')) return res.status(400).json({ error: 'only image or video allowed' });
    if (req.file.size > 16 * 1024 * 1024) return res.status(400).json({ error: 'file too large (max 16 MB)' });
    const ext = req.file.mimetype === 'image/png' ? 'png'
      : req.file.mimetype === 'image/webp' ? 'webp'
      : req.file.mimetype.startsWith('video/') ? 'mp4' : 'jpg';
    const fname = `${tpl.id}_${Date.now().toString(36)}.${ext}`;
    const fp = templateMediaPath(fname);
    if (!fp) return res.status(400).json({ error: 'invalid path' });
    try {
      fs.writeFileSync(fp, req.file.buffer);
      const old = tpl.mediaFile ? templateMediaPath(tpl.mediaFile) : null;
      if (old && old !== fp) { try { fs.unlinkSync(old); } catch (e) {} }
      tpl.mediaFile = fname;
      tpl.mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'photo';
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  } else if (req.body?.removeMedia === '1' && tpl.mediaFile) {
    const old = templateMediaPath(tpl.mediaFile);
    if (old) { try { fs.unlinkSync(old); } catch (e) {} }
    tpl.mediaFile = null;
    tpl.mediaType = null;
  }

  if (!existing) statusTemplates.push(tpl);
  saveStatusTemplates();
  res.json({ success: true, template: tpl });
});

app.post('/api/status-templates/:id/delete', deleteRateLimit, (req, res) => {
  const idx = statusTemplates.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'template not found' });
  const [tpl] = statusTemplates.splice(idx, 1);
  if (tpl.mediaFile) {
    const fp = templateMediaPath(tpl.mediaFile);
    if (fp) { try { fs.unlinkSync(fp); } catch (e) {} }
  }
  saveStatusTemplates();
  res.json({ success: true });
});

app.get('/api/status-template-media/:filename', (req, res) => {
  const fp = templateMediaPath(req.params.filename);
  if (!fp || !existsSync(fp)) return res.status(404).end();
  const ext = req.params.filename.split('.').pop().toLowerCase();
  res.setHeader('Content-Type', ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'mp4' ? 'video/mp4' : 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(fp);
});

const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;
app.get('/api/status-archive/:chatId', (req, res) => {
  const entries = statusArchiveByChatId.get(req.params.chatId) || [];
  // Nur wirklich abgelaufene Status zeigen — sonst doppelt mit der Live-Sektion
  const msgs = entries
    .filter(m => Date.now() - m.timestamp >= STATUS_EXPIRY_MS)
    .sort((a, b) => b.timestamp - a.timestamp);
  res.json({ msgs });
});

app.get('/api/status-archive/:chatId/export', async (req, res) => {
  const chatId = req.params.chatId;
  const xl = ['de', 'en', 'es'].includes(req.query.lang) ? req.query.lang : 'de';
  const isEn = xl === 'en', isEs = xl === 'es';
  const loc = isEs ? 'es-ES' : isEn ? 'en-GB' : 'de-DE';
  const contactName = await resolveArchiveName(chatId);
  const entries = [...(statusArchiveByChatId.get(chatId) || [])].sort((a, b) => a.timestamp - b.timestamp);
  const escH = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const exportDate = new Date().toLocaleString(loc, { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  const exportedLabel = isEs ? 'Exportado el' : isEn ? 'Exported on' : 'Exportiert am';
  const countLabel = isEs ? 'estado(s)' : isEn ? 'status update(s)' : 'Statusmeldung(en)';
  const safeContactName = contactName.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40);
  const fname = `status_archiv_${safeContactName}_${new Date().toISOString().slice(0,10)}.zip`;

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (e) => { console.error('[ERROR] status-archive export:', e.message); res.end(); });
  archive.pipe(res);

  const itemsHtml = entries.map((m, i) => {
    const d = new Date(m.timestamp);
    const time = d.toLocaleString(loc, { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
    let content = '';
    if (m.mediaFile) {
      const fp = path.resolve(MEDIA_DIR, m.mediaFile);
      if (fp.startsWith(path.resolve(MEDIA_DIR) + path.sep) && fs.existsSync(fp)) {
        const ext = m.mediaFile.split('.').pop().toLowerCase();
        const num = String(i + 1).padStart(3, '0');
        const ts = d.toISOString().slice(0,16).replace(/[-:T]/g,'');
        const outName = `${num}_${ts}.${ext}`;
        archive.file(fp, { name: outName });
        content = m.type === 'photo'
          ? `<img src="${outName}" style="max-width:280px;max-height:360px;border-radius:8px;display:block;">`
          : `<video controls style="max-width:280px;max-height:360px;border-radius:8px;display:block;" src="${outName}"></video>`;
      } else {
        content = `<span style="opacity:0.6">${m.type === 'video' ? '📹' : '📷'} ${isEs ? '(el archivo ya no está disponible)' : isEn ? '(file no longer available)' : '(Datei nicht mehr vorhanden)'}</span>`;
      }
    }
    if (m.body) content += `<div style="margin-top:6px">${escH(m.body).replace(/\n/g,'<br>')}</div>`;
    if (!content) content = `<span style="opacity:0.5">${isEs ? '(vacío)' : isEn ? '(empty)' : '(leer)'}</span>`;
    return `<div class="item"><div class="time">${escH(time)}</div>${content}</div>`;
  }).join('\n');
  const html = `<!DOCTYPE html><html lang="${xl}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${isEn?'Status archive':'Status-Archiv'}: ${escH(contactName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#111b21;color:#e9edef;min-height:100vh;padding:20px}h1{text-align:center;font-size:18px;padding:12px 0 4px}.export-info{text-align:center;font-size:12px;color:#8696a0;margin-bottom:20px}.items{max-width:700px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.item{background:rgba(255,255,255,0.05);border-radius:10px;padding:10px;font-size:14px;word-break:break-word}.time{font-size:11px;color:#8696a0;margin-bottom:6px}</style></head><body><h1>${escH(contactName)}</h1><p class="export-info">${exportedLabel} ${exportDate} &bull; ${entries.length} ${countLabel}</p><div class="items">${itemsHtml}</div></body></html>`;
  archive.append(html, { name: 'archiv.html' });
  archive.finalize();
});

// Kontaktname fuer Archiv-Ansichten. chatMap kennt nur Kontakte mit echtem Chat —
// wer nur Status postet (oder wo der Chat laengst geloescht ist), stand sonst als
// nackte Nummer da. Deshalb Fallback ueber das Adressbuch von WhatsApp Web.
const archiveNameCache = new Map(); // chatId -> aufgeloester Name
async function resolveArchiveName(chatId) {
  const cached = archiveNameCache.get(chatId);
  if (cached) return cached;
  const chat = chatMap.get(chatId);
  if (chat && chat.name && chat.name !== chatId) {
    archiveNameCache.set(chatId, chat.name);
    return chat.name;
  }
  const fallback = chatId.split('@')[0];
  if (status !== 'connected') return fallback; // nicht cachen — spaeter erneut versuchen
  try {
    const contact = await client.getContactById(chatId);
    const name = contact.name || contact.shortName || contact.pushname || '';
    if (!name) return fallback;
    archiveNameCache.set(chatId, name);
    return name;
  } catch(e) {
    dbg(`resolveArchiveName(${chatId}): ${e.message}`);
    return fallback;
  }
}

// Pfad einer Archiv-Mediendatei, oder null wenn der Name aus MEDIA_DIR ausbricht
function archiveMediaPath(mediaFile) {
  if (!mediaFile) return null;
  const fp = path.resolve(MEDIA_DIR, mediaFile);
  return fp.startsWith(path.resolve(MEDIA_DIR) + path.sep) ? fp : null;
}

// Loescht Archiv + zugehoerige Mediendateien eines Kontakts, meldet Freigewordenes zurueck
function clearArchiveForChat(chatId) {
  const entries = statusArchiveByChatId.get(chatId) || [];
  let files = 0, bytes = 0;
  for (const e of entries) {
    const fp = archiveMediaPath(e.mediaFile);
    if (fp) {
      try { bytes += fs.statSync(fp).size; fs.unlinkSync(fp); files++; } catch(err) {}
    }
    archiveSeenIds.delete(e.id);
  }
  statusArchiveByChatId.delete(chatId);
  return { entries: entries.length, files, bytes };
}

app.post('/api/status-archive/:chatId/clear', (req, res) => {
  const freed = clearArchiveForChat(req.params.chatId);
  saveStatusArchive();
  _archiveOverviewCache = null;
  res.json({ success: true, ...freed });
});

// Entfernt nur Einträge mit fehlendem/kaputtem Medium (kein mediaFile oder Datei nicht
// mehr auf Platte) — Einträge mit Bildunterschrift werden dabei zu reinen Text-Einträgen
// statt komplett gelöscht zu werden. Im Gegensatz zu /clear bleibt der restliche Verlauf erhalten.
app.post('/api/status-archive/:chatId/cleanup', (req, res) => {
  const chatId = req.params.chatId;
  const entries = statusArchiveByChatId.get(chatId) || [];
  let removed = 0, converted = 0;
  const kept = entries.filter(e => {
    if (e.type !== 'photo' && e.type !== 'video') return true;
    const fp = e.mediaFile ? path.resolve(MEDIA_DIR, e.mediaFile) : null;
    const valid = fp && fp.startsWith(path.resolve(MEDIA_DIR) + path.sep) && fs.existsSync(fp);
    if (valid) return true;
    if (e.body) { e.type = 'text'; e.mediaFile = null; converted++; return true; }
    removed++;
    return false;
  });
  statusArchiveByChatId.set(chatId, kept);
  saveStatusArchive();
  _archiveOverviewCache = null;
  res.json({ success: true, removed, converted });
});

// ── Archiv-Gesamtuebersicht ───────────────────────────────────────────────────
// Speicherbedarf je Kontakt an einer Stelle, damit man nicht jeden Kontakt
// einzeln oeffnen muss. Der Scan macht ein statSync pro Mediendatei — kurz
// cachen, damit wiederholtes Oeffnen den Event-Loop nicht blockiert.
let _archiveOverviewCache = null;
const ARCHIVE_OVERVIEW_CACHE_MS = 10000;

async function buildArchiveOverview() {
  const now = Date.now();
  const contacts = [];
  let totalBytes = 0, totalEntries = 0, totalMissing = 0;
  for (const [chatId, entries] of statusArchiveByChatId.entries()) {
    if (!entries.length) continue;
    let bytes = 0, media = 0, missing = 0, expired = 0, oldest = 0, newest = 0;
    for (const e of entries) {
      const ts = e.timestamp || 0;
      if (ts && (!oldest || ts < oldest)) oldest = ts;
      if (ts > newest) newest = ts;
      if (now - ts >= STATUS_EXPIRY_MS) expired++;
      if (e.type !== 'photo' && e.type !== 'video') continue;
      media++;
      const fp = archiveMediaPath(e.mediaFile);
      let size = 0;
      if (fp) { try { size = fs.statSync(fp).size; } catch(err) { size = 0; } }
      if (size) bytes += size; else missing++;
    }
    contacts.push({
      chatId,
      name: chatId.split('@')[0],
      count: entries.length,
      expired,
      media,
      missing,
      bytes,
      oldest,
      newest,
    });
    totalBytes += bytes;
    totalEntries += entries.length;
    totalMissing += missing;
  }
  await Promise.all(contacts.map(async c => { c.name = await resolveArchiveName(c.chatId); }));
  contacts.sort((a, b) => b.bytes - a.bytes || b.count - a.count);
  return { contacts, totalBytes, totalEntries, totalMissing, totalContacts: contacts.length };
}

app.get('/api/status-archive-overview', async (req, res) => {
  if (_archiveOverviewCache && Date.now() - _archiveOverviewCache.ts < ARCHIVE_OVERVIEW_CACHE_MS) {
    return res.json(_archiveOverviewCache.data);
  }
  try {
    const data = await buildArchiveOverview();
    _archiveOverviewCache = { ts: Date.now(), data };
    res.json(data);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// Leert die Archive mehrerer Kontakte auf einmal (ohne chatIds: alle)
app.post('/api/status-archive-clear-bulk', (req, res) => {
  const ids = Array.isArray(req.body?.chatIds) && req.body.chatIds.length
    ? req.body.chatIds.filter(id => statusArchiveByChatId.has(id))
    : [...statusArchiveByChatId.keys()];
  let files = 0, bytes = 0, entries = 0;
  for (const chatId of ids) {
    const freed = clearArchiveForChat(chatId);
    files += freed.files; bytes += freed.bytes; entries += freed.entries;
  }
  saveStatusArchive();
  _archiveOverviewCache = null;
  console.log(`[INFO] Status-Archiv geleert: ${ids.length} Kontakt(e), ${entries} Eintrag/Eintraege, ${(bytes/1024/1024).toFixed(1)} MB`);
  res.json({ success: true, contacts: ids.length, entries, files, bytes });
});

// ── Web UI ────────────────────────────────────────────────────────────────────
const _SVG = {
  moon:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  sun:        '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  disk:       '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;flex-shrink:0"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  imageOn:    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
  imageOff:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  archive:    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><line x1="10" y1="12" x2="14" y2="12"/></svg>',
  trash:      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  bell:       '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  bellOn:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0" fill="none"/></svg>',
  volume:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volumeOff:  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  imageSlash: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="4.5" y1="19.5" x2="19.5" y2="4.5"/></svg>',
  chevUp:     '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
  chevDown:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevLeft:   '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  download:   '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  x:          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  smile:      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  paperclip:  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
  pin:        '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  doc:        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  chat:       '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
  search:     '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  send:       '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"/><path d="M6 12h16"/></svg>',
  wifiOff:    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/></svg>',
  eraser:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>',
  trashSm:    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  ban:        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
  camera:     '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
  video:      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>',
  users:      '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  check:      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  checks:     '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
  mapPin:     '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>',
};

app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`<!DOCTYPE html>
<html lang="de" class="${DARK_MODE ? 'dark' : 'light'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>WhatsApp</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #111b21; color: #e9edef;
      height: var(--app-height, 100dvh); display: flex; flex-direction: column; overflow: hidden;
    }

    /* Top bar */
    .topbar {
      background: #202c33; padding: 0 16px;
      display: flex; align-items: center; gap: 8px;
      border-bottom: 1px solid #2a3942; flex-shrink: 0; height: 56px;
    }
    .topbar h1 { font-size: 16px; font-weight: 600; flex: 1; }
    .status-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .status-dot.connected { background: #00a884; }
    .status-dot.waiting   { background: #f0a500; }
    .status-dot.error, .status-dot.disconnected { background: #f15c5c; }
    .status-dot.initializing { background: #8696a0; }
    .storage-info { font-size: 12px; color: #8696a0; white-space: nowrap; }

    /* Icon-Knöpfe in Topbar und Chat-Kopf: ein gemeinsamer Stil */
    .scroll-btn, .photo-toggle-btn, .logout-btn, #topbar-back, #theme-btn, #chat-media-btn, #chat-mute-btn, #online-watch-btn, #msg-search-btn, #export-btn, #spam-delete-btn, #delete-mode-btn {
      background: none; border: none; color: #aebac1; opacity: 1;
      width: 32px; height: 32px; padding: 0; border-radius: 8px; flex-shrink: 0;
      cursor: pointer; line-height: 1; display: inline-flex; align-items: center; justify-content: center;
      transition: color 0.15s ease, background-color 0.15s ease;
    }
    .scroll-btn:hover, .photo-toggle-btn:hover, .logout-btn:hover, #topbar-back:hover, #theme-btn:hover, #chat-media-btn:hover, #chat-mute-btn:hover, #online-watch-btn:hover, #msg-search-btn:hover, #export-btn:hover, #spam-delete-btn:hover, #delete-mode-btn:hover { background: rgba(134,150,160,0.16); color: #e9edef; }
    .scroll-btn:focus-visible, .photo-toggle-btn:focus-visible, .logout-btn:focus-visible, #topbar-back:focus-visible, #theme-btn:focus-visible, #chat-media-btn:focus-visible, #chat-mute-btn:focus-visible, #online-watch-btn:focus-visible, #msg-search-btn:focus-visible, #export-btn:focus-visible, #spam-delete-btn:focus-visible, #delete-mode-btn:focus-visible { outline: 2px solid #00a884; outline-offset: 1px; }
    .photo-toggle-btn.active, #msg-search-btn.active, #online-watch-btn.on { color: #00a884; background: rgba(0,168,132,0.14); }
    #chat-media-btn.off, #chat-mute-btn.on { color: #f0a500; background: rgba(240,165,0,0.12); }
    .logout-btn:hover, #spam-delete-btn:hover, #delete-mode-btn:hover, #delete-mode-btn.active { color: #f15c5c; background: rgba(241,92,92,0.12); }
    #spam-delete-btn:disabled { opacity: 0.4; cursor: default; background: none; }
    #topbar-back, #chat-mute-btn, #online-watch-btn { display: none; }
    #msg-search-btn { margin-left: auto; }
    #lang-btn { width: auto; padding: 0 8px; font-size: 13px; font-weight: 500; }
    html.light .topbar :is(.scroll-btn, .photo-toggle-btn, .logout-btn, #topbar-back, #theme-btn),
    html.light #chat-header :is(#chat-media-btn, #chat-mute-btn, #online-watch-btn, #msg-search-btn, #export-btn, #spam-delete-btn, #delete-mode-btn) { color: rgba(255,255,255,0.82); }
    html.light .topbar :is(.scroll-btn, .photo-toggle-btn, .logout-btn, #topbar-back, #theme-btn):hover,
    html.light #chat-header :is(#chat-media-btn, #chat-mute-btn, #online-watch-btn, #msg-search-btn, #export-btn, #spam-delete-btn, #delete-mode-btn):hover { color: #fff; background: rgba(255,255,255,0.14); }
    html.light .photo-toggle-btn.active, html.light #msg-search-btn.active, html.light #online-watch-btn.on { color: #fff; background: rgba(255,255,255,0.22); }
    html.light #chat-media-btn.off, html.light #chat-mute-btn.on { color: #ffd27a; background: rgba(255,255,255,0.14); }
    html.light .logout-btn:hover, html.light #spam-delete-btn:hover, html.light #delete-mode-btn:hover, html.light #delete-mode-btn.active { color: #ffd0d0; background: rgba(255,255,255,0.14); }
    .photo-placeholder { display: none; }
    body.hide-photos .msg-img, body.chat-media-off .msg-img { display: none !important; }
    body.hide-photos .photo-placeholder, body.chat-media-off .photo-placeholder { display: inline; }
    body.hide-photos video, body.chat-media-off video { display: none !important; }
    body.hide-photos .wa-video-placeholder, body.chat-media-off .wa-video-placeholder { display: none !important; }
    .chat-item.muted .chat-name, .chat-item.muted .chat-preview { opacity: 0.55; }
    .chat-item.muted .avatar { opacity: 0.6; }
    .chat-muted-icon { display: inline-flex; color: #8696a0; opacity: 0.8; }
    .chat-muted-icon svg { width: 13px; height: 13px; }
    .unread-badge.muted, html.light .unread-badge.muted { background: #667781; color: #fff; }
    .chat-list-muted-sep { padding: 16px 16px 8px; font-size: 12px; font-weight: 500; color: #8696a0; display: flex; align-items: center; gap: 6px; }
    .chat-list-muted-sep svg { width: 12px; height: 12px; }

    /* Main two-panel layout */
    #main { flex: 1; display: flex; overflow: hidden; }

    /* ── Sidebar ── */
    #sidebar {
      width: 340px; min-width: 260px;
      display: flex; flex-direction: column;
      border-right: 1px solid #2a3942; flex-shrink: 0;
    }
    #sidebar-header {
      padding: 8px 12px; background: #202c33;
      border-bottom: 1px solid #2a3942; flex-shrink: 0;
    }
    #chat-filter { display:flex; background:#202c33; border-bottom:1px solid #2a3942; padding:4px 8px; gap:4px; flex-shrink:0; }
    .filter-tab { flex:1; background:none; border:none; border-radius:16px; padding:5px 6px; font-size:12px; color:#8696a0; cursor:pointer; transition:background 0.12s,color 0.12s; white-space:nowrap; }
    .filter-tab:hover { background:rgba(134,150,160,0.15); color:#e9edef; }
    .filter-tab.active { background:#2a3942; color:#e9edef; font-weight:500; }
    html.light #chat-filter { background:#f0f2f5; border-color:#e0e0e0; }
    html.light .filter-tab { color:#999; }
    html.light .filter-tab:hover { background:rgba(0,0,0,0.06); color:#111; }
    html.light .filter-tab.active { background:#e0e0e0; color:#111; }
    .contact-list-foot { padding:10px 12px; text-align:center; }
    .contact-list-foot button { background:none; border:none; color:#8696a0; font-size:12px; cursor:pointer; padding:4px 8px; border-radius:8px; }
    .contact-list-foot button:hover { background:rgba(134,150,160,0.15); }
    .chat-item .chat-preview.no-chat { opacity:0.75; }
    .avatar.group-avatar { background:#3b4a54 !important; color:#aebac1; }
    html.light .avatar.group-avatar { background:#dfe5e7 !important; color:#54656f; }
    #load-older { display: block; width: calc(100% - 24px); margin: 6px 12px 10px; padding: 8px;
      border: none; border-radius: 8px; font: inherit; font-size: 13px; cursor: pointer; }
    html.dark #load-older { background: rgba(255,255,255,0.07); color: #e9edef; }
    html.light #load-older { background: rgba(0,0,0,0.05); color: #111; }
    #load-older:hover { outline: 1px solid #00a884; }
    #load-older:disabled { opacity: 0.6; cursor: default; outline: none; }
    #search-wrap { position: relative; width: 100%; }
    #search {
      width: 100%; background: #2a3942; border: none; border-radius: 8px;
      padding: 8px 32px 8px 40px; color: #e9edef; font-size: 14px; outline: none; height: 36px;
    }
    #search::placeholder { color: #8696a0; }
    #search-ico { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #8696a0; display: flex; pointer-events: none; }
    #search-clear {
      display: none; position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
      background: none; border: none; color: #8696a0; cursor: pointer;
      line-height: 1; padding: 4px; border-radius: 50%; align-items: center; justify-content: center;
    }
    #search-clear:hover { color: #e9edef; background: rgba(255,255,255,0.1); }
    #search-clear.show { display: inline-flex; }
    html.light #search-clear:hover { color: #111; background: rgba(0,0,0,0.08); }
    #chat-list { flex: 1; overflow-y: auto; }
    #chat-list::-webkit-scrollbar { width: 5px; }
    #chat-list::-webkit-scrollbar-thumb { background: #2a3942; border-radius: 4px; }
    .chat-item {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 16px; cursor: pointer;
      border-bottom: 1px solid #1e2b32; transition: background-color 0.15s ease;
    }
    .chat-item:hover { background: #202c33; }
    .chat-item.active { background: #2a3942; }
    .avatar {
      width: 46px; height: 46px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      font-size: 16px; font-weight: 500; color: #fff; user-select: none;
      position: relative; overflow: hidden;
    }
    .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
    .avatar.has-status { box-shadow: 0 0 0 2px #00a884; }
    .avatar.blocked::after, .contact-modal-pic.blocked::after {
      content: ''; position: absolute; inset: 0;
      background: rgba(0,0,0,0.6) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23e9edef' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect width='18' height='11' x='3' y='11' rx='2'/%3E%3Cpath d='M7 11V7a5 5 0 0 1 10 0v4'/%3E%3C/svg%3E") center / 20px no-repeat;
    }
    .contact-modal-pic.blocked::after { background-size: 40px; }
    #contact-modal { display: none; position: fixed; inset: 0; z-index: 450; background: rgba(0,0,0,0.65); align-items: center; justify-content: center; }
    #contact-modal.open { display: flex; }
    .contact-modal-box { border-radius: 16px; padding: 24px; max-width: 320px; width: 90%; display: flex; flex-direction: column; align-items: center; gap: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    html.dark .contact-modal-box { background: #202c33; }
    html.light .contact-modal-box { background: #fff; }
    .contact-modal-pic { position: relative; width: 96px; height: 96px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; font-size: 36px; font-weight: 500; color: #fff; flex-shrink: 0; margin-bottom: 4px; }
    .contact-modal-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .contact-modal-name { font-size: 18px; font-weight: 500; text-align: center; }
    html.dark .contact-modal-name { color: #e9edef; }
    html.light .contact-modal-name { color: #111; }
    .contact-modal-pushname { font-size: 13px; color: #8696a0; }
    .contact-modal-number { font-size: 14px; color: #00a884; font-weight: 500; }
    .contact-modal-about { font-size: 13px; color: #8696a0; text-align: center; max-width: 260px; word-break: break-word; }
    .contact-modal-presence { font-size: 12px; color: #8696a0; min-height: 16px; }
    .contact-modal-stats { display: none; font-size: 12px; color: #8696a0; text-align: center; line-height: 1.6; }
    .contact-modal-stats.has-items { display: block; }
    .contact-modal-stats b { color: #00a884; font-weight: 600; }
    .contact-modal-devices { display: none; font-size: 12px; color: #8696a0; }
    .contact-modal-devices.show { display: block; }
    .contact-modal-groups { display: none; width: 100%; flex-direction: column; gap: 4px; max-height: 150px; overflow-y: auto; }
    .contact-modal-groups.show { display: flex; }
    .contact-modal-groups .cg-label { font-size: 12px; font-weight: 600; opacity: 0.6; }
    .contact-modal-groups button { text-align: left; background: none; border: none; color: inherit; font: inherit;
      font-size: 13px; padding: 5px 8px; border-radius: 8px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    html.dark .contact-modal-groups button { background: rgba(255,255,255,0.05); }
    html.light .contact-modal-groups button { background: rgba(0,0,0,0.04); }
    .contact-modal-groups button:hover { outline: 1px solid #00a884; }
    .contact-modal-blocked { display: none; font-size: 12px; color: #f15c5c; font-weight: 600; }
    .contact-modal-blocked.show { display: block; }
    .contact-modal-block { margin-top: 4px; background: none; border: 1px solid rgba(241,92,92,0.55); color: #f15c5c; border-radius: 8px; padding: 6px 16px; font-size: 13px; cursor: pointer; }
    .contact-modal-block:hover { background: rgba(241,92,92,0.12); }
    .contact-modal-block.unblock { border-color: rgba(0,168,132,0.55); color: #00a884; }
    .contact-modal-block.unblock:hover { background: rgba(0,168,132,0.12); }
    .contact-modal-block:disabled { opacity: 0.5; cursor: default; }
    .contact-modal-presence.online { color: #00a884; font-weight: 600; }
    .contact-modal-status { display: none; flex-direction: column; gap: 8px; width: 100%; max-height: 240px; overflow-y: auto; }
    .contact-modal-status.has-items { display: flex; }
    .status-label { font-size: 12px; font-weight: 600; opacity: 0.6; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .status-archive-clear { background: none; border: none; color: inherit; opacity: 0.7; font-size: 12px; cursor: pointer; padding: 4px; display: inline-flex; align-items: center; gap: 4px; }
    .status-archive-clear:hover { opacity: 1; }
    .archive-open-btn { width: 100%; border: none; border-radius: 8px; padding: 10px; font-size: 13px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }
    html.dark .archive-open-btn { background: #2a3942; color: #e9edef; }
    html.light .archive-open-btn { background: #f0f2f5; color: #111; }
    .archive-open-btn:hover { opacity: 0.85; }
    #archive-modal { display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,0.7); align-items: center; justify-content: center; }
    #archive-modal.open { display: flex; }
    .archive-modal-box { border-radius: 16px; padding: 20px; width: 92%; max-width: 640px; max-height: 82vh; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    html.dark .archive-modal-box { background: #202c33; }
    html.light .archive-modal-box { background: #fff; }
    .archive-modal-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-shrink: 0; }
    .archive-modal-header h3 { font-size: 16px; font-weight: 600; }
    html.dark .archive-modal-header h3 { color: #e9edef; }
    html.light .archive-modal-header h3 { color: #111; }
    .archive-modal-close { background: none; border: none; line-height: 1; cursor: pointer; opacity: 0.6; color: inherit; display: inline-flex; padding: 4px; }
    .archive-modal-close:hover { opacity: 1; }
    #archive-modal-body { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
    #archive-modal-body .status-item { height: 100%; }
    #archive-modal-body .status-item img, #archive-modal-body .status-item video { max-height: 220px; }
    .status-item { border-radius: 8px; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
    html.dark .status-item { background: rgba(255,255,255,0.05); }
    html.light .status-item { background: rgba(0,0,0,0.05); }
    .status-item img, .status-item video { max-width: 100%; max-height: 180px; border-radius: 8px; display: block; cursor: zoom-in; }
    .status-item .status-text { font-size: 13px; word-break: break-word; }
    .status-item .status-time { font-size: 11px; color: #8696a0; }
    #numcheck-modal { display: none; position: fixed; inset: 0; z-index: 505; background: rgba(0,0,0,0.7); align-items: center; justify-content: center; }
    #numcheck-modal.open { display: flex; }
    .nc-box { border-radius: 16px; width: min(420px, 92%); display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); overflow: hidden; }
    html.dark .nc-box { background: #202c33; color: #e9edef; }
    html.light .nc-box { background: #fff; color: #111; }
    .nc-body { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    .nc-body h3 { font-size: 15px; font-weight: 600; margin: 0; }
    .nc-row { display: flex; gap: 8px; }
    .nc-row input { flex: 1; border-radius: 8px; padding: 8px 12px; font-size: 14px; font-family: inherit; border: 1px solid rgba(128,128,128,0.3); }
    html.dark .nc-row input { background: #2a3942; color: #e9edef; }
    html.light .nc-row input { background: #f0f2f5; color: #111; }
    .nc-row input:focus { outline: none; border-color: #00a884; }
    .nc-result { font-size: 14px; line-height: 1.5; border-radius: 8px; padding: 10px 12px; display: none; }
    .nc-result.show { display: block; }
    .nc-result.yes { background: rgba(0,168,132,0.15); color: #00a884; }
    .nc-result.no { background: rgba(241,92,92,0.15); color: #f15c5c; }
    .nc-result.err { background: rgba(241,92,92,0.15); color: #f15c5c; }
    .nc-result .nc-sub { color: #8696a0; font-size: 12px; display: block; margin-top: 3px; }
    .nc-actions { display: flex; gap: 8px; justify-content: flex-end; }
    .chat-list-checknum { padding: 8px 12px; cursor: pointer; font-size: 13px; color: #00a884; border-bottom: 1px solid rgba(128,128,128,0.18); }
    html.dark .chat-list-checknum:hover { background: rgba(255,255,255,0.05); }
    html.light .chat-list-checknum:hover { background: rgba(0,0,0,0.04); }
    #gsearch-modal { display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,0.7); align-items: center; justify-content: center; }
    #gsearch-modal.open { display: flex; }
    .gs-box { border-radius: 16px; width: min(680px, 94%); max-height: 88vh; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); overflow: hidden; }
    html.dark .gs-box { background: #202c33; color: #e9edef; }
    html.light .gs-box { background: #fff; color: #111; }
    .gs-head { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid rgba(128,128,128,0.2); }
    .gs-head input { flex: 1; border-radius: 8px; padding: 8px 12px; font-size: 14px; font-family: inherit; border: 1px solid rgba(128,128,128,0.3); }
    html.dark .gs-head input { background: #2a3942; color: #e9edef; }
    html.light .gs-head input { background: #f0f2f5; color: #111; }
    .gs-head input:focus { outline: none; border-color: #00a884; }
    .gs-head button { background: none; border: none; color: inherit; cursor: pointer; opacity: 0.7; display: inline-flex; padding: 4px; }
    .gs-head button:hover { opacity: 1; }
    .gs-body { flex: 1; overflow-y: auto; padding: 6px; }
    .gs-foot { padding: 8px 16px; border-top: 1px solid rgba(128,128,128,0.2); font-size: 12px; color: #8696a0; }
    .gs-hit { display: block; width: 100%; text-align: left; background: none; border: none; color: inherit; font: inherit;
      padding: 8px 10px; border-radius: 8px; cursor: pointer; }
    html.dark .gs-hit:hover { background: rgba(255,255,255,0.06); }
    html.light .gs-hit:hover { background: rgba(0,0,0,0.05); }
    .gs-hit-top { display: flex; align-items: baseline; gap: 8px; }
    .gs-hit-chat { font-size: 13px; font-weight: 600; color: #00a884; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gs-hit-time { font-size: 11px; color: #8696a0; margin-left: auto; white-space: nowrap; }
    .gs-hit-body { font-size: 13px; line-height: 1.45; word-break: break-word; margin-top: 2px; }
    .gs-hit-body mark { background: rgba(255,214,0,0.35); color: inherit; border-radius: 4px; padding: 0 1px; }
    .gs-hit-note { font-size: 11px; color: #8696a0; }
    .gs-empty { padding: 24px; text-align: center; color: #8696a0; font-size: 13px; }
    .chat-list-search-all { padding: 8px 12px; cursor: pointer; font-size: 13px; color: #00a884; border-bottom: 1px solid rgba(128,128,128,0.18); }
    html.dark .chat-list-search-all:hover { background: rgba(255,255,255,0.05); }
    html.light .chat-list-search-all:hover { background: rgba(0,0,0,0.04); }
    #presence-modal { display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,0.7); align-items: center; justify-content: center; }
    #presence-modal.open { display: flex; }
    .pres-dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:#00a884; margin-right:6px; }
    .pres-online { color:#00a884; font-weight:600; }
    .pres-none { color:#8696a0; }
    #archive-overview-modal { display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,0.7); align-items: center; justify-content: center; }
    #archive-overview-modal.open { display: flex; }
    .archive-ov-box { border-radius: 16px; padding: 20px; width: 94%; max-width: 820px; max-height: 86vh; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    html.dark .archive-ov-box { background: #202c33; color: #e9edef; }
    html.light .archive-ov-box { background: #fff; color: #111; }
    .archive-ov-body { flex: 1; overflow: auto; margin: 4px 0 12px; }
    .archive-ov-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .archive-ov-table th { text-align: left; font-weight: 600; font-size: 12px; color: #8696a0; padding: 6px 8px; position: sticky; top: 0; cursor: pointer; white-space: nowrap; }
    html.dark .archive-ov-table th { background: #202c33; }
    html.light .archive-ov-table th { background: #fff; }
    .archive-ov-table th .sort-mark { opacity: 0.9; font-size: 10px; margin-left: 3px; }
    .archive-ov-table td { padding: 7px 8px; border-top: 1px solid rgba(128,128,128,0.18); vertical-align: middle; }
    .archive-ov-table td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .archive-ov-name { font-weight: 500; word-break: break-word; }
    .archive-ov-sub { font-size: 11px; color: #8696a0; }
    .archive-ov-warn { color: #f0b232; }
    .archive-ov-acts { display: flex; gap: 6px; justify-content: flex-end; }
    .archive-ov-acts button {
      display: inline-flex; align-items: center; justify-content: center;
      width: 34px; height: 34px; padding: 0; border-radius: 8px; cursor: pointer;
      background: rgba(128,128,128,0.14); border: 1px solid rgba(128,128,128,0.35);
      color: inherit; opacity: 1;
    }
    .archive-ov-acts button svg { width: 17px; height: 17px; }
    .archive-ov-acts button:hover:not(:disabled) { background: rgba(128,128,128,0.3); }
    .archive-ov-acts button[data-act="clear"] { color: #f15c5c; border-color: rgba(241,92,92,0.45); }
    .archive-ov-acts button[data-act="clear"]:hover:not(:disabled) { background: rgba(241,92,92,0.18); }
    .archive-ov-acts button:disabled { opacity: 0.3; cursor: default; }
    .archive-ov-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; flex-shrink: 0; font-size: 12px; color: #8696a0; }
    .archive-ov-empty { padding: 24px 8px; text-align: center; color: #8696a0; font-size: 13px; }
    .contact-modal-close { margin-top: 10px; border: none; border-radius: 8px; padding: 8px 28px; font-size: 14px; cursor: pointer; }
    html.dark .contact-modal-close { background: #2a3942; color: #e9edef; }
    html.light .contact-modal-close { background: #f0f2f5; color: #111; }
    .contact-modal-close:hover { opacity: 0.8; }
    .chat-info { flex: 1; min-width: 0; }
    .chat-name {
      font-size: 15px; font-weight: 500;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .chat-preview {
      font-size: 13px; color: #8696a0; margin-top: 2px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .chat-time { font-size: 11px; color: #8696a0; white-space: nowrap; }
    .unread-badge { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #00a884; color: #111b21; font-size: 12px; font-weight: 600; line-height: 20px; text-align: center; }
    html.light .unread-badge { background: #008069; color: #fff; }
    .no-chats { color: #8696a0; text-align: center; padding: 32px 16px; font-size: 14px; }

    /* ── Right panel ── */
    #chat-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; background: #0b141a; }

    #chat-header {
      background: #202c33; padding: 8px 16px;
      display: flex; align-items: center; gap: 8px;
      border-bottom: 1px solid #2a3942; flex-shrink: 0; min-height: 60px;
    }
    #chat-header .avatar { width: 40px; height: 40px; font-size: 15px; }
    #ch-info { flex: 1; min-width: 0; }
    #ch-name { font-size: 15px; font-weight: 600; }
    #ch-phone { font-size: 12px; color: #8696a0; }
    #messages.delete-mode .bubble-wrap { cursor: pointer; }
    #messages.delete-mode .del-btn, #messages.delete-mode .react-btn, #messages.delete-mode .fwd-btn, #messages.delete-mode .reply-btn { display: none !important; }
    .bubble-wrap.selected .bubble { background: rgba(231,76,60,0.18) !important; outline: 1px solid rgba(231,76,60,0.45); border-radius: 8px; }
    #spam-modal, #logout-modal { display:none; position:fixed; inset:0; z-index:400; background:rgba(0,0,0,0.6); align-items:center; justify-content:center; }
    #spam-modal.open, #logout-modal.open { display:flex; }
    .spam-modal-box { background:#202c33; border-radius:16px; padding:24px; max-width:360px; width:90%; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    .spam-modal-box p { color:#e9edef; font-size:14px; line-height:1.6; margin-bottom:20px; }
    .spam-modal-actions { display:flex; justify-content:flex-end; gap:8px; }
    .spam-modal-actions button { padding:8px 16px; border-radius:8px; border:none; font-size:14px; cursor:pointer; }
    .spam-modal-cancel { background:#2a3942; color:#e9edef; }
    .spam-modal-cancel:hover { background:#3d5259; }
    .spam-modal-confirm { background:#f15c5c; color:#fff; }
    .spam-modal-confirm:hover { background:#d94444; }
    .reply-btn { opacity:0; pointer-events:none; background:none; border:none; cursor:pointer; font-size:15px; padding:4px 6px; line-height:1; border-radius: 8px; flex-shrink:0; color:rgba(233,237,239,0.6); }
    .bubble-row-inner:hover .reply-btn { opacity:1; pointer-events:auto; }
    html.light .reply-btn { color:rgba(0,0,0,0.4); }
    .bubble-wrap.out .react-btn, .bubble-wrap.out .fwd-btn, .bubble-wrap.out .reply-btn { order: -1; }
    .reply-btn:hover { color:#00a884 !important; }
    .quoted-block { border-left:3px solid #00a884; background:rgba(0,0,0,0.25); border-radius:4px; padding:4px 8px; margin-bottom:6px; overflow:hidden; }
    .bubble-wrap.out .quoted-block { border-left-color:rgba(255,255,255,0.4); background:rgba(0,0,0,0.2); }
    .quoted-sender { font-size:11px; font-weight:600; color:#00a884; margin-bottom:1px; }
    .bubble-wrap.out .quoted-sender { color:rgba(255,255,255,0.85); }
    .quoted-text { font-size:12px; color:rgba(233,237,239,0.88); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    html.light .quoted-text { color:rgba(0,0,0,0.65); }
    html.light .quoted-block { background:rgba(0,0,0,0.08); }
    #reply-bar { display:none; background:#1a2530; border-left:3px solid #00a884; border-top:1px solid #2a3942; padding:6px 16px; align-items:center; gap:10px; flex-shrink:0; }
    #reply-bar.active { display:flex; }
    #attach-bar { display:none; background:#1a2530; border-top:1px solid #2a3942; padding:8px 16px; align-items:center; gap:10px; flex-shrink:0; }
    #attach-bar.active { display:flex; }
    .attach-preview { display:flex; align-items:center; gap:10px; flex:1; min-width:0; overflow:hidden; }
    #attach-thumb { width:48px; height:48px; object-fit:cover; border-radius: 8px; flex-shrink:0; display:none; }
    .attach-info { flex:1; min-width:0; }
    #attach-name { font-size:13px; color:#e9edef; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; }
    #attach-size { font-size:11px; color:#8696a0; }
    #attach-icon { flex-shrink:0; display:flex; align-items:center; justify-content:center; color:#8696a0; }
    #attach-cancel { background:none; border:none; color:#8696a0; cursor:pointer; line-height:1; padding:4px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center; }
    #attach-cancel:hover { color:#e9edef; }
    #send-bar #attach-btn, #send-bar #location-btn { background:none; border:none; cursor:pointer; padding:6px; border-radius:50%; flex-shrink:0; line-height:1; color:#8696a0; width:auto; height:auto; display:inline-flex; align-items:center; justify-content:center; }
    #send-bar #attach-btn:hover, #send-bar #location-btn:hover { background:rgba(255,255,255,0.08); }
    .bubble-deleted { color:rgba(233,237,239,0.75); font-size:13px; padding:2px 0; }
    .bubble-deleted .del-icon { opacity:0.8; }
    html.light .bubble-deleted { color:rgba(0,0,0,0.55); }
    .deleted-notice { display:block; font-size:11px; color:rgba(233,237,239,0.6); margin-top:5px; padding-top:4px; border-top:1px solid rgba(233,237,239,0.12); }
    html.light .deleted-notice { color:rgba(0,0,0,0.45); border-top-color:rgba(0,0,0,0.1); }
    .bubble-document { display:flex; align-items:center; gap:10px; padding:6px 10px 8px; }
    .bubble-document .doc-icon { display:flex; flex-shrink:0; opacity:0.8; }
    .bubble-document .doc-info { flex:1; min-width:0; }
    .bubble-document .doc-name { font-size:13px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; }
    .bubble-document.doc-link { color: inherit; text-decoration: none; cursor: pointer; border-radius: 8px; transition: background-color 0.15s ease; }
    .bubble-document.doc-link:hover { background: rgba(0,0,0,0.12); }
    html.light .bubble-document.doc-link:hover { background: rgba(0,0,0,0.05); }
    .bubble-document .doc-hint { display: block; font-size: 12px; opacity: 0.7; margin-top: 2px; }
    .bubble-document .doc-caption { font-size:12px; color:rgba(233,237,239,0.7); margin-top:2px; }
    .reply-bar-content { flex:1; overflow:hidden; }
    #reply-bar-sender { font-size:11px; font-weight:600; color:#00a884; }
    #reply-bar-text { font-size:12px; color:#8696a0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    #reply-close { background:none; border:none; color:#8696a0; cursor:pointer; line-height:1; padding:4px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center; }
    #reply-close:hover { color:#e9edef; }

    #msg-search-bar {
      display: none; align-items: center; gap: 8px;
      background: #202c33; padding: 6px 12px; border-bottom: 1px solid #2a3942; flex-shrink: 0;
    }
    #msg-search-bar.open { display: flex; }
    #msg-search-input {
      flex: 1; background: #2a3942; border: none; border-radius: 8px;
      padding: 6px 10px; color: #e9edef; font-size: 13px; outline: none; font-family: inherit;
    }
    #msg-search-input::placeholder { color: #8696a0; }
    #msg-search-nav { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
    #msg-search-count { font-size: 12px; color: #8696a0; min-width: 40px; text-align: center; }
    .msg-search-nav-btn { background: none; border: none; color: #8696a0; cursor: pointer; padding: 4px 6px; line-height: 1; border-radius: 4px; display: inline-flex; align-items: center; justify-content: center; }
    .msg-search-nav-btn:hover { color: #e9edef; background: rgba(255,255,255,0.08); }
    .msg-search-nav-btn:disabled { opacity: 0.3; cursor: default; }
    #msg-search-close { background: none; border: none; color: #8696a0; cursor: pointer; padding: 4px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
    #msg-search-close:hover { color: #e9edef; }
    .msg-highlight { background: rgba(255,214,0,0.35) !important; border-radius: 4px; }
    .msg-highlight-active { background: rgba(255,165,0,0.55) !important; }
    html.light #msg-search-bar { background: #075e54; border-color: #056b4e; }
    html.light #msg-search-input { background: rgba(255,255,255,0.2); color: #fff; }
    html.light #msg-search-input::placeholder { color: rgba(255,255,255,0.6); }
    html.light .msg-search-nav-btn, html.light #msg-search-close { color: rgba(255,255,255,0.7); }
    html.light .msg-search-nav-btn:hover, html.light #msg-search-close:hover { color: #fff; }

    #messages {
      flex: 1; overflow-y: auto; padding: 12px 16px;
      display: flex; flex-direction: column; gap: 1px;
    }
    #messages::-webkit-scrollbar { width: 5px; }
    #messages::-webkit-scrollbar-thumb { background: #2a3942; border-radius: 4px; }

    .bubble-wrap { display: flex; flex-direction: column; margin: 1px 0; width: 100%; }
    .bubble-wrap.out { align-items: flex-end; }
    .bubble-wrap.in  { align-items: flex-start; }
    .contact-name { font-size: 11px; color: #8696a0; margin-bottom: 2px; padding: 0 4px; }
    .bubble {
      max-width: 65%; padding: 6px 10px 8px; border-radius: 8px;
      font-size: 14px; line-height: 1.45; word-break: break-word;
    }
    .bubble-row-inner { display: flex; align-items: center; gap: 6px; width: 100%; }
    .bubble-wrap.out .bubble-row-inner { justify-content: flex-end; }
    .react-btn { opacity: 0; pointer-events: none; background: none; border: none; cursor: pointer; font-size: 16px; padding: 4px; line-height: 1; border-radius: 50%; color: rgba(233,237,239,0.55); flex-shrink: 0; display: inline-flex; align-items: center; }
    .bubble-row-inner:hover .react-btn { opacity: 1; pointer-events: auto; }
    html.light .react-btn { color: rgba(0,0,0,0.35); }
    .react-btn:hover { background: rgba(134,150,160,0.18); color: #e9edef; }
    html.light .react-btn:hover { color: #111; }
    .fwd-btn { opacity: 0; pointer-events: none; background: none; border: none; cursor: pointer; font-size: 15px; padding: 4px 6px; line-height: 1; border-radius: 8px; flex-shrink: 0; color: rgba(233,237,239,0.6); }
    .bubble-row-inner:hover .fwd-btn { opacity: 1; pointer-events: auto; }
    html.light .fwd-btn { color: rgba(0,0,0,0.4); }
    .fwd-btn:hover { color: #00a884 !important; }
    #fwd-modal { display:none; position:fixed; inset:0; z-index:400; background:rgba(0,0,0,0.6); align-items:center; justify-content:center; }
    #fwd-modal.open { display:flex; }
    .fwd-modal-box { background:#202c33; border-radius:16px; padding:20px; max-width:400px; width:92%; max-height:70vh; display:flex; flex-direction:column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    .fwd-modal-box h3 { font-size:15px; font-weight:600; margin-bottom:12px; color:#e9edef; }
    #fwd-search { width:100%; background:#2a3942; border:none; border-radius:8px; padding:8px 12px; color:#e9edef; font-size:14px; outline:none; margin-bottom:10px; }
    #fwd-search::placeholder { color:#8696a0; }
    #fwd-chat-list { flex:1; overflow-y:auto; }
    .fwd-chat-item { display:flex; align-items:center; gap:10px; padding:8px 12px; cursor:pointer; border-radius:8px; }
    .fwd-chat-item:hover { background:#2a3942; }
    .fwd-modal-cancel { margin-top:12px; background:#2a3942; color:#e9edef; border:none; border-radius:8px; padding:8px 16px; font-size:14px; cursor:pointer; width:100%; }
    .fwd-modal-cancel:hover { background:#3d5259; }
    #lightbox { display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,0.88); cursor: zoom-out; align-items: center; justify-content: center; }
    #lightbox.open { display: flex; }
    #lightbox img { max-width: 92vw; max-height: 92vh; object-fit: contain; border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,0.4); cursor: default; }
    #reaction-picker { position: fixed; z-index: 300; border-radius: 28px; padding: 6px 10px; display: none; gap: 2px; box-shadow: 0 2px 16px rgba(0,0,0,0.3); }
    html.dark #reaction-picker { background: #233038; border: 1px solid #2a3942; }
    html.light #reaction-picker { background: #fff; border: 1px solid #d9dbdf; }
    #reaction-picker button { background: none; border: none; font-size: 24px; cursor: pointer; padding: 4px; border-radius: 50%; line-height: 1; transition: background-color 0.15s ease, transform 0.15s ease; }
    #reaction-picker button:hover { background: rgba(134,150,160,0.18); transform: scale(1.1); }
    .reactions-bar { display: flex; flex-wrap: wrap; gap: 3px; padding: 3px 2px 0; }
    .bubble-wrap.out .reactions-bar { justify-content: flex-end; }
    .reaction-badge { display: inline-flex; align-items: center; gap: 2px; border-radius: 10px; padding: 2px 7px; font-size: 13px; cursor: pointer; border: 1px solid transparent; user-select: none; line-height: 1.5; }
    html.dark .reaction-badge { background: #233038; border-color: #2a3942; color: #e9edef; }
    html.light .reaction-badge { background: #f0f2f5; border-color: #d9dbdf; color: #111; }
    .reaction-badge.own { border-color: #00a884; }
    html.dark .reaction-badge.own { background: rgba(0,168,132,0.12); }
    html.light .reaction-badge.own { background: rgba(0,168,132,0.1); }
    .reaction-badge:hover { opacity: 0.8; }
    .bubble-wrap.out .bubble { background: #005c4b; border-top-right-radius: 0; }
    .bubble-wrap.in  .bubble { background: #202c33; border-top-left-radius: 0; }
    .bubble.bubble-photo { padding: 0; overflow: hidden; max-width: 280px; }
    .bubble.bubble-photo .time { display: block; padding: 2px 8px 4px; text-align: right; }
    .bubble.bubble-photo .caption { padding: 4px 10px 0; }
    .bubble .time {
      font-size: 11px; color: rgba(134,150,160,0.85);
      float: right; margin-left: 8px; margin-top: 2px; white-space: nowrap;
    }
        .ack-1, .ack-2 { color: rgba(134,150,160,0.85); }
    .ack-3 { color: #53bdeb; }
    html.light .ack-1, html.light .ack-2 { color: rgba(0,0,0,0.4); }
    html.light .ack-3 { color: #0a84ff; }
    /* Optimistisch eingefügte Bubble: sofort sichtbar, aber ausgegraut, bis der
       Server den Versand bestätigt hat */
    .bubble-wrap.pending .bubble { opacity: 0.55; }
    .bubble-wrap.pending .react-btn, .bubble-wrap.pending .fwd-btn,
    .bubble-wrap.pending .reply-btn { display: none; }
    .msg-pending { font-size: 11px; margin-left: 3px; vertical-align: middle; opacity: 0.8; }
    .date-sep {
      align-self: center; font-size: 12px; color: #8696a0;
      background: rgba(17,27,33,0.9); border-radius: 8px;
      padding: 4px 12px; margin: 8px 0;
    }
    .empty-msg { color: #8696a0; text-align: center; margin: auto; font-size: 14px; }
    .forwarded-label { font-size: 11px; display: block; margin-bottom: 3px; color: #8696a0; }
    .forwarded-label.frequent { color: #f15c5c; font-weight: 500; }

    /* Welcome screen */
    #welcome {
      flex: 1; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 12px; color: #8696a0;
    }
    #welcome .icon { display: flex; color: #3b4a54; }
    html.light #welcome .icon { color: #aebac1; }
    #welcome p { font-size: 15px; }

    /* Send bar */
    #send-bar {
      background: #202c33; padding: 8px 12px;
      display: flex; gap: 8px; align-items: flex-end;
      border-top: 1px solid #2a3942; flex-shrink: 0; position: relative;
    }
    #emoji-picker { display: none; flex-direction: column; position: absolute; bottom: 100%; left: 0; right: 0; background: #202c33; border-top: 1px solid #2a3942; padding: 8px 10px; height: 280px; z-index: 20; box-shadow: 0 -2px 8px rgba(0,0,0,0.2); }
    #emoji-picker.open { display: flex; }
    #emoji-search { width: 100%; box-sizing: border-box; padding: 6px 10px; margin-bottom: 6px; border: none; border-radius: 8px; background: #2a3942; color: #e9edef; font-size: 14px; outline: none; flex: 0 0 auto; }
    #emoji-search::placeholder { color: #8696a0; }
    #emoji-tabs { display: flex; gap: 2px; overflow-x: auto; flex: 0 0 auto; margin-bottom: 6px; scrollbar-width: none; }
    #emoji-tabs::-webkit-scrollbar { display: none; }
    #emoji-tabs .emoji-tab { background: none; border: none; width: auto; height: auto; font-size: 20px; cursor: pointer; padding: 4px 6px; border-radius: 8px; line-height: 1; opacity: 0.55; flex: 0 0 auto; }
    #emoji-tabs .emoji-tab:hover { background: #2a3942; }
    #emoji-tabs .emoji-tab.active { opacity: 1; background: #2a3942; }
    .emoji-grid { display: flex; flex-wrap: wrap; gap: 2px; align-content: flex-start; overflow-y: auto; flex: 1 1 auto; }
    .emoji-empty { color: #8696a0; font-size: 13px; padding: 12px; }
    #send-bar .emoji-btn { background: none; border: none; font-size: 22px; cursor: pointer; padding: 3px 5px; border-radius: 8px; line-height: 1; width: auto; height: auto; }
    #send-bar .emoji-btn:hover { background: #2a3942; }
    #send-bar #emoji-toggle { background: none; border: none; cursor: pointer; padding: 6px; border-radius: 50%; flex-shrink: 0; line-height: 1; color: #8696a0; width: auto; height: auto; display: inline-flex; align-items: center; justify-content: center; }
    #send-bar #emoji-toggle:hover { background: rgba(255,255,255,0.08); }
    #msg-input {
      flex: 1; background: #2a3942; border: none; border-radius: 8px;
      padding: 10px 12px; color: #e9edef; font-size: 14px; font-family: inherit;
      resize: none; outline: none; max-height: 120px; min-height: 40px; line-height: 1.4;
    }
    #send-bar button {
      background: #00a884; border: none; border-radius: 50%; color: #111b21;
      width: 40px; height: 40px; flex-shrink: 0; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: background-color 0.15s ease;
    }
    html.light #send-bar > button:last-child { background: #008069; color: #fff; }
    #send-bar button:hover { background: #06cf9c; }

    /* Back button (mobile only) */
    #back-btn {
      display: none; background: none; border: none;
      color: #e9edef; cursor: pointer; padding: 4px 8px 4px 0; align-items: center; justify-content: center;
      line-height: 1; flex-shrink: 0;
    }

    /* ── Mobile responsive ── */
    @media (max-width: 768px) {
      #sidebar { width: 100%; max-width: 100%; border-right: none; }
      #chat-panel { display: none; }
      #back-btn { display: none !important; }
      body.chat-open #sidebar { display: none; }
      body.chat-open #chat-panel { display: flex; }
      #lang-btn { display: none !important; }
      /* Die Buttons rechts liefen aus dem Bild — Leiste horizontal scrollbar machen.
         Ohne flex-shrink:0 quetscht Flexbox die Buttons zusammen statt zu scrollen. */
      .topbar { gap: 6px; overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
      .topbar::-webkit-scrollbar { display: none; }
      .topbar > * { flex-shrink: 0; }
      .topbar h1 { flex: 0 0 auto; }
      .topbar .scroll-btn, .topbar .photo-toggle-btn { width: 30px; height: 30px; }
      .storage-info { font-size: 11px; }
      /* Verlauf am rechten Rand als Hinweis, dass da noch mehr kommt */
      .topbar.has-more-right { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); }
      body.chat-open .topbar h1 { display: none; }
      body.chat-open .topbar .status-dot { display: none; }
      body.chat-open #topbar-back { display: inline-flex; margin-right: auto; }
      /* Chat-Header-Buttons kleiner */
      #export-btn, #spam-delete-btn, #delete-mode-btn, #msg-search-btn { width: 30px; height: 30px; }
      /* Send-Bar kompakter */
      #send-bar { padding: 6px 8px; gap: 4px; }
      #send-bar #emoji-toggle, #send-bar #attach-btn, #send-bar #location-btn { font-size: 17px; padding: 4px; }
      #msg-input { padding: 7px 10px; min-height: 36px; }
    }

    /* Overlays */
    .overlay {
      position: fixed; inset: 0; background: #111b21; z-index: 100;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px;
    }
    .overlay p { color: #8696a0; font-size: 14px; text-align: center; line-height: 1.7; }
    .overlay h2 { font-size: 20px; font-weight: 500; }
    .ov-reset { margin-top: 16px; background: none; border: 1px solid rgba(134,150,160,0.35); color: #8696a0; border-radius: 8px; padding: 8px 16px; font-size: 13px; cursor: pointer; transition: color 0.15s ease, border-color 0.15s ease; }
    .ov-reset:hover { color: #e9edef; border-color: #8696a0; }
    html.light .ov-reset:hover { color: #111b21; }
    .ov-icon { color: #8696a0; display: flex; }
    #qr-overlay img { background: #fff; padding: 16px; border-radius: 12px; max-width: 280px; }

    #mention-dropdown { position: fixed; z-index: 200; background: #233138; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; max-height: 240px; overflow-y: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.3); padding: 4px 0; }
    .mention-item { display: flex; align-items: center; gap: 10px; padding: 8px 12px; cursor: pointer; font-size: 14px; color: #e9edef; }
    .mention-item.active, .mention-item:hover { background: #2a3942; }
    .mention-av { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; color: #fff; background: #5b6b7a; flex-shrink: 0; }
    .mention-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mention-ref { color: #53bdeb; font-weight: 500; }
    html.light .mention-ref { color: #1f7aad; }
    html.light #mention-dropdown { background: #fff; border-color: #ddd; }
    html.light .mention-item { color: #111; }
    html.light .mention-item.active, html.light .mention-item:hover { background: #f0f2f5; }

    html.light body { background: #f0f2f5; color: #111; }
    html.light .overlay { background: #f0f2f5; }
    html.light .overlay p { color: #555; }
    html.light .topbar { background: #075e54; }
    html.light .topbar h1 { color: #fff; }
    html.light .storage-info { color: rgba(255,255,255,0.75); }
    html.light .status-dot.connected { background: #7ee2a8; }
    html.light #sidebar { background: #fff; border-color: #e0e0e0; }
    html.light #sidebar-header { background: #f0f2f5; border-color: #e0e0e0; }
    html.light #search { background: #f5f5f5; color: #111; }
    html.light #search::placeholder { color: #999; }
    html.light .chat-item { border-color: #f5f5f5; }
    html.light .chat-item:hover { background: #f5f5f5; }
    html.light .chat-item.active { background: #e9edf5; }
    html.light .chat-name { color: #111; }
    html.light .chat-preview { color: #999; }
    html.light .chat-time { color: #999; }
    html.light .no-chats { color: #777; }
    html.light #chat-panel { background: #e5ddd5; }
    html.light #chat-header { background: #075e54; border-color: #075e54; }
    html.light #ch-name { color: #fff; }
    html.light #ch-phone { color: rgba(255,255,255,0.75); }
    html.light #welcome { color: #555; }
    html.light .bubble-wrap.in .bubble { background: #fff; color: #111; }
    html.light .bubble-wrap.out .bubble { background: #dcf8c6; color: #111; }
    html.light .bubble .time { color: rgba(0,0,0,0.4); }
    html.light .date-sep { color: #666; background: rgba(225,245,254,0.92); }
    html.light .contact-name { color: #666; }
    html.light .empty-msg { color: #777; }
    html.light #send-bar { background: #f0f2f5; border-color: #e0e0e0; }
    html.light #msg-input { background: #fff; color: #111; }
    html.light #msg-input::placeholder { color: #999; }
    html.light #emoji-picker { background: #fff; border-color: #e0e0e0; }
    html.light #emoji-search { background: #f0f2f5; color: #111; }
    html.light #emoji-search::placeholder { color: #999; }
    html.light #emoji-tabs .emoji-tab:hover { background: #f0f2f5; }
    html.light #emoji-tabs .emoji-tab.active { background: #e9edef; }
    html.light #send-bar .emoji-btn:hover { background: #f0f2f5; }
    html.light #send-bar #emoji-toggle { color: #555; }

    /* Standort-Dialog */
    .loc-box { border-radius: 16px; padding: 20px; width: min(340px, 92%); display: flex; flex-direction: column; gap: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.3); background: #202c33; color: #e9edef; }
    .loc-box h3 { font-size: 15px; font-weight: 500; margin: 0 0 4px; }
    .loc-gps, .loc-input, .loc-cancel, .loc-send { border: none; border-radius: 8px; font: inherit; font-size: 14px; padding: 8px 12px; }
    .loc-gps { background: #2a3942; color: #00a884; text-align: left; cursor: pointer; }
    .loc-input { background: #2a3942; color: #e9edef; outline: none; }
    .loc-input:focus { box-shadow: 0 0 0 1px #00a884; }
    .loc-cancel, .loc-send { flex: 1; cursor: pointer; transition: background-color 0.15s ease; }
    .loc-cancel { background: #2a3942; color: #aebac1; }
    .loc-cancel:hover, .loc-gps:hover { background: #3b4a54; }
    .loc-send { background: #00a884; color: #111b21; font-weight: 500; }
    .loc-send:hover { background: #06cf9c; }
    html.light .loc-box { background: #fff; color: #111b21; }
    html.light .loc-gps, html.light .loc-input, html.light .loc-cancel { background: #f0f2f5; color: #111b21; }
    html.light .loc-gps { color: #008069; }
    html.light .loc-cancel:hover, html.light .loc-gps:hover { background: #e4e8eb; }
    html.light .loc-send { background: #008069; color: #fff; }
    .ico { display: inline-flex; vertical-align: -2px; margin-right: 4px; }
    .msg-ack { display: inline-flex; vertical-align: -3px; margin-left: 2px; }

    /* ── Offline-Banner ── */
    #offline-banner { display:none; position:fixed; inset:0; z-index:800; background:rgba(0,0,0,0.72); backdrop-filter:blur(4px); -webkit-backdrop-filter:blur(4px); flex-direction:column; align-items:center; justify-content:center; gap:14px; }
    .ob-icon { color:#8696a0; display:flex; }
    .ob-title { font-size:16px; font-weight:600; color:#e9edef; }
    .ob-sub { font-size:13px; color:#8696a0; }
    .ob-reload { background:#2a3942; border:1px solid #3d5259; color:#e9edef; border-radius:8px; padding:8px 24px; font-size:13px; cursor:pointer; margin-top:4px; }
    .ob-reload:hover { background:#3d5259; border-color:#5a7a87; }

    /* ── Eigenes Profil + Status-Composer ── */
    .chat-item.me-item { border-bottom: 1px solid rgba(128,128,128,0.22); }
    html.dark .chat-item.me-item { background: rgba(0,168,132,0.10); }
    html.light .chat-item.me-item { background: rgba(0,168,132,0.08); }
    .me-item .chat-preview { color: #00a884 !important; }
    #mystatus-modal { display: none; position: fixed; inset: 0; z-index: 460; background: rgba(0,0,0,0.65); align-items: center; justify-content: center; }
    #mystatus-modal.open { display: flex; }
    .ms-box { border-radius: 16px; width: min(520px, 94%); max-height: 92vh; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,0.3); overflow: hidden; }
    html.dark .ms-box { background: #202c33; color: #e9edef; }
    html.light .ms-box { background: #fff; color: #111; }
    .ms-head { display: flex; align-items: center; gap: 8px; padding: 16px; border-bottom: 1px solid rgba(128,128,128,0.2); }
    .ms-head h3 { font-size: 15px; font-weight: 600; margin: 0; flex: 1; }
    .ms-head .ms-close { background: none; border: none; color: inherit; cursor: pointer; opacity: 0.7; display: inline-flex; padding: 4px; }
    .ms-head .ms-close:hover { opacity: 1; }
    .ms-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
    .ms-tabs { display: flex; gap: 4px; }
    .ms-tabs button { flex: 1; background: none; border: none; border-radius: 10px; padding: 7px 6px; font-size: 13px; color: #8696a0; cursor: pointer; }
    html.dark .ms-tabs button.active { background: #2a3942; color: #e9edef; }
    html.light .ms-tabs button.active { background: #e9edef; color: #111; }
    .ms-pane { display: none; flex-direction: column; gap: 10px; }
    .ms-pane.active { display: flex; }
    .ms-label { font-size: 12px; font-weight: 600; opacity: 0.65; }
    .priv-row { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
    .priv-row label { flex: 1; font-size: 14px; }
    .priv-row select { width: auto; min-width: 46%; flex-shrink: 0; }
    .priv-row select:disabled { opacity: 0.6; }
    #wa-health { background: #7a4a00; color: #ffe9c7; font-size: 12px; padding: 7px 14px; line-height: 1.45; flex-shrink: 0; }
    html.light #wa-health { background: #ffe9c7; color: #6b3f00; }
    #wa-health b { font-weight: 600; }
    .priv-list { font-size: 12px; color: #8696a0; padding: 0 0 8px 2px; display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
    .priv-list .priv-edit { background: none; border: none; color: #00a884; cursor: pointer; font-size: 12px; padding: 0; text-decoration: underline; }
    #priv-picker-modal { display: none; position: fixed; inset: 0; z-index: 460; background: rgba(0,0,0,0.6); align-items: center; justify-content: center; }
    #priv-picker-modal.open { display: flex; }
    .priv-picker-box { border-radius: 16px; padding: 16px; width: min(460px, 94vw); max-height: 84vh; display: flex; flex-direction: column; gap: 10px; }
    html.dark .priv-picker-box { background: #202c33; color: #e9edef; }
    html.light .priv-picker-box { background: #fff; color: #111; }
    #priv-picker-list { overflow-y: auto; flex: 1; min-height: 120px; }
    .priv-pick-row { display: flex; align-items: center; gap: 10px; padding: 7px 4px; font-size: 14px; cursor: pointer; border-bottom: 1px solid rgba(128,128,128,0.14); }
    .priv-pick-row input { width: 16px; height: 16px; flex-shrink: 0; }
    .priv-pick-num { color: #8696a0; font-size: 12px; }
    .ms-input, .ms-area { width: 100%; border-radius: 8px; padding: 8px 10px; font-size: 14px; font-family: inherit; border: 1px solid rgba(128,128,128,0.3); }
    html.dark .ms-input, html.dark .ms-area { background: #2a3942; color: #e9edef; }
    html.light .ms-input, html.light .ms-area { background: #f0f2f5; color: #111; }
    .ms-area { resize: vertical; min-height: 70px; }
    .ms-preview { border-radius: 12px; min-height: 150px; display: flex; align-items: center; justify-content: center; padding: 18px; text-align: center; color: #fff; word-break: break-word; overflow: hidden; }
    .ms-preview .ms-preview-text { font-size: 22px; line-height: 1.35; white-space: pre-wrap; max-height: 220px; overflow: hidden; }
    .ms-font-0 { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; }
    .ms-font-1 { font-family: Georgia, 'Times New Roman', serif; }
    .ms-font-2 { font-family: 'Segoe Script', 'Brush Script MT', cursive; }
    .ms-font-3 { font-family: 'Comic Sans MS', 'Segoe Print', cursive; }
    .ms-font-4 { font-family: 'Arial Narrow', 'Oswald', sans-serif; text-transform: uppercase; letter-spacing: 1px; }
    .ms-font-5 { font-family: Impact, 'Haettenschweiler', sans-serif; letter-spacing: 0.5px; }
    .ms-font-6 { font-family: 'Courier New', monospace; }
    .ms-font-7 { font-family: 'Trebuchet MS', sans-serif; font-weight: 700; }
    .ms-colors { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .ms-swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }
    .ms-swatch.active { border-color: #fff; box-shadow: 0 0 0 2px #00a884; }
    .ms-colors input[type=color] { width: 30px; height: 28px; border: none; background: none; padding: 0; cursor: pointer; }
    .ms-fonts { display: flex; flex-wrap: wrap; gap: 4px; }
    .ms-fonts button { border: 1px solid rgba(128,128,128,0.3); border-radius: 8px; padding: 4px 10px; font-size: 13px; cursor: pointer; background: none; color: inherit; }
    .ms-fonts button.active { border-color: #00a884; color: #00a884; }
    .ms-media-preview { border-radius: 10px; max-height: 220px; display: none; margin: 0 auto; }
    .ms-media-preview.show { display: block; max-width: 100%; }
    .ms-actions { display: flex; gap: 8px; flex-wrap: wrap; padding: 12px 16px; border-top: 1px solid rgba(128,128,128,0.2); }
    .ms-btn { border: none; border-radius: 8px; padding: 9px 16px; font-size: 14px; cursor: pointer; }
    .ms-btn.primary { background: #00a884; color: #fff; }
    .ms-btn.primary:hover { background: #00a884; }
    .ms-btn.primary:disabled { opacity: 0.5; cursor: default; }
    html.dark .ms-btn.ghost { background: #2a3942; color: #e9edef; }
    html.light .ms-btn.ghost { background: #f0f2f5; color: #111; }
    .ms-btn.ghost:hover { opacity: 0.85; }
    .ms-hint { font-size: 12px; color: #8696a0; flex: 1; align-self: center; }
    .ms-tpl-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; }
    .ms-tpl { display: flex; align-items: center; gap: 10px; border-radius: 8px; padding: 7px 9px; cursor: pointer; }
    html.dark .ms-tpl { background: rgba(255,255,255,0.05); }
    html.light .ms-tpl { background: rgba(0,0,0,0.04); }
    .ms-tpl:hover { outline: 1px solid #00a884; }
    .ms-tpl-thumb { width: 38px; height: 38px; border-radius: 8px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #fff; overflow: hidden; }
    .ms-tpl-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .ms-tpl-info { flex: 1; min-width: 0; }
    .ms-tpl-name { font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ms-tpl-sub { font-size: 12px; color: #8696a0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ms-tpl-del { background: none; border: none; color: #f15c5c; font-size: 14px; cursor: pointer; padding: 4px 6px; }
    .ms-live { display: flex; flex-direction: column; gap: 8px; }
    .ms-live-item { display: flex; align-items: center; gap: 10px; border-radius: 8px; padding: 7px 9px; }
    html.dark .ms-live-item { background: rgba(255,255,255,0.05); }
    html.light .ms-live-item { background: rgba(0,0,0,0.04); }
    .ms-live-item img, .ms-live-item video { width: 46px; height: 46px; object-fit: cover; border-radius: 8px; flex-shrink: 0; }
    .ms-live-body { flex: 1; min-width: 0; font-size: 13px; word-break: break-word; }
    .ms-live-time { font-size: 11px; color: #8696a0; }
    .ms-msg { font-size: 13px; border-radius: 8px; padding: 7px 10px; display: none; }
    .ms-msg.show { display: block; }
    .ms-msg.ok { background: rgba(0,168,132,0.18); color: #00a884; }
    .ms-msg.err { background: rgba(241,92,92,0.18); color: #f15c5c; }
  </style>
</head>
<body>

  <div id="spinner-overlay" class="overlay">
    <div class="ov-icon">${_SVG.chat}</div>
    <p id="spinner-text" data-i18n="spinnerConnecting">Verbinde mit WhatsApp…</p>
    <button class="ov-reset" onclick="resetSession()" data-i18n="btnReset">
      Session zurücksetzen
    </button>
  </div>

  <div id="qr-overlay" class="overlay" style="display:none;">
    <div class="ov-icon">${_SVG.chat}</div>
    <h2>WhatsApp Web</h2>
    <div id="qr-img"></div>
    <p><span data-i18n="qrStep1">Öffne WhatsApp auf deinem Handy</span><br>
       <strong data-i18n="qrStep2">Verknüpfte Geräte → Gerät hinzufügen</strong><br>
       <span data-i18n="qrStep3">und scanne den QR-Code</span></p>
  </div>

  <div class="topbar" id="topbar" style="display:none;">
    <button id="topbar-back" onclick="closeChat()" data-i18n-title="btnBack" title="Zurück"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><polyline points="15 18 9 12 15 6"/></svg></button>
    <h1 ondblclick="waConsoleToggle()" style="cursor:default;user-select:none;" title="Doppelklick: Console" data-i18n-title="consoleHint">WhatsApp</h1>
    <button id="theme-btn" onclick="toggleTheme()" title="Dark / Light Mode"></button>
    <div class="status-dot connected" id="status-dot" data-i18n-title="statusConnected" title="Verbunden"></div>
    <span class="storage-info" id="storage-info"></span>
    ${DOWNLOAD_MEDIA ? `<button id="photo-toggle" class="photo-toggle-btn active" onclick="togglePhotos()" data-i18n-title="photosOn" title="Medien AN">${_SVG.imageOn}</button>` : ''}
    ${DOWNLOAD_MEDIA ? `<button class="scroll-btn" onclick="cleanupMedia()" data-i18n-title="btnCleanup" title="Verwaiste Mediendateien löschen">${_SVG.trash}</button>` : ''}
    <button class="scroll-btn" onclick="openMyStatus()" data-i18n-title="msTitle" title="Mein Status"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/></svg></button>
    <button class="scroll-btn" onclick="openArchiveOverview()" data-i18n-title="archiveOverviewBtn" title="Status-Archiv-Übersicht">${_SVG.archive}</button>
    <button class="scroll-btn" onclick="scrollMsgs('top')" data-i18n-title="btnScrollUp" title="Nach oben">${_SVG.chevUp}</button>
    <button class="scroll-btn" onclick="scrollMsgs('bottom')" data-i18n-title="btnScrollDown" title="Nach unten">${_SVG.chevDown}</button>
    <button id="lang-btn" class="scroll-btn" onclick="switchLang()" title="Sprache / Language / Idioma">DE</button>
    <button class="logout-btn" data-i18n-title="btnLogout" title="Abmelden" onclick="confirmLogout()"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></button>
  </div>

  <div id="wa-health" style="display:none;"></div>

  <div id="main" style="display:none;">

    <div id="sidebar">
      <div id="sidebar-header">
        <div id="search-wrap">
          <span id="search-ico">${_SVG.search}</span>
          <input type="text" id="search" data-i18n-pl="searchChats" placeholder="Chats durchsuchen" oninput="filterChats()"
                 onkeydown="if(event.key==='Enter'){const v=this.value.trim(); if(v.length>1) openGlobalSearch(v);}">
          <button id="search-clear" onclick="clearChatSearch()" data-i18n-title="searchClear" title="Suche leeren">${_SVG.x}</button>
        </div>
      </div>
      <div id="chat-filter">
        <button class="filter-tab active" data-filter="all" onclick="setFilter('all')" data-i18n="filterAll">Alle</button>
        <button class="filter-tab" data-filter="private" onclick="setFilter('private')" data-i18n="filterPrivate">Privat</button>
        <button class="filter-tab" data-filter="groups" onclick="setFilter('groups')" data-i18n="filterGroups">Gruppen</button>
        <button class="filter-tab" data-filter="contacts" onclick="setFilter('contacts')" data-i18n="filterContacts">Kontakte</button>
      </div>
      <div id="chat-list"><div class="no-chats" data-i18n="loadingChats">Lade Chats…</div></div>
    </div>

    <div id="chat-panel">
      <div id="welcome">
        <div class="icon">${_SVG.chat}</div>
        <p data-i18n="welcomeMsg">Wähle einen Chat aus der Liste</p>
      </div>
      <div id="chat-header" style="display:none;">
        <button id="back-btn" onclick="closeChat()" data-i18n-title="btnBack" title="Zurück">${_SVG.chevLeft}</button>
        <div class="avatar" id="ch-avatar"></div>
        <div id="ch-info">
          <div id="ch-name"></div>
          <div id="ch-phone"></div>
        </div>
        ${DOWNLOAD_MEDIA ? `<button id="chat-media-btn" onclick="toggleChatMedia()" title="Medien in diesem Chat: AN">${_SVG.imageOn}</button>` : ''}
        <button id="chat-mute-btn" onclick="toggleChatMute()" title="">${_SVG.volume}</button>
        <button id="online-watch-btn" onclick="toggleOnlineWatch()" title="">${_SVG.bell}</button>
        <button id="msg-search-btn" onclick="toggleMsgSearch()" data-i18n-title="ttMsgSearch" title="Nachrichten durchsuchen"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button>
        <button id="export-btn" onclick="exportChat()" data-i18n-title="ttExport" title="Chat exportieren">${_SVG.download}</button>
        <button id="spam-delete-btn" onclick="deleteSpam()" data-i18n-title="ttSpamDelete" title="Häufig weitergeleitete Nachrichten löschen">${_SVG.trash}</button>
        <button id="delete-mode-btn" onclick="toggleDeleteMode()" title="Nachrichten löschen" data-i18n-title="deleteMode">${_SVG.x}</button>
      </div>
      <div id="msg-search-bar">
        <input id="msg-search-input" type="text" data-i18n-pl="msgSearchPlaceholder" placeholder="Suchen…" oninput="onMsgSearchInput(this.value)" onkeydown="if(event.key==='Escape')closeMsgSearch();">
        <div id="msg-search-nav">
          <button class="msg-search-nav-btn" id="msg-search-prev" onclick="stepMsgSearch(-1)" title="Vorheriger" data-i18n-title="searchPrev">${_SVG.chevUp}</button>
          <span id="msg-search-count"></span>
          <button class="msg-search-nav-btn" id="msg-search-next" onclick="stepMsgSearch(1)" title="Nächster" data-i18n-title="searchNext">${_SVG.chevDown}</button>
        </div>
        <button id="msg-search-close" onclick="closeMsgSearch()">${_SVG.x}</button>
      </div>
      <div id="messages" style="display:none;"></div>
      <div id="reply-bar">
        <div class="reply-bar-content">
          <div id="reply-bar-sender"></div>
          <div id="reply-bar-text"></div>
        </div>
        <button id="reply-close" onclick="clearReply()">${_SVG.x}</button>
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
        <button id="attach-cancel" onclick="clearAttach()">${_SVG.x}</button>
      </div>
      <div id="send-bar" style="display:none;">
        <input type="file" id="file-input" style="display:none;" onchange="onFileSelected(event)">
        <div id="emoji-picker">
          <input id="emoji-search" type="text" data-i18n-pl="emojiSearch" placeholder="Suchen…" oninput="onEmojiSearch(this.value)">
          <div id="emoji-tabs"></div>
          <div class="emoji-grid" id="emoji-grid"></div>
        </div>
        <div style="display:flex;align-items:center;gap:0;flex-shrink:0;">
          <button id="emoji-toggle" onclick="toggleEmojiPicker(event)" data-i18n-title="btnEmoji" title="Emoji">${_SVG.smile}</button>
          <button id="attach-btn" onclick="document.getElementById('file-input').click()" data-i18n-title="btnAttach" title="Datei anhängen">${_SVG.paperclip}</button>
          <button id="location-btn" onclick="openLocationModal()" data-i18n-title="btnLocation" title="Standort senden">${_SVG.pin}</button>
        </div>
        <textarea id="msg-input" rows="1" data-i18n-pl="msgInput" placeholder="Nachricht…"
          onkeydown="onMsgInputKeydown(event)"
          oninput="autoResize(this);onMentionInput(this)"></textarea>
        <button onclick="sendMsg()" data-i18n-title="btnSend" title="Senden">${_SVG.send}</button>
      </div>
    </div>

  </div>

  <div id="contact-modal" onclick="if(event.target===this)closeContactModal()">
    <div class="contact-modal-box">
      <div class="contact-modal-pic" id="contact-modal-pic"></div>
      <div class="contact-modal-name" id="contact-modal-name">…</div>
      <div class="contact-modal-pushname" id="contact-modal-pushname"></div>
      <div class="contact-modal-number" id="contact-modal-number"></div>
      <div class="contact-modal-presence" id="contact-modal-presence"></div>
      <div class="contact-modal-about" id="contact-modal-about"></div>
      <div class="contact-modal-blocked" id="contact-modal-blocked" data-i18n="blkBlocked">Du hast diesen Kontakt blockiert</div>
      <div class="contact-modal-stats" id="contact-modal-stats"></div>
      <div class="contact-modal-devices" id="contact-modal-devices"></div>
      <div class="contact-modal-groups" id="contact-modal-groups"></div>
      <button class="contact-modal-block" id="contact-modal-block" style="display:none"></button>
      <div class="contact-modal-status" id="contact-modal-status"></div>
      <div style="width:100%" id="contact-modal-archive"></div>
      <button class="contact-modal-close" onclick="closeContactModal()" data-i18n="btnClose">Schließen</button>
    </div>
  </div>

  <div id="mystatus-modal" onclick="if(event.target===this)closeMyStatus()">
    <div class="ms-box">
      <div class="ms-head">
        <h3 data-i18n="msTitle">Mein Status</h3>
        <button class="ms-close" onclick="closeMyStatus()">${_SVG.x}</button>
      </div>
      <div class="ms-body">
        <div id="ms-msg" class="ms-msg"></div>

        <div class="ms-tabs">
          <button id="ms-tab-text" class="active" onclick="msSetTab('text')" data-i18n="msTabText">Text</button>
          <button id="ms-tab-media" onclick="msSetTab('media')" data-i18n="msTabMedia">Bild / Video</button>
          <button id="ms-tab-tpl" onclick="msSetTab('tpl')" data-i18n="msTabTemplates">Vorlagen</button>
          <button id="ms-tab-profile" onclick="msSetTab('profile')" data-i18n="msTabProfile">Profil</button>
          <button id="ms-tab-priv" onclick="msSetTab('priv')" data-i18n="msTabPrivacy">Datenschutz</button>
        </div>

        <div id="ms-pane-text" class="ms-pane active">
          <div class="ms-preview" id="ms-preview"><div class="ms-preview-text ms-font-0" id="ms-preview-text"></div></div>
          <textarea id="ms-text" class="ms-area" maxlength="700" data-i18n-pl="msTextPlaceholder" placeholder="Was möchtest du teilen?" oninput="msRenderPreview()"></textarea>
          <div class="ms-label" data-i18n="msBackground">Hintergrund</div>
          <div class="ms-colors" id="ms-colors"></div>
          <div class="ms-label" data-i18n="msFont">Schrift</div>
          <div class="ms-fonts" id="ms-fonts"></div>
        </div>

        <div id="ms-pane-media" class="ms-pane">
          <input type="file" id="ms-file" accept="image/*,video/*" class="ms-input" onchange="msFilePicked()">
          <img id="ms-media-preview" class="ms-media-preview" alt="">
          <div id="ms-media-note" class="ms-hint"></div>
          <button class="ms-btn ghost" id="ms-media-clear" style="display:none" onclick="msClearMedia()" data-i18n="msMediaClear">Auswahl entfernen</button>
          <div class="ms-label" data-i18n="msCaption">Text zum Bild (optional)</div>
          <textarea id="ms-caption" class="ms-area" maxlength="700" data-i18n-pl="msCaptionPlaceholder" placeholder="Bildunterschrift…"></textarea>
        </div>

        <div id="ms-pane-tpl" class="ms-pane">
          <div class="ms-label" data-i18n="msTemplatesSaved">Gespeicherte Vorlagen</div>
          <div class="ms-tpl-list" id="ms-tpl-list"></div>
          <div class="ms-label" data-i18n="msTemplateSaveLbl">Aktuellen Entwurf als Vorlage speichern</div>
          <input type="text" id="ms-tpl-name" class="ms-input" maxlength="80" data-i18n-pl="msTemplateNamePlaceholder" placeholder="Name der Vorlage…">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="ms-btn ghost" onclick="msSaveTemplate()" data-i18n="msTemplateSave">Vorlage speichern</button>
            <button class="ms-btn ghost" id="ms-tpl-update" style="display:none" onclick="msSaveTemplate(true)" data-i18n="msTemplateUpdate">Vorlage aktualisieren</button>
          </div>
          <div class="ms-hint" data-i18n="msTemplateHint">Die Vorlage übernimmt Text, Farbe, Schrift und – falls gewählt – das Bild aus dem Editor.</div>
        </div>

        <div id="ms-pane-priv" class="ms-pane">
          <div class="ms-label" data-i18n="privTitle">Wer darf was sehen</div>
          <div id="ms-priv-list"></div>
        </div>

        <div id="ms-pane-profile" class="ms-pane">
          <div class="ms-label" data-i18n="msAboutLbl">Info-Text im Profil</div>
          <input type="text" id="ms-about" class="ms-input" maxlength="139" data-i18n-pl="msAboutPlaceholder" placeholder="Hey! Ich benutze WhatsApp.">
          <button class="ms-btn ghost" onclick="msSaveAbout()" data-i18n="msAboutSave">Info speichern</button>
          <div class="ms-label" data-i18n="msLiveTitle">Meine laufenden Statusmeldungen</div>
          <div class="ms-live" id="ms-live"></div>
        </div>
      </div>
      <div class="ms-actions">
        <span class="ms-hint" id="ms-foot"></span>
        <button class="ms-btn ghost" onclick="closeMyStatus()" data-i18n="btnCancel">Abbrechen</button>
        <button class="ms-btn primary" id="ms-send" onclick="msSend()" data-i18n="msSend">An Status senden</button>
      </div>
    </div>
  </div>
  <div id="archive-modal" onclick="if(event.target===this)closeArchiveModal()">
    <div class="archive-modal-box">
      <div class="archive-modal-header">
        <h3 id="archive-modal-title" data-i18n="statusArchive">Archiv</h3>
        <div style="display:flex;align-items:center;gap:14px">
          <button class="status-archive-clear" id="archive-modal-export">⬇ <span data-i18n="archiveExport">Als ZIP exportieren</span></button>
          <button class="status-archive-clear" id="archive-modal-cleanup">${_SVG.eraser} <span data-i18n="archiveCleanup">Fehlerhafte aufräumen</span></button>
          <button class="status-archive-clear" id="archive-modal-clear">${_SVG.trashSm} <span data-i18n="archiveClear">Archiv leeren</span></button>
          <button class="archive-modal-close" onclick="closeArchiveModal()">${_SVG.x}</button>
        </div>
      </div>
      <div id="archive-modal-body"></div>
    </div>
  </div>

  <div id="priv-picker-modal" onclick="if(event.target===this)closePrivPicker()">
    <div class="priv-picker-box">
      <div class="ms-head">
        <h3 id="priv-picker-title">Ausnahmen</h3>
        <button class="ms-close" onclick="closePrivPicker()">${_SVG.x}</button>
      </div>
      <input type="text" id="priv-picker-search" class="ms-input" data-i18n-pl="privPickerSearch" placeholder="Kontakt suchen…" oninput="renderPrivPicker()">
      <div id="priv-picker-list"></div>
      <div class="ms-actions">
        <span class="ms-hint" id="priv-picker-count"></span>
        <button class="ms-btn ghost" onclick="closePrivPicker()" data-i18n="btnCancel">Abbrechen</button>
        <button class="ms-btn primary" id="priv-picker-save" onclick="savePrivPicker()" data-i18n="privPickerSave">Übernehmen</button>
      </div>
    </div>
  </div>

  <div id="numcheck-modal" onclick="if(event.target===this)closeNumCheck()">
    <div class="nc-box">
      <div class="nc-body">
        <h3 data-i18n="ncTitle">Rufnummer bei WhatsApp prüfen</h3>
        <div class="nc-row">
          <input type="text" id="nc-input" data-i18n-pl="ncPlaceholder" placeholder="+49 170 1234567">
          <button class="ms-btn primary" id="nc-go" onclick="runNumCheck()" data-i18n="ncCheck">Prüfen</button>
        </div>
        <div class="nc-result" id="nc-result"></div>
        <div class="nc-actions">
          <button class="ms-btn ghost" onclick="closeNumCheck()" data-i18n="btnClose">Schließen</button>
          <button class="ms-btn primary" id="nc-open" style="display:none" data-i18n="ncOpenChat">Chat öffnen</button>
        </div>
      </div>
    </div>
  </div>

  <div id="gsearch-modal" onclick="if(event.target===this)closeGlobalSearch()">
    <div class="gs-box">
      <div class="gs-head">
        <input type="text" id="gs-input" data-i18n-pl="gsPlaceholder" placeholder="In allen Nachrichten suchen…">
        <button onclick="closeGlobalSearch()">${_SVG.x}</button>
      </div>
      <div class="gs-body" id="gs-body"></div>
      <div class="gs-foot" id="gs-foot"></div>
    </div>
  </div>

  <div id="presence-modal" onclick="if(event.target===this)closePresenceOverview()">
    <div class="archive-ov-box">
      <div class="archive-modal-header">
        <h3 data-i18n="presOvTitle">Zuletzt online — Übersicht</h3>
        <div style="display:flex;align-items:center;gap:14px">
          <button class="status-archive-clear" id="pres-ov-refresh">↻ <span data-i18n="presOvRefresh">Jetzt aktualisieren</span></button>
          <button class="archive-modal-close" onclick="closePresenceOverview()">${_SVG.x}</button>
        </div>
      </div>
      <div class="archive-ov-body" id="pres-ov-body"></div>
      <div class="archive-ov-foot">
        <span id="pres-ov-foot"></span>
      </div>
    </div>
  </div>

  <div id="archive-overview-modal" onclick="if(event.target===this)closeArchiveOverview()">
    <div class="archive-ov-box">
      <div class="archive-modal-header">
        <h3 data-i18n="archiveOverviewTitle">Status-Archiv — Gesamtübersicht</h3>
        <button class="archive-modal-close" onclick="closeArchiveOverview()">${_SVG.x}</button>
      </div>
      <div class="archive-ov-body" id="archive-ov-body"></div>
      <div class="archive-ov-foot">
        <span id="archive-ov-total"></span>
        <button class="status-archive-clear" id="archive-ov-clear-all">${_SVG.trashSm} <span data-i18n="archiveClearAll">Alle Archive leeren</span></button>
      </div>
    </div>
  </div>

  <div id="fwd-modal">
    <div class="fwd-modal-box">
      <h3 data-i18n="fwdTitle">↪ Weiterleiten an…</h3>
      <input type="text" id="fwd-search" data-i18n-pl="searchForward" placeholder="Chat suchen" oninput="filterFwdChats()">
      <div id="fwd-chat-list"></div>
      <button class="fwd-modal-cancel" data-i18n="btnCancel" onclick="closeFwdModal()">Abbrechen</button>
    </div>
  </div>

  <div id="spam-modal">
    <div class="spam-modal-box">
      <p id="spam-modal-text"></p>
      <div class="spam-modal-actions">
        <button class="spam-modal-cancel" data-i18n="btnCancel" onclick="closeSpamModal()">Abbrechen</button>
        <button class="spam-modal-confirm" data-i18n="btnDeleteYes" onclick="confirmDeleteSpam()">Ja, löschen</button>
      </div>
    </div>
  </div>
  <div id="location-modal" onclick="if(event.target===this)closeLocationModal()" style="display:none;position:fixed;inset:0;z-index:400;background:rgba(0,0,0,0.6);align-items:center;justify-content:center;">
    <div class="loc-box">
      <h3 data-i18n="locModalTitle">Standort senden</h3>
      <button class="loc-gps" onclick="useGPSLocation()" data-i18n="locUseGPS">Aktuelle Position</button>
      <input id="loc-lat" type="number" step="any" placeholder="Breitengrad (z.B. 48.137)" class="loc-input" data-i18n-pl="locLat">
      <input id="loc-lng" type="number" step="any" placeholder="Längengrad (z.B. 11.575)" class="loc-input" data-i18n-pl="locLng">
      <input id="loc-name" type="text" placeholder="Name (optional)" class="loc-input" data-i18n-pl="locNameLbl">
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button class="loc-cancel" onclick="closeLocationModal()" data-i18n="locCancel">Abbrechen</button>
        <button class="loc-send" onclick="sendLocationMsg()" data-i18n="locSend">Senden</button>
      </div>
    </div>
  </div>

  <div id="logout-modal">
    <div class="spam-modal-box">
      <p data-i18n="logoutConfirmMsg">Möchtest du dich wirklich abmelden?</p>
      <div class="spam-modal-actions">
        <button class="spam-modal-cancel" data-i18n="btnNo" onclick="closeLogoutModal()">Nein</button>
        <button class="spam-modal-confirm" data-i18n="btnYes" onclick="logout()">Ja</button>
      </div>
    </div>
  </div>

  <div id="offline-banner">
    <div class="ob-icon">${_SVG.wifiOff}</div>
    <div class="ob-title" data-i18n="offlineTitle">Verbindung unterbrochen</div>
    <div class="ob-sub" data-i18n="offlineSub">Stelle Verbindung wieder her…</div>
    <button class="ob-reload" onclick="window.location.reload()" data-i18n="offlineReload">Neu laden</button>
  </div>

  <script>
    // Fix für Android WebViews: setzt --app-height auf die tatsächlich sichtbare Höhe
    // (visualViewport.height exkludiert Navigationsleiste und Tastatur)
    (function() {
      function setAppHeight() {
        var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        document.documentElement.style.setProperty('--app-height', h + 'px');
      }
      if (window.visualViewport) window.visualViewport.addEventListener('resize', setAppHeight);
      window.addEventListener('resize', setAppHeight);
      setAppHeight();
    })();

    // ── i18n ────────────────────────────────────────────────────────────────────
    const LANG = {
      de: {
        spinnerConnecting:'Verbinde mit WhatsApp…', btnReset:'Session zurücksetzen',
        statusConnected:'Verbunden', statusQR:'QR scannen', statusAuth:'Authentifiziert…',
        statusInit:'Starte…', statusDisc:'Getrennt', statusAuthFail:'Auth-Fehler', statusError:'Fehler',
        photosOn:'Medien AN', photosOff:'Medien AUS', btnCleanup:'Verwaiste Mediendateien löschen',
        btnScrollUp:'Nach oben', btnScrollDown:'Nach unten', btnLogout:'Abmelden',
        filterAll:'Alle', filterPrivate:'Privat', filterGroups:'Gruppen',
        searchChats:'Chats durchsuchen', loadingChats:'Lade Chats…',
        welcomeMsg:'Wähle einen Chat aus der Liste', noChats:'Keine Chats',
        btnBack:'Zurück',
        ttExport:'Chat als HTML exportieren', ttSpamDelete:'Häufig weitergeleitete Nachrichten löschen', btnSpamDelete:'Spam löschen',
        ttChatMediaOn:'Medien in diesem Chat: AN — Klick schaltet sie aus (nichts wird gelöscht)',
        ttWatchOff:'Benachrichtigen, wenn dieser Kontakt online geht', ttWatchOn:'Online-Benachrichtigung: AN — Klick schaltet sie aus',
        watchOnline:(n)=>n+' ist jetzt online', watchPresenceOff:'Nicht möglich: In den Add-on-Optionen steht presence_mode auf off.',
        watchTooMany:'Höchstens 20 Kontakte gleichzeitig.', watchHidden:'Hinweis: Dieser Kontakt verbirgt seinen Online-Status. Dann meldet WhatsApp nichts und die Glocke bleibt stumm.',
        watchVisible:'Solange eine Glocke an ist, erscheinst du für deine Kontakte online. Nach der ersten Meldung geht die Glocke von selbst aus.',
        watchVisibleInterval:(n)=>'Alle '+n+' Minuten erscheinst du für ein paar Sekunden online, solange eine Glocke an ist. Nach der ersten Meldung geht die Glocke von selbst aus.',
        watchWasOnline:(n,t)=>n+' war um '+t+' online',
        ttChatMediaOff:'Medien in diesem Chat: AUS — vorhandene sind nur ausgeblendet, Klick schaltet sie wieder an',
        ttMuteOff:'Chat stummschalten — rutscht ans Listenende, keine Benachrichtigung, zählt nicht mehr bei neuen Nachrichten',
        ttMuteOn:'Chat ist stummgeschaltet — Klick hebt die Stummschaltung auf',
        mutedSection:'Stummgeschaltet',
        ttMsgSearch:'Nachrichten durchsuchen', msgSearchPlaceholder:'Suchen…', msgSearchNoResult:'Keine Treffer',
        deleteMode:'Nachrichten löschen', deleteModeCancel:'Abbrechen', deleteConfirm:(n)=>n+(n===1?' Nachricht':' Nachrichten')+' wirklich löschen?',
        btnEmoji:'Emoji', btnAttach:'Datei anhängen', btnLocation:'Standort senden', msgInput:'Nachricht…', attachCaption:'Bildunterschrift (optional)…', btnSend:'Senden',
        emojiSearch:'Suchen…', emojiNone:'Keine Treffer', emojiRecent:'Zuletzt', emojiCatSmileys:'Smileys & Personen', emojiCatAnimals:'Tiere & Natur', emojiCatFood:'Essen & Trinken', emojiCatActivity:'Aktivitäten', emojiCatTravel:'Reisen & Orte', emojiCatObjects:'Objekte', emojiCatSymbols:'Symbole', emojiCatFlags:'Flaggen',
        locModalTitle:'Standort senden', locLat:'Breitengrad', locLng:'Längengrad', locNameLbl:'Name (optional)', locUseGPS:'Aktuelle Position', locSend:'Senden', locCancel:'Abbrechen', locGPSErr:'GPS nicht verfügbar', locLabel:'Standort',
        videoDownload:'Video herunterladen', docLoad:'Tippen zum Laden', docLoading:'Lädt…', docTooBig:'Zu groß zum Laden (max ${VIDEO_MAX_MB} MB)', videoTooBig:'Video — zu groß (max ${VIDEO_MAX_MB} MB)',
        fwdTitle:'Weiterleiten an', searchForward:'Chat suchen',
        btnCancel:'Abbrechen', btnDeleteYes:'Ja, löschen',
        logoutConfirmMsg:'Möchtest du dich wirklich abmelden?', btnYes:'Ja', btnNo:'Nein',
        today:'Heute', yesterday:'Gestern',
        photo:'Foto', voiceMsg:'Sprachnachricht', mediaGeneric:'Anhang', media:'[Medien]', me:'Ich',
        forwarded:'↪ Weitergeleitet', frequentForwarded:'↪↪ Häufig weitergeleitet',
        msgDeleted:'Diese Nachricht wurde gelöscht',
        msgDeletedNotice:'Nachricht gelöscht',
        ttDelete:'Löschen', ttReact:'Reagieren', ttForward:'Weiterleiten', ttReply:'Antworten',
        ttRemoveReaction:'Klicken zum Entfernen', ttAddReaction:'Klicken zum Reagieren',
        cleanupConfirm:'Verwaiste Mediendateien löschen (nicht mehr referenzierte Fotos)?',
        cleanupDone:(d,m)=>d+' Datei(en) gelöscht, '+m+' MB freigegeben.',
        cleanupError:(e)=>'Fehler beim Cleanup: '+e,
        spamModal:(n)=>'In diesem Chat wurden '+n+' Nachricht'+(n===1?'':'en')+' häufig weitergeleitet. Soll ich diese jetzt löschen?',
        spinnerRestart:'Starte neu…', spinnerLogout:'Abgemeldet — lade QR-Code…',
        spinnerReset:'Session gelöscht — lade QR-Code…', spinnerDisconnect:'Abgemeldet — starte neu…',
        spamDeleting:'Lösche…', spamDeleted:(n)=>''+n+' gelöscht',
        spamError:'Fehler', spamNone:'Kein Spam',
        errSend:(e)=>'Fehler: '+e, errNetwork:'Netzwerkfehler', locale:'de-DE',
        statsMsg:'Nachrichten', statsSince:'seit',
        offlineTitle:'Verbindung unterbrochen', offlineSub:'Stelle Verbindung wieder her…', offlineReload:'Neu laden',
        btnClose:'Schließen', statusUpdates:'Status',
        statusArchive:'Archiv', archiveClear:'Archiv leeren', archiveClearConfirm:'Archiv für diesen Kontakt wirklich löschen?',
        archiveOpen:(n)=>n+' abgelaufene Statusmeldung'+(n===1?'':'en')+' ansehen', archiveExport:'Als ZIP exportieren',
        archiveMediaGone:'Medium nicht verfügbar', archiveCleanup:'Fehlerhafte aufräumen',
        archiveCleanupDone:(r,c)=>r+c===0?'Nichts zu tun':''+r+' entfernt'+(c?', '+c+' zu Text konvertiert':''),
        archiveOverviewBtn:'Status-Archiv: Gesamtübersicht', archiveOverviewTitle:'Status-Archiv — Gesamtübersicht',
        archiveOverviewLoading:'Lade Übersicht…', archiveOverviewEmpty:'Noch keine archivierten Statusmeldungen vorhanden.',
        archiveColContact:'Kontakt', archiveColCount:'Einträge', archiveColSize:'Speicher', archiveColPeriod:'Zeitraum', archiveColActions:'Aktionen',
        archiveRowExpired:(n)=>n+' abgelaufen', archiveRowMissing:(n)=>n+' ohne Medium',
        archiveOpenTitle:'Archiv öffnen', archiveOpenNone:'Noch nichts abgelaufen — nichts zu zeigen',
        archiveExportTitle:'Als ZIP exportieren', archiveDeleteTitle:'Archiv dieses Kontakts löschen',
        archiveRowClearConfirm:(name,size)=>'Archiv von '+name+' wirklich löschen? Gibt '+size+' frei.',
        archiveClearAll:'Alle Archive leeren',
        archiveClearAllConfirm:(c,size)=>'Wirklich die Archive aller '+c+' Kontakte löschen? Gibt '+size+' frei. Das lässt sich nicht rückgängig machen.',
        archiveOvTotal:(c,n,size)=>c+' Kontakt'+(c===1?'':'e')+' · '+n+' Eintrag'+(n===1?'':'/Einträge')+' · '+size,
        archiveOvNoFiles:'keine Datei',
        filterContacts:'Kontakte', contactsLoading:'Lade Adressbuch…',
        contactsEmpty:'Keine Kontakte gefunden.', contactsNoChat:'noch kein Chat',
        contactsError:'Adressbuch konnte nicht geladen werden.',
        contactsRefresh:'Adressbuch neu laden',
        searchClear:'Suche leeren',
        loadOlder:'↑ Ältere Nachrichten laden', loadOlderBusy:'lädt…',
        loadOlderCount:(n,total)=>n+' von '+total+' geladen',
        presLoading:'zuletzt online wird geprüft…', presOnline:'online',
        presLastSeen:(w)=>'zuletzt online: '+w, presDenied:'zuletzt online: nicht sichtbar',
        presUnknown:'zuletzt online: keine Angabe',
        blkBlocked:'Du hast diesen Kontakt blockiert',
        blkBlock:'Kontakt blockieren', blkUnblock:'Blockierung aufheben',
        blkConfirmBlock:(n)=>'„'+n+'" wirklich blockieren? Der Kontakt kann dir dann nicht mehr schreiben und sieht dein Profilbild und „zuletzt online" nicht mehr.',
        blkConfirmUnblock:(n)=>'Blockierung von „'+n+'" wirklich aufheben?',
        blkDone:'Kontakt blockiert.', blkUndone:'Blockierung aufgehoben.',
        blkWorking:'Einen Moment…',
        cgDevices:(n)=>n+' verknüpfte Geräte', cgDevice:'1 verknüpftes Gerät',
        cgGroups:(n)=>n===1?'1 gemeinsame Gruppe':n+' gemeinsame Gruppen',
        gsTitle:'In allen Nachrichten suchen', gsPlaceholder:'In allen Nachrichten suchen…',
        gsSearchAll:(q)=>'„'+q+'" in allen Nachrichten suchen',
        gsSearching:'Suche läuft…', gsNoResult:'Keine Nachricht gefunden.',
        gsTooShort:'Bitte mindestens zwei Zeichen eingeben.',
        gsNotStored:'nicht im lokalen Verlauf — öffnet nur den Chat',
        gsFoot:(n,local,remote)=>n+' Treffer · '+local+' aus dem Verlauf'+(remote?' · '+remote+' zusätzlich von WhatsApp':''),
        gsTruncated:(shown,total)=>'zeige '+shown+' von '+total+' Treffern',
        gsJumpFailed:'Die Nachricht steht nicht im geladenen Verlauf.',
        ncTitle:'Rufnummer bei WhatsApp prüfen', ncPlaceholder:'+49 170 1234567',
        ncCheck:'Prüfen', ncChecking:'Wird geprüft…', ncOpenChat:'Chat öffnen',
        ncAsk:(n)=>'„'+n+'" bei WhatsApp prüfen', ncOpen:'Rufnummer prüfen',
        ncYes:'Diese Nummer ist bei WhatsApp.', ncNo:'Diese Nummer ist nicht bei WhatsApp.',
        ncKnown:(n)=>'Gespeichert als '+n, ncNotSaved:'nicht im Adressbuch',
        ncTooShort:'Bitte eine Rufnummer mit 7 bis 15 Ziffern eingeben.',
        presOvTitle:'Zuletzt online — Übersicht', presOvOpen:'Zuletzt online — Übersicht',
        presOvRefresh:'Jetzt aktualisieren', presOvScanning:'Rundlauf läuft…',
        presOvEmpty:'Noch keine Daten. „Jetzt aktualisieren" startet einen Rundlauf.',
        presOvColName:'Kontakt', presOvColState:'Zuletzt online', presOvColChecked:'Geprüft',
        presOvNever:'keine Angabe', presOvDenied:'nicht sichtbar', presOvOnline:'online',
        presOvFoot:(n,when,iv)=>n+' Kontakt'+(n===1?'':'e')+(when?' · Rundlauf '+when:'')
          +(iv?' · automatisch alle '+iv+' Min.':' · automatischer Rundlauf aus'),
        contactsFoot:(n,w)=>n+' Kontakt'+(n===1?'':'e')+' im Adressbuch · '+w+' ohne Chat',
        meProfile:'Mein Profil', meStatusSub:'Status posten · Info bearbeiten',
        msTitle:'Mein Status', msTabText:'Text', msTabMedia:'Bild / Video', msTabTemplates:'Vorlagen', msTabProfile:'Profil',
        msTabPrivacy:'Datenschutz', privTitle:'Wer darf was sehen', privLoading:'Lade Einstellungen…',
        privUnavailable:'WhatsApp Web gibt die Datenschutzeinstellungen gerade nicht her.',
        priv_lastSeen:'Zuletzt online', priv_online:'Online', priv_profilePicture:'Profilbild', priv_about:'Info',
        priv_groupAdd:'Gruppen', priv_callAdd:'Anrufe', priv_readReceipts:'Lesebestätigungen',
        privVal_all:'Jeder', privVal_contacts:'Meine Kontakte', privVal_contact_blacklist:'Meine Kontakte, außer…',
        privVal_none:'Niemand', privVal_match_last_seen:'Wie „Zuletzt online"', privVal_known:'Bekannte Kontakte',
        privHint:'Bei „Meine Kontakte, außer…" wählst du die Ausnahmen direkt hier aus. Ohne Lesebestätigungen siehst du auch bei anderen keine mehr (in Gruppen bleiben sie an).',
        privNoBlacklist:'Für diese Einstellung führt WhatsApp keine Ausnahmeliste.',
        healthTitle:'WhatsApp Web hat umgebaut.',
        healthTitleShape:'WhatsApp antwortet anders als bisher.',
        healthBodyShape:(what)=>'Betroffen: '+what+'. Die Bausteine sind noch da, ihre Antworten haben aber eine andere Form — hier kann etwas falsch angezeigt oder falsch gesetzt werden. Einzelheiten unter /api/selfcheck.',
        healthBody:(what)=>'Diese Funktionen sind davon betroffen und arbeiten gerade nicht: '+what+'. Der Rest läuft weiter. Einzelheiten unter /api/selfcheck.',
        priv_statusAudience:'Statusmeldungen',
        privStatus_contacts:'Meine Kontakte', privStatus_deny:'Meine Kontakte, außer…', privStatus_allow:'Nur teilen mit…',
        privStatusSaved:'Status-Publikum gespeichert',
        privStatusOnlyCount:(n)=>n===1?'1 Kontakt':n+' Kontakte',
        privListEdit:'bearbeiten', privListEmpty:'Noch niemand ausgenommen',
        privListUnavailable:'Ausnahmeliste nicht abrufbar',
        privListCount:(n)=>n===1?'1 Ausnahme':n+' Ausnahmen',
        privListSaved:(n)=>n===1?'Gespeichert — 1 Kontakt ausgenommen':'Gespeichert — '+n+' Kontakte ausgenommen',
        privUnresolved:(n)=>n===1?'1 Kontakt ließ sich nicht zuordnen und wurde übersprungen.':n+' Kontakte ließen sich nicht zuordnen und wurden übersprungen.',
        privPickerTitle:(what)=>what+': wer soll es NICHT sehen?',
        privPickerCount:(n)=>n+' ausgewählt', privPickerSearch:'Kontakt suchen…', privPickerSave:'Übernehmen',
        privFailed:'Ändern hat nicht geklappt.',
        privSaved:(what, val)=>what + ' → ' + val,
        privRejected:(applied)=>'WhatsApp hat das nicht übernommen, es steht weiter auf ' + applied + '.',
        msTextPlaceholder:'Was möchtest du teilen?', msBackground:'Hintergrund', msFont:'Schrift',
        msCaption:'Text zum Bild (optional)', msCaptionPlaceholder:'Bildunterschrift…',
        msTemplatesSaved:'Gespeicherte Vorlagen', msTemplatesEmpty:'Noch keine Vorlagen gespeichert.',
        msTemplateSaveLbl:'Aktuellen Entwurf als Vorlage speichern', msTemplateNamePlaceholder:'Name der Vorlage…',
        msTemplateSave:'Vorlage speichern', msTemplateUpdate:'Vorlage aktualisieren',
        msTemplateHint:'Die Vorlage übernimmt Text, Farbe, Schrift und – falls gewählt – das Bild aus dem Editor.',
        msTemplateNameMissing:'Bitte einen Namen für die Vorlage eingeben.',
        msTemplateSaved:'Vorlage gespeichert.', msTemplateDeleted:'Vorlage gelöscht.',
        msTemplateDeleteConfirm:(n)=>'Vorlage „'+n+'“ wirklich löschen?',
        msTemplateLoaded:(n)=>'Vorlage „'+n+'“ geladen.',
        msTplText:'Text', msTplImage:'Bild', msTplVideo:'Video',
        msAboutLbl:'Info-Text im Profil', msAboutPlaceholder:'Hey! Ich benutze WhatsApp.',
        msAboutSave:'Info speichern', msAboutSaved:'Info gespeichert.',
        msLiveTitle:'Meine laufenden Statusmeldungen', msLiveEmpty:'Zurzeit kein eigener Status aktiv.',
        msLiveLoading:'Lade…', msLiveDelete:'Zurückziehen',
        msLiveDeleteConfirm:'Diesen Status wirklich zurückziehen?', msLiveDeleted:'Status zurückgezogen.',
        msSend:'An Status senden', msSending:'Wird gesendet…',
        msSentText:'Text-Status gepostet.', msSentMedia:'Medien-Status gepostet.',
        msNeedText:'Bitte erst einen Text eingeben.', msNeedFile:'Bitte erst ein Bild oder Video auswählen.',
        msFileTooBig:'Datei zu groß (max. 64 MB).', msVideoNoPreview:'Video ausgewählt – keine Vorschau.',
        msShrinking:'Bild wird verkleinert…',
        msMediaClear:'Auswahl entfernen',
        attachShrunk:(from)=>'verkleinert aus '+from,
        msShrunk:(from,to,w,h)=>'Bild verkleinert: '+from+' → '+to+' ('+w+'×'+h+' Pixel)',
        msShrinkFail:(size)=>'Bild ließ sich nicht verkleinern und bleibt bei '+size+'. Große Uploads können unterwegs abgewiesen werden.',
        msVideoBig:(size)=>'Das Video ist '+size+' groß – große Uploads können unterwegs abgewiesen werden.',
        msTplFileNote:(n)=>'Bild aus Vorlage: '+n,
        msError:(e)=>'Fehler: '+e,
        qrStep1:'Öffne WhatsApp auf deinem Handy', qrStep2:'Verknüpfte Geräte → Gerät hinzufügen', qrStep3:'und scanne den QR-Code',
        consoleHint:'Doppelklick: Console', searchPrev:'Vorheriger', searchNext:'Nächster', consoleFilter:'Text filtern…', videoDeleteDisk:'Video von Disk löschen',
        storageTitle:(mb,mediaMb,at,pct,to)=>'Gesamt /config: '+mb+' MB\\nMedienordner: '+mediaMb+' MB von '+at+' MB ('+pct+'%)\\nAuto-Delete startet bei '+at+' MB, löscht auf '+to+' MB',
      },
      en: {
        spinnerConnecting:'Connecting to WhatsApp…', btnReset:'Reset Session',
        statusConnected:'Connected', statusQR:'Scan QR', statusAuth:'Authenticating…',
        statusInit:'Starting…', statusDisc:'Disconnected', statusAuthFail:'Auth error', statusError:'Error',
        photosOn:'Media ON', photosOff:'Media OFF', btnCleanup:'Delete orphaned media files',
        btnScrollUp:'Scroll up', btnScrollDown:'Scroll down', btnLogout:'Logout',
        filterAll:'All', filterPrivate:'Private', filterGroups:'Groups',
        searchChats:'Search chats', loadingChats:'Loading chats…',
        welcomeMsg:'Select a chat from the list', noChats:'No chats',
        btnBack:'Back',
        ttExport:'Export chat as HTML', ttSpamDelete:'Delete frequently forwarded messages', btnSpamDelete:'Delete Spam',
        ttChatMediaOn:'Media in this chat: ON — click to turn off (nothing gets deleted)',
        ttWatchOff:'Notify me when this contact comes online', ttWatchOn:'Online notification: ON — click to turn off',
        watchOnline:(n)=>n+' is online now', watchPresenceOff:'Not possible: presence_mode is set to off in the add-on options.',
        watchTooMany:'At most 20 contacts at a time.', watchHidden:'Note: this contact hides their online status. WhatsApp then reports nothing and the bell stays silent.',
        watchVisible:'While a bell is on, you appear online to your contacts. The bell turns itself off after the first notification.',
        watchVisibleInterval:(n)=>'Every '+n+' minutes you appear online for a few seconds while a bell is on. The bell turns itself off after the first notification.',
        watchWasOnline:(n,t)=>n+' was online at '+t,
        ttChatMediaOff:'Media in this chat: OFF — existing files are only hidden, click to turn back on',
        ttMuteOff:'Mute chat — moves to the end of the list, no notifications, no longer counted for new messages',
        ttMuteOn:'Chat is muted — click to unmute',
        mutedSection:'Muted',
        ttMsgSearch:'Search messages', msgSearchPlaceholder:'Search…', msgSearchNoResult:'No results',
        deleteMode:'Delete messages', deleteModeCancel:'Cancel', deleteConfirm:(n)=>'Really delete '+n+' message'+(n===1?'':'s')+'?',
        btnEmoji:'Emoji', btnAttach:'Attach file', btnLocation:'Send location', msgInput:'Message…', attachCaption:'Caption (optional)…', btnSend:'Send',
        emojiSearch:'Search…', emojiNone:'No results', emojiRecent:'Recent', emojiCatSmileys:'Smileys & People', emojiCatAnimals:'Animals & Nature', emojiCatFood:'Food & Drink', emojiCatActivity:'Activities', emojiCatTravel:'Travel & Places', emojiCatObjects:'Objects', emojiCatSymbols:'Symbols', emojiCatFlags:'Flags',
        locModalTitle:'Send Location', locLat:'Latitude', locLng:'Longitude', locNameLbl:'Name (optional)', locUseGPS:'Use current position', locSend:'Send', locCancel:'Cancel', locGPSErr:'GPS not available', locLabel:'Location',
        videoDownload:'Download video', docLoad:'Tap to load', docLoading:'Loading…', docTooBig:'Too large to load (max ${VIDEO_MAX_MB} MB)', videoTooBig:'Video — too large (max ${VIDEO_MAX_MB} MB)',
        fwdTitle:'Forward to', searchForward:'Search chat',
        btnCancel:'Cancel', btnDeleteYes:'Yes, delete',
        logoutConfirmMsg:'Do you really want to log out?', btnYes:'Yes', btnNo:'No',
        today:'Today', yesterday:'Yesterday',
        photo:'Photo', voiceMsg:'Voice message', mediaGeneric:'Attachment', media:'[Media]', me:'Me',
        forwarded:'↪ Forwarded', frequentForwarded:'↪↪ Frequently forwarded',
        msgDeleted:'This message was deleted',
        msgDeletedNotice:'Message deleted',
        ttDelete:'Delete', ttReact:'React', ttForward:'Forward', ttReply:'Reply',
        ttRemoveReaction:'Click to remove', ttAddReaction:'Click to react',
        cleanupConfirm:'Delete orphaned media files (photos no longer referenced)?',
        cleanupDone:(d,m)=>d+' file(s) deleted, '+m+' MB freed.',
        cleanupError:(e)=>'Cleanup error: '+e,
        spamModal:(n)=>n+' message'+(n===1?'':'s')+' in this chat '+(n===1?'was':'were')+' frequently forwarded. Delete '+(n===1?'it':'them')+' now?',
        spinnerRestart:'Restarting…', spinnerLogout:'Logged out — loading QR code…',
        spinnerReset:'Session deleted — loading QR code…', spinnerDisconnect:'Disconnected — restarting…',
        spamDeleting:'Deleting…', spamDeleted:(n)=>''+n+' deleted',
        spamError:'Error', spamNone:'No spam',
        errSend:(e)=>'Error: '+e, errNetwork:'Network error', locale:'en-US',
        statsMsg:'messages', statsSince:'since',
        offlineTitle:'Connection lost', offlineSub:'Reconnecting…', offlineReload:'Reload',
        btnClose:'Close', statusUpdates:'Status',
        statusArchive:'Archive', archiveClear:'Clear archive', archiveClearConfirm:'Really delete the archive for this contact?',
        archiveOpen:(n)=>'View '+n+' expired status update'+(n===1?'':'s'), archiveExport:'Export as ZIP',
        archiveMediaGone:'Media unavailable', archiveCleanup:'Clean up broken',
        archiveCleanupDone:(r,c)=>r+c===0?'Nothing to do':''+r+' removed'+(c?', '+c+' converted to text':''),
        archiveOverviewBtn:'Status archive: overview', archiveOverviewTitle:'Status archive — overview',
        archiveOverviewLoading:'Loading overview…', archiveOverviewEmpty:'No archived status updates yet.',
        archiveColContact:'Contact', archiveColCount:'Entries', archiveColSize:'Storage', archiveColPeriod:'Period', archiveColActions:'Actions',
        archiveRowExpired:(n)=>n+' expired', archiveRowMissing:(n)=>n+' without media',
        archiveOpenTitle:'Open archive', archiveOpenNone:'Nothing expired yet — nothing to show',
        archiveExportTitle:'Export as ZIP', archiveDeleteTitle:'Delete this contact\\'s archive',
        archiveRowClearConfirm:(name,size)=>'Really delete the archive of '+name+'? Frees '+size+'.',
        archiveClearAll:'Clear all archives',
        archiveClearAllConfirm:(c,size)=>'Really delete the archives of all '+c+' contacts? Frees '+size+'. This cannot be undone.',
        archiveOvTotal:(c,n,size)=>c+' contact'+(c===1?'':'s')+' · '+n+' entr'+(n===1?'y':'ies')+' · '+size,
        archiveOvNoFiles:'no file',
        filterContacts:'Contacts', contactsLoading:'Loading address book…',
        contactsEmpty:'No contacts found.', contactsNoChat:'no chat yet',
        contactsError:'Could not load the address book.',
        contactsRefresh:'Reload address book',
        searchClear:'Clear search',
        loadOlder:'↑ Load older messages', loadOlderBusy:'loading…',
        loadOlderCount:(n,total)=>n+' of '+total+' loaded',
        presLoading:'checking last seen…', presOnline:'online',
        presLastSeen:(w)=>'last seen: '+w, presDenied:'last seen: not visible',
        presUnknown:'last seen: no information',
        blkBlocked:'You have blocked this contact',
        blkBlock:'Block contact', blkUnblock:'Unblock contact',
        blkConfirmBlock:(n)=>'Really block "'+n+'"? They will no longer be able to message you and will not see your profile picture or last seen.',
        blkConfirmUnblock:(n)=>'Really unblock "'+n+'"?',
        blkDone:'Contact blocked.', blkUndone:'Contact unblocked.',
        blkWorking:'One moment…',
        cgDevices:(n)=>n+' linked devices', cgDevice:'1 linked device',
        cgGroups:(n)=>n===1?'1 group in common':n+' groups in common',
        gsTitle:'Search all messages', gsPlaceholder:'Search all messages…',
        gsSearchAll:(q)=>'Search all messages for "'+q+'"',
        gsSearching:'Searching…', gsNoResult:'No message found.',
        gsTooShort:'Please enter at least two characters.',
        gsNotStored:'not in the local history — only opens the chat',
        gsFoot:(n,local,remote)=>n+' hits · '+local+' from the history'+(remote?' · '+remote+' extra from WhatsApp':''),
        gsTruncated:(shown,total)=>'showing '+shown+' of '+total+' hits',
        gsJumpFailed:'That message is not in the loaded history.',
        ncTitle:'Check a number on WhatsApp', ncPlaceholder:'+49 170 1234567',
        ncCheck:'Check', ncChecking:'Checking…', ncOpenChat:'Open chat',
        ncAsk:(n)=>'Check "'+n+'" on WhatsApp', ncOpen:'Check a number',
        ncYes:'This number is on WhatsApp.', ncNo:'This number is not on WhatsApp.',
        ncKnown:(n)=>'Saved as '+n, ncNotSaved:'not in your address book',
        ncTooShort:'Please enter a number with 7 to 15 digits.',
        presOvTitle:'Last seen — overview', presOvOpen:'Last seen — overview',
        presOvRefresh:'Refresh now', presOvScanning:'sweep running…',
        presOvEmpty:'No data yet. "Refresh now" starts a sweep.',
        presOvColName:'Contact', presOvColState:'Last seen', presOvColChecked:'Checked',
        presOvNever:'no information', presOvDenied:'not visible', presOvOnline:'online',
        presOvFoot:(n,when,iv)=>n+' contact'+(n===1?'':'s')+(when?' · sweep '+when:'')
          +(iv?' · automatically every '+iv+' min':' · automatic sweep off'),
        contactsFoot:(n,w)=>n+' contact'+(n===1?'':'s')+' in the address book · '+w+' without a chat',
        meProfile:'My profile', meStatusSub:'Post a status · edit info',
        msTitle:'My status', msTabText:'Text', msTabMedia:'Photo / video', msTabTemplates:'Templates', msTabProfile:'Profile',
        msTabPrivacy:'Privacy', privTitle:'Who can see what', privLoading:'Loading settings…',
        privUnavailable:'WhatsApp Web is not exposing the privacy settings right now.',
        priv_lastSeen:'Last seen', priv_online:'Online', priv_profilePicture:'Profile photo', priv_about:'About',
        priv_groupAdd:'Groups', priv_callAdd:'Calls', priv_readReceipts:'Read receipts',
        privVal_all:'Everyone', privVal_contacts:'My contacts', privVal_contact_blacklist:'My contacts except…',
        privVal_none:'Nobody', privVal_match_last_seen:'Same as last seen', privVal_known:'Known contacts',
        privHint:'For "My contacts except…" you pick the exceptions right here. With read receipts off you will not see them from others either (they stay on in groups).',
        privNoBlacklist:'WhatsApp keeps no exception list for this setting.',
        healthTitle:'WhatsApp Web has changed.',
        healthTitleShape:'WhatsApp is answering differently than before.',
        healthBodyShape:(what)=>'Affected: '+what+'. The internals are still there, but their answers have a different shape — things may be shown or set incorrectly. Details at /api/selfcheck.',
        healthBody:(what)=>'These features are affected and are not working right now: '+what+'. Everything else keeps running. Details at /api/selfcheck.',
        priv_statusAudience:'Status updates',
        privStatus_contacts:'My contacts', privStatus_deny:'My contacts except…', privStatus_allow:'Only share with…',
        privStatusSaved:'Status audience saved',
        privStatusOnlyCount:(n)=>n===1?'1 contact':n+' contacts',
        privListEdit:'edit', privListEmpty:'Nobody excluded yet',
        privListUnavailable:'Exception list not available',
        privListCount:(n)=>n===1?'1 exception':n+' exceptions',
        privListSaved:(n)=>n===1?'Saved — 1 contact excluded':'Saved — '+n+' contacts excluded',
        privUnresolved:(n)=>n===1?'1 contact could not be matched and was skipped.':n+' contacts could not be matched and were skipped.',
        privPickerTitle:(what)=>what+': who should NOT see it?',
        privPickerCount:(n)=>n+' selected', privPickerSearch:'Search contact…', privPickerSave:'Apply',
        privFailed:'Could not change the setting.',
        privSaved:(what, val)=>what + ' → ' + val,
        privRejected:(applied)=>'WhatsApp did not accept it, it is still set to ' + applied + '.',
        msTextPlaceholder:'What do you want to share?', msBackground:'Background', msFont:'Font',
        msCaption:'Caption (optional)', msCaptionPlaceholder:'Caption…',
        msTemplatesSaved:'Saved templates', msTemplatesEmpty:'No templates saved yet.',
        msTemplateSaveLbl:'Save the current draft as a template', msTemplateNamePlaceholder:'Template name…',
        msTemplateSave:'Save template', msTemplateUpdate:'Update template',
        msTemplateHint:'The template keeps text, colour, font and – if picked – the image from the editor.',
        msTemplateNameMissing:'Please enter a name for the template.',
        msTemplateSaved:'Template saved.', msTemplateDeleted:'Template deleted.',
        msTemplateDeleteConfirm:(n)=>'Really delete the template "'+n+'"?',
        msTemplateLoaded:(n)=>'Template "'+n+'" loaded.',
        msTplText:'Text', msTplImage:'Image', msTplVideo:'Video',
        msAboutLbl:'About text in your profile', msAboutPlaceholder:'Hey there! I am using WhatsApp.',
        msAboutSave:'Save about', msAboutSaved:'About saved.',
        msLiveTitle:'My live status updates', msLiveEmpty:'No status of your own is active right now.',
        msLiveLoading:'Loading…', msLiveDelete:'Revoke',
        msLiveDeleteConfirm:'Really revoke this status?', msLiveDeleted:'Status revoked.',
        msSend:'Post to status', msSending:'Sending…',
        msSentText:'Text status posted.', msSentMedia:'Media status posted.',
        msNeedText:'Please enter some text first.', msNeedFile:'Please pick a photo or video first.',
        msFileTooBig:'File too large (max. 64 MB).', msVideoNoPreview:'Video selected – no preview.',
        msShrinking:'Shrinking image…',
        msMediaClear:'Remove selection',
        attachShrunk:(from)=>'shrunk from '+from,
        msShrunk:(from,to,w,h)=>'Image shrunk: '+from+' → '+to+' ('+w+'×'+h+' pixels)',
        msShrinkFail:(size)=>'Could not shrink the image, it stays at '+size+'. Large uploads may be rejected on the way.',
        msVideoBig:(size)=>'The video is '+size+' – large uploads may be rejected on the way.',
        msTplFileNote:(n)=>'Image from template: '+n,
        msError:(e)=>'Error: '+e,
        qrStep1:'Open WhatsApp on your phone', qrStep2:'Linked devices → Link a device', qrStep3:'and scan the QR code',
        consoleHint:'Double-click: console', searchPrev:'Previous', searchNext:'Next', consoleFilter:'Filter text…', videoDeleteDisk:'Delete video from disk',
        storageTitle:(mb,mediaMb,at,pct,to)=>'Total /config: '+mb+' MB\\nMedia folder: '+mediaMb+' MB of '+at+' MB ('+pct+'%)\\nAuto-delete starts at '+at+' MB, cleans to '+to+' MB',
      },
      es: {
        spinnerConnecting:'Conectando con WhatsApp…', btnReset:'Restablecer sesión',
        statusConnected:'Conectado', statusQR:'Escanear QR', statusAuth:'Autenticando…',
        statusInit:'Iniciando…', statusDisc:'Desconectado', statusAuthFail:'Error de autenticación', statusError:'Error',
        photosOn:'Multimedia ACTIVADO', photosOff:'Multimedia DESACTIVADO', btnCleanup:'Eliminar archivos multimedia huérfanos',
        btnScrollUp:'Ir arriba', btnScrollDown:'Ir abajo', btnLogout:'Cerrar sesión',
        filterAll:'Todos', filterPrivate:'Privados', filterGroups:'Grupos',
        searchChats:'Buscar chats', loadingChats:'Cargando chats…',
        welcomeMsg:'Selecciona un chat de la lista', noChats:'No hay chats',
        btnBack:'Atrás',
        ttExport:'Exportar chat como HTML', ttSpamDelete:'Eliminar mensajes reenviados con frecuencia', btnSpamDelete:'Eliminar spam',
        ttChatMediaOn:'Multimedia en este chat: ACTIVADO — haz clic para desactivarlo (no se elimina nada)',
        ttWatchOff:'Avisarme cuando este contacto se conecte', ttWatchOn:'Aviso de conexión: ACTIVADO — haz clic para desactivarlo',
        watchOnline:(n)=>n+' está en línea ahora', watchPresenceOff:'No es posible: presence_mode está en off en las opciones del complemento.',
        watchTooMany:'Como máximo 20 contactos a la vez.', watchHidden:'Aviso: este contacto oculta su estado en línea. WhatsApp no informa nada y la campana no sonará.',
        watchVisible:'Mientras haya una campana activa, apareces en línea para tus contactos. La campana se apaga sola tras el primer aviso.',
        watchVisibleInterval:(n)=>'Cada '+n+' minutos apareces en línea unos segundos mientras haya una campana activa. La campana se apaga sola tras el primer aviso.',
        watchWasOnline:(n,t)=>n+' estuvo en línea a las '+t,
        ttChatMediaOff:'Multimedia en este chat: DESACTIVADO — los archivos existentes solo se ocultan; haz clic para volver a activarlo',
        ttMuteOff:'Silenciar chat — pasa al final de la lista, sin notificaciones, ya no cuenta para mensajes nuevos',
        ttMuteOn:'Chat silenciado — haz clic para quitar el silencio',
        mutedSection:'Silenciados',
        ttMsgSearch:'Buscar mensajes', msgSearchPlaceholder:'Buscar…', msgSearchNoResult:'Sin resultados',
        deleteMode:'Eliminar mensajes', deleteModeCancel:'Cancelar', deleteConfirm:(n)=>'¿Seguro que quieres eliminar '+n+(n===1?' mensaje':' mensajes')+'?',
        btnEmoji:'Emoji', btnAttach:'Adjuntar archivo', btnLocation:'Enviar ubicación', msgInput:'Mensaje…', attachCaption:'Pie de foto (opcional)…', btnSend:'Enviar',
        emojiSearch:'Buscar…', emojiNone:'Sin resultados', emojiRecent:'Recientes', emojiCatSmileys:'Emoticonos y personas', emojiCatAnimals:'Animales y naturaleza', emojiCatFood:'Comida y bebida', emojiCatActivity:'Actividades', emojiCatTravel:'Viajes y lugares', emojiCatObjects:'Objetos', emojiCatSymbols:'Símbolos', emojiCatFlags:'Banderas',
        locModalTitle:'Enviar ubicación', locLat:'Latitud', locLng:'Longitud', locNameLbl:'Nombre (opcional)', locUseGPS:'Usar la posición actual', locSend:'Enviar', locCancel:'Cancelar', locGPSErr:'GPS no disponible', locLabel:'Ubicación',
        videoDownload:'Descargar vídeo', docLoad:'Toca para cargar', docLoading:'Cargando…', docTooBig:'Demasiado grande (máx. ${VIDEO_MAX_MB} MB)', videoTooBig:'Vídeo — demasiado grande (máx. ${VIDEO_MAX_MB} MB)',
        fwdTitle:'Reenviar a', searchForward:'Buscar chat',
        btnCancel:'Cancelar', btnDeleteYes:'Sí, eliminar',
        logoutConfirmMsg:'¿Seguro que quieres cerrar sesión?', btnYes:'Sí', btnNo:'No',
        today:'Hoy', yesterday:'Ayer',
        photo:'Foto', voiceMsg:'Mensaje de voz', mediaGeneric:'Adjunto', media:'[Multimedia]', me:'Yo',
        forwarded:'↪ Reenviado', frequentForwarded:'↪↪ Reenviado muchas veces',
        msgDeleted:'Se eliminó este mensaje',
        msgDeletedNotice:'Mensaje eliminado',
        ttDelete:'Eliminar', ttReact:'Reaccionar', ttForward:'Reenviar', ttReply:'Responder',
        ttRemoveReaction:'Haz clic para quitarla', ttAddReaction:'Haz clic para reaccionar',
        cleanupConfirm:'¿Eliminar archivos multimedia huérfanos (fotos que ya no se usan)?',
        cleanupDone:(d,m)=>d+' archivo(s) eliminado(s), '+m+' MB liberados.',
        cleanupError:(e)=>'Error en la limpieza: '+e,
        spamModal:(n)=>n===1?'1 mensaje de este chat se ha reenviado muchas veces. ¿Eliminarlo ahora?':n+' mensajes de este chat se han reenviado muchas veces. ¿Eliminarlos ahora?',
        spinnerRestart:'Reiniciando…', spinnerLogout:'Sesión cerrada — cargando código QR…',
        spinnerReset:'Sesión eliminada — cargando código QR…', spinnerDisconnect:'Desconectado — reiniciando…',
        spamDeleting:'Eliminando…', spamDeleted:(n)=>''+n+(n===1?' eliminado':' eliminados'),
        spamError:'Error', spamNone:'Sin spam',
        errSend:(e)=>'Error: '+e, errNetwork:'Error de red', locale:'es-ES',
        statsMsg:'mensajes', statsSince:'desde',
        offlineTitle:'Conexión perdida', offlineSub:'Reconectando…', offlineReload:'Recargar',
        btnClose:'Cerrar', statusUpdates:'Estados',
        statusArchive:'Archivo', archiveClear:'Vaciar archivo', archiveClearConfirm:'¿Seguro que quieres eliminar el archivo de este contacto?',
        archiveOpen:(n)=>n===1?'Ver 1 estado caducado':'Ver '+n+' estados caducados', archiveExport:'Exportar como ZIP',
        archiveMediaGone:'Archivo multimedia no disponible', archiveCleanup:'Limpiar entradas dañadas',
        archiveCleanupDone:(r,c)=>r+c===0?'Nada que hacer':''+r+' eliminado(s)'+(c?', '+c+' convertido(s) a texto':''),
        archiveOverviewBtn:'Archivo de estados: resumen', archiveOverviewTitle:'Archivo de estados — resumen',
        archiveOverviewLoading:'Cargando resumen…', archiveOverviewEmpty:'Aún no hay estados archivados.',
        archiveColContact:'Contacto', archiveColCount:'Entradas', archiveColSize:'Espacio', archiveColPeriod:'Periodo', archiveColActions:'Acciones',
        archiveRowExpired:(n)=>n+(n===1?' caducado':' caducados'), archiveRowMissing:(n)=>n+' sin multimedia',
        archiveOpenTitle:'Abrir archivo', archiveOpenNone:'Aún no ha caducado nada — no hay nada que mostrar',
        archiveExportTitle:'Exportar como ZIP', archiveDeleteTitle:'Eliminar el archivo de este contacto',
        archiveRowClearConfirm:(name,size)=>'¿Seguro que quieres eliminar el archivo de '+name+'? Se liberan '+size+'.',
        archiveClearAll:'Vaciar todos los archivos',
        archiveClearAllConfirm:(c,size)=>'¿Seguro que quieres eliminar los archivos de los '+c+' contactos? Se liberan '+size+'. No se puede deshacer.',
        archiveOvTotal:(c,n,size)=>c+(c===1?' contacto':' contactos')+' · '+n+(n===1?' entrada':' entradas')+' · '+size,
        archiveOvNoFiles:'ningún archivo',
        filterContacts:'Contactos', contactsLoading:'Cargando la libreta de direcciones…',
        contactsEmpty:'No se han encontrado contactos.', contactsNoChat:'aún sin chat',
        contactsError:'No se ha podido cargar la libreta de direcciones.',
        contactsRefresh:'Recargar la libreta de direcciones',
        searchClear:'Borrar búsqueda',
        loadOlder:'↑ Cargar mensajes anteriores', loadOlderBusy:'cargando…',
        loadOlderCount:(n,total)=>n+' de '+total+' cargados',
        presLoading:'comprobando la última conexión…', presOnline:'en línea',
        presLastSeen:(w)=>'últ. vez: '+w, presDenied:'últ. vez: no visible',
        presUnknown:'últ. vez: sin información',
        blkBlocked:'Has bloqueado a este contacto',
        blkBlock:'Bloquear contacto', blkUnblock:'Desbloquear contacto',
        blkConfirmBlock:(n)=>'¿Seguro que quieres bloquear a «'+n+'»? Ya no podrá escribirte ni verá tu foto de perfil ni tu última conexión.',
        blkConfirmUnblock:(n)=>'¿Seguro que quieres desbloquear a «'+n+'»?',
        blkDone:'Contacto bloqueado.', blkUndone:'Contacto desbloqueado.',
        blkWorking:'Un momento…',
        cgDevices:(n)=>n+' dispositivos vinculados', cgDevice:'1 dispositivo vinculado',
        cgGroups:(n)=>n===1?'1 grupo en común':n+' grupos en común',
        gsTitle:'Buscar en todos los mensajes', gsPlaceholder:'Buscar en todos los mensajes…',
        gsSearchAll:(q)=>'Buscar «'+q+'» en todos los mensajes',
        gsSearching:'Buscando…', gsNoResult:'No se ha encontrado ningún mensaje.',
        gsTooShort:'Escribe al menos dos caracteres.',
        gsNotStored:'no está en el historial local — solo abre el chat',
        gsFoot:(n,local,remote)=>n+' resultados · '+local+' del historial'+(remote?' · '+remote+' adicionales de WhatsApp':''),
        gsTruncated:(shown,total)=>'se muestran '+shown+' de '+total+' resultados',
        gsJumpFailed:'Ese mensaje no está en el historial cargado.',
        ncTitle:'Comprobar un número en WhatsApp', ncPlaceholder:'+34 612 345 678',
        ncCheck:'Comprobar', ncChecking:'Comprobando…', ncOpenChat:'Abrir chat',
        ncAsk:(n)=>'Comprobar «'+n+'» en WhatsApp', ncOpen:'Comprobar un número',
        ncYes:'Este número está en WhatsApp.', ncNo:'Este número no está en WhatsApp.',
        ncKnown:(n)=>'Guardado como '+n, ncNotSaved:'no está en tu libreta de direcciones',
        ncTooShort:'Introduce un número de 7 a 15 dígitos.',
        presOvTitle:'Última conexión — resumen', presOvOpen:'Última conexión — resumen',
        presOvRefresh:'Actualizar ahora', presOvScanning:'comprobación en curso…',
        presOvEmpty:'Aún no hay datos. «Actualizar ahora» inicia una comprobación.',
        presOvColName:'Contacto', presOvColState:'Última conexión', presOvColChecked:'Comprobado',
        presOvNever:'sin información', presOvDenied:'no visible', presOvOnline:'en línea',
        presOvFoot:(n,when,iv)=>n+(n===1?' contacto':' contactos')+(when?' · comprobación '+when:'')
          +(iv?' · automáticamente cada '+iv+' min':' · comprobación automática desactivada'),
        contactsFoot:(n,w)=>n+(n===1?' contacto':' contactos')+' en la libreta de direcciones · '+w+' sin chat',
        meProfile:'Mi perfil', meStatusSub:'Publicar un estado · editar info.',
        msTitle:'Mi estado', msTabText:'Texto', msTabMedia:'Foto / vídeo', msTabTemplates:'Plantillas', msTabProfile:'Perfil',
        msTabPrivacy:'Privacidad', privTitle:'Quién puede ver qué', privLoading:'Cargando ajustes…',
        privUnavailable:'WhatsApp Web no ofrece los ajustes de privacidad en este momento.',
        priv_lastSeen:'Última vez', priv_online:'En línea', priv_profilePicture:'Foto de perfil', priv_about:'Info.',
        priv_groupAdd:'Grupos', priv_callAdd:'Llamadas', priv_readReceipts:'Confirmaciones de lectura',
        privVal_all:'Todos', privVal_contacts:'Mis contactos', privVal_contact_blacklist:'Mis contactos, excepto…',
        privVal_none:'Nadie', privVal_match_last_seen:'Igual que la última vez', privVal_known:'Contactos conocidos',
        privHint:'Para «Mis contactos, excepto…» eliges las excepciones aquí mismo. Si desactivas las confirmaciones de lectura, tampoco verás las de los demás (en los grupos siguen activas).',
        privNoBlacklist:'WhatsApp no guarda ninguna lista de excepciones para este ajuste.',
        healthTitle:'WhatsApp Web ha cambiado.',
        healthTitleShape:'WhatsApp responde de forma distinta a antes.',
        healthBodyShape:(what)=>'Afectado: '+what+'. Las funciones internas siguen ahí, pero sus respuestas tienen otro formato; puede que algo se muestre o se configure mal. Detalles en /api/selfcheck.',
        healthBody:(what)=>'Estas funciones están afectadas y no funcionan en este momento: '+what+'. Todo lo demás sigue funcionando. Detalles en /api/selfcheck.',
        priv_statusAudience:'Estados',
        privStatus_contacts:'Mis contactos', privStatus_deny:'Mis contactos, excepto…', privStatus_allow:'Solo compartir con…',
        privStatusSaved:'Destinatarios del estado guardados',
        privStatusOnlyCount:(n)=>n===1?'1 contacto':n+' contactos',
        privListEdit:'editar', privListEmpty:'Aún no hay nadie excluido',
        privListUnavailable:'Lista de excepciones no disponible',
        privListCount:(n)=>n===1?'1 excepción':n+' excepciones',
        privListSaved:(n)=>n===1?'Guardado — 1 contacto excluido':'Guardado — '+n+' contactos excluidos',
        privUnresolved:(n)=>n===1?'No se ha podido identificar 1 contacto y se ha omitido.':'No se han podido identificar '+n+' contactos y se han omitido.',
        privPickerTitle:(what)=>what+': ¿quién NO debe verlo?',
        privPickerCount:(n)=>n+' seleccionados', privPickerSearch:'Buscar contacto…', privPickerSave:'Aplicar',
        privFailed:'No se ha podido cambiar el ajuste.',
        privSaved:(what, val)=>what + ' → ' + val,
        privRejected:(applied)=>'WhatsApp no lo ha aceptado; sigue configurado como ' + applied + '.',
        msTextPlaceholder:'¿Qué quieres compartir?', msBackground:'Fondo', msFont:'Fuente',
        msCaption:'Pie de foto (opcional)', msCaptionPlaceholder:'Pie de foto…',
        msTemplatesSaved:'Plantillas guardadas', msTemplatesEmpty:'Aún no hay plantillas guardadas.',
        msTemplateSaveLbl:'Guardar el borrador actual como plantilla', msTemplateNamePlaceholder:'Nombre de la plantilla…',
        msTemplateSave:'Guardar plantilla', msTemplateUpdate:'Actualizar plantilla',
        msTemplateHint:'La plantilla guarda el texto, el color, la fuente y, si se ha elegido, la imagen del editor.',
        msTemplateNameMissing:'Escribe un nombre para la plantilla.',
        msTemplateSaved:'Plantilla guardada.', msTemplateDeleted:'Plantilla eliminada.',
        msTemplateDeleteConfirm:(n)=>'¿Seguro que quieres eliminar la plantilla «'+n+'»?',
        msTemplateLoaded:(n)=>'Plantilla «'+n+'» cargada.',
        msTplText:'Texto', msTplImage:'Imagen', msTplVideo:'Vídeo',
        msAboutLbl:'Texto de info. de tu perfil', msAboutPlaceholder:'¡Hola! Estoy usando WhatsApp.',
        msAboutSave:'Guardar info.', msAboutSaved:'Info. guardada.',
        msLiveTitle:'Mis estados activos', msLiveEmpty:'Ahora mismo no tienes ningún estado activo.',
        msLiveLoading:'Cargando…', msLiveDelete:'Retirar',
        msLiveDeleteConfirm:'¿Seguro que quieres retirar este estado?', msLiveDeleted:'Estado retirado.',
        msSend:'Publicar en estados', msSending:'Enviando…',
        msSentText:'Estado de texto publicado.', msSentMedia:'Estado multimedia publicado.',
        msNeedText:'Escribe primero un texto.', msNeedFile:'Elige primero una foto o un vídeo.',
        msFileTooBig:'Archivo demasiado grande (máx. 64 MB).', msVideoNoPreview:'Vídeo seleccionado – sin vista previa.',
        msShrinking:'Reduciendo la imagen…',
        msMediaClear:'Quitar selección',
        attachShrunk:(from)=>'reducido desde '+from,
        msShrunk:(from,to,w,h)=>'Imagen reducida: '+from+' → '+to+' ('+w+'×'+h+' píxeles)',
        msShrinkFail:(size)=>'No se ha podido reducir la imagen; se queda en '+size+'. Es posible que se rechacen las subidas grandes por el camino.',
        msVideoBig:(size)=>'El vídeo ocupa '+size+'; es posible que se rechacen las subidas grandes por el camino.',
        msTplFileNote:(n)=>'Imagen de la plantilla: '+n,
        msError:(e)=>'Error: '+e,
        qrStep1:'Abre WhatsApp en tu móvil', qrStep2:'Dispositivos vinculados → Vincular un dispositivo', qrStep3:'y escanea el código QR',
        consoleHint:'Doble clic: consola', searchPrev:'Anterior', searchNext:'Siguiente', consoleFilter:'Filtrar texto…', videoDeleteDisk:'Eliminar vídeo del disco',
        storageTitle:(mb,mediaMb,at,pct,to)=>'Total /config: '+mb+' MB\\nCarpeta multimedia: '+mediaMb+' MB de '+at+' MB ('+pct+'%)\\nEl borrado automático empieza en '+at+' MB y reduce a '+to+' MB',
      },
    };
    const _browserLang = (() => { const l = (navigator.language || '').toLowerCase(); return l.startsWith('de') ? 'de' : l.startsWith('es') ? 'es' : 'en'; })();
    let lang = localStorage.getItem('wa_lang') || _browserLang;
    if (!LANG[lang]) lang = 'en';
    function t(key) { const v = LANG[lang][key]; return (typeof v === 'function' || v === undefined) ? (LANG.de[key] || key) : v; }
    function tf(key, ...args) { const v = LANG[lang][key]; return typeof v === 'function' ? v(...args) : (LANG.de[key] ? LANG.de[key](...args) : key); }
    function applyLang() {
      document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
      document.querySelectorAll('[data-i18n-pl]').forEach(el => { el.placeholder = t(el.dataset.i18nPl); });
      document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
      const lb = document.getElementById('lang-btn');
      if (lb) lb.textContent = lang.toUpperCase();
      document.documentElement.lang = lang;
      const ptb = document.getElementById('photo-toggle');
      if (ptb) ptb.title = document.body.classList.contains('hide-photos') ? t('photosOff') : t('photosOn');
      if (typeof applyChatMediaState === 'function') applyChatMediaState();
    }
    function switchLang() {
      lang = lang === 'de' ? 'en' : lang === 'en' ? 'es' : 'de';
      localStorage.setItem('wa_lang', lang);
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
      localStorage.setItem('wa_theme', nowDark ? 'light' : 'dark');
      applyTheme();
    }
    (function() {
      var saved = localStorage.getItem('wa_theme');
      if (saved) {
        document.documentElement.classList.remove('dark', 'light');
        document.documentElement.classList.add(saved);
      }
      applyTheme();
    })();
    // ── Avatar-System: nachgelagert, max 2 parallel ──────────────────────────────
    const _avatarState = new Map(); // chatId → 'loading'|'loaded'|'failed'
    const _avatarUrl   = new Map(); // chatId → resolved img.src (absolute URL)
    const _avatarQueue = [];
    let   _avatarActive = 0;
    const AVATAR_CONCURRENCY = 2;

    function applyAvatar(avEl, chatId) {
      const src = _avatarUrl.get(chatId);
      if (!src || avEl.querySelector('img[data-avatar]')) return;
      const i = document.createElement('img');
      i.setAttribute('data-avatar', '1');
      i.src = src;
      avEl.textContent = '';
      avEl.style.background = 'none';
      avEl.appendChild(i);
    }

    function queueAvatars(chats) {
      for (const chat of chats) {
        if (!chat.isGroup && !_avatarState.has(chat.id)) {
          _avatarQueue.push(chat.id);
        }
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
          _avatarState.set(chatId, 'loaded');
          _avatarUrl.set(chatId, img.src);
          document.querySelectorAll('[data-avid="' + chatId + '"]').forEach(el => applyAvatar(el, chatId));
          _avatarActive--;
          drainAvatarQueue();
        };
        img.onerror = () => {
          _avatarState.set(chatId, 'failed');
          _avatarActive--;
          drainAvatarQueue();
        };
        img.src = 'api/avatar/' + encodeURIComponent(chatId);
      }
    }
    let currentStatus = '';
    let selectedChatId = null;
    let selectedChatPhone = null;
    let isDeleteMode = false;
    const selectedMsgs = new Set();
    function toggleDeleteMode() {
      if (!isDeleteMode) { enterDeleteMode(); return; }
      if (selectedMsgs.size > 0) confirmDeleteSelected(); else exitDeleteMode();
    }
    function enterDeleteMode() {
      isDeleteMode = true; selectedMsgs.clear(); updateDeleteBtn();
      document.getElementById('messages').classList.add('delete-mode');
    }
    function exitDeleteMode() {
      isDeleteMode = false; selectedMsgs.clear();
      document.querySelectorAll('#messages .bubble-wrap.selected').forEach(function(w){ w.classList.remove('selected'); });
      updateDeleteBtn();
      document.getElementById('messages').classList.remove('delete-mode');
    }
    function updateDeleteBtn() {
      var btn = document.getElementById('delete-mode-btn');
      if (!btn) return;
      var n = selectedMsgs.size;
      if (!isDeleteMode) { btn.innerHTML = '${_SVG.x}'; btn.classList.remove('active'); btn.title = t('deleteMode'); }
      else if (n === 0) { btn.innerHTML = '${_SVG.x}'; btn.classList.add('active'); btn.title = t('deleteModeCancel'); }
      else { btn.innerHTML = n + ' ${_SVG.trash}'; btn.classList.add('active'); btn.title = tf('deleteConfirm', n); }
    }
    async function confirmDeleteSelected() {
      var n = selectedMsgs.size;
      if (!confirm(tf('deleteConfirm', n))) return;
      var chatId = selectedChatId;
      var ids = Array.from(selectedMsgs);
      exitDeleteMode();
      await fetch('api/messages/delete-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: chatId, msgIds: ids })
      });
      await reloadMessages(chatId);
    }
    function openLocationModal() {
      document.getElementById('loc-lat').value = '';
      document.getElementById('loc-lng').value = '';
      document.getElementById('loc-name').value = '';
      document.getElementById('location-modal').style.display = 'flex';
      document.getElementById('loc-lat').focus();
    }
    function closeLocationModal() { document.getElementById('location-modal').style.display = 'none'; }
    function useGPSLocation() {
      if (!navigator.geolocation) { alert(t('locGPSErr')); return; }
      navigator.geolocation.getCurrentPosition(function(pos) {
        document.getElementById('loc-lat').value = pos.coords.latitude.toFixed(6);
        document.getElementById('loc-lng').value = pos.coords.longitude.toFixed(6);
      }, function() { alert(t('locGPSErr')); });
    }
    async function sendLocationMsg() {
      var lat = parseFloat(document.getElementById('loc-lat').value);
      var lng = parseFloat(document.getElementById('loc-lng').value);
      var name = document.getElementById('loc-name').value.trim();
      if (isNaN(lat) || isNaN(lng)) return;
      closeLocationModal();
      try {
        await fetch('api/send-location', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: selectedChatId, lat: lat, lng: lng, locName: name }) });
        await reloadMessages(selectedChatId);
      } catch(e) { console.error('sendLocation:', e.message); }
    }
    async function fetchWAVideo(el) {
      const msgId = el.dataset.msgid;
      const chatId = el.dataset.chatid || selectedChatId;
      const isDoc = el.dataset.kind === 'doc';
      const hint = isDoc ? el.querySelector('.doc-hint') : el;
      if (hint) hint.textContent = isDoc ? t('docLoading') : '…';
      el.style.pointerEvents = 'none';
      try {
        const r = await fetch('api/fetch-video', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msgId, chatId }) }).then(r => r.json());
        if (r.error === 'too_large') { if (isDoc) { if (hint) hint.textContent = t('docTooBig'); return; } el.textContent = t('videoTooBig'); el.style.textDecoration = 'none'; el.style.cursor = 'default'; el.onclick = null; return; }
        if (r.success) { await reloadMessages(selectedChatId); loadStorage(); }
        else { if (hint) hint.textContent = t('spamError'); el.style.pointerEvents = ''; }
      } catch(e) { if (hint) hint.textContent = t('spamError'); el.style.pointerEvents = ''; }
    }
    async function deleteWAVideo(msgId) {
      try {
        await fetch('api/delete-video', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msgId, chatId: selectedChatId }) });
        await reloadMessages(selectedChatId);
        loadStorage();
      } catch(e) { console.error('deleteWAVideo:', e.message); }
    }
    let lastMsgTime = {};
    let allChats = [];
    let lastSeenTime = {};
    let _statusChatIds = new Set();
    // Blockierte Kontakte: WhatsApp fuehrt sie unter der ID des Adressbuchs, die
    // Chats laufen teils unter @lid — deshalb zusaetzlich ueber die Rufnummer
    // vergleichen, sonst fehlt das Schloss genau dort, wo es hingehoert.
    let _blockedIds = new Set(), _blockedNumbers = new Set();

    function isBlockedChat(chat) {
      if (!chat || chat.isGroup) return false;
      const id = chat.id || '';
      if (_blockedIds.has(id)) return true;
      const num = String(chat.phone || '').replace(/\\D/g, '') || (id.endsWith('@c.us') ? id.split('@')[0] : '');
      return !!num && _blockedNumbers.has(num);
    }

    async function pollBlocked() {
      if (currentStatus !== 'connected') return;
      try {
        const d = await fetch('api/blocked').then(apiJson);
        const list = d.contacts || [];
        _blockedIds = new Set(list.map(c => c.id));
        _blockedNumbers = new Set(list.map(c => String(c.number || '').replace(/\\D/g, '')).filter(Boolean));
        renderChatList(allChats);
      } catch (e) {}
    }

    setInterval(() => { if (!document.hidden) pollBlocked(); }, 300000);

    async function pollStatuses() {
      if (document.hidden || currentStatus !== 'connected') return;
      try {
        const sd = await fetch('api/statuses-available').then(r => r.json());
        _statusChatIds = new Set(sd.ids || []);
        renderChatList(allChats);
      } catch(e) {}
    }
    let atBottom = true;

    const msgList = document.getElementById('messages');
    msgList.addEventListener('scroll', () => {
      atBottom = msgList.scrollTop + msgList.clientHeight >= msgList.scrollHeight - 30;
      // Oben angekommen: aeltere Nachrichten von selbst nachladen
      if (msgList.scrollTop < 60 && selectedChatId) loadOlderMessages(selectedChatId);
    });

    const COLORS = ['#e67e22','#d35400','#27ae60','#34b7f1','#00bcd4','#9c27b0','#ff5722','#607d8b','#e91e63','#3f51b5'];
    function avatarColor(name) {
      let h = 0;
      for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
      return COLORS[Math.abs(h) % COLORS.length];
    }
    function avatarInitials(name) {
      const p = name.trim().split(/\\s+/);
      return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : name.slice(0,2).toUpperCase();
    }

    function fmtTime(ts) {
      return new Date(ts).toLocaleTimeString(t('locale'), { hour:'2-digit', minute:'2-digit' });
    }
    function fmtDate(ts) {
      const d = new Date(ts), now = new Date();
      if (d.toDateString() === now.toDateString()) return t('today');
      const y = new Date(now); y.setDate(now.getDate()-1);
      if (d.toDateString() === y.toDateString()) return t('yesterday');
      return d.toLocaleDateString(t('locale'));
    }
    function fmtChatTime(ts) {
      const d = new Date(ts), now = new Date();
      if (d.toDateString() === now.toDateString())
        return d.toLocaleTimeString(t('locale'), { hour:'2-digit', minute:'2-digit' });
      const y = new Date(now); y.setDate(now.getDate()-1);
      if (d.toDateString() === y.toDateString()) return t('yesterday');
      return d.toLocaleDateString(t('locale'), { day:'2-digit', month:'2-digit' });
    }
    function esc(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
                      .replace(/\\n/g,'<br>');
    }
    function mentionName(num) {
      const list = _mentionParticipants[selectedChatId] || [];
      const p = list.find(x => x.number === num);
      if (p && p.name && p.name !== num) return p.name;
      return '+' + num; // kein Name bekannt → wenigstens mit + formatieren
    }
    function formatText(s) {
      let html = String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\\n/g,'<br>');
      html = html.replace(/((https?:\\/\\/|www\\.)[^\\s<>"&]+)/gi, function(m) {
        let url = m.replace(/[.,!?;:)]+$/, '');
        const trail = m.slice(url.length);
        const href = url.startsWith('www.') ? 'https://' + url : url;
        return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" style="color:#53bdeb;text-decoration:underline;">' + url + '</a>' + trail;
      });
      // Erwähnungen: @<nummer> → @Name (deckt eingehende wie eigene Nachrichten ab);
      // Lookbehind verhindert Treffer in URLs wie user@12345.com
      html = html.replace(/(?<!\\w)@(\\d{5,})/g, function(_m, num) {
        return '<span class="mention-ref">@' + esc(mentionName(num)) + '</span>';
      });
      return html;
    }
    function renderQuotedBlock(q) {
      const preview = q.body
        ? (q.body.length > 80 ? q.body.slice(0,80)+'…' : q.body)
        : (q.type==='image'||q.type==='photo' ? t('photo') : q.type==='ptt'||q.type==='audio' ? t('voiceMsg') : t('mediaGeneric'));
      return '<div class="quoted-block"><div class="quoted-sender">' + esc(q.contact||'') + '</div><div class="quoted-text">' + esc(preview) + '</div></div>';
    }
    // ── Medien pro Chat ─────────────────────────────────────────────────────────
    // Aus heisst: nichts Neues wird geladen und vorhandene Bilder/Videos bleiben
    // in diesem Chat ausgeblendet. Geloescht wird nichts — wieder AN zeigt alles
    // wieder an und holt nach, was in der Zwischenzeit liegengeblieben ist.
    let _mediaOffChats = new Set();

    async function loadChatMediaPrefs() {
      try {
        const d = await fetch('api/chat-media').then(r => r.json());
        _mediaOffChats = new Set(d.off || []);
      } catch(e) {}
      applyChatMediaState();
    }

    // ── Online-Glocke ──
    let _watchIds = new Set();
    let _watchSince = Date.now();
    function applyOnlineWatchState() {
      const btn = document.getElementById('online-watch-btn');
      if (!btn) return;
      const show = !!selectedChatId && !selectedChatId.endsWith('@g.us');
      btn.style.display = show ? 'inline-flex' : 'none';
      const on = show && _watchIds.has(selectedChatId);
      btn.classList.toggle('on', on);
      btn.innerHTML = on ? '${_SVG.bellOn}' : '${_SVG.bell}';
      btn.title = on ? t('ttWatchOn') : t('ttWatchOff');
    }
    async function toggleOnlineWatch() {
      if (!selectedChatId) return;
      const chatId = selectedChatId;
      const on = !_watchIds.has(chatId);
      if (on && window.Notification && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch (e) {}
      }
      try {
        const r = await fetch('api/presence-watch', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatId, on }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          alert(d.error === 'presence_off' ? t('watchPresenceOff') : d.error === 'too_many' ? t('watchTooMany') : tf('msError', d.error || r.status));
          return;
        }
        const first = on && _watchIds.size === 0;
        _watchIds = new Set(d.ids || []);
        applyOnlineWatchState();
        if (on && d.denied) alert(t('watchHidden'));
        else if (first) alert(d.live === false && d.minutes ? tf('watchVisibleInterval', d.minutes) : t('watchVisible'));
      } catch (e) { alert(tf('msError', e.message || String(e))); }
    }
    async function pollOnlineWatch() {
      try {
        const d = await fetch('api/presence-watch?since=' + _watchSince).then(r => r.json());
        _watchIds = new Set(d.ids || []);
        applyOnlineWatchState();
        for (const ev of (d.events || [])) {
          _watchSince = Math.max(_watchSince, ev.ts);
          if (window.Notification && Notification.permission === 'granted') {
            const body = ev.at ? tf('watchWasOnline', ev.name, fmtTime(ev.at)) : tf('watchOnline', ev.name);
            try { new Notification('WhatsApp', { body, tag: 'wa-online-' + ev.id }); } catch (e) {}
          }
        }
      } catch (e) {}
    }
    pollOnlineWatch();
    setInterval(pollOnlineWatch, 15000);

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
      btn.style.display = selectedChatId ? 'inline-flex' : 'none';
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
        renderChatList(allChats);
      };
      setLocal(muted);
      try {
        const r = await fetch('api/chat-mute', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatId, muted }),
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
      } catch (e) {
        // Server hat es nicht angenommen — Anzeige zurueckdrehen
        setLocal(!muted);
        alert(tf('msError', e.message || String(e)));
      }
    }

    function applyChatMediaState() {
      applyOnlineWatchState();
      applyChatMuteState();
      const btn = document.getElementById('chat-media-btn');
      const off = !!selectedChatId && _mediaOffChats.has(selectedChatId);
      document.body.classList.toggle('chat-media-off', off);
      if (!btn) return;
      btn.style.display = selectedChatId ? '' : 'none';
      btn.classList.toggle('off', off);
      btn.innerHTML = off ? '${_SVG.imageSlash}' : '${_SVG.imageOn}';
      btn.title = off ? t('ttChatMediaOff') : t('ttChatMediaOn');
    }

    async function toggleChatMedia() {
      if (!selectedChatId) return;
      const chatId = selectedChatId;
      const enable = _mediaOffChats.has(chatId);
      if (enable) _mediaOffChats.delete(chatId); else _mediaOffChats.add(chatId);
      applyChatMediaState();
      try {
        await fetch('api/chat-media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatId, enabled: enable }),
        }).then(r => r.json());
      } catch(e) {
        // Server hat es nicht angenommen — Anzeige zurueckdrehen
        if (enable) _mediaOffChats.add(chatId); else _mediaOffChats.delete(chatId);
        applyChatMediaState();
        return;
      }
      // Beim Einschalten laedt der Server im Hintergrund nach — kurz danach neu holen
      if (enable) setTimeout(() => { if (selectedChatId === chatId) reloadMessages(chatId); }, 4000);
    }
    loadChatMediaPrefs();

    async function loadStorage() {
      try {
        const d = await fetch('api/storage').then(r => r.json());
        const el = document.getElementById('storage-info');
        if (!el) return;
        el.innerHTML = '${_SVG.disk} ' + d.mb + ' MB';
        if (d.mediaMb !== undefined) {
          const autoAt = d.limitMb, autoTo = Math.round(d.limitMb * 0.8);
          el.title = tf('storageTitle', d.mb, d.mediaMb, autoAt, d.mediaPct, autoTo);
        }
      } catch(e) {}
    }
    loadStorage();
    setInterval(loadStorage, 60000);

    // Mobil ist die Topbar horizontal scrollbar; Verlauf rechts nur zeigen,
    // solange tatsaechlich noch etwas ausserhalb liegt
    function updateTopbarFade() {
      const bar = document.getElementById('topbar');
      if (!bar) return;
      const more = bar.scrollWidth - bar.clientWidth - bar.scrollLeft > 2;
      bar.classList.toggle('has-more-right', more);
    }
    document.getElementById('topbar').addEventListener('scroll', updateTopbarFade, { passive: true });
    window.addEventListener('resize', updateTopbarFade);
    window.addEventListener('load', updateTopbarFade);
    updateTopbarFade();

    async function cleanupMedia() {
      if (!confirm(t('cleanupConfirm'))) return;
      try {
        const d = await fetch('api/cleanup-media', { method: 'POST' }).then(r => r.json());
        alert(tf('cleanupDone', d.deleted, d.freedMb));
        loadStorage();
      } catch(e) { alert(tf('cleanupError', e.message)); }
    }

    function scrollMsgs(dir) {
      const el = document.getElementById('messages');
      if (!el) return;
      el.scrollTop = dir === 'top' ? 0 : el.scrollHeight;
    }

    function togglePhotos() {
      const hiding = !document.body.classList.contains('hide-photos');
      document.body.classList.toggle('hide-photos', hiding);
      const btn = document.getElementById('photo-toggle');
      if (btn) { btn.classList.toggle('active', !hiding); btn.innerHTML = hiding ? '${_SVG.imageOff}' : '${_SVG.imageOn}'; btn.title = hiding ? t('photosOff') : t('photosOn'); }
      localStorage.setItem('wa-hide-photos', hiding ? '1' : '');
    }
    if (localStorage.getItem('wa-hide-photos')) {
      document.body.classList.add('hide-photos');
      const btn = document.getElementById('photo-toggle');
      if (btn) { btn.classList.remove('active'); btn.innerHTML = '${_SVG.imageOff}'; btn.title = t('photosOff'); }
    }

    function ackMark(ack) {
      if (ack >= 3) return '<span class="msg-ack ack-3">${_SVG.checks}</span>';
      if (ack === 2) return '<span class="msg-ack ack-2">${_SVG.checks}</span>';
      if (ack === 1) return '<span class="msg-ack ack-1">${_SVG.check}</span>';
      return '';
    }
    function autoResize(el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 120) + 'px';
    }

    // ── Emoji-Picker mit Kategorien, Suche & „Zuletzt verwendet" ─────────────────
    const EMOJI_RECENT_KEY = 'wa_emoji_recent';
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

    let currentFilter = 'all';
    // Adressbuch: Kontakte ohne Chatverlauf tauchen in allChats nicht auf, deshalb
    // eigene Liste, die erst beim Wechsel auf den Kontakte-Tab geladen wird
    let _addressBook = null, _addressBookState = 'idle'; // idle | loading | ready | error
    function setFilter(f) {
      currentFilter = f;
      document.querySelectorAll('.filter-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.filter === f));
      if (f === 'contacts') {
        renderContactList();
        if (_addressBookState === 'idle') loadAddressBook();
        if (!_myProfile) loadMyProfile().then(() => { if (currentFilter === 'contacts') renderContactList(); });
        return;
      }
      renderChatList(allChats);
    }

    async function loadAddressBook(refresh) {
      _addressBookState = 'loading';
      if (currentFilter === 'contacts') renderContactList();
      try {
        const d = await fetch('api/contacts' + (refresh ? '?refresh=1' : '')).then(r => r.json());
        if (d.error) throw new Error(d.error);
        _addressBook = d;
        _addressBookState = 'ready';
      } catch(e) {
        _addressBook = null;
        _addressBookState = 'error';
      }
      if (currentFilter === 'contacts') renderContactList();
    }

    function renderContactList() {
      const list = document.getElementById('chat-list');
      // Das eigene Profil haengt nicht am Adressbuch — es gehoert sofort hin,
      // auch waehrend das Adressbuch noch laedt oder gar nicht kommt
      if (_addressBookState === 'loading' || _addressBookState === 'idle') {
        list.innerHTML = '<div class="no-chats">' + esc(t('contactsLoading')) + '</div>';
        list.insertBefore(buildMeItem(), list.firstChild);
        return;
      }
      if (_addressBookState === 'error') {
        list.innerHTML = '<div class="no-chats">' + esc(t('contactsError')) + '</div>'
          + '<div class="contact-list-foot"><button data-act="reload">↻ ' + esc(t('contactsRefresh')) + '</button></div>';
        list.insertBefore(buildMeItem(), list.firstChild);
        bindContactFoot(list);
        return;
      }
      const all = (_addressBook && _addressBook.contacts) || [];
      const q = document.getElementById('search').value.toLowerCase();
      const filtered = q
        ? all.filter(c => c.name.toLowerCase().includes(q) || c.number.includes(q.startsWith('+') ? q.slice(1) : q))
        : all;
      list.innerHTML = '';
      if (!filtered.length) {
        list.innerHTML = '<div class="no-chats">' + esc(t('contactsEmpty')) + '</div>';
      } else {
        for (const c of filtered) {
          const item = document.createElement('div');
          item.className = 'chat-item' + (c.id === selectedChatId ? ' active' : '');
          item.dataset.id = c.id;
          // Existiert doch ein Chat, das echte Chat-Objekt oeffnen (Ungelesen-Status,
          // lastTime); sonst ein Minimal-Objekt — loadMessages() liefert dann eben nichts
          // c.chatId kommt vom Server (loest @lid-Chats zur Rufnummer auf); ohne das
          // findet man den Chat nicht, weil Chat- und Kontakt-ID verschiedene Formate haben
          const existing = allChats.find(x => x.id === (c.chatId || c.id));
          item.onclick = () => openChat(existing || { id: c.id, name: c.name, phone: c.number, isGroup: false, lastTime: 0 });

          const av = document.createElement('div');
          av.className = 'avatar' + (_statusChatIds.has(c.id) ? ' has-status' : '')
            + (isBlockedChat({ id: c.chatId || c.id, phone: c.number }) ? ' blocked' : '');
          av.setAttribute('data-avid', c.id);
          av.style.background = avatarColor(c.name);
          av.textContent = avatarInitials(c.name);
          if (_avatarState.get(c.id) === 'loaded') applyAvatar(av, c.id);

          const info = document.createElement('div');
          info.className = 'chat-info';
          // hasChat live gegen allChats pruefen — der Serverwert veraltet, sobald
          // man aus dieser Ansicht heraus jemandem schreibt
          const hasChat = !!existing || c.hasChat;
          const sub = hasChat
            ? (c.number ? '+' + c.number : '')
            : (c.number ? '+' + c.number + ' · ' + t('contactsNoChat') : t('contactsNoChat'));
          info.innerHTML =
            '<div class="chat-name">' + esc(c.name) + '</div>' +
            '<div class="chat-preview' + (hasChat ? '' : ' no-chat') + '">' + esc(sub) + '</div>';

          item.appendChild(av); item.appendChild(info);
          list.appendChild(item);
        }
        queueAvatars(filtered.slice(0, 30));
      }
      // Eigenes Profil bleibt immer der erste Eintrag — auch wenn die Suche nichts trifft
      list.insertBefore(buildMeItem(), list.firstChild);
      prependSearchAll(list);
      const foot = document.createElement('div');
      foot.className = 'contact-list-foot';
      foot.innerHTML = '<div style="font-size:11px;color:#8696a0;margin-bottom:4px">'
        + esc(tf('contactsFoot', (_addressBook && _addressBook.total) || 0, (_addressBook && _addressBook.withoutChat) || 0)) + '</div>'
        + '<button data-act="reload">↻ ' + esc(t('contactsRefresh')) + '</button>'
        + '<button data-act="presence">🕒 ' + esc(t('presOvOpen')) + '</button>'
        + '<button data-act="checknum">' + esc(t('ncOpen')) + '</button>';
      list.appendChild(foot);
      bindContactFoot(list);
    }

    function bindContactFoot(list) {
      const btn = list.querySelector('.contact-list-foot button[data-act="reload"]');
      if (btn) btn.addEventListener('click', () => loadAddressBook(true));
      const pres = list.querySelector('.contact-list-foot button[data-act="presence"]');
      if (pres) pres.addEventListener('click', () => openPresenceOverview());
      const num = list.querySelector('.contact-list-foot button[data-act="checknum"]');
      if (num) num.addEventListener('click', () => openNumCheck(''));
    }

    // ── Eigenes Profil + Status-Composer ────────────────────────────────────────
    // WhatsApp unterscheidet zwei Dinge, die beide "Status" heissen: die 24h-Story
    // (status@broadcast) und den Info-Text im Profil. Der Composer kann beides.
    const MS_COLORS = ['#0a5f55','#128c7e','#25d366','#34b7f1','#4a6cf7','#7f5af0',
                       '#b5179e','#e63946','#f4772b','#f2b705','#6d4c41','#5c6bc0',
                       '#607d8b','#263238','#1b1b1b'];
    const MS_FONTS = [
      { i: 0, label: 'Aa' }, { i: 1, label: 'Aa' }, { i: 2, label: 'Aa' }, { i: 3, label: 'Aa' },
      { i: 4, label: 'Aa' }, { i: 5, label: 'Aa' }, { i: 6, label: 'Aa' }, { i: 7, label: 'Aa' },
    ];
    let _myProfile = null;
    let _msTab = 'text';
    let _msColor = MS_COLORS[0];
    let _msFont = 0;
    let _msFile = null;          // File aus dem Datei-Dialog
    let _msTplFile = null;       // Dateiname eines Vorlagenbildes (statt Upload)
    let _msTemplates = [];
    let _msEditingTpl = null;    // id der gerade geladenen Vorlage
    let _msBusy = false;

    async function loadMyProfile(force) {
      if (_myProfile && !force) return _myProfile;
      try {
        const d = await fetch('api/me').then(r => r.json());
        if (d.error) throw new Error(d.error);
        _myProfile = d;
      } catch (e) { _myProfile = null; }
      return _myProfile;
    }

    // Eintrag "Mein Profil" ganz oben im Kontakte-Reiter
    function buildMeItem() {
      const item = document.createElement('div');
      item.className = 'chat-item me-item';
      item.onclick = () => openMyStatus();

      const name = (_myProfile && _myProfile.name) || t('meProfile');
      const av = document.createElement('div');
      av.className = 'avatar';
      av.style.background = avatarColor(name);
      av.textContent = avatarInitials(name);
      if (_myProfile && _myProfile.jid) {
        av.setAttribute('data-avid', _myProfile.jid);
        if (_avatarState.get(_myProfile.jid) === 'loaded') applyAvatar(av, _myProfile.jid);
        else queueAvatars([{ id: _myProfile.jid, isGroup: false }]);
      }

      const info = document.createElement('div');
      info.className = 'chat-info';
      info.innerHTML = '<div class="chat-name">' + esc(name) + '</div>'
        + '<div class="chat-preview">' + esc(t('meStatusSub')) + '</div>';

      item.appendChild(av); item.appendChild(info);
      return item;
    }

    function msShow(kind, text) {
      const el = document.getElementById('ms-msg');
      el.className = 'ms-msg show ' + (kind === 'err' ? 'err' : 'ok');
      el.textContent = text;
      if (kind !== 'err') setTimeout(() => { if (el.textContent === text) el.className = 'ms-msg'; }, 4000);
    }
    function msClearMsg() { document.getElementById('ms-msg').className = 'ms-msg'; }

    function msSetTab(tab) {
      _msTab = tab;
      ['text','media','tpl','profile','priv'].forEach(k => {
        document.getElementById('ms-tab-' + k).classList.toggle('active', k === tab);
        document.getElementById('ms-pane-' + k).classList.toggle('active', k === tab);
      });
      // Der Senden-Knopf gehoert nur zu Text und Medien
      const send = document.getElementById('ms-send');
      send.style.display = (tab === 'text' || tab === 'media') ? '' : 'none';
      if (tab === 'tpl') msRenderTemplates();
      if (tab === 'profile') msLoadLive();
      if (tab === 'priv') msLoadPrivacy();
    }

    function msBuildPickers() {
      const cw = document.getElementById('ms-colors');
      cw.innerHTML = '';
      for (const c of MS_COLORS) {
        const b = document.createElement('button');
        b.className = 'ms-swatch' + (c === _msColor ? ' active' : '');
        b.style.background = c;
        b.dataset.color = c;
        b.onclick = () => { _msColor = c; msBuildPickers(); msRenderPreview(); };
        cw.appendChild(b);
      }
      const free = document.createElement('input');
      free.type = 'color';
      free.value = _msColor;
      free.oninput = (e) => { _msColor = e.target.value; msRenderPreview(); cw.querySelectorAll('.ms-swatch').forEach(s => s.classList.toggle('active', s.dataset.color === _msColor)); };
      cw.appendChild(free);

      const fw = document.getElementById('ms-fonts');
      fw.innerHTML = '';
      for (const f of MS_FONTS) {
        const b = document.createElement('button');
        b.className = 'ms-font-' + f.i + (f.i === _msFont ? ' active' : '');
        b.textContent = f.label;
        b.onclick = () => { _msFont = f.i; msBuildPickers(); msRenderPreview(); };
        fw.appendChild(b);
      }
    }

    function msRenderPreview() {
      const txt = document.getElementById('ms-text').value;
      const prev = document.getElementById('ms-preview');
      const inner = document.getElementById('ms-preview-text');
      prev.style.background = _msColor;
      inner.className = 'ms-preview-text ms-font-' + _msFont;
      inner.textContent = txt;
    }

    // Kamerafotos sind schnell 5-10 MB. Solche Uploads scheitern am Proxy vor dem
    // Add-on (dort greift eine Groessengrenze, die das Add-on nicht anheben kann),
    // und fuer einen Status bringt die volle Aufloesung ohnehin nichts — WhatsApp
    // skaliert sie wieder herunter. Deshalb wird schon im Browser verkleinert.
    const MS_IMG_MAX_PX = 1920;                 // laengere Kante
    const MS_IMG_TARGET_BYTES = 700 * 1024;
    const MS_UPLOAD_WARN_BYTES = 2 * 1024 * 1024;

    async function msShrinkImage(file) {
      if (!file || !file.type.startsWith('image/')) return null;
      let bmp = null;
      try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
      catch (e) { try { bmp = await createImageBitmap(file); } catch (e2) { return null; } }
      if (!bmp) return null;
      const srcW = bmp.width, srcH = bmp.height;
      const scale = Math.min(1, MS_IMG_MAX_PX / Math.max(srcW, srcH));
      if (scale === 1 && file.size <= MS_IMG_TARGET_BYTES) { if (bmp.close) bmp.close(); return null; }
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) { if (bmp.close) bmp.close(); return null; }
      ctx.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      // Qualitaet schrittweise senken, bis die Zielgroesse passt
      let blob = null;
      for (const q of [0.85, 0.75, 0.65, 0.55]) {
        blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q));
        if (!blob || blob.size <= MS_IMG_TARGET_BYTES) break;
      }
      if (!blob) return null;
      if (blob.size >= file.size && scale === 1) return null; // haette nichts gebracht
      const base = (file.name || 'status').replace(/\\.[^.]+$/, '');
      return {
        file: new File([blob], base + '.jpg', { type: 'image/jpeg' }),
        w, h, srcW, srcH, fromBytes: file.size, toBytes: blob.size,
      };
    }

    const msKB = (b) => b >= 1024 * 1024
      ? (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB'
      : Math.max(1, Math.round(b / 1024)) + ' KB';

    async function msFilePicked() {
      const inp = document.getElementById('ms-file');
      const img = document.getElementById('ms-media-preview');
      const note = document.getElementById('ms-media-note');
      _msTplFile = null;
      _msFile = inp.files && inp.files[0] ? inp.files[0] : null;
      img.classList.remove('show'); img.removeAttribute('src');
      note.textContent = '';
      document.getElementById('ms-media-clear').style.display = 'none';
      if (!_msFile) return;
      if (_msFile.size > 64 * 1024 * 1024) { _msFile = null; inp.value = ''; msShow('err', t('msFileTooBig')); return; }
      document.getElementById('ms-media-clear').style.display = '';

      if (_msFile.type.startsWith('image/')) {
        const original = _msFile;
        note.textContent = t('msShrinking');
        let small = null;
        try { small = await msShrinkImage(original); } catch (e) { small = null; }
        if (small) {
          _msFile = small.file;
          note.textContent = tf('msShrunk', msKB(small.fromBytes), msKB(small.toBytes), small.w, small.h);
        } else if (original.size > MS_UPLOAD_WARN_BYTES) {
          note.textContent = tf('msShrinkFail', msKB(original.size));
        } else {
          note.textContent = '';
        }
        img.src = URL.createObjectURL(_msFile);
        img.classList.add('show');
      } else {
        note.textContent = _msFile.size > MS_UPLOAD_WARN_BYTES
          ? t('msVideoNoPreview') + ' ' + tf('msVideoBig', msKB(_msFile.size))
          : t('msVideoNoPreview');
      }
    }

    // Bildauswahl verwerfen, ohne den ganzen Editor anzufassen
    function msClearMedia() {
      _msFile = null;
      _msTplFile = null;
      const inp = document.getElementById('ms-file');
      if (inp) inp.value = '';
      const img = document.getElementById('ms-media-preview');
      img.classList.remove('show'); img.removeAttribute('src');
      document.getElementById('ms-media-note').textContent = '';
      document.getElementById('ms-caption').value = '';
      document.getElementById('ms-media-clear').style.display = 'none';
    }

    // Kompletter Neustart: nach dem Senden und bei jedem Oeffnen. Sonst stand
    // beim naechsten Aufmachen noch das zuletzt gewaehlte Bild da und liess sich
    // versehentlich ein zweites Mal posten.
    function msResetEditor() {
      msClearMedia();
      document.getElementById('ms-text').value = '';
      document.getElementById('ms-tpl-name').value = '';
      _msColor = MS_COLORS[0];
      _msFont = 0;
      _msEditingTpl = null;
      document.getElementById('ms-tpl-update').style.display = 'none';
      msBuildPickers();
      msRenderPreview();
    }

    // Kategorien mit Ausnahmeliste ("Meine Kontakte, ausser ...")
    const PRIV_LIST_CATS = ['lastSeen', 'about', 'profilePicture', 'groupAdd'];
    let _privListCat = null;      // Kategorie, die der Kontaktwaehler gerade bearbeitet
    let _privListNow = [];        // aktuelle Eintraege: [{id, name, number}]
    let _privListSel = new Set(); // ausgewaehlte IDs im Waehler

    // Publikum der Statusmeldungen — eigene Route, eigene Modi
    let _statusPrivacy = null;

    async function msLoadStatusPrivacy() {
      const sel = document.getElementById('priv-statusAudience');
      const box = document.getElementById('priv-list-statusAudience');
      if (!sel || !box) return;
      box.textContent = t('privLoading');
      let d = null;
      try { d = await fetch('api/privacy/status').then(r => r.json()); } catch (e) {}
      if (!d || d.error) { box.textContent = t('privListUnavailable'); return; }
      _statusPrivacy = d;
      sel.value = d.mode;
      if (d.mode === 'contacts') {
        box.textContent = '';
      } else {
        const names = (d.entries || []).map(e => e.name || (e.number ? '+' + e.number : e.id));
        const label = d.mode === 'allow' ? 'privStatusOnlyCount' : 'privListCount';
        box.innerHTML = '<span>' + esc(names.length ? tf(label, names.length) + ': ' + names.join(', ') : t('privListEmpty')) + '</span>'
          + ' <button class="priv-edit">' + esc(t('privListEdit')) + '</button>';
        box.querySelector('button').addEventListener('click', () => openPrivPicker('statusAudience', d.entries || []));
      }
      sel.onchange = () => {
        const wanted = sel.value;
        if (wanted === 'contacts') { msSaveStatusPrivacy('contacts', []); return; }
        // "ausser ..." und "nur ..." brauchen eine Liste — erst waehlen lassen,
        // gesetzt wird beides zusammen beim Uebernehmen
        sel.value = _statusPrivacy ? _statusPrivacy.mode : 'contacts';
        _statusPickMode = wanted;
        openPrivPicker('statusAudience', (_statusPrivacy && _statusPrivacy.entries) || []);
      };
    }

    let _statusPickMode = null;

    async function msSaveStatusPrivacy(mode, ids) {
      try {
        const d = await fetch('api/privacy/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode, ids }),
        }).then(r => r.json());
        if (d.success) {
          if (d.unresolved && d.unresolved.length) msShow('err', tf('privUnresolved', d.unresolved.length));
          else msShow('ok', t('privStatusSaved'));
          await msLoadStatusPrivacy();
          return true;
        }
        msShow('err', d.error || t('privFailed'));
      } catch (e) { msShow('err', tf('msError', e.message)); }
      await msLoadStatusPrivacy();
      return false;
    }

    async function msLoadDisallowed(cat) {
      const box = document.getElementById('priv-list-' + cat);
      if (!box) return;
      box.textContent = t('privLoading');
      try {
        const d = await fetch('api/privacy/disallowed?category=' + encodeURIComponent(cat)).then(r => r.json());
        if (d.error) { box.textContent = t('privListUnavailable'); return; }
        const names = (d.entries || []).map(e => e.name || (e.number ? '+' + e.number : e.id));
        box.innerHTML = '<span>' + esc(names.length ? tf('privListCount', names.length) + ': ' + names.join(', ') : t('privListEmpty')) + '</span>'
          + ' <button class="priv-edit" data-cat="' + cat + '">' + esc(t('privListEdit')) + '</button>';
        box.querySelector('button').addEventListener('click', () => openPrivPicker(cat, d.entries || []));
      } catch (e) { box.textContent = t('privListUnavailable'); }
    }

    function openPrivPicker(cat, entries) {
      _privListCat = cat;
      _privListNow = entries || [];
      // Vorbelegt ist, wer schon auf der Liste steht — LIDs bleiben als ID erhalten
      _privListSel = new Set(_privListNow.map(e => e.id));
      document.getElementById('priv-picker-title').textContent = tf('privPickerTitle', t('priv_' + cat));
      document.getElementById('priv-picker-search').value = '';
      renderPrivPicker();
      document.getElementById('priv-picker-modal').classList.add('open');
    }
    function closePrivPicker() {
      document.getElementById('priv-picker-modal').classList.remove('open');
    }

    function renderPrivPicker() {
      const list = document.getElementById('priv-picker-list');
      const q = (document.getElementById('priv-picker-search').value || '').toLowerCase();
      // Oben die, die schon drauf sind (auch wenn sie im Adressbuch fehlen),
      // darunter das Adressbuch
      const book = (_addressBook && _addressBook.contacts) || [];
      const rows = [];
      for (const e of _privListNow) {
        rows.push({ id: e.id, name: e.name || (e.number ? '+' + e.number : e.id), number: e.number || '' });
      }
      const known = new Set(rows.map(r => r.id));
      for (const c of book) {
        if (known.has(c.id)) continue;
        rows.push({ id: c.id, name: c.name || c.number, number: c.number || '' });
      }
      const filtered = q ? rows.filter(r => r.name.toLowerCase().includes(q) || r.number.includes(q)) : rows;
      list.innerHTML = filtered.slice(0, 400).map(r =>
        '<label class="priv-pick-row"><input type="checkbox" data-id="' + esc(r.id) + '"'
        + (_privListSel.has(r.id) ? ' checked' : '') + '>'
        + '<span>' + esc(r.name) + (r.number ? ' <span class="priv-pick-num">+' + esc(r.number) + '</span>' : '') + '</span></label>'
      ).join('') || '<div class="ms-hint">' + esc(t('contactsEmpty')) + '</div>';
      list.querySelectorAll('input[data-id]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) _privListSel.add(cb.dataset.id); else _privListSel.delete(cb.dataset.id);
          document.getElementById('priv-picker-count').textContent = tf('privPickerCount', _privListSel.size);
        });
      });
      document.getElementById('priv-picker-count').textContent = tf('privPickerCount', _privListSel.size);
    }

    async function savePrivPicker() {
      const cat = _privListCat;
      if (!cat) return;
      if (cat === 'statusAudience') {
        const mode = _statusPickMode || (_statusPrivacy && _statusPrivacy.mode) || 'deny';
        const btn0 = document.getElementById('priv-picker-save');
        btn0.disabled = true;
        const ok = await msSaveStatusPrivacy(mode, [..._privListSel]);
        btn0.disabled = false;
        _statusPickMode = null;
        if (ok) closePrivPicker();
        return;
      }
      const before = new Set(_privListNow.map(e => e.id));
      const add = [..._privListSel].filter(id => !before.has(id));
      const remove = [...before].filter(id => !_privListSel.has(id));
      if (!add.length && !remove.length) { closePrivPicker(); return; }
      const btn = document.getElementById('priv-picker-save');
      btn.disabled = true;
      try {
        const d = await fetch('api/privacy/disallowed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ category: cat, add, remove }),
        }).then(r => r.json());
        if (d.success) {
          closePrivPicker();
          if (d.unresolved && d.unresolved.length) msShow('err', tf('privUnresolved', d.unresolved.length));
          else msShow('ok', tf('privListSaved', d.list ? d.list.length : 0));
          _privSettings = d.settings || _privSettings;
          await msLoadPrivacy();
        } else {
          msShow('err', d.error || t('privFailed'));
        }
      } catch (e) {
        msShow('err', tf('msError', e.message));
      }
      btn.disabled = false;
    }

    // ── Datenschutz-Reiter ──────────────────────────────────────────────────────
    // Reihenfolge wie in WhatsApp selbst. Die zulaessigen Werte gibt WhatsApp Web
    // vor; "Meine Kontakte ausser ..." braucht eine Ausnahmeliste und laesst sich
    // hier nur anzeigen, nicht setzen.
    const PRIV_ROWS = [
      { key: 'lastSeen',       opts: ['all','contacts','contact_blacklist','none'] },
      { key: 'online',         opts: ['all','match_last_seen'] },
      { key: 'profilePicture', opts: ['all','contacts','contact_blacklist','none'] },
      { key: 'about',          opts: ['all','contacts','contact_blacklist','none'] },
      { key: 'groupAdd',       opts: ['all','contacts','contact_blacklist'] },
      { key: 'callAdd',        opts: ['all','known','contacts'] },
      { key: 'readReceipts',   opts: ['all','none'] },
    ];
    let _privSettings = null;

    async function msLoadPrivacy() {
      const box = document.getElementById('ms-priv-list');
      box.innerHTML = '<div class="ms-hint">' + esc(t('privLoading')) + '</div>';
      let d = null;
      try { d = await fetch('api/privacy').then(r => r.json()); } catch (e) {}
      if (!d || d.error || !d.settings || d.settings.error) {
        box.innerHTML = '<div class="ms-hint">' + esc(t('privUnavailable')) + '</div>';
        return;
      }
      _privSettings = d.settings;
      box.innerHTML = PRIV_ROWS.map(row => {
        const cur = _privSettings[row.key] || '';
        const opts = row.opts.map(v =>
          '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(t('privVal_' + v)) + '</option>'
        ).join('');
        const listLine = (cur === 'contact_blacklist' && PRIV_LIST_CATS.includes(row.key))
          ? '<div class="priv-list" id="priv-list-' + row.key + '"></div>' : '';
        return '<div class="priv-row">'
          + '<label for="priv-' + row.key + '">' + esc(t('priv_' + row.key)) + '</label>'
          + '<select id="priv-' + row.key + '" data-key="' + row.key + '" class="ms-input">' + opts + '</select>'
          + '</div>' + listLine;
      }).join('')
        + '<div class="priv-row">'
          + '<label for="priv-statusAudience">' + esc(t('priv_statusAudience')) + '</label>'
          + '<select id="priv-statusAudience" class="ms-input">'
            + ['contacts','deny','allow'].map(v => '<option value="' + v + '">' + esc(t('privStatus_' + v)) + '</option>').join('')
          + '</select>'
        + '</div>'
        + '<div class="priv-list" id="priv-list-statusAudience"></div>'
        + '<div class="ms-hint">' + esc(t('privHint')) + '</div>';
      box.querySelectorAll('select[data-key]').forEach(sel => {
        sel.addEventListener('change', () => msSavePrivacy(sel));
      });
      for (const row of PRIV_ROWS) {
        if (_privSettings[row.key] === 'contact_blacklist' && PRIV_LIST_CATS.includes(row.key)) msLoadDisallowed(row.key);
      }
      msLoadStatusPrivacy();
    }

    async function msSavePrivacy(sel) {
      const key = sel.dataset.key;
      const value = sel.value;
      const before = _privSettings ? _privSettings[key] : '';
      if (value === before) return;
      // Ohne Ausnahmeliste ergibt "Meine Kontakte, ausser ..." keinen Sinn —
      // deshalb zuerst waehlen lassen; gesetzt wird die Kategorie dabei mit
      if (value === 'contact_blacklist') {
        sel.value = before;
        if (!PRIV_LIST_CATS.includes(key)) { msShow('err', t('privNoBlacklist')); return; }
        let entries = [];
        try {
          const d = await fetch('api/privacy/disallowed?category=' + encodeURIComponent(key)).then(r => r.json());
          entries = d.entries || [];
        } catch (e) {}
        openPrivPicker(key, entries);
        return;
      }
      sel.disabled = true;
      try {
        const d = await fetch('api/privacy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: key, value }),
        }).then(r => r.json());
        if (d.success) {
          _privSettings = d.settings || _privSettings;
          msShow('ok', tf('privSaved', t('priv_' + key), t('privVal_' + value)));
        } else {
          // Zuruecksetzen statt so tun, als haette es geklappt
          sel.value = before;
          const why = d.error === 'contact_blacklist_unsupported' ? t('privNoBlacklist')
            : (d.applied ? tf('privRejected', t('privVal_' + d.applied)) : (d.error || t('privFailed')));
          msShow('err', why);
        }
      } catch (e) {
        sel.value = before;
        msShow('err', tf('msError', e.message));
      }
      sel.disabled = false;
    }

    async function openMyStatus() {
      msClearMsg();
      document.getElementById('mystatus-modal').classList.add('open');
      msResetEditor();
      msSetTab('text');
      msLoadTemplates();
      const p = await loadMyProfile(true);
      const foot = document.getElementById('ms-foot');
      foot.textContent = p ? ((p.name ? p.name + ' · ' : '') + (p.number ? '+' + p.number : '')) : '';
      document.getElementById('ms-about').value = (p && p.about) || '';
    }

    function closeMyStatus() {
      document.getElementById('mystatus-modal').classList.remove('open');
    }

    // Antwortet nicht das Add-on, sondern etwas davor (MessengerPortal, Ingress),
    // kommt HTML zurueck und JSON.parse scheitert mit "Unexpected token '<'".
    // Diese Huelle zeigt stattdessen Statuscode und Anfang der echten Antwort.
    async function apiJson(r) {
      const txt = await r.text();
      try { return JSON.parse(txt); }
      catch (e) {
        const kind = (r.headers.get('content-type') || '').split(';')[0] || '?';
        const snippet = txt.replace(/\\s+/g, ' ').trim().slice(0, 160);
        throw new Error('HTTP ' + r.status + ' ' + (r.statusText || '') + ' [' + kind + '] '
          + (snippet || '(leere Antwort)'));
      }
    }

    async function msSend() {
      if (_msBusy) return;
      const btn = document.getElementById('ms-send');
      const setBusy = (b) => { _msBusy = b; btn.disabled = b; btn.textContent = b ? t('msSending') : t('msSend'); };
      try {
        if (_msTab === 'text') {
          const text = document.getElementById('ms-text').value.trim();
          if (!text) { msShow('err', t('msNeedText')); return; }
          setBusy(true);
          const d = await fetch('api/my-status/text', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, backgroundColor: _msColor, fontStyle: _msFont }),
          }).then(apiJson);
          if (d.error) throw new Error(d.error);
          msShow('ok', t('msSentText'));
          msResetEditor();
        } else {
          if (!_msFile && !_msTplFile) { msShow('err', t('msNeedFile')); return; }
          setBusy(true);
          const fd = new FormData();
          if (_msFile) fd.append('file', _msFile);
          else fd.append('templateFile', _msTplFile);
          const cap = document.getElementById('ms-caption').value;
          if (cap) fd.append('caption', cap);
          // Groesse mitnennen: bricht der Upload vor dem Add-on ab, ist sie die erste Spur
          const kb = _msFile ? Math.round(_msFile.size / 1024) : 0;
          const d = await fetch('api/my-status/media', { method: 'POST', body: fd })
            .then(apiJson)
            .catch(err => { throw new Error(err.message + (kb ? ' (Upload ' + kb + ' KB)' : '')); });
          if (d.error) throw new Error(d.error);
          msShow('ok', t('msSentMedia'));
          msResetEditor();
        }
        msLoadLive();
      } catch (e) {
        msShow('err', tf('msError', e.message || String(e)));
      } finally {
        setBusy(false);
      }
    }

    // ── Vorlagen ──
    async function msLoadTemplates() {
      try {
        const d = await fetch('api/status-templates').then(r => r.json());
        _msTemplates = d.templates || [];
      } catch (e) { _msTemplates = []; }
      if (_msTab === 'tpl') msRenderTemplates();
    }

    function msRenderTemplates() {
      const box = document.getElementById('ms-tpl-list');
      box.innerHTML = '';
      if (!_msTemplates.length) {
        box.innerHTML = '<div class="ms-hint">' + esc(t('msTemplatesEmpty')) + '</div>';
        return;
      }
      for (const tpl of _msTemplates) {
        const row = document.createElement('div');
        row.className = 'ms-tpl';
        row.onclick = () => msApplyTemplate(tpl.id);

        const thumb = document.createElement('div');
        thumb.className = 'ms-tpl-thumb';
        if (tpl.mediaFile && tpl.mediaType !== 'video') {
          const i = document.createElement('img');
          i.src = 'api/status-template-media/' + encodeURIComponent(tpl.mediaFile);
          thumb.appendChild(i);
        } else {
          thumb.style.background = tpl.backgroundColor || '#0a5f55';
          if (tpl.mediaFile) thumb.innerHTML = '${_SVG.video}'; else thumb.textContent = 'Aa';
        }

        const info = document.createElement('div');
        info.className = 'ms-tpl-info';
        const kind = tpl.mediaFile ? (tpl.mediaType === 'video' ? t('msTplVideo') : t('msTplImage')) : t('msTplText');
        const preview = (tpl.text || '').replace(/\\s+/g, ' ').slice(0, 60);
        info.innerHTML = '<div class="ms-tpl-name">' + esc(tpl.name) + '</div>'
          + '<div class="ms-tpl-sub">' + esc(kind + (preview ? ' · ' + preview : '')) + '</div>';

        const del = document.createElement('button');
        del.className = 'ms-tpl-del';
        del.textContent = '🗑';
        del.onclick = (e) => { e.stopPropagation(); msDeleteTemplate(tpl.id); };

        row.appendChild(thumb); row.appendChild(info); row.appendChild(del);
        box.appendChild(row);
      }
    }

    function msApplyTemplate(id) {
      const tpl = _msTemplates.find(x => x.id === id);
      if (!tpl) return;
      _msEditingTpl = tpl.id;
      document.getElementById('ms-tpl-update').style.display = '';
      document.getElementById('ms-tpl-name').value = tpl.name;
      _msColor = tpl.backgroundColor || MS_COLORS[0];
      _msFont = tpl.fontStyle || 0;
      msBuildPickers();
      if (tpl.mediaFile) {
        _msFile = null;
        _msTplFile = tpl.mediaFile;
        document.getElementById('ms-file').value = '';
        document.getElementById('ms-caption').value = tpl.text || '';
        const img = document.getElementById('ms-media-preview');
        if (tpl.mediaType === 'video') {
          img.classList.remove('show');
          document.getElementById('ms-media-note').textContent = t('msVideoNoPreview');
        } else {
          img.src = 'api/status-template-media/' + encodeURIComponent(tpl.mediaFile);
          img.classList.add('show');
          document.getElementById('ms-media-note').textContent = tf('msTplFileNote', tpl.name);
        }
        document.getElementById('ms-media-clear').style.display = '';
        msSetTab('media');
      } else {
        _msTplFile = null;
        document.getElementById('ms-text').value = tpl.text || '';
        msRenderPreview();
        msSetTab('text');
      }
      msShow('ok', tf('msTemplateLoaded', tpl.name));
    }

    async function msSaveTemplate(update) {
      const name = document.getElementById('ms-tpl-name').value.trim();
      if (!name) { msShow('err', t('msTemplateNameMissing')); return; }
      const fd = new FormData();
      fd.append('name', name);
      fd.append('backgroundColor', _msColor);
      fd.append('fontStyle', String(_msFont));
      if (update && _msEditingTpl) fd.append('id', _msEditingTpl);
      // Bild-Vorlage, wenn im Medien-Reiter eine Datei gewaehlt wurde
      if (_msFile) {
        fd.append('file', _msFile);
        fd.append('text', document.getElementById('ms-caption').value);
      } else {
        fd.append('text', document.getElementById('ms-text').value);
        if (!_msTplFile) fd.append('removeMedia', '1');
      }
      try {
        const d = await fetch('api/status-templates', { method: 'POST', body: fd }).then(apiJson);
        if (d.error) throw new Error(d.error);
        _msEditingTpl = d.template.id;
        document.getElementById('ms-tpl-update').style.display = '';
        await msLoadTemplates();
        msRenderTemplates();
        msShow('ok', t('msTemplateSaved'));
      } catch (e) {
        msShow('err', tf('msError', e.message || String(e)));
      }
    }

    async function msDeleteTemplate(id) {
      const tpl = _msTemplates.find(x => x.id === id);
      if (!tpl) return;
      if (!confirm(tf('msTemplateDeleteConfirm', tpl.name))) return;
      try {
        const d = await fetch('api/status-templates/' + encodeURIComponent(id) + '/delete', { method: 'POST' }).then(r => r.json());
        if (d.error) throw new Error(d.error);
        if (_msEditingTpl === id) { _msEditingTpl = null; document.getElementById('ms-tpl-update').style.display = 'none'; }
        await msLoadTemplates();
        msRenderTemplates();
        msShow('ok', t('msTemplateDeleted'));
      } catch (e) {
        msShow('err', tf('msError', e.message || String(e)));
      }
    }

    // ── Profil-Reiter: Info-Text und laufende eigene Status ──
    async function msSaveAbout() {
      const about = document.getElementById('ms-about').value;
      try {
        const d = await fetch('api/me/about', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ about }),
        }).then(apiJson);
        if (d.error) throw new Error(d.error);
        if (_myProfile) _myProfile.about = about;
        msShow('ok', t('msAboutSaved'));
      } catch (e) {
        msShow('err', tf('msError', e.message || String(e)));
      }
    }

    async function msLoadLive() {
      const box = document.getElementById('ms-live');
      box.innerHTML = '<div class="ms-hint">' + esc(t('msLiveLoading')) + '</div>';
      let msgs = [];
      try {
        const d = await fetch('api/my-status').then(apiJson);
        if (d.error) throw new Error(d.error);
        msgs = d.msgs || [];
      } catch (e) {
        box.innerHTML = '<div class="ms-hint">' + esc(tf('msError', e.message || String(e))) + '</div>';
        return;
      }
      box.innerHTML = '';
      if (!msgs.length) {
        box.innerHTML = '<div class="ms-hint">' + esc(t('msLiveEmpty')) + '</div>';
        return;
      }
      for (const m of msgs) {
        const row = document.createElement('div');
        row.className = 'ms-live-item';
        if (m.mediaFile && m.type === 'photo') {
          const i = document.createElement('img');
          i.src = 'api/media/' + encodeURIComponent(m.mediaFile);
          i.onclick = () => openLightbox(i.src);
          row.appendChild(i);
        } else if (m.mediaFile && m.type === 'video') {
          const v = document.createElement('video');
          v.src = 'api/media/' + encodeURIComponent(m.mediaFile);
          row.appendChild(v);
        }
        const body = document.createElement('div');
        body.className = 'ms-live-body';
        body.innerHTML = (m.body ? esc(m.body) : '<span style="opacity:0.6">' + (m.type === 'photo' ? '${_SVG.camera}' : m.type === 'video' ? '${_SVG.video}' : '…') + '</span>')
          + '<div class="ms-live-time">' + esc(fmtDate(m.timestamp) + ', ' + fmtTime(m.timestamp)) + '</div>';
        const del = document.createElement('button');
        del.className = 'ms-tpl-del';
        del.textContent = '🗑';
        del.title = t('msLiveDelete');
        del.onclick = () => msRevoke(m.id);
        row.appendChild(body); row.appendChild(del);
        box.appendChild(row);
      }
    }

    async function msRevoke(id) {
      if (!confirm(t('msLiveDeleteConfirm'))) return;
      try {
        const d = await fetch('api/my-status/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        }).then(apiJson);
        if (d.error) throw new Error(d.error);
        msShow('ok', t('msLiveDeleted'));
        msLoadLive();
      } catch (e) {
        msShow('err', tf('msError', e.message || String(e)));
      }
    }

    // Sucht man in der Seitenleiste, bezieht sich das nur auf Chatnamen. Diese
    // Zeile bietet an, denselben Text in allen Nachrichten zu suchen.
    function prependSearchAll(list) {
      // Bewusst der Rohtext aus dem Feld: der Filter arbeitet kleingeschrieben,
      // angezeigt und weitergereicht wird aber, was der Benutzer getippt hat
      const raw = (document.getElementById('search').value || '').trim();
      if (raw.length < 2) return;
      const row = document.createElement('div');
      row.className = 'chat-list-search-all';
      row.textContent = tf('gsSearchAll', raw);
      row.onclick = () => openGlobalSearch(raw);
      list.insertBefore(row, list.firstChild);

      // Sieht die Eingabe nach einer Rufnummer aus, zusaetzlich die Pruefung anbieten
      const digits = raw.replace(/\\D/g, '');
      if (/^[+0-9 ()\\/.-]+$/.test(raw) && digits.length >= 7 && digits.length <= 15) {
        const num = document.createElement('div');
        num.className = 'chat-list-checknum';
        num.textContent = tf('ncAsk', raw);
        num.onclick = () => openNumCheck(raw);
        list.insertBefore(num, list.firstChild);
      }
    }

    function renderChatList(chats) {
      // Poll-Updates und openChat() rufen das hier unabhaengig vom aktiven Tab —
      // im Kontakte-Tab darf die Chatliste die Adressbuch-Ansicht nicht ueberschreiben
      if (currentFilter === 'contacts') { renderContactList(); return; }
      const list = document.getElementById('chat-list');
      const q = document.getElementById('search').value.toLowerCase();
      const filtered = chats.filter(c => {
        if (q && !c.name.toLowerCase().includes(q)) return false;
        if (currentFilter === 'private') return !c.isGroup;
        if (currentFilter === 'groups') return !!c.isGroup;
        return true;
      });
      if (!filtered.length) {
        list.innerHTML = '<div class="no-chats">' + t('noChats') + '</div>';
        prependSearchAll(list);
        return;
      }
      list.innerHTML = '';
      // Trenner vor den stummgeschalteten Chats, sobald es auch laute gibt
      const hasLoud = filtered.some(c => !c.muted);
      let sepDone = false;
      for (const chat of filtered) {
        if (chat.muted && hasLoud && !sepDone) {
          const sep = document.createElement('div');
          sep.className = 'chat-list-muted-sep';
          sep.innerHTML = '${_SVG.volumeOff}<span>' + esc(t('mutedSection')) + '</span>';
          list.appendChild(sep);
          sepDone = true;
        }
        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === selectedChatId ? ' active' : '') + (chat.muted ? ' muted' : '');
        item.dataset.id = chat.id;
        item.onclick = () => openChat(chat);

        const av = document.createElement('div');
        if (chat.isGroup) {
          av.className = 'avatar group-avatar';
          av.innerHTML = '${_SVG.users}';
        } else {
          av.className = 'avatar' + (_statusChatIds.has(chat.id) ? ' has-status' : '')
            + (isBlockedChat(chat) ? ' blocked' : '');
          av.setAttribute('data-avid', chat.id);
          av.style.background = avatarColor(chat.name);
          av.textContent = avatarInitials(chat.name);
          if (_avatarState.get(chat.id) === 'loaded') applyAvatar(av, chat.id);
        }

        const info = document.createElement('div');
        info.className = 'chat-info';
        info.innerHTML =
          '<div class="chat-name">' + esc(chat.name) + '</div>' +
          '<div class="chat-preview">' + esc(chat.lastMsg || '') + '</div>';

        const meta = document.createElement('div');
        meta.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;';
        const time = document.createElement('div');
        time.className = 'chat-time';
        time.textContent = chat.lastTime ? fmtChatTime(chat.lastTime) : '';
        meta.appendChild(time);
        const badgeRow = document.createElement('div');
        badgeRow.style.cssText = 'display:flex;align-items:center;gap:4px;';
        if (chat.muted) {
          const mi = document.createElement('span');
          mi.className = 'chat-muted-icon';
          mi.innerHTML = '${_SVG.volumeOff}';
          badgeRow.appendChild(mi);
        }
        if (chat.id !== selectedChatId && chat.unread > 0) {
          const badge = document.createElement('div');
          badge.className = 'unread-badge' + (chat.muted ? ' muted' : '');
          badge.textContent = chat.unread > 99 ? '99+' : String(chat.unread);
          badgeRow.appendChild(badge);
        }
        if (badgeRow.childNodes.length) meta.appendChild(badgeRow);

        item.appendChild(av); item.appendChild(info); item.appendChild(meta);
        list.appendChild(item);
      }
      prependSearchAll(list);
    }

    function clearChatSearch() {
      const inp = document.getElementById('search');
      inp.value = '';
      inp.focus();
      filterChats();
    }

    function filterChats() {
      // Das X nur zeigen, wenn auch etwas drinsteht
      const inp = document.getElementById('search');
      document.getElementById('search-clear').classList.toggle('show', !!inp.value);
      if (currentFilter === 'contacts') { renderContactList(); return; }
      renderChatList(allChats);
    }

    async function openChat(chat) {
      exitDeleteMode();
      clearReply();
      closeMsgSearch();
      selectedChatId = chat.id;
      selectedChatPhone = chat.phone;
      document.querySelectorAll('.chat-item').forEach(el => {
        el.classList.toggle('active', el.dataset.id === chat.id);
      });
      document.getElementById('welcome').style.display = 'none';
      document.getElementById('chat-header').style.display = 'flex';
      document.getElementById('messages').style.display = 'flex';
      document.getElementById('send-bar').style.display = 'flex';
      document.body.classList.add('chat-open'); // mobile: show chat panel

      const av = document.getElementById('ch-avatar');
      av.onclick = null;
      av.style.cursor = '';
      av.querySelectorAll('img[data-avatar]').forEach(i => i.remove());
      if (chat.isGroup) {
        av.className = 'avatar group-avatar';
        av.innerHTML = '${_SVG.users}';
        av.style.background = '';
        av.removeAttribute('data-avid');
      } else {
        av.className = 'avatar';
        av.setAttribute('data-avid', chat.id);
        av.style.background = avatarColor(chat.name);
        av.textContent = avatarInitials(chat.name);
        if (_avatarState.get(chat.id) === 'loaded') applyAvatar(av, chat.id);
        else queueAvatars([chat]);
        av.onclick = () => openContactInfo(chat.id, chat.name);
        av.style.cursor = 'pointer';
      }
      document.getElementById('ch-name').textContent = chat.name;
      const ph = chat.phone || '';
      document.getElementById('ch-phone').textContent = /^\\d{7,15}$/.test(ph) ? '+' + ph : '';

      applyChatMediaState();
      lastSeenTime[chat.id] = chat.lastTime || Date.now();
      if (chat.unread) { markSeen(chat.id); chat.unread = 0; }
      renderChatList(allChats);
      msgList.innerHTML = '';
      lastMsgTime[chat.id] = 0;
      atBottom = true;
      _pendingMentions = []; hideMentionDropdown(); // Erwähnungen vom vorherigen Chat verwerfen
      if (isGroupChat(chat.id)) ensureParticipants(chat.id); // Namen für @-Auflösung vorladen
      await loadInitialMessages(chat.id);
    }

    // Gespraechs-Statistik. Stand frueher in der Chat-Kopfzeile und nahm dort viel
    // Platz weg — jetzt im Kontaktfenster, das man ueber das Profilbild oeffnet.
    async function loadChatStats(chatId) {
      const el = document.getElementById('contact-modal-stats');
      if (!el) return;
      el.className = 'contact-modal-stats';
      el.innerHTML = '';
      let s = null;
      try { s = await fetch('api/stats?chat=' + encodeURIComponent(chatId)).then(apiJson); }
      catch (e) { return; }
      if (!document.getElementById('contact-modal').classList.contains('open')) return;
      if (!s || !s.total) return; // ohne Chatverlauf gibt es nichts zu zeigen
      const parts = ['<b>' + s.total + '</b> ' + esc(t('statsMsg'))
        + '  ↑ ' + s.sent + '  ↓ ' + s.received + (s.photos ? '  <span class="ico">${_SVG.camera}</span>' + s.photos : '')];
      if (s.first) parts.push(esc(t('statsSince')) + ' ' + esc(fmtDate(s.first)));
      el.innerHTML = parts.join('<br>');
      el.className = 'contact-modal-stats has-items';
    }

    function closeChat() {
      document.body.classList.remove('chat-open'); // mobile: back to chat list
      document.body.classList.remove('chat-media-off');
      selectedChatId = null;
      selectedChatPhone = null;
      document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
      clearReply();
    }

    // Ein Chat mit langem Verlauf kam bisher komplett auf einmal — auf dem Handy
    // dauert der Aufbau spuerbar, und nachgeladene Bilder verschieben die Ansicht.
    // Deshalb zuerst die juengsten Nachrichten, aeltere auf Abruf.
    const INITIAL_MSGS = 50, OLDER_BATCH = 50;
    let _chatBuf = {};    // chatId -> bereits geladene Nachrichten, aufsteigend
    let _older = {};      // chatId -> { oldestTs, more, total, loading }

    async function loadInitialMessages(chatId) {
      try {
        const d = await fetch('api/messages?chat=' + encodeURIComponent(chatId) + '&limit=' + INITIAL_MSGS)
          .then(apiJson);
        const msgs = (d && d.messages) || [];
        if (chatId !== selectedChatId) return;
        _chatBuf[chatId] = msgs.slice();
        _older[chatId] = {
          oldestTs: msgs.length ? msgs[0].timestamp : 0,
          more: !!(d && d.more), total: (d && d.total) || msgs.length, loading: false,
        };
        if (msgs.length) { renderMessages(msgs, chatId); pollReactions(); }
        renderLoadOlder(chatId);
        msgList.scrollTop = msgList.scrollHeight;
      } catch (e) {}
    }

    function renderLoadOlder(chatId) {
      const existing = document.getElementById('load-older');
      if (existing) existing.remove();
      const st = _older[chatId];
      if (!st || !st.more) return;
      const btn = document.createElement('button');
      btn.id = 'load-older';
      btn.textContent = t('loadOlder') + ' · ' + tf('loadOlderCount', (_chatBuf[chatId] || []).length, st.total);
      btn.onclick = () => loadOlderMessages(chatId);
      msgList.insertBefore(btn, msgList.firstChild);
    }

    async function loadOlderMessages(chatId) {
      const st = _older[chatId];
      if (!st || !st.more || st.loading || chatId !== selectedChatId) return false;
      st.loading = true;
      const btn = document.getElementById('load-older');
      if (btn) { btn.disabled = true; btn.textContent = t('loadOlderBusy'); }
      try {
        const d = await fetch('api/messages?chat=' + encodeURIComponent(chatId)
          + '&limit=' + OLDER_BATCH + '&before=' + st.oldestTs).then(apiJson);
        const older = (d && d.messages) || [];
        if (chatId !== selectedChatId) return false;
        if (!older.length) { st.more = false; renderLoadOlder(chatId); return false; }
        _chatBuf[chatId] = older.concat(_chatBuf[chatId] || []);
        st.oldestTs = older[0].timestamp;
        st.more = !!(d && d.more);
        // Neu zeichnen und dabei die Blickposition halten, sonst springt die Ansicht
        const prevHeight = msgList.scrollHeight, prevTop = msgList.scrollTop;
        msgList.innerHTML = '';
        renderMessages(_chatBuf[chatId], chatId);
        renderLoadOlder(chatId);
        msgList.scrollTop = msgList.scrollHeight - prevHeight + prevTop;
        return true;
      } catch (e) {
        return false;
      } finally {
        st.loading = false;
        const b = document.getElementById('load-older');
        if (b) b.disabled = false;
      }
    }

    async function loadMessages(chatId) {
      if (!chatId) return;
      const since = lastMsgTime[chatId] || 0;
      try {
        const msgs = await fetch('api/messages?chat=' + encodeURIComponent(chatId) + '&since=' + since)
          .then(r => r.json());
        // Stats nur neu laden, wenn tatsächlich neue Nachrichten kamen
        if (msgs.length) {
          if (_chatBuf[chatId]) {
            const known = new Set(_chatBuf[chatId].map(m => m.id));
            for (const m of msgs) if (!known.has(m.id)) _chatBuf[chatId].push(m);
          }
          renderMessages(msgs, chatId); pollReactions();
          // Kontaktliste links sofort aktualisieren (Vorschau + Sortierung),
          // statt bis zum nächsten pollChats-Intervall (10 s) zu warten — gilt für
          // empfangene wie gesendete Nachrichten im offenen Chat
          pollChats();
        }
      } catch(e) {}
    }

    function fillPhotoBubble(bub, m, ack) {
      bub.classList.add('bubble-photo');
      if (m.isForwarded) {
        const fwdEl = document.createElement('span');
        fwdEl.className = 'forwarded-label' + (m.forwardingScore >= 5 ? ' frequent' : '');
        fwdEl.textContent = m.forwardingScore >= 5 ? t('frequentForwarded') : t('forwarded');
        bub.appendChild(fwdEl);
      }
      if (m.quotedMsg) bub.insertAdjacentHTML('beforeend', renderQuotedBlock(m.quotedMsg));
      const ph = document.createElement('span');
      ph.className = 'photo-placeholder'; ph.textContent = t('photo');
      bub.appendChild(ph);
      const img = document.createElement('img');
      img.className = 'msg-img';
      img.src = 'api/media/' + encodeURIComponent(m.mediaFile);
      img.style.cssText = 'width:100%;height:auto;max-height:360px;display:block;cursor:zoom-in;';
      img.loading = 'lazy';
      img.addEventListener('click', function(e) { e.stopPropagation(); openLightbox(this.src); });
      bub.appendChild(img);
      if (m.body) { const cap = document.createElement('div'); cap.className = 'caption'; cap.innerHTML = formatText(m.body); bub.appendChild(cap); }
      const timeEl = document.createElement('span'); timeEl.className = 'time'; timeEl.innerHTML = fmtTime(m.timestamp) + ack; bub.appendChild(timeEl);
    }

    // ── Optimistische Bubble ────────────────────────────────────────────────────
    // Eigene Nachricht sofort (ausgegraut) anzeigen, ohne auf die Server-Antwort
    // zu warten. Nach Erfolg bekommt der Wrap die echte Message-ID — ab dann
    // greift die Dedupe-Prüfung in renderMessages und der Poll erzeugt keine
    // zweite Bubble. Bei Fehler wird der Platzhalter wieder entfernt.
    function addPendingBubble(text, quoted) {
      const now = Date.now();
      const noMsg = msgList.querySelector('.empty-msg');
      if (noMsg) noMsg.remove();
      const date = fmtDate(now);
      const lastDate = msgList.querySelector('.date-sep:last-of-type')?.textContent || null;
      if (date !== lastDate) {
        const sep = document.createElement('div');
        sep.className = 'date-sep';
        sep.textContent = date;
        msgList.appendChild(sep);
      }
      const wrap = document.createElement('div');
      wrap.className = 'bubble-wrap out pending';
      wrap.dataset.ts = String(now);
      const bub = document.createElement('div');
      bub.className = 'bubble';
      bub.innerHTML = (quoted ? renderQuotedBlock(quoted) : '')
        + formatText(text)
        + '<span class="time">' + fmtTime(now) + '<span class="msg-pending">🕓</span></span>';
      const bri = document.createElement('div');
      bri.className = 'bubble-row-inner';
      bri.appendChild(bub);
      const reactBtn = document.createElement('button');
      reactBtn.className = 'react-btn'; reactBtn.title = t('ttReact'); reactBtn.textContent = '😊';
      bri.appendChild(reactBtn);
      const fwdBtn = document.createElement('button');
      fwdBtn.className = 'fwd-btn'; fwdBtn.title = t('ttForward'); fwdBtn.textContent = '↪';
      bri.appendChild(fwdBtn);
      const replyBtn = document.createElement('button');
      replyBtn.className = 'reply-btn'; replyBtn.title = t('ttReply'); replyBtn.textContent = '↩';
      replyBtn.dataset.contact = t('me');
      replyBtn.dataset.preview = text.slice(0, 60);
      bri.appendChild(replyBtn);
      wrap.appendChild(bri);
      msgList.appendChild(wrap);
      atBottom = true;
      msgList.scrollTop = msgList.scrollHeight;
      return wrap;
    }

    function confirmPendingBubble(wrap, msgId) {
      if (!wrap || !wrap.isConnected) return;
      // Poll war schneller als die Antwort: echte Bubble ist schon da
      if (msgList.querySelector('.bubble-wrap[data-msgid="' + msgId + '"]')) { wrap.remove(); return; }
      wrap.dataset.msgid = msgId;
      wrap.classList.remove('pending');
      wrap.querySelectorAll('.react-btn,.fwd-btn,.reply-btn').forEach(b => { b.dataset.msgid = msgId; });
      const timeEl = wrap.querySelector('.time');
      if (timeEl) timeEl.innerHTML = fmtTime(Number(wrap.dataset.ts) || Date.now()) + ackMark(1);
    }

    function dropPendingBubble(wrap) {
      if (wrap && wrap.isConnected) wrap.remove();
    }

    function renderMessages(msgs, chatId) {
      if (chatId !== selectedChatId) return;
      if (!msgs.length) return;
      const noMsg = msgList.querySelector('.empty-msg');
      if (noMsg) noMsg.remove();

      let lastDate = msgList.querySelector('.date-sep:last-of-type')?.textContent || null;

      msgs.forEach(m => {
        // lastMsgTime mit deletedAt aktualisieren (deletedAt kann neuer sein als timestamp)
        const effectiveTs = (m.deleted && m.deletedAt) ? Math.max(m.timestamp, m.deletedAt) : m.timestamp;
        if (effectiveTs > (lastMsgTime[selectedChatId] || 0)) lastMsgTime[selectedChatId] = effectiveTs;

        // Foto nachgeladen (z.B. nach Weiterleiten): Platzhalter-Bubble in-place
        // durch Bild ersetzen, statt eine doppelte Bubble zu erzeugen
        if (m.type === 'photo' && m.mediaFile) {
          const existingWrap = msgList.querySelector('.bubble-wrap[data-msgid="' + m.id + '"]');
          if (existingWrap && !existingWrap.querySelector('img.msg-img')) {
            const bub = existingWrap.querySelector('.bubble');
            if (bub) {
              bub.innerHTML = '';
              fillPhotoBubble(bub, m, m.fromMe ? ackMark(m.ack || 0) : '');
            }
            return;
          }
        }

        // ACK-Update: Häkchen in-place aktualisieren ohne Bubble neu zu erstellen
        if (m.fromMe && m.ackUpdatedAt) {
          const existingWrap = msgList.querySelector('.bubble-wrap[data-msgid="' + m.id + '"]');
          if (existingWrap) {
            const timeEl = existingWrap.querySelector('.time');
            if (timeEl) timeEl.innerHTML = fmtTime(m.timestamp) + ackMark(m.ack || 0);
            return;
          }
        }

        // Gelöschte Nachrichten: vorhandenen Wrap in-place aktualisieren statt neu erstellen
        if (m.deleted) {
          const existingWrap = msgList.querySelector('.bubble-wrap[data-msgid="' + m.id + '"]');
          if (existingWrap) {
            const bub = existingWrap.querySelector('.bubble');
            if (bub && !bub.querySelector('.deleted-notice') && !bub.querySelector('.bubble-deleted')) {
              if (m.body) {
                const notice = document.createElement('span');
                notice.className = 'deleted-notice';
                notice.textContent = t('msgDeletedNotice');
                bub.appendChild(notice);
              } else {
                bub.innerHTML = '<span class="bubble-deleted"><span class="del-icon ico">${_SVG.ban}</span>' + t('msgDeleted') + '</span><span class="time">' + fmtTime(m.timestamp) + '</span>';
              }
              existingWrap.querySelectorAll('.del-btn,.react-btn,.fwd-btn,.reply-btn').forEach(b => b.style.display = 'none');
            }
            return;
          }
        }

        // Bubble schon im DOM (z.B. durch parallelen Poll nach sendMsg()
        // gleichzeitig mit dem 2s-Intervall) — keine doppelte Bubble erzeugen
        if (msgList.querySelector('.bubble-wrap[data-msgid="' + m.id + '"]')) return;

        const date = fmtDate(m.timestamp);
        if (date !== lastDate) {
          lastDate = date;
          const sep = document.createElement('div');
          sep.className = 'date-sep';
          sep.textContent = date;
          msgList.appendChild(sep);
        }
        const wrap = document.createElement('div');
        wrap.className = 'bubble-wrap ' + (m.fromMe ? 'out' : 'in');
        wrap.dataset.msgid = m.id;
        if (!m.fromMe && m.contact) {
          const n = document.createElement('div');
          n.className = 'contact-name';
          n.textContent = m.contact;
          wrap.appendChild(n);
        }
        const bub = document.createElement('div');
        bub.className = 'bubble';
        const ack = m.fromMe ? ackMark(m.ack || 0) : '';
        if (m.deleted && !m.body) {
          // Standard: Body ersetzt durch 🚫-Text (KEEP_DELETED=false)
          bub.innerHTML = '<span class="bubble-deleted"><span class="del-icon ico">${_SVG.ban}</span>' + t('msgDeleted') + '</span><span class="time">' + fmtTime(m.timestamp) + '</span>';
        } else if (m.type === 'video') {
          if (m.mediaFile) {
            const vSrc = 'api/media/' + encodeURIComponent(m.mediaFile);
            bub.innerHTML = '<div style="display:inline-flex;align-items:flex-end;gap:6px"><video controls style="max-width:280px;max-height:360px;display:block;border-radius:8px" src="' + vSrc + '"></video><button data-msgid="' + esc(m.id) + '" onclick="deleteWAVideo(this.dataset.msgid)" style="background:none;border:none;cursor:pointer;font-size:15px;opacity:0.55;padding:4px;flex-shrink:0;line-height:1" title="' + t('videoDeleteDisk') + '">🗑️</button></div>' + (m.body ? '<div style="margin-top:4px;font-size:13px">' + esc(m.body) + '</div>' : '') + '<span class="time">' + fmtTime(m.timestamp) + ack + '</span>';
          } else {
            const sz = m.videoSize || 0;
            const mb = sz ? ' · ' + (sz/1024/1024).toFixed(1) + ' MB' : '';
            const tooBig = sz > ${VIDEO_MAX_MB}*1024*1024;
            bub.innerHTML = tooBig
              ? '<span style="opacity:0.5;cursor:default">' + t('videoTooBig') + mb + '</span><span class="time">' + fmtTime(m.timestamp) + ack + '</span>'
              : '<span class="wa-video-placeholder" data-msgid="' + esc(m.id) + '" data-chatid="' + esc(m.fromMe ? selectedChatId : m.from || selectedChatId) + '" onclick="fetchWAVideo(this)" style="cursor:pointer;opacity:0.85;text-decoration:underline">' + t('videoDownload') + mb + '</span><span class="time">' + fmtTime(m.timestamp) + ack + '</span>';
          }
        } else if (m.type === 'location' && m.locLat != null) {
          const mapsUrl = 'https://maps.google.com/?q=' + m.locLat + ',' + m.locLng;
          const label = m.locName || (m.locLat.toFixed(4) + ', ' + m.locLng.toFixed(4));
          bub.innerHTML = '<a href="' + mapsUrl + '" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:8px;text-decoration:none;color:inherit;"><span style="display:flex;color:#00a884">${_SVG.mapPin}</span><span style="font-size:13px;text-decoration:underline;opacity:0.9">' + esc(label) + '</span></a><span class="time" style="float:right;margin-top:4px">' + fmtTime(m.timestamp) + ack + '</span>';
        } else if (m.type === 'document') {
          const docName = m.filename || 'Dokument';
          const docExt = (docName.match(/[.]([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
          const isAudio = /^(mp3|m4a|aac|ogg|opus|wav|flac)$/.test(docExt);
          const docUrl = m.mediaFile ? 'api/media/' + encodeURIComponent(m.mediaFile) : '';
          const docRow = '<span class="doc-icon">${_SVG.doc}</span><div class="doc-info"><span class="doc-name">' + esc(docName) + '</span>'
            + (docUrl ? '' : '<span class="doc-hint">' + esc(t('docLoad')) + '</span>') + '</div>';
          const docHead = docUrl
            ? (isAudio ? '<div class="bubble-document">' + docRow + '</div>'
                       : '<a class="bubble-document doc-link" href="' + docUrl + '" target="_blank" rel="noopener"' + (/^(pdf|txt|jpe?g|png|webp|gif|mp4|webm|mov)$/.test(docExt) ? '' : ' download="' + esc(docName) + '"') + '>' + docRow + '</a>')
            : '<div class="bubble-document doc-link" role="button" tabindex="0" data-msgid="' + esc(m.id) + '" data-chatid="' + esc(m.fromMe ? selectedChatId : m.from || selectedChatId) + '" data-kind="doc" onclick="fetchWAVideo(this)">' + docRow + '</div>';
          bub.innerHTML = docHead
            + (docUrl && isAudio ? '<audio controls preload="none" style="min-width:220px;max-width:300px;width:100%;display:block;margin:0 8px 4px" src="' + docUrl + '"></audio>' : '')
            + (m.body ? '<div class="doc-caption" style="padding:0 10px">' + esc(m.body) + '</div>' : '')
            + '<span class="time" style="float:right;padding:0 0 4px;">' + fmtTime(m.timestamp) + ack + '</span>';
        } else if (m.type === 'voice') {
          const audioSrc = m.mediaFile ? 'api/media/' + encodeURIComponent(m.mediaFile) : '';
          bub.innerHTML = (audioSrc
            ? '<audio controls style="min-width:220px;max-width:300px;width:100%" src="' + audioSrc + '"></audio>'
            : '<span style="opacity:0.6">' + t('voiceMsg') + '</span>')
            + '<span class="time">' + fmtTime(m.timestamp) + ack + '</span>';
        } else if (m.type === 'photo' && m.mediaFile) {
          fillPhotoBubble(bub, m, ack);
        } else {
          const fwdHtml = m.isForwarded
            ? '<span class="forwarded-label' + (m.forwardingScore >= 5 ? ' frequent' : '') + '">' + (m.forwardingScore >= 5 ? t('frequentForwarded') : t('forwarded')) + '</span>'
            : '';
          const quotedHtml = m.quotedMsg ? renderQuotedBlock(m.quotedMsg) : '';
          bub.innerHTML = fwdHtml + quotedHtml + formatText(m.body || (m.type === 'photo' ? t('photo') : '')) + '<span class="time">' + fmtTime(m.timestamp) + ack + '</span>';
        }
        // KEEP_DELETED-Modus: Badge unter dem originalen Inhalt
        if (m.deleted && m.body) {
          const notice = document.createElement('span');
          notice.className = 'deleted-notice';
          notice.textContent = t('msgDeletedNotice');
          bub.appendChild(notice);
        }
        const bri = document.createElement('div');
        bri.className = 'bubble-row-inner';
        bri.appendChild(bub);
        const reactBtn = document.createElement('button');
        reactBtn.className = 'react-btn';
        reactBtn.title = t('ttReact');
        reactBtn.textContent = '😊';
        reactBtn.dataset.msgid = m.id;
        if (m.deleted) reactBtn.style.display = 'none';
        bri.appendChild(reactBtn);
        const fwdBtn = document.createElement('button');
        fwdBtn.className = 'fwd-btn';
        fwdBtn.title = t('ttForward');
        fwdBtn.textContent = '↪';
        fwdBtn.dataset.msgid = m.id;
        if (m.deleted) fwdBtn.style.display = 'none';
        bri.appendChild(fwdBtn);
        const replyBtn = document.createElement('button');
        replyBtn.className = 'reply-btn';
        replyBtn.title = t('ttReply');
        replyBtn.textContent = '↩';
        replyBtn.dataset.msgid = m.id;
        replyBtn.dataset.contact = m.fromMe ? t('me') : (m.contact || '');
        replyBtn.dataset.preview = (m.body || (m.type === 'photo' ? t('photo') : t('mediaGeneric'))).slice(0, 60);
        if (m.deleted) replyBtn.style.display = 'none';
        bri.appendChild(replyBtn);
        wrap.appendChild(bri);
        // Reaktions-Badges werden ausschließlich von updateReactionsInDOM gesetzt
        // (mit server-seitigem isOwn). Kein client-seitiger JID-Vergleich hier.
        msgList.appendChild(wrap);
        if (m.timestamp > (lastMsgTime[selectedChatId] || 0)) {
          lastMsgTime[selectedChatId] = m.timestamp;
        }
      });
      if (atBottom) msgList.scrollTop = msgList.scrollHeight;
    }

    async function reloadMessages(chatId) {
      if (!chatId || chatId !== selectedChatId) return;
      try {
        const msgs = await fetch('api/messages?chat=' + encodeURIComponent(chatId)).then(r => r.json());
        msgList.innerHTML = '';
        lastMsgTime[chatId] = 0;
        atBottom = true;
        if (msgs.length) { renderMessages(msgs, chatId); pollReactions(); }
        _chatBuf[chatId] = msgs.slice();
        _older[chatId] = { oldestTs: msgs.length ? msgs[0].timestamp : 0, more: false, total: msgs.length, loading: false };
        lastMsgTime[chatId] = msgs.reduce((max, m) => Math.max(max, m.timestamp), 0);
      } catch(e) {}
    }

    // ── Nachrichtensuche ────────────────────────────────────────────────────────
    let _searchMatches = [];
    let _searchIdx = -1;

    function toggleMsgSearch() {
      const bar = document.getElementById('msg-search-bar');
      if (bar.classList.contains('open')) { closeMsgSearch(); return; }
      bar.classList.add('open');
      document.getElementById('msg-search-btn').classList.add('active');
      const inp = document.getElementById('msg-search-input');
      inp.placeholder = t('msgSearchPlaceholder');
      inp.value = '';
      inp.focus();
      _searchMatches = [];
      _searchIdx = -1;
      document.getElementById('msg-search-count').textContent = '';
    }

    function closeMsgSearch() {
      document.getElementById('msg-search-bar').classList.remove('open');
      document.getElementById('msg-search-btn').classList.remove('active');
      document.getElementById('msg-search-input').value = '';
      clearMsgHighlights();
      _searchMatches = [];
      _searchIdx = -1;
    }

    function clearMsgHighlights() {
      document.querySelectorAll('.msg-highlight, .msg-highlight-active').forEach(el => {
        el.classList.remove('msg-highlight', 'msg-highlight-active');
      });
    }

    function onMsgSearchInput(query) {
      clearMsgHighlights();
      _searchMatches = [];
      _searchIdx = -1;
      const q = query.trim().toLowerCase();
      const countEl = document.getElementById('msg-search-count');
      if (!q) { countEl.textContent = ''; updateSearchNav(); return; }
      document.querySelectorAll('#messages .bubble').forEach(bub => {
        const text = bub.textContent.toLowerCase();
        if (text.includes(q)) {
          bub.classList.add('msg-highlight');
          _searchMatches.push(bub);
        }
      });
      if (_searchMatches.length) {
        _searchIdx = 0;
        activateSearchMatch();
      } else {
        countEl.textContent = t('msgSearchNoResult');
      }
      updateSearchNav();
    }

    function activateSearchMatch() {
      _searchMatches.forEach((b, i) => {
        b.classList.toggle('msg-highlight-active', i === _searchIdx);
        b.classList.toggle('msg-highlight', i !== _searchIdx);
      });
      _searchMatches[_searchIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('msg-search-count').textContent = (_searchIdx + 1) + ' / ' + _searchMatches.length;
    }

    function stepMsgSearch(dir) {
      if (!_searchMatches.length) return;
      _searchIdx = (_searchIdx + dir + _searchMatches.length) % _searchMatches.length;
      activateSearchMatch();
      updateSearchNav();
    }

    function updateSearchNav() {
      const has = _searchMatches.length > 0;
      document.getElementById('msg-search-prev').disabled = !has;
      document.getElementById('msg-search-next').disabled = !has;
    }

    function exportChat() {
      if (!selectedChatId) return;
      window.location.href = 'api/export/' + encodeURIComponent(selectedChatId) + '?lang=' + lang;
    }


    let _replyMsgId = null;

    function setReply(msgId, contact, preview) {
      _replyMsgId = msgId;
      document.getElementById('reply-bar-sender').textContent = contact;
      document.getElementById('reply-bar-text').textContent = preview;
      document.getElementById('reply-bar').classList.add('active');
      document.getElementById('msg-input').focus();
    }

    function clearReply() {
      _replyMsgId = null;
      document.getElementById('reply-bar').classList.remove('active');
    }

    let _spamDeleteIds = [];
    let _spamDeleteWraps = [];

    function openSpamModal(count, wraps, ids) {
      _spamDeleteIds = ids;
      _spamDeleteWraps = wraps;
      document.getElementById('spam-modal-text').textContent = tf('spamModal', count);
      document.getElementById('spam-modal').classList.add('open');
    }

    function closeSpamModal() {
      document.getElementById('spam-modal').classList.remove('open');
      _spamDeleteIds = [];
      _spamDeleteWraps = [];
    }

    async function confirmDeleteSpam() {
      const ids = _spamDeleteIds.slice();
      const wraps = _spamDeleteWraps.slice();
      closeSpamModal();
      const btn = document.getElementById('spam-delete-btn');
      if (btn) { btn.disabled = true; btn.innerHTML = t('spamDeleting'); }
      try {
        const r = await fetch('api/delete-batch/' + encodeURIComponent(selectedChatId), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        }).then(r => r.json());
        for (const wrap of wraps) wrap.remove();
        await pollChats();
        if (btn) { btn.innerHTML = tf('spamDeleted', r.deleted); setTimeout(() => { btn.innerHTML = '${_SVG.trash}'; }, 3000); }
      } catch(e) {
        if (btn) { btn.innerHTML = t('spamError'); setTimeout(() => { btn.innerHTML = '${_SVG.trash}'; }, 3000); }
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function deleteSpam() {
      if (!selectedChatId) return;
      const spamWraps = [...msgList.querySelectorAll('.bubble-wrap')].filter(w => w.querySelector('.forwarded-label.frequent'));
      const count = spamWraps.length;
      if (!count) {
        const btn = document.getElementById('spam-delete-btn');
        if (btn) { const orig = btn.textContent; btn.textContent = t('spamNone'); setTimeout(() => { btn.textContent = orig; }, 2000); }
        return;
      }
      openSpamModal(count, spamWraps, spamWraps.map(w => w.dataset.msgid).filter(Boolean));
    }

    let _fwdMsgId = null;

    function renderFwdChatList(chats) {
      const list = document.getElementById('fwd-chat-list');
      list.innerHTML = '';
      for (const chat of chats) {
        const item = document.createElement('div');
        item.className = 'fwd-chat-item';
        const av = document.createElement('div');
        av.className = 'avatar';
        av.style.cssText = 'width:36px;height:36px;font-size:13px;flex-shrink:0;';
        av.style.background = avatarColor(chat.name);
        av.textContent = avatarInitials(chat.name);
        const name = document.createElement('div');
        name.style.cssText = 'font-size:14px;color:#e9edef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        name.textContent = chat.name;
        item.appendChild(av);
        item.appendChild(name);
        item.onclick = () => forwardTo(chat.id);
        list.appendChild(item);
      }
    }

    function filterFwdChats() {
      const q = document.getElementById('fwd-search').value.toLowerCase();
      renderFwdChatList(q ? allChats.filter(c => c.name.toLowerCase().includes(q)) : allChats);
    }

    // Gemeinsame Gruppen und Geraetezahl. Beides kostet eigene Aufrufe in der
    // Seite, deshalb nachgelagert und nicht im Hauptaufruf des Kontaktfensters.
    async function loadContactExtra(chatId) {
      const devEl = document.getElementById('contact-modal-devices');
      const grpEl = document.getElementById('contact-modal-groups');
      devEl.className = 'contact-modal-devices'; devEl.textContent = '';
      grpEl.className = 'contact-modal-groups'; grpEl.innerHTML = '';
      if (String(chatId).endsWith('@g.us')) return;
      let d = null;
      try { d = await fetch('api/contact/' + encodeURIComponent(chatId) + '/extra').then(apiJson); }
      catch (e) { return; }
      if (!document.getElementById('contact-modal').classList.contains('open')) return;
      if (!d || d.error) return;

      if (d.deviceCount) {
        devEl.textContent = d.deviceCount === 1 ? t('cgDevice') : tf('cgDevices', d.deviceCount);
        devEl.className = 'contact-modal-devices show';
      }
      const groups = d.commonGroups || [];
      if (groups.length) {
        const label = document.createElement('div');
        label.className = 'cg-label';
        label.textContent = tf('cgGroups', groups.length);
        grpEl.appendChild(label);
        for (const g of groups) {
          const btn = document.createElement('button');
          btn.textContent = g.name;
          btn.onclick = () => {
            const chat = allChats.find(c => c.id === g.id);
            closeContactModal();
            openChat(chat || { id: g.id, name: g.name, isGroup: true, lastTime: 0 });
          };
          grpEl.appendChild(btn);
        }
        grpEl.className = 'contact-modal-groups show';
      }
    }

    // Blockieren / Blockierung aufheben. Gruppen lassen sich nicht blockieren,
    // dort bleibt der Knopf verborgen.
    function renderBlockState(chatId, name, blocked) {
      const note = document.getElementById('contact-modal-blocked');
      const btn = document.getElementById('contact-modal-block');
      if (!note || !btn) return;
      if (String(chatId).endsWith('@g.us')) { btn.style.display = 'none'; return; }
      note.classList.toggle('show', !!blocked);
      btn.style.display = '';
      btn.disabled = false;
      btn.className = 'contact-modal-block' + (blocked ? ' unblock' : '');
      btn.textContent = t(blocked ? 'blkUnblock' : 'blkBlock');
      btn.onclick = () => toggleBlock(chatId, name, !!blocked);
    }

    async function toggleBlock(chatId, name, blocked) {
      const msg = blocked ? tf('blkConfirmUnblock', name) : tf('blkConfirmBlock', name);
      if (!confirm(msg)) return;
      const btn = document.getElementById('contact-modal-block');
      btn.disabled = true;
      btn.textContent = t('blkWorking');
      try {
        const d = await fetch('api/contact/' + encodeURIComponent(chatId) + (blocked ? '/unblock' : '/block'),
          { method: 'POST' }).then(apiJson);
        if (d.error) throw new Error(d.error);
        renderBlockState(chatId, name, !blocked);
        pollBlocked();
        alert(t(blocked ? 'blkUndone' : 'blkDone'));
      } catch (e) {
        renderBlockState(chatId, name, blocked);
        alert(tf('msError', e.message || String(e)));
      }
    }

    // Zuletzt online. Ohne Abo liefert WhatsApp nichts, deshalb kann die Antwort
    // ein paar Sekunden dauern — solange steht "wird geprüft" da.
    async function loadPresence(chatId) {
      const el = document.getElementById('contact-modal-presence');
      if (!el) return;
      el.className = 'contact-modal-presence';
      el.textContent = t('presLoading');
      let d = null;
      try { d = await fetch('api/presence/' + encodeURIComponent(chatId)).then(apiJson); }
      catch (e) { d = null; }
      // Fenster wurde inzwischen geschlossen oder ein anderer Kontakt geoeffnet
      if (!document.getElementById('contact-modal').classList.contains('open')) return;
      if (!d || d.error || d.supported === false) { el.textContent = ''; return; }
      if (d.online) {
        el.className = 'contact-modal-presence online';
        el.textContent = t('presOnline');
      } else if (d.lastSeen) {
        el.textContent = tf('presLastSeen', fmtDate(d.lastSeen) + ', ' + fmtTime(d.lastSeen));
      } else if (d.denied) {
        el.textContent = t('presDenied');
      } else {
        el.textContent = t('presUnknown');
      }
    }

    async function openContactInfo(chatId, fallbackName) {
      const modal = document.getElementById('contact-modal');
      const picEl = document.getElementById('contact-modal-pic');
      const nameEl = document.getElementById('contact-modal-name');
      const pushnameEl = document.getElementById('contact-modal-pushname');
      const numberEl = document.getElementById('contact-modal-number');
      const aboutEl = document.getElementById('contact-modal-about');
      const statusEl = document.getElementById('contact-modal-status');
      const archiveEl = document.getElementById('contact-modal-archive');
      // Reset
      picEl.innerHTML = '…'; picEl.style.background = '#2a3942';
      nameEl.textContent = '…'; pushnameEl.textContent = ''; numberEl.textContent = ''; aboutEl.textContent = '';
      document.getElementById('contact-modal-blocked').classList.remove('show');
      document.getElementById('contact-modal-block').style.display = 'none';
      picEl.classList.remove('blocked');
      loadPresence(chatId);
      loadChatStats(chatId);
      loadContactExtra(chatId);
      statusEl.innerHTML = ''; statusEl.classList.remove('has-items');
      document.getElementById('contact-modal-stats').className = 'contact-modal-stats';
      archiveEl.innerHTML = '';
      modal.classList.add('open');
      fetch('api/status/' + encodeURIComponent(chatId)).then(r => r.json()).then(sd => {
        if (!sd.msgs || !sd.msgs.length) return;
        statusEl.innerHTML = '<div class="status-label">' + esc(t('statusUpdates')) + '</div>' +
          sd.msgs.map(renderStatusItem).join('');
        statusEl.classList.add('has-items');
        statusEl.querySelectorAll('img.status-img').forEach(img => {
          img.addEventListener('click', () => openLightbox(img.src));
        });
      }).catch(() => {});
      refreshArchiveBadge(chatId, archiveEl, () => nameEl.textContent || fallbackName || chatId);
      try {
        const data = await fetch('api/contact/' + encodeURIComponent(chatId)).then(r => r.json());
        const name = data.name || fallbackName || chatId;
        nameEl.textContent = name;
        // Zeige WhatsApp-Profilname (waName) nur wenn er vom Telefonbuch-Namen abweicht
        if (data.waName && data.waName !== data.savedName) {
          pushnameEl.innerHTML = '<span style="font-size:11px;opacity:0.6">WhatsApp-Name</span><br>' + esc(data.waName);
        } else {
          pushnameEl.textContent = '';
        }
        numberEl.textContent = data.number ? '+' + data.number : '';
        aboutEl.textContent = data.about || '';
        renderBlockState(chatId, data.name || fallbackName || chatId, data.isBlocked === true);
        picEl.classList.toggle('blocked', data.isBlocked === true);
        picEl.textContent = '';
        picEl.removeAttribute('data-avid');
        if (data.hasProfilePic) {
          const cached = _avatarState.get(chatId);
          if (cached === 'loaded') {
            picEl.style.background = 'none';
            const img = document.createElement('img');
            img.src = _avatarUrl.get(chatId);
            picEl.appendChild(img);
          } else if (cached !== 'failed') {
            picEl.style.background = avatarColor(name);
            picEl.textContent = avatarInitials(name);
            picEl.setAttribute('data-avid', chatId);
            loadAvatar(chatId, picEl);
          } else {
            picEl.style.background = avatarColor(name);
            picEl.textContent = avatarInitials(name);
          }
        } else {
          picEl.style.background = avatarColor(name);
          picEl.textContent = avatarInitials(name);
        }
      } catch(e) {
        nameEl.textContent = fallbackName || chatId;
        picEl.style.background = avatarColor(fallbackName || chatId);
        picEl.textContent = avatarInitials(fallbackName || chatId);
      }
    }
    function renderStatusItem(m) {
      const time = fmtDate(m.timestamp) + ', ' + fmtTime(m.timestamp);
      let inner;
      if (m.type === 'photo' && m.mediaFile) {
        inner = '<img class="status-img" src="api/media/' + encodeURIComponent(m.mediaFile) + '" loading="lazy">';
      } else if (m.type === 'video' && m.mediaFile) {
        inner = '<video controls src="api/media/' + encodeURIComponent(m.mediaFile) + '"></video>';
      } else if (m.body) {
        inner = '<div class="status-text">' + formatText(m.body) + '</div>';
      } else {
        return '';
      }
      return '<div class="status-item">' + inner + '<div class="status-time">' + esc(time) + '</div></div>';
    }
    function renderArchiveItem(m) {
      const time = fmtDate(m.timestamp) + ', ' + fmtTime(m.timestamp);
      let inner = '';
      if (m.type === 'photo' && m.mediaFile) {
        inner = '<img class="status-img" src="api/media/' + encodeURIComponent(m.mediaFile) + '" loading="lazy">';
      } else if (m.type === 'video' && m.mediaFile) {
        inner = '<video controls src="api/media/' + encodeURIComponent(m.mediaFile) + '"></video>';
      } else if (m.type === 'photo' || m.type === 'video') {
        // mediaFile fehlt (Download beim Erfassen fehlgeschlagen, z.B. Status schon
        // abgelaufen oder Netzwerkfehler) — Platzhalter statt stillem Drop, sonst
        // zeigt der Öffnen-Button mehr Einträge an als das Grid enthält
        inner = '<div class="status-text" style="opacity:0.5">' + '<span class="ico">' + (m.type === 'photo' ? '${_SVG.camera}' : '${_SVG.video}') + '</span>' + esc(t('archiveMediaGone')) + '</div>';
      }
      if (m.body) inner += '<div class="status-text">' + formatText(m.body) + '</div>';
      if (!inner) return '';
      return '<div class="status-item">' + inner + '<div class="status-time">' + esc(time) + '</div></div>';
    }
    function refreshArchiveBadge(chatId, archiveEl, getName) {
      fetch('api/status-archive/' + encodeURIComponent(chatId)).then(r => r.json()).then(sd => {
        if (!sd.msgs || !sd.msgs.length) { archiveEl.innerHTML = ''; return; }
        archiveEl.innerHTML = '<button class="archive-open-btn">🗄 ' + esc(tf('archiveOpen', sd.msgs.length)) + '</button>';
        const openBtn = archiveEl.querySelector('.archive-open-btn');
        if (openBtn) openBtn.addEventListener('click', () => openArchiveModal(chatId, getName()));
      }).catch(() => {});
    }
    let _archiveChatId = null;
    let _archiveContactName = null;
    async function openArchiveModal(chatId, contactName) {
      _archiveChatId = chatId;
      _archiveContactName = contactName;
      document.getElementById('archive-modal-title').textContent = t('statusArchive') + ' — ' + contactName;
      const body = document.getElementById('archive-modal-body');
      body.innerHTML = '';
      document.getElementById('archive-modal').classList.add('open');
      try {
        const sd = await fetch('api/status-archive/' + encodeURIComponent(chatId)).then(r => r.json());
        body.innerHTML = (sd.msgs || []).map(renderArchiveItem).join('');
        body.querySelectorAll('img.status-img').forEach(img => {
          img.addEventListener('click', () => openLightbox(img.src));
        });
      } catch(e) {}
    }
    function closeArchiveModal() {
      document.getElementById('archive-modal').classList.remove('open');
      _archiveChatId = null;
    }
    document.getElementById('archive-modal-export').addEventListener('click', () => {
      if (!_archiveChatId) return;
      window.location.href = 'api/status-archive/' + encodeURIComponent(_archiveChatId) + '/export?lang=' + lang;
    });
    document.getElementById('archive-modal-clear').addEventListener('click', async () => {
      if (!_archiveChatId || !confirm(t('archiveClearConfirm'))) return;
      try { await fetch('api/status-archive/' + encodeURIComponent(_archiveChatId) + '/clear', { method: 'POST' }); } catch(e) {}
      closeArchiveModal();
      const archiveEl = document.getElementById('contact-modal-archive');
      if (archiveEl) archiveEl.innerHTML = '';
    });
    document.getElementById('archive-modal-cleanup').addEventListener('click', async () => {
      if (!_archiveChatId) return;
      const label = document.querySelector('#archive-modal-cleanup span');
      const orig = label.textContent;
      try {
        const r = await fetch('api/status-archive/' + encodeURIComponent(_archiveChatId) + '/cleanup', { method: 'POST' }).then(r => r.json());
        label.textContent = tf('archiveCleanupDone', r.removed || 0, r.converted || 0);
        await openArchiveModal(_archiveChatId, _archiveContactName);
        const archiveEl = document.getElementById('contact-modal-archive');
        if (archiveEl) refreshArchiveBadge(_archiveChatId, archiveEl, () => document.getElementById('contact-modal-name').textContent);
      } catch(e) {
        label.textContent = t('spamError');
      }
      setTimeout(() => { label.textContent = orig; }, 2500);
    });
    // ── Status-Archiv: Gesamtuebersicht ───────────────────────────────────────
    let _ovData = null, _ovSort = 'bytes', _ovDesc = true;
    function fmtBytes(b) {
      if (!b) return '0 MB';
      if (b < 102400) return Math.round(b / 1024) + ' KB';
      return (b / 1048576).toFixed(1) + ' MB';
    }
    // ── Rufnummer bei WhatsApp pruefen ──
    function openNumCheck(number) {
      const modal = document.getElementById('numcheck-modal');
      const inp = document.getElementById('nc-input');
      const out = document.getElementById('nc-result');
      out.className = 'nc-result'; out.innerHTML = '';
      document.getElementById('nc-open').style.display = 'none';
      modal.classList.add('open');
      if (number !== undefined) inp.value = number;
      inp.focus(); inp.select();
      if (number) runNumCheck();
    }

    function closeNumCheck() {
      document.getElementById('numcheck-modal').classList.remove('open');
    }

    async function runNumCheck() {
      const inp = document.getElementById('nc-input');
      const out = document.getElementById('nc-result');
      const go = document.getElementById('nc-go');
      const openBtn = document.getElementById('nc-open');
      const digits = (inp.value || '').replace(/\\D/g, '');
      openBtn.style.display = 'none';
      if (digits.length < 7 || digits.length > 15) {
        out.className = 'nc-result show err';
        out.textContent = t('ncTooShort');
        return;
      }
      go.disabled = true;
      const label = go.textContent;
      go.textContent = t('ncChecking');
      out.className = 'nc-result show';
      out.textContent = t('ncChecking');
      try {
        const d = await fetch('api/check-number?number=' + encodeURIComponent(digits)).then(apiJson);
        if (d.error) throw new Error(d.error);
        if (!d.exists) {
          out.className = 'nc-result show no';
          out.textContent = t('ncNo');
          return;
        }
        out.className = 'nc-result show yes';
        const sub = d.name ? tf('ncKnown', d.name) : t('ncNotSaved');
        out.innerHTML = esc(t('ncYes')) + '<span class="nc-sub">+' + esc(d.number) + ' · ' + esc(sub)
          + (d.about ? ' · ' + esc(d.about) : '') + '</span>';
        openBtn.style.display = '';
        openBtn.onclick = () => {
          const id = d.chatId || d.jid;
          const chat = allChats.find(c => c.id === id)
            || { id, name: d.name || ('+' + d.number), phone: d.number, isGroup: false, lastTime: 0 };
          closeNumCheck();
          openChat(chat);
        };
      } catch (e) {
        out.className = 'nc-result show err';
        out.textContent = tf('msError', e.message || String(e));
      } finally {
        go.disabled = false;
        go.textContent = label;
      }
    }

    // ── Suche über alle Chats ──
    let _gsTimer = null, _gsSeq = 0;

    function openGlobalSearch(query) {
      const modal = document.getElementById('gsearch-modal');
      const input = document.getElementById('gs-input');
      modal.classList.add('open');
      if (query !== undefined) input.value = query;
      input.focus();
      input.select();
      runGlobalSearch();
    }

    function closeGlobalSearch() {
      document.getElementById('gsearch-modal').classList.remove('open');
    }

    // Ausschnitt um den Treffer herum, damit lange Nachrichten die Liste nicht sprengen
    function gsSnippet(body, q) {
      const lower = body.toLowerCase(), needle = q.toLowerCase();
      const at = lower.indexOf(needle);
      if (at < 0) return esc(body.slice(0, 180)) + (body.length > 180 ? '…' : '');
      const from = Math.max(0, at - 60), to = Math.min(body.length, at + needle.length + 90);
      return (from > 0 ? '…' : '') + esc(body.slice(from, at))
        + '<mark>' + esc(body.slice(at, at + needle.length)) + '</mark>'
        + esc(body.slice(at + needle.length, to)) + (to < body.length ? '…' : '');
    }

    async function runGlobalSearch() {
      const q = document.getElementById('gs-input').value.trim();
      const body = document.getElementById('gs-body');
      const foot = document.getElementById('gs-foot');
      const seq = ++_gsSeq;
      if (q.length < 2) {
        body.innerHTML = '<div class="gs-empty">' + esc(t('gsTooShort')) + '</div>';
        foot.textContent = '';
        return;
      }
      body.innerHTML = '<div class="gs-empty">' + esc(t('gsSearching')) + '</div>';
      let d = null;
      try { d = await fetch('api/search?q=' + encodeURIComponent(q)).then(apiJson); }
      catch (e) {
        if (seq !== _gsSeq) return;
        body.innerHTML = '<div class="gs-empty">' + esc(tf('msError', e.message || String(e))) + '</div>';
        return;
      }
      if (seq !== _gsSeq) return; // eine neuere Eingabe ist schon unterwegs
      const hits = (d && d.results) || [];
      if (!hits.length) {
        body.innerHTML = '<div class="gs-empty">' + esc(t('gsNoResult')) + '</div>';
        foot.textContent = '';
        return;
      }
      body.innerHTML = '';
      for (const h of hits) {
        const btn = document.createElement('button');
        btn.className = 'gs-hit';
        const who = (h.isGroup && h.contact && h.contact !== h.chatName)
          ? esc(h.chatName) + ' · ' + esc(h.contact)
          : esc(h.chatName);
        btn.innerHTML = '<div class="gs-hit-top"><span class="gs-hit-chat">' + who + '</span>'
          + '<span class="gs-hit-time">' + esc(fmtDate(h.timestamp) + ', ' + fmtTime(h.timestamp)) + '</span></div>'
          + '<div class="gs-hit-body">' + gsSnippet(h.body || '', q) + '</div>'
          + (h.local ? '' : '<div class="gs-hit-note">' + esc(t('gsNotStored')) + '</div>');
        btn.onclick = () => jumpToMessage(h.chatId, h.msgId, h.local);
        body.appendChild(btn);
      }
      foot.textContent = tf('gsFoot', d.total, d.localCount || 0, d.remoteCount || 0)
        + (d.truncated ? ' · ' + tf('gsTruncated', hits.length, d.total) : '');
    }

    async function jumpToMessage(chatId, msgId, local) {
      const chat = allChats.find(c => c.id === chatId)
        || { id: chatId, name: chatId.split('@')[0], isGroup: chatId.endsWith('@g.us'), lastTime: 0 };
      closeGlobalSearch();
      await openChat(chat);
      if (!local) return;
      const find = () => [...msgList.querySelectorAll('.bubble-wrap')].find(w => w.dataset.msgid === msgId);
      const show = (wrap) => {
        clearMsgHighlights();
        const bub = wrap.querySelector('.bubble') || wrap;
        bub.classList.add('msg-highlight-active');
        wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => bub.classList.remove('msg-highlight-active'), 5000);
      };
      // Nach dem Oeffnen rendert die Liste asynchron — kurz auf die Blase warten
      for (let i = 0; i < 25; i++) {
        const wrap = find();
        if (wrap) { show(wrap); return; }
        await new Promise(r => setTimeout(r, 150));
      }
      // Nicht dabei: der Chat laedt nur die juengsten Nachrichten. Stueckweise
      // weiter zurueckgehen, bis die Nachricht auftaucht oder nichts mehr kommt.
      for (let i = 0; i < 30; i++) {
        if (!(await loadOlderMessages(chatId))) break;
        const wrap = find();
        if (wrap) { show(wrap); return; }
      }
    }

    // ── Zuletzt-online-Übersicht ──
    let _presOvLoading = false;

    function presStateCell(c) {
      if (c.online) return '<span class="pres-online"><span class="pres-dot"></span>' + esc(t('presOvOnline')) + '</span>';
      if (c.lastSeen) return esc(fmtDate(c.lastSeen) + ', ' + fmtTime(c.lastSeen));
      if (c.denied) return '<span class="pres-none">' + esc(t('presOvDenied')) + '</span>';
      return '<span class="pres-none">' + esc(t('presOvNever')) + '</span>';
    }

    async function loadPresenceOverview(refresh) {
      if (_presOvLoading) return;
      _presOvLoading = true;
      const body = document.getElementById('pres-ov-body');
      const footEl = document.getElementById('pres-ov-foot');
      const btn = document.getElementById('pres-ov-refresh');
      if (refresh) {
        body.innerHTML = '<div class="no-chats">' + esc(t('presOvScanning')) + '</div>';
        if (btn) btn.disabled = true;
      }
      let d = null;
      try { d = await fetch('api/presence-overview' + (refresh ? '?refresh=1' : '')).then(apiJson); }
      catch (e) { d = null; }
      if (btn) btn.disabled = false;
      _presOvLoading = false;
      if (!d || d.error) { body.innerHTML = '<div class="no-chats">' + esc(t('contactsError')) + '</div>'; return; }
      const list = d.contacts || [];
      if (!list.length) {
        body.innerHTML = '<div class="no-chats">' + esc(t('presOvEmpty')) + '</div>';
      } else {
        body.innerHTML = '<table class="archive-ov-table"><thead><tr>'
          + '<th>' + esc(t('presOvColName')) + '</th>'
          + '<th>' + esc(t('presOvColState')) + '</th>'
          + '<th class="num">' + esc(t('presOvColChecked')) + '</th>'
          + '</tr></thead><tbody>'
          + list.map(c => '<tr><td>' + esc(c.name) + '</td><td>' + presStateCell(c) + '</td>'
              + '<td class="num">' + (c.checkedAt ? esc(fmtTime(c.checkedAt)) : '—') + '</td></tr>').join('')
          + '</tbody></table>';
      }
      footEl.textContent = tf('presOvFoot', d.total || 0,
        d.lastScan ? fmtDate(d.lastScan) + ', ' + fmtTime(d.lastScan) : '',
        d.intervalMinutes || 0);
    }

    (function bindNumCheck() {
      const inp = document.getElementById('nc-input');
      if (!inp) { document.addEventListener('DOMContentLoaded', bindNumCheck); return; }
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') runNumCheck(); });
    })();

    (function bindGlobalSearch() {
      const inp = document.getElementById('gs-input');
      if (!inp) { document.addEventListener('DOMContentLoaded', bindGlobalSearch); return; }
      inp.addEventListener('input', () => {
        if (_gsTimer) clearTimeout(_gsTimer);
        _gsTimer = setTimeout(runGlobalSearch, 300);
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { if (_gsTimer) clearTimeout(_gsTimer); runGlobalSearch(); }
      });
    })();

    // Das Fenster steht im HTML vor diesem Skript, der Knopf existiert also schon.
    // Der DOMContentLoaded-Zweig ist nur die Absicherung, falls sich das mal dreht.
    (function bindPresOvRefresh() {
      const r = document.getElementById('pres-ov-refresh');
      if (r) { r.addEventListener('click', () => loadPresenceOverview(true)); return; }
      document.addEventListener('DOMContentLoaded', bindPresOvRefresh);
    })();

    function openPresenceOverview() {
      document.getElementById('presence-modal').classList.add('open');
      loadPresenceOverview(false);
    }

    function closePresenceOverview() {
      document.getElementById('presence-modal').classList.remove('open');
    }

    async function openArchiveOverview() {
      const body = document.getElementById('archive-ov-body');
      body.innerHTML = '<div class="archive-ov-empty">' + esc(t('archiveOverviewLoading')) + '</div>';
      document.getElementById('archive-ov-total').textContent = '';
      document.getElementById('archive-overview-modal').classList.add('open');
      try {
        _ovData = await fetch('api/status-archive-overview').then(r => r.json());
      } catch(e) { _ovData = null; }
      renderArchiveOverview();
    }
    function closeArchiveOverview() {
      document.getElementById('archive-overview-modal').classList.remove('open');
    }
    function sortArchiveOverview(key) {
      if (_ovSort === key) { _ovDesc = !_ovDesc; } else { _ovSort = key; _ovDesc = key !== 'name'; }
      renderArchiveOverview();
    }
    function renderArchiveOverview() {
      const body = document.getElementById('archive-ov-body');
      const foot = document.getElementById('archive-ov-total');
      const clearAllBtn = document.getElementById('archive-ov-clear-all');
      const rows = (_ovData && _ovData.contacts) ? _ovData.contacts.slice() : [];
      if (!rows.length) {
        body.innerHTML = '<div class="archive-ov-empty">' + esc(t('archiveOverviewEmpty')) + '</div>';
        foot.textContent = '';
        clearAllBtn.style.display = 'none';
        return;
      }
      clearAllBtn.style.display = '';
      const dir = _ovDesc ? 1 : -1;
      rows.sort((a, b) => {
        if (_ovSort === 'name') return dir * a.name.localeCompare(b.name, lang);
        if (_ovSort === 'count') return dir * (b.count - a.count);
        if (_ovSort === 'newest') return dir * (b.newest - a.newest);
        return dir * (b.bytes - a.bytes);
      });
      const mark = (key) => _ovSort === key ? '<span class="sort-mark">' + (_ovDesc ? '▼' : '▲') + '</span>' : '';
      const head = '<tr>'
        + '<th data-sort="name">' + esc(t('archiveColContact')) + mark('name') + '</th>'
        + '<th data-sort="count" style="text-align:right">' + esc(t('archiveColCount')) + mark('count') + '</th>'
        + '<th data-sort="bytes" style="text-align:right">' + esc(t('archiveColSize')) + mark('bytes') + '</th>'
        + '<th data-sort="newest">' + esc(t('archiveColPeriod')) + mark('newest') + '</th>'
        + '<th style="text-align:right;cursor:default">' + esc(t('archiveColActions')) + '</th>'
        + '</tr>';
      const trs = rows.map(c => {
        const sub = [];
        const number = c.chatId.split('@')[0];
        if (number && c.name !== number) sub.push('+' + esc(number));
        if (c.expired) sub.push(esc(tf('archiveRowExpired', c.expired)));
        if (c.missing) sub.push('<span class="archive-ov-warn">' + esc(tf('archiveRowMissing', c.missing)) + '</span>');
        const period = c.oldest
          ? esc(fmtDate(c.oldest)) + (c.newest && fmtDate(c.newest) !== fmtDate(c.oldest) ? ' – ' + esc(fmtDate(c.newest)) : '')
          : '';
        const size = c.bytes ? fmtBytes(c.bytes) : esc(t('archiveOvNoFiles'));
        return '<tr data-chat="' + esc(c.chatId) + '">'
          + '<td><div class="archive-ov-name">' + esc(c.name) + '</div>'
            + (sub.length ? '<div class="archive-ov-sub">' + sub.join(' · ') + '</div>' : '') + '</td>'
          + '<td class="num">' + c.count + '</td>'
          + '<td class="num">' + size + '</td>'
          + '<td class="archive-ov-sub">' + period + '</td>'
          + '<td><div class="archive-ov-acts">'
            + '<button data-act="open" title="' + esc(c.expired ? t('archiveOpenTitle') : t('archiveOpenNone')) + '"' + (c.expired ? '' : ' disabled') + '>${_SVG.archive}</button>'
            + '<button data-act="export" title="' + esc(t('archiveExportTitle')) + '">${_SVG.download}</button>'
            + '<button data-act="clear" title="' + esc(t('archiveDeleteTitle')) + '">${_SVG.trash}</button>'
          + '</div></td>'
          + '</tr>';
      }).join('');
      body.innerHTML = '<table class="archive-ov-table"><thead>' + head + '</thead><tbody>' + trs + '</tbody></table>';
      body.querySelectorAll('th[data-sort]').forEach(th => {
        th.addEventListener('click', () => sortArchiveOverview(th.dataset.sort));
      });
      foot.textContent = tf('archiveOvTotal', _ovData.totalContacts, _ovData.totalEntries, fmtBytes(_ovData.totalBytes));
    }
    document.getElementById('archive-ov-body').addEventListener('click', async (ev) => {
      const btn = ev.target.closest('button[data-act]');
      if (!btn || btn.disabled) return;
      const tr = btn.closest('tr[data-chat]');
      if (!tr) return;
      const chatId = tr.dataset.chat;
      const row = (_ovData.contacts || []).find(c => c.chatId === chatId);
      const name = row ? row.name : chatId;
      if (btn.dataset.act === 'open') {
        closeArchiveOverview();
        openArchiveModal(chatId, name);
      } else if (btn.dataset.act === 'export') {
        window.location.href = 'api/status-archive/' + encodeURIComponent(chatId) + '/export?lang=' + lang;
      } else if (btn.dataset.act === 'clear') {
        if (!confirm(tf('archiveRowClearConfirm', name, fmtBytes(row ? row.bytes : 0)))) return;
        try { await fetch('api/status-archive/' + encodeURIComponent(chatId) + '/clear', { method: 'POST' }); } catch(e) {}
        await refreshArchiveOverview();
      }
    });
    document.getElementById('archive-ov-clear-all').addEventListener('click', async () => {
      if (!_ovData || !_ovData.totalContacts) return;
      if (!confirm(tf('archiveClearAllConfirm', _ovData.totalContacts, fmtBytes(_ovData.totalBytes)))) return;
      try { await fetch('api/status-archive-clear-bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch(e) {}
      await refreshArchiveOverview();
    });
    // Nach dem Loeschen: Uebersicht, Speicheranzeige und ggf. das offene
    // Kontakt-Badge auf den neuen Stand bringen
    async function refreshArchiveOverview() {
      try { _ovData = await fetch('api/status-archive-overview').then(r => r.json()); } catch(e) { _ovData = null; }
      renderArchiveOverview();
      loadStorage();
      const archiveEl = document.getElementById('contact-modal-archive');
      if (archiveEl) archiveEl.innerHTML = '';
    }

    function closeContactModal() {
      document.getElementById('contact-modal').classList.remove('open');
    }

    function openFwdModal(msgId) {
      _fwdMsgId = msgId;
      document.getElementById('fwd-search').value = '';
      renderFwdChatList(allChats);
      document.getElementById('fwd-modal').classList.add('open');
      setTimeout(() => document.getElementById('fwd-search').focus(), 50);
    }

    function closeFwdModal() {
      document.getElementById('fwd-modal').classList.remove('open');
      _fwdMsgId = null;
    }

    async function forwardTo(chatId) {
      const msgId = _fwdMsgId;
      closeFwdModal();
      if (!msgId) return;
      try {
        const r = await fetch('api/forward', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ msgId, to: chatId }),
        }).then(r => r.json());
        if (!r.success) console.error('Forward failed:', r.error);
      } catch(e) {
        console.error('Forward error:', e.message);
      }
    }

    async function pollMessages() {
      if (document.hidden || currentStatus !== 'connected' || !selectedChatId) return;
      await loadMessages(selectedChatId);
    }

    function markSeen(id) { fetch('api/seen/' + encodeURIComponent(id), { method: 'POST' }).catch(() => {}); }

    async function pollChats() {
      if (document.hidden || currentStatus !== 'connected') return;
      try {
        const chats = await fetch('api/chats').then(r => r.json());
        chats.forEach(c => {
          if (!(c.id in lastSeenTime)) lastSeenTime[c.id] = c.lastTime || 0;
          else if (c.id === selectedChatId) lastSeenTime[c.id] = c.lastTime || lastSeenTime[c.id];
          if (c.id === selectedChatId && c.unread) { markSeen(c.id); c.unread = 0; }
        });
        allChats = chats;
        applyChatMuteState();
        renderChatList(chats);           // 1. Kontakte sofort anzeigen (Initialen)
        setTimeout(() => queueAvatars(chats), 200); // 2. Avatare nachgelagert laden
      } catch(e) {}
    }

    let _attachFile = null;

    function formatFileSize(bytes) {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / 1048576).toFixed(1) + ' MB';
    }

    // Laufende Verkleinerung eines Anhangs — sendFile() wartet darauf, damit ein
    // schneller Klick auf Senden nicht das unverkleinerte Original hochlaedt
    let _attachShrinking = null;

    function attachFile(file) {
      if (!file) return;
      _attachFile = file;
      _attachShrinking = null;
      const isImg = file.type.startsWith('image/');
      const icon = document.getElementById('attach-icon');
      const thumb = document.getElementById('attach-thumb');
      icon.style.display = isImg ? 'none' : 'block';
      if (isImg) {
        const reader = new FileReader();
        reader.onload = e => { thumb.src = e.target.result; thumb.style.display = 'block'; };
        reader.readAsDataURL(file);
      } else {
        thumb.style.display = 'none';
      }
      document.getElementById('attach-name').textContent = file.name;
      document.getElementById('attach-size').textContent = formatFileSize(file.size);
      document.getElementById('attach-bar').classList.add('active');
      // Fotos vor dem Hochladen verkleinern — dieselbe Grenze wie beim Status
      // trifft jeden Upload, und WhatsApp skaliert Fotos ohnehin herunter
      if (isImg) {
        _attachShrinking = (async () => {
          let small = null;
          try { small = await msShrinkImage(file); } catch (e) { small = null; }
          if (small && _attachFile === file) {
            _attachFile = small.file;
            const sz = document.getElementById('attach-size');
            if (sz) sz.textContent = formatFileSize(small.toBytes) + ' · ' + tf('attachShrunk', formatFileSize(small.fromBytes));
          }
        })();
      }
      document.getElementById('msg-input').placeholder = t('attachCaption');
      document.getElementById('msg-input').focus();
    }

    function onFileSelected(evt) {
      attachFile(evt.target.files[0]);
      evt.target.value = '';
    }

    function clearAttach() {
      _attachFile = null;
      document.getElementById('attach-bar').classList.remove('active');
      document.getElementById('attach-thumb').style.display = 'none';
      document.getElementById('attach-name').textContent = '';
      document.getElementById('attach-size').textContent = '';
      document.getElementById('msg-input').placeholder = t('msgInput');
    }

    async function sendFile() {
      if (!_attachFile || !selectedChatId) return;
      if (_attachShrinking) { try { await _attachShrinking; } catch (e) {} }
      if (!_attachFile) return;
      const caption = document.getElementById('msg-input').value.trim();
      const formData = new FormData();
      formData.append('to', selectedChatId);
      if (caption) formData.append('caption', caption);
      formData.append('file', _attachFile);
      clearAttach();
      document.getElementById('msg-input').value = '';
      document.getElementById('msg-input').style.height = 'auto';
      atBottom = true;
      try {
        const r = await fetch('api/send-media', { method: 'POST', body: formData }).then(apiJson);
        if (r.success) {
          await pollMessages();
        } else {
          alert(tf('errSend', r.error));
        }
      } catch(e) { alert(tf('errSend', e.message || String(e))); }
    }

    // ── @-Erwähnungen in Gruppen ───────────────────────────────────────────────
    let _mentionParticipants = {}; // chatId -> [{jid, number, name}]
    let _pendingMentions = [];     // bereits gewählte Erwähnungen [{name, number, jid}]
    let _mentionFiltered = [], _mentionSelIdx = 0, _mentionStart = -1, _mentionActive = false;

    function isGroupChat(chatId) {
      const c = allChats.find(x => x.id === chatId);
      return c ? !!c.isGroup : (chatId || '').endsWith('@g.us');
    }
    async function ensureParticipants(chatId) {
      if (_mentionParticipants[chatId]) return _mentionParticipants[chatId];
      try {
        const list = await fetch('api/participants/' + encodeURIComponent(chatId)).then(r => r.json());
        _mentionParticipants[chatId] = Array.isArray(list) ? list : [];
      } catch(e) { _mentionParticipants[chatId] = []; }
      return _mentionParticipants[chatId];
    }
    function getMentionDropdown() {
      let d = document.getElementById('mention-dropdown');
      if (!d) { d = document.createElement('div'); d.id = 'mention-dropdown'; d.style.display = 'none'; document.body.appendChild(d); }
      return d;
    }
    function hideMentionDropdown() {
      const d = document.getElementById('mention-dropdown');
      if (d) d.style.display = 'none';
      _mentionActive = false; _mentionStart = -1; _mentionFiltered = [];
    }
    async function onMentionInput(ta) {
      if (!selectedChatId || !isGroupChat(selectedChatId)) { hideMentionDropdown(); return; }
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos);
      const m = before.match(/(?:^|\\s)@([^\\s@]*)$/);
      if (!m) { hideMentionDropdown(); return; }
      _mentionStart = pos - m[1].length - 1;
      const query = m[1].toLowerCase();
      const parts = await ensureParticipants(selectedChatId);
      if (selectedChatId && ta.selectionStart !== pos) return; // Cursor hat sich verschoben
      _mentionFiltered = parts.filter(p => (p.name||'').toLowerCase().includes(query) || (p.number||'').includes(query)).slice(0, 8);
      if (!_mentionFiltered.length) { hideMentionDropdown(); return; }
      _mentionSelIdx = 0;
      renderMentionDropdown();
    }
    function renderMentionDropdown() {
      const d = getMentionDropdown();
      d.innerHTML = _mentionFiltered.map((p, i) =>
        '<div class="mention-item' + (i === _mentionSelIdx ? ' active' : '') + '" data-i="' + i + '">' +
        '<span class="mention-av">' + esc((p.name || p.number || '?').charAt(0).toUpperCase()) + '</span>' +
        '<span class="mention-name">' + esc(p.name || p.number) + '</span></div>').join('');
      d.querySelectorAll('.mention-item').forEach(el => {
        el.addEventListener('mousedown', ev => { ev.preventDefault(); pickMention(parseInt(el.dataset.i, 10)); });
      });
      const bar = document.getElementById('send-bar').getBoundingClientRect();
      d.style.display = 'block';
      d.style.left = bar.left + 'px';
      d.style.width = bar.width + 'px';
      d.style.bottom = (window.innerHeight - bar.top + 4) + 'px';
      _mentionActive = true;
    }
    function pickMention(i) {
      const ta = document.getElementById('msg-input');
      const p = _mentionFiltered[i];
      if (!p || _mentionStart < 0) return;
      const pos = ta.selectionStart;
      const beforeTxt = ta.value.slice(0, _mentionStart);
      const afterTxt = ta.value.slice(pos);
      const token = '@' + (p.name || p.number);
      ta.value = beforeTxt + token + ' ' + afterTxt;
      const newPos = (beforeTxt + token + ' ').length;
      ta.setSelectionRange(newPos, newPos);
      if (!_pendingMentions.some(x => x.jid === p.jid)) _pendingMentions.push({ name: p.name || p.number, number: p.number, jid: p.jid });
      hideMentionDropdown();
      autoResize(ta);
      ta.focus();
    }
    function onMsgInputKeydown(event) {
      if (_mentionActive && _mentionFiltered.length) {
        if (event.key === 'ArrowDown') { event.preventDefault(); _mentionSelIdx = (_mentionSelIdx + 1) % _mentionFiltered.length; renderMentionDropdown(); return; }
        if (event.key === 'ArrowUp')   { event.preventDefault(); _mentionSelIdx = (_mentionSelIdx - 1 + _mentionFiltered.length) % _mentionFiltered.length; renderMentionDropdown(); return; }
        if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); pickMention(_mentionSelIdx); return; }
        if (event.key === 'Escape') { event.preventDefault(); hideMentionDropdown(); return; }
      }
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMsg(); }
    }
    // Ersetzt sichtbare @Name-Tokens durch @<nummer> und sammelt die JIDs
    function buildMentions(text) {
      const out = { text, mentions: [] };
      const sorted = [..._pendingMentions].sort((a, b) => (b.name||'').length - (a.name||'').length);
      for (const mn of sorted) {
        const token = '@' + mn.name;
        if (out.text.includes(token)) {
          out.text = out.text.split(token).join('@' + mn.number);
          if (!out.mentions.includes(mn.jid)) out.mentions.push(mn.jid);
        }
      }
      return out;
    }

    let _sending = false; // verhindert Doppelversand bei schnellem Doppel-Tap/Doppel-Enter
    async function sendMsg() {
      if (_sending) return;
      if (!selectedChatId) return;
      _sending = true;
      try {
        if (_attachFile) { await sendFile(); return; }
        const txt = document.getElementById('msg-input').value.trim();
        if (!txt) return;
        hideMentionDropdown();
        const quotedMsgId = _replyMsgId;
        const quotedPreview = quotedMsgId
          ? { contact: document.getElementById('reply-bar-sender').textContent,
              body: document.getElementById('reply-bar-text').textContent }
          : null;
        clearReply();
        const built = buildMentions(txt);
        _pendingMentions = [];
        // Eingabefeld sofort leeren + ausgegraute Bubble zeigen; bei Fehler wird
        // beides zurückgerollt
        const input = document.getElementById('msg-input');
        input.value = '';
        input.style.height = 'auto';
        const pendingWrap = addPendingBubble(built.text, quotedPreview);
        const endpoint = quotedMsgId ? 'api/reply' : 'api/send';
        const payload = quotedMsgId
          ? { quotedMsgId, chatId: selectedChatId, message: built.text, mentions: built.mentions, displayBody: txt }
          : { to: selectedChatId, message: built.text, mentions: built.mentions, displayBody: txt };
        try {
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }).then(r => r.json());
          if (r.success) {
            confirmPendingBubble(pendingWrap, r.id);
            atBottom = true;
            await pollMessages();
          } else {
            dropPendingBubble(pendingWrap);
            input.value = txt;
            alert(tf('errSend', r.error));
          }
        } catch(e) {
          dropPendingBubble(pendingWrap);
          input.value = txt;
          throw e;
        }
      } catch(e) { alert(t('errNetwork')); }
      finally { _sending = false; }
    }

    async function deleteMsg(chatId, msgId) {
      try {
        const r = await fetch('api/messages/' + encodeURIComponent(chatId) + '/' + encodeURIComponent(msgId), {method:'DELETE'});
        if (!r.ok) return;
        for (const bri of msgList.querySelectorAll('.bubble-row-inner')) {
          const btn = bri.querySelector('.del-btn');
          if (btn?.dataset?.msgid === msgId) {
            const bub = bri.querySelector('.bubble');
            if (bub) {
              bub.innerHTML = '<span class="bubble-deleted"><span class="del-icon ico">${_SVG.ban}</span>' + t('msgDeleted') + '</span><span class="time">' + bub.querySelector('.time')?.textContent + '</span>';
            }
            btn.style.display = 'none';
            break;
          }
        }
      } catch(e) {}
    }
    msgList.addEventListener('click', e => {
      if (isDeleteMode) {
        var wrap = e.target.closest('.bubble-wrap');
        if (wrap && wrap.dataset.msgid) {
          var id = wrap.dataset.msgid;
          if (selectedMsgs.has(id)) { selectedMsgs.delete(id); wrap.classList.remove('selected'); }
          else { selectedMsgs.add(id); wrap.classList.add('selected'); }
          updateDeleteBtn();
        }
        return;
      }
      const react = e.target.closest('.react-btn');
      if (react) { openReactionPicker(react, react.dataset.msgid); return; }
      const fwd = e.target.closest('.fwd-btn');
      if (fwd) { openFwdModal(fwd.dataset.msgid); return; }
      const reply = e.target.closest('.reply-btn');
      if (reply) { setReply(reply.dataset.msgid, reply.dataset.contact, reply.dataset.preview); return; }
    });

    function showSpinner(msg) {
      document.getElementById('spinner-overlay').style.display = 'flex';
      document.getElementById('spinner-text').textContent = msg || t('spinnerRestart');
      document.getElementById('topbar').style.display = 'none';
      document.getElementById('main').style.display = 'none';
      document.getElementById('qr-overlay').style.display = 'none';
      currentStatus = ''; // force refresh() to pick up new status
    }

    function confirmLogout() {
      document.getElementById('logout-modal').classList.add('open');
      applyI18n();
    }
    function closeLogoutModal() {
      document.getElementById('logout-modal').classList.remove('open');
    }
    async function logout() {
      closeLogoutModal();
      showSpinner(t('spinnerLogout'));
      await fetch('api/logout', { method: 'POST' }).catch(() => {});
    }

    async function resetSession() {
      showSpinner(t('spinnerReset'));
      await fetch('api/reset', { method: 'POST' }).catch(() => {});
    }

    let _offlineFails = 0;
    function showOfflineBanner() { document.getElementById('offline-banner').style.display = 'flex'; }
    function hideOfflineBanner() { document.getElementById('offline-banner').style.display = 'none'; }

    async function refresh() {
      try {
        const s = await fetch('api/status').then(r => r.json());
        _offlineFails = 0;
        if (navigator.onLine !== false) hideOfflineBanner();
        const dotLabel = ({
          connected: t('statusConnected'), waiting_for_scan: t('statusQR'),
          authenticated: t('statusAuth'), initializing: t('statusInit'),
          disconnected: t('statusDisc'), auth_failed: t('statusAuthFail'), error: t('statusError'),
        })[s.status] || s.status;
        const dot = document.getElementById('status-dot');
        dot.className = 'status-dot ' + (
          s.status === 'connected' ? 'connected' :
          s.status === 'waiting_for_scan' || s.status === 'authenticated' ? 'waiting' :
          s.status === 'initializing' ? 'initializing' : 'error'
        );
        dot.title = dotLabel;

        if (s.phone && !myPhone) myPhone = s.phone;
        // Fassungen in der Kopfzeile der Konsole — dort sucht man Diagnosen
        if (s.waWeb || s.lib) {
          const el = document.getElementById('wa-console-title');
          if (el) el.textContent = '⬛ CONSOLE — WhatsApp'
            + (s.waWeb ? ' · WA Web ' + s.waWeb : '')
            + (s.lib ? ' · lib ' + s.lib : '');
        }
        if (s.myJid && !myJid) myJid = s.myJid;
        if (s.status !== currentStatus) {
          currentStatus = s.status;
          const connecting = s.status === 'initializing' || s.status === 'authenticated' || s.status === 'disconnected';
          document.getElementById('spinner-text').textContent =
            s.status === 'disconnected' ? t('spinnerDisconnect') : t('spinnerConnecting');
          const qr = s.status === 'waiting_for_scan';
          const connected = s.status === 'connected';
          document.getElementById('spinner-overlay').style.display = connecting ? 'flex' : 'none';
          document.getElementById('qr-overlay').style.display = qr ? 'flex' : 'none';
          document.getElementById('topbar').style.display = connected ? 'flex' : 'none';
          document.getElementById('main').style.display = connected ? 'flex' : 'none';
          if (connected) updateTopbarFade(); // vorher war die Leiste display:none, also 0 breit
          if (qr) {
            const d = await fetch('api/qr').then(r => r.json()).catch(() => null);
            if (d?.qr) document.getElementById('qr-img').innerHTML = '<img src="' + d.qr + '">';
          }
          if (connected) { await pollChats(); pollStatuses(); pollBlocked(); }
        }
      } catch(e) {
        _offlineFails++;
        if (_offlineFails >= 3) showOfflineBanner();
      }
    }

    applyLang();
    if (!navigator.onLine) showOfflineBanner();
    refresh();
    // Intervalle pausieren, wenn der Tab im Hintergrund ist (spart Last/Requests);
    // visibilitychange unten aktualisiert sofort beim Zurückkehren
    // Meldet sich nur, wenn etwas fehlt: WhatsApp Web baut regelmaessig um, und
    // dann faellt ein einzelner Teil aus, waehrend der Rest weiterlaeuft
    async function checkWaHealth() {
      const bar = document.getElementById('wa-health');
      if (!bar) return;
      let d = null;
      try { d = await fetch('api/selfcheck').then(r => r.json()); } catch (e) { return; }
      if (!d || d.error || d.ok) { bar.style.display = 'none'; return; }
      const parts = [...new Set([...(d.broken || []), ...(d.changed || [])].map(b => b.feature))];
      const nurForm = !(d.broken || []).length;
      bar.innerHTML = '<b>' + esc(t(nurForm ? 'healthTitleShape' : 'healthTitle')) + '</b> '
        + esc(tf(nurForm ? 'healthBodyShape' : 'healthBody', parts.join(', ')))
        + (d.waWeb ? ' <span style="opacity:0.75">(WA Web ' + esc(d.waWeb) + ')</span>' : '');
      bar.style.display = 'block';
    }
    setTimeout(checkWaHealth, 4000);
    setInterval(checkWaHealth, 30 * 60 * 1000);

    // Eigenes Profil vorab holen, damit der Kontakte-Reiter es beim ersten
    // Klick fertig anzeigt statt erst nach dem Adressbuch
    loadMyProfile().then(() => { if (currentFilter === 'contacts') renderContactList(); });
    setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    setInterval(pollMessages, 2000);
    setInterval(pollChats, 10000);
    setInterval(pollStatuses, 30000);
    setInterval(pollReactions, 5000);

    // Mentions-Dropdown schließen, wenn außerhalb geklickt wird
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#mention-dropdown') && e.target.id !== 'msg-input') hideMentionDropdown();
    });

    // Tab wird wieder sichtbar (Laptop aufgeklappt, Tab-Wechsel) → sofort aktualisieren
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      refresh();
      pollChats();
      if (selectedChatId) loadMessages(selectedChatId);
    });
    // Netzwerk wieder da
    window.addEventListener('online', () => { _offlineFails = 0; refresh(); pollChats(); });
    // Netzwerk weg → Banner sofort zeigen
    window.addEventListener('offline', () => showOfflineBanner());

    // ── Reactions ──────────────────────────────────────────────────────────────
    const REACTION_EMOJIS = ['👍','❤️','😂','😮','😢','🙏'];
    let pickerTargetMsgId = null;
    let myPhone = null;
    let myJid = null;

    const reactionPicker = document.createElement('div');
    reactionPicker.id = 'reaction-picker';
    reactionPicker.style.display = 'none';
    REACTION_EMOJIS.forEach(e => {
      const btn = document.createElement('button');
      btn.textContent = e;
      btn.title = e;
      btn.onclick = () => reactTo(e);
      reactionPicker.appendChild(btn);
    });
    document.body.appendChild(reactionPicker);

    // Lightbox
    const lightbox = document.createElement('div');
    lightbox.id = 'lightbox';
    const lbImg = document.createElement('img');
    lightbox.appendChild(lbImg);
    document.body.appendChild(lightbox);
    function openLightbox(src) { lbImg.src = src; lightbox.classList.add('open'); }
    lightbox.addEventListener('click', () => lightbox.classList.remove('open'));
    lbImg.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (isDeleteMode) { exitDeleteMode(); return; }
        lightbox.classList.remove('open');
        document.getElementById('contact-modal')?.classList.remove('open');
        document.getElementById('archive-overview-modal')?.classList.remove('open');
        document.getElementById('presence-modal')?.classList.remove('open');
        document.getElementById('gsearch-modal')?.classList.remove('open');
        document.getElementById('numcheck-modal')?.classList.remove('open');
      }
    });

    document.getElementById('msg-input').addEventListener('paste', e => {
      const items = e.clipboardData?.items ?? [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const ext = item.type.split('/')[1].replace('jpeg', 'jpg');
          attachFile(new File([item.getAsFile()], 'bild.' + ext, { type: item.type }));
          return;
        }
      }
    });

    document.addEventListener('click', ev => {
      if (!ev.target.closest('#reaction-picker') && !ev.target.closest('.react-btn')) {
        reactionPicker.style.display = 'none';
        pickerTargetMsgId = null;
      }
    });

    function openReactionPicker(btn, msgId) {
      pickerTargetMsgId = msgId;
      reactionPicker.style.display = 'flex';
      // Position above the trigger button
      const r = btn.getBoundingClientRect();
      reactionPicker.style.top = '-9999px';
      reactionPicker.style.left = '-9999px';
      requestAnimationFrame(() => {
        const pw = reactionPicker.offsetWidth || 220;
        const ph = reactionPicker.offsetHeight || 52;
        let top = r.top - ph - 8;
        if (top < 4) top = r.bottom + 8;
        let left = r.left + r.width / 2 - pw / 2;
        if (left < 4) left = 4;
        if (left + pw > window.innerWidth - 4) left = window.innerWidth - pw - 4;
        reactionPicker.style.top = top + 'px';
        reactionPicker.style.left = left + 'px';
      });
    }

    async function reactTo(emoji) {
      if (!pickerTargetMsgId) return;
      const msgId = pickerTargetMsgId;
      reactionPicker.style.display = 'none';
      pickerTargetMsgId = null;
      await fetch('api/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgId, reaction: emoji }),
      }).catch(() => {});
      setTimeout(pollReactions, 1500);
    }

    async function toggleReaction(msgId, emoji, isOwn) {
      await fetch('api/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgId, reaction: isOwn ? '' : emoji }),
      }).catch(() => {});
      setTimeout(pollReactions, 1500);
    }

    async function pollReactions() {
      if (document.hidden || !selectedChatId) return;
      try {
        const data = await fetch('api/reactions/' + encodeURIComponent(selectedChatId)).then(r => r.json());
        updateReactionsInDOM(data);
      } catch(e) {}
    }

    function updateReactionsInDOM(reactionsMap) {
      for (const wrap of msgList.querySelectorAll('.bubble-wrap[data-msgid]')) {
        const msgId = wrap.dataset.msgid;
        const reactions = reactionsMap[msgId];
        let bar = wrap.querySelector('.reactions-bar');
        if (!reactions || !Object.keys(reactions).length) {
          if (bar) bar.remove();
          continue;
        }
        if (!bar) { bar = document.createElement('div'); bar.className = 'reactions-bar'; wrap.appendChild(bar); }
        bar.innerHTML = '';
        for (const [emoji, { count, own }] of Object.entries(reactions)) {
          const badge = document.createElement('span');
          badge.className = 'reaction-badge' + (own ? ' own' : '');
          badge.title = own ? t('ttRemoveReaction') : t('ttAddReaction');
          badge.textContent = emoji + (count > 1 ? ' ' + count : '');
          badge.onclick = () => toggleReaction(msgId, emoji, own);
          bar.appendChild(badge);
        }
      }
    }
  </script>
  <style>
    #wa-console{display:none;position:fixed;bottom:80px;right:20px;width:560px;height:340px;background:#0d1117;border:1px solid #30363d;border-radius:8px;z-index:9999;flex-direction:column;font-family:monospace;font-size:12px;box-shadow: 0 8px 24px rgba(0,0,0,0.3);resize:both;overflow:hidden;min-width:320px;min-height:180px;}
    #wa-console.open{display:flex;}
    #wa-console-header{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;background:#161b22;border-bottom:1px solid #30363d;flex-shrink:0;cursor:move;user-select:none;border-radius: 8px 7px 0 0;}
    #wa-console-title{color:#8b949e;font-size:11px;font-weight:600;letter-spacing:.05em;}
    #wa-console-close{background:none;border:none;color:#8b949e;cursor:pointer;font-size:14px;padding:2px 6px;line-height:1;}
    #wa-console-close:hover{color:#f85149;}
    #wa-console-filter{display:flex;align-items:center;gap:4px;padding:4px 8px;background:#0f1319;border-bottom:1px solid #30363d;flex-shrink:0;flex-wrap:wrap;}
    #wa-console-filter button{background:none;border:1px solid #30363d;color:#6e7681;font:inherit;font-size:10px;padding:1px 6px;border-radius:4px;cursor:pointer;letter-spacing:.04em;}
    #wa-console-filter button:hover{border-color:#6e7681;}
    #wa-console-filter button.on[data-lvl=ERROR]{color:#f85149;border-color:#f85149;}
    #wa-console-filter button.on[data-lvl=WARN]{color:#d29922;border-color:#d29922;}
    #wa-console-filter button.on[data-lvl=INFO]{color:#3fb950;border-color:#3fb950;}
    #wa-console-filter button.on[data-lvl=DEBUG]{color:#8b949e;border-color:#8b949e;}
    #wa-console-search{flex:1;min-width:70px;background:#161b22;border:1px solid #30363d;color:#c9d1d9;font:inherit;font-size:10px;padding:2px 6px;border-radius:4px;}
    #wa-console-search:focus{outline:none;border-color:#6e7681;}
    #wa-console-count{color:#6e7681;font-size:10px;white-space:nowrap;}
    #wa-console-body{flex:1;overflow-y:auto;padding:6px 10px;line-height:1.6;}
    #wa-console-body::-webkit-scrollbar{width:5px;}#wa-console-body::-webkit-scrollbar-thumb{background:#30363d;border-radius: 4px;}
    .wc-info{color:#3fb950;}.wc-warn{color:#d29922;}.wc-error{color:#f85149;}.wc-debug{color:#6e7681;}
    @media(max-width:767px){#wa-console{display:none!important;}}
  </style>
  <div id="wa-console">
    <div id="wa-console-header">
      <span id="wa-console-title">⬛ CONSOLE — WhatsApp</span>
      <button id="wa-console-close" onclick="waConsoleToggle()">✕</button>
    </div>
    <div id="wa-console-filter">
      <button data-lvl="ERROR" class="on">ERROR</button>
      <button data-lvl="WARN" class="on">WARN</button>
      <button data-lvl="INFO" class="on">INFO</button>
      <button data-lvl="DEBUG" class="on">DEBUG</button>
      <input id="wa-console-search" type="text" placeholder="Text filtern…" data-i18n-pl="consoleFilter">
      <span id="wa-console-count"></span>
    </div>
    <div id="wa-console-body"></div>
  </div>
  <script>
    (function(){
      var _open=false,_lastTs=0,_timer=null;
      var panel=document.getElementById('wa-console');
      var header=document.getElementById('wa-console-header');
      var body=document.getElementById('wa-console-body');
      // Drag
      var _dx=0,_dy=0,_dragging=false;
      header.addEventListener('mousedown',function(e){
        if(e.target===document.getElementById('wa-console-close'))return;
        _dragging=true;
        _dx=e.clientX-panel.offsetLeft;
        _dy=e.clientY-panel.offsetTop;
        e.preventDefault();
      });
      document.addEventListener('mousemove',function(e){
        if(!_dragging)return;
        var x=Math.max(0,Math.min(e.clientX-_dx,window.innerWidth-panel.offsetWidth));
        var y=Math.max(0,Math.min(e.clientY-_dy,window.innerHeight-panel.offsetHeight));
        panel.style.left=x+'px'; panel.style.top=y+'px';
        panel.style.right='auto'; panel.style.bottom='auto';
      });
      document.addEventListener('mouseup',function(){_dragging=false;});
      function waConsoleToggle(){
        if(window.innerWidth<768)return;
        _open=!_open;
        panel.classList.toggle('open',_open);
        if(_open){_poll();_timer=setInterval(_poll,2000);}
        else{clearInterval(_timer);_timer=null;}
      }
      window.waConsoleToggle=waConsoleToggle;
      function _cls(l){return l==='WARN'?'wc-warn':l==='ERROR'?'wc-error':l==='DEBUG'?'wc-debug':'wc-info';}

      // Alle Zeilen aufheben, damit ein Filterwechsel auch auf bereits
      // eingetroffene Meldungen wirkt und nicht erst auf die naechsten
      var _all=[],_MAXKEEP=1500;
      var _levels={ERROR:true,WARN:true,INFO:true,DEBUG:true};
      try{
        var saved=JSON.parse(localStorage.getItem('wa_console_levels')||'null');
        if(saved)['ERROR','WARN','INFO','DEBUG'].forEach(function(l){if(l in saved)_levels[l]=!!saved[l];});
      }catch(e){}
      var _search='';
      var searchEl=document.getElementById('wa-console-search');
      var countEl=document.getElementById('wa-console-count');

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
      Array.prototype.forEach.call(document.querySelectorAll('#wa-console-filter button'),function(btn){
        var lvl=btn.dataset.lvl;
        btn.classList.toggle('on',!!_levels[lvl]);
        btn.addEventListener('click',function(){
          _levels[lvl]=!_levels[lvl];
          btn.classList.toggle('on',_levels[lvl]);
          try{localStorage.setItem('wa_console_levels',JSON.stringify(_levels));}catch(e){}
          _render();
        });
      });
      searchEl.addEventListener('input',function(){_search=searchEl.value.trim().toLowerCase();_render();});

      async function _poll(){
        try{
          var entries=await fetch('api/logs?since='+_lastTs).then(function(r){return r.json();});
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
</body>
</html>`);
});

// Fehler aus Middleware — etwa Multer bei einem zu grossen Upload — landeten
// bisher in Express' HTML-Fehlerseite. Im Frontend kam davon nur
// "Unexpected token '<', "<!DOCTYPE "... is not valid JSON" an, ohne jeden
// Hinweis auf die Ursache. API-Pfade antworten jetzt immer mit JSON.
app.use((err, req, res, next) => {
  const msg = String((err && err.message) || err);
  console.error(`[ERROR] ${req.method} ${req.path}: ${msg}${err && err.code ? ' (' + err.code + ')' : ''}`);
  if (res.headersSent) return next(err);
  const code = (err && (err.status || err.statusCode))
    || (err && err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (req.path.startsWith('/api/')) {
    return res.status(code).json({ error: msg, code: (err && err.code) || null });
  }
  return next(err);
});

// ── Start ─────────────────────────────────────────────────────────────────────

fs.mkdirSync(MEDIA_DIR, { recursive: true });

const PORT = parseInt(process.env.PORT || '17776', 10);
app.listen(PORT, () => console.log(`[INFO] Web UI running on port ${PORT}`));

// ── REST-API auf eigenem Port ────────────────────────────────────────────────
// Der UI-Port bedient Oberflaeche und API gemeinsam und kennt keine
// Authentifizierung — die Weboberflaeche ruft ihre eigenen /api/-Routen ja aus
// dem Browser auf. Sein Schutz ist deshalb, dass er nicht im LAN
// veroeffentlicht wird: Zugriff ueber HA-Ingress oder das MessengerPortal.
//
// Wer die REST-API von aussen braucht, bekommt sie hier — und nur hier:
// ausschliesslich /api/*, ausschliesslich mit Token. Die Oberflaeche gibt es
// ueber diesen Port auch mit gueltigem Token nicht, sonst waere er wieder ein
// zweiter, gleichwertiger Weg auf alles.
const API_PORT    = parseInt(process.env.API_PORT || '17786', 10);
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
