import type { GameState, PlayerState, ResearchId } from '../domain/types.ts';
import { maxHealth } from '../domain/Combat.ts';
import { RESEARCH } from '../config/research.ts';
import { EventBus } from '../core/EventBus.ts';
import { InventorySystem } from './InventorySystem.ts';

export class ResearchSystem {
  constructor(private inventory: InventorySystem, private events: EventBus) {}

  getCost(state: GameState, id: ResearchId): number {
    const definition = RESEARCH[id];
    return definition.plants - (definition.merchantDiscount && state.merchant.reputation >= 7 ? 1 : 0);
  }

  getStatus(state: GameState, id: ResearchId): 'completed' | 'research' | 'building' | 'unaffordable' | 'available' {
    const definition = RESEARCH[id];
    if (state.research[id]) return 'completed';
    if (definition.requiresResearch && !state.research[definition.requiresResearch]) return 'research';
    if (!state.builds[definition.requiresBuild]?.built) return 'building';
    return state.storage.blueprints >= this.getCost(state, id) ? 'available' : 'unaffordable';
  }

  complete(state: GameState, player: PlayerState, id: ResearchId): boolean {
    if (!Object.hasOwn(RESEARCH, id) || this.getStatus(state, id) !== 'available') return false;
    const definition = RESEARCH[id];
    if (!this.inventory.spendCost(state, player, { blueprints: this.getCost(state, id) })) return false;
    state.research[id] = true;
    if (id === 'fieldMedicine') state.combat.health = maxHealth(state);
    this.events.emit('sound:upgrade');
    this.events.emit('ui:toast', { message: `Pesquisa concluída · ${definition.name}` });
    this.events.emit('save:request', { silent: false });
    this.events.emit('ui:refresh');
    return true;
  }
}
