// Offline support. The version number lives in js/version.js.
importScripts('js/version.js');
const VERSION = 'clubs-' + self.APP_VERSION;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/inter.woff2', 'js/version.js', 'js/update.js', 'js/app.js', 'js/db.js', 'js/drag.js', 'js/history.js', 'js/logic.js', 'js/run.js', 'js/audio.js', 'js/start.js', 'js/settings.js', 'js/sync.js', 'js/ui.js', 'icons/icon-192.png', 'icons/icon-512.png'];

// 'reload' skips the browser's own cache, so a new version never stores old files.
const fill = async () => {
  const cache = await caches.open(VERSION);
  const missing = [];
  for (const f of FILES) if (!await cache.match(f)) missing.push(new Request(f, { cache: 'reload' }));
  if (missing.length) await cache.addAll(missing);
};

// A new version waits here until the app asks for it, so it never swaps files mid-workout.
self.addEventListener('install', e => e.waitUntil(fill()));
// The sandbag app shares this web address, so only remove this app's old caches.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('clubs-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// The sandbag app's updates can clear these files. The page asks for a refill each time it opens.
self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  if (e.data === 'fill') e.waitUntil(fill().catch(() => {}));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
