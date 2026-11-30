import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ENEMIES } from '../src/config/combat.ts';
import type { EnemyKind } from '../src/config/combat.ts';

async function startGame(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(() => window.gameApp.loop.stop());
  await page.locator('#btnStartGame').click();
}

const advance = (page: Page, seconds: number) => page.evaluate(seconds => {
  for (let remaining = seconds; remaining > .001; remaining -= .025) {
    window.gameApp.loop.stepSimulation(Math.min(.025, remaining));
  }
  window.gameApp.render();
}, seconds);

function placePlayerNear(page: Page, kind: EnemyKind, gap: number): Promise<void> {
  return page.evaluate(({ kind, gap }) => {
    const app = window.gameApp;
    const enemy = app.combatSystem.enemies.find(enemy => enemy.kind === kind)!;
    const direction = kind === 'moth' || kind === 'crystalMatriarch' ? -1 : 1;
    Object.assign(app.player, { x: enemy.x - gap * direction, y: enemy.y, facing: direction === 1 ? 0 : Math.PI, vx: 0, vy: 0, moveTarget: null });
    app.services.renderer.camera.recenter(app.player.x, app.player.y);
    app.render();
  }, { kind, gap });
}

test('joga o Corvo e o Gremlin e recupera os itens depois de recarregar', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  const hit = () => isMobile ? page.locator('#touchBtnHit').tap() : page.keyboard.press('Space');
  const dash = () => isMobile ? page.locator('#touchBtnDash').tap() : page.keyboard.press('Shift');

  await page.evaluate(({ x, y }) => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.contracts = [];
    app.services.contractSystem.ensureOffers(app.state);
    app.services.gatheringSystem.drops.push({ resource: 'wood', x, y, z: 0, vx: 0, vy: 0, vz: 0, age: 1 });
  }, ENEMIES.crow);
  await advance(page, 0.05);
  expect(await page.evaluate(() => window.gameApp.combatSystem.enemies.find(enemy => enemy.kind === 'crow')?.stolen)).toBe('wood');
  await placePlayerNear(page, 'crow', 45);
  await hit();
  expect(await page.evaluate(() => window.gameApp.combatSystem.recoverySnapshot().map(item => item.resource))).toEqual(['wood']);
  await advance(page, 1.4);
  const retreat = await page.evaluate(() => {
    const { combatSystem } = window.gameApp;
    const crow = combatSystem.enemies.find(enemy => enemy.kind === 'crow')!;
    return { state: crow.state, continuesOnMap: combatSystem.pickAt(crow.x, crow.y - 12) === crow,
      distanceFromHome: Math.hypot(crow.x - crow.home.x, crow.y - crow.home.y) };
  });
  expect(retreat).toMatchObject({ state: 'return', continuesOnMap: true });
  expect(retreat.distanceFromHome).toBeGreaterThan(50);
  await placePlayerNear(page, 'crow', 45);
  await hit();
  expect(await page.evaluate(() => window.gameApp.state.combat.defeats.crow)).toBe(1);

  await page.locator('#btnOpenMerchant').click();
  await page.locator('#merchantContractsTab').click();
  await expect(page.locator('#merchantContractsList .merchant-contract')).toHaveCount(3);
  const huntCard = page.locator('#merchantContractsList .merchant-contract').filter({ hasText: 'Caça · Corvo Sucateiro' });
  await expect(huntCard.getByText('Derrotas · 1/1', { exact: false })).toBeVisible();
  await huntCard.getByRole('button', { name: 'Entregar contrato' }).click();
  await expect(page.getByText('Reputação do mercador · 1')).toBeVisible();
  await expect(page.locator('#merchantContractsList .merchant-contract')).toHaveCount(3);
  await page.locator('#modalMerchant [data-close-modal]').click();

  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.builds.sawmill.built = true;
    app.state.storage.ironIngot = 9;
  });
  await advance(page, 0.05);
  await placePlayerNear(page, 'gremlin', 22);
  await advance(page, 0.08);
  expect(await page.evaluate(() => window.gameApp.combatSystem.enemies.find(enemy => enemy.kind === 'gremlin')?.state)).toBe('attack');
  await page.screenshot({ path: testInfo.outputPath('gremlin-prepara-ataque.png') });
  await dash();
  await advance(page, 0.49);
  await expect(page.locator('#hudHealth')).toHaveText('100/100');

  await placePlayerNear(page, 'gremlin', 21);
  await advance(page, 1.4);
  await expect(page.locator('#hudHealth')).toHaveText('85/100');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await startGame(page);
  await expect(page.locator('#hudHealth')).toHaveText('85/100');

  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.combat.health = 18;
    app.player.backpack = Array(8).fill('stone');
  });
  await advance(page, 0.05);
  await placePlayerNear(page, 'gremlin', 18);
  const previousDrops = await page.evaluate(() => window.gameApp.combatSystem.recoverySnapshot().length);
  await advance(page, 0.65);
  await expect(page.locator('#hudHealth')).toHaveText('100/100');
  const saved = await page.evaluate(() => {
    const { player, state, services } = window.gameApp;
    return { x: player.x, iron: state.storage.ironIngot, recoverable: services.saveService.load()?.state.combat.recovery };
  });
  expect(saved.x).toBe(95);
  expect(saved.iron).toBe(9);
  expect(saved.recoverable).toHaveLength(previousDrops + 2);
  const fallen = saved.recoverable!.find(item => item.resource === 'stone')!;

  await page.reload({ waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(position => {
    Object.assign(window.gameApp.player, position);
  }, { x: fallen.x, y: fallen.y });
  await advance(page, 0.3);
  expect(await page.evaluate(() => window.gameApp.player.backpack.filter(resource => resource === 'stone'))).toHaveLength(2);
  expect(await page.evaluate(() => window.gameApp.combatSystem.recoverySnapshot().some(item => item.resource === 'stone'))).toBe(false);

  await placePlayerNear(page, 'gremlin', 52);
  const nodeHp = await page.evaluate(() => {
    const { player, services } = window.gameApp;
    return services.worldSystem.spawnNode('tree', player.x + 42, player.y + 12, 'hub').hp;
  });
  await hit();
  const coexist = await page.evaluate(() => {
    const app = window.gameApp;
    return { gremlin: app.combatSystem.enemies.find(enemy => enemy.kind === 'gremlin'), node: app.services.worldSystem.nodes.at(-1)?.hp };
  });
  expect(coexist.gremlin?.state).not.toBe('flee');
  expect(coexist.gremlin?.health).toBeLessThan(ENEMIES.gremlin.health);
  expect(coexist.node).toBeLessThan(nodeHp);

  await page.evaluate(() => {
    window.gameApp.state.builds.furnace.built = true;
    window.gameApp.state.storage.blueprints = 5;
  });
  await page.locator('#btnOpenWorkshop').click();
  const workshop = page.locator('#modalWorkshop');
  await workshop.getByRole('button', { name: 'Pesquisas', exact: true }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Táticas de Defesa' }).click();
  await workshop.getByRole('button', { name: 'Pesquisar Medicina de Campo' }).click();
  await expect(page.locator('#hudHealth')).toHaveText('130/130');
  expect(await page.evaluate(() => window.gameApp.state.storage.blueprints)).toBe(0);
});

test('joga as criaturas regionais e desbloqueia os bosses em sequência', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(150_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    for (const id of ['eastBridge', 'westBridge', 'northBridge']) app.state.builds[id].built = true;
    app.state.upgrades.toolReach = 3;
    app.state.research.combatTraining = true;
    app.clock.setSimulatedHour(12);
  });
  await advance(page, 0.05);
  const active = () => page.evaluate(() => window.gameApp.combatSystem.enemies.map(enemy => enemy.kind));
  expect(await active()).toEqual(expect.arrayContaining(['golem', 'moth']));
  expect(await active()).not.toContain('owl');
  expect(await active()).not.toContain('dockGuardian');
  expect(await active()).not.toContain('crystalMatriarch');

  await page.evaluate(() => window.gameApp.clock.setSimulatedHour(23));
  await advance(page, 0.05);
  expect(await active()).toContain('owl');
  const hit = () => isMobile ? page.locator('#touchBtnHit').tap() : page.keyboard.press('Space');
  for (const kind of ['golem', 'moth', 'owl', 'dockGuardian', 'crystalMatriarch'] as const) {
    expect(await active()).toContain(kind);
    if (kind === 'crystalMatriarch') {
      await placePlayerNear(page, kind, 82);
      await page.screenshot({ path: testInfo.outputPath('matriarca-de-cristal.png') });
    }
    const gap = kind === 'dockGuardian' ? 92 : kind === 'crystalMatriarch' ? 82 : 68;
    for (let i = 0; i < Math.ceil(ENEMIES[kind].health / 26); i++) {
      await placePlayerNear(page, kind, gap);
      await hit();
      await advance(page, 0.29);
    }
    expect(await page.evaluate(kind => window.gameApp.state.combat.defeats[kind], kind)).toBe(1);
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await startGame(page);
  expect(await page.evaluate(() => window.gameApp.state.combat.defeats)).toMatchObject({
    golem: 1, moth: 1, owl: 1, dockGuardian: 1, crystalMatriarch: 1
  });
});


async function walkVertically(page: Page, isMobile: boolean, direction: -1 | 1, seconds: number): Promise<void> {
  if (isMobile) {
    const joystick = page.locator('#touchJoystickZone');
    await joystick.evaluate((element, direction) => {
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      for (const [type, offset] of [['touchstart', 0], ['touchmove', 38 * direction]] as const) {
        const touch = new Touch({ identifier: 72, target: element, clientX: x, clientY: y + offset });
        element.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [touch] }));
      }
    }, direction);
    await advance(page, seconds);
    await joystick.evaluate(element => {
      const touch = new Touch({ identifier: 72, target: element, clientX: 0, clientY: 0 });
      element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [touch] }));
    });
    return;
  }
  const key = direction < 0 ? 'w' : 's';
  await page.keyboard.down(key);
  await advance(page, seconds);
  await page.keyboard.up(key);
}

test('escapa das investidas andando e contra-ataca durante a recuperação', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  const encounters = [
    { kind: 'gremlin', gap: 55, time: .23, direction: -1 },
    { kind: 'golem', gap: 85, time: .28, direction: -1 },
    { kind: 'dockGuardian', gap: 109, time: .28, direction: 1 },
    { kind: 'crystalMatriarch', gap: 110, time: .28, direction: -1 }
  ] as const;

  for (const { kind, gap, time, direction } of encounters) {
    await test.step(kind, async () => {
      await page.evaluate(kind => {
        const app = window.gameApp;
        app.state.tutorialStep = 'done';
        app.state.combat.defeats.golem = 1;
        app.state.combat.defeats.dockGuardian = 1;
        for (const id of ['eastBridge', 'westBridge', 'northBridge', 'sawmill']) app.state.builds[id].built = true;
        app.state.combat.health = 100;
        app.combatSystem.reset(app.state);
        Object.assign(app.player, { x: 95, y: 32, invulnTimer: 0, dashCooldown: 1.45, cooldownTimer: 0 });
        app.clock.setSimulatedHour(12);
        app.loop.stepSimulation(.025);
        const enemy = app.combatSystem.enemies.find(enemy => enemy.kind === kind)!;
        // Bring the Gremlin out from the sawmill so both control layouts have room to sidestep.
        if (kind === 'gremlin') Object.assign(enemy, { y: 139, home: { x: enemy.x, y: 139 } });
      }, kind);
      const hit = () => isMobile ? page.locator('#touchBtnHit').tap() : page.keyboard.press('Space');
      const status = () => page.evaluate(kind => {
        const app = window.gameApp;
        const enemy = app.combatSystem.enemies.find(enemy => enemy.kind === kind)!;
        const { player } = app;
        return {
          health: app.state.combat.health, enemyHealth: enemy.health, shape: enemy.attack?.area.shape,
          timer: enemy.timer, enemyState: enemy.state, y: player.y, dashCooldown: player.dashCooldown
        };
      }, kind);

      await placePlayerNear(page, kind, gap);
      await advance(page, .05);
      const before = await status();
      expect(before.shape?.kind).toBe('line');
      expect(before.dashCooldown).toBeGreaterThan(0);
      await advance(page, .10);
      await page.screenshot({ path: testInfo.outputPath(kind + '-aviso-investida.png') });

      await walkVertically(page, isMobile, direction, time);
      expect(Math.abs((await status()).y - before.y)).toBeGreaterThan(22);
      await advance(page, before.timer - .10 - time + .24);
      const after = await status();
      expect(after.health).toBe(100);
      expect(after.enemyState).not.toBe('charge');
      expect(after.timer).toBeGreaterThan(.25);

      await walkVertically(page, isMobile, direction === -1 ? 1 : -1, .14);
      await hit();
      expect((await status()).enemyHealth).toBeLessThan(before.enemyHealth);
    });
  }
});
