import {
  ENEMIES, ENEMY_KINDS, FAINT_DROP_LIMIT, GOLEM_FRAGMENT_RADIUS, GOLEM_FRAGMENT_SECONDS, GOLEM_REBUILD_SECONDS,
  PLAYER_HURT_DURATION
} from '../config/combat.ts';
import type { EnemyKind } from '../config/combat.ts';
import { ENEMY_DUELS } from '../config/enemy-attacks.ts';
import type { EnemyAttackDefinition } from '../config/enemy-attacks.ts';
import { attackContains, clipCharge, ENEMY_IMPACT_SECONDS } from './enemy-attack-area.ts';
import type { EnemyAttack, EnemyAttackArea } from './enemy-attack-area.ts';
import { DRONE_SUPPORT } from '../config/droneFleet.ts';
import { LEGENDARY_UPGRADE_IDS } from '../config/legendaryUpgrades.ts';
import { BLUEPRINTS_DEF, WAREHOUSE_POSITION } from '../config/buildings.ts';
import { findPlayerRoute, isPlayerLineClear } from './player-navigation.ts';
import { distance, inDefenseArea } from './defense-areas.ts';
import type { EquipmentTarget, Position } from './defense-areas.ts';
import { attackDamage, maxHealth } from '../domain/Combat.ts';
import type { CombatLoot, PlayerDamageFeedback, RecoveryItem } from '../domain/Combat.ts';
import type { DroneEntity, GameState, MachineState, PlayerState, ResourceId } from '../domain/types.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GatheringSystem } from './GatheringSystem.ts';
import type { DroneSystem } from './DroneSystem.ts';
import type { WorldSystem } from './WorldSystem.ts';

type EnemyState = 'idle' | 'pursue' | 'attack' | 'charge' | 'flee' | 'return' | 'reset';

export interface EnemyEntity extends Position {
  kind: EnemyKind;
  home: Position;
  health: number;
  maxHealth?: number;
  state: EnemyState;
  timer: number;
  hit: number;
  facing: number;
  recoil?: Position;
  attack?: EnemyAttack;
  lastAttack?: EnemyAttackDefinition;
  chargeProgress?: number;
  chargeContact?: boolean;
  strike?: number;
  impact?: { area: EnemyAttackArea; remaining: number };
  sabotageCooldown?: number;
  target?: Target;
  stolen?: ResourceId;
  objective?: string;
  engaged?: true;
  disengagedFor?: number;
  summonedMinis?: true;
  rubble?: GolemRubble;
}

export interface GolemFragment extends Position {
  broken: boolean;
}

interface GolemRubble {
  fragments: GolemFragment[];
  elapsed: number;
  rebuilding: boolean;
}

export type CombatTarget = EnemyEntity | GolemFragment;

interface Target extends Position {
  player?: true;
  drone?: DroneEntity;
  machine?: MachineState;
  machineId?: string;
}

const MACHINES = BLUEPRINTS_DEF.filter(bp => ['sawmill', 'furnace', 'gearWorkshop'].includes(bp.id));
const SAFE_RADIUS = 92;
const BASE_RECOVERY_WAIT = 3;
const BASE_RECOVERY_PER_SECOND = 5;
const ENEMY_RECOVERY_WAIT = 5;
const LOCAL_RANGE = 225;
const DUEL_RANGES = {
  regular: { sight: 480, leash: 650 },
  boss: { sight: 560, leash: 760 },
  event: { sight: 390, leash: 500 }
};
const SUPPORT_RADIUS = 124;
const CHARGE_SPEED = 880;
const GOLEM_SPAWN_ANGLES = [Math.PI / 4, Math.PI * .75, Math.PI * 1.25, Math.PI * 1.75, 0, Math.PI / 2, Math.PI, Math.PI * 1.5];
const ESCAPE_TURNS = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];

export class CombatSystem {
  readonly enemies: EnemyEntity[] = [];
  private readonly cooldowns = new Map<EnemyKind, number>();
  private readonly supportCooldowns = new Map<DroneEntity, number>();
  private readonly routes = new WeakMap<EnemyEntity, { target: Position; waypoints: Position[]; retryAt: number; pursuing: boolean }>();
  private elapsed = 0;
  private baseRecoveryWait = BASE_RECOVERY_WAIT;
  private healedInBase = false;

  constructor(
    private readonly events: EventBus,
    private readonly world: WorldSystem,
    private readonly gathering: GatheringSystem,
    private readonly drones: DroneSystem
  ) {}

  spawnStormSpark(state: GameState, position: Position, objective: string, kind: 'stormSpark' | 'raider' = 'stormSpark'): boolean {
    if (!this.world.isPointWalkable(state, position.x, position.y)) return false;
    const maxHealth = ENEMIES[kind].health + (kind === 'raider' ? Math.min(5, state.cycle) * 5 : 0);
    this.enemies.push({
      kind, home: { ...position }, ...position,
      health: maxHealth, maxHealth, state: 'idle', timer: 0, hit: 0, facing: 1, objective
    });
    return true;
  }

  clearStormSparks(): void {
    for (const enemy of [...this.enemies]) {
      if (enemy.kind === 'stormSpark' || enemy.kind === 'raider') this.remove(enemy);
    }
  }

  attackThreat(state: GameState, enemy: EnemyEntity, source: Position, damage: number): void {
    if (this.enemies.includes(enemy)) this.hitEnemy(state, enemy, source, damage, false);
  }

  getEquipment(state: GameState): EquipmentTarget[] {
    return [...this.getMachines(state), ...this.drones.drones.map(drone => ({ x: drone.x, y: drone.y, drone }))];
  }

  findShield(state: GameState, position: Position): DroneEntity | undefined {
    return this.getSupports(state).find(drone => state.droneFleet.categories[drone.kind].support === 'shield' &&
      distance(drone, position) <= SUPPORT_RADIUS && !this.supportCooldowns.has(drone));
  }

  spendShield(drone: DroneEntity): void {
    this.supportCooldowns.set(drone, 4);
  }

  disableEquipment(target: EquipmentTarget, seconds: number, wear = 9): void {
    const equipment = target.drone ?? target.machine;
    if (equipment.disabledFor) return;
    equipment.disabledFor = seconds;
    this.events.emit('equipment:disabled', { target, wear });
  }

  reset(state: GameState): void {
    this.enemies.length = 0;
    this.elapsed = 0;
    this.baseRecoveryWait = BASE_RECOVERY_WAIT;
    this.healedInBase = false;
    this.cooldowns.clear();
    this.supportCooldowns.clear();
    for (const item of state.combat.recovery) {
      const position = this.world.isPointWalkable(state, item.x, item.y) ? item : WAREHOUSE_POSITION;
      this.drop(item.resource, position);
    }
  }

  recoverySnapshot(): RecoveryItem[] {
    const items = this.gathering.drops.filter(drop => drop.recoverable).map(({ resource, x, y }) => ({ resource, x, y }));
    for (const enemy of this.enemies) {
      if (enemy.stolen) items.push({ resource: enemy.stolen, x: enemy.x, y: enemy.y });
    }
    return items;
  }

  pickAt(x: number, y: number): CombatTarget | undefined {
    return this.pickFragmentAt(x, y) ?? this.enemies.find(enemy => !enemy.rubble &&
      Math.hypot(x - enemy.x, y - (enemy.y - 12)) <= ENEMIES[enemy.kind].radius + 8);
  }

  private pickFragmentAt(x: number, y: number): GolemFragment | undefined {
    const rubble = this.enemies.find(enemy => enemy.kind === 'golem')?.rubble;
    if (!rubble || rubble.rebuilding) return undefined;
    return rubble.fragments.find(fragment => !fragment.broken && Math.hypot(x - fragment.x, y - fragment.y + 4) <= GOLEM_FRAGMENT_RADIUS + 5);
  }

  swing(state: GameState, player: PlayerState, reach: number, arc: number, specific?: CombatTarget): boolean {
    let connected = false;
    if (!specific || !('kind' in specific)) {
      connected = this.breakGolemFragment(state, player, reach, arc, specific);
      if (specific) return connected;
    }
    for (const enemy of [...this.enemies]) {
      if ((specific && specific !== enemy) || enemy.rubble || !this.enemies.includes(enemy)) continue;
      if (!this.inSwing(player, enemy, reach + ENEMIES[enemy.kind].radius, arc)) continue;
      this.hitEnemy(state, enemy, player, attackDamage(state), true);
      connected = true;
    }
    return connected;
  }

  private inSwing(player: PlayerState, target: Position, reach: number, arc: number): boolean {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const range = Math.hypot(dx, dy);
    if (range > reach) return false;
    const angle = Math.atan2(dy, dx) - player.facing;
    return range < 38 || Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) <= arc * .72;
  }

  update(state: GameState, player: PlayerState, dt: number, night: boolean, dodging: boolean, interactive = true): void {
    this.elapsed += dt;
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hurt && (player.hurt.remaining -= dt) <= 0) delete player.hurt;
    if (interactive) this.updateBaseRecovery(state, player, dt);
    if (state.tutorialStep && state.tutorialStep !== 'done') return;

    for (const [kind, timer] of this.cooldowns) {
      if (timer <= dt) this.cooldowns.delete(kind);
      else this.cooldowns.set(kind, timer - dt);
    }
    for (const [drone, timer] of this.supportCooldowns) {
      if (timer <= dt || !this.drones.drones.includes(drone)) this.supportCooldowns.delete(drone);
      else this.supportCooldowns.set(drone, timer - dt);
    }

    const machines = this.getMachines(state);
    for (const kind of ENEMY_KINDS) {
      if (kind === 'stormSpark' || kind === 'raider' || kind === 'miniGolem') continue;
      const def = ENEMIES[kind];
      const available = (!def.night || night) && (!def.after || Boolean(state.combat.defeats[def.after])) &&
        this.world.islands.some(island => island.id === def.island && island.unlocked(state)) &&
        (kind !== 'gremlin' || machines.length > 0 || this.drones.drones.length > 0);
      const current = this.enemies.find(enemy => enemy.kind === kind);
      if (!available && current) this.remove(current);
      if (!available || current || this.cooldowns.has(kind)) continue;
      const home = kind === 'gremlin' ? machines[0] ?? this.drones.drones[0] : def;
      // Keep a gremlin tied to its initial equipment area, even if the drone moves.
      const anchor = { x: home.x, y: home.y - (kind === 'gremlin' ? 48 : 0) };
      const position = this.world.isPointWalkable(state, anchor.x, anchor.y) ? anchor : { x: def.x, y: def.y };
      this.enemies.push({ kind, home: position, ...position, health: def.health, state: 'idle', timer: 0, hit: 0, facing: 1 });
    }

    for (const drone of this.getSupports(state)) {
      if (!this.supportCooldowns.has(drone)) this.runSupport(state, drone, machines, interactive);
    }

    for (const enemy of [...this.enemies]) {
      if (!this.enemies.includes(enemy)) continue;
      if (enemy.rubble) {
        this.updateGolemRubble(enemy, dt);
        continue;
      }
      const eventEnemy = enemy.kind === 'stormSpark' || enemy.kind === 'raider';
      if (eventEnemy && !interactive) continue;
      const def = ENEMIES[enemy.kind];
      enemy.hit = Math.max(0, enemy.hit - dt);
      if (enemy.strike) enemy.strike = Math.max(0, enemy.strike - dt);
      if (enemy.impact) {
        enemy.impact.remaining -= dt;
        if (enemy.impact.remaining <= 0) delete enemy.impact;
      }
      if (enemy.sabotageCooldown) enemy.sabotageCooldown = Math.max(0, enemy.sabotageCooldown - dt);
      enemy.timer = Math.max(0, enemy.timer - dt);
      this.updateRecoil(state, enemy, dt);
      const storm = enemy.kind === 'stormSpark';
      const trackingPlayer = enemy.target?.player === true;
      const sight = trackingPlayer ? this.duelRange(enemy).sight : def.boss ? 205 : 176;
      const playerInRange = distance(player, enemy) < sight && this.canAttackPlayer(player, enemy) &&
        (trackingPlayer || distance(player, enemy.home) < LOCAL_RANGE) &&
        (!storm || !inDefenseArea(state, 'crystalLantern', player));
      if (enemy.engaged && this.updateEnemyRecovery(state, enemy, dt, playerInRange, eventEnemy)) continue;
      if (enemy.state === 'flee') {
        if (enemy.timer > 0 && distance(enemy, enemy.home) < LOCAL_RANGE &&
            this.runAway(state, enemy, enemy.target ?? player, def.speed * 1.38 * dt)) continue;
        this.releaseStolen(enemy);
        enemy.state = 'return';
        enemy.timer = 1.4;
        delete enemy.target;
        continue;
      }
      if (enemy.state === 'return') {
        if (enemy.timer > 0) continue;
        enemy.facing = Math.sign(enemy.home.x - enemy.x) || enemy.facing;
        this.move(state, enemy, enemy.home, def.speed * 0.65 * dt);
        if (distance(enemy, enemy.home) < 1) enemy.state = 'idle';
        continue;
      }
      if (enemy.kind === 'crow') {
        this.updateCrow(state, enemy, dt);
        continue;
      }
      if (enemy.state === 'charge') {
        this.advanceCharge(state, player, enemy, dt, dodging);
        continue;
      }
      if (enemy.state === 'attack') {
        if (enemy.timer > 0) continue;
        if (enemy.attack) this.strikePlayer(state, player, enemy, dodging);
        else {
          this.finishSabotage(state, enemy);
          enemy.strike = .22;
          enemy.state = 'idle';
          enemy.sabotageCooldown = 12;
        }
        continue;
      }
      const duel = ENEMY_DUELS[enemy.kind];
      const equipment = eventEnemy ? machines.find(item => item.machineId === enemy.objective)
        : enemy.kind === 'gremlin' ? this.pickEquipment(enemy, machines) : undefined;
      const target: Target | undefined =
        playerInRange &&
        (!equipment || enemy.target?.player || distance(player, enemy) < (storm ? 59 : 77))
          ? { x: player.x, y: player.y, player: true }
          : equipment;
      if (storm && target && inDefenseArea(state, 'crystalLantern', target) && distance(enemy, target) < 82) {
        enemy.state = 'idle';
        this.move(state, enemy, target, -def.speed * dt);
        continue;
      }
      if (!target || distance(enemy, enemy.home) > (target.player ? this.duelRange(enemy).leash : LOCAL_RANGE)) {
        enemy.state = 'idle';
        delete enemy.target;
        if (trackingPlayer || distance(enemy, enemy.home) > LOCAL_RANGE) {
          this.moveDuel(state, enemy, enemy.home, def.speed * dt, false);
        } else {
          this.move(state, enemy, enemy.home, def.speed * dt);
        }
        continue;
      }

      enemy.target = target;
      enemy.facing = Math.sign(target.x - enemy.x) || enemy.facing;
      const range = distance(enemy, target);
      if (target.player && enemy.timer === 0) {
        const enraged = def.boss && enemy.health <= def.health / 2;
        const attacks = enraged && duel.secondPhaseAttack ? [...duel.attacks, duel.secondPhaseAttack] : duel.attacks;
        const lastIndex = enemy.lastAttack ? attacks.indexOf(enemy.lastAttack) : -1;
        for (let offset = 1; offset <= attacks.length; offset++) {
          const definition = attacks[(lastIndex + offset) % attacks.length];
          if (range > definition.triggerRange || (definition.aerialImpact &&
              !this.world.isPointWalkable(state, target.x, target.y))) continue;
          const area = this.aimAttack(state, enemy, target, definition);
          if (area.shape.kind === 'line' && (area.shape.length === 0 || !attackContains(area, target))) continue;
          this.beginAttack(enemy, { area, definition });
          enemy.lastAttack = definition;
          break;
        }
        if (enemy.attack) continue;
      }

      if (range <= def.range) {
        enemy.state = 'idle';
        if (!target.player && enemy.timer === 0 && !enemy.sabotageCooldown) {
          enemy.state = 'attack';
          enemy.timer = def.windup;
          delete enemy.recoil;
        }
        continue;
      }

      enemy.state = 'pursue';
      if (target.player) this.moveDuel(state, enemy, target, duel.speed * dt, true);
      else this.move(state, enemy, target, def.speed * dt);
    }
  }

  private updateCrow(state: GameState, enemy: EnemyEntity, dt: number): void {
    const def = ENEMIES.crow;
    const drop = this.gathering.drops.find(item => item.z === 0 && item.age > 0.25 &&
      !item.recoverable && distance(item, enemy.home) < LOCAL_RANGE && distance(item, enemy) < 145);
    if (!drop) {
      enemy.state = 'idle';
      if (distance(enemy, enemy.home) > 1) enemy.facing = Math.sign(enemy.home.x - enemy.x) || enemy.facing;
      this.move(state, enemy, enemy.home, def.speed * 0.5 * dt);
      return;
    }
    enemy.state = 'pursue';
    enemy.facing = Math.sign(drop.x - enemy.x) || enemy.facing;
    this.move(state, enemy, drop, def.speed * dt);
    if (distance(enemy, drop) > def.range) return;
    this.gathering.drops.splice(this.gathering.drops.indexOf(drop), 1);
    enemy.stolen = drop.resource;
    enemy.state = 'flee';
    enemy.target = drop;
    enemy.timer = 5;
    this.events.emit('fx:floatingText', { x: enemy.x, y: enemy.y - 24, text: 'Roubou um recurso!', color: '#fef3c7' });
  }

  private getMachines(state: GameState): EquipmentTarget[] {
    return MACHINES.filter(bp => state.builds[bp.id]?.built && state.machines[bp.id])
      .map(bp => ({ x: bp.x + bp.w / 2, y: bp.y + bp.h / 2, machine: state.machines[bp.id], machineId: bp.id }));
  }

  getSupports(state: GameState): DroneEntity[] {
    const enabled = !state.droneFarmsPaused && state.research.combatTraining && state.research.droneNavigation &&
      state.builds.droneStation?.built && (state.upgrades[LEGENDARY_UPGRADE_IDS.automationCore] ?? 0) > 0;
    return enabled ? this.drones.drones.filter(drone => {
      const role = state.droneFleet.categories[drone.kind].support;
      return role && state.droneFleet.technology >= DRONE_SUPPORT[role].technology && !drone.disabledFor;
    }) : [];
  }

  private pickEquipment(enemy: EnemyEntity, machines: Target[]): Target | undefined {
    const drones = this.drones.drones.filter(drone => !drone.disabledFor)
      .map(drone => ({ x: drone.x, y: drone.y, drone }));
    return [...drones, ...machines.filter(item => !item.machine?.disabledFor)]
      .filter(item => distance(enemy.home, item) < LOCAL_RANGE && distance(enemy, item) < 151)
      .sort((a, b) => distance(enemy, a) - distance(enemy, b))[0];
  }

  private aimAttack(
    state: GameState, enemy: EnemyEntity, target: Position, definition: EnemyAttackDefinition
  ): EnemyAttackArea {
    const origin = { x: enemy.x, y: enemy.y };
    const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
    const { shape } = definition;
    const aimedShape = shape.kind === 'line' && shape.charge
      ? { ...shape, length: Math.min(shape.length, Math.max(48, distance(origin, target) + 24)) }
      : shape;
    return clipCharge({ origin: definition.aerialImpact ? { x: target.x, y: target.y } : origin, angle, shape: aimedShape }, (x, y) => this.canChargeTo(state, enemy, x, y));
  }

  private canChargeTo(state: GameState, enemy: EnemyEntity, x: number, y: number): boolean {
    return Math.hypot(x - enemy.home.x, y - enemy.home.y) < this.duelRange(enemy).leash &&
      this.world.isPointWalkable(state, x, y) && this.outsideSanctuary(enemy, x, y);
  }

  private beginAttack(enemy: EnemyEntity, attack: EnemyAttack): void {
    enemy.engaged = true;
    enemy.disengagedFor = 0;
    const next = attack.definition.followUp;
    const definition = ENEMIES[enemy.kind];
    const followUp = next && (!next.belowHalfHealth || enemy.health <= definition.health / 2) ? next.attack : undefined;
    enemy.attack = { ...attack, followUp };
    enemy.state = 'attack';
    enemy.timer = attack.definition.windup;
    enemy.facing = Math.sign(Math.cos(attack.area.angle)) || enemy.facing;
    delete enemy.recoil;
  }

  private strikePlayer(state: GameState, player: PlayerState, enemy: EnemyEntity, dodging: boolean): void {
    const attack = enemy.attack!;
    const { area, definition } = attack;
    enemy.strike = .22;
    if (area.shape.kind === 'line' && area.shape.charge) {
      enemy.state = 'charge';
      enemy.chargeProgress = 0;
      enemy.chargeContact = false;
      return;
    }
    enemy.impact = { area, remaining: ENEMY_IMPACT_SECONDS };
    if (definition.aerialImpact) {
      this.events.emit('fx:burst', { ...area.origin, color: '#edbc8a', count: 14 });
    }
    if (attackContains(area, player) && this.damagePlayer(state, player, enemy, area.origin, definition.damageScale, dodging)) return;
    this.recoverFromAttack(state, player, enemy);
  }

  private advanceCharge(state: GameState, player: PlayerState, enemy: EnemyEntity, dt: number, dodging: boolean): void {
    const attack = enemy.attack!;
    const { area, definition } = attack;
    const { origin, angle, shape } = area;
    if (shape.kind !== 'line') return;
    const previous = enemy.chargeProgress ?? 0;
    const intended = Math.min(shape.length - previous, CHARGE_SPEED * dt);
    const slice = clipCharge({ origin: { x: enemy.x, y: enemy.y }, angle, shape: { ...shape, length: intended } },
      (x, y) => this.canChargeTo(state, enemy, x, y));
    if (slice.shape.kind !== 'line') return;
    const travelled = slice.shape.length;
    const progress = previous + travelled;
    if (travelled > 0 && !enemy.chargeContact && attackContains(slice, player)) {
      enemy.chargeContact = true;
      if (this.damagePlayer(state, player, enemy, slice.origin, definition.damageScale, dodging)) return;
    }
    enemy.x = origin.x + Math.cos(angle) * progress;
    enemy.y = origin.y + Math.sin(angle) * progress;
    enemy.chargeProgress = progress;
    if (travelled < intended || progress >= shape.length - .001) {
      enemy.impact = { area: { ...area, shape: { ...shape, length: progress } }, remaining: ENEMY_IMPACT_SECONDS };
      this.recoverFromAttack(state, player, enemy);
    }
  }

  private recoverFromAttack(state: GameState, player: PlayerState, enemy: EnemyEntity): void {
    const { definition, followUp } = enemy.attack!;
    delete enemy.attack;
    delete enemy.chargeProgress;
    delete enemy.chargeContact;
    if (followUp && this.canAttackPlayer(player, enemy) && distance(enemy, player) <= followUp.triggerRange &&
        (!followUp.aerialImpact || this.world.isPointWalkable(state, player.x, player.y))) {
      this.beginAttack(enemy, { definition: followUp, area: this.aimAttack(state, enemy, player, followUp) });
      return;
    }
    enemy.state = 'idle';
    enemy.timer = definition.recovery;
  }

  private canAttackPlayer(player: Position, enemy: EnemyEntity): boolean {
    return distance(player, enemy.home) < this.duelRange(enemy).leash && distance(player, WAREHOUSE_POSITION) >= SAFE_RADIUS;
  }

  private updateBaseRecovery(state: GameState, player: PlayerState, dt: number): void {
    const maximum = maxHealth(state);
    if (distance(player, WAREHOUSE_POSITION) >= SAFE_RADIUS || state.combat.health >= maximum) {
      this.finishBaseRecovery();
      return;
    }
    this.baseRecoveryWait -= dt;
    while (this.baseRecoveryWait <= .000001 && state.combat.health < maximum) {
      this.baseRecoveryWait += 1;
      state.combat.health = Math.min(maximum, state.combat.health + BASE_RECOVERY_PER_SECOND);
      this.healedInBase = true;
      this.events.emit('ui:hud');
      this.events.emit('combat:playerHealed', { x: player.x, y: player.y });
    }
    if (state.combat.health >= maximum) this.finishBaseRecovery();
  }

  private finishBaseRecovery(): void {
    if (this.healedInBase) this.events.emit('save:request', { silent: true });
    this.healedInBase = false;
    this.baseRecoveryWait = BASE_RECOVERY_WAIT;
  }

  private updateEnemyRecovery(
    state: GameState, enemy: EnemyEntity, dt: number, playerInRange: boolean, eventEnemy: boolean
  ): boolean {
    if (playerInRange) {
      enemy.disengagedFor = 0;
      if (enemy.state === 'reset') enemy.state = 'idle';
      return false;
    }
    if (enemy.state === 'flee' || enemy.state === 'return') return false;
    if (eventEnemy) {
      if (enemy.attack) this.endDuel(enemy);
    } else {
      if (enemy.state !== 'reset') {
        this.endDuel(enemy);
        enemy.state = 'reset';
      }
      if (distance(enemy, enemy.home) >= 1) {
        enemy.facing = Math.sign(enemy.home.x - enemy.x) || enemy.facing;
        this.moveDuel(state, enemy, enemy.home, ENEMIES[enemy.kind].speed * dt, false);
        return true;
      }
    }
    enemy.disengagedFor = (enemy.disengagedFor ?? 0) + dt;
    if (enemy.disengagedFor >= ENEMY_RECOVERY_WAIT - .000001) {
      this.restoreEnemy(enemy);
      if (enemy.state === 'reset') enemy.state = 'idle';
    }
    return !eventEnemy;
  }

  private restoreEnemy(enemy: EnemyEntity): void {
    if (enemy.kind === 'golem') {
      this.clearMiniGolems();
      delete enemy.summonedMinis;
    }
    enemy.health = enemy.maxHealth ?? ENEMIES[enemy.kind].health;
    delete enemy.engaged;
    delete enemy.disengagedFor;
    delete enemy.lastAttack;
  }

  private endDuel(enemy: EnemyEntity): void {
    this.routes.delete(enemy);
    enemy.state = 'idle';
    enemy.timer = 0;
    delete enemy.attack;
    delete enemy.target;
    delete enemy.recoil;
    delete enemy.chargeProgress;
    delete enemy.chargeContact;
    delete enemy.impact;
    delete enemy.strike;
  }

  private damagePlayer(
    state: GameState, player: PlayerState, enemy: EnemyEntity, origin: Position, scale: number, dodging: boolean
  ): boolean {
    if (dodging || player.dashTimer > 0 || player.invulnTimer > 0 || !this.canAttackPlayer(player, enemy)) return false;
    if (enemy.kind === 'stormSpark' && inDefenseArea(state, 'crystalLantern', player)) return false;
    const shield = this.findShield(state, player);
    const damage = Math.round(ENEMIES[enemy.kind].damage * scale);
    const lost = Math.min(state.combat.health, shield ? Math.ceil(damage / 2) : damage);
    state.combat.health -= lost;
    const dx = player.x - origin.x;
    const dy = player.y - origin.y;
    const away = dx || dy ? Math.atan2(dy, dx) : enemy.attack?.area.angle ?? 0;
    const fainted = state.combat.health === 0;
    player.invulnTimer = 0.78;
    player.moveTarget = null;
    this.impact(player, lost, '#ff8f81', 'hurt', false);
    this.events.emit<PlayerDamageFeedback>('combat:playerHit', { x: player.x, y: player.y, lost, angle: away + Math.PI, fainted });
    if (shield) this.spendShield(shield);
    if (fainted) {
      this.faint(state, player);
    } else {
      player.hurt = { remaining: PLAYER_HURT_DURATION, angle: away };
      player.vx = Math.cos(away) * 245;
      player.vy = Math.sin(away) * 245;
      this.events.emit('ui:health');
      this.events.emit('save:request', { silent: true, afterFrame: true });
    }
    return fainted;
  }

  private finishSabotage(state: GameState, enemy: EnemyEntity): void {
    const target = enemy.target;
    if (!target || target.player) return;
    const position = target.drone ?? target;
    if (distance(enemy, position) > ENEMIES[enemy.kind].range + 9) return;
    if (enemy.kind === 'stormSpark' && inDefenseArea(state, 'crystalLantern', position)) return;
    const equipment = target.drone ?? target.machine;
    if (!equipment || equipment.disabledFor) return;
    const shield = this.findShield(state, position);
    if (!shield && target.drone) this.disableEquipment({ x: position.x, y: position.y, drone: target.drone }, 7);
    if (!shield && target.machine && target.machineId) {
      this.disableEquipment({ x: position.x, y: position.y, machine: target.machine, machineId: target.machineId }, 7);
    }
    this.events.emit('fx:floatingText', {
      ...position, y: position.y - 26, text: shield ? 'Protegido' : 'Desativado · 7 s', color: shield ? '#a5e8f9' : '#f7ae77'
    });
    this.events.emit('sound:combat', { kind: shield ? 'hit' : 'hurt' });
    if (shield) this.spendShield(shield);
  }

  private runSupport(state: GameState, drone: DroneEntity, machines: Target[], stormInteractive: boolean): void {
    const role = state.droneFleet.categories[drone.kind].support;
    if (role === 'sentinel') {
      const threat = this.enemies.find(enemy => (enemy.kind === 'gremlin' || (stormInteractive && (enemy.kind === 'stormSpark' || enemy.kind === 'raider'))) &&
        distance(enemy, drone) < 95 &&
        (distance(enemy, drone) < 66 || machines.some(machine => distance(enemy, machine) < 110) ||
          this.drones.drones.some(other => other !== drone && distance(enemy, other) < 75)));
      if (threat) {
        this.supportCooldowns.set(drone, 3);
        this.hitEnemy(state, threat, drone, 12, false);
      }
    } else if (role === 'repair') {
      const damagedDrone = this.drones.drones.find(target => target.disabledFor && distance(target, drone) < SUPPORT_RADIUS);
      const damagedMachine = machines.find(target => target.machine?.disabledFor && distance(target, drone) < SUPPORT_RADIUS);
      const equipment = damagedDrone ?? damagedMachine?.machine;
      if (!equipment) return;
      delete equipment.disabledFor;
      const position = damagedDrone ?? damagedMachine!;
      this.supportCooldowns.set(drone, 5);
      this.events.emit('fx:floatingText', { x: position.x, y: position.y - 20, text: 'Reparado', color: '#b9f3bd' });
    }
  }

  private faint(state: GameState, player: PlayerState): void {
    for (const enemy of [...this.enemies]) {
      if (!enemy.engaged || enemy.kind === 'miniGolem') continue;
      if (enemy.rubble) {
        this.startGolemRebuild(enemy.rubble);
        continue;
      }
      this.restoreEnemy(enemy);
      this.endDuel(enemy);
    }
    delete player.hurt;
    this.baseRecoveryWait = BASE_RECOVERY_WAIT;
    this.healedInBase = false;
    const count = Math.min(FAINT_DROP_LIMIT, Math.ceil(player.backpack.length / 4));
    for (const resource of player.backpack.splice(0, count)) this.drop(resource, player);
    Object.assign(player, WAREHOUSE_POSITION, {
      y: WAREHOUSE_POSITION.y + 36, vx: 0, vy: 0, dashTimer: 0, swingTimer: 0, attackTarget: null, invulnTimer: 1.75
    });
    state.combat.health = maxHealth(state);
    this.events.emit('combat:fainted', { x: player.x, y: player.y });
    this.events.emit('ui:hud');
    this.events.emit('ui:toast', { message: count ? `Você desmaiou. Recupere ${count} item(ns) no local da queda.` : 'Você desmaiou e se recuperou no armazém.' });
    this.events.emit('save:request', { silent: true, afterFrame: true });
  }

  private hitEnemy(state: GameState, enemy: EnemyEntity, source: Position, damage: number, playerHit: boolean): void {
    if (enemy.rubble) return;
    enemy.health = Math.max(0, enemy.health - damage);
    if (playerHit && enemy.health > 0) {
      enemy.engaged = true;
      enemy.disengagedFor = 0;
    }
    enemy.hit = 0.12;
    this.impact(enemy, damage, '#f6d88b', 'hit');
    this.releaseStolen(enemy);
    if (enemy.health === 0) {
      if (enemy.kind === 'golem') this.collapseGolem(state, enemy);
      else this.finishDefeat(state, enemy, playerHit);
      return;
    }
    if (enemy.kind === 'golem' && playerHit && !enemy.summonedMinis && enemy.health <= ENEMIES.golem.health / 2) {
      this.summonMiniGolems(state, enemy);
    }
    if (enemy.kind === 'crow' || (enemy.kind === 'gremlin' && !playerHit)) {
      enemy.state = 'flee';
      enemy.timer = 1.25;
      enemy.target = { x: source.x, y: source.y };
      delete enemy.attack;
      delete enemy.chargeProgress;
      delete enemy.chargeContact;
      return;
    }
    if (playerHit && enemy.target && !enemy.target.player && enemy.state !== 'attack') {
      enemy.target = { x: source.x, y: source.y, player: true };
    }
    if (enemy.state === 'attack' || enemy.state === 'charge') return;
    const angle = Math.atan2(enemy.y - source.y, enemy.x - source.x);
    const distance = ENEMIES[enemy.kind].boss ? 5 : 12;
    enemy.recoil = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  }

  private finishDefeat(state: GameState, enemy: EnemyEntity, playerHit: boolean): void {
    const { kind } = enemy;
    this.remove(enemy);
    if (kind === 'miniGolem') return;
    const definition = ENEMIES[kind];
    const eventEnemy = kind === 'stormSpark' || kind === 'raider';
    if (playerHit) state.combat.defeats[kind] = (state.combat.defeats[kind] ?? 0) + 1;
    if (!eventEnemy || playerHit) {
      const items = Object.entries(definition.loot)
        .filter(([, count]) => count > 0)
        .map(([resource, count]) => ({ resource: resource as ResourceId, count }));
      for (const { resource, count } of items) {
        for (let i = 0; i < count; i++) this.drop(resource, enemy);
      }
      if (items.length) this.events.emit<CombatLoot>('combat:loot', { x: enemy.x, y: enemy.y, name: definition.name, items });
    }
    if (!eventEnemy) this.cooldowns.set(kind, definition.cooldown);
    if (!eventEnemy || playerHit) this.events.emit('save:request', { silent: true });
  }

  private golemPoints(state: GameState, golem: EnemyEntity, count: number, radius: number): Position[] {
    const positions: Position[] = [];
    for (const ring of [radius, radius + 13, radius + 26]) {
      for (const angle of GOLEM_SPAWN_ANGLES) {
        const point = { x: golem.x + Math.cos(angle) * ring, y: golem.y + Math.sin(angle) * ring };
        if (!this.world.isPointWalkable(state, point.x, point.y) || positions.some(other => distance(other, point) < 24)) continue;
        positions.push(point);
        if (positions.length === count) return positions;
      }
    }
    return positions;
  }

  private summonMiniGolems(state: GameState, enemy: EnemyEntity): void {
    enemy.summonedMinis = true;
    const points = this.golemPoints(state, enemy, 2, 40);
    for (const point of points) {
      this.enemies.push({
        ...point, kind: 'miniGolem', home: enemy.home, health: ENEMIES.miniGolem.health,
        state: 'idle', timer: .32, hit: 0, facing: enemy.facing
      });
      this.events.emit('fx:burst', { ...point, color: '#dab383', count: 6 });
    }
  }

  private clearMiniGolems(): void {
    for (const mini of [...this.enemies]) {
      if (mini.kind !== 'miniGolem') continue;
      this.events.emit('fx:burst', { x: mini.x, y: mini.y - 4, color: '#a5acad', count: 7 });
      this.remove(mini);
    }
  }

  private collapseGolem(state: GameState, enemy: EnemyEntity): void {
    this.endDuel(enemy);
    enemy.engaged = true;
    this.clearMiniGolems();
    const points = this.golemPoints(state, enemy, 4, 35);
    // The island normally has space for all four stones. Keep the encounter finishable at an extreme edge.
    while (points.length < 4) points.push({ x: enemy.x, y: enemy.y });
    enemy.rubble = { fragments: points.map(point => ({ ...point, broken: false })), elapsed: 0, rebuilding: false };
    this.events.emit('fx:burst', { x: enemy.x, y: enemy.y, color: '#aeb9b7', count: 18 });
  }

  private breakGolemFragment(
    state: GameState, player: PlayerState, reach: number, arc: number, specific?: GolemFragment
  ): boolean {
    const golem = this.enemies.find(enemy => enemy.kind === 'golem' && enemy.rubble && !enemy.rubble.rebuilding);
    if (!golem?.rubble) return false;
    const { fragments } = golem.rubble;
    const fragment = specific ?? fragments
      .filter(piece => !piece.broken && this.inSwing(player, piece, reach + GOLEM_FRAGMENT_RADIUS, arc))
      .sort((a, b) => distance(player, a) - distance(player, b))[0];
    if (!fragment || fragment.broken || !fragments.includes(fragment) ||
        !this.inSwing(player, fragment, reach + GOLEM_FRAGMENT_RADIUS, arc)) return false;
    fragment.broken = true;
    this.events.emit('sound:combat', { kind: 'hit' });
    this.events.emit('fx:burst', { x: fragment.x, y: fragment.y - 4, color: '#c6ccc2', count: 8 });
    if (fragments.every(piece => piece.broken)) this.finishDefeat(state, golem, true);
    return true;
  }

  private startGolemRebuild(rubble: GolemRubble): void {
    if (rubble.rebuilding) return;
    rubble.rebuilding = true;
    rubble.elapsed = 0;
  }

  private updateGolemRubble(enemy: EnemyEntity, dt: number): void {
    const rubble = enemy.rubble!;
    rubble.elapsed += dt;
    if (!rubble.rebuilding && rubble.elapsed >= GOLEM_FRAGMENT_SECONDS - .000001) this.startGolemRebuild(rubble);
    if (rubble.rebuilding && rubble.elapsed >= GOLEM_REBUILD_SECONDS - .000001) {
      delete enemy.rubble;
      this.restoreEnemy(enemy);
      enemy.hit = 0;
    }
  }

  private updateRecoil(state: GameState, enemy: EnemyEntity, dt: number): void {
    const recoil = enemy.recoil;
    if (!recoil) return;
    const decay = Math.exp(-16 * dt);
    const x = enemy.x + recoil.x * (1 - decay);
    const y = enemy.y + recoil.y * (1 - decay);
    if (this.world.isPointWalkable(state, x, enemy.y)) enemy.x = x;
    if (this.world.isPointWalkable(state, enemy.x, y)) enemy.y = y;
    recoil.x *= decay;
    recoil.y *= decay;
    if (Math.hypot(recoil.x, recoil.y) < .3) delete enemy.recoil;
  }

  private impact(position: Position, damage: number, color: string, kind: 'hit' | 'hurt', showNumber = true): void {
    this.events.emit('sound:combat', { kind });
    this.events.emit('fx:burst', { x: position.x, y: position.y - 11, color, count: 9 });
    if (showNumber) this.events.emit('fx:floatingText', { x: position.x, y: position.y - 31, text: `−${damage}`, color });
  }

  private releaseStolen(enemy: EnemyEntity): void {
    if (!enemy.stolen) return;
    this.drop(enemy.stolen, enemy);
    delete enemy.stolen;
  }

  private remove(enemy: EnemyEntity): void {
    this.releaseStolen(enemy);
    const index = this.enemies.indexOf(enemy);
    if (index >= 0) this.enemies.splice(index, 1);
  }

  private drop(resource: ResourceId, position: Position): void {
    this.gathering.drops.push({
      resource, recoverable: true, x: position.x, y: position.y,
      z: 0, vx: 0, vy: 0, vz: 0, age: 0
    });
  }

  private runAway(state: GameState, enemy: EnemyEntity, source: Position, step: number): boolean {
    const dx = enemy.x - source.x;
    const dy = enemy.y - source.y;
    const heading = dx || dy ? Math.atan2(dy, dx) : enemy.facing > 0 ? 0 : Math.PI;
    for (const turn of ESCAPE_TURNS) {
      const x = enemy.x + Math.cos(heading + turn) * step;
      const y = enemy.y + Math.sin(heading + turn) * step;
      if (!this.world.isPointWalkable(state, x, y)) continue;
      enemy.facing = Math.sign(x - enemy.x) || enemy.facing;
      enemy.x = x;
      enemy.y = y;
      return true;
    }
    return false;
  }

  private duelRange(enemy: EnemyEntity) {
    if (ENEMIES[enemy.kind].boss) return DUEL_RANGES.boss;
    if (enemy.kind === 'stormSpark' || enemy.kind === 'raider') return DUEL_RANGES.event;
    return DUEL_RANGES.regular;
  }

  private outsideSanctuary(enemy: EnemyEntity, x: number, y: number): boolean {
    const next = Math.hypot(x - WAREHOUSE_POSITION.x, y - WAREHOUSE_POSITION.y);
    return next >= SAFE_RADIUS || next > distance(enemy, WAREHOUSE_POSITION);
  }

  private moveDuel(state: GameState, enemy: EnemyEntity, target: Position, step: number, pursuing: boolean): void {
    const leash = this.duelRange(enemy).leash;
    const canOccupy = (x: number, y: number) => this.world.isPointWalkable(state, x, y) &&
      (!pursuing || (Math.hypot(x - enemy.home.x, y - enemy.home.y) <= leash && this.outsideSanctuary(enemy, x, y)));
    const advance = (point: Position) => {
      const range = distance(enemy, point);
      if (range < .001) return true;
      const fraction = Math.min(1, step / range);
      const next = { x: enemy.x + (point.x - enemy.x) * fraction, y: enemy.y + (point.y - enemy.y) * fraction };
      if (!isPlayerLineClear(enemy, next, canOccupy)) return false;
      enemy.facing = Math.sign(next.x - enemy.x) || enemy.facing;
      Object.assign(enemy, next);
      return true;
    };
    let route = this.routes.get(enemy);
    if (route?.pursuing !== pursuing) route = undefined;
    const waypoint = route?.waypoints[0];
    if (waypoint && distance(enemy, waypoint) <= 2) route!.waypoints.shift();
    if (!route?.waypoints.length && advance(target)) return;
    if (!route || (this.elapsed >= route.retryAt &&
        (!route.waypoints.length || distance(route.target, target) > 48))) {
      route = {
        target: { ...target }, pursuing, retryAt: this.elapsed + .50,
        waypoints: findPlayerRoute(enemy, target, 1, canOccupy) ?? []
      };
      this.routes.set(enemy, route);
    }
    const next = route.waypoints[0];
    if (next && !advance(next)) route.waypoints.length = 0;
  }

  private move(state: GameState, entity: Position, target: Position, step: number): void {
    const dx = target.x - entity.x;
    const dy = target.y - entity.y;
    const range = Math.hypot(dx, dy);
    if (range < 0.001) return;
    const scale = Math.min(step, range) / range;
    const x = entity.x + dx * scale;
    const y = entity.y + dy * scale;
    if (this.world.isPointWalkable(state, x, entity.y)) entity.x = x;
    if (this.world.isPointWalkable(state, entity.x, y)) entity.y = y;
  }
}
