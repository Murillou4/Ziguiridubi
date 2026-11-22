import type { CostMap, DroneMode, DroneModuleId, DroneSupport, DroneSurveyId } from '../domain/types.ts';

export const CARGO_BONUS = 2;
export const SPEED_MULTIPLIER = 1.2;
export const MAGNET_RADIUS = 58;
export const MAGNET_RETURN_MULTIPLIER = 1.15;
export const SURVEY_INTERACT_RANGE = 42;

export const DRONE_MODULES: Record<DroneModuleId, { name: string; effect: string; cost: CostMap }> = {
  cargo: {
    name: 'Carga',
    effect: `+${CARGO_BONUS} unidades. Completa a carga em outros nós no modo Carga completa ou Coleta distribuída.`,
    cost: { gears: 3, ironIngot: 4 }
  },
  speed: { name: 'Velocidade', effect: '+20% de deslocamento e velocidade de coleta.', cost: { gears: 4, steamCore: 1 } },
  magnet: {
    name: 'Ímã',
    effect: 'Recolhe materiais soltos da categoria nas proximidades e acelera o retorno em 15%.',
    cost: { gears: 3, etherCryst: 3 }
  }
};

export const DRONE_MODES: Record<DroneMode, { name: string; technology: number }> = {
  standard: { name: 'Carga completa', technology: 1 },
  express: { name: 'Entrega rápida', technology: 2 },
  distributed: { name: 'Coleta distribuída', technology: 3 }
};

export const DRONE_SUPPORT: Record<DroneSupport, { name: string; effect: string; technology: 2 | 3 }> = {
  sentinel: { name: 'Sentinela', effect: 'Dispersa Gremlins próximos que ameaçam os equipamentos.', technology: 2 },
  repair: { name: 'Reparador', effect: 'Reativa uma máquina ou drone desativado nas proximidades. Com Manutenção de Campo, recupera integridade.', technology: 2 },
  shield: { name: 'Escudo', effect: 'Bloqueia sabotagem, reduz desgaste e risco de desativação por raios e reduz pela metade o dano recebido por você nas proximidades.', technology: 3 }
};

export const DRONE_TECHNOLOGY_COSTS: Record<2 | 3, CostMap> = {
  2: { gears: 8, steamCore: 2, blueprints: 2 },
  3: { gears: 14, steamCore: 4, etherCryst: 5, blueprints: 3 }
};

export const EXPLORER_COST: CostMap = { gears: 6, ironIngot: 6, blueprints: 2 };

interface SurveyDefinition {
  name: string;
  directions: string;
  bridge: string;
  technology: 2 | 3;
  duration: number;
  x: number;
  y: number;
  rewards: CostMap;
}

export const DRONE_SURVEYS: Record<DroneSurveyId, SurveyDefinition> = {
  dock: {
    name: 'Enseada da Doca',
    directions: 'Na Doca dos Ventos, siga para noroeste a partir da Ponte Norte.',
    bridge: 'northBridge', technology: 2, duration: 24, x: -88, y: -505,
    rewards: { steamCore: 1, blueprints: 1 }
  },
  hill: {
    name: 'Antigo Depósito de Ferro',
    directions: 'Na Colina de Ferro, procure ao norte da saída da Ponte Leste.',
    bridge: 'eastBridge', technology: 2, duration: 30, x: 726, y: -46,
    rewards: { ironIngot: 6, gears: 2 }
  },
  crystal: {
    name: 'Veio Luminoso',
    directions: 'Na Ilha de Cristal, procure ao norte da saída da Ponte Oeste.',
    bridge: 'westBridge', technology: 3, duration: 36, x: -728, y: -46,
    rewards: { etherCryst: 4, relic: 1 }
  }
};

export const DRONE_SURVEY_IDS = Object.keys(DRONE_SURVEYS) as DroneSurveyId[];
