import type { UpgradeDef } from '../domain/types.ts';

export const LEGENDARY_UPGRADE_IDS = {
  gatheringMastery: 'legendaryGatheringMastery',
  ancestralEngineering: 'legendaryAncestralEngineering',
  automationCore: 'legendaryAutomationCore',
  celestialExpansion: 'legendaryCelestialExpansion'
} as const;

export const LEGENDARY_MACHINE_SPEED_PER_LEVEL = 15;

const { gatheringMastery, ancestralEngineering, automationCore, celestialExpansion } = LEGENDARY_UPGRADE_IDS;

export const LEGENDARY_BRANCHES = [
  { label: 'Coleta e exploração', upgrades: [gatheringMastery, celestialExpansion] },
  { label: 'Máquinas e drones', upgrades: [ancestralEngineering, automationCore] }
] as const;

export const LEGENDARY_UPGRADES: UpgradeDef[] = [
  {
    id: gatheringMastery,
    category: 'legendary',
    name: 'Maestria de Coleta',
    desc: 'Rende mais materiais ao esgotar um nó com uma ação de coleta do jogador.',
    requiresUpgrade: 'relicCelestialCore',
    maxLevel: 3,
    costs: [
      { relic: 1, etherCryst: 2 },
      { relic: 1, etherCryst: 4 },
      { relic: 2, etherCryst: 6 }
    ],
    effectText: level => level < 3
      ? `Bônus por nó esgotado: +${level} → +${level + 1}`
      : `Bônus por nó esgotado: +${level}`
  },
  {
    id: ancestralEngineering,
    category: 'legendary',
    name: 'Engenharia Ancestral',
    desc: 'Acelera o refino na serraria, na fornalha e na oficina de engrenagens.',
    requiresUpgrade: 'relicCelestialCore',
    maxLevel: 3,
    costs: [
      { relic: 1, gears: 2 },
      { relic: 1, gears: 4 },
      { relic: 2, gears: 6 }
    ],
    effectText: level => {
      const percent = level * LEGENDARY_MACHINE_SPEED_PER_LEVEL;
      return level < 3
        ? `Velocidade de refino: +${percent}% → +${percent + LEGENDARY_MACHINE_SPEED_PER_LEVEL}%`
        : `Velocidade de refino: +${percent}%`;
    }
  },
  {
    id: celestialExpansion,
    category: 'legendary',
    name: 'Expansão Celeste',
    desc: 'Libera o projeto da Ponte da Fronteira Etérea na fase 7.',
    requiresUpgrade: gatheringMastery,
    maxLevel: 1,
    costs: [{ relic: 1, etherCryst: 5, steamCore: 1 }],
    effectText: () => 'Desbloqueio permanente de exploração'
  },
  {
    id: automationCore,
    category: 'legendary',
    name: 'Núcleo de Automação',
    desc: 'Com Navegação de Drones, libera o equipamento modular na Estação de Drones.',
    requiresUpgrade: ancestralEngineering,
    maxLevel: 1,
    costs: [{ relic: 1, gears: 2, steamCore: 2 }],
    effectText: () => 'Desbloqueio permanente de automação'
  }
];
