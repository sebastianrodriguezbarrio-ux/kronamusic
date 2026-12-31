import { describe, expect, it } from "vitest";
import { recommendFeed, type Genre } from "./rules";

const track = (id: string, artistId: string, genre: Genre, createdAt = 1) => ({ id, artistId, genre, createdAt });
const catalog = [track("heard", "favorite", "Trap"), track("artist", "favorite", "Rap"), track("genre", "new", "Trap"), track("other", "other", "Drill", 3)];
const listener = { id: "listener", songIds: [], plays: { heard: 4 } };
describe("recomendaciones personales", () => {
  it("prioriza temas de los artistas escuchados", () => {
    expect(recommendFeed(catalog.slice(1), catalog, listener, 10).map((s) => s.id)).toEqual(["artist", "genre", "other"]);
  });
  it("recomienda otros artistas del género escuchado", () => {
    expect(recommendFeed(catalog.slice(2), catalog, listener, 10)[0]?.id).toBe("genre");
  });
  it("sin escuchas conserva las novedades", () => {
    expect(recommendFeed(catalog.slice(1), catalog, null, 10).map((s) => s.id)).toEqual(["other", "artist", "genre"]);
  });
  it("cambia el orden para otra cuenta sin mezclar sus escuchas", () => {
    expect(recommendFeed(catalog.slice(1), catalog, { id: "second", songIds: [], plays: { other: 3 } }, 10)[0]?.id).toBe("other");
  });
  it("mantiene promociones activas delante de las recomendaciones", () => {
    const promoted = { ...track("promoted", "unknown", "Drill"), boostedAt: 5 };
    expect(recommendFeed([...catalog.slice(1), promoted], catalog, listener, 10)[0]?.id).toBe("promoted");
  });
  it("ignora likes, contadores inválidos y temas que ya no existen", () => {
    expect(recommendFeed(catalog.slice(1), catalog, { id: "listener", songIds: ["heard"], plays: { heard: -2, missing: 999, other: NaN } }, 10)[0]?.id).toBe("other");
  });
  it("pone lo subido desde la última visita antes de los gustos, del más nuevo al más viejo", () => {
    const items = [...catalog.slice(1), track("nuevo-a", "unknown", "Drill", 6), track("nuevo-b", "unknown", "Drill", 8)];
    expect(recommendFeed(items, catalog, listener, 10, 5).map((s) => s.id)).toEqual(["nuevo-b", "nuevo-a", "artist", "genre", "other"]);
  });
  it("respeta los impulsos activos por encima de lo nuevo", () => {
    const promoted = { ...track("promoted", "unknown", "Drill"), boostedAt: 5 };
    expect(recommendFeed([track("nuevo", "unknown", "Drill", 8), promoted], catalog, listener, 10, 5).map((s) => s.id)).toEqual(["promoted", "nuevo"]);
  });
  it("sin visita anterior conserva el orden por gustos", () => {
    expect(recommendFeed(catalog.slice(1), catalog, listener, 10, null).map((s) => s.id)).toEqual(["artist", "genre", "other"]);
  });
  it("considera también artistas colaboradores de temas escuchados", () => {
    const collab = { ...track("collab", "main", "Trap"), collaborators: [{ id: "favorite" }] };
    expect(recommendFeed(catalog.slice(1), [...catalog, collab], { id: "listener", songIds: [], plays: { collab: 4 } }, 10)[0]?.id).toBe("artist");
  });
});