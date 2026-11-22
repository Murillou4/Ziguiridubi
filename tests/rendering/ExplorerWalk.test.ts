import { describe, expect, it } from 'vitest';
import { explorerWalkFrame } from '../../src/rendering/explorer-walk.ts';

describe('Passada do explorador', () => {
  it('avança pelas poses completas na ordem da passada quando o jogador percorre o mapa', () => {
    expect([0, 25.9, 26, 51.9, 52, 78, 103.9].map(explorerWalkFrame)).toEqual([0, 0, 1, 1, 2, 3, 3]);
  });

  it('volta à pose inicial ao completar o ciclo', () => {
    expect([104, 130, 156, 182, 208].map(explorerWalkFrame)).toEqual([0, 1, 2, 3, 0]);
  });
});
