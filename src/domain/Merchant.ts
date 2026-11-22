import { SELLABLE_RESOURCES, RESOURCES } from '../config/resources.ts';
import type { CostMap, GameState, ResourceId } from './types.ts';

export interface MerchantProgress {
  reputation: number;
  pressure: CostMap;
  visits: Record<string, number>;
  voyages: Record<string, number>;
}

export const MERCHANT_RANKS = [
  { reputation: 0, name: 'Visitante', perk: 'Contratos e vendas no Mercador.' },
  { reputation: 3, name: 'Parceiro', perk: 'Contratos de exploração e projeto do Entreposto.' },
  { reputation: 7, name: 'Provedor', perk: 'Expedições contratadas e desconto de uma planta em tecnologias selecionadas.' },
  { reputation: 12, name: 'Comendador', perk: 'Rota da Liga dos Mercadores e prêmios comerciais adicionais.' }
] as const;

export const merchantRank = (state: GameState) =>
  MERCHANT_RANKS.filter(rank => state.merchant.reputation >= rank.reputation).at(-1) ?? MERCHANT_RANKS[0];

export function createMerchant(): MerchantProgress {
  return { reputation: 0, pressure: {}, visits: {}, voyages: {} };
}

export function marketLimits(id: ResourceId): { grace: number; ramp: number; floor: number } {
  const { tier, sellPrice } = RESOURCES[id];
  return {
    grace: id === 'etherCryst' ? 10 : Math.max(12, 32 - tier * 5),
    ramp: id === 'etherCryst' ? 60 : 80 - tier * 10,
    floor: Math.max(.35, 1 / Math.max(1, sellPrice))
  };
}

export function normalizeMerchant(raw: unknown, legacyReputation: unknown): MerchantProgress {
  const merchant = createMerchant();
  const saved = raw && typeof raw === 'object' ? raw as Partial<MerchantProgress> : undefined;
  const reputation = saved?.reputation ?? legacyReputation;
  if (typeof reputation === 'number' && Number.isSafeInteger(reputation) && reputation >= 0) merchant.reputation = reputation;
  for (const { id } of SELLABLE_RESOURCES) {
    const value = saved?.pressure?.[id];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    const { grace, ramp } = marketLimits(id);
    merchant.pressure[id] = Math.min(grace + ramp, value);
  }
  for (const key of ['visits', 'voyages'] as const) {
    merchant[key] = Object.fromEntries(Object.entries(saved?.[key] ?? {}).filter(([id, count]) =>
      /^[a-z][a-z0-9_]{0,40}$/.test(id) && Number.isSafeInteger(count) && count > 0));
  }
  return merchant;
}
