import { expect, test } from '@playwright/test';
import { BASE_CONTRACT_TEMPLATES } from '../src/config/contracts.ts';
import { ENDGAME_OBJECTIVES } from '../src/config/endgameObjectives.ts';
import type { EndgameObjectiveId } from '../src/domain/types.ts';

test('joga da Cidadela Celeste aos três objetivos de endgame e retoma o save', async ({ page, isMobile }, testInfo) => {
  test.setTimeout(180_000);
  const start = async () => {
    await page.waitForFunction(() => Boolean(window.gameApp));
    await page.evaluate(() => window.gameApp.loop.stop());
    await page.locator('#btnStartGame').click();
  };
  await page.goto('/');
  await start();
  const contracts = ['Carpintaria da Vila', 'Muralha do Jardim', 'Observatório Astral'].map((title, index) => ({
    ...BASE_CONTRACT_TEMPLATES.find(template => template.title === title)!,
    id: `endgame-contract-${index}`
  }));
  await page.evaluate(contracts => {
    const app = window.gameApp;
    app.state.phase = 5;
    app.state.tutorialStep = 'done';
    for (const build of Object.values(app.state.builds)) build.built = true;
    // Os níveis anteriores a estes não custam Plantas Técnicas.
    Object.assign(app.state.upgrades, { sweetSpotMastery: 1, stationSpeed: 2, doubleYield: 1 });
    Object.assign(app.state.storage, {
      wood: 14, stone: 30, planks: 14, ironIngot: 26, gears: 40, etherCryst: 15, steamCore: 1, blueprints: 7
    });
    app.state.contracts = contracts;
    app.services.eventBus.emit('ui:refresh');
    app.render();
  }, contracts);

  const projects = page.locator('#modalProjects');
  const workshop = page.locator('#modalWorkshop');
  const merchant = page.locator('#modalMerchant');
  const card = (id: EndgameObjectiveId) => projects.locator(`[data-endgame-card="${id}"]`);
  const close = () => projects.locator('[data-close-modal]').click();
  const closeWorkshop = () => workshop.locator('[data-close-modal]').click();
  const openWorkshop = async (tab: string) => {
    await page.locator('#btnOpenWorkshop').click();
    await workshop.getByRole('button', { name: tab, exact: true }).click();
  };
  const upgrade = (id: string) => workshop.locator(`[data-buy-upg="${id}"]`).click();
  const research = (id: string) => workshop.locator(`[data-research-buy="${id}"]`).click();
  const deliver = async (ids: string[]) => {
    await page.locator('#btnOpenMerchant').click();
    await merchant.getByRole('tab', { name: 'Contratos' }).click();
    for (const id of ids) await merchant.locator(`[data-ct-id="${id}"]`).click();
    await merchant.locator('[data-close-modal]').click();
  };
  const flyAndCollect = async (route: string, duration: number) => {
    await page.locator('#btnOpenAirship').click();
    await page.locator(`[data-launch-route="${route}"]`).click();
    expect(await page.evaluate(() => window.gameApp.state.airship.duration)).toBe(duration);
    await page.locator('#modalAirship [data-close-modal]').click();
    await page.evaluate(duration => {
      const { loop } = window.gameApp;
      loop.stepSimulation(duration + 1);
      loop.stepSimulation(0.15);
      loop.stepSimulation(0.15);
    }, duration);
    await page.locator('#btnCollectAirshipHud').click();
    await page.locator('#btnCollectAirshipModal').click();
    await page.locator('#modalAirship [data-close-modal]').click();
  };
  const position = async (point: { x: number; y: number }) => {
    await page.evaluate(({ x, y }) => {
      const app = window.gameApp;
      Object.assign(app.player, { x, y, vx: 0, vy: 0 });
      app.services.renderer.camera.recenter(x, y);
      app.render();
    }, point);
  };
  const interact = async () => {
    if (isMobile) await page.locator('#touchBtnInteract').tap();
    else await page.keyboard.press('e');
    await expect(projects).toBeVisible();
  };

  await page.locator('#btnOpenProjects').click();
  await expect(page.locator('#endgameProjects')).toBeHidden();
  await close();
  await flyAndCollect('celestial_citadel', 85);
  await expect(page.locator('#phaseBadge')).toContainText('Fase 6');
  expect(await page.evaluate(() => window.gameApp.state.storage.relic)).toBe(1);
  await page.locator('#btnOpenProjects').click();
  await expect(projects.getByText('Forje o Coração Celeste para começar.')).toHaveCount(3);
  await close();
  await openWorkshop('Especiais');
  await upgrade('relicCelestialCore');
  expect(await page.evaluate(() => window.gameApp.state.storage.relic)).toBe(0);
  await closeWorkshop();

  await flyAndCollect('celestial_citadel', 85);
  await openWorkshop('Especiais');
  await upgrade('relicAncestralSail');
  expect(await page.evaluate(() => window.gameApp.state.storage.relic)).toBe(0);
  await workshop.getByRole('button', { name: 'Ferramentas', exact: true }).click();
  await upgrade('sweetSpotMastery');
  await upgrade('sweetSpotMastery');
  await workshop.getByRole('button', { name: 'Eficiência', exact: true }).click();
  await upgrade('stationSpeed');
  await upgrade('doubleYield');
  await upgrade('doubleYield');
  expect(await page.evaluate(() => window.gameApp.state.storage.blueprints)).toBe(0);
  await closeWorkshop();

  await page.locator('#btnOpenProjects').click();
  await expect(card('observatory').getByRole('button', { name: 'Restaurar base' })).toHaveCount(0);
  await card('observatory').getByRole('button', { name: 'Rastrear objetivo' }).click();
  await close();
  await expect(page.locator('#objectiveTitle')).toHaveText('Observatório Ancestral');
  if (isMobile) await position(ENDGAME_OBJECTIVES.observatory);
  else {
    await position({ x: -470, y: 0 });
    await page.keyboard.down('a');
    try {
      await page.evaluate(() => window.gameApp.loop.stepSimulation(1.13));
    } finally {
      await page.keyboard.up('a');
    }
    expect(await page.evaluate(() => window.gameApp.player.x)).toBeLessThan(-680);
  }
  await interact();
  await expect(card('observatory')).toBeFocused();
  await card('observatory').getByRole('button', { name: 'Restaurar base' }).click();
  await expect(card('observatory')).toContainText('1/2 etapas');

  await page.reload();
  await start();
  await interact();
  await card('observatory').getByRole('button', { name: 'Montar lente' }).click();
  await expect(card('observatory')).toContainText('Concluído');
  await close();
  await position(ENDGAME_OBJECTIVES.observatory);
  await page.screenshot({ path: testInfo.outputPath('observatorio.png') });

  await position(ENDGAME_OBJECTIVES.dockGarden);
  await interact();
  await card('dockGarden').getByRole('button', { name: 'Preparar canteiros' }).click();
  await close();
  await deliver(contracts.slice(0, 2).map(contract => contract.id));
  await page.evaluate(() => window.gameApp.render());
  await page.screenshot({ path: testInfo.outputPath('jardim.png') });

  await openWorkshop('Pesquisas');
  await expect(workshop.locator('[data-research-balance]')).toHaveText('6');
  await research('materialRecovery');
  await research('droneNavigation');
  await expect(workshop.locator('[data-research-balance]')).toHaveText('1');
  await closeWorkshop();

  await position(ENDGAME_OBJECTIVES.signalRelay);
  await interact();
  await card('signalRelay').getByRole('button', { name: 'Inspecionar estação' }).click();
  await close();
  await flyAndCollect('crystal_archipelago', 46);
  await interact();
  await card('signalRelay').getByRole('button', { name: 'Ativar farol' }).click();
  await expect(projects.getByText('Concluído', { exact: true })).toHaveCount(3);
  await close();
  await page.evaluate(() => window.gameApp.render());
  await page.screenshot({ path: testInfo.outputPath('estacao.png') });

  await deliver([contracts[2].id]);
  await openWorkshop('Pesquisas');
  await expect(workshop.locator('[data-research-balance]')).toHaveText('3');
  await research('celestialCartography');
  await expect(workshop.getByText('Pesquisa concluída', { exact: true })).toHaveCount(3);

  await page.reload();
  await start();
  expect(await page.evaluate(() => {
    const app = window.gameApp;
    return {
      phase: app.state.phase, progress: app.state.endgame.progress, research: app.state.research,
      upgrades: app.state.upgrades, storage: app.state.storage, airshipSpeed: app.getStats().airshipSpeedMult
    };
  })).toMatchObject({
    phase: 6,
    progress: { observatory: 2, dockGarden: 3, signalRelay: 3 },
    research: { materialRecovery: true, droneNavigation: true, celestialCartography: true },
    upgrades: { relicCelestialCore: 1, relicAncestralSail: 1, sweetSpotMastery: 3, stationSpeed: 3, doubleYield: 3 },
    storage: { coins: 3535, blueprints: 0, relic: 0, steamCore: 0 },
    airshipSpeed: 1.32
  });
  await page.locator('#btnOpenProjects').click();
  await expect(projects.getByText('Concluído', { exact: true })).toHaveCount(3);
  await expect(projects.locator('[data-endgame-action]')).toHaveCount(0);
});
