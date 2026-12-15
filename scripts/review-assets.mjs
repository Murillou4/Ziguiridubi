// Run against Vite. Uses the same drawing functions as the game without changing a save.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [, , url, out, count = '1'] = process.argv;
if (!url || !out) throw new Error('Uso: node scripts/review-assets.mjs <url> <pasta> [quadros]');
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.gameApp);
  await page.evaluate(async () => {
    const app = window.gameApp;
    app.loop.stop();
    const load = name => import('/src/' + name + '.ts');
    const [
      resources,
      world,
      buildings,
      combat,
      terrain,
      fauna,
      enemies,
      construction,
      props,
      drones,
      items,
      person,
      ship,
      tutorial,
      nodes
    ] = await Promise.all(
      [
        'config/resources',
        'config/world',
        'config/buildings',
        'config/combat',
        ...[
          'world-terrain',
          'world-fauna',
          'enemies',
          'world-construction',
          'world-props',
          'DroneRenderer',
          'world-drops',
          'player-sprite',
          'airship-art',
          'tutorial-icons',
          'ResourceRenderer'
        ].map(n => 'rendering/' + n)
      ].map(load)
    );
    const [sites, surveys, objectives, fleet, builder] = await Promise.all(
      [
        'rendering/endgame-sites',
        'rendering/drone-surveys',
        'config/endgameObjectives',
        'config/droneFleet',
        'rendering/BuildingRenderer'
      ].map(load)
    );
    const state = structuredClone(app.state);
    state.phase = 9;
    state.upgrades.relicCelestialCore = 1;
    for (const bp of buildings.BLUEPRINTS_DEF) state.builds[bp.id] = { built: true };
    const scene = new builder.BuildingRenderer();
    const [{ evaluateRealTimeAtmosphere }, { createRandomCloudGeometry }, { createSeededRandom }] = await Promise.all(
      ['core/GameClock', 'gameplay/WorldSystem', 'core/Random'].map(load)
    );
    const at = (x, y) => ({ x0: x - 1, x1: x + 1, y0: y - 1, y1: y + 1 });
    await document.fonts.ready;
    const view = { x0: -100, y0: -100, x1: 100, y1: 100 };
    const droneRenderer = new drones.DroneRenderer();
    const renderer = new nodes.ResourceRenderer();
    const groups = {};
    const add = (group, label, scale, y, draw) => (groups[group] ??= []).push({ label, scale, y, draw });
    const [
      { PlayerRenderer },
      { DASH_DURATION },
      { PLAYER_FEET_OFFSET },
      telegraphs,
      { ENEMY_DUELS },
      { ENEMY_IMPACT_SECONDS },
      { EffectsRenderer }
    ] = await Promise.all(
      [
        'rendering/PlayerRenderer',
        'domain/PlayerState',
        'gameplay/world-collision',
        'rendering/enemy-telegraphs',
        'config/enemy-attacks',
        'gameplay/enemy-attack-area',
        'rendering/EffectsRenderer'
      ].map(load)
    );
    const sky = app.services.renderer.worldRenderer;
    const fx = new EffectsRenderer();
    const stats = app.getStats();
    add('efeitos', 'Destino', 4, 0, (ctx, t) => fx.renderMoveTarget(ctx, { moveTarget: { x: 0, y: 0 } }, t));
    add('efeitos', 'Alvo de coleta', 2.3, 0, (ctx, t) => {
      const node = { ...world.NODE_CONFIGS.iron, type: 'iron', x: 0, y: 0, hp: 5, hitAnim: 0 };
      renderer.prepareVisibleNodes([node], [], state, 100, view);
      renderer.renderNodes(ctx, stats, t, { x: 300, y: 300 }, false, false);
      fx.renderAttackTarget(ctx, { attackTarget: node, x: 30, y: 0, swingTimer: 1 - (t % 1), swingDuration: 1 }, stats);
    });
    add('efeitos', 'Ritmo do golpe', 2.06, 6, (ctx, t) => {
      const node = {
        ...world.NODE_CONFIGS.ether,
        type: 'ether',
        x: 0,
        y: 0,
        hp: 3,
        hitAnim: 0,
        sweetSpotTimer: 1 - (t % 1),
        sweetSpotDuration: 1
      };
      renderer.prepareVisibleNodes([node], [], state, 100, view);
      renderer.renderNodes(ctx, stats, t, { x: 300, y: 300 }, false, false);
    });
    add('efeitos', 'Cura', 1.86, 59, (ctx, t) => {
      person.drawPlayer(ctx, 0, 0, { facing: 'down', time: t, appearance: { variant: 'female' }, tool: 'axe' });
      const healing = new EffectsRenderer();
      healing.addHealingHearts(0, -14);
      healing.update(t % 1, () => {});
      healing.renderCombatFeedback(ctx, { x: 0, y: -14 }, false);
    });
    for (const [label, definition, scale, y] of [
      ['Arco', ENEMY_DUELS.gremlin.attacks[0], 1.3, 0],
      ['Investida', ENEMY_DUELS.golem.attacks[1], 1.2, 0],
      ['Anel da Matriarca', ENEMY_DUELS.crystalMatriarch.secondPhaseAttack, 0.51, 0],
      ['Ataque aéreo', ENEMY_DUELS.dockGuardian.attacks[2], 0.58, 47]
    ]) {
      add('efeitos', label, scale, y, (ctx, t) => {
        const { shape, windup } = definition;
        const origin = {
          x: shape.kind === 'line' ? -shape.length / 2 : shape.kind === 'arc' ? -shape.radius / 2 : 0,
          y: 0
        };
        const area = { shape, origin, angle: 0 };
        const timer = windup - (t % (windup + ENEMY_IMPACT_SECONDS));
        const enemy =
          timer > 0
            ? { state: 'attack', timer, attack: { definition, area } }
            : { state: 'idle', impact: { area, remaining: ENEMY_IMPACT_SECONDS + timer } };
        telegraphs.renderEnemyTelegraphs(ctx, [enemy], view, false);
        telegraphs.renderEnemyProjectiles(ctx, [enemy], view, false);
      });
    }
    for (const [i, hour] of [6, 12, 18, 0].entries()) {
      const light = evaluateRealTimeAtmosphere(hour);
      const random = createSeededRandom(84 + i);
      let style = [0.15, 0.62, 0.82, 0.95][i];
      const cloud = {
        ...createRandomCloudGeometry(() => {
          const roll = style;
          style = random();
          return roll;
        }),
        x: 80,
        y: 67,
        scale: 0.72,
        alpha: 0.65,
        bobAmp: 5
      };
      add('clima', ['Amanhecer', 'Meio-dia', 'Entardecer', 'Temporal à noite'][i], 1, 0, (c, t) => {
        c.translate(-106, -89);
        c.beginPath();
        c.rect(0, 0, 212, 176);
        c.clip();
        sky.renderSky(c, 212, 176, light.sky, t);
        cloud.x = 77 + t * 8;
        const weather = {
          intensity: i === 3 ? 0.95 : 0,
          flash: i === 3 ? Math.max(0, 1 - 12 * Math.abs(t - 1.2)) : 0,
          lightningX: 0.77
        };
        sky.renderLightning(c, 212, 176, weather);
        sky.renderClouds(c, [cloud], t, undefined, light.sky, light.lighting);
        c.save();
        c.translate(105 + Math.sin(t * 0.75) * 18, 116 + Math.sin(t * 2) * 3);
        c.rotate(0.06 * Math.sin(t * 1.6));
        c.scale(0.76, 0.76);
        ship.paintAirship(c, t);
        c.restore();
        sky.renderRain(c, 212, 176, t, weather);
      });
    }
    for (const land of world.ISLANDS_DEF) {
      const seen = new Set();
      for (const a of terrain.getIslandFaunaSnapshot(land)) {
        if (seen.has(a.species.id)) continue;
        seen.add(a.species.id);
        add('fauna', a.species.name, a.species.locomotion === 'soar' ? 2.45 : 3.15, 17, (ctx, t) =>
          fauna.drawAnimal(
            ctx,
            {
              ...a,
              x: 0,
              y: 0,
              z: 0,
              heading: 0,
              phase: t + 0.2,
              behavior: a.species.airborne ? 'fly' : 'walk',
              bird: a.bird && { ...a.bird, beat: t * 14, effort: 0.85, bank: 0.1, pitch: 0 }
            },
            t
          )
        );
      }
    }
    for (const [kind, def] of Object.entries(combat.ENEMIES)) {
      add(
        'criaturas',
        def.name,
        def.boss ? 1.23 : kind === 'owl' ? 1.84 : kind === 'golem' ? 1.84 : 2.2,
        def.boss ? 63 : 49,
        (ctx, t) =>
          enemies.renderEnemies(
            ctx,
            [
              {
                kind,
                x: 0,
                y: 0,
                health: def.health,
                home: { x: 0, y: 0 },
                state: kind === 'crow' ? 'flee' : 'pursue',
                facing: 1,
                timer: 1,
                hit: 0
              }
            ],
            { x: 110, y: 0 },
            view,
            t
          )
      );
    }
    for (const bp of buildings.BLUEPRINTS_DEF.filter(bp => !bp.isBridge)) {
      add('oficinas', bp.name, bp.id === 'lightningRod' ? 1.29 : 1.46, 40, (ctx, t) => {
        ctx.translate(-bp.x - bp.w / 2, -bp.y - bp.h / 2);
        construction.drawConstructionSite(ctx, bp, 1, { time: t, built: true });
      });
    }
    add('oficinas', 'Mercador', 1.38, 54, (c, t) => {
      props.drawMerchantStall(c, 0, 0, { time: t, active: 0.5 });
      props.drawShopDetails(c, 0, 0, t, true);
    });
    for (const art of ['classic', 'illustrated']) {
      const label = art === 'classic' ? 'Armazém clássico' : 'Armazém ilustrado';
      add('oficinas', label, 1.5, 49, (c, t) => {
        props.drawWarehouse(c, 0, 0, { time: t, active: 0.5 + 0.5 * Math.sin(t * 4) }, { art });
        props.drawShopDetails(c, 0, 0, t, false, art);
      });
    }
    for (const bp of buildings.BLUEPRINTS_DEF.filter(bp => bp.isBridge)) {
      const x = bp.x + bp.w / 2,
        y = bp.y + bp.h / 2;
      add('rotas', bp.name, Math.min(178 / (bp.w + 30), 145 / (bp.h + 50)), 9, (c, t) => {
        c.translate(-x, -y);
        scene.renderProject(c, bp, state, 1, { worldTime: t }, true, at(x, y));
      });
    }
    for (const [id, site] of Object.entries(fleet.DRONE_SURVEYS)) {
      add('rotas', site.name, 2.87, 48, (c, t) => {
        c.translate(-site.x, -site.y);
        state.droneFleet.explorer = { discoveries: { [id]: 'found' } };
        surveys.renderDroneSurveys(c, state, at(site.x, site.y), t);
      });
    }
    add('rotas', 'Drone explorador', 3.85, 2, (c, t) => {
      const { x, y } = buildings.DRONE_STATION_POSITION;
      c.translate(-x, -y + 23);
      state.droneFleet.explorer = { active: 'hill', elapsed: 0, discoveries: {} };
      surveys.renderDroneSurveys(c, state, at(x, y), t);
    });
    for (const site of Object.values(objectives.ENDGAME_OBJECTIVES)) {
      for (let stage = 0; stage <= site.stages.length; stage++) {
        add('restauro', site.name + ' · ' + stage, 1.35, 52, (c, t) => {
          c.translate(-site.x, -site.y);
          state.endgame.progress[site.id] = stage;
          sites.renderEndgameSites(c, state, at(site.x, site.y), site.y, false, t);
        });
      }
    }
    add('restauro', 'Cais · chegada da carga', 2.36, 41, (c, t) =>
      construction.drawDockWarehouse(c, 0, 0, t % 1.5 > .55, t)
    );
    add('oficinas', 'Armazém do Cais', 1.92, 42, (c, t) => construction.drawDockWarehouse(c, 0, 0, true, t));
    add('oficinas', 'Dirigível', 1.4, 13, (c, t) => {
      c.translate(6, 0);
      ship.paintAirship(c, t);
    });
    for (const [i, kind] of ['lumber', 'miner', 'iron', 'crystal'].entries()) {
      add('expedicao', ['Madeira', 'Pedra', 'Ferro', 'Cristal'][i], 2.42, 0, (c, t) =>
        droneRenderer.renderDrones(
          c,
          [
            {
              kind,
              x: 0,
              y: 0,
              state: 'harvest',
              workTimer: 0.34 - (t % 0.65),
              bobPhase: t * 4 + i,
              cargo: [['wood', 'stone', 'ironOre', 'etherCryst'][i]]
            }
          ],
          t
        )
      );
    }
    for (const variant of ['male', 'female'])
      for (const facing of ['down', 'right', 'up', 'left']) {
        const label = { down: 'Frente', right: 'Golpe', up: 'Costas', left: 'Dash' }[facing];
        if (facing === 'left') {
          const avatar = new PlayerRenderer();
          add('expedicao', label, 2.24, 50, (c, t) => {
            const u = (t * 1.33) % 1;
            const dashTimer = u < 0.48 ? DASH_DURATION * (1 - u / 0.48) : 0;
            avatar.renderPlayer(
              c,
              {
                ...app.player,
                x: -8,
                y: -PLAYER_FEET_OFFSET,
                vx: -150,
                vy: 0,
                dashTimer,
                dashDirX: -1,
                dashDirY: 0,
                walkDistance: t * 150,
                facing: Math.PI,
                appearance: { variant },
                heldTool: variant === 'male' ? 'axe' : 'pickaxe'
              },
              state,
              stats,
              t
            );
          });
          continue;
        }
        add('expedicao', label, facing === 'right' ? 2.48 : 2.8, 61, (c, t) =>
          person.drawPlayer(c, 0, 0, {
            time: t,
            facing,
            moving: true,
            stride: { speed: 150, distance: t * 150 },
            lantern: facing !== 'right',
            appearance: { variant },
            swing: facing === 'right' ? (t * 2) % 1 : 0,
            tool: variant === 'male' ? 'axe' : 'pickaxe',
            packFill: 0.7,
            cargo: ['wood']
          })
        );
      }
    for (const [id, def] of Object.entries(resources.RESOURCES))
      add('itens', def.name, 6, 0, c => items.drawResourceIcon(c, id));
    for (const [i, [id, def]] of Object.entries(resources.RESOURCES).entries())
      add('drops', def.name, id === 'steamCore' ? 4.05 : 4.6, 23, (c, t) => {
        const age = (t + i * 0.035) % 2;
        items.drawDropItem(c, id, 0, 0, Math.max(0, 55 * age * (0.66 - age)), age, t, i * 149, 35);
      });
    for (const icon of ['steps', 'wood', 'stone', 'satchel', 'build', 'mouse', 'joystick', 'mallet'])
      add(
        'tutorial',
        {
          steps: 'Passos',
          wood: 'Madeira',
          stone: 'Pedra',
          satchel: 'Bolsa',
          build: 'Construção',
          mouse: 'Mouse',
          joystick: 'Direcional',
          mallet: 'Martelo'
        }[icon],
        5,
        0,
        c => tutorial.drawTutorialIcon(c, icon)
      );
    for (const [type, config] of Object.entries(world.NODE_CONFIGS)) {
      const node = { ...config, type, x: 1.5, y: 0, hp: config.maxHp, hitAnim: 0 };
      add('coleta', config.name, type === 'tree' ? 1.42 : 2.39, type === 'tree' ? 36 : 13, (c, t) => {
        node.hitAnim = Math.max(0, 1 - (t % 1.35) * 4);
        renderer.prepareVisibleNodes([node], [], app.state, 100, view);
        renderer.renderNodes(c, app.getStats(), t, { x: 500, y: 300 }, false, false);
      });
    }
    for (const [type, config] of Object.entries(world.NODE_CONFIGS)) {
      for (const depleted of [false, true]) {
        const node = { ...config, type, x: 1, y: 0, hp: 1, hitAnim: 0, depleted };
        add('desgaste', config.name, type === 'tree' ? 1.72 : 2.46, type === 'tree' ? 33 : 8, (c, t) => {
          renderer.prepareVisibleNodes([node], [], state, 100, view);
          renderer.renderNodes(c, app.getStats(), t, { x: 500, y: 300 }, false, false);
        });
      }
    }
    window.drawSheets = (time, animated) => {
      const result = {};
      for (const [group, assets] of Object.entries(groups)) {
        if (animated && ['itens', 'tutorial', 'desgaste'].includes(group)) continue;
        const canvas = document.createElement('canvas');
        const columns = ['criaturas', 'itens', 'drops'].includes(group)
          ? 5
          : group === 'coleta'
            ? 3
            : group === 'oficinas'
              ? 6
              : 4;
        canvas.width = columns * 212;
        canvas.height = Math.ceil(assets.length / columns) * 208;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#243d38';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (const [i, { label, scale, y, draw }] of assets.entries()) {
          ctx.save();
          ctx.translate((i % columns) * 212, Math.floor(i / columns) * 208);
          ctx.beginPath();
          ctx.rect(0, 0, 212, 208);
          ctx.clip();
          ctx.fillStyle = '#81997a';
          ctx.fillRect(0, 0, 212, 208);
          ctx.fillStyle = '#243d38';
          ctx.fillRect(0, 176, 212, 32);
          ctx.font = '600 15px "Source Sans 3", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fff3dc';
          ctx.fillText(label, 106, 197, 208);
          ctx.translate(106, 89 + y);
          ctx.scale(scale, scale);
          draw(ctx, time);
          ctx.restore();
        }
        result[group] = canvas.toDataURL().split(',')[1];
      }
      return result;
    };
  });
  await page.waitForLoadState('networkidle');
  for (let i = 0; i < Number(count); i++) {
    const sheets = await page.evaluate(i => window.drawSheets(0.36 + i / 30, i > 0), i);
    for (const [name, data] of Object.entries(sheets))
      await writeFile(join(out, name + (i ? '-' + i : '') + '.png'), Buffer.from(data, 'base64'));
  }
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
