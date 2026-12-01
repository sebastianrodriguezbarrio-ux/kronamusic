import { createFileRoute } from "@tanstack/react-router";
import apkAsset from "@/assets/krona-android.apk.asset.json";

const apkUrl = `https://kronamusic.app${apkAsset.url}`;

function redirectToApk() {
  return new Response(null, {
    status: 302,
    headers: { Location: apkUrl, "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/krona.apk")({
  server: {
    handlers: {
      GET: redirectToApk,
      HEAD: redirectToApk,
    },
  },
});
