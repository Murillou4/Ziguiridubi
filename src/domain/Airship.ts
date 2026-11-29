import { AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { RESOURCES } from '../config/resources.ts';
import type { AirshipRoute, AirshipState, CostMap, ResourceId, RiskyFlight } from './types.ts';

export const AIRSHIP_QUEUE_LIMIT = 10;
export const AIRSHIP_TURNAROUND_SECONDS = 2;

export function isExplorerReservedForAirship(airship: AirshipState): boolean {
  return Boolean(airship.risky?.escorted || airship.queue?.some(order => order.escorted));
}

export function countStoredFlights(airship: AirshipState): number {
  const warehouse = airship.warehouse;
  return (warehouse ? Object.values(warehouse.successful).reduce((total, count) => total + count, warehouse.recovered) : 0)
    + (airship.activeRouteId && airship.completed ? 1 : 0);
}

function normalizeCargo(raw: CostMap | undefined, route: AirshipRoute): CostMap {
  const cargo: CostMap = {};
  for (const [id, maximum] of Object.entries(route.cost) as [ResourceId, number][]) {
    const paid = raw?.[id];
    if (typeof paid === 'number' && Number.isSafeInteger(paid) && paid > 0) cargo[id] = Math.min(paid, maximum);
  }
  return cargo;
}

function normalizeDuration(duration: unknown, route: AirshipRoute): number {
  return typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? Math.min(600, duration) : route.duration;
}

function positiveCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function normalizeAirship(raw: unknown): AirshipState {
  const empty: AirshipState = { activeRouteId: null, elapsed: 0, duration: 0, completed: false };
  if (!raw || typeof raw !== 'object') return empty;
  const saved = raw as Partial<AirshipState>;
  if (Array.isArray(saved.queue)) {
    const queue = saved.queue.slice(0, AIRSHIP_QUEUE_LIMIT).flatMap(order => {
      const route = AIRSHIP_ROUTES.find(item => item.id === order?.routeId);
      if (!route) return [];
      const risky = Boolean(route.risky && order.risky === true);
      return [{ routeId: route.id, duration: normalizeDuration(order.duration, route), cargo: normalizeCargo(order.cargo, route),
        risky, escorted: risky && order.escorted === true }];
    });
    if (queue.length) empty.queue = queue;
  }
  if (typeof saved.turnaround === 'number' && Number.isFinite(saved.turnaround) && saved.turnaround > 0 && empty.queue) {
    empty.turnaround = Math.min(AIRSHIP_TURNAROUND_SECONDS, saved.turnaround);
  }
  if (saved.warehouse && typeof saved.warehouse === 'object') {
    const resources: CostMap = {};
    const successful: Record<string, number> = {};
    for (const id of Object.keys(RESOURCES) as ResourceId[]) {
      const amount = saved.warehouse.resources?.[id];
      if (positiveCount(amount)) resources[id] = amount;
    }
    for (const route of AIRSHIP_ROUTES) {
      const count = saved.warehouse.successful?.[route.id];
      if (positiveCount(count)) successful[route.id] = count;
    }
    const recovered = positiveCount(saved.warehouse.recovered) ? saved.warehouse.recovered : 0;
    if (recovered || Object.keys(successful).length || Object.keys(resources).length) {
      empty.warehouse = { resources, successful, recovered };
    }
  }
  const route = AIRSHIP_ROUTES.find(item => item.id === saved.activeRouteId);
  if (!route) return { ...empty, completed: !!empty.warehouse && saved.completed === true };
  const duration = normalizeDuration(saved.duration, route);
  const elapsed = typeof saved.elapsed === 'number' && Number.isFinite(saved.elapsed)
    ? Math.max(0, Math.min(duration, saved.elapsed)) : 0;
  const completed = saved.completed === true || elapsed >= duration;
  const flight = saved.risky;
  let risky: RiskyFlight | undefined;
  if (flight && route.risky) {
    risky = {
      hazard: flight.hazard === 'flock' ? 'flock' : 'storm',
      failed: flight.failed === true, escorted: flight.escorted === true, cargo: normalizeCargo(flight.cargo, route)
    };
  }
  return { ...empty, activeRouteId: route.id, elapsed: completed ? duration : elapsed, duration, completed, ...(risky ? { risky } : {}) };
}
