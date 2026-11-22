import { MAX_EQUIPMENT_WEAR, STORM_COOLDOWN_SECONDS, TOWER_MAGAZINE, WATCHED_MACHINES } from '../config/defense.ts';
import type { WatchedMachine } from '../config/defense.ts';
import { DRONE_KINDS, DRONE_MODELS } from '../config/drones.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import { getDroneCount } from './DroneFleet.ts';
import type { DroneEntity, GameState } from './types.ts';

export interface DefenseProgress {
  ammo: number;
  cooldown: number;
  raidSeconds: number;
  invasions: number;
  invasionProtected: Partial<Record<WatchedMachine, number>>;
  wear: Record<string, number>;
  protected: Partial<Record<WatchedMachine, number>>;
}

export function createDefense(): DefenseProgress {
  return { ammo: 0, cooldown: 0, raidSeconds: 0, invasions: 0, invasionProtected: {}, wear: {}, protected: {} };
}

export function normalizeDefense(raw: unknown): DefenseProgress {
  const defense = createDefense();
  if (!raw || typeof raw !== 'object') return defense;
  const saved = raw as Partial<DefenseProgress>;
  if (typeof saved.ammo === 'number' && Number.isInteger(saved.ammo)) {
    defense.ammo = Math.max(0, Math.min(TOWER_MAGAZINE, saved.ammo));
  }
  if (Number.isFinite(saved.cooldown)) defense.cooldown = Math.max(0, Math.min(STORM_COOLDOWN_SECONDS, saved.cooldown!));
  if (Number.isFinite(saved.raidSeconds)) defense.raidSeconds = Math.max(0, Math.min(75, saved.raidSeconds!));
  if (Number.isSafeInteger(saved.invasions) && saved.invasions! >= 0) defense.invasions = saved.invasions!;
  for (const [id, wear] of Object.entries(saved.wear ?? {})) {
    if (isEquipmentKey(id) && Number.isInteger(wear) && wear > 0) defense.wear[id] = Math.min(MAX_EQUIPMENT_WEAR, wear);
  }
  for (const id of WATCHED_MACHINES) {
    const defended = saved.invasionProtected?.[id];
    if (typeof defended === 'number' && Number.isSafeInteger(defended) && defended > 0) defense.invasionProtected[id] = defended;
    const count = saved.protected?.[id];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) defense.protected[id] = count;
  }
  return defense;
}

const isEquipmentKey = (key: string): boolean =>
  key === 'steamTower' || WATCHED_MACHINES.some(id => id === key) || /^(lumber|miner|iron|crystal)-[1-3]$/.test(key);

export function droneEquipmentKey(drone: Pick<DroneEntity, 'kind' | 'slot'>): string {
  return `${drone.kind}-${(drone.slot ?? 0) + 1}`;
}

export function changeWear(state: GameState, key: string, delta: number): void {
  const wear = Math.max(0, Math.min(MAX_EQUIPMENT_WEAR, (state.defense.wear[key] ?? 0) + delta));
  if (wear) state.defense.wear[key] = wear;
  else delete state.defense.wear[key];
}

export function equipmentEfficiency(state: GameState, key: string): number {
  return 1 - (state.defense.wear[key] ?? 0) * .004;
}

export function getServiceableEquipment(state: GameState): { id: string; name: string }[] {
  const buildings = BLUEPRINTS_DEF.filter(bp => state.builds[bp.id]?.built &&
    (bp.id === 'steamTower' || WATCHED_MACHINES.some(id => id === bp.id))).map(({ id, name }) => ({ id, name }));
  const drones = DRONE_KINDS.flatMap(kind => Array.from({ length: getDroneCount(state, kind) }, (_, slot) => ({
    id: droneEquipmentKey({ kind, slot }), name: `${DRONE_MODELS[kind].name} #${slot + 1}`
  })));
  return [...buildings, ...drones];
}

export function countDefenses(state: GameState, id: WatchedMachine, invasion?: boolean): number {
  return (invasion ? state.defense.invasionProtected[id] : state.defense.protected[id]) ?? 0;
}

export function isDefenseAvailable(state: GameState): boolean {
  return state.phase >= 2 && (!state.tutorialStep || state.tutorialStep === 'done');
}
