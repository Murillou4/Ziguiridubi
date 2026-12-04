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
  const fallen = saved.recoverable!.filter(item => item.resource === 'stone').at(-1)!;

  await page.reload({ waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(position => {
    Object.assign(window.gameApp.player, position);
  }, { x: fallen.x, y: fallen.y });
  await advance(page, 0.3);
  expect(await page.evaluate(() => window.gameApp.player.backpack.filter(resource => resource === 'stone'))).toHaveLength(2);
  expect(await page.evaluate(({ x, y }) => window.gameApp.combatSystem.recoverySnapshot().some(item =>
    item.resource === 'stone' && Math.hypot(item.x - x, item.y - y) < 20), { x: fallen.x, y: fallen.y })).toBe(false);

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
    app.state.research.fieldMedicine = true;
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
    await page.evaluate(() => {
      window.gameApp.state.combat.health = 130;
      window.gameApp.player.invulnTimer = 0;
    });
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
    if (kind === 'golem') {
      expect(await active()).not.toContain('dockGuardian');
      const remaining = () => page.evaluate(() => window.gameApp.combatSystem.enemies.find(enemy =>
        enemy.kind === 'golem')?.rubble?.fragments.filter(fragment => !fragment.broken).length ?? 0);
      expect(await remaining()).toBe(4);
      for (let stones = 4; stones > 0; stones--) {
        const target = await page.evaluate(() => {
          const app = window.gameApp;
          const stone = app.combatSystem.enemies.find(enemy => enemy.kind === 'golem')!.rubble!.fragments
            .find(fragment => !fragment.broken)!;
          Object.assign(app.player, { x: stone.x, y: stone.y + 24, facing: -Math.PI / 2, vx: 0, vy: 0, moveTarget: null });
          app.services.renderer.camera.recenter(app.player.x, app.player.y);
          app.render();
          const renderer = app.services.renderer;
          const { camera, width, height } = renderer;
          const rect = document.getElementById('gameCanvas')!.getBoundingClientRect();
          return {
            x: rect.left + width / 2 + (stone.x - camera.x) * camera.zoom,
            y: rect.top + height / 2 + (stone.y - 4 - camera.y) * camera.zoom
          };
        });
        if (isMobile) await page.touchscreen.tap(target.x, target.y);
        else await hit();
        expect(await remaining()).toBe(stones - 1);
        await advance(page, .30);
      }
    }
    expect(await page.evaluate(kind => window.gameApp.state.combat.defeats[kind], kind), kind).toBe(1);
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

test('mantém a zona de perigo legível à noite e respeita movimento reduzido', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.builds.eastBridge.built = true;
    app.clock.setSimulatedHour(23);
  });
  await advance(page, .05);
  await placePlayerNear(page, 'owl', 42);
  await advance(page, .28);
  const warning = () => page.evaluate(() => {
    const app = window.gameApp;
    const owl = app.combatSystem.enemies.find(enemy => enemy.kind === 'owl');
    return owl?.attack?.area;
  });
  const area = await warning();
  expect(area?.shape.kind).toBe('arc');
  await page.screenshot({ path: testInfo.outputPath('aviso-coruja-noite.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.gameApp.render());
  expect(await warning()).toEqual(area);
  await page.screenshot({ path: testInfo.outputPath('aviso-coruja-movimento-reduzido.png') });
});

test('desenha o progresso dentro do contorno e deixa o centro do anel livre', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const pixels = await page.evaluate(async () => {
    const moduleUrl = '/src/rendering/enemy-telegraphs.ts';
    const { renderEnemyTelegraphs }: typeof import('../src/rendering/enemy-telegraphs.ts') = await import(moduleUrl);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const origin = { x: 160, y: 160 };
    const view = { x0: 0, y0: 0, x1: 320, y1: 320 };
    type Shape = import('../src/config/enemy-attacks.ts').AttackShape;
    const paint = (shape: Shape, progress: number, reducedMotion = false) => {
      ctx.clearRect(0, 0, 320, 320);
      renderEnemyTelegraphs(ctx, [{
        ...origin, home: origin, kind: 'owl', state: 'attack', timer: 1 - progress, facing: 1, health: 100, hit: 0,
        attack: { area: { origin, angle: 0, shape }, definition: {
          shape, triggerRange: 80, windup: 1, recovery: .5, damageScale: 1
        } }
      }], view, reducedMotion);
    };
    const alpha = (x: number, y: number) => ctx.getImageData(origin.x + x, origin.y + y, 1, 1).data[3];
    const ring: Shape = { kind: 'ring', innerRadius: 48, radius: 110 };
    paint(ring, .45);
    const ringAlpha = [alpha(0, 0), alpha(53, 0), alpha(76, 0), alpha(109, 0), alpha(113, 0)];
    paint(ring, .45, true);
    const reduced = [alpha(0, 0), alpha(55, 0), alpha(80, 0)];
    paint({ kind: 'line', length: 89, halfWidth: 20, charge: true }, .25);
    const line = [alpha(22, 0), alpha(48, 0), alpha(88, 9), alpha(93, 0), alpha(40, 24)];
    paint({ kind: 'line', length: 35, halfWidth: 20, charge: true }, .50, true);
    const clippedTrail = [alpha(18, 0), alpha(34, 13), alpha(38, 0)];
    paint({ kind: 'arc', radius: 80, halfAngle: Math.PI / 3 }, .55);
    const arc = [alpha(48, -35), alpha(48, 35), alpha(-20, 0)];
    paint({ kind: 'circle', radius: 70 }, .55);
    const circle = [alpha(25, 0), alpha(57, 0), alpha(74, 0)];
    return { ringAlpha, reduced, line, clippedTrail, arc, circle };
  });
  const { ringAlpha, reduced, line, clippedTrail, arc, circle } = pixels;
  expect(ringAlpha[0]).toBe(0);
  expect(ringAlpha[1]).toBeGreaterThan(ringAlpha[2]);
  expect(ringAlpha[3]).toBeGreaterThan(ringAlpha[2]);
  expect(ringAlpha[4]).toBe(0);
  expect(reduced[0]).toBe(0);
  expect(reduced[1]).toBe(reduced[2]);
  expect(line[0]).toBeGreaterThan(line[1]);
  expect(line.slice(2)).toEqual([0, 0, 0]);
  expect(clippedTrail[0]).toBeGreaterThan(0);
  expect(clippedTrail.slice(1)).toEqual([0, 0]);
  expect(arc[0]).toBeGreaterThan(arc[1]);
  expect(arc[2]).toBe(0);
  expect(circle[0]).toBeGreaterThan(circle[1]);
  expect(circle[2]).toBe(0);
});

test('mostra a reação ao dano e a cura com corações ao descansar no armazém', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.builds.sawmill.built = true;
  });
  await advance(page, .05);
  await placePlayerNear(page, 'gremlin', 22);
  await advance(page, .51);
  await expect(page.locator('#hudHealth')).toHaveText('82/100');
  const feedback = await page.evaluate(() => {
    const app = window.gameApp;
    const { x, y } = app.player;
    app.services.renderer.camera.recenter(x, y);
    app.render();
    return {
      reaction: app.player.hurt?.remaining,
      damageText: app.services.renderer.effectsRenderer.floatingTexts.filter(text => text.text === '−18').length
    };
  });
  expect(feedback.reaction).toBeGreaterThan(0);
  expect(feedback.damageText).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('reacao-ao-dano.png') });

  await page.evaluate(() => {
    const app = window.gameApp;
    Object.assign(app.player, { x: 95, y: 36, vx: 0, vy: 0, moveTarget: null });
    app.services.renderer.camera.recenter(app.player.x, app.player.y);
  });
  await advance(page, 2.9);
  await expect(page.locator('#hudHealth')).toHaveText('82/100');
  await advance(page, .33);
  await expect(page.locator('#hudHealth')).toHaveText('87/100');
  expect(await page.locator('#hudHealthFill').evaluate(fill => fill.getAnimations()
    .some(animation => animation.id === 'health-heal'))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('cura-com-coracoes.png') });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await advance(page, .9);
  await expect(page.locator('#hudHealth')).toHaveText('92/100');
  expect(await page.locator('#hudHealthFill').evaluate(fill => fill.getAnimations()
    .find(animation => animation.id === 'health-heal')?.effect?.getTiming().easing)).toContain('steps');
  await page.screenshot({ path: testInfo.outputPath('cura-movimento-reduzido.png') });

  await page.evaluate(() => {
    const app = window.gameApp;
    Object.assign(app.player, { x: 205, y: 36, vx: 0, vy: 0 });
  });
  await advance(page, .05);
  expect(await page.evaluate(() => window.gameApp.services.saveService.load()?.state.combat.health)).toBe(92);
});

test('desvia da salva de três mísseis do Guardião andando', async ({ page, isMobile }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(async () => {
    const moduleUrl = '/src/config/enemy-attacks.ts';
    const { ENEMY_DUELS }: typeof import('../src/config/enemy-attacks.ts') = await import(moduleUrl);
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.combat.defeats.golem = 1;
    app.state.builds.northBridge.built = true;
    app.loop.stepSimulation(.025);
    const guardian = app.combatSystem.enemies.find(enemy => enemy.kind === 'dockGuardian')!;
    guardian.health = 90;
    guardian.lastAttack = ENEMY_DUELS.dockGuardian.attacks[1];
  });
  await placePlayerNear(page, 'dockGuardian', 105);
  await advance(page, .05);
  const status = () => page.evaluate(() => {
    const { combatSystem, player, state } = window.gameApp;
    const guardian = combatSystem.enemies.find(enemy => enemy.kind === 'dockGuardian')!;
    return {
      target: guardian.attack?.area.origin, aerial: guardian.attack?.definition.aerialImpact,
      cooldown: guardian.timer, health: state.combat.health, player: { x: player.x, y: player.y }
    };
  });
  const first = await status();
  expect(first.aerial).toBe(true);
  const dodge = async (direction: -1 | 1) => {
    const shot = await status();
    await walkVertically(page, isMobile, direction, .38);
    expect((await status()).target).toEqual(shot.target);
    await advance(page, shot.cooldown - .38 + .025);
  };
  await walkVertically(page, isMobile, 1, .38);
  await advance(page, .23);
  expect((await status()).target).toEqual(first.target);
  await page.screenshot({ path: testInfo.outputPath('guardiao-missil.png') });
  await advance(page, first.cooldown - .61 + .025);
  const second = await status();
  expect(second.health).toBe(100);
  expect(second.aerial).toBe(true);
  expect(second.target).not.toEqual(first.target);
  await dodge(-1);
  const third = await status();
  expect(third.health).toBe(100);
  expect(third.aerial).toBe(true);
  expect(third.target).not.toEqual(second.target);
  await dodge(1);
  expect((await status()).health).toBe(100);
  expect((await status()).aerial).toBeUndefined();
});

test('o Golem se remonta depois que termina a janela de finalização', async ({ page, isMobile }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.builds.eastBridge.built = true;
    app.loop.stepSimulation(.025);
    const golem = app.combatSystem.enemies.find(enemy => enemy.kind === 'golem')!;
    golem.health = 18;
  });
  await placePlayerNear(page, 'golem', 55);
  if (isMobile) await page.locator('#touchBtnHit').tap();
  else await page.keyboard.press('Space');
  await advance(page, .15);
  const status = () => page.evaluate(() => {
    const app = window.gameApp;
    const golem = app.combatSystem.enemies.find(enemy => enemy.kind === 'golem');
    return { rubble: golem?.rubble, health: golem?.health, defeats: app.state.combat.defeats.golem };
  });
  expect((await status()).rubble?.fragments).toHaveLength(4);
  await page.screenshot({ path: testInfo.outputPath('golem-em-fragmentos.png') });
  await advance(page, 6.55);
  expect((await status()).rubble?.rebuilding).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('golem-pedras-tremendo.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.gameApp.render());
  await page.screenshot({ path: testInfo.outputPath('golem-movimento-reduzido.png') });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await advance(page, 1);
  expect((await status()).rubble?.rebuilding).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('golem-remontando.png') });
  await advance(page, 1.15);
  expect(await status()).toMatchObject({ health: ENEMIES.golem.health });
  expect((await status()).defeats).toBeUndefined();
  expect((await status()).rubble).toBeUndefined();
});

test('mostra dois saques próximos com ícones e quantidades, mesmo com a mochila cheia', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await startGame(page);
  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.loop.stepSimulation(.025);
    const crow = app.combatSystem.enemies.find(enemy => enemy.kind === 'crow')!;
    const { x, y } = crow;
    app.player.backpack = Array(10).fill('wood');
    Object.assign(app.player, { x: x - 19, y, facing: 0, vx: 0, vy: 0, moveTarget: null });
    app.combatSystem.spawnStormSpark(app.state, { x, y: y + 15 }, 'furnace');
    const spark = app.combatSystem.enemies.find(enemy => enemy.kind === 'stormSpark')!;
    for (const target of [crow, spark]) {
      target.health = 18;
      app.combatSystem.swing(app.state, app.player, 78, 1.5, target);
    }
    app.services.renderer.camera.recenter(x, y);
    app.render();
  });
  const renderText = () => page.evaluate(() => {
    const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const render = ctx.fillText;
    const text: { label: string; y: number }[] = [];
    ctx.fillText = function (label, x, y, maxWidth) {
      text.push({ label, y: this.getTransform().f + y * this.getTransform().d });
      if (maxWidth === undefined) render.call(this, label, x, y);
      else render.call(this, label, x, y, maxWidth);
    };
    try { window.gameApp.render(); }
    finally { ctx.fillText = render; }
    return text;
  });
  const drawn = await renderText();
  expect(drawn.map(row => row.label)).toEqual(expect.arrayContaining([
    'Corvo Sucateiro', 'Faísca de Tempestade', '×2 Madeira', '×1 Pedra', '×2 Pedra'
  ]));
  const labels = drawn.filter(row => row.label === 'Saque no chão');
  expect(labels).toHaveLength(2);
  expect(labels[0].y - labels[1].y).toBeGreaterThan(44);
  expect(await page.evaluate(() => window.gameApp.player.backpack.length)).toBe(10);
  await page.screenshot({ path: testInfo.outputPath('saque-no-cenario.png') });
  await advance(page, 4.55);
  expect((await renderText()).some(row => row.label === 'Saque no chão')).toBe(false);
});


test('recebe golpes no loop real com a reação limitada ao sprite e salva ao sair', async ({ page, isMobile }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  const start = page.locator('#btnStartGame');
  if (isMobile) await start.tap();
  else await start.click();

  await page.evaluate(() => {
    const app = window.gameApp;
    app.state.tutorialStep = 'done';
    app.state.builds.sawmill.built = true;
    app.clock.setSimulatedHour(23);
  });
  await page.waitForFunction(() => window.gameApp.combatSystem.enemies.some(enemy => enemy.kind === 'gremlin'));

  const damage = await page.evaluate(async () => {
    const app = window.gameApp;
    const { renderer, eventBus, saveService } = app.services;
    const enemy = app.combatSystem.enemies.find(enemy => enemy.kind === 'gremlin')!;
    const x = enemy.x - 22;
    const y = enemy.y;
    Object.assign(app.player, { x, y, vx: 0, vy: 0, moveTarget: null });
    renderer.camera.recenter(x, y);

    const surfaces: number[] = [];
    const proto = CanvasRenderingContext2D.prototype;
    const filter = Object.getOwnPropertyDescriptor(proto, 'filter')!;
    Object.defineProperty(proto, 'filter', {
      ...filter,
      set(value: string) {
        if (value.startsWith('sepia(')) surfaces.push(this.canvas.width * this.canvas.height);
        filter.set!.call(this, value);
      }
    });

    try {
      const health = await new Promise<number>(resolve => {
        const off = eventBus.on('combat:playerHit', () => {
          off();
          const life = app.state.combat.health;
          // pagehide must flush before the first opportunity for a deferred write.
          queueMicrotask(() => {
            window.dispatchEvent(new PageTransitionEvent('pagehide'));
            resolve(life);
          });
        });
      });
      const saved = saveService.load()?.state.combat.health;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return { health, saved, surfaces, viewportArea: renderer.canvas.width * renderer.canvas.height, running: app.loop.running };
    } finally {
      Object.defineProperty(proto, 'filter', filter);
    }
  });
  expect(damage.running).toBe(true);
  expect(damage.health).toBeLessThan(100);
  expect(damage.saved).toBe(damage.health);
  expect(damage.surfaces.length).toBeGreaterThan(0);
  expect(Math.max(...damage.surfaces)).toBeLessThan(damage.viewportArea);
});
