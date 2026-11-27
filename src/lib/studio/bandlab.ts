import { hasConnection, CONNECTION_REQUIRED } from "@/lib/krona/connectivity";

export const BANDLAB_PACKAGE = "com.bandlab.bandlab";
export const BANDLAB_WEB = "https://www.bandlab.com/studio";
export const BANDLAB_STORE = `https://play.google.com/store/apps/details?id=${BANDLAB_PACKAGE}`;

export interface BandLabLauncher {
  canOpenUrl(options: { url: string }): Promise<{ value: boolean }>;
  openUrl(options: { url: string }): Promise<{ completed: boolean }>;
}

export async function launchBandLab(launcher: BandLabLauncher): Promise<void> {
  const installed = await launcher.canOpenUrl({ url: BANDLAB_PACKAGE });
  if (installed.value) {
    const result = await launcher.openUrl({ url: BANDLAB_PACKAGE });
    if (result.completed) return;
  }
  const result = await launcher.openUrl({ url: BANDLAB_STORE });
  if (!result.completed) throw new Error("No se pudo abrir BandLab ni Google Play.");
}

export async function openBandLab(): Promise<void> {
  if (!hasConnection()) throw new Error(CONNECTION_REQUIRED);
  const { Capacitor } = await import("@capacitor/core");
  if (Capacitor.getPlatform() === "android") {
    if (!Capacitor.isPluginAvailable("AppLauncher")) {
      throw new Error("Instala una APK nueva de KRONA para abrir BandLab desde aquí.");
    }
    const { AppLauncher } = await import("@capacitor/app-launcher");
    await launchBandLab(AppLauncher);
    return;
  }
  window.location.assign(BANDLAB_WEB);
}
