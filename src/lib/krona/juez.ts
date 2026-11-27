import type { SharedMessage } from "./social";
import { JUEZ_OWNER_LIKE_REWARD, JUEZ_UPLOAD_COST, WEEKLY_CLAN_MEMBER_REWARD, weeklyClanWinners, type EconomyReceipt } from "./rules";

/** Hearts the liker earns for each like they give in Juez por juez. */
export const JUEZ_LIKER_HEARTS = 2;
/** Hearts the commenter earns for each comment they leave. */
export const JUEZ_COMMENTER_HEARTS = 2;
/** Hearts a track receives from each like. */
export const JUEZ_RECEIVED_HEARTS = 1;

export interface JuezEntry {
  uid: string;
  songId: string;
  createdAt: number;
}
export interface JuezComment {
  from: string;
  songId: string;
  text: string;
  createdAt: number;
}
export interface JuezBoard {
  entries: JuezEntry[];
  /** songId -> uids who liked it */
  likes: Record<string, string[]>;
  comments: Record<string, JuezComment[]>;
  /** uid -> hearts available (earned minus injected) */
  hearts: Record<string, number>;
  /** songId -> hearts injected by its owner */
  injected: Record<string, number>;
  rewards: Record<string, string[]>;
}

function juezEvents(messages: readonly SharedMessage[]) {
  return messages
    .filter((m) => m.kind === "arena" && m.arena?.action?.startsWith("juez-") && m.arena.songId)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

/**
 * Builds the Juez por juez board: one entry per artist (latest wins), one like per person per
 * track (never your own), one comment per person per track and only after liking it.
 * Hearts: liked track +1, liker +2, commenter +2.
 */
export function juezBoard(messages: readonly SharedMessage[]): JuezBoard {
  const events = juezEvents(messages);
  const byUser = new Map<string, JuezEntry>();
  for (const m of events) {
    if (m.arena?.action === "juez-entry" && m.arena.songId)
      byUser.set(m.from, { uid: m.from, songId: m.arena.songId, createdAt: m.createdAt });
    if (m.arena?.action === "juez-remove" && byUser.get(m.from)?.songId === m.arena.songId)
      byUser.delete(m.from);
  }
  const entries = [...byUser.values()].sort((a, b) => b.createdAt - a.createdAt);
  const ownerOf = new Map<string, string>();
  const likes: Record<string, string[]> = {};
  const comments: Record<string, JuezComment[]> = {};
  const hearts: Record<string, number> = {};
  const injected: Record<string, number> = {};
  const rewards: Record<string, string[]> = {};
  const add = (uid: string, n: number) => (hearts[uid] = (hearts[uid] ?? 0) + n);
  for (const m of events) {
    const e = m.arena;
    const songId = e?.songId;
    if (!e || !songId) continue;
    if (e.action === "juez-entry") { ownerOf.set(songId, m.from); continue; }
    if (e.action === "juez-inject") {
      const amount = Math.floor(Number(m.text));
      if (!Number.isFinite(amount) || amount <= 0 || amount > (hearts[m.from] ?? 0)) continue;
      add(m.from, -amount);
      injected[songId] = (injected[songId] ?? 0) + amount;
      continue;
    }
    const owner = ownerOf.get(songId);
    if (!owner || owner === m.from) continue;
    if (e.action === "juez-like") {
      const list = (likes[songId] ??= []);
      if (list.includes(m.from)) continue;
      list.push(m.from);
      (rewards[owner] ??= []).push(m.id);
      add(owner, JUEZ_RECEIVED_HEARTS);
      add(m.from, JUEZ_LIKER_HEARTS);
    } else if (e.action === "juez-comment") {
      if (!likes[songId]?.includes(m.from)) continue;
      const list = (comments[songId] ??= []);
      if (list.some((c) => c.from === m.from) || !m.text.trim()) continue;
      list.push({ from: m.from, songId, text: m.text.trim().slice(0, 300), createdAt: m.createdAt });
      add(m.from, JUEZ_COMMENTER_HEARTS);
    }
  }
  return { entries, likes, comments, hearts, injected, rewards };
}

export function economyReceipts(messages: readonly SharedMessage[], uid: string, now: number): EconomyReceipt[] {
  const board = juezBoard(messages);
  const receipts: EconomyReceipt[] = (board.rewards[uid] ?? []).map((id) => ({ id: `like:${id}`, amount: JUEZ_OWNER_LIKE_REWARD }));
  for (const m of messages) {
    if (m.from === uid && m.kind === "arena" && m.arena?.action === "juez-entry" && m.arena.cost === JUEZ_UPLOAD_COST)
      receipts.push({ id: `entry:${m.id}`, amount: -JUEZ_UPLOAD_COST });
  }
  for (const winner of weeklyClanWinners(messages, now)) {
    if (winner.memberIds.includes(uid)) receipts.push({ id: `clan:${winner.week}`, amount: WEEKLY_CLAN_MEMBER_REWARD });
  }
  return receipts;
}

/** Juez likes and injected hearts count as track likes; each Juez like also counts as one play. */
export function juezSongBonus(board: JuezBoard, songId: string) {
  const likers = board.likes[songId]?.length ?? 0;
  return { likes: likers + (board.injected[songId] ?? 0), plays: likers };
}

export function withJuezBonus(metrics: { likes: number; plays: number }, board: JuezBoard, songId: string) {
  const b = juezSongBonus(board, songId);
  return { likes: metrics.likes + b.likes, plays: metrics.plays + b.plays };
}
