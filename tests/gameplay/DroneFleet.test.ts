import { expect, it } from 'vitest';
import { DRONE_KINDS, DRONE_MODELS } from '../../src/config/drones.ts';
import { DRONE_SURVEYS } from '../../src/config/droneFleet.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createSeededRandom } from '../../src/core/Random.ts';
import { getDroneOperationalStats } from '../../src/domain/DroneFleet.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import type { DropItem } from '../../src/domain/types.ts';
import { DroneFleetSystem } from '../../src/gameplay/DroneFleetSystem.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

function setup() {
  const state = createDefaultState();
  const player = createDefaultPlayer();
  const events = new EventBus();
  const fleet = new DroneFleetSystem(new InventorySystem(), events);
  const drones = new DroneSystem(events);
  state.phase = 6;
  state.upgrades.legendaryAutomationCore = 1;
  state.research.droneNavigation = true;
  for (const id of ['droneStation', 'eastBridge', 'northBridge', 'westBridge']) state.builds[id].built = true;
  Object.assign(state.storage, { gears: 100, ironIngot: 100, steamCore: 100, etherCryst: 100, blueprints: 100 });
  return { state, player, fleet, drones };
}

it('cobra uma vez por categoria, preserva as quatro frotas de 3 e libera um encaixe por Mk', () => {
  const { state, player, fleet, drones } = setup();
  for (const kind of DRONE_KINDS) state.upgrades[DRONE_MODELS[kind].upgrade] = 3;
  drones.syncDrones(state);
  expect(drones.drones).toHaveLength(12);
  state.research.droneNavigation = false;
  expect(fleet.fabricate(state, player, 'lumber', 'cargo')).toBe(false);
  state.research.droneNavigation = true;
  state.upgrades.legendaryAutomationCore = 0;
  expect(fleet.upgradeTechnology(state, player)).toBe(false);
  state.upgrades.legendaryAutomationCore = 1;

  for (const kind of DRONE_KINDS) {
    expect(fleet.fabricate(state, player, kind, 'cargo')).toBe(true);
    expect(fleet.fabricate(state, player, kind, 'cargo')).toBe(false);
    expect(fleet.setEquipped(state, kind, 'cargo', true)).toBe(true);
  }
  expect(state.storage).toMatchObject({ gears: 88, ironIngot: 84 });
  expect(fleet.fabricate(state, player, 'lumber', 'speed')).toBe(true);
  expect(fleet.setEquipped(state, 'lumber', 'speed', true)).toBe(false);
  expect(fleet.setMode(state, 'lumber', 'express')).toBe(false);
  expect(fleet.setEquipped(state, 'lumber', 'cargo', false)).toBe(true);
  expect(fleet.setEquipped(state, 'lumber', 'speed', true)).toBe(true);
  expect(state.storage.gears).toBe(84);

  expect(fleet.upgradeTechnology(state, player)).toBe(true);
  expect(fleet.setEquipped(state, 'lumber', 'cargo', true)).toBe(true);
  expect(fleet.setMode(state, 'lumber', 'express')).toBe(true);
  expect(fleet.setMode(state, 'lumber', 'distributed')).toBe(false);
  expect(fleet.upgradeTechnology(state, player)).toBe(true);
  expect(fleet.fabricate(state, player, 'lumber', 'magnet')).toBe(true);
  expect(fleet.setEquipped(state, 'lumber', 'magnet', true)).toBe(true);
  expect(fleet.setMode(state, 'lumber', 'distributed')).toBe(true);
  expect(fleet.upgradeTechnology(state, player)).toBe(false);
  expect(state.droneFleet.categories.miner.equipped).toEqual(['cargo']);
});

it('enche 8 unidades em dois nós com os bônus antigos e mantém a carga ao retirar o módulo', () => {
  const { state, player, fleet, drones } = setup();
  state.specialization = 'automataEngineer';
  state.upgrades.relicCelestialCore = 1;
  state.upgrades.crystalDrone = 1;
  fleet.upgradeTechnology(state, player);
  fleet.upgradeTechnology(state, player);
  for (const id of ['cargo', 'speed', 'magnet'] as const) {
    fleet.fabricate(state, player, 'crystal', id);
    fleet.setEquipped(state, 'crystal', id, true);
  }
  state.storage.etherCryst = 0;
  const stats = getDerivedStats(state);
  const operation = getDroneOperationalStats(state, stats, 'crystal');
  expect(stats.droneCap).toBe(6);
  expect(operation).toMatchObject({ capacity: 8, magnet: true, returnSpeed: 1.15 });
  expect(operation.speed).toBeCloseTo(2.64);
  drones.syncDrones(state);
  const [drone] = drones.drones;
  Object.assign(drone, { x: -805, y: -16 });
  const world = new WorldSystem(createSeededRandom(9));
  world.nodes = [];
  const first = world.spawnNode('ether', -810, 0, 'west_crystal');
  const second = world.spawnNode('ether', -870, 0, 'west_crystal');
  const drop = { x: -812, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1 };
  const drops: DropItem[] = [{ ...drop, resource: 'etherCryst' }, { ...drop, resource: 'wood' }];

  for (let frame = 0; frame < 200 && drone.state !== 'return'; frame++) {
    drones.update(state, stats, world.nodes, world.islands, 0.05, drops);
  }
  expect(drone.state).toBe('return');
  expect(drone.cargo).toHaveLength(8);
  expect(first.depleted).toBe(true);
  expect(second.hp).toBe(second.maxHp - 1);
  expect(drops.map(item => item.resource)).toEqual(['wood']);
  state.droneFarmsPaused = true;
  expect(fleet.setEquipped(state, 'crystal', 'cargo', false)).toBe(true);
  const saves = new SaveService(undefined, () => drone.cargo);
  expect(saves.buildSavePayload(state, player, { master: 1, music: 1, sfx: 1, musicMuted: false, sfxMuted: false }).state.storage.etherCryst).toBe(8);
  for (let frame = 0; frame < 200; frame++) drones.update(state, stats, world.nodes, world.islands, 0.05, drops);
  expect(drone.cargo).toEqual([]);
  expect(state.storage.etherCryst).toBe(8);
  expect(state.stats.totalHarvested).toBe(8);
});

it('faz o ímã atribuir o mesmo drop a um drone só e o modo distribuído separar alvos', () => {
  const { state, player, fleet, drones } = setup();
  state.upgrades.lumberDrone = 2;
  fleet.fabricate(state, player, 'lumber', 'magnet');
  fleet.setEquipped(state, 'lumber', 'magnet', true);
  fleet.upgradeTechnology(state, player);
  fleet.upgradeTechnology(state, player);
  fleet.setMode(state, 'lumber', 'distributed');
  drones.syncDrones(state);
  drones.drones.forEach(drone => Object.assign(drone, { x: 200, y: -16 }));
  const world = new WorldSystem(createSeededRandom(21));
  world.nodes = [];
  world.spawnNode('tree', 220, 0, 'hub');
  world.spawnNode('tree', 290, 0, 'hub');
  const drops: DropItem[] = [{ resource: 'wood', x: 205, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1 }];
  drones.update(state, getDerivedStats(state), world.nodes, world.islands, 0.05, drops);
  expect(drops).toHaveLength(0);
  expect(drones.drones.map(drone => drone.cargo.length)).toEqual([1, 0]);
  expect(drones.drones.map(drone => drone.targetNode)).toEqual(world.nodes);
});

it('acelera o percurso e o ciclo de trabalho e retorna com meia carga no modo rápido', () => {
  const { state, player, fleet, drones } = setup();
  state.upgrades.lumberDrone = 1;
  fleet.fabricate(state, player, 'lumber', 'speed');
  fleet.setEquipped(state, 'lumber', 'speed', true);
  fleet.upgradeTechnology(state, player);
  fleet.setMode(state, 'lumber', 'express');
  drones.syncDrones(state);
  const [drone] = drones.drones;
  const world = new WorldSystem(createSeededRandom(21));
  const target = world.spawnNode('tree', 300, 0, 'hub');
  world.nodes = [target];
  Object.assign(drone, { x: 210, y: -16, state: 'move', targetNode: target });
  const stats = getDerivedStats(state);
  drones.update(state, stats, world.nodes, world.islands, 0.05);
  expect(drone.x).toBeCloseTo(210 + 165 * 1.2 * 0.05);
  drone.x = target.x;
  drones.update(state, stats, world.nodes, world.islands, 0.05);
  expect(drone.workTimer).toBeCloseTo(0.8 / 1.2);
  drones.update(state, stats, world.nodes, world.islands, 0.7);
  expect(drone.cargo).toEqual(['wood']);
  expect(drone.state).toBe('return');
  expect(target.hp).toBe(2);
});

it('preserva Mk I em saves antigos e retoma um levantamento sem pagar duas vezes o depósito', () => {
  const { state, player, fleet, drones } = setup();
  const saves = new SaveService();
  const legacy = saves.importFromJsonString('{"storage":{},"upgrades":{"crystalDrone":3}}').state;
  expect(legacy.droneFleet.technology).toBe(1);
  drones.syncDrones(legacy);
  expect(drones.drones.filter(drone => drone.kind === 'crystal')).toHaveLength(3);
  expect(fleet.buyExplorer(state, player)).toBe(false);
  expect(fleet.upgradeTechnology(state, player)).toBe(true);
  expect(fleet.buyExplorer(state, player)).toBe(true);
  expect(fleet.startSurvey(state, 'crystal')).toBe(false);
  expect(fleet.startSurvey(state, 'hill')).toBe(true);
  fleet.update(state, 10);

  const restored = saves.importFromJsonString(JSON.stringify({ state })).state;
  expect(restored.droneFleet.explorer).toMatchObject({ active: 'hill', elapsed: 10 });
  fleet.update(restored, 5);
  expect(restored.droneFleet.explorer.discoveries.hill).toBe('found');
  expect(fleet.claimCache(restored, player, 'hill')).toBe(false);
  Object.assign(player, { x: DRONE_SURVEYS.hill.x, y: DRONE_SURVEYS.hill.y });
  const before = restored.storage.ironIngot;
  expect(fleet.claimCache(restored, player, 'hill')).toBe(true);
  fleet.update(restored, 30);
  const reloaded = saves.importFromJsonString(JSON.stringify({ state: restored })).state;
  expect(fleet.claimCache(reloaded, player, 'hill')).toBe(false);
  expect(reloaded.storage.ironIngot).toBe(before + 6);
  expect(reloaded.droneFleet.explorer.active).toBeNull();
  expect(fleet.upgradeTechnology(reloaded, player)).toBe(true);
  expect(fleet.startSurvey(reloaded, 'crystal')).toBe(true);
});

it('conserva as entregas de 12 drones modulares em duas janelas longas com respawn', () => {
  const { state, player, fleet, drones } = setup();
  const world = new WorldSystem(createSeededRandom(42), createSeededRandom(0));
  world.initNodes(42);
  state.specialization = 'automataEngineer';
  state.upgrades.relicCelestialCore = 1;
  fleet.upgradeTechnology(state, player);
  fleet.upgradeTechnology(state, player);
  for (const kind of DRONE_KINDS) {
    state.upgrades[DRONE_MODELS[kind].upgrade] = 3;
    for (const id of ['cargo', 'speed', 'magnet'] as const) {
      expect(fleet.fabricate(state, player, kind, id)).toBe(true);
      expect(fleet.setEquipped(state, kind, id, true)).toBe(true);
    }
    expect(fleet.setMode(state, kind, 'distributed')).toBe(true);
  }
  drones.syncDrones(state);
  const stats = getDerivedStats(state);
  const resources = ['wood', 'stone', 'ironOre', 'etherCryst'] as const;
  const start = resources.map(id => state.storage[id]);
  let arrivals = 0;
  let largestCargo = 0;

  for (let window = 0; window < 2; window++) {
    const delivered = drones.drones.map(() => 0);
    for (let frame = 0; frame < 9000; frame++) {
      const returning = drones.drones.map(drone => drone.state === 'return' ? drone.cargo.length : 0);
      world.update(0.05);
      drones.update(state, stats, world.nodes, world.islands, 0.05);
      drones.drones.forEach((drone, index) => {
        if (returning[index] > 0 && drone.state === 'seek') delivered[index] += returning[index];
        largestCargo = Math.max(largestCargo, drone.cargo.length);
      });
    }
    expect(delivered).toHaveLength(12);
    expect(delivered.every(count => count > 0)).toBe(true);
    arrivals += delivered.reduce((sum, count) => sum + count, 0);
  }

  expect(state.stats.totalHarvested).toBe(arrivals);
  expect(largestCargo).toBeLessThanOrEqual(8);
  expect(resources.reduce((sum, id, index) => sum + state.storage[id] - start[index], 0)).toBe(arrivals);
});
