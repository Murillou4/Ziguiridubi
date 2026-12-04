import { GameState, IslandDef, ResourceNode } from '../domain/types.ts';
import { createRandomCloudGeometry, type Cloud, type CloudPuff } from '../gameplay/WorldSystem.ts';
import { clamp } from '../core/MathUtils.ts';
import type { IslandLighting, SkyPalette } from '../core/GameClock.ts';
import { LIGHTNING_RADIUS } from '../config/defense.ts';
import type { StormStrike } from '../gameplay/StormDefenseSystem.ts';
import type { WeatherSnapshot } from '../core/RainCycle.ts';
import { drawIslandCliff, getIslandSurfacePath } from './world-landforms.ts';
import {
  drawIslandAmbient,
  drawIslandLanternGlow,
  drawIslandGround,
  drawIslandGroundFauna,
  drawIslandHangings,
  FocusPoint,
  ViewRect
} from './world-terrain.ts';

const TAU = Math.PI * 2;
const EMPTY_RESOURCES: readonly ResourceNode[] = [];
const PLAZA_EDGE = [[-184, 12], [-173, -51], [-126, -93], [-49, -110], [49, -102],
  [126, -83], [172, -43], [183, 9], [165, 54], [103, 90], [22, 109], [-64, 101], [-145, 67]];

function createPlazaPath(scale: number, offset: number): Path2D {
  const path = new Path2D();
  const last = PLAZA_EDGE[PLAZA_EDGE.length - 1];
  path.moveTo((last[0] + PLAZA_EDGE[0][0]) * scale / 2, (last[1] + PLAZA_EDGE[0][1]) * scale / 2 + offset);
  PLAZA_EDGE.forEach(([x, y], index) => {
    const [nextX, nextY] = PLAZA_EDGE[(index + 1) % PLAZA_EDGE.length];
    path.quadraticCurveTo(x * scale, y * scale + offset, (x + nextX) * scale / 2, (y + nextY) * scale / 2 + offset);
  });
  path.closePath();
  return path;
}

function fractional(value: number): number {
  return value - Math.floor(value);
}

type RgbTriplet = readonly [number, number, number];

interface CloudPalette {
  halo: string;
  shadow: string;
  body: string;
  highlight: string;
  alphaFactor: number;
}

const CLOUD_DAY_HALO: RgbTriplet = [216, 240, 254];
const CLOUD_DAY_SHADOW: RgbTriplet = [158, 200, 229];
const CLOUD_DAY_BODY: RgbTriplet = [238, 248, 255];
const CLOUD_DAY_HIGHLIGHT: RgbTriplet = [255, 252, 244];

const CLOUD_WARM_HALO: RgbTriplet = [246, 198, 174];
const CLOUD_WARM_SHADOW: RgbTriplet = [124, 134, 170];
const CLOUD_WARM_BODY: RgbTriplet = [248, 222, 202];
const CLOUD_WARM_HIGHLIGHT: RgbTriplet = [255, 234, 192];

const CLOUD_NIGHT_HALO: RgbTriplet = [74, 110, 148];
const CLOUD_NIGHT_SHADOW: RgbTriplet = [42, 66, 98];
const CLOUD_NIGHT_BODY: RgbTriplet = [106, 142, 180];
const CLOUD_NIGHT_HIGHLIGHT: RgbTriplet = [154, 186, 218];

function mixTriplet(a: RgbTriplet, b: RgbTriplet, t: number): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function toRgbCss(c: RgbTriplet): string {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
}

function resolveCloudPalette(sky?: SkyPalette, lighting?: IslandLighting): CloudPalette {
  const dayFactor = lighting ? clamp((lighting.daylight - 0.12) / 0.78, 0, 1) : 1;
  const warmthFactor = sky ? clamp((sky.horizonGlowAlpha - 0.18) / 0.26, 0, 1) : 0;

  const halo = mixTriplet(mixTriplet(CLOUD_NIGHT_HALO, CLOUD_DAY_HALO, dayFactor), CLOUD_WARM_HALO, warmthFactor);
  const shadow = mixTriplet(mixTriplet(CLOUD_NIGHT_SHADOW, CLOUD_DAY_SHADOW, dayFactor), CLOUD_WARM_SHADOW, warmthFactor);
  const body = mixTriplet(mixTriplet(CLOUD_NIGHT_BODY, CLOUD_DAY_BODY, dayFactor), CLOUD_WARM_BODY, warmthFactor);
  const highlight = mixTriplet(
    mixTriplet(CLOUD_NIGHT_HIGHLIGHT, CLOUD_DAY_HIGHLIGHT, dayFactor),
    CLOUD_WARM_HIGHLIGHT,
    warmthFactor
  );

  return {
    halo: toRgbCss(halo),
    shadow: toRgbCss(shadow),
    body: toRgbCss(body),
    highlight: toRgbCss(highlight),
    alphaFactor: 0.7 + 0.3 * dayFactor
  };
}

const DEFAULT_CLOUD_GEOMETRY = createRandomCloudGeometry(() => 0.2);

function createCloudLayerPath(
  puffs: readonly CloudPuff[],
  offsetX: number,
  offsetY: number,
  scaleRx: number,
  scaleRy: number,
  padRx: number = 0,
  padRy: number = 0
): Path2D {
  const path = new Path2D();
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    const cx = p.x + offsetX;
    const cy = p.y + offsetY;
    const rx = Math.max(1, p.rx * scaleRx + padRx);
    const ry = Math.max(1, p.ry * scaleRy + padRy);
    // Inicia cada subcaminho explicitamente para evitar linhas retas ligando os volumes.
    path.moveTo(cx + rx, cy);
    path.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    path.closePath();
  }
  return path;
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class WorldRenderer {
  private readonly cloudPaths = new WeakMap<readonly CloudPuff[], readonly Path2D[]>();
  private plazaPaths?: readonly Path2D[];
  private lastIslandScale = 0;
  private stars?: { width: number; height: number; layers: Path2D[] };

  renderSky(ctx: CanvasRenderingContext2D, w: number, h: number, sky?: SkyPalette): void {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, sky?.top ?? '#193547');
    bgGrad.addColorStop(0.5, sky?.mid ?? '#234a60');
    bgGrad.addColorStop(1, sky?.horizon ?? '#183344');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (!sky) return;
    ctx.save();
    if (sky.horizonGlowAlpha > 0) {
      const glow = ctx.createLinearGradient(0, h * 0.45, 0, h);
      glow.addColorStop(0, 'transparent');
      glow.addColorStop(1, sky.horizonGlow);
      ctx.globalAlpha = sky.horizonGlowAlpha;
      ctx.fillStyle = glow;
      ctx.fillRect(0, h * 0.45, w, h * 0.55);
    }
    if (sky.starAlpha > 0) {
      if (this.stars?.width !== w || this.stars.height !== h) {
        const layers = Array.from({ length: 5 }, () => new Path2D());
        for (let i = 0; i < 64; i++) {
          layers[i % 5].rect(w * ((i * 613 + 53) % 997) / 997,
            h * ((i * 197 + 97) % 991) / 991, i % 9 === 0 ? 2 : 1, 1);
        }
        this.stars = { width: w, height: h, layers };
      }
      ctx.fillStyle = '#fff4de';
      for (const [index, layer] of this.stars.layers.entries()) {
        ctx.globalAlpha = sky.starAlpha * (0.35 + index * 0.12);
        ctx.fill(layer);
      }
    }
    ctx.restore();
  }

  renderLightning(ctx: CanvasRenderingContext2D, w: number, h: number, weather: WeatherSnapshot): void {
    if (weather.flash <= 0.02) return;
    const x = w * weather.lightningX;
    const length = Math.min(h * 0.45, 320);
    ctx.save();
    ctx.strokeStyle = '#dde9ff';
    ctx.globalAlpha = weather.flash * 0.55;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - length * 0.12, length * 0.35);
    ctx.lineTo(x + length * 0.03, length * 0.51);
    ctx.lineTo(x - length * 0.12, length);
    ctx.moveTo(x + length * 0.03, length * 0.51);
    ctx.lineTo(x + length * 0.16, length * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  renderStormDischarge(ctx: CanvasRenderingContext2D, warning: StormStrike | null, discharge: StormStrike | null): void {
    ctx.save();
    if (warning) {
      ctx.beginPath();
      ctx.arc(warning.x, warning.y, LIGHTNING_RADIUS, 0, TAU);
      ctx.fillStyle = '#ffc47b30';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#ffd08c';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px system-ui';
      ctx.fillStyle = '#fff0be';
      ctx.fillText(`${Math.ceil(warning.remaining)} s`, warning.x, warning.y + 6);
    }
    if (discharge) {
      ctx.beginPath();
      ctx.moveTo(discharge.x + 24, discharge.y - 290);
      ctx.lineTo(discharge.x - 26, discharge.y - 177);
      ctx.lineTo(discharge.x + 12, discharge.y - 119);
      ctx.lineTo(discharge.x - 16, discharge.y - 67);
      ctx.lineTo(discharge.x, discharge.y);
      ctx.strokeStyle = discharge.redirected ? '#b4e7ef' : '#fff4b2';
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.min(1, discharge.remaining * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderRainSplashes(
    ctx: CanvasRenderingContext2D,
    islands: readonly IslandDef[],
    view: ViewRect,
    time: number,
    rain: number
  ): void {
    if (rain <= 0.005) return;
    ctx.save();
    ctx.strokeStyle = '#c6dfdf';
    ctx.lineWidth = 0.9;
    for (const island of islands) {
      const x0 = island.x - island.w / 2 + 14;
      const x1 = island.x + island.w / 2 - 14;
      const y0 = island.y - island.h / 2 + 14;
      const y1 = island.y + island.h / 2 - 14;
      if (x0 > view.x1 || x1 < view.x0 || y0 > view.y1 || y1 < view.y0) continue;
      for (let i = 0; i < 20 + rain * 72; i++) {
        const cycle = time * 0.86 + i * 0.618034;
        const age = fractional(cycle) * 3.4;
        if (age >= 1) continue;
        const seed = i + Math.floor(cycle) * 113 + island.x * 0.13 + island.y * 0.17;
        const x = x0 + fractional(seed * 0.754877) * (x1 - x0);
        const y = y0 + fractional(seed * 0.56984) * (y1 - y0);
        if (x < view.x0 - 10 || x > view.x1 + 10 || y < view.y0 - 10 || y > view.y1 + 10) continue;
        ctx.globalAlpha = rain * 0.42 * (1 - age);
        const radius = 1 + age * 6;
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * 0.42, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  renderRain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    weather: WeatherSnapshot,
    reducedMotion = false
  ): void {
    const rain = weather.intensity;
    if (rain <= 0.005) return;
    ctx.save();
    ctx.fillStyle = '#202e48';
    ctx.globalAlpha = 0.20 * rain;
    ctx.fillRect(0, 0, w, h);
    if (!reducedMotion && weather.flash > 0) {
      ctx.fillStyle = '#dce9ff';
      ctx.globalAlpha = 0.16 * weather.flash;
      ctx.fillRect(0, 0, w, h);
    }

    const dropCount = Math.ceil(clamp(w * h / 3900, 55, 460) * (reducedMotion ? .35 : 1));
    ctx.strokeStyle = '#cae2eb';
    for (let layer = 0; layer < 2; layer++) {
      const density = dropCount * (0.24 + 0.76 * rain) * (layer === 0 ? 0.72 : 0.28);
      const speed = layer === 0 ? 380 : 620;
      const length = (layer === 0 ? 8 : 14) + 9 * rain;
      ctx.globalAlpha = rain * (layer === 0 ? 0.33 : 0.49);
      ctx.lineWidth = layer === 0 ? 0.75 : 1.1;
      ctx.beginPath();
      for (let i = 0; i < density; i++) {
        const seed = i + layer * 191;
        const travel = time * (speed + (i % 7) * 19) / (h + 48) + seed * 0.754877;
        const y = fractional(travel) * (h + 48) - 24;
        const x = fractional(seed * 0.618034 + Math.floor(travel) * 0.337 - y * 0.16 / (w + 48)) * (w + 48) - 24;
        ctx.moveTo(x, y);
        ctx.lineTo(x - length * 0.16, y + length);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  renderClouds(
    ctx: CanvasRenderingContext2D,
    clouds: readonly Cloud[],
    worldTime: number = 0,
    view?: ViewRect,
    sky?: SkyPalette,
    lighting?: IslandLighting
  ): void {
    if (clouds.length === 0) return;
    const palette = resolveCloudPalette(sky, lighting);
    const baseAlpha = ctx.globalAlpha;

    for (const c of clouds) {
      const puffs = c.puffs ?? DEFAULT_CLOUD_GEOMETRY.puffs;
      const bobY = Math.sin(worldTime * 0.42 + (c.bobPhase ?? 0)) * (c.bobAmp ?? 3);
      const boundW = (c.halfWidth ?? 110) * c.scale + 24;
      const boundH = (c.halfHeight ?? 70) * c.scale + 24;

      if (
        view &&
        (c.x + boundW < view.x0 ||
          c.x - boundW > view.x1 ||
          c.y + bobY + boundH < view.y0 ||
          c.y + bobY - boundH > view.y1)
      ) {
        continue;
      }

      const effAlpha = clamp(c.alpha * palette.alphaFactor, 0, 1);
      let paths = this.cloudPaths.get(puffs);
      if (!paths) {
        paths = [
          createCloudLayerPath(puffs, 0, 1, 1, 1, 6, 5),
          createCloudLayerPath(puffs, 2.5, 5.5, 0.98, 0.94),
          createCloudLayerPath(puffs, 0, 0, 1, 1),
          createCloudLayerPath(puffs, -3.5, -4.5, 0.76, 0.72)
        ];
        this.cloudPaths.set(puffs, paths);
      }

      ctx.save();
      ctx.translate(c.x, c.y + bobY);
      ctx.scale(c.scale, c.scale);

      // 1. Halo atmosférico externo suave
      ctx.globalAlpha = baseAlpha * effAlpha * 0.28;
      ctx.fillStyle = palette.halo;
      ctx.fill(paths[0]);

      // 2. Base sombreada 2.5D (luz vinda do canto superior esquerdo)
      ctx.globalAlpha = baseAlpha * effAlpha * 0.72;
      ctx.fillStyle = palette.shadow;
      ctx.fill(paths[1]);

      // 3. Corpo principal da nuvem
      ctx.globalAlpha = baseAlpha * effAlpha;
      ctx.fillStyle = palette.body;
      ctx.fill(paths[2]);

      // 4. Realce superior iluminado pelo sol
      ctx.globalAlpha = baseAlpha * effAlpha * 0.65;
      ctx.fillStyle = palette.highlight;
      ctx.fill(paths[3]);

      ctx.restore();
    }
  }

  renderIslands(
    ctx: CanvasRenderingContext2D,
    islands: IslandDef[],
    state: GameState,
    worldTime: number = 0,
    view?: ViewRect,
    focus?: FocusPoint,
    lighting?: IslandLighting,
    nodes: readonly ResourceNode[] = EMPTY_RESOURCES,
    scale = 0
  ): void {
    const rasterScale = this.lastIslandScale === scale ? scale : 0;
    this.lastIslandScale = scale;
    islands.forEach(isl => {
      const left = isl.x - isl.w / 2;
      const top = isl.y - isl.h / 2;
      if (view && (left + isl.w < view.x0 || left > view.x1 || top + isl.h + 85 < view.y0 || top > view.y1)) return;
      const unlocked = isl.unlocked(state);
      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.45;
      drawIslandCliff(ctx, isl);

      // Raízes e trepadeiras balançando sob o penhasco.
      drawIslandHangings(ctx, isl, worldTime, view);

      ctx.fillStyle = isl.edgeColor;
      ctx.fill(getIslandSurfacePath(isl, true));

      ctx.fillStyle = isl.topColor;
      ctx.fill(getIslandSurfacePath(isl));

      drawIslandGround(ctx, isl, worldTime, view, focus, lighting, nodes, rasterScale);

      if (isl.id === 'hub') {
        // Praça de terra batida, com borda irregular e pedras discretas.
        const plaza = this.plazaPaths ??= [createPlazaPath(1.08, 6), createPlazaPath(1.015, 4), createPlazaPath(.99, 0)];
        ctx.fillStyle = '#668b59';
        ctx.fill(plaza[0]);
        ctx.fillStyle = '#9e906b';
        ctx.fill(plaza[1]);
        ctx.fillStyle = '#b8a880';
        ctx.fill(plaza[2]);

        // Lajes e pequenas marcas criam textura sem obstruir a circulação.
        const stones = [[-145, -34, 15, 8], [-121, 43, 18, 9], [-70, 69, 14, 7],
          [-22, 79, 19, 9], [35, 74, 15, 7], [93, 60, 20, 9],
          [139, 23, 14, 8], [129, -65, 16, 8], [55, -83, 17, 7],
          [-26, -81, 14, 7], [-105, -67, 17, 8]];
        for (const [sx, sy, rx, ry] of stones) {
          ctx.fillStyle = 'rgba(101, 91, 67, 0.19)';
          ctx.beginPath(); ctx.ellipse(sx + 1, sy + 2, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(237, 220, 175, 0.52)';
          ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(102, 83, 54, 0.25)';
        for (const [dx, dy] of [[-153, 4], [-80, -91], [8, 97], [75, -65], [150, 53], [-57, 45], [45, 39]]) {
          ctx.beginPath(); ctx.arc(dx, dy, 2, 0, Math.PI * 2); ctx.fill();
        }
      }

      if (lighting) drawIslandLanternGlow(ctx, isl, lighting.lanternGlow, view);
      drawIslandGroundFauna(ctx, isl, unlocked, worldTime, view);

      ctx.restore();
    });
  }

  /** Borboletas, vaga-lumes e pétalas: desenhadas acima de recursos e jogador. */
  renderAmbient(
    ctx: CanvasRenderingContext2D,
    islands: IslandDef[],
    state: GameState,
    worldTime: number,
    view?: ViewRect,
    lighting?: IslandLighting
  ): void {
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      drawIslandAmbient(ctx, isl, isl.unlocked(state), worldTime, view, lighting);
    }
  }
}
