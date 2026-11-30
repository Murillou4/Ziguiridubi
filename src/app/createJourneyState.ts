import { createWorldSeed } from '../core/Random.ts';
import { createDefaultState } from '../domain/GameState.ts';
import type { ContractSystem } from '../gameplay/ContractSystem.ts';

export function createJourneyState(contracts: ContractSystem) {
  const state = createDefaultState();
  state.worldSeed = createWorldSeed();
  state.contracts = contracts.generateContracts(state.phase);
  return state;
}
