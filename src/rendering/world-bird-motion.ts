import type { FaunaSpeciesId } from '../config/world.ts';
import { clamp, lerp, normalizeAngle } from '../core/MathUtils.ts';
import { createSeededRandom, type RandomSource } from '../core/Random.ts';
import type { IslandDef } from '../domain/types.ts';
import { birdWingRate, type BirdKind, type WingMotion } from './bird-flight.ts';
import type { FaunaAgent, FocusPoint } from './world-terrain.ts';

const TAU = Math.PI * 2;
const profiles = {
  songbird: { turn: 2.8, leg: [.45, 1.05], flap: [.32, .74], glide: [.10, .25], airtime: 1.4, altitude: .34, alert: 62 },
  swift:    { turn: 2.6, leg: [.55, 1.45], flap: [.42, .95], glide: [.20, .55], airtime: Infinity, altitude: .42, alert: 70 },
  gull:     { turn: 1.5, leg: [1.8, 4.4], flap: [.60, 1.30], glide: [1.10, 3.20], airtime: 3.0, altitude: .48, alert: 82 },
  owl:      { turn: 1.8, leg: [1.1, 2.6], flap: [.65, 1.55], glide: [.45, 1.55], airtime: 2.0, altitude: .31, alert: 90 }
} as const;

type AmbientBird = Exclude<BirdKind, 'crow'>;
const speciesBirds: Partial<Record<FaunaSpeciesId, AmbientBird>> = {
  valley_songbird: 'songbird',
  breeze_swift: 'swift',
  wind_gull: 'gull',
  ether_owl: 'owl'
};

type GroundAction = 'watch' | 'peck' | 'hop';

export interface BirdMotion extends WingMotion {
  kind: AmbientBird;
  rng: RandomSource;
  speed: number;
  pace: number;
  frequency: number;
  alertRadius: number;
  headingGoal: number;
  legTimer: number;
  flapTimer: number;
  flapping: boolean;
  airTime: number;
  landing: FocusPoint | undefined;
  groundAction: GroundAction;
  groundDuration: number;
  pitch: number;
}

function range(rng: RandomSource, [low, high]: readonly [number, number]): number {
  return lerp(low, high, rng());
}

export function createBirdMotion(agent: FaunaAgent, seed: number): BirdMotion | undefined {
  const kind = speciesBirds[agent.species.id];
  if (!kind) return undefined;
  const rng = createSeededRandom(seed);
  const profile = profiles[kind];
  const pace = range(rng, [.81, 1.17]);
  return {
    kind, rng, pace,
    frequency: birdWingRate(kind) * range(rng, [.84, 1.18]),
    alertRadius: profile.alert * range(rng, [.78, 1.22]),
    speed: agent.behavior === 'fly' ? agent.species.speed * pace : 0,
    headingGoal: agent.heading,
    legTimer: 0,
    flapTimer: range(rng, profile.flap),
    flapping: agent.behavior === 'fly' && rng() > .4,
    airTime: agent.stateTimer * profile.airtime,
    landing: undefined,
    groundAction: 'watch',
    groundDuration: agent.stateTimer,
    beat: rng() * TAU,
    effort: 0,
    bank: 0,
    pitch: 0
  };
}

function startFlight(agent: FaunaAgent, bird: BirdMotion, heading: number): void {
  if (agent.behavior !== 'fly') agent.heading = heading;
  agent.behavior = 'fly';
  bird.landing = undefined;
  bird.headingGoal = heading;
  bird.legTimer = range(bird.rng, profiles[bird.kind].leg);
  bird.airTime = range(bird.rng, agent.species.moveDuration) * profiles[bird.kind].airtime;
  bird.flapping = true;
  bird.flapTimer = range(bird.rng, [.60, .95]);
  agent.targetZ = agent.species.cruiseAltitude;
}

function distanceTo(point: FocusPoint | undefined, x: number, y: number): number {
  return point ? Math.hypot(x - point.x, y - point.y) : Infinity;
}

function updateWings(bird: BirdMotion, dt: number, powered: boolean): void {
  const profile = profiles[bird.kind];
  bird.flapTimer -= dt;
  if (bird.flapTimer <= 0) {
    bird.flapping = powered || !bird.flapping;
    bird.flapTimer = range(bird.rng, bird.flapping ? profile.flap : profile.glide);
  }
  const effort = powered ? 1 : bird.flapping ? .82 : .03;
  bird.effort = lerp(bird.effort, effort, 1 - Math.exp(-dt * 10));
  bird.beat = (bird.beat + TAU * bird.frequency * (.85 + bird.effort * .23) * dt) % TAU;
}

export function updateShelterBirdWings(agent: FaunaAgent, bird: BirdMotion, dt: number): void {
  bird.landing = undefined;
  bird.legTimer = 0;
  bird.airTime = Math.max(bird.airTime, profiles[bird.kind].airtime * 1.5);
  bird.speed = agent.species.speed;
  bird.bank = 0;
  bird.pitch = lerp(bird.pitch, -.11, 1 - Math.exp(-dt * 5));
  updateWings(bird, dt, true);
}

export function updateWorldBird(
  island: IslandDef, agent: FaunaAgent, bird: BirdMotion, dt: number,
  focus: FocusPoint | undefined, canLand: (x: number, y: number) => boolean
): void {
  const sp = agent.species;
  const profile = profiles[bird.kind];
  const rng = bird.rng;
  const departing = agent.targetAlpha < .15 && agent.alpha > .02;
  const playerDistance = distanceTo(focus, agent.x, agent.y);
  const ease = 1 - Math.exp(-dt * 5);
  const halfWidth = island.w / 2 - 28;
  const halfHeight = island.h / 2 - 28;

  if (agent.behavior !== 'fly') {
    agent.stateTimer -= dt;
    bird.bank = lerp(bird.bank, 0, ease);
    if (departing || playerDistance < bird.alertRadius) {
      const heading = focus && playerDistance < bird.alertRadius
        ? Math.atan2(agent.y - focus.y, agent.x - focus.x) + range(rng, [-.48, .48])
        : agent.heading;
      startFlight(agent, bird, heading);
      return;
    }
    if (agent.stateTimer <= 0) {
      const action = rng();
      if (action < .23 || bird.kind === 'swift') {
        startFlight(agent, bird, agent.heading + range(rng, [-1.0, 1.0]));
        return;
      }
      bird.groundAction = action < .49 ? 'peck' : action < .72 ? 'hop' : 'watch';
      bird.groundDuration = bird.groundAction === 'watch' ? range(rng, sp.restDuration)
        : bird.groundAction === 'peck' ? range(rng, [.26, .43]) : range(rng, [.23, .37]);
      agent.stateTimer = bird.groundDuration;
      bird.headingGoal = agent.heading + range(rng, [-1.6, 1.6]);
    }

    const progress = 1 - clamp(agent.stateTimer / bird.groundDuration, 0, 1);
    const arc = Math.sin(Math.PI * progress);
    agent.heading = normalizeAngle(agent.heading + clamp(normalizeAngle(bird.headingGoal - agent.heading), -7 * dt, 7 * dt));
    bird.pitch = lerp(bird.pitch, bird.groundAction === 'peck' ? .42 * arc : 0, ease);
    agent.z = 0;
    if (bird.groundAction === 'hop') {
      const x = agent.x + Math.cos(agent.heading) * 26 * dt;
      const y = agent.y + Math.sin(agent.heading) * 26 * dt;
      if (Math.abs(x - island.x) < halfWidth && Math.abs(y - island.y) < halfHeight && canLand(x, y)) {
        agent.x = x;
        agent.y = y;
        agent.z = 4.5 * arc;
      }
    }
    return;
  }

  if (bird.landing && (bird.airTime <= 0 || departing
    || distanceTo(focus, bird.landing.x, bird.landing.y) < bird.alertRadius + 18
    || !canLand(bird.landing.x, bird.landing.y))) {
    startFlight(agent, bird, agent.heading);
  }
  bird.airTime -= dt;
  bird.legTimer -= dt;
  if (!bird.landing && bird.legTimer <= 0) {
    bird.legTimer = range(rng, profile.leg);
    bird.headingGoal = agent.heading + range(rng, [-1.38, 1.38]);
    agent.targetZ = sp.cruiseAltitude * range(rng, [1 - profile.altitude, 1 + profile.altitude]);

    if (!departing && bird.airTime <= 0) {
      const approach = agent.heading + range(rng, [-.55, .55]);
      const length = range(rng, [70, 138]);
      const x = clamp(agent.x + Math.cos(approach) * length, island.x - halfWidth + 22, island.x + halfWidth - 22);
      const y = clamp(agent.y + Math.sin(approach) * length, island.y - halfHeight + 22, island.y + halfHeight - 22);
      if (canLand(x, y) && distanceTo(focus, x, y) > bird.alertRadius + 28) {
        bird.landing = { x, y };
        bird.airTime = 4.5;
      }
    }
  }

  let desiredHeading = bird.headingGoal;
  let targetSpeed = sp.speed * bird.pace * (.88 + .22 * bird.effort);
  let targetAltitude = agent.targetZ - (bird.flapping ? 0 : sp.cruiseAltitude * .14);
  let turnRate: number = profile.turn;

  if (bird.landing) {
    const { x, y } = bird.landing;
    const distance = distanceTo(bird.landing, agent.x, agent.y);
    desiredHeading = Math.atan2(y - agent.y, x - agent.x);
    turnRate = lerp(profile.turn, 6, clamp(1 - distance / 80, 0, 1));
    targetSpeed = Math.min(targetSpeed * .85, distance * 2.6)
      * clamp(1 - Math.abs(normalizeAngle(desiredHeading - agent.heading)) / 2, .12, 1);
    targetAltitude = Math.min(agent.targetZ, distance * .43);
    if (distance < 5 && agent.z < 3) {
      agent.behavior = 'rest';
      agent.z = 0;
      agent.stateTimer = range(rng, sp.restDuration);
      bird.groundAction = 'watch';
      bird.groundDuration = agent.stateTimer;
      bird.headingGoal = agent.heading;
      bird.speed = 0;
      bird.landing = undefined;
      return;
    }
  } else {
    // Olha adiante para começar a curva antes de alcançar a borda da ilha.
    const lookAhead = Math.max(58, bird.speed / profile.turn + 44);
    const dx = agent.x - island.x;
    const dy = agent.y - island.y;
    const currentEdge = Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfHeight);
    const projectedX = dx + Math.cos(desiredHeading) * lookAhead;
    const projectedY = dy + Math.sin(desiredHeading) * lookAhead;
    const projectedEdge = Math.max(Math.abs(projectedX) / halfWidth, Math.abs(projectedY) / halfHeight);
    const returnToIsland = clamp(Math.max((projectedEdge - .84) * 3.4, (currentEdge - .65) * 4.6), 0, 1);
    if (returnToIsland > 0) {
      const inward = Math.atan2(-dy, -dx);
      desiredHeading += normalizeAngle(inward - desiredHeading) * returnToIsland;
      targetSpeed *= 1 - returnToIsland * .26;
    }
    if (departing) targetAltitude = sp.cruiseAltitude + 28 * (1 - agent.alpha);
  }

  const turn = clamp(normalizeAngle(desiredHeading - agent.heading) * 3, -turnRate, turnRate);
  agent.heading = normalizeAngle(agent.heading + turn * dt);
  bird.speed = lerp(bird.speed, targetSpeed, ease);
  const travel = bird.landing ? Math.min(bird.speed * dt, distanceTo(bird.landing, agent.x, agent.y)) : bird.speed * dt;
  agent.x += Math.cos(agent.heading) * travel;
  agent.y += Math.sin(agent.heading) * travel;
  const climb = clamp((targetAltitude - agent.z) * 2.2, -42, 56);
  agent.z = Math.max(0, agent.z + climb * dt);
  bird.bank = lerp(bird.bank, clamp(turn / profile.turn, -1, 1), ease);
  bird.pitch = lerp(bird.pitch, -climb * .0055, ease);
  updateWings(bird, dt, !bird.landing && (agent.z < 12 || climb > 24));
}
