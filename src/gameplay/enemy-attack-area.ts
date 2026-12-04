import type { AttackShape, EnemyAttackDefinition } from '../config/enemy-attacks.ts';
import type { Position } from './defense-areas.ts';

export const ENEMY_IMPACT_SECONDS = .26;

export interface EnemyAttackArea {
  origin: Position;
  angle: number;
  shape: AttackShape;
}

export interface EnemyAttack {
  area: EnemyAttackArea;
  definition: EnemyAttackDefinition;
  followUp?: EnemyAttackDefinition;
}

export function attackContains({ origin, angle, shape }: EnemyAttackArea, position: Position): boolean {
  const dx = position.x - origin.x;
  const dy = position.y - origin.y;
  if (shape.kind === 'line') {
    const forward = dx * Math.cos(angle) + dy * Math.sin(angle);
    const side = dy * Math.cos(angle) - dx * Math.sin(angle);
    return forward >= 0 && forward <= shape.length && Math.abs(side) <= shape.halfWidth;
  }

  const range = Math.hypot(dx, dy);
  if (range > shape.radius) return false;
  if (shape.kind === 'ring') return range >= shape.innerRadius;
  if (shape.kind === 'circle' || range === 0) return true;
  return dx * Math.cos(angle) + dy * Math.sin(angle) >= range * Math.cos(shape.halfAngle);
}

export function clipCharge(area: EnemyAttackArea, canMove: (x: number, y: number) => boolean): EnemyAttackArea {
  const { shape, origin, angle } = area;
  if (shape.kind !== 'line' || !shape.charge) return area;

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const steps = Math.ceil(shape.length / 4);
  let length = 0;
  for (let i = 1; i <= steps; i++) {
    const next = shape.length * i / steps;
    if (!canMove(origin.x + dx * next, origin.y + dy * next)) break;
    length = next;
  }
  return { ...area, shape: { ...shape, length } };
}
