/** Pure pitch helpers for the free Auto-Tune (tested in autotune.test.ts). */
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export type Scale = "cromatica" | "mayor" | "menor";
const SCALES: Record<Scale, number[]> = {
  cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  mayor: [0, 2, 4, 5, 7, 9, 11],
  menor: [0, 2, 3, 5, 7, 8, 10],
};

/** Nearest in-scale frequency for a detected frequency (key = root 0..11, C = 0). */
export function snapFrequency(freq: number, key = 0, scale: Scale = "cromatica"): number {
  if (!(freq > 0)) return freq;
  const midi = 69 + 12 * Math.log2(freq / 440);
  const allowed = SCALES[scale].map((s) => (s + key) % 12);
  let best = Math.round(midi);
  let bestDist = Infinity;
  for (let m = Math.floor(midi) - 6; m <= Math.ceil(midi) + 6; m++) {
    if (!allowed.includes(((m % 12) + 12) % 12)) continue;
    const d = Math.abs(m - midi);
    if (d < bestDist) { bestDist = d; best = m; }
  }
  return 440 * 2 ** ((best - 69) / 12);
}

/** Autocorrelation pitch detection; returns 0 when no clear voice pitch. */
export function detectPitch(buf: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!;
  if (Math.sqrt(rms / buf.length) < 0.01) return 0;
  const minLag = Math.floor(sampleRate / 1000);
  const maxLag = Math.min(Math.floor(sampleRate / 70), buf.length - 1);
  let bestLag = 0, best = 0, energy = 0;
  for (let i = 0; i < buf.length; i++) energy += buf[i]! * buf[i]!;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < buf.length; i++) sum += buf[i]! * buf[i + lag]!;
    if (sum > best) { best = sum; bestLag = lag; }
  }
  if (!bestLag || best / energy < 0.3) return 0;
  return sampleRate / bestLag;
}

/**
 * Offline pitch correction by overlap-add resampling of grains.
 * strength 0..1 (1 = robotic/T-Pain, lower = natural).
 */
export function autotune(input: Float32Array, sampleRate: number, opts: { key?: number; scale?: Scale; strength?: number } = {}): Float32Array {
  const { key = 0, scale = "cromatica", strength = 1 } = opts;
  const size = 2048, hop = 512;
  const out = new Float32Array(input.length);
  const norm = new Float32Array(input.length);
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  for (let start = 0; start + size < input.length; start += hop) {
    const frame = input.subarray(start, start + size);
    const f = detectPitch(frame, sampleRate);
    let ratio = 1;
    if (f > 0) {
      const target = snapFrequency(f, key, scale);
      ratio = 2 ** (Math.log2(target / f) * strength);
    }
    for (let i = 0; i < size; i++) {
      const pos = (i - size / 2) * ratio + size / 2;
      const p0 = Math.floor(pos);
      let v = 0;
      if (p0 >= 0 && p0 + 1 < size) v = frame[p0]! + (frame[p0 + 1]! - frame[p0]!) * (pos - p0);
      out[start + i]! += v * win[i]!;
      norm[start + i]! += win[i]!;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = norm[i]! > 1e-3 ? out[i]! / norm[i]! : input[i]!;
  return out;
}

/** Encodes mono samples as a 16-bit WAV blob. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}
