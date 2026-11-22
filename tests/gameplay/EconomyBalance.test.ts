import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_CONTRACT_TEMPLATES } from '../../src/config/contracts.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import type { CostMap, NodeType, ResourceId } from '../../src/domain/types.ts';
import { ContractSystem } from '../../src/gameplay/ContractSystem.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { EconomySystem } from '../../src/gameplay/EconomySystem.ts';
import { GatheringSystem } from '../../src/gameplay/GatheringSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { MachineSystem } from '../../src/gameplay/MachineSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';

function createScenario() {
  const events = new EventBus();
  const inventory = new InventorySystem();
  return {
    events,
    inventory,
    state: createDefaultState(),
    player: createDefaultPlayer(),
    economy: new EconomySystem(inventory, events)
  };
}

function sellBasket(basket: CostMap): number {
  const { state, player, economy } = createScenario();
  Object.assign(state.storage, basket);
  const stats = getDerivedStats(state);
  return (Object.keys(basket) as ResourceId[]).reduce((coins, id) =>
    coins + economy.sellDirectResource(state, player, id, 'all', stats).coinsGained, 0);
}

describe('Referência do balanceamento econômico', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { merchantFavor: 0, coins: 145 },
    { merchantFavor: 1, coins: 167 }
  ])('credita $coins pela venda de um Cristal Etéreo (favor $merchantFavor)', ({ merchantFavor, coins }) => {
    const { state, player, economy } = createScenario();
    state.upgrades.merchantFavor = merchantFavor;
    player.backpack = ['etherCryst'];

    expect(economy.sellDirectResource(state, player, 'etherCryst', 'one', getDerivedStats(state)))
      .toEqual({ qty: 1, coinsGained: coins });
    expect(player.backpack).toEqual([]);
    expect(state.storage.coins).toBe(15 + coins);
    expect(state.stats.coinsEarned).toBe(coins);
  });

  it.each([
    { type: 'tree', island: 'hub', power: 1, hits: 3, resource: 'wood', qty: 4, coins: 8 },
    { type: 'rock', island: 'hub', power: 1, hits: 4, resource: 'stone', qty: 5, coins: 15 },
    { type: 'iron', island: 'east_hill', power: 2, hits: 5, resource: 'ironOre', qty: 6, coins: 42 },
    { type: 'ether', island: 'west_crystal', power: 3, hits: 6, resource: 'etherCryst', qty: 7, coins: 1015 }
  ] as const)('rende $coins moedas ao coletar e vender um nó de $type', ({ type, island, power, hits, resource, qty, coins }) => {
    const { state, player, events, inventory, economy } = createScenario();
    const world = new WorldSystem();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    state.builds.eastBridge.built = island === 'east_hill';
    state.builds.westBridge.built = island === 'west_crystal';
    const site = world.islands.find(candidate => candidate.id === island)!;
    player.x = site.x;
    player.y = site.y;
    const gathering = new GatheringSystem(events);
    const node = world.spawnNode(type, player.x, player.y, island);
    state.upgrades.toolPower = power - 1;
    const stats = getDerivedStats(state);

    for (let hit = 1; hit <= hits; hit++) {
      expect(gathering.handleHitNode(node, state, stats))
        .toEqual({ hit: true, isCrit: false, depleted: hit === hits });
    }
    for (let frame = 0; frame < 60; frame++) {
      gathering.updateDrops(player, stats, 1 / 60, (x, y) => world.isPointWalkable(state, x, y), drop => {
        inventory.addToBackpack(player, drop.resource, stats.maxBackpack);
      });
    }

    expect(gathering.drops).toHaveLength(0);
    expect(state.storage.coins).toBe(15);
    expect(economy.sellDirectResource(state, player, resource, 'all', stats))
      .toEqual({ qty, coinsGained: coins });
    expect(state.stats.coinsEarned).toBe(coins);
  });

  it.each([
    { id: 'sawmill', inputs: { wood: 10 }, output: 'planks', qty: 5, gross: 45, added: 25 },
    { id: 'furnace', inputs: { ironOre: 8 }, output: 'ironIngot', qty: 4, gross: 96, added: 40 },
    { id: 'gearWorkshop', inputs: { ironIngot: 6, planks: 6 }, output: 'gears', qty: 3, gross: 165, added: -33 }
  ] as const)('produz $qty e agrega $added moedas em 10 s na máquina $id', ({ id, inputs, output, qty, gross, added }) => {
    const { state, player, events, inventory, economy } = createScenario();
    const machines = new MachineSystem(inventory, events);
    state.builds[id].built = true;
    const supplies = Object.entries(inputs) as [ResourceId, number][];
    for (const [input, amount] of supplies) state.storage[input] = 2 * amount;
    player.x = 0;
    player.y = 55;

    machines.update(state, player, getDerivedStats(state), 1);
    expect(state.machines[id].progress).toBe(0);
    state.upgrades.autoMachines = 1;
    const stats = getDerivedStats(state);
    for (let frame = 0; frame < 600; frame++) machines.update(state, player, stats, 1 / 60);

    for (const [input, amount] of supplies) expect(state.storage[input]).toBe(amount);
    expect(state.storage.coins).toBe(15);
    const sale = economy.sellDirectResource(state, player, output, 'all', stats);
    expect(sale).toEqual({ qty, coinsGained: gross });
    expect(sale.coinsGained - sellBasket(inputs)).toBe(added);
  });

  it('mede a coleta dos quatro drones em 15 s e o valor das entregas', () => {
    const { state, player, events, economy } = createScenario();
    const drones = new DroneSystem(events);
    const world = new WorldSystem();
    const locations: [NodeType, number, number, string][] = [
      ['tree', 210, -90, 'hub'],
      ['rock', 245, -90, 'hub'],
      ['iron', 810, -25, 'east_hill'],
      ['ether', -810, -25, 'west_crystal']
    ];
    world.nodes = [];
    for (const location of locations) world.spawnNode(...location);
    Object.assign(state.upgrades, { lumberDrone: 1, minerDrone: 1, ironDrone: 1, crystalDrone: 1 });
    state.builds.droneStation.built = true;
    state.builds.eastBridge.built = true;
    state.builds.westBridge.built = true;
    drones.syncDrones(state);
    const stats = getDerivedStats(state);

    for (let frame = 0; frame < 300; frame++) drones.update(state, stats, world.nodes, world.islands, 0.05);

    expect(state.storage).toMatchObject({ wood: 3, stone: 4, ironOre: 2, etherCryst: 2, coins: 15 });
    expect(state.stats.totalHarvested).toBe(11);
    expect(state.stats.coinsEarned).toBe(0);
    for (const resource of ['wood', 'stone', 'ironOre', 'etherCryst'] as const) {
      economy.sellDirectResource(state, player, resource, 'all', stats);
    }
    expect(state.stats.coinsEarned).toBe(322);
    expect(state.storage.coins).toBe(337);
  });

  it.each([
    { title: 'Carpintaria da Vila', coins: 95, blueprints: 1, premium: 11 },
    { title: 'Muralha do Jardim', coins: 110, blueprints: 1, premium: 20 },
    { title: 'Ferreiro do Vale', coins: 210, blueprints: 1, premium: -6 },
    { title: 'Relojoeiro Celeste', coins: 360, blueprints: 2, premium: -4 },
    { title: 'Frota a Vapor', coins: 540, blueprints: 2, premium: 75 },
    { title: 'Observatório Astral', coins: 720, blueprints: 3, premium: 65 }
  ])('compara o pagamento de $title à venda da mesma cesta', ({ title, coins, blueprints, premium }) => {
    const { state, player, events, inventory } = createScenario();
    const contracts = new ContractSystem(inventory, events);
    const template = BASE_CONTRACT_TEMPLATES.find(contract => contract.title === title)!;
    state.phase = template.minPhase ?? 1;
    state.contracts = [{ ...template, id: 'contrato-da-referencia' }];
    Object.assign(state.storage, template.req);

    expect(contracts.completeContract(state, player, 'contrato-da-referencia', getDerivedStats(state)))
      .toEqual({ success: true, coins, blueprints });
    for (const id of Object.keys(template.req) as ResourceId[]) expect(state.storage[id]).toBe(0);
    expect(state.storage).toMatchObject({ coins: 15 + coins, blueprints });
    expect(state.stats.coinsEarned).toBe(coins);
    expect(coins - sellBasket(template.req)).toBe(premium);
  });
});
