import { paint, line, oval, glint } from './illustration.ts';
import { ENDGAME_OBJECTIVES } from '../config/endgameObjectives.ts';
import { endgameUnlocked, isEndgameSiteAvailable } from '../domain/Endgame.ts';
import type { GameState } from '../domain/types.ts';
import type { ViewRect } from './world-terrain.ts';

const sites = Object.values(ENDGAME_OBJECTIVES);
const brass = '#d0a36c';
const dark = '#553d32';
const stone = '#8f888c';

function observatory(ctx: CanvasRenderingContext2D, progress: number, time: number): void {
  oval(ctx, 1, 1, 36, 10, '#22264070');
  paint(ctx, 'M-29 1V-8L-21 -12H23L30 -8V1L23 5H-22Z', '#746577');
  paint(ctx, 'M-29 -7L-21 -12H23L30 -7 20 -3H-21Z', '#b7a4a0');
  if (progress === 0) {
    paint(ctx, 'M-22 -7V-24L-15 -29 -9 -23 -14 -17 -10 -8Z M5 -6L8 -15 19 -21 23 -7Z', stone);
    line(ctx, 'M-3 -7L-1 -20 4 -18M-22 -18L-15 -16', '#cfab72', 2);
    ctx.translate(1, -19);
    ctx.rotate(.14 * Math.sin(time * 2.6));
    paint(ctx, 'M0 0L9 3 6 6 9 8 1 6Z', '#a96054', false);
    return;
  }
  paint(ctx, 'M-23 -6V-29Q0 -39 23 -29V-6Z', '#a09499');
  paint(ctx, 'M-24 -26Q-22 -50 0 -50Q22 -49 24 -26Z', '#534860');
  paint(ctx, 'M-21 -30Q-18 -47 -1 -48L-9 -32Z', '#7c85a1', false);
  paint(ctx, 'M-25 -30H25V-25H-25Z M-25 -10H24V-6H-25Z', brass);
  paint(ctx, 'M-9 -4V-16Q0 -28 9 -16V-4Z', '#3e3850');
  line(ctx, 'M-18 -23V-11M17 -23V-11M-10 -31Q-10 -41 -1 -49L6 -32', '#f0c382', 1.5);
  if (progress === 1) {
    oval(ctx, 0, -12, 3, 3, '#ad8064');
    glint(ctx, 0, -12, 2 + Math.sin(time * 2.3));
  } else {
    ctx.save();
    ctx.translate(5, -39);
    ctx.rotate(-0.52 + 0.21 * Math.sin(time * 0.6));
    paint(ctx, 'M-10 -5L21 -7V7L-10 5Z', '#a77743');
    paint(ctx, 'M-7 -6H-3V6H-7Z M14 -8H22V8H14Z', brass);
    oval(ctx, 22, 0, 3.4, 6.7, '#8bdfdb');
    line(ctx, 'M-1 -3H13', '#ffe29a', 1.5);
    ctx.restore();
    glint(ctx, 0, -12, 5 + Math.sin(time * 2));
    for (let i = 0; i < 3; i++) glint(ctx, -25 + i * 9, -46 + Math.sin(time + i) * 6, 2.2);
  }
}

function garden(ctx: CanvasRenderingContext2D, progress: number, time: number): void {
  oval(ctx, 0, 0, 47, 15, '#213f3780');
  for (let plot = 0; plot < 2; plot++) {
    ctx.save();
    ctx.translate(plot ? 22 : -22, 0);
    paint(ctx, 'M-19 -4L-14 -11 13 -12 19 -5 16 7 -15 7Z', progress ? '#b68550' : '#716252');
    paint(ctx, 'M-16 -4L-12 -9 12 -10 16 -4 12 0 -12 0Z', '#523b30');
    line(ctx, 'M-12 3H12M-9 1V7M7 1V7', '#f5c283', 1.1);
    if (progress === 0) {
      ctx.translate(plot ? 12 : -12, -6);
      ctx.rotate(.1 * Math.cos(time * 2.3 + plot));
      line(ctx, 'M0 1Q-4 -1 -4 -8M0 1L1 -8M0 1Q1 -4 6 -6', '#b3a168', 1.5);
    } else {
      for (let j = -1; j <= 1; j++) {
        ctx.save();
        ctx.translate(j * 9, -3);
        ctx.rotate(0.14 * Math.sin(time * 2.3 + j + plot));
        paint(ctx, 'M0 0Q-8 -4 -6 -10L0 -6Q3 -11 7 -10Q6 -4 0 0Z', '#749751');
        if (progress > plot + 1) {
          line(ctx, 'M0 0Q-2 -6 1 -14', '#466241');
          paint(ctx, 'M0 -11Q-7 -12 -4 -17L-2 -16Q0 -22 3 -16Q8 -18 5 -12Z', plot ? '#ffc96b' : '#e99288');
          oval(ctx, 1, -15, 1.8, 1.8, '#fcf1bb');
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

function relay(ctx: CanvasRenderingContext2D, progress: number, time: number): void {
  oval(ctx, 0, 0, 34, 11, '#223a3c71');
  paint(ctx, 'M-24 3V-12L-18 -20H20L25 -13V3Z', '#6b614c');
  paint(ctx, 'M-25 -19H25V-14H-25Z M-21 -2H20V3H-21Z', brass);
  paint(ctx, 'M-16 -6L-12 -17H-5L-9 -6Z M9 -6L6 -17H13L16 -6Z', '#435e56');
  if (!progress) {
    paint(ctx, 'M-10 -19L-4 -31 2 -28 4 -34 11 -30 6 -19Z', stone);
    ctx.translate(9, -30);
    ctx.rotate(.12 * Math.cos(time * 2.1));
    line(ctx, 'M0 0Q7 1 8 9L7 13', '#533a34', 2);
    oval(ctx, 7, 13, 2.2, 1.75, brass);
    return;
  }
  paint(ctx, 'M-9 -18L-3 -42H4L9 -18Z', '#858879');
  line(ctx, 'M-4 -23L4 -30 -3 -35', '#483834', 1.8);
  ctx.save();
  ctx.translate(0, -41);
  ctx.rotate(0.27 * Math.sin(time * 1.3));
  paint(ctx, 'M-19 -8Q0 12 19 -8L13 2Q0 12 -13 2Z', '#b87d4b');
  oval(ctx, 0, -8, 19, 4.4, '#dfc38c');
  oval(ctx, 0, -9, 14, 2.2, '#59645b');
  line(ctx, 'M0 -7V-17', '#483834', 2);
  oval(ctx, 0, -17, 2.3, 2.3, progress >= 2 ? '#f2e787' : '#b48e62');
  if (progress >= 3)
    for (let i = 0; i < 2; i++) {
      const u = (time * 0.86 + i * 0.5) % 1;
      ctx.save();
      ctx.globalAlpha *= 1 - u;
      ctx.strokeStyle = '#ffefae';
      ctx.lineWidth = 1.55;
      ctx.beginPath();
      ctx.arc(0, -15, 6 + u * 14, -2.43, -0.71);
      ctx.stroke();
      ctx.restore();
    }
  ctx.restore();
  if (progress >= 2) glint(ctx, 0, -8, 4 + Math.sin(time * 3));
}

const drawSite = { observatory, dockGarden: garden, signalRelay: relay };

export function renderEndgameSites(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: ViewRect,
  playerDepth: number,
  foreground: boolean,
  time = 0
): void {
  if (!endgameUnlocked(state)) return;
  for (const site of sites) {
    const { x, y, id } = site;
    if (y > playerDepth !== foreground) continue;
    if (x < view.x0 - 82 || x > view.x1 + 82 || y < view.y0 - 30 || y > view.y1 + 120) continue;
    if (!isEndgameSiteAvailable(state, site)) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 1.3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = dark;
    // Keep the label anchored while loose parts of the site move.
    ctx.save();
    drawSite[id](ctx, state.endgame.progress[id], time);
    ctx.restore();
    const labelY = id === 'dockGarden' ? -49 : -93;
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
