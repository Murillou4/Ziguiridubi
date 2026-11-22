import assert from 'node:assert/strict';
import { createServer } from 'vite';

const crystal = 'etherCryst';
const seeds = Array.from({ length: 24 }, (_, index) => index + 1);
const periods = [15, 60, 300, 900, 1800];
const stepsPerSecond = 20;
const profiles = [
  { id: 'base', specialization: null, celestialCore: 0, navigation: false, merchantFavor: 0 },
  { id: 'engenheiro', specialization: 'automataEngineer', celestialCore: 1, navigation: true, merchantFavor: 4 },
  { id: 'artesao', specialization: 'artisan', celestialCore: 1, navigation: true, merchantFavor: 4 }
];

function summarize(values) {
  const sorted = [...values].sort((left, right) => left - right);
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    min: sorted[0],
    median: (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2,
    p90: sorted[Math.ceil(sorted.length * 0.9) - 1],
    max: sorted.at(-1)
  };
}

async function simulate(server) {
  const [
    { GameLoop },
    { EventBus },
    { createSeededRandom },
    { createDefaultState },
    { createDefaultPlayer },
    { getDerivedStats },
    { RESOURCES },
    { DroneSystem },
    { WorldSystem },
    { EconomySystem, getSurplusReserve },
    { InventorySystem }
  ] = await Promise.all([
    '/src/core/GameLoop.ts',
    '/src/core/EventBus.ts',
    '/src/core/Random.ts',
    '/src/domain/GameState.ts',
    '/src/domain/PlayerState.ts',
    '/src/domain/Stats.ts',
    '/src/config/resources.ts',
    '/src/gameplay/DroneSystem.ts',
    '/src/gameplay/WorldSystem.ts',
    '/src/gameplay/EconomySystem.ts',
    '/src/gameplay/InventorySystem.ts'
  ].map(path => server.ssrLoadModule(path)));

  function run(seed, profile, fleetSize) {
    const state = createDefaultState();
    const player = createDefaultPlayer();
    const events = new EventBus();
    const world = new WorldSystem(createSeededRandom(seed), createSeededRandom(0));
    const drones = new DroneSystem(events);
    const economy = new EconomySystem(new InventorySystem(), events);
    const startingCoins = state.storage.coins;
    state.phase = profile.celestialCore ? 6 : 5;
    state.worldSeed = seed;
    state.builds.westBridge.built = true;
    state.builds.droneStation.built = true;
    state.specialization = profile.specialization;
    state.upgrades.crystalDrone = fleetSize;
    state.upgrades.relicCelestialCore = profile.celestialCore;
    state.upgrades.merchantFavor = profile.merchantFavor;
    state.research.droneNavigation = profile.navigation;
    world.initNodes(seed);
    drones.syncDrones(state);
    const stats = getDerivedStats(state);
    const reserve = getSurplusReserve(state, crystal);
    const loop = new GameLoop(dt => {
      // Mesma ordem de atualização de nós e drones da partida.
      world.update(dt);
      drones.update(state, stats, world.nodes, world.islands, dt);
    }, () => {});

    function snapshot() {
      const delivered = state.storage[crystal];
      assert.equal(state.stats.totalHarvested, delivered);
      assert.equal(state.storage.coins, startingCoins);
      const directState = structuredClone(state);
      const surplusState = structuredClone(state);
      const direct = economy.sellDirectResource(directState, player, crystal, 'all', stats);
      const surplus = economy.sellAllSurplus(surplusState, player, stats);
      assert.equal(direct.qty, delivered);
      assert.equal(directState.storage.coins - startingCoins, direct.coinsGained);
      assert.equal(surplus.totalSold, Math.max(0, delivered - reserve));
      assert.equal(surplusState.storage[crystal], Math.min(reserve, delivered));
      assert.equal(surplusState.storage.coins - startingCoins, surplus.totalCoins);
      return {
        delivered,
        inTransit: drones.drones.reduce((units, drone) => units + drone.cargo.length, 0),
        direct: direct.coinsGained,
        surplus: surplus.totalCoins
      };
    }

    const snapshots = [];
    const minuteLots = [];
    let previousMinuteStock = 0;
    for (let second = 1; second <= periods.at(-1); second++) {
      for (let step = 0; step < stepsPerSecond; step++) loop.stepSimulation(1 / stepsPerSecond);
      if (periods.includes(second)) snapshots.push(snapshot());
      if (second % 60 === 0) {
        const delivered = state.storage[crystal];
        if (second > 60) minuteLots.push(delivered - previousMinuteStock);
        previousMinuteStock = delivered;
      }
    }
    return { snapshots, minuteLots };
  }

  return {
    seeds,
    stepsPerSecond,
    basePrice: RESOURCES[crystal].sellPrice,
    reserve: getSurplusReserve(createDefaultState(), crystal),
    results: profiles.flatMap(profile => [1, 2, 3].map(fleetSize => {
      const runs = seeds.map(seed => run(seed, profile, fleetSize));
      return {
        profile: profile.id,
        drones: fleetSize,
        snapshots: periods.map((seconds, index) => ({
          seconds,
          delivered: summarize(runs.map(run => run.snapshots[index].delivered)),
          inTransit: summarize(runs.map(run => run.snapshots[index].inTransit)),
          direct: summarize(runs.map(run => run.snapshots[index].direct)),
          surplus: summarize(runs.map(run => run.snapshots[index].surplus))
        })),
        minuteLots: summarize(runs.flatMap(run => run.minuteLots))
      };
    }))
  };
}

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, ws: false },
  appType: 'custom'
});
try {
  console.log(JSON.stringify(await simulate(server), null, 2));
} finally {
  await server.close();
}
