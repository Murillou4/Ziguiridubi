import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultState } from '../../src/domain/GameState.ts';
import { createDefaultPlayer } from '../../src/domain/PlayerState.ts';
import { createDefaultAudioSettings } from '../../src/audio/AudioSettings.ts';
import type { CloudSaveSync } from '../../src/persistence/CloudSaveSync.ts';
import { SaveService } from '../../src/persistence/SaveService.ts';

describe('deferred combat checkpoints', () => {
  const write = vi.fn();
  const player = createDefaultPlayer();
  const audio = createDefaultAudioSettings();

  beforeEach(() => {
    vi.useFakeTimers();
    write.mockClear();
    vi.stubGlobal('localStorage', { setItem: write });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const savedHealth = () => JSON.parse(write.mock.lastCall![1]).state.combat.health;

  it('saves current state after the first rendered frame and coalesces combat changes', () => {
    const state = createDefaultState();
    const service = new SaveService();
    service.queueCheckpoint(state, player, audio);
    state.combat.health = 82;
    service.queueCheckpoint(state, player, audio);
    service.afterFrame();
    expect(write).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(savedHealth()).toBe(82);
    vi.advanceTimersByTime(250);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('saves within the deadline even if the renderer does not draw', () => {
    const service = new SaveService();
    const state = createDefaultState();
    state.combat.health = 67;
    service.queueCheckpoint(state, player, audio);
    vi.advanceTimersByTime(249);
    expect(write).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(savedHealth()).toBe(67);
  });

  it('does not overwrite an explicit save with a queued checkpoint from an earlier state', () => {
    const service = new SaveService();
    const earlier = createDefaultState();
    earlier.combat.health = 18;
    service.queueCheckpoint(earlier, player, audio);
    service.afterFrame();
    const current = createDefaultState();
    current.combat.health = 70;
    service.save(current, player, audio);
    vi.advanceTimersByTime(250);
    expect(savedHealth()).toBe(70);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('flushes the pending health to the previous cloud session before switching accounts', () => {
    const service = new SaveService();
    const state = createDefaultState();
    const oldAccount = { checkpoint: vi.fn(() => true), close: vi.fn() };
    const newAccount = { checkpoint: vi.fn(() => true), close: vi.fn() };
    service.useCloud(oldAccount as unknown as CloudSaveSync);
    state.combat.health = 64;
    service.queueCheckpoint(state, player, audio);
    service.useCloud(newAccount as unknown as CloudSaveSync);
    vi.advanceTimersByTime(250);

    expect(oldAccount.checkpoint).toHaveBeenCalledWith(expect.objectContaining({
      state: expect.objectContaining({ combat: expect.objectContaining({ health: 64 }) })
    }));
    expect(oldAccount.close).toHaveBeenCalledOnce();
    expect(newAccount.checkpoint).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});
