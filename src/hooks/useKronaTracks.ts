import { useCallback, useEffect, useState } from "react";
import { hasConnection } from "@/lib/krona/connectivity";

import {
  deleteCoverImage,
  deleteTrackFromCloud,
  getTracksFromCloud,
  isTracksConfigured,
  saveTrackToCloud,
  uploadAudioFile,
  uploadCoverImage,
  type KronaTrackRow,
} from "../lib/appwrite";

export interface AddTrackInput {
  title: string;
  artist: string;
  audioUrl: string;
  /** Song file from the phone; uploaded first and its link replaces audioUrl. */
  audioFile?: File | null;
  genre?: string;
  coverFile?: File | null;
  coverUrl?: string;
  /** Reuse the local song ID so the saved row and the on-screen song stay the same item. */
  rowId?: string;
  ownerUid?: string | null;
}

/** Reads, saves and deletes KRONA tracks in the Appwrite tracks table. */
export function useKronaTracks(options: { enabled?: boolean } = {}) {
  const enabled = (options.enabled ?? true) && isTracksConfigured();
  const [tracks, setTracks] = useState<KronaTrackRow[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshTracks = useCallback(async () => {
    if (!enabled || !hasConnection()) return;
    setLoading(true);
    setError(null);
    try {
      setTracks(await getTracksFromCloud());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando canciones");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refreshTracks();
    if (!enabled) return;
    const timer = setInterval(() => void refreshTracks(), 15000);
    window.addEventListener("online", refreshTracks);
    return () => { clearInterval(timer); window.removeEventListener("online", refreshTracks); };
  }, [refreshTracks, enabled]);

  const addTrack = useCallback(
    async (input: AddTrackInput) => {
      if (!enabled) throw new Error("Appwrite no está configurado");
      setSaving(true);
      setError(null);
      try {
        let finalCoverUrl = input.coverUrl ?? "";
        if (input.coverFile)
          finalCoverUrl = await uploadCoverImage(input.coverFile, input.ownerUid);

        let finalAudioUrl = input.audioUrl;
        if (input.audioFile) finalAudioUrl = await uploadAudioFile(input.audioFile, input.ownerUid);

        const created = await saveTrackToCloud(
          {
            title: input.title,
            artist: input.artist,
            audioUrl: finalAudioUrl,
            genre: input.genre ?? "",
            coverUrl: finalCoverUrl,
          },
          { rowId: input.rowId, ownerUid: input.ownerUid },
        );

        setTracks((prev) => [created, ...prev.filter((t) => t.$id !== created.$id)]);
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error guardando canción");
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [enabled],
  );

  const removeTrack = useCallback(
    async (rowId: string) => {
      if (!enabled) throw new Error("Appwrite no está configurado");
      setError(null);
      try {
        const row = tracks.find((t) => t.$id === rowId);
        await deleteTrackFromCloud(rowId);
        setTracks((prev) => prev.filter((t) => t.$id !== rowId));
        // Best effort: the cover file may be shared or locked by bucket permissions.
        await deleteCoverImage(row?.coverUrl).catch(() => {});
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error borrando canción");
        throw err;
      }
    },
    [enabled, tracks],
  );

  return { tracks, loading, saving, error, enabled, refreshTracks, addTrack, removeTrack };
}
