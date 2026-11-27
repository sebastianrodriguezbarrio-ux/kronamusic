import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Browser network events work after hydration; Android cold starts use local errorPath. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <section role="alert" aria-label="Sin conexión" aria-hidden={!offline} className={`${offline ? "flex" : "hidden"} absolute inset-0 z-[70] flex-col items-center justify-center bg-background px-6 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),3rem)] text-center`}>
      <img src="/icon-512.png" alt="Logo de KRONA" className="size-28 object-contain" />
      <p className="mt-3 mb-12 font-display text-2xl font-black">KRONA</p>
      <WifiOff className="mb-5 size-9 text-primary" aria-hidden="true" />
      <h2 className="mb-4 text-2xl font-bold">Sin conexión</h2>
      <p className="mb-7 max-w-72 text-sm leading-relaxed text-muted-foreground">En estos momentos no cuentas con internet. Revisa tu conexión e inténtalo de nuevo.</p>
      <Button size="lg" onClick={() => {
        if (navigator.onLine) window.location.reload();
      }}><RefreshCw />Reintentar</Button>
    </section>
  );
}