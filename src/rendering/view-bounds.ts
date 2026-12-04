import type { ViewRect } from './world-terrain.ts';

export function intersectsView(view: ViewRect, left: number, top: number, right: number, bottom: number): boolean {
  return view.x0 <= right && view.x1 >= left && view.y0 <= bottom && view.y1 >= top;
}
