import { paint } from './illustration.ts';

export function paintGremlin(ctx: CanvasRenderingContext2D, body: string, stride: number, time: number): void {
  ctx.save();
  ctx.strokeStyle = '#38362e';
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  const art = (d: string, c: string, edge = true) => paint(ctx, d, c, edge);
  ctx.save();
  ctx.rotate(.17*Math.sin(time*4) + .035*stride);
  art('M-6 -1 Q-16 3 -21 -6 Q-23 -11 -18 -13 Q-15 -14 -16 -10 Q-19 -12 -19 -8 Q-18 -2 -8 -4Z','#7b7b52');
  ctx.restore();
  for (const side of [-1,1]) {
    ctx.save();
    ctx.translate(side * 4,1);
    ctx.rotate(side * stride * .12);
    art('M-3 -2 Q-6 2 -4 6 L-5 9 Q-1 11 4 9 L2 7 L0 7 L2 1Z',side < 0 ? '#65674c' : '#a4a16e');
    ctx.restore();
  }
  ctx.translate(0,.52*Math.cos(time*3.2));
  art('M-9 1 Q-13 -10 -5 -15 Q1 -19 8 -12 L8 -6 L6 2 Q0 7 -9 1Z', body);
  art('M-11 -8 Q-8 -14 -2 -16 L2 -13 L-6 -4Z','#a46242');
  art('M-10 -7 L-6 -11 L-3 -7 L-6 -2 L-10 -3Z','#c28d54');
  art('M-8 -11L-4 -9 -5 -6 -9 -7Z','#e5ac66');
  ctx.save();
  ctx.rotate(.046*Math.sin(time*2.8)+stride*.021);
  art('M1 -14 Q-5 -16 -9 -23 Q-3 -23 3 -20 Q7 -22 10 -18 L18 -23 Q18 -16 12 -12 Q15 -10 13 -7 L16 -5 Q13 0 6 -2 Q1 -3 0 -8Z',body);
  art('M-6 -21 L1 -18 L1 -15Z M13 -16 L16 -20 Q16 -16 13 -15Z','#cf9871',false);
  art('M3 -15 Q8 -15 11 -18 Q12 -12 8 -11 Q5 -11 3 -15Z','#f0bf63');
  art('M8 -15 L9 -16 L9 -13 L8 -13Z','#32332e',false);
  art('M10 -10 Q13 -12 16 -9 L14 -7 L10 -7Z','#8c7050');
  art('M7 -6 Q10 -4 14 -6 L12 -3 L9 -3Z','#463d34',false);
  art('M10 -5 L12 -5 L11 -2Z','#ead3a3',false);
  ctx.restore();
  ctx.rotate(-stride * .085);
  art('M-5 -8 Q-1 -11 0 -6 L-2 -2 L4 0 L5 3 L2 4 L-5 1 Q-8 -2 -5 -8Z',body);
  art('M-3 -3 L0 -2 L-1 1 L-4 0Z','#c18551');
  ctx.restore();
}
