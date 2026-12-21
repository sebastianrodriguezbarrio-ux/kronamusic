import { detectBeatKey } from "./keyDetection";
import { autotune, type Scale } from "./autotune";
import { pitchCurve } from "./pitchCurve";
import { analyzeMixEq } from "./autoEq";

self.onmessage = (event: MessageEvent<{
  id: number; task: "key" | "tune" | "curve" | "eq"; samples: Float32Array; sampleRate: number;
  key?: number; scale?: Scale; strength?: number; shift?: number;
}>) => {
  const { id, task, samples, sampleRate, key = 0, scale = "cromatica", strength = 0, shift = 0 } = event.data;
  try {
    const result = task === "eq" ? analyzeMixEq(samples, sampleRate) : task === "key" ? detectBeatKey(samples, sampleRate)
      : task === "curve" ? pitchCurve(samples, sampleRate, key, scale)
      : autotune(samples, sampleRate, { key, scale, strength, shift });
    if (result instanceof Float32Array) self.postMessage({ id, result }, { transfer: [result.buffer] });
    else self.postMessage({ id, result });
  } catch { self.postMessage({ id, error: "No se pudo analizar el audio." }); }
};