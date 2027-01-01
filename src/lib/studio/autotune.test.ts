import { describe, expect, it } from "vitest";
import { analyzeVoice, autotune, detectPitch, snapFrequency } from "./autotune";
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

describe("voz estable, sin quiebres", () => {
  it("una voz entre dos notas se queda en una sola en vez de rebotar", () => {
    const sr = 44100, n = sr * 2, x = new Float32Array(n);
    // Sung right between A4 and A#4 with a light vibrato (±10 cents of a semitone around the midpoint).
    for (let i = 0, phase = 0; i < n; i++) {
      const midi = 69.5 + 0.1 * Math.sin(2 * Math.PI * 4 * i / sr);
      phase += 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / sr;
      x[i] = 0.5 * Math.sin(phase);
    }
    const y = autotune(x, sr, { strength: 1 });
    const notes = new Set<number>();
    for (let at = sr / 2; at + 2048 < n - sr / 2; at += 1024) {
      const hz = detectPitch(y.subarray(at, at + 2048), sr);
      if (hz) notes.add(Math.round(69 + 12 * Math.log2(hz / 440)));
    }
    expect(notes.size).toBe(1);
  });
  it("una nota claramente distinta sí se sigue de inmediato", () => {
    const sr = 44100, n = sr, x = new Float32Array(n);
    for (let i = 0, phase = 0; i < n; i++) { phase += 2 * Math.PI * (i < n / 2 ? 442 : 521) / sr; x[i] = 0.5 * Math.sin(phase); }
    const y = autotune(x, sr, { strength: 1 });
    expect(Math.abs(detectPitch(y.subarray(8000, 10048), sr) - 440)).toBeLessThan(3);
    expect(Math.abs(detectPitch(y.subarray(34000, 36048), sr) - 523.25)).toBeLessThan(3);
  });
  it("las marcas de tono no saltan entre dos picos parecidos del mismo ciclo", () => {
    const sr = 44100, period = 200, n = sr, x = new Float32Array(n);
    for (let start = 0; start + period < n; start += period) {
      const lean = 0.05 * Math.sin(2 * Math.PI * 3 * start / sr);
      for (let i = -30; i <= 70; i++) {
        const at = start + 40 + i;
        if (at < 0 || at >= n) continue;
        x[at] = x[at]! + 0.5 * ((1 + lean) * Math.exp(-(i * i) / 50) + (1 - lean) * Math.exp(-((i - 40) * (i - 40)) / 50));
      }
    }
    const { marks } = analyzeVoice(x, sr);
    expect(marks.length).toBeGreaterThan(150);
    let worst = 0;
    for (let i = 1; i < marks.length; i++) worst = Math.max(worst, Math.abs(marks[i]! - marks[i - 1]! - period));
    expect(worst).toBeLessThanOrEqual(12);
  });
});
