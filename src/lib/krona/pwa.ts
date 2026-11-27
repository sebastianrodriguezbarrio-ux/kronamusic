export function refusesOfflineWorker(hostname: string, production: boolean, inFrame: boolean, search: string) {
  const host = hostname.toLowerCase();
  const lovableDomain = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  const firstLabel = host.split(".")[0] ?? "";
  return !production || inFrame || new URLSearchParams(search).get("sw") === "off"
    || (lovableDomain && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(firstLabel) || /^project--.+-dev$/.test(firstLabel)))
    || ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** The only app-shell registrar. Messaging service workers are not touched. */
export async function registerOfflineWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (refusesOfflineWorker(window.location.hostname.toLowerCase(), import.meta.env.PROD, window.self !== window.top, window.location.search)) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter((r) => [r.active, r.waiting, r.installing].some((worker) => worker && new URL(worker.scriptURL).pathname === "/sw.js")).map((r) => r.unregister()));
    return;
  }
  try {
    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    // SSR sends the same browser-hydrated shell on these routes; no authenticated API data is cached.
    const paths = new Set([location.pathname, "/", "/perfil", "/rankings", "/comunidad", "/juez", "/mensajes", "/estudio"]);
    await Promise.allSettled([...paths].map(async (path) => {
      if (/^\/(?:~oauth|api)(?:\/|$)/.test(path)) return;
      if (await cache.match(path)) return;
      const response = await fetch(path, { cache: "no-store" });
      if (response.ok) await cache.put(path, response);
    }));
  } catch { /* First use still needs internet; cache setup must never block opening KRONA. */ }
}