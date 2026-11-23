// Business rules for KRONA. Keep these pure so they can be tested.

export const GENRES = ["Trap", "Reggaetón", "R&B", "Rap", "Drill"] as const;
export type Genre = (typeof GENRES)[number];

export const DUEL_VOTE_REWARD = 5;
export const BOOST_COST = 100;
export const CLAN_MAX_MEMBERS = 8;
export const SNIPPET_SECONDS = 30;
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
  hasAudio: boolean;
  title: string;
  genre: Genre | null;
  mode: UploadMode;
  boost: boolean;
}

export function validateUpload(draft: UploadDraft, balance: number): string[] {
  const errors: string[] = [];
  if (!draft.hasAudio) errors.push("Selecciona un archivo de audio");
  if (draft.title.trim().length === 0) errors.push("Ponle un título a tu tema");
  if (!draft.genre) errors.push("Elige el género musical");
  if (draft.boost && balance < BOOST_COST) errors.push("No tienes Krones suficientes para impulsar");
  return errors;
}

export function clampSnippetStart(start: number, duration: number): number {
  const max = Math.max(0, duration - SNIPPET_SECONDS);
  return Math.min(Math.max(0, start), max);
}
