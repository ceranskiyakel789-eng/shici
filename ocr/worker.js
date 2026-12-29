/* PP-OCRv6 browser pipeline (detection + recognition), adapted from RapidOCR (Apache-2.0). */
importScripts('ort.wasm.min.js');
const base = self.location.href.replace(/[^/]*$/, '');
ort.env.wasm.wasmPaths = base;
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
let models = null;
async function fetchBuf(name, onp) {
  const r = await cachedFetch(base + name);
  if (!r.ok) throw new Error('无法下载识别模型 ' + name);
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !total) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onp && onp(got / total); }
  const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
async function load() {
  if (models) return models;
  const post = (p, t) => self.postMessage({ type: 'progress', p, t });
  post(0.02, '正在加载识别模型（首次约 45MB，之后可离线使用）');
  const det = await fetchBuf('det.onnx', (x) => post(0.02 + x * 0.1, '正在加载文字检测模型'));
  const rec = await fetchBuf('rec.onnx', (x) => post(0.12 + x * 0.2, '正在加载文字识别模型'));
  const keys = await (await cachedFetch(base + 'keys.json')).json();
  await cacheAll(['worker.js','ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'].map((n) => base + n));
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const d = await ort.InferenceSession.create(det, opt);
  const r = await ort.InferenceSession.create(rec, opt);
  models = { d, r, keys };
  return models;
}

function canvas(w, h) { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return [c, x]; }

function toTensor(img, W, H, padW) {
  const n = padW * H; const t = new Float32Array(3 * n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, o = y * padW + x;
    t[o] = img[i + 2] / 127.5 - 1; t[n + o] = img[i + 1] / 127.5 - 1; t[2 * n + o] = img[i] / 127.5 - 1;
  }
  return t;
}

async function detect(src, sw, sh) {
  let ratio = Math.min(sw, sh) < 736 ? 736 / Math.min(sw, sh) : 1;
  if (Math.max(sw, sh) * ratio > 2560) ratio = 2560 / Math.max(sw, sh);
  const H = Math.max(32, Math.round(sh * ratio / 32) * 32), W = Math.max(32, Math.round(sw * ratio / 32) * 32);
  const [, x] = canvas(W, H); x.drawImage(src, 0, 0, W, H);
  const t = toTensor(x.getImageData(0, 0, W, H).data, W, H, W);
  const out = await models.d.run({ x: new ort.Tensor('float32', t, [1, 3, H, W]) });
  const o = out[Object.keys(out)[0]];
  const [, , h, w] = o.dims; const p = o.data;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    if (p[y * w + xx] > 0.3) { mask[y * w + xx] = 1; if (xx + 1 < w) mask[y * w + xx + 1] = 1; if (y + 1 < h) { mask[(y + 1) * w + xx] = 1; if (xx + 1 < w) mask[(y + 1) * w + xx + 1] = 1; } }
  }
  const seen = new Uint8Array(w * h); const boxes = []; const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || seen[i]) continue;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, cnt = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const k = stack.pop(); const kx = k % w, ky = (k / w) | 0; cnt++;
      if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = kx + dx, ny = ky + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx; if (mask[nk] && !seen[nk]) { seen[nk] = 1; stack.push(nk); }
      }
    }
    const bw = x1 - x0, bh = y1 - y0;
    if (Math.min(bw, bh) < 3 || cnt < 10) continue;
    let s = 0; for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) s += p[yy * w + xx];
    const score = s / ((bw + 1) * (bh + 1));
    if (score < 0.5) continue;
    const dist = (bw * bh * 1.6) / (2 * (bw + bh));
    const bx0 = Math.max(0, (x0 - dist) / w * sw), by0 = Math.max(0, (y0 - dist) / h * sh);
    const bx1 = Math.min(sw, (x1 + dist) / w * sw), by1 = Math.min(sh, (y1 + dist) / h * sh);
    boxes.push({ x: Math.round(bx0), y: Math.round(by0), w: Math.round(bx1 - bx0), h: Math.round(by1 - by0) });
    if (boxes.length > 1000) break;
  }
  return boxes;
}

async function recognize(src, boxes) {
  const res = [];
  const order = boxes.map((b, i) => i).sort((a, b) => boxes[a].w / boxes[a].h - boxes[b].w / boxes[b].h);
  const B = 6;
  for (let s = 0; s < order.length; s += B) {
    const idx = order.slice(s, s + B);
    let mr = 320 / 48; for (const i of idx) mr = Math.max(mr, boxes[i].w / boxes[i].h);
    const PW = Math.min(1600, Math.floor(48 * mr));
    const batch = new Float32Array(idx.length * 3 * 48 * PW);
    idx.forEach((i, k) => {
      const b = boxes[i]; const rw = Math.max(1, Math.min(PW, Math.ceil(48 * b.w / b.h)));
      const [, x] = canvas(rw, 48); x.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, rw, 48);
      batch.set(toTensor(x.getImageData(0, 0, rw, 48).data, rw, 48, PW), k * 3 * 48 * PW);
    });
    const out = await models.r.run({ x: new ort.Tensor('float32', batch, [idx.length, 3, 48, PW]) });
    const o = out[Object.keys(out)[0]]; const [, T, C] = o.dims; const d = o.data;
    idx.forEach((i, k) => {
      let prev = 0, txt = '', sc = 0, n = 0;
      for (let t = 0; t < T; t++) {
        const off = (k * T + t) * C; let bi = 0, bv = d[off];
        for (let c = 1; c < C; c++) if (d[off + c] > bv) { bv = d[off + c]; bi = c; }
        if (bi !== 0 && bi !== prev) { txt += models.keys[bi]; sc += bv; n++; }
        prev = bi;
      }
      res[i] = { ...boxes[i], text: txt, score: n ? sc / n : 0 };
    });
    self.postMessage({ type: 'progress', p: 0.5 + 0.5 * Math.min(1, (s + B) / order.length), t: '正在识别文字 ' + Math.min(order.length, s + B) + '/' + order.length });
  }
  return res.filter((r) => r && r.text.trim() && r.score >= 0.5);
}

self.onmessage = async (e) => {
  try {
    await load();
    if (e.data.type === 'preload') { self.postMessage({ type: 'done', lines: [] }); return; }
    const bmp = e.data.bitmap;
    let w = bmp.width, h = bmp.height;
    const sc = Math.min(1, 2000 / Math.max(w, h)); w = Math.round(w * sc); h = Math.round(h * sc);
    const [c, x] = canvas(w, h); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
    self.postMessage({ type: 'progress', p: 0.36, t: '正在定位文字' });
    const boxes = await detect(c, w, h);
    const lines = boxes.length ? await recognize(c, boxes) : [];
    self.postMessage({ type: 'done', lines, w, h });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
