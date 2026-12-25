import { beforeEach, describe, expect, it, vi } from "vitest";

describe("permiso de micrófono al entrar al estudio", () => {
  beforeEach(() => {
    vi.resetModules();
    sessionStorage.clear();
  });

  function media(state: PermissionState = "prompt") {
    const stop = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: vi.fn().mockResolvedValue({ state }) } });
    return { stop, getUserMedia };
  }

  it("no pide permiso al cargar el módulo; lo pide en la primera entrada y libera el micrófono", async () => {
    const { stop, getUserMedia } = media();
    const { requestStudioMicrophone } = await import("./microphone");
    expect(getUserMedia).not.toHaveBeenCalled();
    await Promise.all([requestStudioMicrophone(), requestStudioMicrophone()]);
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true });
    expect(stop).toHaveBeenCalledOnce();
    vi.resetModules();
    await (await import("./microphone")).requestStudioMicrophone();
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it.each(["granted", "denied"] as const)("no abre el micrófono si el permiso ya está %s", async (state) => {
    const { getUserMedia } = media(state);
    await (await import("./microphone")).requestStudioMicrophone();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("una negativa no bloquea el estudio ni repite automáticamente la petición", async () => {
    const { getUserMedia } = media();
    getUserMedia.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    const { requestStudioMicrophone } = await import("./microphone");
    await expect(requestStudioMicrophone()).resolves.toBeUndefined();
    await requestStudioMicrophone();
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it("solicita permiso también si Android no admite consultarlo previamente", async () => {
    const { getUserMedia, stop } = media();
    Object.defineProperty(navigator, "permissions", { configurable: true, value: undefined });
    await (await import("./microphone")).requestStudioMicrophone();
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });
});