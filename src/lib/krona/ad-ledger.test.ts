import { beforeEach, describe, expect, it, vi } from "vitest";
import { AD_REWARD_WINDOW_MS, checkRewardAd, consumeRewardAd, rollRewardAds } from "./rules";
import {
  cacheAdLedger,
  emptyAdLedger,
  loadAdLedger,
  parseAdLedger,
  saveAdLedger,
} from "./ad-ledger";

const cloud = vi.hoisted(() => ({ getUserPrefs: vi.fn(), mergeUserPrefs: vi.fn() }));
vi.mock("@/lib/appwrite", () => cloud);
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("Five completed rewarded ads in 24 hours", () => {
  const start = Date.UTC(2026, 10, 26, 23, 58);
  it("allows exactly five completions and rejects the sixth", () => {
    let state = emptyAdLedger(start);
    for (let i = 0; i < 5; i++) {
      const next = consumeRewardAd(state, start + i * 60_000);
      expect(next).not.toBeNull();
      if (next) state = next;
    }
    expect(state.count).toBe(5);
    expect(consumeRewardAd(state, start + 5 * 60_000)).toBeNull();
  });
  it("does not reset at midnight, but resets exactly 24 hours from first completion", () => {
    const state = {
      ...emptyAdLedger(start),
      count: 5,
      lastAt: start + 240_000,
      windowStartedAt: start,
    };
    expect(rollRewardAds(state, start + 180_000).count).toBe(5);
    expect(checkRewardAd(state, start + AD_REWARD_WINDOW_MS - 1)).toEqual({
      ok: false,
      reason: "limit",
    });
    expect(rollRewardAds(state, start + 24 * 60 * 60 * 1000).count).toBe(0);
    expect(checkRewardAd(state, start + AD_REWARD_WINDOW_MS)).toEqual({ ok: true });
  });
  it("keeps completed views after reopening and across account-pref reloads", async () => {
    const state = { ...emptyAdLedger(), count: 3, lastAt: Date.now(), windowStartedAt: Date.now() };
    cloud.getUserPrefs.mockResolvedValue({ rewardAds: state });
    await saveAdLedger(state);
    expect(cloud.mergeUserPrefs).toHaveBeenCalledWith({ rewardAds: state });
    expect((await loadAdLedger("listener-a")).count).toBe(3);
    expect((await loadAdLedger("listener-a")).count).toBe(3);
  });
  it("isolates account backups and preserves views if a cloud write failed", async () => {
    cloud.getUserPrefs.mockResolvedValue({});
    cacheAdLedger("listener-a", {
      ...emptyAdLedger(),
      count: 4,
      lastAt: Date.now(),
      windowStartedAt: Date.now(),
    });
    expect((await loadAdLedger("listener-a")).count).toBe(4);
    expect((await loadAdLedger("listener-b")).count).toBe(0);
  });
  it("rolls an expired saved ledger after reopening", () => {
    expect(
      parseAdLedger(
        { count: 5, lastAt: start + 240_000, windowStartedAt: start },
        start + 24 * 60 * 60 * 1000,
      ).count,
    ).toBe(0);
  });
});
