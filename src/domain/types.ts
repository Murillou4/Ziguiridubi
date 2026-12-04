/**
 * TIPOS E INTERFACES DE DOMÍNIO — ZIGUIRIDUBI
 */

import type { PlayerAppearance } from './PlayerAppearance.ts';
import type { TutorialStep } from './Tutorial.ts';
import type { MerchantProgress } from './Merchant.ts';
import type { WatchedMachine } from '../config/defense.ts';
import type { DefenseProgress } from './Defense.ts';
import type { CombatProgress } from './Combat.ts';
import type { EnemyKind } from '../config/combat.ts';

export type ResourceId =
  | 'wood'
  | 'stone'
  | 'planks'
  | 'ironOre'
  | 'ironIngot'
  | 'gears'
  | 'steamCore'
  | 'etherCryst'
  | 'skyOre'
  | 'etherFiber'
  | 'skySteel'
  | 'etherThread'
  | 'relic'
  | 'blueprints'
  | 'coins';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  icon: string;
  color: string;
  sellPrice: number;
  tier: number;
}

export type UpgradeCategory = 'tools' | 'capacity' | 'efficiency' | 'automation' | 'special' | 'legendary';

export interface UpgradeCategoryDef {
  id: UpgradeCategory;
  label: string;
  icon: string;
}

export type CostMap = Partial<Record<ResourceId, number>>;
export type ResearchId = 'materialRecovery' | 'droneNavigation' | 'celestialCartography' | 'combatTraining' | 'fieldMedicine' | 'weatherproofing' | 'steamDefense' | 'fieldMaintenance';
export type EndgameObjectiveId = 'observatory' | 'dockGarden' | 'signalRelay';

export interface UpgradeDef {
  id: string;
  category: UpgradeCategory;
  name: string;
  desc: string;
  maxLevel: number;
  costs: CostMap[];
  requiresBuild?: string | readonly string[];
  requiresUpgrade?: string;
  effectText: (lvl: number) => string;
}

export type SpecializationId = 'artisan' | 'airshipMagnate' | 'automataEngineer';

export interface SpecializationDef {
  id: SpecializationId;
  name: string;
  icon: string;
  tagline: string;
  bonuses: string[];
}

export interface AirshipRoute {
  id: string;
  name: string;
  duration: number; // segundos base
  minPhase?: number;
  minReputation?: number;
  desc: string;
  cost: CostMap;
  researchedCost?: { research: ResearchId; overrides: CostMap };
  rewards: CostMap;
  risky?: { failure: number; bonus: CostMap };
}

export interface PhaseInfo {
  phase: number;
  title: string;
  desc: string;
}

export interface IslandDef {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  topColor: string;
  edgeColor: string;
  cliffColor: string;
  unlocked: (state: GameState) => boolean;
}

export interface BlueprintDef {
  id: string;
  name: string;
  desc: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isBridge?: boolean;
  cost: CostMap;
  onComplete?: () => void;
}

export type NodeType = 'tree' | 'rock' | 'iron' | 'ether' | 'skyOre' | 'etherFiber';

export interface ResourceNode {
  id: string;
  type: NodeType;
  islandId: string;
  x: number;
  y: number;
  name: string;
  resource: ResourceId;
  hp: number;
  maxHp: number;
  reqPower: number;
  radius: number;
  mat: 'wood' | 'stone' | 'iron' | 'ether';
  respawnTime: number;
  respawnTimer: number;
  depleted: boolean;
  hitAnim: number;
  sweetSpotTimer: number;
  sweetSpotDuration: number;
}

export interface DropItem {
  seed?: number;
  recoverable?: boolean;
  resource: ResourceId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

export type DroneKind = 'lumber' | 'miner' | 'iron' | 'crystal';
export type DroneModuleId = 'cargo' | 'speed' | 'magnet';
export type DroneMode = 'standard' | 'express' | 'distributed';
export type DroneSurveyId = 'dock' | 'hill' | 'crystal';
export type DroneSupport = 'sentinel' | 'repair' | 'shield';
export type DroneTechnology = 1 | 2 | 3;

export interface DroneLoadout {
  owned: DroneModuleId[];
  equipped: DroneModuleId[];
  mode: DroneMode;
  support?: DroneSupport;
}

export interface DroneFleetState {
  technology: DroneTechnology;
  categories: Record<DroneKind, DroneLoadout>;
  explorer: {
    owned: boolean;
    active: DroneSurveyId | null;
    elapsed: number;
    discoveries: Partial<Record<DroneSurveyId, 'found' | 'claimed'>>;
  };
}

export type DroneState = 'seek' | 'move' | 'harvest' | 'return';

export interface DroneEntity {
  kind: DroneKind;
  slot?: number;
  x: number;
  y: number;
  state: DroneState;
  targetNode: ResourceNode | null;
  cargo: ResourceId[];
  workTimer: number;
  bobPhase: number;
  disabledFor?: number;
}

export interface Contract {
  id: string;
  title: string;
  req: CostMap;
  hunt?: { kind: EnemyKind; required: number; baseline: number };
  defense?: { structure: WatchedMachine; baseline: number; invasion?: boolean };
  exploration?: { site: string; baseline: number };
  expedition?: { route: string; baseline: number };
  coins: number;
  blueprints: number;
}

export interface MachineState {
  progress: number;
  paused?: boolean;
  batchRemaining?: number;
  stockTarget?: number;
  disabledFor?: number;
}

export interface BuildProgress {
  built: boolean;
  paid: CostMap;
}

export interface RiskyFlight {
  hazard: 'storm' | 'flock';
  failed: boolean;
  escorted: boolean;
  cargo: CostMap;
}

export interface AirshipState {
  activeRouteId: string | null;
  elapsed: number;
  duration: number;
  completed: boolean;
  risky?: RiskyFlight;
  queue?: AirshipOrder[];
  warehouse?: AirshipWarehouse;
  turnaround?: number;
}

export interface AirshipOrder {
  routeId: string;
  duration: number;
  cargo: CostMap;
  risky: boolean;
  escorted: boolean;
}

export interface AirshipWarehouse {
  resources: CostMap;
  successful: Record<string, number>;
  recovered: number;
}

export interface GameStats {
  totalHarvested: number;
  criticalHits: number;
  coinsEarned: number;
}

export interface GameState {
  phase: number;
  worldSeed?: number;
  worldLayout: 1 | 2 | 3 | 4;
  cycle: number;
  tutorialStep?: TutorialStep;
  storage: Record<ResourceId, number>;
  upgrades: Record<string, number>;
  research: Record<ResearchId, boolean>;
  combat: CombatProgress;
  defense: DefenseProgress;
  merchant: MerchantProgress;
  endgame: {
    progress: Record<EndgameObjectiveId, number>;
    tracked: EndgameObjectiveId | null;
  };
  specialization: SpecializationId | null;
  builds: Record<string, BuildProgress>;
  trackedBuildId: string | null;
  machines: Record<string, MachineState>;
  droneFarmsPaused: boolean;
  droneFleet: DroneFleetState;
  surplusReserves: CostMap;
  airship: AirshipState;
  contracts: Contract[];
  stats: GameStats;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  tilt: number;
  walkDistance: number;
  swingTimer: number;
  heldTool: 'axe' | 'pickaxe';
  swingDuration: number;
  swingAngleStart: number;
  swingAngleEnd: number;
  cooldownTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  hurt?: { remaining: number; angle: number };
  backpack: ResourceId[];
  appearance?: PlayerAppearance;
  moveTarget: { x: number; y: number; range?: number; autoHitNode?: ResourceNode } | null;
  /** Recurso atingido no golpe atual; usado somente pelo indicador visual. */
  attackTarget?: ResourceNode | null;
}

export interface DerivedStats {
  maxBackpack: number;
  toolPower: number;
  swingSpeedMult: number;
  reachRadius: number;
  swingArc: number;
  sweetSpotWindow: number;
  critMult: number;
  gatheringDepletionBonus: number;
  magnetRadius: number;
  moveSpeed: number;
  dashCooldown: number;
  stationSpeedMult: number;
  doubleYieldChance: number;
  merchantMult: number;
  airshipSpeedMult: number;
  airshipRewardMult: number;
  droneSpeedMult: number;
  droneCap: number;
}

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

export interface SavePayload {
  version: number;
  timestamp: number;
  state: GameState;
  playerPos: { x: number; y: number };
  audio: AudioSettings;
}
