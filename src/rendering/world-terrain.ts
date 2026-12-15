import { drawBrushwork, drawPlaza, meadowPatch } from './valley-ground.ts';
import { drawAnimal, drawAnimalShadow } from './world-fauna.ts';
import { createBirdMotion, updateShelterBirdWings, updateWorldBird, type BirdMotion } from './world-bird-motion.ts';
/**
 * world-terrain.ts
 * ----------------------------------------------------------------------------
 * Terreno "vivo", iluminação sincronizada ao ciclo do dia e fauna por ilha.
 *
 * - Hora local real (`localHourDecimal`) define quais espécies estão ativas e
 *   calcula a entrada/saída gradual (inclusive na virada da meia-noite).
 * - Relógio da simulação (`dt` e `worldTime`) conduz ciclos de repouso,
 *   caminhada/saltitos, voo batido e voo planado de cada animal.
 */

import { IslandDef, ResourceNode } from '../domain/types.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import {
  FAUNA_SPECIES_DEF,
  FaunaSpeciesDef,
  HUB_PLAZA,
  ISLAND_FAUNA_CONFIG,
  TimeWindow
} from '../config/world.ts';
import type { IslandLighting } from '../core/GameClock.ts';
import { CLEAR_WEATHER, type WeatherSnapshot } from '../core/RainCycle.ts';
import { drawIslandCliff, drawIslandRelief, getIslandSurfacePath } from './world-landforms.ts';
import { insideIsland } from './view-bounds.ts';

export interface ViewRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface FocusPoint {
  x: number;
  y: number;
}

const TAU = Math.PI * 2;

// ============================================================================
// Paletas por ilha
// ============================================================================
interface Palette {
  readonly blades: readonly string[];
  readonly flowers: readonly string[];
  readonly petals: readonly string[];
  readonly stem: string;
  readonly leaf: string;
  readonly glow: string;
  readonly vine: string;
}

const PAL_HUB: Palette = {
  blades: ['#3f7d45', '#6fb35c', '#a2de78'],
  flowers: ['#ff9fb8', '#fff3d6', '#ffd35c', '#c8a6ff', '#ff9a6b', '#8fd3ff'],
  petals: ['#ffc2d4', '#fff0d2', '#ffe08a', '#bfe39a'],
  stem: '#3f7d45',
  leaf: '#5aa34e',
  glow: '#f3ffa8',
  vine: '#3f7a46'
};

const PAL_EAST: Palette = {
  blades: ['#59723d', '#8aa65a', '#c0d37c'],
  flowers: ['#ffd35c', '#ffb25c', '#fff3d6', '#ff8a7a', '#e9c46a'],
  petals: ['#ffd9a0', '#fff0d2', '#f6b86b', '#cfe08a'],
  stem: '#566f3a',
  leaf: '#7d9a4c',
  glow: '#ffe9a0',
  vine: '#5a7a3e'
};

const PAL_NORTH: Palette = {
  blades: ['#426e58', '#80a882', '#bfc99b'],
  flowers: ['#c9d9ca', '#fff4d6', '#c3cde8', '#e4d29b', '#a7c9cf'],
  petals: ['#ffd0e2', '#ffffff', '#d9c6ff', '#c8f0c8'],
  stem: '#3f8264',
  leaf: '#5db083',
  glow: '#e8ffc0',
  vine: '#3f8a63'
};

const PAL_WEST: Palette = {
  blades: ['#2f7f8c', '#5ebdc4', '#9ee8ea'],
  flowers: ['#9fe8ff', '#c8b4ff', '#ffffff', '#ffb3e6', '#a5ffe0'],
  petals: ['#bfeeff', '#e0d0ff', '#ffffff', '#ffd0f0'],
  stem: '#2f7f8c',
  leaf: '#4fb0b8',
  glow: '#c8f4ff',
  vine: '#3a8d99'
};

const PALETTES: Record<string, Palette> = {
  hub: PAL_HUB,
  east_hill: PAL_EAST,
  north_dock: PAL_NORTH,
  west_crystal: PAL_WEST,
  ether_frontier: {
    blades: ['#466878', '#729490', '#a9b9b4'],
    flowers: ['#a9d0ce', '#bcb3d2', '#e2ceb0'],
    petals: ['#bbdeda', '#d2c4e2'],
    stem: '#405e6e', leaf: '#708d8b', glow: '#c2dfd7', vine: '#626985'
  }
};

const CAP_COLORS: readonly string[] = ['#e2574c', '#f08aa3', '#e89a4a', '#a98be0'];

type AccentKind = 'shrub' | 'reeds' | 'slate' | 'crystal';
type GrassKind = 'fan' | 'bent' | 'fine';

interface TerrainProfile {
  grassPatches: number;
  grassHeight: number;
  grassKinds: readonly GrassKind[];
  flowerPatches: number;
  flowerKinds: readonly number[];
  accents: number;
  accentKind: AccentKind;
}

const MEADOW: TerrainProfile = {
  grassPatches: 67, grassHeight: 17, grassKinds: ['fan', 'bent', 'fine'],
  flowerPatches: 33, flowerKinds: [0, 1, 2, 3], accents: 24, accentKind: 'shrub'
};

const TERRAIN_PROFILES: Record<string, TerrainProfile> = {
  hub: MEADOW,
  east_hill: {
    grassPatches: 26, grassHeight: 10, grassKinds: ['fine', 'bent'],
    flowerPatches: 8, flowerKinds: [0, 1], accents: 36, accentKind: 'slate'
  },
  north_dock: {
    grassPatches: 33, grassHeight: 16, grassKinds: ['bent', 'fine'],
    flowerPatches: 13, flowerKinds: [1, 3], accents: 30, accentKind: 'reeds'
  },
  west_crystal: {
    grassPatches: 0, grassHeight: 0, grassKinds: [],
    flowerPatches: 0, flowerKinds: [], accents: 44, accentKind: 'crystal'
  },
  ether_frontier: {
    grassPatches: 26, grassHeight: 13, grassKinds: ['bent', 'fine'],
    flowerPatches: 9, flowerKinds: [1, 3], accents: 16, accentKind: 'slate'
  }
};

// ============================================================================
// Estruturas da decoração e da fauna dinâmica
// ============================================================================
interface GrassBlade {
  startX: number; controlX: number; controlY: number;
  endX: number; endY: number; controlSway: number;
}

interface Tuft {
  x: number; y: number; h: number;
  phaseSin: number; phaseCos: number; rippleSin: number; rippleCos: number;
  blades: GrassBlade[];
}
interface Flower { x: number; y: number; h: number; ph: number; kind: number; col: number; size: number }
interface Accent { x: number; y: number; size: number; kind: AccentKind; variant: number }
interface Mushroom {
  x: number; y: number; r: number; ph: number; cap: number;
  paths?: { shadow: Path2D; stem: Path2D; cap: Path2D; dots: Path2D };
}
interface Pebble { x: number; y: number; rx: number; path?: Path2D; shadowPath?: Path2D }
interface Glint { x: number; y: number; ph: number; r: number }
interface Patch { x: number; y: number; rx: number; ry: number; path?: Path2D }
interface Vine { x: number; len: number; ph: number; root: boolean; bud: boolean; moss: number }
interface Firefly { ax: number; ay: number; ph: number }
interface Petal { sx: number; sy: number; period: number; ph: number; col: number }
interface CloudShadow { ph: number; yFrac: number; rx: number; ry: number; speed: number }

export type FaunaBehavior = 'rest' | 'walk' | 'fly';

export interface FaunaAgent {
  species: FaunaSpeciesDef;
  windows: readonly TimeWindow[];
  fadeHours: number;
  staggerHours: number;
  color: string;
  phase: number;
  /** Presença visível atual [0..1] (transição suave na entrada e saída de cena). */
  alpha: number;
  /** Presença alvo calculada a partir da hora local real [0..1]. */
  targetAlpha: number;
  behavior: FaunaBehavior;
  stateTimer: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  heading: number;
  bird?: BirdMotion;
  rainBehavior: 'outside' | 'seeking' | 'sheltered';
  rainPatience: number;
  rainTimer: number;
  startledFor: number;
}

interface Decor {
  pal: Palette;
  patchesLight: Patch[];
  patchesDark: Patch[];
  tufts: Tuft[][];
  flowers: Flower[];
  accents: Accent[];
  mushrooms: Mushroom[];
  pebbles: Pebble[];
  glints: Glint[];
  vines: Vine[];
  fireflies: Firefly[];
  petals: Petal[];
  shadows: CloudShadow[];
  fauna: FaunaAgent[];
}

const cache = new Map<string, Decor>();
type ResourceFootprint = Pick<ResourceNode, 'x' | 'y' | 'radius'>;
type GroundDecor = Pick<Decor, 'tufts' | 'flowers' | 'accents' | 'mushrooms' | 'pebbles' | 'glints'>;
interface GroundDecorCache {
  footprints: ResourceFootprint[];
  clear: GroundDecor;
}
const groundDecorByWorld = new WeakMap<readonly ResourceNode[], WeakMap<IslandDef, GroundDecorCache>>();
const emptyResources: readonly ResourceNode[] = [];

// ============================================================================
// Utilidades matemáticas e geométricas
// ============================================================================
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function frac(v: number): number {
  return v - Math.floor(v);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Calcula a presença alvo [0..1] de uma faixa horária em relação à hora local [0, 24).
 * Trata continuamente janelas que cruzam a meia-noite (ex.: 18.5 -> 5.5).
 */
export function evaluateWindowPresence(
  hourDecimal: number,
  win: TimeWindow,
  fadeHours: number,
  staggerHours: number
): number {
  const h = ((hourDecimal % 24) + 24) % 24;
  const rawSpan = ((win.endHour - win.startHour) % 24 + 24) % 24;
  const fullDuration = rawSpan === 0 ? 24 : rawSpan;
  const effectiveStagger = Math.min(staggerHours, fullDuration * 0.25);
  const effectiveDuration = Math.max(0.05, fullDuration - effectiveStagger * 2);
  const adjustedStart = (((win.startHour + effectiveStagger) % 24) + 24) % 24;

  const elapsed = ((h - adjustedStart) % 24 + 24) % 24;
  if (elapsed > effectiveDuration) return 0;

  const fade = Math.max(0.02, Math.min(fadeHours, effectiveDuration * 0.45));
  const fadeIn = clamp(elapsed / fade, 0, 1);
  const fadeOut = clamp((effectiveDuration - elapsed) / fade, 0, 1);
  const linear = Math.min(fadeIn, fadeOut);
  return linear * linear * (3 - 2 * linear);
}

export function evaluateSpeciesPresence(
  hourDecimal: number,
  windows: readonly TimeWindow[],
  fadeHours: number,
  staggerHours: number
): number {
  let best = 0;
  for (let i = 0; i < windows.length; i++) {
    const p = evaluateWindowPresence(hourDecimal, windows[i], fadeHours, staggerHours);
    if (p > best) best = p;
  }
  return best;
}

function islandVisible(isl: IslandDef, view: ViewRect | undefined, extra: number): boolean {
  if (!view) return true;
  return (
    isl.x + isl.w / 2 + extra >= view.x0 &&
    isl.x - isl.w / 2 - extra <= view.x1 &&
    isl.y + isl.h / 2 + extra >= view.y0 &&
    isl.y - isl.h / 2 - extra <= view.y1
  );
}

function inView(view: ViewRect | undefined, x: number, y: number, m: number): boolean {
  if (!view) return true;
  return x >= view.x0 - m && x <= view.x1 + m && y >= view.y0 - m && y <= view.y1 + m;
}

function bendFrom(x: number, y: number, focus: FocusPoint | undefined): number {
  if (!focus) return 0;
  const dx = x - focus.x;
  const dy = y - focus.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > 3364) return 0;
  const d = Math.sqrt(d2) || 1;
  return (dx / d) * (1 - d / 58) * 8;
}

// ============================================================================
// Zonas bloqueadas (praça e construções)
// ============================================================================
const BP_RECTS = BLUEPRINTS_DEF.map(bp => ({
  x0: bp.x,
  y0: bp.y,
  x1: bp.x + bp.w,
  y1: bp.y + bp.h + (bp.isBridge ? 0 : 28)
}));

function blocked(x: number, y: number, pad: number): boolean {
  const px = (x - HUB_PLAZA.x) / (HUB_PLAZA.radiusX + pad);
  const py = (y - HUB_PLAZA.y) / (HUB_PLAZA.radiusY + pad);
  if (px * px + py * py < 1) return true;

  for (let i = 0; i < BP_RECTS.length; i++) {
    const r = BP_RECTS[i];
    if (x > r.x0 - pad && x < r.x1 + pad && y > r.y0 - pad && y < r.y1 + pad) return true;
  }
  return false;
}

function pick(rng: () => number, isl: IslandDef, pad: number, margin: number): [number, number] | null {
  const hw = isl.w / 2 - margin;
  const hh = isl.h / 2 - margin;
  for (let i = 0; i < 16; i++) {
    const x = isl.x + (rng() * 2 - 1) * hw;
    const y = isl.y + (rng() * 2 - 1) * hh;
    if (!blocked(x, y, pad)) return [x, y];
  }
  return null;
}

function decorFits(isl: IslandDef, x: number, y: number, pad: number): boolean {
  return Math.abs(x - isl.x) <= isl.w / 2 - 26 - pad &&
    Math.abs(y - isl.y) <= isl.h / 2 - 26 - pad && !blocked(x, y, pad);
}

function grassBlades(x: number, y: number, h: number, spread: number, kind: GrassKind): GrassBlade[] {
  const blade = (startX: number, controlX: number, controlY: number, endX: number, endY: number, controlSway: number) => ({
    startX: x + startX, controlX: x + controlX, controlY: y - h * controlY,
    endX: x + endX, endY: y - h * endY, controlSway
  });
  if (kind === 'fan') {
    return [-2, -1, 0, 1, 2].map(i => blade(i * 1.2, i * 2, .64, i * spread * .47, 1.16 - Math.abs(i) * .24, .4));
  }
  if (kind === 'bent') {
    return [0, 1, 2].map(i => blade(-i * 2, 0, 1.25 - i * .17, spread * (.9 - i * .17), .8 - i * .18, .5));
  }
  return [
    blade(-1.5, -3, .55, -spread * .4, 1, .3),
    blade(1.5, 1, .45, spread * .3, .74, .4)
  ];
}

function randomTimer(rng: () => number, range: [number, number]): number {
  return range[0] + rng() * (range[1] - range[0]);
}

// ============================================================================
// Geração única por ilha
// ============================================================================
function buildDecor(isl: IslandDef): Decor {
  const rng = mulberry32(hashStr(isl.id));
  const pal = PALETTES[isl.id] ?? PAL_HUB;
  const profile = TERRAIN_PROFILES[isl.id] ?? MEADOW;
  const area = isl.w * isl.h;

  const decor: Decor = {
    pal,
    patchesLight: [],
    patchesDark: [],
    tufts: [[], [], []],
    flowers: [],
    accents: [],
    mushrooms: [],
    pebbles: [],
    glints: [],
    vines: [],
    fireflies: [],
    petals: [],
    shadows: [],
    fauna: []
  };

  const nPatch = Math.floor(area / 20000);
  for (let i = 0; i < nPatch; i++) {
    const p = pick(rng, isl, -30, 20);
    if (!p) continue;
    const rx = 26 + rng() * 44;
    const patch: Patch = { x: p[0], y: p[1], rx, ry: rx * (0.5 + rng() * 0.15) };
    (rng() < 0.55 ? decor.patchesLight : decor.patchesDark).push(patch);
  }

  for (let g = 0; g < profile.grassPatches; g++) {
    const c = pick(rng, isl, 15, 55);
    if (!c || !decorFits(isl, c[0], c[1], 13)) continue;
    const span = 18 + rng() * 42;
    const kind = profile.grassKinds[Math.floor(rng() * profile.grassKinds.length)];
    const n = 4 + Math.floor(rng() * 10);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * span;
      const x = c[0] + Math.cos(a) * r;
      const y = c[1] + Math.sin(a) * r * 0.62;
      const h = 4 + rng() * profile.grassHeight * (1 - r / span * 0.4);
      if (!decorFits(isl, x, y, h + 3)) continue;
      const color = Math.floor(rng() * 3);
      const spread = h * (.4 + rng() * .65);
      const ripple = rng() * TAU;
      const phase = x * .012 + y * .006;
      decor.tufts[color].push({
        x, y, h, blades: grassBlades(x, y, h, spread, kind),
        phaseSin: Math.sin(phase), phaseCos: Math.cos(phase),
        rippleSin: Math.sin(ripple), rippleCos: Math.cos(ripple)
      });
    }
  }

  for (let g = 0; g < profile.flowerPatches; g++) {
    const c = pick(rng, isl, 22, 65);
    if (!c) continue;
    const col = Math.floor(rng() * pal.flowers.length);
    const kinds = profile.flowerKinds;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const span = 21 + rng() * 28;
    const n = 3 + Math.floor(rng() * 7);
    for (let i = 0; i < n; i++) {
      const x = c[0] + (rng() * 2 - 1) * span;
      const y = c[1] + (rng() * 2 - 1) * span * 0.55;
      const h = 6 + rng() * (isl.id === 'hub' ? 21 : 13);
      if (!decorFits(isl, x, y, h + 7)) continue;
      decor.flowers.push({
        x, y, h,
        ph: rng() * TAU,
        size: 0.62 + rng() * 0.75,
        kind: rng() < 0.82 ? kind : kinds[Math.floor(rng() * kinds.length)],
        col: rng() < 0.75 ? col : Math.floor(rng() * pal.flowers.length)
      });
    }
  }
  decor.flowers.sort((a, b) => a.y - b.y);

  for (let g = 0; g < profile.accents; g++) {
    const c = pick(rng, isl, 26, 65);
    if (!c || !decorFits(isl, c[0], c[1], 25)) continue;
    const n = 1 + Math.floor(rng() * 4);
    const angle = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const x = c[0] + Math.cos(angle) * i * 19 + (rng() - 0.5) * 10;
      const y = c[1] + Math.sin(angle) * i * 13 + (rng() - 0.5) * 8;
      const size = (i === 0 ? 0.92 : 0.55) + rng() * 0.54;
      if (decorFits(isl, x, y, 29 * size)) {
        decor.accents.push({ x, y, size, kind: profile.accentKind, variant: rng() });
      }
    }
  }
  decor.accents.sort((a, b) => a.y - b.y);

  const nMush = isl.id === 'hub' ? Math.floor(area / 60000) : 0;
  for (let g = 0; g < nMush; g++) {
    const c = pick(rng, isl, 30, 60);
    if (!c) continue;
    const cap = Math.floor(rng() * CAP_COLORS.length);
    const n = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const x = c[0] + (i === 0 ? 0 : (rng() - 0.5) * 24);
      const y = c[1] + (i === 0 ? 0 : rng() * 8);
      if (!decorFits(isl, x, y, 18)) continue;
      decor.mushrooms.push({ x, y, r: i === 0 ? 5.5 + rng() * 2 : 3.5 + rng() * 2, ph: rng() * TAU, cap });
    }
  }
  decor.mushrooms.sort((a, b) => a.y - b.y);

  const nPebble = Math.floor(area / 30000);
  for (let i = 0; i < nPebble; i++) {
    const p = pick(rng, isl, 10, 44);
    if (!p || !decorFits(isl, p[0], p[1], 6)) continue;
    decor.pebbles.push({ x: p[0], y: p[1], rx: 2.2 + rng() * 2.8 });
  }

  const nGlint = Math.floor(area / 14000);
  for (let i = 0; i < nGlint; i++) {
    const p = pick(rng, isl, 0, 40);
    if (!p || !decorFits(isl, p[0], p[1], 6)) continue;
    decor.glints.push({ x: p[0], y: p[1], ph: rng() * TAU, r: 2 + rng() * 2.4 });
  }

  const nVine = isl.id === 'west_crystal' ? 0 : Math.floor(isl.w / (isl.id === 'hub' ? 48 : 95));
  for (let i = 0; i < nVine; i++) {
    decor.vines.push({
      x: isl.x - isl.w / 2 + 60 + rng() * (isl.w - 120),
      len: 16 + rng() * 38,
      ph: rng() * TAU,
      root: rng() < (isl.id === 'east_hill' ? 0.85 : 0.3),
      bud: rng() < 0.35,
      moss: 7 + rng() * 9
    });
  }

  const nFirefly = isl.id === 'hub' ? Math.floor(area / 60000) : 0;
  for (let i = 0; i < nFirefly; i++) {
    decor.fireflies.push({
      ax: isl.x + (rng() * 2 - 1) * (isl.w / 2 - 60),
      ay: isl.y + (rng() * 2 - 1) * (isl.h / 2 - 60),
      ph: rng() * 100
    });
  }

  const nPetal = isl.id === 'hub' ? Math.floor(area / 45000) : 0;
  for (let i = 0; i < nPetal; i++) {
    decor.petals.push({
      sx: isl.x + (rng() * 2 - 1) * (isl.w / 2),
      sy: isl.y + (rng() * 2 - 1) * (isl.h / 2) - 60,
      period: 14 + rng() * 14,
      ph: rng() * TAU,
      col: Math.floor(rng() * pal.petals.length)
    });
  }

  for (let i = 0; i < 3; i++) {
    decor.shadows.push({
      ph: rng(),
      yFrac: 0.15 + rng() * 0.7,
      rx: 120 + rng() * 110,
      ry: 60 + rng() * 50,
      speed: 7 + rng() * 6
    });
  }

  // Fauna configurada para esta ilha em src/config/world.ts
  const entries = ISLAND_FAUNA_CONFIG[isl.id] ?? [];
  for (let e = 0; e < entries.length; e++) {
    const entry = entries[e];
    const species = FAUNA_SPECIES_DEF[entry.speciesId];
    if (!species) continue;

    for (let i = 0; i < entry.count; i++) {
      const spot =
        pick(rng, isl, species.airborne ? 0 : 18, 70) ?? [
          isl.x + (rng() * 2 - 1) * (isl.w * 0.3),
          isl.y + (rng() * 2 - 1) * (isl.h * 0.3)
        ];
      const staggerRatio = entry.count > 1 ? i / (entry.count - 1) : 0;
      const startFlying = species.locomotion === 'soar' || species.locomotion === 'flutter' || rng() < 0.45;
      const initialBehavior: FaunaBehavior =
        species.locomotion === 'ground_hop' || species.locomotion === 'ground_walk'
          ? rng() < 0.55
            ? 'rest'
            : 'walk'
          : startFlying
            ? 'fly'
            : 'rest';

      const agent: FaunaAgent = {
        species,
        windows: entry.windows,
        fadeHours: entry.fadeMinutes / 60,
        staggerHours: (entry.staggerMinutes / 60) * staggerRatio,
        color: species.primaryColors[(i + e) % species.primaryColors.length],
        phase: rng() * TAU * 4,
        alpha: 0,
        targetAlpha: 0,
        behavior: initialBehavior,
        stateTimer: randomTimer(
          rng,
          initialBehavior === 'rest' ? species.restDuration : species.moveDuration
        ),
        x: spot[0],
        y: spot[1],
        z: initialBehavior === 'fly' ? species.cruiseAltitude : 0,
        targetX: spot[0] + (rng() * 2 - 1) * 90,
        targetY: spot[1] + (rng() * 2 - 1) * 70,
        targetZ: initialBehavior === 'fly' ? species.cruiseAltitude : 0,
        heading: rng() * TAU,
        rainBehavior: 'outside',
        // Um animal por grupo tolera mais chuva e pode ser pego pelo primeiro trovão.
        rainPatience: i === 0 ? 33 + e * 4 : 0,
        rainTimer: 0,
        startledFor: 0
      };
      agent.bird = createBirdMotion(agent, hashStr(`${isl.id}/${species.id}/${i}`));
      decor.fauna.push(agent);
    }
  }

  return decor;
}

function getDecor(isl: IslandDef): Decor {
  let d = cache.get(isl.id);
  if (!d) {
    d = buildDecor(isl);
    cache.set(isl.id, d);
  }
  return d;
}

/** Expõe agentes ativos de uma ilha para inspeção e testes automatizados. */
export function getIslandFaunaSnapshot(isl: IslandDef): readonly FaunaAgent[] {
  return getDecor(isl).fauna;
}

// ============================================================================
// Simulação Comportamental da Fauna (Relógio de Simulação + Hora Local Real)
// ============================================================================
function chooseWaypoint(isl: IslandDef, agent: FaunaAgent): void {
  const hw = isl.w / 2 - 68;
  const hh = isl.h / 2 - 68;

  for (let attempt = 0; attempt < 10; attempt++) {
    const radius = agent.species.airborne ? 150 : 115;
    const ang = Math.random() * TAU;
    const dist = 35 + Math.random() * radius;
    const tx = clamp(agent.x + Math.cos(ang) * dist, isl.x - hw, isl.x + hw);
    const ty = clamp(agent.y + Math.sin(ang) * dist, isl.y - hh, isl.y + hh);
    if (agent.species.airborne || !blocked(tx, ty, 16)) {
      agent.targetX = tx;
      agent.targetY = ty;
      return;
    }
  }

  agent.targetX = isl.x;
  agent.targetY = isl.y;
}

function chooseRainShelter(isl: IslandDef, a: FaunaAgent, resources: readonly ResourceNode[]): void {
  const canFly = a.species.airborne || a.species.locomotion === 'songbird';
  let bestDistance = Infinity;
  const consider = (x: number, y: number): void => {
    const distance = Math.hypot(x - a.x, y - a.y);
    if (distance >= bestDistance) return;
    if (!canFly && blocked(x, y, 9)) return;
    if (!canFly) {
      for (let step = 16; step < distance; step += 16) {
        const p = step / distance;
        if (blocked(a.x + (x - a.x) * p, a.y + (y - a.y) * p, 9)) return;
      }
    }
    bestDistance = distance;
    a.targetX = x;
    a.targetY = y;
  };

  for (const node of resources) {
    if (node.islandId === isl.id && !node.depleted) {
      consider(node.x, node.y - (node.type === 'tree' ? 19 : 9));
    }
  }
  if (bestDistance === Infinity) {
    // A borda dá saída aos bichos se nenhum abrigo estiver acessível.
    const hw = isl.w / 2 - 27;
    const hh = isl.h / 2 - 27;
    const x = clamp(a.x, isl.x - hw + 28, isl.x + hw - 28);
    const y = clamp(a.y, isl.y - hh + 28, isl.y + hh - 28);
    consider(isl.x - hw, y);
    consider(isl.x + hw, y);
    consider(x, isl.y - hh);
    consider(x, isl.y + hh);
    if (bestDistance === Infinity) {
      a.targetX = a.x;
      a.targetY = a.y;
    }
  }
  a.behavior = canFly ? 'fly' : 'walk';
}

function updateFaunaInRain(
  isl: IslandDef,
  a: FaunaAgent,
  dt: number,
  weather: WeatherSnapshot,
  resources: readonly ResourceNode[],
  reactionDelay: number
): boolean {
  if (weather.level === 0) {
    if (a.rainBehavior === 'outside') {
      a.rainTimer = 0;
      return false;
    }
    if (a.rainBehavior === 'seeking') {
      a.rainBehavior = 'outside';
      a.stateTimer = 0;
      a.startledFor = 0;
      return false;
    }
    a.rainTimer -= dt;
    if (a.rainTimer <= 0 && a.targetAlpha > 0.002) {
      a.rainBehavior = 'outside';
      a.stateTimer = 0;
      return false;
    }
    a.targetAlpha = 0;
    return true;
  }

  if (a.rainBehavior === 'outside') {
    a.rainTimer += dt;
    const startled = weather.level === 3 && (weather.flash > 0.12 || weather.thunder > 0);
    if (a.alpha <= 0.01) {
      a.rainBehavior = 'sheltered';
      a.rainTimer = 0.9 + reactionDelay * 1.7;
    } else if (startled || a.rainTimer >= reactionDelay + a.rainPatience) {
      a.rainBehavior = 'seeking';
      chooseRainShelter(isl, a, resources);
    } else {
      return false;
    }
  }

  if (a.rainBehavior === 'sheltered') {
    a.targetAlpha = 0;
    return true;
  }

  if (weather.level === 3 && (weather.flash > 0.12 || weather.thunder > 0)) {
    a.startledFor = 2.1;
  } else {
    a.startledFor = Math.max(0, a.startledFor - dt);
  }
  const dx = a.targetX - a.x;
  const dy = a.targetY - a.y;
  const distance = Math.hypot(dx, dy);
  const speed = a.species.speed * (a.startledFor > 0 ? 2.25 : 1.32);
  const travel = Math.min(distance, speed * dt);
  if (distance > 0) {
    a.heading = Math.atan2(dy, dx);
    a.x += dx / distance * travel;
    a.y += dy / distance * travel;
  }
  const altitude = a.behavior === 'fly' ? a.species.cruiseAltitude * Math.min(1, distance / 46) : 0;
  a.z += (altitude - a.z) * Math.min(1, dt * 5);
  if (distance <= travel + 2) {
    a.rainBehavior = 'sheltered';
    a.rainTimer = 0.9 + reactionDelay * 1.7;
    a.startledFor = 0;
    a.behavior = 'rest';
    a.targetZ = 0;
    a.targetAlpha = 0;
  }
  return true;
}

export function updateIslandFauna(
  isl: IslandDef,
  unlocked: boolean,
  dt: number,
  localHourDecimal: number,
  focus?: FocusPoint,
  immediate: boolean = false,
  weather: WeatherSnapshot = CLEAR_WEATHER,
  resources: readonly ResourceNode[] = []
): void {
  const d = getDecor(isl);
  if (d.fauna.length === 0) return;

  const hw = isl.w / 2 - 44;
  const hh = isl.h / 2 - 44;
  const canLand = (x: number, y: number): boolean => !blocked(x, y, 16);

  for (let i = 0; i < d.fauna.length; i++) {
    const a = d.fauna[i];
    const sp = a.species;

    a.targetAlpha = unlocked
      ? evaluateSpeciesPresence(localHourDecimal, a.windows, a.fadeHours, a.staggerHours)
      : 0;

    const delay = 0.45 + ((i * 7 + isl.id.length) % 11) * 0.43;
    const weatherManaged = unlocked && updateFaunaInRain(isl, a, dt, weather, resources, delay);
    if (immediate && !weatherManaged) {
      a.alpha = a.targetAlpha;
    } else {
      const rate = a.targetAlpha > a.alpha ? 1.4 : 1.1;
      a.alpha += (a.targetAlpha - a.alpha) * Math.min(1, dt * rate);
      if (Math.abs(a.targetAlpha - a.alpha) < 0.004) a.alpha = a.targetAlpha;
    }

    if (a.alpha <= 0.002 && a.targetAlpha <= 0.002) {
      continue;
    }

    a.phase += dt * (a.startledFor > 0 ? 6 : 1);
    if (weatherManaged) {
      if (a.bird && a.rainBehavior === 'seeking') updateShelterBirdWings(a, a.bird, dt);
      continue;
    }
    if (a.bird) {
      if (dt > 0) updateWorldBird(isl, a, a.bird, dt, focus, canLand);
      continue;
    }
    a.stateTimer -= dt;

    // Reação de animais terrestres e insetos à aproximação do jogador.
    if (focus && a.z < 6 && a.behavior !== 'fly') {
      const dx = a.x - focus.x;
      const dy = a.y - focus.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 76 && dist > 0.1) {
        const away = Math.atan2(dy, dx);
        a.targetX = clamp(a.x + Math.cos(away) * 95, isl.x - hw, isl.x + hw);
        a.targetY = clamp(a.y + Math.sin(away) * 95, isl.y - hh, isl.y + hh);
        if (sp.locomotion === 'flutter') {
          a.behavior = 'fly';
          a.targetZ = sp.cruiseAltitude;
          a.stateTimer = 1.6;
        } else {
          a.behavior = 'walk';
          a.stateTimer = 1.3;
        }
      }
    }

    // Transição entre ciclos de repouso, caminhada e voo
    if (a.stateTimer <= 0) {
      if (a.behavior === 'rest') {
        if (sp.locomotion === 'ground_hop' || sp.locomotion === 'ground_walk') {
          a.behavior = 'walk';
          a.targetZ = 0;
        } else {
          a.behavior = 'fly';
          a.targetZ = sp.cruiseAltitude;
        }
        chooseWaypoint(isl, a);
        a.stateTimer = sp.moveDuration[0] + Math.random() * (sp.moveDuration[1] - sp.moveDuration[0]);
      } else {
        a.behavior = 'rest';
        a.targetZ = sp.locomotion === 'nocturnal_glow' ? sp.cruiseAltitude * 0.65 : 0;
        a.stateTimer = sp.restDuration[0] + Math.random() * (sp.restDuration[1] - sp.restDuration[0]);
      }
    }

    // Saída gradual de cena quando a janela horária está encerrando
    const isDeparting = a.targetAlpha < 0.15 && a.alpha > 0.02;
    if (isDeparting && sp.airborne) {
      a.behavior = 'fly';
      a.targetZ = sp.cruiseAltitude + 26 * (1 - a.alpha);
    }

    // Atualização cinemática conforme estado
    if (a.behavior === 'fly') {
      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        chooseWaypoint(isl, a);
      } else {
        a.heading = Math.atan2(dy, dx);
        const flutter = sp.locomotion === 'flutter' ? Math.sin(a.phase * 3.4) * 14 : 0;
        const perp = a.heading + Math.PI / 2;
        a.x += (Math.cos(a.heading) * sp.speed + Math.cos(perp) * flutter) * dt;
        a.y += (Math.sin(a.heading) * sp.speed + Math.sin(perp) * flutter) * dt;
      }
      a.z += (a.targetZ - a.z) * Math.min(1, dt * 3.0);
    } else if (a.behavior === 'walk') {
      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        a.behavior = 'rest';
        a.stateTimer = sp.restDuration[0];
      } else {
        a.heading = Math.atan2(dy, dx);
        const hopBurst =
          sp.locomotion === 'ground_hop' ? 0.45 + 0.95 * Math.abs(Math.sin(a.phase * 7.5)) : 1;
        const nx = a.x + Math.cos(a.heading) * sp.speed * hopBurst * dt;
        const ny = a.y + Math.sin(a.heading) * sp.speed * hopBurst * dt;
        if (!blocked(nx, ny, 14)) {
          a.x = clamp(nx, isl.x - hw, isl.x + hw);
          a.y = clamp(ny, isl.y - hh, isl.y + hh);
        } else {
          chooseWaypoint(isl, a);
        }
      }
      a.z += (0 - a.z) * Math.min(1, dt * 6);
    } else {
      // rest
      a.z += (a.targetZ - a.z) * Math.min(1, dt * 3.2);
    }
  }
}

// ============================================================================
// Peças de desenho do terreno
// ============================================================================
let pointedFlower: Path2D | undefined;
let stackedFlower: Path2D | undefined;

function createPointedFlower(): Path2D {
  const w = 3.2;
  const path = new Path2D();
  path.moveTo(-w, -1);
  path.lineTo(-w * 0.5, -4.6);
  path.lineTo(0, -1.8);
  path.lineTo(w * 0.5, -4.6);
  path.lineTo(w, -1);
  path.quadraticCurveTo(w, 3.6, 0, 3.8);
  path.quadraticCurveTo(-w, 3.6, -w, -1);
  path.closePath();
  return path;
}

function createStackedFlower(): Path2D {
  const path = new Path2D();
  for (let i = 0; i < 4; i++) {
    const rx = 1.6 + i * 0.65;
    const y = i * 3.3 - 5.5;
    path.moveTo(rx, y);
    path.ellipse(0, y, rx, 1.8, 0, 0, TAU);
  }
  return path;
}

let daisy: Path2D | undefined;
let clover: Path2D | undefined;
let flowerHeart: Path2D | undefined;
let flowerSpot: Path2D | undefined;

function petals(count: number): Path2D {
  const shape = new Path2D();
  const radius = count === 5 ? 2.5 : 3;
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count;
    const px = count === 5 ? Math.cos(a) * 3.1 : i === 2 ? 0 : i === 0 ? -2.2 : 2.2;
    const py = count === 5 ? Math.sin(a) * 2.8 : i === 2 ? -1.8 : .6;
    shape.moveTo(px + radius, py);
    shape.arc(px, py, radius, 0, TAU);
  }
  return shape;
}

function drawFlower(ctx: CanvasRenderingContext2D, f: Flower, pal: Palette, sway: number, bend: number, pulse: number): void {
  const hx = f.x + sway;
  const hy = f.y - f.h + Math.abs(bend) * 0.25;

  ctx.strokeStyle = pal.stem;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y);
  ctx.quadraticCurveTo(f.x + sway * 0.2, f.y - f.h * 0.6, hx, hy);
  ctx.stroke();

  ctx.fillStyle = pal.leaf;
  ctx.beginPath();
  ctx.ellipse(f.x + sway * 0.15 + 2.4, f.y - f.h * 0.35, 2.7, 1.1, -0.5, 0, TAU);
  ctx.fill();

  const col = pal.flowers[f.col];
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(sway * (f.kind === 0 ? .105 : .055));
  ctx.scale(f.size * .87 * pulse, f.size * .84);
  ctx.fillStyle = col;
  if (f.kind === 0) {
    ctx.fill(daisy ??= petals(5));
    ctx.fillStyle = '#ffd35c';
    ctx.fill(flowerHeart ??= ellipsePath(0, 0, 1.9, 1.9));
  } else if (f.kind === 1) {
    ctx.fill(clover ??= petals(3));
  } else {
    ctx.fill(f.kind === 2 ? (pointedFlower ??= createPointedFlower()) : (stackedFlower ??= createStackedFlower()));
  }
  ctx.fillStyle = f.kind === 0 ? '#9e6234' : '#ffefaf';
  ctx.fill(flowerSpot ??= ellipsePath(-.55, -.65, 1.24, .92));
  ctx.restore();
}

interface AccentGeometry {
  body: Path2D;
  bodyColor: string;
  details: Path2D;
  detailsColor: string;
  rim?: Path2D;
}

interface StaticAccent extends AccentGeometry {
  shadow: Path2D;
}

const staticAccents = new WeakMap<Accent, StaticAccent>();
let accentShadow: Path2D | undefined;

function buildAccentGeometry(a: Accent): AccentGeometry {
  const body = new Path2D();
  const details = new Path2D();
  if (a.kind === 'shrub') {
    const tall = a.variant > 0.64;
    body.moveTo(-19, 1);
    body.bezierCurveTo(-23, -8, -16, -14, -10, -11);
    body.bezierCurveTo(-14, tall ? -31 : -21, 5, tall ? -32 : -22, 7, -14);
    body.bezierCurveTo(17, -20, 24, -7, 17, 1);
    body.quadraticCurveTo(0, 9, -19, 1);
    const leaves = new Path2D('M-18 -4Q-18 -13 -9 -10L-8 -6Q-5 -9 -2 -7L-5 -3Q-11 -1 -16 -6ZM-9 -13Q-6 -22 1 -19L-2 -16Q4 -19 6 -14L1 -15Q-3 -10 -9 -13M4 -7Q7 -15 15 -12L12 -10L17 -9Q14 -4 10 -6L5 -4Z');
    details.addPath(leaves,{d:tall?1.2:.94});
    return { body, bodyColor: '#305944', details, detailsColor: tall ? '#6f9c4b' : '#83ae5d' };
  }

  if (a.kind === 'crystal') {
    const peak = -12 - a.variant * 10;
    body.moveTo(-19, 3);
    body.lineTo(-15, -8);
    body.lineTo(-9, -10);
    body.lineTo(-6, -4);
    body.lineTo(-2, peak + 4);
    body.lineTo(5, peak);
    body.lineTo(12, peak + 4);
    body.lineTo(9, -5);
    body.lineTo(17, -9);
    body.lineTo(21, -5);
    body.lineTo(14, 4);
    body.lineTo(0, 6);
    body.closePath();
    details.moveTo(-6, 4);
    details.lineTo(-2, peak + 4);
    details.lineTo(5, peak);
    details.lineTo(12, peak + 4);
    details.lineTo(3, peak + 6);
    details.lineTo(1, 5);
    details.closePath();
    details.moveTo(9, -5);
    details.lineTo(17, -9);
    details.lineTo(21, -5);
    details.lineTo(12, -2);
    details.closePath();
    return { body, bodyColor: '#3a4b65', details, detailsColor: '#91b6c0' };
  }

  // Silhueta baixa e faces foscas para diferenciar os afloramentos dos nós de coleta.
  const peak = -10 - a.variant * 5;
  body.moveTo(-20, 2);
  body.lineTo(-13, -7);
  body.lineTo(-4, -6);
  body.lineTo(5, peak);
  body.lineTo(13, peak + 1);
  body.lineTo(19, -4);
  body.lineTo(15, 4);
  body.lineTo(-11, 6);
  body.closePath();
  details.moveTo(-19, 2);
  details.lineTo(-13, -7);
  details.lineTo(-4, -6);
  details.lineTo(5, peak);
  details.lineTo(13, peak + 1);
  details.lineTo(7, -5);
  details.lineTo(-3, 0);
  details.closePath();
  const rim = new Path2D();
  rim.moveTo(-2, -1);
  rim.lineTo(7, -5);
  rim.lineTo(13, peak + 1);
  return { body, bodyColor: '#57483e', details, detailsColor: '#af8b69', rim };
}

function drawAccent(ctx: CanvasRenderingContext2D, a: Accent, t: number): void {
  const shadow = accentShadow ??= ellipsePath(0, 2, 19, 6);
  const scaleX = a.variant < 0.5 ? a.size : -a.size;
  if (a.kind !== 'reeds') {
    let geometry = staticAccents.get(a);
    if (!geometry) {
      const local = buildAccentGeometry(a);
      const placement = { a: scaleX, d: a.size, e: a.x, f: a.y };
      const placed = (path: Path2D) => {
        const result = new Path2D();
        result.addPath(path, placement);
        return result;
      };
      geometry = {
        shadow: placed(shadow),
        body: placed(local.body),
        bodyColor: local.bodyColor,
        details: placed(local.details),
        detailsColor: local.detailsColor,
        rim: local.rim && placed(local.rim)
      };
      staticAccents.set(a, geometry);
    }
    ctx.fillStyle = 'rgba(19,39,34,0.23)';
    ctx.fill(geometry.shadow);
    ctx.fillStyle = geometry.bodyColor;
    ctx.fill(geometry.body);
    ctx.fillStyle = geometry.detailsColor;
    ctx.fill(geometry.details);
    if (geometry.rim) {
      ctx.strokeStyle = '#b37f61';
      ctx.lineWidth = 1.5 * a.size;
      ctx.stroke(geometry.rim);
    }
    return;
  }

  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(scaleX, a.size);
  ctx.fillStyle = 'rgba(19,39,34,0.23)';
  ctx.fill(shadow);
  ctx.strokeStyle = '#52775b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const sway = Math.sin(t * 1.7 + a.x * 0.04) * 3;
  for (let i = 0; i < 5; i++) {
    const tip = -7 + i * 5 + sway * (.7 + (i % 3) * .24) + Math.sin(t * 2.2 + i);
    const height = 11 + (i % 3) * 6 + a.variant * 5;
    ctx.moveTo((i - 2) * 3, 2);
    ctx.quadraticCurveTo((i - 2) * 3, -height * 0.65, tip, -height);
  }
  ctx.stroke();
  ctx.strokeStyle = '#c6bc85';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 1; i < 5; i++) {
    const tip = -7 + i * 5 + sway * (.7 + (i % 3) * .24) + Math.sin(t * 2.2 + i);
    const height = 11 + (i % 3) * 6 + a.variant * 5;
    ctx.moveTo(tip - 2, -height + 4);
    ctx.lineTo(tip + 1, -height - 3);
  }
  ctx.stroke();
  ctx.restore();
}

function mushroomPaths(r: number): NonNullable<Mushroom['paths']> {
  const shadow = ellipsePath(.8, 1, r * 1.3, r * .45);
  const stem = new Path2D();
  stem.moveTo(-r * .42, 0);
  stem.lineTo(-r * .3, -r * 1.2);
  stem.lineTo(r * .3, -r * 1.2);
  stem.lineTo(r * .42, 0);
  stem.quadraticCurveTo(0, r * .3, -r * .42, 0);
  const cap = new Path2D();
  cap.ellipse(0, -r * 1.15, r * 1.35, r, 0, Math.PI, TAU);
  cap.closePath();
  const dots = new Path2D();
  dots.arc(-r * .55, -r * 1.55, r * .2, 0, TAU);
  dots.arc(r * .35, -r * 1.8, r * .17, 0, TAU);
  return { shadow, stem, cap, dots };
}

function drawMushroom(ctx: CanvasRenderingContext2D, m: Mushroom, t?: number): void {
  const paths = m.paths ??= mushroomPaths(m.r);
  ctx.save();
  ctx.translate(m.x, m.y);
  if (t !== undefined) {
    const sq = Math.sin(t * 1.6 + m.ph) * .018;
    ctx.transform(1, 0, .055 * Math.cos(t * 1.3 + m.x), 1, 0, 0);
    ctx.scale(1 - sq, 1 + sq);
  }
  ctx.fillStyle = 'rgba(20,40,20,0.22)';
  ctx.fill(paths.shadow);
  ctx.fillStyle = '#f6e9cf';
  ctx.fill(paths.stem);
  ctx.fillStyle = CAP_COLORS[m.cap];
  ctx.fill(paths.cap);
  ctx.strokeStyle = '#77383172';
  ctx.lineWidth = .76;
  ctx.stroke(paths.cap);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill(paths.dots);
  ctx.restore();
}

// ============================================================================
// API Pública de Renderização do Terreno, Iluminação e Fauna
// ============================================================================

export function drawIslandHangings(
  ctx: CanvasRenderingContext2D,
  isl: IslandDef,
  t: number,
  view?: ViewRect
): void {
  if (!islandVisible(isl, view, 80)) return;
  const d = getDecor(isl);
  const pal = d.pal;
  const base = isl.y + isl.h / 2 + 7;
  const baseAlpha = ctx.globalAlpha;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < d.vines.length; i++) {
    const v = d.vines[i];
    if (!inView(view, v.x, base + v.len * 0.5, 60)) continue;

    ctx.fillStyle = pal.leaf;
    ctx.globalAlpha = baseAlpha * 0.5;
    ctx.beginPath();
    ctx.ellipse(v.x, base + 1, v.moss * 0.7, v.moss * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = baseAlpha;

    const s1 = Math.sin(t * 1.0 + v.ph + v.x * 0.01) * 3.2;
    const s2 = Math.sin(t + v.ph + v.x * .01 - .48) * 5.9 + Math.cos(t * 1.4 + v.ph);
    const p2x = v.x + s1;
    const p2y = base + v.len * 0.62;
    const p3x = v.x + s2;
    const p3y = base + v.len;

    ctx.strokeStyle = v.root ? '#6b4a2f' : pal.vine;
    ctx.lineWidth = v.root ? 2 : 2.4;
    ctx.beginPath();
    ctx.moveTo(v.x, base);
    ctx.quadraticCurveTo(v.x + s1 * 0.2, base + v.len * 0.3, p2x, p2y);
    ctx.quadraticCurveTo(p2x + s2 * 0.3, base + v.len * 0.85, p3x, p3y);
    ctx.stroke();

    if (!v.root) {
      ctx.fillStyle = pal.leaf;
      ctx.beginPath();
      ctx.ellipse(p2x + 3, p2y - 2, 3.4, 1.6, 0.6 + s1 * 0.05, 0, TAU);
      ctx.ellipse(p2x - 3, p2y + 3, 3.2, 1.5, -0.6 + s1 * 0.05, 0, TAU);
      ctx.ellipse(p3x + 2.4, p3y - 3, 3, 1.4, 0.5 + s2 * 0.05, 0, TAU);
      ctx.fill();
      if (v.bud) {
        ctx.fillStyle = pal.flowers[(i + 1) % pal.flowers.length];
        ctx.beginPath();
        ctx.arc(p3x, p3y + 1.5, 2.2, 0, TAU);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function nearResource(nodes: readonly ResourceFootprint[], x: number, y: number, padding: number): boolean {
  for (const node of nodes) {
    const r = node.radius + padding;
    const dx = node.x - x;
    const dy = node.y - y;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

function resourceLayoutMatches(
  nodes: readonly ResourceNode[], islandId: string, footprints: readonly ResourceFootprint[]
): boolean {
  let index = 0;
  for (const node of nodes) {
    if (node.islandId !== islandId) continue;
    const previous = footprints[index++];
    if (!previous || node.x !== previous.x || node.y !== previous.y || node.radius !== previous.radius) return false;
  }
  return index === footprints.length;
}

function getClearGround(isl: IslandDef, decor: Decor, nodes: readonly ResourceNode[]): GroundDecor {
  let groundByIsland = groundDecorByWorld.get(nodes);
  if (!groundByIsland) {
    groundByIsland = new WeakMap();
    groundDecorByWorld.set(nodes, groundByIsland);
  }

  const cached = groundByIsland.get(isl);
  if (cached && resourceLayoutMatches(nodes, isl.id, cached.footprints)) return cached.clear;

  // Keep depleted resource footprints, and snapshot coordinates because respawn moves the same node.
  const footprints: ResourceFootprint[] = [];
  for (const node of nodes) {
    if (node.islandId === isl.id) footprints.push({ x: node.x, y: node.y, radius: node.radius });
  }
  const clear: GroundDecor = {
    tufts: decor.tufts.map(tufts => tufts.filter(tuft => !nearResource(footprints, tuft.x, tuft.y, 4))),
    flowers: decor.flowers.filter(flower => !nearResource(footprints, flower.x, flower.y, flower.h + 5)),
    accents: decor.accents.filter(accent => !nearResource(footprints, accent.x, accent.y, 24 * accent.size)),
    mushrooms: decor.mushrooms.filter(mushroom => !nearResource(footprints, mushroom.x, mushroom.y, 12)),
    pebbles: decor.pebbles.filter(pebble => !nearResource(footprints, pebble.x, pebble.y, 5)),
    glints: decor.glints.filter(glint => !nearResource(footprints, glint.x, glint.y, 8))
  };
  groundByIsland.set(isl, { footprints, clear });
  return clear;
}

function ellipsePath(x: number, y: number, rx: number, ry: number): Path2D {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, 0, 0, TAU);
  return path;
}

interface TerrainLayer extends ViewRect {
  canvas: HTMLCanvasElement;
  accents?: HTMLCanvasElement;
  accentsInGround: boolean;
  scale: number;
  alpha: number;
  ground: GroundDecor;
}

const terrainLayers = new WeakMap<IslandDef, TerrainLayer>();
const MAX_ACCENT_CACHE_PIXELS = 1_100_000;
const vegetationInsideSurface = new WeakMap<Path2D, boolean>();

function canDrawVegetationWithoutClip(
  ctx: CanvasRenderingContext2D, surface: Path2D, decor: Decor
): boolean {
  const cached = vegetationInsideSurface.get(surface);
  if (cached !== undefined) return cached;

  // Keep the whole box beyond the uneven lip, including at the minimum zoom.
  const padding = 10;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const inside = (left: number, top: number, right: number, bottom: number) =>
    ctx.isPointInPath(surface, left - padding, top - padding) &&
    ctx.isPointInPath(surface, left - padding, bottom + padding) &&
    ctx.isPointInPath(surface, right + padding, top - padding) &&
    ctx.isPointInPath(surface, right + padding, bottom + padding);
  const insideRadius = (x: number, y: number, radius: number) => inside(x - radius, y - radius, x + radius, y + radius);

  // Resource footprints only remove decor, so a respawn cannot invalidate these bounds.
  const fits = decor.tufts.every(group => group.every(tuft => {
    // Two waves, gust and player displacement together reach 12.6 before height scaling.
    const sway = 1.26 * tuft.h;
    let left = tuft.x;
    let top = tuft.y;
    let right = tuft.x;
    for (const blade of tuft.blades) {
      left = Math.min(left, blade.startX, blade.controlX - sway * blade.controlSway, blade.endX - sway);
      top = Math.min(top, blade.controlY, blade.endY);
      right = Math.max(right, blade.startX, blade.controlX + sway * blade.controlSway, blade.endX + sway);
    }
    return inside(left - 1, top - 1, right + 3, tuft.y + 1);
  })) && decor.flowers.every(f => {
    const width = 9 + 6 * f.size;
    const head = 8 * f.size;
    return inside(f.x - width, f.y - f.h - head, f.x + width, Math.max(f.y + 1, f.y - f.h + 2 + head));
  }) && decor.accents.every(a => inside(a.x - 26 * a.size, a.y - 34 * a.size, a.x + 26 * a.size, a.y + 9 * a.size)) &&
    decor.mushrooms.every(m => insideRadius(m.x, m.y, 3 * m.r)) &&
    decor.glints.every(g => insideRadius(g.x, g.y, 1.1 * g.r + 0.5));
  ctx.restore();
  vegetationInsideSurface.set(surface, fits);
  return fits;
}

function drawStaticGround(
  ctx: CanvasRenderingContext2D, isl: IslandDef, d: Decor, pebbles: readonly Pebble[], view?: ViewRect
): void {
  drawIslandRelief(ctx, isl);
  const light = ctx.createLinearGradient(isl.x-isl.w*.38, isl.y-isl.h*.5, isl.x+isl.w*.4, isl.y+isl.h*.5);
  light.addColorStop(0, '#ffe99145');
  light.addColorStop(.5, '#ffe89111');
  light.addColorStop(1, '#132e5145');
  ctx.fillStyle = light;
  ctx.fillRect(isl.x-isl.w/2,isl.y-isl.h/2,isl.w,isl.h);
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#183c4240';
  ctx.stroke(getIslandSurfacePath(isl));
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffffae54';
  ctx.stroke(getIslandSurfacePath(isl));

  ctx.fillStyle = 'rgba(255,255,215,0.075)';
  for (let i = 0; i < d.patchesLight.length; i++) {
    const p = d.patchesLight[i];
    if (!inView(view, p.x, p.y, p.rx)) continue;
    ctx.fill(p.path ??= meadowPatch(p.x, p.y, p.rx, p.ry));
  }
  ctx.fillStyle = 'rgba(16,56,30,0.085)';
  for (let i = 0; i < d.patchesDark.length; i++) {
    const p = d.patchesDark[i];
    if (!inView(view, p.x, p.y, p.rx)) continue;
    ctx.fill(p.path ??= meadowPatch(p.x, p.y, p.rx, p.ry));
  }

  if (isl.id === 'hub') drawPlaza(ctx);
  drawBrushwork(ctx, isl);
  for (const p of pebbles) {
    if (!inView(view, p.x, p.y, 10)) continue;
    ctx.fillStyle = 'rgba(20,40,20,0.18)';
    ctx.fill(p.shadowPath ??= ellipsePath(p.x + 0.8, p.y + 1.2, p.rx * 1.1, p.rx * 0.55));
    ctx.fillStyle = '#c1b99c';
    ctx.fill(p.path ??= meadowPatch(p.x, p.y, p.rx, p.rx * .7));
  }
}

function drawGroundLayer(
  ctx: CanvasRenderingContext2D, isl: IslandDef, d: Decor, ground: GroundDecor, view: ViewRect | undefined, scale: number
): TerrainLayer | undefined {
  if (!scale) {
    drawStaticGround(ctx, isl, d, ground.pebbles, view);
    return;
  }
  const alpha = ctx.globalAlpha;
  const left = isl.x - isl.w / 2;
  const top = isl.y - isl.h / 2;
  let layer = terrainLayers.get(isl);
  const right = left + isl.w;
  const bottom = top + isl.h;
  const cropped = scale * scale * isl.w * isl.h > 1_100_000;
  const x0 = cropped && view ? Math.max(left, view.x0) : left;
  const y0 = cropped && view ? Math.max(top, view.y0) : top;
  const x1 = cropped && view ? Math.min(right, view.x1) : right;
  const y1 = cropped && view ? Math.min(bottom, view.y1) : bottom;
  if (layer?.scale !== scale || layer.alpha !== alpha || layer.ground !== ground ||
    x0 < layer.x0 || y0 < layer.y0 || x1 > layer.x1 || y1 > layer.y1) {
    // Em zoom alto, guarde só a parte visível e uma margem para a caminhada.
    const margin = 160 / scale;
    const bounds = {
      x0: Math.max(left, Math.floor(x0 - margin)), y0: Math.max(top, Math.floor(y0 - margin)),
      x1: Math.min(right, Math.ceil(x1 + margin)), y1: Math.min(bottom, Math.ceil(y1 + margin))
    };
    const width = Math.ceil((bounds.x1 - bounds.x0) * scale);
    const height = Math.ceil((bounds.y1 - bounds.y0) * scale);
    if (width * height > 3_300_000 || width > 4096 || height > 4096 || width <= 0 || height <= 0) {
      drawStaticGround(ctx, isl, d, ground.pebbles, view);
      return;
    }
    const canvas = layer?.canvas ?? document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const raster = canvas.getContext('2d')!;
    raster.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
    raster.globalAlpha = alpha;
    drawStaticGround(raster, isl, d, ground.pebbles);
    let accents: HTMLCanvasElement | undefined;
    let accentsInGround = false;
    if (canvas.width * canvas.height <= MAX_ACCENT_CACHE_PIXELS && ground.accents.length &&
      ground.accents.every(accent => accent.kind !== 'reeds')) {
      // The accents must stay above any grass that is drawn separately.
      accentsInGround = ground.tufts.every(group => group.length === 0);
      let paint = raster;
      if (!accentsInGround) {
        accents = layer?.accents ?? document.createElement('canvas');
        accents.width = canvas.width;
        accents.height = canvas.height;
        paint = accents.getContext('2d')!;
        paint.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
        paint.globalAlpha = alpha;
      }
      paint.lineCap = 'round';
      for (const accent of ground.accents) drawAccent(paint, accent, 0);
    }
    layer = { ...bounds, canvas, accents, accentsInGround, scale, alpha, ground };
    terrainLayers.set(isl, layer);
  }
  const { canvas } = layer;
  ctx.globalAlpha = 1;
  ctx.drawImage(canvas, layer.x0, layer.y0, canvas.width / scale, canvas.height / scale);
  ctx.globalAlpha = alpha;
  return layer;
}

// Na visão geral, cada planta cabe numa célula. O vento inclina a copa a
// partir da raiz, sem reconstruir milhares de curvas pequenas a cada quadro.
const CELL_W = 48;
const CELL_H = 44;
const COLUMNS = 32;
type Plant = Tuft | Flower | Mushroom;
interface MeadowAtlas {
  canvas: HTMLCanvasElement;
  cells: Map<Plant, number>;
}
const meadows = new WeakMap<Decor, MeadowAtlas>();

function meadowAtlas(decor: Decor): MeadowAtlas | undefined {
  const cached = meadows.get(decor);
  if (cached) return cached;
  const count = decor.tufts.reduce((n, group) => n + group.length, decor.flowers.length + decor.mushrooms.length);
  if (!count) return;
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * CELL_W;
  canvas.height = Math.ceil(count / COLUMNS) * CELL_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cells = new Map<Plant, number>();
  const place = (plant: Plant) => {
    const index = cells.size;
    cells.set(plant, index);
    ctx.setTransform(1, 0, 0, 1, index % COLUMNS * CELL_W + CELL_W / 2 - plant.x,
      Math.floor(index / COLUMNS) * CELL_H + CELL_H - 5 - plant.y);
  };
  ctx.lineCap = 'round';
  for (const [k, group] of decor.tufts.entries()) {
    ctx.strokeStyle = decor.pal.blades[k];
    ctx.lineWidth = k === 1 ? 1.8 : 1.5;
    for (const g of group) {
      place(g);
      ctx.beginPath();
      for (const blade of g.blades) {
        ctx.moveTo(blade.startX, g.y);
        ctx.quadraticCurveTo(blade.controlX, blade.controlY, blade.endX, blade.endY);
      }
      ctx.stroke();
    }
  }
  for (const m of decor.mushrooms) {
    place(m);
    drawMushroom(ctx, m);
  }
  for (const f of decor.flowers) {
    place(f);
    drawFlower(ctx, f, decor.pal, 0, 0, 1);
  }
  const atlas = { canvas, cells };
  meadows.set(decor, atlas);
  return atlas;
}

function drawPlant(
  ctx: CanvasRenderingContext2D, atlas: MeadowAtlas, plant: Plant, tilt: number, width = 1, height = 1
): void {
  const index = atlas.cells.get(plant)!;
  ctx.save();
  ctx.transform(width, 0, -tilt, height, plant.x, plant.y);
  ctx.drawImage(atlas.canvas, index % COLUMNS * CELL_W, Math.floor(index / COLUMNS) * CELL_H,
    CELL_W, CELL_H, -CELL_W / 2, 5 - CELL_H, CELL_W, CELL_H);
  ctx.restore();
}

interface Landscape extends ViewRect {
  canvas: HTMLCanvasElement;
  scale: number;
  alpha: number;
  frame: number;
  ground: GroundDecor;
  daylight: number;
}

const landscapes = new WeakMap<IslandDef, Landscape>();

function paintLandscape(
  ctx: CanvasRenderingContext2D, isl: IslandDef, time: number, view: ViewRect | undefined,
  focus: FocusPoint | undefined, lighting: IslandLighting | undefined, ground: GroundDecor, scale: number
): void {
  drawIslandCliff(ctx, isl);
  drawIslandHangings(ctx, isl, time, view);
  ctx.fillStyle = isl.edgeColor;
  ctx.fill(getIslandSurfacePath(isl, true));
  ctx.fillStyle = isl.topColor;
  ctx.fill(getIslandSurfacePath(isl));
  drawIslandGround(ctx, isl, time, view, focus, lighting, ground, scale);
}

export function drawIslandLandscape(
  ctx: CanvasRenderingContext2D, isl: IslandDef, time: number, view: ViewRect | undefined,
  focus: FocusPoint | undefined, lighting: IslandLighting | undefined, nodes: readonly ResourceNode[],
  scale: number, index: number
): void {
  const ground = getClearGround(isl, getDecor(isl), nodes);
  if (view && ctx.globalAlpha === 1 && insideIsland(view, isl)) {
    ctx.fillStyle = isl.topColor;
    ctx.fillRect(view.x0 - 1, view.y0 - 1, view.x1 - view.x0 + 2, view.y1 - view.y0 + 2);
    return drawIslandGround(ctx, isl, time, view, focus, lighting, ground, scale, true);
  }
  if (!scale || !view || scale > 1.2) return paintLandscape(ctx, isl, time, view, focus, lighting, ground, scale);

  // Inclui as raízes, a falésia e a margem de antialiasing. O recorte acompanha
  // a câmera em coordenadas de mundo, mesmo entre duas atualizações do vento.
  const left = isl.x - isl.w / 2 - 4;
  const top = isl.y - isl.h / 2 - 4;
  const right = left + isl.w + 8;
  const bottom = top + isl.h + 90;
  const x0 = Math.max(view.x0, left);
  const y0 = Math.max(view.y0, top);
  const x1 = Math.min(view.x1, right);
  const y1 = Math.min(view.y1, bottom);
  const alpha = ctx.globalAlpha;
  const daylight = lighting?.daylight ?? 1;
  const rate = scale < .6 ? 8 : 12;
  const frame = Math.floor(time * rate + index * .618);
  let layer = landscapes.get(isl);
  if (layer?.scale !== scale || layer.alpha !== alpha || layer.frame !== frame || layer.ground !== ground ||
    Math.abs(layer.daylight - daylight) > .005 || x0 < layer.x0 || y0 < layer.y0 || x1 > layer.x1 || y1 > layer.y1) {
    // Deixe folga para o deslocamento sem realocar o canvas a cada pixel.
    const margin = 64 / scale;
    const bounds = {
      x0: Math.max(left, Math.floor(x0 - margin)), y0: Math.max(top, Math.floor(y0 - margin)),
      x1: Math.min(right, Math.ceil(x1 + margin)), y1: Math.min(bottom, Math.ceil(y1 + margin))
    };
    const width = Math.ceil((bounds.x1 - bounds.x0) * scale / 64) * 64;
    const height = Math.ceil((bounds.y1 - bounds.y0) * scale / 64) * 64;
    if (width * height > 2_500_000 || width > 4096 || height > 4096) {
      return paintLandscape(ctx, isl, time, view, focus, lighting, ground, scale);
    }
    const canvas = layer?.canvas ?? document.createElement('canvas');
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const raster = canvas.getContext('2d')!;
    raster.save();
    raster.clearRect(0, 0, width, height);
    raster.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
    raster.globalAlpha = alpha;
    paintLandscape(raster, isl, time, bounds, focus, lighting, ground, scale);
    raster.restore();
    layer = { ...bounds, canvas, scale, alpha, frame, ground, daylight };
    landscapes.set(isl, layer);
  }
  const { canvas } = layer;
  ctx.globalAlpha = 1;
  ctx.drawImage(canvas, layer.x0, layer.y0, canvas.width / scale, canvas.height / scale);
  ctx.globalAlpha = alpha;
}

function drawIslandGround(
  ctx: CanvasRenderingContext2D,
  isl: IslandDef,
  t: number,
  view: ViewRect | undefined,
  focus: FocusPoint | undefined,
  lighting: IslandLighting | undefined,
  ground: GroundDecor,
  rasterScale: number,
  interior = false
): void {
  if (!islandVisible(isl, view, 40)) return;
  const d = getDecor(isl);
  const pal = d.pal;
  const baseAlpha = ctx.globalAlpha;
  const daylight = lighting?.daylight ?? 1;
  const surface = getIslandSurfacePath(isl);
  const vegetationNeedsClip = !interior && (rasterScale < .25 || !canDrawVegetationWithoutClip(ctx, surface, d));

  ctx.save();
  if (!interior) ctx.clip(surface);
  const layer = drawGroundLayer(ctx, isl, d, ground, view, rasterScale);
  if (!interior && !vegetationNeedsClip) {
    ctx.restore();
    ctx.save();
  }

  ctx.lineCap = 'round';
  // The per-tuft phases never change; expand sin(time + phase) once for each wave.
  // Below two pixels a curved stroke keeps its silhouette and skips triangulating a meadow.
  const tapered = rasterScale > 1.2;
  const atlas = rasterScale > 0 && !tapered ? meadowAtlas(d) : undefined;
  const windSin = Math.sin(t * 1.1) * 1.8;
  const windCos = Math.cos(t * 1.1) * 1.8;
  const rippleSin = Math.sin(t * 2.3) * .6;
  const rippleCos = Math.cos(t * 2.3) * .6;
  for (let k = 0; k < 3; k++) {
    const arr = ground.tufts[k];
    if (arr.length === 0) continue;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const g = arr[i];
      if (!inView(view, g.x, g.y, 33)) continue;
      const wave = windSin * g.phaseCos + windCos * g.phaseSin +
        rippleSin * g.rippleCos + rippleCos * g.rippleSin;
      const gust = Math.max(0, Math.sin(g.x * .012 + g.y * .006 - t * 1.7));
      const sway = (wave + gust * gust * 2.2 + bendFrom(g.x, g.y, focus)) * g.h / 10;
      if (atlas) {
        drawPlant(ctx, atlas, g, sway / g.h);
        continue;
      }
      for (const blade of g.blades) {
        ctx.moveTo(blade.startX, g.y);
        const cx = blade.controlX + sway * blade.controlSway;
        ctx.quadraticCurveTo(cx, blade.controlY, blade.endX + sway, blade.endY);
        if (tapered) ctx.quadraticCurveTo(cx + 1.8, blade.controlY, blade.startX + 2.3, g.y);
      }
    }
    if (atlas) continue;
    if (tapered) {
      ctx.fillStyle = pal.blades[k];
      ctx.fill();
    } else {
      ctx.strokeStyle = pal.blades[k];
      ctx.lineWidth = k === 1 ? 1.8 : 1.5;
      ctx.stroke();
    }
  }

  if (layer?.accents) {
    const { accents, scale } = layer;
    ctx.globalAlpha = 1;
    ctx.drawImage(accents, layer.x0, layer.y0, accents.width / scale, accents.height / scale);
    ctx.globalAlpha = baseAlpha;
  } else if (!layer?.accentsInGround) {
    for (const a of ground.accents) {
      if (!inView(view, a.x, a.y, 46)) continue;
      drawAccent(ctx, a, t);
    }
  }
  for (const m of ground.mushrooms) {
    if (!inView(view, m.x, m.y, 20)) continue;
    if (atlas) {
      const sq = Math.sin(t * 1.6 + m.ph) * .018;
      drawPlant(ctx, atlas, m, -.055 * Math.cos(t * 1.3 + m.x) * (1 + sq), 1 - sq, 1 + sq);
    } else drawMushroom(ctx, m, t);
  }
  for (const f of ground.flowers) {
    if (!inView(view, f.x, f.y, 42)) continue;
    const bend = bendFrom(f.x, f.y, focus) * .7;
    const sway = Math.sin(t * 1.4 + f.ph) * 1.5 + Math.sin(t * .8 + f.x * .01) * 1.1 + bend;
    const pulse = 1 + Math.sin(t * 2.1 + f.ph) * .07;
    if (atlas && !bend) drawPlant(ctx, atlas, f, sway / f.h, pulse);
    else drawFlower(ctx, f, pal, sway, bend, pulse);
  }

  // Brilhos de sol na grama (proporcionais à luz solar do horário)
  if (daylight > 0.2) {
    ctx.strokeStyle = '#fffbe0';
    ctx.lineWidth = 0.9;
    for (const g of ground.glints) {
      if (!inView(view, g.x, g.y, 6)) continue;
      const s = Math.sin(t * 1.7 + g.ph);
      if (s <= 0.1) continue;
      const a = s * s * s * daylight;
      const r = g.r * (0.6 + 0.5 * a);
      ctx.globalAlpha = baseAlpha * a * 0.85;
      ctx.beginPath();
      ctx.moveTo(g.x - r, g.y);
      ctx.lineTo(g.x + r, g.y);
      ctx.moveTo(g.x, g.y - r);
      ctx.lineTo(g.x, g.y + r);
      ctx.stroke();
    }
    ctx.globalAlpha = baseAlpha;
  }

  // Sombras suaves de nuvens durante o dia/crepúsculo
  if (daylight > 0.18) {
    if (!interior && !vegetationNeedsClip) ctx.clip(surface);
    const left = isl.x - isl.w / 2;
    const top = isl.y - isl.h / 2;
    ctx.fillStyle = `rgba(10,34,26,${(0.04 * daylight).toFixed(4)})`;
    for (let i = 0; i < d.shadows.length; i++) {
      const s = d.shadows[i];
      const span = isl.w + s.rx * 2;
      const px = left - s.rx + ((s.ph * span + t * s.speed) % span);
      const py = top + s.yFrac * isl.h;
      ctx.beginPath();
      ctx.ellipse(px, py, s.rx, s.ry, -.19, 0, TAU);
      ctx.ellipse(px - s.rx*.63, py+s.ry*.46, s.rx*.58, s.ry*.83, .17, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px, py, s.rx * 0.72, s.ry * 0.72, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Ilumina os arredores das lanternas da praça e dos cristais à noite. */
export function drawIslandLanternGlow(
  ctx: CanvasRenderingContext2D,
  isl: IslandDef,
  intensity: number,
  view?: ViewRect
): void {
  if (intensity <= 0.05 || (isl.id !== 'hub' && isl.id !== 'west_crystal') || !islandVisible(isl, view, 40)) return;

  ctx.save();
  if (!view || !insideIsland(view, isl)) ctx.clip(getIslandSurfacePath(isl));
  ctx.globalCompositeOperation = 'lighter';
  if (isl.id === 'hub') {
    ctx.globalAlpha *= intensity * .4;
    for (const x of [-95, 95]) {
      if (!inView(view, x, 0, 64)) continue;
      const glow = ctx.createRadialGradient(x, 0, 0, x, 0, 64);
      glow.addColorStop(0, '#ffcf7d');
      glow.addColorStop(1, 'rgba(255,207,125,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 64, -64, 128, 128);
    }
  } else {
    ctx.globalAlpha *= intensity * .16;
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, 260, 195, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Desenha fauna terrestre/pousada na camada do chão (antes de árvores/personagem). */
export function drawIslandGroundFauna(
  ctx: CanvasRenderingContext2D,
  isl: IslandDef,
  unlocked: boolean,
  t: number,
  view?: ViewRect
): void {
  if (!unlocked || !islandVisible(isl, view, 80)) return;
  const d = getDecor(isl);
  const baseAlpha = ctx.globalAlpha;

  for (let i = 0; i < d.fauna.length; i++) {
    const a = d.fauna[i];
    if (a.alpha <= 0.01) continue;
    if (!inView(view, a.x, a.y, 44)) continue;
    ctx.globalAlpha = baseAlpha * a.alpha;
    drawAnimalShadow(ctx, a);
    if (a.z <= 6) drawAnimal(ctx, a, t);
  }
  ctx.globalAlpha = baseAlpha;
}

/** Desenha fauna aérea e partículas ambientais sincronizadas com o horário local. */
export function drawIslandAmbient(
  ctx: CanvasRenderingContext2D,
  isl: IslandDef,
  unlocked: boolean,
  t: number,
  view?: ViewRect,
  lighting?: IslandLighting
): void {
  if (!unlocked || !islandVisible(isl, view, 140)) return;
  const d = getDecor(isl);
  const pal = d.pal;
  const baseAlpha = ctx.globalAlpha;
  const petalFactor = lighting?.petalFactor ?? 1;
  const fireflyFactor = lighting?.fireflyFactor ?? 0.5;

  // Pétalas à deriva (mais presentes durante o dia e amanhecer)
  if (petalFactor > 0.03) {
    for (let i = 0; i < d.petals.length; i++) {
      const p = d.petals[i];
      const u = frac(t / p.period + p.ph);
      const x = p.sx + u * 210 + Math.sin(u * 9 + p.ph) * 16;
      const y = p.sy + u * 145 + Math.sin(u * 15 + p.ph) * 10 + Math.sin(u * 36) * 2;
      if (!inView(view, x, y, 12)) continue;
      const a = Math.sin(u * Math.PI) * petalFactor;
      if (a < 0.04) continue;
      const spin = u * TAU * 2.5 + p.ph;
      ctx.globalAlpha = baseAlpha * a * 0.9;
      ctx.fillStyle = pal.petals[p.col];
      ctx.beginPath();
      ctx.ellipse(x, y, 1.2 + 2.4 * Math.abs(Math.cos(spin)), 1.6, spin * 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = baseAlpha;
  }

  // Fauna aérea configurada para a ilha (borboletas, pássaros em voo, gaivotas, mariposas, corujas)
  for (let i = 0; i < d.fauna.length; i++) {
    const a = d.fauna[i];
    if (a.alpha <= 0.01) continue;
    if (a.z <= 6) continue;
    if (!inView(view, a.x, a.y - a.z, 42)) continue;
    ctx.globalAlpha = baseAlpha * a.alpha;
    drawAnimal(ctx, a, t);
  }
  ctx.globalAlpha = baseAlpha;

  // Vaga-lumes crepusculares e noturnos
  if (fireflyFactor > 0.04) {
    ctx.fillStyle = pal.glow;
    for (let i = 0; i < d.fireflies.length; i++) {
      const f = d.fireflies[i];
      const g = Math.sin(t * 1.6 + f.ph);
      if (g <= 0.17) continue;
      const a = g * g * fireflyFactor;
      const x = f.ax + Math.sin(t * 0.31 + f.ph) * 46 + Math.sin(t * 0.83 + f.ph * 2.1) * 14;
      const y = f.ay + Math.cos(t * 0.27 + f.ph * 1.4) * 34 + Math.sin(t * 1.1 + f.ph) * 6;
      if (!inView(view, x, y, 14)) continue;

      ctx.globalAlpha = baseAlpha * a * .18;
      ctx.beginPath();
      ctx.arc(x, y, 3.2 + g * 4.4, 0, TAU);
      ctx.fill();

      ctx.globalAlpha = baseAlpha * a * .58;
      ctx.fillStyle = '#f2e7b2';
      const wing = 1 + Math.abs(Math.sin(t * 29 + f.ph)) * .7;
      ctx.beginPath();
      ctx.ellipse(x - 1.2, y - 0.8, wing, .52, -.48, 0, TAU);
      ctx.moveTo(x + 1.2 + wing, y - .8);
      ctx.ellipse(x + 1.2, y - 0.8, wing, .52, .48, 0, TAU);
      ctx.fill();

      ctx.globalAlpha = baseAlpha * a * .95;
      ctx.fillStyle = '#fff3b3';
      ctx.beginPath();
      ctx.ellipse(x, y + .35, .85, 1.35, .28, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.glow;
    }
    ctx.globalAlpha = baseAlpha;
  }
}

