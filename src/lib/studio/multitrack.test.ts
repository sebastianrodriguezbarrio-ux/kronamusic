import { describe, expect, it } from "vitest";
import {
  analyzeNote,
  audibleTracks,
  encodeStereoWav,
  initialTracks,
  mixDuration,
  pushHistory,
  redoHistory,
  trackChainParams,
  undoHistory,
} from "./multitrack";

describe("estudio multipista", () => {
  it("crea beat, dos voces y coros", () => {
    expect(initialTracks().map((t) => t.id)).toEqual(["track-0", "track-1", "track-4", "track-2", "track-3"]);
    expect(initialTracks().map((t) => t.name)).toEqual(["Beat", "Voz Líder 1", "Voz Líder 2", "Apoyos", "Ad-libs"]);
  });
  it("solo y mute determinan las pistas de la mezcla", () => {
    const tracks = initialTracks().map((t) => ({ ...t, buffer: { duration: 2 } as AudioBuffer }));
    const solo = tracks[1];
    if (!solo) throw new Error("missing voice");
    solo.solo = true;
    expect(audibleTracks(tracks).map((t) => t.name)).toEqual(["Voz Líder 1"]);
    solo.mute = true;
    expect(audibleTracks(tracks).map((t) => t.name)).toEqual(["Beat", "Voz Líder 2", "Apoyos", "Ad-libs"]);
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
  it("deshace y rehace ajustes en orden", () => {
    let h = pushHistory<number>({ past: [], future: [] }, 1);
    const u = undoHistory(h, 2);
    expect(u?.value).toBe(1);
    h = u!.h;
    expect(redoHistory(h, 1)?.value).toBe(2);
    expect(undoHistory({ past: [], future: [] }, 1)).toBeNull();
  });
  it("Deshacer conserva solo los últimos 10 pasos para no llenar la memoria", () => {
    let h: { past: number[]; future: number[] } = { past: [], future: [] };
    for (let i = 1; i <= 25; i++) h = pushHistory(h, i);
    expect(h.past).toEqual([16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  });
  it("de-esser, compresor y limitador apagados no alteran la señal", () => {
    const p = trackChainParams({ fx: { ...initialTracks()[0]!.fx } });
    expect(p).toEqual({ deessGain: -0, compThreshold: -0, compRatio: 1, makeup: 1, limitThreshold: -1.5 });
  });
});
describe("techo de la mezcla final", () => {
  it("baja una mezcla que pasa de -1 dB y no toca una que ya cabe", async () => {
    const { ceilingGain } = await import("./multitrack");
    expect(1.288 * ceilingGain(1.288)).toBeCloseTo(0.89, 5);
    expect(ceilingGain(0.5)).toBe(1);
  });
});
