import { Client, TablesDB, Storage, ID, Query } from "appwrite";

export const APPWRITE_CONFIG = {
  endpoint: "https://nyc.cloud.appwrite.io/v1",
  projectId: "6b04c74f00212a817ca4",
  databaseId: "PEGA_AQUI_TU_DATABASE_ID",
  tracksTableId: "6b04ce74001cc02b3b6c",
  coversBucketId: "6b04d2bf0010ed2becb0",
};

const client = new Client()
  .setEndpoint(APPWRITE_CONFIG.endpoint)
  .setProject(APPWRITE_CONFIG.projectId);

export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
export { ID, Query };

export interface KronaTrackRow {
  $id?: string;
  title: string;
  artist: string;
  udioUrl: string;
  coverUrl?: string;
  genre?: string;
  createdAt: string;
}

export async function uploadCoverImage(file: File): Promise<string> {
  const uploaded = await storage.createFile({
    bucketId: APPWRITE_CONFIG.coversBucketId,
    fileId: ID.unique(),
    file,
  });

  const viewUrl = storage.getFileView({
    bucketId: APPWRITE_CONFIG.coversBucketId,
    fileId: uploaded.$id,
  });

  return String(viewUrl);
}

export async function getTracksFromCloud(): Promise<KronaTrackRow[]> {
  const res = await tablesDB.listRows({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: APPWRITE_CONFIG.tracksTableId,
    queries: [Query.orderDesc("$createdAt")],
  });

  return (res.rows ?? []) as unknown as KronaTrackRow[];
}

export async function saveTrackToCloud(
  track: Omit<KronaTrackRow, "$id" | "createdAt">
): Promise<KronaTrackRow> {
  const row = await tablesDB.createRow({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: APPWRITE_CONFIG.tracksTableId,
    rowId: ID.unique(),
    data: {
      ...track,
      coverUrl: track.coverUrl ?? "",
      genre: track.genre ?? "",
      createdAt: new Date().toISOString(),
    },
  });

  return row as unknown as KronaTrackRow;
}

export async function deleteTrackFromCloud(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId: APPWRITE_CONFIG.databaseId,
    tableId: APPWRITE_CONFIG.tracksTableId,
    rowId,
  });
}
