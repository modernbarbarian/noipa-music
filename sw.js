/* Кэш оболочки приложения. Музыка хранится отдельно — в IndexedDB,
   поэтому service worker её не кэширует.
   После изменения файлов поднимите версию, иначе iPhone покажет старую. */
const CACHE = 'music-player-v59';

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './search-ranking.js',
  './worker-transport.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './plugins/video-to-mp3/plugin.css',
  './plugins/video-to-mp3/plugin.js',
  './plugins/video-to-mp3/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response && response.ok && response.type === 'basic') {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Свежая оболочка сети всегда важнее старого кэша: иначе после релиза
  // HTML и app.js могут разойтись и поиск падает на отсутствующих функциях.
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(networkFirst(request, './index.html'));
    return;
  }

  event.respondWith(networkFirst(request));
});
