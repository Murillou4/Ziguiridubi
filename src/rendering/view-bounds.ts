import type { ViewRect } from './world-terrain.ts';
import type { IslandDef } from '../domain/types.ts';

// Os cantos da superfície ocupam até 52 unidades. A folga cobre a borda
// irregular e a suavização mesmo na menor escala.
export function insideIsland(view: ViewRect, island: IslandDef): boolean {
  return view.x0 >= island.x - island.w / 2 + 64 && view.x1 <= island.x + island.w / 2 - 64 &&
    view.y0 >= island.y - island.h / 2 + 64 && view.y1 <= island.y + island.h / 2 - 64;
}

export function intersectsView(view: ViewRect, left: number, top: number, right: number, bottom: number): boolean {
  return view.x0 <= right && view.x1 >= left && view.y0 <= bottom && view.y1 >= top;
}
