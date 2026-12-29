import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { dayKey, db, del, loadAll, put, putMany, uid, type Snapshot } from './db';
import { lookup, norm } from './dict';
import { cardId, newCard, review } from './srs';
import { SKILLS } from './study';
import type { Batch, Grade, Mode, ReviewLog, Session, Settings, Skill, Word } from './types';
import { prefetchWords } from './audio';

export interface ImportRow { text: string; pos: string; teacher: string; ipa: string }

interface Ctx {
  s: Snapshot;
  reload: () => Promise<void>;
  setSettings: (p: Partial<Settings>) => Promise<void>;
  updateWord: (w: Word) => Promise<void>;
  deleteWord: (id: string) => Promise<void>;
  importWords: (rows: ImportRow[], title: string, date?: string) => Promise<Batch>;
  setSession: (sess: Session | null) => Promise<void>;
  record: (o: { wordId: string; skill: Skill; mode: ReviewLog['mode']; grade: Grade; correct: boolean; first: boolean; scheduled: boolean; ms: number; answer?: string; sessionId: string }) => Promise<ReviewLog>;
  markLearned: (id: string) => Promise<void>;
  addTime: (ms: number) => void;
  toast: (m: string) => void;
  refreshDict: (id: string) => Promise<void>;
}
const C = createContext<Ctx>(null!);
export const useStore = () => useContext(C);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Snapshot | null>(null);
  const ref = useRef<Snapshot | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tRef = useRef<number>(0);
  const commit = (n: Snapshot) => { ref.current = n; setS({ ...n }); };
  const reload = useCallback(async () => { commit(await loadAll()); }, []);
  useEffect(() => {
    reload().catch((e) => setErr(String(e?.message || e)));
    navigator.storage?.persist?.().catch(() => {});
  }, [reload]);
  const toast = useCallback((m: string) => { setMsg(m); clearTimeout(tRef.current); tRef.current = window.setTimeout(() => setMsg(null), 3200); }, []);

  const setSettings = useCallback(async (p: Partial<Settings>) => {
    const cur = ref.current!; cur.settings = { ...cur.settings, ...p };
    await put('kv', cur.settings, 'settings'); commit(cur);
  }, []);
  const updateWord = useCallback(async (w: Word) => {
    const cur = ref.current!; const n = { ...w, updatedAt: Date.now() };
    cur.words.set(n.id, n); await put('words', n);
    if (n.learnedAt && (n.teacher || n.dict?.t?.[0]?.[1])) {
      for (const k of SKILLS) if (!cur.cards.has(cardId(n.id, k))) { const c = await newCard(n.id, k, cur.settings.retention); cur.cards.set(c.id, c); await put('cards', c); }
    }
    commit(cur);
  }, []);
  const deleteWord = useCallback(async (id: string) => {
    const cur = ref.current!; const d = await db();
    const tx = d.transaction(['words', 'cards', 'batches'], 'readwrite');
    tx.objectStore('words').delete(id); cur.words.delete(id);
    for (const k of SKILLS) { const cid = cardId(id, k); tx.objectStore('cards').delete(cid); cur.cards.delete(cid); }
    cur.batches = cur.batches.map((b) => {
      if (!b.wordIds.includes(id)) return b;
      const nb = { ...b, wordIds: b.wordIds.filter((x) => x !== id), updatedAt: Date.now() };
      tx.objectStore('batches').put(nb); return nb;
    });
    await tx.done; commit(cur);
  }, []);
  const importWords = useCallback(async (rows: ImportRow[], title: string, date = dayKey()) => {
    const cur = ref.current!;
    const now = Date.now();
    const b: Batch = { id: uid(), date, title: title || `${date} 单词`, createdAt: now, updatedAt: now, wordIds: [] };
    const changed: Word[] = [];
    let i = 0;
    for (const r of rows) {
      const id = norm(r.text);
      if (!id || b.wordIds.includes(id)) continue;
      b.wordIds.push(id);
      const old = cur.words.get(id);
      if (old) {
        const n: Word = { ...old, batchIds: [...old.batchIds, b.id], updatedAt: now };
        if (r.teacher) { n.teacher = r.teacher; n.pos = r.pos || old.pos; }
        else if (r.pos && !old.pos) n.pos = r.pos;
        if (r.ipa) n.teacherIpa = r.ipa;
        if (!n.dict) n.dict = await lookup(id).catch(() => null);
        changed.push(n);
      } else {
        const dict = await lookup(id).catch(() => null);
        changed.push({ id, text: r.text.trim(), teacher: r.teacher, pos: r.pos, teacherIpa: r.ipa || undefined, favorite: false, batchIds: [b.id], createdAt: now + i++, updatedAt: now, dict });
      }
    }
    const d = await db();
    const tx = d.transaction(['words', 'batches'], 'readwrite');
    for (const w of changed) { tx.objectStore('words').put(w); cur.words.set(w.id, w); }
    tx.objectStore('batches').put(b);
    await tx.done;
    cur.batches = [b, ...cur.batches];
    commit(cur);
    prefetchWords(changed);
    return b;
  }, []);
  const setSession = useCallback(async (sess: Session | null) => {
    const cur = ref.current!;
    cur.session = sess ? { ...sess, queue: [...sess.queue], wrong: [...sess.wrong], updatedAt: Date.now() } : null;
    if (cur.session) await put('kv', cur.session, 'session'); else await del('kv', 'session');
    commit(cur);
  }, []);
  const markLearned = useCallback(async (id: string) => {
    const cur = ref.current!; const w = cur.words.get(id); if (!w) return;
    const cards = [];
    const hasMeaning = !!(w.teacher || w.dict?.t?.[0]?.[1]);
    for (const k of SKILLS) if ((hasMeaning || k === 'spell') && !cur.cards.has(cardId(id, k))) cards.push(await newCard(id, k, cur.settings.retention));
    if (cards.length) { await putMany('cards', cards); for (const c of cards) cur.cards.set(c.id, c); }
    if (!w.learnedAt) { const n = { ...w, learnedAt: Date.now(), updatedAt: Date.now() }; cur.words.set(id, n); await put('words', n); }
    commit(cur);
  }, []);
  const record = useCallback(async (o: Parameters<Ctx['record']>[0]) => {
    const cur = ref.current!;
    const now = new Date();
    const log: ReviewLog = { id: uid(), ...o, at: now.getTime(), day: dayKey(now) };
    const d = await db();
    let card = cur.cards.get(cardId(o.wordId, o.skill));
    if (o.scheduled) {
      if (!card) card = await newCard(o.wordId, o.skill, cur.settings.retention, now);
      const r = await review(card, o.grade, cur.settings.retention, now);
      card = r.card; log.revlog = r.revlog; log.nextDue = card.due;
    }
    const tx = d.transaction(['logs', 'cards'], 'readwrite');
    tx.objectStore('logs').put(log);
    if (o.scheduled && card) { tx.objectStore('cards').put(card); cur.cards.set(card.id, card); }
    await tx.done;
    cur.logs = [...cur.logs, log];
    commit(cur);
    return log;
  }, []);
  const addTime = useCallback((ms: number) => {
    const cur = ref.current; if (!cur || ms <= 0) return;
    const k = dayKey(); const v = (cur.time.get(k) || 0) + ms; cur.time.set(k, v);
    put('time', { day: k, ms: v });
  }, []);
  const refreshDict = useCallback(async (id: string) => {
    const w = ref.current!.words.get(id); if (!w) return;
    const dict = await lookup(id);
    await updateWord({ ...w, dict });
  }, [updateWord]);

  if (err) return <div className="fatal">无法打开本地数据库：{err}。请确认浏览器没有禁用网站存储（无痕模式可能受限）。</div>;
  if (!s) return <div className="boot">拾词</div>;
  return <C.Provider value={{ s, reload, setSettings, updateWord, deleteWord, importWords, setSession, record, markLearned, addTime, toast, refreshDict }}>
    {children}
    {msg && <div className="toast" role="status">{msg}</div>}
  </C.Provider>;
}
export type { Mode };
