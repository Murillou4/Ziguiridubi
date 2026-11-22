import { DerivedStats, DroneEntity, DroneKind, DropItem, GameState, IslandDef, ResourceNode } from '../domain/types.ts';
import { EventBus } from '../core/EventBus.ts';
import { RESOURCES } from '../config/resources.ts';
import { DRONE_KINDS, DRONE_MODELS } from '../config/drones.ts';
import { WAREHOUSE_POSITION } from '../config/buildings.ts';
import { DRONE_RETURN_SPEED_BONUS } from '../config/research.ts';
import { MAGNET_RADIUS } from '../config/droneFleet.ts';
import { NODE_CONFIGS } from '../config/world.ts';
import { droneEquipmentKey, equipmentEfficiency } from '../domain/Defense.ts';
import { getDroneCount, getDroneOperationalStats } from '../domain/DroneFleet.ts';

export class DroneSystem {
  public drones: DroneEntity[] = [];

  constructor(private eventBus: EventBus) {}

  syncDrones(state: GameState): void {
    const desiredCounts = new Map(DRONE_KINDS.map(kind =>
      [kind, getDroneCount(state, kind)] as const
    ));
    const currentCounts = new Map<DroneKind, number>();

    // Preserve drones already in operation, but discard any above the purchased levels.
    this.drones = this.drones.filter(drone => {
      const count = currentCounts.get(drone.kind) ?? 0;
      if (count >= (desiredCounts.get(drone.kind) ?? 0)) return false;
      currentCounts.set(drone.kind, count + 1);
      return true;
    });

    for (const [kind, count] of desiredCounts) {
      for (let i = currentCounts.get(kind) ?? 0; i < count; i++) {
        this.drones.push(this.createDrone(kind, i));
      }
    }
  }

  private createDrone(kind: DroneKind, index: number): DroneEntity {
    const model = DRONE_MODELS[kind];
    return {
      kind,
      slot: index,
      x: model.spawnX + index * 25,
      y: model.spawnY,
      state: 'seek',
      targetNode: null,
      cargo: [],
      workTimer: 0,
      bobPhase: Math.random() * 6
    };
  }

  update(
    state: GameState,
    stats: DerivedStats,
    nodes: ResourceNode[],
    islands: IslandDef[],
    dt: number,
    drops?: DropItem[]
  ): void {
    const { x: homeX, y: homeY } = WAREHOUSE_POSITION;
    const returnSpeedMult = state.research.droneNavigation ? 1 + DRONE_RETURN_SPEED_BONUS / 100 : 1;
    const byKind: Partial<Record<DroneKind, ReturnType<typeof getDroneOperationalStats>>> = {};

    this.drones.forEach(drone => {
      if (drone.disabledFor && drone.disabledFor > dt) {
        drone.disabledFor -= dt;
        return;
      }
      delete drone.disabledFor;
      drone.bobPhase += dt * 4.5;
      const operation = byKind[drone.kind] ??= getDroneOperationalStats(state, stats, drone.kind);
      const efficiency = equipmentEfficiency(state, droneEquipmentKey(drone));
      const spd = 165 * operation.speed * efficiency;

      if (drone.state !== 'return') {
        if (state.droneFarmsPaused && drone.cargo.length === 0) {
          drone.targetNode = null;
          drone.state = 'seek';
          return;
        }
        if (!state.droneFarmsPaused && operation.magnet && drops) {
          this.collectNearbyDrops(drone, drops, operation.deliveryTarget);
        }
        // Uma troca pode reduzir a capacidade durante o voo. A carga existente segue para entrega.
        if (state.droneFarmsPaused || drone.cargo.length >= operation.deliveryTarget) {
          drone.targetNode = null;
          drone.state = 'return';
        }
      }

      if (drone.state === 'seek') {
        drone.targetNode = this.pickTarget(state, drone, nodes, islands, operation.mode === 'distributed');
        if (drone.targetNode) drone.state = 'move';
        else if (drone.cargo.length > 0) drone.state = 'return';
      } else if (drone.state === 'move') {
        const n = drone.targetNode;
        if (!n || !this.canHarvest(state, drone.kind, n, islands)) {
          drone.targetNode = null;
          drone.state = drone.cargo.length > 0 && !operation.combineLoads ? 'return' : 'seek';
          return;
        }

        const dx = n.x - drone.x;
        const dy = n.y - 16 - drone.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 14) {
          drone.state = 'harvest';
          drone.workTimer = 0.8 / operation.speed;
        } else {
          const distance = Math.min(dist, spd * dt);
          drone.x += (dx / dist) * distance;
          drone.y += (dy / dist) * distance;
        }
      } else if (drone.state === 'harvest') {
        const n = drone.targetNode;
        if (!n || !this.canHarvest(state, drone.kind, n, islands)) {
          drone.targetNode = null;
          drone.state = drone.cargo.length > 0 && !operation.combineLoads ? 'return' : 'seek';
          return;
        }

        drone.workTimer -= dt * efficiency;
        if (drone.workTimer <= 0) {
          n.hp -= 1;
          n.hitAnim = 0.6;
          drone.cargo.push(n.resource);

          this.eventBus.emit('fx:burst', {
            x: n.x,
            y: n.y,
            color: RESOURCES[n.resource].color,
            count: 5
          });

          if (n.hp <= 0) {
            n.depleted = true;
            n.respawnTimer = n.respawnTime;
          }

          if (drone.cargo.length >= operation.deliveryTarget || (n.depleted && !operation.combineLoads)) {
            drone.state = 'return';
          } else if (n.depleted) {
            drone.targetNode = null;
            drone.state = 'seek';
          } else {
            drone.workTimer = 0.8 / operation.speed;
          }
        }
      } else if (drone.state === 'return') {
        const dx = homeX - drone.x;
        const dy = homeY - 12 - drone.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 18) {
          drone.cargo.forEach(r => {
            state.storage[r] = (state.storage[r] || 0) + 1;
            state.stats.totalHarvested++;
          });

          if (drone.cargo.length > 0) {
            this.eventBus.emit('fx:floatingText', {
              x: homeX,
              y: homeY - 34,
              text: `+${drone.cargo.length}`,
              color: '#a7f3d0'
            });
          }

          drone.cargo = [];
          drone.targetNode = null;
          drone.state = 'seek';
        } else {
          const distance = Math.min(dist, spd * 1.15 * returnSpeedMult * operation.returnSpeed * dt);
          drone.x += (dx / dist) * distance;
          drone.y += (dy / dist) * distance;
        }
      }
    });
  }

  private pickTarget(state: GameState, drone: DroneEntity, nodes: ResourceNode[], islands: IslandDef[], distributed: boolean): ResourceNode | null {
    let nearest: ResourceNode | null = null;
    let unclaimed: ResourceNode | null = null;
    let bestDistance = Infinity;
    let bestUnclaimedDistance = Infinity;
    for (const node of nodes) {
      if (!this.canHarvest(state, drone.kind, node, islands)) continue;
      const distance = (node.x - drone.x) ** 2 + (node.y - 16 - drone.y) ** 2;
      if (distance < bestDistance) {
        nearest = node;
        bestDistance = distance;
      }
      if (distributed && distance < bestUnclaimedDistance && !this.drones.some(other =>
        other !== drone && other.targetNode === node && (other.state === 'move' || other.state === 'harvest'))) {
        unclaimed = node;
        bestUnclaimedDistance = distance;
      }
    }
    return unclaimed ?? nearest;
  }

  private collectNearbyDrops(drone: DroneEntity, drops: DropItem[], deliveryTarget: number): void {
    const resource = NODE_CONFIGS[DRONE_MODELS[drone.kind].target].resource;
    for (let index = drops.length - 1; index >= 0 && drone.cargo.length < deliveryTarget; index--) {
      const drop = drops[index];
      if (drop.resource !== resource || drop.age <= 0.2 || Math.hypot(drop.x - drone.x, drop.y - drone.y) > MAGNET_RADIUS) continue;
      // A mesma entidade sai dos drops antes de passar à carga de um único drone.
      drops.splice(index, 1);
      drone.cargo.push(resource);
      this.eventBus.emit('fx:burst', { x: drop.x, y: drop.y, color: RESOURCES[resource].color, count: 4 });
    }
  }

  private canHarvest(state: GameState, kind: DroneKind, node: ResourceNode, islands: IslandDef[]): boolean {
    if (node.depleted || node.type !== DRONE_MODELS[kind].target) return false;
    return islands.find(island => island.id === node.islandId)?.unlocked(state) ?? true;
  }
}
