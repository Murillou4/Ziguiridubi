import { chromium, devices } from '@playwright/test';

const url = process.env.PERF_URL ?? 'http://127.0.0.1:5173/';
const profiles = [
  { name: 'desktop', cpu: 1, viewport: { width: 1440, height: 900 } },
  { name: 'desktop-4x', cpu: 4, viewport: { width: 1440, height: 900 } },
  { name: 'mobile-emulado', cpu: 1, ...devices['iPhone 13'] }
];
const selected = profiles.filter(({ name }) => !process.env.PERF_PROFILE || name === process.env.PERF_PROFILE);
if (!selected.length) throw new Error('PERF_PROFILE desconhecido.');

const browser = await chromium.launch(process.env.PERF_SOFTWARE === '1' ? {} : { channel: 'chromium' });
try {
  const browserSession = await browser.newBrowserCDPSession();
  const { gpu } = await browserSession.send('SystemInfo.getInfo');
  console.log(JSON.stringify({ gpu: gpu.devices[0].deviceString, canvas: gpu.featureStatus['2d_canvas'] }));
  for (const { name, cpu, ...contextOptions } of selected) {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.gameApp && !document.getElementById('btnStartGame').disabled);
      await page.evaluate(() => document.getElementById('btnStartGame').click());
      await page.waitForFunction(() => window.gameApp.isPlaying && window.gameApp.loop.running);
      const session = await context.newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      const result = await page.evaluate(async () => {
        const app = window.gameApp;
        const { renderer, eventBus, saveService } = app.services;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const rain = { level: 2, intensity: .6, flash: 0, lightningX: 0, thunder: 0 };
        const rainClock = app.clock.rain;
        const advanceRain = rainClock.update.bind(rainClock);
        const { worldSystem, buildingSystem, ui, droneSystem } = app.services;
        worldSystem.initNodes(1987, app.state.worldLayout);
        app.state.tutorialStep = 'done';
        app.state.builds.sawmill.built = true;
        app.clock.setSimulatedHour(12);
        for (let i = 0; i < 50 && !app.combatSystem.enemies.some(enemy => enemy.kind === 'gremlin'); i++) {
          await wait(100);
        }
        const gremlin = app.combatSystem.enemies.find(enemy => enemy.kind === 'gremlin');
        if (!gremlin) throw new Error('Gremlin não apareceu no cenário de medição.');

        const hits = [];
        eventBus.on('combat:playerHit', ({ fainted }) => hits.push({ time: performance.now(), fainted }));
        const longTasks = [];
        const longTaskObserver = new PerformanceObserver(list => longTasks.push(...list.getEntries()));
        longTaskObserver.observe({ type: 'longtask' });
        let work = {};
        for (const [name, owner, method] of [
          ['simulation', app.simulation, 'update'],
          ['render', renderer, 'render'],
          ['terrain', renderer.worldRenderer, 'renderIslands'],
          ['lighting', renderer.sceneLighting, 'render'],
          ['player', renderer.playerRenderer, 'renderPlayer'],
          ['save', saveService, 'save'],
          ['hud', ui.hudView, 'update']
        ]) {
          const original = owner[method];
          owner[method] = function (...args) {
            const start = performance.now();
            try {
              return original.apply(this, args);
            } finally {
              work[name] = (work[name] ?? 0) + performance.now() - start;
            }
          };
        }

        const place = (x, y, health = 100) => {
          app.combatSystem.reset(app.state);
          app.state.combat.health = health;
          Object.assign(app.player, { x, y, vx: 0, vy: 0, moveTarget: null, invulnTimer: 0, dashTimer: 0 });
          renderer.camera.recenter(x, y);
        };
        const measure = async (scenario, setup, duration = 3200) => {
          setup();
          const start = performance.now();
          const samples = [];
          await new Promise(resolve => {
            let previous;
            function frame(timestamp) {
              if (previous !== undefined) samples.push({ time: timestamp, delta: timestamp - previous, work });
              work = {};
              previous = timestamp;
              if (performance.now() - start >= duration) resolve();
              else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          });

          const round = value => Number(value.toFixed(1));
          const p = (values, percentile) => {
            const sorted = [...values].sort((a, b) => a - b);
            return sorted.length ? round(sorted[Math.max(0, Math.ceil(sorted.length * percentile) - 1)]) : null;
          };
          const deltas = samples.map(frame => frame.delta);
          const impacts = hits.filter(hit => hit.time >= start);
          // Include a long interval that starts at the hit and ends outside the window.
          const impactDeltas = samples.filter(frame => impacts.some(hit =>
            frame.time >= hit.time && frame.time - frame.delta <= hit.time + 500
          )).map(frame => frame.delta);
          return {
            scenario, frames: samples.length, hits: impacts.length,
            faints: impacts.filter(impact => impact.fainted).length,
            p50: p(deltas, .5), p95: p(deltas, .95), p99: p(deltas, .99), max: p(deltas, 1),
            maxAfterHit: p(impactDeltas, 1),
            longTasks: longTasks.filter(task => task.startTime >= start).length,
            phaseP95: Object.fromEntries(['simulation', 'render', 'terrain', 'lighting', 'player', 'hud', 'save']
              .map(name => [name, p(samples.map(frame => frame.work[name] ?? 0), .95)]))
          };
        };
        const day = () => {
          app.clock.setSimulatedHour(12);
          place(0, 0);
          app.player.moveTarget = { x: 145, y: 378 };
        };
        const inspection = () => {
          const bp = buildingSystem.blueprints.find(blueprint => blueprint.id === 'sawmill');
          app.state.builds.sawmill.built = false;
          place(bp.x + bp.w / 2, bp.y + bp.h / 2 + 28);
          ui.inspectionCard.open(bp);
        };
        const night = (health = 100) => {
          ui.inspectionCard.hide();
          rainClock.update = () => { rainClock.current = rain; };
          app.state.builds.sawmill.built = true;
          app.clock.setSimulatedHour(23);
          place(gremlin.home.x - 22, gremlin.home.y, health);
        };
        // Warm up the night mask, attack rendering, audio and sprite compositing.
        night();
        await wait(2700);

        const boss = (kind, gap, ranged) => {
          ui.inspectionCard.hide();
          rainClock.update = advanceRain;
          app.clock.setSimulatedHour(12);
          app.state.builds.eastBridge.built = true;
          app.state.builds.northBridge.built = true;
          if (ranged) app.state.combat.defeats.golem = 1;
          place(0, 0);
          // Populate the encounter before timing it. Attacks use the normal game loop.
          app.loop.stepSimulation(.025);
          const enemy = app.combatSystem.enemies.find(candidate => candidate.kind === kind);
          if (!enemy) throw new Error(`Inimigo ausente: ${kind}.`);
          const point = Array.from({ length: 16 }, (_, i) => {
            const angle = Math.PI * i / 8;
            return { x: enemy.x + Math.cos(angle) * gap, y: enemy.y + Math.sin(angle) * gap };
          }).find(({ x, y }) => worldSystem.isPlayerPositionWalkable(app.state, x, y));
          if (!point) throw new Error(`Sem posição para enfrentar ${kind}.`);
          Object.assign(app.player, point);
          renderer.camera.recenter(point.x, point.y);
        };
        const runs = [];
        for (let run = 1; run <= 3; run++) {
          rainClock.update = advanceRain;
          runs.push({ run, ...await measure('exploração diurna', day) });
          runs.push({ run, ...await measure('cartão de inspeção', inspection) });
          runs.push({ run, ...await measure('combate com chuva noturna', () => night()) });
          runs.push({ run, ...await measure('desmaio', () => night(1), 2300) });
        }
        for (let run = 1; run <= 3; run++) {
          runs.push({ run, ...await measure('ataque em área', () => boss('golem', 58, false), 2200) });
          runs.push({ run, ...await measure('projétil', () => boss('dockGuardian', 182, true), 2200) });
        }

        rainClock.update = advanceRain;
        app.clock.setSimulatedHour(12);
        app.state.phase = 6;
        for (const build of Object.values(app.state.builds)) build.built = true;
        Object.assign(app.state.upgrades, { lumberDrone: 5, minerDrone: 5, ironDrone: 5, crystalDrone: 5, autoMachines: 1 });
        Object.assign(app.state.storage, { wood: 300, stone: 300, ironOre: 300, etherCryst: 300 });
        droneSystem.syncDrones(app.state);
        await wait(700);
        for (let run = 1; run <= 3; run++) {
          runs.push({ run, ...await measure('automação avançada', () => place(0, 0)) });
        }
        longTaskObserver.disconnect();
        return { dpr: renderer.dpr, size: [renderer.canvas.width, renderer.canvas.height], runs };
      });
      console.log(JSON.stringify({ profile: name, cpu, ...result }));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
