export interface TrackPlayback { source: AudioBufferSourceNode; envelope: GainNode }
/** Only the selected source is crossfaded; the global clock and other tracks are untouched. */
export function swapTrackAudio(ctx: AudioContext, previous: TrackPlayback, input: AudioNode, buffer: AudioBuffer, position: number, offset: number): TrackPlayback | null {
  const at = ctx.currentTime + 0.01, local = position + 0.01 - offset;
  if (local >= buffer.duration) return null;
  const source = ctx.createBufferSource(), envelope = ctx.createGain();
  source.buffer = buffer; source.connect(envelope).connect(input);
  const start = at + Math.max(0, -local), fade = 0.03;
  envelope.gain.setValueAtTime(0, start); envelope.gain.linearRampToValueAtTime(1, start + fade);
  previous.envelope.gain.cancelScheduledValues(start);
  previous.envelope.gain.setValueAtTime(previous.envelope.gain.value, start);
  previous.envelope.gain.linearRampToValueAtTime(0, start + fade);
  previous.source.stop(start + fade);
  previous.source.onended = () => { previous.source.disconnect(); previous.envelope.disconnect(); };
  source.start(start, Math.max(0, local));
  return { source, envelope };
}
