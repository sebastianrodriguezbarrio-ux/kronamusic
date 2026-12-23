import * as Pitchfinder from "pitchfinder";
/** Pure pitch helpers for the free Auto-Tune (tested in autotune.test.ts). */
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export type Scale = "cromatica" | "mayor" | "menor";
const SCALES: Record<Scale, number[]> = {
  cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  mayor: [0, 2, 4, 5, 7, 9, 11],
  menor: [0, 2, 3, 5, 7, 8, 10],
};

/** Pitch classes (0..11) allowed by a key and scale. */
export function scaleNotes(key: number, scale: Scale): number[] { return SCALES[scale].map((n) => (n + key) % 12); }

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

/** What the singer sang: pitch per frame and the pitch marks of the take. It depends only on the audio,
 * so it is measured once per take and reused for every knob position, key and scale. */
export interface VoiceMap { med: Float32Array; marks: Int32Array }
const SIZE = 2048, HOP = 512;
const frameFreq = (med: Float32Array, pos: number) => {
  const v = med[Math.max(0, Math.min(med.length - 1, Math.round((pos - SIZE / 2) / HOP)))] ?? 0;
  return v >= 70 && v <= 1000 ? v : 0;
};
export function analyzeVoice(input: Float32Array, sampleRate: number): VoiceMap {
  const size = SIZE, hop = HOP, dec = 4;
  const frames = Math.max(0, Math.floor((input.length - size) / hop) + 1);
  // 1) detect pitch on decimated frames (16x cheaper)
  const small = new Float32Array(size / dec);
  const raw = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    for (let i = 0; i < small.length; i++) small[i] = input[start + i * dec]!;
    raw[f] = detectPitch(small, sampleRate / dec);
  }
  // 2) median filter removes glitches; a wider median folds octave errors back
  // (a frame read one octave low is what made a deep "shadow voice").
  const near = new Float32Array(frames), med = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const w: number[] = [];
    for (let k = f - 2; k <= f + 2; k++) if (k >= 0 && k < frames && raw[k]! > 0) w.push(raw[k]!);
    near[f] = raw[f]! > 0 && w.length ? w.sort((a, b) => a - b)[w.length >> 1]! : 0;
  }
  for (let f = 0; f < frames; f++) {
    let v = near[f]!;
    if (v > 0) {
      const w: number[] = [];
      for (let k = Math.max(0, f - 30); k <= Math.min(frames - 1, f + 30); k++) if (near[k]! > 0) w.push(near[k]!);
      const ref = w.sort((a, b) => a - b)[w.length >> 1]!;
      while (v < ref * 0.62) v *= 2;
      while (v > ref * 1.62) v /= 2;
    }
    med[f] = v;
  }
  // 3) Chained pitch marks: each mark is searched one period after the previous one,
  // so grains never hop between two similar peaks of the same cycle.
  const marks: number[] = [];
  for (let pos = 0, last = -1; frames && pos < input.length;) {
    const freq = frameFreq(med, pos);
    if (!freq) { pos += hop; last = -1; continue; }
    const period = sampleRate / freq;
    const chained = last >= 0 && pos - last < 2 * period;
    const lo = Math.round(chained ? last + period * 0.75 : pos), hi = Math.min(input.length, Math.round(chained ? last + period * 1.25 : pos + period));
    if (lo >= hi) break;
    let mark = lo, peak = -Infinity;
    for (let i = lo; i < hi; i++) if (input[i]! > peak) { peak = input[i]!; mark = i; }
    marks.push(mark); last = mark; pos = mark + 1;
  }
  return { med, marks: Int32Array.from(marks) };
}

/** Pitch-synchronous overlap-add preserves duration while changing vocal pitch.
 * Hard mode locks immediately; natural mode glides. No live microphone monitor.
 * `shift` transposes the voice in semitones (+12 / -12 octave layers) keeping its duration.
 * `map` reuses an earlier analysis of the same take instead of listening to it again. */
export function autotune(input: Float32Array, sampleRate: number, opts: { key?: number; scale?: Scale; strength?: number; shift?: number; map?: VoiceMap | undefined } = {}): Float32Array {
  const { key = 0, scale = "cromatica", strength = 1, shift = 0 } = opts;
  const cacheKey = `${key}|${scale}|${strength}|${shift}|${sampleRate}`;
  const hit = tuneCache.get(input)?.get(cacheKey);
  if (hit) return hit;
  const hop = HOP;
  const amount = Math.max(0, Math.min(1, strength));
  const transpose = 2 ** (shift / 12), down = transpose < 1;
  if ((!amount && !shift) || input.length < SIZE) return input.slice();
  const { med, marks } = opts.map ?? analyzeVoice(input, sampleRate);
  const freqAt = (pos: number) => frameFreq(med, pos);
  // Synthesis spacing sets the new pitch; every grain is copied from its nearest mark.
  const speed = amount >= 0.9 ? 1 : 0.08 + 0.65 * amount;
  const out = new Float32Array(input.length);
  const norm = new Float32Array(input.length);
  // Lowered voices leave gaps between grains; `span` marks them as voiced so the raw take never leaks in.
  const span = down ? new Uint8Array(input.length) : null;
  let ratio = transpose, j = 0, fresh = true;
  for (let center = 0; center < input.length && marks.length;) {
    const freq = freqAt(center);
    if (!freq) { center += hop; ratio = transpose; fresh = true; continue; }
    const period = sampleRate / freq;
    while (j + 1 < marks.length && Math.abs(marks[j + 1]! - center) <= Math.abs(marks[j]! - center)) j++;
    const epoch = marks[j]!;
    if (Math.abs(epoch - center) > 1.5 * period) { center += period; fresh = true; continue; }
    if (fresh) { center = epoch; fresh = false; }
    const target = 2 ** (Math.log2(snapFrequency(freq, key, scale) / freq) * amount) * transpose;
    ratio += (target - ratio) * speed;
    const radius = Math.ceil(period), at = Math.round(center);
    for (let i = -radius; i <= radius; i++) {
      const dest = at + i, src = epoch + i;
      if (dest < 0 || dest >= input.length || src < 0 || src >= input.length) continue;
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * i / radius);
      out[dest] = out[dest]! + input[src]! * weight;
      norm[dest] = norm[dest]! + weight;
    }
    span?.fill(1, Math.max(0, at - radius), Math.min(input.length, at + Math.ceil(period / ratio)));
    center += period / ratio;
  }
  // 4) Crossfade (~6 ms) between tuned and untouched audio so voiced/unvoiced edges never click.
  const glide = Math.max(1, Math.round(sampleRate * 0.006)), w = new Float32Array(out.length);
  const voiced = (i: number) => (span ? span[i] === 1 : norm[i]! > 0.25) ? 1 : 0;
  let env = 0;
  for (let i = 0; i < out.length; i++) { env += (voiced(i) - env) / glide; w[i] = env; }
  env = w[out.length - 1] ?? 0;
  for (let i = out.length - 1; i >= 0; i--) { env += (Math.min(w[i]!, voiced(i)) - env) / glide; w[i] = Math.min(w[i]!, Math.max(env, 0)); }
  for (let i = 0; i < out.length; i++) {
    // Sparse grain edges must not amplify tiny residual weights into metallic bursts.
    const tuned = out[i]! / Math.max(norm[i]!, 1);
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
