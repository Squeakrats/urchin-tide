// Pure game rules. No DOM, no timers: call update(dt) and read the state.

export const W = 8;
export const H = 16;
export const MAX_LEVEL = 20;

export type Color = 0 | 1 | 2;
export type Link = 'up' | 'down' | 'left' | 'right';
export interface Cell {
  kind: 'critter' | 'shell';
  color: Color;
  link?: Link;
}
export type Speed = 0 | 1 | 2;
export type Phase = 'falling' | 'clearing' | 'settling' | 'won' | 'lost';
export type GameEvent = 'move' | 'rotate' | 'lock' | 'drop' | 'clear' | 'won' | 'lost';

/** orient 0: a b | 1: a over b | 2: b a | 3: b over a. (x, y) is the left/bottom half. */
export interface Piece {
  id: number;
  x: number;
  y: number;
  orient: 0 | 1 | 2 | 3;
  colors: [Color, Color];
}
export interface Half {
  x: number;
  y: number;
  color: Color;
  link: Link;
}

export const CLEAR_MS = 340;
const SETTLE_MS = 70;
const SOFT_MS = 45;
const LOCK_MS = 380;
const MIN_GRAVITY_MS = 110;
const GRAVITY_MS = [820, 560, 380] as const;

export const critterCount = (level: number) => 4 + 3 * level;
const reefHeight = (level: number) => Math.min(8 + Math.floor(level / 4), 12);

const DELTA: Record<Link, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export function halves(p: Piece): [Half, Half] {
  const [a, b] = p.orient < 2 ? p.colors : [p.colors[1], p.colors[0]];
  return p.orient % 2 === 0
    ? [
        { x: p.x, y: p.y, color: a, link: 'right' },
        { x: p.x + 1, y: p.y, color: b, link: 'left' },
      ]
    : [
        { x: p.x, y: p.y - 1, color: a, link: 'down' },
        { x: p.x, y: p.y, color: b, link: 'up' },
      ];
}

export class Game {
  grid: (Cell | null)[];
  piece: Piece | null = null;
  next: [Color, Color];
  phase: Phase = 'falling';
  score = 0;
  chain = 0;
  /** Cells currently popping, and how far through the pop we are (0..1). */
  clearing = new Set<number>();
  softDrop = false;

  private timer = 0;
  private dropped = 0;

  constructor(
    readonly level: number,
    readonly speed: Speed,
    startScore = 0,
    private rng: () => number = Math.random,
    private emit: (e: GameEvent, n?: number) => void = () => {},
  ) {
    this.score = startScore;
    this.grid = new Array(W * H).fill(null);
    this.populate();
    this.next = this.randomPair();
    this.spawn();
  }

  at(x: number, y: number): Cell | null {
    return x >= 0 && x < W && y >= 0 && y < H ? this.grid[y * W + x] : null;
  }

  get critters(): number {
    return this.grid.reduce((n, c) => n + (c?.kind === 'critter' ? 1 : 0), 0);
  }

  get clearProgress(): number {
    return this.phase === 'clearing' ? Math.min(1, this.timer / CLEAR_MS) : 0;
  }

  get gravityMs(): number {
    const sped = GRAVITY_MS[this.speed] * 0.96 ** Math.floor(this.dropped / 10);
    return Math.max(MIN_GRAVITY_MS, sped);
  }

  update(dt: number): void {
    this.timer += dt;
    switch (this.phase) {
      case 'falling':
        this.updateFalling();
        break;
      case 'clearing':
        if (this.timer >= CLEAR_MS) {
          this.removeCleared();
          this.enter('settling');
        }
        break;
      case 'settling':
        while (this.phase === 'settling' && this.timer >= SETTLE_MS) {
          this.timer -= SETTLE_MS;
          if (!this.settleStep()) this.resolve();
        }
        break;
    }
  }

  move(dx: -1 | 1): boolean {
    return this.tryPiece({ x: (this.piece?.x ?? 0) + dx }, 'move');
  }

  /** dir 1 = clockwise, -1 = counter-clockwise. Nudges off walls and neighbours. */
  rotate(dir: 1 | -1): boolean {
    if (!this.piece) return false;
    const orient = ((this.piece.orient + dir + 4) % 4) as Piece['orient'];
    const { x } = this.piece;
    const kicks = orient % 2 === 0 ? [x, x - 1] : [x, x + 1];
    return kicks.some((kx) => this.tryPiece({ orient, x: kx }, 'rotate'));
  }

  /** One manual step down. Locks if the piece is already resting. */
  stepDown(): void {
    if (!this.piece || this.phase !== 'falling') return;
    if (this.tryPiece({ y: this.piece.y + 1 })) this.timer = 0;
    else this.lock();
  }

  hardDrop(): void {
    if (!this.piece || this.phase !== 'falling') return;
    this.piece.y = this.landingY();
    this.emit('drop');
    this.lock();
  }

  landingY(): number {
    if (!this.piece) return 0;
    let y = this.piece.y;
    while (this.fits({ ...this.piece, y: y + 1 })) y++;
    return y;
  }

  private updateFalling(): void {
    while (this.piece && this.phase === 'falling') {
      const grounded = !this.fits({ ...this.piece, y: this.piece.y + 1 });
      const wait = this.softDrop
        ? SOFT_MS
        : grounded
          ? Math.max(LOCK_MS, this.gravityMs)
          : this.gravityMs;
      if (this.timer < wait) return;
      this.timer -= wait;
      if (grounded) this.lock();
      else this.piece.y++;
    }
  }

  private tryPiece(change: Partial<Piece>, event?: GameEvent): boolean {
    if (!this.piece || this.phase !== 'falling') return false;
    const moved = { ...this.piece, ...change };
    if (!this.fits(moved)) return false;
    this.piece = moved;
    if (event) this.emit(event);
    return true;
  }

  /** Space above the rim (y < 0) counts as open so pieces can rotate at the top. */
  private fits(p: Piece): boolean {
    return halves(p).every(
      ({ x, y }) => x >= 0 && x < W && y < H && (y < 0 || !this.grid[y * W + x]),
    );
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.timer = 0;
  }

  private lock(): void {
    if (!this.piece) return;
    const parts = halves(this.piece);
    const whole = parts.every((h) => h.y >= 0);
    for (const { x, y, color, link } of parts) {
      // A half left sticking out above the rim is lost; its partner goes solo.
      if (y >= 0) this.grid[y * W + x] = { kind: 'shell', color, link: whole ? link : undefined };
    }
    this.piece = null;
    this.softDrop = false; // holding "down" must not slam the next piece
    this.chain = 0;
    this.dropped++;
    this.emit('lock');
    this.resolve();
  }

  private resolve(): void {
    const matched = this.findMatches();
    if (matched.size) {
      this.chain++;
      let points = 0;
      for (const i of matched) {
        points += this.grid[i]!.kind === 'critter' ? 100 * (this.speed + 1) : 10;
      }
      this.score += points * this.chain;
      this.clearing = matched;
      this.enter('clearing');
      this.emit('clear', this.chain);
    } else if (this.critters === 0) {
      this.enter('won');
      this.emit('won');
    } else {
      this.spawn();
    }
  }

  findMatches(): Set<number> {
    const out = new Set<number>();
    const scan = (start: number, stride: number, length: number) => {
      let run = 0;
      for (let i = 0; i <= length; i++) {
        const cell = i < length ? this.grid[start + i * stride] : null;
        const prev = i > 0 ? this.grid[start + (i - 1) * stride] : null;
        if (cell && prev && cell.color === prev.color) {
          run++;
          continue;
        }
        if (run >= 4) for (let k = i - run; k < i; k++) out.add(start + k * stride);
        run = cell ? 1 : 0;
      }
    };
    for (let y = 0; y < H; y++) scan(y * W, 1, W);
    for (let x = 0; x < W; x++) scan(x, W, H);
    return out;
  }

  private removeCleared(): void {
    for (const i of this.clearing) {
      const link = this.grid[i]?.link;
      if (link) {
        const [dx, dy] = DELTA[link];
        const partner = this.grid[i + dx + dy * W];
        if (partner) partner.link = undefined;
      }
      this.grid[i] = null;
    }
    this.clearing = new Set();
  }

  /** Drops every unsupported shell by one row. Returns whether anything moved. */
  private settleStep(): boolean {
    let moved = false;
    for (let y = H - 2; y >= 0; y--) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const cell = this.grid[i];
        if (cell?.kind !== 'shell' || cell.link === 'left') continue; // left half moves both
        const ids = cell.link === 'right' ? [i, i + 1] : [i];
        if (ids.some((k) => this.grid[k + W])) continue;
        for (const k of ids) {
          this.grid[k + W] = this.grid[k];
          this.grid[k] = null;
        }
        moved = true;
      }
    }
    return moved;
  }

  private spawn(): void {
    const piece: Piece = {
      id: this.dropped,
      x: W / 2 - 1,
      y: 0,
      orient: 0,
      colors: this.next,
    };
    if (!this.fits(piece)) {
      this.piece = null;
      this.enter('lost');
      this.emit('lost');
      return;
    }
    this.piece = piece;
    this.next = this.randomPair();
    this.enter('falling');
  }

  private randomColor(): Color {
    return Math.floor(this.rng() * 3) as Color;
  }

  private randomPair(): [Color, Color] {
    return [this.randomColor(), this.randomColor()];
  }

  /** Scatters critters evenly by colour, never three alike in a row. */
  private populate(): void {
    const top = H - reefHeight(this.level);
    const spots: number[] = [];
    for (let i = top * W; i < W * H; i++) spots.push(i);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    const used = [0, 0, 0];
    let left = critterCount(this.level);
    for (const i of spots) {
      if (!left) break;
      const color = ([0, 1, 2] as Color[])
        .sort((a, b) => used[a] - used[b])
        .find((c) => !this.makesTriple(i % W, Math.floor(i / W), c));
      if (color === undefined) continue;
      this.grid[i] = { kind: 'critter', color };
      used[color]++;
      left--;
    }
  }

  private makesTriple(x: number, y: number, c: Color): boolean {
    const reach = (dx: number, dy: number) => {
      let n = 0;
      while (this.at(x + dx * (n + 1), y + dy * (n + 1))?.color === c) n++;
      return n;
    };
    return reach(-1, 0) + reach(1, 0) >= 2 || reach(0, -1) + reach(0, 1) >= 2;
  }
}
