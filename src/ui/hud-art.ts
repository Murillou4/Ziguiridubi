type Painter = (ctx: CanvasRenderingContext2D) => void;
const painters = new WeakMap<HTMLCanvasElement, Painter>();

function paint(canvas: HTMLCanvasElement): void {
  const draw = painters.get(canvas);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !draw) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  draw(ctx);
  ctx.restore();
}

// Os ícones ficam parados por muitos quadros. Se o navegador apagar a
// superfície, repinte a ilustração atual sem esperar outra ação do jogador.
export function paintHudArt(canvas: HTMLCanvasElement | null, draw: Painter): void {
  if (!canvas) return;
  if (!painters.has(canvas)) canvas.addEventListener('contextrestored', () => paint(canvas));
  painters.set(canvas, draw);
  paint(canvas);
}
