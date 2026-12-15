import { DerivedStats, DroneEntity, DropItem, GameState, PlayerState, ResourceNode } from '../domain/types.ts';
import { Camera } from './Camera.ts';
import type { RealTimeSnapshot } from '../core/GameClock.ts';
import { updateIslandFauna } from './world-terrain.ts';
import { WorldRenderer } from './WorldRenderer.ts';
import { ViewRect } from './world-terrain.ts';
import { ResourceRenderer } from './ResourceRenderer.ts';
import { BuildingRenderer } from './BuildingRenderer.ts';
import { PlayerRenderer } from './PlayerRenderer.ts';
import { SceneLighting } from './SceneLighting.ts';
import { DroneRenderer } from './DroneRenderer.ts';
import { EffectsRenderer } from './EffectsRenderer.ts';
import { WorldSystem } from '../gameplay/WorldSystem.ts';
import { BuildingSystem } from '../gameplay/BuildingSystem.ts';
import { AIRSHIP_WAREHOUSE_POSITION, getBlueprintDistance, getNearbyStation, MERCHANT_POSITION, WAREHOUSE_POSITION } from '../config/buildings.ts';
import { countStoredFlights } from '../domain/Airship.ts';
import { drawDockWarehouse } from './world-construction.ts';
import { buildingGroundY, plazaBuildingGroundY, PLAYER_FEET_OFFSET } from '../gameplay/world-collision.ts';
import type { TutorialCue } from '../domain/Tutorial.ts';
import { drawWorldTutorial } from './world-tutorial.ts';
import { getNearbyEndgameSite } from '../domain/Endgame.ts';
import { renderEndgameSites } from './endgame-sites.ts';
import { renderDroneSurveys } from './drone-surveys.ts';
import { getNearbyDroneCache } from '../domain/DroneFleet.ts';

import { renderEnemies } from './enemies.ts';
import { renderEnemyProjectiles, renderEnemyTelegraphs } from './enemy-telegraphs.ts';
import type { EnemyEntity } from '../gameplay/CombatSystem.ts';

import type { StormDefenseSystem } from '../gameplay/StormDefenseSystem.ts';
import { renderDefenseAreas } from './defense-props.ts';
import { defenseCenter, distance } from '../gameplay/defense-areas.ts';
import { insideIsland, intersectsView } from './view-bounds.ts';

const INTERACTION_PROMPT_RANGE = 58;
const INTERACTION_PROMPT_DELAY = 0.22;

export class CanvasRenderer {
  public canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D | null = null;
  public width: number = 0;
  public height: number = 0;
  public dpr: number = 1;

  public camera: Camera;
  private resizePending = true;
  private contextLost = false;
  private lastFaunaTime?: number;
  private interactionPromptLabel: string | null = null;
  private interactionPromptSince = 0;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly view: ViewRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private sceneLighting?: SceneLighting;
  public worldRenderer: WorldRenderer;
  public resourceRenderer: ResourceRenderer;
  public buildingRenderer: BuildingRenderer;
  public playerRenderer: PlayerRenderer;
  public droneRenderer: DroneRenderer;
  public effectsRenderer: EffectsRenderer;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = new Camera();
    this.worldRenderer = new WorldRenderer();
    this.resourceRenderer = new ResourceRenderer();
    this.buildingRenderer = new BuildingRenderer();
    this.playerRenderer = new PlayerRenderer();
    this.droneRenderer = new DroneRenderer();
    this.effectsRenderer = new EffectsRenderer();

    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('contextlost', () => {
      this.contextLost = true;
      this.showBackdrop();
    });
    canvas.addEventListener('contextrestored', () => {
      this.contextLost = false;
      this.resize();
    });
  }

  resize(): void {
    this.resizePending = true;
  }

  showBackdrop(): void {
    this.canvas.toggleAttribute('data-frame-pending', true);
  }

  openContext(): CanvasRenderingContext2D | null {
    if (this.contextLost) return null;
    return this.context ??= this.canvas.getContext('2d', { alpha: false });
  }

  get ctx(): CanvasRenderingContext2D {
    const context = this.openContext();
    if (!context) throw new Error('Canvas 2D indisponível.');
    return context;
  }

  private prepareFrame(): CanvasRenderingContext2D | null {
    const ctx = this.openContext();
    if (!ctx || !this.resizePending) return ctx;

    const { clientWidth, clientHeight } = this.canvas;
    if (!clientWidth || !clientHeight) return null;
    this.width = clientWidth;
    this.height = clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.floor(this.width * this.dpr));
    const pixelHeight = Math.max(1, Math.floor(this.height * this.dpr));
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.resizePending = false;
    return ctx;
  }

  render(
    state: GameState,
    player: PlayerState,
    stats: DerivedStats,
    worldSystem: WorldSystem,
    buildingSystem: BuildingSystem,
    drones: DroneEntity[],
    drops: DropItem[],
    worldTime: number,
    activeModal: string | null = null,
    showGuides = true,
    realTime?: RealTimeSnapshot,
    isInspecting = false,
    tutorial: TutorialCue | null = null,
    enemies: readonly EnemyEntity[] = [],
    storm?: StormDefenseSystem
  ): void {
    const ctx = this.prepareFrame();
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const weather = realTime?.weather;
    const reducedMotion = this.reducedMotion.matches;
    const ambientTime = reducedMotion ? 0 : worldTime;

    // Retângulo visível em coordenadas de mundo (para cortar decoração fora da tela)
    const halfW = w / 2 / this.camera.zoom;
    const halfH = h / 2 / this.camera.zoom;
    const view = this.view;
    view.x0 = this.camera.x - halfW;
    view.x1 = this.camera.x + halfW;
    view.y0 = this.camera.y - halfH;
    view.y1 = this.camera.y + halfH;

    // O interior opaco de uma ilha desbloqueada pode cobrir todo o céu.
    const covered = worldSystem.islands.some(isl => insideIsland(view, isl) && isl.unlocked(state));
    if (!covered) {
      this.worldRenderer.renderSky(ctx, w, h, realTime?.sky, ambientTime);
      if (weather && !reducedMotion) this.worldRenderer.renderLightning(ctx, w, h, weather);
    }

    ctx.save();
    const camX = w / 2 - this.camera.x * this.camera.zoom;
    const camY = h / 2 - this.camera.y * this.camera.zoom;
    ctx.translate(camX, camY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    const renderScale = this.dpr * this.camera.zoom;
    if (!covered) {
      this.worldRenderer.renderClouds(ctx, worldSystem.clouds, ambientTime, view, realTime?.sky, realTime?.lighting, renderScale);
    }

    // 3. Ilhas Flutuantes + terreno vivo (grama, flores, cogumelos, raízes)
    if (realTime) {
      const dt = Math.max(0, Math.min(0.05, worldTime - (this.lastFaunaTime ?? worldTime)));
      const immediate = this.lastFaunaTime === undefined || realTime.jumped;
      for (const island of worldSystem.islands) {
        updateIslandFauna(
          island, island.unlocked(state), dt, realTime.solarHourDecimal,
          showGuides ? player : undefined, immediate, weather, worldSystem.nodes
        );
      }
      this.lastFaunaTime = worldTime;
    }
    this.worldRenderer.renderIslands(
      ctx, worldSystem.islands, state, ambientTime, view, player, realTime?.lighting, worldSystem.nodes, renderScale
    );
    if (weather && !reducedMotion) this.worldRenderer.renderRainSplashes(ctx, worldSystem.islands, view, worldTime, weather.intensity);

    renderDefenseAreas(ctx, state, ambientTime);

    // 4. Obras e construções no mapa
    this.buildingRenderer.beginFrame(renderScale);
    this.resourceRenderer.beginFrame(renderScale);
    const nearbyBlueprint = showGuides ? buildingSystem.getNearbyBlueprint(player.x, player.y, state) : null;
    const guideOptions = {
      worldTime, reducedMotion,
      nearbyBlueprintId: nearbyBlueprint?.id,
      trackedBlueprintId: state.trackedBuildId
    };
    const playerDepth = player.y + PLAYER_FEET_OFFSET;
    this.resourceRenderer.prepareVisibleNodes(worldSystem.nodes, worldSystem.islands, state, playerDepth, view);
    const drawScenery = (foreground: boolean) => {
      for (const bp of buildingSystem.blueprints) {
        const inFront = !bp.isBridge && buildingGroundY(bp) > playerDepth;
        if (inFront !== foreground) continue;
        const progress = buildingSystem.getBlueprintProgress(bp, state);
        this.buildingRenderer.renderProject(ctx, bp, state, progress, guideOptions, showGuides, view);
      }
      const merchantGroundY = plazaBuildingGroundY(MERCHANT_POSITION.y);
      if ((merchantGroundY > playerDepth) === foreground &&
        intersectsView(view, MERCHANT_POSITION.x - 100, merchantGroundY - 120, MERCHANT_POSITION.x + 100, merchantGroundY + 45)) {
        this.buildingRenderer.renderMerchantStall(ctx, MERCHANT_POSITION.x, MERCHANT_POSITION.y, {
          time: ambientTime,
          active: activeModal === 'modalMerchant' ? 1 : 0
        });
      }
      const warehouseGroundY = plazaBuildingGroundY(WAREHOUSE_POSITION.y);
      if ((warehouseGroundY > playerDepth) === foreground &&
        intersectsView(view, WAREHOUSE_POSITION.x - 100, warehouseGroundY - 120, WAREHOUSE_POSITION.x + 100, warehouseGroundY + 45)) {
        this.buildingRenderer.renderWorkbenchAndWarehouse(ctx, WAREHOUSE_POSITION.x, WAREHOUSE_POSITION.y, {
          time: ambientTime,
          active: activeModal === 'modalWorkshop' ? 1 : this.effectsRenderer.warehouseOpening
        });
      }
      const dockWarehouse = AIRSHIP_WAREHOUSE_POSITION;
      if (state.builds.airshipDock?.built && (dockWarehouse.y > playerDepth) === foreground &&
        intersectsView(view, dockWarehouse.x - 90, dockWarehouse.y - 95, dockWarehouse.x + 90, dockWarehouse.y + 50)) {
        drawDockWarehouse(ctx, AIRSHIP_WAREHOUSE_POSITION.x, AIRSHIP_WAREHOUSE_POSITION.y, countStoredFlights(state.airship) > 0, ambientTime);
      }
      this.resourceRenderer.renderNodes(ctx, stats, worldTime, player, foreground, reducedMotion);
      renderEndgameSites(ctx, state, view, playerDepth, foreground, ambientTime);
    };
    drawScenery(false);

    // 7. Indicador de destino ao clicar no chão
    this.effectsRenderer.renderMoveTarget(ctx, player, ambientTime);

    // 8. Orbes de Recursos no Chão
    this.effectsRenderer.renderDrops(ctx, drops, ambientTime, view);

    // 8b. Marcação no chão do recurso selecionado
    this.effectsRenderer.renderAttackTarget(ctx, player, stats);

    renderEnemyTelegraphs(ctx, enemies, view, reducedMotion);
    renderEnemies(ctx, enemies, player, view, worldTime, reducedMotion);
    ctx.save();
    if (player.invulnTimer > 0) ctx.globalAlpha = .76;
    const lanternLight = this.playerRenderer.renderPlayer(ctx, player, state, stats, worldTime, realTime?.period === 'night', reducedMotion);
    ctx.restore();
    drawScenery(true);

    // 10. Seta Guia para Projeto Rastreado
    if (showGuides && !tutorial) this.effectsRenderer.renderProjectTrackerArrow(ctx, player, state, ambientTime);

    // 11. Drones Autônomos
    this.droneRenderer.renderDrones(ctx, drones, worldTime, view, renderScale, reducedMotion);
    renderDroneSurveys(ctx, state, view, ambientTime);
    this.buildingRenderer.renderAirshipFlight(ctx, state, ambientTime, view);

    const lighting = realTime?.lighting;
    if (lighting) (this.sceneLighting ??= new SceneLighting()).render(ctx, view, lighting, lanternLight, state, worldSystem.nodes);

    // 11b. Borboletas, vaga-lumes e pétalas à deriva
    this.worldRenderer.renderAmbient(ctx, worldSystem.islands, state, ambientTime, view, realTime?.lighting);

    // 12. Partículas & Textos Flutuantes
    this.effectsRenderer.renderWarehouseTransfers(ctx, view);
    if (!reducedMotion) this.effectsRenderer.renderParticles(ctx, view);
    renderEnemyProjectiles(ctx, enemies, view, reducedMotion);
    this.effectsRenderer.renderCombatFeedback(ctx, player, reducedMotion);
    this.effectsRenderer.renderFloatingTexts(ctx, view, reducedMotion);
    this.effectsRenderer.renderCombatLoot(ctx, view, this.camera.zoom);

    if (storm) this.worldRenderer.renderStormDischarge(ctx, storm.strike, storm.discharge);
    ctx.restore();
    if (weather) this.worldRenderer.renderRain(ctx, w, h, ambientTime, weather, reducedMotion);
    if (tutorial && tutorial.action !== 'deposit') {
      drawWorldTutorial(ctx, tutorial, this.camera, player, w, h, ambientTime);
    }

    // A dica espera o jogador desacelerar perto do alvo acionado por [E].
    let label: string | null = null;
    if (showGuides && !activeModal && !isInspecting && !tutorial && Math.hypot(player.vx, player.vy) <= stats.moveSpeed * 0.2) {
      const site = getNearbyEndgameSite(state, player.x, player.y);
      const station = getNearbyStation(player.x, player.y, state);
      if (state.builds.steamTower?.built && distance(player, defenseCenter('steamTower')) <= 56) {
        label = `Abastecer torre · ${state.defense.ammo}/12`;
      } else if (getNearbyDroneCache(state, player.x, player.y)) {
        label = 'Recolher depósito';
      } else if (site) {
        label = site.name;
      } else if (nearbyBlueprint && !station?.opensCargo) {
        if (getBlueprintDistance(nearbyBlueprint, player.x, player.y) < INTERACTION_PROMPT_RANGE) {
          label = nearbyBlueprint.name.split(':')[0];
        }
      } else {
        if (station && Math.hypot(player.x - station.x, player.y - station.y) < INTERACTION_PROMPT_RANGE) {
          label = station.label;
        }
      }
    }

    if (label !== this.interactionPromptLabel || worldTime < this.interactionPromptSince) {
      this.interactionPromptLabel = label;
      this.interactionPromptSince = worldTime;
    }
    if (label && worldTime - this.interactionPromptSince >= INTERACTION_PROMPT_DELAY) {
      const x = camX + player.x * this.camera.zoom;
      const footY = camY + player.y * this.camera.zoom;
      if (x >= 0 && x <= w && footY >= 0 && footY <= h) {
        this.buildingRenderer.renderInteractionLabel(ctx, x, footY - 38 * this.camera.zoom - 10, label, w);
      }
    }
    if (this.canvas.hasAttribute('data-frame-pending')) {
      this.canvas.removeAttribute('data-frame-pending');
      const focused = document.activeElement;
      if (showGuides && (!focused || focused === document.body || focused === document.documentElement ||
        focused.closest('#titleScreen'))) {
        this.canvas.focus({ preventScroll: true });
      }
    }
  }
}
