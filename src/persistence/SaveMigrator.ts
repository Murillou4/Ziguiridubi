import { AudioSettings, EndgameObjectiveId, GameState, ResearchId, SavePayload } from '../domain/types.ts';
import { SURVEY_CONTRACTS } from '../config/contracts.ts';
import { AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { WATCHED_MACHINES } from '../config/defense.ts';
import { ENEMIES } from '../config/combat.ts';
import type { Contract } from '../domain/types.ts';
import { ENDGAME_OBJECTIVES } from '../config/endgameObjectives.ts';
import { createDefaultState } from '../domain/GameState.ts';
import { createDefaultAudioSettings } from '../audio/AudioSettings.ts';
import { TUTORIAL_STEPS } from '../domain/Tutorial.ts';
import { SELLABLE_RESOURCES } from '../config/resources.ts';
import { isWorldSeed } from '../core/Random.ts';
import { normalizeAirship } from '../domain/Airship.ts';
import { normalizeMerchant } from '../domain/Merchant.ts';
import { normalizeDefense } from '../domain/Defense.ts';
import { normalizeCombat } from '../domain/Combat.ts';
import { normalizeDroneFleet } from '../domain/DroneFleet.ts';

export class SaveMigrator {
  /**
   * Valida e migra qualquer save antigo ou incompleto para o formato canônico atual.
   */
  migrateAndNormalize(rawParsed: any): SavePayload {
    if (!rawParsed || typeof rawParsed !== 'object') {
      throw new Error('Save inválido: carga não é um objeto.');
    }

    // Se o save for da versão anterior ou formato direto de estado
    const stateObj = rawParsed.state || rawParsed;
    if (!stateObj.storage || typeof stateObj.storage !== 'object') {
      throw new Error('Save inválido: estado de armazenamento ausente.');
    }

    const defaultState = createDefaultState();
    const defaultAudio = createDefaultAudioSettings();
    const endgame = defaultState.endgame;
    for (const id of Object.keys(ENDGAME_OBJECTIVES) as EndgameObjectiveId[]) {
      const progress = stateObj.endgame?.progress?.[id];
      if (Number.isInteger(progress) && progress >= 0 && progress <= ENDGAME_OBJECTIVES[id].stages.length) {
        endgame.progress[id] = progress;
      }
    }
    const tracked = stateObj.endgame?.tracked as EndgameObjectiveId;
    if (typeof tracked === 'string' && Object.hasOwn(ENDGAME_OBJECTIVES, tracked) &&
        endgame.progress[tracked] < ENDGAME_OBJECTIVES[tracked].stages.length) {
      endgame.tracked = tracked;
    }
    const research = defaultState.research;
    for (const id of Object.keys(research) as ResearchId[]) {
      research[id] = stateObj.research?.[id] === true;
    }
    const surplusReserves: GameState['surplusReserves'] = {};
    for (const { id } of SELLABLE_RESOURCES) {
      const reserve = stateObj.surplusReserves?.[id];
      if (Number.isSafeInteger(reserve) && reserve >= 0) surplusReserves[id] = reserve;
    }

    const normalizedState: GameState = {
      ...defaultState,
      ...stateObj,
      cycle: Number.isSafeInteger(stateObj.cycle) && stateObj.cycle > 0 ? stateObj.cycle : 0,
      worldLayout: [1, 2, 3, 4].includes(stateObj.worldLayout) ? stateObj.worldLayout : stateObj.merchant ? 3 : stateObj.defense ? 2 : 1,
      tutorialStep: TUTORIAL_STEPS.includes(stateObj.tutorialStep) ? stateObj.tutorialStep : 'done',
      storage: {
        ...defaultState.storage,
        ...(stateObj.storage || {})
      },
      upgrades: {
        ...defaultState.upgrades,
        ...(stateObj.upgrades || {})
      },
      research,
      combat: normalizeCombat(stateObj.combat, research),
      defense: normalizeDefense(stateObj.defense),
      merchant: normalizeMerchant(stateObj.merchant, stateObj.combat?.reputation),
      endgame,
      builds: {
        ...defaultState.builds,
        ...(stateObj.builds || {})
      },
      machines: {
        ...defaultState.machines,
        ...(stateObj.machines || {})
      },
      droneFarmsPaused: stateObj.droneFarmsPaused === true,
      droneFleet: normalizeDroneFleet(stateObj.droneFleet),
      surplusReserves,
      airship: normalizeAirship(stateObj.airship),
      stats: {
        ...defaultState.stats,
        ...(stateObj.stats || {})
      },
      contracts: Array.isArray(stateObj.contracts) ? stateObj.contracts.filter((contract: Contract | null) =>
        contract && (!contract.hunt || (Object.hasOwn(ENEMIES, contract.hunt.kind) &&
          Number.isSafeInteger(contract.hunt.required) && contract.hunt.required > 0 &&
          Number.isSafeInteger(contract.hunt.baseline) && contract.hunt.baseline >= 0)) &&
          (!contract.defense || (WATCHED_MACHINES.includes(contract.defense.structure) &&
            Number.isSafeInteger(contract.defense.baseline) && contract.defense.baseline >= 0)) &&
          (!contract.exploration || (Object.hasOwn(SURVEY_CONTRACTS, contract.exploration.site) &&
            Number.isSafeInteger(contract.exploration.baseline) && contract.exploration.baseline >= 0)) &&
          (!contract.expedition || (AIRSHIP_ROUTES.some(route => route.id === contract.expedition?.route) &&
            Number.isSafeInteger(contract.expedition.baseline) && contract.expedition.baseline >= 0))).slice(0, 3) : defaultState.contracts,
      specialization: stateObj.specialization || null,
      trackedBuildId: stateObj.trackedBuildId === null || typeof stateObj.trackedBuildId === 'string'
        ? stateObj.trackedBuildId : defaultState.trackedBuildId
    };
    if (!isWorldSeed(normalizedState.worldSeed)) delete normalizedState.worldSeed;

    for (const id of Object.keys(defaultState.machines)) {
      const machine = normalizedState.machines[id];
      const remaining = machine?.batchRemaining;
      if (remaining !== undefined && (!Number.isSafeInteger(remaining) || remaining <= 0)) {
        delete machine.batchRemaining;
      }
      const target = machine?.stockTarget;
      if (target !== undefined && (!Number.isSafeInteger(target) || target < 0)) delete machine.stockTarget;
    }

    const playerPos = {
      x: typeof rawParsed.playerPos?.x === 'number' ? rawParsed.playerPos.x : 0,
      y: typeof rawParsed.playerPos?.y === 'number' ? rawParsed.playerPos.y : 55
    };

    const audio: AudioSettings = {
      ...defaultAudio,
      ...(rawParsed.audio || {})
    };

    return {
      version: 1,
      timestamp: rawParsed.timestamp || Date.now(),
      state: normalizedState,
      playerPos,
      audio
    };
  }
}
