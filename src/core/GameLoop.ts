export type UpdateFn = (dt: number, isCatchingUp?: boolean) => void;
export type RenderFn = () => void;

type FrameRateListener = (fps: number | null) => void;
const FPS_SAMPLE_MS = 1000;

export interface GameLoopOptions {
  /** Intervalo em milissegundos para o batimento cardíaco em segundo plano (padrão: 30ms ~33Hz). */
  backgroundTickIntervalMs?: number;
  /** Limite máximo de dt por subpasso de simulação (padrão: 0.05s). */
  maxSubStepSec?: number;
  /** Limite máximo de catch-up acumulado (padrão: 1800s = 30 minutos). */
  maxCatchupSec?: number;
}

export class GameLoop {
  private isRunning: boolean = false;
  private lastTimestamp: number = 0;
  private pendingElapsed = 0;
  private catchingUp = false;
  private animFrameId: number | null = null;
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private fallbackTimerId: number | null = null;
  private onUpdate: UpdateFn;
  private onRender: RenderFn;
  private readonly backgroundTickIntervalMs: number;
  private readonly maxSubStepSec: number;
  private readonly maxCatchupSec: number;
  private frameRateListener: FrameRateListener | null = null;
  private frameWindowStart: number | null = null;
  private frameCount = 0;

  constructor(
    onUpdate: UpdateFn,
    onRender: RenderFn,
    options: GameLoopOptions = {}
  ) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    this.backgroundTickIntervalMs = options.backgroundTickIntervalMs ?? 30;
    this.maxSubStepSec = options.maxSubStepSec ?? 0.05;
    this.maxCatchupSec = options.maxCatchupSec ?? 1800;
  }

  get running(): boolean {
    return this.isRunning;
  }

  setFrameRateListener(listener: FrameRateListener | null): void {
    this.frameRateListener = listener;
    this.resetFrameRate();
  }

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTimestamp = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.syncScheduler();
  }

  stop(): void {
    this.isRunning = false;
    this.pendingElapsed = 0;
    this.catchingUp = false;
    this.resetFrameRate();
    this.cancelFrame();
    this.stopBackgroundTicker();

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  /**
   * Executa a simulação em subpassos calibrados (<= maxSubStepSec).
   * Se o tempo acumulado for muito grande (ex.: despertar de hibernação),
   * executa em modo catch-up para evitar travamentos e artefatos de áudio.
   */
  public stepSimulation(elapsedSec: number): void {
    if (elapsedSec <= 0.0001) return;

    const clampedElapsed = Math.min(this.maxCatchupSec, elapsedSec);
    const stepsCount = Math.ceil(clampedElapsed / this.maxSubStepSec);
    const isCatchingUp = stepsCount > 4;

    let remaining = clampedElapsed;
    while (remaining > 0.0001) {
      const dt = Math.min(this.maxSubStepSec, remaining);
      remaining -= dt;
      const isFinalStep = remaining <= 0.0001;
      this.onUpdate(dt, isCatchingUp && !isFinalStep);
    }
  }

  /** Loop do requestAnimationFrame (ativo quando a aba está em primeiro plano e visível). */
  private step = (timestamp: number): void => {
    this.animFrameId = null;
    if (!this.isRunning || (typeof document !== 'undefined' && document.hidden)) return;

    this.advanceRuntime();
    if (!this.isRunning) return;
    this.scheduleFrame();
    this.onRender();
    this.sampleFrameRate(timestamp);
  };

  private advanceRuntime(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const elapsed = Math.max(0, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    this.pendingElapsed = Math.min(this.maxCatchupSec, this.pendingElapsed + elapsed);
    this.catchingUp ||= this.pendingElapsed > this.maxSubStepSec * 4;
    const deadline = now + 4;

    // Leave room for rendering and input after a stall or a suspended tab.
    for (let steps = 0; this.isRunning && this.pendingElapsed > .0001 && steps < 64; steps++) {
      const dt = Math.min(this.maxSubStepSec, this.pendingElapsed);
      this.pendingElapsed -= dt;
      const finalStep = this.pendingElapsed <= .0001;
      this.onUpdate(dt, this.catchingUp && !finalStep);
      if (finalStep) {
        this.pendingElapsed = 0;
        this.catchingUp = false;
      }
      if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) >= deadline) break;
    }
  }

  private sampleFrameRate(timestamp: number): void {
    if (!this.frameRateListener || (typeof document !== 'undefined' && document.hidden)) return;

    if (this.frameWindowStart === null) {
      this.frameWindowStart = timestamp;
      return;
    }

    this.frameCount++;
    const elapsedMs = timestamp - this.frameWindowStart;
    if (elapsedMs < FPS_SAMPLE_MS) return;

    const fps = Math.round(this.frameCount * 1000 / elapsedMs);
    this.frameWindowStart = timestamp;
    this.frameCount = 0;
    this.frameRateListener(fps);
  }

  private resetFrameRate(): void {
    this.frameWindowStart = null;
    this.frameCount = 0;
    this.frameRateListener?.(null);
  }

  /** Mantém a simulação ativa em abas ocultas ou em ambientes sem requestAnimationFrame. */
  public onBackgroundTick = (): void => {
    if (!this.isRunning) return;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (!isHidden && typeof requestAnimationFrame !== 'undefined') return;

    this.advanceRuntime();
    if (this.isRunning && !isHidden) this.onRender();
  };

  private handleVisibilityChange = (): void => {
    if (!this.isRunning) return;
    this.resetFrameRate();
    this.syncScheduler();
  };

  private syncScheduler(): void {
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (isHidden || typeof requestAnimationFrame === 'undefined') {
      this.cancelFrame();
      this.startBackgroundTicker();
    } else {
      this.stopBackgroundTicker();
      this.scheduleFrame();
    }
  }

  private scheduleFrame(): void {
    if (this.animFrameId === null && typeof requestAnimationFrame !== 'undefined') {
      this.animFrameId = requestAnimationFrame(this.step);
    }
  }

  private cancelFrame(): void {
    if (this.animFrameId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.animFrameId);
    }
    this.animFrameId = null;
  }

  private startBackgroundTicker(): void {
    if (this.worker || this.fallbackTimerId !== null) return;
    if (
      typeof window !== 'undefined' &&
      typeof Worker !== 'undefined' &&
      typeof Blob !== 'undefined' &&
      typeof URL?.createObjectURL === 'function'
    ) {
      try {
        const workerCode = `
          self.onmessage = function(event) {
            setInterval(function() { self.postMessage('tick'); }, event.data);
          };
        `;
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        this.workerBlobUrl = URL.createObjectURL(blob);
        const worker = new Worker(this.workerBlobUrl);
        this.worker = worker;
        worker.onmessage = () => {
          if (this.worker === worker) this.onBackgroundTick();
        };
        worker.onerror = () => {
          if (this.worker !== worker) return;
          this.stopBackgroundTicker();
          this.startFallbackTicker();
        };
        worker.postMessage(this.backgroundTickIntervalMs);
        return;
      } catch (e) {
        this.stopBackgroundTicker();
        console.warn('GameLoop: Worker inline indisponível, usando fallback de timer.', e);
      }
    }
    this.startFallbackTicker();
  }

  private startFallbackTicker(): void {
    if (typeof window !== 'undefined') {
      this.fallbackTimerId = window.setInterval(this.onBackgroundTick, this.backgroundTickIntervalMs);
    }
  }

  private stopBackgroundTicker(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // Ignora erros ao terminar o worker
      }
      this.worker = null;
    }

    if (this.workerBlobUrl && typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }

    if (this.fallbackTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  }
}
