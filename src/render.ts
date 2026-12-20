import { Game, H, halves, W, type Color, type Link } from './engine';

// Each colour also has its own creature shape and shell mark, so hue is never the only cue.
const FILL = ['#ff7d5c', '#c3e64e', '#a996ff'] as const;
const DARK = ['#a8371f', '#5f7d0c', '#5540b8'] as const;

type Ctx = CanvasRenderingContext2D;

function fitCanvas(canvas: HTMLCanvasElement, w: number, h: number): Ctx {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

/** Draws in a unit square centred on (0,0), scaled to one cell. */
function inCell(ctx: Ctx, x: number, y: number, s: number, scale: number, draw: () => void) {
  ctx.save();
  ctx.translate((x + 0.5) * s, (y + 0.5) * s);
  ctx.scale(s * scale, s * scale);
  draw();
  ctx.restore();
}

function shell(ctx: Ctx, color: Color, link?: Link) {
  // A short cord ties paired shells together.
  if (link) {
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[link];
    ctx.strokeStyle = '#f4e6c8';
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dx * 0.5, dy * 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = FILL[color];
  ctx.strokeStyle = DARK[color];
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.roundRect(-0.4, -0.4, 0.8, 0.8, 0.22);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (color === 0) {
    ctx.arc(0, 0, 0.15, 0, Math.PI * 2);
  } else if (color === 1) {
    for (const x of [-0.16, 0, 0.16]) {
      ctx.moveTo(x, -0.17);
      ctx.lineTo(x, 0.17);
    }
  } else {
    ctx.moveTo(-0.15, -0.15);
    ctx.lineTo(0.15, 0.15);
    ctx.moveTo(0.15, -0.15);
    ctx.lineTo(-0.15, 0.15);
  }
  ctx.stroke();
}

function critter(ctx: Ctx, color: Color, t: number) {
  ctx.save();
  ctx.rotate(Math.sin(t / 420 + color * 2) * 0.16);
  ctx.fillStyle = FILL[color];
  ctx.strokeStyle = DARK[color];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (color === 0) {
    // Starfish
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 ? 0.25 : 0.45;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.fill();
  } else if (color === 1) {
    // Anemone: a ring of soft lobes
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ctx.moveTo(Math.cos(a) * 0.29 + 0.15, Math.sin(a) * 0.29);
      ctx.arc(Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.15, 0, Math.PI * 2);
    }
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Urchin: thin spines round a small body
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 0.43, Math.sin(a) * 0.43);
    }
    ctx.strokeStyle = FILL[2];
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 0.29, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Eyes, with an occasional blink
  const blink = (t + color * 900) % 3100 < 130;
  ctx.fillStyle = '#0a1d2b';
  for (const x of [-0.1, 0.1]) {
    ctx.beginPath();
    ctx.ellipse(x, -0.01, 0.052, blink ? 0.012 : 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawBoard(canvas: HTMLCanvasElement, s: number, game: Game, t: number) {
  const ctx = fitCanvas(canvas, s * W, s * H);

  ctx.fillStyle = 'rgba(160, 215, 225, 0.045)';
  for (let y = 0; y < H; y++)
    for (let x = y % 2; x < W; x += 2) ctx.fillRect(x * s, y * s, s, s);

  const pop = game.clearProgress;
  game.grid.forEach((cell, i) => {
    if (!cell) return;
    const x = i % W;
    const y = Math.floor(i / W);
    const popping = game.clearing.has(i);
    inCell(ctx, x, y, s, popping ? 1 - pop * 0.7 : 1, () => {
      ctx.globalAlpha = popping ? 1 - pop * 0.8 : 1;
      if (cell.kind === 'critter') critter(ctx, cell.color, t);
      else shell(ctx, cell.color, cell.link);
    });
    if (popping) {
      ctx.strokeStyle = FILL[cell.color];
      ctx.globalAlpha = 1 - pop;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((x + 0.5) * s, (y + 0.5) * s, s * (0.25 + pop * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  });

  if (!game.piece) return;
  const landing = game.landingY();
  if (landing > game.piece.y) {
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.globalAlpha = 0.5;
    for (const h of halves({ ...game.piece, y: landing })) {
      ctx.strokeStyle = FILL[h.color];
      ctx.beginPath();
      ctx.roundRect((h.x + 0.16) * s, (h.y + 0.16) * s, s * 0.68, s * 0.68, s * 0.18);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const h of halves(game.piece))
    inCell(ctx, h.x, h.y, s, 1, () => shell(ctx, h.color, h.link));
}

export function drawNext(canvas: HTMLCanvasElement, s: number, [a, b]: [Color, Color]) {
  const ctx = fitCanvas(canvas, s * 2, s);
  inCell(ctx, 0, 0, s, 1, () => shell(ctx, a, 'right'));
  inCell(ctx, 1, 0, s, 1, () => shell(ctx, b, 'left'));
}

/** The three creatures in a row, for the title screen. */
export function drawCast(canvas: HTMLCanvasElement, s: number, t: number) {
  const ctx = fitCanvas(canvas, s * 3, s);
  for (const c of [0, 1, 2] as const)
    inCell(ctx, c, Math.sin(t / 500 + c) * 0.04, s, 0.9, () => critter(ctx, c, t));
}
