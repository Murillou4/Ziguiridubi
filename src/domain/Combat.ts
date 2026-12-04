import { BASE_DAMAGE, BASE_HEALTH, ENEMY_KINDS, REINFORCED_HEALTH, RESEARCHED_DAMAGE } from '../config/combat.ts';
import type { EnemyKind } from '../config/combat.ts';
import { RESOURCES } from '../config/resources.ts';
import type { GameState, ResearchId, ResourceId } from './types.ts';

export interface RecoveryItem {
  resource: ResourceId;
  x: number;
  y: number;
}

export interface PlayerDamageFeedback {
  x: number;
  y: number;
  lost: number;
  angle: number;
  fainted: boolean;
}

export interface CombatLoot {
  x: number;
  y: number;
  name: string;
  items: { resource: ResourceId; count: number }[];
}

export interface CombatProgress {
  health: number;
  defeats: Partial<Record<EnemyKind, number>>;
  recovery: RecoveryItem[];
}

export function createCombatProgress(): CombatProgress {
  return { health: BASE_HEALTH, defeats: {}, recovery: [] };
}

export function maxHealth(state: Pick<GameState, 'research'>): number {
  return state.research.fieldMedicine ? REINFORCED_HEALTH : BASE_HEALTH;
}

export function attackDamage(state: Pick<GameState, 'research'>): number {
  return state.research.combatTraining ? RESEARCHED_DAMAGE : BASE_DAMAGE;
}

export function normalizeCombat(raw: unknown, research: Record<ResearchId, boolean>): CombatProgress {
  const combat = createCombatProgress();
  const maximum = maxHealth({ research });
  if (!raw || typeof raw !== 'object') return { ...combat, health: maximum };
  const saved = raw as Partial<CombatProgress>;
  combat.health = typeof saved.health === 'number' && Number.isFinite(saved.health) && saved.health > 0
    ? Math.max(1, Math.min(maximum, Math.round(saved.health))) : maximum;
  for (const kind of ENEMY_KINDS) {
    const count = saved.defeats?.[kind];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) combat.defeats[kind] = count;
  }
  if (Array.isArray(saved.recovery)) {
    combat.recovery = saved.recovery.filter(item => item &&
      Object.hasOwn(RESOURCES, item.resource) && Number.isFinite(item.x) && Number.isFinite(item.y))
      .map(({ resource, x, y }) => ({ resource, x, y }));
  }
  return combat;
}
