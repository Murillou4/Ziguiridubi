import { DerivedStats, GameState, PlayerState, ResourceId } from '../domain/types.ts';
import { RESOURCES } from '../config/resources.ts';
import { PHASES_INFO } from '../config/phases.ts';
import { AIRSHIP_HAZARDS, AIRSHIP_ROUTES } from '../config/airshipRoutes.ts';
import { countStoredFlights } from '../domain/Airship.ts';
import { AIRSHIP_RELIC_BONUSES } from '../config/upgrades.ts';
import { LEGENDARY_UPGRADES } from '../config/legendaryUpgrades.ts';
import { endgameStage, getTrackedEndgameSite } from '../domain/Endgame.ts';
import { THREATS } from '../config/defense.ts';
import type { StormDefenseSystem } from '../gameplay/StormDefenseSystem.ts';
import { BLUEPRINTS_DEF, isBlueprintUnlocked } from '../config/buildings.ts';
import { DRONE_KINDS, DRONE_MODELS } from '../config/drones.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { getResourceIconUrl } from './resource-icon.ts';
import type { TutorialAction, TutorialCue } from '../domain/Tutorial.ts';
import type { InputMode } from '../input/InputManager.ts';
import { drawTutorialIcon, TUTORIAL_ICONS, type TutorialIcon } from '../rendering/tutorial-icons.ts';

const TUTORIAL_TITLES: Record<TutorialAction, string> = {
  walk: 'Dê os primeiros passos',
  chop: 'Corte uma árvore',
  mine: 'Quebre uma pedra',
  pickup: 'Recolha os recursos',
  unload: 'Esvazie a mochila no armazém',
  approach: 'Vá até a serraria',
  inspect: 'Abra a obra da serraria',
  deposit: 'Deposite madeira'
};

function tutorialControl(action: TutorialAction, mode: InputMode): { text: string; icon?: TutorialIcon; key?: string } {
  const swing = action === 'chop' || action === 'mine';
  const build = action === 'inspect' || action === 'deposit';
  if (mode === 'mouse') {
    const text = action === 'chop' ? 'Clique na árvore'
      : action === 'mine' ? 'Clique na pedra'
      : action === 'deposit' ? 'Clique em Depositar'
      : action === 'inspect' || action === 'approach' ? 'Clique na serraria'
      : action === 'walk' ? 'Clique no chão'
      : 'Clique perto da marca';
    return { icon: 'mouse', text };
  }
  if (mode === 'touch') {
    if (swing) return { icon: 'mallet', text: 'Chegue perto e toque no martelo' };
    if (build) return { key: 'Usar', text: action === 'inspect' ? 'Inspecione a obra' : 'Entregue os materiais' };
    return { icon: 'joystick', text: action === 'pickup' ? 'Use o joystick para chegar perto' : 'Arraste o joystick' };
  }
  if (swing) return { key: 'Espaço', text: 'Chegue perto e vire para o alvo' };
  if (build) return { key: 'E', text: action === 'inspect' ? 'Inspecione a obra' : 'Entregue os materiais' };
  return { key: 'WASD', text: action === 'pickup' ? 'Chegue perto para recolher' : 'ou use as setas' };
}

function paintTutorialIcon(canvas: HTMLCanvasElement, icon: TutorialIcon): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / 25, canvas.height / 25);
  drawTutorialIcon(ctx, icon);
  ctx.restore();
}

import { maxHealth } from '../domain/Combat.ts';

export class HUDView {
  private resourceState?: GameState;
  private tutorialAction?: TutorialAction;
  private tutorialKey = '';
  private tutorialAnimation?: Animation;
  private objectiveState?: GameState;
  private objectiveTutorial = false;
  private objectiveTimer?: number;

  private stormNotice?: {
    panel: HTMLElement;
    title: HTMLElement;
    details: HTMLElement;
    clock: HTMLElement;
  };
  private stormMessageKey = '';
  private stormSeconds?: number;

  constructor(private inventorySystem: InventorySystem) {}

  updateFrameRate(fps: number | null): void {
    const counter = document.getElementById('hudFps');
    const label = `${fps ?? '—'} FPS`;
    if (counter && counter.textContent !== label) counter.textContent = label;
  }

  update(state: GameState, player: PlayerState, stats: DerivedStats): void {
    this.updateResourceBar(state, player);
    this.updateBackpackAndDash(player, stats);
    this.updateHealth(state);
    this.updateAirshipFlightBanner(state);
    this.updateObjectiveCard(state);

    const droneSwitch = document.getElementById('btnDroneFarms');
    if (!droneSwitch) return;
    const enabled = !state.droneFarmsPaused;
    droneSwitch.hidden = !DRONE_KINDS.some(kind => state.upgrades[DRONE_MODELS[kind].upgrade] > 0);
    if (droneSwitch.getAttribute('aria-checked') === String(enabled)) return;
    droneSwitch.setAttribute('aria-checked', String(enabled));
    const status = document.getElementById('droneFarmsStatus');
    if (status) status.textContent = enabled ? 'Ativas' : 'Pausadas';
  }

  updateHealth(state: GameState): void {
    const health = document.getElementById('hudHealth');
    const maximum = maxHealth(state);
    const life = `${state.combat.health}/${maximum}`;
    if (health && health.textContent !== life) {
      const previous = Number(health.parentElement?.getAttribute('aria-valuenow'));
      health.textContent = life;
      health.parentElement?.setAttribute('aria-valuenow', String(state.combat.health));
      health.parentElement?.setAttribute('aria-valuemax', String(maximum));
      const fill = document.getElementById('hudHealthFill');
      if (fill) fill.style.width = `${Math.min(100, state.combat.health / maximum * 100)}%`;
      if (state.combat.health < previous && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        fill?.getAnimations().find(animation => animation.id === 'health-hit')?.cancel();
        fill?.animate([{ filter: 'brightness(1.55)' }, { filter: 'brightness(1)' }], { duration: 360, id: 'health-hit' });
      }
    }
  }

  animateHealthRecovery(): void {
    const fill = document.getElementById('hudHealthFill');
    if (!fill) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    fill.getAnimations().filter(animation => animation.id === 'health-hit' || animation.id === 'health-heal')
      .forEach(animation => animation.cancel());
    fill.animate([
      { backgroundColor: '#ffc6d4', boxShadow: reducedMotion ? 'none' : 'inset 0 0 5px #fff3e8' },
      { backgroundColor: '#dea288', boxShadow: 'none' }
    ], { duration: 650, id: 'health-heal', easing: reducedMotion ? 'steps(1, end)' : 'ease-out' });
  }

  updateStorm(state: GameState, event: StormDefenseSystem['event']): void {
    if (!event) {
      const panel = this.stormNotice?.panel;
      if (panel && !panel.hidden) panel.hidden = true;
      return;
    }

    if (!this.stormNotice) {
      const panel = document.getElementById('stormNotice');
      if (!panel) return;
      this.stormNotice = {
        panel,
        title: panel.querySelector<HTMLElement>('[data-storm-title]')!,
        details: panel.querySelector<HTMLElement>('[data-storm-details]')!,
        clock: panel.querySelector<HTMLElement>('[data-storm-clock]')!
      };
    }

    const { panel, title, details, clock } = this.stormNotice;
    if (panel.hidden) panel.hidden = false;
    const seconds = Math.ceil(event.remaining);
    if (this.stormSeconds !== seconds) {
      this.stormSeconds = seconds;
      clock.textContent = `${seconds} s`;
    }
    const protectedByRod = String(Boolean(state.builds.lightningRod?.built));
    if (panel.dataset.protected !== protectedByRod) panel.dataset.protected = protectedByRod;

    const duration = Math.ceil(event.duration);
    const messageKey = `${event.mode}:${event.kind}:${event.objective}:${event.level}:${duration}:${event.reward}`;
    if (this.stormMessageKey === messageKey) return;
    this.stormMessageKey = messageKey;

    const site = BLUEPRINTS_DEF.find(bp => bp.id === event.objective)?.name ?? 'Clareira';
    const warning = event.kind === 'storm' ? 'Aviso de tempestade' : 'Aviso de invasão';
    const text = event.mode === 'warning' ? `${warning} · ameaça ${event.level}/3`
      : event.mode === 'active' ? `Defenda ${site} · ameaça ${event.level}/3` : event.kind === 'storm' ? 'Tempestade passou' : 'Invasão encerrada';
    const hint = event.mode === 'warning' ? `${site} · ${duration} s de defesa · até ${THREATS[event.level].reward} moedas`
      : event.mode === 'active' ? (event.kind === 'storm' ? 'Lanterna afasta Faíscas. Para-raios desvia descargas.' : 'Use a Torre de Vapor ou Sentinelas para interceptar os saqueadores.')
      : `${event.reward ? `+${event.reward} moedas pela defesa. ` : ''}Equipamentos reativam em segundos.`;
    if (title.textContent !== text) title.textContent = text;
    if (details.textContent !== hint) details.textContent = hint;
    if (panel.dataset.stage !== event.mode) panel.dataset.stage = event.mode;
  }

  updateTutorial(cue: TutorialCue | null, mode: InputMode): void {
    const action = cue?.action;
    const key = action ? `${action}:${mode}` : '';
    if (this.tutorialKey === key) return;
    const hint = document.getElementById('tutorialHint');
    if (!hint) return;

    this.tutorialKey = key;
    const changedAction = this.tutorialAction !== action;
    this.tutorialAction = action;
    hint.hidden = !action;
    const hud = document.getElementById('hudLayer');
    hud?.toggleAttribute('data-tutorial-active', Boolean(action));
    hud?.removeAttribute('data-tutorial-control');
    if (!action) return;

    const control = tutorialControl(action, mode);
    hint.dataset.action = action;
    hint.dataset.input = mode;
    const title = document.getElementById('tutorialTitle')!;
    const instruction = document.getElementById('tutorialInstruction')!;
    const keycap = document.getElementById('tutorialKey')!;
    const controlIcon = document.getElementById('tutorialControlIcon') as HTMLCanvasElement;
    title.textContent = TUTORIAL_TITLES[action];
    instruction.textContent = control.text;
    keycap.hidden = !control.key;
    keycap.textContent = control.key ?? '';
    controlIcon.hidden = !control.icon;
    if (control.icon) paintTutorialIcon(controlIcon, control.icon);
    if (mode === 'touch' && hud) hud.dataset.tutorialControl = control.icon ?? 'interact';

    if (!changedAction) return;
    paintTutorialIcon(document.getElementById('tutorialActionIcon') as HTMLCanvasElement, TUTORIAL_ICONS[action]);
    this.tutorialAnimation?.cancel();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tutorialAnimation = hint.animate([
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 210, easing: 'ease-out' });
    }
  }

  updateResourceBar(state: GameState, player: PlayerState): void {
    const resBar = document.getElementById('resourceBar');
    if (!resBar) return;

    for (const icon of document.querySelectorAll<HTMLImageElement>('img[data-hud-resource-icon]:not([src])')) {
      icon.src = getResourceIconUrl(icon.dataset.hudResourceIcon as ResourceId);
    }

    const keys: ResourceId[] = ['coins', 'wood', 'stone', 'planks'];

    if (
      state.builds.eastBridge?.built ||
      this.inventorySystem.getTotalResource(state, player, 'ironOre') > 0 ||
      this.inventorySystem.getTotalResource(state, player, 'ironIngot') > 0
    ) {
      keys.push('ironOre', 'ironIngot');
    }

    if (
      state.builds.gearWorkshop?.built ||
      this.inventorySystem.getTotalResource(state, player, 'gears') > 0
    ) {
      keys.push('gears');
    }

    if (
      state.builds.airshipDock?.built ||
      this.inventorySystem.getTotalResource(state, player, 'steamCore') > 0 ||
      this.inventorySystem.getTotalResource(state, player, 'etherCryst') > 0
    ) {
      keys.push('steamCore', 'etherCryst');
    }

    if (this.inventorySystem.getTotalResource(state, player, 'relic') > 0) {
      keys.push('relic');
    }

    const animateGains = this.resourceState === state;
    if (!animateGains) {
      resBar.replaceChildren();
      this.resourceState = state;
    }
    for (const child of Array.from(resBar.children) as HTMLElement[]) {
      if (!keys.includes(child.dataset.resource as ResourceId)) child.remove();
    }

    for (const [index, k] of keys.entries()) {
      const def = RESOURCES[k];
      const val = this.inventorySystem.getTotalResource(state, player, k);
      let chip = resBar.querySelector<HTMLElement>(`[data-resource="${k}"]`);
      if (!chip) {
        chip = document.createElement('div');
        chip.className = 'hud-resource';
        chip.dataset.resource = k;
        chip.title = `${def.name} · Ctrl+clique para saber como conseguir`;
        const iconUrl = getResourceIconUrl(k);
        chip.innerHTML = `
          <span class="hud-resource-main">
            <img src="${iconUrl}" alt="" width="24" height="24">
            <span class="hud-resource-value"></span>
          </span>
          <span class="hud-resource-gain" aria-hidden="true">
            <img src="${iconUrl}" alt="" width="14" height="14">
            <span></span>
          </span>
        `;
      }
      const next = resBar.children.item(index);
      if (next !== chip) resBar.insertBefore(chip, next);

      const value = chip.querySelector<HTMLElement>('.hud-resource-value')!;
      const gain = val - Number(value.textContent);
      if (value.textContent === String(val)) continue;

      value.textContent = String(val);
      chip.dataset.digits = String(Math.min(8, String(val).length));
      chip.setAttribute('aria-label', `${def.name}: ${val}`);
      if (animateGains && gain > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const motion of value.getAnimations()) motion.cancel();
        value.animate([
          { transform: 'scale(1)', color: '#fff2cb' },
          { transform: 'scale(1.12)', color: '#ffd78a', offset: .32 },
          { transform: 'scale(1)' }
        ], { duration: 330, easing: 'ease-out' });

        const badge = chip.querySelector<HTMLElement>('.hud-resource-gain')!;
        const badgeValue = badge.querySelector('span')!;
        const previousGain = badge.getAnimations()[0];
        const displayedGain = gain + (previousGain ? Number(badgeValue.textContent) : 0);
        previousGain?.cancel();
        badgeValue.textContent = `+${displayedGain}`;
        badge.animate([
          { opacity: 0, transform: 'translateY(5px) scale(.8)' },
          { opacity: 1, transform: 'translateY(0) scale(1)', offset: .2 },
          { opacity: 1, transform: 'translateY(-1px)', offset: .68 },
          { opacity: 0, transform: 'translateY(-6px)' }
        ], { duration: 660, easing: 'ease-out' });
      }
    }
  }

  animateWarehouseReceipt(resource: ResourceId): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icon = document.querySelector<HTMLImageElement>(`#resourceBar [data-resource="${resource}"] .hud-resource-main img`);
    if (!icon) return;

    for (const motion of icon.getAnimations()) motion.cancel();
    icon.animate([
      { transform: 'scale(1)' },
      { transform: 'translateY(-1px) scale(1.17) rotate(-7deg)', filter: 'brightness(1.2)', offset: .32 },
      { transform: 'scale(.97) rotate(2deg)', offset: .7 },
      { transform: 'scale(1)' }
    ], { duration: 280, easing: 'ease-out' });
  }

  updateBackpackAndDash(player: PlayerState, stats: DerivedStats): void {
    const bpCount = player.backpack.length;
    const bpMax = stats.maxBackpack;

    const bpTextEl = document.getElementById('backpackText');
    const capacity = `${bpCount}/${bpMax}`;
    if (bpTextEl && bpTextEl.textContent !== capacity) {
      bpTextEl.textContent = capacity;
      bpTextEl.parentElement?.setAttribute('aria-valuemax', String(bpMax));
      bpTextEl.parentElement?.setAttribute('aria-valuenow', String(Math.min(bpCount, bpMax)));
    }

    const bpFillEl = document.getElementById('backpackFill');
    if (bpFillEl) {
      const bpPct = Math.min(100, Math.round((bpCount / Math.max(1, bpMax)) * 100));
      bpFillEl.style.width = `${bpPct}%`;
      bpFillEl.toggleAttribute('data-full', bpCount >= bpMax);
    }

    const dashEl = document.getElementById('hudDashStatus');
    if (dashEl) {
      const recharging = player.dashCooldown > 0;
      const status = recharging ? `${Math.ceil(player.dashCooldown * 10) / 10}s` : 'Pronto';
      if (dashEl.textContent !== status) dashEl.textContent = status;
      dashEl.parentElement?.toggleAttribute('data-recharging', recharging);
      const fill = document.getElementById('hudDashFill');
      const progress = Math.max(0, 1 - player.dashCooldown / stats.dashCooldown);
      if (fill) fill.style.transform = `scaleX(${progress})`;
    }
  }

  updateAirshipFlightBanner(state: GameState): void {
    const air = state.airship;
    const airBanner = document.getElementById('airshipFlightBanner');
    const airBtnHud = document.getElementById('btnCollectAirshipHud');
    if (!airBanner || !airBtnHud) return;

    const stored = countStoredFlights(air);
    const flying = Boolean(air.activeRouteId && !air.completed);
    if (flying || stored > 0 || air.turnaround) {
      const route = AIRSHIP_ROUTES.find(r => r.id === air.activeRouteId);
      const pct = flying ? Math.min(100, Math.round((air.elapsed / Math.max(1, air.duration)) * 100)) : 100;
      const rem = Math.max(0, Math.ceil(air.duration - air.elapsed));

      airBanner.classList.remove('hidden');
      airBanner.classList.add('flex');

      const titleEl = document.getElementById('airshipFlightTitle');
      if (titleEl) {
        const event = air.risky && air.elapsed >= air.duration / 2 ? AIRSHIP_HAZARDS[air.risky.hazard] : '';
        const title = flying ? `${event || route?.name || 'Expedição'} (${rem}s)`
          : air.turnaround ? 'Descarregando no cais' : `${stored} ${stored === 1 ? 'carga disponível' : 'cargas disponíveis'}`;
        if (titleEl.textContent !== title) titleEl.textContent = title;
      }

      const fillEl = document.getElementById('airshipFlightFill');
      if (fillEl) fillEl.style.width = `${pct}%`;

      airBtnHud.classList.toggle('hidden', stored === 0);
    } else {
      airBanner.classList.add('hidden');
      airBanner.classList.remove('flex');
      airBtnHud.classList.add('hidden');
    }
  }

  updateObjectiveCard(state: GameState): void {
    const card = document.getElementById('hudObjective');
    const badge = document.getElementById('phaseBadge');
    const title = document.getElementById('objectiveTitle');
    const desc = document.getElementById('objectiveDesc');
    if (!card || !badge || !title || !desc) return;

    const phaseInfo = PHASES_INFO.find(p => p.phase === state.phase) || PHASES_INFO[0];
    const [nextTitle, nextDesc] = this.objectiveText(state, phaseInfo);
    const changed = this.objectiveState !== state || badge.textContent !== phaseInfo.title ||
      title.textContent !== nextTitle || desc.textContent !== nextDesc;
    if (changed) {
      this.objectiveState = state;
      badge.textContent = phaseInfo.title;
      title.textContent = nextTitle;
      desc.textContent = nextDesc;
    }

    const tutorial = state.tutorialStep !== 'done';
    if (changed || tutorial !== this.objectiveTutorial) {
      this.objectiveTutorial = tutorial;
      window.clearTimeout(this.objectiveTimer);
      card.hidden = false;
      if (!tutorial) this.objectiveTimer = window.setTimeout(() => { card.hidden = true; }, 5000);
    }
  }

  private objectiveText(state: GameState, phaseInfo: (typeof PHASES_INFO)[number]): [string, string] {
    const endgame = getTrackedEndgameSite(state);
    if (endgame) return [endgame.name, endgameStage(state, endgame.id).instruction];
    if (state.phase >= 9) return ['Ascensão', 'Abra Projetos para iniciar outro ciclo.'];
    const trackedId = state.trackedBuildId;
    const trackedBp = trackedId
      ? BLUEPRINTS_DEF.find(b => b.id === trackedId && !state.builds[b.id]?.built && isBlueprintUnlocked(b, state))
      : null;
    const nextUnbuilt = trackedBp || BLUEPRINTS_DEF.find(b => !state.builds[b.id]?.built && isBlueprintUnlocked(b, state));
    const hasCelestialCore = (state.upgrades.relicCelestialCore ?? 0) > 0;
    const hasAirshipUpgrades = Object.keys(AIRSHIP_RELIC_BONUSES).every(id => (state.upgrades[id] ?? 0) > 0);
    const hasLegendaryUpgrades = LEGENDARY_UPGRADES.every(upgrade => (state.upgrades[upgrade.id] ?? 0) >= upgrade.maxLevel);
    const hasRelicObjective = state.phase >= 6 && (!hasCelestialCore || !hasAirshipUpgrades || !hasLegendaryUpgrades);

    if (state.phase >= 7 && !trackedBp) return [phaseInfo.title.split('• ')[1] ?? phaseInfo.title, phaseInfo.desc];
    if (nextUnbuilt && (trackedBp || !hasRelicObjective)) return [nextUnbuilt.name, 'Siga a seta dourada até a obra.'];
    if (!hasCelestialCore) {
      return ['Coração Celeste', state.storage.relic > 0
        ? 'Forje o Coração em Melhorias → Especiais.'
        : 'Envie o dirigível à Cidadela Celeste para obter uma Relíquia Ancestral.'];
    }
    if (state.phase === 6 && !state.builds.lightningRod?.built) {
      return ['Relíquias Ancestrais', 'Pesquise Proteção Climática e construa o Para-raios para defender o Vale.'];
    }
    if (!hasAirshipUpgrades) return ['Relíquias Ancestrais', 'Use relíquias em Melhorias ou abra os Objetivos do Vale em Projetos.'];
    if (!hasLegendaryUpgrades) return ['Árvore Lendária', 'Use relíquias em Lendárias ou abra os Objetivos do Vale em Projetos.'];
    return ['Maestria do Arquipélago', 'Acompanhe os Objetivos do Vale no menu Projetos.'];
  }
}
