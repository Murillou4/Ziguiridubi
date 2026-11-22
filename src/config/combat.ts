import type { ResourceId } from '../domain/types.ts';

export const BASE_HEALTH = 100;
export const REINFORCED_HEALTH = 130;
export const BASE_DAMAGE = 18;
export const RESEARCHED_DAMAGE = 26;
export const FAINT_DROP_LIMIT = 5;

interface EnemyDefinition {
  name: string;
  island: string;
  x: number;
  y: number;
  health: number;
  damage: number;
  radius: number;
  speed: number;
  range: number;
  windup: number;
  cooldown: number;
  loot: ResourceId;
  lootCount: number;
  night?: boolean;
  after?: EnemyKind;
  boss?: boolean;
}

export type EnemyKind = 'crow' | 'gremlin' | 'golem' | 'moth' | 'owl' | 'dockGuardian' | 'crystalMatriarch' | 'stormSpark' | 'raider';

export const ENEMIES: Record<EnemyKind, EnemyDefinition> = {
  raider: {
    name: 'Saqueador de Ferrugem', island: 'hub', x: 0, y: 0, health: 52, damage: 19,
    radius: 19, speed: 88, range: 30, windup: 0.62, cooldown: 0, loot: 'ironOre', lootCount: 0
  },
  stormSpark: {
    name: 'Faísca de Tempestade', island: 'hub', x: 0, y: 0, health: 30, damage: 14,
    radius: 16, speed: 72, range: 29, windup: 0.75, cooldown: 0, loot: 'stone', lootCount: 0
  },
  crow: {
    name: 'Corvo Sucateiro', island: 'hub', x: -245, y: 80, health: 32, damage: 0,
    radius: 15, speed: 108, range: 24, windup: 0, cooldown: 22, loot: 'wood', lootCount: 1
  },
  gremlin: {
    name: 'Gremlin de Ferrugem', island: 'hub', x: 0, y: 155, health: 54, damage: 18,
    radius: 17, speed: 105, range: 29, windup: 0.42, cooldown: 600, loot: 'ironOre', lootCount: 2
  },
  golem: {
    name: 'Golem de Ardósia', island: 'east_hill', x: 945, y: 130, health: 108, damage: 27,
    radius: 28, speed: 68, range: 49, windup: 0.72, cooldown: 36, loot: 'ironOre', lootCount: 5
  },
  moth: {
    name: 'Mariposa Corrompida', island: 'west_crystal', x: -960, y: -100, health: 74, damage: 21,
    radius: 20, speed: 154, range: 35, windup: 0.26, cooldown: 33, loot: 'etherCryst', lootCount: 3
  },
  owl: {
    name: 'Coruja Etérea Corrompida', island: 'east_hill', x: 1210, y: -135, health: 124, damage: 32,
    radius: 23, speed: 171, range: 42, windup: 0.48, cooldown: 44, loot: 'relic', lootCount: 1, night: true
  },
  dockGuardian: {
    name: 'Guardião da Doca', island: 'north_dock', x: 15, y: -730, health: 200, damage: 36,
    radius: 37, speed: 88, range: 73, windup: 0.86, cooldown: 65, loot: 'steamCore', lootCount: 3,
    after: 'golem', boss: true
  },
  crystalMatriarch: {
    name: 'Matriarca de Cristal', island: 'west_crystal', x: -1230, y: 115, health: 252, damage: 42,
    radius: 34, speed: 103, range: 61, windup: 0.72, cooldown: 75, loot: 'relic', lootCount: 2,
    after: 'dockGuardian', boss: true
  }
};

export const ENEMY_KINDS = Object.keys(ENEMIES) as EnemyKind[];
