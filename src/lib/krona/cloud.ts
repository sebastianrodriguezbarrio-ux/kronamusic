// Firestore persistence for KRONA: profiles, songs and media links (URLs + metadata).
// Media files themselves are not uploaded; only their public links are stored.
import { getFirebase } from "@/lib/firebase";

import type { Song } from "./data";
import { persistableOrNull, type Genre, type MediaKind, type UploadMode } from "./rules";

export interface CloudUser {
  uid: string;
  email: string | null;
}

export interface CloudProfile {
  name?: string;
  handle?: string;
  bio?: string;
  city?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  links?: Record<string, string>;
}

export type MediaRole = "avatar" | "banner" | "cover" | "audio" | "video" | "otro";

export interface MediaItem {
  id: string;
  ownerUid: string;
  kind: MediaKind;
  role: MediaRole;
  url: string;
  title: string;
  createdAt: number;
}

/** Shape of a document in the `songs` collection. */
export interface SongDoc {
  ownerUid: string;
  artistName: string;
  artistHandle: string;
  artistAvatarUrl: string | null;
  title: string;
  genre: Genre;
  mode: UploadMode;
  coverUrl: string | null;
  audioUrl: string | null;
  videoUrl: string | null;
  duration: number;
  bpm: number;
  snippetStart: number;
  beatmaker: string | null;
  mix: string | null;
  link: { platform: string; url: string } | null;
  boosted: boolean;
  createdAt: number;
}

export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code.includes("invalid-credential") || code.includes("wrong-password"))
    return "Correo o contraseña incorrectos";
  if (code.includes("user-not-found")) return "No existe una cuenta con ese correo";
  if (code.includes("email-already-in-use")) return "Ese correo ya tiene cuenta, inicia sesión";
  if (code.includes("weak-password")) return "La contraseña debe tener al menos 6 caracteres";
  if (code.includes("invalid-email")) return "Ese correo no es válido";
  if (code.includes("too-many-requests")) return "Demasiados intentos, espera un momento";
  if (code.includes("network")) return "Sin conexión, inténtalo de nuevo";
  return "No se pudo completar, inténtalo de nuevo";
}

/* ---------------- Auth ---------------- */

export async function watchAuth(cb: (user: CloudUser | null) => void): Promise<() => void> {
  const { auth } = await getFirebase();
  const { onAuthStateChanged } = await import("firebase/auth");
  return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null));
}

export async function signInEmail(email: string, password: string) {
  const { auth } = await getFirebase();
  const { signInWithEmailAndPassword } = await import("firebase/auth");
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpEmail(email: string, password: string): Promise<string> {
  const { auth } = await getFirebase();
  const { createUserWithEmailAndPassword } = await import("firebase/auth");
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return cred.user.uid;
}

export async function signOutCloud() {
  const { auth } = await getFirebase();
  const { signOut } = await import("firebase/auth");
  await signOut(auth);
}

/* ---------------- Profiles ---------------- */

export async function loadProfile(uid: string): Promise<CloudProfile | null> {
  const { db } = await getFirebase();
  const { doc, getDoc } = await import("firebase/firestore");
  const snap = await getDoc(doc(db, "profiles", uid));
  return snap.exists() ? (snap.data() as CloudProfile) : null;
}

export async function saveProfile(uid: string, p: CloudProfile) {
  const { db } = await getFirebase();
  const { doc, setDoc } = await import("firebase/firestore");
  await setDoc(
    doc(db, "profiles", uid),
    {
      ...p,
      avatarUrl: persistableOrNull(p.avatarUrl),
      bannerUrl: persistableOrNull(p.bannerUrl),
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}

/* ---------------- Songs ---------------- */

export function songToDoc(
  song: Song,
  owner: { uid: string; name: string; handle: string; avatar?: string | undefined },
): SongDoc {
  return {
    ownerUid: owner.uid,
    artistName: owner.name,
    artistHandle: owner.handle,
    artistAvatarUrl: persistableOrNull(owner.avatar),
    title: song.title,
    genre: song.genre,
    mode: song.mode,
    coverUrl: persistableOrNull(song.cover),
    audioUrl: persistableOrNull(song.audioUrl),
    videoUrl: persistableOrNull(song.videoUrl),
    duration: song.duration,
    bpm: song.bpm,
    snippetStart: song.snippetStart,
    beatmaker: song.beatmaker ?? null,
    mix: song.mix ?? null,
    link: song.link && persistableOrNull(song.link.url) ? song.link : null,
    boosted: !!song.boosted,
    createdAt: Date.now(),
  };
}

export function docToSong(id: string, d: SongDoc, myUid: string | null, fallbackCover: string, meId: string): Song {
  const mine = myUid !== null && d.ownerUid === myUid;
  return {
    id,
    title: d.title,
    artistId: mine ? meId : `fb:${d.ownerUid}`,
    genre: d.genre,
    cover: d.coverUrl ?? fallbackCover,
    likes: 0,
    comments: 0,
    shares: 0,
    plays: 0,
    duration: d.duration || 180,
    bpm: d.bpm || 140,
    mode: d.mode,
    trend: 0,
    snippetStart: d.snippetStart || 0,
    beatmaker: d.beatmaker ?? undefined,
    mix: d.mix ?? undefined,
    link: d.link ? (d.link as Song["link"]) : undefined,
    boosted: d.boosted,
    audioUrl: d.audioUrl ?? undefined,
    videoUrl: d.videoUrl ?? undefined,
    createdLabel: "nube",
    cloud: true,
    byline: {
      name: d.artistName || "Artista KRONA",
      handle: d.artistHandle || "@krona",
      avatar: d.artistAvatarUrl ?? undefined,
    },
  };
}

export async function subscribeSongs(
  cb: (docs: { id: string; data: SongDoc }[]) => void,
  onError: (e: unknown) => void,
): Promise<() => void> {
  const { db } = await getFirebase();
  const { collection, onSnapshot, orderBy, query, limit } = await import("firebase/firestore");
  const q = query(collection(db, "songs"), orderBy("createdAt", "desc"), limit(50));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, data: d.data() as SongDoc }))),
    onError,
  );
}

export async function publishSongDoc(id: string, data: SongDoc) {
  const { db } = await getFirebase();
  const { doc, setDoc } = await import("firebase/firestore");
  await setDoc(doc(db, "songs", id), data);
}

/* ---------------- Media links ---------------- */

export async function addMedia(item: Omit<MediaItem, "id" | "createdAt">) {
  const { db } = await getFirebase();
  const { addDoc, collection } = await import("firebase/firestore");
  await addDoc(collection(db, "media"), { ...item, createdAt: Date.now() });
}

export async function deleteMedia(id: string) {
  const { db } = await getFirebase();
  const { deleteDoc, doc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "media", id));
}

export async function subscribeMyMedia(
  uid: string,
  cb: (items: MediaItem[]) => void,
  onError: (e: unknown) => void,
): Promise<() => void> {
  const { db } = await getFirebase();
  const { collection, onSnapshot, query, where } = await import("firebase/firestore");
  // Sorted client-side so no composite index is needed.
  const q = query(collection(db, "media"), where("ownerUid", "==", uid));
  return onSnapshot(
    q,
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<MediaItem, "id">), id: d.id }))
          .sort((a, b) => b.createdAt - a.createdAt),
      ),
    onError,
  );
}
