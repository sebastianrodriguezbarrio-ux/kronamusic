import * as Pitchfinder from "pitchfinder";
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
  return Pitchfinder.YIN({ sampleRate, threshold: 0.12 })(buf) ?? 0;
}

const tuneCache = new WeakMap<Float32Array, Map<string, Float32Array>>();

/** Pitch-synchronous overlap-add preserves duration while changing vocal pitch.
 * Hard mode locks immediately; natural mode glides. No live microphone monitor. */
export function autotune(input: Float32Array, sampleRate: number, opts: { key?: number; scale?: Scale; strength?: number } = {}): Float32Array {
  const { key = 0, scale = "cromatica", strength = 1 } = opts;
  const cacheKey = `${key}|${scale}|${strength}|${sampleRate}`;
  const hit = tuneCache.get(input)?.get(cacheKey);
  if (hit) return hit;
  const size = 2048, hop = 512, dec = 4;
  const frames = Math.max(0, Math.floor((input.length - size) / hop) + 1);
  // 1) detect pitch on decimated frames (16x cheaper)
  const small = new Float32Array(size / dec);
  const raw = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    for (let i = 0; i < small.length; i++) small[i] = input[start + i * dec]!;
    raw[f] = detectPitch(small, sampleRate / dec);
  }
  // 2) median filter removes octave glitches
  const med = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const w: number[] = [];
    for (let k = f - 2; k <= f + 2; k++) if (k >= 0 && k < frames && raw[k]! > 0) w.push(raw[k]!);
    med[f] = raw[f]! > 0 && w.length ? w.sort((a, b) => a - b)[w.length >> 1]! : 0;
  }
  // 3) Align grains to input pitch epochs; synthesis spacing sets the new pitch.
  const amount = Math.max(0, Math.min(1, strength));
  if (!amount || !frames) return input.slice();
  const speed = amount >= 0.9 ? 1 : 0.08 + 0.65 * amount;
  const out = new Float32Array(input.length);
  const norm = new Float32Array(input.length);
  let ratio = 1;
  for (let center = 0; center < input.length;) {
    const f = Math.max(0, Math.min(frames - 1, Math.round((center - size / 2) / hop)));
    const freq = med[f] ?? 0;
    if (!freq || freq < 70 || freq > 1000) { center += hop; ratio = 1; continue; }
    const period = sampleRate / freq;
    const target = 2 ** (Math.log2(snapFrequency(freq, key, scale) / freq) * amount);
    ratio += (target - ratio) * speed;
    let epoch = Math.round(center), peak = -Infinity;
    for (let i = Math.max(0, Math.round(center - period / 2)); i < Math.min(input.length, center + period / 2); i++) {
      if (input[i]! > peak) { peak = input[i]!; epoch = i; }
    }
    const radius = Math.ceil(period);
    for (let i = -radius; i <= radius; i++) {
      const dest = Math.round(center) + i, src = epoch + i;
      if (dest < 0 || dest >= input.length || src < 0 || src >= input.length) continue;
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * i / radius);
      out[dest] = out[dest]! + input[src]! * weight;
      norm[dest] = norm[dest]! + weight;
    }
    center += period / ratio;
  }
  // 4) Crossfade (~6 ms) between tuned and untouched audio so voiced/unvoiced edges never click.
  const glide = Math.max(1, Math.round(sampleRate * 0.006)), w = new Float32Array(out.length);
  let env = 0;
  for (let i = 0; i < out.length; i++) { const t = norm[i]! > 0.25 ? 1 : 0; env += (t - env) / glide; w[i] = env; }
  env = w[out.length - 1] ?? 0;
  for (let i = out.length - 1; i >= 0; i--) { env += (Math.min(w[i]!, norm[i]! > 0.25 ? 1 : 0) - env) / glide; w[i] = Math.min(w[i]!, Math.max(env, 0)); }
  for (let i = 0; i < out.length; i++) {
    const tuned = norm[i]! > 1e-3 ? out[i]! / norm[i]! : input[i]!;
    out[i] = tuned * w[i]! + input[i]! * (1 - w[i]!);
  }
  let m = tuneCache.get(input);
  if (!m) { m = new Map(); tuneCache.set(input, m); }
  m.set(cacheKey, out);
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
