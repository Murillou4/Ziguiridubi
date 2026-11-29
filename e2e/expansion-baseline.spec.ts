import { expect, test } from '@playwright/test';

test.describe('Base para expansão', () => {
  test.skip(({ isMobile }) => isMobile, 'Cenários de persistência e simulação em desktop.');

  test('carrega a expedição pronta e credita a Cidadela uma única vez', async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.locator('#btnStartGame').click();
    await page.evaluate(() => {
      const app = window.gameApp;
      app.loop.stop();
      app.state.phase = 4;
      app.state.tutorialStep = 'done';
      app.state.builds.airshipDock.built = true;
      Object.assign(app.state.storage, { gears: 16, steamCore: 3, etherCryst: 3, coins: 420 });
      app.services.eventBus.emit('ui:refresh');
    });

    await page.locator('#btnOpenAirship').click();
    const citadel = page.locator('[data-launch-route="celestial_citadel"]');
    await expect(citadel).toBeDisabled();
    await expect(citadel).toHaveText('Disponível na fase 5');
    await page.locator('#modalAirship [data-close-modal]').click();
    await page.evaluate(() => {
      const app = window.gameApp;
      app.services.buildingSystem.interactWithBlueprint('westBridge', app.state, app.player);
    });
    await expect(page.locator('#phaseBadge')).toContainText('Fase 5');

    await page.locator('#btnOpenAirship').click();
    await citadel.click();
    await page.locator('#modalAirship [data-close-modal]').click();
    await expect(page.locator('#toastContainer')).toContainText('decolou rumo à Cidadela Celeste');
    await page.evaluate(() => window.gameApp.loop.stepSimulation(86));
    await expect(page.locator('#toastContainer')).toContainText('guardadas no armazém do cais');

    await page.reload();
    await page.locator('#btnStartGame').click();
    await expect(page.locator('#airshipFlightTitle')).toContainText('1 carga disponível');
    await page.screenshot({ path: testInfo.outputPath('cidadela-retorno.png') });
    await page.locator('#btnCollectAirshipHud').click();
    await page.locator('#btnCollectAirshipModal').click();
    await expect(page.locator('#phaseBadge')).toContainText('Fase 6');
    await expect(page.locator('#airshipFlightBanner')).toBeHidden();

    await page.reload();
    await page.locator('#btnStartGame').click();
    await expect(page.locator('#phaseBadge')).toContainText('Fase 6');
    expect(await page.evaluate(() => window.gameApp.state.storage)).toMatchObject({
      relic: 1, coins: 1350, gears: 0, etherCryst: 0
    });
    await expect(page.locator('#btnCollectAirshipHud')).toBeHidden();
  });

  test('conserva produção e entregas após quinze minutos de simulação e recarga', async ({ page }) => {
    await page.goto('/');
    await page.locator('#btnStartGame').click();
    const snapshot = await page.evaluate(() => {
      const app = window.gameApp;
      const { state } = app;
      const { droneSystem, machineSystem, airshipSystem, saveService, audio } = app.services;
      app.loop.stop();
      state.phase = 4;
      state.tutorialStep = 'done';
      state.builds.airshipDock.built = true;
      state.builds.sawmill.built = true;
      state.builds.droneStation.built = true;
      Object.assign(state.upgrades, { autoMachines: 1, lumberDrone: 3 });
      Object.assign(state.storage, { wood: 6, planks: 12, stone: 6 });
      state.droneFarmsPaused = true;
      const launched = airshipSystem.launchRoute(state, app.player, 'cloud_village', app.getStats());
      droneSystem.syncDrones(state);
      machineSystem.setPaused(state, 'sawmill', true);
      machineSystem.setBatch(state, 'sawmill', 3);

      app.loop.stepSimulation(20);
      const pausedHarvest = state.stats.totalHarvested;
      state.droneFarmsPaused = false;
      app.loop.stepSimulation(450);
      const firstHalf = state.stats.totalHarvested;
      app.loop.stepSimulation(450);
      const secondHalf = state.stats.totalHarvested;

      for (let step = 0; step < 400 && !droneSystem.drones.some(drone => drone.cargo.length); step++) {
        app.loop.stepSimulation(0.05);
      }
      const carried = droneSystem.drones.reduce((sum, drone) => sum + drone.cargo.length, 0);
      const code = saveService.generateExportCode(state, app.player, audio.settings);
      const exported = saveService.importFromCode(code).state;
      const saved = saveService.save(state, app.player, audio.settings, true);
      return {
        launched, returned: state.airship.completed, pausedHarvest, firstHalf, secondHalf, carried, saved,
        exportedWood: exported.storage.wood, exportedHarvest: exported.stats.totalHarvested,
        wood: state.storage.wood, planks: state.storage.planks, harvested: state.stats.totalHarvested
      };
    });

    expect(snapshot.launched).toBe(true);
    expect(snapshot.returned).toBe(true);
    expect(snapshot.pausedHarvest).toBe(0);
    expect(snapshot.firstHalf).toBeGreaterThan(0);
    expect(snapshot.secondHalf).toBeGreaterThan(snapshot.firstHalf);
    expect(snapshot.planks).toBe(3);
    expect(snapshot.wood).toBe(snapshot.harvested);
    expect(snapshot.carried).toBeGreaterThan(0);
    expect(snapshot.exportedWood).toBe(snapshot.wood + snapshot.carried);
    expect(snapshot.exportedHarvest).toBe(snapshot.harvested + snapshot.carried);
    expect(snapshot.saved).toBe(true);

    await page.reload();
    const restored = await page.evaluate(() => {
      const { state, services } = window.gameApp;
      return {
        wood: state.storage.wood,
        planks: state.storage.planks,
        harvested: state.stats.totalHarvested,
        cargo: services.droneSystem.drones.map(drone => drone.cargo.length)
      };
    });
    expect(restored).toEqual({
      wood: snapshot.exportedWood,
      planks: 3,
      harvested: snapshot.exportedHarvest,
      cargo: [0, 0, 0]
    });
    await page.locator('#btnStartGame').click();
    await expect(page.locator('#airshipFlightTitle')).toContainText('1 carga disponível');
    await expect(page.locator('#btnCollectAirshipHud')).toBeVisible();
  });
});
