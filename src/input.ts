import type { Game } from './engine';

const REPEAT_DELAY = 180;
const REPEAT_EVERY = 55;
const FLICK_SPEED = 0.55; // px per ms

type Action = 'left' | 'right' | 'down' | 'cw' | 'ccw' | 'drop';

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowUp: 'cw',
  KeyW: 'cw',
  KeyX: 'cw',
  KeyZ: 'ccw',
  Space: 'drop',
};

/** Feeds keyboard, on-screen buttons and board gestures into the current game. */
export class Input {
  private side: 'left' | 'right' | null = null;
  private heldMs = 0;

  constructor(
    private game: () => Game | null, // null whenever play is paused or over
    board: HTMLElement,
    private cellSize: () => number,
  ) {
    window.addEventListener('keydown', (e) => {
      const action = KEYS[e.code];
      if (!action || !this.game() || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.press(action);
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYS[e.code];
      if (action) this.release(action);
    });
    window.addEventListener('blur', () => this.reset());

    document.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      const action = el.dataset.act as Action;
      const up = () => {
        el.classList.remove('held');
        this.release(action);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        el.classList.add('held');
        this.press(action);
      });
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    this.gestures(board);
  }

  /** Auto-repeats a held left/right. */
  update(dt: number) {
    if (!this.side) return;
    this.heldMs += dt;
    while (this.heldMs >= REPEAT_DELAY) {
      this.heldMs -= REPEAT_EVERY;
      this.game()?.move(this.side === 'left' ? -1 : 1);
    }
  }

  reset() {
    this.side = null;
    const g = this.game();
    if (g) g.softDrop = false;
  }

  private press(action: Action) {
    const g = this.game();
    if (!g) return;
    if (action === 'left' || action === 'right') {
      this.side = action;
      this.heldMs = 0;
      g.move(action === 'left' ? -1 : 1);
    } else if (action === 'down') g.softDrop = true;
    else if (action === 'drop') g.hardDrop();
    else g.rotate(action === 'cw' ? 1 : -1);
  }

  private release(action: Action) {
    if (action === this.side) this.side = null;
    const g = this.game();
    if (action === 'down' && g) g.softDrop = false;
  }

  /** Tap = rotate (by side), drag = steer or lower, flick down = drop. */
  private gestures(board: HTMLElement) {
    let pointer: number | null = null;
    let pieceId = -1;
    let moved = false;
    let start = { x: 0, y: 0, t: 0 };
    let anchor = { x: 0, y: 0 };
    let trail: { x: number; y: number; t: number }[] = [];

    board.addEventListener('pointerdown', (e) => {
      const piece = this.game()?.piece;
      if (pointer !== null || !piece) return;
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      pieceId = piece.id;
      moved = false;
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      anchor = { x: e.clientX, y: e.clientY };
      trail = [start];
    });

    board.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointer) return;
      const g = this.game();
      if (g?.piece?.id !== pieceId) return; // piece landed mid-drag: ignore the rest
      trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      trail = trail.filter((p) => e.timeStamp - p.t < 90);
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) moved = true;

      const step = Math.max(18, this.cellSize() * 0.85);
      while (Math.abs(e.clientX - anchor.x) >= step) {
        const dir = e.clientX > anchor.x ? 1 : -1;
        g.move(dir);
        anchor.x += dir * step;
        anchor.y = e.clientY;
      }
      while (e.clientY - anchor.y >= step && g.piece?.id === pieceId) {
        // Dragging never locks a resting piece, so it can still be slid into place.
        if (g.landingY() > g.piece.y) g.stepDown();
        anchor.y += step;
        anchor.x = e.clientX;
      }
      if (e.clientY < anchor.y) anchor.y = e.clientY;
    });

    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      const g = this.game();
      if (e.type === 'pointercancel' || g?.piece?.id !== pieceId) return;
      if (!moved) {
        if (e.timeStamp - start.t < 350) {
          const box = board.getBoundingClientRect();
          g.rotate(e.clientX < box.left + box.width / 2 ? -1 : 1);
        }
        return;
      }
      // Speed over the last stretch of movement; a finger that paused first isn't flicking.
      const from = trail[0];
      const to = trail[trail.length - 1];
      if (e.timeStamp - to.t > 80) return;
      const dt = Math.max(1, to.t - from.t);
      const vx = (to.x - from.x) / dt;
      const vy = (to.y - from.y) / dt;
      if (vy > FLICK_SPEED && vy > Math.abs(vx) * 1.5 && to.y - start.y > 30) g.hardDrop();
    };
    board.addEventListener('pointerup', end);
    board.addEventListener('pointercancel', end);
  }
}
