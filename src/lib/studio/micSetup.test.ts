import { describe, expect, it } from "vitest";
import { levelTake, parseMicSetup, peakOf, takeGain } from "./micSetup";

const take = (...samples: number[]) => {
  const data = new Float32Array(samples);
  return { numberOfChannels: 1, getChannelData: () => data };
};

describe("take level", () => {
  it("raises a quiet take to -6 dB", () => {
    expect(peakOf(levelTake(take(0.1, -0.05, 0.02)))).toBeCloseTo(0.5, 5);
  });
  it("raises a very quiet take by at most +18 dB", () => {
    expect(takeGain(0.01)).toBe(8);
  });
  it("leaves a loud take and silence alone", () => {
    expect(takeGain(0.7)).toBe(1);
    expect(takeGain(0.99)).toBe(1);
    expect(takeGain(0.001)).toBe(1);
    expect(takeGain(0)).toBe(1);
  });
  it("adds the artist's input gain without clipping", () => {
    expect(takeGain(0.02, 6)).toBeCloseTo(8 * 10 ** (6 / 20), 4);
    expect(peakOf(levelTake(take(0.25, -0.1), 12))).toBeCloseTo(0.95, 5);
    expect(takeGain(0.7, -6)).toBeCloseTo(10 ** (-6 / 20), 5);
  });
  it("keeps the balance between samples", () => {
    const data = levelTake(take(0.1, -0.05)).getChannelData();
    expect((data[1] ?? 0) / (data[0] ?? 1)).toBeCloseTo(-0.5, 5);
  });
});

describe("saved microphone choice", () => {
  it("reads a saved choice", () => {
    expect(parseMicSetup('{"mode":"video","boost":3}')).toEqual({ mode: "video", boost: 3 });
  });
  it("limits the input gain", () => {
    expect(parseMicSetup('{"mode":"raw","boost":40}')).toEqual({ mode: "raw", boost: 12 });
    expect(parseMicSetup('{"mode":"raw"}')).toEqual({ mode: "raw", boost: 0 });
  });
  it("treats nothing or an unknown choice as not chosen yet", () => {
    expect(parseMicSetup(null)).toBeNull();
    expect(parseMicSetup('{"mode":"studio"}')).toBeNull();
    expect(parseMicSetup("nope")).toBeNull();
  });
});
