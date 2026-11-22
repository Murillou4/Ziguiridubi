import { expect, test } from '@playwright/test';
import { getBuildCenter } from '../src/config/buildings.ts';

test('avança da defesa até a Fronteira e inicia um ciclo reproduzível', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  async function start() {
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.evaluate(() => window.gameApp.loop.stop());
    await page.locator('#btnStartGame').click();
  }
  await start();
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.phase = 6;
    app.state.tutorialStep = 'done';
    app.state.defense.protected.furnace = 1;
    app.state.defense.raidSeconds = 74.99;
    for (const id of ['eastBridge', 'sawmill', 'furnace', 'steamTower', 'lightningRod']) app.state.builds[id].built = true;
    Object.assign(app.state.upgrades, { relicCelestialCore: 1, legendaryCelestialExpansion: 1,
      legendaryGatheringMastery: 2, toolPower: 3, autoMachines: 1 });
    Object.assign(app.state.storage, { planks: 30, ironIngot: 40, steamCore: 12, stone: 30, etherCryst: 18,
      gears: 12, wood: 12, coins: 170 });
    Object.assign(app.player, { x: 0, y: 230 });
  });
  const tick = (seconds: number) => page.evaluate(seconds => {
    const app = window.gameApp;
    for (let frame = 0; frame < Math.round(seconds / .05); frame++) app.loop.stepSimulation(.05);
    app.render();
  }, seconds);
  const interact = () => isMobile ? page.locator('#touchBtnInteract').tap() : page.keyboard.press('e');
  const hit = () => isMobile ? page.locator('#touchBtnHit').tap() : page.keyboard.press('Space');
  const place = (point: {x:number; y:number}) => page.evaluate(({ x, y }) => {
    const app = window.gameApp;
    Object.assign(app.player, { x, y, facing: 0, vx: 0, vy: 0, moveTarget: null });
    app.services.renderer.camera.recenter(x, y);
    app.render();
  }, point);
  const build = async (id: string, point = getBuildCenter(id)) => {
    await place(point);
    await interact();
    await tick(.05);
    await expect(page.locator('#wicActionBtn')).toBeEnabled();
    await interact();
    expect(await page.evaluate(id => window.gameApp.state.builds[id].built, id)).toBe(true);
  };

  await tick(.05);
  await expect(page.locator('#phaseBadge')).toContainText('Fase 7');
  await hit();
  await tick(.06);
  await expect(page.locator('#stormNotice')).toContainText('Aviso de invasão');
  await tick(11.1);
  const raider = await page.evaluate(() => {
    const enemy = window.gameApp.combatSystem.enemies.find(enemy => enemy.kind === 'raider')!;
    return { x: enemy.x, y: enemy.y };
  });
  await place({ x: raider.x - 40, y: raider.y });
  await hit();
  expect(await page.evaluate(() => window.gameApp.combatSystem.enemies.find(enemy => enemy.kind === 'raider')?.health)).toBeLessThan(52);
  await build('frontierBridge', { x: 1485, y: 0 });
  await expect(page.locator('#phaseBadge')).toContainText('Fase 8');
  expect(await page.evaluate(() => {
    const { services, state } = window.gameApp;
    return [1494, 1580, 1646].every(x => services.worldSystem.isPointWalkable(state, x, 0));
  })).toBe(true);

  for (const [type, resource] of [['skyOre', 'skyOre'], ['etherFiber', 'etherFiber']] as const) {
    const point = await page.evaluate(type => {
      const node = window.gameApp.services.worldSystem.nodes.find(node => node.type === type)!;
      return { x: node.x - 7, y: node.y };
    }, type);
    await place(point);
    await tick(.35);
    await hit();
    await tick(.45);
    expect(await page.evaluate(resource => window.gameApp.player.backpack.includes(resource), resource)).toBe(true);
  }
  await page.evaluate(() => {
    Object.assign(window.gameApp.state.storage, { skyOre: 50, etherFiber: 48 });
  });
  await build('skyFoundry');
  await tick(18);
  expect(await page.evaluate(() => window.gameApp.state.storage.skySteel)).toBeGreaterThanOrEqual(5);
  await build('etherRefinery');
  await tick(19);
  expect(await page.evaluate(() => window.gameApp.state.storage.etherThread)).toBeGreaterThanOrEqual(6);
  await build('ascensionBeacon');
  await expect(page.locator('#phaseBadge')).toContainText('Fase 9');

  const oldSeed = await page.evaluate(() => window.gameApp.state.worldSeed);
  await page.locator('#btnOpenProjects').click();
  const project = page.locator('#ascensionProjects');
  await expect(project).toContainText('próxima seed');
  await project.locator('[value="relicCelestialCore"]').check();
  await project.locator('[value="legendaryCelestialExpansion"]').check();
  page.once('dialog', dialog => dialog.accept());
  await project.getByRole('button', { name: 'Iniciar novo ciclo' }).click();
  await expect(page.locator('#phaseBadge')).toContainText('Fase 1');
  const snapshot = () => page.evaluate(() => {
    const { state, services } = window.gameApp;
    return { seed: state.worldSeed, cycle: state.cycle, phase: state.phase, relic: state.storage.relic,
      core: state.upgrades.relicCelestialCore, expansion: state.upgrades.legendaryCelestialExpansion,
      mastery: state.upgrades.legendaryGatheringMastery, nodes: services.worldSystem.nodes.map(n => [n.x, n.y, n.type]) };
  });
  const result = await snapshot();
  expect(result).toMatchObject({ cycle: 1, phase: 1, relic: 1, core: 1, expansion: 1, mastery: 0 });
  expect(result.seed).not.toBe(oldSeed);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await start();
  expect(await snapshot()).toEqual(result);
});
