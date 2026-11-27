import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { KronaProvider, useKrona } from "./store";
import { ME_ID } from "./data";

afterEach(cleanup);

describe("bloqueo sin ocultar música pública", () => {
  it("mantiene los temas y sus likes, escuchas y autor después de bloquear", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const target = result.current.songs.find((s) => s.artistId !== ME_ID);
    if (!target) throw new Error("La prueba necesita un tema de otra persona");
    const before = result.current.songs.map((s) => s.id);
    await act(async () => { expect(await result.current.toggleBlock(target.artistId)).toBe(true); });
    expect(result.current.songs.map((s) => s.id)).toEqual(before);
    expect(result.current.song(target.id)).toMatchObject({ id: target.id, artistId: target.artistId, likes: target.likes, plays: target.plays });
    expect(result.current.artist(target.artistId).id).toBe(target.artistId);
  });
  it("no permite comentar ni abrir un chat con el autor bloqueado", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const target = result.current.songs.find((s) => s.artistId !== ME_ID);
    if (!target) throw new Error("La prueba necesita un tema de otra persona");
    await act(async () => { await result.current.toggleBlock(target.artistId); });
    await act(async () => {
      expect(await result.current.addComment(target.id, "Hola", [])).toBe(false);
      result.current.openDirectChat(target.artistId);
    });
    expect(result.current.comments.some((c) => c.authorId === target.artistId)).toBe(false);
    expect(result.current.chats.some((c) => c.kind === "direct" && c.artistId === target.artistId)).toBe(false);
  });
});