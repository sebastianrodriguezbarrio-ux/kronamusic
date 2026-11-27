import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";

export function blockedIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0))] : [];
}

export function canContact(blocked: ReadonlySet<string>, target: string | undefined): boolean {
  return Boolean(target && !blocked.has(target));
}

export function canViewProfile(blocked: ReadonlySet<string>, target: string): boolean {
  return !blocked.has(target);
}

/** Keeps only the items whose author is not blocked; one filter for every screen. */
export function filterBlocked<T>(
  blocked: ReadonlySet<string>,
  items: readonly T[],
  ownerOf: (item: T) => string | undefined,
): T[] {
  return items.filter((item) => !blocked.has(ownerOf(item) ?? ""));
}

export async function loadBlocked(): Promise<string[]> {
  const prefs = await getUserPrefs();
  return blockedIds(prefs["blockedUsers"]);
}

export async function saveBlocked(ids: string[]): Promise<void> {
  await mergeUserPrefs({ blockedUsers: blockedIds(ids) });
}

export const REPORT_REASONS = ["Acoso o amenazas", "Contenido ofensivo", "Spam o estafa", "Derechos de autor", "Otro motivo"] as const;

export function reportUrl(target: { id: string; owner: string; label: string }, reason: string, details: string): string {
  const body = `Denuncia en KRONA\nContenido: ${target.label}\nID: ${target.id}\nAutor: ${target.owner}\nMotivo: ${reason}\nDetalles: ${details.trim()}\nEnlace: https://kronamusic.app/?song=${encodeURIComponent(target.id)}`;
  return `mailto:sebastianrodriguezbarrio@gmail.com?subject=${encodeURIComponent("Denuncia de contenido · KRONA")}&body=${encodeURIComponent(body)}`;
}