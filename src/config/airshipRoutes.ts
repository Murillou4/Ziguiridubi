import { AirshipRoute, RiskyFlight } from '../domain/types.ts';

export const AIRSHIP_ROUTES: AirshipRoute[] = [
  {
    id: 'cloud_village',
    name: 'Vila das Nuvens',
    duration: 30,
    desc: 'Rota comercial próxima. Traz Moedas e Núcleos de Vapor.',
    cost: { planks: 12, stone: 6 },
    rewards: { coins: 160, steamCore: 1 },
    risky: { failure: 22, bonus: { coins: 115, steamCore: 1, blueprints: 1 } }
  },
  {
    id: 'crystal_archipelago',
    name: 'Arquipélago de Cristal',
    duration: 55,
    desc: 'Expedição intermediária às ilhas flutuantes de cristal.',
    cost: { ironIngot: 8, gears: 4 },
    researchedCost: { research: 'celestialCartography', overrides: { gears: 3 } },
    rewards: { coins: 480, etherCryst: 2 },
    risky: { failure: 30, bonus: { coins: 270, etherCryst: 3, blueprints: 1 } }
  },
  {
    id: 'celestial_citadel',
    name: 'Cidadela Celeste',
    duration: 85,
    minPhase: 5,
    desc: 'Viagem épica aos confins do céu em busca de Relíquias Ancestrais.',
    cost: { gears: 6, etherCryst: 3 },
    rewards: { coins: 1350, relic: 1 },
    risky: { failure: 37, bonus: { coins: 620, relic: 1, blueprints: 2 } }
  },
  {
    id: 'merchant_league', name: 'Liga dos Mercadores', duration: 62, minPhase: 5, minReputation: 12,
    desc: 'Rota comercial avançada. O Entreposto do Vale garante mais duas Plantas Técnicas no retorno.',
    cost: { planks: 16, ironIngot: 8, gears: 4 },
    rewards: { coins: 830, steamCore: 2, blueprints: 1 },
    risky: { failure: 30, bonus: { coins: 410, steamCore: 2, blueprints: 2 } }
  },
  {
    id: 'frontier_trade', name: 'Feira da Fronteira', duration: 68, minPhase: 8, minReputation: 7,
    desc: 'Leva Aço Celeste e Fio de Éter aos artesãos de outras ilhas.',
    cost: { skySteel: 3, etherThread: 4 },
    rewards: { coins: 1150, steamCore: 3, gears: 3, blueprints: 2 },
    risky: { failure: 34, bonus: { coins: 560, skySteel: 2, etherThread: 2 } }
  }
];

export const AIRSHIP_HAZARDS: Record<RiskyFlight['hazard'], string> = {
  storm: 'Frente de tempestade',
  flock: 'Bando de Roc das Correntes'
};
