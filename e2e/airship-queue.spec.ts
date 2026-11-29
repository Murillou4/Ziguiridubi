import { expect, test } from '@playwright/test';
import { AIRSHIP_WAREHOUSE_POSITION } from '../src/config/buildings.ts';

test('guarda cargas, continua a fila e permite coletar com o dirigível em voo', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const start = async () => {
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.evaluate(() => window.gameApp.loop.stop());
    await page.locator('#btnStartGame').click();
  };
  await start();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.builds.airshipDock.built = true;
    Object.assign(app.state.storage, { planks: 40, stone: 20, ironIngot: 8, gears: 4 });
    app.services.eventBus.emit('ui:refresh');
  });

  const village = page.locator('[data-launch-route="cloud_village"]');
  const crystal = page.locator('[data-launch-route="crystal_archipelago"]');
  const queue = page.locator('#airshipQueue');
  const warehouse = page.locator('#airshipWarehouse');
  const snapshot = () => page.evaluate(() => window.gameApp.state);
  const advance = (seconds: number) => page.evaluate(seconds => {
    const app = window.gameApp;
    app.loop.stepSimulation(seconds);
    app.render();
    app.services.ui.airshipModal.render(app.state, app.player, app.getStats());
  }, seconds);

  await page.locator('#btnOpenAirship').click();
  await village.click();
  await expect(village).toHaveText('Adicionar à fila');
  await village.click();
  await crystal.click();
  await village.click();
  await queue.locator('summary').click();
  await expect(queue.locator('li')).toHaveCount(3);
  await queue.getByRole('button', { name: 'Cancelar expedição 3 da fila' }).click();
  await expect(queue.locator('li')).toHaveCount(2);
  expect((await snapshot()).storage).toMatchObject({ planks: 16, stone: 8, ironIngot: 0, gears: 0 });

  await advance(63);
  expect((await snapshot()).airship).toMatchObject({ activeRouteId: null, turnaround: expect.any(Number) });
  await expect(warehouse).toContainText('2 cargas entregues');
  expect((await snapshot()).storage).toMatchObject({ coins: 15, steamCore: 0 });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await start();
  await advance(4);
  expect((await snapshot()).airship.activeRouteId).toBe('crystal_archipelago');
  await page.locator('#btnCollectAirshipHud').click();
  await expect(warehouse).toContainText('2 cargas entregues');
  await expect(warehouse.getByText('320', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('armazem-do-cais.png') });
  await warehouse.getByRole('button', { name: 'Coletar tudo' }).click();
  const collected = await snapshot();
  expect(collected.storage).toMatchObject({ coins: 335, steamCore: 2 });
  expect(collected.merchant.voyages.cloud_village).toBe(2);
  expect(collected.airship.activeRouteId).toBe('crystal_archipelago');
  await expect(warehouse).toContainText('Vazio');

  await page.locator('#modalAirship [data-close-modal]').click();
  await page.evaluate(({ x, y }) => {
    const app = window.gameApp;
    Object.assign(app.player, { x, y: y + 28 });
    app.services.renderer.camera.recenter(x, y + 28);
    app.render();
  }, AIRSHIP_WAREHOUSE_POSITION);
  await page.screenshot({ path: testInfo.outputPath('deposito-no-mapa.png') });
  if (testInfo.project.use.isMobile) await page.locator('#touchBtnInteract').tap();
  else await page.keyboard.press('e');
  await expect(warehouse.getByRole('heading', { name: 'Armazém do cais' })).toBeFocused();
});
