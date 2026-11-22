import { DerivedStats, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { RESOURCES, SELLABLE_RESOURCES } from '../config/resources.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { MERCHANT_RANKS, merchantRank } from '../domain/Merchant.ts';
import { SURVEY_CONTRACTS } from '../config/contracts.ts';
import { EconomySystem, getSurplusReserve } from '../gameplay/EconomySystem.ts';
import { ContractSystem } from '../gameplay/ContractSystem.ts';
import { resourceIcon } from './resource-icon.ts';

type MerchantTab = 'sell' | 'contracts';

const numberFormat = new Intl.NumberFormat('pt-BR');

function escapeHtml(value: string): string {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export class MerchantModal {
  private activeTab: MerchantTab = 'sell';
  private showEmptyStock = false;
  private renderedState = '';

  constructor(
    private inventorySystem: InventorySystem,
    private economySystem: EconomySystem,
    private contractSystem: ContractSystem
  ) {}

  init(
    getState: () => GameState,
    getPlayer: () => PlayerState,
    getStats: () => DerivedStats
  ): void {
    const render = () => this.render(getState(), getPlayer(), getStats());
    const tabs = document.querySelectorAll<HTMLButtonElement>('#merchantTabs [role="tab"]');

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        this.activeTab = index === 0 ? 'sell' : 'contracts';
        const content = document.getElementById('merchantContent');
        if (content) content.scrollTop = 0;
        render();
      });

      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs[1 - index];
        next.click();
        next.focus();
      });
    });

    document.getElementById('btnMerchantStockFilter')?.addEventListener('click', () => {
      this.showEmptyStock = !this.showEmptyStock;
      render();
    });

    document.getElementById('btnSellSurplus')?.addEventListener('click', () => {
      this.economySystem.sellAllSurplus(getState(), getPlayer(), getStats());
      render();
    });

    document.getElementById('merchantSellList')?.addEventListener('click', event => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-sell-res]');
      const mode = button?.dataset.sellMode;
      if (!button || button.disabled || (mode !== 'one' && mode !== 'all')) return;
      const resource = button.dataset.sellRes as ResourceId;
      this.economySystem.sellDirectResource(getState(), getPlayer(), resource, mode, getStats());
      render();
    });

    document.getElementById('merchantContractsList')?.addEventListener('click', event => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-ct-id]');
      const contract = button?.dataset.ctId;
      if (!contract || button.disabled) return;
      this.contractSystem.completeContract(getState(), getPlayer(), contract, getStats());
      render();
    });

    document.getElementById('merchantWallet')?.insertAdjacentHTML('afterbegin', resourceIcon('coins', true));
    const reserveFields = document.getElementById('merchantReserveFields');
    if (reserveFields) {
      reserveFields.innerHTML = SELLABLE_RESOURCES.map(resource => `
        <label>
          <span><span aria-hidden="true">${resourceIcon(resource.id, true)}</span> ${resource.name}</span>
          <input type="number" min="0" max="${Number.MAX_SAFE_INTEGER}" step="1" required inputmode="numeric" class="vale-input" data-reserve="${resource.id}">
        </label>
      `).join('');
      reserveFields.querySelectorAll<HTMLInputElement>('[data-reserve]').forEach(input => {
        const resource = input.dataset.reserve as ResourceId;
        input.addEventListener('change', () => {
          const state = getState();
          if (input.validity.valid) this.economySystem.setSurplusReserve(state, resource, input.valueAsNumber);
          input.value = String(getSurplusReserve(state, resource));
          render();
        });
      });
    }
  }

  render(state: GameState, player: PlayerState, stats: DerivedStats): void {
    this.contractSystem.ensureOffers(state);
    const signature = JSON.stringify([
      this.activeTab, this.showEmptyStock, state.storage, player.backpack, state.contracts, stats.merchantMult, state.surplusReserves, state.combat.defeats, state.merchant, state.defense.protected
    ]);
    if (signature === this.renderedState) return;
    this.renderedState = signature;

    const coins = document.getElementById('merchantCoinsDisplay');
    if (coins) coins.textContent = numberFormat.format(state.storage.coins || 0);

    const selling = this.activeTab === 'sell';
    const sellTab = document.getElementById('merchantSellTab');
    const contractsTab = document.getElementById('merchantContractsTab');
    sellTab?.setAttribute('aria-selected', String(selling));
    contractsTab?.setAttribute('aria-selected', String(!selling));
    sellTab?.setAttribute('tabindex', selling ? '0' : '-1');
    contractsTab?.setAttribute('tabindex', selling ? '-1' : '0');
    document.getElementById('merchantSellView')?.toggleAttribute('hidden', !selling);
    document.getElementById('merchantContractsView')?.toggleAttribute('hidden', selling);

    const list = document.getElementById(selling ? 'merchantSellList' : 'merchantContractsList');
    if (!list) return;
    const focused = document.activeElement;
    const focusKey = focused instanceof HTMLButtonElement && list.contains(focused)
      ? focused.dataset.merchantAction
      : undefined;

    list.innerHTML = selling ? this.renderSales(state, player, stats) : this.renderContracts(state, player, stats);

    if (focusKey) {
      const replacement = [...list.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
        .find(button => button.dataset.merchantAction === focusKey);
      (replacement ?? (selling ? sellTab : contractsTab))?.focus({ preventScroll: true });
    }
  }

  private renderSales(state: GameState, player: PlayerState, stats: DerivedStats): string {
    document.querySelectorAll<HTMLInputElement>('#merchantReserveFields [data-reserve]').forEach(input => {
      if (input !== document.activeElement) input.value = String(getSurplusReserve(state, input.dataset.reserve as ResourceId));
    });
    const stock = SELLABLE_RESOURCES.map(resource => ({
      resource,
      have: this.inventorySystem.getTotalResource(state, player, resource.id)
    }));
    const shown = stock.filter(item => this.showEmptyStock || item.have > 0);
    const filter = document.getElementById('btnMerchantStockFilter');
    filter?.setAttribute('aria-pressed', String(this.showEmptyStock));
    if (filter) filter.textContent = this.showEmptyStock ? 'Só em estoque' : 'Mostrar sem estoque';

    const surplus = stock.reduce((total, { resource, have }) =>
      total + this.economySystem.quote(state, resource.id, Math.max(0, have - getSurplusReserve(state, resource.id)), stats.merchantMult), 0);
    const sellSurplus = document.getElementById('btnSellSurplus') as HTMLButtonElement | null;
    if (sellSurplus) sellSurplus.disabled = surplus <= 0;
    const surplusCoins = document.getElementById('merchantSurplusCoins');
    if (surplusCoins) surplusCoins.innerHTML = surplus > 0 ? `${resourceIcon('coins')} +${numberFormat.format(surplus)}` : '';

    if (!shown.length) return '<p class="merchant-empty">Seu estoque está vazio. Colete materiais para vender.</p>';

    return shown.map(({ resource, have }) => {
      const unit = this.economySystem.quote(state, resource.id, 1, stats.merchantMult);
      const total = this.economySystem.quote(state, resource.id, have, stats.merchantMult);
      const discounted = this.economySystem.isDiscounted(state, resource.id);
      return `
        <article class="merchant-sale">
          <div class="merchant-item">
            <span class="merchant-item-icon">${resourceIcon(resource.id, true)}</span>
            <div><h4>${resource.name}</h4><p>${numberFormat.format(have)} em estoque · ${unit} moedas/un.${discounted ? ' · <strong class="ui-ink-honey">Desvalorizado</strong>' : ''}</p></div>
          </div>
          ${have > 0 ? `
            <div class="merchant-sale-actions">
              <button type="button" class="merchant-action ui-fill-sand ui-hover-sand" data-sell-res="${resource.id}" data-sell-mode="one" data-merchant-action="${resource.id}-one" aria-label="Vender 1 unidade de ${resource.name}">
                Vender 1
              </button>
              <button type="button" class="merchant-action ui-fill-honey ui-hover-honey" data-sell-res="${resource.id}" data-sell-mode="all" data-merchant-action="${resource.id}-all" aria-label="Vender todo o estoque de ${resource.name} por ${numberFormat.format(total)} moedas">
                Vender tudo <span>${resourceIcon('coins', true)} +${numberFormat.format(total)}</span>
              </button>
            </div>
          ` : '<span class="merchant-no-stock">Sem estoque</span>'}
        </article>
      `;
    }).join('');
  }

  private renderContracts(state: GameState, player: PlayerState, stats: DerivedStats): string {
    const rank = merchantRank(state);
    const next = MERCHANT_RANKS.find(entry => entry.reputation > rank.reputation);
    const reputation = `<div class="merchant-hunt-reputation">
      <strong>Reputação do mercador · ${numberFormat.format(state.merchant.reputation)}</strong>
      <p>${rank.name} · ${rank.perk}</p>
      ${next ? `<p>Em ${next.reputation} · ${next.name} · ${next.perk}</p>` : ''}
    </div>`;
    return reputation + state.contracts.map(contract => {
      const progress = this.contractSystem.getHuntProgress(state, contract);
      const defended = this.contractSystem.getDefenseProgress(state, contract);
      const journey = this.contractSystem.getJourneyProgress(state, contract);
      const ready = this.contractSystem.canComplete(state, player, contract);
      const reward = numberFormat.format(Math.round(contract.coins * stats.merchantMult));
      const requirements = Object.entries(contract.req).map(([key, required]) => {
        const resource = key as ResourceId;
        const def = RESOURCES[resource];
        if (!def) return '';
        const have = Math.min(required, this.inventorySystem.getTotalResource(state, player, resource));
        const missing = required - have;
        return `
          <li>
            <span>${resourceIcon(resource, true)} ${def.name}</span>
            <span class="merchant-requirement-count">${numberFormat.format(have)}/${numberFormat.format(required)}</span>
            <span class="${missing ? 'ui-ink-honey' : 'ui-ink-moss'}">${missing ? `Faltam ${missing}` : 'Completo'}</span>
          </li>
        `;
      }).join('');
      const id = escapeHtml(contract.id);

      return `
        <article class="merchant-contract">
          <div class="merchant-contract-header">
            <h3>${escapeHtml(contract.title)}</h3>
            <div class="merchant-reward" aria-label="Recompensa">
              <span>${resourceIcon('coins')} +${reward}</span>
              <span>${resourceIcon('blueprints')} +${numberFormat.format(contract.blueprints)}</span>
            </div>
          </div>
          ${contract.hunt
            ? `<p class="merchant-hunt-progress">Derrotas · ${progress}/${contract.hunt.required} <span> · +1 reputação</span></p>`
            : contract.defense ? `<p class="merchant-hunt-progress"> ${contract.defense.invasion ? 'Invasões repelidas' : 'Eventos defendidos'} · ${defended}/1 · +1 reputação</p>`
            : contract.exploration ? `<p class="merchant-hunt-progress">${SURVEY_CONTRACTS[contract.exploration.site]?.hint ?? ''} · ${journey}/1</p>`
            : contract.expedition ? `<p class="merchant-hunt-progress">Resgate a carga da rota indicada · ${journey}/1</p>`
            : `<ul class="merchant-requirements" aria-label="Materiais do contrato">${requirements}</ul>`}
          ${ready ? `<button type="button" class="merchant-action ui-fill-moss ui-hover-moss" data-ct-id="${id}" data-merchant-action="contract-${id}">Entregar contrato</button>` : ''}
        </article>
      `;
    }).join('');
  }
}
