import type { EnemyKind } from './combat.ts';
import { CostMap, NodeType } from '../domain/types.ts';

export interface ContractTemplate {
  title: string;
  req: CostMap;
  coins: number;
  blueprints: number;
  minPhase?: number;
}

export const SURVEY_CONTRACTS: Record<string, { island: string; node: NodeType; title: string; hint: string; bridge: string; coins: number }> = {
  iron_survey: { island: 'east_hill', node: 'iron', title: 'Prospecção na Colina', hint: 'Aproxime-se de um veio de ferro na Colina de Ferro.', bridge: 'eastBridge', coins: 155 },
  crystal_survey: { island: 'west_crystal', node: 'ether', title: 'Cristais à Vista', hint: 'Localize um cristal etéreo na Ilha de Cristal.', bridge: 'westBridge', coins: 320 },
  frontier_survey: { island: 'ether_frontier', node: 'skyOre', title: 'Veios da Fronteira', hint: 'Localize um veio de Minério Celeste na Fronteira Etérea.', bridge: 'frontierBridge', coins: 480 }
};

export const HUNT_TEMPLATES: readonly { kind: EnemyKind; coins: number; required: number; reputation: number; bridge?: string }[] = [
  { kind: 'crow', coins: 60, required: 1, reputation: 0 },
  { kind: 'gremlin', coins: 115, required: 1, reputation: 0 },
  { kind: 'golem', coins: 265, required: 1, reputation: 2, bridge: 'eastBridge' },
  { kind: 'moth', coins: 380, required: 2, reputation: 3, bridge: 'westBridge' },
  { kind: 'owl', coins: 450, required: 1, reputation: 4, bridge: 'eastBridge' }
];

export const BASE_CONTRACT_TEMPLATES: ContractTemplate[] = [
  { title: 'Carpintaria da Vila',   req: { planks: 8, wood: 6 },       coins: 95,  blueprints: 1 },
  { title: 'Muralha do Jardim',     req: { stone: 12, planks: 6 },     coins: 110, blueprints: 1 },
  { title: 'Ferreiro do Vale',      req: { ironIngot: 6, planks: 8 },  coins: 210, blueprints: 1 },
  { title: 'Relojoeiro Celeste',    req: { gears: 4, ironIngot: 6 },   coins: 360, blueprints: 2 },
  { title: 'Frota a Vapor',         req: { steamCore: 2, gears: 5 },   coins: 540, blueprints: 2, minPhase: 4 },
  { title: 'Observatório Astral',   req: { etherCryst: 3, gears: 4 },  coins: 720, blueprints: 3, minPhase: 4 },
  { title: 'Ofícios da Fronteira', req: { skySteel: 3, etherThread: 4 }, coins: 880, blueprints: 4, minPhase: 8 }
];
