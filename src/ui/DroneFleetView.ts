import { REPAIR_COST } from '../config/defense.ts';
import { getServiceableEquipment } from '../domain/Defense.ts';
import { DRONE_KINDS, DRONE_MODELS, DRONES_PER_CATEGORY } from '../config/drones.ts';
import { DRONE_MODES, DRONE_MODULES, DRONE_SUPPORT, DRONE_SURVEYS, DRONE_SURVEY_IDS, EXPLORER_COST } from '../config/droneFleet.ts';
import { getDroneCount, getDroneOperationalStats } from '../domain/DroneFleet.ts';
import { getDerivedStats } from '../domain/Stats.ts';
import { isExplorerReservedForAirship } from '../domain/Airship.ts';
import type { CostMap, DroneKind, DroneMode, DroneModuleId, DroneSupport, DroneSurveyId, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { DroneFleetSystem } from '../gameplay/DroneFleetSystem.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { resourceIcon } from './resource-icon.ts';

const marks = ['0', 'Mk I', 'Mk II', 'Mk III'];
const modules = Object.entries(DRONE_MODULES) as [DroneModuleId, typeof DRONE_MODULES[DroneModuleId]][];
const supports = Object.entries(DRONE_SUPPORT) as [DroneSupport, typeof DRONE_SUPPORT[DroneSupport]][];
const modes = Object.entries(DRONE_MODES) as [DroneMode, typeof DRONE_MODES[DroneMode]][];

export class DroneFleetView {
  private kind: DroneKind = 'lumber';

  constructor(private fleet: DroneFleetSystem, private inventory: InventorySystem) {}

  render(container: HTMLElement, state: GameState, player: PlayerState): void {
    if (!this.fleet.isUnlocked(state)) {
      container.innerHTML = `<section class="drone-fleet"><div class="fleet-panel">
        <h3>Estação de Drones</h3>
        <p>Adquira o Núcleo de Automação em Lendárias e conclua Navegação de Drones em Pesquisas para abrir os encaixes.</p>
      </div>${this.renderMaintenance(state)}</section>`;
      this.bindMaintenance(container, state, player);
      return;
    }

    const { technology, categories } = state.droneFleet;
    const slotCount = technology;
    const next = this.fleet.getNextTechnologyCost(state);
    const owned = this.fleet.ownsCategory(state, this.kind);
    const loadout = categories[this.kind];
    const stats = getDroneOperationalStats(state, getDerivedStats(state), this.kind);
    container.innerHTML = `
      <section class="drone-fleet" aria-label="Estação de Drones">
        <div class="fleet-panel">
          <div class="fleet-line"><h3>Estação de Drones</h3><strong>${marks[technology]}</strong></div>
          <p>${slotCount} ${slotCount === 1 ? 'encaixe' : 'encaixes'} por categoria. Adquira até três drones de cada tipo em Automação.</p>
          ${next ? `<div class="fleet-line">${this.cost(next)} <button type="button" data-fleet-tech>Evoluir para ${marks[technology + 1]}</button></div>` : ''}
        </div>
        <div class="fleet-panel">
          <label class="fleet-line">Categoria
            <select data-fleet-category class="vale-input">${DRONE_KINDS.map(kind =>
              `<option value="${kind}" ${kind === this.kind ? 'selected' : ''}>${DRONE_MODELS[kind].name} · ${getDroneCount(state, kind)}/${DRONES_PER_CATEGORY}</option>`
            ).join('')}</select>
          </label>
          ${owned ? `
            <div class="fleet-line">
              <p><strong>${loadout.equipped.length}/${slotCount}</strong> encaixes usados · capacidade ${stats.capacity}</p>
              <label>Modo <select data-fleet-mode class="vale-input">${modes.map(([id, mode]) =>
                `<option value="${id}" ${id === loadout.mode ? 'selected' : ''} ${mode.technology > technology ? 'disabled' : ''}>
                  ${mode.name}${mode.technology > technology ? ` · ${marks[mode.technology]}` : ''}
                </option>`
              ).join('')}</select></label>
            </div>
            ${loadout.mode === 'express' ? `<p>Retorna após ${stats.deliveryTarget} unidades; capacidade total de ${stats.capacity}.</p>` : ''}
            ${loadout.mode === 'distributed' ? '<p>Prioriza nós que os outros drones ainda não estão coletando.</p>' : ''}
            <div class="fleet-line">
              <label>Especialização de suporte
                <select data-fleet-support class="vale-input" ${technology < 2 || !state.research.combatTraining ? 'disabled' : ''}>
                  <option value="">Nenhuma</option>
                  ${supports.map(([id, role]) =>
                    `<option value="${id}" ${id === loadout.support ? 'selected' : ''} ${role.technology > technology ? 'disabled' : ''}>${role.name} · ${marks[role.technology]}</option>`
                  ).join('')}
                </select>
              </label>
              <p>${technology < 2 || !state.research.combatTraining ? 'Requer Mk II e Táticas de Defesa.'
                : loadout.support ? DRONE_SUPPORT[loadout.support].effect : 'Escolha uma função para toda a categoria.'}</p>
            </div>
            <div class="fleet-grid">${modules.map(([id, module]) => {
              const built = loadout.owned.includes(id);
              const equipped = loadout.equipped.includes(id);
              return `<article class="fleet-card">
                <h4>${module.name}</h4><p>${module.effect}</p>
                <div class="fleet-line">
                  ${built ? `<span>${equipped ? 'Instalado' : 'Fabricado'}</span>` : this.cost(module.cost)}
                  <button type="button" data-fleet-module="${id}" data-fleet-action="${built ? (equipped ? 'uninstall' : 'install') : 'fabricate'}"
                    ${built && !equipped && loadout.equipped.length >= slotCount ? 'disabled' : ''}>
                    ${!built ? 'Fabricar' : equipped ? 'Retirar' : 'Instalar'}
                  </button>
                </div>
              </article>`;
            }).join('')}</div>
          ` : '<p>Adquira um drone desta categoria em Automação para configurar o equipamento.</p>'}
        </div>
        ${this.renderMaintenance(state)}
        ${this.renderExplorer(state)}
      </section>
    `;

    container.querySelector<HTMLSelectElement>('[data-fleet-category]')?.addEventListener('change', event => {
      this.kind = (event.currentTarget as HTMLSelectElement).value as DroneKind;
      this.render(container, state, player);
    });
    container.querySelector<HTMLSelectElement>('[data-fleet-mode]')?.addEventListener('change', event => {
      this.fleet.setMode(state, this.kind, (event.currentTarget as HTMLSelectElement).value as DroneMode);
    });
    container.querySelector<HTMLSelectElement>('[data-fleet-support]')?.addEventListener('change', event => {
      const support = (event.currentTarget as HTMLSelectElement).value as DroneSupport | '';
      this.fleet.setSupport(state, this.kind, support || undefined);
    });
    container.querySelector('[data-fleet-tech]')?.addEventListener('click', () => this.fleet.upgradeTechnology(state, player));
    container.querySelector('[data-fleet-explorer]')?.addEventListener('click', () => this.fleet.buyExplorer(state, player));
    container.querySelectorAll<HTMLButtonElement>('[data-fleet-module]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.fleetModule as DroneModuleId;
        if (button.dataset.fleetAction === 'fabricate') this.fleet.fabricate(state, player, this.kind, id);
        else this.fleet.setEquipped(state, this.kind, id, button.dataset.fleetAction === 'install');
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-fleet-survey]').forEach(button => {
      button.addEventListener('click', () => this.fleet.startSurvey(state, button.dataset.fleetSurvey as DroneSurveyId));
    });
    this.bindMaintenance(container, state, player);
    this.refresh(container, state, player);
  }

  private renderMaintenance(state: GameState): string {
    const worn = getServiceableEquipment(state).filter(item => state.defense.wear[item.id] > 0);
    return `<div class="fleet-panel">
      <h3>Manutenção de equipamentos</h3>
      ${worn.length ? '<p>Aproxime-se da Estação de Drones para reparar com materiais.</p>' : '<p>Equipamentos com integridade total.</p>'}
      ${worn.map(item => `<article class="fleet-card">
        <h4>${item.name}</h4>
        <div class="fleet-line">
          <span>Integridade ${100 - state.defense.wear[item.id]}%</span>
          ${this.cost(REPAIR_COST)}
          <button type="button" data-service-equipment="${item.id}">Reparar</button>
        </div>
      </article>`).join('')}
    </div>`;
  }

  private bindMaintenance(container: HTMLElement, state: GameState, player: PlayerState): void {
    container.querySelectorAll<HTMLButtonElement>('[data-service-equipment]').forEach(button => {
      button.addEventListener('click', () => this.fleet.serviceEquipment(state, player, button.dataset.serviceEquipment!));
    });
    this.refreshMaintenance(container, state, player);
  }

  private refreshMaintenance(container: HTMLElement, state: GameState, player: PlayerState): void {
    container.querySelectorAll<HTMLButtonElement>('[data-service-equipment]').forEach(button => {
      button.disabled = !this.fleet.canService(state, player, button.dataset.serviceEquipment!);
    });
  }

  refresh(container: HTMLElement, state: GameState, player: PlayerState): void {
    this.refreshMaintenance(container, state, player);
    const tech = container.querySelector<HTMLButtonElement>('[data-fleet-tech]');
    const cost = this.fleet.getNextTechnologyCost(state);
    if (tech && cost) tech.disabled = !this.inventory.canAfford(state, player, cost);
    const explorer = container.querySelector<HTMLButtonElement>('[data-fleet-explorer]');
    if (explorer) explorer.disabled = !this.inventory.canAfford(state, player, EXPLORER_COST);
    container.querySelectorAll<HTMLButtonElement>('[data-fleet-action="fabricate"]').forEach(button => {
      button.disabled = !this.fleet.canFabricate(state, player, this.kind, button.dataset.fleetModule as DroneModuleId);
    });
    container.querySelectorAll<HTMLElement>('[data-fleet-cost]').forEach(chip => {
      const have = this.inventory.getTotalResource(state, player, chip.dataset.fleetCost as ResourceId);
      const required = Number(chip.dataset.amount);
      const label = chip.querySelector('strong');
      if (label && label.textContent !== `${have}/${required}`) label.textContent = `${have}/${required}`;
      chip.toggleAttribute('data-affordable', have >= required);
    });
    const progress = container.querySelector<HTMLElement>('[data-fleet-flight]');
    const mission = state.droneFleet.explorer;
    if (progress && mission.active) {
      const route = DRONE_SURVEYS[mission.active];
      const message = `${mission.elapsed < route.duration / 2 ? 'Em levantamento' : 'Retornando'} · ${Math.ceil(route.duration - mission.elapsed)} s`;
      if (progress.textContent !== message) progress.textContent = message;
    }
  }

  private renderExplorer(state: GameState): string {
    const { technology, explorer } = state.droneFleet;
    const content = technology < 2 ? '<p>Disponível a partir da tecnologia Mk II.</p>'
      : !explorer.owned ? `<div class="fleet-line">${this.cost(EXPLORER_COST)}<button type="button" data-fleet-explorer>Construir Explorador</button></div>`
      : `<div class="fleet-grid">${DRONE_SURVEY_IDS.map(id => {
          const site = DRONE_SURVEYS[id];
          const discovery = explorer.discoveries[id];
          const active = explorer.active === id;
          const unavailable = technology < site.technology ? `Requer ${marks[site.technology]}.`
            : !state.builds[site.bridge]?.built ? 'Construa a ponte da ilha.' : '';
          return `<article class="fleet-card">
            <h4>${site.name}</h4>
            ${active ? '<p data-fleet-flight></p>' : ''}
            ${discovery === 'claimed' ? '<p>Depósito recolhido.</p>'
              : discovery === 'found' ? `<p>${site.directions} Interaja com o depósito para recolher os materiais.</p>`
              : unavailable ? `<p>${unavailable}</p>`
              : !active ? `<button type="button" data-fleet-survey="${id}" ${this.fleet.canSurvey(state, id) ? '' : 'disabled'}>Investigar · ${site.duration} s</button>` : ''}
          </article>`;
        }).join('')}</div>`;
    return `<div class="fleet-panel"><h3>Drone Explorador</h3>${isExplorerReservedForAirship(state.airship) ? '<p>Reservado para escolta até o retorno do dirigível.</p>' : ''}${content}</div>`;
  }

  private cost(cost: CostMap): string {
    return `<span class="fleet-cost">${Object.entries(cost).map(([id, amount]) =>
      `<span data-fleet-cost="${id}" data-amount="${amount}">${resourceIcon(id as ResourceId)} <strong></strong></span>`
    ).join('')}</span>`;
  }
}
