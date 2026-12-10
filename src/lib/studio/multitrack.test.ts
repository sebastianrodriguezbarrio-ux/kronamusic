import { describe, expect, it } from "vitest";
import {
  analyzeNote,
  audibleTracks,
  encodeStereoWav,
  initialTracks,
  mixDuration,
} from "./multitrack";

describe("estudio multipista", () => {
  it("crea beat, dos voces y coros", () => {
    expect(initialTracks().map((t) => t.name)).toEqual(["Beat", "Voz Líder", "Apoyos", "Ad-libs"]);
  });
  it("solo y mute determinan las pistas de la mezcla", () => {
    const tracks = initialTracks().map((t) => ({ ...t, buffer: { duration: 2 } as AudioBuffer }));
    const solo = tracks[1];
    if (!solo) throw new Error("missing voice");
    solo.solo = true;
    expect(audibleTracks(tracks).map((t) => t.name)).toEqual(["Voz Líder"]);
    solo.mute = true;
    expect(audibleTracks(tracks).map((t) => t.name)).toEqual(["Beat", "Apoyos", "Ad-libs"]);
  });
  it("incluye el desplazamiento de cada toma en la duración", () => {
    expect(
      mixDuration([
        { ...initialTracks()[0], offset: 4, buffer: { duration: 6 } as AudioBuffer } as ReturnType<
          typeof initialTracks
        >[number],
      ]),
    ).toBe(10);
  });
  it("detecta la nota La en audio de 440Hz al exportar", () => {
    const tone = Float32Array.from(
      { length: 44100 },
      (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 44100),
    );
    expect(analyzeNote(tone, 44100)?.note).toBe("A");
    expect(analyzeNote(tone, 44100)?.confidence).toBeGreaterThan(0.9);
  });
  it("no inventa una nota para silencio", () => {
    expect(analyzeNote(new Float32Array(44100), 44100)).toBeNull();
  });
  it("exporta WAV estéreo con ambos canales", async () => {
    const buffer = {
      numberOfChannels: 2,
      length: 2,
      sampleRate: 44100,
      getChannelData: (c: number) => new Float32Array(c ? [-0.5, -0.25] : [0.5, 0.25]),
    } as AudioBuffer;
    const blob = encodeStereoWav(buffer);
    expect(blob.size).toBe(52);
  });
});
