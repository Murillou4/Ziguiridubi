import { ENEMIES } from '../config/combat.ts';
import type { AttackShape } from '../config/enemy-attacks.ts';
import type { EnemyEntity } from '../gameplay/CombatSystem.ts';
import { ENEMY_IMPACT_SECONDS } from '../gameplay/enemy-attack-area.ts';
import type { EnemyAttackArea } from '../gameplay/enemy-attack-area.ts';
import type { ViewRect } from './world-terrain.ts';

const TAU = Math.PI * 2;
const WARM = '255, 145, 110';
const CRYSTAL = '217, 163, 255';

function tint(rgb: string, alpha: number): string {
  return 'rgba(' + rgb + ', ' + alpha + ')';
}

function ease(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

type LineAttack = Extract<AttackShape, { kind: 'line' }>;

function traceShape(ctx: CanvasRenderingContext2D, shape: Exclude<AttackShape, LineAttack>): void {
  ctx.beginPath();
  switch (shape.kind) {
    case 'circle':
      ctx.arc(0, 0, shape.radius, 0, TAU);
      break;
    case 'arc':
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, shape.radius, -shape.halfAngle, shape.halfAngle);
      ctx.closePath();
      break;
    case 'ring':
      ctx.arc(0, 0, shape.radius, 0, TAU);
      ctx.moveTo(shape.innerRadius, 0);
      ctx.arc(0, 0, shape.innerRadius, 0, TAU, true);
      break;
  }
}

export function windupProgress(enemy: EnemyEntity): number {
  if (enemy.state !== 'attack') return 0;
  const duration = enemy.attack?.definition.windup ?? ENEMIES[enemy.kind].windup;
  return duration > 0 ? Math.max(0, Math.min(1, 1 - enemy.timer / duration)) : 0;
}

function visible({ origin, shape }: EnemyAttackArea, view: ViewRect): boolean {
  const extent = shape.kind === 'line' ? Math.hypot(shape.length, shape.halfWidth) : shape.radius;
  return origin.x + extent >= view.x0 && origin.x - extent <= view.x1 &&
    origin.y + extent >= view.y0 && origin.y - extent <= view.y1;
}

function drawTrail(
  ctx: CanvasRenderingContext2D, { length, halfWidth }: LineAttack, color: string,
  progress: number, reducedMotion: boolean, impact = false
): void {
  if (length <= 0) return;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * .13, -halfWidth * .83, length * .42, -halfWidth * 1.12, length * .72, -halfWidth * .87);
  ctx.quadraticCurveTo(length * .92, -halfWidth * .62, length, 0);
  ctx.quadraticCurveTo(length * .92, halfWidth * .62, length * .72, halfWidth * .87);
  ctx.bezierCurveTo(length * .42, halfWidth * 1.12, length * .13, halfWidth * .83, 0, 0);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, -halfWidth, 0, halfWidth);
  const strength = impact ? .20 : reducedMotion ? .27 + .22 * progress : .29;
  fill.addColorStop(0, tint(color, 0));
  fill.addColorStop(.33, tint(color, strength * .6));
  fill.addColorStop(.5, tint(color, strength));
  fill.addColorStop(.67, tint(color, strength * .6));
  fill.addColorStop(1, tint(color, 0));
  ctx.fillStyle = fill;
  ctx.fill();

  if (!reducedMotion && !impact) {
    const head = length * (.13 + .81 * progress);
    const glowSize = Math.min(length * .24, 31);
    ctx.save();
    ctx.clip();
    ctx.translate(head, 0);
    ctx.scale(glowSize, halfWidth);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, tint('255, 209, 155', .65));
    glow.addColorStop(1, tint(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  if (impact) return;

  const tip = length * (reducedMotion ? .82 : .23 + .69 * progress);
  const size = Math.min(10, halfWidth * .55, length * .15);
  ctx.beginPath();
  ctx.moveTo(tip - size, -size * .66);
  ctx.quadraticCurveTo(tip - size * .35, -size * .55, tip, 0);
  ctx.quadraticCurveTo(tip - size * .35, size * .55, tip - size, size * .66);
  // The short curves mark the lateral reach without closing either end of the trail.
  for (const side of [-1, 1]) {
    ctx.moveTo(length * .40, side * halfWidth * .91);
    ctx.quadraticCurveTo(length * .52, side * halfWidth, length * .68, side * halfWidth * .92);
  }
  ctx.strokeStyle = 'rgba(50, 25, 24, .7)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = tint('255, 207, 159', .80);
  ctx.lineWidth = 1.15;
  ctx.stroke();
}

function drawSweep(
  ctx: CanvasRenderingContext2D, shape: Exclude<AttackShape, LineAttack>, color: string, progress: number
): void {
  if (progress <= 0) return;
  if (shape.kind === 'arc') {
    const start = -shape.halfAngle;
    const edge = start + 2 * shape.halfAngle * progress;
    const gradient = ctx.createConicGradient(start, 0, 0);
    const end = (edge - start) / TAU;
    gradient.addColorStop(0, tint(color, .20));
    gradient.addColorStop(end * .7, tint(color, .23));
    gradient.addColorStop(end, tint(color, .55));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, shape.radius, start, edge);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    return;
  }

  const inner = shape.kind === 'ring' ? shape.innerRadius : 0;
  const edge = inner + (shape.radius - inner) * progress;
  const gradient = ctx.createRadialGradient(0, 0, Math.max(inner, edge - 20), 0, 0, edge);
  gradient.addColorStop(0, tint(color, .20));
  gradient.addColorStop(1, tint(color, .55));
  ctx.beginPath();
  ctx.arc(0, 0, edge, 0, TAU);
  ctx.fillStyle = gradient;
  ctx.fill();
}

function drawWarning(
  ctx: CanvasRenderingContext2D, area: EnemyAttackArea, progress: number, reducedMotion: boolean
): void {
  const { origin, angle, shape } = area;
  const color = shape.kind === 'ring' ? CRYSTAL : WARM;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(angle);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (shape.kind === 'line') {
    drawTrail(ctx, shape, color, progress, reducedMotion);
    ctx.restore();
    return;
  }

  traceShape(ctx, shape);
  ctx.fillStyle = tint(color, reducedMotion ? .16 + .18 * progress : .16);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(36, 22, 32, .82)';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = tint(color, .78 + .22 * progress);
  ctx.lineWidth = 1.15;
  ctx.stroke();

  ctx.clip('evenodd');
  if (!reducedMotion) drawSweep(ctx, shape, color, progress);
  const arc = shape.kind === 'arc' ? shape.halfAngle : Math.PI;
  ctx.beginPath();
  ctx.arc(0,0,Math.max(1,shape.radius-3),-arc,-arc+arc*2*progress);
  ctx.strokeStyle = '#ffe7af';
  ctx.lineWidth=1.85;
  ctx.stroke();
  ctx.restore();
}

function drawImpact(ctx: CanvasRenderingContext2D, impact: NonNullable<EnemyEntity['impact']>): void {
  const { origin, angle, shape } = impact.area;
  const opacity = ease(impact.remaining / ENEMY_IMPACT_SECONDS);
  const color = shape.kind === 'ring' ? CRYSTAL : WARM;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(angle);
  if (shape.kind === 'line') {
    ctx.globalAlpha *= opacity;
    drawTrail(ctx, shape, color, 1, false, true);
    ctx.restore();
    return;
  }
  traceShape(ctx, shape);
  ctx.fillStyle = tint(color, .26 * opacity);
  ctx.fill('evenodd');
  ctx.strokeStyle = tint(color, .85 * opacity);
  ctx.lineWidth = 1 + (1-opacity)*5;
  ctx.stroke();
  ctx.restore();
}

const MISSILE_FALL_SECONDS = .35;

function drawAerialTarget(ctx: CanvasRenderingContext2D, area: EnemyAttackArea, progress: number): void {
  if (area.shape.kind !== 'circle') return;
  const { origin, shape } = area;
  const radius = shape.radius;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fillStyle = tint(WARM, .13 + .14 * progress);
  ctx.fill();
  ctx.strokeStyle = '#492e2b';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#ee976f';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius - 4, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
  ctx.strokeStyle = '#ffe2a9';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    ctx.moveTo(x * 9, y * 9);
    ctx.lineTo(x * 15, y * 15);
  }
  ctx.strokeStyle = '#ffd7a2';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function renderEnemyProjectiles(
  ctx: CanvasRenderingContext2D, enemies: readonly EnemyEntity[], view: ViewRect, reducedMotion: boolean
): void {
  for (const enemy of enemies) {
    if (!enemy.attack?.definition.aerialImpact || enemy.timer > MISSILE_FALL_SECONDS ||
        !visible(enemy.attack.area, view)) continue;
    const { x, y } = enemy.attack.area.origin;
    const progress = Math.max(0, 1 - enemy.timer / MISSILE_FALL_SECONDS);
    const height = reducedMotion ? 24 : 166 * (1 - progress ** 1.7);
    ctx.save();
    ctx.translate(x, y - height);
    if (!reducedMotion) {
      const trail = ctx.createLinearGradient(0, -52, 0, -8);
      trail.addColorStop(0, 'rgba(255, 161, 100, 0)');
      trail.addColorStop(1, 'rgba(255, 205, 122, .78)');
      ctx.fillStyle = trail;
      ctx.beginPath();
      ctx.moveTo(-2, -52);
      ctx.quadraticCurveTo(4, -39, 6, -10);
      ctx.lineTo(-6, -10);
      ctx.quadraticCurveTo(-5, -41, -2, -52);
      ctx.fill();
    }
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(-5, -1);
    ctx.lineTo(-5, -13);
    ctx.lineTo(-9, -18);
    ctx.lineTo(-4, -17);
    ctx.lineTo(0, -20);
    ctx.lineTo(4, -17);
    ctx.lineTo(9, -18);
    ctx.lineTo(5, -13);
    ctx.lineTo(5, -1);
    ctx.closePath();
    ctx.fillStyle = '#c28e60';
    ctx.strokeStyle = '#463737';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f9ce8f';
    ctx.fillRect(-1.8, -14, 2.3, 13);
    ctx.fillStyle='#6d4342';
    ctx.fillRect(-5,-10,10,2);
    ctx.fillStyle='#ffeca6';ctx.fillRect(-3,-10,3,1.15);
    ctx.restore();
  }
}

export function renderEnemyTelegraphs(
  ctx: CanvasRenderingContext2D, enemies: readonly EnemyEntity[], view: ViewRect, reducedMotion: boolean
): void {
  for (const enemy of enemies) {
    if (!reducedMotion && enemy.impact && visible(enemy.impact.area, view)) drawImpact(ctx, enemy.impact);
    if (enemy.state !== 'attack' && enemy.state !== 'charge') continue;
    const area: EnemyAttackArea = enemy.attack?.area ?? {
      origin: enemy, angle: 0, shape: { kind: 'circle', radius: ENEMIES[enemy.kind].range + 9 }
    };
    if (!visible(area, view)) continue;
    const progress = enemy.state === 'charge' ? 1 : ease(windupProgress(enemy));
    if (enemy.attack?.definition.aerialImpact) drawAerialTarget(ctx, area, windupProgress(enemy));
    else drawWarning(ctx, area, progress, reducedMotion);
  }
}
