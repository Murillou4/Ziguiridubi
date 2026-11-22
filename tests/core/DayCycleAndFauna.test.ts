import { describe, expect, it } from 'vitest';
import { GameClock, classifyDayPeriod, evaluateRealTimeAtmosphere } from '../../src/core/GameClock.ts';
import { normalizeAngle } from '../../src/core/MathUtils.ts';
import { solarPaletteHour } from '../../src/core/SolarClock.ts';
import { zoneCoordinates } from '../../src/config/solarTimeZones.ts';
import { ISLANDS_DEF } from '../../src/config/world.ts';
import {
  evaluateSpeciesPresence,
  getIslandFaunaSnapshot,
  updateIslandFauna
} from '../../src/rendering/world-terrain.ts';

describe('Ciclo do dia e fauna sincronizados com a hora local', () => {
  it('classifica os quatro períodos do dia e cruza a meia-noite sem descontinuidade', () => {
    expect(classifyDayPeriod(6.0)).toBe('dawn');
    expect(classifyDayPeriod(12.0)).toBe('day');
    expect(classifyDayPeriod(18.0)).toBe('dusk');
    expect(classifyDayPeriod(23.95)).toBe('night');
    expect(classifyDayPeriod(0.05)).toBe('night');

    const clock = new GameClock();
    const beforeMidnight = clock.setSimulatedHour(23.98);
    const afterMidnight = clock.setSimulatedHour(0.02);

    expect(beforeMidnight.period).toBe('night');
    expect(afterMidnight.period).toBe('night');
    expect(Math.abs(beforeMidnight.lighting.tintAlpha - afterMidnight.lighting.tintAlpha)).toBeLessThan(0.01);
  });

  it('mantém o relógio da simulação independente da hora local', () => {
    const clock = new GameClock();
    clock.setSimulatedHour(14.0);
    clock.update(0.05);

    expect(clock.worldTime).toBeCloseTo(0.05);
    clock.setSimulatedHour(2.0);
    expect(clock.worldTime).toBeCloseTo(0.05);
  });

  it('mostra noite às 19h em São Paulo e mantém a luz do dia no verão de Londres', () => {
    const saoPaulo = solarPaletteHour(new Date('2026-11-21T22:00:00Z'), zoneCoordinates['America/Sao_Paulo']);
    const london = solarPaletteHour(new Date('2026-07-21T18:00:00Z'), zoneCoordinates['Europe/London']);
    const night = evaluateRealTimeAtmosphere(19, false, undefined, saoPaulo);
    const day = evaluateRealTimeAtmosphere(19, false, undefined, london);

    expect(night.hours).toBe(19);
    expect(night.period).toBe('night');
    expect(night.lighting.tintAlpha).toBeGreaterThan(.4);
    expect(day.hours).toBe(19);
    expect(day.period).toBe('day');
    expect(day.lighting.daylight).toBeGreaterThan(.8);
  });

  it('ativa as espécies corretas por ilha e horário previsto', () => {
    const hub = ISLANDS_DEF.find(i => i.id === 'hub')!;
    const dock = ISLANDS_DEF.find(i => i.id === 'north_dock')!;
    const hill = ISLANDS_DEF.find(i => i.id === 'east_hill')!;
    const crystal = ISLANDS_DEF.find(i => i.id === 'west_crystal')!;

    // Dia (12:00): Clareira com borboletas/pássaros, Doca com aves planando, Cristal sem fauna noturna
    updateIslandFauna(hub, true, 0.016, 12.0, undefined, true);
    updateIslandFauna(dock, true, 0.016, 12.0, undefined, true);
    updateIslandFauna(crystal, true, 0.016, 12.0, undefined, true);

    expect(getIslandFaunaSnapshot(hub).length).toBeGreaterThan(0);
    expect(getIslandFaunaSnapshot(hub).every(a => a.alpha > 0.9)).toBe(true);
    expect(getIslandFaunaSnapshot(dock).every(a => a.alpha > 0.9)).toBe(true);
    expect(getIslandFaunaSnapshot(crystal).every(a => a.alpha === 0)).toBe(true);

    // Começo da manhã (06:30) e fim da tarde (17:45) na Colina de Ferro
    updateIslandFauna(hill, true, 0.016, 6.5, undefined, true);
    expect(getIslandFaunaSnapshot(hill).some(a => a.alpha > 0.9)).toBe(true);

    updateIslandFauna(hill, true, 0.016, 13.0, undefined, true);
    expect(getIslandFaunaSnapshot(hill).every(a => a.alpha === 0)).toBe(true);

    // Noite na virada da meia-noite (00:10) na Ilha de Cristal
    updateIslandFauna(crystal, true, 0.016, 0.16, undefined, true);
    expect(getIslandFaunaSnapshot(crystal).every(a => a.alpha > 0.9)).toBe(true);
  });

  it('transiciona presença gradualmente nas bordas de horário', () => {
    const win = [{ startHour: 18.5, endHour: 5.5 }];
    const startEdge = evaluateSpeciesPresence(18.55, win, 0.5, 0);
    const fullNight = evaluateSpeciesPresence(23.99, win, 0.5, 0);
    const afterMidnight = evaluateSpeciesPresence(0.01, win, 0.5, 0);

    expect(startEdge).toBeGreaterThan(0);
    expect(startEdge).toBeLessThan(1);
    expect(fullNight).toBe(1);
    expect(afterMidnight).toBe(1);
  });

  it('varia as curvas, o ritmo das asas e os pousos das aves da Doca', () => {
    const dock = ISLANDS_DEF.find(island => island.id === 'north_dock')!;
    const birds = getIslandFaunaSnapshot(dock);
    const dt = 1 / 60;
    updateIslandFauna(dock, true, 0, 12, undefined, true);
    const gulls = birds.filter(agent => agent.bird?.kind === 'gull');
    const swifts = birds.filter(agent => agent.bird?.kind === 'swift');
    expect(gulls).toHaveLength(4);
    expect(swifts).toHaveLength(2);
    expect(new Set(gulls.map(agent => agent.bird!.frequency)).size).toBe(gulls.length);
    let oppositeTurns = false;
    let independentWingbeats = false;
    let landing = false;

    for (let frame = 0; frame < 60 * 70; frame++) {
      const previous = birds.map(({ x, y, heading, behavior }) => ({ x, y, heading, behavior }));
      updateIslandFauna(dock, true, dt, 12);
      oppositeTurns ||= gulls.some(agent => agent.bird!.bank > .4)
        && gulls.some(agent => agent.bird!.bank < -.4);
      independentWingbeats ||= gulls.some(agent => agent.bird!.effort > .65)
        && gulls.some(agent => agent.bird!.effort < .1);
      for (const [index, bird] of birds.entries()) {
        const before = previous[index];
        expect(Math.hypot(bird.x - before.x, bird.y - before.y)).toBeLessThan(125 * dt);
        expect(Math.abs(bird.x - dock.x)).toBeLessThan(dock.w / 2);
        expect(Math.abs(bird.y - dock.y)).toBeLessThan(dock.h / 2);
        if (before.behavior === 'fly' && bird.behavior === 'fly') {
          expect(Math.abs(normalizeAngle(bird.heading - before.heading))).toBeLessThan(6.01 * dt);
        } else if (before.behavior === 'fly' && bird.bird?.kind === 'gull') {
          expect(bird.z).toBe(0);
          landing = true;
        }
      }
      expect(swifts.every(agent => agent.behavior === 'fly')).toBe(true);
    }

    expect(oppositeTurns).toBe(true);
    expect(independentWingbeats).toBe(true);
    expect(landing).toBe(true);
  });

  it('faz o pássaro pousado decolar para longe quando o jogador se aproxima', () => {
    const hub = ISLANDS_DEF.find(island => island.id === 'hub')!;
    updateIslandFauna(hub, true, 0, 12, undefined, true);
    const birds = getIslandFaunaSnapshot(hub);
    let bird = birds.find(agent => agent.bird?.kind === 'songbird' && agent.behavior === 'rest');
    for (let frame = 0; frame < 600 && !bird; frame++) {
      updateIslandFauna(hub, true, 1 / 60, 12);
      bird = birds.find(agent => agent.bird?.kind === 'songbird' && agent.behavior === 'rest');
    }
    expect(bird).toBeDefined();

    const initial = { x: bird!.x, y: bird!.y };
    const direction = Math.atan2(hub.y - initial.y, hub.x - initial.x);
    const player = { x: initial.x - Math.cos(direction) * 28, y: initial.y - Math.sin(direction) * 28 };
    for (let frame = 0; frame < 45; frame++) updateIslandFauna(hub, true, 1 / 60, 12, player);

    expect(bird!.behavior).toBe('fly');
    expect(bird!.z).toBeGreaterThan(14);
    expect(Math.hypot(bird!.x - player.x, bird!.y - player.y)).toBeGreaterThan(39);
  });
});

