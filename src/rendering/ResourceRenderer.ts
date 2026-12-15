import { drawEtherFiber, drawOreBed, drawOreHighlights } from './frontier-art.ts';
import { line, oval, paint } from './illustration.ts';
import { buildRock, drawRock } from './world-rocks.ts';
import { drawBigTree, drawSmallTree } from './world-trees.ts';
import { drawCrystalBed, drawCrystalHighlights } from './world-ether.ts';
import { DerivedStats, GameState, IslandDef, ResourceNode } from '../domain/types.ts';
import { resourceGroundOffset } from '../gameplay/world-collision.ts';
import type { ViewRect } from './world-terrain.ts';

function drawSpentNode(ctx: CanvasRenderingContext2D, node: ResourceNode, ground: number): void {
  ctx.save();
  ctx.translate(node.x, node.y + ground);
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#28241c45';
  ctx.fill();
  if (node.type === 'tree') {
    ctx.strokeStyle = '#503828';
    ctx.lineWidth = 1.2;
    paint(ctx,'M-13 2L-9 -2 -8 -10 8 -10 10 -2 14 2 7 1 4 4 -3 2 -10 4Z','#8a5632');
    oval(ctx,0,-9,8.5,4.6,'#e2b574');
    line(ctx,'M-5 -9C-4 -13 8 -11 5 -8S-6 -7 -2 -9L2 -9M-7 -5L-9 0M5 -5L6 0','#88522e');
    paint(ctx,'M-7 -11Q-14 -12 -14 -17Q-8 -17 -7 -11Q-6 -17 -1 -17Q-2 -12 -7 -11','#94b959',false);
  } else {
    const palette = node.type === 'iron' ? ['#786854', '#b18560']
      : node.type === 'ether' || node.type === 'etherFiber' ? ['#566781', '#9aaac7']
      : node.type === 'skyOre' ? ['#516d7a', '#9bbab9'] : ['#686b62', '#a2a694'];
    if (node.type === 'etherFiber') {
      paint(ctx,'M-13 -4L-4 -1 -5 -9 1 -2 7 -8 6 -1 13 -4Q7 6 -6 3Z','#77ab99',false);
      return ctx.restore();
    }
    ctx.fillStyle = palette[0];
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-4, -6);
    ctx.lineTo(5, -3);
    ctx.lineTo(8, 2);
    ctx.lineTo(-5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.moveTo(6, -2);
    ctx.lineTo(12, -5);
    ctx.lineTo(15, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const MINERAL_LAYER_LEFT = -52;
const MINERAL_LAYER_TOP = -46;
const MINERAL_LAYER_WIDTH = 104;
const MINERAL_LAYER_HEIGHT = 74;
const SHEET_SIDE = 4;

interface MineralCell {
  stage: number;
  phase: number;
  sheet: HTMLCanvasElement;
  x: number;
  y: number;
}

export class ResourceRenderer {
  private readonly rocks = new WeakMap<ResourceNode, ReturnType<typeof buildRock>>();
  private mineralLayers = new WeakMap<ResourceNode, MineralCell>();
  private sheet?: HTMLCanvasElement;
  private cellCount = 0;
  private worldNodes?: readonly ResourceNode[];
  private rasterScale = 0;
  private previousScale = 0;
  private layerScale = 0;

  beginFrame(scale: number): void {
    this.rasterScale = scale === this.previousScale && scale <= 3 ? scale : 0;
    this.previousScale = scale;
  }

  private readonly backgroundNodes: ResourceNode[] = [];
  private readonly foregroundNodes: ResourceNode[] = [];
  private readonly lockedIslands = new Set<string>();

  prepareVisibleNodes(
    nodes: readonly ResourceNode[],
    islands: readonly IslandDef[],
    state: GameState,
    playerDepth: number,
    view: ViewRect
  ): void {
    if (nodes !== this.worldNodes || (this.rasterScale && this.rasterScale !== this.layerScale)) {
      this.layerScale = this.rasterScale;
      this.worldNodes = nodes;
      this.mineralLayers = new WeakMap();
      this.sheet = undefined;
      this.cellCount = 0;
    }
    this.backgroundNodes.length = 0;
    this.foregroundNodes.length = 0;
    this.lockedIslands.clear();
    for (const island of islands) {
      if (!island.unlocked(state)) this.lockedIslands.add(island.id);
    }
    for (const node of nodes) {
      if (node.x + 75 < view.x0 || node.x - 75 > view.x1 || node.y + 45 < view.y0 || node.y - 140 > view.y1) continue;
      if (this.lockedIslands.has(node.islandId)) continue;
      const list = node.y + resourceGroundOffset(node) > playerDepth ? this.foregroundNodes : this.backgroundNodes;
      list.push(node);
    }
  }

  renderNodes(
    ctx: CanvasRenderingContext2D,
    stats: DerivedStats,
    worldTime: number,
    player: { x: number; y: number },
    foreground: boolean,
    reducedMotion: boolean
  ): void {
    const nodes = foreground ? this.foregroundNodes : this.backgroundNodes;
    for (const n of nodes) {
      const ground = resourceGroundOffset(n);
      if (n.depleted) {
        drawSpentNode(ctx, n, ground);
        continue;
      }

      ctx.save();
      const shake = !reducedMotion && n.hitAnim > 0 ? Math.sin(n.hitAnim * 28) * 4 * n.hitAnim : 0;
      ctx.translate(n.x + shake, n.y);

      const phase = n.x * .19 + n.y * .37;
      const damage = 1 - n.hp / n.maxHp;
      const time = reducedMotion ? 0 : worldTime;
      const hit = reducedMotion ? 0 : n.hitAnim;
      if (n.type === 'tree') {
        const small = Math.abs(Math.round(n.x * 3 + n.y)) % 3 === 0;
        const drawTree = small ? drawSmallTree : drawBigTree;
        const distance = Math.hypot(n.x - player.x, n.y - player.y);
        drawTree(ctx, 0, ground, {
          time: time + n.x * 0.013,
          fruitSeed: Math.imul(Math.round(n.x * 100), 73856093) ^ Math.imul(Math.round(n.y * 100), 19349663),
          near: Math.max(0, 1 - distance / (stats.reachRadius + n.radius)),
          active: hit
        }, { rasterScale: this.rasterScale });
      } else if (n.type === 'rock') {
        let rock = this.rocks.get(n);
        if (!rock) {
          const seed = Math.round(n.x * 19 + n.y * 47);
          rock = buildRock(seed, n.radius * 2);
          this.rocks.set(n, rock);
        }
        const damageStage = Math.min(3, Math.floor((1 - n.hp / n.maxHp) * 4));
        if (hit > 0 || !this.rasterScale) drawRock(ctx, rock, 0, ground, damageStage, hit);
        else this.drawMineralLayer(ctx, n, ground, damageStage, rock);
      } else if (n.type === 'iron' || n.type === 'skyOre') {
        if (!this.rasterScale) drawOreBed(ctx, n.type === 'skyOre', phase, damage);
        else this.drawMineralLayer(ctx, n, 0, damage > .58 ? 2 : damage > .2 ? 1 : 0);
        drawOreHighlights(ctx, n.type === 'skyOre', time, phase, damage);
      } else if (n.type === 'ether') {
        if (!this.rasterScale) drawCrystalBed(ctx, phase, damage);
        else this.drawMineralLayer(ctx, n, 0, damage >= .66 ? 2 : damage >= .34 ? 1 : 0);
        drawCrystalHighlights(ctx, time, phase);
      } else {
        drawEtherFiber(ctx, time, phase, damage, this.rasterScale);
      }

      // Barra de vida se danificado
      if (n.hp < n.maxHp) {
        const bw = 34;
        ctx.fillStyle = '#312b29';
        ctx.beginPath();
        ctx.roundRect(-bw/2-1, 21, bw+2, 6, 3);
        ctx.fill();
        ctx.fillStyle = '#f6cf73';
        ctx.beginPath();
        ctx.roundRect(-bw/2, 22, bw * (1-damage), 3.5, 1.75);
        ctx.fill();
      }

      // Anel Rítmico de Sweet Spot
      if (n.sweetSpotTimer > 0) {
        const progress = n.sweetSpotTimer / n.sweetSpotDuration;
        const inZone = progress >= 0.10 && progress <= 0.10 + stats.sweetSpotWindow;
        const targetR = 15;
        const currentR = targetR + progress * 15;

        ctx.strokeStyle = '#342734ba';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -4, targetR, 0, Math.PI*2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.translate(0, -4);
          ctx.rotate(i*Math.PI/2);
          ctx.translate(0, -currentR);
          paint(ctx, 'M-2 -4L0 0 2 -4Z',inZone ? '#82ffb2' : '#ffe595',false);
          ctx.restore();
        }
        ctx.strokeStyle = inZone ? '#ffda70' : '#ffdb7cbd';
        ctx.lineWidth = inZone ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(0, -4, targetR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = inZone ? '#4ade80' : '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -4, currentR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawMineralLayer(
    ctx: CanvasRenderingContext2D, node: ResourceNode, ground: number, stage: number, rock?: ReturnType<typeof buildRock>
  ): void {
    let layer = this.mineralLayers.get(node);
    const scale = this.rasterScale;
    const width = Math.ceil(MINERAL_LAYER_WIDTH * scale);
    const height = Math.ceil(MINERAL_LAYER_HEIGHT * scale);
    const phase = node.x * .19 + node.y * .37;
    if (!layer) {
      // Uma textura para até 16 nós, mantendo uma borda transparente por célula.
      if (!this.sheet || this.cellCount === SHEET_SIDE ** 2) {
        this.sheet = document.createElement('canvas');
        this.sheet.width = (width + 2) * SHEET_SIDE;
        this.sheet.height = (height + 2) * SHEET_SIDE;
        this.cellCount = 0;
      }
      const index = this.cellCount++;
      const x = index % SHEET_SIDE * (width + 2) + 1;
      const y = Math.floor(index / SHEET_SIDE) * (height + 2) + 1;
      layer = { stage: -1, phase, sheet: this.sheet, x, y };
      this.mineralLayers.set(node, layer);
    }
    // O respawn pode mover o mesmo nó e mudar a orientação dos cristais.
    const { sheet, x, y } = layer;
    if (layer.stage !== stage || layer.phase !== phase) {
      const raster = sheet.getContext('2d')!;
      raster.save();
      raster.clearRect(x, y, width, height);
      raster.beginPath();
      raster.rect(x, y, width, height);
      raster.clip();
      raster.setTransform(scale, 0, 0, scale, x - MINERAL_LAYER_LEFT * scale, y - MINERAL_LAYER_TOP * scale);
      if (rock) drawRock(raster, rock, 0, 0, stage, 0);
      else if (node.type === 'ether') drawCrystalBed(raster, phase, 1 - node.hp / node.maxHp);
      else drawOreBed(raster, node.type === 'skyOre', phase, 1 - node.hp / node.maxHp);
      raster.restore();
      layer.stage = stage;
      layer.phase = phase;
    }
    ctx.drawImage(sheet, x, y, width, height, MINERAL_LAYER_LEFT, ground + MINERAL_LAYER_TOP, width / scale, height / scale);
  }
}
