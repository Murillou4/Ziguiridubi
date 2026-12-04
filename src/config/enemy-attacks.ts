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
  aerialImpact?: true;
  followUp?: { attack: EnemyAttackDefinition; belowHalfHealth?: true };
}

interface EnemyDuel {
  speed: number;
  attacks: readonly EnemyAttackDefinition[];
  secondPhaseAttack?: EnemyAttackDefinition;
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

const dockMissiles: EnemyAttackDefinition = {
  ...circle(54, .85, .85), triggerRange: 185, damageScale: 30 / 36, aerialImpact: true,
  followUp: {
    attack: {
      ...circle(54, .67, .85), triggerRange: 185, damageScale: 24 / 36, aerialImpact: true,
      followUp: {
        attack: { ...circle(54, .60, .85), triggerRange: 185, damageScale: 24 / 36, aerialImpact: true },
        belowHalfHealth: true
      }
    }
  }
};

export const ENEMY_DUELS: Record<Exclude<EnemyKind, 'crow'>, EnemyDuel> = {
  gremlin: { speed: 178, attacks: [arc(57, 146, .45, .43), line(116, 20, .47, .47, true)] },
  golem: { speed: 155, attacks: [circle(86, .63, .68), line(150, 27, .59, .67, true)] },
  miniGolem: { speed: 128, attacks: [arc(38, 115, .50, .72)] },
  moth: {
    speed: 210,
    attacks: [
      arc(70, 146, .43, .43),
      { ...line(132, 19, .47, .49, true), followUp: { attack: { ...arc(68, 142, .45, .56), damageScale: .70 } } }
    ]
  },
  owl: { speed: 205, attacks: [arc(75, 178, .54, .56), line(139, 18, .53, .60, true)] },
  dockGuardian: {
    speed: 170,
    attacks: [
      circle(108, .69, .74),
      {
        ...line(185, 31, .67, .72, true),
        followUp: { attack: { ...circle(110, .58, .83), damageScale: .75 }, belowHalfHealth: true }
      },
      dockMissiles
    ]
  },
  crystalMatriarch: {
    speed: 190,
    attacks: [arc(110, 150, .54, .54), line(180, 28, .60, .66, true)],
    secondPhaseAttack: {
      shape: { kind: 'ring', innerRadius: 48, radius: 152 },
      triggerRange: 138, windup: .73, recovery: .76, damageScale: 1,
      followUp: { attack: { ...arc(83, 104, .56, .72), damageScale: .75 } }
    }
  },
  stormSpark: { speed: 135, attacks: [circle(61, .49, .49), line(108, 17, .49, .49)] },
  raider: { speed: 165, attacks: [arc(60, 141, .44, .39), line(118, 22, .48, .49, true)] }
};
