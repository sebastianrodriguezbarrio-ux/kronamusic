export interface NotifyCounts {
  followers: number;
  likes: number;
  messages: number;
  juez: number;
}

/** Turns increases since the last seen counts into notification texts (drops never notify). */
export function notificationsFor(prev: NotifyCounts, next: NotifyCounts): string[] {
  const out: string[] = [];
  const d = (k: keyof NotifyCounts) => next[k] - prev[k];
  if (d("followers") > 0) out.push(d("followers") === 1 ? "Alguien nuevo te siguió" : `${d("followers")} personas nuevas te siguieron`);
  if (d("likes") > 0) out.push(d("likes") === 1 ? "Le dieron like a tu tema" : `Tus temas recibieron ${d("likes")} likes nuevos`);
  if (d("messages") > 0) out.push(d("messages") === 1 ? "Tienes un mensaje nuevo" : `Tienes ${d("messages")} mensajes nuevos`);
  if (d("juez") > 0) out.push("Nueva reacción en Juez por juez");
  return out;
}
