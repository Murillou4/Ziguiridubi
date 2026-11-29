import { DerivedStats, GameState, PlayerState } from '../domain/types.ts';
import { InventorySystem } from './InventorySystem.ts';
import { EventBus } from '../core/EventBus.ts';
import { DEFAULT_MACHINE_STOCK_TARGET, MACHINE_RECIPES, RECLAIMED_GEAR_INPUTS, type MachineId } from '../config/machines.ts';
import { equipmentEfficiency } from '../domain/Defense.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';

const machineRecipes = Object.values(MACHINE_RECIPES);

export class MachineSystem {
  constructor(
    private inventorySystem: InventorySystem,
    private eventBus: EventBus
  ) {}

  hasProductionControls(state: GameState): boolean {
    return (state.upgrades.autoMachines ?? 0) > 0;
  }

  setPaused(state: GameState, id: MachineId, paused: boolean): boolean {
    const machine = state.machines[id];
    if (!this.hasProductionControls(state) || !state.builds[id]?.built || !machine) return false;
    if ((machine.paused === true) === paused) return false;

    machine.paused = paused;
    this.eventBus.emit('save:request', { silent: false });
    return true;
  }

  getStockTarget(state: GameState, id: MachineId): number {
    return state.machines[id]?.stockTarget ?? DEFAULT_MACHINE_STOCK_TARGET;
  }

  setStockTarget(state: GameState, id: MachineId, quantity: number): boolean {
    const machine = state.machines[id];
    if (!this.hasProductionControls(state) || !state.builds[id]?.built || !machine) return false;
    if (!Number.isSafeInteger(quantity) || quantity < 0 || this.getStockTarget(state, id) === quantity) return false;
    machine.stockTarget = quantity;
    this.eventBus.emit('save:request', { silent: false });
    return true;
  }

  setBatch(state: GameState, id: MachineId, quantity: number): boolean {
    const machine = state.machines[id];
    if (!this.hasProductionControls(state) || !state.builds[id]?.built || !machine) return false;
    if (!Number.isSafeInteger(quantity) || quantity < 0 || (machine.batchRemaining ?? 0) === quantity) return false;

    if (quantity > 0) machine.batchRemaining = quantity;
    else delete machine.batchRemaining;
    this.eventBus.emit('save:request', { silent: false });
    return true;
  }

  update(state: GameState, player: PlayerState, stats: DerivedStats, dt: number): void {
    const controlled = this.hasProductionControls(state);
    const remote = controlled || state.specialization === 'automataEngineer';

    for (const recipe of machineRecipes) {
      const machine = state.machines[recipe.id];
      if (!state.builds[recipe.id]?.built || !machine) continue;
      if (machine.disabledFor && machine.disabledFor > dt) {
        machine.disabledFor -= dt;
        continue;
      }
      delete machine.disabledFor;
      const resource = recipe.outputResource;
      const stock = state.storage[resource] ?? 0;
      const batchRemaining = controlled ? machine.batchRemaining ?? 0 : 0;
      const needed = batchRemaining || (machine.paused === true ? 0
        : controlled ? this.getStockTarget(state, recipe.id) - stock : Infinity);
      if (needed <= 0) continue;

      const blueprint = BLUEPRINTS_DEF.find(bp => bp.id === recipe.id)!;
      const cx = blueprint.x + blueprint.w / 2;
      const cy = blueprint.y + blueprint.h / 2;
      if (!remote && Math.hypot(player.x - cx, player.y - cy) >= 95) continue;
      const inputs = recipe.id === 'gearWorkshop' && state.research.materialRecovery
        ? RECLAIMED_GEAR_INPUTS : recipe.inputs;
      if (!this.inventorySystem.canAfford(state, player, inputs)) continue;

      machine.progress += recipe.baseRate * stats.stationSpeedMult * equipmentEfficiency(state, recipe.id) * dt;
      if (machine.progress < 1 || !this.inventorySystem.spendCost(state, player, inputs)) continue;

      machine.progress = 0;
      const bonus = needed >= 2 && Math.random() < stats.doubleYieldChance;
      const output = bonus ? 2 : 1;
      state.storage[resource] = stock + output;
      if (batchRemaining > 0) {
        const remaining = batchRemaining - output;
        if (remaining > 0) machine.batchRemaining = remaining;
        else delete machine.batchRemaining;
      }

      this.eventBus.emit('fx:floatingText', {
        x: cx,
        y: blueprint.y - 12,
        text: `+${output} ${recipe.floatText}${bonus ? ' ★' : ''}`,
        color: recipe.floatColor
      });
      this.eventBus.emit('fx:burst', { x: cx, y: cy, color: recipe.burstColor, count: recipe.burstCount });
    }
  }
}
