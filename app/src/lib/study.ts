import { dayKey, endOfDay, uid, type Snapshot } from './db';
import { cardId } from './srs';
import { cloze } from './spell';
import type { Card, Mode, Session, SessionItem, Skill, Word } from './types';

export const MODE_LABEL: Record<Mode, string> = { learn: '新词学习', en2zh: '英文回忆中文', zh2en: '中文回忆英文', listen: '听音辨义', dictation: '听写训练', cloze: '例句填空' };
export const MODE_SKILL: Record<Mode, Skill> = { learn: 'read', en2zh: 'read', zh2en: 'spell', listen: 'listen', dictation: 'spell', cloze: 'spell' };
export const SKILLS: Skill[] = ['read', 'listen', 'spell'];

export function meaningOf(w: Word) {
  if (w.teacher) return w.teacher;
  const t = w.dict?.t?.[0];
  return t ? t[1] : '';
}
export function posMeaning(w: Word) {
  const p = w.pos || (w.teacher ? '' : w.dict?.t?.[0]?.[0] || '');
  const m = meaningOf(w);
  return (p ? p + ' ' : '') + m;
}

export function shuffle<T>(a: T[]) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

export function item(wordId: string, mode: Mode, scheduled: boolean, isNew = false): SessionItem {
  return { key: uid(), wordId, mode, skill: MODE_SKILL[mode], attempt: 0, scheduled, isNew };
}

export function reviewMode(c: Card, w: Word, useCloze: boolean): Mode {
  if (c.skill === 'read') return 'en2zh';
  if (c.skill === 'listen') return 'listen';
  const n = c.fsrs.reps;
  if (useCloze && n % 3 === 2 && cloze(w)) return 'cloze';
  return n % 2 === 0 ? 'zh2en' : 'dictation';
}

export function dueCards(s: Snapshot, now = Date.now()) {
  const end = endOfDay(now);
  return [...s.cards.values()].filter((c) => c.due <= end && s.words.has(c.wordId)).sort((a, b) => a.due - b.due);
}
export function newWords(s: Snapshot) {
  const today = dayKey();
  const todayIds = new Set(s.batches.filter((b) => b.date === today).flatMap((b) => b.wordIds));
  return [...s.words.values()].filter((w) => !w.learnedAt).sort((a, b) => {
    const ta = todayIds.has(a.id) ? 0 : 1, tb = todayIds.has(b.id) ? 0 : 1;
    return ta - tb || a.createdAt - b.createdAt;
  });
}

export function learnBlock(words: Word[], group: number): SessionItem[] {
  const out: SessionItem[] = [];
  for (let i = 0; i < words.length; i += group) {
    const g = words.slice(i, i + group);
    for (const w of g) out.push(item(w.id, 'learn', false, true));
    const m = g.filter((w) => meaningOf(w));
    for (const w of shuffle(m)) out.push(item(w.id, 'en2zh', true, true));
    for (const w of shuffle(m)) out.push(item(w.id, 'listen', true, true));
    for (const w of shuffle(g)) out.push(item(w.id, meaningOf(w) ? 'zh2en' : 'dictation', true, true));
  }
  return out;
}

export function reviewBlock(s: Snapshot, cards: Card[]): SessionItem[] {
  // interleave so the same word's skills are not adjacent
  const byWord = new Map<string, Card[]>();
  for (const c of cards) { const l = byWord.get(c.wordId) || []; l.push(c); byWord.set(c.wordId, l); }
  const rounds: Card[][] = [];
  for (const l of byWord.values()) l.sort((a, b) => SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill)).forEach((c, i) => (rounds[i] ||= []).push(c));
  return rounds.flatMap((r) => shuffle(r)).map((c) => item(c.wordId, reviewMode(c, s.words.get(c.wordId)!, s.settings.clozeInReview), true));
}

export function makeSession(kind: Session['kind'], title: string, queue: SessionItem[]): Session {
  return { id: uid(), kind, title, queue, pos: 0, done: 0, correct: 0, wrong: [], startedAt: Date.now(), updatedAt: Date.now() };
}

export function dailySession(s: Snapshot): Session {
  const due = dueCards(s).slice(0, s.settings.dailyReview);
  const nw = newWords(s).slice(0, s.settings.dailyNew);
  const r = reviewBlock(s, due);
  const n = learnBlock(nw, s.settings.groupSize);
  return makeSession('daily', '今日学习', s.settings.order === 'new' ? [...n, ...r] : [...r, ...n]);
}

export function practiceSession(s: Snapshot, mode: Mode, ids?: string[], limit = 20): Session {
  let pool = (ids ? ids.map((i) => s.words.get(i)!).filter(Boolean) : [...s.words.values()].filter((w) => w.learnedAt));
  if (mode === 'cloze') pool = pool.filter((w) => cloze(w));
  if (mode === 'zh2en' || mode === 'en2zh' || mode === 'listen') pool = pool.filter((w) => meaningOf(w));
  const skill = MODE_SKILL[mode];
  const end = endOfDay();
  pool = shuffle(pool).sort((a, b) => (s.cards.get(cardId(a.id, skill))?.due ?? 0) - (s.cards.get(cardId(b.id, skill))?.due ?? 0)).slice(0, limit);
  return makeSession('practice', MODE_LABEL[mode], shuffle(pool).map((w) => {
    const c = s.cards.get(cardId(w.id, skill));
    return item(w.id, mode, !!c && c.due <= end);
  }));
}

export function requeue(sess: Session, it: SessionItem, gap = 4) {
  const next: SessionItem = { ...it, key: uid(), attempt: it.attempt + 1 };
  const at = Math.min(sess.queue.length, sess.pos + 1 + gap);
  sess.queue.splice(at, 0, next);
}

export function todayStats(s: Snapshot) {
  const today = dayKey();
  const added = new Set(s.batches.filter((b) => b.date === today).flatMap((b) => b.wordIds));
  const due = dueCards(s);
  const dueWords = new Set(due.map((c) => c.wordId));
  const logs = s.logs.filter((l) => l.day === today);
  const doneWords = new Set(logs.filter((l) => l.correct).map((l) => l.wordId));
  for (const id of dueWords) doneWords.delete(id);
  const nw = newWords(s);
  const dictation = new Set(due.filter((c) => c.skill === 'spell').map((c) => c.wordId));
  const recent = s.logs.slice(-300).filter((l) => l.ms > 300 && l.ms < 120000);
  const avg = recent.length >= 10 ? recent.reduce((a, l) => a + l.ms, 0) / recent.length : 9000;
  const nNew = Math.min(nw.length, s.settings.dailyNew);
  const nDue = Math.min(due.length, s.settings.dailyReview);
  const est = nDue * avg + nNew * (avg * 3 + 15000);
  return { added: added.size, dueWords: dueWords.size, dueCards: due.length, done: doneWords.size, dictation: dictation.size, pendingNew: nw.length, est, estFromHistory: recent.length >= 10, answered: logs.length };
}

export function weakWords(s: Snapshot, days = 14, limit = 8) {
  const since = Date.now() - days * 864e5;
  const m = new Map<string, { wrong: number; total: number; last: number }>();
  for (const l of s.logs) {
    if (l.at < since || !s.words.has(l.wordId)) continue;
    const e = m.get(l.wordId) || { wrong: 0, total: 0, last: 0 };
    e.total++; if (!l.correct) { e.wrong++; e.last = l.at; }
    m.set(l.wordId, e);
  }
  return [...m.entries()].filter(([, e]) => e.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong || b[1].last - a[1].last).slice(0, limit).map(([id, e]) => ({ word: s.words.get(id)!, ...e }));
}

export type Level = 'new' | 'learning' | 'familiar' | 'stable';
export const LEVEL_LABEL: Record<Level, string> = { new: '未学习', learning: '学习中', familiar: '较熟悉', stable: '较稳固' };
export function levelOf(s: Snapshot, w: Word): Level {
  if (!w.learnedAt) return 'new';
  const cs = (meaningOf(w) ? SKILLS : (['spell'] as Skill[])).map((k) => s.cards.get(cardId(w.id, k)));
  if (cs.some((c) => !c || c.fsrs.reps === 0)) return 'learning';
  const min = Math.min(...cs.map((c) => c!.fsrs.stability));
  if (min >= 21) return 'stable';
  if (min >= 7) return 'familiar';
  return 'learning';
}
