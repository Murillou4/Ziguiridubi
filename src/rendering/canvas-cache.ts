// A resolução do desenho é independente do zoom aplicado pela câmera.
export const SPRITE_SCALE = 2;

/** Um canvas restaurado volta transparente. Descarte a entrada que usava os
 * pixels antigos para que o próximo desenho possa recriá-la sob demanda. */
export function createCacheCanvas(invalidate: () => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.addEventListener('contextlost', invalidate, { once: true });
  return canvas;
}
