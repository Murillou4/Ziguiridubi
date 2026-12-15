import { paintAirship } from './airship-art.ts';
import { getWarehouseArt } from './warehouse-art.ts';
import { getAirshipFlightPose } from './airship-flight.ts';
import { GameState } from '../domain/types.ts';
import { AIRSHIP_DOCK_POSITION, BlueprintConfig, BridgeLayout, isBlueprintUnlocked, resolveBridgeLayout } from '../config/buildings.ts';
import { roundRect } from './WorldRenderer.ts';
import { drawMerchantStall, drawWarehouse, drawShopDetails, PropState } from './world-props.ts';
import { drawConstructionMotion, drawConstructionSite } from './world-construction.ts';
import { PLAZA_BUILDING_BASE_OFFSET } from '../gameplay/world-collision.ts';
import { intersectsView } from './view-bounds.ts';
import type { ViewRect } from './world-terrain.ts';

const TAU = Math.PI * 2;
const BUILD_TRANSITION_SECONDS = 0.7;
const BRIDGE_ROPE_HEIGHT = 26;

const WOOD = {
  base: '#8f5a2c',
  light: '#c28a4c',
  highlight: '#e3aa66',
  dark: '#5f3b1d',
  outline: '#3e2210',
  ropeBase: '#d9a25a',
  ropeLight: '#f0c27a',
  ropeDark: '#6e451b',
  pennant: '#f28a2e',
  pennantActive: '#f5ca87'
} as const;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function bridgeGust(time: number, seed: number): number {
  const interval = Math.floor(time);
  const fraction = time - interval;
  const blend = fraction * fraction * (3 - 2 * fraction);
  const sample = (index: number) => {
    const value = Math.sin(index * 27.17 + seed) * 43758.5453;
    return 2 * (value - Math.floor(value)) - 1;
  };
  return sample(interval) * (1 - blend) + sample(interval + 1) * blend;
}

interface BridgeGuideOptions {
  worldTime: number;
  reducedMotion?: boolean;
  nearbyBlueprintId?: string;
  trackedBlueprintId?: string | null;
}

interface BuildTransition {
  from: number;
  to: number;
  start: number;
}

const PROP_HALF_WIDTH = 68;
const PROP_TOP = -98;
const PROP_HEIGHT = 119;

interface PropLayer {
  canvas: HTMLCanvasElement;
  scale: number;
}

export class BuildingRenderer {
  private readonly projects = new WeakMap<BlueprintConfig, PropLayer & { frame: number; emphasized: boolean; built: boolean }>();
  // Four appearances at the last rasterized zoom. Do not allocate while zoom is moving.
  private readonly propLayers = new Map<string, PropLayer>();
  private propScale = 0;
  private previousPropScale = 0;

  beginFrame(scale: number): void {
    this.previousPropScale = this.propScale;
    this.propScale = scale;
  }
  private buildState?: GameState;
  private readonly transitions = new Map<string, BuildTransition>();

  renderProject(
    ctx: CanvasRenderingContext2D,
    bp: BlueprintConfig,
    state: GameState,
    targetProgress: number,
    options: BridgeGuideOptions,
    showGuides: boolean,
    view: ViewRect
  ): void {
    if (state !== this.buildState) {
      this.buildState = state;
      this.transitions.clear();
    }

    const progress = options.reducedMotion ? targetProgress : this.getVisualProgress(bp.id, targetProgress, options.worldTime);
    const built = state.builds[bp.id]?.built;
    if (!built && (!showGuides || !isBlueprintUnlocked(bp, state))) return;
    // Inclui placas, sombras, cabos e o dirigível atracado acima da obra.
    if (!intersectsView(view, bp.x - 110, bp.y - 110, bp.x + bp.w + 110, bp.y + bp.h + 65)) return;

    const time = options.reducedMotion ? 0 : options.worldTime;
    const draw = (target: CanvasRenderingContext2D, baseOnly = false) => {
      if (bp.isBridge) this.drawBridge(target, bp, progress, options, showGuides, !!built);
      else drawConstructionSite(target, bp, progress, { time, built, baseOnly });
    };
    const scale = this.propScale;
    if (scale && scale === this.previousPropScale && scale <= (bp.isBridge ? 1.5 : 3) && progress === (built ? 1 : 0)) {
      // O balanço do cenário muda devagar à distância. Distribua as atualizações
      // entre quadros sem atrasar progresso, guias, dirigível ou barras de produção.
      const rate = bp.isBridge ? 12 : 0;
      const frame = Math.floor(time * rate * Math.min(1, Math.max(.5, scale)) + (bp.x * .13 + bp.y * .17) % 1);
      const emphasized = options.nearbyBlueprintId === bp.id || options.trackedBlueprintId === bp.id;
      let layer = this.projects.get(bp);
      const x = bp.isBridge ? bp.x - 32 : bp.x + bp.w / 2 - 82;
      const y = bp.isBridge ? bp.y - 54 : bp.y + bp.h / 2 - 106;
      if (layer?.scale !== scale || layer.frame !== frame || layer.emphasized !== emphasized || layer.built !== !!built) {
        const canvas = layer?.canvas ?? document.createElement('canvas');
        const raster = canvas.getContext('2d')!;
        if (layer?.scale !== scale) {
          canvas.width = Math.ceil((bp.isBridge ? bp.w + 64 : 164) * scale);
          canvas.height = Math.ceil((bp.isBridge ? bp.h + 86 : 144) * scale);
        } else raster.clearRect(0, 0, canvas.width, canvas.height);
        raster.save();
        raster.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        draw(raster, !!built);
        raster.restore();
        layer = { canvas, scale, frame, emphasized, built: !!built };
        this.projects.set(bp, layer);
      }
      const { canvas } = layer;
      ctx.drawImage(canvas, x, y, canvas.width / scale, canvas.height / scale);
      if (built && !bp.isBridge) drawConstructionMotion(ctx, bp, time);
    } else draw(ctx);
    if (bp.isBridge) return;
    if (built && bp.id === 'airshipDock' && progress > .86 && (!state.airship.activeRouteId || state.airship.completed)) {
      this.drawAirship(ctx, time, (progress - .86) / (1 - .86));
    }
    const machine = state.machines[bp.id];
    if (built && showGuides && machine && machine.progress > 0) {
      const barY = bp.y - (bp.id === 'furnace' ? 16 : 9);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bp.x + 12, barY, bp.w - 24, 5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(bp.x + 12, barY, (bp.w - 24) * machine.progress, 5);
      ctx.restore();
    }
  }

  private getVisualProgress(id: string, target: number, time: number): number {
    const transition = this.transitions.get(id);
    if (!transition || time < transition.start) {
      this.transitions.set(id, { from: target, to: target, start: time });
      return target;
    }

    const elapsed = clamp((time - transition.start) / BUILD_TRANSITION_SECONDS, 0, 1);
    const eased = elapsed * elapsed * (3 - 2 * elapsed);
    const current = elapsed === 1 ? transition.to : transition.from + (transition.to - transition.from) * eased;
    if (target !== transition.to) {
      this.transitions.set(id, { from: current, to: target, start: time });
    }
    return current;
  }

  renderMerchantStall(ctx: CanvasRenderingContext2D, x: number, y: number, state: PropState): void {
    this.drawProp(ctx, x, y + PLAZA_BUILDING_BASE_OFFSET, state, 'merchant', drawMerchantStall);
    drawShopDetails(ctx, x, y + PLAZA_BUILDING_BASE_OFFSET, state.time ?? 0, true);
  }

  renderWorkbenchAndWarehouse(ctx: CanvasRenderingContext2D, x: number, y: number, state: PropState): void {
    this.drawProp(ctx, x, y + PLAZA_BUILDING_BASE_OFFSET, state, 'warehouse', drawWarehouse);
    drawShopDetails(ctx, x, y + PLAZA_BUILDING_BASE_OFFSET, state.time ?? 0, false);
  }

  private drawProp(
    ctx: CanvasRenderingContext2D, x: number, y: number, state: PropState, name: string,
    draw: (target: CanvasRenderingContext2D, x: number, y: number, state: PropState) => void
  ): void {
    const active = state.active ?? 0;
    const scale = this.propScale;
    // The illustrated warehouse already uses an atlas and its load state can change.
    if (scale <= 0 || scale !== this.previousPropScale || (active !== 0 && active !== 1) ||
      (name === 'warehouse' && getWarehouseArt() === 'illustrated')) {
      draw(ctx, x, y, state);
      return;
    }

    const key = `${name}:${active}`;
    let layer = this.propLayers.get(key);
    if (layer?.scale !== scale) {
      const canvas = layer?.canvas ?? document.createElement('canvas');
      canvas.width = Math.ceil(PROP_HALF_WIDTH * 2 * scale);
      canvas.height = Math.ceil(PROP_HEIGHT * scale);
      const raster = canvas.getContext('2d')!;
      raster.setTransform(scale, 0, 0, scale, PROP_HALF_WIDTH * scale, -PROP_TOP * scale);
      draw(raster, 0, 0, state);
      layer = { canvas, scale };
      this.propLayers.set(key, layer);
    }
    const { canvas } = layer;
    ctx.drawImage(canvas, x - PROP_HALF_WIDTH, y + PROP_TOP, canvas.width / scale, canvas.height / scale);
  }

  renderInteractionLabel(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, screenWidth: number): void {
    ctx.save();
    ctx.font = '700 13px "Source Sans 3", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const keyWidth = 22;
    const width = Math.min(screenWidth - 12, ctx.measureText(label).width + keyWidth + 16);
    const centerX = clamp(x, width / 2 + 6, screenWidth - width / 2 - 6);
    const centerY = Math.max(17, y);
    const left = centerX - width / 2;
    roundRect(ctx, left, centerY - 12, width, 24, 2);
    ctx.fillStyle = '#1c241f';
    ctx.fill();
    ctx.strokeStyle = '#777758';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e4b875';
    ctx.fillRect(left + 3, centerY - 8, keyWidth - 5, 16);
    ctx.fillStyle = '#342413';
    ctx.fillText('E', left + keyWidth / 2, centerY);
    ctx.fillStyle = '#f5e9d0';
    ctx.fillText(label, centerX + keyWidth / 2, centerY, Math.max(1, width - keyWidth - 12));
    ctx.restore();
  }

  private drawBridge(
    ctx: CanvasRenderingContext2D,
    bp: BlueprintConfig,
    progress: number,
    options: BridgeGuideOptions,
    showGuides: boolean,
    built: boolean
  ): void {
    const layout = resolveBridgeLayout(bp);
    const finish = built ? clamp((progress - .84) / .16, 0, 1) : 0;
    // As guias de obra cedem lugar às cordas presas às margens.
    const guideOpacity = showGuides ? clamp((1 - progress) / .16, 0, 1) : 0;
    if (guideOpacity === 0) {
      this.drawBridgeSpan(ctx, bp, layout, progress, finish, options.reducedMotion ? 0 : options.worldTime);
      return;
    }
    const isNear = options.nearbyBlueprintId === bp.id;
    const isTracked = options.trackedBlueprintId === bp.id;
    const emphasized = isNear || isTracked;
    const t = options.reducedMotion ? 0 : options.worldTime;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * guideOpacity;

    // 1. Soleira de tábuas na margem de entrada para ancorar o acesso visualmente
    this.drawEntranceThreshold(ctx, bp, layout);

    // 2. Pontos das estacas ao longo das duas bordas paralelas do futuro trajeto
    const railPad = 5;
    const span = layout.isHorizontal ? bp.w : bp.h;
    const segments = Math.max(2, Math.round(span / 54));

    const sideA: Array<{ x: number; y: number; isEntry: boolean; isEnd: boolean }> = [];
    const sideB: Array<{ x: number; y: number; isEntry: boolean; isEnd: boolean }> = [];

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      if (layout.isHorizontal) {
        const sx = bp.x + u * bp.w;
        const isLeft = i === 0;
        const isRight = i === segments;
        const isEntry = (layout.entrance === 'left' && isLeft) || (layout.entrance === 'right' && isRight);
        const isEnd = isLeft || isRight;
        sideA.push({ x: sx, y: bp.y - railPad, isEntry, isEnd });
        sideB.push({ x: sx, y: bp.y + bp.h + railPad, isEntry, isEnd });
      } else {
        const sy = bp.y + u * bp.h;
        const isTop = i === 0;
        const isBottom = i === segments;
        const isEntry = (layout.entrance === 'top' && isTop) || (layout.entrance === 'bottom' && isBottom);
        const isEnd = isTop || isBottom;
        sideA.push({ x: bp.x - railPad, y: sy, isEntry, isEnd });
        sideB.push({ x: bp.x + bp.w + railPad, y: sy, isEntry, isEnd });
      }
    }

    // 3. Corda traseira (topo se horizontal; esquerda se vertical)
    this.drawGuideRope(ctx, sideA, t, emphasized, 0);

    // 4. Estacas traseiras
    for (const pt of sideA) {
      this.drawStake(ctx, pt.x, pt.y, {
        major: pt.isEnd,
        withPennant: pt.isEntry,
        emphasized,
        time: t,
        phase: pt.x * 0.03 + pt.y * 0.03
      });
    }

    ctx.globalAlpha = opacity;
    this.drawBridgeSpan(ctx, bp, layout, progress, finish, t);
    ctx.globalAlpha = opacity * guideOpacity;

    // 6. Estacas frontais
    for (const pt of sideB) {
      this.drawStake(ctx, pt.x, pt.y, {
        major: pt.isEnd,
        withPennant: pt.isEntry,
        emphasized,
        time: t,
        phase: pt.x * 0.03 + pt.y * 0.03 + 1.4
      });
    }

    // 7. Corda frontal (desenhada sobre o topo das estacas frontais)
    this.drawGuideRope(ctx, sideB, t, emphasized, 1.1);

    ctx.restore();
  }

  private drawEntranceThreshold(
    ctx: CanvasRenderingContext2D,
    bp: BlueprintConfig,
    layout: BridgeLayout
  ): void {
    ctx.save();
    const ox = layout.entryX + layout.inwardX * 8;
    const oy = layout.entryY + layout.inwardY * 8;

    ctx.fillStyle = 'rgba(20, 32, 12, 0.24)';
    if (layout.isHorizontal) {
      roundRect(ctx, ox - 8, oy - bp.h * 0.42 + 2, 16, bp.h * 0.84, 3);
      ctx.fill();

      for (let i = -1; i <= 0; i++) {
        const px = ox + i * 7 - 2;
        ctx.fillStyle = WOOD.base;
        ctx.strokeStyle = WOOD.outline;
        ctx.lineWidth = 1;
        roundRect(ctx, px, oy - bp.h * 0.4, 5.5, bp.h * 0.8, 1.5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = WOOD.light;
        ctx.fillRect(px + 1, oy - bp.h * 0.36, 1.5, bp.h * 0.72);
      }
    } else {
      roundRect(ctx, ox - bp.w * 0.42, oy - 6, bp.w * 0.84, 16, 3);
      ctx.fill();

      for (let i = -1; i <= 0; i++) {
        const py = oy + i * 7 - 2;
        ctx.fillStyle = WOOD.base;
        ctx.strokeStyle = WOOD.outline;
        ctx.lineWidth = 1;
        roundRect(ctx, ox - bp.w * 0.4, py, bp.w * 0.8, 5.5, 1.5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = WOOD.light;
        ctx.fillRect(ox - bp.w * 0.36, py + 1, bp.w * 0.72, 1.5);
      }
    }
    ctx.restore();
  }

  private drawGuideRope(
    ctx: CanvasRenderingContext2D,
    points: ReadonlyArray<{ x: number; y: number; isEnd: boolean }>,
    time: number,
    emphasized: boolean,
    phaseOffset: number
  ): void {
    if (points.length < 2) return;

    ctx.save();
    ctx.beginPath();
    const firstH = points[0].isEnd ? 18 : 13;
    ctx.moveTo(points[0].x, points[0].y - firstH);
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const h0 = p0.isEnd ? 18 : 13;
      const h1 = p1.isEnd ? 18 : 13;
      const mx = (p0.x + p1.x) * 0.5;
      const my = (p0.y - h0 + (p1.y - h1)) * 0.5;
      const wind = Math.sin(time * 2.1 + phaseOffset + i * 1.1) * 1.1;
      const sag = 4.5 + wind;
      ctx.quadraticCurveTo(mx, my + sag, p1.x, p1.y - h1);
    }

    // Contorno escuro para leitura sobre grama e abismo
    ctx.strokeStyle = WOOD.ropeDark;
    ctx.lineWidth = emphasized ? 3.4 : 2.8;
    ctx.stroke();

    // Corpo da corda
    ctx.strokeStyle = emphasized ? WOOD.ropeLight : WOOD.ropeBase;
    ctx.lineWidth = emphasized ? 1.9 : 1.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawStake(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    opts: {
      major: boolean;
      withPennant: boolean;
      emphasized: boolean;
      time: number;
      phase: number;
      knotHeight?: number;
    }
  ): void {
    const knotHeight = opts.knotHeight ?? (opts.major ? 18 : 13);
    const h = knotHeight + (opts.major ? 4 : 3);
    const w = opts.knotHeight !== undefined ? 7.5 : opts.major ? 6 : 4.5;

    ctx.save();
    ctx.translate(x, y);

    // Sombra de contato
    ctx.fillStyle = 'rgba(20, 32, 12, 0.30)';
    ctx.beginPath();
    ctx.ellipse(1, 1, w * 1.05, 2.5, 0, 0, TAU);
    ctx.fill();

    // Corpo da estaca
    ctx.fillStyle = WOOD.base;
    ctx.strokeStyle = WOOD.outline;
    ctx.lineWidth = 1;
    roundRect(ctx, -w / 2, -h, w, h, 1.5);
    ctx.fill();
    ctx.stroke();

    // Luz à esquerda e sombra à direita
    ctx.fillStyle = WOOD.light;
    ctx.fillRect(-w / 2 + 0.8, -h + 1.5, Math.max(1, w * 0.32), h - 3);
    ctx.fillStyle = WOOD.dark;
    ctx.fillRect(w / 2 - Math.max(1, w * 0.28) - 0.6, -h + 1.5, Math.max(1, w * 0.28), h - 3);

    // Nó de corda no topo
    const knotY = -knotHeight;
    ctx.fillStyle = WOOD.ropeBase;
    ctx.strokeStyle = WOOD.ropeDark;
    ctx.lineWidth = 0.8;
    roundRect(ctx, -w / 2 - 1, knotY - 1.5, w + 2, 3.2, 1.2);
    ctx.fill();
    ctx.stroke();

    // Flâmula de sinalização nas estacas principais de entrada
    if (opts.withPennant) {
      const flutter = Math.sin(opts.time * 3.4 + opts.phase) * 2.2;
      ctx.fillStyle = opts.emphasized ? WOOD.pennantActive : WOOD.pennant;
      ctx.strokeStyle = WOOD.outline;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(w / 2, -h + 3);
      ctx.quadraticCurveTo(w / 2 + 7, -h + 2 + flutter * 0.5, w / 2 + 13, -h + 5 + flutter);
      ctx.lineTo(w / 2 + 9, -h + 8 + flutter * 0.6);
      ctx.lineTo(w / 2, -h + 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBridgeSpan(
    ctx: CanvasRenderingContext2D,
    bp: BlueprintConfig,
    layout: BridgeLayout,
    progress: number,
    finish: number,
    time: number
  ): void {
    if (progress <= 0) return;
    const { isHorizontal, entrance } = layout;
    const span = isHorizontal ? bp.w : bp.h;
    const width = isHorizontal ? bp.h : bp.w;
    const count = Math.ceil(span / 16);
    const step = span / count;
    const visible = progress * count;
    const fromStart = entrance === 'left' || entrance === 'top';
    const plankSize = step - 1.5;
    const seed = bp.x * .17 + bp.y * .31;
    const gust = bridgeGust(time * .53, seed);
    const phase = time * 1.7 + seed + gust;
    const amplitude = 3.3 + bridgeGust(time * .38, seed + 43) * 1.2;

    // A mesma deformação move as tábuas e as cordas. Ela zera nos dois apoios.
    const point = (u: number, across: number) => {
      const envelope = Math.sin(Math.PI * u) ** 2 * finish;
      const sway = (Math.sin(phase - u * 2.2) * amplitude + gust * 1.8 + .62*Math.cos(phase*1.7-u*5)) * envelope;
      return isHorizontal
        ? { x: bp.x + span * u, y: bp.y + across + sway + 3 * envelope }
        : { x: bp.x + across + sway, y: bp.y + span * u + (2 + sway * .25) * envelope };
    };

    ctx.save();
    const opacity = ctx.globalAlpha;
    const drawSide = (front: boolean) => {
      const inset = front ? width - 3 : 3;
      const deckEdge = (u: number) => point(u, inset);
      const handrail = (u: number) => {
        const bow = Math.sin(Math.PI * u);
        const outward = isHorizontal ? 0 : bow * (front ? 5 : -5);
        const p = point(u, inset + outward);
        p.y += -BRIDGE_ROPE_HEIGHT + bow * (10 + gust * 1.8);
        return p;
      };

      ctx.save();
      ctx.globalAlpha = opacity * finish;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      for (const rope of [handrail, deckEdge]) {
        const anchor = rope(0);
        ctx.moveTo(anchor.x, anchor.y);
        for (let i = 1; i <= count * 2; i++) {
          const p = rope(i / (count * 2));
          ctx.lineTo(p.x, p.y);
        }
      }
      for (let i = 1; i < count; i += 2) {
        const u = (i + .5) / count;
        const top = handrail(u);
        const bottom = deckEdge(u);
        ctx.moveTo(top.x, top.y);
        ctx.quadraticCurveTo(top.x + (bottom.x - top.x) * .5 + gust * 2,
          (top.y + bottom.y) * .5, bottom.x, bottom.y);
      }
      ctx.strokeStyle = WOOD.ropeDark;
      ctx.lineWidth = front ? 3.6 : 3;
      ctx.stroke();
      ctx.strokeStyle = front ? WOOD.ropeLight : WOOD.ropeBase;
      ctx.lineWidth = front ? 1.7 : 1.3;
      ctx.stroke();

      for (const u of [0, 1]) {
        const anchor = deckEdge(u);
        this.drawStake(ctx, anchor.x, anchor.y, {
          major: true, withPennant: false, emphasized: false, time, phase,
          knotHeight: BRIDGE_ROPE_HEIGHT
        });
      }
      ctx.restore();
    };

    if (finish > 0) drawSide(false);
    for (let i = 0; i < Math.ceil(visible); i++) {
      const amount = Math.min(1, visible - i);
      const index = fromStart ? i : count - 1 - i;
      const center = point((index + .5) / count, width / 2);
      const w = isHorizontal ? plankSize : width;
      const h = isHorizontal ? width : plankSize;
      const x = center.x - w / 2;
      const y = center.y - h / 2 - 8 * (1 - amount)**2;

      ctx.globalAlpha = opacity * amount;
      ctx.fillStyle = WOOD.dark;
      roundRect(ctx, x, y + 4, w, h, 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? WOOD.light : WOOD.base;
      roundRect(ctx, x, y, w, h, 2);
      ctx.fill();
      ctx.fillStyle = WOOD.highlight;
      if (isHorizontal) {
        ctx.fillRect(x + 2, y + 4, 1, h - 8);
      } else {
        ctx.fillRect(x + 4, y + 2, w - 8, 1);
      }
      ctx.save();
      ctx.translate(center.x, center.y);
      if (isHorizontal) ctx.rotate(Math.PI/2);
      const grain = Math.sin(index*12 + seed) * 2;
      ctx.beginPath();
      ctx.moveTo(-width * .36, grain - 2);
      ctx.quadraticCurveTo(-width * .23, grain - 4, -width * .12, grain - 1);
      ctx.moveTo(width * .34, grain + 2);
      ctx.lineTo(width * .14, grain + 1);
      ctx.strokeStyle = '#623e2a91';
      ctx.lineWidth = .86;
      ctx.stroke();
      if (index % 3 === 1) {
        ctx.beginPath();
        ctx.ellipse(width * .22, grain - 2, 3.2, 1.12, .08, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = WOOD.outline;
      ctx.fillRect(x + (isHorizontal ? w / 2 : 6), y + (isHorizontal ? 6 : h / 2), 2, 2);
      ctx.fillRect(x + (isHorizontal ? w / 2 : w - 8), y + (isHorizontal ? h - 8 : h / 2), 2, 2);
    }
    if (finish > 0) drawSide(true);
    ctx.restore();
  }

  renderAirshipFlight(ctx: CanvasRenderingContext2D, state: GameState, worldTime: number, view: ViewRect): void {
    if (!state.builds.airshipDock?.built) return;
    const pose = getAirshipFlightPose(state.airship);
    if (!pose) return;
    const x = AIRSHIP_DOCK_POSITION.x + pose.x;
    const y = AIRSHIP_DOCK_POSITION.y - 28 + pose.y;
    const margin = 70 * pose.scale + 4;
    if (intersectsView(view, x - margin, y - margin, x + margin, y + margin)) {
      this.drawAirship(ctx, worldTime, pose.opacity, pose.x, pose.y, pose.scale);
    }
  }

  private drawAirship(
    ctx: CanvasRenderingContext2D,
    worldTime: number,
    opacity: number,
    offsetX = 0,
    offsetY = 0,
    scale = 1
  ): void {
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.translate(
      AIRSHIP_DOCK_POSITION.x + offsetX,
      AIRSHIP_DOCK_POSITION.y - 28 + offsetY + Math.sin(worldTime * 2.5) * 4
    );
    ctx.rotate(.027*Math.sin(worldTime*1.6) - .082*Math.sin(offsetX/360*Math.PI));
    ctx.scale(scale, scale);

    paintAirship(ctx, worldTime, this.propScale * scale);
    ctx.restore();
  }
}
