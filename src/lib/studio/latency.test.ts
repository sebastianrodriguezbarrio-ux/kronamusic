import { describe, expect, it } from "vitest";
import { takeLatency } from "./latency";

describe("retraso de la toma grabada", () => {
  it("permite calibrar el retardo que el teléfono no informa", () => {
    expect(takeLatency({ playAt: 10.05, recAt: 10, correction: 0.25 })).toBeCloseTo(0.3);
    expect(takeLatency({ playAt: 10.05, recAt: 10, correction: -0.1 })).toBe(0);
  });
  it("suma la espera hasta que suena el beat y los retrasos del teléfono", () => {
    expect(takeLatency({ playAt: 10.05, recAt: 10, base: 0.01, output: 0.04, input: 0.02 })).toBeCloseTo(0.12);
  });
  it("nunca recorta en negativo ni más de medio segundo", () => {
    expect(takeLatency({ playAt: 9, recAt: 10 })).toBe(0);
    expect(takeLatency({ playAt: 12, recAt: 10, output: 1 })).toBe(0.5);
    expect(takeLatency({ playAt: Number.NaN, recAt: 10 })).toBe(0);
  });
});
