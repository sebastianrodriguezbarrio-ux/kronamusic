import { encodeWav } from "@/lib/studio/autotune";
import { DEMO_SECONDS } from "./arena";

/** Decode and upload only the chosen demo segment, never the original song. */
export async function prepareDemo(file: File | undefined, url: string | undefined, start: number) {
  const input =
    file ??
    (await fetch(url ?? "").then((r) => {
      if (!r.ok) throw new Error("No se pudo leer el audio");
      return r.blob();
    }));
  if (!input) throw new Error("Selecciona un audio válido");
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await input.arrayBuffer());
    const offset = Math.floor(
      Math.max(0, Math.min(start, decoded.duration - DEMO_SECONDS)) * decoded.sampleRate,
    );
    const length = Math.min(decoded.length - offset, DEMO_SECONDS * decoded.sampleRate);
    const samples = new Float32Array(length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
      const data = decoded.getChannelData(channel);
      for (let i = 0; i < length; i++)
        samples[i] = (samples[i] ?? 0) + (data[offset + i] ?? 0) / decoded.numberOfChannels;
    }
    const output = new File([encodeWav(samples, decoded.sampleRate)], "demo.wav", {
      type: "audio/wav",
    });
    return {
      file: output,
      url: URL.createObjectURL(output),
      duration: length / decoded.sampleRate,
    };
  } finally {
    await context.close();
  }
}
