/**
 * Seconds of a fresh take that precede the beat the singer actually heard.
 * The recorder starts before playback does, the phone plays the beat late and the mic delivers late;
 * removing that head makes the take land on the beat instead of behind it.
 */
export function takeLatency(t: { playAt: number; recAt: number; base?: number; output?: number; input?: number; correction?: number }): number {
  const total = t.playAt - t.recAt + (t.base || 0) + (t.output || 0) + (t.input || 0) + (t.correction || 0);
  return Number.isFinite(total) ? Math.min(0.5, Math.max(0, total)) : 0;
}
/** Copy of the buffer without its first `seconds`; returns the same buffer when nothing must be removed. */
export function trimHead(ctx: BaseAudioContext, buffer: AudioBuffer, seconds: number): AudioBuffer {
  const skip = Math.floor(seconds * buffer.sampleRate);
  if (skip <= 0 || skip >= buffer.length) return buffer;
  const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length - skip, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(skip), c);
  return out;
}
