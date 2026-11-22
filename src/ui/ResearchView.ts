import type { GameState, PlayerState, ResearchId } from '../domain/types.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import { RESEARCH } from '../config/research.ts';
import { ResearchSystem } from '../gameplay/ResearchSystem.ts';
import { resourceIcon } from './resource-icon.ts';

export class ResearchView {
  constructor(private research: ResearchSystem) {}

  render(container: HTMLElement, state: GameState, player: PlayerState): void {
    container.innerHTML = `
      <div class="progression-tree" data-root-unlocked="${state.research.materialRecovery}">
        <div class="research-balance">
          <span>${resourceIcon('blueprints', true)} Plantas Técnicas <strong data-research-balance>${state.storage.blueprints}</strong></span>
          <p>Entregue contratos ao Mercador para ganhar mais plantas.</p>
        </div>
        <div class="research-root">${this.renderCard(state, 'materialRecovery')}</div>
        <div class="progression-branches">
          <section class="progression-branch" aria-label="Automação">
            <h4>Automação</h4>
            ${this.renderCard(state, 'droneNavigation')}
          </section>
          <section class="progression-branch" aria-label="Exploração">
            <h4>Exploração</h4>
            ${this.renderCard(state, 'celestialCartography')}
          </section>
        </div>
        <section class="mt-5 pt-4 border-t ui-edge" aria-labelledby="combatResearchTitle">
          <h4 id="combatResearchTitle" class="text-center text-xs font-bold ui-ink-muted mb-3">Defesa e recuperação</h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${this.renderCard(state, 'combatTraining')}
            ${this.renderCard(state, 'fieldMedicine')}
            ${this.renderCard(state, 'weatherproofing')}
            ${this.renderCard(state, 'steamDefense')}
            ${this.renderCard(state, 'fieldMaintenance')}
          </div>
        </section>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-research-buy]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.researchBuy as ResearchId;
        if (this.research.complete(state, player, id)) {
          container.querySelector<HTMLElement>(`[data-research-card="${id}"]`)?.focus({ preventScroll: true });
        }
      });
    });
    this.refresh(container, state);
  }

  refresh(container: HTMLElement, state: GameState): void {
    const balance = container.querySelector<HTMLElement>('[data-research-balance]');
    if (balance && balance.textContent !== String(state.storage.blueprints)) balance.textContent = String(state.storage.blueprints);

    container.querySelectorAll<HTMLButtonElement>('[data-research-buy]').forEach(button => {
      const available = this.research.getStatus(state, button.dataset.researchBuy as ResearchId) === 'available';
      button.disabled = !available;
      button.previousElementSibling?.toggleAttribute('data-affordable', available);
    });
  }

  private renderCard(state: GameState, id: ResearchId): string {
    const { name, requiresBuild, requiresResearch, effect } = RESEARCH[id];
    const status = this.research.getStatus(state, id);
    const plants = this.research.getCost(state, id);
    const prerequisite = status === 'research' && requiresResearch
      ? RESEARCH[requiresResearch].name
      : status === 'building' && BLUEPRINTS_DEF.find(build => build.id === requiresBuild)?.name;
    return `
      <article class="research-card" data-research-card="${id}" tabindex="-1">
        <h3>${name}</h3>
        <p>${effect}</p>
        <div class="research-card-footer">
          ${status === 'completed'
            ? '<strong class="ui-ink-moss">Pesquisa concluída</strong>'
            : `
              <span class="research-cost">${resourceIcon('blueprints', true)} ${plants} Plantas Técnicas</span>
              ${prerequisite
                ? `<span class="ui-ink-honey">Requer ${prerequisite}</span>`
                : `<button type="button" data-research-buy="${id}" aria-label="Pesquisar ${name}">Pesquisar</button>`}
            `}
        </div>
      </article>
    `;
  }
}
