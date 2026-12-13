import type { Scale } from "./autotune";
import type { TrackFx } from "./multitrack";
export interface PersonalPreset { id: string; owner: string; name: string; fx: TrackFx; key: number; scale: Scale }
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("krona_studio_presets", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("presets", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("presets", mode), req = action(tx.objectStore("presets"));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error ?? req.error); };
  });
}
export function personalPreset(owner: string, name: string, fx: TrackFx, key: number, scale: Scale): PersonalPreset {
  if (!name.trim()) throw new Error("Ponle un nombre al preset.");
  return { id: crypto.randomUUID(), owner, name: name.trim().slice(0, 80), fx: { ...fx, bypass: { ...fx.bypass } }, key, scale };
}
export async function listPersonalPresets(owner: string) {
  return (await transact<PersonalPreset[]>("readonly", (s) => s.getAll())).filter((p) => p.owner === owner);
}
export const savePersonalPreset = (preset: PersonalPreset) => transact("readwrite", (s) => s.put(preset));
export const deletePersonalPreset = (id: string) => transact("readwrite", (s) => s.delete(id));
