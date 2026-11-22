import { GameState, DerivedStats } from './types.ts';
import { AIRSHIP_RELIC_BONUSES, BACKPACK_CAPACITIES } from '../config/upgrades.ts';
import { LEGENDARY_MACHINE_SPEED_PER_LEVEL, LEGENDARY_UPGRADE_IDS } from '../config/legendaryUpgrades.ts';
import { SIGNAL_RELAY_SPEED_BONUS } from '../config/endgameObjectives.ts';
import { endgameStage } from './Endgame.ts';

export { BACKPACK_CAPACITIES } from '../config/upgrades.ts';

export function getDerivedStats(state: GameState): DerivedStats {
  const u = state.upgrades;
  const spec = state.specialization;

  const maxBackpack = BACKPACK_CAPACITIES[u.backpackSize ?? 0] || 10;
  const toolPower = 1 + (u.toolPower ?? 0);
  const swingSpeedMult = 1 + (u.toolSpeed ?? 0) * 0.16;
  const reachRadius = 78 + (u.toolReach ?? 0) * 15;
  const swingArc = 1.5 + (u.toolReach ?? 0) * 0.18;

  const sweetSpotWindow = 0.23 + (u.sweetSpotMastery ?? 0) * 0.035;
  const critMult = 2.0 + (u.sweetSpotMastery ?? 0) * 0.3;
  const gatheringDepletionBonus = u[LEGENDARY_UPGRADE_IDS.gatheringMastery] ?? 0;

  const magnetRadius = (85 + (u.magnetCoil ?? 0) * 55) * (spec === 'automataEngineer' ? 1.8 : 1);
  const moveSpeed = (220 + (u.lightBoots ?? 0) * 22) * (spec === 'airshipMagnate' ? 1.2 : 1);
  const dashCooldown = (u.steamDash ?? 0) > 0 ? 0.85 : 1.45;

  const baseStationSpeed = 1 + (u.stationSpeed ?? 0) * 0.25 + (spec === 'artisan' ? 0.6 : 0);
  const engineeringLevel = u[LEGENDARY_UPGRADE_IDS.ancestralEngineering] ?? 0;
  const stationSpeedMult = baseStationSpeed * (1 + engineeringLevel * LEGENDARY_MACHINE_SPEED_PER_LEVEL / 100);
  const doubleYieldChance = Math.min(0.85, (u.doubleYield ?? 0) * 0.12 + (spec === 'artisan' ? 0.25 : 0));
  const merchantMult = 1 + (u.merchantFavor ?? 0) * 0.15 + (spec === 'artisan' ? 0.35 : 0);
  const sailBonus = (u.relicAncestralSail ?? 0) > 0 ? AIRSHIP_RELIC_BONUSES.relicAncestralSail : 0;
  const compassBonus = (u.relicAmberCompass ?? 0) > 0 ? AIRSHIP_RELIC_BONUSES.relicAmberCompass : 0;
  const signalBonus = endgameStage(state, 'signalRelay') ? 0 : SIGNAL_RELAY_SPEED_BONUS;
  const airshipSpeedMult = (spec === 'airshipMagnate' ? 1.54 : 1) * (1 + sailBonus) * (1 + signalBonus);
  const airshipRewardMult = (spec === 'airshipMagnate' ? 1.35 : 1) * (1 + compassBonus);

  const droneSpeedMult = 1 + (spec === 'automataEngineer' ? 0.7 : 0) + ((u.relicCelestialCore ?? 0) > 0 ? 0.5 : 0);
  const droneCap = 2 + (spec === 'automataEngineer' ? 2 : 0) + ((u.relicCelestialCore ?? 0) > 0 ? 2 : 0);

  return {
    maxBackpack,
    toolPower,
    swingSpeedMult,
    reachRadius,
    swingArc,
    sweetSpotWindow,
    critMult,
    gatheringDepletionBonus,
    magnetRadius,
    moveSpeed,
    dashCooldown,
    stationSpeedMult,
    doubleYieldChance,
    merchantMult,
    airshipSpeedMult,
    airshipRewardMult,
    droneSpeedMult,
    droneCap
  };
}
