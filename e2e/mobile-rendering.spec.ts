import { expect, test } from '@playwright/test';

test('mantém o menu visível quando o navegador recusa o canvas', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'A abertura estática protege o menu móvel.');
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      if (this.id === 'gameCanvas') {
        this.dataset.contextRequested = '';
        if (this.dataset.allowContext !== 'true') return null;
      }
      return Reflect.apply(getContext, this, args);
    } as typeof getContext;
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const canvas = page.locator('#gameCanvas');
  const start = page.locator('#btnStartGame');
  await expect(start).toBeEnabled();
  await expect(canvas).toBeHidden();
  expect(await canvas.getAttribute('data-context-requested')).toBeNull();

  await start.tap();
  await expect(page.locator('#gameStartError')).toBeVisible();
  await expect(page.locator('#titleScreen')).toBeVisible();
  await expect(page.locator('#gameBackdrop')).toBeVisible();
  await expect(canvas).toBeHidden();

  await canvas.evaluate(element => element.setAttribute('data-allow-context', 'true'));
  await start.tap();
  await expect(canvas).toBeVisible();
  await expect(page.locator('#gameStartError')).toBeHidden();
  await expect(page.locator('#titleScreen')).toBeHidden();
});

test('exibe o menu e a opção de recarregar quando o jogo não baixa', async ({ page }) => {
  await page.route(/\/(?:src\/main\.ts|assets\/game-[\w-]+\.js)(?:\?.*)?$/, route => route.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Ziguiridubi' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Recarregar a página' })).toBeVisible();
  await expect(page.locator('#gameBackdrop')).toBeVisible();
  await expect(page.locator('#gameCanvas')).toBeHidden();
});

for (const hour of [12, 0]) {
  test(`mantém o fundo estável ao abrir e redimensionar às ${hour}h`, async ({ page, isMobile }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date(2026, 11, 5, hour));
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const canvas = page.locator('#gameCanvas');
    const backdrop = page.locator('#gameBackdrop');
    if (isMobile) {
      await expect(backdrop).toBeVisible();
      const background = await backdrop.evaluate(async element => {
        const url = getComputedStyle(element).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1];
        const image = new Image();
        image.src = url ?? '';
        await image.decode();
        return image.naturalWidth;
      });
      expect(background).toBeGreaterThan(0);
      await expect(canvas).toHaveAttribute('data-frame-pending', '');
    }

    await page.locator('#btnStartGame').click();
    await expect(backdrop).toBeHidden();
    await expect(page.locator('#titleScreen')).toBeHidden();

    const pixels = await canvas.evaluate(element => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext('2d')!;
      const sample = () => Array.from(ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data);
      const before = sample();
      for (let i = 0; i < 6; i++) window.dispatchEvent(new Event('resize'));
      return { before, after: sample() };
    });
    expect(pixels.before[3]).toBe(255);
    expect(Math.max(...pixels.before.slice(0, 3))).toBeGreaterThan(10);
    expect(pixels.after).toEqual(pixels.before);

    const width = await canvas.evaluate(element => (element as HTMLCanvasElement).width);
    await page.setViewportSize(isMobile ? { width: 844, height: 390 } : { width: 900, height: 600 });
    await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).not.toBe(width);
    await expect.poll(() => canvas.evaluate(element => {
      const canvas = element as HTMLCanvasElement;
      const [r, g, b, a] = canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
      return a === 255 && Math.max(r, g, b) > 10;
    })).toBe(true);

    await canvas.dispatchEvent('contextlost');
    await expect(backdrop).toBeVisible();
    await canvas.dispatchEvent('contextrestored');
    await expect(backdrop).toBeHidden();

    if (isMobile) {
      for (const viewport of [{ width: 844, height: 390 }, { width: 320, height: 568 }]) {
        await page.setViewportSize(viewport);
        for (const id of ['touchJoystickZone', 'touchBtnHit', 'touchBtnDash', 'touchBtnInteract']) {
          await expect.poll(() => page.locator(`#${id}`).evaluate(control => {
            const { left, right, top, bottom, width, height } = control.getBoundingClientRect();
            const hit = document.elementFromPoint(left + width / 2, top + height / 2);
            return width >= 48 && height >= 48 && left >= 0 && top >= 0 &&
              right <= innerWidth && bottom <= innerHeight && control.contains(hit);
          })).toBe(true);
        }
      }
    } else {
      await expect(page.locator('#touchControls')).toBeHidden();
    }
    expect(errors).toEqual([]);
  });
}

test('move e aciona golpe e dash com dois dedos no Chromium', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'O protocolo de toque CDP exige Chromium.');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').tap();
  await expect(page.locator('#titleScreen')).toBeHidden();

  const touch = await context.newCDPSession(page);
  const at = async (selector: string, id: number, shiftX = 0) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`Controle ausente: ${selector}`);
    return { x: box.x + box.width / 2 + shiftX, y: box.y + box.height / 2, id };
  };
  const joystick = await at('#touchJoystickZone', 1, -25);
  const hit = await at('#touchBtnHit', 2);
  const dash = await at('#touchBtnDash', 2);

  const readActions = await page.evaluateHandle(() => {
    const actions = { swing: 0, dash: 0 };
    window.gameApp.services.eventBus.on('input:swing', () => actions.swing++);
    window.gameApp.services.eventBus.on('input:dash', () => actions.dash++);
    return actions;
  });
  const initialX = await page.evaluate(() => window.gameApp.player.x);

  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joystick] });
  await expect.poll(() => page.evaluate(() => window.gameApp.services.input.virtualJoystick.state.dx)).toBeLessThan(-.5);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joystick, hit] });
  await expect.poll(async () => (await readActions.jsonValue()).swing).toBe(1);
  await expect.poll(() => page.evaluate(() => {
    const app = window.gameApp;
    return Math.cos(app.player.swingAngleStart + app.getStats().swingArc * .55);
  })).toBeLessThan(-.9);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...joystick, x: 1 }, hit] });
  await expect.poll(() => page.evaluate(() => window.gameApp.player.x)).toBeLessThan(initialX - 5);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => window.gameApp.services.input.virtualJoystick.state.active)).toBe(false);

  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joystick, dash] });
  await expect.poll(async () => (await readActions.jsonValue()).dash).toBe(1);
  await expect.poll(() => page.evaluate(() => window.gameApp.player.dashDirX)).toBeLessThan(-.9);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => window.gameApp.services.input.virtualJoystick.state.dx)).toBe(0);
  expect(await readActions.jsonValue()).toEqual({ swing: 1, dash: 1 });

  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joystick] });
  await page.locator('#btnOpenWorkshop').evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.locator('#modalWorkshop')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.gameApp.services.input.virtualJoystick.state.active)).toBe(false);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

test('mantém a dica fora das barras e dos controles ao girar o celular', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Verifica o layout de toque.');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').tap();
  await expect(page.locator('#titleScreen')).toBeHidden();
  const hint = page.locator('.tutorial-hint');
  await expect(hint).toBeVisible();
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => hint.evaluate(el => {
      const box = el.getBoundingClientRect();
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) return ['tela'];
      return ['.hud-travel', '.hud-dock', '#touchJoystickZone', '.hud-touch-actions'].filter(selector => {
        const other = document.querySelector(selector)!.getBoundingClientRect();
        return box.left < other.right && box.right > other.left && box.bottom > other.top && box.top < other.bottom;
      });
    })).toEqual([]);
    await expect(page.locator('.hud-resources')).toBeVisible();
  }
});
