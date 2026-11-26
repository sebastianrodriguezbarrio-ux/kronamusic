import { describe, expect, it } from "vitest";

import {
  BOOST_COST,
  clanLikes,
  canJoinClan,
  clampSnippetStart,
  rewardDuelVote,
  spendKrones,
  STARTING_KRONES,
  validateUpload,
} from "./rules";
import { externalListenReward } from "./rules";

describe("KRONA rules", () => {
  it("sums an artist's song likes without including other artists", () => {
    const songs = [
      { id: "first", artistId: "artist-a", likes: 3 },
      { id: "second", artistId: "artist-a", likes: 7 },
      { id: "other", artistId: "artist-b", likes: 20 },
    ];
    expect(clanLikes(["artist-a"], songs)).toBe(10);
    expect(clanLikes(["artist-a"], songs.map((song) =>
      song.id === "first" ? { ...song, likes: 4 } : song,
    ))).toBe(11);
    expect(clanLikes(["artist-without-songs"], songs)).toBe(0);
  });
  it("starts users with 450 Krones", () => {
    expect(STARTING_KRONES).toBe(450);
  });

  it("gives +5 Krones for each duel vote", () => {
    expect(rewardDuelVote(450)).toBe(455);
  });

  it("boosting a track costs 100 Krones", () => {
    expect(BOOST_COST).toBe(100);
    expect(spendKrones(450, BOOST_COST)).toEqual({ ok: true, balance: 350 });
  });

  it("refuses to spend more Krones than the balance", () => {
    expect(spendKrones(80, BOOST_COST)).toEqual({ ok: false, balance: 80 });
  });

  it("clans allow at most 8 members", () => {
    expect(canJoinClan(7)).toBe(true);
    expect(canJoinClan(8)).toBe(false);
  });

  it("requires a genre before publishing", () => {
    const errors = validateUpload(
      { hasAudio: true, title: "Calle Fría", genre: null, mode: "Lanzamiento", boost: false },
      450,
    );
    expect(errors).toContain("Elige el género musical");
  });

  it("accepts a complete upload", () => {
    const errors = validateUpload(
      { hasAudio: true, title: "Calle Fría", genre: "Drill", mode: "Lanzamiento", boost: true },
      450,
    );
    expect(errors).toEqual([]);
  });

  it("keeps the 60s snippet inside the track", () => {
    expect(clampSnippetStart(170, 180)).toBe(120);
    expect(clampSnippetStart(-4, 180)).toBe(0);
  });
});

describe("external listen reward", () => {
  it("pays 100 Krones the first time", () => {
    expect(externalListenReward("s1", new Set(), 0)).toBe(100);
  });
  it("pays nothing for a song already rewarded", () => {
    expect(externalListenReward("s1", new Set(["s1"]), 0)).toBe(0);
  });
  it("stops at 500 Krones per day", () => {
    expect(externalListenReward("s9", new Set(), 500)).toBe(0);
    expect(externalListenReward("s9", new Set(), 450)).toBe(50);
  });
});

import { BOOST_COOLDOWN_MS, boostWaitMs, sortFeed } from "./rules";
describe("promoción cada 5 horas", () => {
  it("bloquea re-promocionar antes de 5 horas", () => {
    expect(BOOST_COOLDOWN_MS).toBe(5 * 3600 * 1000);
    expect(boostWaitMs(1000, 1000 + 3600 * 1000)).toBe(4 * 3600 * 1000);
    expect(boostWaitMs(1000, 1000 + 5 * 3600 * 1000)).toBe(0);
  });
  it("pone arriba lo promocionado activo y luego lo más nuevo", () => {
    const now = 10 * 3600 * 1000;
    const out = sortFeed(
      [
        { id: "viejo", createdAt: 1 },
        { id: "nuevo", createdAt: 5 },
        { id: "promo", createdAt: 0, boostedAt: now - 1000 },
        { id: "promoVencida", createdAt: 2, boostedAt: now - 6 * 3600 * 1000 },
      ],
      now,
    );
    expect(out.map((x) => x.id)).toEqual(["promo", "nuevo", "promoVencida", "viejo"]);
  });
});
