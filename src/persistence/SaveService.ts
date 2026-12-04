import { GameState, PlayerState, AudioSettings, ResourceId, SavePayload } from '../domain/types.ts';
import { SaveRepository } from './SaveRepository.ts';
import { SaveMigrator } from './SaveMigrator.ts';
import { EventBus } from '../core/EventBus.ts';
import type { RecoveryItem } from '../domain/Combat.ts';
import type { CloudSaveSync } from './CloudSaveSync.ts';

const COMBAT_CHECKPOINT_TIMEOUT_MS = 250;

export class SaveService {
  private queuedCheckpoint?: { state: GameState; player: PlayerState; audio: AudioSettings };
  private checkpointDeadline?: ReturnType<typeof setTimeout>;
  private checkpointAfterFrame?: ReturnType<typeof setTimeout>;
  private repository: SaveRepository;
  private migrator: SaveMigrator;
  private cloud: CloudSaveSync | null = null;

  constructor(
    private eventBus?: EventBus,
    private getDroneCargo: (state: GameState) => readonly ResourceId[] = () => [],
    private getRecovery: (state: GameState) => RecoveryItem[] = state => state.combat.recovery
  ) {
    this.repository = new SaveRepository();
    this.migrator = new SaveMigrator();
  }

  useCloud(session: CloudSaveSync | null): void {
    if (this.cloud === session) return;
    this.flushQueuedCheckpoint();
    this.cloud?.close();
    this.cloud = session;
  }

  queueCheckpoint(state: GameState, player: PlayerState, audio: AudioSettings): void {
    this.queuedCheckpoint = { state, player, audio };
    this.checkpointDeadline ??= setTimeout(() => this.flushQueuedCheckpoint(), COMBAT_CHECKPOINT_TIMEOUT_MS);
  }

  afterFrame(): void {
    if (this.queuedCheckpoint && this.checkpointAfterFrame === undefined) {
      this.checkpointAfterFrame = setTimeout(() => this.flushQueuedCheckpoint(), 0);
    }
  }

  cancelQueuedCheckpoint(): void {
    clearTimeout(this.checkpointDeadline);
    clearTimeout(this.checkpointAfterFrame);
    this.checkpointDeadline = undefined;
    this.checkpointAfterFrame = undefined;
    this.queuedCheckpoint = undefined;
  }

  private flushQueuedCheckpoint(): void {
    const checkpoint = this.queuedCheckpoint;
    if (checkpoint) this.save(checkpoint.state, checkpoint.player, checkpoint.audio, true);
  }

  buildSavePayload(
    state: GameState,
    player: PlayerState,
    audioSettings: AudioSettings
  ): SavePayload {
    // Descarrega mochila no armazém virtual do save para não perder nada na transferência
    const mergedStorage = { ...state.storage };
    player.backpack.forEach(res => {
      mergedStorage[res] = (mergedStorage[res] || 0) + 1;
    });
    // Ao restaurar, os drones são recriados sem carga. Guarde a carga em trânsito no snapshot.
    const droneCargo = this.getDroneCargo(state);
    for (const resource of droneCargo) mergedStorage[resource] = (mergedStorage[resource] || 0) + 1;

    return {
      version: 1,
      timestamp: Date.now(),
      state: {
        ...state,
        storage: mergedStorage,
        combat: { ...state.combat, defeats: { ...state.combat.defeats }, recovery: this.getRecovery(state) },
        stats: { ...state.stats, totalHarvested: state.stats.totalHarvested + droneCargo.length }
      },
      playerPos: { x: player.x, y: player.y },
      audio: { ...audioSettings }
    };
  }

  save(
    state: GameState,
    player: PlayerState,
    audioSettings: AudioSettings,
    silent: boolean = false
  ): boolean {
    const payload = this.buildSavePayload(state, player, audioSettings);
    this.cancelQueuedCheckpoint();
    const success = this.cloud ? this.cloud.checkpoint(payload) : this.repository.saveRaw(JSON.stringify(payload));

    if (success && !silent && this.eventBus) {
      this.eventBus.emit('save:indicator');
    }

    return success;
  }

  load(): SavePayload | null {
    const raw = this.repository.loadRaw();
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      return this.migrator.migrateAndNormalize(parsed);
    } catch (e) {
      console.warn('Erro ao decodificar save do localStorage:', e);
      return null;
    }
  }

  generateExportCode(
    state: GameState,
    player: PlayerState,
    audioSettings: AudioSettings
  ): string {
    const payload = this.buildSavePayload(state, player, audioSettings);
    const jsonStr = JSON.stringify(payload);
    const b64 = btoa(unescape(encodeURIComponent(jsonStr)));
    return 'ODV1_' + b64;
  }

  importFromCode(codeStr: string): SavePayload {
    const trimmed = (codeStr || '').trim();
    if (!trimmed.startsWith('ODV1_')) {
      throw new Error('O código deve começar com ODV1_');
    }
    const b64 = trimmed.slice(5);
    const jsonStr = decodeURIComponent(escape(atob(b64)));
    const parsed = JSON.parse(jsonStr);
    return this.migrator.migrateAndNormalize(parsed);
  }

  importFromJsonString(jsonString: string): SavePayload {
    const parsed = JSON.parse(jsonString);
    return this.migrator.migrateAndNormalize(parsed);
  }

  downloadBackupJson(
    state: GameState,
    player: PlayerState,
    audioSettings: AudioSettings
  ): void {
    this.downloadPayload(this.buildSavePayload(state, player, audioSettings));
  }

  downloadPayload(payload: SavePayload, filename = 'ziguiridubi-save.json'): void {
    this.downloadRaw(JSON.stringify(payload, null, 2), filename);
  }

  downloadRaw(json: string, filename: string): void {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  clear(): boolean {
    this.cancelQueuedCheckpoint();
    return this.cloud ? true : this.repository.clear();
  }
}
