import { exportBackup, restoreBackup, validateBackup, type Backup } from './db';

/**
 * Extension point for future multi-device sync.
 * Every record carries a stable id, and mutable records carry updatedAt,
 * so a server adapter only has to move whole backups or merge by id.
 */
export interface SyncAdapter {
  name: string;
  push(b: Backup): Promise<void>;
  pull(): Promise<Backup | null>;
}

function mergeById<T extends { id: string; updatedAt?: number }>(a: T[], b: T[]) {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) { const o = m.get(x.id); if (!o || (x.updatedAt || 0) > (o.updatedAt || 0)) m.set(x.id, x); }
  return [...m.values()];
}

export function mergeBackups(local: Backup, remote: Backup): Backup {
  const time = new Map<string, number>();
  for (const t of [...local.time, ...remote.time]) time.set(t.day, Math.max(time.get(t.day) || 0, t.ms));
  return {
    ...local,
    words: mergeById(local.words, remote.words),
    batches: mergeById(local.batches, remote.batches),
    cards: mergeById(local.cards, remote.cards),
    logs: mergeById(local.logs, remote.logs),
    quizzes: mergeById(local.quizzes || [], remote.quizzes || []),
    time: [...time].map(([day, ms]) => ({ day, ms })),
  };
}

export async function syncWith(adapter: SyncAdapter) {
  const local = await exportBackup();
  const remote = await adapter.pull();
  const merged = remote ? mergeBackups(local, validateBackup(remote)) : local;
  await adapter.push(merged);
  if (remote) await restoreBackup(merged);
  return merged;
}
