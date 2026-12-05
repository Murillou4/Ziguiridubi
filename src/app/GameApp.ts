import type { CombatLoot, PlayerDamageFeedback } from '../domain/Combat.ts';
import { DerivedStats, DropItem, GameState, NodeType, PlayerState, SavePayload } from '../domain/types.ts';
import { droneEquipmentKey } from '../domain/Defense.ts';
import { ASCENSION_REWARD, canAscend, getNextCycleSeed, retainedUpgrades } from '../domain/Ascension.ts';
import { createDefaultState } from '../domain/GameState.ts';
import { createDefaultPlayer } from '../domain/PlayerState.ts';
import { getDerivedStats } from '../domain/Stats.ts';
import { GameClock } from '../core/GameClock.ts';
import { GameLoop } from '../core/GameLoop.ts';
import { BlueprintConfig } from '../config/buildings.ts';
import { DRONE_KINDS, DRONE_MODELS } from '../config/drones.ts';
import { GameAppServices, GameRuntimeContext } from './GameContext.ts';
import { GameSimulationController } from './GameSimulationController.ts';
import { PlayerInteractionController } from './PlayerInteractionController.ts';
import { TutorialController } from './TutorialController.ts';
import { StormDefenseSystem } from '../gameplay/StormDefenseSystem.ts';
import { CombatSystem } from '../gameplay/CombatSystem.ts';
import { AccountFlow } from './AccountFlow.ts';
import { OnlinePlayers } from './OnlinePlayers.ts';
import { createJourneyState } from './createJourneyState.ts';
import { createDefaultAudioSettings } from '../audio/AudioSettings.ts';

/**
 * Composição e ciclo de vida da partida.
 * Regras de interação e atualização por frame pertencem aos controladores dedicados.
 */
export class GameApp {
  public isPlaying = false;
  private readonly touchDisplay = typeof window === 'undefined' ? null : window.matchMedia?.('(any-pointer: coarse)');
  public state: GameState;
  public player: PlayerState;
  public clock: GameClock;
  public loop: GameLoop;
  public hoveredBlueprint: BlueprintConfig | null = null;

  public readonly services: GameAppServices;
  public readonly combatSystem: CombatSystem;
  public readonly stormSystem: StormDefenseSystem;
  public readonly simulation: GameSimulationController;
  public readonly interactions: PlayerInteractionController;
  private readonly tutorial: TutorialController;
  private resumedSinceRender = false;

  constructor(services: GameAppServices) {
    this.services = services;
    this.state = createDefaultState();
    this.player = createDefaultPlayer();
    this.clock = new GameClock();
    this.combatSystem = new CombatSystem(services.eventBus, services.worldSystem, services.gatheringSystem, services.droneSystem);
    this.tutorial = new TutorialController(services.inventorySystem, services.buildingSystem);

    this.stormSystem = new StormDefenseSystem(this.combatSystem, services.inventorySystem, services.eventBus);

    const context: GameRuntimeContext = {
      ...services,
      clock: this.clock,
      combatSystem: this.combatSystem,
      stormSystem: this.stormSystem,
      getState: () => this.state,
      setState: state => { this.state = state; },
      getPlayer: () => this.player,
      setPlayer: player => { this.player = player; },
      getIsPlaying: () => this.isPlaying,
      setIsPlaying: value => { this.isPlaying = value; },
      isModalOpen: () => Boolean(this.services.ui.activeModal),
      getHoveredBlueprint: () => this.hoveredBlueprint,
      setHoveredBlueprint: blueprint => { this.hoveredBlueprint = blueprint; },
      getStats: () => this.getStats()
    };

    this.interactions = new PlayerInteractionController(context);
    this.simulation = new GameSimulationController(context, this.interactions);

    this.loop = new GameLoop(
      (dt, isCatchingUp) => {
        const { x, y } = this.player;
        this.simulation.update(dt, isCatchingUp);
        if (!this.isPlaying) return;

        if (this.tutorial.recordMovement(this.state, Math.hypot(this.player.x - x, this.player.y - y)) ||
            this.tutorial.finishPickup(this.state, this.clock.worldTime)) {
          this.services.eventBus.emit('save:request');
        }
      },
      () => this.render()
    );

    this.bindAppEvents();
  }

  getStats(): DerivedStats {
    return getDerivedStats(this.state);
  }

  private bindAppEvents(): void {
    const { eventBus, input, renderer, saveService, audio, droneSystem, endgameSystem } = this.services;

    for (const inputEvent of ['input:dash', 'input:swing', 'input:interact', 'input:canvasClick']) {
      eventBus.on(inputEvent, () => { if (this.isPlaying && !this.services.ui.activeModal) this.stormSystem.noteActivity(); });
    }

    eventBus.on<readonly string[]>('ascension:requested', upgrades => this.beginAscension(upgrades));
    eventBus.on('input:dash', () => this.interactions.triggerDash());
    eventBus.on<{ dx: number; dy: number } | undefined>('input:swing', direction => {
      this.interactions.triggerSwing(undefined, undefined, direction);
    });
    eventBus.on('ui:modalOpened', () => input.virtualJoystick.reset());
    eventBus.on('input:interact', () => this.interactions.triggerContextInteract());

    const canControlCamera = () => this.isPlaying && !this.services.ui.activeModal;
    eventBus.on('input:cameraPan', ({ dx, dy }: { dx: number; dy: number }) => {
      if (canControlCamera()) renderer.camera.pan(dx, dy);
    });
    eventBus.on('input:cameraZoom', ({ factor, x, y }: { factor: number; x: number; y: number }) => {
      if (!canControlCamera()) return;
      renderer.camera.changeZoom(
        factor,
        x - renderer.width / 2,
        y - renderer.height / 2
      );
    });
    eventBus.on('input:cameraRecenter', () => {
      if (canControlCamera()) renderer.camera.recenter(this.player.x, this.player.y);
    });

    eventBus.on('input:mouseMove', () => {
      input.updateWorldMouse(
        renderer.camera,
        renderer.width,
        renderer.height
      );
      this.interactions.updateHoveredBlueprint();
    });

    eventBus.on('input:canvasClick', () => this.interactions.handleCanvasClick(this.getTutorialCue()));

    eventBus.on('gathering:depleted', (type: NodeType) => {
      if (this.tutorial.recordDepletion(this.state, type)) eventBus.emit('save:request');
    });
    eventBus.on('gathering:pickedUp', (drop: DropItem) => {
      this.tutorial.recordPickup(this.state, drop, this.clock.worldTime);
    });
    eventBus.on('building:deposited', (id: string) => this.tutorial.recordDeposit(this.state, id));
    eventBus.on<GameState>('contract:completed', state => {
      if (state === this.state) endgameSystem.recordContract(state);
    });
    eventBus.on<{ state: GameState; routeId: string; count: number }>('airship:claimed', ({ state, routeId, count }) => {
      if (state === this.state) {
        this.services.contractSystem.recordExpedition(state, routeId, count);
        endgameSystem.recordExpedition(state, routeId);
      }
    });

    eventBus.on<string>('equipment:serviced', id => {
      const drone = droneSystem.drones.find(item => droneEquipmentKey(item) === id);
      if (drone) delete drone.disabledFor;
    });

    eventBus.on('upgrade:purchased', (data: { id?: string }) => {
      if (DRONE_KINDS.some(kind => DRONE_MODELS[kind].upgrade === data?.id)) {
        droneSystem.syncDrones(this.state);
      }
    });

    eventBus.on('fx:burst', (data: { x: number; y: number; color: string; count?: number }) => {
      renderer.effectsRenderer.addBurst(data.x, data.y, data.color, data.count || 10);
    });

    eventBus.on('fx:floatingText', (data: { x: number; y: number; text: string; color?: string }) => {
      renderer.effectsRenderer.addFloatingText(data.x, data.y, data.text, data.color || '#fef3c7');
    });

    eventBus.on<CombatLoot>('combat:loot', loot => renderer.effectsRenderer.addCombatLoot(loot));
    eventBus.on<PlayerDamageFeedback>('combat:playerHit', feedback => renderer.effectsRenderer.addPlayerDamage(feedback));
    eventBus.on<{ x: number; y: number }>('combat:playerHealed', ({ x, y }) => {
      renderer.effectsRenderer.addHealingHearts(x, y);
      this.services.ui.hudView.animateHealthRecovery();
    });
    eventBus.on<{ x: number; y: number }>('combat:fainted', ({ x, y }) => renderer.camera.recenter(x, y));

    eventBus.on('game:hitstop', (data: { duration?: number }) => {
      this.clock.addHitStop(data?.duration || 0.032);
    });

    eventBus.on('save:request', (data: { silent?: boolean; afterFrame?: boolean }) => {
      if (data?.afterFrame) saveService.queueCheckpoint(this.state, this.player, audio.settings);
      else saveService.save(this.state, this.player, audio.settings, data?.silent ?? true);
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => renderer.resize());
      window.addEventListener('pagehide', () => {
        if (this.isPlaying) saveService.save(this.state, this.player, audio.settings, true);
      });
      window.addEventListener('focus', () => {
        this.clock.syncRealTime(new Date(), false);
        audio.resumeIfNeeded?.();
        this.services.ui?.refreshAll?.(
          () => this.state,
          () => this.player,
          () => this.getStats()
        );
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.isPlaying) saveService.save(this.state, this.player, audio.settings);
        } else {
          this.clock.syncRealTime(new Date(), true);
          this.resumedSinceRender = true;
          audio.resumeIfNeeded?.();
          this.services.ui?.refreshAll?.(
            () => this.state,
            () => this.player,
            () => this.getStats()
          );
        }
      });
    }
  }

  init(): void {
    const {
      input,
      renderer,
      audio,
      saveService,
      ui,
      droneSystem,
      worldSystem
    } = this.services;

    const saved = saveService.load();
    if (saved) {
      this.applySavePayload(saved, false);
      const startLabel = document.getElementById('btnStartLabel');
      if (startLabel) startLabel.textContent = 'Continuar jornada';
    } else {
      this.state = createJourneyState(this.services.contractSystem);
      worldSystem.initNodes(this.state.worldSeed, this.state.worldLayout);
    }

    input.init(renderer.canvas, () => this.isPlaying, () => Boolean(ui.activeModal));
    droneSystem.syncDrones(this.state);
    const onlinePlayers = new OnlinePlayers(() => accounts.renewPresence());
    onlinePlayers.init();

    ui.init(
      () => this.state,
      () => this.player,
      () => this.getStats(),
      () => {
        audio.init();
        audio.playUpgrade();
        renderer.camera.zoom = 1;
        renderer.camera.recenter(this.player.x, this.player.y);
        this.isPlaying = true;
        this.loop.setFrameRateListener(fps => ui.hudView.updateFrameRate(fps));
        onlinePlayers.setPlaying(true);
        ui.refreshAll(() => this.state, () => this.player, () => this.getStats());
      },
      () => this.resetGame(),
      payload => this.applySavePayload(payload),
      follow => {
        renderer.camera.setFollowPlayer(follow);
        if (follow) renderer.camera.recenter(this.player.x, this.player.y);
      }
    );

    ui.refreshAll(() => this.state, () => this.player, () => this.getStats());
    const accounts = new AccountFlow(saveService, {
      checkpoint: () => {
        if (this.isPlaying) saveService.save(this.state, this.player, audio.settings);
      },
      leaveGame: () => {
        if (this.isPlaying) saveService.save(this.state, this.player, audio.settings);
        this.isPlaying = false;
        this.loop.setFrameRateListener(null);
        onlinePlayers.setPlaying(false);
        input.resetInputs();
        ui.closeAllModals();
        ui.inspectionCard.hide();
        ui.showTitle();
      },
      load: payload => {
        this.player = createDefaultPlayer();
        // Contas antigas continuam sorteando os nós ao abrir a jornada.
        if (payload && payload.state.worldSeed === undefined && this.state.worldSeed === undefined) {
          worldSystem.initNodes();
        }
        this.applySavePayload(payload ?? saveService.buildSavePayload(
          createJourneyState(this.services.contractSystem), this.player, createDefaultAudioSettings()
        ), false);
        const label = document.getElementById('btnStartLabel');
        if (label) label.textContent = payload ? 'Continuar jornada' : 'Iniciar jornada';
      }
    });
    accounts.init();
    this.loop.start();
  }

  applySavePayload(payload: SavePayload, persist = true): void {
    const { audio, droneSystem, saveService, ui, gatheringSystem, worldSystem } = this.services;

    if (payload.state.worldSeed !== undefined || this.state.worldSeed !== undefined) {
      worldSystem.initNodes(payload.state.worldSeed, payload.state.worldLayout);
    }
    saveService.cancelQueuedCheckpoint();
    this.state = payload.state;
    this.player.x = payload.playerPos.x;
    this.player.y = payload.playerPos.y;
    // Older saves can point to terrain that moved when the islands expanded.
    if (!worldSystem.isPointWalkable(this.state, this.player.x, this.player.y)) {
      this.player.x = 0;
      this.player.y = 0;
    }
    this.player.backpack = [];
    this.player.moveTarget = null;
    this.player.attackTarget = null;
    this.player.dashTimer = 0;
    this.player.swingTimer = 0;
    this.player.cooldownTimer = 0;
    this.player.invulnTimer = 0;
    delete this.player.hurt;
    this.player.vx = 0;
    this.player.vy = 0;
    gatheringSystem.drops = [];
    this.combatSystem.reset(this.state);
    this.stormSystem.reset();
    this.simulation.resetTimers();

    Object.assign(audio.settings, payload.audio);
    audio.applyVolumes();

    // Drone entities are runtime-only and are not part of the save payload.
    // Recreate them from the imported upgrade levels instead of retaining old jobs/cargo.
    droneSystem.drones = [];
    droneSystem.syncDrones(this.state);
    if (persist) saveService.save(this.state, this.player, audio.settings, false);
    ui.refreshAll(() => this.state, () => this.player, () => this.getStats());
  }

  resetGame(): void {
    const {
      saveService,
      gatheringSystem,
      droneSystem,
      worldSystem,
      audio,
      ui,
      eventBus
    } = this.services;

    saveService.clear();
    this.state = createJourneyState(this.services.contractSystem);
    this.player = createDefaultPlayer();
    this.simulation.resetTimers();
    gatheringSystem.drops = [];
    this.combatSystem.reset(this.state);
    this.stormSystem.reset();
    droneSystem.drones = [];
    worldSystem.initNodes(this.state.worldSeed, this.state.worldLayout);
    droneSystem.syncDrones(this.state);

    saveService.save(this.state, this.player, audio.settings, false);
    ui.refreshAll(() => this.state, () => this.player, () => this.getStats());
    ui.closeAllModals();
    eventBus.emit('ui:toast', { message: 'Nova jornada iniciada na Clareira do Vale!' });
  }

  beginAscension(selected: readonly string[]): boolean {
    if (!this.isPlaying || !canAscend(this.state)) return false;
    const kept = retainedUpgrades(this.state, selected);
    if (!kept) return false;
    const next = createDefaultState();
    next.cycle = this.state.cycle + 1;
    next.worldSeed = getNextCycleSeed(this.state);
    next.contracts = this.services.contractSystem.generateContracts(next.phase);
    Object.assign(next.upgrades, kept);
    Object.assign(next.storage, ASCENSION_REWARD);
    const player = createDefaultPlayer();
    const { saveService, audio, ui, renderer, eventBus } = this.services;
    const payload = saveService.buildSavePayload(next, player, audio.settings);
    if (!saveService.save(next, player, audio.settings)) {
      eventBus.emit('ui:toast', { message: 'O próximo ciclo precisa ser salvo antes de começar. Tente novamente.' });
      return false;
    }
    ui.closeAllModals();
    this.clock.reset();
    this.applySavePayload(payload, false);
    renderer.camera.recenter(player.x, player.y);
    eventBus.emit('ui:toast', { message: `Ascensão concluída. Ciclo ${next.cycle + 1} iniciado.` });
    return true;
  }

  private getTutorialCue(stats = this.getStats()) {
    const { ui, worldSystem, gatheringSystem } = this.services;
    if (!this.isPlaying || ui.activeModal || !this.state.tutorialStep || this.state.tutorialStep === 'done') return null;
    return this.tutorial.getCue(
      this.state, this.player, worldSystem.nodes, gatheringSystem.drops, stats.maxBackpack,
      ui.inspectionCard.activeInspectedZone?.id
    );
  }

  render(): void {
    const { renderer, worldSystem, buildingSystem, droneSystem, gatheringSystem, ui, input } = this.services;
    if (!this.isPlaying && this.touchDisplay?.matches) {
      renderer.showBackdrop();
      this.services.saveService.afterFrame();
      return;
    }
    const stats = this.getStats();
    const tutorialCue = this.getTutorialCue(stats);
    // O primeiro quadro visível atualiza a fauna mesmo se a simulação já sincronizou o relógio.
    const atmosphere = this.resumedSinceRender ? { ...this.clock.realTime, jumped: true } : this.clock.realTime;
    this.resumedSinceRender = false;
    ui.hudView.updateTutorial(tutorialCue, input.mode);
    ui.hudView.updateStorm?.(this.state, this.isPlaying ? this.stormSystem.event : null);
    renderer.render(
      this.state,
      this.player,
      stats,
      worldSystem,
      buildingSystem,
      droneSystem.drones,
      gatheringSystem.drops,
      this.clock.worldTime,
      ui.activeModal,
      this.isPlaying,
      atmosphere,
      Boolean(ui.inspectionCard.activeInspectedZone),
      tutorialCue,
      this.combatSystem.enemies,
      this.stormSystem
    );
    this.services.saveService.afterFrame();
  }
}
