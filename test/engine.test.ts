import { describe, expect, it } from 'vitest';
import { CLEAR_MS, critterCount, Game, H, halves, MAX_LEVEL, W, type Cell, type Color } from '../src/engine';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shell = (color: Color, link?: Cell['link']): Cell => ({ kind: 'shell', color, link });
const critter = (color: Color): Cell => ({ kind: 'critter', color });
const idx = (x: number, y: number) => y * W + x;

function empty(colors: [Color, Color] = [0, 1]) {
  const g = new Game(1, 0, 0, seeded(1));
  g.grid.fill(null);
  g.grid[idx(7, H - 1)] = critter(2); // keeps the level from being won
  g.piece!.colors = colors;
  return g;
}
function settle(g: Game) {
  for (let i = 0; i < 500 && (g.phase === 'clearing' || g.phase === 'settling'); i++) g.update(20);
}

describe('level generation', () => {
  it('places the exact count with no ready-made matches', () => {
    for (let level = 1; level <= MAX_LEVEL; level++)
      for (let s = 0; s < 100; s++) {
        const g = new Game(level, 0, 0, seeded(s));
        expect(g.critters).toBe(critterCount(level));
        expect(g.findMatches().size).toBe(0);
      }
  });
});

describe('piece movement', () => {
  it('cycles through four rotations', () => {
    const g = empty();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(halves(g.piece!).map((h) => h.color).join(''));
      expect(g.rotate(1)).toBe(true);
    }
    expect(seen).toEqual(['01', '01', '10', '10']);
    expect(g.piece!.orient).toBe(0);
  });
  it('kicks off the right wall', () => {
    const g = empty();
    g.rotate(1);
    while (g.move(1));
    expect(g.piece!.x).toBe(W - 1);
    expect(g.rotate(1)).toBe(true);
    expect(g.piece!.x).toBe(W - 2);
  });
  it('locks on the floor by gravity and spawns the next piece', () => {
    const g = empty();
    for (let i = 0; i < 2000 && g.piece!.id === 0; i++) g.update(16);
    expect(g.at(3, H - 1)).toEqual(shell(0, 'right'));
    expect(g.at(4, H - 1)).toEqual(shell(1, 'left'));
    expect(g.piece!.y).toBe(0);
  });
  it('releases soft drop after locking', () => {
    const g = empty();
    g.softDrop = true;
    for (let i = 0; i < 200 && g.piece!.id === 0; i++) g.update(16);
    expect(g.softDrop).toBe(false);
  });
});

describe('matching', () => {
  it('ignores three, clears four, and frees the partner half', () => {
    const g = empty([0, 1]);
    for (const x of [1, 2]) g.grid[idx(x, H - 1)] = shell(0);
    expect(g.findMatches().size).toBe(0);
    g.grid[idx(0, H - 1)] = shell(0);
    g.hardDrop();
    expect(g.phase).toBe('clearing');
    expect(g.clearing.size).toBe(4);
    g.update(CLEAR_MS);
    settle(g);
    expect(g.at(3, H - 1)).toBeNull();
    expect(g.at(4, H - 1)).toEqual(shell(1));
    expect(g.score).toBe(40);
  });
  it('does not wrap matches around rows', () => {
    const g = empty();
    for (const i of [idx(6, 5), idx(7, 5), idx(0, 6), idx(1, 6)]) g.grid[i] = shell(0);
    expect(g.findMatches().size).toBe(0);
  });
  it('cascades into a chain worth double', () => {
    const g = empty([0, 1]);
    // Row of 0s supports a 1 that falls to finish a row of 1s below.
    g.grid[idx(0, H - 2)] = critter(0);
    g.grid[idx(1, H - 2)] = critter(0);
    g.grid[idx(2, H - 2)] = critter(0);
    g.grid[idx(3, H - 1)] = critter(2);
    for (const x of [5, 6, 7]) g.grid[idx(x, H - 1)] = critter(1);
    g.hardDrop();
    settle(g);
    // 3 critters + 1 shell, then (3 critters + 1 shell) x2
    expect(g.score).toBe(310 + 620);
    expect(g.chain).toBe(2);
  });
  it('keeps critters and supported pairs floating', () => {
    const g = empty([0, 0]);
    g.grid[idx(0, 10)] = critter(1);
    g.grid[idx(0, 9)] = shell(1, 'right');
    g.grid[idx(1, 9)] = shell(2, 'left');
    for (const x of [2, 5]) g.grid[idx(x, H - 1)] = shell(0);
    g.hardDrop();
    settle(g);
    expect(g.at(0, 10)).toEqual(critter(1));
    expect(g.at(1, 9)).toEqual(shell(2, 'left'));
  });
});

describe('ending', () => {
  it('wins when the last critter clears', () => {
    const g = empty([2, 2]);
    g.grid[idx(5, H - 1)] = shell(2);
    g.grid[idx(6, H - 1)] = shell(2);
    g.hardDrop();
    settle(g);
    expect(g.phase).toBe('won');
  });
  it('loses when the entrance is blocked', () => {
    const g = empty([0, 1]);
    for (let y = 1; y < H; y++) g.grid[idx(3, y)] = critter((y % 2) as Color);
    g.hardDrop();
    expect(g.phase).toBe('lost');
  });
  it('survives random play with consistent links', () => {
    for (let s = 0; s < 40; s++) {
      const r = seeded(s + 99);
      const g = new Game(8, 2, 0, r);
      for (let t = 0; t < 3000 && g.phase !== 'won' && g.phase !== 'lost'; t++) {
        const a = r();
        if (a < 0.2) g.move(-1);
        else if (a < 0.4) g.move(1);
        else if (a < 0.6) g.rotate(a < 0.5 ? 1 : -1);
        else if (a < 0.7) g.hardDrop();
        g.update(50);
        g.grid.forEach((c, i) => {
          if (!c?.link) return;
          const back = { up: 'down', down: 'up', left: 'right', right: 'left' } as const;
          const step = { up: -W, down: W, left: -1, right: 1 }[c.link];
          expect(g.grid[i + step]?.link).toBe(back[c.link]);
        });
      }
    }
  });
});
