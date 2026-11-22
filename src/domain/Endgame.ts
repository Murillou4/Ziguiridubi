import { ENDGAME_INTERACT_RANGE, ENDGAME_OBJECTIVES, type EndgameObjective } from '../config/endgameObjectives.ts';
import { AIRSHIP_DOCK_POSITION, BLUEPRINTS_DEF, MERCHANT_POSITION, resolveBridgeLayout } from '../config/buildings.ts';
import type { EndgameObjectiveId, GameState, PlayerState } from './types.ts';

const siteBridges = Object.values(ENDGAME_OBJECTIVES).map(site => ({
  site,
  entry: resolveBridgeLayout(BLUEPRINTS_DEF.find(bridge => bridge.id === site.bridge)!)
}));

export function endgameUnlocked(state: GameState): boolean {
  return state.phase >= 6 && (state.upgrades.relicCelestialCore ?? 0) > 0;
}

export function isEndgameSiteAvailable(state: GameState, objective: EndgameObjective): boolean {
  return endgameUnlocked(state) && state.builds[objective.bridge]?.built === true;
}

export function endgameStage(state: GameState, id: EndgameObjectiveId) {
  return ENDGAME_OBJECTIVES[id].stages[state.endgame.progress[id]];
}

export function getNearbyEndgameSite(state: GameState, x: number, y: number): EndgameObjective | undefined {
  if (!endgameUnlocked(state)) return;
  return Object.values(ENDGAME_OBJECTIVES).find(site =>
    isEndgameSiteAvailable(state, site) && Math.hypot(x - site.x, y - site.y) < ENDGAME_INTERACT_RANGE
  );
}

export function getTrackedEndgameSite(state: GameState): EndgameObjective | undefined {
  const id = state.endgame.tracked;
  if (id && endgameStage(state, id) && isEndgameSiteAvailable(state, ENDGAME_OBJECTIVES[id])) return ENDGAME_OBJECTIVES[id];
}

export function getEndgameGuidePoint(state: GameState, player: PlayerState) {
  const site = getTrackedEndgameSite(state);
  if (!site) return;
  const stage = endgameStage(state, site.id);
  const destination = stage.kind === 'site' ? site
    : stage.kind === 'contract' ? MERCHANT_POSITION : AIRSHIP_DOCK_POSITION;
  const crossing = siteBridges.find(({ entry, site }) =>
    state.builds[site.bridge]?.built &&
    (player.x - entry.entryX) * entry.inwardX + (player.y - entry.entryY) * entry.inwardY < 0
  );
  const target = siteBridges.find(link => link.site === destination);

  // Primeiro alinhe a seta com a ponte. No outro lado, aponte para o local da etapa.
  if (crossing === target) return { ...destination, range: ENDGAME_INTERACT_RANGE };
  const entry = crossing?.entry ?? target!.entry;
  const direction = crossing ? 1 : -1;
  return {
    x: entry.entryX + direction * 24 * entry.inwardX,
    y: entry.entryY + direction * 24 * entry.inwardY,
    range: 10
  };
}
