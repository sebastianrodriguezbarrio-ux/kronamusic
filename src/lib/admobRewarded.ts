import { Capacitor } from "@capacitor/core";
import { AdMob, RewardAdPluginEvents } from "@capacitor-community/admob";

export const ADMOB_KRONA_CONFIG = {
  appId: "ca-app-pub-1734479041134442~6979476237",
  rewarded500KronoAdUnitId: "ca-app-pub-1734479041134442/8182992676",
  rewardAmount: 500,
  rewardLabel: "KRONOS",
  useTestAdInDebug: false,
};

let isInitialized = false;

async function ensureAdMobReady() {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Los anuncios recompensados solo se activan en la app nativa de Android.");
  }

  if (!isInitialized) {
    await AdMob.initialize({
      initializeForTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
    });
    isInitialized = true;
  }
}

export async function watchVideoFor500Krono(): Promise<{
  earned: boolean;
  amount: number;
  label: string;
}> {
  await ensureAdMobReady();

  return new Promise(async (resolve, reject) => {
    let rewardEarned = false;
    let settled = false;

    const cleanupListeners = async () => {
      await AdMob.removeAllListeners().catch(() => {});
    };

    const finish = async (earned: boolean) => {
      if (settled) return;
      settled = true;
      await cleanupListeners();
      resolve({
        earned,
        amount: ADMOB_KRONA_CONFIG.rewardAmount,
        label: ADMOB_KRONA_CONFIG.rewardLabel,
      });
    };

    try {
      await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        rewardEarned = true;
      });

      await AdMob.addListener(RewardAdPluginEvents.Dismissed, async () => {
        await finish(rewardEarned);
      });

      await AdMob.addListener(RewardAdPluginEvents.FailedToShow, async () => {
        await cleanupListeners();
        if (!settled) {
          settled = true;
          reject(new Error("No se pudo mostrar el vídeo recompensado."));
        }
      });

      await AdMob.prepareRewardVideoAd({
        adId: ADMOB_KRONA_CONFIG.rewarded500KronoAdUnitId,
        isTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
      });

      await AdMob.showRewardVideoAd();
    } catch (error) {
      await cleanupListeners();
      if (!settled) {
        settled = true;
        reject(error);
      }
    }
  });
}
