import { GameRuntimeContext } from './GameContext.ts';
import { PlayerInteractionController } from './PlayerInteractionController.ts';
import { WAREHOUSE_POSITION } from '../config/buildings.ts';

/** Atualiza os sistemas de simulação na ordem de execução do jogo. */
export class GameSimulationController {
  private unloadTimer = 0;
  private pendingUiTick = false;
  private pendingAutosave = false;

  constructor(
    private readonly context: GameRuntimeContext,
    private readonly interactions = new PlayerInteractionController(context)
  ) {}

  update(dt: number, isCatchingUp: boolean = false): void {
    const c = this.context;
    const clockInfo = c.clock.update(dt);
    const state = c.getState();
    const player = c.getPlayer();

    // Keep clouds animated on the title screen, during hit-stop, and during gameplay.
    c.worldSystem.updateClouds(dt);

    if (!c.getIsPlaying()) {
      c.renderer.camera.setIdlePan(c.clock.worldTime, c.renderer.width, c.renderer.height);
      return;
    }

    if (c.audio?.update) {
      c.audio.update(dt, c.clock.realTime, isCatchingUp);
    } else {
      c.audio?.updateWeather?.(c.clock.realTime.weather);
    }

    if (clockInfo.isHitStopped) return;

    const stats = c.getStats();

    // 1. Movimentação do jogador e ameaças locais.
    const canControl = !c.isModalOpen() && (typeof document === 'undefined' || !document.hidden);
    c.stormSystem.update(state, player, c.clock.realTime.weather, dt, canControl && !isCatchingUp);
    if (!c.isModalOpen()) {
      const dodging = player.dashTimer > 0;
      const inputState = c.input.getPlayerInput();
      if (canControl && !isCatchingUp && inputState.hasInput) c.stormSystem.noteActivity();
      c.playerSystem.update(
        player,
        state,
        stats,
        dt,
        inputState,
        (currentState, x, y) => c.worldSystem.isPlayerPositionWalkable(currentState, x, y),
        (currentState, x, y) => c.worldSystem.isPointWalkable(currentState, x, y),
        node => {
          if (!isCatchingUp) this.interactions.triggerSwing(node);
        }
      );
      if (canControl) {
        c.combatSystem.update(state, player, dt, c.clock.realTime.period === 'night', dodging, !isCatchingUp);
      }
    }

    // 2. Descarregamento automático perto do armazém.
    if (
      player.backpack.length > 0 &&
      Math.hypot(player.x - WAREHOUSE_POSITION.x, player.y - WAREHOUSE_POSITION.y) < 82
    ) {
      this.unloadTimer -= dt;
      if (this.unloadTimer <= 0) {
        this.unloadTimer = 0.06;
        const resource = c.inventorySystem.unloadOneToStorage(state, player);
        if (resource && !isCatchingUp) {
          c.renderer.effectsRenderer.addWarehouseTransfer(resource, player);
          c.ui.hudView.update(state, player, stats);
        }
      }
    }

    // 3. Nós e respawn do mundo.
    c.worldSystem.update(dt, node => {
      if (!isCatchingUp) {
        c.renderer.effectsRenderer.addBurst(node.x, node.y, '#a7f3d0', 10);
      }
    });

    // 4. Drops físicos e coleta magnética.
    c.gatheringSystem.updateDrops(player, stats, dt, (x, y) => c.worldSystem.isPointWalkable(state, x, y), drop => {
      if (!c.inventorySystem.addToBackpack(player, drop.resource, stats.maxBackpack)) return;
      c.eventBus.emit('gathering:pickedUp', drop);
      if (!isCatchingUp) c.audio.playPickup();
      if (!isCatchingUp) c.ui.hudView.update(state, player, stats);
    });

    // 5. Economia, expedição, produção e automação.
    const marketChanged = c.economySystem.update(state, dt);
    if (marketChanged && !isCatchingUp && c.ui.activeModal === 'modalMerchant') {
      c.ui.refreshActiveModalResources?.(state, player, stats);
    }
    c.contractSystem.observeExploration(state, player, c.worldSystem.nodes);
    c.airshipSystem.update(state, dt);
    c.machineSystem.update(state, player, stats, dt);
    c.droneSystem.update(state, stats, c.worldSystem.nodes, c.worldSystem.islands, dt, c.gatheringSystem.drops);
    c.droneFleetSystem.update(state, dt);
    c.progressionSystem.evaluateExpansion(state);

    // 6. Efeitos e câmera.
    if (!isCatchingUp) {
      c.renderer.effectsRenderer.update(dt, resource => {
        c.audio.playPickup();
        c.ui.hudView.animateWarehouseReceipt(resource);
      });
      c.renderer.camera.update(player.x, player.y);
    }

    // 7. Cartão contextual de inspeção.
    const selectedBlueprint = c.ui.inspectionCard.activeInspectedZone;
    if (!isCatchingUp && selectedBlueprint) {
      const targetBlueprint = !c.isModalOpen() &&
        c.buildingSystem.getNearbyBlueprint(player.x, player.y, state)?.id === selectedBlueprint.id
        ? selectedBlueprint : null;

      c.ui.inspectionCard.update(
        targetBlueprint,
        state,
        player,
        c.buildingSystem,
        c.inventorySystem,
        c.renderer.width,
        c.renderer.height,
        c.input.mode
      );
    }

    // 8. Atualizações periódicas da interface e autosave.
    this.pendingUiTick ||= clockInfo.shouldTickUI;
    this.pendingAutosave ||= clockInfo.shouldAutoSave;

    if (this.pendingUiTick && !isCatchingUp) {
      this.pendingUiTick = false;
      c.ui.hudView.update(state, player, stats);
      c.ui.refreshActiveModalResources?.(state, player, stats);
      if (c.ui.activeModal === 'modalAirship') {
        c.ui.airshipModal.render(state, player, stats);
      }
    }

    if (this.pendingAutosave && !isCatchingUp) {
      this.pendingAutosave = false;
      c.saveService.save(state, player, c.audio.settings, true);
    }
  }

  resetTimers(): void {
    this.unloadTimer = 0;
    this.pendingUiTick = false;
    this.pendingAutosave = false;
    this.context.renderer?.effectsRenderer.clearWarehouseTransfers();
    this.context.renderer?.effectsRenderer.clearCombatFeedback();
  }
}
