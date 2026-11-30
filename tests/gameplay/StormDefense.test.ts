import { expect, it } from 'vitest';
import { getBuildCenter } from '../../src/config/buildings.ts';
import { LEGENDARY_UPGRADE_IDS } from '../../src/config/legendaryUpgrades.ts';
import { SaveMigrator } from '../../src/persistence/SaveMigrator.ts';
import { DroneFleetSystem } from '../../src/gameplay/DroneFleetSystem.ts';
import { CLEAR_WEATHER, RainCycle } from '../../src/core/RainCycle.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { CombatSystem } from '../../src/gameplay/CombatSystem.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { GatheringSystem } from '../../src/gameplay/GatheringSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { StormDefenseSystem } from '../../src/gameplay/StormDefenseSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';

function fixture(phase = 6) {
  const state = createDefaultState();
  state.phase = phase;
  state.tutorialStep = 'done';
  state.builds.furnace.built = true;
  const player = createDefaultPlayer();
  Object.assign(player, getBuildCenter('furnace'), { y: 217 });
  const events = new EventBus();
  const world = new WorldSystem();
  const inventory = new InventorySystem();
  const drones = new DroneSystem(events);
  const combat = new CombatSystem(events, world, new GatheringSystem(events), drones);
  const defense = new StormDefenseSystem(combat, inventory, events);
  const rain = new RainCycle(() => 0.9);
  rain.update(75);

  const tick = (seconds: number, present = true, activity = present) => {
    if (activity) defense.noteActivity();
    for (let frame = 0; frame < Math.round(seconds / .05); frame++) {
      rain.update(.05);
      defense.update(state, player, rain.current, .05, present);
    }
  };

  return { state, player, events, world, inventory, drones, combat, defense, rain, tick };
}

it('dá dez segundos de aviso, limita a ameaça e recupera o drone com carga', () => {
  const { state, world, drones, combat, defense, rain, tick } = fixture();
  expect(rain.current.level).toBe(2);
  expect(rain.current.storm?.startsIn).toBeCloseTo(6.2);
  state.upgrades.lumberDrone = 3;
  drones.syncDrones(state);
  const drone = drones.drones[0];
  Object.assign(drone, { x: 80, y: 235, state: 'return', cargo: ['wood'] });
  tick(0.05);
  expect(defense.event).toMatchObject({ level: 3, remaining: 10, mode: 'warning' });
  tick(9.9);
  expect(combat.enemies).toHaveLength(0);
  expect(drone.disabledFor).toBeUndefined();
  tick(1.5);
  expect(combat.enemies.filter(enemy => enemy.kind === 'stormSpark')).toHaveLength(1);
  expect(defense.strike?.remaining).toBeGreaterThan(3);
  tick(3.5);
  expect(drone.disabledFor).toBe(8);
  expect(drone.cargo).toEqual(['wood']);
  state.droneFarmsPaused = true;
  for (let frame = 0; frame < 220; frame++) drones.update(state, getDerivedStats(state), world.nodes, world.islands, .05);
  expect(state.storage.wood).toBe(1);
  expect(drone.cargo).toHaveLength(0);
  tick(15);
  expect(defense.event).toMatchObject({ sparks: 3, strikes: 3, breached: true });
  tick(11);
  expect(defense.event).toMatchObject({ mode: 'recovery', reward: 0 });
});

it('calculates the threat from progression and blocks a second event for the same peak', () => {
  const { state, defense, tick } = fixture(2);
  state.upgrades.lumberDrone = 3;
  state.upgrades.minerDrone = 3;
  state.builds.lightningRod.built = true;
  tick(.05);
  expect(defense.event?.level).toBe(1);
  tick(22);
  expect(defense.discharge).toBeNull();
  expect(state.machines.furnace.disabledFor).toBeUndefined();
  tick(10);
  expect(state.defense.protected.furnace).toBe(1);
  expect(state.storage.coins).toBe(27);
  tick(25);
  expect(defense.event).toBeNull();
  expect(state.defense.protected.furnace).toBe(1);
});

it('protects the structure with the lantern, redirects lightning and uses manually loaded ammo', () => {
  const { state, player, combat, defense, tick } = fixture();
  state.builds.crystalLantern.built = true;
  state.builds.lightningRod.built = true;
  tick(.05);
  tick(11.5);
  Object.assign(player, getBuildCenter('furnace'));
  const spark = combat.enemies.find(enemy => enemy.kind === 'stormSpark')!;
  Object.assign(spark, { x: player.x - 10, y: player.y, home: { x: player.x - 10, y: player.y }, state: 'idle', timer: 0 });
  state.builds.crystalLantern.built = false;
  combat.update(state, player, .05, false, false);
  expect(spark.attack?.area.shape.kind).toBe('circle');
  state.builds.crystalLantern.built = true;
  combat.update(state, player, spark.timer, false, false);
  expect(state.combat.health).toBe(100);
  tick(3.35);
  expect(state.machines.furnace.disabledFor).toBeUndefined();
  expect(defense.discharge?.redirected).toBe(true);

  state.builds.steamTower.built = true;
  Object.assign(player, getBuildCenter('steamTower'));
  state.storage.wood = 2;
  state.storage.ironIngot = 1;
  expect(defense.reloadTower(state, player)).toBe(true);
  expect(state.defense.ammo).toBe(4);
  defense.update(state, player, CLEAR_WEATHER, 1, false);
  expect(state.defense.ammo).toBe(4);
  expect(state.storage.ironIngot).toBe(0);

  combat.spawnStormSpark(state, getBuildCenter('steamTower'), 'furnace');
  defense.update(state, player, CLEAR_WEATHER, .05, true);
  expect(state.defense.ammo).toBe(3);
});

it('persiste o desgaste por equipamento e limita manutenção de campo à presença do jogador', () => {
  const { state, player, combat, defense, drones, events, inventory } = fixture();
  state.builds.droneStation.built = true;
  state.research.fieldMaintenance = true;
  state.research.combatTraining = true;
  state.research.droneNavigation = true;
  state.upgrades[LEGENDARY_UPGRADE_IDS.automationCore] = 1;
  state.droneFleet.technology = 2;
  state.droneFleet.categories.lumber.support = 'repair';
  state.upgrades.lumberDrone = 1;
  drones.syncDrones(state);
  Object.assign(drones.drones[0], player);
  state.defense.wear.furnace = 30;
  state.machines.furnace.disabledFor = 8;
  defense.update(state, player, CLEAR_WEATHER, .05, false);
  expect(state.defense.wear.furnace).toBe(30);
  defense.noteActivity();
  defense.update(state, player, CLEAR_WEATHER, .05, true);
  expect(state.defense.wear.furnace).toBe(14);
  expect(state.machines.furnace.disabledFor).toBeUndefined();

  const target = combat.getEquipment(state).find(item => item.machineId === 'furnace')!;
  combat.disableEquipment(target, 6, 20);
  const restored = new SaveMigrator().migrateAndNormalize({ state: JSON.parse(JSON.stringify(state)) }).state;
  expect(restored.defense.wear.furnace).toBe(34);
  expect(restored.machines.furnace.disabledFor).toBe(6);
  Object.assign(player, getBuildCenter('droneStation'));
  restored.storage.ironIngot = 2;
  restored.storage.gears = 1;
  const fleet = new DroneFleetSystem(inventory, events);
  expect(fleet.serviceEquipment(restored, player, 'furnace')).toBe(true);
  expect(fleet.serviceEquipment(restored, player, 'furnace')).toBe(false);
  expect(restored.defense.wear.furnace).toBeUndefined();
  expect(restored.machines.furnace.disabledFor).toBeUndefined();
  expect(restored.storage.ironIngot).toBe(0);
  expect(restored.storage.gears).toBe(0);
});
