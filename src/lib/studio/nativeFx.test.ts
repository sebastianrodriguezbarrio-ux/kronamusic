import { describe, expect, it, vi } from "vitest";
import { NativeFxProcessor, NativeJobProcessor, nativeFxParams, nativeJobParams, nativeResidual, type FxBridge, type JobBridge } from "./nativeFx";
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
  it("N-void usa un parámetro adicional solo en APK compatibles y conserva bypass y beat", () => {
    const fx = { ...PRESETS.dry.fx, nvoid: .6 };
    expect(nativeJobParams(fx, 0, "menor", false, 44100)).toHaveLength(23);
    expect(nativeJobParams(fx, 0, "menor", false, 44100, true)[23]).toBe(.6);
    expect(nativeJobParams(effectiveFx({ ...fx, bypass: { nvoid: true } }), 0, "menor", false, 44100, true)[23]).toBe(0);
    expect(fx.nvoid).toBe(.6);
    expect(effectiveFx(fx, true).nvoid).toBe(0);
    expect(nativeJobParams({ ...fx, nvoid: 2 }, 0, "menor", false, 44100, true)[23]).toBe(1);
  });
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
  it("con el motor completo también apaga K-Tune, Wide y Space en la pantalla sin perder las perillas", () => {
    const original = { ...PRESETS.space.fx, doubler: .5, pitch: 12, bypass: { comp: true } };
    const residual = effectiveFx(nativeResidual(original, true));
    expect([residual.tune, residual.pitch, residual.reverb, residual.doubler, residual.delayMix]).toEqual([0, 0, 0, 0, 0]);
    expect([original.tune, original.reverb, original.doubler]).toEqual([.75, .55, .5]);
    expect(effectiveFx(nativeResidual(original, false)).reverb).toBe(.55);
  });
  it("envía al motor la afinación, la sala y la cola con los valores del estudio", () => {
    const fx = effectiveFx({ ...PRESETS.space.fx, doubler: .5, pitch: -12, reverbSize: 1, reverbPre: .05, reverbCut: 300, reverbDuck: .6 });
    const p = nativeJobParams(fx, 9, "menor", true, 48000);
    expect(p).toHaveLength(23);
    expect(p.slice(0, 4)).toEqual([.75, -12, 9, 2]);
    expect(p[16]).toBeCloseTo(.35); expect(p[17]).toBeCloseTo(0); expect(p[18]).toBeCloseTo(.55);
    expect(p.slice(19)).toEqual([.05, 300, .6, 192000]);
    const dry = nativeJobParams(effectiveFx({ ...PRESETS.space.fx, bypass: { tune: true, reverb: true, delayMix: true } }), 0, "cromatica", false, 44100);
    expect([dry[0], dry[1], dry[15], dry[17], dry[18], dry[22]]).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("manda la toma una sola vez y al mover una perilla solo vuelve a calcular", async () => {
    let held = -1; const sent: number[] = [];
    const b: JobBridge = {
      fxCapabilities: vi.fn(async () => ({ version: 1, job: 1 })),
      jobBegin: vi.fn(async ({ id }) => { held = id; sent.length = 0; }),
      jobAppend: vi.fn(async ({ data }) => { const raw = fromBase64(data), v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength); for (let i = 0; i < raw.length; i += 4) sent.push(v.getFloat32(i, true)); }),
      jobRun: vi.fn(async ({ id, frames, params }) => ({ frames: id === held ? frames + (params[22] ?? 0) : -1 })),
      jobRead: vi.fn(async ({ offset, frames }) => { const raw = new Uint8Array(frames * 8), v = new DataView(raw.buffer);
        for (let i = 0; i < frames; i++) { const x = (sent[offset + i] ?? 0) * 2; v.setFloat32(i * 8, x, true); v.setFloat32(i * 8 + 4, -x, true); } return { data: toBase64(raw) }; }),
    };
    const processor = new NativeJobProcessor(b), take = buffer(40000, 1), params = Array<number>(23).fill(0);
    take.getChannelData(0)[39999] = .25;
    const first = await processor.render(take, params, ctx);
    expect(first.numberOfChannels).toBe(2); expect(first.getChannelData(0)[39999]).toBe(.5); expect(first.getChannelData(1)[39999]).toBe(-.5);
    expect(b.jobAppend).toHaveBeenCalledTimes(2); expect(b.jobRun).toHaveBeenCalledTimes(2);
    expect(await processor.render(take, params, ctx)).toBe(first);
    const tail = [...params]; tail[22] = 100;
    expect((await processor.render(take, tail, ctx)).length).toBe(40100);
    expect(b.jobBegin).toHaveBeenCalledTimes(1); expect(b.jobAppend).toHaveBeenCalledTimes(2);
    // Another take replaces the one the engine holds; coming back sends the first one again.
    await processor.render(buffer(10, 2), params, ctx); await processor.render(take, params, ctx);
    expect(b.jobBegin).toHaveBeenCalledTimes(3);
    b.jobRead = vi.fn(async () => ({ data: toBase64(new Uint8Array(8)) }));
    await expect(processor.render(take, tail, ctx)).rejects.toThrow("incompleto");
  });
});
