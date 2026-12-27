import { hasConnection, useConnection, CONNECTION_REQUIRED } from "./connectivity";
import { readOfflineSnapshot, writeOfflineSnapshot, clearOfflineSnapshot, type OfflineSnapshot } from "./offline-cache";
import { economyReceipts, juezBoard, withJuezBonus } from "./juez";
import { cacheEconomy, loadEconomy, saveEconomy } from "./economy";
import { appendEntry, emptyWallet, settleWallet, walletBalance, type Wallet } from "./wallet";
import { isWalletFunctionConfigured } from "@/lib/appwrite";
import {
  queueWalletRequests,
  serverWalletApply,
  walletRequestFromReceipt,
  walletRequestsForReceipts,
  type WalletRequest,
} from "./wallet-server";
import { DUEL_VOTE_REWARD, JUEZ_UPLOAD_COST, globalLikeReceipts, ligaEntries, ligaPrizeReceipts, nextLikes } from "./rules";
import { canContact, effectiveFollowing, filterBlocked, interactionBlocks, loadBlocked, saveBlocked } from "./safety";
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
import { emptyProfile, registrationError, userHandle } from "./identity";
import { cacheAdLedger, emptyAdLedger, loadAdLedger, saveAdLedger } from "./ad-ledger";
import { showInterstitialAd, watchVideoFor500Krono } from "../admobRewarded";
import { commentCount, messageChat, sharedComments } from "./conversations";
import {
  applyTrackDetails,
  liveDuels,
  DEMO_SECONDS,
  type ArenaEvent,
  type LiveDuel,
} from "./arena";

import { boostWaitMs, clanLikes, songMetrics, songArtistIds, isSongArtist, collaborationErrors, canCountPlay, artistWeekStats, weekKey, artistDailyPlays, songListeners, type WeeklyStat, type ListenerMetrics } from "./rules";
import {
  loadSocial,
  savePublicProfile,
  saveSharedClan,
  saveSharedCollab,
  saveSharedLikes,
  saveSharedPlay,
  saveWeeklyStat,
  saveSharedMessage,
  createArenaEvent,
  type SharedMessage,
  type PublicProfile,
  type SocialSnapshot,
} from "./social";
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
  checkRewardAd,
  consumeRewardAd,
  canJoinClan,
  dayKey,
  isPersistableUrl,
  monthKey,
  persistableOrNull,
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
  links: { bandlab: string; spotify: string; instagram: string; youtube: string; tiktok: string };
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
  kind: "success" | "krones" | "error" | "info" | "message" | "like" | "follow";
}

export interface AdRequest {
  kind?: "rewarded" | "interstitial";
  /** Why the ad is shown, e.g. "Recompensa", "Subida extra". */
  reason: string;
  /** Text on the finish button, e.g. "Reclamar +100 Krones". */
  finishLabel: string;
  seconds?: number;
  onDone?: () => void;
}

/** Appwrite is skipped in unit tests so they never hit the network. */
const CLOUD_ENABLED = import.meta.env.MODE !== "test";

interface KronaState {
  requireNetwork: () => boolean;
  blocked: Set<string>;
  interactionBlocked: Set<string>;
  safetyReady: boolean;
  toggleBlock: (id: string) => Promise<boolean>;
  user: CloudUser | null;
  authReady: boolean;
  authOpen: boolean;
  setAuthOpen: (open: boolean) => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (
    email: string,
    password: string,
    name: string,
    bio: string,
    avatar?: File | null,
    legalChoices?: import("./legal").LegalChoices,
  ) => Promise<string | null>;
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
  rewardAdsReady: boolean;
  claimRewardAd: () => void;
  ad: AdRequest | null;
  showAd: (req: AdRequest) => void;
  finishAd: () => void;
  cancelAd: () => void;
  krones: number;
  earn: (amount: number, reason: string, id?: string) => void;
  /** Opens nothing; credits the external-listen reward for a song (once per song, daily cap). */
  rewardExternalListen: (songId: string) => void;
  spend: (amount: number, reason: string, id?: string) => boolean;
  artists: Artist[];
  artist: (id: string) => Artist;
  songs: Song[];
  song: (id: string) => Song | undefined;
  liked: Set<string>;
  toggleLike: (songId: string) => void;
  recordPlay: (songId: string) => void;
  listeningHistory: ListenerMetrics | null;
  /** Adds the song; with a session and a public media link it is also saved to Appwrite. */
  addSong: (
    song: Song,
    opts?: { coverFile?: File | null; audioFile?: File | null },
  ) => Promise<boolean>;
  removeSong: (songId: string) => Promise<boolean>;
  boostSong: (songId: string, cost: number) => boolean;
  /** Uploads a photo to the cloud (or keeps it on the phone) and returns a permanent URL. */
  uploadImage: (file: File) => Promise<string>;
  comments: Comment[];
  addComment: (songId: string, text: string, tags: string[]) => Promise<boolean>;
  duelVotes: Record<string, "a" | "b">;
  voteDuel: (duelId: string, side: "a" | "b") => void;
  arenaMessages: SharedMessage[];
  duels: LiveDuel[];
  sendArena: (event: ArenaEvent, to?: string, text?: string) => Promise<boolean>;
  clans: Clan[];
  myClanId: string | null;
  joinClan: (clanId: string) => void;
  leaveClan: () => void;
  createClan: (clan: Pick<Clan, "name" | "badge" | "tone" | "focus" | "motto">) => void;
  collabs: CollabPost[];
  addCollab: (post: Omit<CollabPost, "id" | "authorId" | "time" | "replies">) => Promise<boolean>;
  chats: Chat[];
  typing: Record<string, boolean>;
  sendMessage: (chatId: string, text: string) => Promise<boolean>;
  markRead: (chatId: string) => void;
  openDirectChat: (artistId: string, opener?: string) => string;
  deleteChat: (chatId: string) => void;
  following: Set<string>;
  toggleFollow: (artistId: string) => Promise<void>;
  followers: Artist[];
  /** Counts a profile visit, social link tap or new follow for the artist's weekly stats. */
  recordProfileStat: (stat: "visits" | "taps" | "follows", artistUid: string) => void;
  /** The signed-in artist's weekly stats; 0 = this week, 1 = last week. */
  /** Verified analytics: plays for the last 7 days and who listened to the artist's songs. */
  analytics: () => { daily: { day: string; plays: number }[]; listeners: { id: string; plays: number }[] };
  weekStats: (weeksAgo?: number) => Record<"plays" | "visits" | "taps" | "follows", number>;
  socialError: string | null;
  socialLoading: boolean;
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

async function arenaEventId(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return `ar${Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, "0")).join("").slice(0, 32)}`;
}

export function KronaProvider({ children }: { children: ReactNode }) {
  const online = useConnection();
  const [offlineSession, setOfflineSession] = useState(false);
  const offlineSessionRef = useRef(false);
  offlineSessionRef.current = offlineSession;
  const networkReady = online && !offlineSession;
  const [krones, setKrones] = useState(STARTING_KRONES);
  const kronesRef = useRef(krones);
  kronesRef.current = krones;
  const economyRef = useRef<Wallet>(emptyWallet());
  const [economyAccount, setEconomyAccount] = useState<string | null>(null);
  const economyDirty = useRef(false);
  const [songs, setSongs] = useState<Song[]>(CLOUD_ENABLED ? [] : SONGS);
  const [liked, setLiked] = useState<Set<string>>(() => new Set(["s3", "s7"]));
  const [comments, setComments] = useState<Comment[]>(CLOUD_ENABLED ? [] : COMMENTS);
  const legacyComments = useRef<Comment[]>([]);
  const [clans, setClans] = useState<Clan[]>(CLOUD_ENABLED ? [] : CLANS);
  const [myClanId, setMyClanId] = useState<string | null>(null);
  const [collabs, setCollabs] = useState<CollabPost[]>(CLOUD_ENABLED ? [] : COLLABS);
  const [chats, setChats] = useState<Chat[]>(CLOUD_ENABLED ? [] : CHATS);
  const [chatsAccount, setChatsAccount] = useState<string | null>(null);
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [following, setFollowing] = useState<Set<string>>(() => new Set());
  const [followResetTokens, setFollowResetTokens] = useState<Record<string, string>>({});
  const [followAcknowledgements, setFollowAcknowledgements] = useState<Record<string, string>>({});
  const followingBusy = useRef(false);
  const [social, setSocial] = useState<SocialSnapshot>({
    profiles: [],
    clans: [],
    collabs: [],
    likes: [],
    messages: [],
  });
  const [socialReady, setSocialReady] = useState<string | null>(null);
  const [profileReady, setProfileReady] = useState<string | null>(null);
  const [socialError, setSocialError] = useState<string | null>(null);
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
  const adBusy = useRef(false);
  const rewardAdsRef = useRef(rewardAdsRaw);
  const [rewardAdsAccount, setRewardAdsAccount] = useState<string | null>(null);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [authReady, setAuthReady] = useState(!CLOUD_ENABLED);
  const [authOpen, setAuthOpen] = useState(false);
  const [myMedia, setMyMedia] = useState<MediaItem[]>([]);
  const userRef = useRef(user);
  userRef.current = user;
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [safetyAccount, setSafetyAccount] = useState<string | null>(null);
  const safetyReady = !CLOUD_ENABLED || Boolean(user && safetyAccount === user.uid);
  const interactionBlocked = useMemo(
    () => interactionBlocks(blocked, user?.uid, social.profiles),
    [blocked, user?.uid, social.profiles],
  );
  const visibleComments = useMemo(
    () => filterBlocked(interactionBlocked, comments, (c) => c.authorId),
    [interactionBlocked, comments],
  );
  const blockBusy = useRef(false);
  useEffect(() => {
    if (!networkReady || !hasConnection()) return;
    setBlocked(new Set());
    setSafetyAccount(null);
    if (!user || !CLOUD_ENABLED) return;
    let alive = true;
    void loadBlocked().then((ids) => {
      if (!alive) return;
      setBlocked(new Set(ids));
      setSafetyAccount(user.uid);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [user?.uid, networkReady]);
  useEffect(() => {
    if (!CLOUD_ENABLED) return;
    setChatsAccount(null);
    if (!user) {
      setChats([]);
      return;
    }
    let restoredChats: Chat[] = [];
    try {
      const saved = localStorage.getItem(`krona_chats_${user.uid}`);
      if (saved) restoredChats = JSON.parse(saved) as Chat[];
    } catch {}
    setChats(restoredChats);
    setChatsAccount(user.uid);
  }, [user?.uid]);
  useEffect(() => {
    if (!user || chatsAccount !== user.uid) return;
    try {
      localStorage.setItem(`krona_chats_${user.uid}`, JSON.stringify(chats));
    } catch {}
  }, [chats, chatsAccount, user?.uid]);
  const today = dayKey(new Date());
  const uploadQuota = rollQuota(uploadQuotaRaw, today);
  const rewardAds = rollRewardAds(rewardAdsRaw, Date.now());
  const [profile, setProfile] = useState<Profile>(() => emptyProfile());

  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Keep Krones and profile on the phone so a reload never resets them.
  const restored = useRef(false);
  useEffect(() => {
    try {
      const savedKrones = window.localStorage.getItem("krona_krones");
      const k = Number(savedKrones);
      if (!CLOUD_ENABLED && savedKrones !== null && Number.isFinite(k) && k >= 0) setKrones(k);
      const raw = window.localStorage.getItem("krona_profile");
      if (raw && !CLOUD_ENABLED)
        setProfile((p) => ({ ...p, ...(JSON.parse(raw) as Partial<Profile>) }));
    } catch {
      /* ignore */
    }
    restored.current = true;
  }, []);
  useEffect(() => {
    if (!restored.current || CLOUD_ENABLED) return;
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

  const requireNetwork = useCallback(() => {
    if (hasConnection() && !offlineSessionRef.current) return true;
    toast(hasConnection() ? "Espera a que se compruebe tu sesión" : CONNECTION_REQUIRED, "info");
    return false;
  }, [toast]);

  const persistEconomy = useCallback((uid: string, ledger: Wallet) => {
    if (!hasConnection() || offlineSessionRef.current) return;
    cacheEconomy(uid, ledger);
    economyDirty.current = true;
    void saveEconomy(uid, ledger).then(() => {
      if (userRef.current?.uid === uid && economyRef.current.revision === ledger.revision) economyDirty.current = false;
    }).catch(() => { /* Account-scoped backup retries below. */ });
  }, []);

  /** Single writer for the wallet: every balance change appends a movement and syncs it. */
  const applyWallet = useCallback(
    (next: Wallet) => {
      economyRef.current = next;
      const balance = walletBalance(next);
      kronesRef.current = balance;
      setKrones(balance);
      const uid = userRef.current?.uid;
      if (uid && economyAccount === uid) persistEconomy(uid, next);
    },
    [economyAccount, persistEconomy],
  );

  /** Asks the server for a movement and applies the balance it answers with. */
  const requestWallet = useCallback(
    (requests: WalletRequest[], label: (delta: number) => string) => {
      const uid = userRef.current?.uid;
      if (!uid || requests.length === 0) return;
      void serverWalletApply(requests).then((result) => {
        if (result.status === "ok") {
          const before = walletBalance(economyRef.current);
          applyWallet(result.wallet);
          const delta = walletBalance(result.wallet) - before;
          if (delta !== 0) toast(label(delta), "krones");
          return;
        }
        if (result.status === "rejected") {
          toast(
            result.error === "funds" ? "No tienes Krones suficientes" : "Ese movimiento ya no est\u00e1 disponible",
            "error",
          );
          return;
        }
        queueWalletRequests(uid, requests);
        toast("Se acreditar\u00e1 al conectarte", "info");
      });
    },
    [applyWallet, toast],
  );

  useEffect(() => {
    if (!networkReady || !hasConnection()) return;
    setEconomyAccount(null);
    if (!user || !CLOUD_ENABLED) return;
    let alive = true;
    const uid = user.uid;
    void loadEconomy(uid).then((ledger) => {
      if (!alive) return;
      economyRef.current = ledger;
      kronesRef.current = walletBalance(ledger);
      setKrones(walletBalance(ledger));
      setEconomyAccount(uid);
      persistEconomy(uid, ledger);
    }).catch(() => { if (alive) toast("No se pudo comprobar tu saldo; vuelve a entrar", "error"); });
    const timer = setInterval(() => {
      if (economyDirty.current && userRef.current?.uid === uid) persistEconomy(uid, economyRef.current);
    }, 15000);
    return () => { alive = false; clearInterval(timer); };
  }, [user?.uid, persistEconomy, toast, networkReady]);


  useEffect(() => {
    if (!networkReady || !hasConnection()) return;
    setRewardAdsAccount(null);
    rewardAdsRef.current = emptyAdLedger();
    setRewardAds(rewardAdsRef.current);
    if (!user || !CLOUD_ENABLED) return;
    let alive = true;
    loadAdLedger(user.uid)
      .then((saved) => {
        if (!alive) return;
        rewardAdsRef.current = saved;
        setRewardAds(saved);
        setRewardAdsAccount(user.uid);
      })
      .catch(() => {
        if (alive)
          toast("No se pudo comprobar tu límite de anuncios; vuelve a iniciar sesión", "error");
      });
    return () => {
      alive = false;
    };
  }, [user?.uid, toast, networkReady]);

  /* ---------- Appwrite: auth, profile, tracks, media ---------- */

  const { tracks, loading: tracksLoading, addTrack, removeTrack } = useKronaTracks({ enabled: CLOUD_ENABLED && networkReady });

  useEffect(() => {
    if (!CLOUD_ENABLED) return;
    let alive = true;
    if (!hasConnection()) {
      if (!userRef.current) {
        const saved = readOfflineSnapshot();
        if (saved) {
          offlineSessionRef.current = true;
          setOfflineSession(true);
          setUser({ ...saved.user, email: null });
          setProfile(saved.profile);
          setProfileReady(saved.user.uid);
          setSongs(saved.songs);
          setSocial(saved.social);
          setSocialReady(saved.user.uid);
          const mine = saved.social.profiles.find((p) => p.id === saved.user.uid);
          setFollowing(new Set(mine ? effectiveFollowing(mine, saved.social.profiles) : []));
          setFollowResetTokens(mine?.followResetTokens ?? {});
          setFollowAcknowledgements(mine?.followAcknowledgements ?? {});
          setMyClanId(mine?.clanId ?? null);
          setLiked(new Set(saved.social.likes.find((l) => l.id === saved.user.uid)?.songIds ?? []));
          setBlocked(new Set(saved.blocked));
          setSafetyAccount(saved.user.uid);
          setMyMedia(saved.media);
          setKrones(saved.krones);
          setVerifiedState(saved.verified);
        }
      }
      setAuthReady(true);
      return;
    }
    // Cached identity only grants reading. Validate the real account before enabling writes.
    loadCurrentUser()
      .then((u) => {
        if (!alive || !hasConnection()) return;
        if (!u) clearOfflineSnapshot();
        setUser(u);
        offlineSessionRef.current = false;
        setOfflineSession(false);
      })
      .catch(() => {})
      .finally(() => alive && setAuthReady(true));
    return () => { alive = false; };
  }, [online]);

  // Load the signed-in user's saved profile and media links.
  useEffect(() => {
    if (!networkReady || !hasConnection()) return;
    if (!user) {
      setProfileReady(null);
      setMyMedia([]);
      return;
    }
    let alive = true;
    loadProfile()
      .then((cp) => {
        if (!alive) return;
        if (!cp) {
          setProfile(emptyProfile(user.name));
          setProfileReady(user.uid);
          return;
        }
        setProfile(() => ({
          ...emptyProfile(user.name),
          name: cp.name || user.name,
          handle: cp.handle || userHandle(cp.name || user.name),
          bio: cp.bio ?? "",
          city: cp.city ?? "",
          avatar: cp.avatarUrl ?? undefined,
          banner: cp.bannerUrl ?? undefined,
          links: { ...emptyProfile().links, ...cp.links },
        }));
        setProfileReady(user.uid);
      })
      .catch(() => toast("No se pudo cargar tu perfil de la nube", "error"));
    loadMedia()
      .then((items) => alive && setMyMedia(items))
      .catch(() => toast("No se pudo leer tu biblioteca multimedia", "error"));
    return () => {
      alive = false;
    };
  }, [user, toast, networkReady]);

  // Public directory is separate from private account preferences. Hydrate before publishing.
  useEffect(() => {
    if (!networkReady || !hasConnection()) return;
    setSocialReady(null);
    setSocialError(null);
    setSocial({ profiles: [], clans: [], collabs: [], likes: [], messages: [] });
    if (!CLOUD_ENABLED || !user) return;
    setComments([]);
    setFollowing(new Set());
    setFollowResetTokens({});
    setFollowAcknowledgements({});
    setLiked(new Set());
    setMyClanId(null);
    let alive = true;
    let initialized = false;
    const refresh = async () => {
      if (!hasConnection()) return;
      try {
        const next = await loadSocial();
        if (!alive) return;
        setSocial(next);
        setSocialError(null);
        if (!initialized) {
          const mine = next.profiles.find((p) => p.id === user.uid);
          setFollowing(new Set(mine ? effectiveFollowing(mine, next.profiles) : []));
          setFollowResetTokens(mine?.followResetTokens ?? {});
          setFollowAcknowledgements(mine?.followAcknowledgements ?? {});
          setMyClanId(mine?.clanId ?? null);
          setLiked(new Set(next.likes.find((l) => l.id === user.uid)?.songIds ?? []));
          initialized = true;
          setSocialReady(user.uid);
        }
      } catch {
        if (alive)
          setSocialError(
            "No se pudo conectar la comunidad. Comprueba las tablas sociales de Appwrite y tu conexión.",
          );
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [user?.uid, networkReady]);

  const [presenceBeat, setPresenceBeat] = useState(0);
  useEffect(() => {
    if (!networkReady || !hasConnection() || !user || economyAccount !== user.uid || socialReady !== user.uid) return;
    const receipts = [
      ...economyReceipts(social.messages, user.uid, Date.now()),
      ...globalLikeReceipts(social.likes, (id) => songs.find((x) => x.id === id)?.artistId, user.uid),
      ...ligaPrizeReceipts(ligaEntries(social.messages), (id) => songs.find((x) => x.id === id)?.likes ?? 0, user.uid, Date.now()),
    ];
    if (isWalletFunctionConfigured()) {
      const requests = walletRequestsForReceipts(receipts, economyRef.current.entries);
      if (requests.length === 0) return;
      requestWallet(requests, (delta) => `+${delta.toLocaleString("es")} KRONES · Likes y premios`);
      return;
    }
    const previous = economyRef.current;
    const next = settleWallet(previous, receipts);
    if (next === previous) return;
    applyWallet(next);
    const gained = walletBalance(next) - walletBalance(previous);
    if (gained > 0) toast(`+${gained.toLocaleString("es")} KRONES · Likes y premios`, "krones");
  }, [social.messages, social.likes, songs, socialReady, economyAccount, user?.uid, presenceBeat, applyWallet, requestWallet, toast, networkReady]);
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible")
        setPresenceBeat(Date.now());
    }, 60_000);
    return () => clearInterval(id);
  }, [user]);
  const publicProfile = useCallback(
    (followIds = following): PublicProfile | null => {
      if (!user || !safetyReady) return null;
      let streak = 0;
      try {
        streak =
          (JSON.parse(localStorage.getItem("krona_streak") ?? "null") as { count?: number } | null)
            ?.count ?? 0;
      } catch {}
      return {
        id: user.uid,
        name: profile.name || user.name,
        handle: profile.handle,
        bio: profile.bio,
        city: profile.city,
        avatar: profile.avatar,
        clanId: myClanId ?? undefined,
        genre: "Trap",
        role: "Artista",
        tone: "lime",
        votes: 0,
        trend: 0,
        following: [...followIds].filter((id) => !interactionBlocked.has(id)),
        followResetTokens,
        followAcknowledgements,
        blockedUsers: [...blocked],
        streak,
        links: profile.links,
        lastSeen: Date.now(),
      };
    },
    // presenceBeat republishes the profile every minute so others see us online.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, profile, following, myClanId, presenceBeat, blocked, safetyReady, interactionBlocked, followResetTokens, followAcknowledgements],
  );

  const toggleBlock = useCallback(async (id: string) => {
    if (!requireNetwork()) return false;
    const uid = userRef.current?.uid;
    if (id === ME_ID || id === uid || blockBusy.current || followingBusy.current || !safetyReady) return false;
    const p = publicProfile();
    if (CLOUD_ENABLED && (!p || socialReady !== uid)) return false;
    blockBusy.current = true;
    const next = new Set(blocked);
    const blocking = !next.has(id);
    if (blocking) next.add(id); else next.delete(id);
    const nextFollowing = new Set(following);
    if (blocking) nextFollowing.delete(id);
    const resets = blocking ? { ...followResetTokens, [id]: crypto.randomUUID() } : followResetTokens;
    const updated = p ? { ...p, blockedUsers: [...next], following: [...nextFollowing], followResetTokens: resets } : null;
    try {
      if (CLOUD_ENABLED && uid) {
        await saveBlocked([...next]);
        try { if (updated) await savePublicProfile(updated); }
        catch (error) { await saveBlocked([...blocked]).catch(() => undefined); throw error; }
      }
      if (CLOUD_ENABLED && userRef.current?.uid !== uid) return false;
      setBlocked(next);
      setFollowing(nextFollowing);
      setFollowResetTokens(resets);
      if (updated) setSocial((prev) => ({ ...prev, profiles: [...prev.profiles.filter((a) => a.id !== updated.id), updated] }));
      return true;
    } catch { return false; }
    finally { blockBusy.current = false; }
  }, [blocked, safetyReady, publicProfile, socialReady, following, followResetTokens]);

  // The other account can only edit its own row; invalidate and prune its old follows on refresh.
  const safeFollowing = useMemo(() => new Set(effectiveFollowing({
    id: user?.uid ?? ME_ID, following: [...following], blockedUsers: [...blocked], followAcknowledgements,
  }, social.profiles)), [user?.uid, following, blocked, followAcknowledgements, social.profiles]);
  useEffect(() => {
    if (safeFollowing.size !== following.size) setFollowing(safeFollowing);
  }, [safeFollowing, following]);

  useEffect(() => {
    if (!networkReady || !hasConnection() || !user || socialReady !== user.uid || profileReady !== user.uid) return;
    const p = publicProfile();
    if (!p) return;
    const timer = setTimeout(() => {
      if (!hasConnection() || offlineSessionRef.current || blockBusy.current || followingBusy.current) return;
      void savePublicProfile(p)
        .then(() => {
          setSocial((prev) => ({
            ...prev,
            profiles: [...prev.profiles.filter((a) => a.id !== p.id), p],
          }));
        })
        .catch(() =>
          setSocialError(
            "No se pudo publicar tu perfil. Revisa la conexión y las tablas sociales de Appwrite.",
          ),
        );
    }, 400);
    return () => clearTimeout(timer);
  }, [publicProfile, socialReady, profileReady, user, networkReady]);

  useEffect(() => {
    if (!CLOUD_ENABLED || !user) return;
    setClans(
      social.clans.map((c) => {
        const memberIds = social.profiles
          .filter((p) => p.id !== user.uid && p.clanId === c.id)
          .map((p) => p.id);
        if (myClanId === c.id) memberIds.push(ME_ID);
        return { ...c, memberIds, extraMembers: 0 };
      }),
    );
    setCollabs(
      social.collabs.map((p) => ({ ...p, authorId: p.authorId === user.uid ? ME_ID : p.authorId })),
    );
  }, [social.clans, social.profiles, social.collabs, myClanId, user]);

  useEffect(() => {
    if (!CLOUD_ENABLED || !user) return;
    const board = juezBoard(social.messages);
    setSongs((prev) =>
      prev.map((s) => ({
        ...s,
        ...withJuezBonus(songMetrics(s.id, s.artistId === ME_ID ? user.uid : s.artistId, social.likes, (s.collaborators ?? []).map((a) => a.id === ME_ID ? user.uid : a.id)), board, s.id),
      })),
    );
  }, [social.likes, social.messages, user]);

  useEffect(() => {
    if (!user) return;
    const messages = social.messages.filter((m) => messageChat(m, user.uid, myClanId));
    setChats((prev) => {
      let next = [...prev];
      for (const m of messages.sort((a, b) => a.createdAt - b.createdAt)) {
        const target = messageChat(m, user.uid, myClanId);
        if (!target) continue;
        const chatId = target.id;
        const msg = {
          id: m.id,
          from: m.from === user.uid ? "me" : m.from,
          text: m.text,
          time: m.time,
        };
        const chat = next.find((c) => c.id === chatId);
        if (chat?.messages.some((x) => x.id === m.id)) continue;
        next = chat
          ? next.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: [...c.messages, msg],
                    unread: c.unread + Number(m.from !== user.uid),
                  }
                : c,
            )
          : [
              {
                ...target,
                unread: Number(m.from !== user.uid),
                messages: [msg],
              },
              ...next,
            ];
      }
      return next;
    });
  }, [social.messages, user, myClanId]);

  useEffect(() => {
    if (!CLOUD_ENABLED || !user) return;
    const shared = sharedComments(social.messages, user.uid);
    const ids = new Set(shared.map((c) => c.id));
    setComments([...shared, ...legacyComments.current.filter((c) => !ids.has(c.id))]);
  }, [social.messages, user]);

  // Tracks saved in Appwrite, merged on top of the demo catalog.
  useEffect(() => {
    if (!CLOUD_ENABLED || !networkReady || !hasConnection() || tracksLoading) return;
    const myUid = user?.uid ?? null;
    const remote = tracks.map((t) => {
      const s = trackToSong(t, myUid, cover6, ME_ID);
      return applyTrackDetails(
        s,
        s.artistId === ME_ID ? (myUid ?? ME_ID) : s.artistId,
        social.messages,
        myUid ?? undefined,
      );
    });
    setSongs((ss) => {
      const localById = new Map(ss.map((s) => [s.id, s]));
      const board = juezBoard(social.messages);
      // Keep the local copy of songs published in this session (it holds all upload details).
      const fresh = remote.map((r) => {
        const l = localById.get(r.id);
        // Session uploads have no byline; remote rows always do.
        const metrics = withJuezBonus(
          songMetrics(r.id, r.artistId === ME_ID ? (myUid ?? ME_ID) : r.artistId, social.likes, (r.collaborators ?? []).map((a) => a.id === ME_ID ? (myUid ?? ME_ID) : a.id)),
          board,
          r.id,
        );
        return l && !l.byline
          ? { ...l, cloud: true, cover: r.cover, artistId: r.artistId, ...metrics }
          : { ...r, ...metrics };
      });
      const ids = new Set(fresh.map((r) => r.id));
      return [...fresh, ...ss.filter((s) => !ids.has(s.id) && !s.cloud)];
    });
  }, [tracks, user?.uid, social.likes, social.messages, networkReady, tracksLoading]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!requireNetwork()) return CONNECTION_REQUIRED;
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
    async (email: string, password: string, name: string, bio: string, avatar?: File | null, legalChoices?: import("./legal").LegalChoices) => {
      if (!requireNetwork()) return CONNECTION_REQUIRED;
      const { legalChoiceError, legalReceipt } = await import("./legal");
      const consentError = legalChoiceError(legalChoices);
      if (consentError || !legalChoices) return consentError ?? "Confirma las condiciones de registro";
      const error = registrationError(name, bio);
      if (error) return error;
      try {
        const u = await signUpEmail(email, password, name);
        const { mergeUserPrefs } = await import("@/lib/appwrite");
        await mergeUserPrefs({ legalAcceptance: legalReceipt(legalChoices, new Date()) }, u.uid);
        const p = emptyProfile(name, bio);
        if (avatar) {
          const { uploadCoverImage } = await import("@/lib/appwrite");
          try {
            p.avatar = await uploadCoverImage(avatar, u.uid);
          } catch {
            toast("Tu cuenta se creó, pero debes volver a subir la foto desde tu perfil", "error");
          }
        }
        setProfile(p);
        await saveProfile({
          name: p.name,
          handle: p.handle,
          bio: p.bio,
          city: p.city,
          avatarUrl: p.avatar ?? null,
          bannerUrl: p.banner ?? null,
          links: p.links,
        }).catch(() =>
          toast("Tu cuenta se creó, pero debes guardar tu perfil nuevamente", "error"),
        );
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
    if (!requireNetwork()) return;
    clearOfflineSnapshot();
    await signOutCloud().catch(() => {});
    clearOfflineSnapshot();
    setUser(null);
    toast("Sesión cerrada", "info");
  }, [toast]);

  const saveMediaLink = useCallback(
    async (item: Omit<MediaItem, "id" | "createdAt" | "ownerUid">) => {
      if (!requireNetwork()) return false;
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
      if (!requireNetwork()) return;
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
      if (!requireNetwork()) return;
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
    (amount: number, reason: string, id?: string) => {
      if (!requireNetwork()) return;
      const receiptId = id ?? `earn:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const request = walletRequestFromReceipt(receiptId);
      if (request && isWalletFunctionConfigured()) {
        requestWallet([request], () => `+${amount} Krones · ${reason}`);
        return;
      }
      const next = appendEntry(economyRef.current, { id: receiptId, amount });
      if (next === economyRef.current) return;
      applyWallet(next);
      toast(`+${amount} Krones · ${reason}`, "krones");
    },
    [requireNetwork, applyWallet, requestWallet, toast],
  );

  const externalRewarded = useRef<Set<string>>(new Set());
  const externalToday = useRef<{ day: string; total: number }>({ day: "", total: 0 });
  const rewardExternalListen = useCallback(
    (songId: string) => {
      if (!requireNetwork()) return;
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
      earn(amount, "Escuchaste el tema completo", `ext:${songId}`);
    },
    [earn],
  );

  const spend = useCallback(
    (amount: number, reason: string, id?: string) => {
      if (!requireNetwork()) return false;
      if (CLOUD_ENABLED && (!userRef.current || economyAccount !== userRef.current.uid)) {
        toast("Espera a que se compruebe tu saldo", "info");
        return false;
      }
      const res = spendKrones(kronesRef.current, amount);
      if (!res.ok) {
        toast("No tienes Krones suficientes", "error");
        return false;
      }
      const receiptId = id ?? `spend:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const previous = economyRef.current;
      const next = appendEntry(previous, { id: receiptId, amount: -amount });
      if (next === previous) return false;
      applyWallet(next);
      toast(`−${amount} Krones · ${reason}`, "krones");
      const uid = userRef.current?.uid;
      const request = walletRequestFromReceipt(receiptId);
      if (uid && request && isWalletFunctionConfigured()) {
        void serverWalletApply([request]).then((result) => {
          if (result.status === "ok") {
            applyWallet(result.wallet);
            return;
          }
          if (result.status === "rejected") {
            if (economyRef.current === next) applyWallet(previous);
            toast("No tienes Krones suficientes", "error");
            return;
          }
          queueWalletRequests(uid, [request]);
        });
      }
      return true;
    },
    [toast, economyAccount, requireNetwork, applyWallet],
  );

  const setVerified = useCallback(
    (v: boolean) => {
      if (!requireNetwork()) return;
      setVerifiedState(v);
      if (!v) {
        toast("Verificado desactivado", "info");
        return;
      }
      const now = new Date();
      const grant = verifiedGrant(lastGrantMonth, now);
      setLastGrantMonth(monthKey(now));
      if (grant > 0) earn(grant, "Krones del mes de Verificado", `verified:${monthKey(now)}`);
      else toast("Verificado activado", "success");
    },
    [lastGrantMonth, toast, earn],
  );

  const registerUpload = useCallback(() => {
    if (!requireNetwork()) return;
    setUploadQuota((q) => {
      const r = rollQuota(q, dayKey(new Date()));
      return { ...r, used: r.used + 1 };
    });
  }, []);

  const unlockExtraUpload = useCallback(() => {
    if (!requireNetwork()) return;
    setUploadQuota((q) => {
      const r = rollQuota(q, dayKey(new Date()));
      return { ...r, extra: r.extra + 1 };
    });
    toast("Subida extra desbloqueada", "success");
  }, [toast]);

  const claimRewardAd = useCallback(() => {
    if (!requireNetwork()) return;
    // One movement per completed view, keyed by the ad ledger's own counter.
    const state = rewardAdsRef.current;
    earn(AD_REWARD_KRONES, "Anuncio visto", `ad:${state.day}:${state.count}`);
  }, [earn, requireNetwork]);

  const showAd = useCallback(
    (req: AdRequest) => {
      if (!requireNetwork()) return;
      if (verified || adBusy.current) return;
      const uid = userRef.current?.uid;
      const rewarded = req.kind === "rewarded";
      if (rewarded && (!uid || rewardAdsAccount !== uid)) {
        toast("Espera a que se comprueben tus anuncios disponibles", "info");
        return;
      }
      if (rewarded && !checkRewardAd(rewardAdsRef.current, Date.now()).ok) {
        toast("Ya usaste tus anuncios disponibles o debes esperar antes del siguiente", "info");
        return;
      }
      adBusy.current = true;
      setAd(req);
      void (async () => {
        try {
          if (rewarded) {
            const result = await watchVideoFor500Krono();
            if (!result.earned || !uid || userRef.current?.uid !== uid) return;
            const next = consumeRewardAd(rewardAdsRef.current, Date.now());
            if (!next) return;
            rewardAdsRef.current = next;
            setRewardAds(next);
            cacheAdLedger(uid, next);
            // Count completed views even when the network save fails; retain the local backup.
            await saveAdLedger(next).catch(() =>
              toast("Anuncio guardado en este teléfono; no se pudo sincronizar", "info"),
            );
            if (userRef.current?.uid === uid) req.onDone?.();
          } else {
            await showInterstitialAd();
            if (userRef.current?.uid === uid) req.onDone?.();
          }
        } catch (error) {
          toast(
            error instanceof Error
              ? error.message
              : "No hay anuncios disponibles; inténtalo después",
            "info",
          );
        } finally {
          adBusy.current = false;
          setAd(null);
        }
      })();
    },
    [verified, rewardAdsAccount, toast],
  );
  // Closing KRONA's loading panel must never grant a reward; only Google's event does.
  const finishAd = useCallback(() => setAd(null), []);
  const cancelAd = useCallback(() => setAd(null), []);

  const registeredArtists = useMemo(
    () => social.profiles.map((p) => ({ ...p, following: effectiveFollowing(p, social.profiles), id: p.id === user?.uid ? ME_ID : p.id })),
    [social.profiles, user?.uid],
  );
  const artistMap = useMemo(
    () => new Map((CLOUD_ENABLED ? registeredArtists : ARTISTS).map((a) => [a.id, a])),
    [registeredArtists],
  );
  const artist = useCallback(
    (id: string): Artist => {
      const a = artistMap.get(id);
      if (id === ME_ID)
        return {
          ...(a ?? { id: ME_ID, tone: "lime", genre: "Trap", role: "Artista", votes: 0, trend: 0 }),
          ...({ links: profile.links, lastSeen: Date.now() } as object),
          name: profile.name,
          handle: profile.handle,
          city: profile.city,
          clanId: myClanId ?? undefined,
          avatar: profile.avatar ?? a?.avatar,
          verified,
        } as Artist;
      if (a) return a;
      if (id.startsWith("cloud:") || songs.some((s) => s.artistId === id && s.byline)) {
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
      return {
        id,
        name: "Usuario KRONA",
        handle: "",
        tone: "lime",
        genre: "Trap",
        role: "Artista",
        city: "",
        votes: 0,
        trend: 0,
      };
    },
    [artistMap, profile, myClanId, verified, songs],
  );

  // Music remains public even when contact between its listeners and author is blocked.
  const song = useCallback((id: string) => songs.find((s) => s.id === id), [songs]);

  const liking = useRef(false);
  const toggleLike = useCallback(
    (songId: string) => {
      if (!requireNetwork()) return;
      if (liking.current) return;
      const next = nextLikes(liked, songId);
      if (!next) {
        toast("Tu like es permanente", "info");
        return;
      }
      const uid = userRef.current?.uid;
      if (!uid || !CLOUD_ENABLED) {
        setLiked(next);
        setSongs((ss) =>
          ss.map((s) =>
            s.id === songId
              ? { ...s, likes: Math.max(0, s.likes + (liked.has(songId) ? -1 : 1)) }
              : s,
          ),
        );
        return;
      }
      liking.current = true;
      void saveSharedLikes(uid, [...next])
        .then(async (saved) => {
          if (userRef.current?.uid !== uid) return;
          setLiked(next);
          setSocial((prev) => ({
            ...prev,
            likes: [...prev.likes.filter((l) => l.id !== uid), saved],
          }));
          if (next.has(songId)) {
            const owner = song(songId)?.artistId;
            const profile = social.profiles.find((p) => p.id === owner);
            if (profile?.clanId && owner !== uid && owner !== ME_ID) {
              try {
                const event = await createArenaEvent({ id: await arenaEventId(`clan-like:${songId}:${uid}`), kind: "arena", from: uid, to: "", text: "", time: nowLabel(), createdAt: Date.now(), arena: { action: "clan-like", songId, clanId: profile.clanId, memberIds: social.profiles.filter((p) => p.clanId === profile.clanId).map((p) => p.id) } });
                if (userRef.current?.uid === uid) setSocial((prev) => ({ ...prev, messages: [...prev.messages, event] }));
              } catch { /* Existing deterministic like receipts are never replaced. */ }
            }
          }
        })
        .catch(() => toast("No se pudo guardar el like", "error"))
        .finally(() => {
          liking.current = false;
        });
    },
    [liked, toast, song, social.profiles],
  );

  const addSong = useCallback(
    async (s: Song, opts: { coverFile?: File | null; audioFile?: File | null } = {}) => {
      if (!requireNetwork()) return false;
      if (s.mode === "Lanzamiento") {
        const available = CLOUD_ENABLED ? social.profiles : ARTISTS;
        const errors = collaborationErrors(s.collaboration, (s.collaborators ?? []).map((a) => a.id), userRef.current?.uid ?? ME_ID, available.map((a) => a.id).filter((id) => id !== ME_ID));
        if (errors.length) { toast(errors[0] ?? "Revisa la colaboración", "error"); return false; }
      }
      s = { ...s, collaborators: s.collaboration === true ? (s.collaborators ?? []) : [] };
      if (!CLOUD_ENABLED) {
        setSongs((ss) => [{ ...s, createdAt: s.createdAt ?? Date.now() }, ...ss]);
        return true;
      }
      const link = persistableOrNull(s.audioUrl ?? s.videoUrl);
      const u = userRef.current;
      const audioFile = opts.audioFile ?? null;
      if (!link && !audioFile) return false;
      if (!u) {
        toast("Inicia sesión para guardar tus temas en la nube", "info");
        return false;
      }
      const p = profileRef.current;
      try {
        const saved = await createArenaEvent({
          id: `track-${s.id}`,
          kind: "arena",
          from: u.uid,
          to: "",
          text: "",
          time: "",
          createdAt: Date.now(),
          arena: {
            action: "track",
            songId: s.id,
            mode: s.mode,
            duration: s.duration,
            snippetStart: s.snippetStart,
            collaboration: s.collaboration === true,
            collaborators: s.collaboration === true ? (s.collaborators ?? []).map((a) => {
              const registered = social.profiles.find((p) => p.id === a.id);
              return { id: a.id, name: registered?.name ?? a.name, handle: registered?.handle ?? a.handle };
            }) : [],
            ...(s.link ? { link: s.link } : {}),
          },
        });
        setSocial((prev) => ({ ...prev, messages: [...prev.messages, saved] }));
        const row = await addTrack({
          rowId: s.id,
          ownerUid: u.uid,
          title: s.title,
          artist: p.name,
          audioUrl: link ?? "",
          audioFile,
          genre: s.genre,
          coverFile: opts.coverFile ?? null,
          coverUrl: persistableOrNull(s.cover) ?? "",
        });
        setSongs((ss) => [
          {
            ...s,
            audioUrl: s.videoUrl ? undefined : row.audioUrl,
            videoUrl: s.videoUrl ? row.audioUrl : undefined,
            cover: row.coverUrl || s.cover,
            cloud: true,
            createdAt: s.createdAt ?? Date.now(),
          },
          ...ss.filter((x) => x.id !== s.id),
        ]);
        showAd({ kind: "interstitial", reason: "Tema publicado", finishLabel: "Continuar" });
        return true;
      } catch {
        toast("No se pudo publicar el tema; inténtalo nuevamente", "error");
        return false;
      }
    },
    [toast, addTrack, showAd, social.profiles],
  );

  const removeSong = useCallback(
    async (songId: string) => {
      if (!requireNetwork()) return false;
      const target = songs.find((s) => s.id === songId);
      if (!target) return false;
      if (target.artistId !== ME_ID) { toast("Solo quien publicó el tema puede eliminarlo", "info"); return false; }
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
      if (!spend(cost, "Tema impulsado", `boost:${songId}:${Date.now()}`)) return false;
      const at = Date.now();
      setSongs((ss) =>
        ss.map((s) => (s.id === songId ? { ...s, boosted: true, boostedAt: at } : s)),
      );
      try {
        const m = JSON.parse(window.localStorage.getItem("krona_boosts") || "{}") as Record<
          string,
          number
        >;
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
      if (!requireNetwork()) throw new Error(CONNECTION_REQUIRED);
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

  const addComment = useCallback(
    async (songId: string, text: string, tags: string[]) => {
      if (!requireNetwork()) return false;
      if (!text.trim() && !tags.length) return false;
      const target = song(songId);
      if (!safetyReady || !canContact(interactionBlocked, target?.artistId)) {
        toast("No puedes comentar en este tema", "error");
        return false;
      }
      const uid = userRef.current?.uid;
      const c = {
        id: `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
        songId,
        authorId: ME_ID,
        text: text.trim(),
        tags,
        time: nowLabel(),
      };
      if (!CLOUD_ENABLED) {
        setComments((prev) => [c, ...prev]);
        return true;
      }
      if (!uid) return false;
      const shared = {
        id: c.id,
        kind: "comment" as const,
        from: uid,
        to: "",
        songId,
        text: c.text,
        tags,
        time: c.time,
        createdAt: Date.now(),
      };
      try {
        await saveSharedMessage(shared);
        if (userRef.current?.uid !== uid) return false;
        setSocial((prev) => ({
          ...prev,
          messages: [...prev.messages.filter((m) => m.id !== shared.id), shared],
        }));
        return true;
      } catch {
        toast("No se pudo enviar el comentario; inténtalo de nuevo", "error");
        return false;
      }
    },
    [toast, song, safetyReady, interactionBlocked],
  );
  // Comments and promotions survive reloads on this phone.
  const commentsRestored = useRef(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("krona_comments");
      if (raw) {
        const saved = JSON.parse(raw) as Comment[];
        legacyComments.current = saved;
        const ids = new Set(saved.map((c) => c.id));
        setComments((c) => [...saved, ...c.filter((x) => !ids.has(x.id))]);
      }
    } catch {
      /* ignore */
    }
    commentsRestored.current = true;
  }, []);
  useEffect(() => {
    if (!commentsRestored.current || CLOUD_ENABLED) return;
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
      boosts = JSON.parse(window.localStorage.getItem("krona_boosts") || "{}") as Record<
        string,
        number
      >;
    } catch {
      /* ignore */
    }
    setSongs((ss) => {
      let changed = false;
      const next = ss.map((s) => {
        const at = boosts[s.id];
        const n = commentCount(visibleComments, s.id);
        const patch: Partial<Song> = {};
        if (at && s.boostedAt !== at) patch.boostedAt = at;
        if (s.comments !== n) patch.comments = n;
        if (Object.keys(patch).length) {
          changed = true;
          return { ...s, ...patch };
        }
        return s;
      });
      return changed ? next : ss;
    });
  }, [songs, visibleComments]);

  const duelSongs = songs.map((s) => ({
    ...s,
    artistId: s.artistId === ME_ID ? (user?.uid ?? ME_ID) : s.artistId,
  }));
  const duels = liveDuels(social.messages, duelSongs);
  const arenaBusy = useRef(false);
  const sendArena = async (event: ArenaEvent, to = "", text = "") => {
    if (!requireNetwork()) return false;
    const uid = userRef.current?.uid;
    if (!uid || arenaBusy.current) return false;
    if (event.action === "vote") {
      const d = duels.find((x) => x.id === event.requestId);
      if (!d || d.voters[uid] || Date.now() >= d.endsAt) return false;
    }
    if ((event.action === "juez-entry" || event.action === "liga-entry") && !songs.some((s) => s.id === event.songId && s.artistId === ME_ID))
      return false;
    const board = juezBoard(social.messages);
    const currentEntry = board.entries.find((e) => e.uid === uid);
    if (event.action === "juez-entry" && currentEntry?.songId === event.songId) return false;
    if (event.action === "juez-remove" && currentEntry?.songId !== event.songId) return false;
    if (event.action === "juez-like" && (!board.entries.some((e) => e.songId === event.songId && e.uid !== uid) || board.likes[event.songId ?? ""]?.includes(uid))) return false;
    if (event.action === "juez-comment" && (!text.trim() || !safetyReady || !canContact(interactionBlocked, song(event.songId ?? "")?.artistId))) return false;
    if (
      event.action === "juez-inject" &&
      (!songs.some((s) => s.id === event.songId && s.artistId === ME_ID) || !(Number(text) >= 1))
    )
      return false;
    if (
      event.action === "application" ||
      event.action === "invitation" ||
      event.action === "accept"
    ) {
      if (!songs.some((s) => s.id === event.songId && s.artistId === ME_ID)) return false;
      if (event.action === "invitation" && (!to || to === uid)) return false;
      if (event.action === "accept") {
        const request = social.messages.find((m) => m.id === event.requestId);
        if (!request || request.from === uid || duels.some((d) => d.id === event.requestId))
          return false;
        if (request.arena?.action !== "application" && request.arena?.action !== "invitation")
          return false;
        if (request.arena.action === "invitation" && request.to !== uid) return false;
      }
    }
    arenaBusy.current = true;
    const charged = event.action === "juez-entry";
    if (charged && !spend(JUEZ_UPLOAD_COST, "Publicación en Juez", `juez-charge:${uid}:${Date.now()}`)) { arenaBusy.current = false; return false; }
    try {
      const key =
        event.action === "vote"
          ? `${event.requestId}:${uid}`
          : event.action === "accept"
            ? `accept:${event.requestId}`
            : event.action === "liga-entry"
              ? `liga:${event.season}:${uid}`
            : event.action === "juez-like" || event.action === "juez-comment"
              ? `${event.action}:${event.songId}:${uid}`
              : crypto.randomUUID();
      const id = await arenaEventId(key);
      const owner = board.entries.find((e) => e.songId === event.songId)?.uid;
      const clanId = social.profiles.find((p) => p.id === owner)?.clanId;
      const payload: ArenaEvent = { ...event, ...(charged ? { cost: JUEZ_UPLOAD_COST } : {}), ...(event.action === "juez-like" && clanId ? { clanId, memberIds: social.profiles.filter((p) => p.clanId === clanId).map((p) => p.id) } : {}) };
      const saved = await createArenaEvent({
        id,
        kind: "arena",
        arena: payload,
        from: uid,
        to,
        text: text.trim().slice(0, 300),
        time: nowLabel(),
        createdAt: Date.now(),
      });
      if (userRef.current?.uid !== uid) return false;
      setSocial((prev) => ({ ...prev, messages: [...prev.messages, saved] }));
      if (event.action === "vote") {
        earn(DUEL_VOTE_REWARD, "Voto guardado", `vote:${event.requestId}:${uid}`);
      } else if (event.action === "juez-like") toast("+2 💚 · Like enviado");
      else if (event.action === "juez-comment") toast("+2 💚 · Comentario enviado");
      else if (event.action === "juez-inject") toast(`${text} 💚 inyectados a tu tema`);
      else if (event.action === "juez-entry") toast("Tema inscrito en Juez por juez");
      else if (event.action === "liga-entry") toast("Tema inscrito en la Liga", "success");
      else if (event.action === "juez-remove") toast("Tema retirado de Juez; sigue publicado en Arena", "info");
      else toast(event.action === "accept" ? "Duelo iniciado · 24 horas" : "Postulación enviada");
      return true;
    } catch {
      if (charged && userRef.current?.uid === uid) earn(JUEZ_UPLOAD_COST, "Devolución", `juez-refund:${uid}:${Date.now()}`);
      toast("No se pudo guardar; actualiza e inténtalo otra vez", "error");
      return false;
    } finally {
      arenaBusy.current = false;
    }
  };
  const voteDuel = (duelId: string, side: "a" | "b") => {
    void sendArena({ action: "vote", requestId: duelId, side });
  };

  const memberCount = (c: Clan) => c.memberIds.length + c.extraMembers;

  const joinClan = useCallback(
    (clanId: string) => {
      if (!requireNetwork()) return;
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
    if (!requireNetwork()) return;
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
      if (!requireNetwork()) return;
      const id = `clan-${Date.now()}`;
      const uid = userRef.current?.uid;
      if (CLOUD_ENABLED && uid) {
        const clan: Clan = {
          ...data,
          id,
          points: 0,
          rank: 0,
          memberIds: [],
          extraMembers: 0,
          weeklyWins: 0,
        };
        void saveSharedClan(clan, uid)
          .then(() => {
            setSocial((prev) => ({ ...prev, clans: [...prev.clans, clan] }));
            setMyClanId(id);
            toast(`Clan "${data.name}" creado`);
          })
          .catch(() => toast("No se pudo crear el clan", "error"));
        return;
      }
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
    async (post: Omit<CollabPost, "id" | "authorId" | "time" | "replies">) => {
      if (!requireNetwork()) return false;
      if (!post.text.trim()) return false;
      const uid = userRef.current?.uid;
      if (CLOUD_ENABLED && (!uid || socialReady !== uid)) {
        toast("Conecta las tablas sociales para publicar", "error");
        return false;
      }
      const p = {
        ...post,
        id: `p${Date.now()}`,
        authorId: uid ?? ME_ID,
        time: "ahora",
        replies: 0,
      };
      try {
        if (uid && CLOUD_ENABLED) {
          await saveSharedCollab(p, uid);
          setSocial((prev) => ({ ...prev, collabs: [p, ...prev.collabs] }));
        } else setCollabs((prev) => [p, ...prev]);
        toast("Publicación enviada");
        return true;
      } catch {
        toast("No se pudo enviar; tu descripción sigue aquí", "error");
        return false;
      }
    },
    [toast, socialReady],
  );

  const sendMessage = useCallback(
    async (chatId: string, text: string) => {
      if (!requireNetwork()) return false;
      if (!text.trim()) return false;
      const chat = chats.find((c) => c.id === chatId);
      if (!chat) return false;
      if (chat.kind === "direct" && (!safetyReady || !canContact(interactionBlocked, chat.artistId))) {
        toast("Este usuario está bloqueado o aún se están cargando tus bloqueos", "error");
        return false;
      }
      if (chat.kind === "clan" && chat.clanId !== myClanId) {
        toast("Debes pertenecer al clan para enviar mensajes", "error");
        return false;
      }
      const uid = userRef.current?.uid;
      const msg = {
        id: `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
        from: "me",
        text: text.trim(),
        time: nowLabel(),
      };
      const append = () =>
        setChats((cs) =>
          cs.map((c) =>
            c.id === chatId && !c.messages.some((m) => m.id === msg.id)
              ? { ...c, messages: [...c.messages, msg] }
              : c,
          ),
        );
      if (!CLOUD_ENABLED) {
        append();
        return true;
      }
      if (!uid) return false;
      const shared = {
        ...msg,
        from: uid,
        to: chat.artistId ?? "",
        kind: chat.kind,
        ...(chat.kind === "clan" && chat.clanId ? { clanId: chat.clanId } : {}),
        createdAt: Date.now(),
      };
      try {
        await saveSharedMessage(shared);
        if (userRef.current?.uid !== uid) return false;
        append();
        setSocial((prev) => ({
          ...prev,
          messages: [...prev.messages.filter((m) => m.id !== shared.id), shared],
        }));
        return true;
      } catch {
        toast("No se pudo enviar el mensaje; inténtalo de nuevo", "error");
        return false;
      }
    },
    [chats, toast, myClanId, interactionBlocked, safetyReady],
  );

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
      if (!safetyReady || !canContact(interactionBlocked, artistId)) return `dm-${artistId}`;
      const existing = chats.find((c) => c.kind === "direct" && c.artistId === artistId);
      if (existing) return existing.id;
      const id = `dm-${artistId}`;
      setChats((cs) => [
        {
          id,
          kind: "direct",
          artistId,
          unread: 0,
          messages: [],
        },
        ...cs,
      ]);
      return id;
    },
    [chats, safetyReady, interactionBlocked],
  );

  const recordProfileStat = useCallback(
    (stat: Exclude<WeeklyStat, "plays">, artistUid: string) => {
      const uid = userRef.current?.uid ?? null;
      if (!hasConnection() || offlineSessionRef.current || !uid || !CLOUD_ENABLED || socialReady !== uid || !canCountPlay(uid, artistUid)) return;
      void saveWeeklyStat(uid, stat, artistUid)
        .then((saved) => {
          if (userRef.current?.uid !== uid) return;
          setSocial((prev) => ({ ...prev, likes: [...prev.likes.filter((l) => l.id !== uid), saved] }));
        })
        .catch(() => undefined);
    },
    [socialReady],
  );
  const toggleFollow = useCallback(
    async (artistId: string) => {
      if (!requireNetwork()) return;
      if (artistId === ME_ID || artistId === user?.uid || followingBusy.current || blockBusy.current || !safetyReady || !canContact(interactionBlocked, artistId)) return;
      const next = new Set(safeFollowing);
      if (next.has(artistId)) next.delete(artistId);
      else next.add(artistId);
      const added = next.has(artistId);
      if (!CLOUD_ENABLED) {
        setFollowing(next);
        if (added) window.__lovableEvents?.track?.("project.follow_added", {});
        return;
      }
      const reset = social.profiles.find((p) => p.id === artistId)?.followResetTokens?.[user?.uid ?? ""];
      const acknowledgements = reset && added ? { ...followAcknowledgements, [artistId]: reset } : followAcknowledgements;
      const rawProfile = publicProfile(next);
      const p = rawProfile ? { ...rawProfile, followAcknowledgements: acknowledgements } : null;
      if (!p || socialReady !== p.id) {
        toast("No se pudo conectar seguidores", "error");
        return;
      }
      followingBusy.current = true;
      try {
        await savePublicProfile(p);
        setFollowing(next);
        setFollowAcknowledgements(acknowledgements);
        if (added) {
          window.__lovableEvents?.track?.("project.follow_added", {});
          recordProfileStat("follows", artistId);
        }
        setSocial((prev) => ({
          ...prev,
          profiles: [...prev.profiles.filter((a) => a.id !== p.id), p],
        }));
      } catch {
        toast("No se pudo guardar el seguimiento", "error");
      } finally {
        followingBusy.current = false;
      }
    },
    [safeFollowing, publicProfile, socialReady, user?.uid, toast, recordProfileStat, safetyReady, interactionBlocked, social.profiles, followAcknowledgements],
  );
  const followers = registeredArtists.filter((a) => user && a.following.includes(user.uid));
  const recordPlay = useCallback(
    (songId: string) => {
      const uid = userRef.current?.uid ?? null;
      const target = song(songId);
      if (
        !hasConnection() ||
        offlineSessionRef.current ||
        !uid ||
        !target ||
        !CLOUD_ENABLED ||
        socialReady !== uid ||
        !canCountPlay(uid, target.artistId === ME_ID ? uid : target.artistId) ||
        isSongArtist(target, ME_ID) || isSongArtist(target, uid)
      )
        return;
      const authors = songArtistIds(target).map((id) => id === ME_ID ? uid : id);
      void saveSharedPlay(uid, songId, authors)
        .then((saved) => {
          if (userRef.current?.uid !== uid) return;
          setSocial((prev) => ({
            ...prev,
            likes: [...prev.likes.filter((l) => l.id !== uid), saved],
          }));
        })
        .catch(() => toast("No se pudo guardar la reproducción", "error"));
    },
    [song, socialReady, toast],
  );
  const weekStats = (weeksAgo = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - 7 * weeksAgo);
    return user ? artistWeekStats(user.uid, weekKey(d), social.likes) : { plays: 0, visits: 0, taps: 0, follows: 0 };
  };
  const analytics = () => {
    if (!user) return { daily: artistDailyPlays("", [], new Date()), listeners: [] };
    const mine = songs.filter((s) => isSongArtist(s, ME_ID) || isSongArtist(s, user.uid)).map((s) => s.id);
    return {
      daily: artistDailyPlays(user.uid, social.likes, new Date()),
      listeners: songListeners(user.uid, mine, social.likes),
    };
  };
  const scoredClans = clans.map((c) => ({ ...c, points: clanLikes(c.memberIds, songs) }));

  const offlineCopy = useRef<OfflineSnapshot | null>(null);
  useEffect(() => {
    offlineCopy.current = null;
    if (!CLOUD_ENABLED || !networkReady || !hasConnection() || tracksLoading || !user || profileReady !== user.uid || socialReady !== user.uid || economyAccount !== user.uid || !safetyReady) return;
    offlineCopy.current = {
      version: 1, user: { uid: user.uid, name: user.name }, profile, songs, social, media: myMedia,
      blocked: [...blocked], krones, verified,
    };
  }, [networkReady, tracksLoading, user, profileReady, socialReady, economyAccount, safetyReady, profile, songs, social, myMedia, blocked, krones, verified]);
  // Stable interval: frequent presence refreshes must not indefinitely postpone the local copy.
  useEffect(() => {
    const timer = setInterval(() => {
      const copy = offlineCopy.current;
      if (copy && hasConnection() && !offlineSessionRef.current && userRef.current?.uid === copy.user.uid) writeOfflineSnapshot(copy);
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  const value: KronaState = {
    requireNetwork,
    blocked,
    interactionBlocked,
    safetyReady,
    toggleBlock,
    krones,
    earn,
    rewardExternalListen,
    spend,
    artists: CLOUD_ENABLED
      ? [artist(ME_ID), ...registeredArtists.filter((a) => a.id !== ME_ID)]
      : ARTISTS,
    artist,
    songs,
    song,
    liked,
    toggleLike,
    recordPlay,
    listeningHistory: user && socialReady === user.uid ? social.likes.find((entry) => entry.id === user.uid) ?? null : null,
    addSong,
    removeSong,
    boostSong,
    uploadImage,
    comments: visibleComments,
    addComment,
    duelVotes: duels.reduce<Record<string, "a" | "b">>((votes, d) => {
      const choice = user ? d.voters[user.uid] : undefined;
      if (choice) votes[d.id] = choice;
      return votes;
    }, {}),
    voteDuel,
    duels,
    arenaMessages: social.messages.filter((m) => m.kind === "arena"),
    sendArena,
    clans: scoredClans,
    myClanId,
    joinClan,
    leaveClan,
    createClan,
    collabs,
    addCollab,
    chats: chats.filter((c) => c.kind !== "direct" || !interactionBlocked.has(c.artistId ?? "")).map((c) => ({ ...c, messages: c.messages.filter((m) => !interactionBlocked.has(m.from)) })),
    typing,
    sendMessage,
    markRead,
    openDirectChat,
    deleteChat,
    following: safeFollowing,
    toggleFollow,
    followers,
    recordProfileStat,
    weekStats,
    analytics,
    socialError,
    socialLoading: Boolean(CLOUD_ENABLED && user && socialReady !== user.uid && !socialError),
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
    rewardAdsReady: Boolean(user && rewardAdsAccount === user.uid),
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
  const { song, profile, toast, recordPlay } = useKrona();
  const online = useConnection();
  const canPlay = (id: string | null) => {
    const target = id ? song(id) : undefined;
    const url = target?.audioUrl ?? target?.videoUrl;
    if (hasConnection() || !url || /^(?:blob:|data:)/.test(url)) return true;
    toast("No se puede reproducir este tema sin conexión", "info");
    return false;
  };
  const recordPlayRef = useRef(recordPlay);
  recordPlayRef.current = recordPlay;
  const countedPlay = useRef(false);
  const [songId, setSongId] = useState<string | null>(null);
  useEffect(() => {
    countedPlay.current = false;
  }, [songId]);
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
  const isDemo = current?.mode === "Demo (Feedback)";
  const offset = current && mode === "snippet" && !isDemo ? current.snippetStart : 0;
  const duration = current
    ? isDemo
      ? Math.min(DEMO_SECONDS, fullLength)
      : mode === "snippet"
        ? Math.max(1, Math.min(SNIPPET_SECONDS, fullLength - offset))
        : fullLength
    : 0;

  useEffect(() => {
    if (!online && src && !/^(?:blob:|data:)/.test(src)) {
      audio.current?.pause();
      setPlaying(false);
    }
  }, [online, src]);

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
      if (!el.paused && pos > 0 && !countedPlay.current && songId) {
        countedPlay.current = true;
        recordPlayRef.current(songId);
      }
      if (pos >= durationRef.current) {
        el.pause();
        setPlaying(false);
        setPosition(0);
        startAt();
        countedPlay.current = false;
        return;
      }
      setPosition(Math.max(0, pos));
    };
    const onEnded = () => {
      setPlaying(false);
      setPosition(0);
      startAt();
      countedPlay.current = false;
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
      if (!canPlay(id)) return;
      if (id === songId && m === mode) {
        setPlaying((p) => !p);
        return;
      }
      setSongId(id);
      setModeState(m);
      setPosition(0);
      setPlaying(true);
    },
    [songId, mode, song, toast],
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
    toggle: () => { if (!playing && !canPlay(songId)) return; setPlaying((p) => !p); },
    setMode: (m) => {
      if (!canPlay(songId)) return;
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
