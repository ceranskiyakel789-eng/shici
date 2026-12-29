const VERSION = '__VERSION__';
const CORE = 'core-' + VERSION;
const DATA = 'data-v1';
const DATA_VERSION = '__DATA__';
const PRECACHE = __CORE__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('core-') && k !== CORE) await caches.delete(k);
    const meta = await caches.open('meta');
    const old = await meta.match('./__data_version');
    if (old && (await old.text()) !== DATA_VERSION) await caches.delete(DATA);
    await meta.put('./__data_version', new Response(DATA_VERSION));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) return res;
        throw new Error('bad');
      } catch {
        const c = await caches.open(CORE);
        return (await c.match('./', { ignoreVary: true })) || (await c.match('index.html', { ignoreVary: true })) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const core = await caches.open(CORE);
    const hit = await core.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    const data = await caches.open(DATA);
    const d = await data.match(req, { ignoreSearch: true, ignoreVary: true });
    if (d) return d;
    const res = await fetch(req);
    if (res.ok && res.status === 200 && /\/(data|audio|ocr|tts|phonemes)\//.test(url.pathname)) {
      data.put(req, res.clone()).catch(() => {});
    }
    return res;
  })());
});
