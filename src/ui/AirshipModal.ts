import { CostMap, DerivedStats, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { AIRSHIP_HAZARDS, AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { RESOURCES } from '../config/resources.ts';
import { AIRSHIP_QUEUE_LIMIT, countStoredFlights } from '../domain/Airship.ts';
import { resourceIcon } from './resource-icon.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { AirshipSystem } from '../gameplay/AirshipSystem.ts';

export class AirshipModal {
  private useEscort = false;
  private readonly rendered = new WeakMap<HTMLElement, string>();

  constructor(
    private inventorySystem: InventorySystem,
    private airshipSystem: AirshipSystem
  ) {}

  focusWarehouse(): void {
    const heading = document.getElementById('airshipWarehouseTitle');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'nearest' });
  }

  render(state: GameState, player: PlayerState, stats: DerivedStats): void {
    const status = document.getElementById('airshipStatusBox');
    const routes = document.getElementById('airshipRoutesGrid');
    if (!status || !routes) return;

    if (!this.airshipSystem.canEscort(state)) this.useEscort = false;
    this.renderFlight(status, state, player, stats);
    this.renderWarehouse(state, player, stats);
    this.renderQueue(state, player, stats);
    this.renderRoutes(routes, state, player, stats);
  }

  private replaceContent(element: HTMLElement, html: string): boolean {
    if (this.rendered.get(element) === html) return false;
    element.innerHTML = html;
    this.rendered.set(element, html);
    return true;
  }

  private renderFlight(box: HTMLElement, state: GameState, player: PlayerState, stats: DerivedStats): void {
    const air = state.airship;
    const route = AIRSHIP_ROUTES.find(item => item.id === air.activeRouteId);
    const flying = route && !air.completed;
    const canEscort = this.airshipSystem.canEscort(state);
    const encounter = flying && air.risky && air.elapsed >= air.duration / 2 ? AIRSHIP_HAZARDS[air.risky.hazard] : '';
    const escortFocused = document.activeElement?.matches('[data-airship-escort]');
    this.replaceContent(box, `
      ${flying ? `
        <div>
          <div class="route-flight-heading">
            <strong>Expedição · ${route.name}${air.risky ? ' · Rota de risco' : ''}</strong>
            <span class="ui-ink-moss" data-flight-status></span>
          </div>
          <progress class="route-progress" max="100" value="0" aria-label="Andamento da expedição"></progress>
          ${encounter ? `<p class="mt-2 text-xs ui-ink-honey" data-flight-encounter>${encounter}${air.risky?.escorted ? ' · Explorador em escolta' : ''}</p>` : ''}
        </div>` : ''}
      <div class="route-docked">
        ${flying ? '' : `<strong><span class="route-marker" aria-hidden="true"></span>${air.turnaround ? 'Descarregando no cais' : 'Dirigível atracado'}</strong>`}
        <label><input type="checkbox" data-airship-escort aria-describedby="airshipEscortHint" ${canEscort ? '' : 'disabled'}>Escolta do Explorador</label>
        <p id="airshipEscortHint">${canEscort ? 'Reserve o Explorador ao adicionar uma rota de risco.' : 'Requer um Explorador Mk II disponível.'}</p>
      </div>
    `);
    if (flying) {
      box.querySelector('progress')!.value = Math.min(100, 100 * air.elapsed / Math.max(1, air.duration));
      const text = box.querySelector('[data-flight-status]')!;
      const remaining = `Retorna em ${Math.max(0, Math.ceil(air.duration - air.elapsed))} s`;
      if (text.textContent !== remaining) text.textContent = remaining;
    }

    const checkbox = box.querySelector<HTMLInputElement>('[data-airship-escort]')!;
    checkbox.checked = this.useEscort;
    if (escortFocused && !checkbox.disabled && checkbox !== document.activeElement) checkbox.focus({ preventScroll: true });
    checkbox.onchange = () => {
      this.useEscort = checkbox.checked;
      this.render(state, player, stats);
    };
  }

  private renderWarehouse(state: GameState, player: PlayerState, stats: DerivedStats): void {
    const box = document.getElementById('airshipWarehouse');
    if (!box) return;
    const air = state.airship;
    const count = countStoredFlights(air);
    const cargo = Object.entries(air.warehouse?.resources ?? {}) as [ResourceId, number][];
    const restoreFocus = box.contains(document.activeElement);
    const collectLabel = count === 1 && (air.warehouse?.recovered || (air.completed && air.risky?.failed))
      ? 'Recolher carga recuperada' : 'Coletar tudo';
    this.replaceContent(box, `
      <header>
        <h3 id="airshipWarehouseTitle" tabindex="-1">Armazém do cais</h3>
        <span>${count ? `${count} ${count === 1 ? 'carga entregue' : 'cargas entregues'}` : 'Vazio'}</span>
      </header>
      ${cargo.length ? `<ul class="airship-cargo">${cargo.map(([id, amount]) =>
        `<li>${resourceIcon(id)} <span>${RESOURCES[id].name}</span> <strong>${amount.toLocaleString('pt-BR')}</strong></li>`).join('')}</ul>`
        : `<p>${!count ? 'As recompensas das expedições ficam guardadas aqui.' :
          air.activeRouteId && air.completed ? 'A carga da última viagem está pronta para coleta.' : 'Nenhum material foi recuperado nessa viagem.'}</p>`}
      ${count ? `<button id="btnCollectAirshipModal" type="button" class="route-launch ui-fill-honey ui-hover-honey">${collectLabel}</button>` : ''}
    `);
    const collect = box.querySelector<HTMLButtonElement>('#btnCollectAirshipModal');
    if (restoreFocus && !box.contains(document.activeElement)) {
      (collect ?? box.querySelector('h3'))?.focus({ preventScroll: true });
    }
    if (collect) collect.onclick = () => {
      this.airshipSystem.collectRewards(state, stats);
      this.render(state, player, stats);
    };
  }

  private renderQueue(state: GameState, player: PlayerState, stats: DerivedStats): void {
    const panel = document.querySelector<HTMLDetailsElement>('#airshipQueue');
    if (!panel) return;
    const queue = state.airship.queue ?? [];
    const badge = panel.querySelector('[data-queue-count]')!;
    const count = `${queue.length}/${AIRSHIP_QUEUE_LIMIT}`;
    if (badge.textContent !== count) badge.textContent = count;
    const list = panel.querySelector<HTMLElement>('[data-queue-orders]')!;
    const restoreFocus = list.contains(document.activeElement);
    this.replaceContent(list, queue.length ? `<p>A carga de saída fica reservada e volta ao armazém principal se você cancelar.</p><ol>${queue.map((order, index) => `
      <li>
        <span><strong>${AIRSHIP_ROUTES.find(route => route.id === order.routeId)?.name}</strong>
          <small>${order.duration} s${order.risky ? ' · Risco' : ''}${order.escorted ? ' · Com escolta' : ''}</small></span>
        <button type="button" class="route-launch ui-fill-inset" data-cancel-order="${index}" aria-label="Cancelar expedição ${index + 1} da fila">Cancelar</button>
      </li>`).join('')}</ol>`
      : '<p>Sem viagens pendentes.</p>');
    if (restoreFocus && !list.contains(document.activeElement)) panel.querySelector('summary')?.focus({ preventScroll: true });
    list.onclick = event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cancel-order]');
      if (button && this.airshipSystem.cancelOrder(state, Number(button.dataset.cancelOrder))) this.render(state, player, stats);
    };
  }

  private renderRoutes(routesGrid: HTMLElement, state: GameState, player: PlayerState, stats: DerivedStats): void {
    const jump = document.querySelector<HTMLSelectElement>('#airshipRouteJump');
    if (jump && jump.options.length === 1) {
      jump.innerHTML += AIRSHIP_ROUTES.map(route => `<option value="${route.id}">${route.name}</option>`).join('');
      jump.onchange = () => {
        const entry = document.getElementById(`airship-route-${jump.value}`);
        jump.value = '';
        entry?.focus();
      };
    }

    const enqueue = Boolean(state.airship.activeRouteId || state.airship.queue?.length);
    const queueFull = (state.airship.queue?.length ?? 0) >= AIRSHIP_QUEUE_LIMIT;
    const openRiskRoutes = Array.from(routesGrid.querySelectorAll<HTMLDetailsElement>('[data-risk-option][open]'),
      details => details.dataset.riskOption);
    const focused = routesGrid.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const focusRoute = focused?.closest('article')?.id;
    const changed = this.replaceContent(routesGrid, AIRSHIP_ROUTES.map(r => {
      const canLaunch = this.airshipSystem.canLaunchRoute(state, player, r);
      const phaseLocked = state.phase < (r.minPhase ?? 1);
      const reputationLocked = state.merchant.reputation < (r.minReputation ?? 0);
      const dur = this.airshipSystem.getDuration(r, stats);

      const costHtml = Object.entries(this.airshipSystem.getRouteCost(state, r)).map(([resKey, amt]) => {
        const res = resKey as ResourceId;
        const have = this.inventorySystem.getTotalResource(state, player, res);
        const ok = have >= (amt || 0);
        return `<span class="material-count ${ok ? 'ui-fill-moss ui-ink-moss' : 'ui-fill-clay ui-ink-clay'}">${resourceIcon(res)} ${have}/${amt}</span>`;
      }).join(' ');

      const showRewards = (rewards: CostMap) => Object.entries(rewards).map(([resKey, amt]) => {
        const res = resKey as ResourceId;
        const val = res === 'coins' ? Math.round(amt * stats.airshipRewardMult) : amt;
        return `<span class="material-count ui-ink-honey">${resourceIcon(res, true)} +${val} ${RESOURCES[res].name}</span>`;
      }).join(' ');

      const launchLabel = phaseLocked ? `Disponível na fase ${r.minPhase}`
        : reputationLocked ? `Requer reputação ${r.minReputation}`
        : queueFull ? 'Fila cheia'
        : !canLaunch ? 'Carga insuficiente'
        : enqueue ? 'Adicionar à fila' : 'Iniciar expedição';
      return `
        <article class="route-entry" id="airship-route-${r.id}" tabindex="-1" aria-labelledby="route-title-${r.id}">
          <header class="route-name">
            <h3 id="route-title-${r.id}">${r.name}</h3>
            <span>${dur} s</span>
          </header>
          <p class="route-description">${r.desc}</p>
          <dl class="route-manifest">
            <div><dt>Carga</dt><dd class="material-list">${costHtml}</dd></div>
            <div><dt>Recompensa</dt><dd class="material-list">${showRewards(this.airshipSystem.getRouteRewards(state, r))}</dd></div>
          </dl>
          <button type="button" data-launch-route="${r.id}" ${canLaunch ? '' : 'disabled'} class="route-launch ui-fill-honey ui-hover-honey">${launchLabel}</button>
          ${r.risky ? `<details class="route-risk" data-risk-option="${r.id}">
            <summary>Rota de risco <span>${this.airshipSystem.getDuration(r, stats, true)} s · ${this.airshipSystem.getRisk(state, r, this.useEscort)}% de falha</span></summary>
            <div class="route-risk-body">
              <p>Tempestades e Rocs podem interceptar a viagem. Em caso de falha, recupere metade da carga inicial, arredondada para baixo.</p>
              <div class="material-list">${showRewards(this.airshipSystem.getRouteRewards(state, r, true))}</div>
              <button type="button" data-risk-route="${r.id}" class="route-launch ui-fill-inset ui-ink-honey" ${canLaunch ? '' : 'disabled'}>${enqueue ? 'Adicionar rota de risco à fila' : 'Partir pela rota de risco'}</button>
            </div>
          </details>` : ''}
        </article>
      `;
    }).join(''));

    if (changed) {
      routesGrid.querySelectorAll<HTMLDetailsElement>('[data-risk-option]').forEach(details => {
        details.open = openRiskRoutes.includes(details.dataset.riskOption);
      });
      if (focusRoute) {
        const entry = document.getElementById(focusRoute);
        const selector = focused?.matches('summary') ? 'summary' : focused?.matches('[data-risk-route]')
          ? '[data-risk-route]:enabled' : '[data-launch-route]:enabled';
        (entry?.querySelector<HTMLElement>(selector) ?? entry)?.focus({ preventScroll: true });
      }
    }
    routesGrid.onclick = event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-launch-route], [data-risk-route]');
      const routeId = button?.dataset.riskRoute ?? button?.dataset.launchRoute;
      if (!routeId) return;
      const risky = Boolean(button?.dataset.riskRoute);
      if (this.airshipSystem.launchRoute(state, player, routeId, stats, risky, risky && this.useEscort)) {
        this.render(state, player, stats);
      }
    };
  }
}
