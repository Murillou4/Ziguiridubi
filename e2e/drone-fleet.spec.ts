import { expect, test } from '@playwright/test';
import { DRONE_STATION_POSITION } from '../src/config/buildings.ts';
import { DRONE_SURVEYS } from '../src/config/droneFleet.ts';

test('evolui a frota, troca módulos e restaura a missão e a entrega do Explorador', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(180_000);
  const start = async () => {
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.evaluate(() => window.gameApp.loop.stop());
    await page.locator('#btnStartGame').click();
  };
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await start();
  await page.evaluate(station => {
    const app = window.gameApp;
    app.state.phase = 6;
    app.state.tutorialStep = 'done';
    for (const build of Object.values(app.state.builds)) build.built = true;
    Object.assign(app.state.upgrades, { relicCelestialCore: 1, legendaryAncestralEngineering: 1 });
    app.state.specialization = 'automataEngineer';
    app.state.research.materialRecovery = true;
    app.state.research.combatTraining = true;
    Object.assign(app.state.storage, { gears: 100, ironIngot: 100, steamCore: 100, etherCryst: 100, blueprints: 50, relic: 2, coins: 5000 });
    Object.assign(app.player, station);
    app.services.renderer.camera.recenter(station.x, station.y);
    app.services.eventBus.emit('ui:refresh');
    app.render();
  }, DRONE_STATION_POSITION);

  const workshop = page.locator('#modalWorkshop');
  const tab = (name: string) => workshop.getByRole('button', { name, exact: true }).click();
  const closeWorkshop = () => workshop.locator('[data-close-modal]').click();
  const moduleButton = (id: string) => workshop.locator(`[data-fleet-module="${id}"]`);
  const interact = async () => {
    if (isMobile) await page.locator('#touchBtnInteract').tap();
    else await page.keyboard.press('e');
  };
  const advance = (seconds: number) => page.evaluate(seconds => window.gameApp.loop.stepSimulation(seconds), seconds);
  const openDrones = async () => {
    await page.locator('#btnOpenWorkshop').click();
    await tab('Drones');
  };

  await interact();
  await expect(workshop.getByText('Adquira o Núcleo de Automação', { exact: false })).toBeVisible();
  await tab('Automação');
  await workshop.locator('[data-buy-upg="lumberDrone"]').click();
  await closeWorkshop();
  await advance(20);
  expect(await page.evaluate(() => window.gameApp.state.storage.wood)).toBeGreaterThan(0);

  await page.locator('#btnOpenWorkshop').click();
  await tab('Lendárias');
  await workshop.locator('[data-buy-upg="legendaryAutomationCore"]').click();
  await tab('Drones');
  await expect(workshop.locator('[data-fleet-tech]')).toHaveCount(0);
  await tab('Pesquisas');
  await workshop.locator('[data-research-buy="droneNavigation"]').click();
  await tab('Drones');
  await expect(workshop.getByText('Mk I', { exact: true })).toBeVisible();
  await moduleButton('cargo').click();
  await moduleButton('cargo').click();
  await expect(workshop.getByText(/capacidade 8/)).toBeVisible();
  await moduleButton('speed').click();
  await expect(moduleButton('speed')).toBeDisabled();
  await moduleButton('cargo').click();
  await moduleButton('speed').click();
  await expect(workshop.getByText(/capacidade 6/)).toBeVisible();

  await workshop.locator('[data-fleet-tech]').click();
  await expect(workshop.getByText('Mk II', { exact: true })).toBeVisible();
  const support = workshop.locator('[data-fleet-support]');
  await expect(support.locator('option[value="shield"]')).toBeDisabled();
  await support.selectOption('repair');
  await expect(workshop.getByText(/Reativa uma máquina/)).toBeVisible();
  await moduleButton('cargo').click();
  await workshop.locator('[data-fleet-mode]').selectOption('express');
  await expect(workshop.getByText(/Retorna após 4 unidades/)).toBeVisible();
  await workshop.locator('[data-fleet-explorer]').click();
  await expect(workshop.locator('[data-fleet-survey="hill"]')).toBeEnabled();
  await expect(workshop.locator('[data-fleet-survey="crystal"]')).toHaveCount(0);

  await workshop.locator('[data-fleet-tech]').click();
  await workshop.locator('[data-fleet-mode]').selectOption('distributed');
  await support.selectOption('shield');
  await moduleButton('magnet').click();
  await moduleButton('magnet').click();
  await expect(workshop.getByText(/encaixes usados · capacidade 8/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('estacao-modular.png') });
  await workshop.locator('[data-fleet-survey="crystal"]').click();
  await closeWorkshop();
  await advance(10);
  await page.evaluate(() => window.gameApp.services.eventBus.emit('save:request', { silent: true }));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await start();
  const before = await page.evaluate(() => {
    const { state, services } = window.gameApp;
    return { fleet: state.droneFleet, harvested: state.stats.totalHarvested, crystal: state.storage.etherCryst, relic: state.storage.relic, drones: services.droneSystem.drones.length };
  });
  expect(before.fleet).toMatchObject({ technology: 3,
    categories: { lumber: { equipped: ['speed', 'cargo', 'magnet'], mode: 'distributed', support: 'shield' } },
    explorer: { owned: true, active: 'crystal' }
  });
  expect(before.fleet.explorer.elapsed).toBeCloseTo(10);
  expect(before.drones).toBe(1);
  await advance(72);
  expect(await page.evaluate(() => window.gameApp.state.stats.totalHarvested)).toBeGreaterThan(before.harvested);
  await openDrones();
  await expect(workshop.getByText(/ao norte da saída da Ponte Oeste/)).toBeVisible();
  await closeWorkshop();
  await page.evaluate(site => {
    const app = window.gameApp;
    Object.assign(app.player, { x: site.x, y: site.y + 18 });
    app.services.renderer.camera.recenter(site.x, site.y);
    app.render();
  }, DRONE_SURVEYS.crystal);
  await page.screenshot({ path: testInfo.outputPath('deposito-explorado.png') });
  await interact();
  await interact();
  expect(await page.evaluate(() => window.gameApp.state.droneFleet.explorer.discoveries.crystal)).toBe('claimed');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await start();
  const after = await page.evaluate(() => window.gameApp.state.storage);
  expect(after).toMatchObject({ etherCryst: before.crystal + 4, relic: before.relic + 1 });
  await openDrones();
  await expect(workshop.getByText('Depósito recolhido.')).toBeVisible();
  expect(await workshop.locator('#upgradeList').evaluate(list => list.scrollWidth <= list.clientWidth + 1)).toBe(true);
});
