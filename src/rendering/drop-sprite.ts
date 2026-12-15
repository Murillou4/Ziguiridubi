import { createCacheCanvas } from './canvas-cache.ts';

type Context = CanvasRenderingContext2D;
type Paint<T> = (ctx: Context, palette: T, value: number) => void;

// Uma faixa por tipo de recurso, compartilhada entre os itens e níveis de zoom.
// As 17 amostras cobrem a oscilação de -1 a +1 de folhas e reflexos.
export function dropSprite<T>(paint: Paint<T>, wave?: (time: number, phase: number) => number) {
  const draw = spriteStrip(paint, 32, wave ? 16 : 0);
  return (ctx: Context, palette: T, time = 0, phase = 0): void =>
    draw(ctx, palette, wave ? wave(time, phase) : 0);
}

export function spriteStrip<T>(paint: Paint<T>, size: number, steps: number) {
  const cell = size * 3;
  let sheet: HTMLCanvasElement | undefined;
  return (ctx: Context, palette: T, value: number): void => {
    // Desenhar com transparência por operação preserva a composição original.
    if (ctx.globalAlpha !== 1) return paint(ctx, palette, value);
    if (!sheet) {
      const canvas = createCacheCanvas(() => { sheet = undefined; });
      canvas.width = cell * (steps + 1);
      canvas.height = cell;
      const raster = canvas.getContext('2d', { willReadFrequently: true });
      if (!raster) return paint(ctx, palette, value);
      raster.lineCap = raster.lineJoin = 'round';
      for (let i = 0; i <= steps; i++) {
        raster.setTransform(3, 0, 0, 3, (i + .5) * cell, cell / 2);
        paint(raster, palette, steps ? 2 * i / steps - 1 : 0);
      }
      sheet = canvas;
    }
    const index = Math.round((value + 1) * steps / 2);
    ctx.drawImage(sheet, index * cell, 0, cell, cell, -size / 2, -size / 2, size, size);
  };
}
