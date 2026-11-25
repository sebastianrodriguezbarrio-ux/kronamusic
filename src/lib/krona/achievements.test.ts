import { describe, expect, it } from "vitest";
import { duelWins, nextStreak, publishedAgo, topSongs } from "./rules";

describe("logros", () => {
  it("racha sube al día siguiente", () => {
    expect(nextStreak({ day: "2026-11-24", count: 3 }, new Date(2026, 10, 25)).count).toBe(4);
  });
  it("racha reinicia a 1 si se pierde un día", () => {
    expect(nextStreak({ day: "2026-11-22", count: 9 }, new Date(2026, 10, 25)).count).toBe(1);
  });
  it("racha empieza en 1", () => {
    expect(nextStreak(null, new Date(2026, 10, 25)).count).toBe(1);
  });
  it("duelo ganado con rival y margen", () => {
    const w = duelWins([{ id: "d", a: "x", b: "y", votesA: 60, votesB: 40 }], new Set(["x"]));
    expect(w).toEqual([{ duelId: "d", mine: "x", rival: "y", margin: 20 }]);
  });
  it("duelo perdido no cuenta", () => {
    expect(duelWins([{ id: "d", a: "x", b: "y", votesA: 40, votesB: 60 }], new Set(["x"]))).toEqual([]);
  });
  it("top 10 por reproducciones", () => {
    const s = Array.from({ length: 12 }, (_, i) => ({ plays: i }));
    expect(topSongs(s).map((x) => x.plays)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  });
  it("tiempo publicado", () => {
    expect(publishedAgo(0 + 1, 1 + 3 * 3600_000)).toBe("hace 3 h");
  });
});
