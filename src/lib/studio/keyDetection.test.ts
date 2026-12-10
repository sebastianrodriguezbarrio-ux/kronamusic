import { describe, expect, it } from "vitest";
import { detectBeatKey } from "./keyDetection";

// Weighted notes of a known key, including triads: no external recording needed.
function progression(root: number, minor: boolean) {
  const rate = 22050, samples = new Float32Array(rate * 6);
  const pitches = minor ? [0, 0, 0, 3, 3, 7, 7, 7, 10, 5, 2, 8] : [0, 0, 0, 4, 4, 7, 7, 7, 11, 5, 2, 9];
  for (let i = 0; i < samples.length; i++) {
    const semitone = pitches[Math.floor(i / (rate / 2))] ?? 0;
    const frequency = 440 * 2 ** ((48 + root + semitone - 69) / 12);
    samples[i] = 0.5 * Math.sin(2 * Math.PI * frequency * i / rate);
  }
  return { samples, rate };
}
describe("tonalidad del beat", () => {
  it("sugiere Do mayor para una progresión mayor conocida", () => {
    const { samples, rate } = progression(0, false);
    expect(detectBeatKey(samples, rate)).toMatchObject({ key: 0, scale: "mayor" });
  });
  it("sugiere Fa# menor para una progresión menor transpuesta", () => {
    const { samples, rate } = progression(6, true);
    expect(detectBeatKey(samples, rate)).toMatchObject({ key: 6, scale: "menor" });
  });
  it("no configura una tonalidad para silencio o una sola nota", () => {
    expect(detectBeatKey(new Float32Array(44100), 44100)).toBeNull();
    expect(detectBeatKey(Float32Array.from({ length: 44100 }, (_, i) => Math.sin(2 * Math.PI * 440 * i / 44100)), 44100)).toBeNull();
  });
});