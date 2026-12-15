import { describe, it, expect } from 'vitest';
import { prepareAmbientLoop } from '../../src/audio/ambient-loop.ts';

describe('ambient loop', () => {
  it('wraps both channels into consecutive samples of the intro', () => {
    const channels = [1, -1].map(sign => Float32Array.from({ length: 100 }, (_, i) => sign * (i + 1) / 100));
    const loopStart = prepareAmbientLoop({
      numberOfChannels: 2, length: 100, sampleRate: 25,
      getChannelData: (channel: number) => channels[channel]
    } as AudioBuffer);
    expect(loopStart).toBe(.32);
    for (const channel of channels) {
      expect(Math.abs(channel[92])).toBeCloseTo(.93);
      expect(channel[99]).toBeCloseTo(channel[7]);
      expect(Math.abs(channel[99] - channel[8])).toBeCloseTo(.01);
    }
  });

  it('leaves buffers too short for an overlap untouched', () => {
    expect(prepareAmbientLoop({ length: 9, sampleRate: 44100 } as AudioBuffer)).toBe(0);
  });
});
