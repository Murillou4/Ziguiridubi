import { AirshipOrder, AirshipRoute, CostMap, DerivedStats, GameState, PlayerState, ResourceId, RiskyFlight } from '../domain/types.ts';
import { AIRSHIP_HAZARDS, AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { AIRSHIP_QUEUE_LIMIT, AIRSHIP_TURNAROUND_SECONDS, isExplorerReservedForAirship } from '../domain/Airship.ts';
import { getDerivedStats } from '../domain/Stats.ts';
import { InventorySystem } from './InventorySystem.ts';
import { EventBus } from '../core/EventBus.ts';
import type { RandomSource } from '../core/Random.ts';
import { ProgressionSystem } from './ProgressionSystem.ts';

export class AirshipSystem {
  public routes = AIRSHIP_ROUTES;

  constructor(
    private inventorySystem: InventorySystem,
    private eventBus: EventBus,
    private progressionSystem: ProgressionSystem,
    private random: RandomSource = Math.random
  ) {}

  getRouteCost(state: GameState, route: AirshipRoute): CostMap {
    const discount = route.researchedCost;
    return discount && state.research[discount.research] ? { ...route.cost, ...discount.overrides } : route.cost;
  }

  getRouteRewards(state: GameState, route: AirshipRoute, risky = false): CostMap {
    const rewards = { ...route.rewards };
    if (route.id === 'merchant_league' && state.builds.tradingPost?.built) rewards.blueprints = (rewards.blueprints ?? 0) + 2;
    if (risky && route.risky) {
      for (const [id, amount] of Object.entries(route.risky.bonus) as [ResourceId, number][]) {
        rewards[id] = (rewards[id] ?? 0) + amount;
      }
    }
    return rewards;
  }

  getRisk(state: GameState, route: AirshipRoute, escort: boolean): number {
    if (!route.risky) return 0;
    const cycleThreat = Math.min(5, state.cycle) * 2;
    return Math.max(5, route.risky.failure + cycleThreat - (escort ? 16 : 0));
  }

  canEscort(state: GameState): boolean {
    const explorer = state.droneFleet.explorer;
    return state.droneFleet.technology >= 2 && explorer.owned && !explorer.active && !isExplorerReservedForAirship(state.airship);
  }

  getDuration(route: AirshipRoute, stats: DerivedStats, risky = false): number {
    return Math.max(10, Math.round(route.duration * (risky ? 1.15 : 1) / stats.airshipSpeedMult));
  }

  getSalvage(cargo: CostMap): CostMap {
    return Object.fromEntries(Object.entries(cargo)
      .map(([id, amount]) => [id, Math.floor(amount / 2)] as const).filter(([, amount]) => amount > 0));
  }

  canLaunchRoute(state: GameState, player: PlayerState, route: AirshipRoute): boolean {
    return Boolean(state.builds.airshipDock?.built) &&
      (state.airship.queue?.length ?? 0) < AIRSHIP_QUEUE_LIMIT &&
      state.phase >= (route.minPhase ?? 1) &&
      state.merchant.reputation >= (route.minReputation ?? 0) &&
      this.inventorySystem.canAfford(state, player, this.getRouteCost(state, route));
  }

  launchRoute(
    state: GameState,
    player: PlayerState,
    routeId: string,
    stats: DerivedStats,
    risky = false,
    escorted = false
  ): boolean {
    const route = this.routes.find(r => r.id === routeId);
    if (!route || !this.canLaunchRoute(state, player, route) || (risky && !route.risky) ||
        (escorted && (!risky || !this.canEscort(state)))) {
      return false;
    }

    const cargo = this.getRouteCost(state, route);
    if (!this.inventorySystem.spendCost(state, player, cargo)) return false;
    const order = { routeId, duration: this.getDuration(route, stats, risky), cargo: { ...cargo }, risky, escorted };
    const air = state.airship;
    if (air.activeRouteId || air.queue?.length) {
      (air.queue ??= []).push(order);
      this.eventBus.emit('ui:toast', { message: `${route.name} entrou na fila de expedições.` });
    } else {
      this.depart(state, order, route);
    }
    this.eventBus.emit('save:request', { silent: false });
    this.eventBus.emit('ui:hud');
    return true;
  }

  cancelOrder(state: GameState, index: number): boolean {
    const air = state.airship;
    const queue = air.queue;
    if (!queue || !Number.isInteger(index) || index < 0 || index >= queue.length) return false;
    const [order] = queue.splice(index, 1);
    this.deposit(state.storage, order.cargo);
    if (queue.length === 0) {
      delete air.queue;
      delete air.turnaround;
    }
    this.eventBus.emit('save:request', { silent: false });
    this.eventBus.emit('ui:hud');
    return true;
  }

  private depart(state: GameState, order: AirshipOrder, route: AirshipRoute): void {
    const { duration, risky, escorted, cargo } = order;
    const flight: RiskyFlight | undefined = risky ? {
      hazard: this.random() < .5 ? 'storm' : 'flock',
      failed: this.random() * 100 < this.getRisk(state, route, escorted),
      escorted,
      cargo: { ...cargo }
    } : undefined;

    Object.assign(state.airship, {
      activeRouteId: route.id,
      elapsed: 0,
      duration,
      completed: false
    });
    if (flight) state.airship.risky = flight;
    else delete state.airship.risky;

    this.eventBus.emit('sound:horn');
    this.eventBus.emit('ui:toast', {
      message: `🎈 Dirigível decolou rumo à ${route.name} (${duration}s)!`
    });
  }

  update(state: GameState, dt: number): { justCompleted: boolean } {
    const air = state.airship;
    let justCompleted = false;
    while (air.activeRouteId || air.queue?.length) {
      if (!air.activeRouteId) {
        const turnaround = air.turnaround ?? 0;
        if (dt < turnaround) {
          air.turnaround = turnaround - dt;
          break;
        }
        dt -= turnaround;
        delete air.turnaround;
        const order = air.queue!.shift()!;
        if (!air.queue!.length) delete air.queue;
        const route = this.routes.find(item => item.id === order.routeId);
        if (!route) continue;
        this.depart(state, order, route);
        this.eventBus.emit('save:request', { silent: true });
      }

      const halfway = air.duration / 2;
      const wasApproaching = air.elapsed < halfway;
      const advance = Math.min(dt, Math.max(0, air.duration - air.elapsed));
      air.elapsed += advance;
      dt -= advance;
      if (air.risky && !air.completed && wasApproaching && air.elapsed >= halfway) {
        const flight = air.risky;
        this.eventBus.emit('ui:toast', { message: `${AIRSHIP_HAZARDS[flight.hazard]}${flight.escorted ? ' · Explorador em escolta.' : ' · Dirigível em manobra.'}` });
      }
      if (!air.completed && air.elapsed < air.duration) break;

      const failed = air.risky?.failed;
      this.unloadFlight(state, getDerivedStats(state));
      justCompleted = true;
      this.eventBus.emit('sound:horn');
      this.eventBus.emit('ui:toast', { message: failed
        ? 'Carga recuperada guardada no armazém do cais.'
        : 'O dirigível voltou. Recompensas guardadas no armazém do cais.' });
      this.eventBus.emit('save:request', { silent: true });
    }
    return { justCompleted };
  }

  private deposit(storage: CostMap, cargo: CostMap): void {
    for (const [id, amount] of Object.entries(cargo) as [ResourceId, number][]) {
      storage[id] = (storage[id] ?? 0) + amount;
    }
  }

  private unloadFlight(state: GameState, stats: DerivedStats): void {
    const air = state.airship;
    const route = this.routes.find(r => r.id === air.activeRouteId);
    const failed = air.risky?.failed === true;
    if (route) {
      const warehouse = air.warehouse ??= { resources: {}, successful: {}, recovered: 0 };
      const rewards = failed ? this.getSalvage(air.risky!.cargo) : this.getRouteRewards(state, route, Boolean(air.risky));
      if (!failed && rewards.coins) rewards.coins = Math.round(rewards.coins * stats.airshipRewardMult);
      this.deposit(warehouse.resources, rewards);
      if (failed) warehouse.recovered++;
      else warehouse.successful[route.id] = (warehouse.successful[route.id] ?? 0) + 1;
    }
    Object.assign(air, { activeRouteId: null, elapsed: 0, duration: 0, completed: true });
    delete air.risky;
    if (air.queue?.length) air.turnaround = AIRSHIP_TURNAROUND_SECONDS;
  }

  collectRewards(state: GameState, stats: DerivedStats): boolean {
    const air = state.airship;
    if (air.activeRouteId && air.completed) this.unloadFlight(state, stats);
    const warehouse = air.warehouse;
    if (!warehouse) return false;

    this.deposit(state.storage, warehouse.resources);
    delete air.warehouse;
    air.completed = false;

    for (const [routeId, count] of Object.entries(warehouse.successful)) {
      this.eventBus.emit('airship:claimed', { state, routeId, count });
    }
    this.eventBus.emit('sound:upgrade');
    this.eventBus.emit('ui:toast', {
      message: 'Carga do cais transferida para o armazém principal.'
    });
    const advanced = warehouse.successful.celestial_citadel && this.progressionSystem.advancePhase(state, 6);
    if (!advanced) {
      this.eventBus.emit('save:request', { silent: false });
      this.eventBus.emit('ui:refresh');
    }

    return true;
  }
}
