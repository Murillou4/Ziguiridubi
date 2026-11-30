import { ENEMIES, ENEMY_KINDS, FAINT_DROP_LIMIT } from '../config/combat.ts';
import type { EnemyKind } from '../config/combat.ts';
import { ENEMY_DUELS } from '../config/enemy-attacks.ts';
import type { EnemyAttackDefinition } from '../config/enemy-attacks.ts';
import { attackContains, clipCharge } from './enemy-attack-area.ts';
import type { EnemyAttack, EnemyAttackArea } from './enemy-attack-area.ts';
import { DRONE_SUPPORT } from '../config/droneFleet.ts';
import { LEGENDARY_UPGRADE_IDS } from '../config/legendaryUpgrades.ts';
import { BLUEPRINTS_DEF, WAREHOUSE_POSITION } from '../config/buildings.ts';
import { distance, inDefenseArea } from './defense-areas.ts';
import type { EquipmentTarget, Position } from './defense-areas.ts';
import { attackDamage, maxHealth } from '../domain/Combat.ts';
import type { RecoveryItem } from '../domain/Combat.ts';
import type { DroneEntity, GameState, MachineState, PlayerState, ResourceId } from '../domain/types.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { GatheringSystem } from './GatheringSystem.ts';
import type { DroneSystem } from './DroneSystem.ts';
import type { WorldSystem } from './WorldSystem.ts';

type EnemyState = 'idle' | 'pursue' | 'attack' | 'charge' | 'flee' | 'return';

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
  retreated?: boolean;
  strike?: number;
  impactArea?: EnemyAttackArea;
  sabotageCooldown?: number;
  target?: Target;
  stolen?: ResourceId;
  objective?: string;
}

interface Target extends Position {
  player?: true;
  drone?: DroneEntity;
  machine?: MachineState;
  machineId?: string;
}

const MACHINES = BLUEPRINTS_DEF.filter(bp => ['sawmill', 'furnace', 'gearWorkshop'].includes(bp.id));
const SAFE_RADIUS = 92;
const LEASH = 225;
const SUPPORT_RADIUS = 124;
const CHARGE_SPEED = 880;
const ESCAPE_TURNS = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];

export class CombatSystem {
  readonly enemies: EnemyEntity[] = [];
  private readonly cooldowns = new Map<EnemyKind, number>();
  private readonly supportCooldowns = new Map<DroneEntity, number>();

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

  pickAt(x: number, y: number): EnemyEntity | undefined {
    return this.enemies.find(enemy =>
      Math.hypot(x - enemy.x, y - (enemy.y - 12)) <= ENEMIES[enemy.kind].radius + 8);
  }

  swing(state: GameState, player: PlayerState, reach: number, arc: number, specific?: EnemyEntity): boolean {
    let connected = false;
    for (const enemy of [...this.enemies]) {
      if (specific && specific !== enemy) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const range = Math.hypot(dx, dy);
      if (range > reach + ENEMIES[enemy.kind].radius) continue;
      const angle = Math.atan2(dy, dx) - player.facing;
      if (range >= 38 && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > arc * 0.72) continue;
      this.hitEnemy(state, enemy, player, attackDamage(state), true);
      connected = true;
    }
    return connected;
  }

  update(state: GameState, player: PlayerState, dt: number, night: boolean, dodging: boolean, stormInteractive = true): void {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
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
      if (kind === 'stormSpark' || kind === 'raider') continue;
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
      if (!this.supportCooldowns.has(drone)) this.runSupport(state, drone, machines, stormInteractive);
    }

    for (const enemy of [...this.enemies]) {
      if ((enemy.kind === 'stormSpark' || enemy.kind === 'raider') && !stormInteractive) continue;
      const def = ENEMIES[enemy.kind];
      enemy.hit = Math.max(0, enemy.hit - dt);
      if (enemy.strike) enemy.strike = Math.max(0, enemy.strike - dt);
      if (!enemy.strike) delete enemy.impactArea;
      if (enemy.sabotageCooldown) enemy.sabotageCooldown = Math.max(0, enemy.sabotageCooldown - dt);
      enemy.timer = Math.max(0, enemy.timer - dt);
      this.updateRecoil(state, enemy, dt);
      if (enemy.state === 'flee') {
        if (enemy.timer > 0 && distance(enemy, enemy.home) < LEASH &&
            this.runAway(state, enemy, enemy.target ?? player, def.speed * 1.38 * dt)) continue;
        if (enemy.target?.player) {
          enemy.state = 'idle';
          enemy.timer = .30;
          continue;
        }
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
      const radius = def.boss ? 205 : 176;
      const playerInRange = distance(player, enemy) < radius && this.canAttackPlayer(player, enemy);
      const storm = enemy.kind === 'stormSpark';
      const equipment = (storm || enemy.kind === 'raider') ? machines.find(item => item.machineId === enemy.objective)
        : enemy.kind === 'gremlin' ? this.pickEquipment(enemy, machines) : undefined;
      const target: Target | undefined =
        playerInRange && (!storm || !inDefenseArea(state, 'crystalLantern', player)) &&
        (!equipment || enemy.target?.player || distance(player, enemy) < (storm ? 59 : 77))
          ? { x: player.x, y: player.y, player: true }
          : equipment;
      if (storm && target && inDefenseArea(state, 'crystalLantern', target) && distance(enemy, target) < 82) {
        enemy.state = 'idle';
        this.move(state, enemy, target, -def.speed * dt);
        continue;
      }
      if (!target || distance(enemy, enemy.home) > LEASH) {
        enemy.state = 'idle';
        delete enemy.target;
        this.move(state, enemy, enemy.home, def.speed * dt);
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
          if (range > definition.triggerRange) continue;
          const area = this.aimAttack(state, enemy, target, definition);
          if (area.shape.kind === 'line' && !attackContains(area, target)) continue;
          const followUp = enraged && area.shape.kind === 'line' ? duel.followUp : undefined;
          this.beginAttack(enemy, { area, definition, followUp });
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
      this.move(state, enemy, target, (target.player ? duel.speed : def.speed) * dt);
    }
  }

  private updateCrow(state: GameState, enemy: EnemyEntity, dt: number): void {
    const def = ENEMIES.crow;
    const drop = this.gathering.drops.find(item => item.z === 0 && item.age > 0.25 &&
      !item.recoverable && distance(item, enemy.home) < LEASH && distance(item, enemy) < 145);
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
      .filter(item => distance(enemy.home, item) < LEASH && distance(enemy, item) < 151)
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
    return clipCharge({ origin, angle, shape: aimedShape }, (x, y) => this.canChargeTo(state, enemy, x, y));
  }

  private canChargeTo(state: GameState, enemy: EnemyEntity, x: number, y: number): boolean {
    return Math.hypot(x - enemy.home.x, y - enemy.home.y) < LEASH && this.world.isPointWalkable(state, x, y);
  }

  private beginAttack(enemy: EnemyEntity, attack: EnemyAttack): void {
    enemy.attack = attack;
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
    enemy.impactArea = area;
    if (attackContains(area, player)) this.damagePlayer(state, player, enemy, area.origin, definition.damageScale, dodging);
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
      this.damagePlayer(state, player, enemy, slice.origin, attack.followUp ? .75 : definition.damageScale, dodging);
    }
    enemy.x = origin.x + Math.cos(angle) * progress;
    enemy.y = origin.y + Math.sin(angle) * progress;
    enemy.chargeProgress = progress;
    if (travelled < intended || progress >= shape.length - .001) this.recoverFromAttack(state, player, enemy);
  }

  private recoverFromAttack(state: GameState, player: PlayerState, enemy: EnemyEntity): void {
    const { definition, followUp } = enemy.attack!;
    delete enemy.attack;
    delete enemy.chargeProgress;
    delete enemy.chargeContact;
    if (followUp && this.canAttackPlayer(player, enemy) && distance(enemy, player) <= followUp.triggerRange) {
      this.beginAttack(enemy, { definition: followUp, area: this.aimAttack(state, enemy, player, followUp) });
      return;
    }
    enemy.state = 'idle';
    enemy.timer = definition.recovery;
  }

  private canAttackPlayer(player: Position, enemy: EnemyEntity): boolean {
    return distance(player, enemy.home) < LEASH && distance(player, WAREHOUSE_POSITION) >= SAFE_RADIUS;
  }

  private damagePlayer(
    state: GameState, player: PlayerState, enemy: EnemyEntity, origin: Position, scale: number, dodging: boolean
  ): void {
    if (dodging || player.dashTimer > 0 || player.invulnTimer > 0 || !this.canAttackPlayer(player, enemy)) return;
    if (enemy.kind === 'stormSpark' && inDefenseArea(state, 'crystalLantern', player)) return;
    const shield = this.findShield(state, player);
    const damage = Math.round(ENEMIES[enemy.kind].damage * scale);
    const inflicted = shield ? Math.ceil(damage / 2) : damage;
    state.combat.health = Math.max(0, state.combat.health - inflicted);
    player.invulnTimer = 0.78;
    player.moveTarget = null;
    this.impact(player, inflicted, '#ff8f81', 'hurt');
    if (shield) this.spendShield(shield);
    if (state.combat.health === 0) this.faint(state, player);
    else {
      const angle = Math.atan2(player.y - origin.y, player.x - origin.x);
      player.vx = Math.cos(angle) * 245;
      player.vy = Math.sin(angle) * 245;
      this.events.emit('ui:hud');
      this.events.emit('save:request', { silent: true });
    }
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
    const count = Math.min(FAINT_DROP_LIMIT, Math.ceil(player.backpack.length / 4));
    for (const resource of player.backpack.splice(0, count)) this.drop(resource, player);
    Object.assign(player, WAREHOUSE_POSITION, {
      y: WAREHOUSE_POSITION.y + 36, vx: 0, vy: 0, dashTimer: 0, swingTimer: 0, attackTarget: null, invulnTimer: 1.75
    });
    state.combat.health = maxHealth(state);
    this.events.emit('combat:fainted', { x: player.x, y: player.y });
    this.events.emit('ui:hud');
    this.events.emit('ui:toast', { message: count ? `Você desmaiou. Recupere ${count} item(ns) no local da queda.` : 'Você desmaiou e se recuperou no armazém.' });
    this.events.emit('save:request', { silent: true });
  }

  private hitEnemy(state: GameState, enemy: EnemyEntity, source: Position, damage: number, playerHit: boolean): void {
    enemy.health = Math.max(0, enemy.health - damage);
    enemy.hit = 0.12;
    this.impact(enemy, damage, '#f6d88b', 'hit');
    this.releaseStolen(enemy);
    if (enemy.health === 0) {
      const def = ENEMIES[enemy.kind];
      if (playerHit) state.combat.defeats[enemy.kind] = (state.combat.defeats[enemy.kind] ?? 0) + 1;
      for (let i = 0; i < def.lootCount; i++) this.drop(def.loot, enemy);
      this.cooldowns.set(enemy.kind, def.cooldown);
      this.remove(enemy);
      if (enemy.kind === 'stormSpark' || enemy.kind === 'raider') return;
      this.events.emit('ui:toast', { message: `${def.name} derrotado(a).` });
      this.events.emit('save:request', { silent: true });
      return;
    }
    const gremlinRetreat = enemy.kind === 'gremlin' && playerHit && !enemy.retreated &&
      enemy.health <= ENEMIES.gremlin.health / 3;
    if (enemy.kind === 'crow' || (enemy.kind === 'gremlin' && !playerHit) || gremlinRetreat) {
      enemy.state = 'flee';
      enemy.timer = gremlinRetreat ? .48 : 1.25;
      enemy.target = { x: source.x, y: source.y, player: gremlinRetreat ? true : undefined };
      if (gremlinRetreat) enemy.retreated = true;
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

  private impact(position: Position, damage: number, color: string, kind: 'hit' | 'hurt'): void {
    this.events.emit('sound:combat', { kind });
    this.events.emit('fx:burst', { x: position.x, y: position.y - 11, color, count: 9 });
    this.events.emit('fx:floatingText', { x: position.x, y: position.y - 31, text: `−${damage}`, color });
  }

  private releaseStolen(enemy: EnemyEntity): void {
    if (!enemy.stolen) return;
    this.drop(enemy.stolen, enemy);
    delete enemy.stolen;
  }

  private remove(enemy: EnemyEntity): void {
    this.releaseStolen(enemy);
    this.enemies.splice(this.enemies.indexOf(enemy), 1);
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
