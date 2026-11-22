import { ENDGAME_INTERACT_RANGE, ENDGAME_OBJECTIVES, type ObjectiveStage } from '../config/endgameObjectives.ts';
import { RESOURCES } from '../config/resources.ts';
import { endgameStage, isEndgameSiteAvailable } from '../domain/Endgame.ts';
import type { EndgameObjectiveId, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { EventBus } from '../core/EventBus.ts';
import { InventorySystem } from './InventorySystem.ts';

export class EndgameSystem {
  constructor(private inventory: InventorySystem, private events: EventBus) {}

  track(state: GameState, id: EndgameObjectiveId): boolean {
    if (!isEndgameSiteAvailable(state, ENDGAME_OBJECTIVES[id]) || !endgameStage(state, id)) return false;
    state.trackedBuildId = null;
    state.endgame.tracked = state.endgame.tracked === id ? null : id;
    this.events.emit('save:request', { silent: true });
    this.events.emit('ui:refresh');
    return true;
  }

  isAtSite(state: GameState, player: PlayerState, id: EndgameObjectiveId): boolean {
    const objective = ENDGAME_OBJECTIVES[id];
    return isEndgameSiteAvailable(state, objective) &&
      Math.hypot(player.x - objective.x, player.y - objective.y) < ENDGAME_INTERACT_RANGE;
  }

  advanceAtSite(state: GameState, player: PlayerState, id: EndgameObjectiveId): boolean {
    const stage = endgameStage(state, id);
    if (stage?.kind !== 'site' || !this.isAtSite(state, player, id)) return false;
    if (stage.cost && !this.inventory.spendCost(state, player, stage.cost)) return false;
    this.advance(state, id, stage);
    this.events.emit('sound:upgrade');
    this.events.emit('save:request', { silent: false });
    this.events.emit('ui:refresh');
    return true;
  }

  recordContract(state: GameState): void {
    const id = 'dockGarden';
    const stage = endgameStage(state, id);
    if (stage?.kind === 'contract' && isEndgameSiteAvailable(state, ENDGAME_OBJECTIVES[id])) {
      this.advance(state, id, stage);
    }
  }

  recordExpedition(state: GameState, routeId: string): void {
    const id = 'signalRelay';
    const stage = endgameStage(state, id);
    if (stage?.kind === 'expedition' && stage.routeId === routeId && isEndgameSiteAvailable(state, ENDGAME_OBJECTIVES[id])) {
      this.advance(state, id, stage);
    }
  }

  private advance(state: GameState, id: EndgameObjectiveId, stage: ObjectiveStage): void {
    state.endgame.progress[id]++;
    if (state.endgame.tracked === id && !endgameStage(state, id)) state.endgame.tracked = null;
    const rewards = Object.entries(stage.reward) as [ResourceId, number][];
    for (const [resource, amount] of rewards) {
      state.storage[resource] += amount;
      if (resource === 'coins') state.stats.coinsEarned += amount;
    }
    const rewardText = rewards.map(([resource, amount]) => `+${amount} ${RESOURCES[resource].name}`).join(' · ');
    this.events.emit('ui:toast', { message: `${stage.title} · ${rewardText}` });
  }
}
