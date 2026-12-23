import { detectBeatKey } from "./keyDetection";
import { analyzeVoice, autotune, type Scale, type VoiceMap } from "./autotune";
import { pitchCurve } from "./pitchCurve";
import { analyzeMixEq } from "./autoEq";

self.onmessage = (event: MessageEvent<{
  id: number; task: "key" | "tune" | "curve" | "eq"; samples: Float32Array; sampleRate: number;
  key?: number; scale?: Scale; strength?: number; shift?: number; map?: VoiceMap;
}>) => {
  const { id, task, samples, sampleRate, key = 0, scale = "cromatica", strength = 0, shift = 0 } = event.data;
  try {
    if (task === "tune") {
      // The take is listened to once; later knob moves send the saved map back and only re-pitch.
      const map = event.data.map ?? analyzeVoice(samples, sampleRate);
      const result = autotune(samples, sampleRate, { key, scale, strength, shift, map });
      self.postMessage({ id, result, map }, { transfer: [result.buffer] });
      return;
    }
    const result = task === "eq" ? analyzeMixEq(samples, sampleRate) : task === "key" ? detectBeatKey(samples, sampleRate)
      : task === "curve" ? pitchCurve(samples, sampleRate, key, scale)
      : autotune(samples, sampleRate, { key, scale, strength, shift });
    if (result instanceof Float32Array) self.postMessage({ id, result }, { transfer: [result.buffer] });
    else self.postMessage({ id, result });
  } catch { self.postMessage({ id, error: "No se pudo analizar el audio." }); }
};