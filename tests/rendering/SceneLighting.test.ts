import { describe, expect, it } from 'vitest';
import { LANTERN_RANGE, lanternRayDistance } from '../../src/rendering/SceneLighting.ts';

describe('Sombras do lampião', () => {
  const building = { x: 50, y: 0, rx: 10, ry: 8, rectangular: true };
  const tree = { x: 22, y: 0, rx: 4, ry: 3, rectangular: false };

  it('ilumina até a parte de trás do primeiro objeto no trajeto', () => {
    expect(lanternRayDistance(0, 0, 1, 0, LANTERN_RANGE, [building])).toBe(60);
    expect(lanternRayDistance(0, 0, 1, 0, LANTERN_RANGE, [building, tree])).toBeCloseTo(26);
  });

  it('usa o alcance inteiro quando o caminho está livre', () => {
    expect(lanternRayDistance(0, 0, 0, 1, LANTERN_RANGE, [building, tree])).toBe(LANTERN_RANGE);
    expect(lanternRayDistance(50, 0, 1, 0, LANTERN_RANGE, [building])).toBe(LANTERN_RANGE);
  });
});
