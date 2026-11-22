import { createSeededRandom } from '../core/Random.ts';
import { LEGENDARY_UPGRADES } from '../config/legendaryUpgrades.ts';
import type { GameState } from './types.ts';

export const ASCENSION_KEEP_LIMIT = 3;
export const ASCENSION_REWARD = { relic: 1, blueprints: 3 };
export const PERMANENT_CHOICE_IDS = [
  'relicCelestialCore', 'relicAncestralSail', 'relicAmberCompass',
  ...LEGENDARY_UPGRADES.map(upgrade => upgrade.id)
];

export function canAscend(state: GameState): boolean {
  return state.phase >= 9 && state.builds.ascensionBeacon?.built === true;
}

export function getNextCycleSeed(state: GameState): number {
  const random = createSeededRandom(((state.worldSeed ?? 0) ^ Math.imul(state.cycle + 1, 0x9e3779b1)) >>> 0);
  const seed = Math.floor(random() * 0x100000000);
  return seed === state.worldSeed ? (seed + 1) >>> 0 : seed;
}

export function invasionSpawnOffset(state: GameState, wave: number): { x: number; y: number } {
  const seed = (state.worldSeed ?? 0) ^ Math.imul(state.cycle + 1, 0x9e3779b1) ^
    Math.imul(state.defense.invasions + 1, 0x85ebca6b) ^ Math.imul(wave + 1, 0xc2b2ae35);
  const random = createSeededRandom(seed >>> 0);
  const side = wave % 2 ? 1 : -1;
  return {
    x: side * (76 + wave * 14 + Math.round(random() * 22)),
    y: (random() < .5 ? -1 : 1) * (44 + Math.round(random() * 28))
  };
}

export function retainedUpgrades(state: GameState, selected: readonly string[]): Record<string, number> | null {
  const unique = [...new Set(selected)];
  if (unique.length > ASCENSION_KEEP_LIMIT || unique.some(id => !PERMANENT_CHOICE_IDS.includes(id) || !(state.upgrades[id] > 0))) {
    return null;
  }
  return Object.fromEntries(unique.map(id => [id, state.upgrades[id]]));
}
