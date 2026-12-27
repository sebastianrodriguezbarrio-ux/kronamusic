import { describe, expect, it, vi } from "vitest";
import { NativeFxProcessor, nativeFxParams, nativeResidual, type FxBridge } from "./nativeFx";
import { effectiveFx, PRESETS } from "./multitrack";
import { fromBase64, toBase64 } from "./nativeTake";

function buffer(length: number, channels = 2, sampleRate = 44100): AudioBuffer {
  const data = Array.from({ length: channels }, () => new Float32Array(length));
  return { length, numberOfChannels: channels, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c]! } as AudioBuffer;
}
const ctx = { createBuffer: (c: number, n: number, r: number) => buffer(n, c, r) } as BaseAudioContext;
function bridge(): FxBridge {
  return { fxCapabilities: vi.fn(async () => ({ version: 1 })), fxBegin: vi.fn(async () => ({ token: 1 })),
    fxProcess: vi.fn(async ({ data }) => ({ data })), fxEnd: vi.fn(async () => undefined) };
}
describe("efectos de Android", () => {
  it("bypass conserva las perillas y no vuelve a aplicar los ocho efectos", () => {
    const original = { ...PRESETS.trap.fx, gate: .6, phone: .5, saturation: .4, bypass: { comp: true } };
    const sent = nativeFxParams(effectiveFx(original));
    expect(sent.comp).toBe(0); expect(sent.gate).toBe(.6);
    const residual = effectiveFx(nativeResidual(original));
    expect([residual.gate, residual.phone, residual.saturation, residual.deess, residual.low, residual.mid, residual.high, residual.comp, residual.limit, residual.delayMix]).toEqual(Array(10).fill(0));
    expect([residual.tune, residual.reverb, residual.doubler]).toEqual([original.tune, original.reverb, original.doubler]);
    expect(original.comp).toBe(.5); expect(original.bypass).toEqual({ comp: true });
  });
  it("intercambia flotantes estéreo sin recortar el original y reutiliza el resultado", async () => {
    const b = bridge(), processor = new NativeFxProcessor(b), input = buffer(40000);
    input.getChannelData(0)[0] = 1.25; input.getChannelData(1)[0] = -.25;
    const out = await processor.render(input, PRESETS.dry.fx, ctx);
    expect(out.getChannelData(0)[0]).toBe(1.25); expect(out.getChannelData(1)[0]).toBe(-.25);
    expect(input.getChannelData(0)[0]).toBe(1.25); expect(b.fxProcess).toHaveBeenCalledTimes(2);
    expect(await processor.render(input, PRESETS.dry.fx, ctx)).toBe(out);
    expect(b.fxBegin).toHaveBeenCalledTimes(1); expect(b.fxEnd).toHaveBeenCalledTimes(1);
  });
  it("conserva la cola de Echo y duplica una toma mono en estéreo", async () => {
    const b = bridge(), processor = new NativeFxProcessor(b), input = buffer(20, 1, 8000);
    input.getChannelData(0)[0] = .5;
    const out = await processor.render(input, { ...PRESETS.dry.fx, delayMix: .3 }, ctx);
    expect(out.length).toBe(32020); expect(out.getChannelData(1)[0]).toBe(.5);
    expect(out.getChannelData(0)[32019]).toBe(0);
  });
  it("serializa pistas para que no mezclen sus filtros ni sus datos", async () => {
    const b = bridge(), events: string[] = [];
    b.fxBegin = vi.fn(async () => { events.push("begin"); return { token: 1 }; });
    b.fxEnd = vi.fn(async () => { events.push("end"); });
    const processor = new NativeFxProcessor(b);
    await Promise.all([processor.render(buffer(5), PRESETS.dry.fx, ctx), processor.render(buffer(6), PRESETS.clean.fx, ctx)]);
    expect(events).toEqual(["begin", "end", "begin", "end"]);
  });
  it("libera un trabajo cancelado y permite el siguiente", async () => {
    const b = bridge(), abort = new AbortController(), processor = new NativeFxProcessor(b);
    b.fxProcess = vi.fn(async ({ data }) => { abort.abort(); return { data }; });
    await expect(processor.render(buffer(10), PRESETS.dry.fx, ctx, abort.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(b.fxEnd).toHaveBeenCalledTimes(1);
    await expect(processor.render(buffer(5), PRESETS.dry.fx, ctx)).resolves.toHaveProperty("length", 5);
  });
  it("rechaza un bloque incompleto y no guarda un resultado corrupto", async () => {
    const b = bridge(), processor = new NativeFxProcessor(b), input = buffer(5);
    b.fxProcess = vi.fn(async () => ({ data: toBase64(new Uint8Array(8)) }));
    await expect(processor.render(input, PRESETS.dry.fx, ctx)).rejects.toThrow("incompleto");
    expect(b.fxEnd).toHaveBeenCalledTimes(1);
    b.fxProcess = vi.fn(async ({ data }) => ({ data: toBase64(fromBase64(data)) }));
    await expect(processor.render(input, PRESETS.dry.fx, ctx)).resolves.toHaveProperty("length", 5);
    expect(b.fxBegin).toHaveBeenCalledTimes(2);
  });
});
