import { expect, it } from 'vitest';
import { LEGENDARY_UPGRADE_IDS } from '../../src/config/legendaryUpgrades.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createSeededRandom } from '../../src/core/Random.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { GatheringSystem } from '../../src/gameplay/GatheringSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { MachineSystem } from '../../src/gameplay/MachineSystem.ts';
import { UpgradeSystem } from '../../src/gameplay/UpgradeSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

const { gatheringMastery, ancestralEngineering, automationCore, celestialExpansion } = LEGENDARY_UPGRADE_IDS;

function createWorkshop() {
  const state = createDefaultState();
  const player = createDefaultPlayer();
  const events = new EventBus();
  const inventory = new InventorySystem();
  const upgrades = new UpgradeSystem(inventory, events);
  state.phase = 6;
  return { state, player, events, inventory, upgrades };
}

it('acrescenta um material por nível de Maestria somente no golpe que esgota o nó', () => {
  const { state, player, events, upgrades } = createWorkshop();
  const gathering = new GatheringSystem(events);
  const world = new WorldSystem(createSeededRandom(42));
  state.upgrades.relicCelestialCore = 1;
  Object.assign(state.storage, { relic: 5, etherCryst: 20 });

  for (let level = 0; level <= 3; level++) {
    if (level > 0) expect(upgrades.buyUpgrade(state, player, gatheringMastery)).toBe(true);
    gathering.drops = [];
    const stats = getDerivedStats(state);
    const node = world.spawnNode('tree', 200, 150, 'hub');

    expect(gathering.handleHitNode(node, state, stats).depleted).toBe(false);
    expect(gathering.drops).toHaveLength(2);
    expect(gathering.handleHitNode(node, state, stats).depleted).toBe(false);
    expect(gathering.drops).toHaveLength(4);
    expect(gathering.handleHitNode(node, state, stats).depleted).toBe(true);
    expect(gathering.drops).toHaveLength(7 + level);
  }

  expect(upgrades.buyUpgrade(state, player, gatheringMastery)).toBe(false);
  expect(state.storage).toMatchObject({ relic: 1, etherCryst: 8 });
});

it('acelera ciclos reais sem alterar o consumo, a pausa ou a quantidade pedida', () => {
  const { state, player, events, inventory, upgrades } = createWorkshop();
  const machines = new MachineSystem(inventory, events);
  state.upgrades.relicCelestialCore = 1;
  state.upgrades.autoMachines = 1;
  state.builds.sawmill.built = true;
  Object.assign(state.storage, { wood: 6, relic: 4, gears: 12 });
  expect(machines.setPaused(state, 'sawmill', true)).toBe(true);
  expect(machines.setBatch(state, 'sawmill', 1)).toBe(true);

  machines.update(state, player, getDerivedStats(state), 1.6);
  expect(state.storage.planks).toBe(0);
  state.machines.sawmill.progress = 0;
  expect(upgrades.buyUpgrade(state, player, ancestralEngineering)).toBe(true);
  machines.update(state, player, getDerivedStats(state), 1.6);
  expect(state.storage).toMatchObject({ wood: 4, planks: 1 });
  machines.update(state, player, getDerivedStats(state), 2);
  expect(state.storage).toMatchObject({ wood: 4, planks: 1 });

  expect(upgrades.buyUpgrade(state, player, ancestralEngineering)).toBe(true);
  expect(getDerivedStats(state).stationSpeedMult).toBeCloseTo(1.30);
  expect(upgrades.buyUpgrade(state, player, ancestralEngineering)).toBe(true);
  expect(getDerivedStats(state).stationSpeedMult).toBeCloseTo(1.45);
  state.upgrades.stationSpeed = 1;
  state.specialization = 'artisan';
  expect(getDerivedStats(state).stationSpeedMult).toBeCloseTo(1.85 * 1.45);
});

it('exige o Coração e o ramo correto, e persiste os marcos únicos em saves antigos', () => {
  const { state, player, events, upgrades } = createWorkshop();
  Object.assign(state.storage, { relic: 4, gears: 4, etherCryst: 7, steamCore: 3 });
  for (const id of Object.values(LEGENDARY_UPGRADE_IDS)) {
    expect(upgrades.canBuy(state, player, id)).toBe(false);
    expect(upgrades.buyUpgrade(state, player, id)).toBe(false);
  }
  expect(state.storage).toMatchObject({ relic: 4, gears: 4, etherCryst: 7, steamCore: 3 });

  const saves = new SaveService(events);
  const restored = saves.importFromJsonString(JSON.stringify({
    phase: 6, storage: state.storage, upgrades: { relicCelestialCore: 1 }
  })).state;
  for (const id of Object.values(LEGENDARY_UPGRADE_IDS)) expect(restored.upgrades[id]).toBe(0);

  expect(upgrades.buyUpgrade(restored, player, gatheringMastery)).toBe(true);
  expect(upgrades.buyUpgrade(restored, player, automationCore)).toBe(false);
  expect(upgrades.buyUpgrade(restored, player, celestialExpansion)).toBe(true);
  expect(upgrades.buyUpgrade(restored, player, celestialExpansion)).toBe(false);
  expect(upgrades.buyUpgrade(restored, player, ancestralEngineering)).toBe(true);
  expect(upgrades.buyUpgrade(restored, player, automationCore)).toBe(true);
  expect(upgrades.buyUpgrade(restored, player, automationCore)).toBe(false);

  const reloaded = saves.importFromJsonString(JSON.stringify({ state: restored })).state;
  for (const id of Object.values(LEGENDARY_UPGRADE_IDS)) expect(reloaded.upgrades[id]).toBe(1);
  expect(reloaded.storage).toMatchObject({ relic: 0, gears: 0, etherCryst: 0, steamCore: 0 });
});
