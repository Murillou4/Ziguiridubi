import { DASH_DURATION } from '../domain/PlayerState.ts';
import { PLAYER_HURT_DURATION } from '../config/combat.ts';
import { drawPlayer, type PlayerPose } from './player-sprite.ts';
import { DerivedStats, GameState, PlayerState } from '../domain/types.ts';
import { PLAYER_FEET_OFFSET } from '../gameplay/world-collision.ts';
import type { PlayerLanternLight } from './player-lantern.ts';

// Includes the tools and shadows in every pose, measured from the player origin.
const HURT_SPRITE_RADIUS = 72;

export class PlayerRenderer {
  private hurtLayers?: [CanvasRenderingContext2D, CanvasRenderingContext2D];
  private packFill = 0;
  private packOpen = 0;
  private lastRenderTime?: number;

  renderPlayer(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    state: GameState,
    stats: DerivedStats,
    worldTime: number,
    useLantern = false,
    reducedMotion = false
  ): PlayerLanternLight | undefined {
    ctx.save();
    ctx.translate(player.x, player.y);

    const dashing = player.dashTimer > 0;
    const heading = dashing ? Math.atan2(player.dashDirY, player.dashDirX) : player.facing;
    const dashProgress = 1 - Math.min(1, player.dashTimer / DASH_DURATION);
    if (dashing && !reducedMotion) {
      ctx.save();
      ctx.translate(0, -5);
      ctx.rotate(heading);
      ctx.globalAlpha *= .8 * Math.sin(dashProgress * Math.PI);
      ctx.fillStyle = '#ffe5a9';
      for (let i = 0; i < 3; i++) {
        const y = (i - 1) * 7;
        ctx.beginPath();
        ctx.moveTo(-8, y - 1);
        ctx.lineTo(-26 - 16 * dashProgress - 8 * (i % 2), y + 1);
        ctx.lineTo(-12, y + .65);
        ctx.fill();
      }
      ctx.restore();
    }

    // Um traço curto acompanha a ferramenta durante o golpe.
    if (player.swingTimer > 0 && !reducedMotion) {
      const progress = 1 - player.swingTimer / player.swingDuration;
      const cut = Math.max(0, Math.min(1,(progress-.28)/.24));
      const tipAngle = player.swingAngleStart + (player.swingAngleEnd - player.swingAngleStart) * cut*cut*(3-2*cut);
      const tailAngle = Math.max(player.swingAngleStart, tipAngle - .85);
      const radius = Math.min(33, stats.reachRadius * .72);
      ctx.save();
      ctx.globalAlpha *= Math.sin(cut * Math.PI) * .73;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -9, radius, tailAngle, tipAngle);
      ctx.strokeStyle = '#684832';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#f4d6a1';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const targetFill = Math.min(1, player.backpack.length / stats.maxBackpack);
    const targetOpen = targetFill === 1 ? 1 : 0;
    const dt = worldTime - (this.lastRenderTime ?? worldTime);
    const blend = this.lastRenderTime === undefined || dt < 0
      ? 1
      : 1 - Math.exp(-Math.min(dt, 0.1) * 14);
    this.packFill += (targetFill - this.packFill) * blend;
    this.packOpen += (targetOpen - this.packOpen) * blend;
    this.lastRenderTime = worldTime;

    const horizontal = Math.cos(heading);
    const vertical = Math.sin(heading);
    const facing = Math.abs(horizontal) > Math.abs(vertical)
      ? horizontal > 0 ? 'right' : 'left'
      : vertical > 0 ? 'down' : 'up';
    const speed = Math.hypot(player.vx, player.vy);
    const strength = player.hurt ? Math.max(0, player.hurt.remaining / PLAYER_HURT_DURATION) ** 1.5 : 0;
    if (strength > 0 && player.hurt) {
      if (!reducedMotion) {
        ctx.translate(Math.cos(player.hurt.angle) * strength * 2.5,
          PLAYER_FEET_OFFSET + Math.sin(player.hurt.angle) * strength * 2.5);
        ctx.rotate(Math.cos(player.hurt.angle) * .17 * strength);
        ctx.scale(1 + .09 * strength, 1 - .16 * strength);
        ctx.translate(0, -PLAYER_FEET_OFFSET);
      }
    }
    const pose: PlayerPose = {
      facing,
      time: reducedMotion ? .5 : worldTime,
      moving: speed > 1 || dashing,
      dashProgress: reducedMotion ? undefined : dashProgress,
      stride: {
        distance: player.walkDistance,
        speed,
        dashing
      },
      swing: player.swingTimer > 0 ? Math.max(0.001, 1 - player.swingTimer / player.swingDuration) : 0,
      tool: player.heldTool,
      lantern: useLantern,
      appearance: player.appearance,
      packFill: this.packFill,
      packOpen: this.packOpen,
      cargo: player.backpack,
      toolLevel: state.upgrades.toolPower
    };
    const lanternLight = strength > 0 && 'filter' in ctx
      ? this.drawHurtPlayer(ctx, pose, strength)
      : drawPlayer(ctx, 0, PLAYER_FEET_OFFSET, pose);

    ctx.restore();
    return lanternLight;
  }

  private drawHurtPlayer(ctx: CanvasRenderingContext2D, pose: PlayerPose, strength: number): PlayerLanternLight | undefined {
    const [sprite, tinted] = this.hurtLayers ??= [
      document.createElement('canvas').getContext('2d')!,
      document.createElement('canvas').getContext('2d')!
    ];
    const matrix = ctx.getTransform();
    const radiusX = Math.ceil(HURT_SPRITE_RADIUS * (Math.abs(matrix.a) + Math.abs(matrix.c)));
    const radiusY = Math.ceil(HURT_SPRITE_RADIUS * (Math.abs(matrix.b) + Math.abs(matrix.d)));
    const x = Math.floor(matrix.e) - radiusX;
    const y = Math.floor(matrix.f) - radiusY;
    const width = radiusX * 2 + 2;
    const height = radiusY * 2 + 2;

    // Pixel-aligned layers use the same backing resolution as the world canvas.
    // Round allocations up to avoid reallocating as the recoil changes every frame.
    for (const layer of [sprite, tinted]) {
      if (layer.canvas.width < width || layer.canvas.height < height) {
        layer.canvas.width = Math.ceil(width / 64) * 64;
        layer.canvas.height = Math.ceil(height / 64) * 64;
      }
      layer.setTransform(1, 0, 0, 1, 0, 0);
      layer.clearRect(0, 0, width, height);
    }
    sprite.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e - x, matrix.f - y);
    sprite.globalAlpha = ctx.globalAlpha;
    const light = drawPlayer(sprite, 0, PLAYER_FEET_OFFSET, pose);

    tinted.save();
    tinted.filter = `sepia(${strength * .42}) saturate(${1 + strength * .8}) brightness(${1 + strength * .18})`;
    tinted.drawImage(sprite.canvas, 0, 0, width, height, 0, 0, width, height);
    tinted.restore();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(tinted.canvas, 0, 0, width, height, x, y, width, height);
    ctx.restore();
    return light && { ...light, x: light.x + x, y: light.y + y };
  }
}
