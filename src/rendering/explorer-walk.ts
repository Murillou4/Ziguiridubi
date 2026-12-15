export interface ExplorerStride {
  distance: number;
  speed: number;
  dashing?: boolean;
}

export type ExplorerView = 'down' | 'up' | 'right';

const FRAME_DISTANCE = 26;
const walkAtlas = typeof Image === 'undefined' ? undefined : new Image();
if (walkAtlas) {
  walkAtlas.src = new URL('./assets/valley-explorer-walk.webp', import.meta.url).href;
}

type Frame = readonly [
  x: number, y: number, width: number, height: number, waistX: number, reflected?: true
];

const WALK_FRAMES: Record<ExplorerView, readonly [Frame, Frame, Frame, Frame]> = {
  right: [
    [31, 39, 134, 107, 88],
    [232, 39, 84, 109, 269.5],
    [389, 39, 133, 108, 450.5],
    [580, 39, 98, 109, 632]
  ],
  down: [
    [48, 221, 84, 108, 89.5],
    [229, 220, 85, 109, 271.5],
    [410, 221, 87, 109, 452],
    [229, 220, 85, 109, 271.5, true]
  ],
  up: [
    [49, 402, 83, 112, 90],
    [230, 402, 84, 112, 271.5],
    [411, 402, 84, 112, 452.5],
    [230, 402, 84, 112, 271.5, true]
  ]
};

const ART_SCALE = .136;

export function explorerWalkFrame(distance: number): number {
  return Math.floor(distance / FRAME_DISTANCE) % 4;
}

export function explorerStridePhase(distance: number): number {
  return distance / (FRAME_DISTANCE * 4) * Math.PI * 2;
}

/** Desenha uma pose completa, com a cintura atrás do tronco e a sola na linha de chão. */
export function drawExplorerWalk(
  ctx: CanvasRenderingContext2D, view: ExplorerView, stride: ExplorerStride
): boolean {
  if (!walkAtlas?.complete || !walkAtlas.naturalWidth) return false;

  const index = stride.dashing ? 0 : explorerWalkFrame(stride.distance);
  const [x, y, width, height, waistX, reflected] = WALK_FRAMES[view][index];
  ctx.save();
  if (reflected) ctx.scale(-1, 1);
  // Let the planted boot roll through each contact while keeping the sole at y = 0.
  const contact = (stride.distance / FRAME_DISTANCE) % 1;
  if (!stride.dashing && view === 'right') {
    const roll = Math.sin(contact*Math.PI);
    ctx.translate(.58*Math.sin(contact*2*Math.PI),0);
    ctx.scale(1+.043*roll,1);
  }
  ctx.drawImage(walkAtlas, x, y, width, height,
    (x - waistX) * ART_SCALE, (1 - height) * ART_SCALE, width * ART_SCALE, height * ART_SCALE);
  ctx.restore();
  return true;
}
