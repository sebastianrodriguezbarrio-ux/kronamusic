import { describe, expect, it } from "vitest";

import { AUDIO_FILE_ACCEPT, encodeMp3, isMp3File, mp3FileName } from "./audio-conversion";

describe("conversión de audio a MP3", () => {
  it.each(["cancion.wav", "cancion.flac", "cancion.mp4", "cancion.m4a"])(
    "convierte %s en lugar de saltarlo como MP3",
    (name) => {
      expect(isMp3File(new File([new Uint8Array(1)], name))).toBe(false);
    },
  );

  it("conserva los MP3 y corrige su extensión y tipo si hace falta", () => {
    expect(isMp3File(new File([new Uint8Array(1)], "CANCION.MP3"))).toBe(true);
    expect(isMp3File(new File([new Uint8Array(1)], "cancion", { type: "audio/mpeg" }))).toBe(true);
    expect(mp3FileName("Mi tema.WAV")).toBe("Mi tema.mp3");
  });

  it("ofrece WAV, FLAC y MP4 en el selector de audio", () => {
    expect(AUDIO_FILE_ACCEPT).toContain(".wav");
    expect(AUDIO_FILE_ACCEPT).toContain(".flac");
    expect(AUDIO_FILE_ACCEPT).toContain(".mp4");
  });

  it("codifica PCM como un archivo MPEG de audio", async () => {
    const left = new Float32Array(1152 * 4);
    const right = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) {
      left[i] = Math.sin(i / 10) * 0.5;
      right[i] = Math.cos(i / 10) * 0.5;
    }
    const output = await encodeMp3([left, right], 44_100, "Prueba.wav");
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(output);
    });

    expect(output.name).toBe("Prueba.mp3");
    expect(output.type).toBe("audio/mpeg");
    expect(output.size).toBeGreaterThan(1000);
    const isMp3Header = bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
    const isId3Header = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    expect(isMp3Header || isId3Header).toBe(true);
  });
});
