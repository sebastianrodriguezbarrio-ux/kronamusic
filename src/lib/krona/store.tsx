import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import cover6 from "@/assets/cover-6.jpg";

import { useKronaTracks } from "@/hooks/useKronaTracks";

import { boostWaitMs } from "./rules";
import { BeatEngine } from "./beat-engine";
import {
  addMedia,
  deleteMedia,
  friendlyAuthError,
  loadCurrentUser,
  loadMedia,
  loadProfile,
  saveProfile,
  signInEmail,
  signOutCloud,
  signUpEmail,
  trackToSong,
  type CloudUser,
  type MediaItem,
} from "./cloud";
import {
  ARTISTS,
  CHATS,
  CLANS,
  COLLABS,
  COMMENTS,
  ME_ID,
  SONGS,
  type Artist,
  type Chat,
  type Clan,
  type CollabPost,
  type Comment,
  type Song,
} from "./data";
import {
  AD_REWARD_KRONES,
  canJoinClan,
  dayKey,
  isPersistableUrl,
  monthKey,
  persistableOrNull,
  rewardDuelVote,
  rollQuota,
  rollRewardAds,
  SNIPPET_SECONDS,
  externalListenReward,
  spendKrones,
  STARTING_KRONES,
  verifiedGrant,
  type RewardAdState,
  type UploadQuota,
} from "./rules";

export interface Profile {
  name: string;
  handle: string;
  bio: string;
  city: string;
  /** Custom avatar/banner chosen from the device (object URLs). */
  avatar?: string | undefined;
  banner?: string | undefined;
  links: { bandlab: string; spotify: string; instagram: string; youtube: string };
  prefs: {
    duelNotifications: boolean;
    showInRankings: boolean;
    autoplay: boolean;
    demoAudio: boolean;
  };
}

export interface Toast {
  id: number;
  text: string;
  kind: "success" | "krones" | "error" | "info";
}

export interface AdRequest {
  /** Why the ad is shown, e.g. "Recompensa", "Subida extra". */
  reason: string;
  /** Text on the finish button, e.g. "Reclamar +500 Krones". */
  finishLabel: string;
  seconds?: number;
  onDone?: () => void;
}

/** Appwrite is skipped in unit tests so they never hit the network. */
const CLOUD_ENABLED = import.meta.env.MODE !== "test";

interface KronaState {
  user: CloudUser | null;
  authReady: boolean;
  authOpen: boolean;
  setAuthOpen: (open: boolean) => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, name: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  myMedia: MediaItem[];
  saveMediaLink: (item: Omit<MediaItem, "id" | "createdAt" | "ownerUid">) => Promise<boolean>;
  removeMediaLink: (id: string) => Promise<void>;
  verified: boolean;
  setVerified: (v: boolean) => void;
  verifiedOpen: boolean;
  setVerifiedOpen: (open: boolean) => void;
  walletOpen: boolean;
  setWalletOpen: (open: boolean) => void;
  uploadQuota: UploadQuota;
  registerUpload: () => void;
  unlockExtraUpload: () => void;
  rewardAds: RewardAdState;
  claimRewardAd: () => void;
  ad: AdRequest | null;
  showAd: (req: AdRequest) => void;
  finishAd: () => void;
  cancelAd: () => void;
  krones: number;
  earn: (amount: number, reason: string) => void;
  /** Opens nothing; credits the external-listen reward for a song (once per song, daily cap). */
  rewardExternalListen: (songId: string) => void;
  spend: (amount: number, reason: string) => boolean;
  artists: Artist[];
  artist: (id: string) => Artist;
  songs: Song[];
  song: (id: string) => Song | undefined;
  liked: Set<string>;
  toggleLike: (songId: string) => void;
  /** Adds the song; with a session and a public media link it is also saved to Appwrite. */
  addSong: (song: Song, opts?: { coverFile?: File | null; audioFile?: File | null }) => void;
  removeSong: (songId: string) => Promise<boolean>;
  boostSong: (songId: string, cost: number) => boolean;
  /** Uploads a photo to the cloud (or keeps it on the phone) and returns a permanent URL. */
  uploadImage: (file: File) => Promise<string>;
  comments: Comment[];
  addComment: (songId: string, text: string, tags: string[]) => void;
  duelVotes: Record<string, "a" | "b">;
  voteDuel: (duelId: string, side: "a" | "b") => void;
  clans: Clan[];
  myClanId: string | null;
  joinClan: (clanId: string) => void;
  leaveClan: () => void;
  createClan: (clan: Pick<Clan, "name" | "badge" | "tone" | "focus" | "motto">) => void;
  collabs: CollabPost[];
  addCollab: (post: Omit<CollabPost, "id" | "authorId" | "time" | "replies">) => void;
  chats: Chat[];
  typing: Record<string, boolean>;
  sendMessage: (chatId: string, text: string) => void;
  markRead: (chatId: string) => void;
  openDirectChat: (artistId: string, opener?: string) => string;
  deleteChat: (chatId: string) => void;
  following: Set<string>;
  toggleFollow: (artistId: string) => void;
  profile: Profile;
  updateProfile: (p: Profile) => void;
  studioOpen: boolean;
  setStudioOpen: (open: boolean) => void;
  toasts: Toast[];
  toast: (text: string, kind?: Toast["kind"]) => void;
  communityTab: "clanes" | "colaboraciones";
  setCommunityTab: (t: "clanes" | "colaboraciones") => void;
  overlay: HTMLElement | null;
  setOverlay: (el: HTMLElement | null) => void;
}

// Keep one context across hot reloads so screens never lose the provider.
const ctxStore = globalThis as unknown as {
  __kronaCtx?: React.Context<KronaState | null>;
  __kronaPlayerCtx?: React.Context<PlayerState | null>;
};
const KronaContext = (ctxStore.__kronaCtx ??= createContext<KronaState | null>(null));

function nowLabel() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function KronaProvider({ children }: { children: ReactNode }) {
  const [krones, setKrones] = useState(STARTING_KRONES);
  const kronesRef = useRef(krones);
  kronesRef.current = krones;
  const [songs, setSongs] = useState<Song[]>(SONGS);
  const [liked, setLiked] = useState<Set<string>>(() => new Set(["s3", "s7"]));
  const [comments, setComments] = useState<Comment[]>(COMMENTS);
  const [duelVotes, setDuelVotes] = useState<Record<string, "a" | "b">>({});
  const [clans, setClans] = useState<Clan[]>(CLANS);
  const [myClanId, setMyClanId] = useState<string | null>("lima");
  const [collabs, setCollabs] = useState<CollabPost[]>(COLLABS);
  const [chats, setChats] = useState<Chat[]>(CHATS);
  const chatsLoaded = useRef(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("krona_chats");
      if (saved) setChats(JSON.parse(saved) as Chat[]);
    } catch {}
    chatsLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!chatsLoaded.current) return;
    try { localStorage.setItem("krona_chats", JSON.stringify(chats)); } catch {}
  }, [chats]);
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [following, setFollowing] = useState<Set<string>>(() => new Set(["luna", "bemba"]));
  const [studioOpen, setStudioOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [communityTab, setCommunityTab] = useState<"clanes" | "colaboraciones">("clanes");
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const [verified, setVerifiedState] = useState(false);
  const [lastGrantMonth, setLastGrantMonth] = useState<string | null>(null);
  const [verifiedOpen, setVerifiedOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [uploadQuotaRaw, setUploadQuota] = useState<UploadQuota>(() => ({
    day: dayKey(new Date()),
    used: 0,
    extra: 0,
  }));
  const [rewardAdsRaw, setRewardAds] = useState<RewardAdState>(() => ({
    day: dayKey(new Date()),
    count: 0,
    lastAt: null,
  }));
  const [ad, setAd] = useState<AdRequest | null>(null);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(!CLOUD_ENABLED);
  const [authOpen, setAuthOpen] = useState(false);
  const [myMedia, setMyMedia] = useState<MediaItem[]>([]);
  const userRef = useRef(user);
  userRef.current = user;
  const today = dayKey(new Date());
  const uploadQuota = rollQuota(uploadQuotaRaw, today);
  const rewardAds = rollRewardAds(rewardAdsRaw, today);
  const [profile, setProfile] = useState<Profile>({
    name: "Kairo Vex",
    handle: "@kairovex",
    bio: "Trap desde la azotea. Medellín ⚡ Lima Ácida.",
    city: "Medellín",
    links: {
      bandlab: "https://www.bandlab.com/kairovex",
      spotify: "https://open.spotify.com",
      instagram: "https://instagram.com/kairovex",
      youtube: "",
    },
    prefs: { duelNotifications: true, showInRankings: true, autoplay: false, demoAudio: true },
  });

  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Keep Krones and profile on the phone so a reload never resets them.
  const restored = useRef(false);
  useEffect(() => {
    try {
      const k = Number(window.localStorage.getItem("krona_krones"));
      if (Number.isFinite(k) && k > 0) setKrones(k);
      const raw = window.localStorage.getItem("krona_profile");
      if (raw) setProfile((p) => ({ ...p, ...(JSON.parse(raw) as Partial<Profile>) }));
    } catch {
      /* ignore */
    }
    restored.current = true;
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    try {
      window.localStorage.setItem("krona_krones", String(krones));
    } catch {
      /* ignore */
    }
  }, [krones]);
  useEffect(() => {
    if (!restored.current) return;
    try {
      const { avatar, banner, ...rest } = profile;
      const keep = (u?: string) => (u && !u.startsWith("blob:") ? u : undefined);
      window.localStorage.setItem(
        "krona_profile",
        JSON.stringify({ ...rest, avatar: keep(avatar), banner: keep(banner) }),
      );
    } catch {
      /* ignore */
    }
  }, [profile]);

  const toast = useCallback((text: string, kind: Toast["kind"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
  }, []);

  /* ---------- Appwrite: auth, profile, tracks, media ---------- */

  const { tracks, addTrack, removeTrack } = useKronaTracks({ enabled: CLOUD_ENABLED });

  useEffect(() => {
    if (!CLOUD_ENABLED) return;
    let alive = true;
    loadCurrentUser()
      .then((u) => alive && setUser(u))
      .catch(() => {})
      .finally(() => alive && setAuthReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Load the signed-in user's saved profile and media links.
  useEffect(() => {
    if (!user) {
      setMyMedia([]);
      return;
    }
    let alive = true;
    loadProfile()
      .then((cp) => {
        if (!alive || !cp) return;
        setProfile((p) => ({
          ...p,
          name: cp.name || p.name,
          handle: cp.handle || p.handle,
          bio: cp.bio ?? p.bio,
          city: cp.city || p.city,
          avatar: cp.avatarUrl ?? p.avatar,
          banner: cp.bannerUrl ?? p.banner,
          links: { ...p.links, ...(cp.links as Partial<Profile["links"]> | undefined) },
        }));
      })
      .catch(() => toast("No se pudo cargar tu perfil de la nube", "error"));
    loadMedia()
      .then((items) => alive && setMyMedia(items))
      .catch(() => toast("No se pudo leer tu biblioteca multimedia", "error"));
    return () => {
      alive = false;
    };
  }, [user, toast]);

  // Tracks saved in Appwrite, merged on top of the demo catalog.
  useEffect(() => {
    if (!CLOUD_ENABLED) return;
    const myUid = user?.uid ?? null;
    const remote = tracks.map((t) => trackToSong(t, myUid, cover6, ME_ID));
    setSongs((ss) => {
      const localById = new Map(ss.map((s) => [s.id, s]));
      // Keep the local copy of songs published in this session (it holds all upload details).
      const fresh = remote.map((r) => {
        const l = localById.get(r.id);
        // Session uploads have no byline; remote rows always do.
        return l && !l.byline ? { ...l, cloud: true, cover: r.cover } : r;
      });
      const ids = new Set(fresh.map((r) => r.id));
      return [...fresh, ...ss.filter((s) => !ids.has(s.id) && !s.cloud)];
    });
  }, [tracks, user?.uid]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      try {
        setUser(await signInEmail(email, password));
        toast("Sesión iniciada");
        return null;
      } catch (e) {
        return friendlyAuthError(e);
      }
    },
    [toast],
  );

  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      try {
        const u = await signUpEmail(email, password, name);
        const p = { ...profileRef.current, name: name.trim() || profileRef.current.name };
        setProfile(p);
        await saveProfile({
          name: p.name,
          handle: p.handle,
          bio: p.bio,
          city: p.city,
          avatarUrl: p.avatar ?? null,
          bannerUrl: p.banner ?? null,
          links: p.links,
        }).catch(() => {});
        setUser(u);
        toast("Cuenta creada");
        return null;
      } catch (e) {
        return friendlyAuthError(e);
      }
    },
    [toast],
  );

  const signOut = useCallback(async () => {
    await signOutCloud().catch(() => {});
    setUser(null);
    toast("Sesión cerrada", "info");
  }, [toast]);

  const saveMediaLink = useCallback(
    async (item: Omit<MediaItem, "id" | "createdAt" | "ownerUid">) => {
      const u = userRef.current;
      if (!u) {
        setAuthOpen(true);
        return false;
      }
      if (!isPersistableUrl(item.url)) {
        toast("Usa un enlace que empiece por https://", "error");
        return false;
      }
      try {
        setMyMedia(await addMedia({ ...item, url: item.url.trim(), ownerUid: u.uid }));
        toast("Enlace guardado en la nube");
        return true;
      } catch {
        toast("No se pudo guardar el enlace", "error");
        return false;
      }
    },
    [toast],
  );

  const removeMediaLink = useCallback(
    async (id: string) => {
      try {
        setMyMedia(await deleteMedia(id));
        toast("Enlace eliminado", "info");
      } catch {
        toast("No se pudo eliminar", "error");
      }
    },
    [toast],
  );

  const updateProfile = useCallback(
    (p: Profile) => {
      setProfile(p);
      const u = userRef.current;
      if (!u) return;
      saveProfile({
        name: p.name,
        handle: p.handle,
        bio: p.bio,
        city: p.city,
        avatarUrl: p.avatar ?? null,
        bannerUrl: p.banner ?? null,
        links: p.links,
      }).catch(() => toast("No se pudo guardar el perfil en la nube", "error"));
    },
    [toast],
  );

  const earn = useCallback(
    (amount: number, reason: string) => {
      setKrones((k) => k + amount);
      toast(`+${amount} Krones · ${reason}`, "krones");
    },
    [toast],
  );

  const externalRewarded = useRef<Set<string>>(new Set());
  const externalToday = useRef<{ day: string; total: number }>({ day: "", total: 0 });
  const rewardExternalListen = useCallback(
    (songId: string) => {
      const day = new Date().toDateString();
      if (externalToday.current.day !== day) externalToday.current = { day, total: 0 };
      const amount = externalListenReward(
        songId,
        externalRewarded.current,
        externalToday.current.total,
      );
      externalRewarded.current.add(songId);
      if (amount <= 0) return;
      externalToday.current.total += amount;
      earn(amount, "Escuchaste el tema completo");
    },
    [earn],
  );

  const spend = useCallback(
    (amount: number, reason: string) => {
      const res = spendKrones(kronesRef.current, amount);
      if (!res.ok) {
        toast("No tienes Krones suficientes", "error");
        return false;
      }
      kronesRef.current = res.balance;
      setKrones(res.balance);
      toast(`−${amount} Krones · ${reason}`, "krones");
      return true;
    },
    [toast],
  );

  const setVerified = useCallback(
    (v: boolean) => {
      setVerifiedState(v);
      if (!v) {
        toast("Verificado desactivado", "info");
        return;
      }
      const now = new Date();
      const grant = verifiedGrant(lastGrantMonth, now);
      setLastGrantMonth(monthKey(now));
      if (grant > 0) {
        setKrones((k) => k + grant);
        toast(`¡Verificado! +${grant.toLocaleString("es")} Krones del mes`, "krones");
      } else toast("Verificado activado", "success");
    },
    [lastGrantMonth, toast],
  );

  const registerUpload = useCallback(() => {
    setUploadQuota((q) => {
      const r = rollQuota(q, dayKey(new Date()));
      return { ...r, used: r.used + 1 };
    });
  }, []);

  const unlockExtraUpload = useCallback(() => {
    setUploadQuota((q) => {
      const r = rollQuota(q, dayKey(new Date()));
      return { ...r, extra: r.extra + 1 };
    });
    toast("Subida extra desbloqueada", "success");
  }, [toast]);

  const claimRewardAd = useCallback(() => {
    setRewardAds((s) => {
      const r = rollRewardAds(s, dayKey(new Date()));
      return { ...r, count: r.count + 1, lastAt: Date.now() };
    });
    setKrones((k) => k + AD_REWARD_KRONES);
    toast(`+${AD_REWARD_KRONES} Krones · Anuncio visto`, "krones");
  }, [toast]);

  const showAd = useCallback((req: AdRequest) => setAd(req), []);
  const adRef = useRef(ad);
  adRef.current = ad;
  const finishAd = useCallback(() => {
    const current = adRef.current;
    setAd(null);
    current?.onDone?.();
  }, []);
  const cancelAd = useCallback(() => setAd(null), []);

  const artistMap = useMemo(() => new Map(ARTISTS.map((a) => [a.id, a])), []);
  const artist = useCallback(
    (id: string): Artist => {
      const a = artistMap.get(id);
      if (a && id === ME_ID)
        return {
          ...a,
          name: profile.name,
          handle: profile.handle,
          city: profile.city,
          clanId: myClanId ?? undefined,
          avatar: profile.avatar ?? a.avatar,
          verified,
        };
      if (a) return a;
      if (id.startsWith("cloud:")) {
        const by = songs.find((s) => s.artistId === id)?.byline;
        return {
          id,
          name: by?.name ?? "Artista KRONA",
          handle: by?.handle ?? "@krona",
          avatar: by?.avatar,
          tone: "lime",
          genre: "Trap",
          role: "Artista",
          city: "",
          votes: 0,
          trend: 0,
        };
      }
      return ARTISTS[0]!;
    },
    [artistMap, profile, myClanId, verified, songs],
  );

  const song = useCallback((id: string) => songs.find((s) => s.id === id), [songs]);

  const toggleLike = useCallback(
    (songId: string) => {
      const was = liked.has(songId);
      setLiked((prev) => {
        const next = new Set(prev);
        if (was) next.delete(songId);
        else next.add(songId);
        return next;
      });
      setSongs((ss) =>
        ss.map((s) => (s.id === songId ? { ...s, likes: s.likes + (was ? -1 : 1) } : s)),
      );
    },
    [liked],
  );

  const addSong = useCallback(
    (s: Song, opts: { coverFile?: File | null; audioFile?: File | null } = {}) => {
      setSongs((ss) => [{ ...s, createdAt: s.createdAt ?? Date.now() }, ...ss]);
      if (!CLOUD_ENABLED) return;
      const link = persistableOrNull(s.audioUrl ?? s.videoUrl);
      const u = userRef.current;
      const audioFile = opts.audioFile ?? null;
      if (!link && !audioFile) return;
      if (!u) {
        toast("Inicia sesión para guardar tus temas en la nube", "info");
        return;
      }
      const p = profileRef.current;
      addTrack({
        rowId: s.id,
        ownerUid: u.uid,
        title: s.title,
        artist: p.name,
        audioUrl: link ?? "",
        audioFile,
        genre: s.genre,
        coverFile: opts.coverFile ?? null,
        coverUrl: persistableOrNull(s.cover) ?? "",
      })
        .then((row) => {
          if (row.audioUrl && row.audioUrl !== s.audioUrl)
            setSongs((ss) => ss.map((x) => (x.id === s.id ? { ...x, audioUrl: row.audioUrl } : x)));
          toast("Guardado en la nube", "info");
        })
        .catch(() => toast("No se pudo guardar el tema en la nube", "error"));
    },
    [toast, addTrack],
  );

  const removeSong = useCallback(
    async (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return false;
      if (target.cloud) {
        try {
          await removeTrack(songId);
        } catch {
          toast("No se pudo borrar el tema de la nube", "error");
          return false;
        }
      }
      setSongs((ss) => ss.filter((s) => s.id !== songId));
      toast(`"${target.title}" eliminado`, "info");
      return true;
    },
    [songs, removeTrack, toast],
  );

  const boostSong = useCallback(
    (songId: string, cost: number) => {
      const target = songs.find((s) => s.id === songId);
      const wait = boostWaitMs(target?.boostedAt, Date.now());
      if (wait > 0) {
        const h = Math.floor(wait / 3_600_000);
        const m = Math.ceil((wait % 3_600_000) / 60_000);
        toast(`Podrás promocionarlo otra vez en ${h}h ${m}min`, "info");
        return false;
      }
      if (!spend(cost, "Tema impulsado")) return false;
      const at = Date.now();
      setSongs((ss) => ss.map((s) => (s.id === songId ? { ...s, boosted: true, boostedAt: at } : s)));
      try {
        const m = JSON.parse(window.localStorage.getItem("krona_boosts") || "{}") as Record<string, number>;
        m[songId] = at;
        window.localStorage.setItem("krona_boosts", JSON.stringify(m));
      } catch {
        /* ignore */
      }
      return true;
    },
    [spend, songs, toast],
  );

  const uploadImage = useCallback(
    async (file: File) => {
      if (CLOUD_ENABLED && user) {
        try {
          const { uploadCoverImage } = await import("@/lib/appwrite");
          return await uploadCoverImage(file, user.uid);
        } catch {
          toast("No se pudo subir a la nube, se guardó en el teléfono", "info");
        }
      }
      return await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(r.error);
        r.readAsDataURL(file);
      });
    },
    [user, toast],
  );

  const addComment = useCallback((songId: string, text: string, tags: string[]) => {
    setComments((c) => [
      { id: `c${Date.now()}`, songId, authorId: ME_ID, text, tags, time: "ahora" },
      ...c,
    ]);
    setSongs((ss) => ss.map((s) => (s.id === songId ? { ...s, comments: s.comments + 1 } : s)));
  }, []);
  // Comments and promotions survive reloads on this phone.
  const commentsRestored = useRef(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("krona_comments");
      if (raw) {
        const saved = JSON.parse(raw) as Comment[];
        const ids = new Set(saved.map((c) => c.id));
        setComments((c) => [...saved, ...c.filter((x) => !ids.has(x.id))]);
      }
    } catch {
      /* ignore */
    }
    commentsRestored.current = true;
  }, []);
  useEffect(() => {
    if (!commentsRestored.current) return;
    try {
      const mine = comments.filter((c) => c.authorId === ME_ID).slice(0, 300);
      window.localStorage.setItem("krona_comments", JSON.stringify(mine));
    } catch {
      /* ignore */
    }
  }, [comments]);
  // Re-apply saved promotions and comment counts whenever the song list changes.
  useEffect(() => {
    let boosts: Record<string, number> = {};
    try {
      boosts = JSON.parse(window.localStorage.getItem("krona_boosts") || "{}") as Record<string, number>;
    } catch {
      /* ignore */
    }
    setSongs((ss) => {
      let changed = false;
      const next = ss.map((s) => {
        const at = boosts[s.id];
        const n = comments.filter((c) => c.songId === s.id).length;
        const patch: Partial<Song> = {};
        if (at && s.boostedAt !== at) patch.boostedAt = at;
        if (n > s.comments) patch.comments = n;
        if (Object.keys(patch).length) {
          changed = true;
          return { ...s, ...patch };
        }
        return s;
      });
      return changed ? next : ss;
    });
  }, [songs.length, comments]);

  const voteDuel = useCallback(
    (duelId: string, side: "a" | "b") => {
      if (duelVotes[duelId]) return;
      setDuelVotes((v) => ({ ...v, [duelId]: side }));
      setKrones((k) => rewardDuelVote(k));
      toast("+5 Krones · Voto en duelo", "krones");
    },
    [duelVotes, toast],
  );

  const memberCount = (c: Clan) => c.memberIds.length + c.extraMembers;

  const joinClan = useCallback(
    (clanId: string) => {
      const target = clans.find((c) => c.id === clanId);
      if (!target) return;
      if (!canJoinClan(memberCount(target))) {
        toast("Este clan ya tiene 8 miembros", "error");
        return;
      }
      setClans((cs) =>
        cs.map((c) => {
          if (c.id === myClanId) return { ...c, memberIds: c.memberIds.filter((m) => m !== ME_ID) };
          if (c.id === clanId) return { ...c, memberIds: [ME_ID, ...c.memberIds] };
          return c;
        }),
      );
      setMyClanId(clanId);
      toast(`Te uniste a ${target.name}`);
    },
    [clans, myClanId, toast],
  );

  const leaveClan = useCallback(() => {
    setClans((cs) =>
      cs.map((c) =>
        c.id === myClanId ? { ...c, memberIds: c.memberIds.filter((m) => m !== ME_ID) } : c,
      ),
    );
    setMyClanId(null);
    toast("Saliste del clan", "info");
  }, [myClanId, toast]);

  const createClan = useCallback(
    (data: Pick<Clan, "name" | "badge" | "tone" | "focus" | "motto">) => {
      const id = `clan-${Date.now()}`;
      setClans((cs) => [
        ...cs.map((c) =>
          c.id === myClanId ? { ...c, memberIds: c.memberIds.filter((m) => m !== ME_ID) } : c,
        ),
        {
          ...data,
          id,
          points: 0,
          rank: cs.length + 1,
          memberIds: [ME_ID],
          extraMembers: 0,
          weeklyWins: 0,
        },
      ]);
      setMyClanId(id);
      toast(`Clan "${data.name}" creado`);
    },
    [myClanId, toast],
  );

  const addCollab = useCallback(
    (post: Omit<CollabPost, "id" | "authorId" | "time" | "replies">) => {
      setCollabs((c) => [
        { ...post, id: `p${Date.now()}`, authorId: ME_ID, time: "ahora", replies: 0 },
        ...c,
      ]);
      toast("Publicación creada");
    },
    [toast],
  );

  const sendMessage = useCallback((chatId: string, text: string) => {
    const msg = { id: `m${Date.now()}`, from: "me", text, time: nowLabel() };
    setChats((cs) => cs.map((c) => (c.id === chatId ? { ...c, messages: [...c.messages, msg] } : c)));
  }, []);

  const markRead = useCallback((chatId: string) => {
    setChats((cs) => cs.map((c) => (c.id === chatId && c.unread ? { ...c, unread: 0 } : c)));
  }, []);

  // Your clan always has its group chat in Mensajes.
  useEffect(() => {
    if (!myClanId) return;
    const id = `clan-${myClanId}`;
    setChats((cs) =>
      cs.some((c) => c.id === id)
        ? cs
        : [{ id, kind: "clan", clanId: myClanId, unread: 0, messages: [] }, ...cs],
    );
  }, [myClanId]);

  // A clan chat can only be deleted once you are no longer in that clan.
  const deleteChat = useCallback(
    (chatId: string) => {
      const chat = chats.find((c) => c.id === chatId);
      if (!chat) return;
      if (chat.kind === "clan" && chat.clanId === myClanId) {
        toast("Sal del clan para borrar su chat", "error");
        return;
      }
      setChats((cs) => cs.filter((c) => c.id !== chatId));
      toast("Chat borrado", "info");
    },
    [chats, myClanId, toast],
  );

  const openDirectChat = useCallback(
    (artistId: string, opener?: string) => {
      const existing = chats.find((c) => c.kind === "direct" && c.artistId === artistId);
      if (existing) return existing.id;
      const id = `dm-${artistId}`;
      setChats((cs) => [
        {
          id,
          kind: "direct",
          artistId,
          unread: 0,
          messages: opener ? [{ id: "m0", from: artistId, text: opener, time: nowLabel() }] : [],
        },
        ...cs,
      ]);
      return id;
    },
    [chats],
  );

  const toggleFollow = useCallback((artistId: string) => {
    setFollowing((prev) => {
      const next = new Set(prev);
      if (next.has(artistId)) next.delete(artistId);
      else next.add(artistId);
      return next;
    });
  }, []);

  const value: KronaState = {
    krones,
    earn,
    rewardExternalListen,
    spend,
    artists: ARTISTS,
    artist,
    songs,
    song,
    liked,
    toggleLike,
    addSong,
    removeSong,
    boostSong,
    uploadImage,
    comments,
    addComment,
    duelVotes,
    voteDuel,
    clans,
    myClanId,
    joinClan,
    leaveClan,
    createClan,
    collabs,
    addCollab,
    chats,
    typing,
    sendMessage,
    markRead,
    openDirectChat,
    deleteChat,
    following,
    toggleFollow,
    profile,
    updateProfile,
    user,
    authReady,
    authOpen,
    setAuthOpen,
    signIn,
    signUp,
    signOut,
    myMedia,
    saveMediaLink,
    removeMediaLink,
    studioOpen,
    setStudioOpen,
    toasts,
    toast,
    communityTab,
    setCommunityTab,
    overlay,
    setOverlay,
    verified,
    setVerified,
    verifiedOpen,
    setVerifiedOpen,
    walletOpen,
    setWalletOpen,
    uploadQuota,
    registerUpload,
    unlockExtraUpload,
    rewardAds,
    claimRewardAd,
    ad,
    showAd,
    finishAd,
    cancelAd,
  };

  return (
    <KronaContext.Provider value={value}>
      <PlayerProvider>{children}</PlayerProvider>
    </KronaContext.Provider>
  );
}

export function useKrona() {
  const ctx = useContext(KronaContext);
  if (!ctx) throw new Error("useKrona must be used inside KronaProvider");
  return ctx;
}

/* ---------------- Player ---------------- */

export type PlayMode = "snippet" | "full";

interface PlayerState {
  songId: string | null;
  mode: PlayMode;
  playing: boolean;
  position: number;
  duration: number;
  play: (songId: string, mode?: PlayMode) => void;
  toggle: () => void;
  setMode: (mode: PlayMode) => void;
  seek: (fraction: number) => void;
  close: () => void;
}

const PlayerContext = (ctxStore.__kronaPlayerCtx ??= createContext<PlayerState | null>(null));

function PlayerProvider({ children }: { children: ReactNode }) {
  const { song, profile, toast } = useKrona();
  const [songId, setSongId] = useState<string | null>(null);
  const [mode, setModeState] = useState<PlayMode>("snippet");
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [realDuration, setRealDuration] = useState<number | null>(null);
  const engine = useRef<BeatEngine | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const current = songId ? song(songId) : undefined;
  /** Songs with a real link (audio, or the sound of a video) stream it; others use the demo beat. */
  const src = current?.audioUrl ?? current?.videoUrl;
  const fullLength = src && realDuration ? realDuration : (current?.duration ?? 0);
  const offset = current && mode === "snippet" ? current.snippetStart : 0;
  const duration = current
    ? mode === "snippet"
      ? Math.max(1, Math.min(SNIPPET_SECONDS, fullLength - offset))
      : fullLength
    : 0;

  // Demo timer (only when there is no real media).
  useEffect(() => {
    if (!playing || src) return;
    const id = setInterval(() => {
      setPosition((p) => {
        const next = p + 0.25;
        if (next >= duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(id);
  }, [playing, duration, src]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!engine.current) engine.current = new BeatEngine();
    if (playing && current && !src && profile.prefs.demoAudio)
      engine.current.start(current.genre, current.bpm, current.id);
    else engine.current.stop();
  }, [playing, current?.id, src, profile.prefs.demoAudio]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real media element: load the link whenever the song or the 30s/full mode changes.
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!src) {
      audio.current?.pause();
      return;
    }
    if (!audio.current) audio.current = new Audio();
    const el = audio.current;
    if (el.src !== src) {
      setRealDuration(null);
      el.src = src;
    }
    const startAt = () => {
      try {
        el.currentTime = offsetRef.current;
      } catch {
        /* metadata not ready yet */
      }
    };
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setRealDuration(el.duration);
      startAt();
    };
    const onTime = () => {
      const pos = el.currentTime - offsetRef.current;
      if (pos >= durationRef.current) {
        el.pause();
        setPlaying(false);
        setPosition(0);
        startAt();
        return;
      }
      setPosition(Math.max(0, pos));
    };
    const onEnded = () => {
      setPlaying(false);
      setPosition(0);
    };
    const onError = () => {
      setPlaying(false);
      toast("No se pudo reproducir este enlace", "error");
    };
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    if (el.readyState >= 1) startAt();
    return () => {
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
    };
  }, [src, songId, mode, toast]);

  useEffect(() => {
    const el = audio.current;
    if (!el || !src) return;
    if (playing) el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing, src, songId, mode]);

  useEffect(
    () => () => {
      engine.current?.stop();
      audio.current?.pause();
    },
    [],
  );

  const play = useCallback(
    (id: string, m: PlayMode = "snippet") => {
      if (id === songId && m === mode) {
        setPlaying((p) => !p);
        return;
      }
      setSongId(id);
      setModeState(m);
      setPosition(0);
      setPlaying(true);
    },
    [songId, mode],
  );

  const seek = (f: number) => {
    const pos = Math.max(0, Math.min(1, f)) * duration;
    setPosition(pos);
    if (src && audio.current) audio.current.currentTime = offset + pos;
  };

  const value: PlayerState = {
    songId,
    mode,
    playing,
    position,
    duration,
    play,
    toggle: () => setPlaying((p) => !p),
    setMode: (m) => {
      if (m === mode) return;
      setModeState(m);
      setPosition(0);
      setPlaying(true);
    },
    seek,
    close: () => {
      setPlaying(false);
      setSongId(null);
      setPosition(0);
    },
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside KronaProvider");
  return ctx;
}
