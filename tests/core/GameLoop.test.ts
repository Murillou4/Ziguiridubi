import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameLoop } from '../../src/core/GameLoop.ts';

describe('GameLoop background execution & timing', () => {
  let mockNow = 1000;

  beforeEach(() => {
    mockNow = 1000;
    vi.stubGlobal('performance', {
      now: vi.fn(() => mockNow)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('initializes with default options and tracks running state', () => {
    const onUpdate = vi.fn();
    const onRender = vi.fn();
    const loop = new GameLoop(onUpdate, onRender);

    expect(loop.running).toBe(false);
    loop.start();
    expect(loop.running).toBe(true);
    loop.stop();
    expect(loop.running).toBe(false);
  });

  it('steps simulation in single sub-step for small dt at normal refresh rates', () => {
    const steps: { dt: number; isCatchingUp?: boolean }[] = [];
    const loop = new GameLoop(
      (dt, isCatchingUp) => steps.push({ dt, isCatchingUp }),
      vi.fn()
    );

    loop.stepSimulation(0.0166);

    expect(steps).toHaveLength(1);
    expect(steps[0].dt).toBeCloseTo(0.0166, 4);
    expect(steps[0].isCatchingUp).toBe(false);
  });

  it('slices moderate time deltas into 50ms sub-steps without entering catch-up mode', () => {
    const steps: { dt: number; isCatchingUp?: boolean }[] = [];
    const loop = new GameLoop(
      (dt, isCatchingUp) => steps.push({ dt, isCatchingUp }),
      vi.fn()
    );

    // 0.12s total = 2x 0.05s + 1x 0.02s (3 steps <= 4 threshold)
    loop.stepSimulation(0.12);

    expect(steps).toHaveLength(3);
    expect(steps[0].dt).toBeCloseTo(0.05, 4);
    expect(steps[0].isCatchingUp).toBe(false);
    expect(steps[1].dt).toBeCloseTo(0.05, 4);
    expect(steps[1].isCatchingUp).toBe(false);
    expect(steps[2].dt).toBeCloseTo(0.02, 4);
    expect(steps[2].isCatchingUp).toBe(false);
  });

  it('flags isCatchingUp on intermediate steps during large offline catch-up, but clears on final step', () => {
    const steps: { dt: number; isCatchingUp?: boolean }[] = [];
    const loop = new GameLoop(
      (dt, isCatchingUp) => steps.push({ dt, isCatchingUp }),
      vi.fn()
    );

    // 0.5s = 10 steps of 0.05s (> 4 steps -> catch-up mode)
    loop.stepSimulation(0.5);

    expect(steps).toHaveLength(10);
    // Steps 0..8 should have isCatchingUp = true
    for (let i = 0; i < 9; i++) {
      expect(steps[i].dt).toBeCloseTo(0.05, 4);
      expect(steps[i].isCatchingUp).toBe(true);
    }
    // Final step must have isCatchingUp = false to sync HUD/UI
    expect(steps[9].dt).toBeCloseTo(0.05, 4);
    expect(steps[9].isCatchingUp).toBe(false);
  });

  it('clamps extreme elapsed time to maxCatchupSec to avoid infinite freezing', () => {
    const steps: { dt: number; isCatchingUp?: boolean }[] = [];
    const loop = new GameLoop(
      (dt, isCatchingUp) => steps.push({ dt, isCatchingUp }),
      vi.fn(),
      { maxCatchupSec: 1.0, maxSubStepSec: 0.05 }
    );

    // 500 seconds requested, but clamped to 1.0s (20 steps)
    loop.stepSimulation(500);

    expect(steps).toHaveLength(20);
    const totalSimulated = steps.reduce((sum, s) => sum + s.dt, 0);
    expect(totalSimulated).toBeCloseTo(1.0, 4);
  });

  it('advances simulation and skips onRender when tab is in background (document.hidden = true)', () => {
    vi.stubGlobal('document', {
      hidden: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    });

    const onUpdate = vi.fn();
    const onRender = vi.fn();
    const loop = new GameLoop(onUpdate, onRender);
    loop.start();

    // Advance time by 30ms (one background tick)
    mockNow += 30;
    loop.onBackgroundTick();

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(expect.closeTo(0.03, 3), false);
    // Rendering should be skipped in background to save GPU & battery
    expect(onRender).not.toHaveBeenCalled();

    loop.stop();
  });

  it('switches schedulers without duplicating a visible render or losing elapsed time', () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    const pendingFrames = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      pendingFrames.set(++nextId, callback);
      return nextId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id));
    const startTimer = vi.fn((_callback: () => void, _ms: number) => 1);
    const stopTimer = vi.fn();
    vi.stubGlobal('window', { setInterval: startTimer, clearInterval: stopTimer });

    const onUpdate = vi.fn((_dt: number) => {});
    const onRender = vi.fn();
    const loop = new GameLoop(onUpdate, onRender);
    const frameAt = (timestamp: number) => {
      expect(pendingFrames.size).toBe(1);
      const [id, callback] = [...pendingFrames][0];
      pendingFrames.delete(id);
      mockNow = timestamp;
      callback(timestamp);
    };

    loop.start();
    expect(startTimer).not.toHaveBeenCalled();
    frameAt(1020);
    expect(onRender).toHaveBeenCalledTimes(1);

    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(pendingFrames.size).toBe(0);
    expect(startTimer).toHaveBeenCalledTimes(1);
    const [backgroundTick] = startTimer.mock.calls[0];
    mockNow = 1050;
    backgroundTick();
    expect(onUpdate).toHaveBeenLastCalledWith(expect.closeTo(0.03, 4), false);
    expect(onRender).toHaveBeenCalledTimes(1);

    page.hidden = false;
    mockNow = 1090;
    page.dispatchEvent(new Event('visibilitychange'));
    backgroundTick();
    expect(stopTimer).toHaveBeenCalledWith(1);
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(onRender).toHaveBeenCalledTimes(1);

    frameAt(1100);
    expect(onUpdate).toHaveBeenLastCalledWith(expect.closeTo(0.05, 4), false);
    expect(onUpdate.mock.calls.reduce((sum, [dt]) => sum + dt, 0)).toBeCloseTo(0.1, 4);
    expect(onRender).toHaveBeenCalledTimes(2);

    loop.stop();
    expect(pendingFrames.size).toBe(0);
  });

  it('uses the timer to simulate and render without requestAnimationFrame', () => {
    vi.stubGlobal('document', {
      hidden: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    });

    const onUpdate = vi.fn();
    const onRender = vi.fn();
    const loop = new GameLoop(onUpdate, onRender);
    loop.start();

    mockNow += 30;
    loop.onBackgroundTick();

    expect(onUpdate).toHaveBeenCalledWith(expect.closeTo(0.03, 4), false);
    expect(onRender).toHaveBeenCalledTimes(1);

    loop.stop();
  });

  it('reports animation FPS without counting background ticks or time spent in a hidden tab', () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    let nextFrame: FrameRequestCallback;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      nextFrame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const onRender = vi.fn();
    const onFrameRate = vi.fn();
    const loop = new GameLoop(vi.fn(), onRender);
    const frameAt = (timestamp: number) => {
      mockNow = timestamp;
      nextFrame(timestamp);
    };
    loop.setFrameRateListener(onFrameRate);
    loop.start();
    frameAt(1000);

    for (let frame = 1; frame <= 60; frame++) {
      frameAt(1000 + Math.round(frame * 1000 / 60));
    }
    expect(onFrameRate.mock.calls).toEqual([[null], [60]]);

    onRender.mockClear();
    for (let frame = 1; frame <= 15; frame++) {
      mockNow += 50;
      loop.onBackgroundTick();
      frameAt(2000 + Math.round(frame * 1000 / 15));
    }
    expect(onRender).toHaveBeenCalledTimes(15);
    expect(onFrameRate.mock.calls).toEqual([[null], [60], [15]]);

    frameAt(3500);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(onFrameRate).toHaveBeenLastCalledWith(null);
    mockNow = 13000;
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    onFrameRate.mockClear();

    frameAt(13000);
    expect(onFrameRate).not.toHaveBeenCalled();
    for (let frame = 1; frame <= 15; frame++) {
      frameAt(13000 + Math.round(frame * 1000 / 15));
    }
    expect(onFrameRate.mock.calls).toEqual([[15]]);
    loop.stop();
  });
});


describe('GameLoop render ownership and catch-up', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders on animation frames only, even when the foreground timer is overdue', () => {
    let now = 1000;
    let frame: FrameRequestCallback;
    const request = vi.fn((callback: FrameRequestCallback) => { frame = callback; return 1; });
    const update = vi.fn();
    const render = vi.fn();
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('requestAnimationFrame', request);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('document', { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const loop = new GameLoop(update, render);
    loop.start();

    now += 120;
    loop.onBackgroundTick();
    expect(update).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
    frame!(now);
    expect(update).toHaveBeenCalledTimes(3);
    expect(render).toHaveBeenCalledTimes(1);
    loop.stop();
  });

  it('yields when catch-up work exceeds the frame budget and drains each substep once', () => {
    let now = 1000;
    let frame: FrameRequestCallback;
    const rendered = vi.fn();
    let onVisibilityChange: () => void;
    const visibility = {
      hidden: true,
      addEventListener: (_name: string, callback: () => void) => { onVisibilityChange = callback; },
      removeEventListener: vi.fn()
    };
    vi.stubGlobal('document', visibility);
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const update = vi.fn((_dt: number, _catchingUp?: boolean) => { now += 2; });
    const loop = new GameLoop(update, rendered);
    loop.start();
    now += 250;
    loop.onBackgroundTick();
    expect(update).toHaveBeenCalledTimes(2);
    expect(rendered).not.toHaveBeenCalled();

    visibility.hidden = false;
    onVisibilityChange!();
    frame!(now);
    expect(update).toHaveBeenCalledTimes(4);
    expect(rendered).toHaveBeenCalledTimes(1);
    frame!(now);
    expect(update).toHaveBeenCalledTimes(6);
    expect(update.mock.calls.slice(0, -1)).toEqual(Array(5).fill([.05, true]));
    expect(update).toHaveBeenLastCalledWith(expect.closeTo(.008, 4), false);
    loop.stop();
  });
});
