export interface Parsed { text: string; pos: string; teacher: string; ipa: string; raw: string }

const POS_RE = '(?:vt|vi|v|n|adj|adv|ad|a|prep|conj|pron|num|art|int|interj|aux|abbr|phr|modal|det|pl)';
const POS_NORM: Record<string, string> = { vt: 'v.', vi: 'v.', v: 'v.', n: 'n.', adj: 'adj.', a: 'adj.', adv: 'adv.', ad: 'adv.', prep: 'prep.', conj: 'conj.', pron: 'pron.', num: 'num.', art: 'art.', int: 'int.', interj: 'int.', aux: 'aux.', abbr: 'abbr.', phr: 'phr.', modal: 'aux.', det: 'det.', pl: 'n.' };

const CJK = /[\u3400-\u9fff]/;
const IPA_CHARS = /[əɪʊʌæɑɔɜθðʃʒŋˈˌːɹɛɒ]/;

export function cleanLine(s: string) {
  return s.replace(/\u00a0/g, ' ').replace(/[\t|｜]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripNumber(s: string) {
  return s.replace(/^(?:[\(（\[【]?\s*\d{1,4}\s*[\)）\]】.、:：\-]?\s*|[①-⑳]\s*|[-*•·●○▪]\s*)(?=[A-Za-z])/, '');
}

export function normalizePos(p: string) {
  const k = p.toLowerCase().replace(/[.．。]/g, '').trim();
  return POS_NORM[k] || '';
}

function cleanMeaning(m: string) {
  return m.replace(/^[,，;；:：\-—=\s]+/, '').replace(/\s+/g, ' ')
    .replace(new RegExp(`([\\u3400-\\u9fff）)])\\s*(${POS_RE})[.．]`, 'gi'), '$1；$2.')
    .replace(new RegExp(`(${POS_RE})[.．]\\s+`, 'gi'), '$1.')
    .trim();
}

export function parseLine(raw: string): Parsed | null {
  let s = cleanLine(raw);
  if (!s || !/[A-Za-z]/.test(s)) return null;
  s = stripNumber(s);
  // Chinese first: 放弃 abandon
  if (CJK.test(s[0])) {
    const m = s.match(/^([\u3400-\u9fff，,；;、（）()]+)\s*[:：\-—]?\s*([A-Za-z][A-Za-z'’\- ]*)$/);
    if (m) return { text: tidyWord(m[2]), pos: '', teacher: m[1].trim(), ipa: '', raw };
    return null;
  }
  let ipa = '';
  s = s.replace(/[\/\[【]([^\/\]】]{1,40})[\/\]】]/, (all, inner) => {
    if (IPA_CHARS.test(inner) || all.startsWith('[') || all.startsWith('【') || (all.startsWith('/') && /^[a-z':]{2,}$/.test(inner) && new RegExp('\\s' + all.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)').test(s))) { ipa = inner.trim(); return ' '; }
    return all;
  });
  s = cleanLine(s);
  // find where English headword ends
  const cjkAt = s.search(CJK);
  let head = cjkAt >= 0 ? s.slice(0, cjkAt) : s;
  let tail = cjkAt >= 0 ? s.slice(cjkAt) : '';
  let pos = '';
  // trailing POS marker(s) before the Chinese
  const pm = head.match(new RegExp(`(?:^|[\\s,，;；:：(（])((?:${POS_RE}[.．。]\\s*(?:[&/,，和]?\\s*)?)+)\\s*[(（]?\\s*$`, 'i'));
  if (pm && pm.index !== undefined && head.slice(0, pm.index).trim()) {
    const first = pm[1].match(new RegExp(`(${POS_RE})[.．。]`, 'i'))!;
    pos = normalizePos(first[1]);
    const markers = pm[1].trim();
    if ((markers.match(/[.．。]/g) || []).length > 1) tail = markers + tail;
    const open = /[(（]\s*$/.test(head) ? '（' : '';
    if (open) tail = open + tail;
    head = head.slice(0, pm.index);
  } else {
    // POS without dot right before Chinese, only for unambiguous markers
    const pm2 = head.match(/\s(vt|vi|adj|adv|prep|conj|pron|num)\s*$/i);
    if (pm2 && tail && pm2.index) { pos = normalizePos(pm2[1]); head = head.slice(0, pm2.index); }
    else if (/[(（]\s*$/.test(head) && tail) { tail = '（' + tail; }
  }
  head = head.replace(/[\s,，;；:：\-—=(（]+$/, '');
  const text = tidyWord(head);
  if (!text || !/^[A-Za-z][A-Za-z'’.\- /]*$/.test(text)) return null;
  if (text.split(' ').length > 6) return null;
  return { text, pos, teacher: cleanMeaning(tail), ipa, raw };
}

export function tidyWord(w: string) {
  return w.replace(/[’‘]/g, "'").replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').replace(/^[\s.\-]+|[\s.\-]+$/g, '');
}

export function parseText(input: string): { items: Parsed[]; skipped: string[] } {
  const items: Parsed[] = [];
  const skipped: string[] = [];
  const lines = input.split(/\r?\n/);
  const expanded: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    // several numbered entries on one line
    const parts = t.split(/\s+(?=\d{1,4}[.、)]\s*[A-Za-z])/);
    for (const p of parts) {
      if (!CJK.test(p) && /[,，;；]/.test(p) && p.split(/[,，;；]/).every((x) => /^\s*[A-Za-z'’\- ]+\s*$/.test(x) || !x.trim())) {
        expanded.push(...p.split(/[,，;；]/).filter((x) => x.trim()));
      } else expanded.push(p);
    }
  }
  for (let i = 0; i < expanded.length; i++) {
    const line = expanded[i];
    const r = parseLine(line);
    if (r) {
      // meaning on the following line
      if (!r.teacher && i + 1 < expanded.length) {
        const nx = expanded[i + 1].trim();
        const nm = nx.match(new RegExp(`^(?:(${POS_RE})[.．]\\s*)?([\\u3400-\\u9fff（(].*)$`, 'i'));
        if (nm && !/[A-Za-z]{3,}\s*$/.test(nx) && !parseLine(nx)) {
          if (nm[1] && !r.pos) r.pos = normalizePos(nm[1]);
          r.teacher = cleanMeaning(nm[2]);
          i++;
        }
      }
      items.push(r);
    } else skipped.push(line);
  }
  return { items, skipped };
}

export function parseRows(rows: string[][]): { items: Parsed[]; skipped: string[] } {
  const items: Parsed[] = [];
  const skipped: string[] = [];
  for (const row of rows) {
    const cells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (!cells.length) continue;
    const joined = cells.join(' ');
    if (/^(序号|编号|no\.?|word|单词|英文|english)$/i.test(cells[0]) && !items.length && cells.some((c) => /释义|中文|意思|meaning|词性|翻译/i.test(c))) continue;
    const r = parseLine(joined);
    if (r) items.push(r); else skipped.push(joined);
  }
  return { items, skipped };
}

export function parseCSV(text: string): string[][] {
  const delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"' && !cur) q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

export function decodeText(buf: ArrayBuffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); }
  catch { return new TextDecoder('gb18030').decode(buf); }
}
