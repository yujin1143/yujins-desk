/* ==========================================================================
   Mingming — Offline-First PWA Service Worker
   Caches the static app shell so you can use Mingming offline in class or
   during commute without data.
   ========================================================================== */

const CACHE_NAME = 'yujins-desk-v4.2.1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './styles/theme.css',
  './styles/app.css',
  './src/app.js',
  './src/core/store.js',
  './src/core/utils.js',
  './src/core/latex.js',
  './src/core/file-ai.js',
  './src/core/sound.js',
  './src/core/cat.js',
  './src/core/roaming-cat.js',
  './src/core/priority.js',
  './src/core/pupsis.js',
  './src/core/calendar.js',
  './src/core/stats.js',
  './src/core/sync.js',
  './src/modules/home.js',
  './src/modules/academics.js',
  './src/modules/notes.js',
  './src/modules/finance.js',
  './src/modules/fitness.js',
  './src/modules/health.js',
  './src/modules/ai.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Only cache same-origin app assets; never intercept Supabase / Gemini API calls
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
