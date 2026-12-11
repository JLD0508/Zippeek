const CACHE_NAME = 'zippeek-v1';
const SHARE_CACHE = 'zippeek-shared-files';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://unpkg.com/lucide@latest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== SHARE_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Interceptar envío desde el menú "Compartir" de Android (Web Share Target)
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const sharedFile = formData.get('file');

          if (sharedFile) {
            const cache = await caches.open(SHARE_CACHE);
            const headers = new Headers({
              'Content-Type': sharedFile.type || 'application/zip',
              'X-File-Name': encodeURIComponent(sharedFile.name || 'archivo.zip')
            });
            await cache.put('/latest-shared-zip', new Response(sharedFile, { headers }));
          }

          return Response.redirect('./index.html?shared_zip=1', 303);
        } catch (err) {
          return Response.redirect('./index.html?share_error=1', 303);
        }
      })()
    );
    return;
  }

  // Estrategia Network-First con respaldo en caché para funcionar sin internet
  if (event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
  }
});
