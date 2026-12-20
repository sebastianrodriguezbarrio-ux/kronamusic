import { describe, expect, it } from "vitest";
import { initialTracks } from "./multitrack";
import { createPocket, pocketCurve } from "./pocket";
import { suggestMix } from "./suggestions";
const buffer = (level: number) => ({ sampleRate: 1000, length: 1000, duration: 1, numberOfChannels: 1, getChannelData: () => new Float32Array(1000).fill(level) }) as unknown as AudioBuffer;
describe("hueco vocal y sugerencias", () => {
  it("solo abre el hueco durante la voz, con profundidad máxima de 2.5 dB", () => {
    const tracks = initialTracks(); tracks[0]!.buffer = buffer(0.5); tracks[1]!.buffer = buffer(0.1); tracks[1]!.offset = 1;
    const curve = pocketCurve(tracks, 3);
    expect(curve[20]).toBe(0); expect(curve[70]).toBeLessThan(-2.4); expect(Math.min(...curve)).toBeGreaterThanOrEqual(-2.5); expect(curve[149]).toBeGreaterThan(-0.02);
    tracks[1]!.mute = true; expect(Array.from(pocketCurve(tracks, 3)).every((x) => x === 0)).toBe(true);
  });
  it("respeta solo y la posición de reproducción", () => {
    const tracks = initialTracks(); tracks[0]!.buffer = buffer(0.5); tracks[1]!.buffer = buffer(0.1); tracks[0]!.solo = true;
    expect(Math.min(...pocketCurve(tracks, 1))).toBe(0);
    tracks[0]!.solo = false; tracks[1]!.offset = 2;
    expect(pocketCurve(tracks, 1, 2)[10]).toBeLessThan(-2);
  });
  it("escucha y exportación programan la misma curva en los medios, no un volumen global", () => {
    const tracks = initialTracks(); tracks[1]!.buffer = buffer(0.1);
    const calls: unknown[][] = [];
    const filter = { type: "", frequency: { value: 0 }, Q: { value: 0 }, gain: { setValueCurveAtTime: (...args: unknown[]) => calls.push(args) }, connect: () => {} };
    const ctx = { createBiquadFilter: () => filter } as unknown as BaseAudioContext;
    createPocket(ctx, {} as AudioNode, tracks, 1); createPocket(ctx, {} as AudioNode, tracks, 1, 0, 5);
    expect(calls[0]![0]).toEqual(calls[1]![0]); expect(calls[1]![1]).toBe(5); expect(filter.type).toBe("peaking"); expect(filter.frequency.value).toBe(2000);
  });
  it("propone cambios sin tocar la mezcla y respeta bypass", () => {
    const tracks = initialTracks(); tracks[1]!.buffer = buffer(1); tracks[1]!.fx = { ...tracks[1]!.fx, reverb: 0.6, delayMix: 0.4 };
    const before = tracks[1]!.fx;
    const list = suggestMix(tracks); expect(list).toHaveLength(2); expect(list[0]!.gain).toBe(0.7); expect(tracks[1]!.gain).toBe(1); expect(tracks[1]!.fx).toBe(before);
    tracks[1]!.fx.bypass = { reverb: true }; expect(suggestMix(tracks)).toHaveLength(1);
  });
});
