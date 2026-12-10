import { NOTE_NAMES } from "./autotune";

export interface BeatKey { key: number; scale: "mayor" | "menor"; confidence: number; label: string }
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/** Bounded spectral chroma analysis: percussion/silence alone never imply a key. */
export function detectBeatKey(samples: Float32Array, sampleRate: number): BeatKey | null {
  const stride = Math.max(1, Math.floor(sampleRate / 11025));
  const rate = sampleRate / stride, size = 8192;
  if (samples.length < size * stride) return null;
  const chroma = new Array<number>(12).fill(0);
  const hop = Math.max(size * stride, Math.floor(samples.length / 64));
  const real = new Float64Array(size), imag = new Float64Array(size);
  for (let start = 0; start + size * stride <= samples.length; start += hop) {
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const value = samples[start + i * stride] ?? 0;
      energy += value * value;
      real[i] = value * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
      imag[i] = 0;
    }
    if (energy / size < 0.00001) continue;
    // In-place radix-2 FFT; fixed memory and at most 64 windows.
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { const tmp = real[i]!; real[i] = real[j]!; real[j] = tmp; }
    }
    for (let len = 2; len <= size; len *= 2) {
      const angle = -2 * Math.PI / len;
      for (let startBin = 0; startBin < size; startBin += len) {
        for (let j = 0; j < len / 2; j++) {
          const a = startBin + j, b = a + len / 2;
          const cos = Math.cos(angle * j), sin = Math.sin(angle * j);
          const r = real[b]! * cos - imag[b]! * sin;
          const im = real[b]! * sin + imag[b]! * cos;
          real[b] = real[a]! - r; imag[b] = imag[a]! - im;
          real[a] = real[a]! + r; imag[a] = imag[a]! + im;
        }
      }
    }
    const frameChroma = new Array<number>(12).fill(0);
    for (let bin = Math.ceil(65 * size / rate); bin < Math.min(size / 2 - 1, 2200 * size / rate); bin++) {
      const power = real[bin]! ** 2 + imag[bin]! ** 2;
      const previous = real[bin - 1]! ** 2 + imag[bin - 1]! ** 2;
      const next = real[bin + 1]! ** 2 + imag[bin + 1]! ** 2;
      if (power <= previous || power <= next || power < 0.1) continue;
      const midi = 69 + 12 * Math.log2(bin * rate / size / 440);
      if (Math.abs(midi - Math.round(midi)) > 0.35) continue;
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      frameChroma[pc] = frameChroma[pc]! + Math.sqrt(power);
    }
    const total = frameChroma.reduce((a, b) => a + b, 0);
    if (total) frameChroma.forEach((value, i) => { chroma[i] = chroma[i]! + value / total; });
  }
  const total = chroma.reduce((a, b) => a + b, 0);
  if (!total || chroma.filter((v) => v / total > 0.06).length < 3) return null;
  const mean = total / 12;
  const variance = chroma.reduce((sum, n) => sum + (n - mean) ** 2, 0);
  if (variance < total * total * 0.001) return null;
  const candidates: { key: number; scale: "mayor" | "menor"; score: number }[] = [];
  for (const scale of ["mayor", "menor"] as const) {
    const profile = scale === "mayor" ? MAJOR : MINOR;
    const avg = profile.reduce((a, b) => a + b, 0) / 12;
    const norm = Math.sqrt(profile.reduce((sum, n) => sum + (n - avg) ** 2, 0) * variance);
    for (let key = 0; key < 12; key++) {
      let dot = 0;
      for (let i = 0; i < 12; i++) dot += (chroma[(i + key) % 12]! - mean) * (profile[i]! - avg);
      candidates.push({ key, scale, score: dot / norm });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0]!, second = candidates[1]!;
  if (best.score < 0.45) return null;
  const confidence = Math.min(0.95, Math.max(0, (best.score - 0.4) * 0.8 + (best.score - second.score) * 2));
  return { key: best.key, scale: best.scale, confidence, label: `${NOTE_NAMES[best.key]} ${best.scale}` };
}