import type { Contract, DerivedStats, GameState, PlayerState, ResourceNode } from '../domain/types.ts';
import { BLUEPRINTS_DEF } from '../config/buildings.ts';
import { AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { WATCHED_MACHINES } from '../config/defense.ts';
import { countDefenses } from '../domain/Defense.ts';
import { ENEMIES } from '../config/combat.ts';
import { BASE_CONTRACT_TEMPLATES, HUNT_TEMPLATES, SURVEY_CONTRACTS } from '../config/contracts.ts';
import type { InventorySystem } from './InventorySystem.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { RandomSource } from '../core/Random.ts';

const isMaterial = (contract: Contract): boolean =>
  !contract.hunt && !contract.defense && !contract.exploration && !contract.expedition;

export class ContractSystem {
  constructor(
    private inventorySystem: InventorySystem,
    private eventBus: EventBus,
    private random: RandomSource = Math.random
  ) {}

  generateContracts(phase: number, excluded: readonly Contract[] = []): Contract[] {
    const shuffled = BASE_CONTRACT_TEMPLATES.filter(
      entry => (!entry.minPhase || phase >= entry.minPhase) && !excluded.some(contract => contract.title === entry.title)
    );
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, 3).map(entry => ({
      id: 'ct_' + this.random().toString(36).slice(2, 10) + '_' + BASE_CONTRACT_TEMPLATES.indexOf(entry),
      title: entry.title,
      req: { ...entry.req },
      coins: entry.coins,
      blueprints: entry.blueprints
    }));
  }

  getHuntProgress(state: GameState, contract: Contract): number {
    const hunt = contract.hunt;
    return hunt ? Math.min(hunt.required, Math.max(0, (state.combat.defeats[hunt.kind] ?? 0) - hunt.baseline)) : 0;
  }

  getDefenseProgress(state: GameState, contract: Contract): number {
    return Number(Boolean(contract.defense &&
      countDefenses(state, contract.defense.structure, contract.defense.invasion) > contract.defense.baseline));
  }

  getJourneyProgress(state: GameState, contract: Contract): number {
    if (contract.exploration) return Number((state.merchant.visits[contract.exploration.site] ?? 0) > contract.exploration.baseline);
    if (contract.expedition) return Number((state.merchant.voyages[contract.expedition.route] ?? 0) > contract.expedition.baseline);
    return 0;
  }

  observeExploration(state: GameState, player: PlayerState, nodes: readonly ResourceNode[]): void {
    for (const contract of state.contracts) {
      if (!contract.exploration || this.getJourneyProgress(state, contract) > 0) continue;
      const id = contract.exploration.site;
      const site = SURVEY_CONTRACTS[id];
      if (!site || !state.builds[site.bridge]?.built || !nodes.some(node =>
        node.islandId === site.island && node.type === site.node && Math.hypot(node.x - player.x, node.y - player.y) <= 62)) continue;
      state.merchant.visits[id] = contract.exploration.baseline + 1;
      this.eventBus.emit('ui:toast', { message: `Local confirmado · ${site.title}.` });
      this.eventBus.emit('save:request');
    }
  }

  recordExpedition(state: GameState, route: string, count = 1): void {
    state.merchant.voyages[route] = (state.merchant.voyages[route] ?? 0) + count;
  }

  ensureOffers(state: GameState): void {
    if (state.contracts.length >= 3) return;
    if ((!state.tutorialStep || state.tutorialStep === 'done') && state.contracts.filter(contract => !isMaterial(contract)).length < 2) {
      const special = this.chooseSpecial(state);
      if (special) state.contracts.push(special);
    }
    state.contracts.push(...this.generateContracts(state.phase, state.contracts).slice(0, 3 - state.contracts.length));
  }

  private chooseSpecial(state: GameState): Contract | undefined {
    const reputation = state.merchant.reputation;
    const surveys = Object.entries(SURVEY_CONTRACTS).filter(([, site]) => state.builds[site.bridge]?.built);
    const routes = AIRSHIP_ROUTES.filter(route => state.builds.airshipDock?.built && state.phase >= (route.minPhase ?? 1) &&
      reputation >= (route.minReputation ?? 0));

    const available: Contract[] = [];
    const structure = state.research.weatherproofing && WATCHED_MACHINES.find(id => state.builds[id]?.built);
    if (structure && !state.contracts.some(contract => contract.defense)) {
      const name = BLUEPRINTS_DEF.find(item => item.id === structure)!.name;
      const invasion = state.phase >= 7 && state.merchant.reputation >= 3;
      available.push({
        id: `defense_${structure}_${reputation}`, title: `${invasion ? 'Defesa avançada' : 'Defesa'} · ${name}`, req: {},
        coins: invasion ? 285 : 95 + Math.min(4, reputation) * 15, blueprints: invasion ? 3 : 2,
        defense: { structure, baseline: countDefenses(state, structure, invasion), invasion }
      });
    }
    if (reputation >= 3 && surveys.length && !state.contracts.some(contract => contract.exploration)) {
      const [site, survey] = surveys[(reputation - 3) % surveys.length];
      available.push({
        id: `survey_${site}_${reputation}`, title: survey.title, req: {}, coins: survey.coins, blueprints: 2,
        exploration: { site, baseline: state.merchant.visits[site] ?? 0 }
      });
    }
    if (reputation >= 7 && routes.length && !state.contracts.some(contract => contract.expedition)) {
      const route = routes[(reputation - 7) % routes.length];
      available.push({
        id: `voyage_${route.id}_${reputation}`, title: `Expedição · ${route.name}`, req: {},
        coins: 160 + routes.indexOf(route) * 75, blueprints: 2,
        expedition: { route: route.id, baseline: state.merchant.voyages[route.id] ?? 0 }
      });
    }
    const hunts = HUNT_TEMPLATES.filter(hunt => reputation >= hunt.reputation &&
      (!hunt.bridge || state.builds[hunt.bridge]?.built) &&
      (hunt.kind !== 'gremlin' || Object.keys(state.machines).some(id => state.builds[id]?.built)));
    if (hunts.length && !state.contracts.some(contract => contract.hunt)) {
      const hunt = hunts[reputation % hunts.length];
      available.push({
        id: `hunt_${hunt.kind}_${reputation}`, title: `Caça · ${ENEMIES[hunt.kind].name}`, req: {},
        coins: hunt.coins, blueprints: hunt.reputation >= 2 ? 2 : 1,
        hunt: { kind: hunt.kind, required: hunt.required, baseline: state.combat.defeats[hunt.kind] ?? 0 }
      });
    }
    if (reputation === 3 && available.some(item => item.exploration)) return available.find(item => item.exploration);
    if (reputation === 7 && available.some(item => item.expedition)) return available.find(item => item.expedition);
    if (available.length) return available[reputation % available.length];
  }

  canComplete(state: GameState, player: PlayerState, ct: Contract): boolean {
    if (ct.hunt) return this.getHuntProgress(state, ct) >= ct.hunt.required;
    if (ct.defense) return this.getDefenseProgress(state, ct) === 1;
    if (ct.exploration || ct.expedition) return this.getJourneyProgress(state, ct) === 1;
    return this.inventorySystem.canAfford(state, player, ct.req);
  }

  completeContract(
    state: GameState, player: PlayerState, contractId: string, stats: DerivedStats
  ): { success: boolean; coins: number; blueprints: number } {
    const idx = state.contracts.findIndex(contract => contract.id === contractId);
    const ct = state.contracts[idx];
    if (!ct || !this.canComplete(state, player, ct)) return { success: false, coins: 0, blueprints: 0 };

    if (isMaterial(ct)) this.inventorySystem.spendCost(state, player, ct.req);
    state.merchant.reputation++;
    const coins = Math.round(ct.coins * stats.merchantMult);
    state.storage.coins += coins;
    state.storage.blueprints += ct.blueprints;
    state.stats.coinsEarned += coins;

    this.eventBus.emit('sound:upgrade');
    this.eventBus.emit('ui:toast', {
      message: `Contrato entregue! +${coins} moedas, +${ct.blueprints} planta(s) e +1 reputação.`
    });
    state.contracts.splice(idx, 1);
    this.ensureOffers(state);
    this.eventBus.emit('contract:completed', state);
    this.eventBus.emit('save:request', { silent: false });
    this.eventBus.emit('ui:hud');
    return { success: true, coins, blueprints: ct.blueprints };
  }
}
