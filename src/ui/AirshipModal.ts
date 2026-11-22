import { DerivedStats, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { AIRSHIP_HAZARDS, AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { RESOURCES } from '../config/resources.ts';
import { resourceIcon } from './resource-icon.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { AirshipSystem } from '../gameplay/AirshipSystem.ts';

export class AirshipModal {
  private useEscort = false;
  private renderedFlight = '';
  constructor(
    private inventorySystem: InventorySystem,
    private airshipSystem: AirshipSystem
  ) {}

  render(state: GameState, player: PlayerState, stats: DerivedStats): void {
    const air = state.airship;
    const statusBox = document.getElementById('airshipStatusBox');
    if (!statusBox) return;
    const routesGrid = document.getElementById('airshipRoutesGrid');
    const jump = document.querySelector<HTMLSelectElement>('#airshipRouteJump');
    const flying = Boolean(air.activeRouteId);
    if (routesGrid) routesGrid.hidden = flying;
    if (jump?.parentElement) jump.parentElement.hidden = flying;
    const canEscort = this.airshipSystem.canEscort(state);
    if (!canEscort && !air.activeRouteId) this.useEscort = false;

    if (air.activeRouteId) {
      const route = AIRSHIP_ROUTES.find(r => r.id === air.activeRouteId);
      const pct = Math.min(100, Math.round((air.elapsed / Math.max(1, air.duration)) * 100));
      const rem = Math.max(0, Math.ceil(air.duration - air.elapsed));
      const encounter = air.risky && pct >= 50 ? AIRSHIP_HAZARDS[air.risky.hazard] : null;
      const status = air.completed ? (air.risky?.failed ? 'Retorno com carga recuperada' : 'Chegou ao cais')
        : `Retorna em ${rem} s`;
      const flightKey = `${air.activeRouteId}:${air.completed}:${air.risky?.failed}:${air.risky?.escorted}:${encounter}`;
      if (this.renderedFlight === flightKey && statusBox.querySelector('progress')) {
        statusBox.querySelector('progress')!.value = pct;
        const text = statusBox.querySelector('[data-flight-status]')!;
        if (text.textContent !== status) text.textContent = status;
        return;
      }
      this.renderedFlight = flightKey;
      const restoreFocus = statusBox.contains(document.activeElement);

      statusBox.innerHTML = `
        <div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-1.5">
            <span class="ui-ink-honey">Expedição · ${route?.name}${air.risky ? ' · Rota de risco' : ''}</span>
            <span class="ui-ink-moss" data-flight-status>${status}</span>
          </div>
          <progress class="route-progress" max="100" value="${pct}" aria-label="Andamento da expedição" tabindex="-1"></progress>
          ${encounter ? `<p class="mt-2 text-xs ui-ink-honey" data-flight-encounter>${encounter}${air.risky?.escorted ? ' · Explorador em escolta' : ''}</p>` : ''}
        </div>
        ${
          air.completed
            ? `
          <button id="btnCollectAirshipModal" class="px-5 py-2.5 rounded-xl ui-fill-moss ui-hover-moss ui-ink font-bold text-xs cursor-pointer shadow">
             ${air.risky?.failed ? 'Recolher carga recuperada' : 'Coletar Recompensas'}
          </button>
        `
            : ''
        }
      `;

      const btn = document.getElementById('btnCollectAirshipModal');
      if (restoreFocus) (btn ?? statusBox.querySelector('progress'))?.focus();
      if (btn) {
        btn.addEventListener('click', () => {
          this.airshipSystem.collectRewards(state, stats);
          this.render(state, player, stats);
          jump?.focus();
        });
      }
      return;
    } else {
      this.renderedFlight = '';
      statusBox.innerHTML = `
        <div class="text-xs ui-ink flex items-center gap-2.5">
          <span class="route-marker" aria-hidden="true"></span>
          <div>
            <div class="font-bold ui-ink-moss">Dirigível atracado</div>
            <label class="mt-2 flex items-center gap-2"><input type="checkbox" data-airship-escort ${this.useEscort ? 'checked' : ''} ${canEscort ? '' : 'disabled'}>Escolta do Explorador nas rotas de risco</label>
            ${canEscort ? '<p class="ui-ink-muted">O Explorador fica em escolta até o resgate da carga.</p>' : '<p class="ui-ink-muted">Requer um Explorador Mk II disponível.</p>'}
          </div>
        </div>
      `;
    }

    statusBox.querySelector<HTMLInputElement>('[data-airship-escort]')?.addEventListener('change', event => {
      this.useEscort = (event.currentTarget as HTMLInputElement).checked;
      this.render(state, player, stats);
      statusBox.querySelector<HTMLInputElement>('[data-airship-escort]')?.focus();
    });

    if (!routesGrid) return;
    if (jump) {
      jump.innerHTML = '<option value="">Ir para uma rota</option>' + AIRSHIP_ROUTES.map(route =>
        `<option value="${route.id}">${route.name}</option>`).join('');
      jump.onchange = () => {
        const entry = document.getElementById(`airship-route-${jump.value}`);
        jump.value = '';
        entry?.focus();
      };
    }

    routesGrid.innerHTML = AIRSHIP_ROUTES.map(r => {
      const canLaunch = this.airshipSystem.canLaunchRoute(state, player, r);
      const phaseLocked = state.phase < (r.minPhase ?? 1);
      const reputationLocked = state.merchant.reputation < (r.minReputation ?? 0);
      const dur = this.airshipSystem.getDuration(r, stats);

      const costHtml = Object.entries(this.airshipSystem.getRouteCost(state, r)).map(([resKey, amt]) => {
        const res = resKey as ResourceId;
        const have = this.inventorySystem.getTotalResource(state, player, res);
        const ok = have >= (amt || 0);
        return `<span class="material-count ${
          ok ? 'ui-fill-moss ui-ink-moss' : 'ui-fill-clay ui-ink-clay'
        }">${resourceIcon(res)} ${have}/${amt}</span>`;
      }).join(' ');

      const showRewards = (rewards: ReturnType<AirshipSystem['getRouteRewards']>) => Object.entries(rewards).map(([resKey, amt]) => {
        const res = resKey as ResourceId;
        const def = RESOURCES[res];
        const val = res === 'coins' ? Math.round((amt || 0) * stats.airshipRewardMult) : (amt || 0);
        return `<span class="material-count ui-ink-honey">${resourceIcon(res, true)} +${val} ${def.name}</span>`;
      }).join(' ');

      const rewHtml = showRewards(this.airshipSystem.getRouteRewards(state, r));
      const riskyHtml = showRewards(this.airshipSystem.getRouteRewards(state, r, true));
      return `
        <div class="route-entry" id="airship-route-${r.id}" tabindex="-1">
          <div>
            <div class="route-name">
              <h3>${r.name}</h3>
              <span>${dur}s</span>
            </div>
            <p class="route-description">${r.desc}</p>

            <dl class="route-manifest">
              <div><dt>Carga</dt><dd class="material-list">${costHtml}</dd></div>
              <div><dt>Recompensa</dt><dd class="material-list">${rewHtml}</dd></div>
            </dl>
          </div>

          <button data-launch-route="${r.id}" ${!canLaunch ? 'disabled' : ''} class="route-launch transition ${
        canLaunch
          ? 'ui-fill-moss ui-hover-moss ui-ink cursor-pointer active:scale-95 shadow'
          : 'ui-fill-inset ui-ink-muted cursor-not-allowed'
      }">
            ${
              air.activeRouteId
                ? 'Dirigível em viagem'
                : phaseLocked
                  ? `Disponível na fase ${r.minPhase}`
                  : reputationLocked
                    ? `Requer reputação ${r.minReputation}`
                  : canLaunch
                    ? 'Iniciar expedição'
                    : 'Carga insuficiente'
            }
          </button>
          ${r.risky ? `<div class="route-risk space-y-2" data-risk-option>
            <p class="text-xs font-bold ui-ink-honey">Rota de risco · ${this.airshipSystem.getDuration(r, stats, true)} s · ${this.airshipSystem.getRisk(state, r, this.useEscort)}% de falha</p>
            <p class="text-xs ui-ink-muted">Tempestade ou encontro com Roc das Correntes. Se a viagem falhar, recupere metade da carga inicial, arredondada para baixo.</p>
            <div class="flex flex-wrap gap-1.5">${riskyHtml}</div>
            <button type="button" data-risk-route="${r.id}" class="route-launch ${canLaunch ? 'ui-fill-sand ui-ink-honey' : 'ui-fill-inset ui-ink-muted'}" ${canLaunch ? '' : 'disabled'}>Partir pela rota de risco</button>
          </div>` : ''}
        </div>
      `;
    }).join('');

    routesGrid.querySelectorAll<HTMLButtonElement>('[data-risk-route]').forEach(button => {
      button.addEventListener('click', () => {
        this.airshipSystem.launchRoute(state, player, button.dataset.riskRoute!, stats, true, this.useEscort);
        this.render(state, player, stats);
        statusBox.closest('.vale-content')?.scrollTo(0, 0);
        statusBox.querySelector('progress')?.focus();
      });
    });
    routesGrid.querySelectorAll('[data-launch-route]').forEach(btn => {
      btn.addEventListener('click', () => {
        const routeId = btn.getAttribute('data-launch-route')!;
        this.airshipSystem.launchRoute(state, player, routeId, stats);
        this.render(state, player, stats);
        statusBox.closest('.vale-content')?.scrollTo(0, 0);
        statusBox.querySelector('progress')?.focus();
      });
    });
  }
}
