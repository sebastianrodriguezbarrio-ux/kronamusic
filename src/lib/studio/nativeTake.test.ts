import { describe, expect, it } from "vitest";
import { fromBase64, pcmFloats, stereoPcm, takeTiming, toBase64 } from "./nativeTake";

describe("toma con el motor de Android", () => {
  it("quita la cabeza cuando la toma empezó antes de oírse la base", () => {
    expect(takeTiming(120, 0)).toEqual({ head: 0.12, shift: 0 });
    expect(takeTiming(120, 80)).toEqual({ head: 0.2, shift: 0 });
  });
  it("mueve la toma más tarde cuando la base sonó primero", () => {
    expect(takeTiming(-60, 0)).toEqual({ head: 0, shift: 0.06 });
    expect(takeTiming(40, -100)).toEqual({ head: 0, shift: 0.06 });
  });
  it("nunca recorta ni mueve más de medio segundo", () => {
    expect(takeTiming(5000, 0).head).toBe(0.5);
    expect(takeTiming(-5000, 0).shift).toBe(0.5);
    expect(takeTiming(Number.NaN, 0)).toEqual({ head: 0, shift: 0 });
  });
  it("envía la base en estéreo de 16 bits y por tramos", () => {
    const left = new Float32Array([0, 1, -1, 0.5]), right = new Float32Array([0.5, 0, 0, -2]);
    const mix = { numberOfChannels: 2, length: 4, sampleRate: 44100, getChannelData: (c: number) => (c ? right : left) };
    const view = new DataView(stereoPcm(mix, 1, 3).buffer);
    expect([view.getInt16(0, true), view.getInt16(2, true), view.getInt16(4, true), view.getInt16(6, true)]).toEqual([32767, 0, -32768, 0]);
    expect(stereoPcm(mix, 3, 99).length).toBe(4);
  });
  it("recupera la toma grabada sin alterar las muestras", () => {
    const bytes = new Uint8Array(new Int16Array([0, 16384, -32768, 32767]).buffer);
    const back = pcmFloats(fromBase64(toBase64(bytes)));
    expect(Array.from(back)).toEqual([0, 0.5, -1, 32767 / 32768]);
  });
});
