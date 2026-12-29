import type { DictEntry } from './types';

const base = import.meta.env.BASE_URL;
export const asset = (p: string) => base + p;

/** Fetch a static data file and keep a copy for offline use, even before the service worker controls the page. */
export async function cachedFetch(p: string): Promise<Response> {
  const url = new URL(asset(p), location.href).href;
  let c: Cache | null = null;
  try {
    c = await caches.open('data-v1');
    const hit = await c.match(url, { ignoreVary: true });
    if (hit) return hit;
  } catch { c = null; }
  const r = await fetch(url);
  if (c && r.ok && r.status === 200) { try { await c.put(url, r.clone()); } catch { /* storage full */ } }
  return r;
}

async function getJSON<T>(p: string): Promise<T> {
  const r = await cachedFetch(p);
  if (!r.ok) throw new Error(`加载 ${p} 失败（${r.status}）`);
  return r.json();
}

interface Index { words: string; forms: Record<string, string>; shards: string[] }
let indexP: Promise<{ rank: Map<string, number>; forms: Record<string, string>; shards: Set<string> }> | null = null;
export function loadIndex() {
  if (!indexP) {
    indexP = getJSON<Index>('data/index.json').then((ix) => {
      const rank = new Map<string, number>();
      ix.words.split('\n').forEach((w, i) => rank.set(w, i));
      return { rank, forms: ix.forms, shards: new Set(ix.shards) };
    }).catch((e) => { indexP = null; throw e; });
  }
  return indexP;
}

let sentP: Promise<[string, string, number][]> | null = null;
export function loadSentences() {
  if (!sentP) sentP = getJSON<[string, string, number][]>('data/sentences.json').catch((e) => { sentP = null; throw e; });
  return sentP;
}

const shards = new Map<string, Promise<Record<string, DictEntry>>>();
export function shardOf(w: string) {
  const c = w[0];
  return c >= 'a' && c <= 'z' ? c : '_';
}
function loadShard(s: string) {
  let p = shards.get(s);
  if (!p) {
    p = getJSON<Record<string, DictEntry>>(`data/d/${s}.json`).catch((e) => { shards.delete(s); throw e; });
    shards.set(s, p);
  }
  return p;
}

export function norm(w: string) {
  return w.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
}

export async function lookup(word: string): Promise<DictEntry | null> {
  const w = norm(word);
  if (w.includes('/')) {
    for (const part of w.split('/').map((x) => x.trim()).filter(Boolean)) { const e = await lookup(part); if (e) return e; }
    return null;
  }
  if (!w) return null;
  const ix = await loadIndex();
  let key = w;
  if (!ix.rank.has(key)) {
    const lem = ix.forms[key];
    if (lem && ix.rank.has(lem)) key = lem;
    else return null;
  }
  const sh = await loadShard(shardOf(key));
  const e = sh[key];
  if (!e) return null;
  const out: DictEntry = { ...e };
  if (key !== w) {
    // inflected form: keep meaning, but don't reuse the lemma's pronunciation
    delete out.u; delete out.b; delete out.h; delete out.e; delete out.ev; delete out.ps;
    out.m = `${w} 是 ${key} 的变形`;
  }
  if (out.e) {
    const s = (await loadSentences())[out.e[0]];
    if (s) out.ex = [s[0], s[1], s[2], out.e[1]];
    delete out.e;
  }
  return out;
}

export async function known(word: string) {
  const w = norm(word);
  const ix = await loadIndex();
  if (ix.rank.has(w) || ix.forms[w]) return true;
  return false;
}

function lev(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

export async function suggest(word: string, limit = 3): Promise<string[]> {
  const w = norm(word);
  const ix = await loadIndex();
  const max = w.length <= 4 ? 1 : 2;
  const res: [number, number, string][] = [];
  for (const [k, r] of ix.rank) {
    if (r > 16000 && !w.includes(' ')) break;
    if (k.includes(' ') !== w.includes(' ')) continue;
    const d = lev(w, k, max);
    if (d <= max && d > 0) res.push([d, r, k]);
  }
  res.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return res.slice(0, limit).map((x) => x[2]);
}

export async function checkSpelling(word: string): Promise<{ ok: boolean; suggestions: string[] }> {
  const w = norm(word);
  if (w.includes('/')) {
    for (const part of w.split('/').map((x) => x.trim()).filter(Boolean)) { const r = await checkSpelling(part); if (!r.ok) return { ok: false, suggestions: [] }; }
    return { ok: true, suggestions: [] };
  }
  if (await known(w)) return { ok: true, suggestions: [] };
  if (w.includes(' ')) {
    const parts = w.split(' ');
    const bad: string[] = [];
    for (const p of parts) if (!(await known(p)) && !/^[a-z]\.?(?:[a-z]\.)*$/.test(p)) bad.push(p);
    if (!bad.length) return { ok: true, suggestions: [] };
    const fixed: string[] = [];
    let changed = false;
    for (const p of parts) {
      if (bad.includes(p)) { const s = await suggest(p, 1); if (s[0]) { fixed.push(s[0]); changed = true; continue; } }
      fixed.push(p);
    }
    return { ok: false, suggestions: changed ? [fixed.join(' ')] : [] };
  }
  return { ok: false, suggestions: await suggest(w) };
}

export async function similarWords(word: string): Promise<string[]> {
  const w = norm(word);
  if (w.length < 4 || w.includes(' ')) return [];
  const ix = await loadIndex();
  const out: [number, string][] = [];
  for (const [k, r] of ix.rank) {
    if (r > 8000) break;
    if (k === w || k.includes(' ') || k[0] !== w[0]) continue;
    if (k.startsWith(w) || w.startsWith(k)) continue;
    if (lev(w, k, 1) === 1) out.push([r, k]);
  }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);
}
