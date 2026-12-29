import { asset, cachedFetch, loadIndex, lookup, norm } from './dict';
import { pronunciations } from './ipa';
import type { Accent, Settings, Word } from './types';

export interface AudioManifest {
  packs: string[];
  // key -> [pack, offset, length, credit]
  us: Record<string, [number, number, number, number]>;
  uk: Record<string, [number, number, number, number]>;
  syn: Record<string, [number, number, number]>;
  credits: [string, string][];
  files: Record<string, string>;
}
let manP: Promise<AudioManifest> | null = null;
export function manifest() {
  if (!manP) manP = fetch(asset('data/audio.json')).then((r) => { if (!r.ok) throw new Error('音频索引加载失败'); return r.json(); }).catch((e) => { manP = null; throw e; });
  return manP;
}
const packs = new Map<number, Promise<ArrayBuffer>>();
function pack(i: number, m: AudioManifest) {
  let p = packs.get(i);
  if (!p) {
    p = cachedFetch('audio/' + m.packs[i]).then((r) => { if (!r.ok) throw new Error('音频加载失败'); return r.arrayBuffer(); }).catch((e) => { packs.delete(i); throw e; });
    packs.set(i, p);
    if (packs.size > 12) packs.delete(packs.keys().next().value!);
  }
  return p;
}
async function clip(ref: [number, number, number, ...number[]], m: AudioManifest) {
  const b = await pack(ref[0], m);
  return new Blob([b.slice(ref[1], ref[1] + ref[2])], { type: 'audio/mpeg' });
}

export interface Source { kind: 'human' | 'synth' | 'none'; label: string; detail: string; url?: string }

export function audioKey(word: Word, acc: Accent) {
  const { current, list } = pronunciations(word, acc);
  const k = norm(word.text).split('/')[0].trim();
  if (word.dict?.h?.length && current) return { key: `${k}~${current.id}`, current, multi: true };
  return { key: k, current, multi: list.length > 1 };
}

export async function describe(word: Word, acc: Accent): Promise<Source> {
  const { key, current, multi } = audioKey(word, acc);
  try {
    const m = await manifest();
    const h = m[acc][key];
    if (h && !(multi && !word.dict?.h?.length)) {
      const c = m.credits[h[3]];
      const f = m.files[`${acc}:${key}`];
      return { kind: 'human', label: '真人发音', detail: `Wikimedia Commons · ${c[0]} · ${c[1]}`, url: f ? 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f) : undefined };
    }
    if (m.syn[`${acc}:${key}`] && !(multi && !word.dict?.h?.length)) return { kind: 'synth', label: '合成发音', detail: 'Kokoro 神经网络合成' };
  } catch { /* fall through */ }
  if (current || word.text) return { kind: 'synth', label: '合成发音', detail: '语音合成' };
  return { kind: 'none', label: '无发音', detail: '' };
}

// ---------- playback ----------
let el: HTMLAudioElement | null = null;
let token = 0;
let curUrl: string | null = null;
const listeners = new Set<(s: string | null) => void>();
export function onPlaying(f: (s: string | null) => void) { listeners.add(f); return () => { listeners.delete(f); }; }
const emit = (s: string | null) => listeners.forEach((f) => f(s));

function audioEl() {
  if (!el) { el = new Audio(); el.preload = 'auto'; }
  return el;
}

export function stopAll() {
  token++;
  if (el) { el.pause(); el.onended = null; el.onerror = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  emit(null);
}

function playBlob(b: Blob, rate: number, my: number): Promise<void> {
  return new Promise((res, rej) => {
    if (my !== token) return res();
    const a = audioEl();
    if (curUrl) URL.revokeObjectURL(curUrl);
    curUrl = URL.createObjectURL(b);
    a.src = curUrl;
    a.defaultPlaybackRate = rate; a.playbackRate = rate;
    (a as any).preservesPitch = true; (a as any).webkitPreservesPitch = true;
    a.onended = () => res();
    a.onerror = () => rej(new Error('音频无法播放'));
    a.onpause = () => { if (my !== token) res(); };
    a.play().then(() => { a.playbackRate = rate; }).catch((e) => rej(e?.name === 'NotAllowedError' ? new Error('浏览器阻止了自动播放，请点一下发音按钮') : e));
  });
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- system TTS ----------
function voices(): Promise<SpeechSynthesisVoice[]> {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  const v = speechSynthesis.getVoices();
  if (v.length) return Promise.resolve(v);
  return new Promise((r) => {
    const t = setTimeout(() => r(speechSynthesis.getVoices()), 600);
    speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); r(speechSynthesis.getVoices()); }, { once: true });
  });
}
async function pickVoice(acc: Accent) {
  const lang = acc === 'us' ? 'en-us' : 'en-gb';
  const vs = (await voices()).filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang));
  const score = (v: SpeechSynthesisVoice) => (/natural|neural|premium|enhanced|siri/i.test(v.name) ? 4 : 0) + (/google|microsoft|samantha|daniel|ava|serena/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}
function speakSystem(text: string, v: SpeechSynthesisVoice, rate: number) {
  return new Promise<void>((res, rej) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = rate === 1 ? 0.95 : 0.7;
    const t = setTimeout(res, 4000 + text.length * 150);
    u.onend = () => { clearTimeout(t); res(); };
    u.onerror = (e) => { clearTimeout(t); if (e.error === 'interrupted' || e.error === 'canceled') res(); else rej(new Error('系统语音播放失败')); };
    speechSynthesis.speak(u);
  });
}

// ---------- neural TTS ----------
let tw: Worker | null = null; let tid = 0;
const pending = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
let ttsProgress: ((p: number) => void) | null = null;
function ttsCall(msg: any): Promise<any> {
  if (!tw) {
    tw = new Worker(asset('tts/worker.js'));
    tw.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') { ttsProgress?.(m.p); return; }
      const p = pending.get(m.id); if (!p) return; pending.delete(m.id);
      if (m.type === 'ok') p.res(m); else p.rej(new Error(m.message));
    };
    tw.onerror = (e) => { for (const p of pending.values()) p.rej(new Error(e.message || '语音模型加载失败')); pending.clear(); tw?.terminate(); tw = null; };
  }
  const id = ++tid;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); tw!.postMessage({ ...msg, id }); });
}
export async function loadNeural(onp?: (p: number) => void) { ttsProgress = onp || null; try { await ttsCall({ type: 'load' }); } finally { ttsProgress = null; } }
export async function neuralCached() {
  if (tw) return true;
  try {
    const c = await caches.open('data-v1');
    for (let i = 0; i < 6; i++) if (!(await c.match(new URL(asset('tts/kokoro.part' + i), location.href).href))) return false;
    return true;
  } catch { return false; }
}
const synthCache = new Map<string, Blob>();
async function neural(ph: string, acc: Accent) {
  const k = acc + ph;
  const hit = synthCache.get(k); if (hit) return hit;
  const r = await ttsCall({ type: 'run', ph, acc });
  const b = new Blob([r.wav], { type: 'audio/wav' });
  synthCache.set(k, b);
  if (synthCache.size > 80) synthCache.delete(synthCache.keys().next().value!);
  return b;
}

export async function sentencePhonemes(text: string, acc: Accent): Promise<string | null> {
  const ix = await loadIndex();
  const toks = text.match(/[A-Za-z]+(?:'[A-Za-z]+)?|[.,!?;:]/g) || [];
  let out = '';
  for (const t of toks) {
    if (/^[.,!?;:]$/.test(t)) { out = out.trimEnd() + t + ' '; continue; }
    const w = t.toLowerCase();
    const ph = await wordPh(w, acc, ix.forms);
    if (!ph) return null;
    out += ph + ' ';
  }
  return out.trim();
}
const phCache = new Map<string, string | null>();
let phTable: Promise<Record<string, [string, string]>> | null = null;
async function wordPh(w: string, acc: Accent, forms: Record<string, string>) {
  const k = acc + w;
  if (phCache.has(k)) return phCache.get(k)!;
  if (!phTable) phTable = fetch(asset('tts/lex.json')).then((r) => r.json()).catch((e) => { phTable = null; throw e; });
  const tb = await phTable;
  let r: string | null = tb[w]?.[acc === 'us' ? 0 : 1] || null;
  if (!r) {
    const e = await lookup(w);
    const raw = e && (acc === 'us' ? e.u : e.b);
    if (raw) r = typeof raw === 'string' ? raw : raw.DEFAULT;
    else if (forms[w]) r = null;
  }
  phCache.set(k, r);
  return r;
}

export interface PlayOpts { rate?: number; times?: number; tag?: string; settings: Settings }
export interface PlayResult { kind: 'human' | 'synth'; engine: string }

function begin(tag: string) { stopAll(); emit(tag); return token; }
async function run(tag: string, times: number, fn: (my: number) => Promise<void>, pre?: number) {
  const my = pre ?? begin(tag);
  if (my !== token) return;
  try {
    for (let i = 0; i < times; i++) {
      if (my !== token) break;
      await fn(my);
      if (i < times - 1 && my === token) await wait(450);
    }
  } finally { if (my === token) emit(null); }
}

async function synthSource(text: string, ph: string | null, acc: Accent, s: Settings): Promise<{ blob?: Blob; voice?: SpeechSynthesisVoice; engine: string }> {
  const wantNeural = s.tts === 'neural' || (s.tts === 'auto' && (await neuralCached()));
  if (wantNeural && ph) {
    try { return { blob: await neural(ph, acc), engine: 'Kokoro 神经网络合成' }; }
    catch (e) { if (s.tts === 'neural') throw e; }
  }
  const v = await pickVoice(acc);
  if (v) return { voice: v, engine: '系统语音合成 · ' + v.name };
  if (ph && s.tts !== 'system') return { blob: await neural(ph, acc), engine: 'Kokoro 神经网络合成' };
  throw new Error('没有可用的' + (acc === 'us' ? '美式' : '英式') + '语音。可在设置中启用离线合成语音。');
}

export async function playWord(word: Word, acc: Accent, o: PlayOpts): Promise<PlayResult> {
  const rate = o.rate ?? 1, times = o.times ?? 1;
  const tag = o.tag || word.id;
  const my = begin(tag);
  try { return await playWordInner(word, acc, o, rate, times, tag, my); }
  catch (e) { if (my === token) emit(null); throw e; }
}
async function playWordInner(word: Word, acc: Accent, o: PlayOpts, rate: number, times: number, tag: string, my: number): Promise<PlayResult> {
  const { key, current, multi } = audioKey(word, acc);
  let blob: Blob | null = null; let res: PlayResult | null = null;
  try {
    const m = await manifest();
    const h = m[acc][key];
    if (h && !(multi && !word.dict?.h?.length)) { blob = await clip(h, m); res = { kind: 'human', engine: 'Wikimedia Commons 真人录音' }; }
    else if (m.syn[`${acc}:${key}`] && !(multi && !word.dict?.h?.length)) { blob = await clip(m.syn[`${acc}:${key}`], m); res = { kind: 'synth', engine: 'Kokoro 神经网络合成' }; }
  } catch { blob = null; }
  if (blob && res) { await run(tag, times, (t) => playBlob(blob!, rate, t), my); return res; }
  const ph = current ? current.m + '.' : await sentencePhonemes(word.text.replace('/', ', '), acc).catch(() => null);
  const src = await synthSource(word.text.replace('/', ', '), ph, acc, o.settings);
  await run(tag, times, (t) => (src.blob ? playBlob(src.blob, rate, t) : speakSystem(word.text.replace('/', ', '), src.voice!, rate)), my);
  return { kind: 'synth', engine: src.engine };
}

export async function playSentence(text: string, acc: Accent, o: PlayOpts): Promise<PlayResult> {
  const tag = o.tag || 'sentence'; const my = begin(tag);
  try { return await playSentenceInner(text, acc, o, tag, my); } catch (e) { if (my === token) emit(null); throw e; }
}
async function playSentenceInner(text: string, acc: Accent, o: PlayOpts, tag: string, my: number): Promise<PlayResult> {
  const rate = o.rate ?? 1;
  let src: Awaited<ReturnType<typeof synthSource>>;
  const useNeural = o.settings.tts === 'neural' || (o.settings.tts === 'auto' && (await neuralCached()));
  const v = useNeural ? null : await pickVoice(acc);
  if (v) src = { voice: v, engine: '系统语音合成 · ' + v.name };
  else {
    const ph = await sentencePhonemes(text, acc).catch(() => null);
    if (!ph) { const v2 = await pickVoice(acc); if (!v2) throw new Error('这句例句暂时无法朗读：离线语音词表缺少其中的单词'); src = { voice: v2, engine: '系统语音合成 · ' + v2.name }; }
    else src = await synthSource(text, ph, acc, { ...o.settings, tts: 'neural' });
  }
  await run(tag, o.times ?? 1, (t) => (src.blob ? playBlob(src.blob, rate, t) : speakSystem(text, src.voice!, rate)), my);
  return { kind: 'synth', engine: src.engine };
}

export async function playUrl(path: string, tag: string, rate = 1) {
  const r = await fetch(asset(path));
  if (!r.ok) throw new Error('音频加载失败');
  const b = await r.blob();
  await run(tag, 1, (my) => playBlob(b, rate, my));
}
export async function playRecording(b: Blob) { await run('rec', 1, (my) => playBlob(b, 1, my)); }
export async function compare(word: Word, acc: Accent, rec: Blob, s: Settings) {
  await playWord(word, acc, { settings: s, tag: 'cmp' });
  await wait(350);
  await run('cmp', 1, (my) => playBlob(rec, 1, my));
}

export async function prefetchWords(words: Word[]) {
  let failed = 0;
  try {
    const m = await manifest();
    const need = new Set<number>();
    for (const w of words) for (const acc of ['us', 'uk'] as Accent[]) {
      const { key } = audioKey(w, acc);
      const h = m[acc][key]; if (h) need.add(h[0]);
      const s = m.syn[`${acc}:${key}`]; if (s) need.add(s[0]);
    }
    for (const i of need) await pack(i, m).catch(() => { failed++; });
  } catch { failed++; }
  return failed;
}
