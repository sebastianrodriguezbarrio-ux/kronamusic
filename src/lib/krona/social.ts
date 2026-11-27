import { APPWRITE_CONFIG, getAppwrite } from "@/lib/appwrite";
import type { Models } from "appwrite";
import type { Artist, Clan, CollabPost } from "./data";
import { bumpDaily, bumpWeekly, dayKey, weekKey, type ListenerMetrics, type WeeklyStat } from "./rules";
import type { ArenaEvent } from "./arena";

export interface PublicProfile extends Artist {
  blockedUsers?: string[];
  followResetTokens?: Record<string, string>;
  followAcknowledgements?: Record<string, string>;
  following: string[];
  bio: string;
  streak: number;
  links?: Partial<Record<"spotify" | "instagram" | "tiktok" | "youtube" | "bandlab", string>>;
  lastSeen?: number;
}
export interface SocialSnapshot {
  profiles: PublicProfile[];
  clans: Clan[];
  collabs: CollabPost[];
  likes: ListenerMetrics[];
  messages: SharedMessage[];
}
export interface SharedMessage {
  id: string;
  kind?: "direct" | "clan" | "comment" | "arena";
  arena?: ArenaEvent;
  clanId?: string;
  songId?: string;
  tags?: string[];
  from: string;
  to: string;
  text: string;
  time: string;
  createdAt: number;
}

// Each table has one required string column, payload. Never store email/session data here.
export const SOCIAL_TABLES = {
  profiles: "6b0783730013d763f4b9",
  clans: "6b0784d70036540c5c44",
  collabs: "6b078467003b8be3addc",
  likes: "6b0785350006e2a2e0e6",
  messages: "6b0786f7003d656bec00",
} as const;
type Table = (typeof SOCIAL_TABLES)[keyof typeof SOCIAL_TABLES];

async function readRows<T>(tableId: Table): Promise<T[]> {
  const h = await getAppwrite();
  const result: T[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: Models.RowList<Models.Row & { payload: string }> = await h.tablesDB.listRows<
      Models.Row & { payload: string }
    >({
      databaseId: APPWRITE_CONFIG.databaseId,
      tableId,
      queries: [
        h.Query.limit(100),
        h.Query.orderAsc("$id"),
        ...(cursor ? [h.Query.cursorAfter(cursor)] : []),
      ],
    });
    for (const row of page.rows) {
      if (typeof row["payload"] !== "string") continue;
      try {
        const value = JSON.parse(row["payload"]) as Record<string, unknown>;
        const arenaRow = tableId === SOCIAL_TABLES.messages && value["kind"] === "arena";
        const owner = row.$permissions
          .map(
            (p) => p.match(arenaRow ? /^read\("user:([^"\)]+)/ : /^update\("user:([^"\)]+)/)?.[1],
          )
          .find(Boolean);
        if (!owner) continue;
        value["id"] = row.$id;
        if (tableId === SOCIAL_TABLES.profiles || tableId === SOCIAL_TABLES.likes) {
          if (row.$id !== owner) continue;
        }
        if (tableId === SOCIAL_TABLES.collabs) value["authorId"] = owner;
        if (tableId === SOCIAL_TABLES.messages) {
          value["from"] = owner;
          value["createdAt"] = Date.parse(row.$createdAt);
        }
        result.push(value as T);
      } catch {
        /* Ignore malformed rows. */
      }
    }
    const last = page.rows.at(-1);
    if (page.rows.length < 100 || !last) break;
    cursor = last.$id;
  }
  return result;
}

export async function loadSocial(): Promise<SocialSnapshot> {
  const [profiles, clans, collabs, likes, messages] = await Promise.all([
    readRows<PublicProfile>(SOCIAL_TABLES.profiles),
    readRows<Clan>(SOCIAL_TABLES.clans),
    // A missing collabs table must not take the rest of the community offline.
    readRows<CollabPost>(SOCIAL_TABLES.collabs).catch(() => [] as CollabPost[]),
    readRows<ListenerMetrics>(SOCIAL_TABLES.likes),
    readRows<SharedMessage>(SOCIAL_TABLES.messages),
  ]);
  return { profiles, clans, collabs: collabs.reverse(), likes, messages };
}

async function writeRow(
  tableId: Table,
  rowId: string,
  payload: unknown,
  uid: string,
  readers?: string[],
) {
  const h = await getAppwrite();
  const permissions = [
    ...(readers
      ? readers.map((id) => h.Permission.read(h.Role.user(id)))
      : [h.Permission.read(h.Role.users())]),
    h.Permission.update(h.Role.user(uid)),
    h.Permission.delete(h.Role.user(uid)),
  ];
  const args = {
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId,
    rowId,
    data: { payload: JSON.stringify(payload) },
  };
  try {
    await h.tablesDB.updateRow(args);
  } catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
    await h.tablesDB.createRow({ ...args, permissions });
  }
}

const profileWrites = new Map<string, Promise<void>>();
export function savePublicProfile(p: PublicProfile): Promise<void> {
  const task = (profileWrites.get(p.id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => writeRow(SOCIAL_TABLES.profiles, p.id, p, p.id));
  profileWrites.set(p.id, task);
  void task.finally(() => {
    if (profileWrites.get(p.id) === task) profileWrites.delete(p.id);
  }).catch(() => undefined);
  return task;
}
export const saveSharedClan = (c: Clan, uid: string) => writeRow(SOCIAL_TABLES.clans, c.id, c, uid);
export const saveSharedCollab = (p: CollabPost, uid: string) =>
  writeRow(SOCIAL_TABLES.collabs, p.id, p, uid);
// Serialize each account's writes and read the saved row so likes never erase plays (or vice versa).
const metricsWrites = new Map<string, Promise<ListenerMetrics>>();
function updateMetrics(uid: string, update: (current: ListenerMetrics) => ListenerMetrics) {
  const previous = metricsWrites.get(uid);
  const task = (previous ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const h = await getAppwrite();
      let current: ListenerMetrics = { id: uid, songIds: [], plays: {} };
      try {
        const row = await h.tablesDB.getRow({
          databaseId: APPWRITE_CONFIG.databaseId,
          tableId: SOCIAL_TABLES.likes,
          rowId: uid,
        });
        const parsed = JSON.parse(String(row["payload"])) as ListenerMetrics;
        current = {
          id: uid,
          songIds: Array.isArray(parsed.songIds) ? parsed.songIds : [],
          plays: parsed.plays ?? {},
          ...(parsed.weekly && typeof parsed.weekly === "object" ? { weekly: parsed.weekly } : {}),
          ...(parsed.daily && typeof parsed.daily === "object" ? { daily: parsed.daily } : {}),
        };
      } catch (error) {
        if ((error as { code?: number }).code !== 404) throw error;
      }
      const next = update(current);
      await writeRow(SOCIAL_TABLES.likes, uid, next, uid);
      return next;
    });
  metricsWrites.set(uid, task);
  void task
    .finally(() => {
      if (metricsWrites.get(uid) === task) metricsWrites.delete(uid);
    })
    .catch(() => undefined);
  return task;
}
export const saveSharedLikes = (uid: string, songIds: string[]) =>
  updateMetrics(uid, (current) => ({ ...current, songIds }));
export const saveWeeklyStat = (uid: string, stat: WeeklyStat, artistUid: string) =>
  updateMetrics(uid, (current) => bumpWeekly(current, weekKey(new Date()), stat, artistUid));
export const saveSharedPlay = (uid: string, songId: string, artistUid?: string | readonly string[]) =>
  updateMetrics(uid, (c) => {
    const authors = [...new Set(typeof artistUid === "string" ? [artistUid] : artistUid ?? [])];
    if (authors.includes(uid)) return c;
    const now = new Date();
    const current = authors.reduce((m, id) => bumpDaily(bumpWeekly(m, weekKey(now), "plays", id), dayKey(now), id), c);
    const previous = current.plays?.[songId] ?? 0;
    return {
      ...current,
      plays: {
        ...current.plays,
        [songId]: (Number.isSafeInteger(previous) && previous > 0 ? previous : 0) + 1,
      },
    };
  });
// Appwrite only lets a browser grant read to itself or all users, so DMs are readable by signed-in
// users and the app shows each person only the chats they take part in.
export const saveSharedMessage = (m: SharedMessage) =>
  writeRow(SOCIAL_TABLES.messages, m.id, m, m.from);

export async function createArenaEvent(m: SharedMessage): Promise<SharedMessage> {
  const h = await getAppwrite();
  const row = await h.tablesDB.createRow({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: SOCIAL_TABLES.messages,
    rowId: m.id,
    data: { payload: JSON.stringify(m) },
    permissions: [h.Permission.read(h.Role.users()), h.Permission.read(h.Role.user(m.from))],
  });
  return { ...m, createdAt: Date.parse(row.$createdAt) };
}
