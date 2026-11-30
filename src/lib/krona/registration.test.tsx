import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KronaProvider, useKrona } from "./store";

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), merge: vi.fn() }));
vi.mock("./cloud", async original => ({ ...await original<typeof import("./cloud")>(), signUpEmail: mocks.signUp }));
vi.mock("@/lib/appwrite", async original => ({ ...await original<typeof import("@/lib/appwrite")>(), mergeUserPrefs: mocks.merge }));
beforeEach(() => {
  mocks.signUp.mockReset().mockResolvedValue({ uid: "registered-artist", name: "Sol urbano", email: "sol@example.test" });
  mocks.merge.mockReset().mockResolvedValue(undefined);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });
describe("Registro de aceptación en la cuenta", () => {
  it("no crea una cuenta sin aceptar los términos y leer privacidad", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    await act(async () => { expect(await result.current.signUp("sol@example.test", "test-only-password", "Sol urbano", "Rap desde Caracas", null, { terms: false, privacy: true, age: true })).not.toBeNull(); });
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.merge).not.toHaveBeenCalled();
  });
  it("guarda fechas UTC y versiones en la cuenta creada antes de completar el registro", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    await act(async () => { expect(await result.current.signUp("sol@example.test", "test-only-password", "Sol urbano", "Rap desde Caracas", null, { terms: true, privacy: true, age: true })).toBeNull(); });
    expect(mocks.merge).toHaveBeenCalledWith({ legalAcceptance: {
      termsAcceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      privacyAcknowledgedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      termsVersion: "2026-11-29", privacyVersion: "2026-11-29", ageEligibilityConfirmed: true, method: "registration_checkboxes",
    } }, "registered-artist");
    expect(result.current.user?.uid).toBe("registered-artist");
    expect(result.current.profile.name).toBe("Sol urbano");
  });
});