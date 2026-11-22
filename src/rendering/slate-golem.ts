import { paint } from './illustration.ts';

export function drawSlateGolem(ctx: CanvasRenderingContext2D, time: number, moving: boolean, windup: number, hit: boolean): void {
  const rock = hit ? '#f4dcb4' : '#657981';
  const facet = hit ? '#fff2cb' : '#93a4a3';
  const shade = '#43555c';
  const moss = '#819659';
  const step = moving ? Math.sin(time * 7) : 0;
  const slab = (d: string, color: string, outline = true) => paint(ctx, d, color, outline);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#344244';
  ctx.lineWidth = .85;

  // The planted foot stays on the ground while the other rolls forward.
  for (const side of [1, -1]) {
    ctx.save();
    ctx.translate(side * 7 + side * step * 1.7, -Math.max(0, side * step) * 2.3);
    slab('M-4 -2 L2 -4 L5 -1 L4 4 L7 6 L6 8 L-5 9 L-6 7 L-4 3Z', side > 0 ? shade : rock);
    slab('M-5 6 L1 4 L5 5 L2 7 L-5 8Z', facet, false);
    ctx.restore();
  }

  ctx.translate(step * .65, Math.abs(step) * .8 + windup * 1.5);
  ctx.rotate(.027 * step - windup * .09);
  // Far arm, split torso, then the foreground shoulder and fist.
  slab('M8 -13 L14 -14 L18 -9 L16 -4 L13 -3 L10 -6Z', shade);
  slab('M14 -5 L19 -6 L21 -1 L19 3 L14 4 L11 1Z', rock);
  slab('M-11 -12 L-6 -19 L4 -20 L12 -15 L13 -8 L8 0 L1 3 L-8 0 L-13 -5Z', shade);
  slab('M-10 -12 L-5 -18 L3 -18 L9 -14 L6 -10 L-2 -8Z', facet);
  slab('M-9 -10 L-2 -7 L5 -9 L3 -4 L-1 0 L-8 -3Z', rock);
  slab('M5 -10 L11 -13 L10 -8 L6 -3 L3 -2Z', '#75888b');
  slab('M2 -11 L5 -13 L4 -10 L6 -10 L1 -5 L3 -9 L0 -8Z', '#edaa64', false);

  // Hooded brow with a warm slit visible under the overhanging slate.
  slab('M-2 -17 L-1 -23 L5 -26 L12 -24 L15 -19 L12 -14 L7 -12 L2 -14Z', shade);
  slab('M0 -21 L5 -25 L12 -23 L15 -20 L8 -20 L3 -18 L-1 -18Z', facet);
  slab('M4 -17 L12 -19 L11 -17 L7 -15Z', '#ffbe67', false);
  slab('M7 -16 L9 -17 L8 -15.6Z', '#fff1c0', false);
  slab('M9 -14 L13 -17 L12 -14 L8 -12 L5 -13Z', rock, false);

  ctx.save();
  ctx.translate(-9,-13);
  ctx.rotate(-step * .12 + windup * .95);
  slab('M-6 -2 L1 -5 L5 0 L3 6 L-1 8 L-6 4Z', shade);
  slab('M-7 5 L-2 3 L3 6 L3 12 L0 16 L-6 17 L-10 13 L-10 9Z', rock);
  slab('M-9 9 L-6 6 L-2 5 L1 7 L-4 9 L-8 12Z', facet, false);
  slab('M-9 13 L-6 14 L-3 12 L-4 16 L-7 16Z', shade, false);
  slab('M-10 -2 L-8 -7 L-3 -10 L2 -9 L6 -5 L4 0 L-2 3 L-8 2Z', rock);
  slab('M-10 -2 L-8 -7 L-3 -10 L2 -9 L4 -6 L-3 -5 L-6 -2Z', facet, false);
  slab('M-9 -5 Q-10 -8 -7 -8 Q-7 -10 -4 -10 L-5 -13 L-2 -11 L0 -14 L0 -11 Q4 -11 4 -8 L2 -7 L0 -8 L-3 -6 L-5 -7 L-7 -4Z', moss);
  ctx.restore();
  ctx.restore();
}
