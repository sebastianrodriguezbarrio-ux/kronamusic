import type { Profile } from "./store";

export function userHandle(name: string): string {
  const value = name
    .trim()
    .replace(/^@+/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9_.]/g, "");
  return value ? `@${value}` : "";
}

export function registrationError(name: string, bio: string): string | null {
  if (!name.trim() || !userHandle(name)) return "Escribe un nombre de usuario válido";
  if (!bio.trim()) return "Escribe tu descripción";
  return null;
}

export function emptyProfile(name = "", bio = ""): Profile {
  return {
    name: name.trim(),
    handle: userHandle(name),
    bio: bio.trim(),
    city: "",
    links: { bandlab: "", spotify: "", instagram: "", youtube: "", tiktok: "" },
    prefs: { duelNotifications: true, showInRankings: true, autoplay: false, demoAudio: true },
  };
}
