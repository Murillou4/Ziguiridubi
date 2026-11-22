import { GameState } from './types.ts';
import { LEGENDARY_UPGRADE_IDS } from '../config/legendaryUpgrades.ts';
import { createMerchant } from './Merchant.ts';
import { createDefense } from './Defense.ts';
import { createCombatProgress } from './Combat.ts';
import { createDroneFleet } from './DroneFleet.ts';

export function createDefaultState(): GameState {
  return {
    phase: 1,
    worldLayout: 4,
    cycle: 0,
    tutorialStep: 'walk',
    storage: {
      wood: 0,
      stone: 0,
      planks: 0,
      ironOre: 0,
      ironIngot: 0,
      gears: 0,
      steamCore: 0,
      etherCryst: 0,
      skyOre: 0,
      etherFiber: 0,
      skySteel: 0,
      etherThread: 0,
      relic: 0,
      blueprints: 0,
      coins: 15
    },
    upgrades: {
      toolPower: 0,
      toolSpeed: 0,
      toolReach: 0,
      sweetSpotMastery: 0,
      backpackSize: 0,
      lightBoots: 0,
      stationSpeed: 0,
      doubleYield: 0,
      merchantFavor: 0,
      autoMachines: 0,
      lumberDrone: 0,
      minerDrone: 0,
      ironDrone: 0,
      crystalDrone: 0,
      steamDash: 0,
      magnetCoil: 0,
      relicCelestialCore: 0,
      relicAncestralSail: 0,
      relicAmberCompass: 0,
      [LEGENDARY_UPGRADE_IDS.gatheringMastery]: 0,
      [LEGENDARY_UPGRADE_IDS.ancestralEngineering]: 0,
      [LEGENDARY_UPGRADE_IDS.automationCore]: 0,
      [LEGENDARY_UPGRADE_IDS.celestialExpansion]: 0
    },
    research: { materialRecovery: false, droneNavigation: false, celestialCartography: false, combatTraining: false, fieldMedicine: false, weatherproofing: false, steamDefense: false, fieldMaintenance: false },
    combat: createCombatProgress(),
    defense: createDefense(),
    merchant: createMerchant(),
    endgame: { progress: { observatory: 0, dockGarden: 0, signalRelay: 0 }, tracked: null },
    specialization: null,
    builds: {
      sawmill:      { built: false, paid: {} },
      furnace:      { built: false, paid: {} },
      gearWorkshop: { built: false, paid: {} },
      droneStation: { built: false, paid: {} },
      eastBridge:   { built: false, paid: {} },
      northBridge:  { built: false, paid: {} },
      airshipDock:  { built: false, paid: {} },
      westBridge:   { built: false, paid: {} },
      crystalLantern: { built: false, paid: {} },
      lightningRod:   { built: false, paid: {} },
      steamTower:     { built: false, paid: {} },
      repairPost:     { built: false, paid: {} },
      tradingPost:    { built: false, paid: {} },
      frontierBridge: { built: false, paid: {} },
      skyFoundry:     { built: false, paid: {} },
      etherRefinery:  { built: false, paid: {} },
      ascensionBeacon: { built: false, paid: {} }
    },
    trackedBuildId: 'sawmill',
    machines: {
      sawmill:      { progress: 0 },
      furnace:      { progress: 0 },
      gearWorkshop: { progress: 0 },
      skyFoundry: { progress: 0 },
      etherRefinery: { progress: 0 }
    },
    droneFarmsPaused: false,
    droneFleet: createDroneFleet(),
    surplusReserves: {},
    airship: {
      activeRouteId: null,
      elapsed: 0,
      duration: 0,
      completed: false
    },
    contracts: [],
    stats: {
      totalHarvested: 0,
      criticalHits: 0,
      coinsEarned: 0
    }
  };
}
