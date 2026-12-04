import { drawResourceIcon } from './world-drops.ts';
import { buildRock, drawRock } from './world-rocks.ts';
import { drawBigTree, drawSmallTree } from './world-trees.ts';
import { drawEtherDeposit } from './world-ether.ts';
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
    ctx.fillStyle = '#705038';
    ctx.fillRect(-8, -8, 16, 9);
    ctx.beginPath();
    ctx.ellipse(0, -8, 8, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#bf9b64';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-.5, -8, 4, 2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#917045';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    const palette = node.type === 'iron' ? ['#786854', '#b18560']
      : node.type === 'ether' || node.type === 'etherFiber' ? ['#566781', '#9aaac7']
      : node.type === 'skyOre' ? ['#516d7a', '#9bbab9'] : ['#686b62', '#a2a694'];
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

export class ResourceRenderer {
  private readonly rocks = new WeakMap<ResourceNode, ReturnType<typeof buildRock>>();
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

      if (n.type === 'iron') {
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.beginPath();
        ctx.ellipse(0, ground, n.radius * 0.9, n.radius * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (n.type === 'tree') {
        const small = Math.abs(Math.round(n.x * 3 + n.y)) % 3 === 0;
        const drawTree = small ? drawSmallTree : drawBigTree;
        const distance = Math.hypot(n.x - player.x, n.y - player.y);
        drawTree(ctx, 0, ground, {
          time: worldTime + n.x * 0.013,
          fruitSeed: Math.imul(Math.round(n.x * 100), 73856093) ^ Math.imul(Math.round(n.y * 100), 19349663),
          near: Math.max(0, 1 - distance / (stats.reachRadius + n.radius)),
          active: n.hitAnim
        });
      } else if (n.type === 'rock') {
        let rock = this.rocks.get(n);
        if (!rock) {
          const seed = Math.round(n.x * 19 + n.y * 47);
          rock = buildRock(seed, n.radius * 2);
          this.rocks.set(n, rock);
        }
        const damageStage = Math.min(3, Math.floor((1 - n.hp / n.maxHp) * 4));
        drawRock(ctx, rock, 0, ground, damageStage, n.hitAnim);
      } else if (n.type === 'iron') {
        const scale = n.radius / 10.5;
        ctx.save();
        ctx.scale(scale, scale);
        ctx.translate(-1.5, 0);
        drawResourceIcon(ctx, n.resource);
        ctx.restore();
      } else if (n.type === 'ether') {
        drawEtherDeposit(ctx, worldTime, n.x * .19 + n.y * .37, 1 - n.hp / n.maxHp);
      } else {
        ctx.scale(2.25, 2.25);
        drawResourceIcon(ctx, n.resource);
        ctx.scale(1 / 2.25, 1 / 2.25);
      }

      // Barra de vida se danificado
      if (n.hp < n.maxHp) {
        const bw = 34;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(-bw / 2, 22, bw, 5);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-bw / 2, 22, bw * (n.hp / n.maxHp), 5);
      }

      // Anel Rítmico de Sweet Spot
      if (n.sweetSpotTimer > 0) {
        const progress = n.sweetSpotTimer / n.sweetSpotDuration;
        const inZone = progress >= 0.10 && progress <= 0.10 + stats.sweetSpotWindow;
        const targetR = 15;
        const currentR = targetR + progress * 15;

        ctx.strokeStyle = inZone ? '#fde047' : 'rgba(253, 224, 71, 0.48)';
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
}
