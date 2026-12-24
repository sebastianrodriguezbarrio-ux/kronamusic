import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { APPWRITE_CONFIG } from "@/lib/appwrite";

export interface SharedSong { title: string; artist: string; cover: string | null }

/** Public title, artist and cover of one track, so a shared link previews that song. Null when it is not found. */
export const getSharedSong = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/) }).parse(d))
  .handler(async ({ data }): Promise<SharedSong | null> => {
    try {
      const { endpoint, projectId, databaseId, tracksTableId } = APPWRITE_CONFIG;
      const res = await fetch(`${endpoint}/tablesdb/${databaseId}/tables/${tracksTableId}/rows/${data.id}`, { headers: { "X-Appwrite-Project": projectId }, signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const row = (await res.json()) as { title?: unknown; artist?: unknown; coverUrl?: unknown };
      if (typeof row.title !== "string" || !row.title.trim()) return null;
      const cover = typeof row.coverUrl === "string" && row.coverUrl.startsWith("https://") ? row.coverUrl : null;
      return { title: row.title.trim().slice(0, 120), artist: typeof row.artist === "string" && row.artist.trim() ? row.artist.trim().slice(0, 80) : "Artista KRONA", cover };
    } catch {
      return null;
    }
  });
