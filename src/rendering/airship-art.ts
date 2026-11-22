import { paint } from './illustration.ts';

export function paintAirship(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.45;
  ctx.strokeStyle = '#423c39';
  const panel = (d: string, fill: string, edge = true) => paint(ctx, d, fill, edge);

  // Rudders and elevator sit behind the tapered end of the envelope.
  panel('M-39 -23 Q-48 -42 -61 -45 L-57 -27 L-46 -18Z', '#527c79');
  panel('M-42 -16 L-61 -6 L-58 1 Q-45 -3 -36 -12Z', '#376260');
  panel('M-54 -36 L-51 -26 L-46 -23Z', '#dfac66', false);
  panel('M-56 -22 C-36 -49 7 -53 38 -42 C56 -35 64 -22 53 -12 C35 6 -12 4 -39 -10 Q-49 -16 -56 -22Z', '#b56d45');
  panel('M-54 -22 C-30 -48 12 -49 38 -40 Q54 -34 56 -26 C28 -40 -16 -36 -54 -22Z', '#f4d399', false);
  panel('M-54 -22 C-18 -38 31 -41 56 -26 Q57 -23 56 -20 C28 -29 -18 -27 -54 -22Z', '#dfac72', false);
  panel('M-53 -21 C-21 -24 30 -33 56 -20 Q55 -15 49 -11 C22 -20 -14 -18 -49 -18Z', '#397b79', false);
  panel('M-42 -13 C-10 -12 28 -15 49 -11 C22 2 -17 0 -42 -13Z', '#ca8b59', false);
  // Leather girths follow the curvature of the gas bag.
  panel('M-30 -39 Q-40 -26 -31 -7 L-28 -6 Q-37 -24 -27 -40Z', '#755444');
  panel('M5 -47 Q-4 -27 4 0 L8 0 Q0 -25 9 -47Z', '#99704e');
  panel('M36 -43 Q47 -28 36 -5 L39 -6 Q50 -28 40 -41Z', '#8b6146');
  panel('M-60 -21 L-43 -25 L-39 -21 L-55 -17Z', '#638e86');
  ctx.strokeStyle = '#50493b';
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.moveTo(-31,-7); ctx.lineTo(-18,13); ctx.lineTo(5,0); ctx.lineTo(18,12); ctx.lineTo(38,-5);
  ctx.stroke();
  panel('M-13 12 L-11 4 L2 3 L9 10 L21 10 L19 17 L-14 19Z', '#ad7b53');
  panel('M-14 5 L-11 2 L2 1 L6 4Z', '#476b67');
  panel('M-9 6 L-4 5.5 L-4 11 L-10 11Z M-2 5 L1 5 L5 10 L-2 10Z', '#a4d4cd');
  panel('M-26 12 Q-12 15 8 12 L28 8 Q23 21 13 23 L-12 24 Q-22 23 -26 12Z', '#81513b');
  panel('M-25 12 Q0 16 28 8 L26 12 Q3 19 -23 16Z', '#e4b575');
  panel('M-18 20 Q-2 23 17 18 L13 21 Q-4 25 -18 20Z', '#a97750', false);
  panel('M-31 14 L-21 14 L-21 18 L-31 18Z', '#6c7770');
  ctx.translate(-31,16);
  ctx.scale(1, .22 + .78 * Math.abs(Math.cos(time * 16)));
  panel('M0 0 Q-5 -5 -3 -12 Q1 -12 1 -2 Q6 6 4 12 Q0 14 0 0Z', '#d1a168');
  ctx.restore();
}
