import { EndgameObjectiveId, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { BLUEPRINTS_DEF, isBlueprintUnlocked } from '../config/buildings.ts';
import { ASCENSION_KEEP_LIMIT, canAscend, getNextCycleSeed, PERMANENT_CHOICE_IDS } from '../domain/Ascension.ts';
import { UPGRADES_DEF } from '../config/upgrades.ts';
import { ENEMIES, ENEMY_KINDS } from '../config/combat.ts';
import { RESOURCES } from '../config/resources.ts';
import { ISLANDS_DEF } from '../config/world.ts';
import { PHASES_INFO } from '../config/phases.ts';
import { resourceIcon } from './resource-icon.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { EventBus } from '../core/EventBus.ts';
import { EndgameSystem } from '../gameplay/EndgameSystem.ts';
import { EndgameProjectsView } from './EndgameProjectsView.ts';

export class ProjectsModal {
  private endgameView: EndgameProjectsView;
  private section = 'buildProjects';
  private ascensionState?: GameState;
  private ascensionChoices = '';

  constructor(
    private inventorySystem: InventorySystem,
    private eventBus: EventBus,
    endgameSystem: EndgameSystem
  ) {
    this.endgameView = new EndgameProjectsView(inventorySystem, endgameSystem);
  }

  focusEndgame(id: EndgameObjectiveId): void {
    this.showSection('endgameProjects');
    this.endgameView.focus(id);
  }

  open(state: GameState, player: PlayerState): void {
    this.section = canAscend(state) ? 'ascensionProjects' : state.phase >= 6 ? 'endgameProjects' : 'buildProjects';
    this.render(state, player);
    this.showSection(this.section, true);
  }

  private showSection(id: string, resetScroll = false): void {
    this.section = id;
    document.querySelectorAll<HTMLButtonElement>('#projectsSections button').forEach(button => {
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
      if (!panel) return;
      panel.hidden = panel.id !== id;
      button.setAttribute('aria-pressed', String(!panel.hidden));
      if (!panel.hidden && resetScroll) {
        if (panel.parentElement) panel.parentElement.scrollTop = 0;
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }

  private renderAscension(state: GameState): void {
    const panel = document.getElementById('ascensionProjects');
    if (!panel) return;
    panel.hidden = !canAscend(state);
    if (panel.hidden) return;
    const choices = UPGRADES_DEF.filter(item => PERMANENT_CHOICE_IDS.includes(item.id) && state.upgrades[item.id] > 0);
    const fingerprint = choices.map(item => `${item.id}:${state.upgrades[item.id]}`).join(',');
    if (this.ascensionState === state && this.ascensionChoices === fingerprint) return;
    const selected = this.ascensionState === state
      ? new Set(Array.from(panel.querySelectorAll<HTMLInputElement>('input:checked'), input => input.value))
      : new Set<string>();
    this.ascensionState = state;
    this.ascensionChoices = fingerprint;
    panel.innerHTML = `<form class="fleet-panel">
      <h3 class="text-sm font-bold ui-ink-honey">Ascensão · ciclo ${state.cycle + 1}</h3>
      <p>A próxima jornada começa na fase 1 com 1 Relíquia Ancestral e 3 Plantas Técnicas.</p>
      <fieldset class="ascension-choices grid grid-cols-1 sm:grid-cols-2 gap-2">
        <legend>Leve até ${ASCENSION_KEEP_LIMIT} melhorias</legend>
        ${choices.length ? choices.map(item => `<label><input type="checkbox" name="keep" value="${item.id}" ${selected.has(item.id) ? 'checked' : ''}> <span>${item.name} · Nv. ${state.upgrades[item.id]}</span></label>`).join('')
          : '<p>Nenhuma melhoria disponível para levar.</p>'}
      </fieldset>
      <output class="ui-ink-honey" data-ascension-count>${selected.size}/${ASCENSION_KEEP_LIMIT} selecionadas</output>
      <p>O novo ciclo reinicia obras, estoque, expedições, drones, pesquisas, contratos e melhorias fora da seleção.</p>
      <details>
        <summary>Seed da jornada</summary>
        <p>Seed atual ${state.worldSeed ?? 'legada'} · próxima seed ${getNextCycleSeed(state)}.</p>
      </details>
      <button type="submit" class="ascension-submit px-3 py-2 rounded-lg ui-fill-honey">Iniciar novo ciclo</button>
      <p role="status" class="ui-ink-clay" data-ascension-error></p>
    </form>`;
    const form = panel.querySelector('form')!;
    const status = panel.querySelector('[data-ascension-error]')!;
    form.addEventListener('change', () => {
      const count = new FormData(form).getAll('keep').length;
      panel.querySelector('[data-ascension-count]')!.textContent = `${count}/${ASCENSION_KEEP_LIMIT} selecionadas`;
      status.textContent = count > ASCENSION_KEEP_LIMIT ? `Escolha até ${ASCENSION_KEEP_LIMIT} melhorias.` : '';
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const selected = new FormData(form).getAll('keep').map(String);
      if (selected.length > ASCENSION_KEEP_LIMIT) {
        status.textContent = `Escolha até ${ASCENSION_KEEP_LIMIT} melhorias.`;
        return;
      }
      if (window.confirm('Confirmar a Ascensão e reiniciar a jornada neste save?')) this.eventBus.emit('ascension:requested', selected);
    });
  }

  refreshResources(state: GameState, player: PlayerState): void {
    if (this.section === 'endgameProjects') this.endgameView.refresh(state, player);
    if (this.section !== 'buildProjects') return;
    document.querySelectorAll<HTMLElement>('#projectsGrid [data-project-material]').forEach(chip => {
      const resource = chip.dataset.projectMaterial as ResourceId;
      const required = Number(chip.dataset.materialRequired);
      const paid = Number(chip.dataset.materialPaid);
      const available = chip.dataset.materialBuilt === 'true' ? required
        : Math.min(required, paid + this.inventorySystem.getTotalResource(state, player, resource));
      const value = chip.lastElementChild;
      if (value && value.textContent !== `${available}/${required}`) value.textContent = `${available}/${required}`;
      chip.dataset.materialReady = String(available === required);
    });
  }

  render(state: GameState, player: PlayerState): void {
    this.endgameView.render(state, player);
    const ascensionAvailable = canAscend(state);
    if (ascensionAvailable || this.section === 'ascensionProjects') this.renderAscension(state);
    document.querySelectorAll<HTMLButtonElement>('#projectsSections button').forEach(button => {
      const id = button.getAttribute('aria-controls')!;
      button.hidden = (id === 'endgameProjects' && state.phase < 6) || (id === 'ascensionProjects' && !ascensionAvailable);
      button.onclick = () => this.showSection(id, true);
    });
    if ((this.section === 'endgameProjects' && state.phase < 6) || (this.section === 'ascensionProjects' && !ascensionAvailable)) {
      this.section = 'buildProjects';
    }
    this.showSection(this.section);
    const grid = document.getElementById('projectsGrid');
    if (grid) {
      const visible = BLUEPRINTS_DEF.filter(bp => isBlueprintUnlocked(bp, state) || state.builds[bp.id]?.built);
      visible.sort((first, second) => Number(second.id === state.trackedBuildId) - Number(first.id === state.trackedBuildId)
        || Number(Boolean(state.builds[first.id]?.built)) - Number(Boolean(state.builds[second.id]?.built)));
      grid.innerHTML = visible.map(bp => {
        const st = state.builds[bp.id];
        const built = Boolean(st?.built);
        const isTracked = state.trackedBuildId === bp.id;

        const costHtml = Object.entries(bp.cost).map(([resKey, amt]) => {
          const res = resKey as ResourceId;
          const paid = st?.paid[res] || 0;
          const have = this.inventorySystem.getTotalResource(state, player, res);
          const total = built ? (amt || 0) : Math.min(amt || 0, paid + have);
          return `<span class="material-count" data-project-material="${res}" data-material-paid="${paid}" data-material-required="${amt}" data-material-built="${built}" data-material-ready="${total >= (amt || 0)}">${resourceIcon(res)} <span>${total}/${amt}</span></span>`;
        }).join(' ');

        return `
          <article class="project-entry" data-project-status="${built ? 'built' : isTracked ? 'tracked' : 'pending'}">
            <div class="project-info">
              <h4>${bp.name}</h4>
              <p>${bp.desc}</p>
            </div>
            <div class="project-actions">
              <div class="material-list">${costHtml}</div>
              ${
                !built
                  ? `
                <button data-track-bp="${bp.id}" aria-pressed="${isTracked}" class="project-track transition ${
                      isTracked
                        ? 'ui-fill-honey ui-ink'
                        : 'ui-fill-inset ui-hover-light ui-ink-honey'
                    }">
                  ${isTracked ? 'Rastreando' : 'Rastrear Projeto'}
                </button>
              `
                  : '<span class="project-complete">Construído</span>'
              }
            </div>
          </article>
        `;
      }).join('');

      grid.querySelectorAll('[data-track-bp]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.trackedBuildId = btn.getAttribute('data-track-bp');
          state.endgame.tracked = null;
          this.eventBus.emit('ui:hud');
          this.render(state, player);
          grid.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
          this.eventBus.emit('save:request', { silent: true });
          this.eventBus.emit('ui:toast', { message: 'Projeto marcado no mundo.' });
        });
      });
    }

    const map = document.getElementById('islandMap');
    if (map) {
      map.innerHTML = ISLANDS_DEF.map(island => `
        <li data-map-island="${island.id}" data-map-open="${island.unlocked(state)}">
          <strong>${island.name}</strong>
          <span>${island.unlocked(state) ? 'Acesso aberto' : 'Requer ponte'}</span>
        </li>
      `).join('');
    }
    const bestiary = document.getElementById('bestiaryList');
    if (bestiary) {
      bestiary.innerHTML = ISLANDS_DEF.map(island => `
        <div class="bestiary-entry">
          <h4 class="text-xs font-bold ui-ink-honey">${island.name}</h4>
          <ul class="mt-1">
            ${ENEMY_KINDS.filter(kind => ENEMIES[kind].island === island.id).map(kind => {
              const enemy = ENEMIES[kind];
              const defeated = state.combat.defeats[kind] ?? 0;
              const loot = Object.entries(enemy.loot)
                .map(([id, count]) => count + '× ' + RESOURCES[id as ResourceId].name).join(', ');
              const notes = [
                kind === 'golem' ? 'Quebre os fragmentos após derrubar' : enemy.boss ? 'Chefe' : '',
                kind === 'miniGolem' ? 'Convocado pelo Golem de Ardósia' : '',
                enemy.night ? 'Só à noite' : '',
                kind === 'gremlin' ? 'Perto de equipamentos' : '',
                kind === 'stormSpark' ? 'Tempestades fortes' : '',
                kind === 'raider' ? 'Invasões a partir da fase 7' : '',
                enemy.after && !state.combat.defeats[enemy.after] ? `Derrote ${ENEMIES[enemy.after].name}` : '',
                defeated ? `Derrotas ${defeated}` : '',
                loot ? 'Drops: ' + loot : ''
              ].filter(Boolean);
              return `<li class="text-xs">${enemy.name}${notes.length ? ` <span class="ui-ink-muted">· ${notes.join(' · ')}</span>` : ''}</li>`;
            }).join('')}
          </ul>
        </div>
      `).join('');
    }

    const phasesEl = document.getElementById('phasesGrid');
    if (phasesEl) {
      phasesEl.innerHTML = PHASES_INFO.map(pi => {
        const done = state.phase > pi.phase;
        const cur = state.phase === pi.phase;
        return `
          <li class="phase-entry" data-phase-status="${cur ? 'current' : done ? 'complete' : 'pending'}" ${cur ? 'aria-current="step"' : ''}>
            <h4>${pi.title}</h4>
            <p>${pi.desc}</p>
          </li>
        `;
      }).join('');
    }
  }
}
