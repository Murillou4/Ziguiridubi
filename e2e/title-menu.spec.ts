import { expect, test } from '@playwright/test';

test('abre ajuda e opções no menu inicial e devolve o foco ao fechar', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const title = page.locator('#titleScreen');
  const help = title.locator('#btnTitleHelp');
  const settings = title.locator('#btnTitleSettings');
  const start = title.locator('#btnStartGame');
  const helpDialog = page.locator('#modalHowToPlay');
  const settingsDialog = page.locator('#modalSettings');

  await expect(help).toBeEnabled();
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Como jogar' })).toBeVisible();
  await expect(helpDialog.locator('[data-close-modal]').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(helpDialog).toBeHidden();
  await expect(help).toBeFocused();

  await settings.click();
  await expect(page.getByRole('dialog', { name: 'Áudio e opções' })).toBeVisible();
  const mute = settingsDialog.locator('#btnMuteMusic');
  const wasMuted = await mute.getAttribute('aria-pressed');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', wasMuted === 'true' ? 'false' : 'true');
  await settingsDialog.locator('[data-close-modal]').first().click();
  await expect(settingsDialog).toBeHidden();
  await expect(settings).toBeFocused();
  expect(await page.evaluate(() => ({
    playing: window.gameApp.isPlaying,
    save: window.gameApp.services.saveService.load()
  }))).toEqual({ playing: false, save: null });

  await start.click();
  await expect(title).toBeHidden();
  await expect(page.locator('#hudLayer')).toBeVisible();
  await expect(page.locator('#gameCanvas')).toBeFocused();
  expect(await page.evaluate(() => window.gameApp.isPlaying)).toBe(true);

  await page.locator('#btnHowToPlay').click();
  await expect(page.locator('#hudLayer #modalHowToPlay').getByRole('dialog', { name: 'Como jogar' })).toBeVisible();
});

test('mantém as ações do menu ao alcance em telas móveis compactas', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Fluxo de menu em viewport com toque.');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const title = page.locator('#titleScreen');
  const heading = title.getByRole('heading', { name: 'Ziguiridubi' });

  for (const viewport of [{ width: 320, height: 568 }, { width: 640, height: 360 }]) {
    await page.setViewportSize(viewport);
    await expect(heading).toBeInViewport();
    for (const id of ['btnStartGame', 'btnTitleHelp', 'btnTitleSettings']) {
      await expect(title.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
    }
    expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  }

  const account = title.locator('#titleAccount');
  if (await account.isVisible()) {
    const summary = account.locator('summary');
    const panel = account.locator('[data-account-panel]');
    await expect(panel).toBeHidden();
    await summary.tap();
    await expect(panel).toBeVisible();
    await summary.tap();
    await expect(panel).toBeHidden();
  }
});
