export interface AndroidRelease {
  versionName: string;
  versionCode: number;
  requiredVersionCode: number | null;
  apkUrl: string | null;
}
export function parseAndroidRelease(value: unknown): AndroidRelease | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v["versionName"] !== "string" || !Number.isSafeInteger(v["versionCode"]) || Number(v["versionCode"]) < 1) return null;
  const required = v["requiredVersionCode"];
  if (required !== null && (!Number.isSafeInteger(required) || Number(required) < 1 || Number(required) > Number(v["versionCode"]))) return null;
  const url = v["apkUrl"];
  if (url !== null) {
    if (typeof url !== "string") return null;
    try { if (new URL(url).protocol !== "https:") return null; } catch { return null; }
  }
  return { versionName: v["versionName"], versionCode: Number(v["versionCode"]), requiredVersionCode: required === null ? null : Number(required), apkUrl: url as string | null };
}
export function needsAndroidUpdate(build: string, release: AndroidRelease): boolean {
  const installed = Number(build);
  return Boolean(release.apkUrl && release.requiredVersionCode !== null && Number.isSafeInteger(installed) && installed >= 1 && installed < release.requiredVersionCode);
}
export async function readAndroidRelease(): Promise<AndroidRelease | null> {
  const response = await fetch("https://kronamusic.app/android-release.json", { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  return parseAndroidRelease(await response.json());
}