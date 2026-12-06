import { describe, expect, it } from "vitest";
import { GLOBAL_LIKE_REWARD, LIGA_ENTRY_COST, LIGA_WINNER_PRIZE, ligaPrizeReceipts, ligaSeason } from "./rules";

describe("nuevas cifras de Liga y likes", () => {
  it("entrada 1.000, like 25 y premio 10.000", () => {
    expect(LIGA_ENTRY_COST).toBe(1000);
    expect(GLOBAL_LIKE_REWARD).toBe(25);
    expect(LIGA_WINNER_PRIZE).toBe(10000);
  });
  it("paga 10.000 solo al ganador de cada sección de una temporada terminada", () => {
    const now = Date.UTC(2026, 5, 15);
    const cur = ligaSeason(now);
    const past = cur.index - 1;
    const pastStart = cur.start - 31 * 86_400_000;
    const e = (uid: string, songId: string, season: number, at: number) => ({ uid, songId, season, section: "single" as const, createdAt: at });
    const entries = [e("u1", "a", past, pastStart + 1), e("u2", "b", past, pastStart + 2), e("u1", "c", cur.index, cur.start + 1)];
    const likes = (id: string) => ({ a: 9, b: 3, c: 50 })[id] ?? 0;
    expect(ligaPrizeReceipts(entries, likes, "u1", now)).toEqual([{ id: `liga-win:${past}:single`, amount: 10000 }]);
    expect(ligaPrizeReceipts(entries, likes, "u2", now)).toEqual([]);
  });
});
