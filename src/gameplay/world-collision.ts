import { AIRSHIP_WAREHOUSE_POSITION, BLUEPRINTS_DEF, MERCHANT_POSITION, WAREHOUSE_POSITION, type BlueprintConfig } from '../config/buildings.ts';
import { ENDGAME_OBJECTIVES } from '../config/endgameObjectives.ts';
import { isEndgameSiteAvailable } from '../domain/Endgame.ts';
import type { GameState, ResourceNode } from '../domain/types.ts';

export const PLAYER_FEET_OFFSET = 14;
export const PLAZA_BUILDING_BASE_OFFSET = 24;
const PLAYER_HALF_WIDTH = 6;
const PLAYER_HALF_DEPTH = 4;
const stations = [MERCHANT_POSITION, WAREHOUSE_POSITION];
const buildings = BLUEPRINTS_DEF.filter(bp => !bp.isBridge);
const endgameSites = Object.values(ENDGAME_OBJECTIVES);
const STATION_HALF_WIDTH = 43;
const STATION_HALF_DEPTH = 10;
const DOCK_WAREHOUSE_HALF_WIDTH = 23;
const DOCK_WAREHOUSE_HALF_DEPTH = 10;

export function resourceGroundOffset(node: ResourceNode): number {
  switch (node.type) {
    case 'tree': return 16;
    case 'iron': return 14;
    default: return 10;
  }
}

export function buildingGroundY(bp: BlueprintConfig): number {
  return bp.y + bp.h / 2 + 8;
}

export function plazaBuildingGroundY(y: number): number {
  return y + PLAZA_BUILDING_BASE_OFFSET - 8;
}

function overlapsFeet(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const dx = (x - cx) / (rx + PLAYER_HALF_WIDTH);
  const dy = (y - cy) / (ry + PLAYER_HALF_DEPTH);
  return dx * dx + dy * dy < 1;
}

function buildingHalfWidth(bp: BlueprintConfig): number {
  return bp.w <= 48 ? 17 : bp.id === 'airshipDock' ? 38 : 33;
}

function buildingHasStructure(state: GameState, bp: BlueprintConfig): boolean {
  const build = state.builds[bp.id];
  return !!build && (build.built || Object.values(build.paid ?? {}).some(amount => amount > 0));
}

function resourceHalfWidth(node: ResourceNode): number {
  if (node.type !== 'tree') return node.radius * .8;
  return Math.abs(Math.round(node.x * 3 + node.y)) % 3 === 0 ? 5 : 8;
}

function resourceHalfDepth(node: ResourceNode): number {
  return node.type === 'tree' ? 5 : node.radius * .43;
}

export interface LightOccluder {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rectangular: boolean;
}

/** A luz e a colisão compartilham as bases sólidas do cenário. */
export function getLightOccluders(
  state: GameState, nodes: readonly ResourceNode[], x: number, y: number, range: number
): LightOccluder[] {
  const occluders: LightOccluder[] = [];
  const nearby = (cx: number, cy: number, rx: number, ry: number) =>
    Math.abs(cx - x) < range + rx && Math.abs(cy - y) < range + ry;
  for (const station of stations) {
    const cx = station.x + 4;
    const cy = plazaBuildingGroundY(station.y);
    if (nearby(cx, cy, STATION_HALF_WIDTH, STATION_HALF_DEPTH)) {
      occluders.push({ x: cx, y: cy, rx: STATION_HALF_WIDTH, ry: STATION_HALF_DEPTH, rectangular: true });
    }
  }
  for (const bp of buildings) {
    const cx = bp.x + bp.w / 2;
    const cy = buildingGroundY(bp);
    const rx = buildingHalfWidth(bp);
    const ry = bp.w <= 48 ? 11 : 16;
    if (nearby(cx, cy, rx, ry) && buildingHasStructure(state, bp)) {
      occluders.push({ x: cx, y: cy, rx, ry, rectangular: true });
    }
  }
  const { x: cargoX, y: cargoY } = AIRSHIP_WAREHOUSE_POSITION;
  if (state.builds.airshipDock?.built && nearby(cargoX, cargoY, DOCK_WAREHOUSE_HALF_WIDTH, DOCK_WAREHOUSE_HALF_DEPTH)) {
    occluders.push({ x: cargoX, y: cargoY, rx: DOCK_WAREHOUSE_HALF_WIDTH, ry: DOCK_WAREHOUSE_HALF_DEPTH, rectangular: true });
  }
  for (const site of endgameSites) {
    if (nearby(site.x, site.y, 32, 12) && isEndgameSiteAvailable(state, site)) {
      occluders.push({ x: site.x, y: site.y, rx: 32, ry: 12, rectangular: true });
    }
  }
  for (const node of nodes) {
    if (node.depleted || !nearby(node.x, node.y, node.radius, node.radius)) continue;
    occluders.push({
      x: node.x, y: node.y + resourceGroundOffset(node),
      rx: resourceHalfWidth(node), ry: resourceHalfDepth(node), rectangular: false
    });
  }
  return occluders;
}

export function hasWorldObstacle(state: GameState, nodes: readonly ResourceNode[], x: number, y: number): boolean {
  const feetY = y + PLAYER_FEET_OFFSET;
  const { x: cargoX, y: cargoY } = AIRSHIP_WAREHOUSE_POSITION;
  if (state.builds.airshipDock?.built && overlapsFeet(x, feetY, cargoX, cargoY, DOCK_WAREHOUSE_HALF_WIDTH, DOCK_WAREHOUSE_HALF_DEPTH)) return true;
  for (const station of stations) {
    // Fundação retangular, com folga arredondada para deslizar pelos cantos.
    const dx = Math.max(0, Math.abs(x - station.x - 4) - STATION_HALF_WIDTH);
    const dy = Math.max(0, Math.abs(feetY - plazaBuildingGroundY(station.y)) - STATION_HALF_DEPTH);
    if ((dx / PLAYER_HALF_WIDTH) ** 2 + (dy / PLAYER_HALF_DEPTH) ** 2 < 1) return true;
  }
  for (const bp of buildings) {
    if (overlapsFeet(x, feetY, bp.x + bp.w / 2, buildingGroundY(bp), buildingHalfWidth(bp), bp.w <= 48 ? 11 : 16) &&
        buildingHasStructure(state, bp)) return true;
  }
  for (const site of endgameSites) {
    if (overlapsFeet(x, feetY, site.x, site.y, 32, 12) && isEndgameSiteAvailable(state, site)) return true;
  }
  for (const node of nodes) {
    if (node.depleted || Math.abs(x - node.x) > node.radius + PLAYER_HALF_WIDTH) continue;
    if (overlapsFeet(x, feetY, node.x, node.y + resourceGroundOffset(node),
      resourceHalfWidth(node), resourceHalfDepth(node))) return true;
  }
  return false;
}
