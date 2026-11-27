import type { CloudUser, MediaItem } from "./cloud";
import type { Profile } from "./store";
import type { SocialSnapshot } from "./social";
import type { Song } from "./data";

export interface OfflineSnapshot {
  version: 1;
  user: Pick<CloudUser, "uid" | "name">;
  profile: Profile;
  songs: Song[];
  social: SocialSnapshot;
  media: MediaItem[];
  blocked: string[];
  krones: number;
  verified: boolean;
}

const ACTIVE = "krona_offline_account_v1";
const key = (uid: string) => `krona_offline_v1_${uid}`;

/** Read-only device data, never a credential or permission to write to Appwrite. */
export function readOfflineSnapshot(): OfflineSnapshot | null {
  try {
    const uid = localStorage.getItem(ACTIVE);
    if (!uid) return null;
    const value = JSON.parse(localStorage.getItem(key(uid)) ?? "null") as OfflineSnapshot | null;
    if (!value || value.version !== 1 || value.user?.uid !== uid || typeof value.user.name !== "string") return null;
    if (!value.profile?.links || !value.profile.prefs || !Array.isArray(value.songs) || !Array.isArray(value.media) || !Array.isArray(value.blocked)) return null;
    if (!value.social || ![value.social.profiles, value.social.clans, value.social.collabs, value.social.likes, value.social.messages].every(Array.isArray)) return null;
    if (!Number.isFinite(value.krones) || value.krones < 0 || typeof value.verified !== "boolean") return null;
    return value;
  } catch { return null; }
}

export function writeOfflineSnapshot(value: OfflineSnapshot) {
  try {
    // Explicitly pick identity fields: never persist email, sessions or tokens here.
    const safe = { ...value, user: { uid: value.user.uid, name: value.user.name } };
    localStorage.setItem(key(value.user.uid), JSON.stringify(safe));
    localStorage.setItem(ACTIVE, value.user.uid);
  } catch { /* Storage may be full or unavailable; online use still works. */ }
}

export function clearOfflineSnapshot() {
  try {
    const uid = localStorage.getItem(ACTIVE);
    if (uid) localStorage.removeItem(key(uid));
    localStorage.removeItem(ACTIVE);
  } catch { /* unavailable storage */ }
}