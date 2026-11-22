import { expect, test } from '@playwright/test';
import { BASE_CONTRACT_TEMPLATES } from '../src/config/contracts.ts';

test('troca plantas dos contratos por pesquisas e aplica os efeitos após recarregar', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
  const titles = ['Relojoeiro Celeste', 'Observatório Astral', 'Observatório Astral'];
  const contracts = titles.map((title, index) => ({
    ...BASE_CONTRACT_TEMPLATES.find(template => template.title === title)!,
    id: `research-contract-${index}`
  }));
  await page.evaluate(contracts => {
    const app = window.gameApp;
    app.state.phase = 4;
    app.state.tutorialStep = 'done';
    for (const id of ['gearWorkshop', 'droneStation', 'airshipDock']) app.state.builds[id].built = true;
    app.state.upgrades.autoMachines = 1;
    Object.assign(app.state.storage, { gears: 15, ironIngot: 16, etherCryst: 6, planks: 1 });
    app.state.contracts = contracts;
    app.services.eventBus.emit('ui:refresh');
    app.render();
  }, contracts);

  const workshop = page.locator('#modalWorkshop');
  const merchant = page.locator('#modalMerchant');
  const researchTab = workshop.getByRole('button', { name: 'Pesquisas' });
  const recover = workshop.getByRole('button', { name: 'Pesquisar Reaproveitamento de Materiais' });
  const openResearch = async () => {
    await page.locator('#btnOpenWorkshop').click();
    await researchTab.click();
  };
  await openResearch();
  await expect(recover).toBeDisabled();
  await expect(workshop.getByText('Requer Reaproveitamento de Materiais')).toHaveCount(2);
  await workshop.locator('[data-close-modal]').click();

  await page.locator('#btnOpenMerchant').click();
  await merchant.getByRole('tab', { name: 'Contratos' }).click();
  for (const contract of contracts) await merchant.locator(`[data-ct-id="${contract.id}"]`).click();
  await merchant.locator('[data-close-modal]').click();

  await openResearch();
  await expect(workshop.locator('[data-research-balance]')).toHaveText('8');
  await recover.click();
  await workshop.getByRole('button', { name: 'Pesquisar Navegação de Drones' }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Cartografia Celeste' }).click();
  await expect(workshop.getByText('Pesquisa concluída', { exact: true })).toHaveCount(3);
  await expect(workshop.locator('[data-research-balance]')).toHaveText('0');
  const overflowing = await workshop.locator('#upgradeList').evaluate(list => {
    list.scrollTop = 0;
    return list.scrollWidth > list.clientWidth + 1;
  });
  expect(overflowing).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('pesquisas.png') });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
  expect(await page.evaluate(() => window.gameApp.state.research)).toEqual({
    materialRecovery: true, droneNavigation: true, celestialCartography: true, combatTraining: false, fieldMedicine: false, weatherproofing: false, steamDefense: false, fieldMaintenance: false
  });
  await page.locator('#btnOpenAirship').click();
  const crystalRoute = page.locator('#airshipRoutesGrid > div').filter({
    has: page.getByRole('heading', { name: 'Arquipélago de Cristal' })
  });
  await expect(crystalRoute).toContainText('3/3');
  await crystalRoute.getByRole('button', { name: 'Iniciar Expedição' }).click();

  await page.evaluate(() => window.gameApp.loop.stepSimulation(3));
  expect(await page.evaluate(() => window.gameApp.state.storage)).toMatchObject({
    planks: 0, ironIngot: 0, gears: 1, blueprints: 0
  });
});
