import { describe, expect, it } from 'vitest';
import { MAX_SCORES, parseScores, record, type Score } from '../src/scores';

const run = (id: string, score: number, date = 0): Score => ({ id, score, from: 1, to: 1, speed: 1, date });

describe('high scores', () => {
  it('ranks best first and reports the rank', () => {
    let { table } = record([], run('a', 100));
    ({ table } = record(table, run('b', 300)));
    const result = record(table, run('c', 200));
    expect(result.table.map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(result.rank).toBe(2);
  });

  it('updates a run in place instead of adding it twice', () => {
    let { table } = record([], run('a', 100));
    ({ table } = record(table, run('b', 150)));
    const result = record(table, { ...run('a', 400), to: 3 });
    expect(result.table).toHaveLength(2);
    expect(result.table[0]).toMatchObject({ id: 'a', score: 400, to: 3 });
    expect(result.rank).toBe(1);
  });

  it('keeps the top ten and gives rank 0 to a run that misses out', () => {
    let table: Score[] = [];
    for (let i = 1; i <= MAX_SCORES; i++) ({ table } = record(table, run(`r${i}`, i * 10)));
    const result = record(table, run('low', 5));
    expect(result.table).toHaveLength(MAX_SCORES);
    expect(result.rank).toBe(0);
    expect(record(table, run('high', 1000)).table.map((s) => s.id)).not.toContain('r1');
  });

  it('breaks ties in favour of the earlier run, and ignores zero scores', () => {
    const { table } = record([run('old', 50, 1)], run('new', 50, 2));
    expect(table.map((s) => s.id)).toEqual(['old', 'new']);
    expect(record([], run('z', 0))).toEqual({ table: [], rank: 0 });
  });

  it('drops malformed stored entries', () => {
    const good = run('ok', 10);
    expect(parseScores([good, null, { ...good, score: 'x' }, { ...good, from: 99 }, { ...good, speed: 7 }])).toEqual([good]);
    expect(parseScores('nope')).toEqual([]);
  });
});
