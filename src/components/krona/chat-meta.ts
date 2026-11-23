import type { Chat } from "@/lib/krona/data";
import { useKrona } from "@/lib/krona/store";

export function useChatMeta(chat: Chat) {
  const { artist, clans } = useKrona();
  if (chat.kind === "clan") {
    const clan = clans.find((c) => c.id === chat.clanId);
    return { title: clan?.name ?? "Clan", clan, person: undefined };
  }
  const person = artist(chat.artistId ?? "");
  return { title: person.name, clan: undefined, person };
}
