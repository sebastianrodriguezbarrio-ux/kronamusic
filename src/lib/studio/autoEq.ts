export interface EqProposal { low: number; mid: number; high: number; energy: number[]; silent: boolean }
/** Conservative broad-band balance, not a genre reference or a mastering guarantee.
 * Runs on the rendered mix in the analysis worker, never on the microphone. */
export function analyzeMixEq(samples: Float32Array, sampleRate: number): EqProposal {
  const energy = [0, 0, 0];
  const a = 1 - Math.exp(-2 * Math.PI * 200 / sampleRate);
  const b = 1 - Math.exp(-2 * Math.PI * 4000 / sampleRate);
  let low = 0, belowHigh = 0;
  for (const sample of samples) {
    const x = Number.isFinite(sample) ? sample : 0;
    low += a * (x - low); belowHigh += b * (x - belowHigh);
    energy[0]! += low * low;
    energy[1]! += (belowHigh - low) ** 2;
    energy[2]! += (x - belowHigh) ** 2;
  }
  const total = energy.reduce((sum, n) => sum + n, 0);
  if (!samples.length || total / samples.length < 1e-8) return { low: 0, mid: 0, high: 0, energy, silent: true };
  const shares = energy.map((n) => n / total);
  return { low: shares[0]! > 0.6 ? -2 : 0, mid: shares[1]! > 0.8 ? -1.5 : 0,
    high: shares[2]! > 0.35 ? -2 : shares[2]! < 0.025 ? 1 : 0, energy: shares, silent: false };
}