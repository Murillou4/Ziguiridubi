import { DRONE_STATION_POSITION } from '../config/buildings.ts';
import { DRONE_SURVEYS, DRONE_SURVEY_IDS } from '../config/droneFleet.ts';
import type { GameState } from '../domain/types.ts';
import type { ViewRect } from './world-terrain.ts';

function nearView(view: ViewRect, x: number, y: number): boolean {
  return x > view.x0 - 70 && x < view.x1 + 70 && y > view.y0 - 70 && y < view.y1 + 70;
}

export function renderDroneSurveys(ctx: CanvasRenderingContext2D, state: GameState, view: ViewRect, time: number): void {
  const { active, elapsed, discoveries } = state.droneFleet.explorer;
  for (const id of DRONE_SURVEY_IDS) {
    if (discoveries[id] !== 'found') continue;
    const site = DRONE_SURVEYS[id];
    if (!state.builds[site.bridge]?.built || !nearView(view, site.x, site.y)) continue;
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.fillStyle = '#b38955';
    ctx.strokeStyle = '#453528';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-14, -12, 28, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0c184';
    ctx.fillRect(-12, -9, 24, 3);
    ctx.fillStyle = '#624935';
    ctx.fillRect(-2, -7, 4, 7);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3a3025';
    ctx.beginPath();
    ctx.roundRect(-29, -34, 58, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#f0d6af';
    ctx.fillText('Depósito', 0, -23);
    ctx.restore();
  }

  if (!active) return;
  const site = DRONE_SURVEYS[active];
  const half = site.duration / 2;
  const t = Math.min(1, elapsed < half ? elapsed / half : (site.duration - elapsed) / half);
  const home = DRONE_STATION_POSITION;
  const x = home.x + (site.x - home.x) * t;
  const y = home.y + (site.y - home.y) * t - Math.sin(Math.PI * t) * 38;
  if (!nearView(view, x, y)) return;
  ctx.save();
  ctx.translate(x, y - 23 + Math.sin(time * 4) * 2);
  ctx.strokeStyle = '#534331';
  ctx.lineWidth = 1.6;
  ctx.fillStyle = '#b68d50';
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a8c3ae';
  ctx.beginPath();
  ctx.arc(8, -1, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#d7b779';
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -13);
  ctx.moveTo(-17, -13);
  ctx.lineTo(17, -13);
  ctx.stroke();
  ctx.restore();
}
