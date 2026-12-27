import { Capacitor, registerPlugin } from "@capacitor/core";
import { fromBase64, toBase64 } from "./nativeTake";
import type { TrackFx } from "./multitrack";

export const NATIVE_MODULES = ["gate", "saturation", "phone", "deess", "eq", "comp", "limit", "delayMix"] as const;
export function nativeFxParams(fx: TrackFx) {
  return { gate: fx.gate ?? 0, saturation: fx.saturation ?? 0, phone: fx.phone ?? 0,
    deess: fx.deess, low: fx.low, mid: fx.mid, high: fx.high, comp: fx.comp, limit: fx.limit,
    delayTime: fx.delayTime, delayFeedback: fx.delayFeedback, delayMix: fx.delayMix };
}
/** Only disable processors whose result is now in the prepared PCM. Keep original knob values. */
export function nativeResidual(fx: TrackFx): TrackFx {
  const bypass = { ...fx.bypass };
  for (const id of NATIVE_MODULES) bypass[id] = true;
  return { ...fx, bypass };
}
export interface FxBridge {
  fxCapabilities(): Promise<{ version: number }>;
  fxBegin(o: ReturnType<typeof nativeFxParams> & { sampleRate: number }): Promise<{ token: number }>;
  fxProcess(o: { token: number; data: string }): Promise<{ data: string }>;
  fxEnd(o: { token: number }): Promise<void>;
}
const FRAMES = 32768;
const checkAbort = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException("Cancelado", "AbortError"); };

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
export async function prepareNativeFx(buffer: AudioBuffer, fx: TrackFx, ctx: BaseAudioContext, signal?: AbortSignal): Promise<{ buffer: AudioBuffer; fx: TrackFx; native: boolean }> {
  const original = { buffer, fx, native: false };
  if (!nativeFxPlatform() || !(fx.gate || fx.saturation || fx.phone || fx.deess || fx.low || fx.mid || fx.high || fx.comp || fx.limit || fx.delayMix)) return original;
  try {
    const bridge = registerPlugin<FxBridge>("KronaStudioAudio");
    support ??= bridge.fxCapabilities().then((r) => r.version === 1).catch(() => false);
    if (!await support) return original; // old APK: do not disable any web effect
    checkAbort(signal);
    processor ??= new NativeFxProcessor(bridge);
    return { buffer: await processor.render(buffer, fx, ctx, signal), fx: nativeResidual(fx), native: true };
  } catch (e) {
    if (signal?.aborted) throw e;
    failed = true;
    return original; // untouched take and full web chain, never silently remove an effect
  }
}
