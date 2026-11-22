import { zoneAliases, zoneCoordinates } from '../config/solarTimeZones.ts';
import { clamp } from './MathUtils.ts';

type Coordinates = readonly [latitude: number, longitude: number];

const DAY_MS = 86_400_000;
const RADIANS = Math.PI / 180;

export function localSolarCoordinates(): Coordinates | undefined {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lookup = Object.hasOwn(zoneAliases, zone) ? zoneAliases[zone] : zone;
  return Object.hasOwn(zoneCoordinates, lookup) ? zoneCoordinates[lookup] : undefined;
}

/** Converte a posição do sol para o relógio usado pelos quadros de luz e pela fauna. */
export function solarPaletteHour(date: Date, [latitude, longitude]: Coordinates): number {
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = (Date.UTC(year + 1, 0, 1) - yearStart) / DAY_MS;
  const elapsedDays = (date.getTime() - yearStart) / DAY_MS;
  // Aproximação da NOAA para a equação do tempo e a declinação solar.
  // https://gml.noaa.gov/grad/solcalc/solareqns.PDF
  const yearAngle = 2 * Math.PI * (elapsedDays - .5) / yearLength;
  const equationOfTime = 229.18 * (.000075 + .001868 * Math.cos(yearAngle)
    - .032077 * Math.sin(yearAngle) - .014615 * Math.cos(2 * yearAngle) - .040849 * Math.sin(2 * yearAngle));
  const declination = .006918 - .399912 * Math.cos(yearAngle) + .070257 * Math.sin(yearAngle)
    - .006758 * Math.cos(2 * yearAngle) + .000907 * Math.sin(2 * yearAngle)
    - .002697 * Math.cos(3 * yearAngle) + .00148 * Math.sin(3 * yearAngle);
  const solarMinutes = (elapsedDays % 1) * 1440 + equationOfTime + 4 * longitude;
  const hourAngle = ((solarMinutes % 1440 + 1440) % 1440) / 4 - 180;
  const latitudeRadians = latitude * RADIANS;
  const latitudeTerm = Math.sin(latitudeRadians) * Math.sin(declination);
  const declinationTerm = Math.cos(latitudeRadians) * Math.cos(declination);
  const angleAtElevation = (degrees: number) => Math.acos(clamp(
    (Math.sin(degrees * RADIANS) - latitudeTerm) / declinationTerm, -1, 1
  )) / RADIANS;

  const horizon = angleAtElevation(-.833);
  if (horizon === 0) return 0;
  if (horizon === 180) return 12.5;

  const angle = Math.abs(hourAngle);
  const morning = hourAngle < 0;
  const daylight = Math.max(horizon * .15, angleAtElevation(5));
  const twilight = angleAtElevation(-6);
  if (angle <= daylight) {
    return interpolate(angle, 0, daylight, 12.5, morning ? 7.5 : 17.25);
  }
  if (angle <= horizon) {
    return interpolate(angle, daylight, horizon, morning ? 7.5 : 17.25, morning ? 6 : 18.25);
  }
  if (angle < twilight) {
    return interpolate(angle, horizon, twilight, morning ? 6 : 18.25, morning ? 5 : 20.25);
  }
  return interpolate(angle, twilight, 180, morning ? 5 : 20.25, morning ? 0 : 24);
}

function interpolate(value: number, start: number, end: number, from: number, to: number): number {
  if (start === end) return to;
  return from + (to - from) * (value - start) / (end - start);
}
