import { paint, glint, oval } from './illustration.ts';

export function drawDockGuardian(
  ctx: CanvasRenderingContext2D, time: number, moving: boolean, windup: number, strike: number, hit: number
): void {
  const stride = moving ? Math.sin(time * 10) : 0;
  const breath = moving ? Math.abs(stride) * .9 : Math.sin(time * 3) * .35;
  const brace = windup * windup;
  const followThrough = Math.sin(strike / .22 * Math.PI) * .46;
  const brass = hit > .055 ? '#e0b984' : '#ae8050';
  const enamel = hit > .055 ? '#9bbeb0' : '#517872';

  ctx.save();
  ctx.strokeStyle = '#333d39';
  ctx.lineWidth = .85;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Pistões e botas de ferro apoiam o peso antes da pancada.
  for (const side of [1, -1]) {
    ctx.save();
    ctx.translate(side * (7.5 + brace * 1.3) + stride * side * 2.4, -Math.max(0, stride * side) * 3);
    paint(ctx, 'M-4-2h7l2 5 2 2-1 4H-6V5l2-2Z', side > 0 ? '#4c625e' : '#647a70');
    paint(ctx, 'M-3-1h2v5h-2Z M-5 5H5L6 7H-5Z', '#a2a996', false);
    paint(ctx, 'M-5 7H6v2H-5Z', '#453f33', false);
    ctx.restore();
  }

  ctx.translate(stride * .9 - brace * 1.5 + followThrough * 4, breath + brace * 2 + followThrough * 2);
  ctx.rotate(stride * .045 - brace * .09 + followThrough * .24);

  for (let i=0; i<3; i++) {
    const u = (Math.abs(time)*.86+i/3)%1;
    ctx.save();
    ctx.globalAlpha *= .37*Math.sin(u*Math.PI);
    oval(ctx,-7-u*6,-33-u*11,1+u*2.6,1+u*2.3,'#fff1c6');
    ctx.restore();
  }
  // Silhueta de guindaste naval, com chapas de cobre e juntas aparentes.
  paint(ctx, 'M9-17 15-19 20-15 20-8 16-4 11-7Z', '#585a49');
  paint(ctx, 'M17-10 22-9 25-4 22 1 17 2 14-3Z', '#5d7771');
  paint(ctx, 'M-10-17-5-22H9l6 6 1 10-7 8H-7l-7-6Z', '#3e5250');
  paint(ctx, 'M-10-17-4-20H8l5 5-2 6H-9l-2-4Z', enamel);
  paint(ctx, 'M-12-10h3l2 11h-4l-3-5Zm24-1 3-1 1 6-5 6H8Z', brass);
  paint(ctx, 'M-7-7H9L7 0H-6Z', '#88694a');
  paint(ctx, 'M-5-5h9M-4-3h7M-3-1h5', 'transparent');

  // Farol no peito e visor sob o capacete rebitado.
  paint(ctx, 'M-1-17 6-17 9-13 6-8h-7l-3-5Z', brass);
  paint(ctx, 'M0-15h5l2 2-2 3H0l-2-3Z', brace > .35 ? '#ffe09b' : '#a7dbbd');
  paint(ctx, 'M0-14h4l1 1-1 1H0Z', '#fff3ca', false);
  paint(ctx, 'M-5-21-3-28l5-4 8 1 5 6-1 5-4 3H0Z', brass);
  paint(ctx, 'M-2-27 2-30l7 1 4 4-4-1-5 2-5 1Z', '#d2ab73', false);
  paint(ctx, 'M0-24 6-25 14-24l-1 4-7 1-5-1Z', '#343f3c');
  paint(ctx, 'M3-22 7-23l5 1-1 1-4 1-4-1Z', brace > .35 ? '#ffcc7c' : '#a9e3c9', false);
  paint(ctx, 'M-5-25-8-28v-4l2-1 2 2-1 3 3 3Z', '#687e70');

  glint(ctx,3,-13,1.55 + Math.sin(time*3)*.68 + brace*2);
  paint(ctx,'M-3 -28L0 -30 3 -28 0 -26Z M11 -27L12 -26 10 -26Z','#fff1c4',false);
  ctx.translate(-11, -15);
  ctx.rotate(-stride * .14 + brace * 1.28 + strike / .22 * 1.28 - followThrough * 2.1);
  paint(ctx, 'M-6-5 1-8 7-4v6L3 6H-5l-4-5Z', enamel);
  paint(ctx, 'M-7-4-1-7 5-5 2-2-4 0Z', '#89a497', false);
  paint(ctx, 'M-6 1h2v2h-2zm7-6h2v2H1z', '#e3b679', false);
  paint(ctx, 'M-4 5 3 4l3 6v8l-4 3h-8l-4-4V9Z', '#47645e');
  paint(ctx, 'M-8 9-3 6 3 8 5 12-8 14Z', brass);
  paint(ctx, 'M-9 14 5 12v5l-4 3h-7l-3-4Z', enamel);
  paint(ctx,'M-4 -5L1 -5 3 -2 0 1 -4 0Z','#9a5d3f');
  paint(ctx,'M-2 -4L1 -4 0 -1 -2 -2Z','#fcd991',false);
  paint(ctx, 'M-6 15l1 4m3-4 1 4m3-5v4', 'transparent');
  ctx.restore();
}
