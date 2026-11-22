import { expect, test } from '@playwright/test';

test('vende pelo valor anunciado, recupera demanda e libera exploração pela reputação', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.phase = 5;
    app.state.tutorialStep = 'done';
    app.state.builds.eastBridge.built = true;
    app.state.storage.etherCryst = 80;
    app.state.storage.wood = 1;
    app.state.merchant.reputation = 2;
    app.state.contracts = [{ id: 'entrega', title: 'Madeira ao Mercador', req: { wood: 1 }, coins: 10, blueprints: 1 }];
  });
  await page.locator('#btnOpenMerchant').click();
  const balance = () => page.evaluate(() => window.gameApp.state.storage.coins);
  const crystalRow = page.locator('.merchant-sale').filter({ hasText: 'Cristal Etéreo' });
  const bulk = crystalRow.locator('[data-sell-mode="all"]');
  const quoted = Number((await bulk.getAttribute('aria-label'))!.match(/por ([\d.]+) moedas/)![1].replaceAll('.', ''));
  const before = await balance();
  await bulk.click();
  expect(await balance()).toBe(before + quoted);
  await page.evaluate(() => {
    window.gameApp.state.storage.etherCryst = 2;
    const app = window.gameApp;
    app.services.ui.refreshActiveModalResources(app.state, app.player, app.getStats());
  });
  await expect(crystalRow).toContainText('Desvalorizado');
  await page.evaluate(() => {
    window.gameApp.loop.stepSimulation(151);
    const app = window.gameApp;
    app.services.ui.refreshActiveModalResources(app.state, app.player, app.getStats());
  });
  await expect(crystalRow).toContainText('145 moedas/un.');
  await expect(crystalRow).not.toContainText('Desvalorizado');
  await page.locator('#merchantContractsTab').click();
  await page.locator('[data-ct-id="entrega"]').click();
  await expect(page.locator('#merchantContractsList')).toContainText('Parceiro');
  const survey = page.locator('.merchant-contract').filter({ hasText: 'Prospecção na Colina' });
  await expect(survey).toContainText('0/1');
  await page.locator('#modalMerchant [data-close-modal]').click();
  await page.evaluate(() => {
    const app = window.gameApp;
    const node = app.services.worldSystem.nodes.find(node => node.type === 'iron')!;
    Object.assign(app.player, { x: node.x, y: node.y });
    app.loop.stepSimulation(.05);
  });
  await page.locator('#btnOpenMerchant').click();
  await expect(survey).toContainText('1/1');
  await survey.getByRole('button', { name: 'Entregar contrato' }).click();
  await expect(page.locator('#merchantContractsList .merchant-contract')).toHaveCount(3);
});
