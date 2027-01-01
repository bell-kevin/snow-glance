// Keeps a copy of the app and the last results, so it still opens with a weak signal. Every result carries
// its own time, so an old copy says that it's old.
const NAME = 'snow-glance-1';
const PATIENCE_MS = 4000;
const RESULTS = 'https://raw.githubusercontent.com/bell-kevin/snow-glance/road-data/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  // Other apps on the same site have caches of their own; only old copies of this one go.
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('snow-glance-') && k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const here = new URL(self.registration.scope);
  const url = new URL(request.url);
  const mine = url.origin === here.origin && url.pathname.startsWith(here.pathname);
  if (!mine && !request.url.startsWith(RESULTS)) return;
  // The build puts a new name on every file in assets/ that changes, so a saved one is always right.
  if (mine && /\/(assets|places)\//.test(url.pathname)) event.respondWith(savedFirst(request));
  else event.respondWith(newestFirst(request, mine ? request : request.url.split('?')[0]));
});

async function savedFirst(request) {
  const cache = await caches.open(NAME);
  const saved = await cache.match(request);
  if (saved) return saved;
  const fresh = await fetch(request);
  if (fresh.ok) {
    await cache.put(request, fresh.clone());
    void tidy(cache);
  }
  return fresh;
}

async function newestFirst(request, key) {
  const cache = await caches.open(NAME);
  const fresh = fetch(request, { cache: 'no-cache' }).then((answer) => {
    if (answer.ok) void cache.put(key, answer.clone());
    return answer;
  });
  const saved = await cache.match(key);
  if (!saved) return fresh;
  const late = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE_MS));
  return Promise.race([fresh.then((answer) => (answer.ok ? answer : saved)).catch(() => saved), late]);
}

/** Files from builds long gone don't pile up. */
async function tidy(cache) {
  const keys = (await cache.keys()).filter((k) => k.url.includes('/assets/'));
  for (const old of keys.slice(0, Math.max(0, keys.length - 40))) await cache.delete(old);
}
