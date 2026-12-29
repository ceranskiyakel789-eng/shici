/* Kokoro-82M (Apache-2.0) offline speech synthesis. */
importScripts('../ocr/ort.wasm.min.js');
const base = self.location.href.replace(/[^/]*$/, '');
ort.env.wasm.wasmPaths = new URL('../ocr/', base).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
async function cachedFetch(url) {
  let c = null;
  try { c = await caches.open('data-v1'); const hit = await c.match(url); if (hit) return hit; } catch { c = null; }
  const r = await fetch(url);
  if (c && r.ok && r.status === 200) { try { await c.put(url, r.clone()); } catch {} }
  return r;
}
async function cacheAll(urls) {
  try { const c = await caches.open('data-v1'); for (const u of urls) { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); } } } catch {}
}
let st = null;
async function buf(n, onp) {
  const r = await cachedFetch(base + n); if (!r.ok) throw new Error('无法下载语音模型');
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !total) return await r.arrayBuffer();
  const rd = r.body.getReader(); const ch = []; let g = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); g += value.length; onp && onp(g / total); }
  const o = new Uint8Array(g); let p = 0; for (const c of ch) { o.set(c, p); p += c.length; } return o.buffer;
}
// The model is stored in parts of at most 16 MB so static hosts with per-file limits can serve it.
const PARTS = 6, SIZE = 92361116;
async function model(onp) {
  const o = new Uint8Array(SIZE); let off = 0;
  for (let i = 0; i < PARTS; i++) {
    const b = new Uint8Array(await buf('kokoro.part' + i, (p) => onp(Math.min(1, (off + p * 16777216) / SIZE))));
    o.set(b, off); off += b.length; onp(off / SIZE);
  }
  if (off !== SIZE) throw new Error('语音模型文件不完整');
  return o.buffer;
}
async function load() {
  if (st) return st;
  const vocab = await (await cachedFetch(base + 'vocab.json')).json();
  await cacheAll([base + 'worker.js', base + 'lex.json', ...['ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'].map((n) => new URL('../ocr/' + n, base).href)]);
  const us = new Float32Array(await buf('us.bin')); const uk = new Float32Array(await buf('uk.bin'));
  const m = await model((p) => self.postMessage({ type: 'progress', p }));
  const s = await ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ['wasm'] });
  st = { vocab, us, uk, s }; return st;
}
function wav(f) {
  const b = new ArrayBuffer(44 + f.length * 2); const v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + f.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, f.length * 2, true);
  let mx = 0; for (const x of f) mx = Math.max(mx, Math.abs(x)); const k = mx > 0 ? Math.min(4, 0.8 / mx) : 1;
  for (let i = 0; i < f.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f[i] * k)) * 32767, true);
  return b;
}
let chain = Promise.resolve();
self.onmessage = (e) => {
  chain = chain.then(async () => {
    const { id, type, ph, acc } = e.data;
    try {
      const s = await load();
      if (type === 'load') { self.postMessage({ id, type: 'ok' }); return; }
      const ids = Array.from(ph).map((c) => s.vocab[c]).filter((x) => x !== undefined).slice(0, 500);
      const voice = s[acc].slice(ids.length * 256, ids.length * 256 + 256);
      const out = await s.s.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]), style: new ort.Tensor('float32', voice, [1, 256]), speed: new ort.Tensor('float32', new Float32Array([1]), [1]) });
      const a = out[Object.keys(out)[0]].data;
      const b = wav(a);
      self.postMessage({ id, type: 'ok', wav: b }, [b]);
    } catch (err) { self.postMessage({ id, type: 'error', message: String(err && err.message || err) }); }
  });
};
