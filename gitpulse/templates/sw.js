{% set BASE = base %}
const CACHE = 'gp-v2';
const BASE  = '{{ BASE }}';
const PRECACHE = [BASE + '/', BASE + '/login'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      // Hinter dem Ingress teilt sich GitPulse den Speicher mit Home Assistant: nur eigene Caches löschen
      Promise.all(keys.filter(k => k.startsWith('gp-') && k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (url.includes('/manifest.json') || url.includes('/sw.js')) {
    e.respondWith(fetch(e.request));
    return;
  }
  // Abfragen mit Parametern (Console alle 2 s) lägen sonst je als eigener Eintrag für immer
  // im Speicher, und der Ereignisstrom endet nie. Für den Offline-Start braucht es beides nicht.
  if (e.request.method !== 'GET' || url.includes('?') || url.endsWith('/events')) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
