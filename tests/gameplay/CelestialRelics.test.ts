import { expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { AirshipSystem } from '../../src/gameplay/AirshipSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { ProgressionSystem } from '../../src/gameplay/ProgressionSystem.ts';
import { UpgradeSystem } from '../../src/gameplay/UpgradeSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

it('gasta a primeira relíquia no Coração e libera dois aprimoramentos permanentes de expedição', () => {
  const events = new EventBus();
  const inventory = new InventorySystem();
  const upgrades = new UpgradeSystem(inventory, events);
  const airship = new AirshipSystem(inventory, events, new ProgressionSystem(events));
  const state = createDefaultState();
  const player = createDefaultPlayer();
  state.phase = 6;
  state.builds.airshipDock.built = true;
  Object.assign(state.storage, { relic: 3, gears: 8, etherCryst: 9, coins: 900 });

  for (const id of ['relicAncestralSail', 'relicAmberCompass']) {
    expect(upgrades.canBuy(state, player, id)).toBe(false);
    expect(upgrades.buyUpgrade(state, player, id)).toBe(false);
  }
  expect(state.storage).toMatchObject({ relic: 3, gears: 8, etherCryst: 9, coins: 900 });
  expect(upgrades.buyUpgrade(state, player, 'relicCelestialCore')).toBe(true);
  expect(upgrades.buyUpgrade(state, player, 'relicCelestialCore')).toBe(false);
  expect(state.storage).toMatchObject({ relic: 2, etherCryst: 5, coins: 0 });
  expect(getDerivedStats(state)).toMatchObject({ droneSpeedMult: 1.5, droneCap: 4 });

  expect(upgrades.buyUpgrade(state, player, 'relicAncestralSail')).toBe(true);
  expect(upgrades.buyUpgrade(state, player, 'relicAncestralSail')).toBe(false);
  expect(state.storage).toMatchObject({ relic: 1, gears: 6, etherCryst: 5 });
  expect(getDerivedStats(state).airshipRewardMult).toBe(1);

  expect(upgrades.buyUpgrade(state, player, 'relicAmberCompass')).toBe(true);
  expect(upgrades.buyUpgrade(state, player, 'relicAmberCompass')).toBe(false);
  expect(state.storage).toMatchObject({ relic: 0, gears: 6, etherCryst: 3, coins: 0 });

  const saveService = new SaveService(events);
  const restored = saveService.importFromJsonString(JSON.stringify({ state })).state;
  expect(restored.upgrades).toMatchObject({
    relicCelestialCore: 1, relicAncestralSail: 1, relicAmberCompass: 1
  });
  const stats = getDerivedStats(restored);
  expect(airship.launchRoute(restored, player, 'celestial_citadel', stats)).toBe(true);
  expect(restored.airship.duration).toBe(71);
  expect(airship.update(restored, 70).justCompleted).toBe(false);
  expect(airship.update(restored, 1).justCompleted).toBe(true);
  expect(airship.collectRewards(restored, stats)).toBe(true);
  expect(restored.storage).toMatchObject({ relic: 1, gears: 0, etherCryst: 0, coins: 1620 });
});

it('mantém os bônus do Magnata e os tempos de saves antigos', () => {
  const state = new SaveService().importFromJsonString(JSON.stringify({
    storage: {}, phase: 6, specialization: 'airshipMagnate', upgrades: { relicCelestialCore: 1 },
    airship: { activeRouteId: 'celestial_citadel', elapsed: 20, duration: 55 }
  })).state;
  expect(getDerivedStats(state)).toMatchObject({ airshipSpeedMult: 1.54, airshipRewardMult: 1.35 });
  expect(state.upgrades).toMatchObject({ relicAncestralSail: 0, relicAmberCompass: 0 });
  expect(state.airship).toMatchObject({ elapsed: 20, duration: 55 });

  state.upgrades.relicAncestralSail = 1;
  state.upgrades.relicAmberCompass = 1;
  const stats = getDerivedStats(state);
  expect(stats.airshipSpeedMult).toBeCloseTo(1.848);
  expect(stats.airshipRewardMult).toBeCloseTo(1.62);
  expect(state.airship.duration).toBe(55);
});
