export interface NotifyCounts {
  followers: number;
  likes: number;
  messages: number;
  juez: number;
}
export type NotificationKind = "message" | "like" | "follow";
export const NATIVE_NOTIFICATION_COLOR = "#B8FF00";
export const notificationIcons: Record<NotificationKind, string> = {
  message: "ic_stat_message", like: "ic_stat_like", follow: "ic_stat_follow",
};

export function notificationEvents(prev: NotifyCounts, next: NotifyCounts): { body: string; kind: NotificationKind }[] {
  const out: { body: string; kind: NotificationKind }[] = [];
  const d = (k: keyof NotifyCounts) => next[k] - prev[k];
  if (d("followers") > 0) out.push({ kind: "follow", body: d("followers") === 1 ? "Alguien nuevo te siguió" : `${d("followers")} personas nuevas te siguieron` });
  if (d("likes") > 0) out.push({ kind: "like", body: d("likes") === 1 ? "Le dieron like a tu tema" : `Tus temas recibieron ${d("likes")} likes nuevos` });
  if (d("messages") > 0) out.push({ kind: "message", body: d("messages") === 1 ? "Tienes un mensaje nuevo" : `Tienes ${d("messages")} mensajes nuevos` });
  if (d("juez") > 0) out.push({ kind: "like", body: "Nueva reacción en Juez por juez" });
  return out;
}

/** Turns increases since the last seen counts into notification texts (drops never notify). */
export function notificationsFor(prev: NotifyCounts, next: NotifyCounts): string[] {
  return notificationEvents(prev, next).map((e) => e.body);
}
