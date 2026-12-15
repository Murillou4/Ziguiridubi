import { expect, test } from '@playwright/test';
import { getBuildCenter, WAREHOUSE_POSITION } from '../src/config/buildings.ts';

test('vai da primeira coleta até a abertura do endgame', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    app.clock.setSimulatedHour(12);
    app.state.worldSeed = 29001;
    app.services.worldSystem.initNodes(29001, app.state.worldLayout);
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#btnStartGame').click();
  await expect(page.locator('#titleScreen')).toBeHidden();

  const step = (seconds: number) => page.evaluate(seconds => {
    const app = window.gameApp;
    for (let i = 0; i < Math.round(seconds / .05); i++) app.loop.stepSimulation(.05);
    app.render();
  }, seconds);
  const place = (point: { x: number; y: number }) => page.evaluate(({ x, y }) => {
    const app = window.gameApp;
    Object.assign(app.player, { x, y, facing: 0, vx: 0, vy: 0, moveTarget: null });
    app.services.renderer.camera.recenter(x, y);
  }, point);
  const tutorial = () => page.evaluate(() => window.gameApp.state.tutorialStep);
  const hit = () => isMobile ? page.locator('#touchBtnHit').tap() : page.keyboard.press('Space');
  const interact = () => isMobile ? page.locator('#touchBtnInteract').tap() : page.keyboard.press('KeyE');

  // Keyboard works alongside touch, including on a device with a compact viewport.
  await page.keyboard.down('KeyD');
  await step(.4);
  await page.keyboard.up('KeyD');
  expect(await tutorial()).toBe('wood');

  async function harvest(type: 'tree' | 'rock') {
    const target = await page.evaluate(type => {
      const nodes = window.gameApp.services.worldSystem.nodes;
      // A swing can hit both the rock and a nearby tree. Extra wood from that tree can
      // complete the sawmill on the first deposit, skipping the partial construction pose.
      const standing = nodes.filter(node => node.islandId === 'hub' && !node.depleted);
      const available = standing.filter(node => node.type === type);
      const clearance = (node: typeof available[number]) => Math.min(...standing
        .filter(neighbor => neighbor !== node)
        .map(neighbor => Math.hypot(node.x - 17 - neighbor.x, node.y - neighbor.y) - neighbor.radius));
      const node = available.sort((first, second) => clearance(second) - clearance(first))[0];
      return { id: node.id, x: node.x, y: node.y, hits: node.maxHp };
    }, type);
    await place({ x: target.x - 17, y: target.y });
    for (let i = 0; i < target.hits; i++) {
      await hit();
      await step(1.5);
    }
    expect(await page.evaluate(id => window.gameApp.services.worldSystem.nodes.find(node => node.id === id)?.depleted,
      target.id)).toBe(true);
    await place(target);
    await step(1);
  }
  await harvest('tree');
  expect(await tutorial()).toBe('stone');
  await place({ x: WAREHOUSE_POSITION.x, y: WAREHOUSE_POSITION.y + 35 });
  await step(1);
  expect(await page.evaluate(() => window.gameApp.state.storage.wood)).toBeGreaterThan(0);
  await harvest('rock');
  expect(await tutorial()).toBe('deposit');
  await place({ x: WAREHOUSE_POSITION.x, y: WAREHOUSE_POSITION.y + 35 });
  await step(1);
  expect(await page.evaluate(() => window.gameApp.player.backpack.length)).toBe(0);
  expect(await page.evaluate(() => window.gameApp.state.storage.stone)).toBeGreaterThan(0);

  const sawmill = getBuildCenter('sawmill');
  const deposit = async (point: { x: number; y: number }) => {
    await place(point);
    await step(.1);
    await interact();
    await step(.1);
    await expect(page.locator('#wicActionBtn')).toBeEnabled();
    await interact();
    await step(.1);
  };
  await deposit(sawmill);
  const build = () => page.evaluate(() => window.gameApp.state.builds.sawmill);
  expect((await build()).paid.wood).toBeGreaterThan(0);
  expect((await build()).built).toBe(false);
  expect(await tutorial()).toBe('deposit');
  await page.screenshot({ path: testInfo.outputPath('serraria-fundacao.png') });

  await harvest('tree');
  await deposit(sawmill);
  expect((await build()).built).toBe(true);
  expect(await tutorial()).toBe('done');
  await step(.9);
  await page.screenshot({ path: testInfo.outputPath('serraria-concluida.png') });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#btnStartLabel')).toHaveText(/^Continuar (jornada|como visitante)$/);
  expect((await build()).built).toBe(true);

  await page.evaluate(() => {
    const app = window.gameApp;
    app.loop.stop();
    app.clock.setSimulatedHour(12);
    // Keep the construction and phase transitions real while skipping repeat farming.
    Object.assign(app.state.storage, { planks: 100, stone: 60, ironIngot: 70, gears: 35, steamCore: 3, etherCryst: 3, coins: 1800 });
  });
  await page.locator('#btnStartGame').click();
  for (const [id, phase, position] of [
    ['eastBridge', 2, { x: 475, y: 0 }],
    ['furnace', 2],
    ['gearWorkshop', 3],
    ['northBridge', 3, { x: 0, y: -295 }],
    ['airshipDock', 4],
    ['droneStation', 4],
    ['westBridge', 5, { x: -475, y: 0 }]
  ] as const) {
    await deposit(position ?? getBuildCenter(id));
    expect(await page.evaluate(id => window.gameApp.state.builds[id].built, id)).toBe(true);
    await expect(page.locator('#phaseBadge')).toContainText(`Fase ${phase}`);
  }
  await page.locator('#btnOpenAirship').click();
  await page.locator('#airshipRouteJump').selectOption('celestial_citadel');
  await expect(page.locator('#airship-route-celestial_citadel')).toBeFocused();
  await page.locator('[data-launch-route="celestial_citadel"]').click();
  await expect(page.getByRole('progressbar', { name: 'Andamento da expedição' })).toHaveAttribute('value', '0');
  await page.evaluate(() => window.gameApp.loop.stepSimulation(86));
  await step(.25);
  await page.locator('#btnCollectAirshipModal').click();
  await expect(page.locator('#phaseBadge')).toContainText('Fase 6');
});

test('mantém projetos, navegação por foco e opções legíveis no recorte compacto', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#btnStartGame').click();
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#resourceBar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#btnHowToPlay')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#modalHowToPlay')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.locator('#btnOpenProjects').click();
  const navigation = page.locator('#projectsSections');
  const projects = page.locator('#modalProjects');
  await expect(navigation.getByRole('button', { name: 'Construções' })).toHaveAttribute('aria-pressed', 'true');
  await navigation.getByRole('button', { name: 'Mapa' }).click();
  await expect(projects.locator('#islandMap > li')).toHaveCount(5);
  await expect(projects.locator('[data-map-island="ether_frontier"]')).toContainText('Requer ponte');
  await navigation.getByRole('button', { name: 'Fases' }).click();
  await expect(projects.locator('#phasesGrid li')).toHaveCount(9);
  await expect(projects.locator('[aria-current="step"]')).toContainText('Descoberta');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btnOpenProjects')).toBeFocused();

  await page.locator('#btnOpenSettings').click();
  const reset = page.locator('#btnResetAsk');
  await reset.click();
  await expect(page.locator('#btnResetCancel')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.locator('#btnOpenSettings').click();
  await expect(reset).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#btnMuteMusic').click();
  await expect(page.locator('#btnMuteMusic')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#warehouseArtSelect').selectOption('illustrated');
  await expect.poll(() => page.locator('canvas[data-warehouse-preview]').evaluateAll(previews => {
    return new Set(previews.map(preview => (preview as HTMLCanvasElement).toDataURL())).size;
  })).toBe(2);
  await page.locator('#warehouseArtSelect').selectOption('classic');
  await page.locator('#btnOpenTransferFromSettings').click();
  await page.locator('#importCodeBox').fill('inválido');
  await page.locator('#btnLoadImportCode').click();
  await expect(page.locator('#importFeedbackMsg')).toContainText('Código inválido');
});
