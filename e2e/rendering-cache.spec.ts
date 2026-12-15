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

test('restaura os atalhos e a instrução atual após perder os desenhos da interface', async ({ page }) => {
  await page.goto('/');
  await page.locator('#btnStartGame').click();
  await page.waitForFunction(() => window.gameApp?.isPlaying);
  const restored = await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    const hud = app.services.ui.hudView;
    hud.updateTutorial({ action: 'chop', x: 0, y: 0, lift: 0 }, 'keyboard');
    hud.updateTutorial({ action: 'mine', x: 0, y: 0, lift: 0 }, 'touch');
    const icons = document.querySelectorAll<HTMLCanvasElement>(
      '[data-dock-art], #tutorialActionIcon, #tutorialControlIcon, [data-ui-art], [data-warehouse-preview]'
    );
    return Array.from(icons, canvas => {
      const before = canvas.toDataURL();
      canvas.getContext('2d')!.reset();
      const blank = canvas.toDataURL();
      canvas.dispatchEvent(new Event('contextlost'));
      canvas.dispatchEvent(new Event('contextrestored'));
      return before !== blank && canvas.toDataURL() === before;
    });
  });
  expect(restored.length).toBeGreaterThanOrEqual(6);
  expect(restored).not.toContain(false);
});

test('mantém cada item visível, animado e disponível para coleta ao reutilizar a arte', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.gameApp));
  const result = await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    const { renderer, gatheringSystem } = app.services;
    const resources = [
      'wood', 'stone', 'ironOre', 'etherCryst', 'skyOre', 'etherFiber', 'planks', 'blueprints',
      'relic', 'coins', 'skySteel', 'etherThread', 'ironIngot', 'gears', 'steamCore'
    ] as const;
    const drops = resources.map((resource, i) => ({
      resource, x: 24 + i % 5 * 48, y: 28 + Math.floor(i / 5) * 48,
      z: 0, vx: 0, vy: 0, vz: 0, age: 6, seed: i * 825
    }));
    gatheringSystem.drops = drops;
    const surface = document.createElement('canvas');
    surface.width = 480;
    surface.height = 288;
    const ctx = surface.getContext('2d', { willReadFrequently: true })!;
    ctx.scale(2, 2);
    const sheets = new Set<HTMLCanvasElement>();
    const draw = ctx.drawImage;
    ctx.drawImage = function (...args: Parameters<typeof draw>) {
      if (args[0] instanceof HTMLCanvasElement) sheets.add(args[0]);
      Reflect.apply(draw, ctx, args);
    } as typeof draw;
    const render = (time: number) => {
      ctx.clearRect(0, 0, 240, 144);
      renderer.effectsRenderer.renderDrops(ctx, drops, time, { x0: 0, y0: 0, x1: 240, y1: 144 });
      return drops.map(({ x, y }) => ctx.getImageData(2 * x - 40, 2 * y - 48, 80, 80).data);
    };
    const first = render(4);
    const next = render(5);
    const count = sheets.size;
    render(4);
    const reused = count > 0 && sheets.size === count;
    for (const sheet of sheets) {
      sheet.getContext('2d')!.reset();
      sheet.dispatchEvent(new Event('contextlost'));
      sheet.dispatchEvent(new Event('contextrestored'));
    }
    const again = render(4);
    const missing = resources.filter((_, i) => !first[i].some((v, k) => k % 4 === 3 && v === 255));
    const frozen = resources.filter((_, i) => first[i].every((v, k) => v === next[i][k]));
    const changed = resources.filter((_, i) => first[i].some((v, k) => v !== again[i][k]));
    const picked: string[] = [];
    const stats = app.getStats();
    for (const { x, y } of [...drops]) {
      gatheringSystem.updateDrops({ ...app.player, x, y }, stats, 1 / 60, () => true, item => picked.push(item.resource));
    }
    return { reused, missing, frozen, changed, remaining: drops.length, collected: new Set(picked).size };
  });
  expect(result).toEqual({ reused: true, missing: [], frozen: [], changed: [], remaining: 0, collected: 15 });
});
