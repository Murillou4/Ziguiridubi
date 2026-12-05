import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Execute com o servidor Vite de desenvolvimento aberto para compor a capa com o jogo real.
const devUrl = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch();

try {
  const formats = [
    { filename: 'title-valley.webp', width: 1600, height: 1000, x: -315, y: 141, zoom: .94 },
    { filename: 'title-valley-mobile.webp', width: 900, height: 1420, x: 68, y: 284, zoom: 1.03 }
  ];

  for (const { filename, width, height, x, y, zoom } of formats) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(() => {
      let seed = 29001;
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
    });
    await page.goto(devUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.gameApp));

    const cover = await page.evaluate(({ x, y, zoom }) => {
      const app = window.gameApp;
      const { buildingSystem, renderer, worldSystem } = app.services;
      app.loop.stop();
      app.clock.setSimulatedHour(17.6);
      app.state.worldSeed = 29001;
      worldSystem.islands = worldSystem.islands.filter(island => island.id === 'hub');
      worldSystem.initNodes(app.state.worldSeed, app.state.worldLayout);
      const cloudPositions = [
        [-820, -202, 1.02], [-616, 177, 1.04], [-552, 453, .9],
        [-405, 574, 1.22], [-150, -387, .8], [22, 644, 1.8],
        [272, 585, 1.08], [516, 476, 1.22], [613, 77, .88], [745, -200, 1.15]
      ];
      worldSystem.clouds.length = cloudPositions.length;
      worldSystem.clouds.forEach((cloud, index) => {
        const [x, y, scale] = cloudPositions[index];
        Object.assign(cloud, { x, y, scale, alpha: .62, bobAmp: 0 });
      });
      for (const build of ['sawmill', 'furnace', 'gearWorkshop', 'airshipDock']) {
        app.state.builds[build].built = true;
      }

      renderer.camera.recenter(x, y);
      renderer.camera.zoom = zoom;
      const player = { ...app.player, x: 36, y: 51, facing: -.25 };
      const draw = time => renderer.render(
        app.state, player, app.getStats(), worldSystem, buildingSystem, [], [], time,
        null, false, app.clock.realTime
      );
      draw(1);
      draw(3.2);
      return renderer.canvas.toDataURL('image/webp', .88);
    }, { x, y, zoom });

    const data = cover.match(/^data:image\/webp;base64,(.+)$/)?.[1];
    if (!data) throw new Error('O navegador não gerou uma imagem WebP.');
    await writeFile(new URL(`../src/ui/assets/${filename}`, import.meta.url), Buffer.from(data, 'base64'));
    await page.close();
  }
} finally {
  await browser.close();
}
