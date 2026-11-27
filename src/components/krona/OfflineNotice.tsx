import { WifiOff } from "lucide-react";
import { useConnection } from "@/lib/krona/connectivity";

/** In-flow banner: never covers navigation or dismisses the current screen. */
export function OfflineNotice() {
  const online = useConnection();

  return (
    <section role="alert" aria-label="Sin conexión" aria-hidden={online} className={`${online ? "hidden" : "flex"} shrink-0 items-center justify-center gap-2 border-b border-primary/25 bg-card px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 text-center text-xs font-semibold text-primary`}>
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      <span>Sin conexión · Modo lectura</span>
    </section>
  );
}