import { describe, expect, it } from "vitest";
import { canCountPlay, songMetrics, rankArtists } from "./rules";

describe("real listener metrics", () => {
  const entries = [
    { id: "listener", songIds: ["song"], plays: { song: 3 } },
    { id: "author", songIds: ["song"], plays: { song: 99 } },
  ];
  it("counts repeated listener plays and excludes the uploader", () => {
    expect(songMetrics("song", "author", entries)).toEqual({ likes: 2, plays: 3 });
    expect(
      songMetrics("song", "author", [
        { ...entries[0], id: "listener", songIds: ["song"], plays: { song: 4 } },
      ]).plays,
    ).toBe(4);
  });
  it("never counts the author's playback or unsigned listeners", () => {
    expect(canCountPlay("author", "author")).toBe(false);
    expect(canCountPlay("listener", "author")).toBe(true);
    expect(canCountPlay(null, "author")).toBe(false);
    expect(canCountPlay("listener", "cloud:unknown-owner")).toBe(false);
  });
  it("ranks artists by total likes, not legacy votes", () => {
    expect(
      rankArtists(
        [
          { id: "a", votes: 999 },
          { id: "b", votes: 0 },
        ],
        [
          { id: "s1", artistId: "a", likes: 2, plays: 100 },
          { id: "s2", artistId: "b", likes: 3, plays: 1 },
          { id: "s3", artistId: "b", likes: 4, plays: 2 },
        ],
      ).map((a) => a.id),
    ).toEqual(["b", "a"]);
  });
  it("old likes rows without plays keep their likes", () => {
    expect(songMetrics("song", "author", [{ id: "listener", songIds: ["song"] }])).toEqual({
      likes: 1,
      plays: 0,
    });
  });
});
