import { expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.ts';
import { createSeededRandom } from '../../src/core/Random.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { merchantRank } from '../../src/domain/Merchant.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { EconomySystem } from '../../src/gameplay/EconomySystem.ts';
import { ContractSystem } from '../../src/gameplay/ContractSystem.ts';
import { ResearchSystem } from '../../src/gameplay/ResearchSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { SaveMigrator } from '../../src/persistence/SaveMigrator.ts';

function setup() {
  const inventory = new InventorySystem();
  const events = new EventBus();
  const state = createDefaultState();
  const player = createDefaultPlayer();
  state.tutorialStep = 'done';
  return { state, player, economy: new EconomySystem(inventory, events),
    contracts: new ContractSystem(inventory, events, createSeededRandom(12)),
    research: new ResearchSystem(inventory, events) };
}

it('reduz lotes sucessivos, mantém piso e recupera o preço pelo tempo simulado', () => {
  const { state, player, economy } = setup();
  const stats = getDerivedStats(state);
  expect(economy.quote(state, 'etherCryst', 1, 1)).toBe(145);
  const bulk = economy.quote(state, 'etherCryst', 120, 1);
  state.storage.etherCryst = 60;
  const first = economy.sellDirectResource(state, player, 'etherCryst', 'all', stats).coinsGained;
  state.storage.etherCryst = 60;
  const second = economy.sellDirectResource(state, player, 'etherCryst', 'all', stats).coinsGained;
  expect(first).toBeGreaterThan(second);
  expect(Math.abs(first + second - bulk)).toBeLessThanOrEqual(1);
  expect(economy.quote(state, 'etherCryst', 1, 1)).toBe(51);
  expect(economy.quote(state, 'planks', 1, 1)).toBe(9);
  const restored = new SaveMigrator().migrateAndNormalize({ state }).state;
  expect(economy.quote(restored, 'etherCryst', 1, 1)).toBe(51);
  economy.update(restored, 75);
  expect(economy.quote(restored, 'etherCryst', 1, 1)).toBeGreaterThan(51);
  economy.update(restored, 75);
  expect(economy.quote(restored, 'etherCryst', 1, 1)).toBe(145);
});

it('dá reputação por entrega e valida exploração e expedição sem crédito repetido', () => {
  const { state, player, contracts, research } = setup();
  state.phase = 5;
  state.merchant.reputation = 2;
  state.builds.eastBridge.built = true;
  state.builds.airshipDock.built = true;
  state.builds.furnace.built = true;
  state.contracts = [{ id: 'material', title: 'Entrega', req: { wood: 1 }, coins: 10, blueprints: 1 }];
  state.storage.wood = 1;
  const stats = getDerivedStats(state);
  expect(contracts.completeContract(state, player, 'material', stats).success).toBe(true);
  expect(merchantRank(state).name).toBe('Parceiro');
  const survey = state.contracts.find(contract => contract.exploration)!;
  expect(survey.exploration?.site).toBe('iron_survey');
  expect(contracts.canComplete(state, player, survey)).toBe(false);
  const world = new WorldSystem();
  const node = world.spawnNode('iron', 915, 0, 'east_hill');
  Object.assign(player, node);
  contracts.observeExploration(state, player, [node]);
  contracts.observeExploration(state, player, [node]);
  expect(state.merchant.visits.iron_survey).toBe(1);
  expect(contracts.completeContract(state, player, survey.id, stats).success).toBe(true);
  expect(contracts.completeContract(state, player, survey.id, stats).success).toBe(false);
  expect(state.contracts).toHaveLength(3);

  state.merchant.reputation = 7;
  state.contracts = [];
  contracts.ensureOffers(state);
  const voyage = state.contracts.find(contract => contract.expedition)!;
  expect(voyage.expedition?.route).toBe('cloud_village');
  expect(contracts.canComplete(state, player, voyage)).toBe(false);
  contracts.recordExpedition(state, 'crystal_archipelago');
  expect(contracts.canComplete(state, player, voyage)).toBe(false);
  contracts.recordExpedition(state, 'cloud_village');
  expect(contracts.completeContract(state, player, voyage.id, stats).success).toBe(true);
  expect(research.getCost(state, 'weatherproofing')).toBe(2);
  expect(state.contracts).toHaveLength(3);
  expect(new SaveMigrator().migrateAndNormalize({ storage: {}, combat: { reputation: 4 } }).state.merchant.reputation).toBe(4);
});
