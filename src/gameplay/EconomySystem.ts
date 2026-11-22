import { DerivedStats, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { RESOURCES, SELLABLE_RESOURCES } from '../config/resources.ts';
import { marketLimits } from '../domain/Merchant.ts';
import { InventorySystem } from './InventorySystem.ts';
import { EventBus } from '../core/EventBus.ts';

const DEFAULT_SURPLUS_RESERVE = 5;
const MARKET_RECOVERY_SECONDS = 150;

export function getSurplusReserve(state: GameState, id: ResourceId): number {
  return state.surplusReserves[id] ?? DEFAULT_SURPLUS_RESERVE;
}

export function getSaleValue(quantity: number, unitPrice: number, multiplier: number): number {
  return Math.round(quantity * unitPrice * multiplier);
}

export class EconomySystem {
  private marketState?: GameState;
  private marketElapsed = 0;
  constructor(
    private inventorySystem: InventorySystem,
    private eventBus: EventBus
  ) {}

  update(state: GameState, dt: number): boolean {
    if (state !== this.marketState) {
      this.marketState = state;
      this.marketElapsed = 0;
    }
    this.marketElapsed += dt;
    const ticks = Math.floor(this.marketElapsed);
    if (!ticks) return false;
    this.marketElapsed -= ticks;
    let changed = false;
    for (const { id } of SELLABLE_RESOURCES) {
      const pressure = state.merchant.pressure[id] ?? 0;
      if (!pressure) continue;
      const { grace, ramp } = marketLimits(id);
      const next = pressure - (grace + ramp) * ticks / MARKET_RECOVERY_SECONDS;
      if (next > 1e-8) state.merchant.pressure[id] = next;
      else delete state.merchant.pressure[id];
      changed = true;
    }
    return changed;
  }

  quote(state: GameState, id: ResourceId, quantity: number, multiplier: number): number {
    if (quantity <= 0 || !RESOURCES[id]?.sellPrice) return 0;
    const start = state.merchant.pressure[id] ?? 0;
    const { grace, ramp, floor } = marketLimits(id);
    // Integra a desvalorização ao longo do lote para que dividir uma venda não contorne a demanda.
    const discount = (units: number) => {
      const rampUnits = Math.max(0, Math.min(ramp, units - grace));
      return (1 - floor) * (rampUnits ** 2 / (2 * ramp) + Math.max(0, units - grace - ramp));
    };
    const value = quantity - (discount(start + quantity) - discount(start));
    return Math.max(1, Math.round(value * RESOURCES[id].sellPrice * multiplier));
  }

  isDiscounted(state: GameState, id: ResourceId): boolean {
    return (state.merchant.pressure[id] ?? 0) + 1 > marketLimits(id).grace;
  }

  private recordSale(state: GameState, id: ResourceId, quantity: number): void {
    const { grace, ramp } = marketLimits(id);
    state.merchant.pressure[id] = Math.min(grace + ramp, (state.merchant.pressure[id] ?? 0) + quantity);
  }

  setSurplusReserve(state: GameState, id: ResourceId, reserve: number): boolean {
    if (!(RESOURCES[id]?.sellPrice > 0) || !Number.isSafeInteger(reserve) || reserve < 0) return false;
    if (getSurplusReserve(state, id) === reserve) return false;

    state.surplusReserves[id] = reserve;
    this.eventBus.emit('save:request', { silent: true });
    return true;
  }

  sellDirectResource(
    state: GameState,
    player: PlayerState,
    resId: ResourceId,
    mode: 'one' | 'all',
    stats: DerivedStats
  ): { qty: number; coinsGained: number } {
    const def = RESOURCES[resId];
    if (!def || def.sellPrice <= 0) return { qty: 0, coinsGained: 0 };

    const totalHave = this.inventorySystem.getTotalResource(state, player, resId);
    let qty = 0;
    if (mode === 'one') qty = Math.min(1, totalHave);
    else if (mode === 'all') qty = totalHave;

    if (qty <= 0) return { qty: 0, coinsGained: 0 };

    const coinsGained = this.quote(state, resId, qty, stats.merchantMult);

    this.inventorySystem.consumeResource(state, player, resId, qty);
    this.recordSale(state, resId, qty);
    state.storage.coins = (state.storage.coins || 0) + coinsGained;
    state.stats.coinsEarned += coinsGained;

    this.eventBus.emit('sound:coins');
    this.eventBus.emit('ui:hud');

    this.eventBus.emit('save:request');
    return { qty, coinsGained };
  }

  sellAllSurplus(
    state: GameState,
    player: PlayerState,
    stats: DerivedStats
  ): { totalCoins: number; totalSold: number } {
    let totalCoins = 0;
    let totalSold = 0;

    for (const resource of SELLABLE_RESOURCES) {
      const have = this.inventorySystem.getTotalResource(state, player, resource.id);
      const surplus = have - getSurplusReserve(state, resource.id);
      if (surplus <= 0) continue;
      this.inventorySystem.consumeResource(state, player, resource.id, surplus);
      totalCoins += this.quote(state, resource.id, surplus, stats.merchantMult);
      this.recordSale(state, resource.id, surplus);
      totalSold += surplus;
    }

    if (totalCoins > 0) {
      state.storage.coins = (state.storage.coins || 0) + totalCoins;
      state.stats.coinsEarned += totalCoins;
      this.eventBus.emit('sound:coins');
      this.eventBus.emit('ui:toast', {
        message: `🪙 Excedentes vendidos por +${totalCoins} Moedas!`
      });
      this.eventBus.emit('ui:hud');
      this.eventBus.emit('save:request');
    } else {
      this.eventBus.emit('ui:toast', {
        message: 'ℹ️ Nenhum material está acima da reserva configurada.'
      });
    }

    return { totalCoins, totalSold };
  }
}
