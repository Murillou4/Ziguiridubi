import { GOLEM_FRAGMENT_SECONDS, GOLEM_REBUILD_SECONDS } from '../config/combat.ts';
import type { EnemyEntity } from '../gameplay/CombatSystem.ts';
import { paint, glint } from './illustration.ts';

interface GolemRebuild {
  progress: number;
  offsets: readonly { x: number; y: number }[];
  reducedMotion: boolean;
}

function pieceProgress(progress: number, index: number): number {
  return Math.min(1, Math.max(0, (progress - index * .18) / .36));
}

export function drawSlateGolem(
  ctx: CanvasRenderingContext2D, time: number, moving: boolean, windup: number, hit: boolean, rebuild?: GolemRebuild
): void {
  const beginPiece = (index: number, x: number, y: number): boolean => {
    const progress = rebuild ? pieceProgress(rebuild.progress, index) : 1;
    if (progress === 0) return false;
    ctx.save();
    if (rebuild && !rebuild.reducedMotion) {
      const offset = rebuild.offsets[index];
      const travel = 1 - progress * progress * (3 - 2 * progress);
      ctx.translate((offset.x - x) * travel, (offset.y - y) * travel - (12+index*2)*Math.sin(progress * Math.PI) ** 2);
      ctx.rotate((index % 2 ? 1 : -1) * travel * .35);
      ctx.globalAlpha *= Math.min(1, progress * 6);
    }
    return true;
  };
  const rock = hit ? '#f4dcb4' : '#657981';
  const facet = hit ? '#fff2cb' : '#93a4a3';
  const shade = '#43555c';
  const moss = '#819659';
  const step = moving ? Math.sin(time * 7) : 0;
  const slab = (d: string, color: string, outline = true) => paint(ctx, d, color, outline);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#344244';
  ctx.lineWidth = .85;

  if (beginPiece(0, 0, 5)) {
    // The planted foot stays on the ground while the other rolls forward.
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(side * 7 + side * step * 1.7, -Math.max(0, side * step) * 2.3);
      slab('M-4 -2 L2 -4 L5 -1 L4 4 L7 6 L6 8 L-5 9 L-6 7 L-4 3Z', side > 0 ? shade : rock);
      slab('M-5 6 L1 4 L5 5 L2 7 L-5 8Z', facet, false);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.translate(step*.85, (moving ? Math.abs(step)*1.23 : Math.sin(time*2)*.45) + windup**2*2.35);
  ctx.rotate(.027 * step - windup * .09);
  // Far arm, split torso, then the foreground shoulder and fist.
  if (beginPiece(2, 9, -8)) {
    slab('M8 -13 L14 -14 L18 -9 L16 -4 L13 -3 L10 -6Z', shade);
    slab('M14 -5 L19 -6 L21 -1 L19 3 L14 4 L11 1Z', rock);
    ctx.restore();
  }

  if (beginPiece(1, 0, -8)) {
    slab('M-11 -12 L-6 -19 L4 -20 L12 -15 L13 -8 L8 0 L1 3 L-8 0 L-13 -5Z', shade);
    slab('M-10 -12 L-5 -18 L3 -18 L9 -14 L6 -10 L-2 -8Z', facet);
    slab('M-9 -10 L-2 -7 L5 -9 L3 -4 L-1 0 L-8 -3Z', rock);
    slab('M5 -10 L11 -13 L10 -8 L6 -3 L3 -2Z', '#75888b');
    slab('M2 -11 L5 -13 L4 -10 L6 -10 L1 -5 L3 -9 L0 -8Z', '#edaa64', false);
    ctx.restore();
  }

  if (beginPiece(3, 7, -20)) {
    glint(ctx,3,-9,1.8+.55*Math.sin(time*3)+windup*2);
    ctx.translate(.5*Math.sin(time*2),-.6*Math.cos(time*2)-windup);
    // Hooded brow with a warm slit visible under the overhanging slate.
    slab('M-2 -17 L-1 -23 L5 -26 L12 -24 L15 -19 L12 -14 L7 -12 L2 -14Z', shade);
    slab('M0 -21 L5 -25 L12 -23 L15 -20 L8 -20 L3 -18 L-1 -18Z', facet);
    slab('M4 -17 L12 -19 L11 -17 L7 -15Z', '#ffbe67', false);
    slab('M7 -16 L9 -17 L8 -15.6Z', '#fff1c0', false);
    slab('M9 -14 L13 -17 L12 -14 L8 -12 L5 -13Z', rock, false);
    ctx.restore();
  }

  if (beginPiece(2, -9, -8)) {
    ctx.save();
    ctx.translate(-9,-13);
    ctx.rotate(-step*.18+windup*windup*1.12);
    slab('M-6 -2 L1 -5 L5 0 L3 6 L-1 8 L-6 4Z', shade);
    slab('M-7 5 L-2 3 L3 6 L3 12 L0 16 L-6 17 L-10 13 L-10 9Z', rock);
    slab('M-9 9 L-6 6 L-2 5 L1 7 L-4 9 L-8 12Z', facet, false);
    slab('M-9 13 L-6 14 L-3 12 L-4 16 L-7 16Z', shade, false);
    slab('M-10 -2 L-8 -7 L-3 -10 L2 -9 L6 -5 L4 0 L-2 3 L-8 2Z', rock);
    slab('M-10 -2 L-8 -7 L-3 -10 L2 -9 L4 -6 L-3 -5 L-6 -2Z', facet, false);
    slab('M-9 -5 Q-10 -8 -7 -8 Q-7 -10 -4 -10 L-5 -13 L-2 -11 L0 -14 L0 -11 Q4 -11 4 -8 L2 -7 L0 -8 L-3 -6 L-5 -7 L-7 -4Z', moss);
    ctx.restore();
    ctx.restore();
  }

  ctx.restore();
}

type FragmentFace = readonly [outline: string, fill: string];

const FRAGMENT_ART: readonly (readonly FragmentFace[])[] = [
  [
    ['M-13 -1 L-10 -8 -4 -10 2 -7 3 -1 -1 5 -8 6 -12 3Z', '#536970'],
    ['M-10 -8 L-4 -10 2 -7 -3 -4 -9 -4Z', '#889e9e'],
    ['M-11 0 L-4 -1 -1 2 -2 5 -8 6 -12 3Z', '#3b5056'],
    ['M1 1 L2 -6 7 -9 12 -7 14 -1 11 5 3 6Z', '#5d7479'],
    ['M2 -6 L7 -9 12 -7 9 -4 4 -2Z', '#a3b2a8'],
    ['M4 2 L9 0 13 0 11 5 3 6Z', '#3d555b']
  ],
  [
    ['M-14 -3 L-8 -12 2 -14 11 -10 15 -4 12 4 2 8 -10 5 -14 1Z', '#435b61'],
    ['M-14 -3 L-8 -12 2 -14 11 -10 6 -6 -2 -3 -9 1Z', '#779394'],
    ['M-8 -11 L2 -13 8 -10 2 -8 -4 -7Z', '#aabbb1'],
    ['M-9 1 L-2 -3 6 -6 12 -4 8 2 2 6 -7 4Z', '#607c80'],
    ['M3 -10 L1 -6 5 -6 0 -1 -2 3 -2 -2 0 -6 -3 -6Z', '#f1ba73']
  ],
  [
    ['M-14 0 L-12 -8 -5 -11 1 -9 5 -5 3 3 -3 7 -10 5Z', '#53696f'],
    ['M-12 -8 L-5 -11 1 -9 -1 -5 -7 -4Z', '#9baeaa'],
    ['M-9 -9 L-6 -12 -3 -11 0 -13 2 -9 -3 -7Z', '#76884f'],
    ['M1 1 L3 -4 8 -6 13 -2 14 3 9 7 3 6Z', '#4a6168'],
    ['M3 -4 L8 -6 13 -2 8 0 4 -1Z', '#8ca3a1']
  ],
  [
    ['M-11 0 L-11 -7 -5 -12 4 -13 11 -8 13 -2 9 4 0 7 -8 5Z', '#526970'],
    ['M-11 -7 L-5 -12 4 -13 11 -8 4 -7 -4 -5Z', '#9fb1ac'],
    ['M-5 -5 L5 -7 11 -5 8 -1 -2 1 -7 -1Z', '#384d53'],
    ['M-3 -3 L7 -5 5 -2 1 -1Z', '#ffc884'],
    ['M-7 1 L1 2 8 0 9 4 0 7 -6 5Z', '#667e80']
  ]
];

const CRACKS = [
  'M-7 -7 L-5 -4 -7 -1 -4 1 M7 -6 L9 -3 7 -1',
  'M3 -10 L1 -6 5 -6 0 -1 -2 3 M0 -1 L-4 -2 -6 -5',
  'M-7 -7 L-4 -4 -6 -1 -2 1 M8 -3 L7 -1 9 2',
  'M-5 -4 L0 -5 3 -4 7 -5 M0 -5 L1 -1 -2 2'
];

function fragmentTremor(elapsed: number, index: number) {
  const urgency = Math.min(1, Math.max(0, (elapsed - .8) / (GOLEM_FRAGMENT_SECONDS - .8))) ** 1.6;
  const phase = elapsed * 35 + index * 2.1;
  return { x: Math.sin(phase) * 1.8 * urgency, y: Math.cos(phase * 1.23) * 1.1 * urgency, urgency };
}

function drawFragment(ctx: CanvasRenderingContext2D, index: number, urgency: number, reducedMotion: boolean): void {
  ctx.beginPath();
  ctx.ellipse(0, 3, 16, 6.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(31, 43, 45, .34)';
  ctx.fill();

  ctx.save();
  ctx.rotate((index - 1.5) * .20);
  ctx.strokeStyle = '#34494d';
  ctx.lineWidth = .85;
  ctx.lineJoin = 'round';
  FRAGMENT_ART[index].forEach(([outline, fill], face) => paint(ctx, outline, fill, face === 0));
  paint(ctx, 'M-18 1 L-15 -2 -12 0 -15 3Z M10 5 L14 3 17 6 13 8Z', '#798e8c');
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(236, 148, 75, ' + (.27 + .30 * urgency) + ')';
  ctx.lineWidth = 4;
  paint(ctx, CRACKS[index], 'transparent');
  ctx.strokeStyle = 'rgba(255, 216, 146, ' + (.68 + .32 * urgency) + ')';
  ctx.lineWidth = 1.1 + .45 * urgency;
  paint(ctx, CRACKS[index], 'transparent');
  ctx.restore();

  if (reducedMotion || urgency < .22) return;
  ctx.fillStyle = 'rgba(215, 205, 182, ' + (.38 * urgency) + ')';
  for (let i = 0; i < 4; i++) {
    const x = (i < 2 ? -1 : 1) * (14 + (i % 2) * 5 * urgency);
    const y = 5 - (i % 2) * urgency * 8;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + urgency * 1.7, .65 + urgency * .65, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

const PIECE_JOINTS = [{ x: 0, y: 6 }, { x: 0, y: -8 }, { x: -9, y: -10 }, { x: 7, y: -19 }];

function drawPieceSeals(ctx: CanvasRenderingContext2D, progress: number): void {
  for (const [index, { x, y }] of PIECE_JOINTS.entries()) {
    const burst = (progress - index * .18 - .33) / .105;
    if (burst < 0 || burst >= 1) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= 1 - burst;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4 + index * .66;
      ctx.moveTo(Math.cos(angle) * (3 + burst * 7), Math.sin(angle) * (3 + burst * 7));
      ctx.lineTo(Math.cos(angle) * (6 + burst * 10), Math.sin(angle) * (6 + burst * 10));
    }
    ctx.strokeStyle = '#e2b887';
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawGolemRubble(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, reducedMotion: boolean): void {
  const rubble = enemy.rubble!;
  const progress = rubble.elapsed / GOLEM_REBUILD_SECONDS;
  const tremorTime = rubble.rebuilding ? GOLEM_FRAGMENT_SECONDS + rubble.elapsed : rubble.elapsed;
  const size = 28 / 18;
  const offsets = rubble.fragments.map((fragment, index) => {
    const { x, y, urgency } = fragmentTremor(tremorTime, index);
    return {
      x: fragment.x - enemy.x + (reducedMotion ? 0 : x),
      y: fragment.y - enemy.y + (reducedMotion ? 0 : y),
      urgency
    };
  });
  for (const [index, fragment] of rubble.fragments.entries()) {
    const transition = rubble.rebuilding ? pieceProgress(progress, index) : 0;
    if ((!rubble.rebuilding && fragment.broken) || transition >= 1 / 6 ||
        (reducedMotion && transition > 0)) continue;
    const { x, y, urgency } = offsets[index];
    ctx.save();
    ctx.translate(x, y);
    if (!reducedMotion) {
      const u = Math.min(1, tremorTime / .34);
      ctx.translate(0,-(6+index*3) * Math.sin(u*Math.PI));
      ctx.rotate((1-u) * (index%2 ? 1 : -1));
    }
    ctx.globalAlpha *= 1 - transition * 6;
    drawFragment(ctx, index, urgency, reducedMotion);
    ctx.restore();
  }
  if (!rubble.rebuilding) return;
  ctx.save();
  ctx.translate(0, -9 * size);
  ctx.scale(size * enemy.facing, size);
  drawSlateGolem(ctx, 0, false, 0, false, {
    offsets: offsets.map(({ x, y }) => ({ x: x / size * enemy.facing, y: y / size + 9 })),
    progress, reducedMotion
  });
  if (!reducedMotion) drawPieceSeals(ctx, progress);
  ctx.restore();
}
