import { createFileRoute } from "@tanstack/react-router";
import { Crown, Syringe, MessageCircle, Pause, Play, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { KButton, KAvatar, ScreenTitle, Sheet } from "@/components/krona/ui";
import { ProfileTap } from "@/components/krona/social-ui";
import { TrackCredits } from "@/components/krona/TrackCredits";
import { ME_ID } from "@/lib/krona/data";
import { juezBoard, JUEZ_COMMENTER_HEARTS, JUEZ_LIKER_HEARTS } from "@/lib/krona/juez";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { SafetyActions } from "@/components/krona/SafetyActions";
import { JuezHeart } from "@/components/krona/JuezHeart";
import { JUEZ_UPLOAD_COST, JUEZ_OWNER_LIKE_REWARD } from "@/lib/krona/rules";

export const Route = createFileRoute("/juez")({
  head: () => ({
    meta: [
      { title: "Juez por juez · KRONA" },
      { name: "description", content: "Sube tu tema, escucha y dale like a otros artistas y gana corazones en KRONA." },
      { property: "og:title", content: "Juez por juez · KRONA" },
      { property: "og:description", content: "Like por like entre artistas urbanos: escucha, reacciona y comenta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Juez,
});

function Juez() {
  const { arenaMessages, sendArena, songs, song, artist, user, interactionBlocked, safetyReady, krones } = useKrona();
  const player = usePlayer();
  const board = useMemo(() => juezBoard(arenaMessages), [arenaMessages]);
  const uid = user?.uid ?? ME_ID;
  const [picking, setPicking] = useState(false);
  const [played, setPlayed] = useState<Set<string>>(new Set());
  const [commentFor, setCommentFor] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [injecting, setInjecting] = useState(false);
  const [injectSong, setInjectSong] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const myHearts = board.hearts[uid] ?? 0;
  const mySongs = songs.filter((s) => s.artistId === ME_ID);
  const myEntry = board.entries.find((e) => e.uid === uid);
  const ownerId = (id: string) => (id === uid ? ME_ID : id);
  const entries = board.entries.filter((e) => song(e.songId));

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pb-6 md:px-6 xl:mx-auto xl:max-w-6xl">
      <ScreenTitle>
        <span className="inline-flex items-center gap-2">
          <Crown className="size-6 text-primary" /> Juez por juez
        </span>
      </ScreenTitle>
      <p className="text-xs text-muted-foreground md:max-w-2xl">
        Escucha un tema y dale like: el tema gana 1 <JuezHeart /> y tú ganas {JUEZ_LIKER_HEARTS} <JuezHeart />. Después
        puedes dejar un comentario y ganas {JUEZ_COMMENTER_HEARTS} <JuezHeart /> más. Un like por tema.
      </p>

      <section className="mt-4 border-y border-primary/40 py-4 md:rounded-2xl md:border md:bg-card md:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold">Tus corazones</p>
            <p className="font-display text-2xl font-black text-primary">{myHearts} <JuezHeart /></p>
            <p className="truncate text-xs text-muted-foreground">
              {myEntry ? `Tu tema: ${song(myEntry.songId)?.title ?? "—"}` : "Aún no has inscrito un tema"}
            </p>
          </div>
          <KButton onClick={() => setPicking(true)} disabled={!mySongs.length || busy}>
            {myEntry ? "Cambiar tema" : "Subir tema"}
          </KButton>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Cada publicación: {JUEZ_UPLOAD_COST.toLocaleString("es")} KRONES</p>
          {myEntry && <KButton variant="ghost" size="iconSm" aria-label="Eliminar tema de Juez" title="Eliminar tema de Juez" disabled={busy} onClick={() => setRemoving(true)}><Trash2 className="size-4" /></KButton>}
        </div>
        <p className="mt-1 text-xs text-primary">+{JUEZ_OWNER_LIKE_REWARD} KRONES al dueño por cada like</p>
        <KButton
          variant="outline"
          className="mt-3 w-full md:w-auto"
          disabled={!mySongs.length || myHearts < 1}
          onClick={() => { setInjectSong(mySongs[0]?.id ?? null); setAmount(Math.min(myHearts, 1)); setInjecting(true); }}
        >
          <Syringe className="size-4" /> Inyectar corazones a un tema
        </KButton>
        {!mySongs.length && (
          <p className="mt-2 text-xs text-muted-foreground">Publica un tema desde tu Perfil con «Nuevo lanzamiento» para participar.</p>
        )}
      </section>

      <ul className="mt-4 space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 xl:grid-cols-3">
        {entries.length === 0 && (
          <li className="rounded-2xl border border-border bg-card p-4 text-center text-sm text-muted-foreground md:col-span-full">
            Todavía no hay temas. ¡Sé el primero en subir el tuyo!
          </li>
        )}
        {entries.map((e) => {
          const s = song(e.songId);
          if (!s || !songs.some((item) => item.id === s.id)) return null;
          const a = artist(ownerId(e.uid));
          const likers = board.likes[e.songId] ?? [];
          const comments = (board.comments[e.songId] ?? []).filter((c) => !interactionBlocked.has(ownerId(c.from)));
          const contactAllowed = safetyReady && !interactionBlocked.has(ownerId(e.uid));
          const mine = e.uid === uid;
          const liked = likers.includes(uid);
          const commented = comments.some((c) => c.from === uid);
          const active = player.songId === s.id;
          return (
            <li key={e.uid} className="flex flex-col rounded-2xl border border-border bg-card p-3">
              <div className="mb-2 flex justify-end"><SafetyActions id={s.id} owner={ownerId(e.uid)} label={s.title} /></div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={active && player.playing ? "Pausar" : "Reproducir"}
                  className="pressable relative size-14 shrink-0 overflow-hidden rounded-xl"
                  onClick={() => {
                    if (active) player.toggle();
                    else player.play(s.id);
                    setPlayed((p) => new Set(p).add(s.id));
                  }}
                >
                  <img src={s.cover} alt="" className="size-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-background/40">
                    {active && player.playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{s.title}</p>
                  <TrackCredits song={s} />
                  {a && (
                    <ProfileTap id={ownerId(e.uid)} label={a.name} className="mt-1">
                      <KAvatar artist={a} size={20} />
                      <span className="truncate text-xs text-muted-foreground">{a.name}</span>
                    </ProfileTap>
                  )}
                  <p className="mt-1 text-xs text-primary">
                    {likers.length + (board.injected[e.songId] ?? 0)} <JuezHeart /> · {comments.length} comentarios
                  </p>
                </div>
                {!mine && (
                  <KButton
                    size="sm"
                    variant="outline"
                    disabled={liked || !played.has(s.id)}
                    onClick={() => void sendArena({ action: "juez-like", songId: s.id })}
                    aria-label="Dar like"
                  >
                    <JuezHeart filled={liked} className="size-4" />
                  </KButton>
                )}
              </div>
              {!mine && !liked && !played.has(s.id) && (
                <p className="mt-2 text-[11px] text-muted-foreground">Reprodúcelo para poder darle like.</p>
              )}
              {comments.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-border pt-2">
                  {comments.map((c) => (
                    <li key={c.from} className="text-xs">
                      <div className="flex items-center justify-between gap-2"><span><b>{artist(ownerId(c.from))?.name ?? "Artista"}:</b> {c.text}</span><SafetyActions id={`${s.id}:${c.from}`} owner={ownerId(c.from)} label="Comentario en Juez" /></div>
                    </li>
                  ))}
                </ul>
              )}
              {liked && !commented && contactAllowed && (
                <KButton size="sm" variant="ghost" className="mt-auto self-start pt-2" onClick={() => { setCommentFor(s.id); setText(""); }}>
                  <MessageCircle className="size-4" /> Comentar (+{JUEZ_COMMENTER_HEARTS} <JuezHeart />)
                </KButton>
              )}
            </li>
          );
        })}
      </ul>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Elige tu tema">
        <p className="mb-3 text-xs text-muted-foreground">Publicar o cambiar cuesta {JUEZ_UPLOAD_COST.toLocaleString("es")} KRONES. Tu saldo: {krones.toLocaleString("es")} KRONES.</p>
        <ul className="space-y-2 pt-1">
          {mySongs.map((s) => (
            <li key={s.id}>
              <KButton
                variant="outline"
                className="h-auto w-full justify-start p-3 text-left"
                disabled={busy || krones < JUEZ_UPLOAD_COST || myEntry?.songId === s.id}
                onClick={async () => {
                  setBusy(true);
                  try { if (await sendArena({ action: "juez-entry", songId: s.id })) setPicking(false); }
                  finally { setBusy(false); }
                }}
              >
                <img src={s.cover} alt="" className="size-10 rounded-lg object-cover" />
                <span className="truncate text-sm font-bold">{s.title}</span>
              </KButton>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={removing} onClose={() => setRemoving(false)} title="Eliminar tema de Juez" footer={<KButton className="w-full" disabled={busy} onClick={async () => {
        if (!myEntry) return;
        setBusy(true);
        try { if (await sendArena({ action: "juez-remove", songId: myEntry.songId })) setRemoving(false); }
        finally { setBusy(false); }
      }}><Trash2 className="size-4" /> Eliminar de Juez</KButton>}>
        <p className="text-sm text-muted-foreground">El tema seguirá en Arena. No se devuelven los KRONES de la publicación.</p>
      </Sheet>

      <Sheet
        open={injecting}
        onClose={() => setInjecting(false)}
        title="Inyectar corazones"
        footer={
          <KButton
            size="lg"
            className="w-full"
            disabled={!injectSong || amount < 1 || amount > myHearts}
            onClick={async () => {
              if (injectSong && (await sendArena({ action: "juez-inject", songId: injectSong }, "", String(amount))))
                setInjecting(false);
            }}
          >
            Inyectar {amount} <JuezHeart />
          </KButton>
        }
      >
        <p className="text-xs text-muted-foreground">Tienes {myHearts} <JuezHeart />. Se restan de tu saldo al inyectarlos.</p>
        <div className="mt-3 flex items-center justify-center gap-4">
          <KButton size="sm" variant="outline" onClick={() => setAmount((n) => Math.max(1, n - 1))}>−</KButton>
          <span className="font-display text-3xl font-black text-primary">{amount}</span>
          <KButton size="sm" variant="outline" onClick={() => setAmount((n) => Math.min(myHearts, n + 1))}>+</KButton>
          <KButton size="sm" variant="ghost" onClick={() => setAmount(myHearts)}>Todos</KButton>
        </div>
        <ul className="mt-4 space-y-2">
          {mySongs.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className={cn(
                  "pressable flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left",
                  injectSong === s.id ? "border-primary" : "border-border",
                )}
                onClick={() => setInjectSong(s.id)}
              >
                <img src={s.cover} alt="" className="size-10 rounded-lg object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{s.title}</span>
                <span className="text-xs text-primary">{board.injected[s.id] ?? 0} <JuezHeart /></span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet
        open={commentFor !== null}
        onClose={() => setCommentFor(null)}
        title="Deja tu comentario"
        footer={
          <KButton
            size="lg"
            className="w-full"
            disabled={!text.trim()}
            onClick={async () => {
              if (commentFor && (await sendArena({ action: "juez-comment", songId: commentFor }, "", text)))
                setCommentFor(null);
            }}
          >
            Enviar comentario
          </KButton>
        }
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          rows={4}
          placeholder="¿Qué te pareció el tema?"
          className="w-full rounded-2xl border border-border bg-card p-3 text-sm"
        />
      </Sheet>
    </div>
  );
}
