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
  deletedAt?: number;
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
export const listLocalSongs = async (owner: string, trash = false) =>
  (await tx<LocalSong[]>("readonly", (s) => s.getAll() as IDBRequest<LocalSong[]>)).filter((song) => song.owner === owner && Boolean(song.deletedAt) === trash).sort(
    (a, b) => b.createdAt - a.createdAt,
  );
export const saveLocalSong = (song: LocalSong) => tx("readwrite", (s) => s.put(song));
export const deleteLocalSong = (id: string) => tx("readwrite", (s) => s.delete(id));
/** Read and change in one transaction; another account can never move or erase the item. */
export async function changeLibraryItem(owner: string, id: string, action: "trash" | "restore" | "delete") {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    const request = store.get(id) as IDBRequest<LocalSong | undefined>;
    request.onsuccess = () => {
      const song = request.result;
      if (!song || song.owner !== owner || (action === "delete" && !song.deletedAt)) { transaction.abort(); return; }
      if (action === "delete") store.delete(id);
      else if (action === "trash") store.put({ ...song, deletedAt: Date.now() });
      else { const { deletedAt: _deleted, ...restored } = song; store.put(restored); }
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = transaction.onerror = () => { db.close(); reject(new Error("No se pudo cambiar el archivo de tu biblioteca.")); };
  });
}
