import { ENDGAME_OBJECTIVES } from '../config/endgameObjectives.ts';
import { endgameUnlocked, isEndgameSiteAvailable } from '../domain/Endgame.ts';
import type { GameState } from '../domain/types.ts';
import type { ViewRect } from './world-terrain.ts';

const sites = Object.values(ENDGAME_OBJECTIVES);
const brass = '#d0a36c';
const dark = '#553d32';
const stone = '#8f888c';

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function observatory(ctx: CanvasRenderingContext2D, progress: number): void {
  ellipse(ctx, 0, 0, 37, 13, '#514a5e');
  box(ctx, -25, -9, 50, 10, stone);
  if (progress === 0) {
    box(ctx, -21, -27, 13, 18, '#69627a');
    box(ctx, 6, -18, 16, 9, '#b9abb6');
    box(ctx, -10, -14, 8, 5, brass);
    return;
  }
  box(ctx, -23, -28, 46, 20, '#a09aa8');
  ellipse(ctx, 0, -28, 24, 18, '#736080');
  box(ctx, -23, -30, 46, 4, brass);
  box(ctx, -9, -20, 18, 12, dark);
  if (progress >= 2) {
    ctx.save();
    ctx.translate(7, -38);
    ctx.rotate(-0.48);
    box(ctx, -10, -5, 27, 10, brass);
    box(ctx, 16, -8, 6, 16, '#ae7a54');
    ellipse(ctx, 22, 0, 4, 6, '#e9aedf');
    ctx.restore();
    ellipse(ctx, 0, -14, 5, 6, '#f9d4a2');
  }
}

function garden(ctx: CanvasRenderingContext2D, progress: number): void {
  ellipse(ctx, 0, 0, 46, 17, '#3c5647');
  [-23, 23].forEach((x, plot) => {
    ellipse(ctx, x, -1, 19, 11, progress > 0 ? '#a47e52' : '#776c49');
    ellipse(ctx, x, -3, 15, 8, '#62523c');
    if (progress <= plot + 1) return;
    for (let sprout = 0; sprout < 3; sprout++) {
      const px = x - 9 + sprout * 9;
      const y = -7 - (sprout % 2) * 4;
      box(ctx, px, y, 2, 10, '#8caa70');
      ellipse(ctx, px + 1, y, 4, 3, plot ? '#e2b569' : '#d6969f');
    }
  });
  if (progress >= 3) box(ctx, -4, -8, 8, 10, '#b5996b');
}

function relay(ctx: CanvasRenderingContext2D, progress: number): void {
  ellipse(ctx, 0, 0, 33, 12, '#4d5046');
  box(ctx, -22, -15, 44, 15, dark);
  box(ctx, -19, -19, 38, 5, brass);
  box(ctx, -3, progress > 0 ? -46 : -27, 6, progress > 0 ? 27 : 8, '#867e71');
  if (progress > 0) {
    ellipse(ctx, 0, -45, 16, 7, '#b3ac93');
    ellipse(ctx, 0, -48, 10, 4, '#4d5b54');
  }
  if (progress > 1) ellipse(ctx, 0, -10, 6, 5, progress > 2 ? '#d2e697' : brass);
  if (progress >= 3) {
    ctx.strokeStyle = '#d2dba0';
    ctx.lineWidth = 1.4;
    for (const radius of [10, 16]) {
      ctx.beginPath();
      ctx.arc(0, -48, radius, -2.3, -0.84);
      ctx.stroke();
    }
  }
}

const drawSite = { observatory, dockGarden: garden, signalRelay: relay };

export function renderEndgameSites(
  ctx: CanvasRenderingContext2D, state: GameState, view: ViewRect, playerDepth: number, foreground: boolean
): void {
  if (!endgameUnlocked(state)) return;
  for (const site of sites) {
    const { x, y, id } = site;
    if ((y > playerDepth) !== foreground) continue;
    if (x < view.x0 - 82 || x > view.x1 + 82 || y < view.y0 - 30 || y > view.y1 + 120) continue;
    if (!isEndgameSiteAvailable(state, site)) continue;
    ctx.save();
    ctx.translate(x, y);
    drawSite[id](ctx, state.endgame.progress[id]);
    const labelY = id === 'dockGarden' ? -38 : -76;
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const width = ctx.measureText(site.name).width + 15;
    ctx.fillStyle = '#403127';
    ctx.strokeStyle = state.endgame.tracked === id ? '#e4b970' : '#a07757';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-width / 2, labelY, width, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2dec1';
    ctx.fillText(site.name, 0, labelY + 12);
    ctx.restore();
  }
}
