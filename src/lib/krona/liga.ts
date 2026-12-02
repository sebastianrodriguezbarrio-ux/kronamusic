import { getUserPrefs, mergeUserPrefs } from "@/lib/appwrite";
import { LIGA_SECTIONS, type LigaEntry } from "./rules";

function parse(v: unknown): LigaEntry | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Partial<LigaEntry>;
  if (!Number.isSafeInteger(e.season) || !Number.isSafeInteger(e.enteredAt) || !LIGA_SECTIONS.includes(e.section as never)) return null;
  return { season: Number(e.season), section: e.section!, enteredAt: Number(e.enteredAt), ...(typeof e.songId === "string" ? { songId: e.songId } : {}) };
}

const key = (uid: string) => `krona_liga_${uid}`;

/** Browser-only: account prefs are authoritative, with a scoped local copy for retries. */
export async function loadLigaEntry(uid: string | null): Promise<LigaEntry | null> {
  let local: LigaEntry | null = null;
  try { local = parse(JSON.parse(localStorage.getItem(key(uid ?? "local")) ?? "null")); } catch { /* none */ }
  if (!uid) return local;
  const cloud = parse((await getUserPrefs())["liga"]);
  return cloud ?? local;
}

export async function saveLigaEntry(uid: string | null, entry: LigaEntry): Promise<void> {
  try { localStorage.setItem(key(uid ?? "local"), JSON.stringify(entry)); } catch { /* prefs remain authoritative */ }
  if (uid) await mergeUserPrefs({ liga: entry }, uid);
}
