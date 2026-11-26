import { encodeMp3 } from "./audio-conversion";
import { DEMO_SECONDS } from "./arena";

/** Decode, crop and encode only the chosen demo segment; never upload the original song. */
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
    const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, channel) =>
      decoded.getChannelData(channel).subarray(offset, offset + length),
    );
    const output = await encodeMp3(channels, decoded.sampleRate, "demo.mp3");
    return {
      file: output,
      url: URL.createObjectURL(output),
      duration: length / decoded.sampleRate,
    };
  } finally {
    await context.close();
  }
}
