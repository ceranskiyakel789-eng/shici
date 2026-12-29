import { DefaultScheduler, Rating, State } from 'ts-fsrs';
import type { Card, FsrsCard, Grade, Skill } from './types';

type Sched = Awaited<ReturnType<typeof DefaultScheduler>>;
let cache: { r: number; s: Sched } | null = null;

export const FSRS_INFO = { lib: 'ts-fsrs 6.0.1', model: 'FSRS-6' };

export async function scheduler(retention: number): Promise<Sched> {
  if (cache && cache.r === retention) return cache.s;
  const s = await DefaultScheduler({
    version: 'FSRS-6',
    desiredRetention: retention,
    enableShortTerm: true,
    learningSteps: ['10m'],
    relearningSteps: ['10m'],
    enableFuzz: false,
    maximumInterval: 365,
  });
  cache = { r: retention, s };
  return s;
}

function toStore(c: any): FsrsCard {
  return { ...c, dueAt: new Date(c.dueAt).toISOString(), lastReviewAt: c.lastReviewAt ? new Date(c.lastReviewAt).toISOString() : null };
}
function fromStore(c: FsrsCard): any {
  return { ...c, dueAt: new Date(c.dueAt), lastReviewAt: c.lastReviewAt ? new Date(c.lastReviewAt) : null };
}

export const cardId = (wordId: string, skill: Skill) => `${wordId}|${skill}`;

export async function newCard(wordId: string, skill: Skill, retention: number, now = new Date()): Promise<Card> {
  const s = await scheduler(retention);
  const f = toStore(s.newCard({ now }));
  return { id: cardId(wordId, skill), wordId, skill, fsrs: f, due: now.getTime(), updatedAt: now.getTime() };
}

export async function preview(card: Card, retention: number, now = new Date()) {
  const s = await scheduler(retention);
  const out: Record<number, number> = {};
  for (const p of s.preview({ card: fromStore(card.fsrs), now })) out[p.grade] = new Date((p.card as any).dueAt).getTime();
  return out;
}

export async function review(card: Card, grade: Grade, retention: number, now = new Date()) {
  const s = await scheduler(retention);
  const res = s.review({ card: fromStore(card.fsrs), grade: grade as any, now });
  const f = toStore(res.card);
  const next: Card = { ...card, fsrs: f, due: new Date(f.dueAt).getTime(), updatedAt: now.getTime() };
  const revlog = JSON.parse(JSON.stringify(res.revlog));
  return { card: next, revlog };
}

export async function retrievability(card: Card, retention: number, now = new Date()) {
  if (!card.fsrs.lastReviewAt) return null;
  const s = await scheduler(retention);
  const elapsed = s.chrono.difference(new Date(card.fsrs.lastReviewAt), now);
  return s.model.forgettingCurve(fromStore(card.fsrs), Math.max(0, elapsed));
}

export function inLearning(c: Card) {
  return c.fsrs.state === State.Learning || c.fsrs.state === State.Relearning;
}

export const GRADES: { g: Grade; label: string; hint: string }[] = [
  { g: Rating.Again as Grade, label: '忘记', hint: '完全想不起来，或答错了' },
  { g: Rating.Hard as Grade, label: '困难', hint: '想起来了，但很费劲或犹豫' },
  { g: Rating.Good as Grade, label: '记得', hint: '正常想起来了' },
  { g: Rating.Easy as Grade, label: '简单', hint: '毫不费力，立刻想起' },
];

export function fmtInterval(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${Math.max(1, m)}分钟`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}小时`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d}天`;
  if (d < 365) return `${(d / 30).toFixed(d < 90 ? 1 : 0)}个月`;
  return `${(d / 365).toFixed(1)}年`;
}

export const SKILL_LABEL: Record<Skill, string> = { read: '认读', listen: '听辨', spell: '拼写' };
