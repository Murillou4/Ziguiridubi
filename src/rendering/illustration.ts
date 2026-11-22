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
