import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { KronaProvider, useKrona } from "./store";
import { ME_ID } from "./data";

afterEach(cleanup);

describe("bloqueo sin ocultar música pública", () => {
  it("quita el seguimiento al bloquear y no permite seguir hasta desbloquear", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    await act(async () => { await result.current.toggleFollow("luna"); });
    expect(result.current.following.has("luna")).toBe(true);
    await act(async () => { expect(await result.current.toggleBlock("luna")).toBe(true); });
    expect(result.current.following.has("luna")).toBe(false);
    await act(async () => { await result.current.toggleFollow("luna"); });
    expect(result.current.following.has("luna")).toBe(false);
    await act(async () => { await result.current.toggleBlock("luna"); });
    expect(result.current.following.has("luna")).toBe(false);
    await act(async () => { await result.current.toggleFollow("luna"); });
    expect(result.current.following.has("luna")).toBe(true);
  });
  it("guarda comentarios en demos y los devuelve junto al tema correcto", async () => {
    const { result } = renderHook(useKrona, { wrapper: KronaProvider });
    const demo = result.current.songs.find((s) => s.mode === "Demo (Feedback)");
    if (!demo) throw new Error("La prueba necesita una demo");
    await act(async () => { expect(await result.current.addComment(demo.id, "Buen flow en esta demo", [])).toBe(true); });
    expect(result.current.comments.find((c) => c.text === "Buen flow en esta demo")).toMatchObject({ songId: demo.id, authorId: ME_ID });
  });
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