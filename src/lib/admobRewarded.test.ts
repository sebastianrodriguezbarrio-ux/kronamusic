import { beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  platform: "android",
  listeners: new Map<string, () => void>(),
  reward: true,
  consent: true,
  remove: vi.fn(),
  prepare: vi.fn(),
  initialize: vi.fn(),
  privacy: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => native.platform, isPluginAvailable: () => true },
}));
vi.mock("@capacitor-community/admob", () => ({
  AdmobConsentStatus: { REQUIRED: "REQUIRED" },
  PrivacyOptionsRequirementStatus: { REQUIRED: "REQUIRED" },
  RewardAdPluginEvents: { Rewarded: "reward", Dismissed: "dismiss", FailedToShow: "failed" },
  InterstitialAdPluginEvents: {
    Dismissed: "interstitial-dismiss",
    FailedToShow: "interstitial-failed",
  },
  AdMob: {
    initialize: native.initialize,
    requestConsentInfo: async () => ({
      canRequestAds: native.consent,
      status: "OBTAINED",
      privacyOptionsRequirementStatus: "REQUIRED",
    }),
    showConsentForm: vi.fn(),
    showPrivacyOptionsForm: native.privacy,
    addListener: async (event: string, fn: () => void) => {
      native.listeners.set(event, fn);
      return {
        remove: () => {
          native.listeners.delete(event);
          native.remove();
        },
      };
    },
    prepareRewardVideoAd: native.prepare,
    showRewardVideoAd: async () => {
      if (native.reward) {
        native.listeners.get("reward")?.();
        native.listeners.get("reward")?.();
      }
      native.listeners.get("dismiss")?.();
      return { amount: 1, type: "reward" };
    },
    prepareInterstitial: native.prepare,
    showInterstitial: async () => {
      native.listeners.get("interstitial-dismiss")?.();
    },
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  native.platform = "android";
  native.reward = true;
  native.consent = true;
  native.listeners.clear();
  native.prepare.mockResolvedValue({});
});
describe("AdMob real reward wiring", () => {
  it("returns 500 Krones only after the reward event and removes only its own listeners", async () => {
    const { watchVideoFor500Krono } = await import("./admobRewarded");
    expect(await watchVideoFor500Krono()).toEqual({ earned: true, amount: 500, label: "Krones" });
    expect(native.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ adId: "ca-app-pub-1734479041134442/3369361687" }),
    );
    expect(native.remove).toHaveBeenCalledTimes(3);
    expect(native.listeners.size).toBe(0);
  });
  it("does not grant anything when the viewer closes without a reward", async () => {
    native.reward = false;
    const { watchVideoFor500Krono } = await import("./admobRewarded");
    expect((await watchVideoFor500Krono()).earned).toBe(false);
  });
  it("never simulates rewarded ads in a web browser", async () => {
    native.platform = "web";
    const { watchVideoFor500Krono } = await import("./admobRewarded");
    await expect(watchVideoFor500Krono()).rejects.toThrow("APK");
    expect(native.prepare).not.toHaveBeenCalled();
  });
  it("does not request ads if consent does not permit them", async () => {
    native.consent = false;
    const { watchVideoFor500Krono } = await import("./admobRewarded");
    await expect(watchVideoFor500Krono()).rejects.toThrow("privacidad");
    expect(native.prepare).not.toHaveBeenCalled();
  });
  it("uses the user's interstitial unit without rewarding the viewer", async () => {
    const { showInterstitialAd } = await import("./admobRewarded");
    await showInterstitialAd();
    expect(native.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ adId: "ca-app-pub-1734479041134442/9719147617" }),
    );
    expect(native.remove).toHaveBeenCalledTimes(2);
  });
  it("propagates load failure and removes all registered handles", async () => {
    native.prepare.mockRejectedValue(new Error("No fill"));
    const { watchVideoFor500Krono } = await import("./admobRewarded");
    await expect(watchVideoFor500Krono()).rejects.toThrow("No fill");
    expect(native.listeners.size).toBe(0);
  });
});
