import { describe, expect, it } from "vitest";

import {
  BOOST_COST,
  canJoinClan,
  clampSnippetStart,
  rewardDuelVote,
  spendKrones,
  STARTING_KRONES,
  validateUpload,
} from "./rules";

describe("KRONA rules", () => {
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

  it("keeps the 30s snippet inside the track", () => {
    expect(clampSnippetStart(170, 180)).toBe(150);
    expect(clampSnippetStart(-4, 180)).toBe(0);
  });
});
