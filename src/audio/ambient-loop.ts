/** Crossfade the decoded tail into the intro once. Playback then wraps past the blended intro. */
export function prepareAmbientLoop(buffer: AudioBuffer): number {
  const overlap = Math.min(Math.floor(buffer.length / 8), Math.round(buffer.sampleRate * .32));
  if (overlap < 2) return 0;
  const tail = buffer.length - overlap;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0; i < overlap; i++) {
      const angle = i * Math.PI * .5 / (overlap - 1);
      samples[tail + i] = samples[tail + i] * Math.cos(angle) + samples[i] * Math.sin(angle);
    }
  }
  return overlap / buffer.sampleRate;
}
