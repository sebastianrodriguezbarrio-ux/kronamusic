import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { PRIVACY_EMAIL } from "./legal";

export function blockedIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0))] : [];
}

export function canContact(blocked: ReadonlySet<string>, target: string | undefined): boolean {
  return Boolean(target && !blocked.has(target));
}

export function canViewProfile(blocked: ReadonlySet<string>, target: string): boolean {
  return !blocked.has(target);
}

export interface FollowSafety {
  id: string;
  following: string[];
  blockedUsers?: unknown;
  followResetTokens?: Record<string, string>;
  followAcknowledgements?: Record<string, string>;
}

/** A block invalidates old follows even if the other account is offline when unblocked. */
export function effectiveFollowing(profile: FollowSafety, profiles: readonly FollowSafety[]): string[] {
  const blocks = interactionBlocks(new Set(blockedIds(profile.blockedUsers)), profile.id, profiles);
  return profile.following.filter((id) => {
    if (blocks.has(id)) return false;
    const reset = profiles.find((p) => p.id === id)?.followResetTokens?.[profile.id];
    return !reset || profile.followAcknowledgements?.[id] === reset;
  });
}

/** Mutual contact restrictions; public music must not use this filter. */
export function interactionBlocks(
  own: ReadonlySet<string>,
  uid: string | undefined,
  profiles: readonly { id: string; blockedUsers?: unknown }[],
): Set<string> {
  const result = new Set(own);
  if (uid) for (const profile of profiles) {
    if (blockedIds(profile.blockedUsers).includes(uid)) result.add(profile.id);
  }
  return result;
}

/** Filters contact surfaces only, never songs or music rankings. */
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
  return `mailto:${PRIVACY_EMAIL}?subject=${encodeURIComponent("Denuncia de contenido · KRONA")}&body=${encodeURIComponent(body)}`;
}