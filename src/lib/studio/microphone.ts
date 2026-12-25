const ENTRY_KEY = "krona-studio-microphone-asked-v1";
let entryRequest: Promise<void> | null = null;

/** Only called after the studio mounts. Request permission, never keep the mic open. */
export function requestStudioMicrophone(): Promise<void> {
  return entryRequest ??= requestOnFirstEntry();
}

async function requestOnFirstEntry(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) return;
  try {
    if (sessionStorage.getItem(ENTRY_KEY)) return;
    sessionStorage.setItem(ENTRY_KEY, "1");
  } catch { /* The in-memory promise still prevents repeat prompts. */ }
  try {
    const permission = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    if (permission && permission.state !== "prompt") return;
  } catch { /* Android WebViews may not support querying microphone permission. */ }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
  } catch { /* Denial leaves the studio usable; Record can request access again. */ }
}