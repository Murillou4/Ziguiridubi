import { paint, line, oval, glint } from './illustration.ts';
import { DRONE_STATION_POSITION } from '../config/buildings.ts';
import { DRONE_SURVEYS, DRONE_SURVEY_IDS } from '../config/droneFleet.ts';
import type { GameState } from '../domain/types.ts';
import type { ViewRect } from './world-terrain.ts';

function nearView(view: ViewRect, x: number, y: number): boolean {
  return x > view.x0 - 70 && x < view.x1 + 70 && y > view.y0 - 70 && y < view.y1 + 70;
}

export function renderDroneSurveys(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: ViewRect,
  time: number
): void {
  const { active, elapsed, discoveries } = state.droneFleet.explorer;
  for (const id of DRONE_SURVEY_IDS) {
    if (discoveries[id] !== 'found') continue;
    const site = DRONE_SURVEYS[id];
    if (!state.builds[site.bridge]?.built || !nearView(view, site.x, site.y)) continue;
    ctx.save();
    ctx.translate(site.x, site.y);
    const band = id === 'dock' ? '#65aeac' : id === 'hill' ? '#ce744b' : '#b48ac9';
    oval(ctx, 1, 2, 19, 5, '#2923315a');
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#413032';
    ctx.lineWidth = 1.25;
    paint(ctx, 'M-15 -9H15V3H-15Z', '#995333');
    paint(ctx, 'M-16 -7Q-17 -17 -10 -17H11Q17 -17 16 -7Z', band);
    paint(ctx, 'M-14 -10Q-13 -16 -9 -15H11L13 -13H-8Z', '#fff0c17a', false);
    paint(ctx, 'M-11 -17H-8V2H-11Z M8 -17H11V2H8Z M-4 -10H4V-3H-4Z', '#ddac64');
    oval(ctx, 0, -7, 1.24, 1.84, '#492e26');
    glint(ctx, 9, -14, 3.4 * Math.max(0, Math.cos(time * 2 + site.x)) ** 3);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3a3025';
    ctx.beginPath();
    ctx.roundRect(-29, -39, 58, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#f0d6af';
    ctx.fillText('Depósito', 0, -28);
    ctx.restore();
  }

  if (!active) return;
  const site = DRONE_SURVEYS[active];
  const half = site.duration / 2;
  const leg = Math.max(0, Math.min(1, elapsed < half ? elapsed / half : (site.duration - elapsed) / half));
  const t = leg * leg * (3 - 2 * leg);
  const home = DRONE_STATION_POSITION;
  const x = home.x + (site.x - home.x) * t;
  const y = home.y + (site.y - home.y) * t - Math.sin(Math.PI * t) * 38;
  if (!nearView(view, x, y)) return;
  ctx.save();
  ctx.translate(x, y - 23 + Math.sin(time * 4) * 2);
  ctx.scale((site.x < home.x ? -1 : 1) * (elapsed < half ? 1 : -1), 1);
  ctx.rotate(0.08 * Math.sin(time * 3.1));
  ctx.strokeStyle = '#433831';
  ctx.lineWidth = 1.3;
  ctx.lineJoin = 'round';
  paint(ctx, 'M-9 3L-12 10H9L8 4Z M-1 -6V-15H1V-6Z', '#c3884d');
  paint(ctx, 'M-11 -7H6Q16 -6 16 0Q16 7 7 7H-10L-16 1Z', '#ad643c');
  paint(ctx, 'M-13 -3L-10 -6H6L10 -3Z', '#f6c77b', false);
  paint(ctx, 'M-12 -2H-5V3H-12Z', '#69453a');
  oval(ctx, 8, -0.5, 6, 5.5, '#483432');
  oval(ctx, 8, -0.5, 4.3, 4.1, '#6dc2be');
  glint(ctx, 7, -2, 2.6);
  line(ctx, 'M-6 6H3', '#ffd987', 1.1);
  oval(ctx, 0, -14, 20, 3.6, '#ffefbc40');
  oval(ctx, 0, -14, 2 + 17 * Math.abs(Math.cos(time * 25)), 1.45, '#ffe5a7');
  ctx.restore();
}
