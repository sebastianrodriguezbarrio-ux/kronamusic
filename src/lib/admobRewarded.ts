import type { PluginListenerHandle } from "@capacitor/core";
import { AD_REWARD_KRONES } from "./krona/rules";

export const ADMOB_KRONA_CONFIG = {
  appId: "ca-app-pub-1734479041134442~6979476237",
  // Rewarded unit confirmed in the user's AdMob creation screenshot.
  rewarded500KronoAdUnitId: "ca-app-pub-1734479041134442/3369361687",
  interstitialAdUnitId: "ca-app-pub-1734479041134442/9719147617",
  nativeAdUnitId: "ca-app-pub-1734479041134442/5313255906",
  useTestAdInDebug: !import.meta.env.PROD,
};

let initialization: Promise<void> | null = null;
export async function getNativeAdMob() {
  const { Capacitor } = await import("@capacitor/core");
  if (Capacitor.getPlatform() !== "android") {
    throw new Error("Los anuncios reales están disponibles en la APK de Android, no en la web.");
  }
  if (!Capacitor.isPluginAvailable("AdMob")) {
    throw new Error("Instala una APK nueva de KRONA para ver anuncios.");
  }
  const module = await import("@capacitor-community/admob");
  if (!initialization) {
    initialization = (async () => {
      let consent = await module.AdMob.requestConsentInfo();
      if (consent.isConsentFormAvailable && consent.status === module.AdmobConsentStatus.REQUIRED) {
        consent = await module.AdMob.showConsentForm();
      }
      if (!consent.canRequestAds)
        throw new Error("Los anuncios no están disponibles con tu configuración de privacidad.");
      await module.AdMob.initialize({ initializeForTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug });
    })().catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }
  await initialization;
  return module;
}

/** Grant only on Google's Rewarded event, never a click, timer or mere dismissal. */
export async function watchVideoFor500Krono(): Promise<{
  earned: boolean;
  amount: number;
  label: string;
}> {
  const { AdMob, RewardAdPluginEvents } = await getNativeAdMob();
  const handles: PluginListenerHandle[] = [];
  let earned = false;
  let dismiss: () => void = () => {};
  let fail: (error: Error) => void = () => {};
  const completion = new Promise<void>((resolve, reject) => {
    dismiss = resolve;
    fail = reject;
  });
  // Handle rejection even if native loading is still pending.
  void completion.catch(() => {});
  try {
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        earned = true;
      }),
    );
    handles.push(await AdMob.addListener(RewardAdPluginEvents.Dismissed, dismiss));
    handles.push(
      await AdMob.addListener(RewardAdPluginEvents.FailedToShow, () =>
        fail(new Error("No se pudo mostrar el anuncio.")),
      ),
    );
    await AdMob.prepareRewardVideoAd({
      adId: ADMOB_KRONA_CONFIG.rewarded500KronoAdUnitId,
      isTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
    });
    // Native promise resolves on reward, not dismissal; early close rejects in some versions.
    void AdMob.showRewardVideoAd().catch(() => {
      if (!earned) dismiss();
    });
    await completion;
    return { earned, amount: AD_REWARD_KRONES, label: "Krones" };
  } finally {
    await Promise.all(handles.map((h) => h.remove()));
  }
}

export async function showInterstitialAd(): Promise<void> {
  const { AdMob, InterstitialAdPluginEvents } = await getNativeAdMob();
  const handles: PluginListenerHandle[] = [];
  let dismiss: () => void = () => {};
  let fail: (error: Error) => void = () => {};
  const completion = new Promise<void>((resolve, reject) => {
    dismiss = resolve;
    fail = reject;
  });
  void completion.catch(() => {});
  try {
    handles.push(await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, dismiss));
    handles.push(
      await AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () =>
        fail(new Error("No se pudo mostrar el anuncio.")),
      ),
    );
    await AdMob.prepareInterstitial({
      adId: ADMOB_KRONA_CONFIG.interstitialAdUnitId,
      isTesting: ADMOB_KRONA_CONFIG.useTestAdInDebug,
    });
    await AdMob.showInterstitial();
    await completion;
  } finally {
    await Promise.all(handles.map((h) => h.remove()));
  }
}

export async function openAdPrivacy(): Promise<void> {
  const { Capacitor } = await import("@capacitor/core");
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("AdMob")) {
    throw new Error("La privacidad de AdMob se administra desde la APK de Android.");
  }
  const { AdMob } = await import("@capacitor-community/admob");
  const info = await AdMob.requestConsentInfo();
  if (info.privacyOptionsRequirementStatus !== "REQUIRED") {
    throw new Error("AdMob no requiere opciones adicionales de privacidad en tu región.");
  }
  await AdMob.showPrivacyOptionsForm();
  initialization = null;
}
