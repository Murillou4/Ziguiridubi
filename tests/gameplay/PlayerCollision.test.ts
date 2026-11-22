import { describe, expect, it, vi } from 'vitest';
import { BLUEPRINTS_DEF, WAREHOUSE_POSITION } from '../../src/config/buildings.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { getDerivedStats } from '../../src/domain/Stats.ts';
import { PlayerSystem } from '../../src/gameplay/PlayerSystem.ts';
import { WorldSystem } from '../../src/gameplay/WorldSystem.ts';
import { buildingGroundY, PLAYER_FEET_OFFSET, resourceGroundOffset } from '../../src/gameplay/world-collision.ts';
import type { ResourceNode } from '../../src/domain/types.ts';

function setup() {
  const world = new WorldSystem();
  const state = createDefaultState();
  const stats = getDerivedStats(state);
  const player = createDefaultPlayer();
  const controller = new PlayerSystem();
  const canOccupy = world.isPlayerPositionWalkable.bind(world);
  const update = (ix = 0, iy = 0, dt = 1 / 60, autoHit?: (node: ResourceNode) => void) =>
    controller.update(player, state, stats, dt, {
      ix, iy, hasInput: ix !== 0 || iy !== 0, dashPressed: false, swingPressed: false
    }, canOccupy, world.isPointWalkable.bind(world), autoHit);
  return { world, state, stats, player, controller, canOccupy, update };
}

describe('Colisão do explorador', () => {
  it('bloqueia a base dos objetos ativos e libera recursos esgotados e pontes prontas', () => {
    const { world, state, canOccupy } = setup();
    const tree = world.nodes.find(node => node.type === 'tree')!;
    const rock = world.nodes.find(node => node.type === 'rock')!;
    Object.assign(tree, { x: 260, y: 40 });
    Object.assign(rock, { x: 315, y: 40 });
    world.nodes = [tree, rock];

    for (const node of [tree, rock]) {
      const y = node.y + resourceGroundOffset(node) - PLAYER_FEET_OFFSET;
      expect(canOccupy(state, node.x, y)).toBe(false);
      expect(canOccupy(state, node.x, y - 34)).toBe(true);
      node.depleted = true;
      expect(canOccupy(state, node.x, y)).toBe(true);
    }
    expect(canOccupy(state, WAREHOUSE_POSITION.x, WAREHOUSE_POSITION.y)).toBe(false);

    const sawmill = BLUEPRINTS_DEF.find(building => building.id === 'sawmill')!;
    const x = sawmill.x + sawmill.w / 2;
    const y = buildingGroundY(sawmill) - PLAYER_FEET_OFFSET;
    expect(canOccupy(state, x, y)).toBe(true);
    state.builds.sawmill.paid.wood = 1;
    expect(canOccupy(state, x, y)).toBe(false);
    expect(canOccupy(state, 580, 0)).toBe(false);
    state.builds.eastBridge.built = true;
    for (let bridgeX = 480; bridgeX <= 670; bridgeX += 2) {
      expect(canOccupy(state, bridgeX, 0)).toBe(true);
    }
  });

  it('contorna a base do armazém durante o dash e retoma a direção original', () => {
    const { world, state, stats, player, controller, canOccupy, update } = setup();
    world.nodes = [];
    const x = WAREHOUSE_POSITION.x + 4;
    Object.assign(player, { x, y: 0 });
    controller.triggerDash(player, stats, { dx: 0, dy: -1 });
    for (let frame = 0; frame < 11; frame++) {
      update();
      expect(canOccupy(state, player.x, player.y)).toBe(true);
    }
    expect(Math.abs(player.x - x)).toBeGreaterThan(43);
    expect(player.y).toBeLessThan(-45);
  });

  it('reduz a velocidade apenas ao desviar a pé da base do armazém', () => {
    const { world, stats, player, update } = setup();
    world.nodes = [];
    const y = WAREHOUSE_POSITION.y + 17;
    const x = WAREHOUSE_POSITION.x + 4;
    const dt = 1 / 60;
    Object.assign(player, { x, y, vx: 0, vy: -stats.moveSpeed });
    update(0, -1, dt);
    expect(Math.abs(player.x - x)).toBeCloseTo(stats.moveSpeed * dt * 0.75);

    Object.assign(player, { x: 260, y, vx: 0, vy: -stats.moveSpeed });
    update(0, -1, dt);
    expect(y - player.y).toBeCloseTo(stats.moveSpeed * dt);
  });

  it('continua andando quando o comando diagonal encosta na base do armazém', () => {
    const { world, player, update } = setup();
    world.nodes = [];
    const x = WAREHOUSE_POSITION.x;
    Object.assign(player, { x, y: WAREHOUSE_POSITION.y + 17 });
    for (let frame = 0; frame < 40; frame++) update(1, -1);
    expect(player.x).toBeGreaterThan(x + 60);
    expect(player.y).toBeLessThan(WAREHOUSE_POSITION.y);
  });

  it.each(['warehouse', 'sawmill', 'tree', 'rock'] as const)(
    'contorna %s mantendo o comando na direção do centro da base', obstacle => {
      const { world, state, player, canOccupy, update } = setup();
      const node = world.nodes.find(candidate => candidate.type === obstacle);
      world.nodes = node ? [node] : [];
      let x = WAREHOUSE_POSITION.x + 4;
      let y = WAREHOUSE_POSITION.y + 2;
      if (node) {
        Object.assign(node, { x: 260, y: 40 });
        x = node.x;
        y = node.y + resourceGroundOffset(node) - PLAYER_FEET_OFFSET;
      } else if (obstacle === 'sawmill') {
        const sawmill = BLUEPRINTS_DEF.find(building => building.id === 'sawmill')!;
        state.builds.sawmill.paid.wood = 1;
        x = sawmill.x + sawmill.w / 2;
        y = buildingGroundY(sawmill) - PLAYER_FEET_OFFSET;
      }
      Object.assign(player, { x, y: y + 40 });
      expect(canOccupy(state, x, y)).toBe(false);
      for (let frame = 0; frame < 70; frame++) {
        update(0, -0.75);
        expect(canOccupy(state, player.x, player.y)).toBe(true);
      }
      expect(Math.abs(player.x - x)).toBeGreaterThan(5);
      expect(player.y).toBeLessThan(y - 20);
    }
  );

  it('respeita a borda da ilha sem criar um desvio lateral a pé ou no dash', () => {
    const { world, state, stats, player, controller, canOccupy, update } = setup();
    world.nodes = [];
    Object.assign(player, { x: 0, y: 490 });
    for (let frame = 0; frame < 60; frame++) {
      update(0, 1);
      expect(canOccupy(state, player.x, player.y)).toBe(true);
    }
    expect(player.x).toBe(0);
    expect(player.y).toBeGreaterThan(490);
    expect(player.y).toBeLessThanOrEqual(520);

    Object.assign(player, { x: 0, y: 490 });
    controller.triggerDash(player, stats, { dx: 0, dy: 1 });
    update(0, 0, .18);
    expect(player.x).toBe(0);
    expect(player.y).toBeGreaterThan(490);
    expect(canOccupy(state, player.x, player.y)).toBe(true);
  });

  it('contorna o armazém para chegar a um destino de clique', () => {
    const { world, player, state, update } = setup();
    world.nodes = [];
    Object.assign(player, { x: WAREHOUSE_POSITION.x, y: 55 });
    player.moveTarget = { x: WAREHOUSE_POSITION.x, y: -100 };
    let detour = 0;
    for (let frame = 0; frame < 180; frame++) {
      update();
      expect(world.isPlayerPositionWalkable(state, player.x, player.y)).toBe(true);
      detour = Math.max(detour, Math.abs(player.x - WAREHOUSE_POSITION.x));
    }
    expect(detour).toBeGreaterThan(43);
    expect(Math.hypot(player.x - WAREHOUSE_POSITION.x, player.y + 100)).toBeLessThan(18);
  });

  it('chega ao alcance de coleta mesmo com o centro do recurso bloqueado', () => {
    const { world, player, update } = setup();
    const node = world.nodes.find(candidate => candidate.type === 'rock')!;
    Object.assign(node, { x: 280, y: 55 });
    world.nodes = [node];
    player.moveTarget = { x: node.x, y: node.y, autoHitNode: node };
    const autoHit = vi.fn<(node: ResourceNode) => void>();
    for (let frame = 0; frame < 120 && player.moveTarget; frame++) update(0, 0, 1 / 60, autoHit);
    expect(autoHit).toHaveBeenCalledExactlyOnceWith(node);
  });

  it('libera um jogador salvo dentro da construção', () => {
    const { world, state, player, update } = setup();
    world.nodes = [];
    Object.assign(player, WAREHOUSE_POSITION);
    update();
    expect(world.isPlayerPositionWalkable(state, player.x, player.y)).toBe(true);
  });
});
