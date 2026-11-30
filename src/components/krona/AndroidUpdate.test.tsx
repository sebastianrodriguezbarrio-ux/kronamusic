import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AndroidUpdateGate } from "./AndroidUpdate";
const mocks = vi.hoisted(() => ({ platform: vi.fn(), info: vi.fn(), release: vi.fn(), open: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: mocks.platform } }));
vi.mock("@capacitor/app", () => ({ App: { getInfo: mocks.info } }));
vi.mock("@capacitor/app-launcher", () => ({ AppLauncher: { openUrl: mocks.open } }));
vi.mock("@/lib/krona/android-release", async original => ({ ...await original<typeof import("@/lib/krona/android-release")>(), readAndroidRelease: mocks.release }));
beforeEach(() => {
  mocks.platform.mockReset().mockReturnValue("android");
  mocks.info.mockReset().mockResolvedValue({ build: "1" });
  mocks.release.mockReset().mockResolvedValue({ versionName: "2.0", versionCode: 2, requiredVersionCode: 2, apkUrl: "https://kronamusic.app/krona.apk" });
  mocks.open.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);
describe("Entrada de Android y actualización", () => {
  it("impide entrar en una versión antigua y abre la APK oficial al pulsar descargar", async () => {
    render(<AndroidUpdateGate><p>Cuenta abierta</p></AndroidUpdateGate>);
    fireEvent.click(await screen.findByRole("button", { name: "Descargar nueva APK" }));
    expect(screen.queryByText("Cuenta abierta")).toBeNull();
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith({ url: "https://kronamusic.app/krona.apk" }));
  });
  it("no bloquea la cuenta sin un enlace de descarga", async () => {
    mocks.release.mockResolvedValue({ versionName: "2.0", versionCode: 2, requiredVersionCode: 2, apkUrl: null });
    render(<AndroidUpdateGate><p>Cuenta abierta</p></AndroidUpdateGate>);
    expect(await screen.findByText("Cuenta abierta")).toBeInTheDocument();
  });
  it("conserva el modo sin conexión si falla la comprobación", async () => {
    mocks.release.mockRejectedValue(new Error("offline"));
    render(<AndroidUpdateGate><p>Lectura sin conexión</p></AndroidUpdateGate>);
    expect(await screen.findByText("Lectura sin conexión")).toBeInTheDocument();
  });
  it("nunca exige actualizar al entrar desde la web", async () => {
    mocks.platform.mockReturnValue("web");
    render(<AndroidUpdateGate><p>Web abierta</p></AndroidUpdateGate>);
    expect(await screen.findByText("Web abierta")).toBeInTheDocument();
    expect(mocks.release).not.toHaveBeenCalled();
  });
});