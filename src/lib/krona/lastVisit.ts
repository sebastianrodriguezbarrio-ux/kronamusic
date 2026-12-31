import { useEffect, useState } from "react";

/** Coming back after this long in the background counts as a new visit. */
export const AWAY_MS = 30 * 60 * 1000;

const key = (uid: string) => `krona_last_visit:${uid}`;

function save(uid: string, at: number) {
  try { localStorage.setItem(key(uid), String(at)); } catch { /* storage unavailable */ }
}

/**
 * When this account last left the app on this device. The value stays fixed for
 * the whole visit, so songs marked as new do not reorder while browsing.
 */
export function useLastVisit(uid: string | undefined): number | null {
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => {
    if (!uid) { setSince(null); return; }
    let previous: number | null = null;
    try {
      const stored = Number(localStorage.getItem(key(uid)));
      if (Number.isFinite(stored) && stored > 0) previous = stored;
    } catch { /* storage unavailable */ }
    setSince(previous);
    save(uid, Date.now());
    let hiddenAt = 0;
    const onVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden") { hiddenAt = now; save(uid, now); return; }
      if (hiddenAt && now - hiddenAt >= AWAY_MS) setSince(hiddenAt);
      hiddenAt = 0;
    };
    const onLeave = () => save(uid, Date.now());
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [uid]);
  return since;
}
