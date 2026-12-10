import * as Pitchfinder from "pitchfinder";
import { snapFrequency, type Scale } from "./autotune";

export interface PitchPoint { time: number; midi: number; target: number }
/** Sampled real vocal notes, not a decorative/random waveform. */
export function pitchCurve(samples: Float32Array, sampleRate: number, key: number, scale: Scale): PitchPoint[] {
  const detect = Pitchfinder.YIN({ sampleRate });
  const points: PitchPoint[] = [], size = 4096;
  const hop = Math.max(size, Math.floor(samples.length / 120));
  for (let i = 0; i + size <= samples.length; i += hop) {
    const frame = samples.subarray(i, i + size);
    if (frame.reduce((sum, n) => sum + n * n, 0) / size < 0.0001) continue;
    const freq = detect(frame);
    if (!freq || freq < 70 || freq > 1000) continue;
    points.push({ time: i / sampleRate, midi: 69 + 12 * Math.log2(freq / 440),
      target: 69 + 12 * Math.log2(snapFrequency(freq, key, scale) / 440) });
  }
  return points;
}