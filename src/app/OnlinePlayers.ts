import { cloudConfigured } from '../persistence/FirebaseAccount.ts';

const REFRESH_MS = 60_000;

export class OnlinePlayers {
  private badge?: HTMLElement;
  private gateway?: Promise<Awaited<ReturnType<typeof import('../persistence/FirebasePresence.ts')['connectPresence']>>>;
  private timer?: ReturnType<typeof setTimeout>;
  private playing = false;
  private suspended = false;
  private refreshing = false;
  private lastRefresh = -Infinity;
  private lastHeartbeat = -Infinity;
  private lastAccountHeartbeat = -Infinity;

  constructor(private renewAccount: () => Promise<void> | undefined) {}

  init(): void {
    if (!cloudConfigured) return;
    this.badge = document.getElementById('onlinePlayers') ?? undefined;
    if (!this.badge) return;
    window.addEventListener('online', () => this.resume());
    window.addEventListener('offline', () => {
      if (this.playing) this.paint();
    });
    window.addEventListener('pagehide', () => {
      this.suspended = true;
      clearTimeout(this.timer);
    });
    window.addEventListener('pageshow', () => {
      this.suspended = false;
      this.resume();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - this.lastRefresh >= REFRESH_MS) this.resume();
    });
  }

  setPlaying(playing: boolean): void {
    if (!this.badge || this.playing === playing) return;
    this.playing = playing;
    this.badge.hidden = !playing;
    if (playing) {
      this.lastAccountHeartbeat = -Infinity;
      this.badge.removeAttribute('data-connected');
      this.badge.textContent = 'Consultando jogadores online…';
      this.resume();
    } else {
      clearTimeout(this.timer);
    }
  }

  private resume(): void {
    clearTimeout(this.timer);
    if (!this.playing || this.suspended) return;
    if (navigator.onLine && Date.now() - this.lastAccountHeartbeat >= REFRESH_MS - 1000) {
      this.lastAccountHeartbeat = Date.now();
      void this.renewAccount()?.catch(() => { /* The public counter has its own connection. */ });
    }
    if (!this.refreshing) void this.refresh();
  }

  private async refresh(): Promise<void> {
    this.refreshing = true;
    this.lastRefresh = Date.now();
    try {
      if (!navigator.onLine) {
        this.paint();
        return;
      }
      this.gateway ??= import('../persistence/FirebasePresence.ts').then(module => module.connectPresence()).catch(error => {
        this.gateway = undefined;
        throw error;
      });
      const gateway = await this.gateway;
      if (!this.playing || this.suspended) return;
      const renew = Date.now() - this.lastHeartbeat >= REFRESH_MS - 1000;
      const count = await gateway.refresh(renew);
      if (renew) this.lastHeartbeat = Date.now();
      this.paint(navigator.onLine ? count : undefined);
    } catch {
      this.paint();
    } finally {
      this.refreshing = false;
      if (this.playing && !this.suspended) {
        const elapsed = Date.now() - this.lastRefresh;
        this.timer = setTimeout(() => this.resume(), Math.max(0, REFRESH_MS - elapsed));
      }
    }
  }

  private paint(count?: number): void {
    if (!this.badge || !this.playing || this.suspended) return;
    this.badge.textContent = count === undefined ? 'Contagem online indisponível'
      : `${count.toLocaleString('pt-BR')} ${count === 1 ? 'jogador' : 'jogadores'} online`;
    this.badge.toggleAttribute('data-connected', count !== undefined);
  }
}
