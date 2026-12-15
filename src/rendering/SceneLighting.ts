import type { IslandLighting } from '../core/GameClock.ts';
import { getLightOccluders, type LightOccluder } from '../gameplay/world-collision.ts';
import type { GameState, ResourceNode } from '../domain/types.ts';
import type { PlayerLanternLight } from './player-lantern.ts';
import type { ViewRect } from './world-terrain.ts';

export const LANTERN_RANGE = 156;
const TAU = Math.PI * 2;
const RAY_COUNT = 96;
const EDGE_OFFSET = .0003;
const BASE_RAYS = Array.from({ length: RAY_COUNT }, (_, i) => i * TAU / RAY_COUNT - Math.PI);
const LIGHT_BLUR_PADDING = 10;

/** A primeira base atingida recebe luz. A sombra começa depois dela. */
export function lanternRayDistance(
  x: number, y: number, dx: number, dy: number, range: number, blockers: readonly LightOccluder[]
): number {
  let nearest = range;
  let litDistance = range;
  for (const blocker of blockers) {
    const ox = (x - blocker.x) / blocker.rx;
    const oy = (y - blocker.y) / blocker.ry;
    const vx = dx / blocker.rx;
    const vy = dy / blocker.ry;
    let entry: number;
    let exit: number;
    if (blocker.rectangular) {
      const ax = Math.abs(vx) < 1e-10 ? 1e-10 : vx;
      const ay = Math.abs(vy) < 1e-10 ? 1e-10 : vy;
      const x0 = (-1 - ox) / ax;
      const x1 = (1 - ox) / ax;
      const y0 = (-1 - oy) / ay;
      const y1 = (1 - oy) / ay;
      entry = Math.max(Math.min(x0, x1), Math.min(y0, y1));
      exit = Math.min(Math.max(x0, x1), Math.max(y0, y1));
    } else {
      const a = vx * vx + vy * vy;
      const b = ox * vx + oy * vy;
      const c = ox * ox + oy * oy - 1;
      const discriminant = b * b - a * c;
      if (discriminant <= 0) continue;
      const root = Math.sqrt(discriminant);
      entry = (-b - root) / a;
      exit = (-b + root) / a;
    }
    if (entry > .001 && entry < nearest && exit >= entry) {
      nearest = entry;
      litDistance = Math.min(range, exit);
    }
  }
  return litDistance;
}

function lanternVisibility(x: number, y: number, blockers: readonly LightOccluder[]): Path2D {
  const angles = [...BASE_RAYS];
  const addEdge = (pointX: number, pointY: number) => {
    const angle = Math.atan2(pointY - y, pointX - x);
    for (const offset of [-EDGE_OFFSET, EDGE_OFFSET]) {
      angles.push(((angle + offset + Math.PI + TAU) % TAU) - Math.PI);
    }
  };
  for (const blocker of blockers) {
    const { x: bx, y: by, rx, ry } = blocker;
    if (blocker.rectangular) {
      addEdge(bx - rx, by - ry);
      addEdge(bx + rx, by - ry);
      addEdge(bx + rx, by + ry);
      addEdge(bx - rx, by + ry);
    } else {
      const ox = (x - bx) / rx;
      const oy = (y - by) / ry;
      const distance = Math.hypot(ox, oy);
      if (distance <= 1) continue;
      const bearing = Math.atan2(oy, ox);
      const tangent = Math.acos(1 / distance);
      addEdge(bx + rx * Math.cos(bearing - tangent), by + ry * Math.sin(bearing - tangent));
      addEdge(bx + rx * Math.cos(bearing + tangent), by + ry * Math.sin(bearing + tangent));
    }
  }
  angles.sort((a, b) => a - b);
  const path = new Path2D();
  for (const angle of angles) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const distance = lanternRayDistance(x, y, dx, dy, LANTERN_RANGE, blockers);
    path.lineTo(x + dx * distance, y + dy * distance);
  }
  path.closePath();
  return path;
}

export class SceneLighting {
  private readonly mask = document.createElement('canvas');
  private readonly maskContext = this.mask.getContext('2d')!;

  render(
    ctx: CanvasRenderingContext2D, view: ViewRect, lighting: IslandLighting,
    lantern: PlayerLanternLight | undefined, state: GameState, nodes: readonly ResourceNode[]
  ): void {
    if (lighting.tintAlpha <= .005) return;

    const world = ctx.getTransform();
    const { width, height } = ctx.canvas;
    const radius = (LANTERN_RANGE + LIGHT_BLUR_PADDING) * world.a;
    if (!lantern || lantern.x + radius <= 0 || lantern.y + radius <= 0 ||
      lantern.x - radius >= width || lantern.y - radius >= height) {
      ctx.save();
      ctx.globalAlpha = lighting.tintAlpha;
      ctx.fillStyle = lighting.tintColor;
      ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
      ctx.restore();
      return;
    }

    const x = (lantern.x - world.e) / world.a;
    const y = (lantern.y - world.f) / world.d;
    const blockers = getLightOccluders(state, nodes, x, y, LANTERN_RANGE);
    const visibility = lanternVisibility(x, y, blockers);
    const left = Math.max(0, Math.floor(lantern.x - radius));
    const top = Math.max(0, Math.floor(lantern.y - radius));
    const spanX = Math.min(width, Math.ceil(lantern.x + radius)) - left;
    const spanY = Math.min(height, Math.ceil(lantern.y + radius)) - top;
    const resolution = Math.min(.5, 800 / width, 600 / height);
    const maskWidth = Math.ceil(spanX * resolution);
    const maskHeight = Math.ceil(spanY * resolution);
    // The sampler needs a one-pixel tint gutter on each edge of the cropped mask.
    const bufferedWidth = maskWidth + 2;
    const bufferedHeight = maskHeight + 2;
    if (this.mask.width < bufferedWidth) this.mask.width = Math.ceil(bufferedWidth / 64) * 64;
    if (this.mask.height < bufferedHeight) this.mask.height = Math.ceil(bufferedHeight / 64) * 64;

    const mask = this.maskContext;
    mask.setTransform(1, 0, 0, 1, 0, 0);
    mask.clearRect(0, 0, bufferedWidth, bufferedHeight);
    mask.save();
    mask.globalAlpha = lighting.tintAlpha;
    mask.fillStyle = lighting.tintColor;
    mask.fillRect(0, 0, bufferedWidth, bufferedHeight);
    mask.globalAlpha = lantern.intensity;
    mask.globalCompositeOperation = 'destination-out';
    const ratioX = maskWidth / spanX;
    const ratioY = maskHeight / spanY;
    mask.setTransform(world.a * ratioX, 0, 0, world.d * ratioY,
      (world.e - left) * ratioX + 1, (world.f - top) * ratioY + 1);
    const exposure = mask.createRadialGradient(x, y, 0, x, y, LANTERN_RANGE);
    exposure.addColorStop(0, 'rgba(0,0,0,1)');
    exposure.addColorStop(.18, 'rgba(0,0,0,.92)');
    exposure.addColorStop(.43, 'rgba(0,0,0,.67)');
    exposure.addColorStop(.72, 'rgba(0,0,0,.28)');
    exposure.addColorStop(1, 'rgba(0,0,0,0)');
    mask.fillStyle = exposure;
    mask.filter = `blur(${Math.max(.6, world.a * ratioX * 1.35)}px)`;
    mask.fill(visibility);
    mask.restore();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = lighting.tintColor;
    ctx.globalAlpha = lighting.tintAlpha;
    const right = left + spanX;
    const bottom = top + spanY;
    ctx.fillRect(0, 0, width, top);
    ctx.fillRect(0, bottom, width, height - bottom);
    ctx.fillRect(0, top, left, spanY);
    ctx.fillRect(right, top, width - right, spanY);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.mask, 1, 1, maskWidth, maskHeight, left, top, spanX, spanY);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = lantern.intensity;
    const warmth = ctx.createRadialGradient(x, y, 0, x, y, LANTERN_RANGE);
    warmth.addColorStop(0, 'rgba(255,213,122,.39)');
    warmth.addColorStop(.11, 'rgba(255,187,90,.20)');
    warmth.addColorStop(.28, 'rgba(255,164,78,.105)');
    warmth.addColorStop(.64, 'rgba(255,157,68,.035)');
    warmth.addColorStop(1, 'rgba(255,131,48,0)');
    ctx.fillStyle = warmth;
    ctx.fill(visibility);
    ctx.restore();
  }
}
