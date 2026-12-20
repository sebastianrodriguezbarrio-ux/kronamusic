import type { StudioTrack } from "./multitrack";

/** Sample only a small window every 20ms; never analyse the whole mix on the audio thread. */
export function pocketCurve(tracks: readonly StudioTrack[], seconds: number, from = 0): Float32Array {
  const voices = tracks.filter((t) => t.id !== "track-0" && t.buffer && !t.mute && (!tracks.some((x) => x.solo && x.buffer && !x.mute) || t.solo));
  const values = new Float32Array(Math.max(2, Math.ceil(seconds * 50) + 1));
  let envelope = 0;
  for (let i = 0; i < values.length; i++) {
    let power = 0;
    for (const t of voices) {
      const b = t.buffer!;
      const at = Math.floor((from + i / 50 - t.offset) * b.sampleRate);
      if (at < 0 || at >= b.length) continue;
      const data = b.getChannelData(0);
      let sum = 0, count = 0;
      for (let n = at; n < Math.min(b.length, at + b.sampleRate * 0.02); n += 8) { sum += (data[n] ?? 0) ** 2; count++; }
      power += sum / Math.max(1, count) * t.gain ** 2;
    }
    const target = Math.sqrt(power) > 0.015 ? Math.min(1, Math.sqrt(power) / 0.08) : 0;
    envelope += (target - envelope) * (target > envelope ? 0.65 : 0.12);
    values[i] = envelope ? -2.5 * envelope : 0;
  }
  return values;
}

/** Same midrange pocket for live playback and offline export; bass and highs stay untouched. */
export function createPocket(ctx: BaseAudioContext, destination: AudioNode, tracks: readonly StudioTrack[], seconds: number, from = 0, at = 0) {
  const filter = ctx.createBiquadFilter();
  filter.type = "peaking"; filter.frequency.value = 2000; filter.Q.value = 0.8;
  filter.gain.setValueCurveAtTime(pocketCurve(tracks, seconds, from), at, Math.max(0.02, seconds));
  filter.connect(destination);
  return filter;
}