import { DRONE_KINDS, DRONE_MODELS, DRONES_PER_CATEGORY } from '../config/drones.ts';
import { CARGO_BONUS, DRONE_MODES, DRONE_MODULES, DRONE_SUPPORT, DRONE_SURVEYS, DRONE_SURVEY_IDS,
  MAGNET_RETURN_MULTIPLIER, SPEED_MULTIPLIER, SURVEY_INTERACT_RANGE } from '../config/droneFleet.ts';
import type { DerivedStats, DroneFleetState, DroneKind, DroneLoadout, DroneMode, DroneModuleId, DroneSurveyId, GameState } from './types.ts';

export function createDroneFleet(): DroneFleetState {
  const empty = (): DroneLoadout => ({ owned: [], equipped: [], mode: 'standard' });
  return {
    technology: 1,
    categories: { lumber: empty(), miner: empty(), iron: empty(), crystal: empty() },
    explorer: { owned: false, active: null, elapsed: 0, discoveries: {} }
  };
}

function isModule(value: unknown): value is DroneModuleId {
  return typeof value === 'string' && Object.hasOwn(DRONE_MODULES, value);
}

export function normalizeDroneFleet(raw: unknown): DroneFleetState {
  const fleet = createDroneFleet();
  if (!raw || typeof raw !== 'object') return fleet;
  const saved = raw as Partial<DroneFleetState>;
  if (saved.technology === 2 || saved.technology === 3) fleet.technology = saved.technology;

  for (const kind of DRONE_KINDS) {
    const loadout = saved.categories?.[kind];
    if (!loadout) continue;
    const owned = Array.isArray(loadout.owned) ? [...new Set(loadout.owned.filter(isModule))] : [];
    const equipped = Array.isArray(loadout.equipped)
      ? [...new Set(loadout.equipped.filter(id => isModule(id) && owned.includes(id)))].slice(0, fleet.technology) : [];
    const mode: DroneMode = typeof loadout.mode === 'string' && Object.hasOwn(DRONE_MODES, loadout.mode) &&
        DRONE_MODES[loadout.mode].technology <= fleet.technology
      ? loadout.mode : 'standard';
    fleet.categories[kind] = { owned, equipped, mode };
    const support = loadout.support;
    if (support && Object.hasOwn(DRONE_SUPPORT, support) && DRONE_SUPPORT[support].technology <= fleet.technology) {
      fleet.categories[kind].support = support;
    }
  }

  const explorer = saved.explorer;
  if (fleet.technology < 2 || explorer?.owned !== true) return fleet;
  fleet.explorer.owned = true;
  for (const id of DRONE_SURVEY_IDS) {
    const discovery = explorer.discoveries?.[id];
    if (DRONE_SURVEYS[id].technology <= fleet.technology && (discovery === 'found' || discovery === 'claimed')) {
      fleet.explorer.discoveries[id] = discovery;
    }
  }
  const active = explorer.active;
  if (typeof active === 'string' && Object.hasOwn(DRONE_SURVEYS, active) &&
      DRONE_SURVEYS[active].technology <= fleet.technology && Number.isFinite(explorer.elapsed) &&
      explorer.elapsed >= 0 && explorer.elapsed < DRONE_SURVEYS[active].duration) {
    fleet.explorer.active = active;
    fleet.explorer.elapsed = explorer.elapsed;
  }
  return fleet;
}

export function getDroneOperationalStats(state: GameState, stats: DerivedStats, kind: DroneKind) {
  const { equipped, mode } = state.droneFleet.categories[kind];
  const cargo = equipped.includes('cargo');
  const capacity = stats.droneCap + (cargo ? CARGO_BONUS : 0);
  const magnet = equipped.includes('magnet');
  return {
    capacity,
    speed: stats.droneSpeedMult * (equipped.includes('speed') ? SPEED_MULTIPLIER : 1),
    returnSpeed: magnet ? MAGNET_RETURN_MULTIPLIER : 1,
    magnet,
    mode,
    combineLoads: cargo && mode !== 'express',
    deliveryTarget: mode === 'express' ? Math.ceil(capacity / 2) : capacity
  };
}

export function getDroneCount(state: GameState, kind: DroneKind): number {
  const level = state.upgrades[DRONE_MODELS[kind].upgrade];
  return Number.isFinite(level) ? Math.min(DRONES_PER_CATEGORY, Math.max(0, Math.floor(level))) : 0;
}

export function getNearbyDroneCache(state: GameState, x: number, y: number): DroneSurveyId | undefined {
  return DRONE_SURVEY_IDS.find(id => {
    const site = DRONE_SURVEYS[id];
    return state.droneFleet.explorer.discoveries[id] === 'found' && state.builds[site.bridge]?.built &&
      Math.hypot(x - site.x, y - site.y) < SURVEY_INTERACT_RANGE;
  });
}
