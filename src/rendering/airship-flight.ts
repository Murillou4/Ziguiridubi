import type { AirshipState } from '../domain/types.ts';

export interface AirshipFlightPose {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

function smoothStep(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

export function getAirshipFlightPose(airship: AirshipState): AirshipFlightPose | null {
  if (!airship.activeRouteId || airship.completed || airship.duration <= 0) return null;

  const departureTime = Math.min(4, airship.duration * .22);
  const arrivalTime = Math.min(5, airship.duration * .26);
  const elapsed = Math.max(0, airship.elapsed);
  const remaining = Math.max(0, airship.duration - elapsed);
  let progress: number;

  if (elapsed < departureTime) progress = elapsed / departureTime;
  else if (remaining < arrivalTime) progress = remaining / arrivalTime;
  else return null;

  const distance = smoothStep(progress);
  const fade = Math.max(0, (distance - .8) / .2);
  return {
    x: 360 * distance,
    y: 480 * distance - 174 * Math.sin(Math.PI * distance) - 16 * Math.sin(Math.PI * 2 * distance),
    scale: 1 - .28 * distance,
    opacity: 1 - smoothStep(fade)
  };
}
