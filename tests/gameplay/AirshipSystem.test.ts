import { expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { AirshipSystem } from '../../src/gameplay/AirshipSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { ProgressionSystem } from '../../src/gameplay/ProgressionSystem.ts';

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
