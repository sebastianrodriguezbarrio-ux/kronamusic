// Business rules for KRONA. Keep these pure so they can be tested.

export const GENRES = ["Trap", "Reggaetón", "R&B", "Rap", "Drill"] as const;
export type Genre = (typeof GENRES)[number];

export const DUEL_VOTE_REWARD = 5;
export const JUEZ_UPLOAD_COST = 2_000;
export const JUEZ_OWNER_LIKE_REWARD = 10;
export const WEEKLY_CLAN_MEMBER_REWARD = 5_000;

export interface ClanLikeEvent {
  id: string;
  from: string;
  createdAt: number;
  kind?: string;
  arena?: { action: string; songId?: string; clanId?: string; memberIds?: string[] };
}

/** Closed UTC Monday–Sunday weeks only; stable tie-break by clan id. */
export function clanWeekKey(timestamp: number): string {
  const d = new Date(timestamp);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function weeklyClanWinners(events: readonly ClanLikeEvent[], now: number) {
  const weeks = new Map<string, Map<string, { clanId: string; points: number; memberIds: string[] }>>();
  const seen = new Set<string>();
  for (const m of [...events].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    const e = m.arena;
    if (m.kind !== "arena" || !e || !["clan-like", "juez-like"].includes(e.action) || !e.songId || !e.clanId || !e.memberIds?.length) continue;
    const week = clanWeekKey(m.createdAt);
    if (week >= clanWeekKey(now)) continue;
    const key = `${m.from}:${e.songId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const clans = weeks.get(week) ?? new Map();
    const previous = clans.get(e.clanId);
    clans.set(e.clanId, { clanId: e.clanId, points: (previous?.points ?? 0) + 1, memberIds: [...new Set(e.memberIds)] });
    weeks.set(week, clans);
  }
  return [...weeks].map(([week, clans]) => {
    const winner = [...clans.values()].sort((a, b) => b.points - a.points || a.clanId.localeCompare(b.clanId))[0];
    return winner ? { week, ...winner } : null;
  }).filter((w) => w !== null);
}

export interface EconomyReceipt { id: string; amount: number }
export interface EconomyLedger { balance: number; claimed: string[]; revision: number }

/** Reconciliation is idempotent across polling, removal, replacement and reloads. */
export function settleEconomy(ledger: EconomyLedger, receipts: readonly EconomyReceipt[]): EconomyLedger {
  const claimed = new Set(ledger.claimed);
  let balance = ledger.balance;
  for (const receipt of receipts) {
    if (claimed.has(receipt.id)) continue;
    claimed.add(receipt.id);
    balance += receipt.amount;
  }
  return { balance, claimed: [...claimed], revision: ledger.revision + (claimed.size > ledger.claimed.length ? 1 : 0) };
}
export const BOOST_COST = 100;
/** A promotion lasts this long; after it the song can be promoted again. */
export const BOOST_COOLDOWN_MS = 5 * 60 * 60 * 1000;

/** Milliseconds until a song can be promoted again (0 = available now). */
export function boostWaitMs(boostedAt: number | undefined, now: number): number {
  if (!boostedAt) return 0;
  return Math.max(0, boostedAt + BOOST_COOLDOWN_MS - now);
}

/** Feed order: active promotions first (newest promotion on top), then newest uploads. */
export function sortFeed<
  T extends { boostedAt?: number | undefined; createdAt?: number | undefined },
>(items: T[], now: number): T[] {
  const active = (x: T) => (x.boostedAt && boostWaitMs(x.boostedAt, now) > 0 ? x.boostedAt : 0);
  return items
    .map((x, i) => ({ x, i }))
    .sort((a, b) => {
      const d = active(b.x) - active(a.x);
      if (d) return d;
      const c = (b.x.createdAt ?? 0) - (a.x.createdAt ?? 0);
      return c || a.i - b.i;
    })
    .map((e) => e.x);
}
export const CLAN_MAX_MEMBERS = 8;
export const SNIPPET_SECONDS = 60;
export const DEMO_SECONDS = 30;
export const DUEL_DURATION_MS = 24 * 60 * 60 * 1000;
/** Krones a listener earns for opening a song's full version on its external platform. */
export const EXTERNAL_LISTEN_REWARD = 25;
/** Max Krones per day from external listens (anti-farming). */
export const EXTERNAL_LISTEN_DAILY_CAP = 150;

/** Reward for an external listen: once per song, capped per day. */
export function externalListenReward(
  songId: string,
  rewardedSongs: ReadonlySet<string>,
  earnedToday: number,
): number {
  if (rewardedSongs.has(songId)) return 0;
  return Math.max(0, Math.min(EXTERNAL_LISTEN_REWARD, EXTERNAL_LISTEN_DAILY_CAP - earnedToday));
}
export const STARTING_KRONES = 450;

export function rewardDuelVote(balance: number): number {
  return balance + DUEL_VOTE_REWARD;
}

export function spendKrones(
  balance: number,
  cost: number,
): { ok: true; balance: number } | { ok: false; balance: number } {
  if (cost <= 0 || balance < cost) return { ok: false, balance };
  return { ok: true, balance: balance - cost };
}

export function canJoinClan(memberCount: number): boolean {
  return memberCount < CLAN_MAX_MEMBERS;
}

export type UploadMode = "Lanzamiento" | "Demo (Feedback)" | "Reto / Batalla";

export interface UploadDraft {
  /** True once the audio (or video, for Verified) file is chosen. */
  hasAudio: boolean;
  media?: "audio" | "video";
  title: string;
  genre: Genre | null;
  mode: UploadMode;
  boost: boolean;
}

export function validateUpload(draft: UploadDraft, balance: number, verified = false): string[] {
  const errors: string[] = [];
  const isVideo = draft.media === "video";
  if (isVideo && !verified) errors.push("Subir video es exclusivo de Verificado");
  if (!draft.hasAudio)
    errors.push(isVideo ? "Selecciona un archivo de video" : "Selecciona un archivo de audio");
  if (draft.title.trim().length === 0) errors.push("Ponle un título a tu tema");
  if (!draft.genre) errors.push("Elige el género musical");
  if (draft.boost && balance < BOOST_COST)
    errors.push("No tienes Krones suficientes para impulsar");
  return errors;
}

export function clampSnippetStart(start: number, duration: number): number {
  const max = Math.max(0, duration - SNIPPET_SECONDS);
  return Math.min(Math.max(0, start), max);
}

/* ---------------- Verificado (plan de pago) ---------------- */

export const VERIFIED_MONTHLY_KRONES = 50_000;
export const VERIFIED_PRICE_LABEL = "US$1";

/** Month key like "2026-11" used to grant the monthly Verified Krones once. */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function dayKey(date: Date): string {
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Krones granted when Verified becomes active: VERIFIED_MONTHLY_KRONES once per calendar month. */
export function verifiedGrant(lastGrantMonth: string | null, now: Date): number {
  return lastGrantMonth === monthKey(now) ? 0 : VERIFIED_MONTHLY_KRONES;
}

/* ---------------- Subidas ---------------- */

export const FREE_DAILY_UPLOADS = 3;

export interface UploadQuota {
  day: string;
  used: number;
  /** Extra uploads unlocked today by watching an ad. */
  extra: number;
}

export function rollQuota(q: UploadQuota, today: string): UploadQuota {
  return q.day === today ? q : { day: today, used: 0, extra: 0 };
}

/** Verified uploads without limit; free users get 3 per day plus any unlocked by ads. */
export function canUpload(q: UploadQuota, verified: boolean): boolean {
  return verified || q.used < FREE_DAILY_UPLOADS + q.extra;
}

export function uploadsLeft(q: UploadQuota, verified: boolean): number {
  if (verified) return Infinity;
  return Math.max(0, FREE_DAILY_UPLOADS + q.extra - q.used);
}

/** Video uploads are exclusive to Verified. */
export function canUploadVideo(verified: boolean): boolean {
  return verified;
}

/* ---------------- Anuncios ---------------- */

export const AD_REWARD_KRONES = 100;
export const AD_REWARD_DAILY_LIMIT = 5;
export const AD_REWARD_WINDOW_MS = 24 * 60 * 60 * 1000;
export const AD_REWARD_COOLDOWN_MS = 60_000;
export const TAB_SWITCHES_PER_AD = 15;
/** Gaps (in items) between in-scroll ads; cycles so ads land every 8 to 10 items. */
export const AD_GAPS = [8, 10, 9] as const;

export function showsAds(verified: boolean): boolean {
  return !verified;
}

export interface RewardAdState {
  day: string;
  count: number;
  lastAt: number | null;
  windowStartedAt?: number | null;
}

export function rollRewardAds(s: RewardAdState, now: number): RewardAdState {
  const start = s.windowStartedAt ?? s.lastAt;
  if (start !== null && now - start >= AD_REWARD_WINDOW_MS) {
    return { day: dayKey(new Date(now)), count: 0, lastAt: null, windowStartedAt: null };
  }
  return s;
}

export function consumeRewardAd(s: RewardAdState, now: number): RewardAdState | null {
  const current = rollRewardAds(s, now);
  if (!checkRewardAd(current, now).ok) return null;
  return {
    ...current,
    count: current.count + 1,
    lastAt: now,
    windowStartedAt: current.windowStartedAt ?? current.lastAt ?? now,
  };
}

export type RewardAdCheck =
  { ok: true } | { ok: false; reason: "limit" } | { ok: false; reason: "cooldown"; waitMs: number };

export function checkRewardAd(s: RewardAdState, now: number): RewardAdCheck {
  s = rollRewardAds(s, now);
  if (s.count >= AD_REWARD_DAILY_LIMIT) return { ok: false, reason: "limit" };
  if (s.lastAt !== null && now - s.lastAt < AD_REWARD_COOLDOWN_MS) {
    return { ok: false, reason: "cooldown", waitMs: AD_REWARD_COOLDOWN_MS - (now - s.lastAt) };
  }
  return { ok: true };
}

/** Every 15th tab change shows an ad to free users. */
export function isTabAdDue(tabSwitches: number, verified: boolean): boolean {
  return showsAds(verified) && tabSwitches > 0 && tabSwitches % TAB_SWITCHES_PER_AD === 0;
}

export type WithAds<T> = { kind: "item"; item: T; index: number } | { kind: "ad"; slot: number };

/** Inserts an ad after every 8–10 items for free users; Verified sees none. */
export function interleaveAds<T>(items: readonly T[], verified: boolean): WithAds<T>[] {
  const out: WithAds<T>[] = [];
  let gapIdx = 0;
  let nextAdAfter: number = AD_GAPS[0];
  let slot = 0;
  items.forEach((item, index) => {
    out.push({ kind: "item", item, index });
    if (showsAds(verified) && index + 1 === nextAdAfter) {
      out.push({ kind: "ad", slot: slot++ });
      gapIdx = (gapIdx + 1) % AD_GAPS.length;
      nextAdAfter += AD_GAPS[gapIdx] ?? 9;
    }
  });
  return out;
}

/* ---------------- Enlaces multimedia (nube) ---------------- */

export type MediaKind = "image" | "audio" | "video";

/** Only public http(s) links are saved to the cloud; device files (blob:/data:) stay local. */
export function isPersistableUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Keeps a URL only when it can be saved to the cloud. */
export function persistableOrNull(url: string | null | undefined): string | null {
  return isPersistableUrl(url) ? url.trim() : null;
}

const KIND_BY_EXT: Record<string, MediaKind> = {
  jpg: "image",
  jpeg: "image",
  png: "image",
  webp: "image",
  gif: "image",
  avif: "image",
  svg: "image",
  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  aac: "audio",
  ogg: "audio",
  oga: "audio",
  flac: "audio",
  opus: "audio",
  mp4: "video",
  webm: "video",
  mov: "video",
  m4v: "video",
  ogv: "video",
};

/** Guesses photo/audio/video from the link's file extension; null when unknown. */
export function mediaKindFromUrl(url: string): MediaKind | null {
  if (!isPersistableUrl(url)) return null;
  const path = new URL(url.trim()).pathname.toLowerCase();
  const ext = path.includes(".") ? path.slice(path.lastIndexOf(".") + 1) : "";
  return KIND_BY_EXT[ext] ?? null;
}

/* ---------------- Logros ---------------- */

/** "hace 3 h" style label for how long a song has been published. */
export function publishedAgo(createdAt: number | undefined, now: number): string {
  if (!createdAt) return "publicado";
  const min = Math.max(0, Math.floor((now - createdAt) / 60_000));
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `hace ${d} ${d === 1 ? "día" : "días"}`;
  const m = Math.floor(d / 30);
  return `hace ${m} ${m === 1 ? "mes" : "meses"}`;
}

export interface Streak {
  day: string;
  count: number;
}

/** Daily login streak: same day keeps it, next day adds one, a missed day restarts at 1. */
export function nextStreak(prev: Streak | null, now: Date): Streak {
  const today = dayKey(now);
  if (!prev) return { day: today, count: 1 };
  if (prev.day === today) return prev;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return { day: today, count: prev.day === dayKey(y) ? prev.count + 1 : 1 };
}

export interface DuelWin {
  duelId: string;
  mine: string;
  rival: string;
  /** Winning margin in percentage points. */
  margin: number;
}

/** Duels my songs won, with the rival song and margin of victory. */
export function duelWins(
  duels: readonly { id: string; a: string; b: string; votesA: number; votesB: number }[],
  mySongIds: ReadonlySet<string>,
): DuelWin[] {
  const out: DuelWin[] = [];
  for (const d of duels) {
    const total = d.votesA + d.votesB;
    if (!total) continue;
    const mineIsA = mySongIds.has(d.a);
    const mineIsB = mySongIds.has(d.b);
    if (mineIsA === mineIsB) continue;
    const [mv, rv] = mineIsA ? [d.votesA, d.votesB] : [d.votesB, d.votesA];
    if (mv <= rv) continue;
    out.push({
      duelId: d.id,
      mine: mineIsA ? d.a : d.b,
      rival: mineIsA ? d.b : d.a,
      margin: Math.round(((mv - rv) / total) * 100),
    });
  }
  return out;
}

/** My 10 most played songs. */
export function topSongs<T extends { plays: number }>(songs: readonly T[], n = 10): T[] {
  return [...songs].sort((a, b) => b.plays - a.plays).slice(0, n);
}

/** Only current members contribute; each song and member is counted once. */
export interface SongCredit {
  artistId: string;
  collaborators?: readonly { id: string }[];
}

export function songArtistIds(song: SongCredit): string[] {
  return [...new Set([song.artistId, ...(song.collaborators ?? []).map((a) => a.id)].filter(Boolean))];
}

export function isSongArtist(song: SongCredit, artistId: string): boolean {
  return songArtistIds(song).includes(artistId);
}

export function collaborationErrors(choice: boolean | null | undefined, ids: readonly string[], ownerId: string, registeredIds: readonly string[]): string[] {
  if (choice !== true && choice !== false) return ["Indica si el lanzamiento es una colaboración: Sí o No"];
  if (!choice) return [];
  if (!ids.length) return ["Selecciona al menos un artista colaborador"];
  const registered = new Set(registeredIds);
  if (ids.some((id) => !registered.has(id) || id === ownerId) || new Set(ids).size !== ids.length)
    return ["Selecciona artistas registrados distintos, sin incluirte"];
  return [];
}

export function clanLikes(
  memberIds: readonly string[],
  songs: readonly (SongCredit & { id: string; likes: number })[],
): number {
  const members = new Set(memberIds);
  const counted = new Set<string>();
  return songs.reduce((sum, song) => {
    if (!songArtistIds(song).some((id) => members.has(id)) || counted.has(song.id)) return sum;
    counted.add(song.id);
    return sum + Math.max(0, song.likes);
  }, 0);
}

export interface ListenerMetrics {
  id: string;
  songIds: string[];
  plays?: Record<string, number>;
  /** Per-week counters keyed by week (Monday date), then by artist uid. */
  weekly?: Record<string, Partial<Record<WeeklyStat, Record<string, number>>>>;
  /** Plays per day (dayKey), then by artist uid; recent days only. */
  daily?: Record<string, Record<string, number>>;
}

type RecommendationTrack = {
  id: string; artistId: string; genre: Genre;
  collaborators?: { id: string }[];
  boostedAt?: number | undefined; createdAt?: number | undefined;
};

/** Rank existing songs from this listener's real plays, not other accounts' likes. */
export function recommendFeed<T extends RecommendationTrack>(
  candidates: T[], catalog: readonly RecommendationTrack[], listener: ListenerMetrics | null, now: number,
): T[] {
  const genres = new Map<Genre, number>();
  const artists = new Map<string, number>();
  for (const track of catalog) {
    const count = listener?.plays?.[track.id] ?? 0;
    if (!Number.isSafeInteger(count) || count <= 0) continue;
    const weight = Math.log2(1 + count);
    genres.set(track.genre, (genres.get(track.genre) ?? 0) + weight);
    const authors = songArtistIds(track);
    for (const id of authors) artists.set(id, (artists.get(id) ?? 0) + weight / authors.length);
  }
  const score = (track: T) => (genres.get(track.genre) ?? 0) +
    2 * Math.max(0, ...songArtistIds(track).map((id) => artists.get(id) ?? 0));
  return sortFeed(candidates, now)
    .map((track, index) => ({ track, index, score: score(track) }))
    .sort((a, b) => {
      const promotion = boostWaitMs(b.track.boostedAt, now) - boostWaitMs(a.track.boostedAt, now);
      return promotion || b.score - a.score || a.index - b.index;
    })
    .map(({ track }) => track);
}

/* ---------------- Estadísticas semanales (Verificado) ---------------- */
export type WeeklyStat = "plays" | "visits" | "taps" | "follows";
export const WEEKLY_STATS_KEEP = 4;

/** Week key: the Monday (local date) that starts the week, e.g. "2026-11-23". */
export function weekKey(date: Date): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}

/** Adds one to a listener's weekly counter for an artist, keeping only recent weeks. */
export function bumpWeekly(m: ListenerMetrics, week: string, stat: WeeklyStat, artistUid: string): ListenerMetrics {
  const weeks = { ...(m.weekly ?? {}) };
  const w = { ...(weeks[week] ?? {}) };
  const counts = { ...(w[stat] ?? {}) };
  if (stat === "follows" && counts[artistUid]) return m;
  const prev = counts[artistUid] ?? 0;
  counts[artistUid] = (Number.isSafeInteger(prev) && prev > 0 ? prev : 0) + 1;
  w[stat] = counts;
  weeks[week] = w;
  const kept = Object.keys(weeks).sort().slice(-WEEKLY_STATS_KEEP);
  return { ...m, weekly: Object.fromEntries(kept.map((k) => [k, weeks[k]!])) };
}

export const DAILY_STATS_KEEP = 30;

/** Adds one play to today's counter for an artist, keeping only recent days. */
export function bumpDaily(m: ListenerMetrics, day: string, artistUid: string): ListenerMetrics {
  const days = { ...(m.daily ?? {}) };
  const counts = { ...(days[day] ?? {}) };
  const prev = counts[artistUid] ?? 0;
  counts[artistUid] = (Number.isSafeInteger(prev) && prev > 0 ? prev : 0) + 1;
  days[day] = counts;
  const kept = Object.keys(days).sort().slice(-DAILY_STATS_KEEP);
  return { ...m, daily: Object.fromEntries(kept.map((k) => [k, days[k]!])) };
}

/** Plays per day for the last `n` days ending `now` (zeros included), oldest first. */
export function artistDailyPlays(artistUid: string, entries: readonly ListenerMetrics[], now: Date, n = 7) {
  const out: { day: string; plays: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const day = dayKey(d);
    let plays = 0;
    for (const e of entries) {
      if (e.id === artistUid) continue;
      const v = e.daily?.[day]?.[artistUid] ?? 0;
      if (Number.isSafeInteger(v) && v > 0) plays += v;
    }
    out.push({ day, plays });
  }
  return out;
}

/** Best and worst day of a series (first one wins ties). */
export function bestAndWorstDay(series: readonly { day: string; plays: number }[]) {
  if (!series.length) return null;
  let best = series[0]!, worst = series[0]!;
  for (const s of series) {
    if (s.plays > best.plays) best = s;
    if (s.plays < worst.plays) worst = s;
  }
  return { best, worst };
}

/** Who listened to an artist's songs and how many times, most plays first. */
export function songListeners(artistUid: string, songIds: readonly string[], entries: readonly ListenerMetrics[]) {
  const ids = new Set(songIds);
  return entries
    .filter((e) => e.id !== artistUid)
    .map((e) => ({
      id: e.id,
      plays: Object.entries(e.plays ?? {}).reduce(
        (n, [id, v]) => n + (ids.has(id) && Number.isSafeInteger(v) && v > 0 ? v : 0),
        0,
      ),
    }))
    .filter((x) => x.plays > 0)
    .sort((a, b) => b.plays - a.plays);
}

/** An artist's totals for one week from every listener's metrics (own activity excluded). */
export function artistWeekStats(artistUid: string, week: string, entries: readonly ListenerMetrics[]) {
  const total: Record<WeeklyStat, number> = { plays: 0, visits: 0, taps: 0, follows: 0 };
  for (const e of entries) {
    if (e.id === artistUid) continue;
    const w = e.weekly?.[week];
    if (!w) continue;
    for (const k of Object.keys(total) as WeeklyStat[]) {
      const n = w[k]?.[artistUid] ?? 0;
      if (Number.isSafeInteger(n) && n > 0) total[k] += k === "follows" ? 1 : n;
    }
  }
  return total;
}

export function canCountPlay(listenerUid: string | null, ownerId: string): boolean {
  return Boolean(listenerUid && listenerUid !== ownerId && !ownerId.startsWith("cloud:"));
}

export function songMetrics(songId: string, ownerUid: string, entries: readonly ListenerMetrics[], collaboratorIds: readonly string[] = []) {
  const authors = new Set([ownerUid, ...collaboratorIds]);
  return entries.reduce(
    (total, entry) => {
      const plays = entry.plays?.[songId] ?? 0;
      return {
        likes: total.likes + Number(entry.songIds.includes(songId)),
        plays:
          total.plays +
           (!authors.has(entry.id) && Number.isSafeInteger(plays) && plays > 0 ? plays : 0),
      };
    },
    { likes: 0, plays: 0 },
  );
}

export function rankArtists<T extends { id: string }>(
  artists: readonly T[],
  songs: readonly (SongCredit & { id: string; likes: number; plays: number })[],
): T[] {
  const totals = new Map(artists.map((a) => [a.id, clanLikes([a.id], songs)]));
  return [...artists].sort(
    (a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || a.id.localeCompare(b.id),
  );
}

// ---- Social links & presence ----
export type SocialPlatform = "spotify" | "instagram" | "tiktok" | "youtube" | "bandlab";
export const SOCIAL_PLATFORMS: { id: SocialPlatform; label: string; hosts: string[] }[] = [
  { id: "spotify", label: "Spotify", hosts: ["spotify.com", "spotify.link"] },
  { id: "instagram", label: "Instagram", hosts: ["instagram.com", "instagr.am"] },
  { id: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
  { id: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { id: "bandlab", label: "BandLab", hosts: ["bandlab.com"] },
];
/** Returns a safe https/http URL for a typed link, or null when it is empty or invalid. */
export function normalizeSocialUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}
/** Detects which app a link belongs to from its address. */
export function socialPlatformOf(url: string): SocialPlatform | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const found = SOCIAL_PLATFORMS.find((p) =>
    p.hosts.some((h) => host === h || host.endsWith(`.${h}`)),
  );
  return found?.id ?? null;
}
/** Valid saved links, each tagged with the app detected from its address (or its field). */
export function socialLinks(
  links: Partial<Record<SocialPlatform, string>> | undefined,
): { platform: SocialPlatform; label: string; url: string }[] {
  if (!links) return [];
  const out: { platform: SocialPlatform; label: string; url: string }[] = [];
  for (const p of SOCIAL_PLATFORMS) {
    const url = normalizeSocialUrl(links[p.id]);
    if (!url) continue;
    const platform = socialPlatformOf(url) ?? p.id;
    out.push({ platform, label: SOCIAL_PLATFORMS.find((x) => x.id === platform)!.label, url });
  }
  return out;
}
/** A person counts as online when their app reported activity in the last 2 minutes. */
export const ONLINE_WINDOW_MS = 2 * 60 * 1000;
export function isOnline(lastSeen: number | undefined, now: number): boolean {
  return typeof lastSeen === "number" && now - lastSeen >= -60_000 && now - lastSeen <= ONLINE_WINDOW_MS;
}

/* ---------------- Tienda de Krones ---------------- */

export interface KronesPack {
  id: string;
  name: string;
  krones: number;
  bonus: number;
  priceLabel: string;
  tag?: string;
}

export const KRONES_PACKS: readonly KronesPack[] = [
  { id: "chispa", name: "Chispa", krones: 1_000, bonus: 0, priceLabel: "US$0.99" },
  { id: "flow", name: "Flow", krones: 3_000, bonus: 300, priceLabel: "US$2.49" },
  { id: "corona", name: "Corona", krones: 7_500, bonus: 1_000, priceLabel: "US$4.99", tag: "Más popular" },
  { id: "leyenda", name: "Leyenda", krones: 20_000, bonus: 4_000, priceLabel: "US$9.99", tag: "Mejor valor" },
];

/** Total Krones a pack delivers: base plus bonus. */
export function packTotal(pack: KronesPack): number {
  return pack.krones + pack.bonus;
}

/** Flip to false once a real checkout (Google Play Billing or a payment link) is wired up. */
export const PURCHASES_SOON = true;
export const PURCHASES_SOON_MESSAGE = "Estamos completando los pasos legales para activar los pagos. Todavía no se cobra nada.";

/**
 * What happens when someone taps a combo. While purchases are not live nobody is
 * charged and no Krones are granted, so the UI can show the same notice everywhere.
 */
export function purchasePack(pack: KronesPack): { ok: boolean; message: string; krones: number } {
  if (PURCHASES_SOON) return { ok: false, message: PURCHASES_SOON_MESSAGE, krones: 0 };
  return { ok: true, message: `+${packTotal(pack)} Krones`, krones: packTotal(pack) };
}

/** Every like received, from anywhere in the app, pays the uploader this once per listener and song. */
export const GLOBAL_LIKE_REWARD = 25;

/** Likes are permanent: once given they cannot be removed. */
export function nextLikes(liked: ReadonlySet<string>, songId: string): Set<string> | null {
  if (liked.has(songId)) return null;
  return new Set([...liked, songId]);
}

/** Idempotent receipts for likes other listeners gave to the uploader's songs. */
export function globalLikeReceipts(
  likes: readonly ListenerMetrics[],
  ownerOf: (songId: string) => string | undefined,
  uid: string,
): EconomyReceipt[] {
  const out: EconomyReceipt[] = [];
  for (const l of likes) {
    if (l.id === uid) continue;
    for (const songId of l.songIds) {
      if (ownerOf(songId) === uid) out.push({ id: `glike:${songId}:${l.id}`, amount: GLOBAL_LIKE_REWARD });
    }
  }
  return out;
}

/** Liga: 31-day seasons from a fixed UTC epoch, 1,000 KRONES entry, section locked, only a new song. */
export const LIGA_ENTRY_COST = 1_000;
export const LIGA_SEASON_DAYS = 31;
export const LIGA_SECTIONS = ["single", "album", "featuring"] as const;
export type LigaSection = (typeof LIGA_SECTIONS)[number];
const LIGA_EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

export function ligaSeason(now: number): { index: number; start: number; end: number } {
  const index = Math.floor((now - LIGA_EPOCH) / (LIGA_SEASON_DAYS * DAY_MS));
  const start = LIGA_EPOCH + index * LIGA_SEASON_DAYS * DAY_MS;
  return { index, start, end: start + LIGA_SEASON_DAYS * DAY_MS };
}

export interface LigaEntry { season: number; section: LigaSection; enteredAt: number; songId?: string }

export function ligaEntryError(entry: LigaEntry | null, section: LigaSection, balance: number, now: number): string | null {
  const season = ligaSeason(now).index;
  if (entry && entry.season === season) {
    return entry.section === section ? "Ya estás inscrito en esta sección" : "Tu sección queda bloqueada hasta el final de la temporada";
  }
  if (balance < LIGA_ENTRY_COST) return `Necesitas ${LIGA_ENTRY_COST.toLocaleString("es")} KRONES para entrar`;
  return null;
}

/** Only one song, published after entering this season; existing tracks never qualify. */
export function ligaSongError(entry: LigaEntry | null, song: { createdAt?: number | undefined } | undefined, now: number): string | null {
  if (!entry || entry.season !== ligaSeason(now).index) return "Primero entra a una sección de la Liga";
  if (entry.songId) return "Ya tienes un tema en esta temporada";
  if (!song?.createdAt || song.createdAt < entry.enteredAt) return "Solo puedes inscribir un tema nuevo publicado después de entrar";
  return null;
}

/** Session flag: the upload opened right after paying the Liga entry returns to the Liga. */
export const LIGA_UPLOAD_FLAG = "krona_liga_upload";

export interface LigaBoardEntry { uid: string; songId: string; season: number; section: LigaSection; createdAt: number }
interface LigaEventLike { from: string; createdAt: number; arena?: { action: string; songId?: string; season?: number; section?: string } | undefined }

/** Public Liga entries: one per account and season, created inside that season's window. */
export function ligaEntries(events: readonly LigaEventLike[]): LigaBoardEntry[] {
  const out = new Map<string, LigaBoardEntry>();
  for (const e of [...events].sort((a, b) => a.createdAt - b.createdAt)) {
    const a = e.arena;
    if (a?.action !== "liga-entry" || !a.songId || !Number.isSafeInteger(a.season) || !LIGA_SECTIONS.includes(a.section as never)) continue;
    const season = Number(a.season);
    if (ligaSeason(e.createdAt).index !== season) continue;
    const key = `${season}:${e.from}`;
    if (!out.has(key)) out.set(key, { uid: e.from, songId: a.songId, season, section: a.section as LigaSection, createdAt: e.createdAt });
  }
  return [...out.values()];
}

/** Top of one section: most likes first, earlier entry wins ties. */
export function ligaStandings(entries: readonly LigaBoardEntry[], likesOf: (songId: string) => number, season: number, section: LigaSection) {
  return entries
    .filter((e) => e.season === season && e.section === section)
    .map((e) => ({ ...e, likes: likesOf(e.songId) }))
    .sort((a, b) => b.likes - a.likes || a.createdAt - b.createdAt);
}

/** #1 of every section for each season that had entries, newest season first (hall of fame). */
export function ligaChampions(entries: readonly LigaBoardEntry[], likesOf: (songId: string) => number) {
  const seasons = [...new Set(entries.map((e) => e.season))].sort((a, b) => b - a);
  return seasons.flatMap((season) =>
    LIGA_SECTIONS.flatMap((section) => {
      const top = ligaStandings(entries, likesOf, season, section)[0];
      return top ? [top] : [];
    }),
  );
}

/** Each section winner of a finished Liga season receives this prize once. */
export const LIGA_WINNER_PRIZE = 10_000;

/** Idempotent prize receipts for the account's section wins in seasons that already ended. */
export function ligaPrizeReceipts(entries: readonly LigaBoardEntry[], likesOf: (songId: string) => number, uid: string, now: number): EconomyReceipt[] {
  const current = ligaSeason(now).index;
  return ligaChampions(entries, likesOf)
    .filter((c) => c.season < current && c.uid === uid)
    .map((c) => ({ id: `liga-win:${c.season}:${c.section}`, amount: LIGA_WINNER_PRIZE }));
}
