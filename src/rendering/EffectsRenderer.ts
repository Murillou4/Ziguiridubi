import { glint, paint } from './illustration.ts';
import { RESOURCES } from '../config/resources.ts';
import { DerivedStats, DropItem, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { drawDropItem, drawResourceIcon, isDropVisible, nextDropSeed } from './world-drops.ts';
import type { CombatLoot, PlayerDamageFeedback } from '../domain/Combat.ts';
import type { ViewRect } from './world-terrain.ts';
import { BLUEPRINTS_DEF, WAREHOUSE_POSITION } from '../config/buildings.ts';
import { getEndgameGuidePoint } from '../domain/Endgame.ts';
import { WAREHOUSE_DOOR_OFFSET_Y } from './world-props.ts';
import { PLAZA_BUILDING_BASE_OFFSET } from '../gameplay/world-collision.ts';
import { intersectsView } from './view-bounds.ts';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  staticY?: number;
}

const WAREHOUSE_DOOR_Y = WAREHOUSE_POSITION.y + PLAZA_BUILDING_BASE_OFFSET + WAREHOUSE_DOOR_OFFSET_Y;

const DAMAGE_CUE_TIME = .43;
const HEALING_HEART_TIME = .86;
const LOOT_NOTICE_SECONDS = 4.5;
const HEART_SHAPE = new Path2D('M0 2 C-7 -3 -2 -7 0 -4 C2 -7 7 -3 0 2Z');

interface WarehouseTransfer {
  resource: ResourceId;
  x: number;
  y: number;
  age: number;
  duration: number;
  arcHeight: number;
}

export class EffectsRenderer {
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  private damageCue?: PlayerDamageFeedback & { age: number };
  private readonly lootNotices: (CombatLoot & { age: number; offsetY?: number })[] = [];
  private healingHearts?: { x: number; y: number; age: number };
  private readonly warehouseTransfers: WarehouseTransfer[] = [];
  private warehouseDoor = 0;
  private warehouseReceiptTime = 0;

  get warehouseOpening(): number {
    return this.warehouseDoor;
  }

  addWarehouseTransfer(resource: ResourceId, player: PlayerState): void {
    const x = player.x - Math.cos(player.facing) * 8;
    const y = player.y - 12;
    const distance = Math.hypot(WAREHOUSE_POSITION.x - x, WAREHOUSE_DOOR_Y - y);
    this.warehouseTransfers.push({
      resource,
      x,
      y,
      age: 0,
      duration: .3 + distance * .003,
      arcHeight: 24 + distance * .18 + Math.random() * 7
    });
  }

  clearWarehouseTransfers(): void {
    this.warehouseTransfers.length = 0;
    this.warehouseDoor = 0;
    this.warehouseReceiptTime = 0;
  }

  addBurst(x: number, y: number, color: string, count: number = 10): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75
      });
    }
  }

  addFloatingText(x: number, y: number, text: string, color = '#fef3c7', stillOnReducedMotion = false): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.95,
      staticY: stillOnReducedMotion ? y : undefined
    });
  }

  addPlayerDamage(feedback: PlayerDamageFeedback): void {
    this.damageCue = { ...feedback, age: 0 };
    this.addFloatingText(feedback.x, feedback.y - 36, '−' + feedback.lost, '#ffad96', true);
  }

  addHealingHearts(x: number, y: number): void {
    this.healingHearts = { x, y, age: 0 };
  }

  addCombatLoot(loot: CombatLoot): void {
    if (this.lootNotices.length >= 5) this.lootNotices.shift();
    this.lootNotices.push({ ...loot, age: 0 });
  }

  clearCombatFeedback(): void {
    this.lootNotices.length = 0;
    delete this.damageCue;
    delete this.healingHearts;
    this.floatingTexts = this.floatingTexts.filter(text => text.staticY === undefined);
  }

  update(dt: number, onWarehouseArrival: (resource: ResourceId) => void): void {
    if (this.damageCue && (this.damageCue.age += dt) >= DAMAGE_CUE_TIME) delete this.damageCue;
    if (this.healingHearts && (this.healingHearts.age += dt) >= HEALING_HEART_TIME) delete this.healingHearts;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 176 * dt;
      p.vx *= Math.exp(-dt*1.8);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= (19+35*ft.life*ft.life) * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.lootNotices.length - 1; i >= 0; i--) {
      if ((this.lootNotices[i].age += dt) >= LOOT_NOTICE_SECONDS) this.lootNotices.splice(i, 1);
    }
    this.warehouseReceiptTime -= dt;
    for (let i = this.warehouseTransfers.length - 1; i >= 0; i--) {
      const transfer = this.warehouseTransfers[i];
      transfer.age += dt;
      if (transfer.age < transfer.duration) continue;
      this.warehouseTransfers.splice(i, 1);
      this.warehouseReceiptTime = .18;
      this.addBurst(WAREHOUSE_POSITION.x, WAREHOUSE_DOOR_Y, '#f6cf87', 3);
      onWarehouseArrival(transfer.resource);
    }

    const doorTarget = this.warehouseTransfers.length || this.warehouseReceiptTime > 0 ? 1 : 0;
    this.warehouseDoor += (doorTarget - this.warehouseDoor) * (1 - Math.exp(-dt * 15));
  }

  renderWarehouseTransfers(ctx: CanvasRenderingContext2D, view: ViewRect): void {
    for (const transfer of this.warehouseTransfers) {
      // A curva e o rastro ficam entre os extremos, acima da linha pelo arco.
      if (!intersectsView(
        view,
        Math.min(transfer.x, WAREHOUSE_POSITION.x) - 26,
        Math.min(transfer.y, WAREHOUSE_DOOR_Y) - transfer.arcHeight - 26,
        Math.max(transfer.x, WAREHOUSE_POSITION.x) + 26,
        Math.max(transfer.y, WAREHOUSE_DOOR_Y) + 26
      )) continue;
      const progress = transfer.age / transfer.duration;
      const travel = (t: number) => {
        const eased = t * t * (3 - 2 * t);
        return {
          x: transfer.x + (WAREHOUSE_POSITION.x - transfer.x) * eased,
          y: transfer.y + (WAREHOUSE_DOOR_Y - transfer.y) * eased - 4 * t * (1 - t) * transfer.arcHeight
        };
      };
      const position = travel(progress);

      ctx.save();
      ctx.fillStyle = '#f8d99b';
      for (let i = 1; i <= 4; i++) {
        const t = progress - .055 * i;
        if (t <= 0) break;
        const trail = travel(t);
        ctx.globalAlpha = .48 - i * .08;
        ctx.beginPath();
        glint(ctx,trail.x,trail.y,4.2-i*.66);
      }

      const arrival = Math.min(1, (1 - progress) / .22);
      const scale = (.7 + .28 * Math.sin(progress * Math.PI)) * (.45 + .55 * arrival);
      ctx.globalAlpha = arrival;
      ctx.translate(position.x, position.y);
      ctx.rotate(.45 * Math.sin(progress * Math.PI) * Math.sign(WAREHOUSE_POSITION.x - transfer.x));
      ctx.scale(scale, scale);
      drawResourceIcon(ctx, transfer.resource);
      ctx.restore();
    }
  }

  renderDrops(ctx: CanvasRenderingContext2D, drops: readonly DropItem[], worldTime: number, view: ViewRect): void {
    for (const drop of drops) {
      if (!isDropVisible(view, drop.x, drop.y, drop.z)) continue;
      drop.seed ??= nextDropSeed();
      drawDropItem(ctx, drop.resource, drop.x, drop.y, drop.z, drop.age, worldTime, drop.seed, drop.vx);
    }
  }

  renderMoveTarget(ctx: CanvasRenderingContext2D, player: PlayerState, worldTime: number): void {
    const target = player.moveTarget;
    // Alvos de coleta usam o marcador de ataque, não o anel genérico de caminhada.
    if (!target || target.autoHitNode) return;

    ctx.save();
    ctx.translate(target.x,target.y);
    const wave = .5+.5*Math.sin(worldTime*4.2);
    ctx.strokeStyle='#60402e';
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.ellipse(0,0,10+wave*3,4.6+wave,0,0,Math.PI*2);
    ctx.stroke();
    ctx.lineWidth=1.45;ctx.strokeStyle='#ffd793';ctx.stroke();
    ctx.translate(0,-3*wave);
    paint(ctx,'M-4 -6L0 0 4 -6 0 -4Z','#ffe9b9',false);
    ctx.restore();
  }

  renderAttackTarget(ctx: CanvasRenderingContext2D, player: PlayerState, stats: DerivedStats): void {
    const node = player.attackTarget ?? player.moveTarget?.autoHitNode;
    if (!node || node.depleted) return;

    const attacking = player.attackTarget === node && player.swingTimer > 0;
    const inReach = Math.hypot(node.x - player.x, node.y - player.y) <= stats.reachRadius + node.radius;
    const width = Math.min(24, Math.max(13, node.radius * .7));
    const height = width * .38 + (attacking ? Math.sin(player.swingTimer / player.swingDuration*Math.PI)*1.6 : 0);
    const y = node.y + 13;

    ctx.save();
    ctx.globalAlpha *= attacking ? .5 + .5 * (player.swingTimer / player.swingDuration) : inReach ? .9 : .6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(node.x, y, width, height, 0, -.62, .62);
    ctx.moveTo(node.x - width * Math.cos(.62), y + height * Math.sin(.62));
    ctx.ellipse(node.x, y, width, height, 0, Math.PI - .62, Math.PI + .62);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#54402b';
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = inReach ? '#f4d49b' : '#e5d7bb';
    ctx.stroke();
    ctx.restore();
  }

  renderParticles(ctx: CanvasRenderingContext2D, view: ViewRect): void {
    for (const p of this.particles) {
      const margin = p.size + 2;
      if (!intersectsView(view, p.x - margin, p.y - margin, p.x + margin, p.y + margin)) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      const size = p.size*(.35+.57*p.life/p.maxLife);
      ctx.ellipse(p.x, p.y, size, size*.46, Math.atan2(p.vy,p.vx), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderCombatFeedback(ctx: CanvasRenderingContext2D, player: PlayerState, reducedMotion: boolean): void {
    if (this.damageCue) {
      const { age, angle, fainted } = this.damageCue;
      const position = fainted ? this.damageCue : player;
      const progress = age / DAMAGE_CUE_TIME;
      ctx.save();
      ctx.translate(position.x, position.y - 14);
      ctx.rotate(angle);
      ctx.translate(reducedMotion ? 24 : 21 + 9 * (1-(1-progress)**3), 0);
      ctx.globalAlpha *= 1 - progress ** 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(4, 6);
      ctx.strokeStyle = '#522c2b';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#ffad96';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    if (!this.healingHearts) return;
    const { x, y, age } = this.healingHearts;
    for (const i of [0, 1]) {
      const progress = Math.max(0, Math.min(1, (age - i * .115) / .72));
      if (!reducedMotion && (progress === 0 || progress === 1)) continue;
      const side = i === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(x + side * (8 + (reducedMotion ? 0 : 9 * progress)), y - 32 - i * 6 - (reducedMotion ? 0 : 19 * progress));
      const scale = (i === 0 ? 1.38 : 1.04) * (reducedMotion ? 1 : .82 + .18 * Math.sin(progress * Math.PI));
      ctx.scale(scale, scale);
      ctx.globalAlpha *= reducedMotion ? 1 : Math.min(1, progress * 8) * (1 - progress ** 3);
      ctx.fillStyle = i === 0 ? '#f5a2b6' : '#ffd0d9';
      ctx.strokeStyle = '#754453';
      ctx.lineWidth = .85;
      ctx.fill(HEART_SHAPE);
      ctx.stroke(HEART_SHAPE);
      ctx.beginPath();
      ctx.ellipse(-1.9, -3.65, .83, .49, -.55, 0, Math.PI * 2);
      ctx.fillStyle = '#fff0ee';
      ctx.fill();
      ctx.restore();
    }
  }

  renderCombatLoot(ctx: CanvasRenderingContext2D, view: ViewRect, zoom: number): void {
    if (!this.lootNotices.length) return;
    const scale = 1 / zoom;
    const placed: { x: number; y: number; width: number; height: number }[] = [];
    for (const notice of this.lootNotices) {
      if (notice.x < view.x0 || notice.x > view.x1 || notice.y < view.y0 || notice.y > view.y1) continue;
      ctx.save();
      ctx.font = '700 12px system-ui';
      const headingWidth = ctx.measureText(notice.name).width;
      ctx.font = '600 12px system-ui';
      const rows = notice.items.map(({ resource, count }) => ({ resource, text: '×' + count + ' ' + RESOURCES[resource].name }));
      const width = Math.ceil(Math.max(headingWidth, ...rows.map(({ text }) => ctx.measureText(text).width + 23))) + 20;
      const height = 41 + rows.length * 19;
      const x = Math.min(view.x1 - (width + 12) * scale, Math.max(view.x0 + 12 * scale, notice.x - width * scale * .5));
      const top = view.y0 + 12 * scale;
      const bottom = view.y1 - (height + 14) * scale;
      const above = notice.y - (height + 49) * scale;
      const desired = Math.max(top, Math.min(above + (notice.offsetY ?? 0) * scale, bottom));
      const neighbors = placed.filter(previous => x + width * scale > previous.x &&
        x < previous.x + previous.width);
      const candidates = [desired, ...neighbors.flatMap(previous => [
        previous.y - (height + 6) * scale, previous.y + previous.height + 6 * scale
      ])];
      const y = candidates.filter(point => point >= top && point <= bottom && neighbors.every(previous =>
        point + height * scale <= previous.y || point >= previous.y + previous.height))
        .sort((a, b) => Number(a > desired) - Number(b > desired) || Math.abs(a - desired) - Math.abs(b - desired))[0];
      if (y === undefined) {
        ctx.restore();
        continue;
      }
      if (y !== desired) notice.offsetY = (y - above) / scale;
      placed.push({ x, y, width: width * scale, height: height * scale });
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha *= Math.min(1,(LOOT_NOTICE_SECONDS - notice.age) / .35,.45+notice.age*6);
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, 7);
      ctx.fillStyle = 'rgba(39, 36, 32, .94)';
      ctx.fill();
      ctx.strokeStyle = '#9a8060';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px system-ui';
      ctx.fillStyle = '#ffeac8';
      ctx.fillText(notice.name, 10, 12);
      ctx.font = '500 10px system-ui';
      ctx.fillStyle = '#dfc495';
      ctx.fillText('Saque no chão', 10, 26);
      for (const [index, row] of rows.entries()) {
        const y = 43 + index * 19;
        ctx.save();
        ctx.translate(16, y);
        ctx.scale(.78, .78);
        drawResourceIcon(ctx, row.resource);
        ctx.restore();
        ctx.font = '600 12px system-ui';
        ctx.fillStyle = '#fff0db';
        ctx.fillText(row.text, 30, y);
      }
      ctx.restore();
    }
  }

  renderFloatingTexts(ctx: CanvasRenderingContext2D, view: ViewRect, reducedMotion = false): void {
    for (const ft of this.floatingTexts) {
      const y = reducedMotion ? ft.staticY ?? ft.y : ft.y;
      if (y - 24 > view.y1 || y + 12 < view.y0) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.font = ft.staticY === undefined ? '700 13px "Source Sans 3", system-ui, sans-serif'
        : '800 16px "Source Sans 3", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#36292cdc';
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.strokeText(ft.text,ft.x,y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, y);
      ctx.restore();
    }
  }

  renderProjectTrackerArrow(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    state: GameState, time = 0
  ): void {
    const bp = BLUEPRINTS_DEF.find(b => b.id === state.trackedBuildId && !state.builds[b.id]?.built);
    const target = getEndgameGuidePoint(state, player) ??
      (bp ? { x: bp.x + bp.w / 2, y: bp.y + bp.h / 2, range: 85 } : undefined);
    if (!target) return;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < target.range) return;

    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(player.x + Math.cos(ang) * 44, player.y + Math.sin(ang) * 44);
    ctx.rotate(ang);

    ctx.translate(2.5*Math.sin(time*3.7),0);
    ctx.fillStyle = '#ffd072';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    paint(ctx,'M-3 0H9L-4 -5Z','#fff4c7',false);
    ctx.restore();
  }
}
