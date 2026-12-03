import { ME_ID as songSelfId, type Song } from "./data";
import type { SharedMessage } from "./social";

import { DEMO_SECONDS, DUEL_DURATION_MS } from "./rules";
export { DEMO_SECONDS, DUEL_DURATION_MS } from "./rules";
export interface ArenaEvent {
  action: "application" | "invitation" | "accept" | "vote" | "track" | "juez-entry" | "juez-remove" | "juez-like" | "juez-comment" | "juez-inject" | "clan-like" | "liga-entry";
  season?: number;
  section?: string;
  cost?: number;
  clanId?: string;
  memberIds?: string[];
  requestId?: string;
  songId?: string;
  side?: "a" | "b";
  mode?: Song["mode"];
  duration?: number;
  snippetStart?: number;
  link?: Song["link"];
  collaboration?: boolean;
  collaborators?: Song["collaborators"];
}
export interface LiveDuel {
  id: string;
  a: string;
  b: string;
  ownerA: string;
  ownerB: string;
  startedAt: number;
  endsAt: number;
  votesA: number;
  votesB: number;
  voters: Record<string, "a" | "b">;
}
export function arenaFeed(songs: readonly Song[], demo: boolean): Song[] {
  return songs.filter((s) => (demo ? s.mode === "Demo (Feedback)" : s.mode === "Lanzamiento"));
}
export function validDemoDuration(seconds: number): boolean {
  return Number.isFinite(seconds) && seconds > 0 && seconds <= DEMO_SECONDS;
}
export function liveDuels(messages: readonly SharedMessage[], songs: readonly Song[]): LiveDuel[] {
  const events = messages
    .filter((m) => m.kind === "arena" && m.arena)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const owner = (id: string, uid: string) => songs.some((s) => s.id === id && s.artistId === uid);
  const result: LiveDuel[] = [];
  for (const accept of events) {
    const e = accept.arena;
    if (e?.action !== "accept" || !e.songId) continue;
    const request = events.find(
      (m) =>
        m.id === e.requestId &&
        (m.arena?.action === "application" || m.arena?.action === "invitation"),
    );
    const a = request?.arena?.songId;
    if (
      !request ||
      !a ||
      !Number.isFinite(accept.createdAt) ||
      accept.createdAt < request.createdAt ||
      request.from === accept.from ||
      result.some((d) => d.id === request.id) ||
      !owner(a, request.from) ||
      !owner(e.songId, accept.from)
    )
      continue;
    if (request.arena?.action === "invitation" && request.to !== accept.from) continue;
    result.push({
      id: request.id,
      a,
      b: e.songId,
      ownerA: request.from,
      ownerB: accept.from,
      startedAt: accept.createdAt,
      endsAt: accept.createdAt + DUEL_DURATION_MS,
      votesA: 0,
      votesB: 0,
      voters: {},
    });
  }
  for (const m of events) {
    const e = m.arena;
    if (e?.action !== "vote" || (e.side !== "a" && e.side !== "b")) continue;
    const duel = result.find((d) => d.id === e.requestId);
    if (!duel || m.createdAt < duel.startedAt || m.createdAt >= duel.endsAt || duel.voters[m.from])
      continue;
    duel.voters[m.from] = e.side;
    if (e.side === "a") duel.votesA++;
    else duel.votesB++;
  }
  return result;
}
export function duelResult(duel: LiveDuel, now: number): "pending" | "tie" | "a" | "b" {
  if (now < duel.endsAt) return "pending";
  return duel.votesA === duel.votesB ? "tie" : duel.votesA > duel.votesB ? "a" : "b";
}
export function applyTrackDetails(
  song: Song,
  ownerUid: string,
  messages: readonly SharedMessage[],
  currentUid?: string,
): Song {
  const detail = messages.find(
    (m) =>
      m.kind === "arena" &&
      m.arena?.action === "track" &&
      m.arena.songId === song.id &&
      m.from === ownerUid,
  )?.arena;
  if (!detail) return song;
  return {
    ...song,
    mode: detail.mode ?? song.mode,
    duration: detail.duration ?? song.duration,
    snippetStart: detail.snippetStart ?? 0,
    link: detail.link,
    collaboration: detail.collaboration === true,
    collaborators: detail.collaboration === true && Array.isArray(detail.collaborators)
      ? [...new Map(detail.collaborators.filter((a) => a && typeof a.id === "string" && a.id !== ownerUid && typeof a.name === "string" && typeof a.handle === "string").map((a) => [a.id, { ...a, id: a.id === currentUid ? songSelfId : a.id }])).values()]
      : [],
  };
}
