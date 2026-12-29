import { asset, known } from './dict';
import { parseLine, type Parsed } from './parse';

export interface OcrBox { x: number; y: number; w: number; h: number; text: string; score: number }

let worker: Worker | null = null;
export function runOcr(file: Blob | null, onProgress: (p: number, t: string) => void): Promise<{ lines: OcrBox[]; w: number; h: number }> {
  return new Promise(async (resolve, reject) => {
    try {
      if (typeof OffscreenCanvas === 'undefined') throw new Error('当前浏览器不支持本地图片识别，请升级系统浏览器（iOS 16.4 及以上）');
      if (!worker) worker = new Worker(asset('ocr/worker.js'));
      const w = worker;
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') onProgress(m.p, m.t);
        else if (m.type === 'done') resolve({ lines: m.lines, w: m.w, h: m.h });
        else if (m.type === 'error') { w.terminate(); worker = null; reject(new Error(m.message)); }
      };
      w.onerror = (e) => { w.terminate(); worker = null; reject(new Error(e.message || '识别引擎启动失败')); };
      if (!file) { w.postMessage({ type: 'preload' }); return; }
      const bitmap = await createImageBitmap(file);
      w.postMessage({ type: 'run', bitmap }, [bitmap]);
    } catch (e) { reject(e); }
  });
}

const CJK = /[\u3400-\u9fff]/;
const isNum = (t: string) => /^\s*\d{1,4}[.、)]?\s*$/.test(t);

export function groupRows(boxes: OcrBox[]): string[] {
  const bs = [...boxes].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const nums = bs.filter((b) => isNum(b.text));
  // Table layout with a number column: assign every box to the nearest number row.
  if (nums.length >= 3) {
    const xs = nums.map((n) => n.x).sort((a, b) => a - b);
    const mx = xs[Math.floor(xs.length / 2)];
    const col = nums.filter((n) => Math.abs(n.x - mx) < Math.max(30, n.h * 2));
    if (col.length >= 3) {
      const cy = col.map((n) => n.y + n.h / 2);
      const gaps = cy.slice(1).map((y, i) => y - cy[i]).sort((a, b) => a - b);
      const gap = gaps[Math.floor(gaps.length / 2)];
      const rows: OcrBox[][] = col.map(() => []);
      const rest: OcrBox[] = [];
      for (const b of bs) {
        if (col.includes(b)) continue;
        const c = b.y + b.h / 2;
        let bi = 0; for (let i = 1; i < cy.length; i++) if (Math.abs(cy[i] - c) < Math.abs(cy[bi] - c)) bi = i;
        if (Math.abs(cy[bi] - c) <= gap * 0.6 && b.x > col[bi].x) rows[bi].push(b); else rest.push(b);
      }
      const out = rows.map((r) => {
        // columns left to right, wrapped lines inside a column top to bottom
        const cols: OcrBox[][] = [];
        for (const b of [...r].sort((a, b) => a.x - b.x)) {
          const c = cols.find((cc) => cc.some((o) => Math.min(o.x + o.w, b.x + b.w) - Math.max(o.x, b.x) > Math.min(o.w, b.w) * 0.3));
          if (c) c.push(b); else cols.push([b]);
        }
        return cols.map((cc) => cc.sort((a, b) => a.y - b.y).map((b) => b.text.trim()).join(' ')).join(' ');
      }).filter(Boolean);
      return [...out, ...simpleRows(rest)];
    }
  }
  return simpleRows(bs);
}

function simpleRows(bs: OcrBox[]): string[] {
  const rows: OcrBox[][] = [];
  for (const b of [...bs].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const c = b.y + b.h / 2;
    const r = rows.find((rr) => { const o = rr[0]; return Math.abs(o.y + o.h / 2 - c) < Math.min(o.h, b.h) * 0.55; });
    if (r) r.push(b); else rows.push([b]);
  }
  const lines = rows.map((r) => r.sort((a, b) => a.x - b.x));
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const r = lines[i];
    let t = r.map((b) => b.text.trim()).join(' ');
    // merge a wrapped English continuation directly below
    const nx = lines[i + 1];
    if (nx && nx.length === 1 && !CJK.test(nx[0].text) && CJK.test(t)) {
      const en = r.find((b) => /^[A-Za-z]/.test(b.text) && !CJK.test(b.text));
      const b = nx[0];
      if (en && Math.abs(b.x + b.w / 2 - (en.x + en.w / 2)) < en.w * 0.5 && b.y - (en.y + en.h) < en.h * 0.5 && /\/|[A-Z]/.test(en.text)) {
        t = r.map((o) => (o === en ? o.text.trim() + ' ' + b.text.trim() : o.text.trim())).join(' ');
        i++;
      }
    }
    out.push(t);
  }
  return out;
}

async function fixToken(tok: string) {
  if (!/[0-9]/.test(tok) || !/[A-Za-z]/.test(tok)) return tok;
  const cands = [tok.replace(/1/g, 'l').replace(/0/g, 'o').replace(/5/g, 's'), tok.replace(/1/g, 'i').replace(/0/g, 'o').replace(/5/g, 's')];
  for (const c of cands) if (await known(c)) return c;
  return tok;
}

export async function ocrToItems(boxes: OcrBox[]): Promise<{ items: Parsed[]; skipped: string[]; text: string }> {
  const rows = groupRows(boxes);
  const items: Parsed[] = []; const skipped: string[] = [];
  for (const row of rows) {
    let s = row.replace(/[|｜]/g, ' ');
    const parts = await Promise.all(s.split(' ').map(async (t) => {
      if (CJK.test(t)) return t;
      return (await Promise.all(t.split('/').map(fixToken))).join('/');
    }));
    s = parts.join(' ');
    const p = parseLine(s);
    if (p) items.push(p); else skipped.push(row);
  }
  return { items, skipped, text: rows.join('\n') };
}
