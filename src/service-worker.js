const prefix = 'pdf-studio-';
const cacheName = prefix + 'BUILD_CACHE_KEY';
const files = /* BUILD_FILES */ [];
const scope = self.registration.scope;
const urls = [scope, ...files.filter((path) => path !== 'index.html').map((path) => new URL(path, scope).href)];
const precache = new Set(urls);
const index = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then(async (cache) => {
    // Fetch in small batches to avoid overloading the initial connection.
    for (let start = 0; start < urls.length; start += 20) {
      await cache.addAll(urls.slice(start, start + 20).map((url) => new Request(url, { cache: 'reload' })));
    }
  }));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys
      .filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  }));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!url.href.startsWith(scope)) return;
  if (request.mode === 'navigate' && (url.pathname === new URL(scope).pathname || url.pathname === new URL(index).pathname)) {
    event.respondWith(caches.open(cacheName)
      .then((cache) => cache.match(scope))
      .then((response) => response || fetch(request)));
  } else if (precache.has(url.href)) {
    event.respondWith(caches.open(cacheName)
      // The allowlisted build assets are identical across request headers.
      .then((cache) => cache.match(url.href, { ignoreVary: true }))
      .then((response) => response || fetch(request)));
  }
});
