import { DRONE_STATION_POSITION } from '../config/buildings.ts';
import { REPAIR_COST } from '../config/defense.ts';
import { changeWear, getServiceableEquipment } from '../domain/Defense.ts';
import { DRONE_MODELS } from '../config/drones.ts';
import { DRONE_MODES, DRONE_MODULES, DRONE_SUPPORT, DRONE_SURVEYS, DRONE_TECHNOLOGY_COSTS, EXPLORER_COST,
  SURVEY_INTERACT_RANGE } from '../config/droneFleet.ts';
import { LEGENDARY_UPGRADE_IDS } from '../config/legendaryUpgrades.ts';
import { RESOURCES } from '../config/resources.ts';
import type { CostMap, DroneKind, DroneMode, DroneModuleId, DroneSupport, DroneSurveyId, GameState, PlayerState,
  ResourceId } from '../domain/types.ts';
import { EventBus } from '../core/EventBus.ts';
import { InventorySystem } from './InventorySystem.ts';
import { getDroneCount } from '../domain/DroneFleet.ts';
import { isExplorerReservedForAirship } from '../domain/Airship.ts';

export class DroneFleetSystem {
  constructor(private inventory: InventorySystem, private events: EventBus) {}

  canService(state: GameState, player: PlayerState, id: string): boolean {
    return Boolean(state.builds.droneStation?.built && state.defense.wear[id] &&
      Math.hypot(player.x - DRONE_STATION_POSITION.x, player.y - DRONE_STATION_POSITION.y) <= 95 &&
      getServiceableEquipment(state).some(item => item.id === id) && this.inventory.canAfford(state, player, REPAIR_COST));
  }

  serviceEquipment(state: GameState, player: PlayerState, id: string): boolean {
    if (!this.canService(state, player, id) || !this.inventory.spendCost(state, player, REPAIR_COST)) return false;
    changeWear(state, id, -100);
    if (state.machines[id]) delete state.machines[id].disabledFor;
    this.events.emit('equipment:serviced', id);
    this.save('Equipamento reparado · integridade 100%.');
    return true;
  }

  isUnlocked(state: GameState): boolean {
    return state.builds.droneStation?.built === true && state.research.droneNavigation &&
      (state.upgrades[LEGENDARY_UPGRADE_IDS.automationCore] ?? 0) > 0;
  }

  ownsCategory(state: GameState, kind: DroneKind): boolean {
    return Object.hasOwn(DRONE_MODELS, kind) && getDroneCount(state, kind) > 0;
  }

  getNextTechnologyCost(state: GameState): CostMap | undefined {
    const level = state.droneFleet.technology;
    return level === 3 ? undefined : DRONE_TECHNOLOGY_COSTS[level === 1 ? 2 : 3];
  }

  upgradeTechnology(state: GameState, player: PlayerState): boolean {
    const cost = this.getNextTechnologyCost(state);
    if (!cost || !this.isUnlocked(state) || !this.inventory.spendCost(state, player, cost)) return false;
    state.droneFleet.technology = state.droneFleet.technology === 1 ? 2 : 3;
    this.save(state.droneFleet.technology === 2 ? 'Tecnologia Mk II disponível.' : 'Tecnologia Mk III disponível.');
    return true;
  }

  canFabricate(state: GameState, player: PlayerState, kind: DroneKind, id: DroneModuleId): boolean {
    return Object.hasOwn(DRONE_MODULES, id) && this.isUnlocked(state) && this.ownsCategory(state, kind) &&
      !state.droneFleet.categories[kind].owned.includes(id) && this.inventory.canAfford(state, player, DRONE_MODULES[id].cost);
  }

  fabricate(state: GameState, player: PlayerState, kind: DroneKind, id: DroneModuleId): boolean {
    if (!this.canFabricate(state, player, kind, id) || !this.inventory.spendCost(state, player, DRONE_MODULES[id].cost)) return false;
    state.droneFleet.categories[kind].owned.push(id);
    this.save(`Módulo de ${DRONE_MODULES[id].name} fabricado.`);
    return true;
  }

  setEquipped(state: GameState, kind: DroneKind, id: DroneModuleId, equipped: boolean): boolean {
    if (!this.isUnlocked(state) || !this.ownsCategory(state, kind)) return false;
    const loadout = state.droneFleet.categories[kind];
    if (!loadout.owned.includes(id) || loadout.equipped.includes(id) === equipped) return false;
    if (equipped) {
      if (loadout.equipped.length >= state.droneFleet.technology) return false;
      loadout.equipped.push(id);
    } else {
      loadout.equipped = loadout.equipped.filter(module => module !== id);
    }
    this.save();
    return true;
  }

  setMode(state: GameState, kind: DroneKind, mode: DroneMode): boolean {
    if (!this.isUnlocked(state) || !this.ownsCategory(state, kind) || !Object.hasOwn(DRONE_MODES, mode)) return false;
    const loadout = state.droneFleet.categories[kind];
    if (loadout.mode === mode || state.droneFleet.technology < DRONE_MODES[mode].technology) return false;
    loadout.mode = mode;
    this.save();
    return true;
  }

  setSupport(state: GameState, kind: DroneKind, support?: DroneSupport): boolean {
    if (!this.isUnlocked(state) || !this.ownsCategory(state, kind) || !state.research.combatTraining) return false;
    if (support && (!Object.hasOwn(DRONE_SUPPORT, support) || state.droneFleet.technology < DRONE_SUPPORT[support].technology)) return false;
    const loadout = state.droneFleet.categories[kind];
    if (loadout.support === support) return false;
    if (support) loadout.support = support;
    else delete loadout.support;
    this.save();
    return true;
  }

  buyExplorer(state: GameState, player: PlayerState): boolean {
    if (!this.isUnlocked(state) || state.droneFleet.technology < 2 || state.droneFleet.explorer.owned ||
        !this.inventory.spendCost(state, player, EXPLORER_COST)) return false;
    state.droneFleet.explorer.owned = true;
    this.save('Drone Explorador pronto na Estação de Drones.');
    return true;
  }

  canSurvey(state: GameState, id: DroneSurveyId): boolean {
    const survey = DRONE_SURVEYS[id];
    const explorer = state.droneFleet.explorer;
    return Boolean(survey && this.isUnlocked(state) && explorer.owned && !explorer.active && !isExplorerReservedForAirship(state.airship) && !explorer.discoveries[id] &&
      state.droneFleet.technology >= survey.technology && state.builds[survey.bridge]?.built);
  }

  startSurvey(state: GameState, id: DroneSurveyId): boolean {
    if (!this.canSurvey(state, id)) return false;
    state.droneFleet.explorer.active = id;
    state.droneFleet.explorer.elapsed = 0;
    this.save(`Explorador a caminho de ${DRONE_SURVEYS[id].name}.`);
    return true;
  }

  update(state: GameState, dt: number): void {
    const explorer = state.droneFleet.explorer;
    const id = explorer.active;
    if (!id) return;
    const { duration, name } = DRONE_SURVEYS[id];
    explorer.elapsed += dt;
    const discovered = !explorer.discoveries[id] && explorer.elapsed >= duration / 2;
    const returned = explorer.elapsed >= duration;
    if (discovered) explorer.discoveries[id] = 'found';
    if (returned) {
      explorer.active = null;
      explorer.elapsed = 0;
    }
    if (discovered || returned) this.save(discovered ? `Depósito encontrado · ${name}.` : undefined);
  }

  claimCache(state: GameState, player: PlayerState, id: DroneSurveyId): boolean {
    const site = DRONE_SURVEYS[id];
    const { discoveries } = state.droneFleet.explorer;
    if (!site || discoveries[id] !== 'found' || !state.builds[site.bridge]?.built ||
        Math.hypot(player.x - site.x, player.y - site.y) >= SURVEY_INTERACT_RANGE) return false;
    discoveries[id] = 'claimed';
    const rewards = Object.entries(site.rewards) as [ResourceId, number][];
    for (const [resource, amount] of rewards) state.storage[resource] += amount;
    this.save(rewards.map(([resource, amount]) => `${RESOURCES[resource].name} ×${amount}`).join(' · '));
    return true;
  }

  private save(message?: string): void {
    if (message) {
      this.events.emit('sound:upgrade');
      this.events.emit('ui:toast', { message });
    }
    this.events.emit('save:request', { silent: !message });
    this.events.emit('ui:refresh');
  }
}
