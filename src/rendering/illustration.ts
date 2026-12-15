const paths = new Map<string, Path2D>();

export function paint(ctx: CanvasRenderingContext2D, outline: string, fill: string, stroke = true): void {
  let path = paths.get(outline);
  if (!path) {
    path = new Path2D(outline);
    paths.set(outline, path);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
  if (stroke) ctx.stroke(path);
}

/** Para traços fixos da ilustração. Curvas animadas usam o caminho do próprio contexto. */
export function line(ctx: CanvasRenderingContext2D, outline: string, ink: string, width = 1): void {
  let path = paths.get(outline);
  if (!path) {
    path = new Path2D(outline);
    paths.set(outline, path);
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

export function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  rotation = 0
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fill();
}

export function glint(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color = '#fff3cb'): void {
  if (size < 0.1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  paint(ctx, 'M0 -1Q.09 -.1 .8 0Q.09 .1 0 1Q-.09 .1 -.8 0Q-.09 -.1 0 -1', color, false);
  ctx.restore();
}
