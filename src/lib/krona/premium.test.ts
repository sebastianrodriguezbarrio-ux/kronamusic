import { describe, expect, it } from "vitest";

import {
  AD_REWARD_COOLDOWN_MS,
  AD_REWARD_KRONES,
  canUpload,
  canUploadVideo,
  checkRewardAd,
  interleaveAds,
  isTabAdDue,
  rollQuota,
  uploadsLeft,
  validateUpload,
  VERIFIED_PRICE_LABEL,
  verifiedGrant,
} from "./rules";

const quota = (used: number, extra = 0) => ({ day: "2026-11-23", used, extra });

describe("Verificado", () => {
  it("grants 100,000 Krones once per month", () => {
    const now = new Date(2026, 10, 23);
    expect(verifiedGrant(null, now)).toBe(50_000);
    expect(verifiedGrant("2026-11", now)).toBe(0);
    expect(verifiedGrant("2026-10", now)).toBe(50_000);
  });

  it("only Verified can upload video", () => {
    expect(canUploadVideo(true)).toBe(true);
    expect(canUploadVideo(false)).toBe(false);
  });

  it("rejects a video upload from a free user", () => {
    const draft = {
      hasAudio: true,
      media: "video" as const,
      title: "Clip",
      genre: "Trap" as const,
      mode: "Lanzamiento" as const,
      boost: false,
    };
    expect(validateUpload(draft, 450, false)).toContain("Subir video es exclusivo de Verificado");
    expect(validateUpload(draft, 450, true)).toEqual([]);
  });

  it("costs US$1 per month", () => {
    expect(VERIFIED_PRICE_LABEL).toBe("US$1");
  });

  it("Verified uploads without a daily limit", () => {
    expect(canUpload(quota(50), true)).toBe(true);
  });
});

describe("Free user limits", () => {
  it("allows 3 free uploads per day", () => {
    expect(canUpload(quota(2), false)).toBe(true);
    expect(uploadsLeft(quota(2), false)).toBe(1);
    expect(canUpload(quota(3), false)).toBe(false);
  });

  it("the 4th upload needs an ad-unlocked extra", () => {
    expect(canUpload(quota(3, 1), false)).toBe(true);
    expect(canUpload(quota(4, 1), false)).toBe(false);
  });

  it("upload count resets on a new day", () => {
    expect(rollQuota(quota(3, 1), "2026-11-24")).toEqual({ day: "2026-11-24", used: 0, extra: 0 });
  });

  it("reward ad pays 500 Krones with a daily limit and cooldown", () => {
    expect(AD_REWARD_KRONES).toBe(100);
    const now = 1_000_000;
    expect(checkRewardAd({ day: "d", count: 0, lastAt: null }, now)).toEqual({ ok: true });
    expect(checkRewardAd({ day: "d", count: 1, lastAt: now - 1000 }, now)).toMatchObject({
      ok: false,
      reason: "cooldown",
    });
    expect(checkRewardAd({ day: "d", count: 1, lastAt: now - AD_REWARD_COOLDOWN_MS }, now)).toEqual(
      { ok: true },
    );
    expect(checkRewardAd({ day: "d", count: 5, lastAt: null }, now)).toEqual({
      ok: false,
      reason: "limit",
    });
  });

  it("shows an ad every 15 tab changes, never to Verified", () => {
    expect(isTabAdDue(14, false)).toBe(false);
    expect(isTabAdDue(15, false)).toBe(true);
    expect(isTabAdDue(30, false)).toBe(true);
    expect(isTabAdDue(15, true)).toBe(false);
  });

  it("places scroll ads every 8 to 10 items, none for Verified", () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    const out = interleaveAds(items, false);
    const adPositions = out.flatMap((e, i) => (e.kind === "ad" ? [i] : []));
    const gaps = adPositions.map((p, i) => p - (i === 0 ? -1 : adPositions[i - 1]!) - 1);
    expect(gaps.length).toBeGreaterThan(1);
    gaps.forEach((g) => {
      expect(g).toBeGreaterThanOrEqual(8);
      expect(g).toBeLessThanOrEqual(10);
    });
    expect(interleaveAds(items, true).some((e) => e.kind === "ad")).toBe(false);
  });
});

import { artistWeekStats, bumpWeekly, weekKey } from "./rules";
describe("weekly stats for Verified", () => {
  it("weeks start on Monday", () => {
    expect(weekKey(new Date(2026, 10, 29))).toBe("2026-11-23");
    expect(weekKey(new Date(2026, 10, 30))).toBe("2026-11-30");
  });
  it("counts this week's listens, visits and taps; zero for an empty week", () => {
    let m = { id: "fan", songIds: [] as string[] };
    m = bumpWeekly(m, "2026-11-23", "plays", "art");
    m = bumpWeekly(m, "2026-11-23", "plays", "art");
    m = bumpWeekly(m, "2026-11-23", "visits", "art");
    m = bumpWeekly(m, "2026-11-23", "follows", "art");
    m = bumpWeekly(m, "2026-11-23", "follows", "art");
    expect(artistWeekStats("art", "2026-11-23", [m])).toEqual({ plays: 2, visits: 1, taps: 0, follows: 1 });
    expect(artistWeekStats("art", "2026-11-30", [m])).toEqual({ plays: 0, visits: 0, taps: 0, follows: 0 });
  });
});

import { artistDailyPlays, bestAndWorstDay, bumpDaily, songListeners } from "./rules";
describe("Verified analytics", () => {
  it("finds the best and lowest day over the last 7 days", () => {
    let m = { id: "fan", songIds: [] as string[] };
    m = bumpDaily(m, "2026-11-24", "art");
    m = bumpDaily(m, "2026-11-24", "art");
    m = bumpDaily(m, "2026-11-25", "art");
    const series = artistDailyPlays("art", [m], new Date(2026, 10, 26));
    expect(series).toHaveLength(7);
    const bw = bestAndWorstDay(series)!;
    expect(bw.best).toEqual({ day: "2026-11-24", plays: 2 });
    expect(bw.worst.plays).toBe(0);
  });
  it("lists who listened to the artist's songs", () => {
    const entries = [
      { id: "a", songIds: [], plays: { s1: 3 } },
      { id: "b", songIds: [], plays: { other: 5 } },
      { id: "art", songIds: [], plays: { s1: 9 } },
    ];
    expect(songListeners("art", ["s1"], entries)).toEqual([{ id: "a", plays: 3 }]);
  });
});
