import {
  DEFENSE_RADIUS, LIGHTNING_RADIUS, STORM_COOLDOWN_SECONDS, STORM_RECOVERY_SECONDS, STORM_WARNING_SECONDS,
  THREATS, TOWER_MAGAZINE, TOWER_RELOAD_COST, TOWER_RELOAD_SHOTS, WATCHED_MACHINES
} from '../config/defense.ts';
import type { ThreatLevel, WatchedMachine } from '../config/defense.ts';
import type { WeatherSnapshot } from '../core/RainCycle.ts';
import { invasionSpawnOffset } from '../domain/Ascension.ts';
import { countDefenses, changeWear, droneEquipmentKey, equipmentEfficiency, isDefenseAvailable } from '../domain/Defense.ts';
import type { GameState, PlayerState } from '../domain/types.ts';
import type { EventBus } from '../core/EventBus.ts';
import type { CombatSystem } from './CombatSystem.ts';
import type { InventorySystem } from './InventorySystem.ts';
import { defenseCenter, distance, inDefenseArea } from './defense-areas.ts';
import type { EquipmentTarget, Position } from './defense-areas.ts';

interface StormEvent {
  kind: 'storm' | 'invasion';
  objective: WatchedMachine;
  center: Position;
  level: ThreatLevel;
  mode: 'warning' | 'active' | 'recovery';
  remaining: number;
  duration: number;
  elapsed: number;
  sparks: number;
  strikes: number;
  breached: boolean;
  reward: number;
}

export interface StormStrike extends Position {
  remaining: number;
  redirected: boolean;
}

const EVENT_RANGE = 260;
const PRESENCE_SECONDS = 32;
const STRIKE_WARNING = 3.5;
const EQUIPMENT_RADIUS = 215;

export class StormDefenseSystem {
  event: StormEvent | null = null;
  strike: StormStrike | null = null;
  discharge: StormStrike | null = null;
  private lastStorm: number | null = null;
  private absentFor = PRESENCE_SECONDS;
  private towerCooldown = 0;
  private repairsCooldown = 0;
  private attended?: { state: GameState; player: PlayerState };

  constructor(
    private readonly combat: CombatSystem,
    private readonly inventory: InventorySystem,
    private readonly events: EventBus
  ) {
    events.on<{ target: EquipmentTarget; wear: number }>('equipment:disabled', ({ target, wear }) => {
      if (this.event?.mode === 'active' && this.event.objective === target.machineId) this.event.breached = true;
      if (this.attended && distance(this.attended.player, target) <= EVENT_RANGE) this.wear(this.attended.state, target, wear);
    });
  }

  noteActivity(): void {
    this.absentFor = 0;
  }

  reset(): void {
    this.endEvent();
    this.lastStorm = null;
    this.absentFor = PRESENCE_SECONDS;
    this.towerCooldown = 0;
    this.repairsCooldown = 0;
    this.attended = undefined;
  }

  update(state: GameState, player: PlayerState, weather: WeatherSnapshot, dt: number, interactive: boolean): void {
    state.defense.cooldown = Math.max(0, state.defense.cooldown - dt);
    this.absentFor += dt;
    this.attended = undefined;
    if (this.discharge && (this.discharge.remaining -= dt) <= 0) this.discharge = null;
    if (this.event?.mode === 'recovery') {
      this.event.remaining -= dt;
      if (this.event.remaining <= 0) this.endEvent();
    }

    const peak = weather.storm;
    if (this.event?.kind === 'storm' && this.event.mode !== 'recovery' && (!peak || peak.id !== this.lastStorm)) this.endEvent();
    if (!interactive || !isDefenseAvailable(state)) return;

    if (this.absentFor >= PRESENCE_SECONDS) {
      if (this.event?.mode === 'active') this.endEvent();
      return;
    }

    this.attended = { state, player };
    this.updateTower(state, player, dt);
    this.updateRepairs(state, player, dt);
    const forecast = peak && this.lastStorm !== peak.id && peak.startsIn <= STORM_WARNING_SECONDS &&
      peak.endsIn > STORM_WARNING_SECONDS + 8;
    if (state.phase >= 7 && !this.event) state.defense.raidSeconds = Math.min(75, state.defense.raidSeconds + dt);
    if (!this.event && state.defense.cooldown === 0 && (forecast || (state.phase >= 7 && state.defense.raidSeconds >= 75 && !peak))) {
      const machine = this.selectObjective(state, player);
      if (!machine) return;
      const level = state.phase >= 6 ? 3 : state.phase >= 4 ? 2 : 1;
      const duration = forecast ? Math.min(THREATS[level].duration, peak.endsIn - STORM_WARNING_SECONDS - 1) : 26;
      if (forecast) this.lastStorm = peak.id;
      else state.defense.raidSeconds = 0;
      this.event = {
        ...machine, kind: forecast ? 'storm' : 'invasion', level, mode: 'warning', remaining: STORM_WARNING_SECONDS, duration, elapsed: 0,
        sparks: 0, strikes: 0, breached: false, reward: 0
      };
      this.events.emit('sound:horn');
      return;
    }

    const event = this.event;
    if (!event || event.mode === 'recovery') return;
    const nearby = distance(player, event.center) <= EVENT_RANGE + 45;
    if (!nearby) {
      if (event.mode === 'active') this.endEvent();
      return;
    }

    event.remaining = Math.max(0, event.remaining - dt);
    if (event.mode === 'warning') {
      if (event.remaining > 0 || (event.kind === 'storm' && (!peak || weather.level !== 3))) return;
      event.mode = 'active';
      state.defense.cooldown = STORM_COOLDOWN_SECONDS;
      this.events.emit('save:request');
      event.remaining = event.kind === 'storm' && peak ? Math.min(event.duration, peak.endsIn - 0.5) : event.duration;
      return;
    }

    event.elapsed += dt;
    if (event.remaining <= 0) {
      this.finish(state, event);
      return;
    }
    if (this.strike && (this.strike.remaining -= dt) <= 0) this.resolveStrike(state);
    const limits = THREATS[event.level];
    const maximumThreats = limits.sparks + (event.kind === 'invasion' ? Math.min(2, state.cycle) : 0);
    if (event.sparks < maximumThreats && event.elapsed >= 1 + event.sparks * (event.kind === 'invasion' ? 4.5 : 6) && event.remaining > 3) {
      const side = event.sparks % 2 ? 1 : -1;
      const offset = event.kind === 'invasion' ? invasionSpawnOffset(state, event.sparks)
        : { x: side * (76 + event.sparks * 17), y: 56 };
      const point = { x: event.center.x + offset.x, y: event.center.y + offset.y };
      this.combat.spawnStormSpark(state, point, event.objective, event.kind === 'invasion' ? 'raider' : 'stormSpark');
      event.sparks++;
    }
    if (event.kind === 'storm' && !this.strike && event.strikes < limits.strikes && event.elapsed >= 1.2 + event.strikes * 6 &&
        event.remaining > STRIKE_WARNING) {
      this.prepareStrike(state, event);
      event.strikes++;
    }
  }

  reloadTower(state: GameState, player: PlayerState): boolean {
    if (!state.builds.steamTower?.built || distance(player, defenseCenter('steamTower')) > 56) return false;
    if (state.defense.ammo + TOWER_RELOAD_SHOTS > TOWER_MAGAZINE) {
      this.events.emit('ui:toast', { message: `Torre de Vapor · ${state.defense.ammo}/${TOWER_MAGAZINE} disparos. Aguarde espaço para mais quatro.` });
      return true;
    }
    if (!this.inventory.spendCost(state, player, TOWER_RELOAD_COST)) {
      this.events.emit('ui:toast', { message: 'Torre de Vapor · Recarregue com 2 madeiras e 1 lingote.' });
      return true;
    }
    state.defense.ammo += TOWER_RELOAD_SHOTS;
    this.events.emit('ui:toast', { message: `Torre abastecida · ${state.defense.ammo}/${TOWER_MAGAZINE} disparos.` });
    this.events.emit('save:request');
    return true;
  }

  private selectObjective(state: GameState, player: PlayerState): { objective: WatchedMachine; center: Position } | undefined {
    const options = this.combat.getEquipment(state).filter((item): item is EquipmentTarget & { machineId: WatchedMachine } =>
      WATCHED_MACHINES.some(id => item.machineId === id) && distance(player, item) <= EVENT_RANGE);
    const defense = state.contracts.find(contract => contract.defense &&
      countDefenses(state, contract.defense.structure, contract.defense.invasion) <= contract.defense.baseline)?.defense;
    const contracted = options.find(item => item.machineId === defense?.structure);
    if (contracted) return { objective: contracted.machineId, center: { x: contracted.x, y: contracted.y } };
    const nearest = options.sort((a, b) => distance(player, a) - distance(player, b))[0];
    if (nearest) return { objective: nearest.machineId, center: { x: nearest.x, y: nearest.y } };
  }

  private updateTower(state: GameState, player: PlayerState, dt: number): void {
    this.towerCooldown = Math.max(0, this.towerCooldown - dt);
    if (!state.builds.steamTower?.built || state.defense.ammo === 0 || this.towerCooldown > 0) return;
    const center = defenseCenter('steamTower');
    if (distance(player, center) > EVENT_RANGE) return;
    const enemy = this.combat.enemies.find(enemy => (enemy.kind === 'gremlin' || enemy.kind === 'stormSpark' || enemy.kind === 'raider') &&
      distance(enemy, center) <= DEFENSE_RADIUS.steamTower);
    if (!enemy) return;
    this.towerCooldown = 2.6 / equipmentEfficiency(state, 'steamTower');
    state.defense.ammo--;
    changeWear(state, 'steamTower', 5);
    this.combat.attackThreat(state, enemy, center, 32);
    this.events.emit('fx:burst', { ...center, y: center.y - 40, color: '#e9b081', count: 9 });
    this.events.emit('save:request');
  }

  private prepareStrike(state: GameState, event: StormEvent): void {
    const drones = this.combat.getEquipment(state).filter(item =>
      item.drone && !item.drone.disabledFor && distance(item, event.center) < EQUIPMENT_RADIUS);
    const target = (event.strikes % 2 === 0 ? drones[0] : undefined) ?? event.center;
    this.strike = { x: target.x, y: target.y, remaining: STRIKE_WARNING, redirected: false };
  }

  private resolveStrike(state: GameState): void {
    const strike = this.strike!;
    const level = this.event!.level;
    this.strike = null;
    this.discharge = { ...strike, remaining: 0.4 };
    const affected = this.combat.getEquipment(state).filter(item =>
      distance(item, strike) <= LIGHTNING_RADIUS && !(item.drone ?? item.machine).disabledFor);
    let grounded = false;
    for (const target of affected) {
      if (inDefenseArea(state, 'lightningRod', target)) {
        grounded = true;
        continue;
      }
      const shield = this.combat.findShield(state, target);
      if (shield) this.combat.spendShield(shield);
      const seconds = shield ? (level === 3 ? 3 : 0) : 5 + level;
      if (seconds) {
        this.combat.disableEquipment(target, seconds, shield ? 8 : 12 + level * 4);
        this.events.emit('fx:floatingText', { ...target, y: target.y - 20, text: `Desativado · ${seconds} s`, color: '#f8bc8c' });
      } else {
        this.wear(state, target, 5);
        this.events.emit('fx:floatingText', { ...target, y: target.y - 20, text: 'Escudo absorveu', color: '#a5e8f9' });
      }
    }
    if (grounded) {
      const position = defenseCenter('lightningRod');
      this.discharge = { ...position, remaining: 0.4, redirected: true };
      this.events.emit('fx:floatingText', { ...position, y: position.y - 35, text: 'Descarga desviada', color: '#a5e8f9' });
    }
    this.events.emit('sound:combat', { kind: 'hurt' });
  }

  private wear(state: GameState, target: EquipmentTarget, amount: number): void {
    changeWear(state, target.drone ? droneEquipmentKey(target.drone) : target.machineId, amount);
    this.events.emit('save:request');
  }

  private updateRepairs(state: GameState, player: PlayerState, dt: number): void {
    this.repairsCooldown = Math.max(0, this.repairsCooldown - dt);
    if (this.repairsCooldown > 0 || !state.research.fieldMaintenance) return;
    const repairers = this.combat.getSupports(state).filter(drone => state.droneFleet.categories[drone.kind].support === 'repair');
    if (!state.builds.repairPost?.built && !repairers.length) return;
    for (const target of this.combat.getEquipment(state)) {
      if (distance(player, target) > EVENT_RANGE) continue;
      const equipment = target.drone ?? target.machine;
      const key = target.drone ? droneEquipmentKey(target.drone) : target.machineId;
      if (!equipment.disabledFor && !state.defense.wear[key]) continue;
      if (!inDefenseArea(state, 'repairPost', target) &&
          !repairers.some(drone => drone !== target.drone && distance(drone, target) <= 124)) continue;
      delete equipment.disabledFor;
      changeWear(state, key, -16);
      this.repairsCooldown = 8;
      this.events.emit('fx:floatingText', { x: target.x, y: target.y - 25, text: 'Manutenção de campo', color: '#c4e8bd' });
      this.events.emit('save:request');
      break;
    }
  }

  private finish(state: GameState, event: StormEvent): void {
    this.combat.clearStormSparks();
    this.strike = null;
    state.defense.cooldown = STORM_COOLDOWN_SECONDS;
    event.mode = 'recovery';
    event.remaining = STORM_RECOVERY_SECONDS;
    if (!event.breached) {
      event.reward = THREATS[event.level].reward;
      if (event.kind === 'invasion') {
        state.defense.invasions++;
        state.defense.invasionProtected[event.objective] = countDefenses(state, event.objective, true) + 1;
      }
      state.defense.protected[event.objective] = (state.defense.protected[event.objective] ?? 0) + 1;
      state.storage.coins += event.reward;
      state.stats.coinsEarned += event.reward;
      this.events.emit('sound:coins');
    }
    this.events.emit('save:request');
  }

  private endEvent(): void {
    this.event = null;
    this.strike = null;
    this.discharge = null;
    this.combat.clearStormSparks();
  }
}
