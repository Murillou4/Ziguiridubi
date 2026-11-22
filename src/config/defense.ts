export const DEFENSE_RADIUS = { crystalLantern: 104, lightningRod: 178, steamTower: 155, repairPost: 140 };
export const WATCHED_MACHINES = ['furnace', 'gearWorkshop', 'sawmill'] as const;
export type WatchedMachine = typeof WATCHED_MACHINES[number];
export const REPAIR_COST = { ironIngot: 2, gears: 1 };
export const MAX_EQUIPMENT_WEAR = 80;

export const STORM_WARNING_SECONDS = 10;
export const STORM_RECOVERY_SECONDS = 14;
export const STORM_COOLDOWN_SECONDS = 120;
export const LIGHTNING_RADIUS = 49;
export const TOWER_MAGAZINE = 12;
export const TOWER_RELOAD_COST = { wood: 2, ironIngot: 1 };
export const TOWER_RELOAD_SHOTS = 4;

export const THREATS = {
  1: { duration: 18, sparks: 1, strikes: 1, reward: 12 },
  2: { duration: 22, sparks: 2, strikes: 2, reward: 22 },
  3: { duration: 28, sparks: 3, strikes: 3, reward: 34 }
} as const;
export type ThreatLevel = keyof typeof THREATS;
