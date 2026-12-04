import { GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { BLUEPRINTS_DEF, BlueprintConfig } from '../config/buildings.ts';
import { RESOURCES } from '../config/resources.ts';
import { BuildingSystem } from '../gameplay/BuildingSystem.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { resourceIcon } from './resource-icon.ts';
import type { InputMode } from '../input/InputManager.ts';

export class WorldInspectionCard {
  public activeInspectedZone: BlueprintConfig | null = null;
  private cardEl: HTMLElement | null = null;
  private contentKey = '';
  private left = '';
  private top = '';
  private fields?: {
    title: HTMLElement | null;
    description: HTMLElement | null;
    progress: HTMLElement | null;
    costs: HTMLElement | null;
    button: HTMLButtonElement | null;
    buttonText: HTMLElement | null;
  };

  init(): void {
    if (this.cardEl) return;
    this.cardEl = document.getElementById('worldInspectionCard');
    if (!this.cardEl) return;
    this.cardEl.style.transform = 'translate(-50%, 0)';
    this.fields = {
      title: document.getElementById('wicTitle'),
      description: document.getElementById('wicDesc'),
      progress: document.getElementById('wicProgressPct'),
      costs: document.getElementById('wicCosts'),
      button: document.querySelector<HTMLButtonElement>('#wicActionBtn'),
      buttonText: document.getElementById('wicActionText')
    };
    document.getElementById('wicCloseBtn')?.addEventListener('click', () => this.hide());
  }

  open(blueprint: BlueprintConfig): void {
    this.activeInspectedZone = blueprint;
  }

  hide(): void {
    if (this.cardEl) {
      this.cardEl.classList.add('hidden');
    }
    this.activeInspectedZone = null;
  }

  update(
    targetBp: BlueprintConfig | null,
    state: GameState,
    player: PlayerState,
    buildingSystem: BuildingSystem,
    inventorySystem: InventorySystem,
    screenWidth: number,
    screenHeight: number,
    inputMode: InputMode = 'keyboard'
  ): void {
    if (!this.cardEl) this.init();
    const fields = this.fields;
    if (!this.cardEl || !fields) return;

    const buildState = targetBp && state.builds[targetBp.id];
    if (!targetBp || !buildState || buildState.built) {
      this.hide();
      return;
    }
    this.activeInspectedZone = targetBp;

    // Card stays in a stable HUD area rather than floating over the world target.
    const left = `${Math.max(160, Math.min(screenWidth - 160, screenWidth / 2))}px`;
    const top = `${Math.max(108, Math.min(screenHeight - 180, 124))}px`;
    if (this.left !== left) this.cardEl.style.left = this.left = left;
    if (this.top !== top) this.cardEl.style.top = this.top = top;
    if (this.cardEl.classList.contains('hidden')) this.cardEl.classList.remove('hidden');

    const tutorialDeposit = state.tutorialStep === 'deposit' && targetBp.id === 'sawmill';
    const requiredBuild = targetBp.requiresBuild;
    const blockedByBuild = Boolean(requiredBuild && !state.builds[requiredBuild]?.built);
    const costs = Object.entries(targetBp.cost).map(([key, needed]) => {
      const resource = key as ResourceId;
      const paid = buildState.paid[resource] || 0;
      const available = inventorySystem.getTotalResource(state, player, resource);
      return { resource, needed, paid, contribution: Math.min(needed - paid, available) };
    });
    const keyboard = inputMode === 'keyboard';
    const contentKey = [targetBp.id, tutorialDeposit, keyboard, blockedByBuild,
      ...costs.map(({ paid, contribution }) => `${paid}:${contribution}`)].join('|');
    if (this.contentKey === contentKey) return;
    this.contentKey = contentKey;

    this.cardEl.toggleAttribute('data-tutorial-deposit', tutorialDeposit);
    if (fields.title && fields.title.textContent !== targetBp.name) fields.title.textContent = targetBp.name;
    if (fields.description && fields.description.textContent !== targetBp.desc) fields.description.textContent = targetBp.desc;
    const progress = `${buildingSystem.getBlueprintProgressPct(targetBp, state)}%`;
    if (fields.progress && fields.progress.textContent !== progress) fields.progress.textContent = progress;
    if (fields.costs) {
      fields.costs.innerHTML = costs.map(({ resource, needed, paid, contribution }) => `
        <div class="flex items-center justify-between ${paid + contribution >= needed ? 'ui-ink-moss' : 'ui-ink-clay'}">
          <span>${resourceIcon(resource, true)} ${RESOURCES[resource].name}</span>
          <span class="font-bold">${paid + contribution}/${needed} ${paid >= needed ? '✓' : ''}</span>
        </div>
      `).join('');
    }

    const { button, buttonText } = fields;
    if (!button || !buttonText) return;
    const canDeposit = !blockedByBuild && costs.some(cost => cost.contribution > 0);
    const className = canDeposit
      ? 'mt-3 w-full py-2 px-3 rounded-xl ui-fill-honey ui-hover-honey ui-ink font-bold text-xs shadow transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5'
      : 'mt-3 w-full py-2 px-3 rounded-xl ui-fill-inset ui-ink-muted font-semibold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed';
    if (button.disabled === canDeposit) button.disabled = !canDeposit;
    if (button.className !== className) button.className = className;
    const prerequisite = blockedByBuild ? BLUEPRINTS_DEF.find(bp => bp.id === requiredBuild) : undefined;
    const label = canDeposit
      ? `${keyboard ? '[E] ' : ''}${tutorialDeposit ? 'Depositar madeira' : 'Depositar materiais'}`
      : prerequisite ? `Requer ${prerequisite.name.split(':')[0]}` : 'Colete ou Venda Recursos para Construir';
    if (buttonText.textContent !== label) buttonText.textContent = label;
  }
}
