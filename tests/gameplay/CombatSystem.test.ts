import { expect, it } from 'vitest';
import { ENEMIES } from '../../src/config/combat.ts';
import { ENEMY_DUELS } from '../../src/config/enemy-attacks.ts';
import { attackContains, clipCharge } from '../../src/gameplay/enemy-attack-area.ts';
import { WAREHOUSE_POSITION } from '../../src/config/buildings.ts';
import { LEGENDARY_UPGRADE_IDS } from '../../src/config/legendaryUpgrades.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createSeededRandom } from '../../src/core/Random.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { createDefaultAudioSettings } from '../../src/audio/AudioSettings.ts';
import { CombatSystem } from '../../src/gameplay/CombatSystem.ts';
import { ContractSystem } from '../../src/gameplay/ContractSystem.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { DroneFleetSystem } from '../../src/gameplay/DroneFleetSystem.ts';
import { GatheringSystem } from '../../src/gameplay/GatheringSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { MachineSystem } from '../../src/gameplay/MachineSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

function setup() {
  const events = new EventBus();
  const state = createDefaultState();
  state.tutorialStep = 'done';
  const player = createDefaultPlayer();
  const world = new WorldSystem();
  const gathering = new GatheringSystem(events);
  const drones = new DroneSystem(events);
  const combat = new CombatSystem(events, world, gathering, drones);
  const saves = new SaveService(events, () => [], () => combat.recoverySnapshot());
  const inventory = new InventorySystem();
  return { state, player, world, gathering, drones, combat, saves, inventory, events };
}

it('retira o item roubado da lista de drops e o devolve uma única vez', () => {
  const { state, player, gathering, combat, saves } = setup();
  const { x, y } = ENEMIES.crow;
  combat.update(state, player, 0.05, false, false);
  const crow = combat.enemies.find(enemy => enemy.kind === 'crow')!;
  expect(crow.state).toBe('idle');
  gathering.drops.push({ resource: 'wood', x: x + 43, y, z: 0, vx: 0, vy: 0, vz: 0, age: 1 });
  combat.update(state, player, 0.05, false, false);
  expect(crow.state).toBe('pursue');
  for (let i = 0; i < 10 && !crow.stolen; i++) combat.update(state, player, 0.05, false, false);
  expect(crow.state).toBe('flee');
  expect(gathering.drops).toHaveLength(0);
  expect(saves.buildSavePayload(state, player, createDefaultAudioSettings()).state.combat.recovery).toHaveLength(1);
  Object.assign(player, { x: crow.x + 45, y: crow.y, facing: 0 });
  combat.swing(state, player, 66, 1.3, crow);
  expect(crow.stolen).toBe('wood');
  player.facing = Math.PI;
  combat.swing(state, player, 66, 1.3, crow);
  expect(crow.state).toBe('flee');
  expect(crow.stolen).toBeUndefined();
  expect(gathering.drops).toMatchObject([{ resource: 'wood', recoverable: true }]);
  expect(combat.recoverySnapshot()).toHaveLength(1);
});

it('corre pela margem e volta à origem sem perder a vida restante ou saltar de posição', () => {
  const { state, player, world, combat } = setup();
  state.builds.sawmill.built = true;
  combat.update(state, player, .05, false, false);
  const gremlin = combat.enemies.find(enemy => enemy.kind === 'gremlin')!;
  Object.assign(gremlin, { x: 480, y: 100, home: { x: 430, y: 100 } });
  Object.assign(player, { x: 450, y: 100, facing: 0 });
  combat.attackThreat(state, gremlin, player, 18);
  expect(gremlin.state).toBe('flee');
  combat.update(state, player, .05, false, false);
  expect(gremlin.y).not.toBe(100);

  for (let frame = 0; frame < 160 && gremlin.state !== 'idle'; frame++) {
    const { x, y } = gremlin;
    combat.update(state, player, .05, false, false);
    expect(combat.pickAt(gremlin.x, gremlin.y - 12)).toBe(gremlin);
    expect(world.isPointWalkable(state, gremlin.x, gremlin.y)).toBe(true);
    expect(Math.hypot(gremlin.x - x, gremlin.y - y)).toBeLessThanOrEqual(8);
  }
  expect(gremlin.state).toBe('idle');
  expect(Math.hypot(gremlin.x - gremlin.home.x, gremlin.y - gremlin.home.y)).toBeLessThan(1);
  expect(gremlin.health).toBe(ENEMIES.gremlin.health - 18);
});

it('mantém a perseguição durante o impacto e durante a recuperação do ataque', () => {
  const { state, player, combat } = setup();
  state.builds.northBridge.built = true;
  state.combat.defeats.golem = 1;
  combat.update(state, player, .05, false, false);
  const guardian = combat.enemies.find(enemy => enemy.kind === 'dockGuardian')!;
  Object.assign(player, { x: guardian.x + 180, y: guardian.y, facing: Math.PI });
  combat.update(state, player, .016, false, false);
  const beforeImpact = guardian.x;
  expect(combat.swing(state, player, 150, 1.3, guardian)).toBe(true);
  expect(guardian.x).toBe(beforeImpact);
  combat.update(state, player, .016, false, false);
  expect(guardian.hit).toBeGreaterThan(0);
  expect(guardian.state).toBe('pursue');
  expect(guardian.x).toBeGreaterThan(beforeImpact);

  Object.assign(player, { x: guardian.x + 60, y: guardian.y });
  combat.update(state, player, .016, false, false);
  expect(guardian.attack?.area.shape.kind).toBe('circle');
  Object.assign(player, { x: guardian.x + 130, y: guardian.y });
  combat.update(state, player, guardian.timer, false, false);
  const afterAttack = guardian.x;
  combat.update(state, player, .016, false, false);
  expect(guardian.timer).toBeGreaterThan(0);
  expect(guardian.state).toBe('pursue');
  expect(guardian.x).toBeGreaterThan(afterAttack);
});

it('prioriza equipamentos, pausa um drone com carga e entrega depois da recuperação', () => {
  const { state, player, world, drones, combat } = setup();
  state.upgrades.lumberDrone = 1;
  drones.syncDrones(state);
  const drone = drones.drones[0];
  Object.assign(drone, { x: -225, y: 125, state: 'return', cargo: ['wood'] });
  combat.update(state, player, 0.05, false, false);
  expect(combat.enemies.find(enemy => enemy.kind === 'gremlin')?.state).toBe('pursue');
  for (let i = 0; i < 80 && !drone.disabledFor; i++) combat.update(state, player, 0.05, false, false);
  expect(drone.disabledFor).toBe(7);
  const stats = getDerivedStats(state);
  drones.update(state, stats, world.nodes, world.islands, 0.5);
  expect(drone.cargo).toEqual(['wood']);
  expect(drone.x).toBe(-225);
  expect(state.storage.wood).toBe(0);

  state.droneFarmsPaused = true;
  for (let i = 0; i < 240; i++) drones.update(state, stats, world.nodes, world.islands, 0.05);
  expect(drone.disabledFor).toBeUndefined();
  expect(drone.cargo).toHaveLength(0);
  expect(state.storage.wood).toBe(1);
});

it('permite especializar categorias e aplica Escudo, Reparador e Sentinela', () => {
  const { state, player, drones, combat, events, inventory } = setup();
  const fleet = new DroneFleetSystem(inventory, events);
  state.builds.droneStation.built = true;
  state.builds.sawmill.built = true;
  state.research.droneNavigation = true;
  state.research.combatTraining = true;
  state.upgrades[LEGENDARY_UPGRADE_IDS.automationCore] = 1;
  state.upgrades.lumberDrone = 1;
  state.upgrades.minerDrone = 1;
  state.droneFleet.technology = 2;
  expect(fleet.setSupport(state, 'lumber', 'shield')).toBe(false);
  state.droneFleet.technology = 3;
  expect(fleet.setSupport(state, 'lumber', 'shield')).toBe(true);
  drones.syncDrones(state);
  const [drone, other] = drones.drones;
  combat.update(state, player, 0.05, false, false);
  const gremlin = combat.enemies.find(enemy => enemy.kind === 'gremlin')!;
  Object.assign(drone, { x: gremlin.x - 18, y: gremlin.y });
  Object.assign(other, { x: gremlin.x - 20, y: gremlin.y });
  Object.assign(gremlin, { state: 'attack', timer: 0, target: { x: other.x, y: other.y, drone: other } });
  combat.update(state, player, 0.05, false, false);
  expect(other.disabledFor).toBeUndefined();

  expect(fleet.setSupport(state, 'miner', 'repair')).toBe(true);
  const machine = state.machines.sawmill;
  machine.disabledFor = 7;
  const machineSystem = new MachineSystem(inventory, events);
  state.storage.wood = 8;
  machineSystem.update(state, player, getDerivedStats(state), 1);
  expect(machine.disabledFor).toBe(6);
  expect(machine.progress).toBe(0);
  combat.update(state, player, 0.05, false, false);
  expect(machine.disabledFor).toBeUndefined();

  expect(fleet.setSupport(state, 'miner', 'sentinel')).toBe(true);
  for (let i = 0; i < 105; i++) combat.update(state, player, 0.05, false, false);
  Object.assign(other, { x: gremlin.x - 20, y: gremlin.y, disabledFor: undefined });
  combat.update(state, player, 0.05, false, false);
  expect(gremlin.health).toBeLessThan(ENEMIES.gremlin.health);
  const restored = new SaveService().importFromJsonString(JSON.stringify({ state })).state;
  expect(restored.droneFleet.categories.lumber.support).toBe('shield');
  expect(restored.droneFleet.categories.miner.support).toBe('sentinel');
});

it('preserva vida parcial, limita perdas no desmaio e restaura os itens no chão', () => {
  const { state, player, combat, saves, gathering } = setup();
  state.builds.sawmill.built = true;
  state.storage.wood = 7;
  player.backpack = Array(24).fill('stone');
  combat.update(state, player, 0.05, false, false);
  const gremlin = combat.enemies.find(enemy => enemy.kind === 'gremlin')!;
  Object.assign(player, { x: gremlin.x + 10, y: gremlin.y });
  const attack = (dodging = false) => {
    gremlin.timer = 0;
    delete gremlin.lastAttack;
    combat.update(state, player, .02, false, false);
    expect(gremlin.attack?.area.shape.kind).toBe('arc');
    combat.update(state, player, gremlin.timer, false, dodging);
  };
  attack(true);
  expect(state.combat.health).toBe(100);
  attack();
  expect(state.combat.health).toBe(82);
  const knockedX = player.x;
  attack();
  expect(player.x).toBe(knockedX);
  expect(state.combat.health).toBe(82);
  const checkpoint = () => saves.importFromJsonString(JSON.stringify(saves.buildSavePayload(state, player, createDefaultAudioSettings())));
  expect(checkpoint().state.combat.health).toBe(82);
  state.combat.health = 10;
  player.invulnTimer = 0;
  Object.assign(player, { x: gremlin.x + 9, y: gremlin.y });
  attack();
  expect(state.combat.health).toBe(100);
  expect(player.x).toBe(WAREHOUSE_POSITION.x);
  expect(player.backpack).toHaveLength(19);
  expect(state.storage.wood).toBe(7);
  const restored = checkpoint().state;
  expect(restored.combat.recovery).toHaveLength(5);
  expect(restored.storage.stone).toBe(19);
  gathering.drops = [];
  combat.reset(restored);
  expect(gathering.drops.map(drop => drop.resource)).toEqual(Array(5).fill('stone'));
});

it('conta derrotas novas, entrega uma única recompensa e mantém três ofertas', () => {
  const { state, player, inventory, events } = setup();
  const contracts = new ContractSystem(inventory, events, createSeededRandom(23));
  state.combat.defeats.crow = 2;
  state.upgrades.merchantFavor = 2;
  contracts.ensureOffers(state);
  const hunt = state.contracts.find(contract => contract.hunt)!;
  expect(hunt.hunt?.baseline).toBe(2);
  expect(contracts.completeContract(state, player, hunt.id, getDerivedStats(state)).success).toBe(false);
  state.combat.defeats.gremlin = 1;
  expect(contracts.getHuntProgress(state, hunt)).toBe(0);
  state.combat.defeats.crow++;
  expect(contracts.completeContract(state, player, hunt.id, getDerivedStats(state))).toEqual({ success: true, coins: 78, blueprints: 1 });
  expect(contracts.completeContract(state, player, hunt.id, getDerivedStats(state)).success).toBe(false);
  expect(state.merchant.reputation).toBe(1);
  expect(state.storage.coins).toBe(93);
  expect(new Set(state.contracts.map(contract => contract.title)).size).toBe(3);
});


it('alterna a garra e o bote do Gremlin e permite sair de lado sem gastar dash', () => {
  const { state, player, combat } = setup();
  state.builds.sawmill.built = true;
  combat.update(state, player, .05, false, false);
  const gremlin = combat.enemies.find(enemy => enemy.kind === 'gremlin')!;
  Object.assign(gremlin, { x: -205, y: 90, home: { x: -205, y: 90 } });
  Object.assign(player, { x: -178, y: 90, facing: Math.PI });
  combat.swing(state, player, 66, 1.3, gremlin);
  expect(gremlin.state).not.toBe('flee');
  combat.update(state, player, .05, false, false);
  expect(gremlin.attack?.area.shape.kind).toBe('arc');

  const origin = gremlin.attack!.area.origin;
  Object.assign(player, { x: origin.x, y: origin.y + 30 });
  combat.update(state, player, gremlin.timer, false, false);
  expect(state.combat.health).toBe(100);
  combat.update(state, player, gremlin.timer, false, false);
  const charge = gremlin.attack!;
  expect(charge.area.shape.kind).toBe('line');
  Object.assign(player, { x: player.x + 25, y: player.y });
  combat.update(state, player, gremlin.timer, false, false);
  expect(gremlin.state).toBe('charge');
  expect(gremlin.attack?.area).toBe(charge.area);
  for (let i = 0; i < 8 && gremlin.state === 'charge'; i++) combat.update(state, player, .05, false, false);
  expect(state.combat.health).toBe(100);
  expect(gremlin.y).toBeGreaterThan(origin.y + 30);
  expect(gremlin.timer).toBeGreaterThan(0);
});

it('limita uma investida ao terreno e respeita as bordas da linha e do anel', () => {
  const line = clipCharge({ origin: { x: 0, y: 0 }, angle: 0, shape: {
    kind: 'line', length: 100, halfWidth: 15, charge: true
  } }, x => x < 36 || x > 44);
  expect(line.shape).toMatchObject({ length: 32 });
  expect(attackContains(line, { x: 32, y: 15 })).toBe(true);
  expect(attackContains(line, { x: 33, y: 0 })).toBe(false);
  expect(attackContains(line, { x: 31, y: 16 })).toBe(false);

  const ring = { origin: { x: 0, y: 0 }, angle: Math.PI, shape: {
    kind: 'ring' as const, innerRadius: 52, radius: 133
  } };
  expect(attackContains(ring, { x: 49, y: 0 })).toBe(false);
  expect(attackContains(ring, { x: -60, y: 0 })).toBe(true);
  expect(attackContains(ring, { x: 134, y: 0 })).toBe(false);
});

it('encadeia a carga e a martelada do Guardião na segunda fase com um novo aviso', () => {
  const { state, player, combat } = setup();
  state.builds.northBridge.built = true;
  state.combat.defeats.golem = 1;
  combat.update(state, player, .05, false, false);
  const guardian = combat.enemies.find(enemy => enemy.kind === 'dockGuardian')!;
  guardian.health /= 2;
  Object.assign(player, { x: guardian.x + 98, y: guardian.y });
  combat.update(state, player, .05, false, false);
  expect(guardian.attack?.area.shape.kind).toBe('line');
  player.y += 35;
  combat.update(state, player, guardian.timer, false, false);
  for (let i = 0; i < 10 && guardian.state === 'charge'; i++) combat.update(state, player, .05, false, false);
  expect(state.combat.health).toBe(100);
  expect(guardian.attack?.area.shape.kind).toBe('circle');
  expect(guardian.timer).toBeGreaterThan(.60);
  combat.update(state, player, guardian.timer, false, false);
  expect(state.combat.health).toBe(73);
  expect(guardian.timer).toBeGreaterThan(.85);
});

it('libera o anel da Matriarca a meia vida e poupa o centro', () => {
  const { state, player, combat } = setup();
  state.builds.westBridge.built = true;
  state.combat.defeats.dockGuardian = 1;
  combat.update(state, player, .05, false, false);
  const matriarch = combat.enemies.find(enemy => enemy.kind === 'crystalMatriarch')!;
  matriarch.lastAttack = ENEMY_DUELS.crystalMatriarch.attacks[1];
  matriarch.health /= 2;
  Object.assign(player, { x: matriarch.x + 44, y: matriarch.y });
  combat.update(state, player, .05, false, false);
  expect(matriarch.attack?.area.shape.kind).toBe('ring');
  combat.update(state, player, matriarch.timer, false, false);
  expect(state.combat.health).toBe(100);
});
