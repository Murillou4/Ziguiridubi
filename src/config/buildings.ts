import { LEGENDARY_UPGRADE_IDS } from './legendaryUpgrades.ts';
import { CostMap, GameState, ResearchId } from '../domain/types.ts';

const AIRSHIP_DOCK_BOUNDS = { x: 45, y: 340, w: 140, h: 98 };
const DRONE_STATION_BOUNDS = { x: -164, y: 326, w: 96, h: 78 };
export const WAREHOUSE_POSITION = { x: 95, y: -25 };
export const MERCHANT_POSITION = { x: -95, y: -25 };
export const AIRSHIP_DOCK_POSITION = {
  x: AIRSHIP_DOCK_BOUNDS.x + AIRSHIP_DOCK_BOUNDS.w / 2,
  y: AIRSHIP_DOCK_BOUNDS.y + AIRSHIP_DOCK_BOUNDS.h / 2
};
export const AIRSHIP_WAREHOUSE_POSITION = { x: AIRSHIP_DOCK_POSITION.x + 67, y: AIRSHIP_DOCK_POSITION.y + 16 };
export const DRONE_STATION_POSITION = {
  x: DRONE_STATION_BOUNDS.x + DRONE_STATION_BOUNDS.w / 2,
  y: DRONE_STATION_BOUNDS.y + DRONE_STATION_BOUNDS.h / 2
};

const STATIONS: { x: number; y: number; range: number; label: string; modal: string; buildId?: string; opensCargo?: boolean }[] = [
  { ...MERCHANT_POSITION, range: 95, label: 'Mercador', modal: 'modalMerchant' },
  { ...WAREHOUSE_POSITION, range: 95, label: 'Armazém', modal: 'modalWorkshop' },
  { ...DRONE_STATION_POSITION, range: 95, label: 'Estação de Drones', modal: 'modalWorkshop', buildId: 'droneStation' },
  { ...AIRSHIP_WAREHOUSE_POSITION, range: 52, label: 'Armazém do Cais', modal: 'modalAirship', buildId: 'airshipDock', opensCargo: true },
  {
    ...AIRSHIP_DOCK_POSITION,
    range: 135,
    label: 'Cais do Dirigível',
    modal: 'modalAirship',
    buildId: 'airshipDock'
  }
];

export function getNearbyStation(x: number, y: number, state: GameState) {
  return STATIONS.find(station =>
    (!station.buildId || state.builds[station.buildId]?.built) &&
    Math.hypot(x - station.x, y - station.y) < station.range
  );
}

export interface BlueprintConfig {
  id: string;
  name: string;
  desc: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isBridge?: boolean;
  cost: CostMap;
  requiresBuild?: string;
  requiresResearch?: ResearchId;
  minReputation?: number;
  minPhase?: number;
  requiresUpgrade?: string;
  nextTrackedBuildId?: string | null;
  advanceToPhase?: number;
  completionToast: string;
}

export const BLUEPRINTS_DEF: BlueprintConfig[] = [
  {
    id: 'sawmill',
    name: 'Serraria Manual',
    desc: 'Transforma Madeira em Tábuas valiosas (9 Moedas cada).',
    x: -270,
    y: 177,
    w: 96,
    h: 78,
    cost: { wood: 6 },
    nextTrackedBuildId: 'eastBridge',
    completionToast: ' Serraria Manual concluída! Ela converte Madeira em Tábuas automaticamente.'
  },
  {
    id: 'eastBridge',
    name: 'Ponte Leste: Colina de Ferro',
    desc: 'Abre acesso aos ricos veios de Minério de Ferro a leste.',
    x: 490,
    y: -38,
    w: 170,
    h: 76,
    isBridge: true,
    cost: { planks: 10, stone: 8, coins: 35 },
    nextTrackedBuildId: 'furnace',
    advanceToPhase: 2,
    completionToast: ' Ponte Leste construída! Explore a Colina de Ferro a leste.'
  },
  {
    id: 'furnace',
    name: 'Fornalha de Pedra',
    desc: 'Funde Minério de Ferro em Lingotes de Ferro (24 Moedas cada).',
    x: -48,
    y: 177,
    w: 96,
    h: 78,
    cost: { stone: 12, planks: 8, coins: 40 },
    nextTrackedBuildId: 'gearWorkshop',
    completionToast: ' Fornalha de Pedra pronta! Agora você pode fundir Lingotes de Ferro.'
  },
  {
    id: 'gearWorkshop',
    name: 'Oficina de Engrenagens',
    desc: 'Forja Engrenagens de precisão para o Dirigível e Drones.',
    x: 170,
    y: 178,
    w: 104,
    h: 76,
    cost: { ironIngot: 8, planks: 12, coins: 110 },
    nextTrackedBuildId: 'northBridge',
    advanceToPhase: 3,
    completionToast: ' Oficina de Engrenagens concluída!'
  },
  {
    id: 'northBridge',
    name: 'Ponte Norte: Doca dos Ventos',
    desc: 'Conecta a ilha central à Doca dos Ventos e libera a construção do Cais do Dirigível.',
    x: -38,
    y: -390,
    w: 76,
    h: 80,
    isBridge: true,
    cost: { planks: 16, ironIngot: 8, coins: 140 },
    nextTrackedBuildId: 'airshipDock',
    completionToast: 'Ponte Norte aberta! O Cais do Dirigível já pode ser construído ao sul da clareira.'
  },
  {
    id: 'airshipDock',
    name: 'Cais do Dirigível',
    desc: 'Recebe o dirigível das expedições aéreas. Requer a Ponte Norte.',
    ...AIRSHIP_DOCK_BOUNDS,
    requiresBuild: 'northBridge',
    cost: { planks: 20, ironIngot: 12, gears: 4, coins: 200 },
    nextTrackedBuildId: 'droneStation',
    advanceToPhase: 4,
    completionToast: ' Cais do Dirigível construído! Pressione [E] nele para lançar expedições.'
  },
  {
    id: 'droneStation',
    name: 'Estação de Drones',
    desc: 'Libera a construção de Drones Lenhadores e Mineradores autônomos.',
    ...DRONE_STATION_BOUNDS,
    cost: { ironIngot: 10, gears: 6, coins: 220 },
    nextTrackedBuildId: 'westBridge',
    completionToast: ' Estação de Drones pronta! Contrate Drones na Bancada de Upgrades.'
  },
  {
    id: 'westBridge',
    name: 'Ponte Oeste: Ilha de Cristal',
    desc: 'Abre o caminho para os Cristais Etéreos e o Endgame Celeste.',
    x: -670,
    y: -38,
    w: 180,
    h: 76,
    isBridge: true,
    cost: { gears: 10, steamCore: 3, coins: 420 },
    nextTrackedBuildId: null,
    advanceToPhase: 5,
    completionToast: ' Ponte Oeste concluída! Bem-vindo à Ilha de Cristal.'
  },
  {
    id: 'crystalLantern', name: 'Lanterna de Cristal',
    desc: 'Afasta Faíscas de Tempestade e protege pessoas e equipamentos dentro do círculo de luz.',
    x: -95, y: 151, w: 44, h: 44,
    cost: { stone: 12, ironIngot: 3 }, requiresResearch: 'weatherproofing',
    completionToast: 'Lanterna de Cristal acesa. A luz mantém as Faíscas afastadas.'
  },
  {
    id: 'lightningRod', name: 'Para-raios',
    desc: 'Desvia descargas elétricas de drones e máquinas próximos.',
    x: 42, y: 137, w: 44, h: 44,
    cost: { ironIngot: 6, planks: 4 }, requiresResearch: 'weatherproofing',
    completionToast: 'Para-raios instalado. Equipamentos no círculo estão protegidos.'
  },
  {
    id: 'steamTower', name: 'Torre de Vapor',
    desc: 'Dispara contra ameaças próximas. Interaja na base para carregar quatro disparos.',
    x: -154, y: 204, w: 48, h: 48,
    cost: { stone: 12, gears: 5, steamCore: 1 }, requiresResearch: 'steamDefense',
    completionToast: 'Torre de Vapor pronta. Interaja para abastecer.'
  },
  {
    id: 'repairPost', name: 'Posto de Reparo',
    desc: 'Reativa e repara equipamentos no raio de serviço durante sua presença na região.',
    x: -22, y: 255, w: 48, h: 48,
    cost: { planks: 8, ironIngot: 5, gears: 3 }, requiresResearch: 'fieldMaintenance',
    completionToast: 'Posto de Reparo pronto. Equipamentos na área recebem manutenção periódica.'
  },
  {
    id: 'tradingPost', name: 'Entreposto do Vale',
    desc: 'Libera uma recompensa comercial adicional no retorno das expedições da Liga.',
    x: -250, y: 47, w: 50, h: 58,
    cost: { planks: 10, stone: 8, coins: 110 }, minReputation: 3,
    completionToast: 'Entreposto do Vale pronto. A Liga poderá trazer plantas técnicas extras.'
  },
  {
    id: 'frontierBridge', name: 'Ponte da Fronteira Etérea',
    desc: 'Liga a Colina de Ferro à Fronteira Etérea. Requer a Expansão Celeste.',
    x: 1510, y: -38, w: 120, h: 76, isBridge: true,
    cost: { planks: 20, ironIngot: 10, steamCore: 2 }, minPhase: 7, requiresBuild: 'eastBridge',
    requiresUpgrade: LEGENDARY_UPGRADE_IDS.celestialExpansion, advanceToPhase: 8, nextTrackedBuildId: 'skyFoundry',
    completionToast: 'Fronteira aberta. Encontre Minério Celeste e Fibra de Éter.'
  },
  {
    id: 'skyFoundry', name: 'Fundição de Aço',
    desc: 'Combina Minério Celeste e lingotes para produzir Aço Celeste.',
    x: 1783, y: 82, w: 78, h: 65,
    cost: { skyOre: 7, ironIngot: 8, stone: 12 }, minPhase: 8, nextTrackedBuildId: 'etherRefinery',
    completionToast: 'Fundição de Aço em operação.'
  },
  {
    id: 'etherRefinery', name: 'Refinaria Etérea',
    desc: 'Transforma Fibra de Éter e cristal em Fio de Éter.',
    x: 2007, y: 130, w: 78, h: 65,
    cost: { etherFiber: 7, skySteel: 3, gears: 4 }, minPhase: 8, nextTrackedBuildId: 'ascensionBeacon',
    completionToast: 'Refinaria Etérea em operação.'
  },
  {
    id: 'ascensionBeacon', name: 'Farol da Ascensão',
    desc: 'Conclui a Fronteira e abre a escolha de iniciar um novo ciclo em Projetos.',
    x: 2153, y: -42, w: 76, h: 68,
    cost: { skySteel: 6, etherThread: 6, steamCore: 3 }, minPhase: 8, requiresBuild: 'etherRefinery',
    advanceToPhase: 9, nextTrackedBuildId: null,
    completionToast: 'Farol aceso. Abra Projetos para escolher as melhorias que levará à Ascensão.'
  }
];

export function isBlueprintUnlocked(bp: BlueprintConfig, state: GameState): boolean {
  return (!bp.requiresResearch || state.research[bp.requiresResearch] === true) &&
    state.merchant.reputation >= (bp.minReputation ?? 0) && state.phase >= (bp.minPhase ?? 1) &&
    (!bp.requiresUpgrade || (state.upgrades[bp.requiresUpgrade] ?? 0) > 0);
}

export function getBuildCenter(id: string): { x: number; y: number } {
  const bp = BLUEPRINTS_DEF.find(item => item.id === id)!;
  return { x: bp.x + bp.w / 2, y: bp.y + bp.h / 2 };
}

type BridgeEntranceSide = 'left' | 'right' | 'top' | 'bottom';

export interface BridgeLayout {
  isHorizontal: boolean;
  entrance: BridgeEntranceSide;
  /** Ponto central da entrada na margem acessível. */
  entryX: number;
  entryY: number;
  /** Vetor unitário apontando da entrada para o interior da ilha (terra firme). */
  inwardX: number;
  inwardY: number;
}

export function resolveBridgeLayout(bp: BlueprintConfig): BridgeLayout {
  const isHorizontal = bp.w >= bp.h;
  const cx = bp.x + bp.w / 2;
  const cy = bp.y + bp.h / 2;

  if (isHorizontal) {
    const leftDist = Math.hypot(bp.x, cy);
    const rightDist = Math.hypot(bp.x + bp.w, cy);
    const isLeftEntry = leftDist <= rightDist;
    return {
      isHorizontal: true,
      entrance: isLeftEntry ? 'left' : 'right',
      entryX: isLeftEntry ? bp.x : bp.x + bp.w,
      entryY: cy,
      inwardX: isLeftEntry ? -1 : 1,
      inwardY: 0
    };
  }

  const topDist = Math.hypot(cx, bp.y);
  const bottomDist = Math.hypot(cx, bp.y + bp.h);
  const isTopEntry = topDist <= bottomDist;
  return {
    isHorizontal: false,
    entrance: isTopEntry ? 'top' : 'bottom',
    entryX: cx,
    entryY: isTopEntry ? bp.y : bp.y + bp.h,
    inwardX: 0,
    inwardY: isTopEntry ? -1 : 1
  };
}

export function getBlueprintDistance(bp: BlueprintConfig, x: number, y: number): number {
  const distance = Math.hypot(x - bp.x - bp.w / 2, y - bp.y - bp.h / 2);
  if (!bp.isBridge) return distance;

  const { entryX, entryY } = resolveBridgeLayout(bp);
  return Math.min(distance, Math.hypot(x - entryX, y - entryY));
}
