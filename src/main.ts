import './style.css';
import { play, sound, tickMusic, unlockAudio } from './audio';
import { critterCount, Game, H, MAX_LEVEL, W, type GameEvent, type Speed } from './engine';
import { Input } from './input';
import { drawBoard, drawCast, drawNext } from './render';
import { parseScores, record, type Score } from './scores';

type Screen = 'title' | 'scores' | 'playing' | 'paused' | 'won' | 'lost';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const boardWrap = $('board-wrap');
const board = $<HTMLCanvasElement>('board');
const nextCanvas = $<HTMLCanvasElement>('next');
const cast = $<HTMLCanvasElement>('cast');
const overlay = $('overlay');
const primary = $<HTMLButtonElement>('primary');
const quit = $<HTMLButtonElement>('quit');

const KEY = 'urchin-tide';
const save = { level: 1, speed: 1 as Speed, sfx: true, music: true };
try {
  const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  if (Number.isInteger(raw.level)) save.level = Math.min(MAX_LEVEL, Math.max(1, raw.level));
  if ([0, 1, 2].includes(raw.speed)) save.speed = raw.speed;
  if (typeof raw.sfx === 'boolean') save.sfx = raw.sfx;
  if (typeof raw.music === 'boolean') save.music = raw.music;
} catch {
  // Storage blocked or corrupt: play with defaults.
}
const SCORES_KEY = 'urchin-tide-scores';
let scores: Score[] = [];
try {
  scores = parseScores(JSON.parse(localStorage.getItem(SCORES_KEY) ?? '[]'));
} catch {
  // Corrupt or blocked: start a fresh table.
}

/** The run in progress: one game from the title, carried across levels. */
let run = { id: '', from: 1, speed: 1 as Speed };
let rank = 0;

function recordRun() {
  ({ table: scores, rank } = record(scores, {
    id: run.id,
    score: game.score,
    from: run.from,
    to: game.level,
    speed: run.speed,
    date: Date.now(),
  }));
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Private browsing: the table lasts until the tab closes.
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private browsing: progress just won't be remembered.
  }
}

let game = new Game(save.level, save.speed);
let screen: Screen = 'title';
let cell = 20;

function onEvent(e: GameEvent, n?: number) {
  play(e, n);
  if (e === 'clear') {
    navigator.vibrate?.(20 * (n ?? 1));
    if (n && n > 1) showChain(n);
  }
  if (e === 'won' || e === 'lost') {
    recordRun();
    if (e === 'won') save.level = Math.min(MAX_LEVEL, game.level + 1);
    persist();
    show(e);
  }
}

function showChain(n: number) {
  const el = $('chain');
  el.textContent = `Chain ×${n}`;
  el.classList.remove('pop');
  void el.offsetWidth; // restart the animation
  el.classList.add('pop');
}

function start(carryScore = 0) {
  if (!carryScore) run = { id: `${Date.now()}-${Math.random()}`, from: save.level, speed: save.speed };
  game = new Game(save.level, save.speed, carryScore, Math.random, onEvent);
  show('playing');
}

function show(next: Screen) {
  input.reset();
  screen = next;
  overlay.hidden = next === 'playing';
  if (next === 'playing') {
    (document.activeElement as HTMLElement | null)?.blur();
    return;
  }
  const last = game.level === MAX_LEVEL;
  const over = next === 'lost' || (next === 'won' && last);
  const placed = rank === 1 ? 'New high score!' : rank ? `That’s #${rank} on your high scores.` : '';
  const copy = {
    title: ['Urchin Tide', 'Line up four of a colour to wash the critters out of the pool.', 'Play'],
    scores: ['High scores', scores.length ? '' : 'No scores yet. Clear a pool to get on the board.', 'Play'],
    paused: ['Paused', `Level ${game.level}, ${game.critters} critters left.`, 'Resume'],
    won: [
      last ? 'Ocean cleared' : 'Pool cleared',
      last
        ? `You finished every level with ${game.score} points. ${placed}`
        : `Score ${game.score}. Next up: level ${save.level}.`,
      last ? 'Play level 20 again' : 'Next level',
    ],
    lost: ['Pool’s full', `Score ${game.score}. ${game.critters} critters were left. ${placed}`, 'Try again'],
  }[next];
  $('title').textContent = copy[0];
  $('message').textContent = copy[1];
  primary.textContent = copy[2];
  $('setup').hidden = next !== 'title';
  $('howto').hidden = next !== 'title';
  cast.hidden = next !== 'title';
  quit.hidden = next === 'title';
  $('show-scores').hidden = next !== 'title' || !scores.length;
  renderScores(next === 'scores' || (over && rank > 0));
  syncMenu();
  primary.focus({ preventScroll: true });
}

const SPEEDS = ['Low', 'Mid', 'High'];
const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function renderScores(visible: boolean) {
  const list = $('scores');
  list.hidden = !visible || !scores.length;
  if (list.hidden) return;
  list.replaceChildren(
    ...scores.map((s, i) => {
      const li = document.createElement('li');
      if (s.id === run.id) li.className = 'mine';
      const levels = s.from === s.to ? `Level ${s.to}` : `Levels ${s.from}–${s.to}`;
      li.innerHTML = '<span></span><b></b><small></small>';
      li.children[0].textContent = String(i + 1);
      li.children[1].textContent = String(s.score);
      li.children[2].textContent = `${levels} · ${SPEEDS[s.speed]} · ${day.format(s.date)}`;
      return li;
    }),
  );
}

function syncMenu() {
  $('level').textContent = String(save.level);
  $('level-count').textContent = `${critterCount(save.level)} critters`;
  $('show-scores').textContent = scores.length ? `High scores · best ${scores[0].score}` : '';
  document.querySelectorAll<HTMLElement>('[data-speed]').forEach((b) =>
    b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === save.speed)),
  );
  sound.sfx = save.sfx;
  sound.music = save.music;
  $('sfx').setAttribute('aria-pressed', String(save.sfx));
  $('music').setAttribute('aria-pressed', String(save.music));
}

function change(patch: Partial<typeof save>) {
  Object.assign(save, patch);
  persist();
  syncMenu();
}
const changeLevel = (d: number) =>
  change({ level: Math.min(MAX_LEVEL, Math.max(1, save.level + d)) });

function activate() {
  if (screen === 'paused') show('playing');
  else start(screen === 'won' && game.level < MAX_LEVEL ? game.score : 0);
}

primary.addEventListener('click', activate);
quit.addEventListener('click', () => show('title'));
$('show-scores').addEventListener('click', () => show('scores'));
$('pause').addEventListener('click', () => screen === 'playing' && show('paused'));
$('level-down').addEventListener('click', () => changeLevel(-1));
$('level-up').addEventListener('click', () => changeLevel(1));
$('sfx').addEventListener('click', () => change({ sfx: !save.sfx }));
$('music').addEventListener('click', () => change({ music: !save.music }));
document.querySelectorAll<HTMLElement>('[data-speed]').forEach((b) =>
  b.addEventListener('click', () => change({ speed: Number(b.dataset.speed) as Speed })),
);

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (screen === 'playing') show('paused');
    else if (screen === 'paused') show('playing');
  } else if (e.code === 'KeyM') {
    const on = !(save.sfx || save.music);
    change({ sfx: on, music: on });
  } else if (screen === 'title' && e.code === 'ArrowLeft') changeLevel(-1);
  else if (screen === 'title' && e.code === 'ArrowRight') changeLevel(1);
});
for (const type of ['pointerup', 'keydown']) window.addEventListener(type, unlockAudio);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'playing') show('paused');
});

const input = new Input(() => (screen === 'playing' ? game : null), board, () => cell);

new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  cell = Math.max(8, Math.floor(Math.min(width / W, height / H)));
}).observe(boardWrap);

function setText(id: string, value: number) {
  const el = $(id);
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(100, now - last);
  last = now;
  if (screen === 'playing') {
    input.update(dt);
    game.update(dt);
    tickMusic();
  }
  drawBoard(board, cell, game, now);
  drawNext(nextCanvas, 24, game.next);
  if (screen === 'title') drawCast(cast, 56, now);
  setText('hud-level', game.level);
  setText('hud-left', game.critters);
  setText('hud-score', game.score);
  requestAnimationFrame(frame);
}

show('title');
requestAnimationFrame(frame);

// Offline play: cache the game once it has loaded (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Unsupported or blocked (e.g. private mode): the game still runs online.
    });
  });
}
