export interface WalkPoint {
  x: number;
  y: number;
}

export type PlayerClearance = (x: number, y: number) => boolean;
export const COLLISION_STEP = 4;
const GRID = 16;
const SEARCH_LIMIT = 2400;
const NEIGHBORS = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]
] as const;

export function isPlayerLineClear(from: WalkPoint, to: WalkPoint, canOccupy: PlayerClearance): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / COLLISION_STEP));
  for (let i = 1; i <= steps; i++) {
    if (!canOccupy(from.x + dx * i / steps, from.y + dy * i / steps)) return false;
  }
  return true;
}

export function findClearPlayerPosition(point: WalkPoint, canOccupy: PlayerClearance): WalkPoint | undefined {
  for (let radius = 4; radius <= 96; radius += 4) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const x = point.x + Math.cos(angle) * radius;
      const y = point.y + Math.sin(angle) * radius;
      if (canOccupy(x, y)) return { x, y };
    }
  }
}

interface SearchNode extends WalkPoint {
  i: number;
  j: number;
  cost: number;
  score: number;
  parent?: SearchNode;
}

export function findPlayerRoute(
  start: WalkPoint, target: WalkPoint, arrivalRange: number, canOccupy: PlayerClearance
): WalkPoint[] | undefined {
  const approach = (from: WalkPoint): WalkPoint => {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= arrivalRange - 1) return from;
    const fraction = (distance - arrivalRange + 1) / distance;
    return { x: from.x + dx * fraction, y: from.y + dy * fraction };
  };
  const direct = approach(start);
  if (isPlayerLineClear(start, direct, canOccupy)) return [direct];

  const root: SearchNode = {
    x: start.x, y: start.y, i: 0, j: 0, cost: 0,
    score: Math.hypot(target.x - start.x, target.y - start.y) - arrivalRange
  };
  const frontier = [root];
  const visited = new Map<string, SearchNode>([['0:0', root]]);
  const key = (i: number, j: number) => `${i}:${j}`;
  const clearance = new Map<string, boolean>();

  for (let count = 0; frontier.length > 0 && count < SEARCH_LIMIT; count++) {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].score <= frontier[best].score) best = i;
    }
    const next = frontier[best];
    frontier[best] = frontier[frontier.length - 1];
    frontier.pop();
    if (visited.get(key(next.i, next.j)) !== next) continue;

    const fromGoal = Math.hypot(next.x - target.x, next.y - target.y);
    if (fromGoal <= arrivalRange + GRID * 2) {
      const end = approach(next);
      if (isPlayerLineClear(next, end, canOccupy)) {
        const path: WalkPoint[] = [end];
        for (let node = next; node.parent; node = node.parent) path.push({ x: node.x, y: node.y });
        path.reverse();
        // Pula pontos intermediários sempre que o trajeto direto estiver livre.
        const route: WalkPoint[] = [];
        let anchor = start;
        for (let i = 0; i < path.length; i++) {
          let furthest = i;
          while (furthest + 1 < path.length && isPlayerLineClear(anchor, path[furthest + 1], canOccupy)) furthest++;
          anchor = path[furthest];
          route.push(anchor);
          i = furthest;
        }
        return route;
      }
    }

    for (const [di, dj] of NEIGHBORS) {
      const i = next.i + di;
      const j = next.j + dj;
      const id = key(i, j);
      const x = start.x + i * GRID;
      const y = start.y + j * GRID;
      const cost = next.cost + GRID * (di && dj ? Math.SQRT2 : 1);
      const previous = visited.get(id);
      if (previous && previous.cost <= cost) continue;
      if (!clearance.has(id)) clearance.set(id, canOccupy(x, y));
      if (!clearance.get(id) || !isPlayerLineClear(next, { x, y }, canOccupy)) continue;
      const score = cost + Math.max(0, Math.hypot(target.x - x, target.y - y) - arrivalRange);
      const node = { i, j, x, y, cost, score, parent: next };
      visited.set(id, node);
      frontier.push(node);
    }
  }
}
