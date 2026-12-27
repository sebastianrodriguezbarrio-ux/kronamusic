import { useEffect, useId, useRef, useState } from "react";
import { destroyNativeFeed, fullyVisibleSlot, loadNativeFeed, positionNativeFeed } from "@/lib/nativeFeed";
import { useKrona } from "@/lib/krona/store";

export function NativeFeedCard() {
  const { verified, overlay } = useKrona();
  const id = useId();
  const element = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (verified) return;
    let disposed = false, loaded = false, loading = false, attempted = false, frame = 0;
    let retryAt = 0;
    const el = element.current;
    if (!el) return;
    const scroll = el.parentElement;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (disposed) return;
        const rect = el.getBoundingClientRect(), clip = scroll?.getBoundingClientRect() ?? rect;
        const visible = fullyVisibleSlot(rect, clip) && document.visibilityState === "visible" && !overlay?.children.length;
        if (!visible) {
          attempted = false;
          if (loaded) { loaded = false; void destroyNativeFeed(id).catch(() => {}); }
          return;
        }
        if (loaded) void positionNativeFeed({ id, x: rect.x, y: rect.y, width: rect.width, height: rect.height, visible }).catch(() => {});
        if (!loaded && !loading && !attempted && Date.now() >= retryAt) {
          loading = true; attempted = true;
          void loadNativeFeed(id).then((ok) => { loaded = ok; if (disposed) { if (ok) void destroyNativeFeed(id).catch(() => {}); return; } setUnavailable(!ok); if (!ok) retryAt = Date.now() + 60000; if (ok) update(); }).catch(() => { retryAt = Date.now() + 60000; if (!disposed) setUnavailable(true); }).finally(() => { loading = false; });
        }
      });
    };
    const observer = new IntersectionObserver(update, { root: scroll, threshold: [0, 1] }); observer.observe(el);
    const resize = new ResizeObserver(update); resize.observe(el);
    const dialogs = new MutationObserver(update); if (overlay) dialogs.observe(overlay, { childList: true, subtree: true });
    scroll?.addEventListener("scroll", update, { passive: true }); window.addEventListener("resize", update); document.addEventListener("visibilitychange", update); update();
    return () => { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect(); dialogs.disconnect(); scroll?.removeEventListener("scroll", update); window.removeEventListener("resize", update); document.removeEventListener("visibilitychange", update); void destroyNativeFeed(id).catch(() => {}); };
  }, [id, verified, overlay]);
  if (verified) return null;
  return <div ref={element} aria-label="Anuncio nativo" className="my-3 h-[340px] snap-start rounded-2xl border border-border bg-card p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Publicidad</p><p className="mt-24 text-center text-xs text-muted-foreground">{unavailable ? "Sin anuncio disponible. Sigue disfrutando la música." : "Espacio publicitario · Android"}</p></div>;
}