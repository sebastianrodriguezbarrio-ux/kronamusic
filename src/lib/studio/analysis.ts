import type { Scale, VoiceMap } from "./autotune";
import type { BeatKey } from "./keyDetection";
import type { PitchPoint } from "./pitchCurve";
import type { EqProposal } from "./autoEq";

/** One disposable worker per job, never imported or instantiated during SSR. */
export function analyzeAudio<T extends BeatKey | PitchPoint[] | Float32Array | EqProposal | null>(
  task: "key" | "tune" | "curve" | "eq", samples: Float32Array, sampleRate: number,
  options: { key?: number; scale?: Scale; strength?: number; shift?: number; map?: VoiceMap } = {}, signal?: AbortSignal,
  onMap?: (map: VoiceMap) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error("Cancelado")); return; }
    const worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
    const copy = samples.slice();
    // A newer knob position makes this job useless: stop it so it does not compete for the CPU.
    signal?.addEventListener("abort", () => { worker.terminate(); reject(new Error("Cancelado")); }, { once: true });
    worker.onmessage = (event: MessageEvent<{ result: T; error?: string; map?: VoiceMap }>) => {
      worker.terminate();
      if (event.data.map) onMap?.(event.data.map);
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.result);
    };
    worker.onerror = () => { worker.terminate(); reject(new Error("No se pudo procesar el audio.")); };
    worker.postMessage({ id: 0, task, samples: copy, sampleRate, ...options }, [copy.buffer]);
  });
}
const voiceMaps = new WeakMap<object, VoiceMap>();
/** Tunes a take off the main thread. The pitch analysis (the slow part) runs once per take: it is kept
 * for `take` and reused whenever the knob, the key or the scale changes, so re-tuning is near instant. */
export function tuneAudio(take: object, samples: Float32Array, sampleRate: number,
  options: { key?: number; scale?: Scale; strength?: number; shift?: number }, signal?: AbortSignal): Promise<Float32Array> {
  const map = voiceMaps.get(take);
  return analyzeAudio<Float32Array>("tune", samples, sampleRate, map ? { ...options, map } : options, signal, (found) => voiceMaps.set(take, found));
}
