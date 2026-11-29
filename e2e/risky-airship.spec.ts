import { expect, test } from '@playwright/test';

test('faz viagem segura, recupera uma carga perdida e retoma a escolta após recarregar', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const start = async () => {
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.evaluate(() => window.gameApp.loop.stop());
    await page.locator('#btnStartGame').click();
  };
  await start();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.cycle = 2;
    app.state.phase = 5;
    app.state.tutorialStep = 'done';
    for (const id of ['airshipDock', 'droneStation', 'eastBridge']) app.state.builds[id].built = true;
    app.state.upgrades.legendaryAutomationCore = 1;
    app.state.research.droneNavigation = true;
    app.state.droneFleet.technology = 2;
    app.state.droneFleet.explorer.owned = true;
    Object.assign(app.state.storage, { gears: 24, etherCryst: 18, planks: 28, stone: 16 });
    app.services.eventBus.emit('ui:refresh');
  });

  const open = () => page.locator('#btnOpenAirship').click();
  const modal = page.locator('#modalAirship');
  const close = () => modal.locator('[data-close-modal]').click();
  const advance = async (part = 1) => page.evaluate(part => {
    const app = window.gameApp;
    app.loop.stepSimulation(app.state.airship.duration * part + .1);
    app.render();
    app.services.ui.airshipModal.render(app.state, app.player, app.getStats());
  }, part);
  const getState = () => page.evaluate(() => window.gameApp.state);
  const citadel = modal.locator('#airship-route-celestial_citadel');
  const risk = citadel.locator('[data-risk-option]');
  const riskyLaunch = citadel.locator('[data-risk-route="celestial_citadel"]');

  await open();
  await modal.locator('[data-launch-route="cloud_village"]').click();
  await advance();
  await modal.locator('#btnCollectAirshipModal').click();
  const safe = await getState();
  expect(safe.storage).toMatchObject({ coins: 175, steamCore: 1, planks: 16, stone: 10 });
  expect(safe.merchant.voyages.cloud_village).toBe(1);

  await page.evaluate(() => Reflect.set(window.gameApp.services.airshipSystem, 'random', () => .05));
  await expect(riskyLaunch).toBeHidden();
  await risk.locator('summary').click();
  await riskyLaunch.click();
  await advance(.55);
  await expect(modal.locator('[data-flight-encounter]')).toContainText('Frente de tempestade');
  await advance();
  await modal.getByRole('button', { name: 'Recolher carga recuperada' }).click();
  const failed = await getState();
  expect(failed.storage).toMatchObject({ coins: 175, gears: 21, etherCryst: 16, relic: 0 });
  expect(failed.phase).toBe(5);
  expect(failed.cycle).toBe(2);
  expect(failed.merchant.voyages.celestial_citadel).toBeUndefined();

  await page.evaluate(() => Reflect.set(window.gameApp.services.airshipSystem, 'random', () => .95));
  await modal.locator('[data-airship-escort]').check();
  await expect(risk.locator('summary')).toContainText('25% de falha');
  await expect(riskyLaunch).toBeVisible();
  await riskyLaunch.click();
  await advance(.55);
  await expect(modal.locator('[data-flight-encounter]')).toContainText('Bando de Roc das Correntes');
  await close();
  await page.locator('#btnOpenWorkshop').click();
  const workshop = page.locator('#modalWorkshop');
  await workshop.getByRole('button', { name: 'Drones', exact: true }).click();
  await expect(workshop.locator('[data-fleet-survey="hill"]')).toBeDisabled();
  await workshop.locator('[data-close-modal]').click();
  const flight = (await getState()).airship.risky;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await start();
  expect((await getState()).airship.risky).toEqual(flight);
  await open();
  await advance();
  await modal.locator('#btnCollectAirshipModal').click();
  const success = await getState();
  expect(success.storage).toMatchObject({ coins: 2145, relic: 2, blueprints: 2 });
  expect(success.phase).toBe(6);
  expect(success.cycle).toBe(2);
  expect(success.merchant.voyages.celestial_citadel).toBe(1);
  expect(success.airship.risky).toBeUndefined();
  await expect(modal.locator('#btnCollectAirshipModal')).toHaveCount(0);
});
