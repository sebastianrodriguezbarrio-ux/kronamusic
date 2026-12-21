import type { Scale } from "./autotune";
import type { BeatKey } from "./keyDetection";
import type { PitchPoint } from "./pitchCurve";
import type { EqProposal } from "./autoEq";

/** One disposable worker per job, never imported or instantiated during SSR. */
export function analyzeAudio<T extends BeatKey | PitchPoint[] | Float32Array | EqProposal | null>(
  task: "key" | "tune" | "curve" | "eq", samples: Float32Array, sampleRate: number,
  options: { key?: number; scale?: Scale; strength?: number; shift?: number } = {}, signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error("Cancelado")); return; }
    const worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
    const copy = samples.slice();
    // A newer knob position makes this job useless: stop it so it does not compete for the CPU.
    signal?.addEventListener("abort", () => { worker.terminate(); reject(new Error("Cancelado")); }, { once: true });
    worker.onmessage = (event: MessageEvent<{ result: T; error?: string }>) => {
      worker.terminate();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.result);
    };
    worker.onerror = () => { worker.terminate(); reject(new Error("No se pudo procesar el audio.")); };
    worker.postMessage({ id: 0, task, samples: copy, sampleRate, ...options }, [copy.buffer]);
  });
}