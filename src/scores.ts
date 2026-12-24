import { MAX_LEVEL, type Speed } from './engine';

/** One run: a game started from the title, continued level to level until it ends. */
export interface Score {
  id: string;
  score: number;
  /** Level the run started on. */
  from: number;
  /** Furthest level reached. */
  to: number;
  speed: Speed;
  /** Milliseconds since the epoch. */
  date: number;
}

export const MAX_SCORES = 10;

/**
 * Add a run or update it (runs are recorded after every level so a closed tab
 * keeps its progress). Returns the new table, best first, and the run's rank
 * (1-based), or 0 if it didn't make the table.
 */
export function record(table: readonly Score[], run: Score): { table: Score[]; rank: number } {
  const next = table.filter((s) => s.id !== run.id);
  if (run.score > 0) next.push(run);
  // Ties go to whoever got there first.
  next.sort((a, b) => b.score - a.score || a.date - b.date);
  next.length = Math.min(next.length, MAX_SCORES);
  return { table: next, rank: next.indexOf(run) + 1 };
}

/** Read a stored table, dropping anything malformed. */
export function parseScores(raw: unknown): Score[] {
  if (!Array.isArray(raw)) return [];
  const level = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_LEVEL;
  return raw
    .filter(
      (s): s is Score =>
        s !== null &&
        typeof s === 'object' &&
        typeof s.id === 'string' &&
        Number.isFinite(s.score) &&
        s.score > 0 &&
        level(s.from) &&
        level(s.to) &&
        [0, 1, 2].includes(s.speed) &&
        Number.isFinite(s.date),
    )
    .sort((a, b) => b.score - a.score || a.date - b.date)
    .slice(0, MAX_SCORES);
}
