import type { GameEvent } from './engine';

// Everything is synthesised; there are no audio files.
let ctx: AudioContext | null = null;
export const sound = { sfx: true, music: true };

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function tone(midi: number, at: number, len: number, vol: number, type: OscillatorType, slide = 0) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz(midi), at);
  if (slide) osc.frequency.exponentialRampToValueAtTime(hz(midi + slide), at + len);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + len + 0.02);
}

/** Browsers only allow audio after a tap or key press. */
export function unlockAudio() {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') void ctx.resume();
}

export function play(event: GameEvent, n = 1) {
  if (!ctx || !sound.sfx) return;
  const t = ctx.currentTime;
  if (event === 'move') tone(64, t, 0.04, 0.04, 'triangle');
  if (event === 'rotate') tone(71, t, 0.06, 0.06, 'triangle', 4);
  if (event === 'drop') tone(57, t, 0.12, 0.12, 'triangle', -14);
  if (event === 'lock') tone(43, t, 0.09, 0.14, 'sine', -5);
  if (event === 'clear')
    [0, 5, 9, 14].forEach((s, i) => tone(66 + s + (n - 1) * 3, t + i * 0.055, 0.16, 0.1, 'sine', 2));
  if (event === 'won')
    [62, 66, 69, 73, 76, 81].forEach((m, i) => tone(m, t + i * 0.1, 0.35, 0.1, 'triangle'));
  if (event === 'lost')
    [62, 60, 57, 53, 50].forEach((m, i) => tone(m, t + i * 0.16, 0.4, 0.1, 'triangle'));
}

// A slow rolling pattern: four chords, each with a bass note and a sparse melody.
const STEP = 0.2;
const CHORDS = [
  [50, 57, 61, 66],
  [47, 54, 57, 64],
  [43, 50, 59, 66],
  [45, 52, 59, 61],
];
const ROLL = [0, 2, 1, 3, 2, 1, 3, 1];
const TUNE = [
  78, 0, 0, 76, 0, 73, 0, 0, 74, 0, 71, 0, 0, 0, 69, 0,
  71, 0, 0, 74, 0, 78, 0, 0, 76, 0, 0, 0, 73, 0, 0, 0,
];
let step = 0;
let nextAt = 0;

/** Call every frame while playing; queues notes slightly ahead of time. */
export function tickMusic() {
  if (!ctx || ctx.state !== 'running' || !sound.music) return;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.2) {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    if (step % 8 === 0) tone(chord[0] - 12, nextAt, 1.3, 0.06, 'triangle');
    tone(chord[ROLL[step % 8]] + 12, nextAt, 0.3, 0.018, 'sine');
    const note = TUNE[step % TUNE.length];
    // Rest every other time round so the tune doesn't wear thin.
    if (note && Math.floor(step / TUNE.length) % 2 === 0) tone(note, nextAt, 0.5, 0.028, 'triangle');
    nextAt += STEP;
    step++;
  }
}
