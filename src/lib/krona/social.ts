import { APPWRITE_CONFIG, getAppwrite } from "@/lib/appwrite";
import type { Models } from "appwrite";
import type { Artist, Clan, CollabPost } from "./data";

export interface PublicProfile extends Artist {
  following: string[];
  bio: string;
  streak: number;
}
export interface SocialSnapshot {
  profiles: PublicProfile[];
  clans: Clan[];
  collabs: CollabPost[];
  likes: { id: string; songIds: string[] }[];
  messages: SharedMessage[];
}
export interface SharedMessage {
  id: string;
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
        const owner = row.$permissions
          .map((p) => p.match(/^update\("user:([^"\)]+)/)?.[1])
          .find(Boolean);
        if (!owner) continue;
        value["id"] = row.$id;
        if (tableId === SOCIAL_TABLES.profiles || tableId === SOCIAL_TABLES.likes) {
          if (row.$id !== owner) continue;
        }
        if (tableId === SOCIAL_TABLES.collabs) value["authorId"] = owner;
        if (tableId === SOCIAL_TABLES.messages) value["from"] = owner;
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
    readRows<{ id: string; songIds: string[] }>(SOCIAL_TABLES.likes),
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

export const savePublicProfile = (p: PublicProfile) =>
  writeRow(SOCIAL_TABLES.profiles, p.id, p, p.id);
export const saveSharedClan = (c: Clan, uid: string) => writeRow(SOCIAL_TABLES.clans, c.id, c, uid);
export const saveSharedCollab = (p: CollabPost, uid: string) =>
  writeRow(SOCIAL_TABLES.collabs, p.id, p, uid);
export const saveSharedLikes = (uid: string, songIds: string[]) =>
  writeRow(SOCIAL_TABLES.likes, uid, { id: uid, songIds }, uid);
// Appwrite only lets a browser grant read to itself or all users, so DMs are readable by signed-in
// users and the app shows each person only the chats they take part in.
export const saveSharedMessage = (m: SharedMessage) =>
  writeRow(SOCIAL_TABLES.messages, m.id, m, m.from);
