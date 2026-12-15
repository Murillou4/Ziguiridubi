import { paintAirship } from '../rendering/airship-art.ts';
import { paintDronePortrait } from '../rendering/DroneRenderer.ts';
import { paint, glint, line } from '../rendering/illustration.ts';

function drawCoinPouch(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#503728';
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  paint(ctx, 'M45 35 29 17 44 12 55 17 67 12 79 18 67 35C78 44 89 53 89 67Q89 84 58 84T24 69C23 54 35 44 45 35Z', '#b7784c');
  paint(ctx, 'M27 69Q47 79 58 58L60 35Q83 50 88 65 92 82 58 83 30 83 27 69Z', '#895336', false);
  paint(ctx, 'M43 34Q57 38 71 33L72 40Q54 46 42 41ZM69 37l12 10-3 5-13-11Z', '#e3bd7e');
  glint(ctx,54,59,15,'#f9d590');
  line(ctx,'M40 49Q32 57 35 66','#f5be79',3);
  ctx.strokeStyle='#503728';
  paint(ctx, 'M102 64h15v15q-7 11-22 4l-1-14z', '#bd823b');
  paint(ctx, 'M116 64a12 8 0 1 1-24 0 12 8 0 1 1 24 0Z', '#f4cb76');
  paint(ctx, 'M89 67a14 12 0 1 1 0 24 14 12 0 1 1 0-24Z', '#ad7132');
  paint(ctx, 'M89 67a12 10 0 1 1 0 20 12 10 0 1 1 0-20Z', '#f1c873');
}

function drawCarpentrySaw(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#46352b';
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  paint(ctx, 'M13 65 89 51 116 64v13L40 91 13 78Z', '#99643f');
  paint(ctx, 'M13 65 89 51 116 64 40 80Z', '#deb27a');
  paint(ctx, 'M40 80v11m13-6 49-9M37 72l42-9', 'transparent');
  paint(ctx, 'M16 58 84 29 95 42 88 49l-10-1-4 7-9-2-4 7-9-2-4 7-9-2-4 7-8-1-5 5Z', '#a0a8a2');
  paint(ctx, 'M19 58 84 30 88 34 22 62Z', '#e2e0c8', false);
  paint(ctx, 'M76 27 101 13Q108 9 113 16l5 12q2 6-4 10l-24 12-5-9 19-12-3-6-20 10Z', '#ad6646');
  paint(ctx,'M41 50L53 46 49 56 38 59Z','#fff1c8',false);
  paint(ctx, 'M81 25 102 14q5-3 8 1l2 4-10 1-19 10Z', '#d79059', false);
}

function drawMap(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#574031';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  paint(ctx, 'M14 26 42 17 76 26 108 15 111 72 78 83 45 73 18 82Z', '#c89b63');
  paint(ctx, 'M16 21 44 13 77 22 110 12 111 67 78 79 45 69 18 78Z', '#e6c48c');
  paint(ctx, 'M44 15 77 24 77 77 45 68Z', '#d4ac72', false);
  paint(ctx, 'M21 49 32 35 39 50 30 48Z M82 48 94 31 106 45 95 43Z', '#77845c', false);
  glint(ctx,59,36,10,'#7c4a36');
  ctx.strokeStyle = '#a35e47';
  ctx.lineWidth = 3.8;
  ctx.setLineDash([5, 5]);
  paint(ctx, 'M28 65 Q42 41 58 53 T96 52', 'transparent');
  ctx.setLineDash([]);
  paint(ctx, 'M93 45 103 55 M93 55 103 45', 'transparent');
}

function drawTools(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#4a372c';
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  paint(ctx, 'M32 13 102 73 94 85 24 23Z', '#ae7547');
  paint(ctx, 'M16 30Q41 6 64 14L58 24Q40 23 22 41Z', '#aeb3a1');
  paint(ctx, 'M19 30Q39 10 61 15L59 19Q38 16 24 34Z', '#dfddbf', false);
  paint(ctx, 'M90 19 100 30 46 85 35 77Z', '#c18b56');
  paint(ctx, 'M40 77 88 28 91 31 45 80Z', '#ecc693', false);
  paint(ctx, 'M76 10 112 37 96 56 76 39 76 30 65 22Z', '#abb6af');
  paint(ctx,'M42 63L49 55 55 62 50 70Z','#c48442',false);
  paint(ctx, 'M68 22 77 12 109 37 104 43Z', '#d9e2d5', false);
}

const dockArt: Record<string, (ctx: CanvasRenderingContext2D) => void> = {
  market: drawCoinPouch,
  workshop: drawCarpentrySaw,
  projects: drawMap,
  airship: ctx => {
    ctx.translate(71, 61);
    ctx.scale(.9,.9);
    paintAirship(ctx, 0);
  },
  drone: ctx => {
    ctx.translate(66, 58);
    ctx.scale(2.2, 2.2);
    paintDronePortrait(ctx);
  },
  tools: drawTools
};

export function renderDockArt(): void {
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('[data-dock-art]')) {
    const ctx = canvas.getContext('2d');
    const draw = dockArt[canvas.dataset.dockArt!];
    if (!ctx || !draw) continue;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    draw(ctx);
    ctx.restore();
  }
}
