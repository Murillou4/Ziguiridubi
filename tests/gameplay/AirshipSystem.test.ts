import { expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { AirshipSystem } from '../../src/gameplay/AirshipSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { ProgressionSystem } from '../../src/gameplay/ProgressionSystem.ts';
import { normalizeAirship } from '../../src/domain/Airship.ts';

it('libera a Cidadela na fase 5 e salva a recompensa da fase 6 uma única vez', () => {
  const events = new EventBus();
  const airship = new AirshipSystem(new InventorySystem(), events, new ProgressionSystem(events));
  const state = createDefaultState();
  const player = createDefaultPlayer();
  state.builds.airshipDock.built = true;
  state.phase = 4;
  Object.assign(state.storage, { gears: 6, etherCryst: 3 });
  const stats = getDerivedStats(state);
  const checkpoint = vi.fn(() => structuredClone(state));
  const horn = vi.fn();
  events.on('save:request', checkpoint);
  events.on('sound:horn', horn);

  expect(airship.launchRoute(state, player, 'celestial_citadel', stats)).toBe(false);
  expect(state.storage).toMatchObject({ gears: 6, etherCryst: 3, relic: 0 });
  state.phase = 5;
  expect(airship.launchRoute(state, player, 'celestial_citadel', stats)).toBe(true);
  expect(state.storage).toMatchObject({ gears: 0, etherCryst: 0, relic: 0 });
  expect(airship.update(state, 84).justCompleted).toBe(false);
  expect(airship.collectRewards(state, stats)).toBe(false);
  expect(airship.update(state, 1).justCompleted).toBe(true);
  expect(airship.update(state, 600).justCompleted).toBe(false);
  expect(horn).toHaveBeenCalledTimes(2);
  expect(checkpoint.mock.lastCall).toEqual([{ silent: true }]);
  expect(checkpoint.mock.results.at(-1)?.value.airship.completed).toBe(true);

  expect(airship.collectRewards(state, stats)).toBe(true);
  expect(airship.collectRewards(state, stats)).toBe(false);
  expect(checkpoint).toHaveBeenCalledTimes(3);
  expect(checkpoint.mock.results.at(-1)?.value).toMatchObject({
    phase: 6,
    airship: { activeRouteId: null, completed: false },
    storage: { coins: 1365, relic: 1 }
  });
});

it('reserva uma escolta na fila, preserva o embarque salvo e guarda o resgate enquanto outra rota decola', () => {
  const events = new EventBus();
  const random = vi.fn(() => 0);
  const airship = new AirshipSystem(new InventorySystem(), events, new ProgressionSystem(events), random);
  const state = createDefaultState();
  const player = createDefaultPlayer();
  state.builds.airshipDock.built = true;
  state.droneFleet.technology = 2;
  state.droneFleet.explorer.owned = true;
  Object.assign(state.storage, { planks: 36, stone: 18 });
  const stats = getDerivedStats(state);

  expect(airship.launchRoute(state, player, 'cloud_village', stats)).toBe(true);
  expect(airship.launchRoute(state, player, 'cloud_village', stats, true, true)).toBe(true);
  expect(airship.canEscort(state)).toBe(false);
  expect(airship.launchRoute(state, player, 'cloud_village', stats, true, true)).toBe(false);
  expect(airship.launchRoute(state, player, 'cloud_village', stats)).toBe(true);
  expect(random).not.toHaveBeenCalled();

  state.airship = normalizeAirship(JSON.parse(JSON.stringify(state.airship)));
  airship.update(state, 32);
  expect(state.airship.risky).toMatchObject({ escorted: true, failed: true });
  expect(random).toHaveBeenCalledTimes(2);
  airship.update(state, state.airship.duration + 3);
  expect(state.airship).toMatchObject({ activeRouteId: 'cloud_village', elapsed: 1 });
  expect(airship.canEscort(state)).toBe(true);
  expect(state.storage).toMatchObject({ planks: 0, stone: 0, coins: 15, steamCore: 0 });
  expect(state.airship.warehouse).toMatchObject({ resources: { planks: 6, stone: 3, coins: 160, steamCore: 1 }, recovered: 1 });
  expect(airship.collectRewards(state, stats)).toBe(true);
  expect(airship.collectRewards(state, stats)).toBe(false);
  expect(state.airship).toMatchObject({ activeRouteId: 'cloud_village', elapsed: 1 });
});
