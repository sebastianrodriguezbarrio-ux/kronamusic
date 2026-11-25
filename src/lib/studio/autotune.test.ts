import { describe, expect, it } from "vitest";
import { detectPitch, snapFrequency } from "./autotune";

describe("autotune", () => {
  it("snaps a slightly flat A to 440 Hz", () => {
    expect(snapFrequency(432)).toBeCloseTo(440, 1);
  });
  it("in C major, C# snaps to C or D, never C#", () => {
    const f = snapFrequency(277.18, 0, "mayor");
    expect([261.63, 293.66].some((n) => Math.abs(n - f) < 0.5)).toBe(true);
  });
  it("detects a 220 Hz tone", () => {
    const sr = 44100, buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) buf[i] = Math.sin((2 * Math.PI * 220 * i) / sr) * 0.5;
    expect(detectPitch(buf, sr)).toBeGreaterThan(210);
    expect(detectPitch(buf, sr)).toBeLessThan(230);
  });
});
