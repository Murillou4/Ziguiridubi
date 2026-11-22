import { AirshipRoute, CostMap, DerivedStats, GameState, PlayerState, ResourceId, RiskyFlight } from '../domain/types.ts';
import { AIRSHIP_HAZARDS, AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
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
    return state.droneFleet.technology >= 2 && explorer.owned && !explorer.active && !state.airship.activeRouteId;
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
      !state.airship.activeRouteId &&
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
    const duration = this.getDuration(route, stats, risky);
    const flight: RiskyFlight | undefined = risky ? {
      hazard: this.random() < .5 ? 'storm' : 'flock',
      failed: this.random() * 100 < this.getRisk(state, route, escorted),
      escorted,
      cargo: { ...cargo }
    } : undefined;

    state.airship = {
      activeRouteId: route.id,
      elapsed: 0,
      duration,
      completed: false,
      ...(flight ? { risky: flight } : {})
    };

    this.eventBus.emit('sound:horn');
    this.eventBus.emit('ui:toast', {
      message: `🎈 Dirigível decolou rumo à ${route.name} (${duration}s)!`
    });
    this.eventBus.emit('save:request', { silent: false });
    this.eventBus.emit('ui:hud');

    return true;
  }

  update(state: GameState, dt: number): { justCompleted: boolean } {
    if (state.airship.activeRouteId && !state.airship.completed) {
      const halfway = state.airship.duration / 2;
      const wasApproaching = state.airship.elapsed < halfway;
      state.airship.elapsed += dt;
      if (state.airship.risky && wasApproaching && state.airship.elapsed >= halfway) {
        const flight = state.airship.risky;
        this.eventBus.emit('ui:toast', { message: `${AIRSHIP_HAZARDS[flight.hazard]}${flight.escorted ? ' · Explorador em escolta.' : ' · Dirigível em manobra.'}` });
      }
      if (state.airship.elapsed >= state.airship.duration) {
        state.airship.elapsed = state.airship.duration;
        state.airship.completed = true;

        this.eventBus.emit('sound:horn');
        this.eventBus.emit('ui:toast', {
          message: state.airship.risky?.failed
            ? 'O dirigível voltou com a carga recuperada. Recolha no Cais.'
            : '🎈 O Dirigível retornou ao Cais com recompensas!'
        });
        this.eventBus.emit('save:request', { silent: true });
        return { justCompleted: true };
      }
    }
    return { justCompleted: false };
  }

  collectRewards(state: GameState, stats: DerivedStats): boolean {
    const air = state.airship;
    if (!air.activeRouteId || !air.completed) return false;

    const route = this.routes.find(r => r.id === air.activeRouteId);
    const failed = air.risky?.failed === true;
    if (route) {
      const rewards = failed ? this.getSalvage(air.risky!.cargo) : this.getRouteRewards(state, route, Boolean(air.risky));
      for (const [res, amt] of Object.entries(rewards) as [ResourceId, number][]) {
        const finalAmt = res === 'coins' && !failed ? Math.round(amt * stats.airshipRewardMult) : amt;
        state.storage[res] = (state.storage[res] || 0) + finalAmt;
      }
    }

    state.airship = {
      activeRouteId: null,
      elapsed: 0,
      duration: 0,
      completed: false
    };

    if (route && !failed) this.eventBus.emit('airship:claimed', { state, routeId: route.id });
    this.eventBus.emit('sound:upgrade');
    this.eventBus.emit('ui:toast', {
      message: failed ? 'Carga recuperada e descarregada no Cais.' : '🎉 Expedição concluída! Recompensas descarregadas no Cais.'
    });
    const advanced = !failed && route?.id === 'celestial_citadel' && this.progressionSystem.advancePhase(state, 6);
    if (!advanced) {
      this.eventBus.emit('save:request', { silent: false });
      this.eventBus.emit('ui:refresh');
    }

    return true;
  }
}
