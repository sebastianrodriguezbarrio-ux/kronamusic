export interface KronaTrack {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  coverUrl?: string;
  genre?: string;
  createdAt: string;
}

export interface KronaProfile {
  name: string;
  stageName: string;
  bio: string;
  avatarUrl: string;
}

export interface KronaLocalState {
  profile: KronaProfile;
  tracks: KronaTrack[];
  favorites: string[];
  playlists: { id: string; name: string; trackIds: string[] }[];
}

const STORAGE_KEY = "krona_local_data_v1";

const DEFAULT_STATE: KronaLocalState = {
  profile: {
    name: "Sebastián Rodríguez",
    stageName: "jhazzu",
    bio: "Artista y creador en KRONA",
    avatarUrl: "",
  },
  tracks: [],
  favorites: [],
  playlists: [],
};

export function loadKronaState(): KronaLocalState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<KronaLocalState>;
    return {
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveKronaState(state: KronaLocalState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Evita fallos si el almacenamiento local está lleno o restringido
  }
}

export function addKronaTrack(track: Omit<KronaTrack, "id" | "createdAt">): KronaLocalState {
  const current = loadKronaState();
  const newTrack: KronaTrack = {
    ...track,
    id: `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const next: KronaLocalState = {
    ...current,
    tracks: [newTrack, ...current.tracks],
  };
  saveKronaState(next);
  return next;
}

export function removeKronaTrack(trackId: string): KronaLocalState {
  const current = loadKronaState();
  const next: KronaLocalState = {
    ...current,
    tracks: current.tracks.filter((t) => t.id !== trackId),
    favorites: current.favorites.filter((id) => id !== trackId),
    playlists: current.playlists.map((p) => ({
      ...p,
      trackIds: p.trackIds.filter((id) => id !== trackId),
    })),
  };
  saveKronaState(next);
  return next;
}

export function updateKronaProfile(patch: Partial<KronaProfile>): KronaLocalState {
  const current = loadKronaState();
  const next: KronaLocalState = {
    ...current,
    profile: { ...current.profile, ...patch },
  };
  saveKronaState(next);
  return next;
}

export function resetKronaState(): KronaLocalState {
  saveKronaState(DEFAULT_STATE);
  return DEFAULT_STATE;
}
