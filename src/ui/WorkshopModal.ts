import { GameState, PlayerState, ResourceId, SpecializationId, UpgradeDef } from '../domain/types.ts';
import { AIRSHIP_RELIC_BONUSES, UPGRADE_CATEGORIES, UPGRADES_DEF } from '../config/upgrades.ts';
import { LEGENDARY_BRANCHES, LEGENDARY_UPGRADES } from '../config/legendaryUpgrades.ts';
import { SPECIALIZATIONS } from '../config/specializations.ts';
import { MACHINE_RECIPES, type MachineId } from '../config/machines.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import { resourceIcon } from './resource-icon.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { UpgradeSystem } from '../gameplay/UpgradeSystem.ts';
import { ProgressionSystem } from '../gameplay/ProgressionSystem.ts';
import { MachineSystem } from '../gameplay/MachineSystem.ts';
import { ResearchSystem } from '../gameplay/ResearchSystem.ts';
import { ResearchView } from './ResearchView.ts';
import { DroneFleetSystem } from '../gameplay/DroneFleetSystem.ts';
import { DroneFleetView } from './DroneFleetView.ts';

const machineRecipes = Object.values(MACHINE_RECIPES);

export class WorkshopModal {
  public activeUpgradeTab: string = 'tools';
  private researchView: ResearchView;
  private droneFleetView: DroneFleetView;

  constructor(
    private inventorySystem: InventorySystem,
    private upgradeSystem: UpgradeSystem,
    private progressionSystem: ProgressionSystem,
    private machineSystem: MachineSystem,
    researchSystem: ResearchSystem,
    droneFleetSystem: DroneFleetSystem
  ) {
    this.researchView = new ResearchView(researchSystem);
    this.droneFleetView = new DroneFleetView(droneFleetSystem, inventorySystem);
  }

  render(state: GameState, player: PlayerState): void {
    const tabsEl = document.getElementById('upgradeTabs');
    if (!tabsEl) return;

    const hasCelestialCore = (state.upgrades.relicCelestialCore ?? 0) > 0;
    const showRelics = state.phase >= 6 || hasCelestialCore;
    const tabs: { id: string; label: string }[] = UPGRADE_CATEGORIES.filter(tab =>
      tab.id !== 'legendary' || showRelics
    );
    tabs.splice(3, 0, { id: 'research', label: 'Pesquisas' });
    if (state.builds.droneStation?.built) tabs.splice(5, 0, { id: 'drones', label: 'Drones' });
    if (state.phase >= 5) {
      tabs.push({ id: 'specialization', label: 'Especialização' });
    }
    if (!tabs.some(tab => tab.id === this.activeUpgradeTab)) this.activeUpgradeTab = tabs[0].id;

    tabsEl.innerHTML = tabs.map(t => {
      const active = this.activeUpgradeTab === t.id;
      return `
        <button type="button" data-upg-tab="${t.id}" aria-pressed="${active}">
          ${t.label}
        </button>
      `;
    }).join('');

    tabsEl.querySelectorAll('[data-upg-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeUpgradeTab = btn.getAttribute('data-upg-tab')!;
        this.render(state, player);
      });
    });

    const listEl = document.getElementById('upgradeList');
    if (!listEl) return;
    listEl.dataset.category = this.activeUpgradeTab;

    if (this.activeUpgradeTab === 'drones') {
      this.droneFleetView.render(listEl, state, player);
      return;
    }

    if (this.activeUpgradeTab === 'research') {
      this.researchView.render(listEl, state, player);
      return;
    }

    if (this.activeUpgradeTab === 'specialization') {
      listEl.innerHTML = SPECIALIZATIONS.map(sp => {
        const active = state.specialization === sp.id;
        return `
          <div class="specialization-sheet p-4 border flex flex-col justify-between ${
            active ? 'ui-fill-sand ui-edge-honey' : 'ui-fill-light ui-edge'
          }">
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-base font-bold ui-ink">${sp.name}</span>
                ${
                  active
                    ? '<span class="ui-ink-moss text-xs font-bold">Ativa</span>'
                    : ''
                }
              </div>
              <p class="text-xs ui-ink-muted mb-3">${sp.tagline}</p>
              <ul class="space-y-1 text-xs ui-ink-moss mb-4">
                ${sp.bonuses.map(b => `<li>✦ ${b}</li>`).join('')}
              </ul>
            </div>
            <button data-spec-id="${sp.id}" class="w-full py-2 rounded-xl text-xs font-bold cursor-pointer ${
          active
            ? 'ui-fill-inset ui-ink-muted'
            : 'ui-fill-honey ui-hover-honey ui-ink'
        }">
              ${active ? 'Especialização ativa' : 'Escolher especialização'}
            </button>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-spec-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const specId = btn.getAttribute('data-spec-id') as SpecializationId;
          this.progressionSystem.selectSpecialization(state, specId);
          this.render(state, player);
        });
      });
      return;
    }

    const filtered = UPGRADES_DEF.filter(u => u.category === this.activeUpgradeTab &&
      (showRelics || !Object.hasOwn(AIRSHIP_RELIC_BONUSES, u.id)));
    const production = this.activeUpgradeTab === 'automation' && this.machineSystem.hasProductionControls(state)
      ? this.renderMachineControls(state) : '';
    const renderUpgrade = (u: UpgradeDef) => {
      const cur = state.upgrades[u.id] || 0;
      const isMax = cur >= u.maxLevel;
      const missingBuild = this.upgradeSystem.missingBuild(state, u);
      const missingUpgrade = this.upgradeSystem.missingUpgrade(state, u);
      const reqLocked = missingBuild || missingUpgrade;
      const requiredName = missingUpgrade
        ? UPGRADES_DEF.find(def => def.id === missingUpgrade)?.name
        : BLUEPRINTS_DEF.find(bp => bp.id === missingBuild)?.name.split(':')[0];
      const cost = isMax ? null : u.costs[cur];
      const affordable = !reqLocked && cost && this.inventorySystem.canAfford(state, player, cost);

      const costHtml = isMax
        ? '<span class="ui-ink-moss font-semibold text-xs">Nível Máximo ✓</span>'
        : reqLocked
        ? `<span class="ui-ink-honey text-xs">Requer: ${requiredName ?? reqLocked}</span>`
        : cost
        ? Object.entries(cost).map(([resKey, amt]) => {
            const res = resKey as ResourceId;
            const have = this.inventorySystem.getTotalResource(state, player, res);
            const ok = have >= (amt || 0);
            return `<span data-upgrade-resource data-resource="${res}" data-required="${amt || 0}" class="material-count ${
              ok
                ? 'ui-fill-moss ui-ink-moss'
                : 'ui-fill-clay ui-ink-clay'
            }">${resourceIcon(res)} <span data-resource-have>${have}</span>/${amt}</span>`;
          }).join(' ')
        : '';

      return `
        <div class="upgrade-entry" data-upgrade-card="${u.id}">
          <div class="upgrade-info">
            <div class="upgrade-name">
              <h3>${u.name}</h3>
              <div class="upgrade-level">
                <span>Nv. ${cur}/${u.maxLevel}</span>
                <span class="upgrade-notches" aria-hidden="true" style="--levels: ${u.maxLevel}; --filled: ${cur / u.maxLevel * 100}%"></span>
              </div>
            </div>
            <p>${u.desc}</p>
            ${!isMax || u.category === 'legendary' || Object.hasOwn(AIRSHIP_RELIC_BONUSES, u.id)
              ? `<p class="upgrade-effect">${u.effectText(cur)}</p>`
              : ''}
          </div>
          <div class="upgrade-order">
            <div class="material-list">${costHtml}</div>
            ${
              !isMax && !reqLocked
                ? `
              <button data-buy-upg="${u.id}" ${!affordable ? 'disabled' : ''} class="upgrade-buy transition ${
                    affordable
                      ? 'ui-fill-honey ui-hover-honey ui-ink cursor-pointer active:scale-95'
                      : 'ui-fill-inset ui-ink-muted cursor-not-allowed'
                  }">Melhorar</button>
            `
                : ''
            }
          </div>
        </div>
      `;
    };
    listEl.innerHTML = this.activeUpgradeTab === 'legendary'
      ? this.renderLegendaryTree(hasCelestialCore, renderUpgrade)
      : production + filtered.map(renderUpgrade).join('');

    listEl.querySelectorAll('[data-buy-upg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const upgId = btn.getAttribute('data-buy-upg')!;
        this.upgradeSystem.buyUpgrade(state, player, upgId);
        this.render(state, player);
      });
    });

    for (const { id } of machineRecipes) {
      const button = listEl.querySelector<HTMLButtonElement>(`[data-machine-switch="${id}"]`);
      const form = listEl.querySelector<HTMLFormElement>(`[data-machine-batch="${id}"]`);
      const quantity = form?.querySelector<HTMLInputElement>('input');
      button?.addEventListener('click', () => {
        const paused = state.machines[id]?.paused !== true;
        if (!this.machineSystem.setPaused(state, id, paused)) return;

        button.setAttribute('aria-checked', String(!paused));
        const status = button.querySelector('[data-machine-status]');
        if (status) status.textContent = paused ? 'Manual' : 'Automático';
        if (form) form.hidden = !paused;
        this.refreshBatchStatus(listEl, state, id);
      });
      form?.addEventListener('submit', event => {
        event.preventDefault();
        if (!quantity || !this.machineSystem.setBatch(state, id, quantity.valueAsNumber)) return;
        quantity.value = '';
        this.refreshBatchStatus(listEl, state, id);
      });
      form?.querySelector('[data-cancel-batch]')?.addEventListener('click', () => {
        if (!this.machineSystem.setBatch(state, id, 0)) return;
        quantity?.focus();
        this.refreshBatchStatus(listEl, state, id);
      });
      this.refreshBatchStatus(listEl, state, id);
    }
  }

  private renderLegendaryTree(hasCelestialCore: boolean, renderUpgrade: (upgrade: UpgradeDef) => string): string {
    return `
      <div class="progression-tree" data-root-unlocked="${hasCelestialCore}">
        <header class="progression-root">
          ${resourceIcon('relic', true)}
          <div>
            <h3>Coração Celeste</h3>
            <p>${hasCelestialCore
              ? 'Forjado · os dois ramos estão disponíveis.'
              : 'Forje o Coração em Especiais para abrir os dois ramos.'}</p>
          </div>
        </header>
        <div class="progression-branches">
          ${LEGENDARY_BRANCHES.map(branch => `
            <section class="progression-branch" aria-label="${branch.label}">
              <h4>${branch.label}</h4>
              ${branch.upgrades.map(id => renderUpgrade(LEGENDARY_UPGRADES.find(upgrade => upgrade.id === id)!)).join('')}
            </section>
          `).join('')}
        </div>
      </div>
    `;
  }

  private renderMachineControls(state: GameState): string {
    const builtMachines = machineRecipes.filter(({ id }) => state.builds[id]?.built && state.machines[id]);
    return `
      <section class="machine-controls" aria-labelledby="machineControlsTitle">
        <h3 id="machineControlsTitle">Produção</h3>
        <p>${builtMachines.length ? 'Use o modo manual para pedir uma quantidade específica.' : 'Construa uma máquina para controlar a produção aqui.'}</p>
        ${builtMachines.map(({ id, name, outputResource }) => {
          const enabled = state.machines[id].paused !== true;
          return `
            <article class="machine-card">
              <header class="machine-card-header">
                <h4 id="machine-name-${id}">${resourceIcon(outputResource)} ${name}</h4>
                <button type="button" role="switch" aria-labelledby="machine-name-${id}" aria-checked="${enabled}"
                  aria-controls="batch-${id}" data-machine-switch="${id}" class="machine-switch">
                  <span data-machine-status>${enabled ? 'Automático' : 'Manual'}</span>
                  <span class="machine-switch-track" aria-hidden="true"></span>
                </button>
              </header>
              <form id="batch-${id}" data-machine-batch="${id}" class="machine-batch" ${enabled ? 'hidden' : ''}>
                <label for="batch-quantity-${id}">Quantidade</label>
                <div class="machine-batch-actions">
                  <input id="batch-quantity-${id}" type="number" min="1" max="${Number.MAX_SAFE_INTEGER}" step="1" required inputmode="numeric" class="vale-input">
                  <button class="ui-fill-honey ui-hover-honey" type="submit">Produzir</button>
                  <button class="ui-fill-inset" type="button" data-cancel-batch hidden>Cancelar</button>
                </div>
                <p role="status" data-batch-status></p>
              </form>
            </article>
          `;
        }).join('')}
      </section>
    `;
  }

  private refreshBatchStatus(list: HTMLElement, state: GameState, id: MachineId): void {
    const form = list.querySelector<HTMLFormElement>(`[data-machine-batch="${id}"]`);
    if (!form) return;
    const remaining = state.machines[id]?.batchRemaining ?? 0;
    const status = form.querySelector('[data-batch-status]');
    const message = remaining ? `Restam ${remaining} un. no pedido` : '';
    if (status && status.textContent !== message) status.textContent = message;
    form.querySelector('[data-cancel-batch]')?.toggleAttribute('hidden', remaining === 0);
  }

  /**
   * Atualiza apenas os valores que mudam durante a simulação.
   * Evita reconstruir os cards e perder foco/estado de interação a cada tick.
   */
  refreshResources(state: GameState, player: PlayerState): void {
    const listEl = document.getElementById('upgradeList');
    if (!listEl || this.activeUpgradeTab === 'specialization') return;

    if (this.activeUpgradeTab === 'drones') {
      this.droneFleetView.refresh(listEl, state, player);
      return;
    }

    if (this.activeUpgradeTab === 'research') {
      this.researchView.refresh(listEl, state);
      return;
    }

    if (this.activeUpgradeTab === 'automation') {
      for (const { id } of machineRecipes) this.refreshBatchStatus(listEl, state, id);
    }

    listEl.querySelectorAll<HTMLElement>('[data-upgrade-resource]').forEach(chip => {
      const resource = chip.dataset.resource as ResourceId | undefined;
      if (!resource) return;

      const required = Number(chip.dataset.required || 0);
      const have = this.inventorySystem.getTotalResource(state, player, resource);
      const amountEl = chip.querySelector<HTMLElement>('[data-resource-have]');
      if (amountEl) amountEl.textContent = String(have);

      const affordable = have >= required;
      chip.classList.toggle('ui-fill-moss', affordable);
      chip.classList.toggle('ui-ink-moss', affordable);
      chip.classList.toggle('ui-edge-moss', affordable);
      chip.classList.toggle('ui-fill-clay', !affordable);
      chip.classList.toggle('ui-ink-clay', !affordable);
      chip.classList.toggle('ui-edge-clay', !affordable);
    });

    listEl.querySelectorAll<HTMLButtonElement>('[data-buy-upg]').forEach(button => {
      const upgradeId = button.dataset.buyUpg;
      if (!upgradeId) return;

      const affordable = this.upgradeSystem.canBuy(state, player, upgradeId);
      button.disabled = !affordable;
      button.classList.toggle('ui-fill-honey', affordable);
      button.classList.toggle('ui-hover-honey', affordable);
      button.classList.toggle('ui-ink', affordable);
      button.classList.toggle('cursor-pointer', affordable);
      button.classList.toggle('ui-fill-inset', !affordable);
      button.classList.toggle('ui-ink-muted', !affordable);
      button.classList.toggle('cursor-not-allowed', !affordable);
    });
  }
}
