// Passt whatsapp-web.js 1.34.8 an Puppeteer 26 an (per Override in package.json,
// wegen GHSA-jmr9-qjv8-65gv / GHSA-mrhx-c7xc-m3w5 in aelteren Versionen).
// Puppeteer 26 hat browser.isConnected() entfernt, es gibt nur noch die
// Eigenschaft browser.connected. Ohne Patch schliesst client.destroy() Chromium
// nie (isConnected?.() liefert undefined) und client.logout() wirft einen
// TypeError, bevor die Sitzung geloescht wird.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'node_modules', 'whatsapp-web.js', 'src', 'Client.js');
let src = fs.readFileSync(file, 'utf8');

const swaps = [
  ['browser?.isConnected?.()', 'browser?.connected'],
  ['this.pupBrowser.isConnected()', 'this.pupBrowser.connected'],
];
const call = /\.isConnected\??\.?\(/;
if (!call.test(src)) {
  console.log('[patch] wwebjs-browser-connected: bereits vorhanden');
  process.exit(0);
}
for (const [from, to] of swaps) {
  if (!src.includes(from)) {
    console.error(`[patch] wwebjs-browser-connected: Ankerstelle "${from}" nicht gefunden — whatsapp-web.js hat sich geaendert`);
    process.exit(1);
  }
  src = src.replace(from, to);
}
if (call.test(src)) {
  console.error('[patch] wwebjs-browser-connected: weiterer isConnected-Aufruf gefunden — Patch erweitern');
  process.exit(1);
}
fs.writeFileSync(file, src);
console.log('[patch] wwebjs-browser-connected: angewendet');
