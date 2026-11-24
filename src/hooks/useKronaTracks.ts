import { useCallback, useEffect, useState } from "react";
import {
  getTracksFromCloud,
  saveTrackToCloud,
  deleteTrackFromCloud,
  uploadCoverImage,
  type KronaTrackRow,
} from "../lib/appwrite";

export function useKronaTracks() {
  const [tracks, setTracks] = useState<KronaTrackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshTracks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTracksFromCloud();
      setTracks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando canciones");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTracks();
  }, [refreshTracks]);

  const addTrack = useCallback(
    async (input: {
      title: string;
      artist: string;
      udioUrl: string;
      genre?: string;
      coverFile?: File | null;
      coverUrl?: string;
    }) => {
      setSaving(true);
      setError(null);
      try {
        let finalCoverUrl = input.coverUrl ?? "";
        if (input.coverFile) {
          finalCoverUrl = await uploadCoverImage(input.coverFile);
        }

        const created = await saveTrackToCloud({
          title: input.title,
          artist: input.artist,
          udioUrl: input.udioUrl,
          genre: input.genre ?? "",
          coverUrl: finalCoverUrl,
        });

        setTracks((prev) => [created, ...prev]);
        return created;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Error guardando canción";
        setError(msg);
        throw err;
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const removeTrack = useCallback(async (rowId: string) => {
    setError(null);
    try {
      await deleteTrackFromCloud(rowId);
      setTracks((prev) => prev.filter((t) => t.$id !== rowId));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error borrando canción";
      setError(msg);
      throw err;
    }
  }, []);

  return {
    tracks,
    loading,
    saving,
    error,
    refreshTracks,
    addTrack,
    removeTrack,
  };
      }
    
