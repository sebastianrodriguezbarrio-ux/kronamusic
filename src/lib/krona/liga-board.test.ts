import { describe, expect, it } from "vitest";
import { ligaChampions, ligaEntries, ligaSeason, ligaStandings } from "./rules";

const s0 = ligaSeason(Date.UTC(2026, 0, 5));
const s1 = ligaSeason(s0.end + 1000);
const ev = (from: string, songId: string, section: string, season: number, createdAt: number) => ({ from, createdAt, arena: { action: "liga-entry", songId, section, season } });
const likes: Record<string, number> = { a: 3, b: 9, c: 9, d: 1, e: 4 };
const likesOf = (id: string) => likes[id] ?? 0;

describe("Liga boards", () => {
  it("keeps one entry per account and season and rejects entries outside the season", () => {
    const entries = ligaEntries([ev("u1", "a", "single", s0.index, s0.start + 10), ev("u1", "x", "album", s0.index, s0.start + 20), ev("u2", "b", "single", s0.index, s1.start + 5)]);
    expect(entries.map((e) => e.songId)).toEqual(["a"]);
  });
  it("ranks a section by likes, earlier entry wins ties", () => {
    const entries = ligaEntries([ev("u1", "a", "single", s0.index, s0.start + 1), ev("u3", "c", "single", s0.index, s0.start + 3), ev("u2", "b", "single", s0.index, s0.start + 2), ev("u4", "d", "album", s0.index, s0.start + 4)]);
    expect(ligaStandings(entries, likesOf, s0.index, "single").map((e) => e.uid)).toEqual(["u2", "u3", "u1"]);
  });
  it("shows each song only in its own section while keeping all three sections browsable", () => {
    const entries = ligaEntries([
      ev("u1", "a", "single", s0.index, s0.start + 1),
      ev("u2", "b", "album", s0.index, s0.start + 2),
      ev("u3", "c", "featuring", s0.index, s0.start + 3),
      ev("u1", "x", "featuring", s0.index, s0.start + 4),
    ]);
    expect(ligaStandings(entries, likesOf, s0.index, "single").map((e) => e.songId)).toEqual(["a"]);
    expect(ligaStandings(entries, likesOf, s0.index, "album").map((e) => e.songId)).toEqual(["b"]);
    expect(ligaStandings(entries, likesOf, s0.index, "featuring").map((e) => e.songId)).toEqual(["c"]);
  });
  it("keeps every season's champion per section", () => {
    const entries = ligaEntries([ev("u1", "a", "single", s0.index, s0.start + 1), ev("u2", "e", "album", s1.index, s1.start + 1)]);
    expect(ligaChampions(entries, likesOf).map((c) => [c.season, c.section, c.uid])).toEqual([[s1.index, "album", "u2"], [s0.index, "single", "u1"]]);
  });
});
