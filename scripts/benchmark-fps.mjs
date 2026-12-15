import { chromium } from '@playwright/test';
import { mkdir, open } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const profiles = {
  desktop: { viewport: { width: 1440, height: 900 } },
  fullhd: { viewport: { width: 1920, height: 1080 } },
  compact: { viewport: { width: 390, height: 667 }, isMobile: true, hasTouch: true }
};
const scenarios = {
  'start-day': { advanced: false, hour: 12, storm: false },
  'wood-drops': { advanced: false, hour: 12, storm: false, drops: { count: 32, types: ['wood'] } },
  'mixed-drops': {
    advanced: false, hour: 12, storm: false,
    drops: { count: 160, types: ['wood', 'stone', 'ironOre', 'etherCryst', 'skyOre', 'etherFiber'] }
  },
  'advanced-day': { advanced: true, hour: 12, storm: false },
  'advanced-night': { advanced: true, hour: 0, storm: false },
  'advanced-storm': { advanced: true, hour: 0, storm: true }
};
const fixedDate = '2026-12-04T15:00:00.000Z';
const defaultThroughputTarget = 120;

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:4173/' },
    seconds: { type: 'string', default: '3' },
    warmup: { type: 'string', default: '1' },
    runs: { type: 'string', default: '1' },
    seed: { type: 'string', default: '384567205' },
    profiles: { type: 'string', default: 'desktop' },
    dprs: { type: 'string', default: '1' },
    scenarios: { type: 'string', default: 'start-day' },
    zooms: { type: 'string', default: '1,3' },
    motions: { type: 'string', default: 'idle' },
    hz: { type: 'string' },
    channel: { type: 'string' },
    headed: { type: 'boolean' },
    uncapped: { type: 'boolean' },
    profile: { type: 'boolean' },
    'trace-dir': { type: 'string' },
    'snapshot-dir': { type: 'string' },
    help: { type: 'boolean' }
  }
});

function number(name, value, { min, max = Infinity, integer = false }) {
  const parsed = Number(value);
  if (value.trim() === '' || !Number.isFinite(parsed) || parsed < min || parsed > max ||
      (integer && !Number.isInteger(parsed))) {
    throw new Error(`Valor inválido para --${name}: ${value}`);
  }
  return parsed;
}

function selection(name, value, allowed) {
  const requested = value === 'all' ? allowed : value.split(',').map(item => item.trim());
  if (requested.some(item => !allowed.includes(item))) {
    throw new Error(`Valor inválido para --${name}. Use ${allowed.join(', ')} ou all.`);
  }
  return [...new Set(requested)];
}

function distribute(values) {
  if (values.length === 0) return { count: 0, p50Ms: null, p95Ms: null, p99Ms: null, maxMs: null };
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = fraction => sorted[Math.ceil(fraction * sorted.length) - 1];
  return {
    count: sorted.length,
    p50Ms: percentile(.5),
    p95Ms: percentile(.95),
    p99Ms: percentile(.99),
    maxMs: sorted.at(-1)
  };
}

async function openFixture(page, url, fixture, screenshots = false) {
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  if (screenshots) {
    // Assim a interface também fica no mesmo instante, mesmo se rasterizar os quadros demorar.
    const captureTime = new Date(fixedDate);
    await page.clock.install({ time: new Date(captureTime.getTime() - 60_000) });
    await page.clock.pauseAt(captureTime);
  }
  await page.addInitScript(({ seed, fixedTimestamp }) => {
    if (fixedTimestamp !== null) {
      // Fixe apenas a hora civil. O relógio do Playwright também substitui rAF e performance.now().
      const NativeDate = Date;
      const fixedNow = () => fixedTimestamp;
      globalThis.Date = new Proxy(NativeDate, {
        apply: () => new NativeDate(fixedTimestamp).toString(),
        construct: (target, args, newTarget) =>
          Reflect.construct(target, args.length ? args : [fixedTimestamp], newTarget),
        get: (target, key, receiver) => key === 'now' ? fixedNow : Reflect.get(target, key, receiver)
      });
    }
    // Efetivamente um visitante offline. Os recursos do jogo continuam vindo da URL testada.
    Object.defineProperty(navigator, 'onLine', { get: () => false });
    // Capture a primeira atribuição para preparar a cena antes do primeiro quadro.
    Object.defineProperty(window, 'gameApp', {
      configurable: true,
      set(app) {
        app.loop.stop();
        Object.defineProperty(window, 'gameApp', { value: app, configurable: true, writable: true });
      }
    });
    globalThis.resetBenchmarkRandom = () => {
      let state = seed >>> 0;
      Math.random = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), state | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
      };
    };
    globalThis.resetBenchmarkRandom();
    const directions = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
    let zoomIn = true;
    globalThis.setBenchmarkMotion = (app, motion, seconds) => {
      const keys = app.services.input.keys;
      const direction = motion === 'move' ? directions[Math.floor(seconds / .5) % directions.length] : null;
      for (const key of directions) keys[key] = key === direction;
      if (motion === 'zoom') {
        const { canvas, camera, width, height } = app.services.renderer;
        if (camera.zoom >= 3) zoomIn = false;
        if (camera.zoom <= .25) zoomIn = true;
        canvas.dispatchEvent(new WheelEvent('wheel', {
          deltaY: zoomIn ? -100 : 100, clientX: width / 2, clientY: height / 2, cancelable: true
        }));
      }
    };
  }, { seed: fixture.seed, fixedTimestamp: screenshots ? null : Date.parse(fixedDate) });
  await page.route(request => request.pathname.startsWith('/__/auth/') ||
    ['identitytoolkit.googleapis.com', 'securetoken.googleapis.com', 'firestore.googleapis.com'].includes(request.hostname),
  route => route.abort());
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.gameApp));
  await page.evaluate(async ({ seed, advanced, hour, storm, zoom, drops }) => {
    const app = window.gameApp;
    const { audio, renderer, worldSystem, saveService } = app.services;
    app.loop.stop();
    const button = document.getElementById('btnStartGame');
    button.disabled = false;
    button.click();
    if (!app.isPlaying) throw new Error('O jogo não iniciou como visitante.');

    globalThis.resetBenchmarkRandom();
    const state = app.state;
    state.worldSeed = seed;
    if (advanced) {
      state.phase = 9;
      state.tutorialStep = 'done';
      for (const build of Object.values(state.builds)) build.built = true;
      for (const key of Object.keys(state.research)) state.research[key] = true;
      Object.assign(state.upgrades, {
        toolPower: 3, lumberDrone: 3, minerDrone: 3, ironDrone: 3, crystalDrone: 3
      });
      Object.assign(state.storage, { wood: 500, stone: 500, ironOre: 500, planks: 500, coins: 500 });
    }
    const payload = saveService.buildSavePayload(state, app.player, audio.settings);
    app.applySavePayload(payload, false);
    worldSystem.initClouds();
    if (drops) {
      // Pilhas visíveis fora do alcance do ímã, na mesma clareira do cenário inicial.
      const { count, types } = drops;
      for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * (i % 8) / 8;
        app.services.gatheringSystem.drops.push({
          resource: types[i % types.length], x: app.player.x + Math.cos(angle) * 215 + Math.sin(i * 5) * 28,
          y: app.player.y + Math.sin(angle) * 148 + Math.cos(i * 3) * 22,
          vx: 0, vy: 0, z: 0, vz: 0, age: 5
        });
      }
    }
    app.clock.reset();
    app.clock.rain.random = () => .9;
    app.clock.rain.reset();
    if (storm) app.clock.rain.update(86);
    app.clock.setSimulatedHour(hour);
    renderer.camera.zoom = zoom;
    renderer.camera.recenter(app.player.x, app.player.y);
    app.render();
    await document.fonts.ready;
  }, fixture);
  if (screenshots) await page.clock.runFor(500);
  await page.locator('#titleScreen').waitFor({ state: 'hidden' });
  return failures;
}

async function saveSnapshots(page, directory, label, motion) {
  for (let tick = 0; tick <= 120; tick += 60) {
    if (tick > 0) {
      await page.evaluate(motion => {
        const app = window.gameApp;
        for (let step = 0; step < 60; step++) {
          globalThis.setBenchmarkMotion(app, motion, app.clock.worldTime);
          app.loop.stepSimulation(1 / 60);
          app.render();
        }
      }, motion);
      await page.clock.runFor(1000);
    }
    await page.screenshot({ path: join(directory, `${label}-tick-${tick}.png`), animations: 'disabled' });
  }
}

async function sampleControl(page, uncapped) {
  const intervals = await page.evaluate(uncapped => new Promise(resolve => {
    const intervals = [];
    requestAnimationFrame(timestamp => {
      const start = uncapped ? performance.now() : timestamp;
      let previous = start;
      function sample(timestamp) {
        const now = uncapped ? performance.now() : timestamp;
        intervals.push(now - previous);
        previous = now;
        if (now - start >= 1000) resolve(intervals);
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
  }), uncapped);
  const summary = distribute(intervals);
  const measuredHz = uncapped
    ? intervals.length * 1000 / intervals.reduce((sum, interval) => sum + interval, 0)
    : 1000 / summary.p50Ms;
  return { ...summary, measuredHz };
}

async function stopTrace(cdp, file) {
  const completion = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await completion;
  const output = await open(file, 'w');
  try {
    let chunk;
    do {
      chunk = await cdp.send('IO.read', { handle: stream });
      await output.writeFile(Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8'));
    } while (!chunk.eof);
  } finally {
    await output.close();
    await cdp.send('IO.close', { handle: stream });
  }
}

async function measure(page, { uncapped, profile, motion, warmup, seconds }) {
  return page.evaluate(async ({ uncapped, profile, motion, warmup, seconds }) => {
    const app = window.gameApp;
    const { renderer, ui } = app.services;
    const timings = {};
    const reset = [];
    let recording = false;
    let onCanvasFrame;
    let contextLosses = 0;
    const lost = () => { contextLosses++; };
    renderer.canvas.addEventListener('contextlost', lost);
    reset.push(() => renderer.canvas.removeEventListener('contextlost', lost));
    // render() também retorna enquanto o contexto está suspenso, sem pintar.
    const ready = () => !renderer.canvas.hasAttribute('data-frame-pending') && !renderer.contextLost;
    if (uncapped) {
      const render = renderer.render;
      renderer.render = function (...params) {
        const result = render.apply(this, params);
        if (onCanvasFrame && ready()) onCanvasFrame(performance.now());
        return result;
      };
      reset.push(() => { renderer.render = render; });
    }
    function wrap(object, method, label) {
      const original = object?.[method];
      if (typeof original !== 'function') return;
      timings[label] = [];
      object[method] = function (...params) {
        if (!recording) return original.apply(this, params);
        const start = performance.now();
        try {
          return original.apply(this, params);
        } finally {
          timings[label].push(performance.now() - start);
        }
      };
      reset.push(() => { object[method] = original; });
    }
    if (profile) {
      wrap(app.simulation, 'update', 'simulation.update');
      wrap(app, 'render', 'game.render');
      wrap(renderer, 'render', 'canvas.render');
      wrap(ui.hudView, 'update', 'hud.update');
      for (const group of ['worldRenderer', 'resourceRenderer', 'buildingRenderer', 'playerRenderer',
        'sceneLighting', 'droneRenderer', 'effectsRenderer']) {
        const object = renderer[group];
        if (!object) continue;
        for (const method of Object.getOwnPropertyNames(Object.getPrototypeOf(object))) {
          if (method.startsWith('render')) wrap(object, method, `${group}.${method}`);
        }
      }
    }

    // A caminhada segue o relógio do jogo. O zoom força uma mudança a cada quadro.
    const worldStart = app.clock.worldTime;
    const initial = { x: app.player.x, y: app.player.y, walkDistance: app.player.walkDistance };
    const zoomRange = { min: Infinity, max: 0, steps: 0 };
    globalThis.setBenchmarkMotion(app, motion, 0);
    app.loop.start();
    let frameId;
    function updateMotion() {
      const previous = renderer.camera.zoom;
      globalThis.setBenchmarkMotion(app, motion, app.clock.worldTime - worldStart);
      if (recording && motion === 'zoom') {
        const zoom = renderer.camera.zoom;
        if (previous !== zoom) zoomRange.steps++;
        zoomRange.min = Math.min(zoomRange.min, zoom);
        zoomRange.max = Math.max(zoomRange.max, zoom);
      }
      frameId = requestAnimationFrame(updateMotion);
    }
    if (motion !== 'idle') frameId = requestAnimationFrame(updateMotion);

    try {
      await new Promise(resolve => setTimeout(resolve, warmup * 1000));
      recording = true;
      const intervals = await new Promise((resolve, reject) => {
        const samples = [];
        let start;
        let previous;
        let sampleFrame;
        const timeout = setTimeout(() => {
          if (sampleFrame !== undefined) cancelAnimationFrame(sampleFrame);
          reject(new Error('O jogo não entregou quadros para concluir a amostra.'));
        }, (seconds + 10) * 1000);
        function sample(now) {
          if (start === undefined) {
            start = previous = now;
            return false;
          }
          samples.push(now - previous);
          previous = now;
          if (now - start < seconds * 1000) return false;
          clearTimeout(timeout);
          resolve(samples);
          return true;
        }
        if (uncapped) {
          onCanvasFrame = sample;
        } else {
          function sampleAnimationFrame(now) {
            if (!ready() || !sample(now)) sampleFrame = requestAnimationFrame(sampleAnimationFrame);
          }
          sampleFrame = requestAnimationFrame(sampleAnimationFrame);
        }
      });
      return {
        intervals,
        contextLosses,
        ...(motion === 'zoom' && { zoomRange }),
        timings,
        scene: {
          url: location.href,
          modules: [...document.querySelectorAll('script[type=module][src]')].map(script => new URL(script.src).pathname),
          devicePixelRatio,
          canvas: { width: renderer.canvas.width, height: renderer.canvas.height },
          phase: app.state.phase,
          nodes: app.services.worldSystem.nodes.length,
          drones: app.services.droneSystem.drones.length,
          drops: app.services.gatheringSystem.drops.length,
          period: app.clock.realTime.period,
          rainIntensity: app.clock.realTime.weather.intensity
        },
        movement: {
          from: { x: initial.x, y: initial.y },
          to: { x: app.player.x, y: app.player.y },
          distance: app.player.walkDistance - initial.walkDistance
        }
      };
    } finally {
      recording = false;
      onCanvasFrame = undefined;
      app.loop.stop();
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      app.services.input.resetInputs();
      for (const restore of reset.reverse()) restore();
    }
  }, { uncapped, profile, motion, warmup, seconds });
}

if (args.help) {
  console.log(`Uso: node scripts/benchmark-fps.mjs [opções]
  --url URL              Build servido por Vite Preview ou pelo Hosting
  --seconds N           Tempo de amostra por cenário (padrão 3)
  --warmup N            Aquecimento em segundos (padrão 1)
  --runs N              Repetições por cenário (padrão 1)
  --seed N              Seed do mundo (padrão 384567205)
  --profiles LISTA      desktop,fullhd,compact ou all (padrão desktop)
  --dprs LISTA          1,2 ou all (padrão 1)
  --scenarios LISTA     start-day,wood-drops,mixed-drops,advanced-day,advanced-night,advanced-storm ou all
  --zooms LISTA         Entre 0.25 e 3, ou all para 0.25,1,3 (padrão 1,3)
  --motions LISTA       idle,move,zoom ou all (zoom alterna a roda entre 0.25× e 3× a cada quadro)
  --hz N                Frequência de referência, ou meta no modo --uncapped (padrão 120 nesse modo)
  --headed              Abre uma janela visível para medir na tela real
  --channel CANAL       Navegador instalado, por exemplo chrome ou msedge
  --uncapped            Retira o limite do Chromium e mede o retorno do renderizador Canvas
  --profile             Inclui tempo de JS por etapa. Execute também sem este modo.
  --trace-dir PASTA      Salva traces Chromium de composição e rasterização
  --snapshot-dir PASTA   Captura imagens nos ticks 0, 60 e 120 em uma sessão separada

JSON é escrito em stdout. Por padrão é usado Chromium headless.
O modo --uncapped conta as chamadas que retornaram do renderizador Canvas. Use o trace para verificar a composição e a apresentação.
Exemplo: node scripts/benchmark-fps.mjs --seconds 3 --zooms 1,3 --motions all --profile`);
  process.exit(0);
}

const url = new URL(args.url);
if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
  throw new Error('Use uma URL HTTP(S) sem credenciais.');
}
const settings = {
  seconds: number('seconds', args.seconds, { min: .5 }),
  warmup: number('warmup', args.warmup, { min: 0 }),
  runs: number('runs', args.runs, { min: 1, integer: true }),
  seed: number('seed', args.seed, { min: 0, max: 0xffffffff, integer: true }),
  profiles: selection('profiles', args.profiles, Object.keys(profiles)),
  dprs: selection('dprs', args.dprs, ['1', '2']).map(Number),
  scenarios: selection('scenarios', args.scenarios, Object.keys(scenarios)),
  zooms: args.zooms === 'all' ? [.25, 1, 3] :
    args.zooms.split(',').map(zoom => number('zooms', zoom, { min: .25, max: 3 })),
  motions: selection('motions', args.motions, ['idle', 'move', 'zoom']),
  referenceHz: args.hz === undefined ? null : number('hz', args.hz, { min: 1 }),
  headed: Boolean(args.headed),
  channel: args.channel ?? null,
  uncapped: Boolean(args.uncapped),
  profile: Boolean(args.profile),
  trace: Boolean(args['trace-dir']),
  snapshots: Boolean(args['snapshot-dir'])
};
for (const directory of [args['trace-dir'], args['snapshot-dir']]) {
  if (directory) await mkdir(directory, { recursive: true });
}

// Chromium disables begin-frame limits and GPU VSync with this switch.
const chromiumArgs = ['--mute-audio'];
if (settings.uncapped) chromiumArgs.push('--disable-frame-rate-limit');
const browser = await chromium.launch({ headless: !settings.headed, channel: args.channel, args: chromiumArgs });
try {
  const cdp = await browser.newBrowserCDPSession();
  const { gpu } = await cdp.send('SystemInfo.getInfo');
  const controls = [];
  const cases = [];
  for (const profile of settings.profiles) {
    for (const dpr of settings.dprs) {
      const contextOptions = { ...profiles[profile], deviceScaleFactor: dpr, reducedMotion: 'no-preference' };
      const controlContext = await browser.newContext(contextOptions);
      let control;
      try {
        control = await sampleControl(await controlContext.newPage(), settings.uncapped);
      } finally {
        await controlContext.close();
      }
      const referenceHz = settings.referenceHz ?? (settings.uncapped ? defaultThroughputTarget : control.measuredHz);
      const budgetMs = 1000 / referenceHz;
      controls.push({ profile, dpr, referenceHz, budgetMs, ...control });

      for (const scenario of settings.scenarios) {
        for (const zoom of settings.zooms) {
          for (const motion of settings.motions) {
            for (let run = 1; run <= settings.runs; run++) {
              const label = `${profile}-dpr${dpr}-${scenario}-zoom${zoom}-${motion}-r${run}`;
              const fixture = { ...scenarios[scenario], zoom, seed: settings.seed };
              const context = await browser.newContext(contextOptions);
              try {
                const page = await context.newPage();
                const errors = await openFixture(page, url.href, fixture);
                if (args['trace-dir']) {
                  await cdp.send('Tracing.start', {
                    categories: 'devtools.timeline,disabled-by-default-devtools.timeline,v8,blink.frame,cc,gpu,toplevel',
                    transferMode: 'ReturnAsStream'
                  });
                }
                let result;
                try {
                  result = await measure(page, { ...settings, motion });
                } finally {
                  if (args['trace-dir']) await stopTrace(cdp, join(args['trace-dir'], `${label}.json`));
                }
                const { intervals, timings, ...scene } = result;
                if (result.contextLosses) errors.push(`Contexto Canvas perdido ${result.contextLosses} vez(es).`);
                if (result.zoomRange?.steps === 0) errors.push('A câmera não respondeu à roda durante a medição.');
                const summary = distribute(intervals);
                const elapsedMs = intervals.reduce((sum, interval) => sum + interval, 0);
                const fps = intervals.length * 1000 / elapsedMs;
                // Count against the whole sample so a steady slower cadence cannot disappear in per-frame rounding.
                const expectedFrames = Math.round(elapsedMs / budgetMs);
                const estimatedMissed = settings.uncapped ? null : Math.max(0, expectedFrames - intervals.length);
                cases.push({
                  profile, dpr, scenario, zoom, motion, run, ...scene, errors,
                  sample: {
                    ...summary,
                    elapsedMs,
                    fps,
                    measurement: settings.uncapped ? 'canvas-render-returns' : 'raf-callbacks',
                    ...(settings.uncapped && {
                      targetFps: referenceHz,
                      targetFrameMs: budgetMs,
                      averageMeetsTarget: fps >= referenceHz,
                      p95MeetsTarget: summary.p95Ms <= budgetMs
                    }),
                    estimatedMissed,
                    estimatedMissedRate: estimatedMissed === null ? null : estimatedMissed / (estimatedMissed + intervals.length)
                  },
                  sections: Object.fromEntries(Object.entries(timings).map(([name, samples]) =>
                    [name, { ...distribute(samples), totalMs: samples.reduce((sum, time) => sum + time, 0) }]))
                });
              } finally {
                await context.close();
              }

              if (args['snapshot-dir'] && run === 1) {
                const snapshotContext = await browser.newContext(contextOptions);
                try {
                  const page = await snapshotContext.newPage();
                  await openFixture(page, url.href, fixture, true);
                  await saveSnapshots(page, args['snapshot-dir'], label, motion);
                } finally {
                  await snapshotContext.close();
                }
              }
            }
          }
        }
      }
    }
  }
  console.log(JSON.stringify({
    schemaVersion: 3,
    capturedAt: new Date().toISOString(),
    url: url.href,
    settings,
    host: {
      platform: process.platform,
      cpu: cpus()[0]?.model,
      logicalCores: cpus().length,
      browser: browser.version(),
      chromiumArgs,
      glRenderer: gpu.auxAttributes?.glRenderer ?? null,
      rasterization: gpu.featureStatus?.rasterization ?? null,
      gpuCompositing: gpu.featureStatus?.gpu_compositing ?? null
    },
    controls,
    cases
  }, null, 2));
  if (cases.some(result => result.errors.length)) process.exitCode = 1;
} finally {
  await browser.close();
}
