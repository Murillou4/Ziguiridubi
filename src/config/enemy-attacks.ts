import type { EnemyKind } from './combat.ts';

export type AttackShape =
  | { kind: 'circle'; radius: number }
  | { kind: 'arc'; radius: number; halfAngle: number }
  | { kind: 'line'; length: number; halfWidth: number; charge?: true }
  | { kind: 'ring'; innerRadius: number; radius: number };

export interface EnemyAttackDefinition {
  shape: AttackShape;
  triggerRange: number;
  windup: number;
  recovery: number;
  damageScale: number;
}

interface EnemyDuel {
  speed: number;
  attacks: readonly EnemyAttackDefinition[];
  secondPhaseAttack?: EnemyAttackDefinition;
  followUp?: EnemyAttackDefinition;
}

function arc(radius: number, degrees: number, windup: number, recovery: number): EnemyAttackDefinition {
  return { shape: { kind: 'arc', radius, halfAngle: degrees * Math.PI / 360 },
    triggerRange: radius - 10, windup, recovery, damageScale: 1 };
}

function circle(radius: number, windup: number, recovery: number): EnemyAttackDefinition {
  return { shape: { kind: 'circle', radius }, triggerRange: radius - 18, windup, recovery, damageScale: 1 };
}

function line(length: number, halfWidth: number, windup: number, recovery: number, charge?: true): EnemyAttackDefinition {
  return { shape: { kind: 'line', length, halfWidth, charge }, triggerRange: length - 6,
    windup, recovery, damageScale: .85 };
}

export const ENEMY_DUELS: Record<Exclude<EnemyKind, 'crow'>, EnemyDuel> = {
  gremlin: { speed: 150, attacks: [arc(48, 120, .48, .48), line(96, 15, .52, .58, true)] },
  golem: { speed: 115, attacks: [circle(71, .72, .83), line(130, 22, .66, .78, true)] },
  moth: { speed: 185, attacks: [arc(57, 105, .45, .46), line(116, 14, .50, .54, true)] },
  owl: { speed: 205, attacks: [arc(75, 178, .54, .56), line(139, 18, .53, .60, true)] },
  dockGuardian: {
    speed: 140,
    attacks: [circle(94, .78, .90), line(172, 25, .74, .83, true)],
    followUp: { ...circle(92, .65, .92), damageScale: .75 }
  },
  crystalMatriarch: {
    speed: 165,
    attacks: [arc(97, 132, .60, .60), line(168, 22, .67, .78, true)],
    secondPhaseAttack: {
      shape: { kind: 'ring', innerRadius: 52, radius: 133 },
      triggerRange: 120, windup: .83, recovery: .91, damageScale: 1
    }
  },
  stormSpark: { speed: 105, attacks: [circle(49, .52, .59), line(90, 13, .54, .59)] },
  raider: { speed: 135, attacks: [arc(51, 120, .47, .49), line(101, 16, .52, .59, true)] }
};
