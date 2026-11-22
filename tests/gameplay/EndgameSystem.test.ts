import { expect, it } from 'vitest';
import { ENDGAME_OBJECTIVES } from '../../src/config/endgameObjectives.ts';
import { BASE_CONTRACT_TEMPLATES } from '../../src/config/contracts.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { getEndgameGuidePoint } from '../../src/domain/Endgame.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import type { GameState } from '../../src/domain/types.ts';
import { EndgameSystem } from '../../src/gameplay/EndgameSystem.ts';
import { AirshipSystem } from '../../src/gameplay/AirshipSystem.ts';
import { ContractSystem } from '../../src/gameplay/ContractSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { ProgressionSystem } from '../../src/gameplay/ProgressionSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

function setup() {
  const events = new EventBus();
  const inventory = new InventorySystem();
  const endgame = new EndgameSystem(inventory, events);
  const state = createDefaultState();
  const player = createDefaultPlayer();
  state.phase = 6;
  state.upgrades.relicCelestialCore = 1;
  for (const id of ['eastBridge', 'northBridge', 'westBridge', 'airshipDock']) state.builds[id].built = true;
  return { events, inventory, endgame, state, player };
}

it('exige Coração, ponte e presença no observatório e paga cada restauração uma vez', () => {
  const { state, player, endgame } = setup();
  Object.assign(state.storage, { stone: 12, ironIngot: 4, etherCryst: 4, gears: 2 });
  expect(endgame.advanceAtSite(state, player, 'observatory')).toBe(false);
  expect(endgame.track(state, 'observatory')).toBe(true);
  expect(getEndgameGuidePoint(state, player)).toMatchObject({ x: -514, y: 0 });
  const site = ENDGAME_OBJECTIVES.observatory;
  Object.assign(player, { x: site.x, y: site.y });
  expect(getEndgameGuidePoint(state, player)).toMatchObject({ x: site.x, y: site.y });
  state.phase = 5;
  expect(endgame.advanceAtSite(state, player, 'observatory')).toBe(false);
  state.phase = 6;
  state.upgrades.relicCelestialCore = 0;
  expect(endgame.advanceAtSite(state, player, 'observatory')).toBe(false);
  state.upgrades.relicCelestialCore = 1;
  state.builds.westBridge.built = false;
  expect(endgame.advanceAtSite(state, player, 'observatory')).toBe(false);
  state.builds.westBridge.built = true;
  expect(endgame.advanceAtSite(state, player, 'observatory')).toBe(true);
  expect(state.storage).toMatchObject({ stone: 0, ironIngot: 0, coins: 165 });

  const saves = new SaveService();
  const restored = saves.importFromJsonString(JSON.stringify({ state })).state;
  expect(restored.endgame).toMatchObject({ progress: { observatory: 1 }, tracked: 'observatory' });
  expect(restored.trackedBuildId).toBeNull();
  expect(endgame.advanceAtSite(restored, player, 'observatory')).toBe(true);
  expect(endgame.advanceAtSite(restored, player, 'observatory')).toBe(false);
  expect(restored.endgame).toMatchObject({ progress: { observatory: 2 }, tracked: null });
  expect(restored.storage).toMatchObject({ etherCryst: 0, gears: 0, blueprints: 2, coins: 415 });
});

it('reconstrói o jardim com contratos entregues após iniciar e salva a recompensa junto ao contrato', () => {
  const { state, player, inventory, events, endgame } = setup();
  const contracts = new ContractSystem(inventory, events);
  const template = BASE_CONTRACT_TEMPLATES[0];
  state.contracts = ['anterior', 'canteiro-um', 'canteiro-dois'].map(id => ({ ...template, id }));
  Object.assign(state.storage, { wood: 26, planks: 24, stone: 6 });
  events.on<GameState>('contract:completed', savedState => endgame.recordContract(savedState));
  const checkpoints: GameState[] = [];
  events.on('save:request', () => checkpoints.push(structuredClone(state)));
  expect(contracts.completeContract(state, player, 'anterior', getDerivedStats(state)).success).toBe(true);
  expect(state.endgame.progress.dockGarden).toBe(0);
  const { x, y } = ENDGAME_OBJECTIVES.dockGarden;
  Object.assign(player, { x, y });
  expect(endgame.advanceAtSite(state, player, 'dockGarden')).toBe(true);
  expect(state.endgame.progress.dockGarden).toBe(1);
  expect(contracts.completeContract(state, player, 'canteiro-um', getDerivedStats(state)).success).toBe(true);
  expect(checkpoints.at(-1)).toMatchObject({ endgame: { progress: { dockGarden: 2 } }, storage: { coins: 395 } });
  expect(contracts.completeContract(state, player, 'canteiro-um', getDerivedStats(state)).success).toBe(false);
  expect(contracts.completeContract(state, player, 'canteiro-dois', getDerivedStats(state)).success).toBe(true);
  expect(checkpoints.at(-1)).toMatchObject({
    endgame: { progress: { dockGarden: 3 } }, storage: { coins: 710, blueprints: 5 }
  });
});

it('recupera o transmissor só no Arquipélago e acelera novas viagens após instalar o farol', () => {
  const { state, player, inventory, events, endgame } = setup();
  const airship = new AirshipSystem(inventory, events, new ProgressionSystem(events));
  events.on<{ state: GameState; routeId: string }>('airship:claimed', data => endgame.recordExpedition(data.state, data.routeId));
  const { x, y } = ENDGAME_OBJECTIVES.signalRelay;
  Object.assign(player, { x, y });
  expect(endgame.advanceAtSite(state, player, 'signalRelay')).toBe(true);
  Object.assign(state.airship, { activeRouteId: 'cloud_village', completed: true });
  expect(airship.collectRewards(state, getDerivedStats(state))).toBe(true);
  expect(state.endgame.progress.signalRelay).toBe(1);
  Object.assign(state.airship, { activeRouteId: 'crystal_archipelago', completed: true });
  expect(airship.collectRewards(state, getDerivedStats(state))).toBe(true);
  expect(airship.collectRewards(state, getDerivedStats(state))).toBe(false);
  expect(state.endgame.progress.signalRelay).toBe(2);
  expect(state.storage.steamCore).toBe(2);
  expect(endgame.advanceAtSite(state, player, 'signalRelay')).toBe(false);
  state.storage.blueprints++;
  expect(endgame.advanceAtSite(state, player, 'signalRelay')).toBe(true);
  expect(getDerivedStats(state).airshipSpeedMult).toBeCloseTo(1.1);
  Object.assign(state.storage, { ironIngot: 8, gears: 4 });
  expect(airship.launchRoute(state, player, 'crystal_archipelago', getDerivedStats(state))).toBe(true);
  expect(state.airship.duration).toBe(50);
});
