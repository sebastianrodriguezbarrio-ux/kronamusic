import { describe, expect, it, vi } from "vitest";
import { deliverAudio } from "./download";
describe("descarga directa", () => {
  it("descarga con nombre sin abrir Compartir en pantallas táctiles", async () => {
    vi.useFakeTimers();
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:descarga");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toBe("Mi voz.wav"); expect(this.href).toBe("blob:descarga"); });
    expect(await deliverAudio(new Blob(["wav"], { type: "audio/wav" }), "Mi voz.wav")).toBe("Descargando Mi voz.wav");
    expect(click).toHaveBeenCalledOnce(); expect(create).toHaveBeenCalledOnce(); expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30000); expect(revoke).toHaveBeenCalledWith("blob:descarga");
    vi.restoreAllMocks(); vi.useRealTimers();
  });
});
