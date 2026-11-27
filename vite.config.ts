// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [VitePWA({
    strategies: "generateSW",
    outDir: "dist/client",
    filename: "sw.js",
    injectRegister: null,
    registerType: "autoUpdate",
    manifest: false,
    devOptions: { enabled: false },
    workbox: {
      navigateFallback: null,
      globPatterns: ["**/*.{js,css,woff2,png,jpg,jpeg,svg,webp}"],
      globIgnores: ["**/offline.js"],
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
      runtimeCaching: [
        {
          urlPattern: ({ request, url }) => request.destination === "image" && url.hostname === "nyc.cloud.appwrite.io" && url.pathname.startsWith("/v1/storage/buckets/6b04d2bf0010ed3becb0/files/") && url.pathname.endsWith("/view"),
          handler: "CacheFirst",
          options: { cacheName: "krona-public-covers", cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 200 } },
        },
        {
          urlPattern: ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin && !/^\/(?:~oauth|api)(?:\/|$)/.test(url.pathname),
          handler: "NetworkFirst",
          options: { networkTimeoutSeconds: 3, cacheableResponse: { statuses: [200] } },
        },
        {
          urlPattern: ({ url }) => url.origin === self.location.origin && /^\/assets\/.*[-.][a-zA-Z0-9_-]{8,}\.(?:js|css|woff2|png|jpe?g|webp|svg)$/.test(url.pathname),
          handler: "CacheFirst",
          options: { cacheName: "krona-hashed-assets", cacheableResponse: { statuses: [200] } },
        },
      ],
    },
  })],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
