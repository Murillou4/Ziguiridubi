import type { DroneKind, NodeType } from '../domain/types.ts';

export const DRONES_PER_CATEGORY = 3;

export const DRONE_MODELS = {
  lumber: { name: 'Lenhadores', upgrade: 'lumberDrone', target: 'tree', spawnX: 220, spawnY: -110 },
  miner: { name: 'Extratores de pedra', upgrade: 'minerDrone', target: 'rock', spawnX: 250, spawnY: -110 },
  iron: { name: 'Mineiros de ferro', upgrade: 'ironDrone', target: 'iron', spawnX: 220, spawnY: -76 },
  crystal: { name: 'Extratores etéreos', upgrade: 'crystalDrone', target: 'ether', spawnX: 250, spawnY: -76 }
} as const satisfies Record<DroneKind, { name: string; upgrade: string; target: NodeType; spawnX: number; spawnY: number }>;

export const DRONE_KINDS = Object.keys(DRONE_MODELS) as DroneKind[];
