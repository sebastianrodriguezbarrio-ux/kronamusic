import { describe, expect, it, vi } from "vitest";
import { BANDLAB_PACKAGE, BANDLAB_STORE, launchBandLab } from "./bandlab";

describe("acceso externo a BandLab", () => {
  it("abre la aplicación instalada sin pasar por Google Play", async () => {
    const launcher = {
      canOpenUrl: vi.fn().mockResolvedValue({ value: true }),
      openUrl: vi.fn().mockResolvedValue({ completed: true }),
    };
    await launchBandLab(launcher);
    expect(launcher.canOpenUrl).toHaveBeenCalledWith({ url: "com.bandlab.bandlab" });
    expect(launcher.openUrl).toHaveBeenCalledExactlyOnceWith({ url: BANDLAB_PACKAGE });
  });

  it("abre Google Play cuando BandLab no está instalada", async () => {
    const launcher = {
      canOpenUrl: vi.fn().mockResolvedValue({ value: false }),
      openUrl: vi.fn().mockResolvedValue({ completed: true }),
    };
    await launchBandLab(launcher);
    expect(launcher.openUrl).toHaveBeenCalledExactlyOnceWith({ url: BANDLAB_STORE });
  });

  it("recurre a Google Play si la aplicación no consigue abrirse", async () => {
    const launcher = {
      canOpenUrl: vi.fn().mockResolvedValue({ value: true }),
      openUrl: vi
        .fn()
        .mockResolvedValueOnce({ completed: false })
        .mockResolvedValueOnce({ completed: true }),
    };
    await launchBandLab(launcher);
    expect(launcher.openUrl).toHaveBeenNthCalledWith(2, { url: BANDLAB_STORE });
  });

  it("avisa cuando ninguna opción se puede abrir", async () => {
    await expect(
      launchBandLab({
        canOpenUrl: vi.fn().mockResolvedValue({ value: false }),
        openUrl: vi.fn().mockResolvedValue({ completed: false }),
      }),
    ).rejects.toThrow("No se pudo abrir BandLab ni Google Play.");
  });
});
