import { describe, expect, it } from "vitest";
import { DEFAULT_MASTER, masterParams } from "./mastering";
import { audioName } from "./download";

describe("master de toda la canción", () => {
  it("Original no comprime ni añade ganancia con EQ en cero", () => {
    expect(masterParams(DEFAULT_MASTER)).toEqual({ low: 0, mid: 0, high: 0, threshold: 0, ratio: 1, gain: 1, limited: false });
  });
  it("Trap añade graves y protección de picos sobre el EQ general", () => {
    const p = masterParams({ style: "trap", low: -2, mid: 1, high: -1 });
    expect([p.low, p.mid, p.high]).toEqual([0, 0, 0]);
    expect(p.ratio).toBe(3); expect(p.limited).toBe(true);
  });
  it("Brillante realza agudos y Cálido los suaviza", () => {
    expect(masterParams({ ...DEFAULT_MASTER, style: "bright" }).high).toBe(2);
    expect(masterParams({ ...DEFAULT_MASTER, style: "warm" }).high).toBe(-1.5);
  });
  it("Natural mantiene compresión suave y permite EQ manual", () => {
    const p = masterParams({ ...DEFAULT_MASTER, style: "natural", low: 3 });
    expect(p.low).toBe(3); expect(p.ratio).toBe(1.5);
  });
  it("descarga usa el título sin caracteres de ruta y ofrece un nombre vacío seguro", () => {
    expect(audioName("  Mi:tema/01  ", "wav")).toBe("Mi-tema-01.wav");
    expect(audioName(" ", "mp3")).toBe("Mi tema.mp3");
  });
});
