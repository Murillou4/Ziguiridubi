import { DASH_DURATION } from '../domain/PlayerState.ts';
import { DerivedStats, GameState, PlayerState, ResourceNode } from '../domain/types.ts';
import {
  COLLISION_STEP, findClearPlayerPosition, findPlayerRoute, isPlayerLineClear,
  type PlayerClearance, type WalkPoint
} from './player-navigation.ts';

export interface PlayerInput {
  ix: number;
  iy: number;
  hasInput: boolean;
  dashPressed: boolean;
  swingPressed: boolean;
}

interface ObstacleSteering {
  heading: number;
  slideDistance: number;
  isOnGround: PlayerClearance;
}

const WALK_SLIDE_SPEED_MULTIPLIER = 0.75;
const SLIDE_ANGLES = [0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2];

export class PlayerSystem {
  private routeTarget: PlayerState['moveTarget'] = null;
  private route: WalkPoint[] = [];

  triggerDash(
    player: PlayerState,
    stats: DerivedStats,
    inputDir?: { dx: number; dy: number }
  ): boolean {
    if (player.dashCooldown > 0 || player.dashTimer > 0) {
      return false;
    }

    let dx = inputDir?.dx ?? 0;
    let dy = inputDir?.dy ?? 0;

    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(player.facing);
      dy = Math.sin(player.facing);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    player.dashDirX = dx;
    player.dashDirY = dy;
    player.dashTimer = DASH_DURATION;
    player.dashCooldown = stats.dashCooldown;
    player.moveTarget = null;

    return true;
  }

  triggerSwing(player: PlayerState, stats: DerivedStats, facing = player.facing): boolean {
    if (player.cooldownTimer > 0) {
      return false;
    }

    player.facing = facing;
    player.swingDuration = 0.23 / stats.swingSpeedMult;
    player.swingTimer = player.swingDuration;
    player.cooldownTimer = 0.28 / stats.swingSpeedMult;
    player.swingAngleStart = player.facing - stats.swingArc * 0.55;
    player.swingAngleEnd = player.facing + stats.swingArc * 0.55;

    return true;
  }

  update(
    player: PlayerState,
    state: GameState,
    stats: DerivedStats,
    dt: number,
    input: PlayerInput,
    isPositionWalkable: (state: GameState, x: number, y: number) => boolean,
    isTerrainWalkable: (state: GameState, x: number, y: number) => boolean,
    onAutoHitNode?: (node: ResourceNode) => void
  ): void {
    // 1. Temporizadores
    if (player.swingTimer > 0) {
      player.swingTimer = Math.max(0, player.swingTimer - dt);
      if (player.swingTimer === 0) player.attackTarget = null;
    }
    if (player.cooldownTimer > 0) player.cooldownTimer = Math.max(0, player.cooldownTimer - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    const canOccupy: PlayerClearance = (x, y) => isPositionWalkable(state, x, y);
    const isOnGround: PlayerClearance = (x, y) => isTerrainWalkable(state, x, y);
    if (!canOccupy(player.x, player.y)) {
      // Uma obra concluída, um recurso renascido ou um save antigo pode começar sobre a base.
      const clear = findClearPlayerPosition(player, canOccupy);
      if (clear) {
        player.x = clear.x;
        player.y = clear.y;
      }
      this.routeTarget = null;
    }

    // 2. Dash Ativo
    if (player.dashTimer > 0) {
      const elapsed = Math.min(player.dashTimer, dt);
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      const distance = 680 * elapsed;
      this.move(player, player.dashDirX * distance, player.dashDirY * distance, canOccupy, {
        heading: Math.atan2(player.dashDirY, player.dashDirX),
        slideDistance: distance,
        isOnGround
      });
      return;
    }

    // 3. Movimentação Normal
    const target = player.moveTarget;
    const node = target?.autoHitNode;
    if (node && (node.depleted || node.x !== target.x || node.y !== target.y)) {
      player.moveTarget = null;
    }
    let ix = input.ix;
    let iy = input.iy;

    if (input.hasInput) {
      player.moveTarget = null;
      this.routeTarget = null;
      const mag = Math.hypot(ix, iy);
      ix /= Math.max(1, mag);
      iy /= Math.max(1, mag);
    } else if (player.moveTarget) {
      const dx = player.moveTarget.x - player.x;
      const dy = player.moveTarget.y - player.y;
      const dist = Math.hypot(dx, dy);
      const stopDist = node ? stats.reachRadius * 0.75 : player.moveTarget.range ?? 10;

      if (dist <= stopDist) {
        if (node) {
          if (player.cooldownTimer > 0) return;
          player.facing = Math.atan2(dy, dx);
          onAutoHitNode?.(node);
        }
        player.moveTarget = null;
      } else {
        const waypoint = this.nextWaypoint(player, player.moveTarget, stopDist, canOccupy);
        if (waypoint) {
          const wx = waypoint.x - player.x;
          const wy = waypoint.y - player.y;
          const length = Math.hypot(wx, wy);
          if (length > 0) {
            ix = wx / length;
            iy = wy / length;
          }
        } else {
          player.moveTarget = null;
        }
      }
    } else {
      this.routeTarget = null;
    }

    const targetVx = ix * stats.moveSpeed;
    const targetVy = iy * stats.moveSpeed;
    const accel = Math.min(1, 14 * dt);
    const speed = Math.hypot(player.vx, player.vy);

    player.vx += (targetVx - player.vx) * accel;
    player.vy += (targetVy - player.vy) * accel;

    const previousX = player.x;
    const previousY = player.y;
    const dx = player.vx * dt;
    const dy = player.vy * dt;
    const targetSpeed = Math.hypot(targetVx, targetVy);
    const steering = input.hasInput ? {
      heading: Math.atan2(iy, ix),
      slideDistance: Math.min(speed + (targetSpeed - speed) * accel, targetSpeed * WALK_SLIDE_SPEED_MULTIPLIER) * dt,
      isOnGround
    } : undefined;
    this.move(player, dx, dy, canOccupy, steering);
    const movedX = player.x - previousX;
    const movedY = player.y - previousY;
    if (steering) {
      if (dt > 0) {
        player.vx = movedX / dt;
        player.vy = movedY / dt;
      }
    } else {
      if (Math.abs(movedX - dx) > .01) {
        player.vx = 0;
        this.routeTarget = null;
      }
      if (Math.abs(movedY - dy) > .01) {
        player.vy = 0;
        this.routeTarget = null;
      }
    }

    player.walkDistance += Math.hypot(movedX, movedY);
    const curSpd = Math.hypot(player.vx, player.vy);
    if (curSpd > 25) {
      player.tilt = (player.vx / stats.moveSpeed) * 0.14;
      if (Math.hypot(ix, iy) > 0.1) {
        player.facing = Math.atan2(iy, ix);
      }
    } else {
      player.tilt *= 0.85;
    }
  }

  private nextWaypoint(
    player: PlayerState, target: NonNullable<PlayerState['moveTarget']>, range: number, canOccupy: PlayerClearance
  ): WalkPoint | undefined {
    if (this.routeTarget !== target) {
      this.route = findPlayerRoute(player, target, range, canOccupy) ?? [];
      this.routeTarget = target;
    }
    while (this.route.length > 1 &&
      Math.hypot(player.x - this.route[0].x, player.y - this.route[0].y) < 12 &&
      isPlayerLineClear(player, this.route[1], canOccupy)) {
      this.route.shift();
    }
    return this.route[0];
  }

  private move(
    player: PlayerState, dx: number, dy: number, canOccupy: PlayerClearance, steering?: ObstacleSteering
  ): void {
    const distance = Math.max(Math.hypot(dx, dy), steering?.slideDistance ?? 0);
    const steps = Math.max(1, Math.ceil(distance / COLLISION_STEP));
    const stepX = dx / steps;
    const stepY = dy / steps;
    for (let i = 0; i < steps; i++) {
      const nextX = player.x + stepX;
      const nextY = player.y + stepY;
      if (steering) {
        if (canOccupy(nextX, nextY)) {
          player.x = nextX;
          player.y = nextY;
          continue;
        }
        if (steering.isOnGround(nextX, nextY) &&
            this.slideAroundObstacle(player, steering.heading, steering.slideDistance / steps, canOccupy)) continue;
      }
      if (stepX && canOccupy(player.x + stepX, player.y)) player.x += stepX;
      if (stepY && canOccupy(player.x, player.y + stepY)) player.y += stepY;
    }
  }

  private slideAroundObstacle(player: PlayerState, heading: number, distance: number, canOccupy: PlayerClearance): boolean {
    // Tenta o menor desvio primeiro, até conseguir avançar de lado junto à base.
    for (const offset of SLIDE_ANGLES) {
      const x = player.x + Math.cos(heading + offset) * distance;
      const y = player.y + Math.sin(heading + offset) * distance;
      if (!canOccupy(x, y)) continue;
      player.x = x;
      player.y = y;
      return true;
    }
    return false;
  }
}
