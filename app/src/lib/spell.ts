import { norm } from './dict';
import { exampleOf } from './ipa';
import type { Word } from './types';

export type DiffOp = { t: 'ok' | 'sub' | 'miss' | 'extra'; a?: string; b?: string };

export function diff(input: string, target: string): DiffOp[] {
  const a = input, b = target;
  const n = a.length, m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const out: DiffOp[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      out.push({ t: a[i - 1] === b[j - 1] ? 'ok' : 'sub', a: a[i - 1], b: b[j - 1] }); i--; j--;
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) { out.push({ t: 'miss', b: b[j - 1] }); j--; }
    else { out.push({ t: 'extra', a: a[i - 1] }); i--; }
  }
  return out.reverse();
}

export function answers(word: Word) {
  const t = norm(word.text);
  return t.includes('/') ? [t, ...t.split('/').map((s) => s.trim()).filter(Boolean)] : [t];
}
export function target(word: Word) { const a = answers(word); return a.length > 1 ? a[1] : a[0]; }
export function isCorrect(input: string, word: Word) { return answers(word).includes(norm(input)); }

export function inflections(word: Word): Set<string> {
  const w = norm(word.text);
  const s = new Set<string>([w]);
  const x = word.dict?.x || {};
  for (const f of Object.values(x)) s.add(f.toLowerCase());
  if (/^[a-z]+$/.test(w) && !Object.keys(x).length) {
    const pos = (word.dict?.t || []).map((t) => t[0]);
    const plural = /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : w + 's';
    if (pos.includes('n.') || pos.includes('v.')) s.add(plural);
    if (pos.includes('v.')) {
      s.add(w.endsWith('e') ? w + 'd' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : w + 'ed');
      s.add(w.endsWith('e') && !w.endsWith('ee') ? w.slice(0, -1) + 'ing' : w + 'ing');
    }
  }
  return s;
}

export function cloze(word: Word) {
  const ex = exampleOf(word);
  if (!ex) return null;
  const [en, zh, , tok] = ex;
  const re = new RegExp(`\\b${tok.replace(/[^A-Za-z']/g, '')}\\b`);
  const m = en.match(re);
  if (!m || m.index === undefined) return null;
  return { before: en.slice(0, m.index), after: en.slice(m.index + tok.length), form: tok, en, zh };
}

export function checkCloze(input: string, word: Word, form: string): 'exact' | 'inflected' | 'wrong' {
  const i = norm(input);
  if (i === form.toLowerCase()) return 'exact';
  if (inflections(word).has(i)) return 'inflected';
  return 'wrong';
}
