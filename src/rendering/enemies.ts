import { paint, glint, oval, line } from './illustration.ts';
import { drawGolemRubble, drawSlateGolem } from './slate-golem.ts';
import { drawDockGuardian } from './dock-guardian.ts';
import { paintGremlin } from './rust-creatures.ts';
import { ENEMIES } from '../config/combat.ts';
import type { EnemyKind } from '../config/combat.ts';
import { windupProgress } from './enemy-telegraphs.ts';
import type { PlayerState } from '../domain/types.ts';
import type { EnemyEntity } from '../gameplay/CombatSystem.ts';
import { drawBird, drawInsect } from './world-fauna.ts';
import type { ViewRect } from './world-terrain.ts';

const colors: Record<EnemyKind, [string, string, string]> = {
  raider: ['#78664d', '#be8565', '#ffbe88'],
  stormSpark: ['#9e7d57', '#b7d9db', '#fff0ad'],
  crow: ['#344453', '#576a72', '#e6b36c'],
  gremlin: ['#586e46', '#ac7850', '#f4be73'],
  golem: ['#4f625b', '#829489', '#ffbd83'],
  miniGolem: ['#4f625b', '#829489', '#ffbd83'],
  moth: ['#706183', '#c8a4d0', '#f3d299'],
  owl: ['#524869', '#9b8aa8', '#f7ca83'],
  dockGuardian: ['#546a76', '#a7926e', '#b7e7dd'],
  crystalMatriarch: ['#56446f', '#ad70a8', '#ffe0a1']
};

export function renderEnemies(
  ctx: CanvasRenderingContext2D,
  enemies: readonly EnemyEntity[],
  player: PlayerState,
  view: ViewRect,
  time: number,
  reducedMotion = false
): void {
  const clock = reducedMotion ? 0 : time;
  for (const enemy of enemies) {
    const { x, y, kind } = enemy;
    if (x < view.x0 - 125 || x > view.x1 + 125 || y < view.y0 - 125 || y > view.y1 + 125) continue;
    if (enemy.rubble) {
      ctx.save();
      ctx.translate(x, y);
      drawGolemRubble(ctx, enemy, reducedMotion);
      ctx.restore();
      continue;
    }
    const def = ENEMIES[kind];
    const time = clock + enemy.home.x * 0.011 + enemy.home.y * 0.023;
    const [base, light, eye] = colors[kind];
    const flying = kind === 'stormSpark' || kind === 'moth' || kind === 'owl' || kind === 'crystalMatriarch';
    const fleeing = enemy.state === 'flee';
    const walkingHome = kind === 'crow' && enemy.state === 'idle' && Math.hypot(x - enemy.home.x, y - enemy.home.y) > 1;
    const recovering = enemy.state === 'reset' && Math.hypot(x - enemy.home.x, y - enemy.home.y) >= 1;
    const moving =
      walkingHome ||
      recovering ||
      fleeing ||
      enemy.state === 'pursue' ||
      enemy.state === 'charge' ||
      (enemy.state === 'return' && enemy.timer === 0);
    const s = def.radius / 18;
    const flyingCrow = kind === 'crow' && fleeing;
    const windup = windupProgress(enemy);
    let lift = 0;
    if (flyingCrow) {
      const duration = enemy.stolen ? 5 : 1.25;
      lift = 8 * Math.min(1, Math.max(0, duration - enemy.timer) * 5, enemy.timer * 5);
    } else if (flying) {
      lift = 8 + (reducedMotion ? 0 : Math.sin(time * 4) * 2 + Math.sin(time * 8) * 0.8 - windup * 3);
    } else if (moving && kind !== 'crow' && kind !== 'golem' && kind !== 'dockGuardian') {
      lift = Math.abs(Math.sin(time * 12)) * 3;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#20252250';
    ctx.beginPath();
    ctx.ellipse(0, 0, def.radius * (0.88 - lift * 0.013), def.radius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(0, -lift - (kind === 'crow' ? 0 : 9 * s));
    ctx.scale(s * enemy.facing, s);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.94;
    ctx.strokeStyle = '#33283a';
    if (!reducedMotion && kind !== 'dockGuardian' && kind !== 'golem' && kind !== 'miniGolem') {
      const brace = windup * windup;
      ctx.rotate(-brace * 0.18 - (enemy.hit > 0 ? 0.12 : 0));
      ctx.scale(1 + 0.08 * brace, 1 - 0.11 * brace);
    }
    const body = enemy.hit > 0 ? '#fae6bb' : base;
    if (kind === 'stormSpark') {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(0.22 * Math.sin(time * 9 + side * 0.35));
        paint(ctx, 'M5 -4L14 -10 12 -6 20 -7 13 1 16 3 7 6Z', '#60989f');
        paint(ctx, 'M10 -1L17 -6 13 -1 14 1 9 3Z', light, false);
        ctx.restore();
      }
      paint(ctx, 'M-11 0L-8 -9 0 -14 10 -8 11 2 6 10 0 13 -8 7Z', '#764635');
      paint(ctx, 'M-9 0L-6 -8 0 -12 8 -7 9 1 4 9 -6 6Z', body);
      paint(ctx, 'M-7 -2L-3 -8 4 -9 8 -4 6 4 0 8 -6 4Z', '#314559');
      paint(ctx, 'M2 -9L-5 1 0 0 -2 7 6 -2 2 -2Z', eye, false);
      glint(ctx, 5, -4, 2 + Math.sin(time * 7));
    } else if (kind === 'moth' || kind === 'crystalMatriarch') {
      ctx.scale(1.28, 1.28);
      const queen = kind === 'crystalMatriarch';
      if (queen) {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side, 1);
          ctx.rotate(0.17 * Math.cos(time * 8));
          paint(ctx, 'M1 -3Q7 -14 18 -15L14 -10 17 -9 11 -3Q15 5 18 10L10 8 6 4Z', '#734580');
          paint(ctx, 'M3 -3L15 -13 11 -7 13 -8 9 -4Z M10 0L16 8 11 6Z', '#dc98c3', false);
          ctx.restore();
        }
      }
      drawInsect(ctx, true, body, eye, queen ? time * 0.53 : time, 0, true);
      if (queen) {
        paint(ctx, 'M-5 -12L-1 -9 0 -15 2 -9 5 -12 3 -5 0 -3 -3 -5Z', '#daac69');
        paint(ctx, 'M0 -10L2 -7 0 -4 -2 -7Z', '#fbddff', false);
        glint(ctx, 0, -8, 2 + Math.sin(time * 3));
      } else paint(ctx, 'M-2 -4L0 -6 2 -4 0 0Z', '#e37984', false);
    } else if (kind === 'crow' || kind === 'owl') {
      drawBird(ctx, kind, body, light, fleeing ? time * 1.3 : time, 0, flyingCrow || kind === 'owl', moving);
      if (kind === 'owl') {
        paint(ctx, 'M-6 -20L0 -24 6 -20 0 -16Z', '#aa619e');
        glint(ctx, 0, -20, 2 + Math.sin(time * 3));
      } else {
        paint(ctx, 'M-1 -12L2 -13 10 -9 5 -6Z', '#b47643');
        if (enemy.stolen) {
          line(ctx, 'M17 -13L18 -6', '#e1b76a', 1.3);
          paint(ctx, 'M14 -9L20 -9 19 -6Q26 2 18 3Q10 2 16 -6Z', '#dd9445');
        }
      }
    } else if (kind === 'gremlin') {
      paintGremlin(ctx, body, moving ? Math.sin(time * (fleeing ? 24 : 15)) * 3.5 : 0, time);
    } else if (kind === 'raider') {
      const stride = moving ? Math.sin(time * (fleeing ? 22 : 14)) * 3 : 0;
      ctx.save();
      ctx.rotate(-0.15 + 0.2 * Math.sin(time * 4));
      paint(ctx, 'M-6 3Q-17 4 -20 -6Q-22 -15 -15 -15Q-12 -6 -7 -6Z', '#654039');
      paint(ctx, 'M-19 -9L-14 -12 -12 -9 -18 -5Z M-15 -3L-10 -6 -9 -3 -12 0Z', '#c1966a', false);
      ctx.restore();
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * (5 + stride), 7 - Math.max(0, side * stride));
        paint(ctx, 'M-4 -6L2 -6 3 -2Q7 -2 6 3H-4Z', '#55332f');
        paint(ctx, 'M-4 -3H3V-1H-4Z', '#d8a654', false);
        ctx.restore();
      }
      ctx.translate(0, Math.sin(time * 3) * 0.48);
      paint(ctx, 'M-11 -5Q-8 -14 3 -11L10 -4 9 4 -6 6 -12 2Z', body);
      paint(ctx, 'M-12 -5L-5 -9 8 2 4 4Z', '#d5a361');
      paint(ctx, 'M-8 -8L-10 -18 -1 -14Q5 -17 9 -14L15 -19 13 -10 17 -7 14 -3 8 0 -1 -2Z', light);
      paint(ctx, 'M-6 -10L3 -8 13 -12 13 -7 5 -5 -2 -6Z', '#3e3540');
      oval(ctx, 8, -8, 1.7, 1.1, eye, -0.3);
      paint(ctx, 'M5 -4L12 -7 17 -6 12 -2Z', '#ecd0a0', false);
      paint(ctx, 'M12 -7L17 -7 15 -5Z', '#332638');
      paint(ctx, 'M-10 -6L-3 -3 10 -2 6 1 -3 0 -8 -2Z M-7 -5L-16 -7 -14 -3 -18 -1 -9 -2Z', '#ae4b37');
      oval(ctx, -4 + stride, -1, 3.6, 3.1, '#694332');
    } else if (kind === 'golem') {
      drawSlateGolem(ctx, time, moving, windup, enemy.hit > 0);
    } else if (kind === 'miniGolem') {
      // A skipping stone with a split crown. The loose fists lag behind the core.
      const step = moving ? Math.sin(time * 12) : 0;
      const float = Math.cos(time * 4);
      ctx.strokeStyle = '#283c40';
      ctx.lineWidth = 1.55;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(6 * side + step * side * 4, 8 - Math.max(0, side * step) * 4);
        paint(ctx, 'M-6 1L-4 -5H3L7 0 6 3H-5Z', '#46595b');
        ctx.restore();
      }
      ctx.translate(0, float - Math.abs(step) + 4 * windup);
      ctx.rotate(step * 0.12 - windup * 0.24);
      paint(ctx, 'M-12 -10L-14 -22 -6 -18 -2 -25 5 -18 9 -21 8 -10Z', '#db9252');
      paint(ctx, 'M-13 -10L-7 -16 6 -17 13 -9 11 1 2 6 -10 3Z', body);
      paint(ctx, 'M-13 -10L-7 -16 6 -17 1 -12 -5 -11 -9 -2Z', light, false);
      paint(ctx, 'M-4 -9L11 -12 12 -7 5 -3 -4 -5Z', '#28363d');
      paint(ctx, 'M0 -8L10 -10 6 -6 2 -6Z', eye, false);
      glint(ctx, 4, -8, 2.4 + 0.7 * float);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(15 * side, -2 + 2 * Math.sin(time * 5 + side) - 7 * windup);
        ctx.rotate(-step * 0.32);
        paint(ctx, 'M-5 -3L0 -6 5 -3 5 3 -1 6 -6 3Z', '#526972');
        paint(ctx, 'M-5 -3L0 -6 5 -3 -1 -2 -5 2Z', '#a5b8ad', false);
        ctx.restore();
      }
    } else if (kind === 'dockGuardian') {
      drawDockGuardian(ctx, time, moving, windup, enemy.strike ?? 0, enemy.hit);
    }
    ctx.restore();

    const maximum = enemy.maxHealth ?? def.health;
    if (def.boss || enemy.health < maximum || Math.hypot(player.x - x, player.y - y) < 104) {
      const bar = def.boss ? 64 : 44;
      const height =
        kind === 'dockGuardian'
          ? 48
          : kind === 'crystalMatriarch'
            ? 33
            : kind === 'golem' || kind === 'miniGolem' || kind === 'owl' || kind === 'gremlin'
              ? 40
              : 32;
      const top = -lift - height * s;
      ctx.fillStyle = '#241f23';
      ctx.beginPath();
      ctx.roundRect(-bar / 2, top, bar, 5, 2);
      ctx.fill();
      ctx.fillStyle = def.boss ? '#ffb34f' : '#f3af7c';
      ctx.fillRect(1 - bar / 2, top + 1, (bar - 2) * Math.max(0, enemy.health / maximum), 3);
      if (def.boss) for (const x of [-bar / 2, bar / 2]) glint(ctx, x, top + 2, 4, '#ffdfa3');
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#292527';
      ctx.lineWidth = 3;
      ctx.strokeText(def.name, 0, top - 5);
      ctx.fillStyle = '#fff0d6';
      ctx.fillText(def.name, 0, top - 5);
    }
    ctx.restore();
  }
}
