import { Capacitor, registerPlugin } from "@capacitor/core";
import { fromBase64, toBase64 } from "./nativeTake";
import { needsTune, reverbParams, type TrackFx } from "./multitrack";
import type { Scale } from "./autotune";

const FRAMES = 32768;
const checkAbort = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException("Cancelado", "AbortError"); };
export const NATIVE_MODULES = ["gate", "saturation", "phone", "deess", "eq", "comp", "limit", "delayMix"] as const;
export function nativeFxParams(fx: TrackFx) {
  return { gate: fx.gate ?? 0, saturation: fx.saturation ?? 0, phone: fx.phone ?? 0,
    deess: fx.deess, low: fx.low, mid: fx.mid, high: fx.high, comp: fx.comp, limit: fx.limit,
    delayTime: fx.delayTime, delayFeedback: fx.delayFeedback, delayMix: fx.delayMix };
}
/** True once this install proved it has the C++ engine that also does K-Tune, Wide and Space. */
let fullEngine = false;
export function nativeFullEngine() { return fullEngine; }
let noiseSupport = false;
let capabilities: Promise<{ version: number; job?: number; nvoid?: number }> | null = null;
export async function nativeNoiseReady() {
  if (!nativeFxPlatform() || jobFailed) return false;
  capabilities ??= registerPlugin<JobBridge>("KronaStudioAudio").fxCapabilities();
  try { const r = await capabilities; noiseSupport = r.version === 1 && r.job === 1 && r.nvoid === 1; }
  catch { noiseSupport = false; }
  return noiseSupport;
}
/** Only disable processors whose result is now in the prepared PCM. Keep original knob values.
 * `full`: the C++ engine also baked K-Tune, Wide and Space, so nothing but volume and pan is left for the screen. */
export function nativeResidual(fx: TrackFx, full = fullEngine): TrackFx {
  const bypass = { ...fx.bypass };
  for (const id of NATIVE_MODULES) bypass[id] = true;
  if (full) { bypass.tune = true; bypass.doubler = true; bypass.reverb = true; }
  if (full && noiseSupport) bypass.nvoid = true;
  return { ...fx, bypass };
}
const SCALE_IDS: Record<Scale, number> = { cromatica: 0, mayor: 1, menor: 2 };
/** Everything the C++ engine needs to prepare one track, in the order krona_studio.h reads it. `fx` is the effective one. */
export function nativeJobParams(fx: TrackFx, key: number, scale: Scale, stereo: boolean, sampleRate: number, nvoid = false): number[] {
  const p = nativeFxParams(fx), r = reverbParams(fx), tune = needsTune(fx);
  return [tune ? fx.tune : 0, tune ? fx.pitch ?? 0 : 0, key, SCALE_IDS[scale],
    p.gate, p.saturation, p.phone, p.deess, p.low, p.mid, p.high, p.comp, p.limit, p.delayTime, p.delayFeedback, p.delayMix,
    // The screen's doubler sums both sides of a stereo take, so the engine gets the same level.
    (fx.doubler ?? 0) * 0.35 * (stereo ? 2 : 1), r.short, r.long, r.pre, r.cut, r.duck,
    fx.delayMix > 0 || fx.reverb > 0 ? sampleRate * 4 : 0, ...(nvoid ? [Math.min(1, Math.max(0, fx.nvoid ?? 0))] : [])];
}
export interface JobBridge {
  fxCapabilities(): Promise<{ version: number; job?: number; nvoid?: number }>;
  jobBegin(o: { id: number; sampleRate: number; channels: number; frames: number }): Promise<void>;
  jobAppend(o: { id: number; data: string }): Promise<void>;
  /** frames < 0: the engine no longer holds this take and it must be sent again. */
  jobRun(o: { id: number; sampleRate: number; channels: number; frames: number; params: number[] }): Promise<{ frames: number }>;
  jobRead(o: { id: number; offset: number; frames: number }): Promise<{ data: string }>;
}
/** One track prepared entirely by the engine. The take is sent once and stays there, so a knob change only
 * re-runs the maths; jobs are serialized because the engine holds one take at a time. */
export class NativeJobProcessor {
  private queue: Promise<unknown> = Promise.resolve();
  private cache = new WeakMap<AudioBuffer, { key: string; out: AudioBuffer }>();
  private ids = new WeakMap<AudioBuffer, number>();
  private nextId = 0;
  constructor(private bridge: JobBridge) {}
  render(input: AudioBuffer, params: number[], ctx: BaseAudioContext, signal?: AbortSignal): Promise<AudioBuffer> {
    const key = JSON.stringify(params);
    const run = async () => {
      checkAbort(signal);
      const cached = this.cache.get(input);
      if (cached?.key === key) return cached.out;
      // Ids start at a random point so a reloaded screen never matches a take the engine kept from before.
      if (!this.nextId) this.nextId = 1 + Math.floor(Math.random() * 1e9);
      let id = this.ids.get(input);
      if (id === undefined) { id = this.nextId++; this.ids.set(input, id); }
      const channels = input.numberOfChannels > 1 ? 2 : 1;
      const job = { id, sampleRate: input.sampleRate, channels, frames: input.length, params };
      let { frames } = await this.bridge.jobRun(job);
      if (frames < 0) {
        await this.bridge.jobBegin({ id, sampleRate: input.sampleRate, channels, frames: input.length });
        const l = input.getChannelData(0), r = channels > 1 ? input.getChannelData(1) : l;
        for (let from = 0; from < input.length; from += FRAMES) {
          checkAbort(signal);
          const size = Math.min(FRAMES, input.length - from), raw = new Uint8Array(size * 4 * channels), view = new DataView(raw.buffer);
          for (let i = 0; i < size; i++) {
            view.setFloat32(i * 4 * channels, l[from + i] ?? 0, true);
            if (channels > 1) view.setFloat32(i * 8 + 4, r[from + i] ?? 0, true);
          }
          await this.bridge.jobAppend({ id, data: toBase64(raw) });
        }
        checkAbort(signal);
        ({ frames } = await this.bridge.jobRun(job));
      }
      checkAbort(signal);
      if (!Number.isInteger(frames) || frames < input.length) throw new Error("El motor no pudo preparar la pista.");
      const output = ctx.createBuffer(2, frames, input.sampleRate), left = output.getChannelData(0), right = output.getChannelData(1);
      for (let from = 0; from < frames; from += FRAMES) {
        const size = Math.min(FRAMES, frames - from);
        const bytes = fromBase64((await this.bridge.jobRead({ id, offset: from, frames: size })).data);
        checkAbort(signal);
        if (bytes.length !== size * 8) throw new Error("El motor devolvió audio incompleto.");
        const result = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        for (let i = 0; i < size; i++) {
          const a = result.getFloat32(i * 8, true), b = result.getFloat32(i * 8 + 4, true);
          if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("El motor devolvió audio inválido.");
          left[from + i] = a; right[from + i] = b;
        }
      }
      this.cache.set(input, { key, out: output });
      return output;
    };
    const result = this.queue.then(run);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
export interface FxBridge {
  fxCapabilities(): Promise<{ version: number }>;
  fxBegin(o: ReturnType<typeof nativeFxParams> & { sampleRate: number }): Promise<{ token: number }>;
  fxProcess(o: { token: number; data: string }): Promise<{ data: string }>;
  fxEnd(o: { token: number }): Promise<void>;
}

/** One in-flight native processor, a single cached setting per input buffer, no retained old sessions. */
export class NativeFxProcessor {
  private queue: Promise<unknown> = Promise.resolve();
  private cache = new WeakMap<AudioBuffer, { key: string; out: AudioBuffer }>();
  constructor(private bridge: FxBridge) {}
  render(input: AudioBuffer, fx: TrackFx, ctx: BaseAudioContext, signal?: AbortSignal): Promise<AudioBuffer> {
    const params = nativeFxParams(fx), key = JSON.stringify(params);
    const run = async () => {
      checkAbort(signal);
      const cached = this.cache.get(input);
      if (cached?.key === key) return cached.out;
      const { token } = await this.bridge.fxBegin({ ...params, sampleRate: input.sampleRate });
      try {
        checkAbort(signal);
        const length = input.length + (fx.delayMix > 0 ? input.sampleRate * 4 : 0);
        const output = ctx.createBuffer(2, length, input.sampleRate);
        const l = input.getChannelData(0), r = input.getChannelData(input.numberOfChannels > 1 ? 1 : 0);
        for (let from = 0; from < length; from += FRAMES) {
          checkAbort(signal);
          const size = Math.min(FRAMES, length - from), raw = new Uint8Array(size * 8), view = new DataView(raw.buffer);
          for (let i = 0; i < size; i++) {
            view.setFloat32(i * 8, l[from + i] ?? 0, true); view.setFloat32(i * 8 + 4, r[from + i] ?? 0, true);
          }
          const bytes = fromBase64((await this.bridge.fxProcess({ token, data: toBase64(raw) })).data);
          checkAbort(signal);
          if (bytes.length !== raw.length) throw new Error("El motor devolvió audio incompleto.");
          const result = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          const left = output.getChannelData(0), right = output.getChannelData(1);
          for (let i = 0; i < size; i++) {
            const a = result.getFloat32(i * 8, true), b = result.getFloat32(i * 8 + 4, true);
            if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("El motor devolvió audio inválido.");
            left[from + i] = a; right[from + i] = b;
          }
        }
        this.cache.set(input, { key, out: output });
        return output;
      } finally { await this.bridge.fxEnd({ token }); }
    };
    const result = this.queue.then(run);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
let support: Promise<boolean> | null = null;
let processor: NativeFxProcessor | null = null;
let failed = false;
export function nativeFxPlatform() { return !failed && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("KronaStudioAudio"); }
export interface PreparedTrack { buffer: AudioBuffer; fx: TrackFx; native: boolean; /** The engine already limited this track: the screen must not limit it again. */ open: boolean }
let jobSupport: Promise<boolean> | null = null;
let jobProcessor: NativeJobProcessor | null = null;
let jobFailed = false;
/** The whole track in the C++ engine: K-Tune, the eight effects, Wide and Space; the screen keeps volume, pan and the master.
 * `buffer` is the raw take and `fx` the effective settings. Null when this install cannot do it (older app, no C++ engine,
 * a failed job) or the track uses no effect: the caller then tunes and mixes as before, so no effect is ever lost. */
export async function prepareNativeTrack(buffer: AudioBuffer, fx: TrackFx, key: number, scale: Scale, ctx: BaseAudioContext, signal?: AbortSignal): Promise<PreparedTrack | null> {
  if (fx.nvoid && !await nativeNoiseReady()) throw new Error("N-void requiere la APK nueva con motor C++. Desactívalo para continuar.");
  if (jobFailed || !nativeFxPlatform()) return null;
  if (!(fx.nvoid || needsTune(fx) || fx.doubler || fx.reverb || fx.gate || fx.saturation || fx.phone || fx.deess || fx.low || fx.mid || fx.high || fx.comp || fx.limit || fx.delayMix)) return null;
  try {
    const bridge = registerPlugin<JobBridge>("KronaStudioAudio");
    jobSupport ??= bridge.fxCapabilities().then((r) => r.version === 1 && r.job === 1).catch(() => false);
    if (!await jobSupport) return null;
    fullEngine = true;
    checkAbort(signal);
    jobProcessor ??= new NativeJobProcessor(bridge);
    const out = await jobProcessor.render(buffer, nativeJobParams(fx, key, scale, buffer.numberOfChannels > 1, buffer.sampleRate, noiseSupport), ctx, signal);
    return { buffer: out, fx: nativeResidual(fx, true), native: true, open: true };
  } catch (e) {
    if (signal?.aborted) throw e;
    jobFailed = true; fullEngine = false;
    if (fx.nvoid) throw new Error("No se pudo preparar N-void. Desactívalo para continuar con los demás efectos.");
    return null;
  }
}
export async function prepareNativeFx(buffer: AudioBuffer, fx: TrackFx, ctx: BaseAudioContext, signal?: AbortSignal): Promise<PreparedTrack> {
  const original = { buffer, fx, native: false, open: false };
  if (!nativeFxPlatform() || !(fx.gate || fx.saturation || fx.phone || fx.deess || fx.low || fx.mid || fx.high || fx.comp || fx.limit || fx.delayMix)) return original;
  try {
    const bridge = registerPlugin<FxBridge>("KronaStudioAudio");
    support ??= bridge.fxCapabilities().then((r) => r.version === 1).catch(() => false);
    if (!await support) return original; // old APK: do not disable any web effect
    checkAbort(signal);
    processor ??= new NativeFxProcessor(bridge);
    return { buffer: await processor.render(buffer, fx, ctx, signal), fx: nativeResidual(fx, false), native: true, open: false };
  } catch (e) {
    if (signal?.aborted) throw e;
    failed = true;
    return original; // untouched take and full web chain, never silently remove an effect
  }
}
