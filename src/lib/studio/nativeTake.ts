import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/** Android audio engine (native/android): plays the backing and records the mic outside the WebView. */
interface StudioAudioPlugin {
  backingBegin(): Promise<void>;
  backingAppend(o: { data: string }): Promise<void>;
  backingEnd(): Promise<void>;
  startTake(o: { startMs: number; bpm: number; useBacking: boolean; mic: number }): Promise<void>;
  fxCapabilities(): Promise<{ mic?: number }>;
  stopTake(): Promise<{ bytes: number; latencyMs: number }>;
  readTake(o: { offset: number; length: number }): Promise<{ data: string }>;
  addListener(event: "error", cb: (e: { message?: string }) => void): Promise<PluginListenerHandle>;
}
interface Channels { numberOfChannels: number; length: number; sampleRate: number; getChannelData(c: number): Float32Array }

export const TAKE_RATE = 44100;
/** Raw bytes per bridge message; a multiple of 3 (base64) and of 4 (one stereo frame). */
const CHUNK = 393216;
let plugin: StudioAudioPlugin | null = null;
let broken = false;
let sent: object | null = null;
const api = () => (plugin ??= registerPlugin<StudioAudioPlugin>("KronaStudioAudio"));

/** True only inside the Android app that ships the engine; an older install keeps the browser recorder. */
export function nativeTakeReady() {
  return !broken && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("KronaStudioAudio");
}
let micChoice: Promise<boolean> | null = null;
/** Whether this install's engine lets the artist pick the microphone; an older APK ignores the choice. */
export function micChoiceReady(): Promise<boolean> {
  if (!nativeTakeReady()) return Promise.resolve(false);
  return micChoice ??= api().fxCapabilities().then((r) => r.mic === 1).catch(() => false);
}
/** After a failure the studio records with the browser for the rest of the session. */
export function disableNativeTake() { broken = true; sent = null; }

/** Interleaved 16-bit stereo for frames [from, to); a mono mix is copied to both sides. */
export function stereoPcm(mix: Channels, from = 0, to = mix.length): Uint8Array {
  const left = mix.getChannelData(0), right = mix.numberOfChannels > 1 ? mix.getChannelData(1) : left;
  const frames = Math.max(0, Math.min(to, mix.length) - from), out = new Uint8Array(frames * 4), view = new DataView(out.buffer);
  const sample = (n: number) => { const s = Math.max(-1, Math.min(1, n)); return Math.round(s < 0 ? s * 0x8000 : s * 0x7fff); };
  for (let i = 0; i < frames; i++) {
    view.setInt16(i * 4, sample(left[from + i] ?? 0), true);
    view.setInt16(i * 4 + 2, sample(right[from + i] ?? 0), true);
  }
  return out;
}
/** 16-bit little-endian mono bytes to samples in [-1, 1). */
export function pcmFloats(bytes: Uint8Array, out = new Float32Array(bytes.length >> 1), at = 0): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i + 1 < bytes.length; i += 2) out[at + (i >> 1)] = view.getInt16(i, true) / 0x8000;
  return out;
}
/**
 * Where a native take lands. `latencyMs` is how long the take ran before the backing was heard:
 * that head is removed; when the backing was heard first, the take moves later instead.
 */
export function takeTiming(latencyMs: number, correctionMs: number): { head: number; shift: number } {
  const total = ((Number.isFinite(latencyMs) ? latencyMs : 0) + (Number.isFinite(correctionMs) ? correctionMs : 0)) / 1000;
  return { head: Math.min(0.5, Math.max(0, total)), shift: Math.min(0.5, Math.max(0, -total)) };
}
export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
export function fromBase64(data: string): Uint8Array {
  const text = atob(data), out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** Hands the rendered backing to the engine once; the same mix is not sent again for the next take. */
export async function sendBacking(mix: AudioBuffer | null): Promise<void> {
  if (!mix || mix === sent) return;
  if (mix.sampleRate !== TAKE_RATE) throw new Error("La base debe estar a 44.1 kHz.");
  sent = null;
  await api().backingBegin();
  for (let from = 0; from < mix.length; from += CHUNK / 4) await api().backingAppend({ data: toBase64(stereoPcm(mix, from, from + CHUNK / 4)) });
  await api().backingEnd();
  sent = mix;
}
/** Starts backing + metronome + microphone in the engine; `onError` fires if the mic dies mid-take. */
export async function beginTake(o: { startMs: number; bpm: number; backing: boolean; mic?: number; onError: (message: string) => void }): Promise<() => void> {
  const handle = await api().addListener("error", (e) => o.onError(e.message ?? ""));
  try { await api().startTake({ startMs: Math.max(0, Math.round(o.startMs)), bpm: Math.round(o.bpm), useBacking: o.backing, mic: o.mic ?? 0 }); }
  catch (e) { void handle.remove(); throw e; }
  return () => { void handle.remove(); };
}
/** Stops the engine and brings the mono take back as samples at TAKE_RATE. */
export async function endTake(): Promise<{ samples: Float32Array; latencyMs: number }> {
  const { bytes, latencyMs } = await api().stopTake();
  const total = Math.max(0, bytes - (bytes % 2)), samples = new Float32Array(total / 2);
  for (let offset = 0; offset < total;) {
    const part = fromBase64((await api().readTake({ offset, length: Math.min(CHUNK, total - offset) })).data);
    if (!part.length) break;
    pcmFloats(part.subarray(0, part.length - (part.length % 2)), samples, offset / 2);
    offset += part.length;
  }
  return { samples, latencyMs: Number(latencyMs) || 0 };
}
/** Unmount or abort: stop the engine without reading the take. */
export function cancelTake() { if (plugin) void plugin.stopTake().catch(() => undefined); }
