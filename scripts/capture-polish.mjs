import { chromium, devices } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [, , url, output] = process.argv;
if (!url || !output) throw new Error('Uso: node scripts/capture-polish.mjs <url> <pasta de capturas>');

const profiles = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  compacto: { ...devices['iPhone 13'], viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 }
};
const islands = [
  ['clareira', 0, 100],
  ['colina', 1080, 0],
  ['doca', 0, -700],
  ['cristal', -1080, 0],
  ['fronteira', 1980, 0]
];
const registry = {};
const browser = await chromium.launch();
try {
  for (const [profile, options] of Object.entries(profiles)) {
    const folder = join(output, profile);
    await mkdir(folder, { recursive: true });
    const context = await browser.newContext({ ...options, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.waitForFunction(() => !document.getElementById('btnStartGame').disabled);
    const snap = name => page.screenshot({ path: join(folder, `${name}.png`) });
    await page.evaluate(() => {
      const app = window.gameApp;
      app.loop.stop();
      app.clock.worldTime = 1;
      app.clock.setSimulatedHour(12);
      app.state.worldSeed = 29001;
      app.services.worldSystem.initNodes(29001, app.state.worldLayout);
      app.services.worldSystem.clouds.length = 0;
      app.render();
    });
    await snap('01-entrada');
    await page.locator('#btnStartGame').click();
    await page.locator('#titleScreen').waitFor({ state: 'hidden' });

    const scene = (x, y, zoom, hour) => page.evaluate(({ x, y, zoom, hour }) => {
      const app = window.gameApp;
      app.clock.setSimulatedHour(hour);
      const camera = app.services.renderer.camera;
      camera.recenter(x, y);
      camera.zoom = zoom;
      app.render();
    }, { x, y, zoom, hour });
    // Match the follow camera on small screens so the hint clears the explorer.
    const compact = options.viewport.width < 400;
    const playerY = await page.evaluate(() => window.gameApp.player.y);
    await scene(0, compact ? playerY : -28, compact ? 1 : 1.22, 12);
    await snap('02-primeiro-passo');

    const open = id => page.evaluate(id => {
      const app = window.gameApp;
      app.services.ui.openModal(id, () => app.state, () => app.player, () => app.getStats());
    }, id);
    const close = () => page.locator('[data-modal-backdrop]:visible .vale-close').click();
    for (const [id, name] of [
      ['modalHowToPlay', '03-controles'], ['modalTransfer', '04-transferencia'],
      ['modalSettings', '05-audio-e-opcoes'], ['modalMerchant', '06-mercador'],
      ['modalWorkshop', '07-oficina'], ['modalProjects', '08-projetos-iniciais']
    ]) {
      await open(id);
      await snap(name);
      if (id === 'modalSettings') {
        await page.locator('.settings-warehouse-art').scrollIntoViewIfNeeded();
        await snap('05-armazem-comparacao');
      }
      if (id === 'modalMerchant') {
        await page.getByRole('tab', { name: 'Contratos' }).click();
        await snap('06-mercador-contratos');
      }
      await close();
    }

    // Saved progression fixture for access to every island and endgame panel.
    await page.evaluate(() => {
      const app = window.gameApp;
      app.state.phase = 9;
      app.state.tutorialStep = 'done';
      for (const build of Object.values(app.state.builds)) build.built = true;
      Object.assign(app.state.upgrades, {
        toolPower: 3, relicCelestialCore: 1, legendaryGatheringMastery: 2,
        lumberDrone: 3, minerDrone: 3, ironDrone: 3, crystalDrone: 3
      });
      for (const resource of Object.keys(app.state.storage)) app.state.storage[resource] = 123456;
      // Let the fleet leave its spawn points before freezing the shots.
      app.state.droneFleet.technology = 3;
      for (const category of Object.values(app.state.droneFleet.categories)) category.mode = 'distributed';
      const { droneSystem, worldSystem } = app.services;
      droneSystem.syncDrones(app.state);
      droneSystem.drones.forEach((drone, i) => { drone.bobPhase = i * 2.4; });
      const stats = app.getStats();
      for (let frame = 0; frame < 75; frame++) {
        droneSystem.update(app.state, stats, worldSystem.nodes, worldSystem.islands, 1 / 60);
      }
      app.services.ui.refreshAll(() => app.state, () => app.player, () => app.getStats());
      app.render();
      app.clock.worldTime += 1;
    });

    for (const [name, x, y] of islands) {
      await scene(x, y + 20, options.viewport.width < 400 ? .28 : .63, 12);
      await snap(`ilha-${name}`);
    }
    await scene(0, compact ? playerY : -28, compact ? 1 : 1.22, 23);
    await snap('09-praca-a-noite');
    for (const [hour, label] of [[6.1, 'amanhecer'], [18.2, 'entardecer']]) {
      await scene(0, compact ? playerY : -28, compact ? 1 : 1.22, hour);
      await snap(`09-praca-${label}`);
    }
    await open('modalProjects');
    const projectSections = page.locator('#projectsSections button:visible');
    if (await projectSections.count()) {
      for (const button of await projectSections.all()) {
        await button.click();
        await snap(`projetos-${await button.getAttribute('aria-controls')}`);
      }
    } else {
      await snap('projetos-endgameProjects');
      await page.locator('#ascensionProjects').scrollIntoViewIfNeeded();
      await snap('projetos-ascensionProjects');
    }
    await close();
    await open('modalAirship');
    await snap('10-cais-rotas');
    await page.evaluate(() => {
      const app = window.gameApp;
      Object.assign(app.state.airship, { activeRouteId: 'celestial_citadel', duration: 85, elapsed: 62 });
      app.services.ui.airshipModal.render(app.state, app.player, app.getStats());
    });
    await snap('11-cais-em-voo');
    await page.evaluate(() => {
      const app = window.gameApp;
      Object.assign(app.state.airship, {
        completed: true, elapsed: 85, risky: { failed: true, escorted: false, hazard: 'storm' }
      });
      app.services.ui.airshipModal.render(app.state, app.player, app.getStats());
    });
    await snap('11-cais-carga-recuperada');
    await close();

    await open('modalWorkshop');
    for (const button of await page.locator('#upgradeTabs button').all()) {
      await button.click();
      const category = (await button.textContent()).trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
      await snap(`oficina-${category}`);
    }
    await close();
    await scene(0, 125, options.viewport.width < 400 ? .32 : .52, 12);
    registry[profile] = await page.evaluate(async () => {
      const app = window.gameApp;
      const costs = [];
      for (let frame = 0; frame < 48; frame++) {
        await new Promise(requestAnimationFrame);
        const start = performance.now();
        app.render();
        if (frame >= 8) costs.push(performance.now() - start);
      }
      costs.sort((a, b) => a - b);
      return { renderMedianaMs: costs[20], renderP95Ms: costs[37] };
    });
    registry[profile].errors = errors;
    await context.close();
  }
  await writeFile(join(output, 'metricas.json'), JSON.stringify(registry, null, 2));
} finally {
  await browser.close();
}
