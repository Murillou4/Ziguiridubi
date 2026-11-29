import { expect, test } from '@playwright/test';

test('forja o Coração Celeste e reaproveita as Relíquias Ancestrais na bancada', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Jornada de endgame no desktop.');
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    app.state.phase = 5;
    app.state.tutorialStep = 'done';
    for (const build of Object.values(app.state.builds)) build.built = true;
    Object.assign(app.state.storage, { gears: 26, etherCryst: 18 });
    app.services.eventBus.emit('ui:refresh');
  });

  const sail = page.locator('[data-buy-upg="relicAncestralSail"]');
  const compass = page.locator('[data-buy-upg="relicAmberCompass"]');
  const core = page.locator('[data-buy-upg="relicCelestialCore"]');
  const workshop = page.locator('#modalWorkshop');
  const airship = page.locator('#modalAirship');
  const citadel = page.locator('#airship-route-celestial_citadel');
  const openSpecials = async () => {
    await page.locator('#btnOpenWorkshop').click();
    await workshop.getByRole('button', { name: 'Especiais' }).click();
  };
  const flyAndCollect = async (seconds: number, coins: number) => {
    await page.locator('#btnOpenAirship').click();
    await expect(citadel).toContainText(`${seconds} s`);
    await expect(citadel).toContainText(`+${coins} Moedas`);
    await citadel.getByRole('button', { name: 'Iniciar Expedição' }).click();
    await airship.locator('[data-close-modal]').click();
    await page.evaluate(seconds => {
      const { loop } = window.gameApp;
      loop.stepSimulation(seconds + 1);
      loop.stepSimulation(0.15);
      loop.stepSimulation(0.15);
    }, seconds);
    await page.locator('#btnCollectAirshipHud').click();
    await airship.locator('#btnCollectAirshipModal').click();
    await airship.locator('[data-close-modal]').click();
  };

  await flyAndCollect(85, 1350);
  await expect(page.locator('#phaseBadge')).toContainText('Fase 6');
  await expect(page.locator('#objectiveTitle')).toHaveText('Coração Celeste');
  await openSpecials();
  await expect(workshop.getByText('Requer: Relíquia: Coração Celeste')).toHaveCount(2);
  await core.click();
  await expect(core).toHaveCount(0);
  await expect(sail).toBeDisabled();
  await expect(compass).toBeDisabled();
  await workshop.locator('[data-close-modal]').click();
  await expect(page.locator('#objectiveTitle')).toHaveText('Relíquias Ancestrais');

  await flyAndCollect(85, 1350);
  await openSpecials();
  await sail.click();
  await workshop.locator('[data-close-modal]').click();
  await flyAndCollect(71, 1350);
  await openSpecials();
  await compass.click();
  await expect(sail).toHaveCount(0);
  await expect(compass).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('reliquias-ancestrais.png') });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => window.gameApp.loop.stop());
  expect(await page.evaluate(() => window.gameApp.state.upgrades)).toMatchObject({
    relicCelestialCore: 1, relicAncestralSail: 1, relicAmberCompass: 1
  });
  await flyAndCollect(71, 1620);
  expect(await page.evaluate(() => window.gameApp.state.storage)).toMatchObject({
    coins: 4785, relic: 1, gears: 0, etherCryst: 0
  });
});
