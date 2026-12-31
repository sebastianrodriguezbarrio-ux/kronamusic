import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle, Search, Trash2 } from "lucide-react";
import { useState } from "react";

import { ClanBadge, inputClass, KAvatar, ScreenTitle } from "@/components/krona/ui";
import { artistOnline, OnlineDot } from "@/components/krona/social-ui";
import { useChatMeta } from "@/components/krona/chat-meta";
import type { Chat } from "@/lib/krona/data";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/mensajes/")({
  head: () => ({
    meta: [
      { title: "Mensajes · KRONA" },
      {
        name: "description",
        content: "Chats directos con artistas y productores, y el chat grupal de tu clan.",
      },
      { property: "og:title", content: "Mensajes · KRONA" },
      { property: "og:description", content: "Conecta con otros artistas urbanos en KRONA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Mensajes,
});

function Mensajes() {
  const { chats } = useKrona();
  const [q, setQ] = useState("");
  const sorted = [...chats].sort(
    (a, b) => Number(b.kind === "clan") - Number(a.kind === "clan") || b.unread - a.unread,
  );

  return (
    <div className="flex h-full overflow-hidden">
      <div className="no-scrollbar h-full w-full overflow-y-auto px-4 pb-6 md:w-[340px] md:shrink-0 md:border-r md:border-border">
        <ScreenTitle>Mensajes</ScreenTitle>
        <div className="relative mt-4">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className={cn(inputClass, "rounded-full pl-10")}
            placeholder="Buscar chats"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Buscar chats"
          />
        </div>
        <ul className="mt-4 space-y-1">
          {sorted.map((c) => (
            <ChatRow key={c.id} chat={c} query={q} />
          ))}
        </ul>
      </div>
      <div className="hidden min-w-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center md:flex">
        <div className="flex size-16 items-center justify-center rounded-full bg-card text-muted-foreground">
          <MessageCircle className="size-8" />
        </div>
        <p className="font-display text-lg font-bold">Elige una conversación</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          Selecciona un chat de la lista para ver tus mensajes sin salir de esta pantalla.
        </p>
      </div>
    </div>
  );
}

function ChatRow({ chat, query }: { chat: Chat; query: string }) {
  const { artist, myClanId, deleteChat } = useKrona();
  const canDelete = chat.kind !== "clan" || chat.clanId !== myClanId;
  const meta = useChatMeta(chat);
  if (query && !meta.title.toLowerCase().includes(query.toLowerCase())) return null;
  const last = chat.messages.at(-1);
  const lastAuthor =
    last && last.from !== "me" && chat.kind === "clan"
      ? `${artist(last.from).name.split(" ")[0]}: `
      : last?.from === "me"
        ? "Tú: "
        : "";

  return (
    <li className="flex items-center gap-1">
      <Link
        to="/mensajes/$chatId"
        params={{ chatId: chat.id }}
        className="pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2.5 hover:bg-card"
      >
        <span className="relative">
          {meta.clan ? (
            <ClanBadge badge={meta.clan.badge} tone={meta.clan.tone} size={52} />
          ) : meta.person ? (
            <span className="relative block"><KAvatar artist={meta.person} size={52} /><OnlineDot online={artistOnline(meta.person)} className="absolute right-0.5 bottom-0.5" /></span>
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 truncate text-sm font-bold">
              <span className="truncate">{meta.title}</span>
              {chat.kind === "clan" && (
                <span className="shrink-0 rounded-full bg-primary/15 px-1.5 text-[10px] font-black text-primary">
                  CLAN
                </span>
              )}
            </p>
            <span
              className={cn(
                "shrink-0 text-[11px]",
                chat.unread ? "font-bold text-primary" : "text-muted-foreground",
              )}
            >
              {last?.time}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p
              className={cn(
                "truncate text-xs",
                chat.unread ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {last ? `${lastAuthor}${last.text}` : "Empieza la conversación"}
            </p>
            {chat.unread > 0 && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-black text-primary-foreground">
                {chat.unread}
              </span>
            )}
          </div>
        </div>
      </Link>
      {canDelete && (
        <button
          type="button"
          aria-label="Borrar chat"
          onClick={() => deleteChat(chat.id)}
          className="pressable flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-card hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </li>
  );
}
