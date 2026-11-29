import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { readAndroidRelease, type AndroidRelease } from "@/lib/krona/android-release";
import { InstallationInstructions, openApk } from "@/components/krona/AndroidUpdate";
import { KButton } from "@/components/krona/ui";
const title = "Descargar APK Android · KRONA";
const description = "Descarga oficial de KRONA para Android e instrucciones de instalación y actualización.";
export const Route = createFileRoute("/descargar")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }], links: [{ rel: "canonical", href: "https://kronamusic.app/descargar" }] }),
  component: DownloadPage,
});
function DownloadPage() {
  const [release, setRelease] = useState<AndroidRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => { let alive = true; void readAndroidRelease().then(v => { if (alive) setRelease(v); }).catch(() => {}).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, []);
  return <main className="min-h-dvh bg-background px-6 py-10 text-foreground"><div className="mx-auto max-w-md space-y-7">
    <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Volver a KRONA</Link>
    <img src="/icon-512.png" alt="KRONA" className="mx-auto size-24 rounded-2xl" />
    <h1 className="text-center font-display text-2xl font-bold">KRONA para Android</h1>
    {release?.apkUrl ? <><p className="text-center text-sm text-muted-foreground">Versión {release.versionName}</p><KButton size="lg" className="w-full" onClick={() => { const url = release.apkUrl; if (url) void openApk(url).catch(() => setError("No se pudo abrir la descarga. Inténtalo de nuevo.")); }}><Download className="size-5" />Descargar APK</KButton></> : <><KButton size="lg" className="w-full" disabled><Download className="size-5" />{loading ? "Comprobando descarga…" : "APK no disponible todavía"}</KButton><p role="status" className="text-center text-sm text-muted-foreground">{loading ? "" : "El enlace oficial de descarga aún no está disponible. Puedes seguir usando KRONA en la web."}</p></>}
    {error && <p role="alert" className="text-hot">{error}</p>}
    <h2 className="font-bold">Si ya tienes una versión instalada</h2><InstallationInstructions />
  </div></main>;
}