// Appwrite backend for KRONA (accounts, profile prefs, tracks table and covers bucket).
// These IDs are public identifiers; access is controlled by Appwrite permissions.
// The SDK is loaded lazily in the browser only, so server rendering never touches it.
import type { Account, Functions, Models, Storage, TablesDB } from "appwrite";
import { hasConnection, CONNECTION_REQUIRED } from "./krona/connectivity";

export const APPWRITE_CONFIG = {
  endpoint: "https://nyc.cloud.appwrite.io/v1",
  projectId: "6b04c74f00212a817ca4",
  databaseId: "6b04ce38002593a5f56a",
  tracksTableId: "6b04ce74001cc02b3b6c",
  coversBucketId: "6b04d2bf0010ed3becb0",
  /** Bucket for uploaded song files. Uses the covers bucket until a separate audios bucket exists. */
  audiosBucketId: "6b04d2bf0010ed3becb0",
  /** Function that decides every KRONES movement. Paste its ID here to turn the server on. */
  walletFunctionId: "krona-wallet",
};

/** False until a real database ID is set above; track calls are skipped meanwhile. */
export function isTracksConfigured() {
  return Boolean(APPWRITE_CONFIG.databaseId) && !APPWRITE_CONFIG.databaseId.startsWith("PEGA_AQUI");
}

/** False until the wallet function ID is pasted above; the local wallet keeps working meanwhile. */
export function isWalletFunctionConfigured() {
  return Boolean(APPWRITE_CONFIG.walletFunctionId) && !APPWRITE_CONFIG.walletFunctionId.startsWith("PEGA_AQUI");
}

type Sdk = typeof import("appwrite");

export interface AppwriteHandles {
  account: Account;
  tablesDB: TablesDB;
  storage: Storage;
  functions: Functions;
  ID: Sdk["ID"];
  Query: Sdk["Query"];
  Permission: Sdk["Permission"];
  Role: Sdk["Role"];
  ExecutionMethod: Sdk["ExecutionMethod"];
}

let handles: Promise<AppwriteHandles> | null = null;

export function getAppwrite(): Promise<AppwriteHandles> {
  if (typeof window === "undefined") return Promise.reject(new Error("Appwrite is browser-only"));
  if (!hasConnection()) return Promise.reject(new Error(CONNECTION_REQUIRED));
  handles ??= import("appwrite").then((sdk) => {
    const client = new sdk.Client()
      .setEndpoint(APPWRITE_CONFIG.endpoint)
      .setProject(APPWRITE_CONFIG.projectId);
    return {
      account: new sdk.Account(client),
      tablesDB: new sdk.TablesDB(client),
      storage: new sdk.Storage(client),
      functions: new sdk.Functions(client),
      ID: sdk.ID,
      Query: sdk.Query,
      Permission: sdk.Permission,
      Role: sdk.Role,
      ExecutionMethod: sdk.ExecutionMethod,
    };
  });
  return handles;
}

export type AppwriteUser = Models.User<Models.Preferences>;

export interface KronaTrackRow {
  $id?: string;
  $permissions?: string[];
  title: string;
  artist: string;
  audioUrl: string;
  /** Older rows were saved with this misspelled column. */
  udioUrl?: string;
  coverUrl?: string;
  genre?: string;
  createdAt: string;
}

/** Read for everyone; edit and delete only for the owner (applies when row/file security is on). */
function ownerPermissions(h: AppwriteHandles, ownerUid: string | null | undefined) {
  if (!ownerUid) return undefined;
  return [
    h.Permission.read(h.Role.any()),
    h.Permission.update(h.Role.user(ownerUid)),
    h.Permission.delete(h.Role.user(ownerUid)),
  ];
}

export async function uploadCoverImage(file: File, ownerUid?: string | null): Promise<string> {
  const h = await getAppwrite();
  const permissions = ownerPermissions(h, ownerUid);
  const uploaded = await h.storage.createFile({
    bucketId: APPWRITE_CONFIG.coversBucketId,
    fileId: h.ID.unique(),
    file,
    ...(permissions ? { permissions } : {}),
  });
  return String(
    h.storage.getFileView({ bucketId: APPWRITE_CONFIG.coversBucketId, fileId: uploaded.$id }),
  );
}

export async function uploadAudioFile(file: File, ownerUid?: string | null): Promise<string> {
  const h = await getAppwrite();
  const permissions = ownerPermissions(h, ownerUid);
  const uploaded = await h.storage.createFile({
    bucketId: APPWRITE_CONFIG.audiosBucketId,
    fileId: h.ID.unique(),
    file,
    ...(permissions ? { permissions } : {}),
  });
  return String(
    h.storage.getFileView({ bucketId: APPWRITE_CONFIG.audiosBucketId, fileId: uploaded.$id }),
  );
}

/** Extracts the file ID from a covers-bucket view URL, or null for other links. */
export function coverFileIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/storage\/buckets\/([^/]+)\/files\/([^/?]+)/);
  return m && m[1] === APPWRITE_CONFIG.coversBucketId ? (m[2] ?? null) : null;
}

export async function deleteCoverImage(url: string | null | undefined): Promise<void> {
  const fileId = coverFileIdFromUrl(url);
  if (!fileId) return;
  const h = await getAppwrite();
  await h.storage.deleteFile({ bucketId: APPWRITE_CONFIG.coversBucketId, fileId });
}

export async function getTracksFromCloud(): Promise<KronaTrackRow[]> {
  const h = await getAppwrite();
  const tracks: KronaTrackRow[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: Models.RowList<Models.Row> = await h.tablesDB.listRows({
      databaseId: APPWRITE_CONFIG.databaseId,
      tableId: APPWRITE_CONFIG.tracksTableId,
      queries: [
        h.Query.orderDesc("$createdAt"),
        h.Query.limit(100),
        ...(cursor ? [h.Query.cursorAfter(cursor)] : []),
      ],
    });
    tracks.push(...(page.rows as unknown as KronaTrackRow[]));
    const last = page.rows.at(-1);
    if (page.rows.length < 100 || !last) break;
    cursor = last.$id;
  }
  return tracks;
}

export async function saveTrackToCloud(
  track: Omit<KronaTrackRow, "$id" | "$permissions" | "createdAt" | "udioUrl">,
  opts: { rowId?: string | undefined; ownerUid?: string | null | undefined } = {},
): Promise<KronaTrackRow> {
  const h = await getAppwrite();
  const permissions = ownerPermissions(h, opts.ownerUid);
  const row = await h.tablesDB.createRow({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: APPWRITE_CONFIG.tracksTableId,
    rowId: opts.rowId ?? h.ID.unique(),
    data: {
      ...track,
      coverUrl: track.coverUrl ?? "",
      genre: track.genre ?? "",
      createdAt: new Date().toISOString(),
    },
    ...(permissions ? { permissions } : {}),
  });
  return row as unknown as KronaTrackRow;
}

export async function deleteTrackFromCloud(rowId: string): Promise<void> {
  const h = await getAppwrite();
  await h.tablesDB.deleteRow({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: APPWRITE_CONFIG.tracksTableId,
    rowId,
  });
}

/* ---------------- Accounts ---------------- */

export async function getCurrentUser(): Promise<AppwriteUser | null> {
  const h = await getAppwrite();
  try {
    return await h.account.get();
  } catch {
    return null;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AppwriteUser> {
  const h = await getAppwrite();
  try {
    await h.account.createEmailPasswordSession({ email: email.trim(), password });
  } catch (e) {
    // A stale session blocks a new one: close it and try once more.
    if ((e as { type?: string })?.type !== "user_session_already_exists") throw e;
    await h.account.deleteSession({ sessionId: "current" }).catch(() => {});
    await h.account.createEmailPasswordSession({ email: email.trim(), password });
  }
  return h.account.get();
}

export async function signUpWithEmail(
  email: string,
  password: string,
  name: string,
): Promise<AppwriteUser> {
  const h = await getAppwrite();
  await h.account.create({
    userId: h.ID.unique(),
    email: email.trim(),
    password,
    ...(name.trim() ? { name: name.trim().slice(0, 128) } : {}),
  });
  return signInWithEmail(email, password);
}

export async function signOutCurrent(): Promise<void> {
  const h = await getAppwrite();
  await h.account.deleteSession({ sessionId: "current" });
}

export async function getUserPrefs(): Promise<Record<string, unknown>> {
  const h = await getAppwrite();
  return (await h.account.getPrefs()) as Record<string, unknown>;
}

/** Merges `patch` into the signed-in user's prefs (Appwrite replaces the whole object). */
let prefsWrite: Promise<void> = Promise.resolve();
export function mergeUserPrefs(patch: Record<string, unknown>, expectedUid?: string): Promise<void> {
  const next = prefsWrite
    .catch(() => {})
    .then(async () => {
      const h = await getAppwrite();
      if (expectedUid && (await h.account.get()).$id !== expectedUid) throw new Error("Account changed");
      const current = (await h.account.getPrefs()) as Record<string, unknown>;
      await h.account.updatePrefs({ prefs: { ...current, ...patch } as Models.Preferences });
    });
  prefsWrite = next;
  return next;
}
