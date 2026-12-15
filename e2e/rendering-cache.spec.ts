import { expect, test } from '@playwright/test';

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
