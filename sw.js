const VERSION = 'bc52b6ce32eb';
const CORE = 'core-' + VERSION;
const DATA = 'data-v1';
const DATA_VERSION = 'c24f5039b98c';
const PRECACHE = ["./","assets/fsrs-3-JJVkcAwY.js","assets/fsrs-4-DL7wW01t.js","assets/fsrs-4dot5-Ps4k0XCc.js","assets/fsrs-5-DmzJFg1-.js","assets/fsrs-6-D2NYYbSc.js","assets/fsrs-7-CbbZRY1n.js","assets/index-Bzbshr2P.js","assets/index-CSipfLqV.css","assets/xlsx-CC8IYjD9.js","data/audio.json","data/index.json","data/sentences.json","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","index.html","manifest.webmanifest","phonemes/uk/p0.mp3","phonemes/uk/p0w.mp3","phonemes/uk/p1.mp3","phonemes/uk/p11.mp3","phonemes/uk/p11w.mp3","phonemes/uk/p12.mp3","phonemes/uk/p12w.mp3","phonemes/uk/p13.mp3","phonemes/uk/p13w.mp3","phonemes/uk/p14.mp3","phonemes/uk/p14w.mp3","phonemes/uk/p15.mp3","phonemes/uk/p15w.mp3","phonemes/uk/p16.mp3","phonemes/uk/p16w.mp3","phonemes/uk/p17.mp3","phonemes/uk/p17w.mp3","phonemes/uk/p18.mp3","phonemes/uk/p18w.mp3","phonemes/uk/p19.mp3","phonemes/uk/p19w.mp3","phonemes/uk/p1w.mp3","phonemes/uk/p2.mp3","phonemes/uk/p20.mp3","phonemes/uk/p20w.mp3","phonemes/uk/p21.mp3","phonemes/uk/p21w.mp3","phonemes/uk/p22.mp3","phonemes/uk/p22w.mp3","phonemes/uk/p23.mp3","phonemes/uk/p23w.mp3","phonemes/uk/p24.mp3","phonemes/uk/p24w.mp3","phonemes/uk/p25.mp3","phonemes/uk/p25w.mp3","phonemes/uk/p26.mp3","phonemes/uk/p26w.mp3","phonemes/uk/p27.mp3","phonemes/uk/p27w.mp3","phonemes/uk/p28.mp3","phonemes/uk/p28w.mp3","phonemes/uk/p29.mp3","phonemes/uk/p29w.mp3","phonemes/uk/p2w.mp3","phonemes/uk/p3.mp3","phonemes/uk/p30.mp3","phonemes/uk/p30w.mp3","phonemes/uk/p31.mp3","phonemes/uk/p31w.mp3","phonemes/uk/p32.mp3","phonemes/uk/p32w.mp3","phonemes/uk/p33.mp3","phonemes/uk/p33w.mp3","phonemes/uk/p34.mp3","phonemes/uk/p34w.mp3","phonemes/uk/p35.mp3","phonemes/uk/p35w.mp3","phonemes/uk/p36.mp3","phonemes/uk/p36w.mp3","phonemes/uk/p37.mp3","phonemes/uk/p37w.mp3","phonemes/uk/p38.mp3","phonemes/uk/p38w.mp3","phonemes/uk/p39.mp3","phonemes/uk/p39w.mp3","phonemes/uk/p3w.mp3","phonemes/uk/p40.mp3","phonemes/uk/p40w.mp3","phonemes/uk/p41.mp3","phonemes/uk/p41w.mp3","phonemes/uk/p42.mp3","phonemes/uk/p42w.mp3","phonemes/uk/p43.mp3","phonemes/uk/p43w.mp3","phonemes/uk/p44.mp3","phonemes/uk/p44w.mp3","phonemes/uk/p45.mp3","phonemes/uk/p45w.mp3","phonemes/uk/p46.mp3","phonemes/uk/p46w.mp3","phonemes/uk/p47.mp3","phonemes/uk/p47w.mp3","phonemes/uk/p48.mp3","phonemes/uk/p48w.mp3","phonemes/uk/p49.mp3","phonemes/uk/p49w.mp3","phonemes/uk/p5.mp3","phonemes/uk/p50.mp3","phonemes/uk/p50w.mp3","phonemes/uk/p5w.mp3","phonemes/uk/p6.mp3","phonemes/uk/p6w.mp3","phonemes/uk/p7.mp3","phonemes/uk/p7w.mp3","phonemes/uk/p8.mp3","phonemes/uk/p8w.mp3","phonemes/uk/p9.mp3","phonemes/uk/p9w.mp3","phonemes/us/p0.mp3","phonemes/us/p0w.mp3","phonemes/us/p1.mp3","phonemes/us/p11.mp3","phonemes/us/p11w.mp3","phonemes/us/p12.mp3","phonemes/us/p12w.mp3","phonemes/us/p13.mp3","phonemes/us/p13w.mp3","phonemes/us/p14.mp3","phonemes/us/p14w.mp3","phonemes/us/p15.mp3","phonemes/us/p15w.mp3","phonemes/us/p16.mp3","phonemes/us/p16w.mp3","phonemes/us/p17.mp3","phonemes/us/p17w.mp3","phonemes/us/p18.mp3","phonemes/us/p18w.mp3","phonemes/us/p19.mp3","phonemes/us/p19w.mp3","phonemes/us/p1w.mp3","phonemes/us/p2.mp3","phonemes/us/p20.mp3","phonemes/us/p20w.mp3","phonemes/us/p21.mp3","phonemes/us/p21w.mp3","phonemes/us/p22.mp3","phonemes/us/p22w.mp3","phonemes/us/p23.mp3","phonemes/us/p23w.mp3","phonemes/us/p24.mp3","phonemes/us/p24w.mp3","phonemes/us/p25.mp3","phonemes/us/p25w.mp3","phonemes/us/p26.mp3","phonemes/us/p26w.mp3","phonemes/us/p27.mp3","phonemes/us/p27w.mp3","phonemes/us/p28.mp3","phonemes/us/p28w.mp3","phonemes/us/p29.mp3","phonemes/us/p29w.mp3","phonemes/us/p2w.mp3","phonemes/us/p3.mp3","phonemes/us/p30.mp3","phonemes/us/p30w.mp3","phonemes/us/p31.mp3","phonemes/us/p31w.mp3","phonemes/us/p32.mp3","phonemes/us/p32w.mp3","phonemes/us/p33.mp3","phonemes/us/p33w.mp3","phonemes/us/p34.mp3","phonemes/us/p34w.mp3","phonemes/us/p35.mp3","phonemes/us/p35w.mp3","phonemes/us/p36.mp3","phonemes/us/p36w.mp3","phonemes/us/p37.mp3","phonemes/us/p37w.mp3","phonemes/us/p38.mp3","phonemes/us/p38w.mp3","phonemes/us/p39.mp3","phonemes/us/p39w.mp3","phonemes/us/p3w.mp3","phonemes/us/p40.mp3","phonemes/us/p40w.mp3","phonemes/us/p41.mp3","phonemes/us/p41w.mp3","phonemes/us/p42.mp3","phonemes/us/p42w.mp3","phonemes/us/p43.mp3","phonemes/us/p43w.mp3","phonemes/us/p44.mp3","phonemes/us/p44w.mp3","phonemes/us/p45.mp3","phonemes/us/p45w.mp3","phonemes/us/p46.mp3","phonemes/us/p46w.mp3","phonemes/us/p47.mp3","phonemes/us/p47w.mp3","phonemes/us/p48.mp3","phonemes/us/p48w.mp3","phonemes/us/p49.mp3","phonemes/us/p49w.mp3","phonemes/us/p5.mp3","phonemes/us/p50.mp3","phonemes/us/p50w.mp3","phonemes/us/p5w.mp3","phonemes/us/p6.mp3","phonemes/us/p6w.mp3","phonemes/us/p7.mp3","phonemes/us/p7w.mp3","phonemes/us/p9.mp3","phonemes/us/p9w.mp3"];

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
