import type { Accent, DictEntry, Variant, Word } from './types';

// Misaki phoneme string -> learner IPA tokens
export interface Ph { s: string; v: boolean; st: 0 | 1 | 2 }

const CONS: Record<string, string> = { b: 'b', d: 'd', f: 'f', h: 'h', j: 'j', k: 'k', l: 'l', m: 'm', n: 'n', p: 'p', s: 's', t: 't', v: 'v', w: 'w', z: 'z', ɡ: 'ɡ', g: 'g', ŋ: 'ŋ', ɹ: 'r', r: 'r', ʃ: 'ʃ', ʒ: 'ʒ', ð: 'ð', θ: 'θ', ʤ: 'dʒ', ʧ: 'tʃ', ɾ: 't', ʔ: 't' };
CONS.g = 'ɡ';
const DIPH: Record<string, string> = { A: 'eɪ', I: 'aɪ', W: 'aʊ', Y: 'ɔɪ', O: 'oʊ', Q: 'əʊ' };

export function tokenize(m: string, acc: Accent): Ph[] {
  const out: Ph[] = [];
  const cs = Array.from(m);
  let st: 0 | 1 | 2 = 0;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const n = cs[i + 1];
    if (c === 'ˈ') { st = 1; continue; }
    if (c === 'ˌ') { st = 2; continue; }
    if (c === ' ') { out.push({ s: ' ', v: false, st: 0 }); continue; }
    if (CONS[c]) { out.push({ s: CONS[c], v: false, st: 0 }); continue; }
    let s: string | null = null;
    if (DIPH[c]) s = DIPH[c];
    else if (acc === 'us') {
      if (c === 'i') s = st ? 'iː' : 'i';
      else if (c === 'u') s = st ? 'uː' : 'u';
      else if (c === 'ɑ') s = 'ɑː';
      else if (c === 'ɔ') s = 'ɔː';
      else if (c === 'ɜ') { if (n === 'ɹ') { s = 'ɜːr'; i++; } else s = 'ɜː'; }
      else if (c === 'ə' || c === 'ᵊ') { if (n === 'ɹ' && !(cs[i + 2] && isVowelStart(cs[i + 2]))) { s = 'ər'; i++; } else s = 'ə'; }
      else if (c === 'ᵻ') s = 'ɪ';
      else if (c === 'ɛ') s = 'e';
      else if ('æɪʊʌ'.includes(c)) s = c;
      else if (c === 'a') s = 'æ';
    } else {
      const long = n === 'ː';
      if (long && 'iuɑɔɜ'.includes(c)) { s = c + 'ː'; i++; }
      else if (c === 'ɛ' && long) { s = 'eə'; i++; }
      else if (c === 'ə' && long) { s = 'ɜː'; i++; }
      else if (c === 'ɪ' && n === 'ə') { s = 'ɪə'; i++; }
      else if (c === 'ʊ' && n === 'ə') { s = 'ʊə'; i++; }
      else if (c === 'a' || c === 'æ') s = 'æ';
      else if (c === 'ə' || c === 'ᵊ' || c === 'ᵻ') s = 'ə';
      else if (c === 'ɛ') s = 'e';
      else if (c === 'ɔ') s = 'ɔː';
      else if (c === 'ɑ') s = 'ɑː';
      else if (c === 'ɜ') s = 'ɜː';
      else if ('iuɒɪʊʌ'.includes(c)) s = c;
    }
    if (s) { out.push({ s, v: true, st }); st = 0; }
  }
  return out;
}
function isVowelStart(c: string) { return 'ˈˌAIWOQiuɑɔəɛɜɪʊʌæaɒᵊᵻ'.includes(c); }

const ONSETS = new Set(['pl', 'pr', 'bl', 'br', 'tr', 'dr', 'kl', 'kr', 'kw', 'ɡl', 'ɡr', 'ɡw', 'fl', 'fr', 'θr', 'ʃr', 'sp', 'st', 'sk', 'sm', 'sn', 'sl', 'sw', 'spl', 'spr', 'str', 'skr', 'skw', 'tw', 'dw', 'pj', 'bj', 'tj', 'dj', 'kj', 'ɡj', 'mj', 'nj', 'fj', 'vj', 'hj', 'spj', 'stj', 'skj', 'θw', 'lj', 'sj']);

export interface Syl { ph: Ph[]; st: 0 | 1 | 2 }

export function syllabify(ph: Ph[]): Syl[][] {
  const words: Ph[][] = [[]];
  for (const p of ph) { if (p.s === ' ') words.push([]); else words[words.length - 1].push(p); }
  return words.filter((w) => w.length).map((w) => {
    const vi = w.map((p, i) => (p.v ? i : -1)).filter((i) => i >= 0);
    if (vi.length <= 1) return [{ ph: w, st: vi.length ? w[vi[0]].st : 0 }];
    const cuts: number[] = [];
    for (let k = 0; k < vi.length - 1; k++) {
      const a = vi[k], b = vi[k + 1];
      const cl = w.slice(a + 1, b).map((p) => p.s);
      let cut = b;
      for (let j = 0; j < cl.length; j++) {
        const on = cl.slice(j).join('');
        if ((cl.length - j === 1 && on !== 'ŋ') || ONSETS.has(on)) { cut = a + 1 + j; break; }
      }
      cuts.push(cut);
    }
    const res: Syl[] = [];
    let s = 0;
    for (const c of [...cuts, w.length]) {
      const part = w.slice(s, c);
      res.push({ ph: part, st: part.find((p) => p.v)?.st ?? 0 });
      s = c;
    }
    return res;
  });
}

export function sylText(s: Syl, multi: boolean) {
  return (multi && s.st === 1 ? 'ˈ' : multi && s.st === 2 ? 'ˌ' : '') + s.ph.map((p) => p.s).join('');
}
export function ipaString(m: string, acc: Accent) {
  return syllabify(tokenize(m, acc)).map((ws) => ws.map((s) => sylText(s, ws.length > 1)).join('')).join(' ');
}

const POS2TAG: Record<string, string> = { 'n.': 'NOUN', 'v.': 'VERB', 'adj.': 'ADJ', 'adv.': 'ADV' };
const TAGLABEL: Record<string, string> = { NOUN: '名词', VERB: '动词', ADJ: '形容词', ADV: '副词', VBD: '过去式', VBN: '过去分词', VBP: '现在时', DT: '限定词' };

export interface Pron { id: string; label: string; m: string; pos: string }

export function posOf(word: Pick<Word, 'pos' | 'teacher' | 'dict'>) {
  if (word.pos) return word.pos;
  const m = word.teacher.match(/^(n|v|vt|vi|adj|a|adv|ad)\./);
  if (m) return ({ n: 'n.', v: 'v.', vt: 'v.', vi: 'v.', adj: 'adj.', a: 'adj.', adv: 'adv.', ad: 'adv.' } as Record<string, string>)[m[1]];
  return word.dict?.t?.[0]?.[0] || '';
}

function pickVariant(vs: Variant[], word: Word): Variant {
  if (word.variant) { const v = vs.find((x) => x.id === word.variant); if (v) return v; }
  const meaning = word.teacher || '';
  const pos = word.pos || '';
  // keyword match on teacher meaning is the most specific signal
  if (meaning) {
    const first = meaning.split(/[，,；;、]/)[0];
    const scored = vs.map((v) => {
      const kws = v.kw.split('|').filter(Boolean);
      let s = 0;
      for (const k of kws) { if (first.includes(k)) s = Math.max(s, k.length + 2); else if (meaning.includes(k)) s = Math.max(s, k.length); }
      if (pos && v.pos === pos) s += 3;
      else if (pos === 'adj.' && v.pos === 'n.' && !vs.some((x) => x.pos === 'adj.')) s += 2;
      return { v, s };
    }).sort((a, b) => b.s - a.s);
    if (scored[0].s > 0) return scored[0].v;
  }
  const p = pos || word.dict?.t?.[0]?.[0] || '';
  return vs.find((v) => v.pos === p) || (p === 'adj.' ? vs.find((v) => v.pos === 'n.') : undefined) || vs[0];
}

export function pronunciations(word: Word, acc: Accent): { list: Pron[]; current: Pron | null } {
  const d = word.dict;
  if (!d) return { list: [], current: null };
  if (d.h?.length) {
    const list = d.h.map((v) => ({ id: v.id, label: v.label, m: acc === 'us' ? v.us : v.uk, pos: v.pos }));
    const cur = pickVariant(d.h, word);
    return { list, current: list.find((x) => x.id === cur.id)! };
  }
  const raw = acc === 'us' ? d.u : d.b;
  if (!raw) return { list: [], current: null };
  if (typeof raw === 'string') { const p = { id: '', label: '', m: raw, pos: '' }; return { list: [p], current: p }; }
  const list: Pron[] = [];
  const seen = new Map<string, Pron>();
  for (const [tag, m] of Object.entries(raw)) {
    if (tag === 'DEFAULT') continue;
    const ex = seen.get(m);
    if (ex) { ex.label += '、' + (TAGLABEL[tag] || tag); continue; }
    const p = { id: tag, label: TAGLABEL[tag] || tag, m, pos: Object.keys(POS2TAG).find((k) => POS2TAG[k] === tag) || '' };
    seen.set(m, p); list.push(p);
  }
  const def = raw.DEFAULT;
  let dp = seen.get(def);
  if (!dp) { dp = { id: 'DEFAULT', label: '常见读音', m: def, pos: '' }; list.unshift(dp); }
  const pos = posOf(word);
  const tag = POS2TAG[pos];
  const chosen = (word.variant && list.find((x) => x.id === word.variant)) || (tag && raw[tag] ? list.find((x) => x.m === raw[tag]) : undefined) || dp;
  return { list, current: chosen };
}

/** The example sentence, unless it illustrates a different reading of a heteronym. */
export function exampleOf(word: Word) {
  const d = word.dict;
  if (!d?.ex) return null;
  if (d.ev && d.h?.length && pickVariant(d.h, word).id !== d.ev) return null;
  return d.ex;
}

export function pronSource(d: DictEntry | null | undefined, acc: Accent) {
  if (!d) return '';
  if (d.h) return 'Misaki / CMUdict / Britfone 多音词整理';
  const c = d.ps ? d.ps[acc === 'us' ? 0 : 1] : 'm';
  if (c === 'f') return acc === 'us' ? 'CMUdict' : 'Britfone';
  if (c === 's') return 'Misaki silver（参考）';
  if (c === 'p') return '由各单词音标拼接';
  return 'Misaki gold';
}
