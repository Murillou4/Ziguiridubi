import type { IslandDef } from '../domain/types.ts';
import { line, paint } from './illustration.ts';

type Ctx = CanvasRenderingContext2D;
type Wash = { path: Path2D; color: string };
const layers = new WeakMap<IslandDef, Wash[]>();

// Short strokes grouped by pigment. Build once, including when zoom bypasses the raster cache.
function brushwork(land: IslandDef): Wash[] {
  let seed = land.w * 217 + land.h;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cold = land.id === 'west_crystal' || land.id === 'ether_frontier';
  const colors = cold
    ? ['#29375435', '#b4e6ec27', '#cbebec62', '#312e573c']
    : ['#234d4130', '#fff19624', '#ffe8a961', '#1f544244'];
  const washes = colors.map(color => ({ color, path: new Path2D() }));
  const left = land.x - land.w / 2,
    top = land.y - land.h / 2;
  for (let i = 0; i < (land.w * land.h) / 3000; i++) {
    const x = left + rand() * land.w,
      y = top + rand() * land.h;
    for (let j = 0; j < 7; j++) {
      const px = x + rand() * 56 - 28,
        py = y + rand() * 26 - 13;
      const l = (j < 2 ? 7 : 1.4) * (1 + rand() * 2);
      const path = washes[j < 2 ? i % 2 : 2 + ((i + j) % 2)].path;
      path.moveTo(px, py);
      path.lineTo(px + l * 0.32, py - (j < 2 ? 3 : 1.6));
      path.lineTo(px + l, py - 0.5);
      path.lineTo(px + l * 0.5, py + 0.6);
      path.closePath();
    }
  }
  // Tufts along the lip, with spaces for the bridge approaches.
  for (let i = 0; i < 4; i++) {
    const length = i % 2 ? land.h : land.w;
    for (let t = 24; t < length - 24; t += rand() * 12 + 3) {
      if (Math.abs(t - length / 2) < 47) continue;
      const depth = rand() * 12,
        height = 3 + rand() * 9;
      const x = left + (i % 2 ? (i === 1 ? depth : land.w - depth) : t);
      const y = top + (i % 2 ? t : i === 2 ? land.h - depth : depth);
      const { path } = washes[rand() > 0.4 ? 3 : 2];
      path.moveTo(x - 5, y);
      path.lineTo(x - 7, y - height * 0.58);
      path.lineTo(x - 2, y - 2);
      path.lineTo(x, y - height);
      path.lineTo(x + 1, y - 2);
      path.lineTo(x + 6, y - height * 0.8);
      path.lineTo(x + 3, y + 1);
    }
  }
  return washes;
}

export function drawBrushwork(ctx: Ctx, land: IslandDef): void {
  let strokes = layers.get(land);
  if (!strokes) layers.set(land, (strokes = brushwork(land)));
  for (const { path, color } of strokes) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
}

export function meadowPatch(x: number, y: number, rx: number, ry: number): Path2D {
  const path = new Path2D();
  for (let i = 0; i < 23; i++) {
    const a = (i * Math.PI * 2) / 23;
    const r = 0.84 + Math.sin(x + a * 3) * 0.13 + Math.cos(a * 7 + y) * 0.09;
    path.lineTo(x + rx * (Math.cos(a) * r + Math.sin(a) * 0.3), y + ry * Math.sin(a) * r);
  }
  path.closePath();
  return path;
}

const plazaLayers: Wash[] = [];
function pavePlaza(): void {
  const paths = ['#916b4c88', '#c59f70', '#ddbc89', '#edd3a0', '#fff0bf88', '#79563333'].map(color => {
    const path = new Path2D();
    plazaLayers.push({ path, color });
    return path;
  });
  // Hand-cut voussoirs around the compass and the two shopfronts.
  for (const [radius, width, count] of [
    [166, 16, 43],
    [56, 11, 20]
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      if (radius > 100 && (Math.abs(Math.sin(a)) < 0.22 || Math.abs(Math.cos(a)) < 0.18)) continue;
      const edge = radius + Math.sin(i * 19) * 2.5;
      for (let layer = 0; layer < 3; layer++) {
        const p = paths[layer === 0 ? 0 : layer === 1 ? 1 + ((i * 17) % 3) : 4];
        const point = (r: number, t: number) =>
          p.lineTo(Math.cos(a + t / count) * r, Math.sin(a + t / count) * r * 0.59 + (layer ? 0 : 2));
        p.moveTo(Math.cos(a - 2.6 / count) * edge, Math.sin(a - 2.6 / count) * edge * 0.59 + (layer ? 0 : 2));
        point(edge + 1, 1.7);
        point(edge - 3, 2.84);
        point(edge - width, 2.47);
        point(edge - width, -1.85);
        point(edge - width + 3, -2.73);
        p.closePath();
        if (i % 4 && layer === 1) break;
      }
    }
  }
  for (let i = 1; i < 330; i++) {
    const r = 33 + ((i * 37) % 149);
    const x = Math.cos(i * 2.4) * r,
      y = Math.sin(i * 2.4) * r * 0.58;
    const p = paths[(i % 2) + 4];
    p.moveTo(x, y);
    p.lineTo(x + 1, y - 1.4);
    p.lineTo(x + 3 + (i % 6), y - 0.4);
    p.lineTo(x + 2, y + 0.8);
  }
}

export function drawPlaza(ctx: Ctx): void {
  ctx.save();
  ctx.lineJoin = 'round';
  const road =
    'M-510 2Q-308 -22 -155 8T177 2Q306 -15 511 0 M0 -331Q-30 -230 1 -99L0 72Q-18 164 0 211M-256 219Q-134 180 0 211Q118 232 242 219M0 211Q32 303 90 377';
  line(ctx, road, '#baac7191', 46);
  line(ctx, road, '#d0ad74ac', 34);
  line(ctx, road, '#eed19850', 23);
  const square =
    'M-179 24L-192 9 -174 -22 -170 -48 -146 -56 -120 -82 -77 -83 -58 -99 -15 -103 15 -98 67 -102 93 -79 113 -78 154 -59 179 -27 172 -5 187 11 164 46 133 57 109 83 52 90 19 106 -36 101 -53 92 -100 87 -118 72 -161 54Z';
  line(ctx, square, '#9c965cb0', 15);
  paint(ctx, square, '#cfae7a', false);
  paint(ctx, 'M-157 14L-135 -36 -77 -65 -4 -78 81 -68 140 -34 151 20 99 52 48 57 -16 84 -97 57Z', '#dab882', false);
  if (!plazaLayers.length) pavePlaza();
  for (const { path, color } of plazaLayers) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
  ctx.scale(1, 0.59);
  line(ctx, 'M-40 0A40 40 0 1 1 40 0A40 40 0 1 1 -40 0M-35 0A35 35 0 1 1 35 0A35 35 0 1 1 -35 0', '#a17b53', 1.6);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    paint(ctx, 'M0 0L-23 -23 -6 -11 0 -43 7 -6Z', '#a97e51', false);
    paint(ctx, 'M0 0V-43L7 -6Z', '#f4db9e', false);
  }
  ctx.restore();
}
