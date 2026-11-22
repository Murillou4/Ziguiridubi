import { getBuildCenter } from '../config/buildings.ts';
import { DEFENSE_RADIUS } from '../config/defense.ts';
import type { GameState, DroneEntity, MachineState } from '../domain/types.ts';

export type Position = { x: number; y: number };
export type EquipmentTarget = Position & (
  { drone: DroneEntity; machine?: never; machineId?: never }
  | { drone?: never; machine: MachineState; machineId: string }
);

const centers = {
  crystalLantern: getBuildCenter('crystalLantern'),
  lightningRod: getBuildCenter('lightningRod'),
  steamTower: getBuildCenter('steamTower'),
  repairPost: getBuildCenter('repairPost')
};

export const defenseCenter = (id: keyof typeof centers): Position => centers[id];
export const distance = (a: Position, b: Position): number => Math.hypot(a.x - b.x, a.y - b.y);

export function inDefenseArea(state: GameState, id: keyof typeof centers, position: Position): boolean {
  return Boolean(state.builds[id]?.built && distance(centers[id], position) <= DEFENSE_RADIUS[id]);
}
