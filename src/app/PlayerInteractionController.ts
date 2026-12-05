import { ENEMIES, GOLEM_FRAGMENT_RADIUS } from '../config/combat.ts';
import type { CombatTarget } from '../gameplay/CombatSystem.ts';
import { ResourceNode } from '../domain/types.ts';
import type { TutorialCue } from '../domain/Tutorial.ts';
import { getNearbyStation } from '../config/buildings.ts';
import { GameRuntimeContext } from './GameContext.ts';
import { getNearbyEndgameSite } from '../domain/Endgame.ts';
import { getNearbyDroneCache } from '../domain/DroneFleet.ts';
import { DRONE_SURVEYS } from '../config/droneFleet.ts';
import type { EndgameObjectiveId } from '../domain/types.ts';

/**
 * Converte intenções de teclado, mouse e touch em ações do jogo.
 * Não registra listeners: recebe os comandos já normalizados pelo InputManager.
 */
export class PlayerInteractionController {
  constructor(private readonly context: GameRuntimeContext) {}

  triggerDash(): void {
    const c = this.context;
    if (!c.getIsPlaying() || c.isModalOpen()) return;

    c.audio.init();
    const player = c.getPlayer();
    const state = c.getState();
    const stats = c.getStats();
    const input = c.input.getPlayerInput();
    const dashed = c.playerSystem.triggerDash(player, stats, {
      dx: input.ix,
      dy: input.iy
    });

    if (!dashed) return;

    c.audio.playDash();

    if ((state.upgrades.steamDash ?? 0) > 0) {
      c.worldSystem.nodes.forEach(node => {
        if (
          !node.depleted &&
          node.reqPower <= stats.toolPower &&
          Math.hypot(node.x - player.x, node.y - player.y) < 105
        ) {
          c.gatheringSystem.damageNode(node, 1, false, state, stats);
        }
      });
    }

    for (let i = 0; i < 12; i++) {
      c.renderer.effectsRenderer.particles.push({
        x: player.x,
        y: player.y,
        vx: -player.dashDirX * (60 + Math.random() * 80) + (Math.random() - 0.5) * 60,
        vy: -player.dashDirY * (60 + Math.random() * 80) + (Math.random() - 0.5) * 60,
        size: 3 + Math.random() * 4,
        color: '#fde047',
        life: 0.35,
        maxLife: 0.35
      });
    }
  }

  triggerSwing(target?: ResourceNode, enemy?: CombatTarget, direction?: { dx: number; dy: number }): void {
    const c = this.context;
    if (!c.getIsPlaying() || c.isModalOpen()) return;

    c.audio.init();
    const state = c.getState();
    const player = c.getPlayer();
    const stats = c.getStats();

    const facing = direction && !target && !enemy && Math.hypot(direction.dx, direction.dy) > .05
      ? Math.atan2(direction.dy, direction.dx)
      : player.facing;
    if (!c.playerSystem.triggerSwing(player, stats, facing)) return;

    c.audio.playSwing();
    const combatHit = !target && c.combatSystem.swing(state, player, stats.reachRadius, stats.swingArc, enemy);
    if (enemy) {
      player.attackTarget = null;
      return;
    }
    let bestTargetScore = Infinity;
    let bestTarget: ResourceNode | null = null;

    c.worldSystem.nodes.forEach(node => {
      if (node.depleted || (target && node.type !== target.type)) return;
      const island = c.worldSystem.islands.find(item => item.id === node.islandId);
      if (island && !island.unlocked(state)) return;

      const dx = node.x - player.x;
      const dy = node.y - player.y;
      const distance = Math.hypot(dx, dy);

      if (distance > stats.reachRadius + node.radius) return;

      const angleToNode = Math.atan2(dy, dx);
      let difference = angleToNode - player.facing;
      while (difference > Math.PI) difference -= Math.PI * 2;
      while (difference < -Math.PI) difference += Math.PI * 2;

      if (Math.abs(difference) <= stats.swingArc * 0.72 || distance < 48) {
        const score = node === target ? -1 : distance + Math.abs(difference) * stats.reachRadius;
        if (score < bestTargetScore) {
          bestTargetScore = score;
          bestTarget = node;
          player.heldTool = node.type === 'tree' ? 'axe' : 'pickaxe';
        }
        c.gatheringSystem.handleHitNode(node, state, stats, !combatHit);
      }
    });
    player.attackTarget = bestTarget;
  }

  triggerContextInteract(): void {
    const c = this.context;
    if (!c.getIsPlaying() || c.isModalOpen()) return;

    const state = c.getState();
    const player = c.getPlayer();
    if (c.stormSystem?.reloadTower(state, player)) return;
    const cache = getNearbyDroneCache(state, player.x, player.y);
    if (cache && c.droneFleetSystem.claimCache(state, player, cache)) return;
    const site = getNearbyEndgameSite(state, player.x, player.y);
    if (site) {
      this.openEndgameSite(site.id);
      return;
    }

    const station = getNearbyStation(player.x, player.y, state);
    const nearbyBlueprint = c.buildingSystem.getNearbyBlueprint(player.x, player.y, state);
    if (nearbyBlueprint && !station?.opensCargo) {
      if (c.ui.inspectionCard.activeInspectedZone?.id === nearbyBlueprint.id) {
        c.buildingSystem.interactWithBlueprint(nearbyBlueprint.id, state, player);
      } else {
        c.ui.inspectionCard.open(nearbyBlueprint);
      }
      return;
    }

    if (station) {
      if (station.buildId === 'droneStation') c.ui.workshopModal.activeUpgradeTab = 'drones';
      c.ui.openModal(station.modal, () => c.getState(), () => c.getPlayer(), () => c.getStats());
      if (station.opensCargo) c.ui.airshipModal.focusWarehouse();
    }
  }

  private openEndgameSite(id: EndgameObjectiveId): void {
    const c = this.context;
    c.ui.inspectionCard.hide();
    c.ui.openModal('modalProjects', () => c.getState(), () => c.getPlayer(), () => c.getStats());
    c.ui.projectsModal.focusEndgame(id);
  }

  handleCanvasClick(tutorial: TutorialCue | null = null): void {
    const c = this.context;
    if (!c.getIsPlaying() || c.isModalOpen()) return;

    c.audio.init();
    c.input.updateWorldMouse(
      c.renderer.camera,
      c.renderer.width,
      c.renderer.height
    );

    const player = c.getPlayer();
    const state = c.getState();
    const mouse = c.input.mouse;
    const clickedMarker = tutorial && Math.hypot(mouse.worldX - tutorial.x, mouse.worldY - tutorial.y + tutorial.lift) < 20 / c.renderer.camera.zoom;
    const x = clickedMarker ? tutorial.x : mouse.worldX;
    const y = clickedMarker ? tutorial.y : mouse.worldY;
    player.facing = Math.atan2(y - player.y, x - player.x);

    const cache = getNearbyDroneCache(state, x, y + 14);
    if (cache) {
      const target = DRONE_SURVEYS[cache];
      if (Math.abs(x - target.x) < 32 && Math.abs(y + 10 - target.y) < 30) {
        if (!c.droneFleetSystem.claimCache(state, player, cache)) player.moveTarget = { x: target.x, y: target.y };
        return;
      }
    }

    const site = getNearbyEndgameSite(state, x, y + 27);
    if (site && Math.abs(x - site.x) < 46 && y >= site.y - 76 && y <= site.y + 22) {
      if (getNearbyEndgameSite(state, player.x, player.y) === site) this.openEndgameSite(site.id);
      else player.moveTarget = { x: site.x, y: site.y, range: 50 };
      return;
    }

    const action = tutorial?.action;
    const guidingMovement = action === 'walk' || action === 'pickup' || action === 'approach' || action === 'unload';
    if (tutorial && guidingMovement && Math.hypot(x - tutorial.x, y - tutorial.y) < 30 &&
        c.worldSystem.isPointWalkable(state, tutorial.x, tutorial.y)) {
      player.moveTarget = { x: tutorial.x, y: tutorial.y, range: action === 'unload' ? 52 : undefined };
      return;
    }
    if (action === 'inspect' || action === 'deposit') {
      const blueprint = c.buildingSystem.getNearbyBlueprint(player.x, player.y, state);
      if (blueprint?.id === 'sawmill' && x >= blueprint.x - 8 && x <= blueprint.x + blueprint.w + 8 &&
          y >= blueprint.y - 22 && y <= blueprint.y + blueprint.h + 8) {
        this.triggerContextInteract();
        return;
      }
    }

    const stats = c.getStats();
    const enemy = c.combatSystem.pickAt(x, y);
    if (enemy) {
      player.facing = Math.atan2(enemy.y - player.y, enemy.x - player.x);
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= stats.reachRadius + ('kind' in enemy ? ENEMIES[enemy.kind].radius : GOLEM_FRAGMENT_RADIUS)) {
        player.moveTarget = null;
        this.triggerSwing(undefined, enemy);
      } else {
        player.moveTarget = { x: enemy.x, y: enemy.y };
      }
      return;
    }
    let clickedNode: ResourceNode | undefined;
    let bestClickScore = Infinity;
    for (const node of c.worldSystem.nodes) {
      const distance = Math.hypot(node.x - x, node.y - y);
      if (node.depleted || distance > node.radius + 26) continue;

      // Clique no corpo do recurso tem prioridade sobre a margem de seleção.
      const score = distance <= node.radius ? distance / node.radius : 1 + (distance - node.radius) / 26;
      if (score < bestClickScore) {
        clickedNode = node;
        bestClickScore = score;
      }
    }

    if (clickedNode) {
      const distance = Math.hypot(clickedNode.x - player.x, clickedNode.y - player.y);
      if (distance <= stats.reachRadius + clickedNode.radius) {
        player.moveTarget = null;
        player.facing = Math.atan2(clickedNode.y - player.y, clickedNode.x - player.x);
        this.triggerSwing(clickedNode);
      } else {
        player.moveTarget = {
          x: clickedNode.x,
          y: clickedNode.y,
          autoHitNode: clickedNode
        };
      }
      return;
    }

    if (
      Math.hypot(x + 95, y + 25) < 58 &&
      Math.hypot(player.x + 95, player.y + 25) < 115
    ) {
      c.ui.openModal('modalMerchant', () => c.getState(), () => c.getPlayer(), () => c.getStats());
      return;
    }

    if (c.worldSystem.isPointWalkable(state, x, y)) {
      player.moveTarget = { x, y };
    } else {
      this.triggerSwing();
    }
  }

  updateHoveredBlueprint(): void {
    // Build prompts are proximity-based. Cursor movement cannot trigger them.
    this.context.setHoveredBlueprint(null);
  }
}
