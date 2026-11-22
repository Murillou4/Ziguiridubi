export type RandomSource = () => number;

const UINT32_RANGE = 0x100000000;

export function isWorldSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < UINT32_RANGE;
}

export function createWorldSeed(): number {
  return Math.floor(Math.random() * UINT32_RANGE);
}

export function createSeededRandom(seed: number): RandomSource {
  // Mulberry32. Alterar o algoritmo mudaria o mapa dos saves com seed.
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / UINT32_RANGE;
  };
}
