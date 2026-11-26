// Appwrite persistence for KRONA: account, profile + media links (in account prefs) and tracks.
// Media files are not uploaded (except track covers); only their public links are stored.
import {
  getCurrentUser,
  getUserPrefs,
  mergeUserPrefs,
  signInWithEmail,
  signOutCurrent,
  signUpWithEmail,
  type KronaTrackRow,
} from "@/lib/appwrite";

import type { Song } from "./data";
import { GENRES, mediaKindFromUrl, persistableOrNull, type Genre, type MediaKind } from "./rules";

export interface CloudUser {
  uid: string;
  email: string | null;
  name: string;
}

export interface CloudProfile {
  name?: string;
  handle?: string;
  bio?: string;
  city?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  links?: Record<string, string>;
}

export type MediaRole = "avatar" | "banner" | "cover" | "audio" | "video" | "otro";

export interface MediaItem {
  id: string;
  ownerUid: string;
  kind: MediaKind;
  role: MediaRole;
  url: string;
  title: string;
  createdAt: number;
}

export function friendlyAuthError(e: unknown): string {
  const err = e as { type?: string; message?: string; code?: number } | null;
  const type = err?.type ?? "";
  const msg = (err?.message ?? "").toLowerCase();
  if (type === "user_invalid_credentials") return "Correo o contraseña incorrectos";
  if (type === "user_not_found") return "No existe una cuenta con ese correo";
  if (type === "user_already_exists" || type === "user_email_already_exists")
    return "Ese correo ya tiene cuenta, inicia sesión";
  if (type === "user_blocked") return "Esta cuenta está bloqueada";
  if (type === "general_rate_limit_exceeded") return "Demasiados intentos, espera un momento";
  if (msg.includes("password")) return "La contraseña debe tener al menos 8 caracteres";
  if (msg.includes("email")) return "Ese correo no es válido";
  if (msg.includes("invalid origin"))
    return "Este sitio aún no está autorizado en Appwrite (agrega la plataforma web)";
  if (msg.includes("fetch") || msg.includes("network")) return "Sin conexión, inténtalo de nuevo";
  return "No se pudo completar, inténtalo de nuevo";
}

/* ---------------- Auth ---------------- */

function toCloudUser(u: { $id: string; email: string; name: string }): CloudUser {
  return { uid: u.$id, email: u.email || null, name: u.name };
}

export async function loadCurrentUser(): Promise<CloudUser | null> {
  const u = await getCurrentUser();
  return u ? toCloudUser(u) : null;
}

export async function signInEmail(email: string, password: string): Promise<CloudUser> {
  return toCloudUser(await signInWithEmail(email, password));
}

export async function signUpEmail(
  email: string,
  password: string,
  name: string,
): Promise<CloudUser> {
  return toCloudUser(await signUpWithEmail(email, password, name));
}

export async function signOutCloud() {
  await signOutCurrent();
}

/* ---------------- Profile + media links (account prefs) ---------------- */

export async function loadProfile(): Promise<CloudProfile | null> {
  const prefs = await getUserPrefs();
  return (prefs["profile"] as CloudProfile | undefined) ?? null;
}

export async function saveProfile(p: CloudProfile) {
  await mergeUserPrefs({
    profile: {
      ...p,
      avatarUrl: persistableOrNull(p.avatarUrl),
      bannerUrl: persistableOrNull(p.bannerUrl),
      updatedAt: Date.now(),
    },
  });
}

export async function loadMedia(): Promise<MediaItem[]> {
  const prefs = await getUserPrefs();
  const items = (prefs["media"] as MediaItem[] | undefined) ?? [];
  return [...items].sort((a, b) => b.createdAt - a.createdAt);
}

export async function addMedia(item: Omit<MediaItem, "id" | "createdAt">): Promise<MediaItem[]> {
  const current = await loadMedia();
  const createdAt = Date.now();
  const next = [{ ...item, id: `m${createdAt}`, createdAt }, ...current];
  await mergeUserPrefs({ media: next });
  return next;
}

export async function deleteMedia(id: string): Promise<MediaItem[]> {
  const next = (await loadMedia()).filter((m) => m.id !== id);
  await mergeUserPrefs({ media: next });
  return next;
}

/* ---------------- Tracks ---------------- */

/** True when the row grants delete to this user (i.e. they created it). */
export function isOwnTrack(row: KronaTrackRow, uid: string | null): boolean {
  if (!uid) return false;
  return (row.$permissions ?? []).some((p) => p.startsWith("delete(") && p.includes(`user:${uid}`));
}

export function trackToSong(
  row: KronaTrackRow,
  myUid: string | null,
  fallbackCover: string,
  meId: string,
): Song {
  const id = row.$id ?? row.createdAt;
  const mine = isOwnTrack(row, myUid);
  const link = persistableOrNull(row.audioUrl || row.udioUrl);
  const isVideo = link ? mediaKindFromUrl(link) === "video" : false;
  const genre: Genre = (GENRES as readonly string[]).includes(row.genre ?? "")
    ? (row.genre as Genre)
    : "Trap";
  const owner = (row.$permissions ?? []).map((p) => p.match(/user:([^"\)]+)/)?.[1]).find(Boolean);
  return {
    id,
    title: row.title,
    artistId: mine ? meId : (owner ?? `cloud:${id}`),
    genre,
    cover: persistableOrNull(row.coverUrl) ?? fallbackCover,
    likes: 0,
    comments: 0,
    shares: 0,
    plays: 0,
    duration: 180,
    bpm: genre === "Reggaetón" ? 95 : genre === "R&B" ? 72 : genre === "Rap" ? 90 : 142,
    mode: "Lanzamiento",
    trend: 0,
    snippetStart: 0,
    audioUrl: link && !isVideo ? link : undefined,
    videoUrl: link && isVideo ? link : undefined,
    createdLabel: "nube",
    createdAt: Date.parse(row.createdAt) || undefined,
    cloud: true,
    byline: { name: row.artist || "Artista KRONA", handle: "@krona" },
  };
}
