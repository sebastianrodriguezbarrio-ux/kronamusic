const MP3_BITRATE_KBPS = 192;
const MP3_FRAME_SAMPLES = 1152;

export const AUDIO_FILE_ACCEPT = "audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.mp4";

/** MP3 files already have the required format; every other decodable audio file is converted. */
export function isMp3File(file: Pick<File, "name" | "type">): boolean {
  return file.type.toLowerCase() === "audio/mpeg" || /\.mp3$/i.test(file.name);
}

export function mp3FileName(name: string): string {
  const clean = name.trim().replace(/\.[^.]+$/, "") || "audio";
  return `${clean}.mp3`;
}

function pcmChunk(channel: Float32Array, start: number, length: number): Int16Array {
  const output = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const value = channel[start + i] ?? 0;
    const sample = Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
    output[i] = Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
  }
  return output;
}

/** Encode one or two PCM channels as a real MPEG audio file, without a server or native codec. */
export async function encodeMp3(
  channels: readonly Float32Array[],
  sampleRate: number,
  name = "audio.mp3",
): Promise<File> {
  const source = channels.slice(0, 2);
  const length = source[0]?.length ?? 0;
  if (!length || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("El archivo no contiene audio válido");
  }

  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(source.length, Math.round(sampleRate), MP3_BITRATE_KBPS);
  const parts: ArrayBuffer[] = [];
  const append = (encoded: Uint8Array) => {
    if (!encoded.byteLength) return;
    const copy = new ArrayBuffer(encoded.byteLength);
    new Uint8Array(copy).set(encoded);
    parts.push(copy);
  };

  for (let start = 0; start < length; start += MP3_FRAME_SAMPLES) {
    const blockLength = Math.min(MP3_FRAME_SAMPLES, length - start);
    const left = pcmChunk(source[0]!, start, blockLength);
    const right = source[1] ? pcmChunk(source[1], start, blockLength) : undefined;
    append(right ? encoder.encodeBuffer(left, right) : encoder.encodeBuffer(left));
  }
  append(encoder.flush());

  const output = new File(parts, mp3FileName(name), { type: "audio/mpeg" });
  if (!output.size) throw new Error("No se pudo crear el archivo MP3");
  return output;
}

/** Decode WAV, FLAC, MP4/M4A and other browser-supported audio, then save it as MP3. */
export async function convertAudioToMp3(file: File): Promise<File> {
  if (isMp3File(file)) {
    if (file.type.toLowerCase() === "audio/mpeg" && /\.mp3$/i.test(file.name)) return file;
    return new File([file], mp3FileName(file.name), { type: "audio/mpeg" });
  }

  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, channel) =>
      decoded.getChannelData(channel),
    );
    return await encodeMp3(channels, decoded.sampleRate, file.name);
  } finally {
    await context.close();
  }
}
