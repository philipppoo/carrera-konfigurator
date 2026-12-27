/* Offline-Betrieb: Alle Dateien liegen nach dem ersten Laden im Cache.
 * Mit Netz wird zuerst die aktuelle Fassung geholt, ohne Netz die gespeicherte. */
const CACHE = 'carrera-konfigurator-1';
const DATEIEN = ['./', 'index.html', 'css/stil.css', 'js/kern.js', 'js/suche.js', 'js/suche-start.js',
  'js/ansicht.js', 'js/speicher.js', 'js/app.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n.startsWith('carrera-konfigurator-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const gespeichert = () => cache.match(e.request, { ignoreSearch: true });
    const abbruch = new AbortController();
    const uhr = setTimeout(() => abbruch.abort(), 3000);   // schlechtes Netz nicht ewig abwarten
    try {
      const antwort = await fetch(e.request.url, { cache: 'no-cache', signal: abbruch.signal });
      if (antwort.ok) { await cache.put(e.request.url.split(/[?#]/)[0], antwort.clone()); return antwort; }
      return (await gespeichert()) || antwort;
    } catch (fehler) {
      return (await gespeichert()) || Response.error();
    } finally { clearTimeout(uhr); }
  })());
});
