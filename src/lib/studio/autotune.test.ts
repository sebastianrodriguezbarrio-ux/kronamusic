import { describe, expect, it } from "vitest";
import { autotune, detectPitch, snapFrequency } from "./autotune";
import * as Pitchfinder from "pitchfinder";

describe("autotune", () => {
  it("hard tune corrige una voz desafinada a La sin cambiar duración", () => {
    const rate = 44100;
    const input = Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin(2 * Math.PI * 432 * i / rate));
    const output = autotune(input, rate, { strength: 1 });
    const frequency = Pitchfinder.YIN({ sampleRate: rate })(output.subarray(15000, 19096));
    expect(output.length).toBe(input.length);
    expect(frequency).not.toBeNull();
    expect(Math.abs((frequency ?? 0) - 440)).toBeLessThan(2);
  });
  it("OFF conserva exactamente la toma y el silencio no genera señal", () => {
    const input = new Float32Array([0.2, -0.5, 0.3]);
    expect(autotune(input, 44100, { strength: 0 })).toEqual(input);
    const silence = autotune(new Float32Array(5000), 44100);
    expect(silence.every((n) => n === 0)).toBe(true);
  });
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

describe("transiciones sin chasquidos", () => {
  it("no hay saltos bruscos al pasar de voz a silencio", () => {
    const sr = 22050, n = sr, x = new Float32Array(n);
    for (let i = 0; i < n / 2; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 233 * i / sr);
    const y = autotune(x, sr, { strength: 1 });
    let maxJump = 0;
    for (let i = 1; i < n; i++) maxJump = Math.max(maxJump, Math.abs(y[i]! - y[i - 1]!));
    expect(maxJump).toBeLessThan(0.2);
  });
});

describe("sin voz grave de fondo", () => {
  it("una voz con dos picos por ciclo no genera una sombra una octava abajo", () => {
    const sr = 44100, n = sr, x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 0.4 * Math.sin(2 * Math.PI * 215 * i / sr) + 0.39 * Math.sin(2 * Math.PI * 430 * i / sr + 0.4);
    const y = autotune(x, sr, { strength: 1 });
    const level = (f: number) => { let re = 0, im = 0; for (let i = 8000; i < 36000; i++) { re += y[i]! * Math.cos(2 * Math.PI * f * i / sr); im += y[i]! * Math.sin(2 * Math.PI * f * i / sr); } return Math.hypot(re, im); };
    expect(level(110) / level(220)).toBeLessThan(0.05);
  });
  it("ignora sibilancias de alta frecuencia sin convertirlas en notas falsas", () => {
    const sr = 44100, buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) buf[i] = 0.15 * Math.sin((2 * Math.PI * 4500 * i) / sr);
    expect(detectPitch(buf, sr)).toBe(0);
  });
});

 describe("bordes de grano seguros", () => {
  it("no amplifica residuos en una voz que se desvanece", () => {
    const sr = 22050;
    const x = Float32Array.from({ length: sr }, (_, i) => 0.6 * Math.max(0, 1 - i / (sr * 0.65)) * Math.sin(2 * Math.PI * 237 * i / sr));
    const y = autotune(x, sr, { strength: 1 });
    expect(y.every(Number.isFinite)).toBe(true);
    expect(Math.max(...y.map(Math.abs))).toBeLessThanOrEqual(0.601);
    expect(Math.max(...y.slice(17000).map(Math.abs))).toBeLessThan(0.001);
  });
});
