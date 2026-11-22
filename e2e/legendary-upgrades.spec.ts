import { expect, test } from '@playwright/test';

test('abre os ramos lendários, compra os marcos e restaura a árvore do save', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => window.gameApp.loop.stop());
  const workshop = page.locator('#modalWorkshop');
  const legendary = workshop.getByRole('button', { name: 'Lendárias' });
  await page.locator('#btnOpenWorkshop').click();
  await expect(legendary).toHaveCount(0);
  await workshop.locator('[data-close-modal]').click();

  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.phase = 6;
    app.state.tutorialStep = 'done';
    for (const build of Object.values(app.state.builds)) build.built = true;
    Object.assign(app.state.storage, { relic: 5, etherCryst: 11, gears: 4, steamCore: 3, coins: 900 });
    app.services.eventBus.emit('ui:refresh');
    app.render();
  });
  await page.locator('#btnOpenWorkshop').click();
  await legendary.click();
  await expect(workshop.getByText('Requer: Relíquia: Coração Celeste')).toHaveCount(2);
  const gathering = workshop.getByRole('region', { name: 'Coleta e exploração' });
  const engineering = workshop.getByRole('region', { name: 'Máquinas e drones' });
  await expect(gathering.getByText('Requer: Maestria de Coleta')).toBeVisible();
  await expect(engineering.getByText('Requer: Engenharia Ancestral')).toBeVisible();

  await workshop.getByRole('button', { name: 'Especiais' }).click();
  await workshop.locator('[data-buy-upg="relicCelestialCore"]').click();
  await legendary.click();
  await expect(workshop.getByText('Forjado · os dois ramos estão disponíveis.')).toBeVisible();
  await gathering.locator('[data-buy-upg="legendaryGatheringMastery"]').click();
  await gathering.locator('[data-buy-upg="legendaryCelestialExpansion"]').click();
  await engineering.locator('[data-buy-upg="legendaryAncestralEngineering"]').click();
  await engineering.locator('[data-buy-upg="legendaryAutomationCore"]').click();

  await expect(workshop.getByText('Nível Máximo ✓')).toHaveCount(2);
  const hasOverflow = await workshop.locator('#upgradeList').evaluate(list => list.scrollWidth > list.clientWidth + 1);
  expect(hasOverflow).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('arvore-lendaria.png') });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => window.gameApp.loop.stop());
  expect(await page.evaluate(() => window.gameApp.state.upgrades)).toMatchObject({
    legendaryGatheringMastery: 1,
    legendaryAncestralEngineering: 1,
    legendaryAutomationCore: 1,
    legendaryCelestialExpansion: 1
  });
  expect(await page.evaluate(() => window.gameApp.getStats())).toMatchObject({
    gatheringDepletionBonus: 1,
    stationSpeedMult: 1.15
  });
  await page.locator('#btnOpenWorkshop').click();
  await legendary.click();
  await expect(gathering.getByText('Nv. 1/3')).toBeVisible();
  await expect(engineering.getByText('Nv. 1/3')).toBeVisible();
  await expect(workshop.getByText('Nível Máximo ✓')).toHaveCount(2);
});
