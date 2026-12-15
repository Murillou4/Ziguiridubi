import type { ResourceNode } from '../domain/types.ts';

type ImpactTone = [frequency: number, duration: number, volume: number, delay?: number];

interface ImpactSound {
  noiseFrequency: number;
  noiseDuration: number;
  noiseVolume: number;
  noiseQ: number;
  tones: readonly ImpactTone[];
}

const IMPACT_SOUNDS: Record<ResourceNode['mat'], ImpactSound> = {
  wood: {
    noiseFrequency: 710, noiseDuration: .044, noiseVolume: .28, noiseQ: .78,
    tones: [[138, .083, .21], [303, .042, .079], [521, .03, .038, .015]]
  },
  stone: {
    noiseFrequency: 1640, noiseDuration: .085, noiseVolume: .30, noiseQ: .56,
    tones: [[201, .073, .14], [481, .053, .07], [706, .038, .04, .022]]
  },
  iron: {
    noiseFrequency: 2310, noiseDuration: .048, noiseVolume: .20, noiseQ: .88,
    tones: [[292, .074, .12], [671, .16, .115], [1048, .134, .062], [1540, .082, .021]]
  },
  ether: {
    noiseFrequency: 2750, noiseDuration: .054, noiseVolume: .11, noiseQ: .82,
    tones: [[392, .15, .074], [784, .24, .10], [1175, .29, .059, .019], [1568, .23, .025, .046]]
  }
};

export class SoundEffects {
  private impactNoise?: AudioBuffer;
  private pickupCombo: number = 0;
  private lastPickupTime: number = 0;
  private readonly pentatonic = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66];

  private noise(ctx: AudioContext): AudioBufferSourceNode {
    if (!this.impactNoise) {
      this.impactNoise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .32), ctx.sampleRate);
      const samples = this.impactNoise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.impactNoise;
    return source;
  }

  private sweep(ctx: AudioContext, dest: AudioNode, from: number, to: number, duration: number, level: number): void {
    const now = ctx.currentTime;
    const noise = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = .85;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(level, now + duration * .23);
    env.gain.exponentialRampToValueAtTime(.0001, now + duration);
    noise.connect(filter).connect(env).connect(dest);
    noise.start(now, Math.random() * .05, duration);
  }

  playSwing(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    this.sweep(ctx, dest, 1640, 340, .13, .112);
    osc.frequency.setValueAtTime(175 + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.09);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(.045, now + .012);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playHit(ctx: AudioContext, dest: AudioNode, mat: ResourceNode['mat'], isCrit: boolean, blocked: boolean): void {
    const sound = IMPACT_SOUNDS[mat];
    const now = ctx.currentTime;
    const pitch = .96 + Math.random() * .08;
    const strength = blocked ? .48 : .92 + Math.random() * .16;
    const length = blocked ? .45 : 1;
    const noise = this.noise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const center = sound.noiseFrequency * pitch * (blocked ? .63 : 1);
    filter.frequency.setValueAtTime(center * 1.15, now);
    filter.frequency.exponentialRampToValueAtTime(center * .72, now + sound.noiseDuration * length);
    filter.Q.value = sound.noiseQ;
    const env = ctx.createGain();
    const decay = sound.noiseDuration * length;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(sound.noiseVolume * strength, now + .002);
    env.gain.exponentialRampToValueAtTime(.001, now + decay);
    noise.connect(filter).connect(env).connect(dest);
    noise.start(now, Math.random() * .06, decay + .01);

    for (const [frequency, duration, volume, delay = 0] of sound.tones) {
      this.playImpactTone(ctx, dest, frequency * pitch, now + delay * length, duration * length, volume * strength);
    }

    if (isCrit) {
      this.playImpactTone(ctx, dest, 987.77, now + .037, .16, .07);
      this.playImpactTone(ctx, dest, 1318.51, now + .068, .21, .056);
    }
  }

  playCombat(ctx: AudioContext, dest: AudioNode, kind: 'hit' | 'hurt'): void {
    const hurt = kind === 'hurt';
    if (hurt) this.sweep(ctx, dest, 720, 140, .17, .19);
    else this.sweep(ctx, dest, 2200, 510, .075, .16);
    const now = ctx.currentTime;
    this.playImpactTone(ctx, dest, hurt ? 112 : 235, now, 0.12, 0.18);
    this.playImpactTone(ctx, dest, hurt ? 76 : 512, now + 0.025, 0.15, 0.09);
  }

  private playImpactTone(
    ctx: AudioContext, dest: AudioNode, frequency: number, start: number, duration: number, volume: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(frequency * (frequency < 410 ? .925 : .997), start + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + .003);
    env.gain.exponentialRampToValueAtTime(.0002, start + duration);
    env.gain.linearRampToValueAtTime(0, start + duration + .006);
    osc.connect(env).connect(dest);
    osc.start(start);
    osc.stop(start + duration + .008);
  }

  playPickup(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    if (now - this.lastPickupTime > 0.8) this.pickupCombo = 0;
    this.lastPickupTime = now;

    const noteIdx = this.pickupCombo % this.pentatonic.length;
    this.pickupCombo++;
    const freq = this.pentatonic[noteIdx];
    this.playImpactTone(ctx, dest, freq * 2.01, now + .009, .083, .022);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(.117, now + .008);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playCoins(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    this.playImpactTone(ctx, dest, 1318.51, now, .088, .094);
    this.playImpactTone(ctx, dest, 1759.84, now + .034, .14, .075);
    this.playImpactTone(ctx, dest, 2093, now + .093, .21, .064);
    this.playImpactTone(ctx, dest, 1046.5, now + .098, .17, .04);
  }

  playHammerBuild(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    this.sweep(ctx, dest, 920, 230, .078, .17);
    this.playImpactTone(ctx, dest, 476, now + .013, .11, .062);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 850;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(.19, now + .003);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playAirshipHorn(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    this.sweep(ctx, dest, 430, 960, .25, .07);
    [146.83, 220.00, 293.66].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * .967, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + .1 + i * .024);
      osc.frequency.exponentialRampToValueAtTime(f * .993, now + .86);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(680, now + .19);
      filter.frequency.exponentialRampToValueAtTime(305, now + .82);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(.15 - i * .019, now + .145 + i * .019);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      osc.connect(filter);
      filter.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + 1.0);
    });
  }

  playDash(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    this.sweep(ctx, dest, 480, 2750, .21, .195);
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(.095, now + .009);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playUpgrade(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      const start = now + idx * .049 + idx * idx * .006;
      this.playImpactTone(ctx, dest, f, start, idx === 3 ? .57 : .29, .115);
      this.playImpactTone(ctx, dest, f * 2, start + .008, .14, .029);
    });
  }
}
