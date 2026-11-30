import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { getBuildCenter } from '../src/config/buildings.ts';

const tick = (page: Page, seconds: number) => page.evaluate(seconds => {
  const app = window.gameApp;
  for (let i = 0; i < Math.round(seconds / .05); i++) app.loop.stepSimulation(.05);
  app.render();
}, seconds);

async function place(page: Page, id: string, offset = 0): Promise<void> {
  const center = getBuildCenter(id);
  await page.evaluate(({ x, y }) => {
    const app = window.gameApp;
    Object.assign(app.player, { x, y, vx: 0, vy: 0, moveTarget: null });
    app.services.renderer.camera.recenter(x, y);
    app.render();
  }, { x: center.x, y: center.y + offset });
}

async function prepareForecast(page: Page): Promise<void> {
  await page.evaluate(() => {
    const app = window.gameApp;
    const rain = Reflect.get(app.clock, 'rain');
    Reflect.set(rain, 'random', () => 0.9);
    rain.reset();
    rain.update(75);
    app.clock.setSimulatedHour(12);
  });
}

test('avisa sobre a tempestade diurna e permite construir e usar as três defesas', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(115_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.phase = 6;
    app.state.tutorialStep = 'done';
    app.state.builds.furnace.built = true;
    app.state.builds.sawmill.built = true;
    app.state.builds.droneStation.built = true;
    app.state.builds.gearWorkshop.built = true;
    Object.assign(app.state.storage, { stone: 50, ironIngot: 30, gears: 20, steamCore: 4, planks: 30, wood: 20, blueprints: 12 });
    app.services.eventBus.emit('ui:refresh');
  });
  const interact = () => isMobile ? page.locator('#touchBtnInteract').tap() : page.keyboard.press('e');
  const signalPresence = async () => {
    if (isMobile) {
      await page.locator('#touchBtnHit').tap();
    } else {
      await page.locator('#gameCanvas').focus();
      await page.keyboard.press('Space');
    }
  };
  const finishBuild = async (id: string) => {
    await place(page, id);
    await interact();
    await tick(page, .05);
    await expect(page.locator('#wicActionBtn')).toBeVisible();
    await interact();
    expect(await page.evaluate(id => window.gameApp.state.builds[id].built, id)).toBe(true);
  };

  await place(page, 'furnace', 45);
  await prepareForecast(page);
  await signalPresence();
  await tick(page, .05);
  await expect(page.locator('#stormNotice')).toContainText('Aviso de tempestade');
  await expect(page.locator('[data-storm-clock]')).toHaveText('10 s');
  expect(await page.evaluate(() => window.gameApp.clock.realTime.period)).toBe('day');
  await tick(page, 9.85);
  await expect(page.locator('#stormNotice')).toHaveAttribute('data-stage', 'warning');
  await tick(page, 1.5);
  await expect(page.locator('#stormNotice')).toHaveAttribute('data-stage', 'active');
  expect(await page.evaluate(() => Boolean(window.gameApp.stormSystem.strike))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('aviso-descarga.png') });
  await tick(page, 3.6);
  expect(await page.evaluate(() => window.gameApp.state.machines.furnace.disabledFor ?? 0)).toBeGreaterThan(0);

  await page.evaluate(() => {
    const app = window.gameApp;
    app.stormSystem.reset();
    app.state.defense.cooldown = 0;
    app.combatSystem.reset(app.state);
    delete app.state.machines.furnace.disabledFor;
  });
  await page.locator('#btnOpenWorkshop').click();
  const workshop = page.locator('#modalWorkshop');
  await workshop.getByRole('button', { name: 'Pesquisas', exact: true }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Proteção Climática' }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Defesa a Vapor' }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Manutenção de Campo' }).click();
  await workshop.locator('[data-close-modal]').click();
  await finishBuild('crystalLantern');
  await finishBuild('lightningRod');
  await finishBuild('steamTower');
  await interact();
  expect(await page.evaluate(() => window.gameApp.state.defense.ammo)).toBe(4);

  await place(page, 'furnace', 5);
  await prepareForecast(page);
  await signalPresence();
  const result = await page.evaluate(() => {
    const app = window.gameApp;
    // The discharge effect lasts only 0.4 s, so sample the frame in which it actually resolves.
    for (let frame = 0; frame < 340 && !app.stormSystem.discharge; frame++) app.loop.stepSimulation(.05);
    return { offline: app.state.machines.furnace.disabledFor ?? 0, redirected: app.stormSystem.discharge?.redirected,
      ammo: app.state.defense.ammo };
  });
  expect(result.offline).toBe(0);
  expect(result.redirected).toBe(true);
  expect(result.ammo).toBeLessThan(4);

  await page.evaluate(() => { window.gameApp.state.contracts = []; });
  await page.locator('#btnOpenMerchant').click();
  await page.locator('#merchantContractsTab').click();
  const contract = page.locator('#merchantContractsList .merchant-contract').filter({ hasText: 'Defesa · Fornalha de Pedra' });
  await expect(page.locator('#merchantContractsList .merchant-contract')).toHaveCount(3);
  await expect(contract).toContainText('Eventos defendidos · 0/1');
  await expect(contract.getByRole('button', { name: 'Entregar contrato' })).toHaveCount(0);
  await page.locator('#modalMerchant [data-close-modal]').click();
  await signalPresence();
  await tick(page, 26);
  await expect(page.locator('#stormNotice')).toHaveAttribute('data-stage', 'recovery');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
  await page.locator('#btnOpenMerchant').click();
  await page.locator('#merchantContractsTab').click();
  await expect(contract).toContainText('Eventos defendidos · 1/1');
  await contract.getByRole('button', { name: 'Entregar contrato' }).click();
  await expect(page.locator('#merchantContractsList .merchant-contract')).toHaveCount(3);
  await expect(page.locator('#merchantContractsList')).toContainText('Reputação do mercador · 1');
  await page.locator('#modalMerchant [data-close-modal]').click();

  await place(page, 'droneStation');
  await interact();
  const repair = workshop.locator('[data-service-equipment="steamTower"]');
  await expect(repair).toBeEnabled();
  await repair.click();
  await expect(repair).toHaveCount(0);
  await workshop.locator('[data-close-modal]').click();
  await finishBuild('repairPost');
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.defense.wear.furnace = 30;
    app.state.machines.furnace.disabledFor = 8;
  });
  await tick(page, .1);
  expect(await page.evaluate(() => window.gameApp.state.defense.wear.furnace)).toBe(14);
  expect(await page.evaluate(() => window.gameApp.state.machines.furnace.disabledFor)).toBeUndefined();
});
