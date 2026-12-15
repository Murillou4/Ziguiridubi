import { drawFlightWing, flightPose, type BirdKind, type WingMotion } from './bird-flight.ts';
import { paint as shape } from './illustration.ts';
import { paintValleyBird } from './valley-birds.ts';
import { clamp } from '../core/MathUtils.ts';
import type { FaunaAgent } from './world-terrain.ts';

type Context = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#353b33';
function oval(ctx: Context, x: number, y: number, rx: number, ry: number, color: string, outline = false): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) ctx.stroke();
}

function eye(ctx: Context, x: number, y: number, radius = 0.91): void {
  oval(ctx, x, y, radius, radius, '#252b27');
  oval(ctx, x + radius * 0.24, y - radius * 0.33, radius * 0.29, radius * 0.29, '#fff5d9');
}

interface BirdShape {
  tail: string;
  body: string;
  chest: string;
  beak: string;
  beakColor: string;
  eye: [number, number];
}

const birds: Record<'songbird', BirdShape> = {
  songbird: {
    tail: 'M-4 -5 Q-9 -7 -12 -9 L-10 -5 L-11 -4 L-4 -2Z',
    body: 'M-6 -5 Q-3 -9 1 -8 Q3 -12 7 -11 Q11 -10 10 -6 Q9 -2 5 0 Q0 2 -5 -1 Q-8 -2 -6 -5Z',
    chest: 'M2 -6 Q6 -6 9 -7 Q9 -2 5 0 Q1 1 -2 -1 Q2 -3 2 -6Z',
    beak: 'M9 -8 L13 -7 L9 -5.8Z',
    beakColor: '#c79859',
    eye: [7.4, -8.6]
  }
};

export function drawBird(
  ctx: Context,
  kind: BirdKind,
  color: string,
  accent: string,
  time: number,
  phase: number,
  flying: boolean,
  moving: boolean,
  motion?: WingMotion
): void {
  if (kind !== 'songbird') {
    paintValleyBird(ctx, kind, color, accent, time, phase, flying, moving, motion);
    return;
  }
  const bird = birds[kind];
  const stride = moving && !flying ? Math.sin(time * 18 + phase) * 1.9 : 0;
  const pose = flying ? flightPose(kind, time, phase, motion) : undefined;

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.88;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (pose) {
    ctx.translate(0, pose.lift);
    drawFlightWing(ctx, kind, pose, true, accent, color);
  } else {
    ctx.save();
    ctx.strokeStyle = '#6b5642';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1, -1);
    ctx.lineTo(-2 + stride, 2);
    ctx.lineTo(0.2 + stride, 2);
    ctx.moveTo(2, -1);
    ctx.lineTo(1.4 - stride, 2.4);
    ctx.lineTo(3.6 - stride, 2.4);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(-5, -4);
  ctx.rotate(0.11 * Math.sin(time * 4 + phase) + (pose ? pose.fold * 0.23 : 0));
  ctx.translate(5, 4);
  shape(ctx, bird.tail, accent);
  ctx.restore();
  shape(ctx, bird.body, color);
  shape(ctx, bird.chest, accent, false);
  shape(ctx, 'M2 -8Q6 -12 9 -9L6 -9 3 -6Z', '#ffe7ad', false);
  shape(ctx, 'M4 -5Q6 -4 9 -6L7 -2 3 -1Z', '#d37544', false);

  ctx.save();
  if (pose) {
    drawFlightWing(ctx, kind, pose, false, color, '#f7dfad');
  } else {
    ctx.translate(0.2, -3);
    shape(ctx, 'M0 -1 Q-5 -5 -10 -2 Q-8 1 -5 2 Q0 2 0 -1Z', color);
    shape(ctx, 'M-8 -2 Q-5 -3 -2 -1 Q-5 1 -8 -2Z', accent, false);
  }
  ctx.restore();

  shape(ctx, bird.beak, bird.beakColor);
  if (flying || Math.sin(time * 1.87 + phase) < 0.996) eye(ctx, ...bird.eye, 0.96);
  else shape(ctx, 'M6 -8.5Q7 -8 8 -8.5', '#342c26');
  ctx.restore();
}

export function drawInsect(
  ctx: Context,
  moth: boolean,
  color: string,
  accent: string,
  time: number,
  phase: number,
  flying: boolean
): void {
  const cycle = time * (moth ? 16 : 24) + phase;
  const beat = Math.sin(cycle - 0.22 * Math.cos(cycle));
  const open = flying ? 0.68 + 0.32 * beat : 0.54 + 0.21 * Math.sin(time * 2 + phase);
  ctx.save();
  ctx.rotate(Math.sin(time * 2.7 + phase) * (flying ? 0.16 : 0.04));
  if (flying) ctx.translate(0, Math.cos(cycle) * 0.62);
  ctx.strokeStyle = '#463649';
  ctx.lineWidth = 0.83;
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(open * side, 1);
    ctx.rotate((flying ? Math.cos(cycle - 0.5) : Math.sin(time * 2 + phase)) * 0.096);
    if (moth) shape(ctx, 'M1 0Q7 -3 9 3L6 6Q7 10 10 12Q3 11 3 6L0 3Z', color);
    shape(
      ctx,
      moth
        ? 'M0 -2 Q4 -8 11 -8 Q14 -5 13 -1 Q12 4 7 4 Q5 8 1 4Z'
        : 'M0 -2 Q6 -11 10 -7 Q14 -4 10 0 Q11 5 6 6 Q2 6 0 2Z',
      color
    );
    shape(ctx, moth ? 'M3 -2 Q6 -5 11 -5 L9 -2 L6 1Z' : 'M3 -3 Q8 -8 9 -5 Q10 -3 7 -2Z', accent, false);
    shape(
      ctx,
      moth ? 'M2 -2L9 -7 6 -3 12 -2 5 0Z M3 3L7 5 5 6Z' : 'M1 -1Q6 -2 10 -6L8 -2 3 0 5 5 2 4Z M9 -7L11 -5 10 -3Z',
      '#47354788',
      false
    );
    oval(ctx, moth ? 9 : 7, moth ? -0.2 : 2, moth ? 2.0 : 1.65, moth ? 1.75 : 1.4, '#534365');
    oval(ctx, moth ? 9 : 7, moth ? -0.3 : 1.9, 0.87, 0.84, '#fff1c8');
    oval(ctx, moth ? 10.3 : 8.9, -5.5, 0.7, 0.7, '#fff4ce');
    ctx.restore();
  }
  oval(ctx, 0, -0.25, moth ? 1.7 : 1.21, 4.3, moth ? '#6c586f' : '#473934');
  oval(ctx, 0, -3.7, 1.35, 1.4, '#493c47');
  ctx.beginPath();
  ctx.moveTo(-0.55, -4.6);
  ctx.quadraticCurveTo(-1.5, -6.5, -3, moth ? -6.7 : -7.5);
  ctx.moveTo(0.55, -4.6);
  ctx.quadraticCurveTo(1.5, -6.5, 3, moth ? -6.7 : -7.5);
  ctx.stroke();
  ctx.restore();
}

function drawHare(ctx: Context, color: string, accent: string, phase: number, moving: boolean): void {
  const arc = Math.sin(phase);
  const hop = moving ? arc * arc : 0;
  const launch = moving ? Math.sin(phase * 2) : 0;
  ctx.translate(0, -hop * 5);
  ctx.rotate(-launch * 0.11);
  ctx.scale(1 + hop * 0.11, moving ? 0.88 + hop * 0.15 : 1 + 0.025 * Math.sin(phase * 0.5));
  oval(ctx, -4 - hop * 5, 0, 4 + hop * 1.5, 1.2, '#b78159', true);
  shape(ctx, 'M-7 -2 Q-3 -5 1 -1 L1 1 L-8 1Z', '#987859');
  oval(ctx, -8.5, -4.5, 2.35, 2.4, '#e9d4b5', true);
  shape(ctx, 'M-8 -1 Q-12 -5 -7 -10 Q-4 -13 0 -9 Q2 -8 3 -10 Q6 -12 9 -9 Q12 -7 10 -4 Q8 -2 4 -3 Q2 1 -3 1Z', color);
  ctx.save();
  ctx.translate(4.8, -8.5);
  ctx.rotate(-0.24 - 0.14 * Math.cos(phase * 0.5) - hop * 0.55 + 0.14 * launch);
  shape(ctx, 'M-1 0 Q-4 -6 -2 -11 Q0 -13 1 -9 L2 -1Z', color);
  shape(ctx, 'M1 0 Q0 -9 3 -12 Q5 -13 5 -9 L4 -1Z', color);
  shape(ctx, 'M2.2 -2 Q1.8 -8 3.3 -10 Q4.4 -11 3.8 -8 L3.2 -2Z', accent, false);
  ctx.restore();
  shape(ctx, 'M-6 -1Q-3 -3 1 -5L6 -4Q3 1 -6 0', '#f2debf', false);
  shape(ctx, 'M-9 -4Q-7 -10 -3 -7Q0 -5 -2 -2L-6 0 -8 -1Z', '#bf9068', false);
  shape(ctx, 'M8 -5L13 -6 9 -4 13 -3 7 -4Z', '#e4c899', false);
  oval(ctx, 7, -5.1, 2.6, 1.66, '#ead7b5');
  oval(ctx, 3.4 + hop * 3, -0.6, 2.8, 1.12, '#a98a69', true);
  oval(ctx, 10.25, -6.0, 0.84, 0.65, '#654d47');
  eye(ctx, 7.25, -7.8);
}

function drawHedgehog(ctx: Context, color: string, accent: string, phase: number, moving: boolean): void {
  const step = moving ? Math.sin(phase) * 1.9 : 0;
  oval(ctx, -5 + step, 0, 2, 1.5, '#82644d', true);
  oval(ctx, 4 - step, 0, 2, 1.5, '#82644d', true);
  ctx.translate(0, moving ? -0.62 * Math.abs(step) : -0.24 * Math.sin(phase * 0.23));
  shape(
    ctx,
    'M-13 -2 L-15 -5 L-13 -5 L-15 -8 L-12 -8 L-13 -11 L-10 -10 L-10 -13 L-7 -12 L-6 -15 L-4 -14 Q4 -17 9 -10 L10 -4 Q7 0 1 0 Q-8 2 -13 -2Z',
    color
  );
  shape(ctx, 'M-13 -4 Q-11 -10 -6 -12 L-9 -7 L-5 -10 L-7 -5 L-2 -9 L-4 -4 L1 -7 L0 -3 Q-6 0 -13 -4Z', '#875237', false);
  shape(
    ctx,
    'M-12 -7 L-9 -11 L-10 -7Z M-7 -10 L-4 -14 L-5 -10Z M-2 -10 L1 -14 L0 -10Z M3 -9 L5 -12 L5 -9Z M-8 -4 L-5 -8 L-6 -4Z M-2 -5 L1 -9 L0 -5Z',
    '#e1b47e',
    false
  );
  ctx.rotate(moving ? step * 0.024 : Math.sin(phase * 0.46) * 0.08);
  shape(ctx, 'M1 -3 Q4 -7 5 -10 Q7 -12 10 -9 Q11 -6 16 -5 Q16 -2 12 -2 Q6 2 1 -3Z', accent);
  oval(ctx, 5.8, -9.7, 2.1, 2.5, '#b08464', true);
  oval(ctx, 5.8, -9.6, 1.2, 1.55, '#73483b');
  oval(ctx, 9, -4.4, 1.9, 0.96, '#dc8e64');
  eye(ctx, 10.5, -7.1, 1.15);
  oval(ctx, 15.7, -4.8 + 0.37 * Math.sin(phase), 1.6, 1.25, '#443932');
}

export function drawAnimalShadow(ctx: Context, animal: FaunaAgent): void {
  const scale = clamp(1 - animal.z / 95, 0.42, 1) * animal.species.scale;
  const width = animal.species.locomotion === 'soar' ? 9 : 6;
  const hop = animal.species.id === 'hill_hare' && animal.behavior === 'walk' ? Math.sin(animal.phase * 7.5) ** 2 : 0;
  oval(ctx, animal.x, animal.y + 2, width * scale * (1.14 - 0.32 * hop), 2.4 * scale, 'rgba(24, 37, 27, .24)');
}

export function drawAnimal(ctx: Context, animal: FaunaAgent, time: number): void {
  const species = animal.species;
  const flying = animal.behavior === 'fly' || animal.z > 6;
  const moving = animal.behavior !== 'rest';
  const direction = Math.cos(animal.heading);
  const heading = direction >= 0 ? 1 : -1;
  const bird = animal.bird;
  ctx.save();
  ctx.translate(animal.x, animal.y - animal.z);
  if (bird) {
    const owl = bird.kind === 'owl';
    const profile = flying ? 0.34 + 0.66 * Math.min(1, Math.abs(direction) * 1.8) : 1;
    ctx.scale(species.scale * (owl ? 1 : heading * profile), species.scale);
    ctx.rotate(owl ? bird.bank * 0.17 + bird.pitch * 0.4 : bird.pitch);
    drawBird(ctx, bird.kind, animal.color, species.accentColor, time, animal.phase, flying, false, bird);
    ctx.restore();
    return;
  }
  ctx.scale(heading * species.scale, species.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.88;
  if (species.glowColor && species.id === 'crystal_moth') {
    ctx.save();
    ctx.globalAlpha *= 0.15;
    oval(ctx, 0, -1, 10, 8, species.glowColor);
    ctx.restore();
  }
  switch (species.id) {
    case 'meadow_butterfly':
    case 'crystal_moth':
      drawInsect(ctx, species.id === 'crystal_moth', animal.color, species.accentColor, time, animal.phase, flying);
      break;
    case 'hill_hare':
      drawHare(ctx, animal.color, species.accentColor, animal.phase * 7.5, moving);
      break;
    case 'copper_hedgehog':
      drawHedgehog(ctx, animal.color, species.accentColor, time * 15 + animal.phase, moving);
      break;
  }
  ctx.restore();
}
