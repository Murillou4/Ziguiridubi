import { expect, test } from '@playwright/test';

test('preserva a vegetação já no primeiro quadro de cada zoom e ao recuperar as imagens', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.gameApp));
  const frames = await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    const { renderer, worldSystem } = app.services;
    const hub = worldSystem.islands.find(isl => isl.id === 'hub')!;
    const surface = document.createElement('canvas');
    surface.width = 600;
    surface.height = 360;
    const ctx = surface.getContext('2d', { willReadFrequently: true })!;
    const nodes: typeof worldSystem.nodes = [];
    const layers = new Set<HTMLCanvasElement>();
    const draw = ctx.drawImage;
    ctx.drawImage = function (...args: Parameters<typeof draw>) {
      if (args[0] instanceof HTMLCanvasElement) layers.add(args[0]);
      Reflect.apply(draw, ctx, args);
    } as typeof draw;
    // Clareira a noroeste da praça. A câmera muda sem avançar o vento.
    const render = (zoom: number, time = 2) => {
      const x = -240, y = -85;
      ctx.resetTransform();
      ctx.clearRect(0, 0, 600, 360);
      ctx.setTransform(zoom, 0, 0, zoom, 300 - x * zoom, 180 - y * zoom);
      const view = { x0: x - 300 / zoom, x1: x + 300 / zoom, y0: y - 180 / zoom, y1: y + 180 / zoom };
      renderer.worldRenderer.renderIslands(ctx, [hub], app.state, time, view, app.player, undefined, nodes, zoom);
      return surface.toDataURL();
    };
    const unstable: number[] = [];
    for (const zoom of [.25, .5, .51, .92, 1.1, 1.12, 1.19, 1.21, 2, 3, 1.12, 1]) {
      if (render(zoom) !== render(zoom)) unstable.push(zoom);
    }
    layers.clear();
    const close = render(3);
    const visibleLayers = layers.size;
    const animated = render(3, 3) !== close;
    render(2.5);
    const reused = layers.size === visibleLayers && render(3) === close;
    for (const layer of layers) {
      layer.getContext('2d')!.reset();
      layer.dispatchEvent(new Event('contextlost'));
      layer.dispatchEvent(new Event('contextrestored'));
    }
    return { unstable, visibleLayers, animated, reused, restored: render(3) === close };
  });
  expect(frames.unstable).toEqual([]);
  expect(frames.visibleLayers).toBeGreaterThanOrEqual(2);
  expect(frames.animated).toBe(true);
  expect(frames.reused).toBe(true);
  expect(frames.restored).toBe(true);
});

test('mantém o chão após mover a câmera além da margem sem avançar o relógio', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.gameApp));
  const frames = await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    const { renderer, worldSystem } = app.services;
    const surface = document.createElement('canvas');
    surface.width = 480;
    surface.height = 360;
    const ctx = surface.getContext('2d', { willReadFrequently: true })!;
    const hub = worldSystem.islands.find(isl => isl.id === 'hub')!;
    const render = (x: number) => {
      ctx.resetTransform();
      ctx.clearRect(0, 0, 480, 360);
      ctx.setTransform(3, 0, 0, 3, 240 - x * 3, 180);
      renderer.worldRenderer.renderIslands(ctx, [hub], app.state, 0,
        { x0: x - 80, x1: x + 80, y0: -60, y1: 60 }, app.player, undefined, worldSystem.nodes, 3);
      const pixels = ctx.getImageData(0, 0, 480, 360).data;
      return pixels.every((component, i) => i % 4 !== 3 || component === 255);
    };
    render(0);
    render(0);
    const plaza = surface.toDataURL();
    const opaque = [-330, -325, 330, 0].every(render);
    return { opaque, samePlaza: plaza === surface.toDataURL() };
  });
  expect(frames).toEqual({ opaque: true, samePlaza: true });
});

test('atualiza o minério no mesmo quadro após dano e reaparecimento', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.gameApp));
  const result = await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    const renderer = app.services.renderer.resourceRenderer;
    const surface = document.createElement('canvas');
    surface.width = surface.height = 128;
    const ctx = surface.getContext('2d', { willReadFrequently: true })!;
    const node = { ...app.services.worldSystem.nodes.find(n => n.type === 'iron')!, x: 1, y: 0 };
    const nodes = [node];
    const view = { x0: -64, y0: -64, x1: 64, y1: 64 };
    const render = () => {
      ctx.resetTransform();
      ctx.clearRect(0, 0, 128, 128);
      ctx.translate(64 - node.x, 64);
      renderer.beginFrame(1);
      renderer.prepareVisibleNodes(nodes, [], app.state, 100, view);
      renderer.renderNodes(ctx, app.getStats(), 0, app.player, false, false);
      return surface.toDataURL();
    };
    render();
    const intact = render();
    node.hp = 1;
    const damaged = render();
    node.hp = node.maxHp;
    const healed = render();
    node.x = -1;
    const moved = render();
    node.x = 1;
    return {
      damaged: damaged !== intact,
      healed: healed === intact,
      mirrored: moved !== intact,
      back: render() === intact
    };
  });
  expect(result).toEqual({ damaged: true, healed: true, mirrored: true, back: true });
});
