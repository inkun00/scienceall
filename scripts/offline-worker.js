// The production build fills in the local files and their content hashes.
const files = /* BUILD_ENTRIES */ [];
const buildId = /* BUILD_ID */ "";
const scope = self.registration.scope;
const prefix = 'scienceall-offline-' + scope + '-';
const cacheName = prefix + buildId;
const urls = new Map(files.map(({ name, integrity }) => [new URL(name, scope).href, integrity]));
const index = new URL('index.html', scope).href;
let saving;

async function complete() {
  if (!await caches.has(cacheName)) return false;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  return keys.length === urls.size && keys.every((request) => urls.has(request.url));
}

function save() {
  if (!saving) {
    saving = (async () => {
      if (await complete()) return;
      const cache = await caches.open(cacheName);
      // addAll publishes the collection only after all the files pass integrity checks.
      await cache.addAll(Array.from(urls, ([url, integrity]) => new Request(url, { cache: 'reload', integrity })));
    })().finally(() => { saving = undefined; });
  }
  return saving;
}

self.addEventListener('install', (event) => event.waitUntil(save()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  // Default worker activation waits for tabs using the previous build to close.
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName).map((name) => caches.delete(name)));
  await self.clients.claim();
})()));

self.addEventListener('message', (event) => {
  const reply = event.ports[0];
  if (!reply || !['status', 'prepare'].includes(event.data)) return;
  event.waitUntil((async () => {
    try {
      if (event.data === 'prepare') await save();
      reply.postMessage(await complete());
    } catch { reply.postMessage(false); }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === scope && request.mode === 'navigate' ? index : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const stored = await caches.match(key, { cacheName, ignoreVary: true });
    return stored ?? fetch(request);
  })());
});
