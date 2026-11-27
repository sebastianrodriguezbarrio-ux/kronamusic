import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, SendHorizontal, UserRoundX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useChatMeta } from "@/components/krona/chat-meta";
import { ClanBadge, inputClass, KAvatar, KButton } from "@/components/krona/ui";
import { artistOnline, OnlineDot, ProfileTap } from "@/components/krona/social-ui";
import { CLAN_MAX_MEMBERS } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { SafetyActions } from "@/components/krona/SafetyActions";

export const Route = createFileRoute("/mensajes/$chatId")({
  head: () => ({
    meta: [
      { title: "Conversación · KRONA" },
      { name: "description", content: "Conversación entre artistas en KRONA." },
      { property: "og:title", content: "Conversación · KRONA" },
      { property: "og:description", content: "Chat entre artistas en KRONA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Conversation,
});

function Conversation() {
  const { chatId } = Route.useParams();
  const { chats, interactionBlocked } = useKrona();
  const chat = chats.find((c) => c.id === chatId);
  const blockedOwner = chatId.startsWith("dm-") ? chatId.slice(3) : "";
  if (!chat) {
    const unavailable = interactionBlocked.has(blockedOwner);
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        {unavailable && <UserRoundX className="size-10 text-muted-foreground" />}
        <p className={unavailable ? "font-display text-lg font-bold" : "text-sm text-muted-foreground"}>
          {unavailable ? "Usuario no encontrado" : "Este chat no existe o fue eliminado."}
        </p>
        <Link to="/mensajes" className="font-bold text-primary">
          Volver a mensajes
        </Link>
      </div>
    );
  }
  return <ChatView chat={chat} />;
}

function ChatView({ chat }: { chat: import("@/lib/krona/data").Chat }) {
  const { artist, sendMessage, markRead, typing, clans, myClanId } = useKrona();
  const chatId = chat.id;
  const meta = useChatMeta(chat);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const canSend = chat.kind !== "clan" || chat.clanId === myClanId;
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    markRead(chatId);
  }, [chatId, chat.messages.length, markRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.messages.length, typing[chatId]]);

  const clan = clans.find((c) => c.id === chat.clanId);
  const online = !!meta.person && artistOnline(meta.person);
  const subtitle =
    chat.kind === "clan"
      ? `${(clan?.memberIds.length ?? 0) + (clan?.extraMembers ?? 0)}/${CLAN_MAX_MEMBERS} miembros`
      : typing[chatId]
        ? "escribiendo…"
        : online
          ? "En línea"
          : "Desconectado";

  return (
    <div className="flex h-full flex-col">
      <header className="glass z-10 flex shrink-0 items-center gap-3 border-b border-border px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3">
        <Link
          to="/mensajes"
          aria-label="Volver"
          className="pressable flex size-9 items-center justify-center rounded-full hover:bg-accent"
        >
          <ChevronLeft className="size-6" />
        </Link>
        {meta.clan ? (
          <ClanBadge badge={meta.clan.badge} tone={meta.clan.tone} size={40} />
        ) : (
          meta.person && (
            <ProfileTap id={meta.person.id} label={meta.person.name} className="relative shrink-0">
              <KAvatar artist={meta.person} size={40} />
              <OnlineDot online={online} className="absolute right-0 bottom-0" />
            </ProfileTap>
          )
        )}
        <div className="min-w-0 flex-1">
          {meta.person ? (
            <ProfileTap id={meta.person.id} label={meta.person.name} className="max-w-full">
              <span className="truncate text-sm font-bold">{meta.title}</span>
            </ProfileTap>
          ) : (
            <p className="truncate text-sm font-bold">{meta.title}</p>
          )}
          <p
            className={cn(
              "truncate text-xs",
              typing[chatId] || online ? "text-online" : chat.kind === "clan" ? "text-muted-foreground" : "text-offline",
            )}
          >
            {subtitle}
          </p>
        </div>
        {meta.person && <SafetyActions id={chat.id} owner={meta.person.id} label={`Chat con ${meta.title}`} />}
      </header>

      <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto px-3 py-4">
        <p className="pb-2 text-center text-[11px] font-semibold text-muted-foreground">Hoy</p>
        {chat.messages.map((m, i) => {
          const mine = m.from === "me";
          const prev = chat.messages[i - 1];
          const showAuthor = chat.kind === "clan" && !mine && prev?.from !== m.from;
          const author = mine ? null : artist(m.from);
          return (
            <div
              key={m.id}
              className={cn(
                "animate-fade flex items-end gap-2",
                mine ? "justify-end" : "justify-start",
              )}
            >
              {!mine && chat.kind === "clan" && (
                <span className="w-7 shrink-0">
                  {showAuthor && author && (
                    <ProfileTap id={author.id} label={author.name} className="relative">
                      <KAvatar artist={author} size={28} />
                      <OnlineDot online={artistOnline(author)} className="absolute -right-0.5 -bottom-0.5 size-2.5" />
                    </ProfileTap>
                  )}
                </span>
              )}
              <div
                className={cn(
                  "max-w-[78%] rounded-3xl px-4 py-2.5 text-sm",
                  mine
                    ? "rounded-br-lg bg-primary text-primary-foreground"
                    : "rounded-bl-lg border border-border bg-card",
                )}
              >
                {showAuthor && author && (
                  <ProfileTap id={author.id} label={author.name} className="mb-0.5 text-[11px] font-bold text-primary">
                    {author.name}
                  </ProfileTap>
                )}
                <p className="leading-snug">{m.text}</p>
                <p
                  className={cn(
                    "mt-1 text-right text-[10px]",
                    mine ? "text-primary-foreground/60" : "text-muted-foreground",
                  )}
                >
                  {m.time}
                </p>
              </div>
            </div>
          );
        })}
        {typing[chatId] && (
          <div className="flex justify-start">
            <div className="flex gap-1 rounded-3xl rounded-bl-lg border border-border bg-card px-4 py-3">
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex shrink-0 gap-2 border-t border-border px-3 pt-3 pb-[max(env(safe-area-inset-bottom),3rem)]"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || busy || !canSend) return;
          setBusy(true);
          const saved = await sendMessage(chatId, text.trim());
          setBusy(false);
          if (saved) setText("");
        }}
      >
        <input
          className={cn(inputClass, "rounded-full")}
          placeholder={canSend ? "Escribe un mensaje…" : "Ya no perteneces a este clan"}
          disabled={!canSend || busy}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Mensaje"
        />
        <KButton
          type="submit"
          size="icon"
          className="size-11 shrink-0"
          disabled={!text.trim() || busy || !canSend}
          aria-label="Enviar"
        >
          <SendHorizontal className="size-4" />
        </KButton>
      </form>
    </div>
  );
}
