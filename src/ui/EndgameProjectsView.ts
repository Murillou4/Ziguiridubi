import { ENDGAME_OBJECTIVES } from '../config/endgameObjectives.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import { endgameStage, endgameUnlocked, isEndgameSiteAvailable } from '../domain/Endgame.ts';
import type { CostMap, EndgameObjectiveId, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { EndgameSystem } from '../gameplay/EndgameSystem.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { resourceIcon } from './resource-icon.ts';

export class EndgameProjectsView {
  constructor(private inventory: InventorySystem, private endgame: EndgameSystem) {}

  render(state: GameState, player: PlayerState): void {
    const section = document.getElementById('endgameProjects');
    const list = document.getElementById('endgameProjectsList');
    if (!section || !list) return;
    section.hidden = state.phase < 6;
    if (section.hidden) {
      list.replaceChildren();
      return;
    }

    list.innerHTML = Object.values(ENDGAME_OBJECTIVES).map(objective => {
      const { id, name, island, bridge, stages } = objective;
      const progress = state.endgame.progress[id];
      const stage = endgameStage(state, id);
      const available = isEndgameSiteAvailable(state, objective);
      const tracked = state.endgame.tracked === id;
      let details = `<p>${objective.completedText}</p>`;

      if (stage && available) {
        const localAction = stage.kind === 'site';
        const atSite = localAction && this.endgame.isAtSite(state, player, id);
        details = `
          <div><strong class="ui-ink">${stage.title}</strong><p>${stage.instruction}</p></div>
          ${localAction && stage.cost ? `<div class="endgame-chips" aria-label="Materiais da etapa">${this.renderChips(stage.cost, false)}</div>` : ''}
          <div class="endgame-chips" aria-label="Recompensa da etapa">${this.renderChips(stage.reward, true)}</div>
          <div class="endgame-actions">
            <button type="button" data-endgame-track="${id}" aria-pressed="${tracked}">${tracked ? 'Parar de rastrear' : 'Rastrear objetivo'}</button>
            ${atSite ? `<button type="button" data-endgame-action="${id}">${stage.action}</button>` : ''}
            ${localAction && !atSite ? '<span>Vá até o local para avançar.</span>' : ''}
          </div>
        `;
      } else if (stage) {
        const bridgeName = BLUEPRINTS_DEF.find(build => build.id === bridge)?.name.split(':')[0];
        details = `<p>${endgameUnlocked(state) ? `Requer ${bridgeName}.` : 'Forje o Coração Celeste para começar.'}</p>`;
      }

      return `
        <article class="endgame-project" data-endgame-card="${id}" tabindex="-1">
          <header>
            <div><h4>${name}</h4><p>${island}</p></div>
            <span class="${stage ? 'ui-ink-muted' : 'ui-ink-moss'}">${stage ? `${progress}/${stages.length} etapas` : 'Concluído'}</span>
          </header>
          ${details}
        </article>
      `;
    }).join('');

    list.querySelectorAll<HTMLButtonElement>('[data-endgame-track]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.endgameTrack as EndgameObjectiveId;
        if (this.endgame.track(state, id)) this.focus(id);
      });
    });
    list.querySelectorAll<HTMLButtonElement>('[data-endgame-action]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.endgameAction as EndgameObjectiveId;
        if (this.endgame.advanceAtSite(state, player, id)) this.focus(id);
      });
    });
    this.refresh(state, player);
  }

  focus(id: EndgameObjectiveId): void {
    const card = document.querySelector<HTMLElement>(`[data-endgame-card="${id}"]`);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest' });
  }

  refresh(state: GameState, player: PlayerState): void {
    document.querySelectorAll<HTMLElement>('#endgameProjectsList [data-endgame-resource]').forEach(chip => {
      const amount = Number(chip.dataset.required);
      const have = this.inventory.getTotalResource(state, player, chip.dataset.endgameResource as ResourceId);
      chip.toggleAttribute('data-affordable', have >= amount);
      const value = chip.querySelector('strong');
      if (value && value.textContent !== `${have}/${amount}`) value.textContent = `${have}/${amount}`;
    });
    document.querySelectorAll<HTMLButtonElement>('[data-endgame-action]').forEach(button => {
      const stage = endgameStage(state, button.dataset.endgameAction as EndgameObjectiveId);
      button.disabled = stage?.kind !== 'site' || Boolean(stage.cost && !this.inventory.canAfford(state, player, stage.cost));
    });
  }

  private renderChips(cost: CostMap, reward: boolean): string {
    return Object.entries(cost).map(([resource, amount]) => `
      <span ${reward ? 'class="ui-ink-moss"' : `data-endgame-resource="${resource}" data-required="${amount}"`}>
        ${resourceIcon(resource as ResourceId)} <strong>${reward ? `+${amount}` : ''}</strong>
      </span>
    `).join('');
  }
}
