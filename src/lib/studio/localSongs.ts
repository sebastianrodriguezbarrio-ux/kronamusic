import type { StudioProject } from "./projects";
/** Studio recordings live only on this device (IndexedDB), never in the cloud. */
export interface LocalSong {
  id: string;
  title: string;
  genre: string;
  createdAt: number;
  seconds: number;
  blob: Blob;
  note?: string;
  owner?: string;
  mp3?: Blob;
  project?: StudioProject;
}
const DB = "krona_studio",
  STORE = "songs";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const transaction = db.transaction(STORE, mode);
    const req = fn(transaction.objectStore(STORE));
    transaction.oncomplete = () => {
      db.close();
      res(req.result);
    };
    transaction.onerror = () => {
      db.close();
      rej(transaction.error ?? req.error);
    };
    transaction.onabort = () => {
      db.close();
      rej(transaction.error ?? new Error("Guardado cancelado"));
    };
  });
}
export const listLocalSongs = async (owner: string) =>
  (await tx<LocalSong[]>("readonly", (s) => s.getAll() as IDBRequest<LocalSong[]>)).filter((song) => song.owner === owner).sort(
    (a, b) => b.createdAt - a.createdAt,
  );
export const saveLocalSong = (song: LocalSong) => tx("readwrite", (s) => s.put(song));
export const deleteLocalSong = (id: string) => tx("readwrite", (s) => s.delete(id));
