import type { Chat, Comment } from "./data";
import { ME_ID } from "./data";
import type { SharedMessage } from "./social";

export function messageChat(
  message: SharedMessage,
  uid: string,
  clanId: string | null,
): Pick<Chat, "id" | "kind" | "artistId" | "clanId"> | null {
  if (message.kind === "comment" || message.kind === "arena") return null;
  if (message.kind === "clan") {
    return clanId && message.clanId === clanId
      ? { id: `clan-${clanId}`, kind: "clan", clanId }
      : null;
  }
  if (message.from !== uid && message.to !== uid) return null;
  const other = message.from === uid ? message.to : message.from;
  return { id: `dm-${other}`, kind: "direct", artistId: other };
}

export function sharedComments(messages: readonly SharedMessage[], uid: string): Comment[] {
  return messages
    .filter((m) => m.kind === "comment" && m.songId)
    .map((m) => ({
      id: m.id,
      songId: m.songId ?? "",
      authorId: m.from === uid ? ME_ID : m.from,
      text: m.text,
      tags: Array.isArray(m.tags) ? m.tags : [],
      time: m.time,
    }));
}

export function commentCount(
  comments: readonly Pick<Comment, "id" | "songId">[],
  songId: string,
): number {
  return new Set(comments.filter((c) => c.songId === songId).map((c) => c.id)).size;
}
