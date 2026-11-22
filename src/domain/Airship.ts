import { AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import type { AirshipState, CostMap, ResourceId, RiskyFlight } from './types.ts';

export function normalizeAirship(raw: unknown): AirshipState {
  const empty: AirshipState = { activeRouteId: null, elapsed: 0, duration: 0, completed: false };
  if (!raw || typeof raw !== 'object') return empty;
  const saved = raw as Partial<AirshipState>;
  const route = AIRSHIP_ROUTES.find(item => item.id === saved.activeRouteId);
  if (!route) return empty;
  const duration = typeof saved.duration === 'number' && Number.isFinite(saved.duration) && saved.duration > 0
    ? Math.min(600, saved.duration) : route.duration;
  const elapsed = typeof saved.elapsed === 'number' && Number.isFinite(saved.elapsed)
    ? Math.max(0, Math.min(duration, saved.elapsed)) : 0;
  const completed = saved.completed === true || elapsed >= duration;
  const flight = saved.risky;
  let risky: RiskyFlight | undefined;
  if (flight && route.risky) {
    const cargo: CostMap = {};
    for (const [id, maximum] of Object.entries(route.cost) as [ResourceId, number][]) {
      const paid = flight.cargo?.[id];
      if (typeof paid === 'number' && Number.isSafeInteger(paid) && paid > 0) cargo[id] = Math.min(paid, maximum);
    }
    risky = {
      hazard: flight.hazard === 'flock' ? 'flock' : 'storm',
      failed: flight.failed === true, escorted: flight.escorted === true, cargo
    };
  }
  return { activeRouteId: route.id, elapsed: completed ? duration : elapsed, duration, completed, ...(risky ? { risky } : {}) };
}
