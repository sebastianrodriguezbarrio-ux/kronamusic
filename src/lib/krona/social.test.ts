import { describe, expect, it } from "vitest";
import { clanLikes } from "./rules";

describe("puntos del clan por likes", () => {
  const songs = [
    { id: "s1", artistId: "a", likes: 12 },
    { id: "s2", artistId: "a", likes: 8 },
    { id: "s3", artistId: "b", likes: 5 },
    { id: "s4", artistId: "c", likes: 90 },
  ];
  it("suma los likes de todos los temas de cada miembro", () => {
    expect(clanLikes(["a", "b"], songs)).toBe(25);
  });
  it("retira los likes al salir del clan", () => {
    expect(clanLikes(["b"], songs)).toBe(5);
  });
  it("no duplica puntos por miembros o canciones repetidas", () => {
    expect(clanLikes(["a", "a"], [...songs, ...songs])).toBe(20);
  });
});
