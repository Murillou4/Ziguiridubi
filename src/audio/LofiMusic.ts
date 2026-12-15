import { AudioSettings } from '../domain/types.ts';

export class LofiMusic {
  private isLoopRunning: boolean = false;
  // Upper chord voices form a four-bar question and answer.
  private readonly melody = [[2, 4, 3], [2, 1, -1], [1, 3, 2], [3, 2, -1]];
  private stepIndex: number = 0;
  private stepAccumulatorSec: number = 0;
  private readonly stepDurationSec: number = 0.415;
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private settings: AudioSettings | null = null;
  private night = false;

  // Acordes Lo-Fi suaves (Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
  public readonly chords = [
    [174.61, 220.00, 261.63, 329.63, 392.00],
    [164.81, 196.00, 246.94, 293.66, 392.00],
    [146.83, 174.61, 220.00, 261.63, 329.63],
    [130.81, 196.00, 246.94, 293.66, 329.63]
  ];

  startVinylTexture(ctx: AudioContext, destination: AudioNode): void {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      const crackle = Math.random() > 0.9978 ? Math.random() * 0.3 - 0.15 : 0;
      data[i] = white * .0055 + crackle * .11 + (i ? data[i-1] * .22 : 0);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1050;
    filter.Q.value = 0.8;

    noise.connect(filter);
    filter.connect(destination);
    noise.start();
  }

  startLoop(ctx: AudioContext, musicGain: GainNode, settings: AudioSettings): void {
    this.ctx = ctx;
    this.musicGain = musicGain;
    this.settings = settings;
    this.isLoopRunning = true;
    this.stepAccumulatorSec = 0;
    this.stepIndex = 0;
    this.night = false;
    this.playStep(ctx, musicGain, settings);
  }

  stopLoop(): void {
    this.isLoopRunning = false;
    this.stepAccumulatorSec = 0;
  }

  update(dt: number, settings?: AudioSettings, isCatchingUp: boolean = false, daylight = 1): void {
    if (!this.isLoopRunning || !this.ctx || !this.musicGain) return;
    const currentSettings = settings ?? this.settings;
    if (!currentSettings || this.ctx.state !== 'running' || currentSettings.musicMuted) return;

    if (isCatchingUp) {
      this.stepAccumulatorSec = 0;
      return;
    }

    if (daylight < .24) this.night = true;
    else if (daylight > .34) this.night = false;
    this.stepAccumulatorSec += dt;
    while (this.stepAccumulatorSec >= this.stepDurationSec) {
      this.stepAccumulatorSec -= this.stepDurationSec;
      this.playStep(this.ctx, this.musicGain, currentSettings);
    }
  }

  private playStep(ctx: AudioContext, musicGain: GainNode, settings: AudioSettings): void {
    if (!ctx || ctx.state !== 'running' || settings.musicMuted) return;
    const stepInBar = this.stepIndex % 8;

    const bar = Math.floor(this.stepIndex / 8) % this.chords.length;
    const chord = this.chords[bar];
    if (stepInBar === 0) {
      this.playChord(ctx, musicGain, chord, this.night ? 3.65 : 3.25);
      this.playPluck(ctx, musicGain, chord[0] * .5, 1.75, 0, .076);
    }
    const index = stepInBar === 3 ? 0 : stepInBar === 5 ? 1 : stepInBar === 6 ? 2 : -1;
    if (index >= 0 && (!this.night || index !== 1)) {
      const voice = this.melody[bar][index];
      if (voice >= 0) {
        const delay = stepInBar % 2 ? .034 : 0;
        this.playPluck(ctx, musicGain, chord[voice] * 2, this.night ? 1.22 : .83, delay, index === 1 ? .031 : .047);
      }
    }
    if (stepInBar === 0 || (!this.night && stepInBar === 5)) this.playKick(ctx, musicGain);
    else if (stepInBar === 2 || stepInBar === 6) this.playRim(ctx, musicGain);

    this.stepIndex++;
  }

  private playChord(ctx: AudioContext, dest: AudioNode, freqs: number[], duration: number): void {
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.night ? 620 : 740, now);
    filter.frequency.exponentialRampToValueAtTime(this.night ? 365 : 460, now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(this.night ? .082 : .095, now + .16);
    env.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    filter.connect(env);
    env.connect(dest);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (1 + (idx % 2 ? .0012 : -.0008)), now);
      osc.connect(filter);
      osc.start(now + idx * 0.025);
      osc.stop(now + duration + 0.05);
    });
  }

  private playPluck(ctx: AudioContext, dest: AudioNode, freq: number, duration: number, delay: number, level: number): void {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(level, now + .022);
    env.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private playKick(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.14);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(this.night ? .072 : .105, now + .004);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playRim(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime + .014;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.05);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(this.night ? .018 : .033, now + .003);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}
