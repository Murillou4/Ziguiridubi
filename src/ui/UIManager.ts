import { DerivedStats, GameState, PlayerState, SavePayload } from '../domain/types.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { BuildingSystem } from '../gameplay/BuildingSystem.ts';
import { EconomySystem } from '../gameplay/EconomySystem.ts';
import { ContractSystem } from '../gameplay/ContractSystem.ts';
import { UpgradeSystem } from '../gameplay/UpgradeSystem.ts';
import { MachineSystem } from '../gameplay/MachineSystem.ts';
import { ProgressionSystem } from '../gameplay/ProgressionSystem.ts';
import { AirshipSystem } from '../gameplay/AirshipSystem.ts';
import { ResearchSystem } from '../gameplay/ResearchSystem.ts';
import { EndgameSystem } from '../gameplay/EndgameSystem.ts';
import { DroneFleetSystem } from '../gameplay/DroneFleetSystem.ts';
import { AudioManager } from '../audio/AudioManager.ts';
import { SaveService } from '../persistence/SaveService.ts';
import { EventBus } from '../core/EventBus.ts';
import { paintAirship } from '../rendering/airship-art.ts';
import { drawMerchantStall, drawWarehouse } from '../rendering/world-props.ts';
import { onWarehouseIllustrationLoad, type WarehouseArt } from '../rendering/warehouse-art.ts';

import { initResourceGuide } from './ResourceGuide.ts';
import { ToastManager } from './ToastManager.ts';
import { WorldInspectionCard } from './WorldInspectionCard.ts';
import { HUDView } from './HUDView.ts';
import { MerchantModal } from './MerchantModal.ts';
import { WorkshopModal } from './WorkshopModal.ts';
import { ProjectsModal } from './ProjectsModal.ts';
import { AirshipModal } from './AirshipModal.ts';
import { TransferModal } from './TransferModal.ts';
import { SettingsModal } from './SettingsModal.ts';
import { renderDockArt } from './dock-art.ts';

export class UIManager {
  public activeModal: string | null = null;
  private modalTrigger: HTMLElement | null = null;
  private titleModal?: {
    dialog: HTMLDialogElement;
    position: Comment;
    panel: HTMLElement;
    content: HTMLElement;
  };

  public toastManager = new ToastManager();
  public inspectionCard = new WorldInspectionCard();
  public hudView: HUDView;
  public merchantModal: MerchantModal;
  public workshopModal: WorkshopModal;
  public projectsModal: ProjectsModal;
  public airshipModal: AirshipModal;
  public transferModal: TransferModal;
  public settingsModal: SettingsModal;

  constructor(
    private inventorySystem: InventorySystem,
    private buildingSystem: BuildingSystem,
    private economySystem: EconomySystem,
    private contractSystem: ContractSystem,
    private upgradeSystem: UpgradeSystem,
    machineSystem: MachineSystem,
    droneFleetSystem: DroneFleetSystem,
    researchSystem: ResearchSystem,
    endgameSystem: EndgameSystem,
    private progressionSystem: ProgressionSystem,
    private airshipSystem: AirshipSystem,
    private audioManager: AudioManager,
    private saveService: SaveService,
    private eventBus: EventBus
  ) {
    this.hudView = new HUDView(this.inventorySystem);
    this.merchantModal = new MerchantModal(this.inventorySystem, this.economySystem, this.contractSystem);
    this.workshopModal = new WorkshopModal(this.inventorySystem, this.upgradeSystem, this.progressionSystem, machineSystem, researchSystem, droneFleetSystem);
    this.projectsModal = new ProjectsModal(this.inventorySystem, this.eventBus, endgameSystem);
    this.airshipModal = new AirshipModal(this.inventorySystem, this.airshipSystem);
    this.transferModal = new TransferModal(this.saveService, this.eventBus);
    this.settingsModal = new SettingsModal(this.audioManager, this.eventBus);
  }

  init(
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats,
    onStartGame: () => boolean,
    onResetConfirmed: () => void,
    onPayloadLoaded: (payload: SavePayload) => void,
    onCameraFollowChanged: (follow: boolean) => void
  ): void {
    initResourceGuide();
    this.toastManager.init();
    this.inspectionCard.init();
    let artReady = false;

    // 1. Tela Inicial
    this.initTitleDialogs(getState, getPlayer, getStats);
    const btnStart = document.getElementById('btnStartGame');
    if (btnStart) {
      btnStart.addEventListener('click', () => {
        const error = document.getElementById('gameStartError');
        if (!onStartGame()) {
          error?.removeAttribute('hidden');
          return;
        }
        error?.setAttribute('hidden', '');
        if (!artReady) {
          this.initHudArt();
          artReady = true;
        }
        const title = document.getElementById('titleScreen');
        if (title) {
          title.inert = true;
          title.style.opacity = '0';
          setTimeout(() => {
            if (title.inert) title.style.display = 'none';
          }, 450);
        }
        const hud = document.getElementById('hudLayer');
        if (hud) {
          hud.classList.remove('hidden');
          hud.classList.add('flex');
        }
      });
    }

    // 2. Botões do Dock Inferior e HUD
    const hud = document.getElementById('hudLayer');
    const dock = document.getElementById('hudDock');
    if (hud && dock) {
      dock.querySelectorAll<HTMLButtonElement>('button[aria-controls]').forEach(button => {
        button.addEventListener('click', () => {
          const modalId = button.getAttribute('aria-controls');
          if (modalId === 'modalWorkshop' && button.getAttribute('aria-expanded') === 'false') {
            if (button.id === 'btnOpenUpgrades') this.workshopModal.activeUpgradeTab = 'tools';
            this.openModal('modalWorkshop', getState, getPlayer, getStats, button);
            return;
          }
          if (modalId) this.toggleModal(modalId, getState, getPlayer, getStats, button);
        });
      });

      const bottom = dock.closest('.hud-bottom');
      const status = bottom?.querySelector('.hud-travel');
      const updateHudClearance = () => {
        const bounds = dock.getBoundingClientRect();
        if (bounds.height === 0) return;
        const bottomBounds = bottom?.getBoundingClientRect() ?? bounds;
        const statusTop = status?.getBoundingClientRect().top ?? bounds.top;
        // In short landscape viewports the status strip lives at the top of the screen.
        const controlsTop = statusTop < bottomBounds.bottom / 2
          ? bottomBounds.top
          : Math.min(bottomBounds.top, statusTop);
        const dockClearance = Math.ceil(bottomBounds.bottom - bounds.top) + 10;
        hud.style.setProperty('--modal-dock-clearance', `calc(${dockClearance}px + var(--hud-bottom-edge))`);
        hud.style.setProperty('--resource-clearance', `${Math.ceil(bottomBounds.bottom - controlsTop) + 10}px`);
      };
      const dockObserver = new ResizeObserver(updateHudClearance);
      dockObserver.observe(dock);
      if (bottom) dockObserver.observe(bottom);
      if (status) dockObserver.observe(status);
      window.addEventListener('resize', updateHudClearance);
      hud.addEventListener('keydown', event => this.wrapMenuFocus(event, dock));
    }
    document.getElementById('btnOpenSettings')?.addEventListener('click', () => this.toggleModal('modalSettings', getState, getPlayer, getStats));
    document.getElementById('btnHowToPlay')?.addEventListener('click', () => this.toggleModal('modalHowToPlay', getState, getPlayer, getStats));
    document.getElementById('btnOpenTransferFromSettings')?.addEventListener('click', () => this.openModal('modalTransfer', getState, getPlayer, getStats));
    document.getElementById('modalWorkshop')?.addEventListener('mousedown', event => {
      // No Chromium, o botão do meio inicia a rolagem automática já ao pressionar.
      if (event.button === 1) event.preventDefault();
    });
    document.getElementById('btnCollectAirshipHud')?.addEventListener('click', () => {
      this.openModal('modalAirship', getState, getPlayer, getStats);
      this.airshipModal.focusWarehouse();
    });
    const droneSwitch = document.getElementById('btnDroneFarms');
    droneSwitch?.addEventListener('click', () => {
      const state = getState();
      state.droneFarmsPaused = !state.droneFarmsPaused;
      this.eventBus.emit('ui:hud');
      this.eventBus.emit('save:request', { silent: false });
    });

    // 3. Ação do Cartão de Inspeção do Mundo
    document.getElementById('wicActionBtn')?.addEventListener('click', () => {
      if (this.inspectionCard.activeInspectedZone) {
        this.buildingSystem.interactWithBlueprint(this.inspectionCard.activeInspectedZone.id, getState(), getPlayer());
      }
    });

    this.merchantModal.init(getState, getPlayer, getStats);

    // 5. Fechamento de Modais
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => this.closeAllModals());
    });

    document.querySelectorAll('[data-modal-backdrop]').forEach(backdrop => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeAllModals();
      });
    });

    // 6. Inicializa Modais Especializados
    this.transferModal.init(getState, getPlayer, () => this.audioManager.settings, onPayloadLoaded);
    this.settingsModal.init(onResetConfirmed, () => this.drawWorkshopArt(), onCameraFollowChanged);

    // 7. Eventos do EventBus
    this.eventBus.on('ui:toast', (data: { message?: string }) => {
      if (data?.message) this.toastManager.show(data.message);
    });

    this.eventBus.on('ui:hud', () => {
      this.hudView.update(getState(), getPlayer(), getStats());
    });

    this.eventBus.on('ui:health', () => this.hudView.updateHealth(getState()));
    this.eventBus.on('ui:refresh', () => {
      this.refreshAll(getState, getPlayer, getStats);
    });

    this.eventBus.on<string | undefined>('ui:closeModals', modalId => {
      if (!modalId || modalId === this.activeModal) this.closeAllModals();
    });

    this.eventBus.on('input:escape', () => {
      if (this.activeModal) this.closeAllModals();
      else this.openModal('modalSettings', getState, getPlayer, getStats);
    });

    this.eventBus.on('input:openMerchant', () => this.toggleModal('modalMerchant', getState, getPlayer, getStats));
    this.eventBus.on('input:openWorkshop', () => this.toggleModal('modalWorkshop', getState, getPlayer, getStats));
    this.eventBus.on('input:openProjects', () => this.toggleModal('modalProjects', getState, getPlayer, getStats));
    this.eventBus.on('input:openAirship', () => {
      if (getState().builds.airshipDock?.built) {
        this.toggleModal('modalAirship', getState, getPlayer, getStats);
      }
    });
    this.eventBus.on('input:openSettings', () => this.toggleModal('modalSettings', getState, getPlayer, getStats));

    this.eventBus.on('save:indicator', () => {
      const ind = document.getElementById('saveIndicator');
      if (ind) {
        ind.style.opacity = '1';
        setTimeout(() => { ind.style.opacity = '0'; }, 1700);
      }
    });
  }

  private initTitleDialogs(
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats
  ): void {
    const dialog = document.querySelector<HTMLDialogElement>('#titleMenuDialog');
    if (!dialog || typeof dialog.showModal !== 'function') return;

    for (const [triggerId, modalId] of [['btnTitleHelp', 'modalHowToPlay'], ['btnTitleSettings', 'modalSettings']]) {
      const trigger = document.querySelector<HTMLButtonElement>(`#${triggerId}`);
      const panel = document.getElementById(modalId);
      const content = panel?.querySelector<HTMLElement>('[role="dialog"]');
      const label = content?.getAttribute('aria-labelledby');
      if (!trigger || !panel || !content || !label) continue;

      trigger.addEventListener('click', () => {
        if (this.activeModal) this.closeAllModals();
        const position = document.createComment(modalId);
        panel.replaceWith(position);
        content.removeAttribute('role');
        dialog.append(panel);
        dialog.setAttribute('aria-labelledby', label);
        this.titleModal = { dialog, position, panel, content };
        this.openModal(modalId, getState, getPlayer, getStats, trigger);
        dialog.showModal();
      });
      trigger.disabled = false;
    }

    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      this.closeAllModals();
    });
    dialog.addEventListener('close', () => {
      if (!dialog.open && this.titleModal?.dialog === dialog) this.closeAllModals();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog && dialog.open) this.closeAllModals();
    });
  }

  private initHudArt(): void {
    renderDockArt();

    const stall = document.querySelector<HTMLCanvasElement>('[data-ui-art="market"]')?.getContext('2d');
    if (stall) drawMerchantStall(stall, 62, 89, {}, { scale: .96, shadow: false });

    const airship = document.querySelector<HTMLCanvasElement>('[data-ui-art="airship"]')?.getContext('2d');
    if (airship) {
      airship.save();
      airship.translate(64, 57);
      airship.scale(.95, .95);
      paintAirship(airship, 0);
      airship.restore();
    }

    const drawWarehouses = () => {
      this.drawWorkshopArt();
      for (const art of ['classic', 'illustrated'] satisfies WarehouseArt[]) {
        const preview = document.querySelector<HTMLCanvasElement>(`[data-warehouse-preview="${art}"]`)?.getContext('2d');
        if (!preview) continue;
        preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);
        drawWarehouse(preview, 64, 94, {}, { art });
      }
    };
    drawWarehouses();
    onWarehouseIllustrationLoad(drawWarehouses);
  }

  private drawWorkshopArt(): void {
    const bench = document.querySelector<HTMLCanvasElement>('[data-ui-art="workbench"]')?.getContext('2d');
    if (!bench) return;
    bench.clearRect(0, 0, bench.canvas.width, bench.canvas.height);
    drawWarehouse(bench, 62, 89, {}, { scale: .96, shadow: false });
  }

  showTitle(): void {
    const title = document.getElementById('titleScreen');
    if (title) {
      title.inert = false;
      title.style.display = '';
      title.style.opacity = '1';
    }
    const hud = document.getElementById('hudLayer');
    hud?.classList.remove('flex');
    hud?.classList.add('hidden');
  }

  toggleModal(
    modalId: string,
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats,
    trigger?: HTMLElement
  ): void {
    if (this.activeModal === modalId) {
      this.closeAllModals();
    } else {
      this.openModal(modalId, getState, getPlayer, getStats, trigger);
    }
  }

  openModal(
    modalId: string,
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats,
    trigger?: HTMLElement
  ): void {
    const el = document.getElementById(modalId);
    if (!el) return;

    const focused = document.activeElement;
    const returnFocus = this.activeModal ? this.modalTrigger : focused instanceof HTMLElement ? focused : null;
    if (this.activeModal !== modalId) this.hideActiveModal();
    el.classList.remove('hidden');
    el.classList.add('flex');
    this.activeModal = modalId;
    this.modalTrigger = trigger ?? returnFocus;
    this.syncMenuState();
    this.eventBus.emit('ui:modalOpened');
    getPlayer().moveTarget = null;

    if (modalId === 'modalMerchant') {
      this.merchantModal.render(getState(), getPlayer(), getStats());
    } else if (modalId === 'modalWorkshop') {
      this.workshopModal.render(getState(), getPlayer());
    } else if (modalId === 'modalProjects') {
      this.projectsModal.open(getState(), getPlayer());
    } else if (modalId === 'modalAirship') {
      this.airshipModal.render(getState(), getPlayer(), getStats());
    } else if (modalId === 'modalTransfer') {
      this.transferModal.refreshCode(getState(), getPlayer(), this.audioManager.settings);
    } else if (modalId === 'modalSettings') {
      this.settingsModal.syncSliders();
    }
    el.querySelector<HTMLElement>('[data-close-modal]')?.focus({ preventScroll: true });
  }

  closeAllModals(): void {
    this.hideActiveModal();
    this.activeModal = null;
    this.syncMenuState();
    this.modalTrigger?.focus({ preventScroll: true });
    this.modalTrigger = null;
  }

  private hideActiveModal(): void {
    if (!this.activeModal) return;
    if (this.activeModal === 'modalSettings') this.settingsModal.dismissReset();
    const modal = document.getElementById(this.activeModal);
    modal?.classList.add('hidden');
    modal?.classList.remove('flex');
    if (this.titleModal) {
      const { dialog, position, panel, content } = this.titleModal;
      this.titleModal = undefined;
      content.setAttribute('role', 'dialog');
      position.replaceWith(panel);
      dialog.close();
      dialog.removeAttribute('aria-labelledby');
    }
  }

  private syncMenuState(): void {
    const open = this.activeModal !== null;
    document.getElementById('hudLayer')?.toggleAttribute('data-menu-open', open);
    document.querySelectorAll<HTMLElement>('.hud-top, #airshipFlightBanner, #touchControls, #worldInspectionCard, #btnDroneFarms')
      .forEach(element => { element.inert = open; });
    document.querySelectorAll('#hudDock button[aria-controls]').forEach(button => {
      const controlsActiveModal = button.getAttribute('aria-controls') === this.activeModal;
      const active = this.activeModal === 'modalWorkshop' && controlsActiveModal
        ? button.id === (this.modalTrigger?.id === 'btnOpenUpgrades' ? 'btnOpenUpgrades' : 'btnOpenWorkshop')
        : controlsActiveModal;
      button.setAttribute('aria-expanded', String(active));
    });
  }

  private wrapMenuFocus(event: KeyboardEvent, dock: HTMLElement): void {
    if (event.key !== 'Tab' || !this.activeModal) return;
    const panel = document.getElementById(this.activeModal);
    if (!panel) return;
    const selector = 'button, input, textarea, select, summary, a[href], [tabindex]';
    const controls = [...dock.querySelectorAll<HTMLElement>(selector), ...panel.querySelectorAll<HTMLElement>(selector)]
      .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first || document.activeElement !== (event.shiftKey ? first : last)) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }

  refreshActiveModalResources(state: GameState, player: PlayerState, stats: DerivedStats): void {
    if (this.activeModal === 'modalWorkshop') {
      this.workshopModal.refreshResources(state, player);
    } else if (this.activeModal === 'modalMerchant') {
      this.merchantModal.render(state, player, stats);
    } else if (this.activeModal === 'modalProjects') {
      this.projectsModal.refreshResources(state, player);
    }
  }

  refreshAll(
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats
  ): void {
    const state = getState();
    const player = getPlayer();
    const stats = getStats();

    this.hudView.update(state, player, stats);
    this.settingsModal.syncSliders();

    document.getElementById('btnOpenAirship')?.classList.toggle('hidden', !state.builds.airshipDock?.built);

    // A compra pode alterar nível, custo e disponibilidade do upgrade selecionado.
    if (this.activeModal === 'modalWorkshop') {
      this.workshopModal.render(state, player);
    } else if (this.activeModal === 'modalProjects') {
      this.projectsModal.render(state, player);
    }
  }
}
