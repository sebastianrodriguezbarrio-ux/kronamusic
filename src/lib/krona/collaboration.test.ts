import { describe, expect, it } from "vitest";
import { applyTrackDetails } from "./arena";
import { SONGS, ME_ID } from "./data";
import { collaborationErrors, clanLikes, isSongArtist, songArtistIds, songMetrics, rankArtists } from "./rules";
import { juezBoard, withJuezBonus } from "./juez";
import type { SharedMessage } from "./social";

describe("créditos compartidos de lanzamientos", () => {
  const first = SONGS[0];
  if (!first) throw new Error("Se necesita un tema de prueba");
  const collaborators = [{ id: "luna", name: "Luna", handle: "@luna" }, { id: "nico", name: "Nico", handle: "@nico" }];
  const track = { ...first, id: "shared", artistId: "uploader", collaboration: true, collaborators };
  const directory = ["uploader", "luna", "nico"];
  it("exige elegir Sí o No", () => {
    expect(collaborationErrors(null, [], "uploader", directory)).toHaveLength(1);
    expect(collaborationErrors(undefined, [], "uploader", directory)).toHaveLength(1);
  });
  it("permite publicar sin colaboradores cuando se elige No", () => {
    expect(collaborationErrors(false, [], "uploader", directory)).toEqual([]);
  });
  it("exige al menos un artista cuando se elige Sí", () => {
    expect(collaborationErrors(true, [], "uploader", directory)).toHaveLength(1);
    expect(collaborationErrors(true, ["luna", "nico"], "uploader", directory)).toEqual([]);
  });
  it("identifica cuentas reales por ID, no solo nombres, y evita duplicados y al autor", () => {
    expect(collaborationErrors(true, ["inventado"], "uploader", directory)).toHaveLength(1);
    expect(collaborationErrors(true, ["uploader"], "uploader", directory)).toHaveLength(1);
    expect(collaborationErrors(true, ["luna", "luna"], "uploader", directory)).toHaveLength(1);
    expect(songArtistIds({ ...track, collaborators: [...collaborators, collaborators[0] ?? collaborators[1] ?? { id: "luna" }] })).toEqual(["uploader", "luna", "nico"]);
  });
  it("cada uno de los tres artistas recibe los mismos 2 likes y 5 reproducciones del único tema", () => {
    const metrics = songMetrics(track.id, "uploader", [
      { id: "listener-1", songIds: [track.id], plays: { shared: 3 } },
      { id: "listener-2", songIds: [track.id], plays: { shared: 2 } },
    ], ["luna", "nico"]);
    expect(metrics).toEqual({ likes: 2, plays: 5 });
    const songs = [{ ...track, ...metrics }];
    for (const id of ["uploader", "luna", "nico"]) {
      expect(isSongArtist(songs[0] ?? track, id)).toBe(true);
      expect(clanLikes([id], songs)).toBe(2);
      expect(songs.filter((s) => isSongArtist(s, id)).reduce((n, s) => n + s.plays, 0)).toBe(5);
    }
    expect(songs).toHaveLength(1);
    expect(clanLikes(["uploader", "luna", "nico"], songs)).toBe(2);
  });
  it("comparte el like y los dos corazones inyectados en Juez entre los tres artistas", () => {
    const event = (id: string, from: string, createdAt: number, action: NonNullable<SharedMessage["arena"]>["action"], songId: string, text = ""): SharedMessage => ({ id, from, createdAt, kind: "arena", to: "", time: "", text, arena: { action, songId } });
    const board = juezBoard([
      event("entry-1", "uploader", 1, "juez-entry", "shared"),
      event("entry-2", "listener", 2, "juez-entry", "other"),
      event("earn", "uploader", 3, "juez-like", "other"),
      event("like", "listener", 4, "juez-like", "shared"),
      event("inject", "uploader", 5, "juez-inject", "shared", "2"),
    ]);
    const metrics = withJuezBonus({ likes: 2, plays: 5 }, board, "shared");
    expect(metrics).toEqual({ likes: 5, plays: 6 });
    for (const id of ["uploader", "luna", "nico"]) {
      expect(clanLikes([id], [{ ...track, ...metrics }])).toBe(5);
      expect([{ ...track, ...metrics }].filter((s) => isSongArtist(s, id))[0]?.plays).toBe(6);
    }
  });
  it("recupera los colaboradores tras recarga solo del recibo creado por quien subió el tema", () => {
    const metadata: SharedMessage = { id: "track-shared", from: "uploader", createdAt: 1, kind: "arena", to: "", text: "", time: "", arena: { action: "track", songId: "shared", collaboration: true, collaborators } };
    const restored = applyTrackDetails({ ...track, collaborators: [] }, "uploader", [JSON.parse(JSON.stringify(metadata)) as SharedMessage], "luna");
    expect(restored.collaborators).toEqual([{ id: ME_ID, name: "Luna", handle: "@luna" }, collaborators[1]]);
    expect(restored.artistId).toBe("uploader");
    expect(isSongArtist(restored, ME_ID)).toBe(true);
    const forged = { ...metadata, from: "intruder" };
    expect(applyTrackDetails({ ...track, collaborators: [] }, "uploader", [forged]).collaborators).toEqual([]);
  });
  it("excluye reproducciones de cualquiera de los coautores", () => {
    expect(songMetrics("shared", "uploader", [
      { id: "uploader", songIds: [], plays: { shared: 30 } },
      { id: "luna", songIds: [], plays: { shared: 40 } },
      { id: "nico", songIds: [], plays: { shared: 50 } },
      { id: "listener", songIds: [], plays: { shared: 3 } },
    ], ["luna", "nico"]).plays).toBe(3);
  });
  it("el ranking de artistas incluye los likes de sus colaboraciones", () => {
    expect(rankArtists([{ id: "solo" }, { id: "luna" }], [{ ...track, likes: 10, plays: 5 }, { id: "solo-song", artistId: "solo", likes: 9, plays: 100 }]).map((a) => a.id)).toEqual(["luna", "solo"]);
  });
});