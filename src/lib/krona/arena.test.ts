import { describe, expect, it } from "vitest";
import {
  arenaFeed,
  DEMO_SECONDS,
  DUEL_DURATION_MS,
  duelResult,
  liveDuels,
  validDemoDuration,
} from "./arena";
import type { SharedMessage } from "./social";
import { SONGS } from "./data";

describe("Arena real", () => {
  it("admite demos de máximo 30 segundos", () => {
    expect(DEMO_SECONDS).toBe(30);
    expect(validDemoDuration(30)).toBe(true);
    expect(validDemoDuration(30.01)).toBe(false);
    expect(validDemoDuration(0)).toBe(false);
  });
  it("separa pruebas y lanzamientos completos", () => {
    const first = SONGS[0];
    if (!first) throw new Error("Missing fixture");
    const songs = [
      { ...first, id: "demo", mode: "Demo (Feedback)" as const },
      { ...first, id: "full", mode: "Lanzamiento" as const },
      { ...first, id: "battle", mode: "Reto / Batalla" as const },
    ];
    expect(arenaFeed(songs, true).map((s) => s.id)).toEqual(["demo"]);
    expect(arenaFeed(songs, false).map((s) => s.id)).toEqual(["full"]);
  });
  const first = SONGS[0];
  if (!first) throw new Error("Missing fixture");
  const songs = [
    { ...first, id: "a", artistId: "alice" },
    { ...first, id: "b", artistId: "bob" },
  ];
  const request: SharedMessage = {
    id: "request",
    kind: "arena",
    from: "alice",
    to: "bob",
    text: "",
    time: "",
    createdAt: 100,
    arena: { action: "invitation", songId: "a" },
  };
  const accept: SharedMessage = {
    ...request,
    id: "accept",
    from: "bob",
    createdAt: 1000,
    arena: { action: "accept", requestId: "request", songId: "b" },
  };
  const vote = (id: string, from: string, createdAt: number, side: "a" | "b"): SharedMessage => ({
    ...request,
    id,
    from,
    createdAt,
    arena: { action: "vote", requestId: "request", side },
  });
  it("inicia 24 horas al aceptar y decide según votos guardados", () => {
    expect(DUEL_DURATION_MS).toBe(86_400_000);
    const d = liveDuels([request, accept, vote("v1", "listener", 2000, "b")], songs)[0];
    if (!d) throw new Error("Missing duel");
    expect(d.endsAt).toBe(86_401_000);
    expect(duelResult(d, 86_400_999)).toBe("pending");
    expect(duelResult(d, 86_401_000)).toBe("b");
  });
  it("cuenta una vez por usuario y rechaza votos al terminar", () => {
    const d = liveDuels(
      [
        request,
        accept,
        vote("v1", "listener", 2000, "a"),
        vote("v2", "listener", 3000, "b"),
        vote("late", "other", 86_401_000, "b"),
      ],
      songs,
    )[0];
    expect(d?.votesA).toBe(1);
    expect(d?.votesB).toBe(0);
  });
  it("solo permite al invitado aceptar con su propio tema", () => {
    expect(liveDuels([request, { ...accept, from: "intruder" }], songs)).toEqual([]);
    expect(
      liveDuels(
        [request, { ...accept, arena: { action: "accept", requestId: "request", songId: "a" } }],
        songs,
      ),
    ).toEqual([]);
  });
  it("declara empate cuando ambos reciben los mismos votos", () => {
    const d = liveDuels([request, accept], songs)[0];
    if (!d) throw new Error("Missing duel");
    expect(duelResult(d, d.endsAt)).toBe("tie");
  });
});
