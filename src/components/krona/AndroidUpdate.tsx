import { useEffect, useState, type ReactNode } from "react";
import { Download, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { needsAndroidUpdate, readAndroidRelease, type AndroidRelease } from "@/lib/krona/android-release";
import { KButton, kbutton } from "./ui";
import { cn } from "@/lib/utils";

export function ApkDownloadLink({ className }: { className?: string }) {
  const [web, setWeb] = useState(false);
  useEffect(() => { void import("@capacitor/core").then(({ Capacitor }) => setWeb(!Capacitor.isNativePlatform())); }, []);
  if (!web) return null;
  return <Link to="/descargar" title="Descarga KRONA para Android" className={cn(kbutton({ variant: "outline", size: "sm" }), "shrink-0 gap-1.5 whitespace-nowrap", className)}><Download className="size-4" aria-hidden="true" />Descarga KRONA</Link>;
}

export function InstallationInstructions() {
  return <div className="space-y-3 text-left text-sm leading-6 text-muted-foreground">
    <p>1. Descarga la nueva APK antes de borrar la anterior.</p>
    <p>2. Guarda o exporta tus grabaciones locales. Desinstalar KRONA las elimina y cierra tu sesión; los datos guardados en tu cuenta no se borran.</p>
    <p>3. Desinstala la versión anterior de KRONA desde los ajustes de Android.</p>
    <p>4. Abre la APK descargada, permite instalar desde esa fuente solo si confías en ella e inicia sesión con tu cuenta.</p>
  </div>;
}

export async function openApk(url: string) {
  const { Capacitor } = await import("@capacitor/core");
  if (Capacitor.getPlatform() === "android") {
    const { AppLauncher } = await import("@capacitor/app-launcher");
    await AppLauncher.openUrl({ url });
  } else { window.location.assign(url); }
}

/** Checks native builds before account hydration or ads; network failures preserve offline reading. */
export function AndroidUpdateGate({ children }: { children: ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [update, setUpdate] = useState<AndroidRelease | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    let checkingNow = false;
    async function check() {
      if (checkingNow) return;
      checkingNow = true;
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.getPlatform() !== "android") return;
        const { App } = await import("@capacitor/app");
        const info = await App.getInfo();
        const release = await readAndroidRelease();
        if (alive && release) setUpdate(needsAndroidUpdate(info.build, release) ? release : null);
      } catch { /* Legacy APKs without App plugin and offline startup remain usable. */ }
      finally { checkingNow = false; if (alive) setChecking(false); }
    }
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    window.addEventListener("online", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => { alive = false; window.removeEventListener("online", check); window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  if (checking) return <div className="flex min-h-dvh items-center justify-center bg-background"><Loader2 className="size-7 animate-spin text-primary" aria-label="Comprobando versión" /></div>;
  if (!update?.apkUrl) return children;
  const url = update.apkUrl;
  return <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-10 text-foreground">
    <div className="w-full max-w-md space-y-6 text-center">
      <p className="font-display text-3xl font-bold text-primary">KRONA</p>
      <h1 className="text-2xl font-bold">Actualiza tu aplicación</h1>
      <p className="text-sm text-muted-foreground">La versión {update.versionName} está disponible. Descárgala para continuar.</p>
      <InstallationInstructions />
      <KButton size="lg" className="w-full" onClick={() => { void openApk(url).catch(() => setError("No se pudo abrir la descarga. Revisa tu conexión e inténtalo de nuevo.")); }}><Download className="size-5" />Descargar nueva APK</KButton>
      {error && <p role="alert" className="text-sm text-hot">{error}</p>}
    </div>
  </main>;
}