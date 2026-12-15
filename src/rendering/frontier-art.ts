import { createCacheCanvas } from './canvas-cache.ts';
import { paint, line, oval, glint } from './illustration.ts';

type Ctx = CanvasRenderingContext2D;

export function drawOreBed(ctx: Ctx, celestial: boolean, phase: number, damage: number): void {
  const metal = celestial ? '#51bfb5' : '#c7663f';
  const shine = celestial ? '#cefff1' : '#ffbf67';
  ctx.save();
  oval(ctx, 2, 10, 29, 10, '#13202b50');
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.55;
  ctx.strokeStyle = '#2f3442';
  ctx.scale(Math.sin(phase) >= 0 ? 1 : -1, 1);
  paint(
    ctx,
    'M-25 3L-19 -12 -10 -14 -6 -23 8 -25 19 -16 17 -7 24 -5 26 7 15 13 -1 15 -18 11Z',
    celestial ? '#344759' : '#4e4651'
  );
  paint(ctx, 'M-25 3L-19 -12 -10 -14 -6 -23 8 -25 4 -14 -3 -10 -5 2 -16 7Z', celestial ? '#63788d' : '#80777c', false);
  paint(ctx, 'M-19 -12L-10 -14 -6 -23 8 -25 14 -20 2 -18 -4 -10 -10 -6Z M11 -1L17 -7 24 -5 19 0Z', '#b2b1a5', false);
  if (celestial) {
    paint(ctx, 'M-19 4L-11 -14 0 -25 8 -18 4 -1 -4 8Z M8 8L12 -6 21 -11 24 -1 17 7Z', metal);
    paint(ctx, 'M-19 4L-11 -14 0 -25 -5 -9Z M8 8L12 -6 21 -11 16 -1Z', shine, false);
    paint(ctx, 'M-5 -9L8 -18 4 -1 -4 8Z M16 -1L24 -1 17 7Z', '#358387', false);
    line(ctx, 'M-17 7L-5 -9 8 -18M-6 8L4 3 6 -3 12 -5', shine, 1.4);
  } else {
    paint(
      ctx,
      'M-4 -17L4 -21 10 -15 6 -6 -1 -4 -5 -10Z M-21 -2L-14 -9 -8 -6 -10 3 -17 5Z M8 4L14 -4 23 -2 19 7 11 9Z',
      metal
    );
    paint(
      ctx,
      'M-4 -17L4 -21 9 -16 1 -14 -1 -7Z M-21 -2L-14 -9 -9 -6 -15 -4 -17 3Z M8 4L14 -4 21 -2 14 1 12 6Z',
      shine,
      false
    );
    line(ctx, 'M3 -4L0 1 -7 5 -12 4M12 -14L10 -10 14 -6M-4 12L3 9 5 6', metal, 2);
  }
  if (damage > 0.2) line(ctx, 'M-4 -17L1 -13 -3 -9 0 1 6 5 4 12', '#232534', 1.4);
  if (damage > 0.58) line(ctx, 'M-20 -3L-14 -2 -10 3 0 1 8 -2 11 1 17 -2', '#232534', 1.8);
  ctx.restore();
}

export function drawOreHighlights(ctx: Ctx, celestial: boolean, time: number, phase: number, damage: number): void {
  ctx.save();
  ctx.scale(Math.sin(phase) >= 0 ? 1 : -1, 1);
  if (celestial) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = damage > .58 ? 1.8 : 1.4;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 18, -19 + 3 * Math.sin(time * 1.9 + phase + side));
      ctx.rotate(side * 0.35 + 0.14 * Math.sin(time + phase));
      ctx.strokeStyle = '#203742';
      paint(ctx, 'M0 -7L4 -2 1 5 -4 1 -4 -4Z', '#51bfb5');
      paint(ctx, 'M0 -7L0 1 -4 -4Z', '#cefff1', false);
      ctx.restore();
    }
  }
  glint(ctx, celestial ? -3 : 1, -19, 4 * Math.max(0, Math.sin(phase + time * 1.85)) ** 9);
  ctx.restore();
}

function silk(ctx: Ctx, t?: number): void {
  ctx.strokeStyle = '#483458';
  ctx.lineWidth = 1;
  paint(ctx, 'M0 4C-6 2 -7 -3 -4 -6L-2 -4Q-4 -8 1 -10Q0 -6 4 -6L4 -8Q9 -1 0 4Z', '#bf80ba');
  paint(ctx, 'M-4 -4Q-1 0 0 -6Q2 -3 4 -4Q4 0 1 2L-1 0Z', '#f2bfdd', false);
  line(ctx, 'M0 2Q-3 -2 0 -7M0 2Q2 -3 4 -4', '#ffebd1', 0.72);
  if (t !== undefined) glint(ctx, 0, -6, 2.1 + Math.sin(t * 2.4));
}

function drawStem(ctx: Ctx, h: number): void {
  ctx.strokeStyle = '#423959';
  ctx.lineWidth = 3.3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-5, -h * 0.5, 0, -h);
  ctx.stroke();
  ctx.strokeStyle = '#8cbeb0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

let fiberStem: HTMLCanvasElement | undefined;
function getFiberStem(): HTMLCanvasElement {
  if (fiberStem) return fiberStem;
  const canvas = createCacheCanvas(() => { fiberStem = undefined; });
  canvas.width = 40;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(2, 0, 0, 2, 20, 88);
  ctx.lineCap = ctx.lineJoin = 'round';
  drawStem(ctx, 32);
  ctx.translate(0, -32);
  silk(ctx);
  fiberStem = canvas;
  return canvas;
}

export function drawEtherFiber(ctx: Ctx, time: number, phase: number, damage: number, scale = 0): void {
  ctx.save();
  oval(ctx, 2, 10, 25, 8, '#14263c52');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    if ((i === -2 && damage > 0.25) || (i === 2 && damage > 0.55)) continue;
    const sway = Math.sin(time * 2 + i + phase);
    ctx.save();
    ctx.translate(i * 3, 10);
    ctx.rotate(i * 0.31 + 0.097 * sway + 0.032 * Math.cos(time * 3.4 + phase));
    const h = 35 - Math.abs(i) * 6 + 3 * Math.cos(phase + i);
    if (scale > 0 && scale <= 1) {
      ctx.drawImage(getFiberStem(), -10, -h - 12, 20, h + 16);
      glint(ctx, 0, -h - 6, 2.1 + Math.sin((time + i) * 2.4));
    } else {
      drawStem(ctx, h);
      ctx.translate(0, -h);
      ctx.rotate(sway * 0.13);
      silk(ctx, time + i);
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#253d4b';
  ctx.lineWidth = 1.15;
  paint(ctx, 'M-3 13Q-18 13 -24 2L-12 4 -15 -3Q-2 -1 0 8Q6 -3 18 -5L11 5 24 2Q15 16 -3 13Z', '#368781');
  paint(ctx, 'M-3 11L-17 6 -9 7 -13 0Z M3 11L15 0 8 8 18 6Z', '#9accc1', false);
  ctx.restore();
}

export function drawFrontierItem(
  ctx: Ctx,
  type: 'skyOre' | 'etherFiber' | 'skySteel' | 'etherThread',
  time: number,
  phase: number
): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#302c46';
  if (type === 'skyOre') {
    paint(ctx, 'M-8 2L-5 -6 3 -8 8 -2 6 5 -2 7Z', '#32666c');
    paint(ctx, 'M-8 2L-5 -6 3 -8 1 -2 -4 4Z', '#72cdc4', false);
    paint(ctx, 'M-5 -6L3 -8 7 -3 0 -4 -4 1Z', '#c1ffeb', false);
    line(ctx, 'M-4 4L2 1 1 -1 6 -3', '#92f4d4', 1.4);
  } else if (type === 'etherFiber') {
    ctx.translate(0, 1);
    ctx.rotate(0.35);
    silk(ctx, time + phase);
    ctx.strokeStyle = '#423550';
    ctx.lineWidth = 1;
    paint(ctx, 'M-1 7Q-7 6 -7 -1L0 4 6 0Q5 6 -1 7', '#7db8a1');
  } else if (type === 'skySteel') {
    paint(ctx, 'M-9 1L-5 -4 6 -6 9 1 5 5 -7 7Z', '#336571');
    paint(ctx, 'M-9 1L-5 -4 6 -6 3 -1Z', '#baffeb', false);
    paint(ctx, 'M-9 1L3 -1 5 5 -7 7Z', '#5cc2b5', false);
    line(ctx, 'M-4 1L-3 6M0 0L1 5', '#e1f7d3', 1.1);
  } else {
    ctx.rotate(0.42);
    paint(ctx, 'M-6 -7H6V-5L4 -4V4L6 5V7H-6V5L-4 4V-4L-6 -5Z', '#d49753');
    paint(ctx, 'M-5 -4H5V4H-5Z', '#cc8dc9');
    line(ctx, 'M-4 -3L4 -1 -4 0 4 2 -4 3M5 2Q10 2 8 7', '#ffe2ef', 1.14);
  }
  if (type !== 'etherFiber') glint(ctx, -3, -4, 1.8 + Math.sin(time * 2 + phase));
  ctx.restore();
}
