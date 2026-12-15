import { describe, expect, it } from 'vitest';
import { AIRSHIP_DOCK_POSITION } from '../../src/config/buildings.ts';
import { ISLANDS_DEF } from '../../src/config/world.ts';
import type { AirshipState } from '../../src/domain/types.ts';
import { getAirshipFlightPose } from '../../src/rendering/airship-flight.ts';

const flight: AirshipState = {
  activeRouteId: 'cloud_village', elapsed: 0, duration: 30, completed: false
};

describe('getAirshipFlightPose', () => {
  it('starts at the dock and crosses the coast while still visible', () => {
    expect(getAirshipFlightPose(flight)).toEqual({ x: 0, y: 0, scale: 1, opacity: 1 });
    const pose = getAirshipFlightPose({ ...flight, elapsed: 3 });
    const hub = ISLANDS_DEF.find(island => island.id === 'hub')!;
    expect(pose?.opacity).toBeGreaterThan(.5);
    expect(AIRSHIP_DOCK_POSITION.y - 28 + pose!.y - 55 * pose!.scale).toBeGreaterThan(hub.y + hub.h / 2);
  });

  it('gains height before crossing the shore and retraces the curve during arrival', () => {
    const ascent = getAirshipFlightPose({ ...flight, elapsed: 1 })!;
    expect(ascent.y).toBeLessThan(0);
    for (const fraction of [.25, .5, .75, .95]) {
      const departure = getAirshipFlightPose({ ...flight, elapsed: 4 * fraction })!;
      const arrival = getAirshipFlightPose({ ...flight, elapsed: flight.duration - 5 * fraction })!;
      expect(arrival.x).toBeCloseTo(departure.x);
      expect(arrival.y).toBeCloseTo(departure.y);
      expect(arrival.opacity).toBeCloseTo(departure.opacity);
    }
  });

  it.each([30, 2])('stays outside the scene midflight on a %ss route', duration => {
    expect(getAirshipFlightPose({ ...flight, duration, elapsed: duration / 2 })).toBeNull();
  });

  it('returns from open sky and reaches the dock at the end of the timer', () => {
    const arriving = getAirshipFlightPose({ ...flight, elapsed: 26 });
    const landing = getAirshipFlightPose({ ...flight, elapsed: 29.9 });
    expect(arriving?.opacity).toBeGreaterThan(0);
    expect(arriving?.opacity).toBeLessThan(1);
    expect(landing?.x).toBeLessThan(1);
    expect(landing?.opacity).toBe(1);
    expect(getAirshipFlightPose({ ...flight, elapsed: 30, completed: true })).toBeNull();
  });
});
