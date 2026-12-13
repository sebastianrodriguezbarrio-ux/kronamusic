import { describe, expect, it, vi } from "vitest";
import { effectiveFx, PRESETS } from "./multitrack";
import { personalPreset } from "./presets";
import { swapTrackAudio } from "./playback";

describe("rack KRONA", () => {
  it("conserva el AutoPitch existente en las voces", () => {
    expect(effectiveFx(PRESETS.trap.fx).tune).toBe(1);
    expect(effectiveFx(PRESETS.clean.fx).tune).toBe(0.25);
  });
  it("protege el beat sin modificar la configuración del preset", () => {
    expect(effectiveFx(PRESETS.trap.fx, true).tune).toBe(0);
    expect(PRESETS.trap.fx.tune).toBe(1);
  });
  it("bypass independiente conserva valores y no apaga otros efectos", () => {
    const original = { ...PRESETS.trap.fx, gate: 0.6, saturation: 0.4, doubler: 0.3, phone: 0.7, bypass: { gate: true, eq: true, comp: true } };
    const fx = effectiveFx(original);
    expect([fx.gate, fx.low, fx.mid, fx.high, fx.comp]).toEqual([0, 0, 0, 0, 0]);
    expect([fx.tune, fx.saturation, fx.doubler, fx.phone, fx.reverb]).toEqual([1, 0.4, 0.3, 0.7, 0.16]);
    expect(original.gate).toBe(0.6); expect(original.comp).toBe(0.5);
  });
  it("guarda cadena, bypass y tonalidad sin referencias compartidas", () => {
    const fx = { ...PRESETS.trap.fx, bypass: { reverb: true } };
    const preset = personalPreset("mi-cuenta", "  Mi voz  ", fx, 9, "menor");
    fx.bypass.reverb = false; fx.tune = 0;
    expect(preset.name).toBe("Mi voz"); expect(preset.owner).toBe("mi-cuenta");
    expect([preset.key, preset.scale, preset.fx.tune, preset.fx.bypass?.reverb]).toEqual([9, "menor", 1, true]);
    expect(() => personalPreset("cuenta", " ", fx, 0, "mayor")).toThrow();
  });
  it("reemplaza solo una fuente en la posición del reloj sin reiniciar otras", () => {
    const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
    const envelope = { gain: param(), connect: vi.fn(), disconnect: vi.fn() }; envelope.connect.mockReturnValue({});
    const source = { connect: vi.fn(() => envelope), start: vi.fn(), stop: vi.fn() };
    const beat = { stop: vi.fn() };
    const previous = { source: { stop: vi.fn(), disconnect: vi.fn() }, envelope: { gain: param(), disconnect: vi.fn() } };
    const ctx = { currentTime: 8, createGain: () => envelope, createBufferSource: () => source };
    const swapped = swapTrackAudio(ctx as unknown as AudioContext, previous as unknown as Parameters<typeof swapTrackAudio>[1], {} as AudioNode, { duration: 20 } as AudioBuffer, 6, 2);
    expect(swapped?.source).toBe(source); expect(source.start).toHaveBeenCalledWith(8.01, 4.01);
    expect(previous.source.stop).toHaveBeenCalledWith(8.04); expect(beat.stop).not.toHaveBeenCalled();
    expect(envelope.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, 8.04);
  });
});
