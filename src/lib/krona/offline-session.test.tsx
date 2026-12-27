import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { emptyProfile } from "./identity";
import { readOfflineSnapshot, writeOfflineSnapshot } from "./offline-cache";
import type { CloudUser } from "./cloud";
import { walletFromBalance } from "./wallet";

const mocks = vi.hoisted(() => ({ user: vi.fn(), saveProfile: vi.fn(), loadProfile: vi.fn(), loadMedia: vi.fn(), loadSocial: vi.fn(), loadBlocked: vi.fn(), loadEconomy: vi.fn(), saveEconomy: vi.fn(), loadAdLedger: vi.fn() }));
vi.mock("./cloud", async (original) => ({ ...await original<typeof import("./cloud")>(), loadCurrentUser: mocks.user, loadProfile: mocks.loadProfile, loadMedia: mocks.loadMedia, saveProfile: mocks.saveProfile }));
vi.mock("./social", async (original) => ({ ...await original<typeof import("./social")>(), loadSocial: mocks.loadSocial, savePublicProfile: vi.fn().mockResolvedValue(undefined) }));
vi.mock("./safety", async (original) => ({ ...await original<typeof import("./safety")>(), loadBlocked: mocks.loadBlocked }));
vi.mock("./economy", async (original) => ({ ...await original<typeof import("./economy")>(), loadEconomy: mocks.loadEconomy, saveEconomy: mocks.saveEconomy }));
vi.mock("./ad-ledger", async (original) => ({ ...await original<typeof import("./ad-ledger")>(), loadAdLedger: mocks.loadAdLedger }));
const tracks: [] = [];
vi.mock("@/hooks/useKronaTracks", () => ({ useKronaTracks: () => ({ tracks, loading: false, addTrack: vi.fn(), removeTrack: vi.fn() }) }));

let store: typeof import("./store");
beforeAll(async () => {
  vi.stubEnv("MODE", "production");
  store = await import("./store");
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("arranque con copia local, nunca autenticación simulada", () => {
  it("restaura el perfil sin red y bloquea escrituras hasta validar la sesión al reconectar", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const social = { profiles: [], clans: [], collabs: [], likes: [], messages: [] };
    writeOfflineSnapshot({ version: 1, user: { uid: "saved-artist", name: "Artista guardado" }, profile: emptyProfile("Artista guardado"), songs: [], social, media: [], blocked: [], krones: 2450, verified: false });
    let resolveUser: ((u: CloudUser | null) => void) | undefined;
    mocks.user.mockImplementation(() => new Promise<CloudUser | null>((resolve) => { resolveUser = resolve; }));
    mocks.loadProfile.mockResolvedValue({ name: "Artista validado" });
    mocks.loadMedia.mockResolvedValue([]);
    mocks.loadSocial.mockResolvedValue(social);
    mocks.loadBlocked.mockResolvedValue([]);
    mocks.loadEconomy.mockResolvedValue(walletFromBalance(2450));
    mocks.saveEconomy.mockResolvedValue(undefined);
    mocks.loadAdLedger.mockResolvedValue({ day: "2026-11-27", count: 0, lastAt: null });
    const { result } = renderHook(store.useKrona, { wrapper: store.KronaProvider });
    await waitFor(() => expect(result.current.user?.uid).toBe("saved-artist"));
    expect(result.current.profile.name).toBe("Artista guardado");
    expect(result.current.krones).toBe(2450);
    expect(mocks.user).not.toHaveBeenCalled();
    await act(async () => { expect(result.current.spend(2000, "Juez")).toBe(false); });
    online.mockReturnValue(true);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(mocks.user).toHaveBeenCalledTimes(1));
    await act(async () => { result.current.updateProfile(emptyProfile("No guardar")); });
    expect(result.current.profile.name).toBe("Artista guardado");
    expect(mocks.saveProfile).not.toHaveBeenCalled();
    await act(async () => { resolveUser?.({ uid: "saved-artist", name: "Artista validado", email: null }); });
    await waitFor(() => expect(result.current.profile.name).toBe("Artista validado"));
    await act(async () => { expect(result.current.requireNetwork()).toBe(true); });
  });
  it("no permite entrar por una copia local cuando la sesión real ya no existe", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    writeOfflineSnapshot({ version: 1, user: { uid: "expired", name: "Antigua" }, profile: emptyProfile("Antigua"), songs: [], social: { profiles: [], clans: [], collabs: [], likes: [], messages: [] }, media: [], blocked: [], krones: 450, verified: false });
    mocks.user.mockResolvedValue(null);
    const { result } = renderHook(store.useKrona, { wrapper: store.KronaProvider });
    await waitFor(() => expect(result.current.user?.uid).toBe("expired"));
    online.mockReturnValue(true);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(result.current.user).toBeNull());
    expect(readOfflineSnapshot()).toBeNull();
  });
});