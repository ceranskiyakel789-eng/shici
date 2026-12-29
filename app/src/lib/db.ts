import { openDB, type IDBPDatabase } from 'idb';
import type { Batch, Card, QuizResult, ReviewLog, Session, Settings, StudyTime, Word } from './types';

export const DB_NAME = 'shici-vocab';
export const STORES = ['words', 'batches', 'cards', 'logs', 'time', 'kv', 'quizzes'] as const;

export const DEFAULT_SETTINGS: Settings = {
  accent: 'us', retention: 0.9, groupSize: 6, autoPlay: true, repeat: 2, order: 'review',
  theme: 'system', reduceMotion: false, tts: 'auto', dailyNew: 40, dailyReview: 200, clozeInReview: true,
};

let dbp: Promise<IDBPDatabase> | null = null;
export function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('words', { keyPath: 'id' });
        d.createObjectStore('batches', { keyPath: 'id' });
        const c = d.createObjectStore('cards', { keyPath: 'id' });
        c.createIndex('wordId', 'wordId');
        c.createIndex('due', 'due');
        const l = d.createObjectStore('logs', { keyPath: 'id' });
        l.createIndex('wordId', 'wordId');
        l.createIndex('day', 'day');
        d.createObjectStore('time', { keyPath: 'day' });
        d.createObjectStore('kv');
        d.createObjectStore('quizzes', { keyPath: 'id' });
      },
    });
  }
  return dbp;
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function dayKey(t: number | Date = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function endOfDay(t = Date.now()) {
  const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime();
}
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export interface Snapshot {
  words: Map<string, Word>;
  batches: Batch[];
  cards: Map<string, Card>;
  logs: ReviewLog[];
  time: Map<string, number>;
  settings: Settings;
  session: Session | null;
  quizzes: QuizResult[];
}

export async function loadAll(): Promise<Snapshot> {
  const d = await db();
  const [words, batches, cards, logs, time, settings, session, quizzes] = await Promise.all([
    d.getAll('words'), d.getAll('batches'), d.getAll('cards'), d.getAll('logs'), d.getAll('time'),
    d.get('kv', 'settings'), d.get('kv', 'session'), d.getAll('quizzes'),
  ]);
  return {
    words: new Map((words as Word[]).map((w) => [w.id, w])),
    batches: (batches as Batch[]).sort((a, b) => b.createdAt - a.createdAt),
    cards: new Map((cards as Card[]).map((c) => [c.id, c])),
    logs: (logs as ReviewLog[]).sort((a, b) => a.at - b.at),
    time: new Map((time as StudyTime[]).map((t) => [t.day, t.ms])),
    settings: { ...DEFAULT_SETTINGS, ...(settings || {}) },
    session: session || null,
    quizzes: (quizzes as QuizResult[]).sort((a, b) => b.at - a.at),
  };
}

export async function put(store: (typeof STORES)[number], value: unknown, key?: string) {
  const d = await db();
  await d.put(store, value, key);
}
export async function putMany(store: (typeof STORES)[number], values: unknown[]) {
  const d = await db();
  const tx = d.transaction(store, 'readwrite');
  for (const v of values) tx.store.put(v);
  await tx.done;
}
export async function del(store: (typeof STORES)[number], key: string) {
  const d = await db();
  await d.delete(store, key);
}

export interface Backup {
  app: 'shici-vocab';
  version: 1;
  exportedAt: string;
  deviceId: string;
  words: Word[]; batches: Batch[]; cards: Card[]; logs: ReviewLog[]; time: StudyTime[]; quizzes: QuizResult[];
  settings: Settings; session: Session | null;
}

export async function deviceId() {
  const d = await db();
  let id = await d.get('kv', 'deviceId');
  if (!id) { id = uid(); await d.put('kv', id, 'deviceId'); }
  return id as string;
}

export async function exportBackup(): Promise<Backup> {
  const d = await db();
  const [words, batches, cards, logs, time, quizzes, settings, session] = await Promise.all([
    d.getAll('words'), d.getAll('batches'), d.getAll('cards'), d.getAll('logs'), d.getAll('time'), d.getAll('quizzes'),
    d.get('kv', 'settings'), d.get('kv', 'session'),
  ]);
  return { app: 'shici-vocab', version: 1, exportedAt: new Date().toISOString(), deviceId: await deviceId(), words, batches, cards, logs, time, quizzes, settings: { ...DEFAULT_SETTINGS, ...(settings || {}) }, session: session || null };
}

export function validateBackup(x: any): Backup {
  if (!x || x.app !== 'shici-vocab') throw new Error('这不是本应用导出的备份文件');
  if (x.version !== 1) throw new Error('不支持的备份版本');
  for (const k of ['words', 'batches', 'cards', 'logs', 'time']) if (!Array.isArray(x[k])) throw new Error('备份文件不完整：缺少 ' + k);
  for (const w of x.words) if (!w || typeof w.id !== 'string' || typeof w.text !== 'string') throw new Error('备份中的单词数据损坏');
  for (const c of x.cards) if (!c || !c.fsrs || typeof c.due !== 'number') throw new Error('备份中的复习数据损坏');
  return x as Backup;
}

export async function restoreBackup(b: Backup) {
  const d = await db();
  const dev = await deviceId();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  for (const w of b.words) tx.objectStore('words').put(w);
  for (const w of b.batches) tx.objectStore('batches').put(w);
  for (const w of b.cards) tx.objectStore('cards').put(w);
  for (const w of b.logs) tx.objectStore('logs').put(w);
  for (const w of b.time) tx.objectStore('time').put(w);
  for (const w of b.quizzes || []) tx.objectStore('quizzes').put(w);
  tx.objectStore('kv').put(b.settings || DEFAULT_SETTINGS, 'settings');
  if (b.session) tx.objectStore('kv').put(b.session, 'session');
  tx.objectStore('kv').put(dev, 'deviceId');
  await tx.done;
}

export async function wipeAll() {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  await tx.done;
}
