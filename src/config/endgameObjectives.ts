import type { CostMap, EndgameObjectiveId } from '../domain/types.ts';

type StageTrigger =
  | { kind: 'site'; action: string; cost?: CostMap }
  | { kind: 'contract' }
  | { kind: 'expedition'; routeId: string };

export type ObjectiveStage = StageTrigger & { title: string; instruction: string; reward: CostMap };

export interface EndgameObjective {
  id: EndgameObjectiveId;
  name: string;
  island: string;
  bridge: string;
  x: number;
  y: number;
  completedText: string;
  stages: readonly ObjectiveStage[];
}

export const ENDGAME_INTERACT_RANGE = 74;
export const SIGNAL_RELAY_SPEED_BONUS = 0.10;

export const ENDGAME_OBJECTIVES: Record<EndgameObjectiveId, EndgameObjective> = {
  observatory: {
    id: 'observatory', name: 'Observatório Ancestral', island: 'Ilha de Cristal', bridge: 'westBridge', x: -718, y: 43,
    completedText: 'O telescópio voltou a iluminar a Ilha de Cristal.',
    stages: [
      {
        kind: 'site', title: 'Reparar a base', action: 'Restaurar base',
        instruction: 'Leve pedra e lingotes ao observatório, junto à Ponte Oeste.',
        cost: { stone: 12, ironIngot: 4 }, reward: { coins: 150 }
      },
      {
        kind: 'site', title: 'Montar a lente', action: 'Montar lente',
        instruction: 'Use cristais e engrenagens para devolver o telescópio à ilha.',
        cost: { etherCryst: 4, gears: 2 }, reward: { coins: 250, blueprints: 2 }
      }
    ]
  },
  dockGarden: {
    id: 'dockGarden', name: 'Jardim da Doca', island: 'Doca dos Ventos', bridge: 'northBridge', x: 0, y: -426,
    completedText: 'Os dois canteiros floresceram na Doca dos Ventos.',
    stages: [
      {
        kind: 'site', title: 'Preparar os canteiros', action: 'Preparar canteiros',
        instruction: 'Leve madeira e pedra ao jardim, do outro lado da Ponte Norte.',
        cost: { wood: 8, stone: 6 }, reward: { coins: 70 }
      },
      {
        kind: 'contract', title: 'Plantar o primeiro canteiro',
        instruction: 'Entregue um contrato ao Mercador para financiar o primeiro canteiro.',
        reward: { coins: 120 }
      },
      {
        kind: 'contract', title: 'Reabrir o jardim',
        instruction: 'Entregue mais um contrato ao Mercador para plantar o segundo canteiro.',
        reward: { coins: 220, blueprints: 2 }
      }
    ]
  },
  signalRelay: {
    id: 'signalRelay', name: 'Estação de Sinais', island: 'Colina de Ferro', bridge: 'eastBridge', x: 718, y: 43,
    completedText: `O farol acelera as novas expedições em ${Math.round(SIGNAL_RELAY_SPEED_BONUS * 100)}%.`,
    stages: [
      {
        kind: 'site', title: 'Decifrar o sinal', action: 'Inspecionar estação',
        instruction: 'Examine a estação junto à Ponte Leste para localizar a tecnologia perdida.',
        reward: { blueprints: 1 }
      },
      {
        kind: 'expedition', routeId: 'crystal_archipelago', title: 'Recuperar o transmissor',
        instruction: 'Resgate uma expedição do Arquipélago de Cristal para recuperar o transmissor.',
        reward: { coins: 180, steamCore: 1 }
      },
      {
        kind: 'site', title: 'Reativar o farol', action: 'Ativar farol',
        instruction: 'Volte à estação com plantas e núcleos para instalar o transmissor.',
        cost: { blueprints: 2, steamCore: 2 }, reward: { coins: 250 }
      }
    ]
  }
};
