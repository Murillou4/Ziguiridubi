import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameApp } from '../../src/app/GameApp.ts';
import { GameAppServices } from '../../src/app/GameContext.ts';
import { EventBus } from '../../src/core/EventBus.ts';
import { createSeededRandom } from '../../src/core/Random.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { SavePayload } from '../../src/domain/types.ts';
import { createDefaultAudioSettings } from '../../src/audio/AudioSettings.ts';
import { DroneSystem } from '../../src/gameplay/DroneSystem.ts';
import { InventorySystem } from '../../src/gameplay/InventorySystem.ts';
import { UpgradeSystem } from '../../src/gameplay/UpgradeSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

function createTestApp() {
  const eventBus = new EventBus();
  const droneSystem = new DroneSystem(eventBus);
  const audio = {
    settings: createDefaultAudioSettings(),
    applyVolumes: vi.fn()
  };
  const saveService = { save: vi.fn(), cancelQueuedCheckpoint: vi.fn() };
  const ui = {
    activeModal: null,
    refreshAll: vi.fn()
  };
  const gatheringSystem = { drops: [] };

  const worldSystem = new WorldSystem(createSeededRandom(41));
  const services = {
    eventBus,
    droneSystem,
    audio,
    saveService,
    ui,
    worldSystem,
    gatheringSystem
  } as unknown as GameAppServices;

  return {
    app: new GameApp(services),
    eventBus,
    droneSystem,
    audio,
    saveService,
    ui,
    worldSystem,
    gatheringSystem
  };
}

describe('GameApp drone lifecycle', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('spawns drones immediately when their upgrades are purchased', () => {
    const { app, eventBus, droneSystem } = createTestApp();
    const upgradeSystem = new UpgradeSystem(new InventorySystem(), eventBus);

    app.state.builds.droneStation.built = true;
    Object.assign(app.state.storage, {
      gears: 100,
      ironIngot: 100,
      coins: 5000,
      planks: 50,
      steamCore: 100,
      etherCryst: 100
    });

    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'lumberDrone')).toBe(true);
    expect(droneSystem.drones.filter(drone => drone.kind === 'lumber')).toHaveLength(1);

    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'minerDrone')).toBe(true);
    expect(droneSystem.drones.filter(drone => drone.kind === 'miner')).toHaveLength(1);
    expect(droneSystem.drones).toHaveLength(2);

    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'ironDrone')).toBe(false);
    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'crystalDrone')).toBe(false);
    app.state.builds.eastBridge.built = true;
    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'ironDrone')).toBe(true);
    app.state.builds.westBridge.built = true;
    expect(upgradeSystem.buyUpgrade(app.state, app.player, 'crystalDrone')).toBe(true);
    expect(droneSystem.drones.map(drone => drone.kind)).toEqual(['lumber', 'miner', 'iron', 'crystal']);
  });

  it('recreates runtime drones from imported save levels without retaining old cargo', () => {
    const { app, droneSystem, worldSystem } = createTestApp();
    const originalNodes = worldSystem.nodes;
    const previousState = createDefaultState();
    previousState.upgrades.lumberDrone = 2;
    previousState.upgrades.minerDrone = 1;
    droneSystem.syncDrones(previousState);
    droneSystem.drones[0].cargo = ['wood'];
    droneSystem.drones[0].state = 'return';

    const importedState = createDefaultState();
    importedState.upgrades.lumberDrone = 1;
    const payload: SavePayload = {
      version: 1,
      timestamp: 123,
      state: importedState,
      playerPos: { x: 12, y: 34 },
      audio: createDefaultAudioSettings()
    };

    app.applySavePayload(payload);

    expect(droneSystem.drones).toHaveLength(1);
    expect(droneSystem.drones[0].kind).toBe('lumber');
    expect(droneSystem.drones[0].state).toBe('seek');
    expect(droneSystem.drones[0].targetNode).toBeNull();
    expect(droneSystem.drones[0].cargo).toEqual([]);
    expect(app.player.x).toBe(12);
    expect(app.player.y).toBe(34);
    expect(worldSystem.nodes).toBe(originalNodes);
    expect(app.state).not.toHaveProperty('worldSeed');
  });

  it('reconstrói os nós ao importar a seed do save e volta ao sorteio ao abrir um save antigo', () => {
    const { app, worldSystem, saveService, audio } = createTestApp();
    const source = new WorldSystem(createSeededRandom(7));
    const state = createDefaultState();
    state.worldSeed = 0;
    state.storage.wood = 20;
    source.initNodes(state.worldSeed);
    const saves = new SaveService();
    const code = saves.generateExportCode(state, app.player, audio.settings);

    app.applySavePayload(saves.importFromCode(code));

    expect(worldSystem.nodes).toEqual(source.nodes);
    expect(app.state.storage.wood).toBe(20);
    expect(saveService.save).toHaveBeenCalledWith(expect.objectContaining({ worldSeed: 0 }), app.player, audio.settings, false);

    const legacy = saves.importFromJsonString(JSON.stringify({ storage: { wood: 5 } }));
    app.applySavePayload(legacy);

    expect(app.state).not.toHaveProperty('worldSeed');
    expect(app.state.storage.wood).toBe(5);
    expect(worldSystem.nodes).not.toEqual(source.nodes);
  });
});
