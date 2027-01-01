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

/** Nearest in-scale note (MIDI number) for a detected frequency (key = root 0..11, C = 0). */
export function snapNote(freq: number, key = 0, scale: Scale = "cromatica"): number {
  const midi = 69 + 12 * Math.log2(freq / 440);
  const allowed = SCALES[scale].map((s) => (s + key) % 12);
  let best = Math.round(midi);
  let bestDist = Infinity;
  for (let m = Math.floor(midi) - 6; m <= Math.ceil(midi) + 6; m++) {
    if (!allowed.includes(((m % 12) + 12) % 12)) continue;
    const d = Math.abs(m - midi);
    if (d < bestDist) { bestDist = d; best = m; }
  }
  return best;
}
/** Nearest in-scale frequency for a detected frequency (key = root 0..11, C = 0). */
export function snapFrequency(freq: number, key = 0, scale: Scale = "cromatica"): number {
  if (!(freq > 0)) return freq;
  return 440 * 2 ** ((snapNote(freq, key, scale) - 69) / 12);
}
/** How much nearer (in semitones) another note must be before K-Tune leaves the note it is holding:
 * a voice sitting between two notes stays on one instead of flickering between both. */
export const NOTE_STICK = 0.3;
/** How strongly a pitch mark prefers to land exactly one period after the previous one. */
const MARK_PULL = 0.8;

/** Band-limited YIN pitch detection (75..900 Hz vocal range); returns 0 when no clear voice pitch. */
export function detectPitch(buf: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!;
  if (Math.sqrt(rms / buf.length) < 0.01) return 0;
  const len = buf.length >> 1;
  const minTau = Math.max(2, Math.floor(sampleRate / 900));
  const maxTau = Math.min(len - 1, Math.ceil(sampleRate / 75));
  if (minTau >= maxTau) return 0;
  const yin = new Float32Array(maxTau + 1);
  for (let t = 1; t <= maxTau; t++) {
    let acc = 0;
    for (let i = 0; i < len; i++) {
      const d = buf[i]! - buf[i + t]!;
      acc = Math.fround(acc + d * d);
    }
    yin[t] = acc;
  }
  yin[0] = 1;
  let running = 0;
  for (let t = 1; t <= maxTau; t++) {
    running += yin[t]!;
    yin[t] = running > 0 ? Math.fround(yin[t]! * (t / running)) : 1;
  }
  const threshold = 0.14;
  let tau = minTau;
  for (; tau <= maxTau; tau++) {
    if (yin[tau]! < threshold) {
      while (tau + 1 <= maxTau && yin[tau + 1]! < yin[tau]!) tau++;
      break;
    }
  }
  if (tau > maxTau || !(yin[tau]! < threshold) || 1 - yin[tau]! < 0.1) return 0;
  const x0 = tau - 1, x2 = tau + 1 <= maxTau ? tau + 1 : tau;
  let better: number;
  if (x2 === tau) better = yin[tau]! <= yin[x0]! ? tau : x0;
  else {
    const s0 = yin[x0]!, s1 = yin[tau]!, s2 = yin[x2]!;
    const denom = 2 * (2 * s1 - s2 - s0);
    better = denom !== 0 ? tau + (s2 - s0) / denom : tau;
  }
  const hz = sampleRate / better;
  return Number.isFinite(hz) && hz >= 75 && hz <= 900 ? hz : 0;
}

const tuneCache = new WeakMap<Float32Array, Map<string, Float32Array>>();

/** What the singer sang: pitch per frame and the pitch marks of the take. It depends only on the audio,
 * so it is measured once per take and reused for every knob position, key and scale. */
export interface VoiceMap { med: Float32Array; marks: Int32Array }
const SIZE = 2048, HOP = 512;
const frameFreq = (med: Float32Array, pos: number) => {
  const v = med[Math.max(0, Math.min(med.length - 1, Math.round((pos - SIZE / 2) / HOP)))] ?? 0;
  return v >= 75 && v <= 900 ? v : 0;
};
export function analyzeVoice(input: Float32Array, sampleRate: number): VoiceMap {
  const size = SIZE, hop = HOP, dec = 4;
  const frames = Math.max(0, Math.floor((input.length - size) / hop) + 1);
  // 1) detect pitch on anti-aliased decimated frames (vocal band 75..900 Hz)
  const small = new Float32Array(size / dec);
  const raw = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    for (let i = 0; i < small.length; i++) {
      const base = start + i * dec;
      small[i] = 0.25 * (input[base]! + input[base + 1]! + input[base + 2]! + input[base + 3]!);
    }
    raw[f] = detectPitch(small, sampleRate / dec);
  }
  // 2) median filter + 1-2 frame dropout bridging inside sustained vowels; wider median folds octave errors back
  // (a frame read one octave low is what made a deep "shadow voice").
  const near = new Float32Array(frames), med = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const w: number[] = [];
    for (let k = f - 2; k <= f + 2; k++) if (k >= 0 && k < frames && raw[k]! > 0) w.push(raw[k]!);
    if (raw[f]! > 0 && w.length) {
      near[f] = w.sort((a, b) => a - b)[w.length >> 1]!;
    } else {
      const left = f > 0 && raw[f - 1]! > 0 ? raw[f - 1]! : f > 1 && raw[f - 2]! > 0 ? raw[f - 2]! : 0;
      const right = f + 1 < frames && raw[f + 1]! > 0 ? raw[f + 1]! : f + 2 < frames && raw[f + 2]! > 0 ? raw[f + 2]! : 0;
      near[f] = left > 0 && right > 0 && Math.max(left, right) / Math.min(left, right) < 1.35 ? 0.5 * (left + right) : 0;
    }
  }
  for (let f = 0; f < frames; f++) {
    let v = near[f]!;
    if (v > 0) {
      const w: number[] = [];
      for (let k = Math.max(0, f - 30); k <= Math.min(frames - 1, f + 30); k++) if (near[k]! > 0) w.push(near[k]!);
      if (w.length >= 3) {
        const ref = w.sort((a, b) => a - b)[w.length >> 1]!;
        while (v < ref * 0.6) v *= 2;
        while (v > ref * 1.68) v /= 2;
      }
    }
    med[f] = v;
  }
  // 3) Chained pitch marks: each mark is searched one period after the previous one and pulled towards
  // that exact spot, so grains never hop between two similar peaks of the same cycle (a cracking voice).
  const marks: number[] = [];
  for (let pos = 0, last = -1; frames && pos < input.length;) {
    const freq = frameFreq(med, pos);
    if (!freq) { pos += hop; last = -1; continue; }
    const period = sampleRate / freq;
    const chained = last >= 0 && pos - last < 2 * period;
    const lo = Math.round(chained ? last + period * 0.75 : pos), hi = Math.min(input.length, Math.round(chained ? last + period * 1.25 : pos + period));
    if (lo >= hi) break;
    const expected = last + period, slope = chained ? MARK_PULL * Math.max(input[last]!, 0) / period : 0;
    let mark = lo, peak = -Infinity;
    for (let i = lo; i < hi; i++) {
      const score = input[i]! - slope * Math.abs(i - expected);
      if (score > peak) { peak = score; mark = i; }
    }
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
  let ratio = transpose, j = 0, fresh = true, held = NaN;
  for (let center = 0; center < input.length && marks.length;) {
    const freq = freqAt(center);
    if (!freq) { center += hop; ratio = transpose; fresh = true; held = NaN; continue; }
    const period = sampleRate / freq;
    while (j + 1 < marks.length && Math.abs(marks[j + 1]! - center) <= Math.abs(marks[j]! - center)) j++;
    const epoch = marks[j]!;
    if (Math.abs(epoch - center) > 1.5 * period) { center += period; fresh = true; continue; }
    if (fresh) { center = epoch; fresh = false; }
    // Stay on the held note until another one is clearly nearer: no trembling at the edge between two notes.
    const midi = 69 + 12 * Math.log2(freq / 440);
    let note = snapNote(freq, key, scale);
    if (held === held && note !== held && Math.abs(midi - held) - Math.abs(midi - note) < NOTE_STICK) note = held;
    held = note;
    const target = 2 ** (Math.log2(440 * 2 ** ((note - 69) / 12) / freq) * amount) * transpose;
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
    const tuned = out[i]! / Math.max(norm[i]!, 0.5);
    out[i] = tuned * w[i]! + input[i]! * (1 - w[i]!);
  }
  // 5) Gentle 65 Hz DC/sub-bass blocker on tuned output so PSOLA never adds low-end rumble.
  const hp = Math.exp((-2 * Math.PI * 65) / sampleRate);
  let prevIn = 0, prevOut = 0;
  for (let i = 0; i < out.length; i++) {
    const x = out[i]!;
    const y = hp * (prevOut + x - prevIn);
    prevIn = x; prevOut = y;
    out[i] = y * w[i]! + x * (1 - w[i]!);
  }
  // One result per take: earlier knob positions are dropped so they do not pile up in memory.
  tuneCache.set(input, new Map([[cacheKey, out]]));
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
