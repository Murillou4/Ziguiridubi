import { drawSlateGolem } from './slate-golem.ts';
import { drawDockGuardian } from './dock-guardian.ts';
import { paintGremlin } from './rust-creatures.ts';
import { ENEMIES } from '../config/combat.ts';
import type { EnemyKind } from '../config/combat.ts';
import type { AttackShape } from '../config/enemy-attacks.ts';
import type { PlayerState } from '../domain/types.ts';
import type { EnemyEntity } from '../gameplay/CombatSystem.ts';
import { drawBird, drawInsect } from './world-fauna.ts';
import type { ViewRect } from './world-terrain.ts';

const colors: Record<EnemyKind, [string, string, string]> = {
  raider: ['#78664d', '#be8565', '#ffbe88'],
  stormSpark: ['#9e7d57', '#b7d9db', '#fff0ad'],
  crow: ['#344453', '#576a72', '#e6b36c'],
  gremlin: ['#586e46', '#ac7850', '#f4be73'],
  golem: ['#4f625b', '#829489', '#ffbd83'],
  moth: ['#706183', '#c8a4d0', '#f3d299'],
  owl: ['#524869', '#9b8aa8', '#f7ca83'],
  dockGuardian: ['#546a76', '#a7926e', '#b7e7dd'],
  crystalMatriarch: ['#56446f', '#ad70a8', '#ffe0a1']
};

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, angle: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#242b2a';
  ctx.lineWidth = 1.35;
  ctx.stroke();
}

function contour(ctx: CanvasRenderingContext2D, color: string, points: number[][]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#27282a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function traceAttack(ctx: CanvasRenderingContext2D, shape: AttackShape): void {
  ctx.beginPath();
  switch (shape.kind) {
    case 'circle':
      ctx.arc(0, 0, shape.radius, 0, Math.PI * 2);
      break;
    case 'arc':
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, shape.radius, -shape.halfAngle, shape.halfAngle);
      ctx.closePath();
      break;
    case 'line':
      ctx.rect(0, -shape.halfWidth, shape.length, shape.halfWidth * 2);
      break;
    case 'ring':
      ctx.arc(0, 0, shape.radius, 0, Math.PI * 2);
      ctx.moveTo(shape.innerRadius, 0);
      ctx.arc(0, 0, shape.innerRadius, 0, Math.PI * 2, true);
      break;
  }
}

function windupProgress(enemy: EnemyEntity): number {
  if (enemy.state !== 'attack') return 0;
  const duration = enemy.attack?.definition.windup ?? ENEMIES[enemy.kind].windup;
  return duration > 0 ? Math.max(0, Math.min(1, 1 - enemy.timer / duration)) : 0;
}

export function renderEnemyTelegraphs(ctx: CanvasRenderingContext2D, enemies: readonly EnemyEntity[], view: ViewRect): void {
  for (const enemy of enemies) {
    const active = enemy.state === 'attack' || enemy.state === 'charge';
    if (!active && !enemy.impactArea) continue;
    const { origin, angle, shape } = (active ? enemy.attack?.area : enemy.impactArea) ?? {
      origin: enemy, angle: 0, shape: { kind: 'circle', radius: ENEMIES[enemy.kind].range + 9 } as const
    };
    const extent = shape.kind === 'line' ? Math.hypot(shape.length, shape.halfWidth) : shape.radius;
    if (origin.x + extent < view.x0 || origin.x - extent > view.x1 ||
        origin.y + extent < view.y0 || origin.y - extent > view.y1) continue;
    const charging = enemy.state === 'charge';
    const progress = charging ? 1 : windupProgress(enemy);
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.rotate(angle);
    traceAttack(ctx, shape);
    if (!active) {
      ctx.globalAlpha *= Math.min(1, (enemy.strike ?? 0) / .22);
      ctx.fillStyle = shape.kind === 'ring' ? 'rgba(228, 153, 255, .44)' : 'rgba(255, 140, 89, .42)';
      ctx.fill('evenodd');
      ctx.restore();
      continue;
    }
    ctx.fillStyle = shape.kind === 'ring'
      ? 'rgba(179, 99, 214, .22)'
      : 'rgba(218, 90, 63, .17)';
    ctx.fill('evenodd');
    ctx.strokeStyle = '#4d2625';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = shape.kind === 'ring' ? '#ecbaff' : '#ffd09c';
    ctx.lineWidth = 1.4 + progress * .9;
    ctx.stroke();
    ctx.save();
    ctx.clip('evenodd');
    ctx.fillStyle = shape.kind === 'ring' ? 'rgba(228, 153, 255, .28)' : 'rgba(255, 140, 89, .32)';
    if (shape.kind === 'line') {
      ctx.fillRect(0, -shape.halfWidth, charging ? enemy.chargeProgress ?? 0 : shape.length * progress,
        shape.halfWidth * 2);
    } else {
      ctx.beginPath();
      const inside = shape.kind === 'ring' ? shape.innerRadius : 0;
      ctx.arc(0, 0, inside + (shape.radius - inside) * progress, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }
}

export function renderEnemies(
  ctx: CanvasRenderingContext2D, enemies: readonly EnemyEntity[], player: PlayerState, view: ViewRect, time: number
): void {
  for (const enemy of enemies) {
    const { x, y, kind } = enemy;
    if (x < view.x0 - 125 || x > view.x1 + 125 || y < view.y0 - 125 || y > view.y1 + 125) continue;
    const def = ENEMIES[kind];
    const [base, light, eye] = colors[kind];
    const flying = kind === 'stormSpark' || kind === 'moth' || kind === 'owl' || kind === 'crystalMatriarch';
    const fleeing = enemy.state === 'flee';
    const walkingHome = kind === 'crow' && enemy.state === 'idle' && Math.hypot(x - enemy.home.x, y - enemy.home.y) > 1;
    const moving = walkingHome || fleeing || enemy.state === 'pursue' || enemy.state === 'charge' ||
      (enemy.state === 'return' && enemy.timer === 0);
    const s = def.radius / 18;
    const flyingCrow = kind === 'crow' && fleeing;
    const windup = windupProgress(enemy);
    let lift = 0;
    if (flyingCrow) {
      const duration = enemy.stolen ? 5 : 1.25;
      lift = 8 * Math.min(1, Math.max(0, duration - enemy.timer) * 5, enemy.timer * 5);
    } else if (flying) {
      lift = 7 + Math.sin(time * (moving ? 11 : 5)) * 3;
    } else if (moving && kind !== 'crow' && kind !== 'golem' && kind !== 'dockGuardian') {
      lift = Math.abs(Math.sin(time * 12)) * 3;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#20252250';
    ctx.beginPath();
    ctx.ellipse(0, 0, def.radius * 0.8, def.radius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(0, -lift - (kind === 'crow' ? 0 : 9 * s));
    ctx.scale(s * enemy.facing, s);
    const body = enemy.hit > 0 ? '#fae6bb' : base;
    if (kind === 'stormSpark') {
      contour(ctx, light, [[-11, -7], [-18, 0], [-9, 5], [-3, 0]]);
      contour(ctx, light, [[11, -7], [18, 0], [9, 5], [3, 0]]);
      contour(ctx, body, [[0, -13], [11, -3], [7, 7], [1, 12], [-8, 7], [-11, -3]]);
      contour(ctx, eye, [[1, -10], [-4, 0], [0, 0], [-2, 8], [6, -2], [2, -2]]);
    } else if (kind === 'moth' || kind === 'crystalMatriarch') {
      ctx.scale(1.28, 1.28);
      drawInsect(ctx, true, body, eye, time, 0, true);
      if (kind === 'crystalMatriarch') contour(ctx, light, [[-4, -11], [0, -8], [4, -11], [1, -5], [-1, -5]]);
    } else if (kind === 'crow' || kind === 'owl') {
      drawBird(ctx, kind, body, light, fleeing ? time * 1.3 : time, 0, flyingCrow || kind === 'owl', moving);
    } else if (kind === 'gremlin') {
      paintGremlin(ctx, body, moving ? Math.sin(time * (fleeing ? 24 : 15)) * 3.5 : 0);
    } else if (kind === 'raider') {
      const stride = moving ? Math.sin(time * (fleeing ? 30 : 19)) * (fleeing ? 4 : 2.5) : 0;
      ellipse(ctx, -6 + stride, 6 - Math.max(0, stride), 6, 4, -0.4, light);
      ellipse(ctx, 7 - stride, 7 + Math.min(0, stride), 5.5, 3.5, 0.25, base);
      ellipse(ctx, -3, -1, 11, 8, 0.34, body);
      contour(ctx, light, [[-8, -5], [-14, -16], [-3, -11], [3, -12], [14, -17], [13, -6]]);
      ellipse(ctx, 5, -6, 9, 6.5, 0.16, body);
      ellipse(ctx, 8, -7, 2.1, 1.6, 0, eye);
      contour(ctx, light, [[10, -2], [19, 0], [14, 6], [10, 4]]);
    } else if (kind === 'golem') {
      drawSlateGolem(ctx, time, moving, windup, enemy.hit > 0);
    } else if (kind === 'dockGuardian') {
      drawDockGuardian(ctx, time, moving, windup, enemy.strike ?? 0, enemy.hit);
    } else {
      for (const side of [-1, 1]) {
        contour(ctx, light, [[side * 6, 1], [side * 13, 1], [side * 15, 10], [side * 5, 10]]);
        ellipse(ctx, side * 12, -1, 5, 7.5, side * -0.25, light);
      }
      contour(ctx, body, [[-13, -4], [-9, -13], [6, -14], [14, -4], [11, 6], [-9, 5]]);
      contour(ctx, light, [[-7, -12], [-3, -19], [6, -19], [11, -13], [6, -8], [-6, -8]]);
      ellipse(ctx, 5, -13, 2.1, 1.8, 0, eye);
      if (def.boss) contour(ctx, eye, [[2, -7], [5, -2], [2, 3], [-1, -2]]);
    }
    ctx.restore();

    const maximum = enemy.maxHealth ?? def.health;
    if (def.boss || enemy.health < maximum || Math.hypot(player.x - x, player.y - y) < 104) {
      const bar = def.boss ? 64 : 44;
      const top = -lift - (kind === 'dockGuardian' ? 45 : kind === 'golem' ? 40 : kind === 'gremlin' || kind === 'owl' ? 36 : 24) * s;
      ctx.fillStyle = '#241f23';
      ctx.fillRect(-bar / 2, top, bar, 4);
      ctx.fillStyle = '#f3af7c';
      ctx.fillRect(1 - bar / 2, top + 1, (bar - 2) * enemy.health / maximum, 2);
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#292527';
      ctx.lineWidth = 3;
      ctx.strokeText(def.name, 0, top - 5);
      ctx.fillStyle = '#fff0d6';
      ctx.fillText(def.name, 0, top - 5);
    }
    ctx.restore();
  }
}
