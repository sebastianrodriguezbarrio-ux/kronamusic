export const ADMOB_KRONA_CONFIG = {
  appId: "ca-app-pub-1734479041134442~6979476237",
  rewarded500KronoAdUnitId: "ca-app-pub-1734479041134442/8182992676",
  rewardAmount: 500,
  rewardLabel: "KRONOS",
  useTestAdInDebug: false,
};

let isInitialized = false;

async function getNativeAdMob() {
  const capModuleName = "@capacitor/core";
  const admobModuleName = "@capacitor-community/admob";

  const capMod: any = await import(/* @vite-ignore */ capModuleName);
  const Capacitor = capMod?.Capacitor;

  if (!Capacitor || typeof Capacitor.isNativePlatform !== "function" || !Capacitor.isNativePlatform()) {
    throw new Error("Los anuncios recompensados solo funcionan en la app nativa de Android.");
  }

  const admobMod: any = await import(/* @vite-ignore */ admobModuleName);
  const AdMob = admobMod?.AdMob;
  const RewardAdPluginEvents = admobMod?.RewardAdPluginEvents;

  if (!AdMob) {
    throw new Error("El plugin de AdMob no está disponible en este build.");
  }

  if (!isInitialized) {
    await AdMob.initialize({
      initializeForTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
    });
    isInitialized = true;
  }

  return { AdMob, RewardAdPluginEvents };
}

export async function watchVideoFor500Krono(): Promise<{
  earned: boolean;
  amount: number;
  label: string;
}> {
  const { AdMob, RewardAdPluginEvents } = await getNativeAdMob();

  return new Promise(async (resolve, reject) => {
    let rewardEarned = false;
    let settled = false;

    const cleanup = async () => {
      if (typeof AdMob.removeAllListeners === "function") {
        await AdMob.removeAllListeners().catch(() => {});
      }
    };

    const finish = async (earned: boolean) => {
      if (settled) return;
      settled = true;
      await cleanup();
      resolve({
        earned,
        amount: ADMOB_KRONA_CONFIG.rewardAmount,
        label: ADMOB_KRONA_CONFIG.rewardLabel,
      });
    };

    try {
      const rewardedEvent = RewardAdPluginEvents?.Rewarded ?? "onRewardedVideoReward";
      const dismissedEvent = RewardAdPluginEvents?.Dismissed ?? "onRewardedVideoDismiss";
      const failedEvent = RewardAdPluginEvents?.FailedToShow ?? "onRewardedVideoFailedToShow";

      if (typeof AdMob.addListener === "function") {
        await AdMob.addListener(rewardedEvent, () => {
          rewardEarned = true;
        });

        await AdMob.addListener(dismissedEvent, async () => {
          await finish(rewardEarned);
        });

        await AdMob.addListener(failedEvent, async () => {
          await cleanup();
          if (!settled) {
            settled = true;
            reject(new Error("No se pudo mostrar el vídeo recompensado."));
          }
        });
      }

      await AdMob.prepareRewardVideoAd({
        adId: ADMOB_KRONA_CONFIG.rewarded500KronoAdUnitId,
        isTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
      });

      await AdMob.showRewardVideoAd();
    } catch (error) {
      await cleanup();
      if (!settled) {
        settled = true;
        reject(error);
      }
    }
  });
}
