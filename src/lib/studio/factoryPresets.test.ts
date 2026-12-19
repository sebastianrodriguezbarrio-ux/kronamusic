import { describe, expect, it } from "vitest";
import { FACTORY_PRESETS, searchPresets } from "./factoryPresets";
import { activeModules, effectiveFx, needsTune } from "./multitrack";

describe("biblioteca de presets", () => {
  it("ofrece 10 estilos de voz y 6 FX especiales con nombres únicos", () => {
    expect(FACTORY_PRESETS.filter((p) => p.group === "voz")).toHaveLength(10);
    expect(FACTORY_PRESETS.filter((p) => p.group === "fx")).toHaveLength(6);
    expect(new Set(FACTORY_PRESETS.map((p) => p.id)).size).toBe(FACTORY_PRESETS.length);
    expect(new Set(FACTORY_PRESETS.map((p) => p.name)).size).toBe(FACTORY_PRESETS.length);
  });
  it("busca sin distinguir acentos ni mayúsculas", () => {
    expect(searchPresets("melodico").map((p) => p.name)).toEqual(["Melódico Espacial"]);
    expect(searchPresets("  REGGAETON ").map((p) => p.id)).toEqual(["reggaeton-brillante"]);
    expect(searchPresets("")).toHaveLength(FACTORY_PRESETS.length);
  });
  it("los FX de octava pasan por K-Tune y el beat nunca se transpone", () => {
    const low = FACTORY_PRESETS.find((p) => p.id === "voz-diablo")!, high = FACTORY_PRESETS.find((p) => p.id === "voz-ardilla")!;
    expect([low.fx.pitch, high.fx.pitch]).toEqual([-12, 12]);
    expect(needsTune(effectiveFx(low.fx))).toBe(true);
    expect(needsTune(effectiveFx(low.fx, true))).toBe(false);
  });
  it("cada preset mantiene los niveles dentro de lo que admiten las perillas", () => {
    for (const p of FACTORY_PRESETS) {
      expect(p.fx.reverb).toBeLessThanOrEqual(0.8); expect(p.fx.delayMix).toBeLessThanOrEqual(0.8); expect(p.fx.delayFeedback).toBeLessThanOrEqual(0.85);
      if (p.id !== "dry") expect(activeModules(p.fx).length).toBeGreaterThan(0);
    }
  });
});
