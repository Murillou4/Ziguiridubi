import { expect, it } from 'vitest';
import { BASE_CONTRACT_TEMPLATES } from '../../src/config/contracts.ts';
import { UPGRADES_DEF } from '../../src/config/upgrades.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { AirshipSystem } from '../../src/gameplay/AirshipSystem.ts';
import { ContractSystem } from '../../src/gameplay/ContractSystem.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { MachineSystem } from '../../src/gameplay/MachineSystem.ts';
import { ProgressionSystem } from '../../src/gameplay/ProgressionSystem.ts';
import { ResearchSystem } from '../../src/gameplay/ResearchSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

function createScenario() {
  const state = createDefaultState();
  const player = createDefaultPlayer();
  const events = new EventBus();
  const inventory = new InventorySystem();
  const research = new ResearchSystem(inventory, events);
  return { state, player, events, inventory, research };
}

it('preserva o consumo total de sete plantas nos upgrades comuns', () => {
  const plantCosts = Object.fromEntries(UPGRADES_DEF.flatMap(upgrade => {
    const plants = upgrade.costs.reduce((total, cost) => total + (cost.blueprints ?? 0), 0);
    return plants > 0 ? [[upgrade.id, plants]] : [];
  }));
  expect(plantCosts).toEqual({ sweetSpotMastery: 3, stationSpeed: 1, doubleYield: 3 });
});

it('gasta as plantas de um contrato uma vez e habilita o refino com uma tábua', () => {
  const { state, player, events, inventory, research } = createScenario();
  const machines = new MachineSystem(inventory, events);
  const contracts = new ContractSystem(inventory, events);
  const template = BASE_CONTRACT_TEMPLATES.find(contract => contract.title === 'Relojoeiro Celeste')!;
  state.contracts = [{ ...template, id: 'relojoeiro' }];
  Object.assign(state.storage, { gears: 4, ironIngot: 8, planks: 1 });
  expect(contracts.completeContract(state, player, 'relojoeiro', getDerivedStats(state)).blueprints).toBe(2);
  expect(research.getStatus(state, 'materialRecovery')).toBe('building');
  expect(research.complete(state, player, 'materialRecovery')).toBe(false);

  state.builds.gearWorkshop.built = true;
  state.upgrades.autoMachines = 1;
  machines.update(state, player, getDerivedStats(state), 3);
  expect(state.storage).toMatchObject({ blueprints: 2, planks: 1, ironIngot: 2, gears: 0 });
  expect(research.complete(state, player, 'materialRecovery')).toBe(true);
  expect(research.complete(state, player, 'materialRecovery')).toBe(false);
  machines.update(state, player, getDerivedStats(state), 3);
  expect(state.storage).toMatchObject({ blueprints: 0, planks: 0, ironIngot: 0, gears: 1 });
});

it('acelera só o retorno dos drones após pesquisar navegação', () => {
  const { state, player, events, research } = createScenario();
  const drones = new DroneSystem(events);
  state.builds.droneStation.built = true;
  state.upgrades.lumberDrone = 1;
  state.storage.blueprints = 3;
  expect(research.getStatus(state, 'droneNavigation')).toBe('research');
  expect(research.complete(state, player, 'droneNavigation')).toBe(false);
  drones.syncDrones(state);
  const [drone] = drones.drones;
  const original = { x: 295, y: -37, state: 'return', cargo: ['wood'] };
  Object.assign(drone, original);
  const stats = getDerivedStats(state);
  drones.update(state, stats, [], [], 0.25);
  const baseDistance = original.x - drone.x;

  state.research.materialRecovery = true;
  expect(research.complete(state, player, 'droneNavigation')).toBe(true);
  Object.assign(drone, original);
  drones.update(state, stats, [], [], 0.25);
  expect(original.x - drone.x).toBeCloseTo(baseDistance * 1.2);
  drones.update(state, stats, [], [], 3);
  drones.update(state, stats, [], [], 0.05);
  expect(state.storage).toMatchObject({ wood: 1, blueprints: 0 });
  expect(drone.cargo).toEqual([]);
});

it('preserva a cartografia no save e aplica a mesma redução na cobrança da rota', () => {
  const { state, player, events, inventory, research } = createScenario();
  const airship = new AirshipSystem(inventory, events, new ProgressionSystem(events));
  const saves = new SaveService();
  expect(saves.importFromJsonString('{"storage":{}}').state.research).toEqual(state.research);
  state.phase = 4;
  state.builds.airshipDock.built = true;
  state.research.materialRecovery = true;
  Object.assign(state.storage, { blueprints: 3, ironIngot: 8, gears: 3 });
  expect(airship.launchRoute(state, player, 'crystal_archipelago', getDerivedStats(state))).toBe(false);
  expect(research.complete(state, player, 'celestialCartography')).toBe(true);

  const restored = saves.importFromJsonString(JSON.stringify({ state })).state;
  expect(restored.research).toEqual({ materialRecovery: true, droneNavigation: false, celestialCartography: true, combatTraining: false, fieldMedicine: false, weatherproofing: false, steamDefense: false, fieldMaintenance: false });
  expect(airship.launchRoute(restored, player, 'crystal_archipelago', getDerivedStats(restored))).toBe(true);
  expect(restored.airship.duration).toBe(55);
  expect(restored.storage).toMatchObject({ blueprints: 0, ironIngot: 0, gears: 0 });
});
