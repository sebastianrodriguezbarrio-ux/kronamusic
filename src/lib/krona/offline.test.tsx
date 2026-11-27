import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KronaProvider, useKrona, usePlayer } from "./store";
import { readOfflineSnapshot, writeOfflineSnapshot, clearOfflineSnapshot, type OfflineSnapshot } from "./offline-cache";
import { emptyProfile } from "./identity";
import { SONGS } from "./data";
import { refusesOfflineWorker } from "./pwa";

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

function sample(uid = "artist-1"): OfflineSnapshot {
  return { version: 1, user: { uid, name: "Artista" }, profile: emptyProfile("Artista"), songs: SONGS, social: { profiles: [], clans: [], collabs: [], likes: [], messages: [] }, media: [], blocked: [], krones: 450, verified: false };
}

describe("lectura sin internet", () => {
  it("no descuenta Krones al intentar publicar en Juez sin conexión", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const before = result.current.krones;
    await act(async () => {
      expect(result.current.spend(2000, "Publicación en Juez")).toBe(false);
      expect(await result.current.sendArena({ action: "juez-entry", songId: "s1" })).toBe(false);
    });
    expect(result.current.krones).toBe(before);
  });
  it("no añade likes sin conexión", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const before = [...result.current.liked];
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => { result.current.toggleLike("s1"); });
    expect([...result.current.liked]).toEqual(before);
  });
  it("rechaza mensajes y comentarios sin añadirlos ni ponerlos en cola", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const comments = result.current.comments;
    const chats = result.current.chats;
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => {
      expect(await result.current.addComment("s1", "Sin conexión", [])).toBe(false);
      expect(await result.current.sendMessage(chats[0]?.id ?? "missing", "Sin conexión")).toBe(false);
    });
    expect(result.current.comments).toEqual(comments);
    expect(result.current.chats).toEqual(chats);
  });
  it("no publica, borra, sigue ni altera el perfil sin conexión", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const before = result.current.songs;
    const profile = result.current.profile;
    const song = before[0];
    if (!song) throw new Error("Se necesita un tema");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => {
      expect(await result.current.addSong(song)).toBe(false);
      expect(await result.current.removeSong(song.id)).toBe(false);
      await result.current.toggleFollow("offline-artist");
      result.current.updateProfile({ ...profile, name: "No guardar" });
    });
    expect(result.current.songs).toEqual(before);
    expect(result.current.profile).toEqual(profile);
    expect(result.current.following.has("offline-artist")).toBe(false);
  });
  it("rechaza la reproducción de enlaces remotos sin conexión", async () => {
    const { result } = renderHook(() => ({ app: useKrona(), player: usePlayer() }), { wrapper: KronaProvider });
    const first = result.current.app.songs[0];
    if (!first) throw new Error("Se necesita un tema");
    await act(async () => { await result.current.app.addSong({ ...first, id: "remote", collaboration: false, audioUrl: "https://example.com/track.mp3" }); });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => { result.current.player.play("remote"); });
    expect(result.current.player.songId).toBeNull();
    expect(result.current.player.playing).toBe(false);
  });
  it("vuelve a permitir acciones al recuperar la conexión sin cambiar de pantalla", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => { result.current.toggleLike("s1"); });
    expect(result.current.liked.has("s1")).toBe(false);
    online.mockReturnValue(true);
    await act(async () => { result.current.toggleLike("s1"); });
    expect(result.current.liked.has("s1")).toBe(true);
  });
});

describe("datos guardados por cuenta", () => {
  it("devuelve la última cuenta, no los datos de otra cuenta", () => {
    writeOfflineSnapshot(sample());
    writeOfflineSnapshot(sample("artist-2"));
    expect(readOfflineSnapshot()?.user.uid).toBe("artist-2");
    localStorage.setItem("krona_offline_account_v1", "artist-3");
    expect(readOfflineSnapshot()).toBeNull();
  });
  it("borra la copia activa al cerrar sesión", () => {
    writeOfflineSnapshot(sample());
    clearOfflineSnapshot();
    expect(readOfflineSnapshot()).toBeNull();
    expect(localStorage.getItem("krona_offline_v1_artist-1")).toBeNull();
  });
  it("no guarda credenciales o el correo en la identidad de lectura", () => {
    writeOfflineSnapshot({ ...sample(), user: { uid: "artist-1", name: "Artista", email: "not-saved@example.com", token: "not-a-real-token" } } as OfflineSnapshot);
    expect(readOfflineSnapshot()?.user).toEqual({ uid: "artist-1", name: "Artista" });
  });
  it("ignora datos corruptos o cuyo dueño no coincide", () => {
    writeOfflineSnapshot(sample());
    localStorage.setItem("krona_offline_v1_artist-1", "{broken");
    expect(readOfflineSnapshot()).toBeNull();
    localStorage.setItem("krona_offline_v1_artist-1", JSON.stringify(sample("another")));
    expect(readOfflineSnapshot()).toBeNull();
  });
});

describe("seguridad de la caché de interfaz", () => {
  it.each(["id-preview--abc.lovable.app", "preview-2--abc.gpt-eng.com", "project--abc-dev.lovable.app", "app.lovableproject.com", "beta.lovable.dev", "main.beta.lovable.dev"])("no registra en vista previa %s", (host) => {
    expect(refusesOfflineWorker(host, true, false, "")).toBe(true);
  });
  it("permite el dominio publicado y dominios personalizados, no desarrollo, iframe ni sw=off", () => {
    expect(refusesOfflineWorker("kronamusic.app", true, false, "")).toBe(false);
    expect(refusesOfflineWorker("kronamusic.lovable.app", true, false, "")).toBe(false);
    expect(refusesOfflineWorker("preview-v2--shop.example.com", true, false, "")).toBe(false);
    expect(refusesOfflineWorker("kronamusic.app", false, false, "")).toBe(true);
    expect(refusesOfflineWorker("kronamusic.app", true, true, "")).toBe(true);
    expect(refusesOfflineWorker("kronamusic.app", true, false, "?sw=off")).toBe(true);
  });
});