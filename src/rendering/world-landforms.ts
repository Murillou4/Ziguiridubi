import type { IslandDef } from '../domain/types.ts';

interface Landform {
  corners: [number, number, number, number];
  cliff: readonly [position: number, depth: number][];
  facets: [light: string, dark: string];
}

interface GroundLayer {
  path: string;
  color: string;
}

const groundLayers: Record<string, readonly GroundLayer[]> = {
  east_hill: [
    { path: 'M-50 -36 Q-32 -48 -21 -32 Q-17 -25 -27 -20 L-50 -15Z', color: '#48543e66' },
    { path: 'M-50 -25 Q-39 -36 -30 -32 L-22 -26 Q-34 -27 -50 -18Z', color: '#a195695c' },
    { path: 'M10 50 L13 38 Q25 28 37 36 L50 23 L50 50Z', color: '#515f4866' }
  ],
  north_dock: [
    { path: 'M-50 -31 Q-35 -22 -21 -27 Q-36 -13 -50 -15Z M22 50 Q37 33 50 27 L50 50Z', color: '#a5a88670' },
    { path: 'M-50 27 Q-18 24 -5 39 L2 50 L-4 50 Q-25 34 -50 36Z', color: '#b2aa8561' }
  ],
  west_crystal: [
    { path: 'M-50 -30 L-30 -28 -17 -15 -25 -16 -38 -21 -50 -19Z M18 50 L25 38 23 30 31 20 46 14 27 30 30 41 27 50Z', color: '#334d686c' },
    { path: 'M-50 -31 L-30 -29 -25 -24 -30 -25 -50 -29Z M18 50 L23 42 30 46 25 50Z', color: '#80a4b471' }
  ],
  ether_frontier: [
    { path: 'M50 -35 Q24 -48 14 -31 Q6 -21 19 -14 Q13 -24 26 -30 Q35 -34 50 -26Z', color: '#9286a474' },
    { path: 'M-26 50 Q-39 31 -27 21 Q-15 14 -11 20 Q-23 25 -19 34 L-12 50Z', color: '#3c5d6d66' },
    { path: 'M50 35 Q37 43 25 38 Q26 48 40 48 L50 43Z', color: '#9286a474' }
  ]
};

const groundPaths = new Map<string, Path2D>();

const meadow: Landform = {
  corners: [48, 47, 52, 50],
  cliff: [[0, 7], [.12, 26], [.34, 43], [.56, 33], [.77, 42], [.91, 27], [1, 7]],
  facets: ['#75604b', '#4e3e34']
};

const landforms: Record<string, Landform> = {
  hub: meadow,
  east_hill: {
    corners: [16, 39, 16, 27],
    cliff: [[0, 7], [.10, 21], [.18, 48], [.27, 46], [.39, 63], [.54, 63], [.72, 46], [.86, 20], [1, 7]],
    facets: ['#715b4b', '#463a38']
  },
  north_dock: {
    corners: [52, 31, 17, 52],
    cliff: [[0, 7], [.15, 27], [.29, 35], [.44, 28], [.60, 19], [.77, 18], [.93, 11], [1, 7]],
    facets: ['#6c6453', '#403d36']
  },
  west_crystal: {
    corners: [16, 52, 34, 16],
    cliff: [[0, 7], [.13, 30], [.21, 53], [.30, 33], [.43, 69], [.55, 40], [.68, 58], [.81, 33], [.92, 24], [1, 7]],
    facets: ['#4d667b', '#293347']
  },
  ether_frontier: {
    corners: [50, 48, 43, 20],
    cliff: [[0, 7], [.10, 18], [.20, 34], [.36, 52], [.54, 71], [.71, 61], [.84, 44], [.94, 20], [1, 7]],
    facets: ['#625e78', '#35354e']
  }
};

interface IslandPaths {
  surface: Path2D;
  edge: Path2D;
  cliff: Path2D;
  facets: readonly { color: string; path: Path2D }[];
}

const islandPaths = new WeakMap<IslandDef, IslandPaths>();

function getIslandPaths(island: IslandDef): IslandPaths {
  let paths = islandPaths.get(island);
  if (paths) return paths;

  const { corners, cliff, facets } = landforms[island.id] ?? meadow;
  const surface = new Path2D();
  const edge = new Path2D();
  const surfaceLeft = island.x - island.w / 2;
  const surfaceTop = island.y - island.h / 2;
  // The corners fit around the existing walkable rectangle, including legacy saves.
  // Jitter only the outer lip. The walkable perimeter and the bridge joints stay intact.
  const points: [number, number][] = [];
  const right = surfaceLeft + island.w, bottom = surfaceTop + island.h;
  const sides = [
    [surfaceLeft + corners[0], surfaceTop, right - corners[1], surfaceTop, right, surfaceTop],
    [right, surfaceTop + corners[1], right, bottom - corners[2], right, bottom],
    [right - corners[2], bottom, surfaceLeft + corners[3], bottom, surfaceLeft, bottom],
    [surfaceLeft, bottom - corners[3], surfaceLeft, surfaceTop + corners[0], surfaceLeft, surfaceTop]
  ];
  for (const [i,[x,y,xx,yy,cx,cy]] of sides.entries()) {
    const n = Math.ceil(Math.hypot(xx-x, yy-y)/22);
    for (let j=0; j<n; j++) {
      const t = j/n;
      const d = Math.abs(t - .5) < .08 || j === 0 ? 0 : 3 + 3*Math.sin(j*5.3+i) + 1.9*Math.cos(j*12.08);
      points.push([x+(xx-x)*t+(i===1?-d:i===3?d:0),y+(yy-y)*t+(i===0?d:i===2?-d:0)]);
    }
    points.push([xx,yy],[(xx+cx)*.5,(yy+cy)*.5]);
    const [nx,ny] = sides[(i+1)%4];
    points.push([(cx+nx)*.5,(cy+ny)*.5]);
  }
  for (const [x,y] of points) surface.lineTo(x,y);
  surface.closePath();
  edge.addPath(surface, { f: 9 });

  const width = island.w - 20;
  const left = island.x - width / 2;
  const foot = island.y + island.h / 2;
  const cliffPath = new Path2D();
  cliffPath.moveTo(left, foot - 28);
  cliffPath.lineTo(left + width, foot - 28);
  for (let i = cliff.length - 1; i >= 0; i--) {
    const [position, depth] = cliff[i];
    cliffPath.lineTo(left + width * position, foot + depth);
  }
  cliffPath.closePath();

  const facetPaths = [...facets, '#211d354d', '#fde1b426', '#1c223c40'].map(color => ({color, path: new Path2D()}));
  for (let i = 0; i < cliff.length - 1; i++) {
    const [start, depth] = cliff[i], [end, nextDepth] = cliff[i+1];
    const count = Math.ceil((end-start)*width/34);
    for (let j=0; j<count; j++) {
      const x = left + width * (start+(end-start)*j/count);
      const w = width * (end-start)/count;
      const y = foot+depth+(nextDepth-depth)*j/count;
      const y1 = y + (nextDepth-depth)/count;
      const cut = facetPaths[(i+j)%2].path;
      cut.moveTo(x-4, foot-6); cut.lineTo(x+w-4, foot-6);
      cut.lineTo(x+w,y1); cut.lineTo(x,y); cut.closePath();
      const split = facetPaths[2+(j%2)].path;
      split.moveTo(x+3,foot+5); split.lineTo(x+w*.46,foot+8);
      split.lineTo(x+w*.62,y-6); split.lineTo(x+w*.23,y); split.closePath();
      const seam = facetPaths[4].path;
      seam.moveTo(x-4,foot); seam.lineTo(x+w,foot-4);
      seam.lineTo(x+w,foot+12); seam.lineTo(x,foot+16);
    }
  }

  paths = { surface, edge, cliff: cliffPath, facets: facetPaths };
  islandPaths.set(island, paths);
  return paths;
}

export function getIslandSurfacePath(island: IslandDef, edge = false): Path2D {
  const paths = getIslandPaths(island);
  return edge ? paths.edge : paths.surface;
}

export function drawIslandRelief(ctx: CanvasRenderingContext2D, island: IslandDef): void {
  const layers = groundLayers[island.id];
  if (!layers) return;
  ctx.save();
  ctx.translate(island.x, island.y);
  ctx.scale(island.w / 100, island.h / 100);
  for (const { path, color } of layers) {
    let shape = groundPaths.get(path);
    if (!shape) {
      shape = new Path2D(path);
      groundPaths.set(path, shape);
    }
    ctx.fillStyle = color;
    ctx.fill(shape);
  }
  ctx.restore();
}

export function drawIslandCliff(ctx: CanvasRenderingContext2D, island: IslandDef): void {
  const { edge, cliff, facets } = getIslandPaths(island);
  ctx.fillStyle = island.cliffColor;
  ctx.fill(edge);
  ctx.fill(cliff);
  for (const { color, path } of facets) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
}
