import type { ResearchId } from '../domain/types.ts';

interface ResearchDefinition {
  name: string;
  effect: string;
  plants: number;
  requiresBuild: string;
  requiresResearch?: ResearchId;
  merchantDiscount?: boolean;
}

export const DRONE_RETURN_SPEED_BONUS = 20;

import { REINFORCED_HEALTH, RESEARCHED_DAMAGE } from './combat.ts';

export const RESEARCH: Record<ResearchId, ResearchDefinition> = {
  materialRecovery: {
    name: 'Reaproveitamento de Materiais',
    effect: 'A Oficina de Engrenagens passa a usar 1 tábua e 2 lingotes por ciclo.',
    plants: 2,
    requiresBuild: 'gearWorkshop'
  },
  droneNavigation: {
    name: 'Navegação de Drones',
    effect: `Os drones voltam ao armazém ${DRONE_RETURN_SPEED_BONUS}% mais rápido. Com o Núcleo de Automação, libera os encaixes.`,
    plants: 3,
    requiresBuild: 'droneStation',
    merchantDiscount: true,
    requiresResearch: 'materialRecovery'
  },
  celestialCartography: {
    name: 'Cartografia Celeste',
    effect: 'O Arquipélago de Cristal passa a exigir 3 engrenagens e 8 lingotes por expedição.',
    plants: 3,
    requiresBuild: 'airshipDock',
    requiresResearch: 'materialRecovery'
  },
  combatTraining: {
    name: 'Táticas de Defesa',
    effect: `Golpes causam ${RESEARCHED_DAMAGE} de dano contra criaturas.`,
    plants: 2,
    requiresBuild: 'sawmill'
  },
  fieldMedicine: {
    name: 'Medicina de Campo',
    effect: `Aumenta a vida máxima para ${REINFORCED_HEALTH} e recupera a vida ao concluir a pesquisa.`,
    plants: 3,
    requiresBuild: 'furnace',
    requiresResearch: 'combatTraining'
  },
  weatherproofing: {
    name: 'Proteção Climática',
    effect: 'Libera a Lanterna de Cristal e o Para-raios na Clareira.',
    plants: 3,
    merchantDiscount: true,
    requiresBuild: 'furnace'
  },
  steamDefense: {
    name: 'Defesa a Vapor',
    effect: 'Libera a Torre de Vapor. Abasteça com madeira e lingote para carregar quatro disparos.',
    plants: 3,
    requiresBuild: 'gearWorkshop',
    requiresResearch: 'weatherproofing',
    merchantDiscount: true
  },
  fieldMaintenance: {
    name: 'Manutenção de Campo',
    effect: 'Libera o Posto de Reparo e permite ao Drone Reparador restaurar a integridade dos equipamentos.',
    plants: 3,
    requiresBuild: 'droneStation',
    requiresResearch: 'steamDefense'
  }
};
