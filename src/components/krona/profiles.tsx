import { useNavigate } from "@tanstack/react-router";
import { MessageCircle, Pause, Play, Search, UserCheck, UserPlus, UserRoundX, X } from "lucide-react";
import { useState } from "react";
import { AchievementRow } from "./achievements";
import { artistLinks, artistOnline, OnlineDot, SocialLinkChips } from "./social-ui";
import { ClanBadge, GenreChip, inputClass, KAvatar, KButton, Sheet } from "./ui";
import { DUELS, formatCount, ME_ID, type Artist, type Tone } from "@/lib/krona/data";
import { duelWins, publishedAgo, topSongs, isSongArtist } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { SafetyActions } from "./SafetyActions";
import { matchesSearch } from "@/lib/krona/discovery";
import { canViewProfile } from "@/lib/krona/safety";

export function UserSearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { artists, socialError, socialLoading } = useKrona();
  const [q, setQ] = useState("");
  const term = q.trim().toLocaleLowerCase("es").replace(/^@/, "");
  const results = artists.filter((a) => matchesSearch(term, a.name, a.handle));
  return (
    <PeopleSheet open={open} onClose={onClose} title="Buscar usuarios" people={results}>
      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          aria-label="Nombre o usuario"
          className={cn(inputClass, "pr-10 pl-9")}
          placeholder="Nombre o @usuario"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <KButton
            size="iconSm"
            variant="ghost"
            aria-label="Borrar búsqueda"
            className="absolute top-1/2 right-1 -translate-y-1/2"
            onClick={() => setQ("")}
          >
            <X className="size-4" />
          </KButton>
        )}
      </div>
      {socialLoading && (
        <p role="status" className="text-xs text-muted-foreground">
          Cargando usuarios…
        </p>
      )}
      {socialError && (
        <p role="alert" className="text-xs text-hot">
          {socialError}
        </p>
      )}
    </PeopleSheet>
  );
}

export function PeopleSheet({
  open,
  onClose,
  title,
  people,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  people: Artist[];
  children?: React.ReactNode;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const { artist } = useKrona();
  const close = () => {
    setPickedId(null);
    onClose();
  };
  return (
    <>
      <Sheet open={open && !pickedId} onClose={close} title={title}>
        <div className="space-y-3 pt-1">
          {children}
          {!people.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay usuarios en esta lista.
            </p>
          )}
          <ul className="space-y-1">
            {people.map((a) => (
              <li key={a.id}>
                <KButton
                  variant="ghost"
                  className="h-auto w-full justify-start rounded-lg py-2 text-left"
                  onClick={() => setPickedId(a.id)}
                >
                  <span className="relative shrink-0">
                    <KAvatar artist={a} size={40} />
                    <OnlineDot online={artistOnline(a)} className="absolute right-0 bottom-0 size-2.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{a.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {a.handle} · {a.role}
                    </span>
                  </span>
                </KButton>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
      <ArtistProfileSheet
        artist={pickedId && open ? artist(pickedId) : null}
        onClose={() => setPickedId(null)}
      />
    </>
  );
}

export function ArtistProfileSheet({
  artist: a,
  onClose,
}: {
  artist: Artist | null;
  onClose: () => void;
}) {
  const { songs, clans, following, toggleFollow, openDirectChat, artists, followers, user, interactionBlocked } =
    useKrona();
  const player = usePlayer();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!a) return null;
  if (!canViewProfile(interactionBlocked, a.id)) {
    return (
      <Sheet open onClose={onClose} title="Perfil">
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-elevated text-muted-foreground">
            <UserRoundX className="size-8" />
          </span>
          <p className="font-display text-lg font-bold">Usuario no encontrado</p>
          <p className="text-sm text-muted-foreground">Este perfil no está disponible.</p>
          <KButton variant="outline" onClick={onClose}>Volver</KButton>
        </div>
      </Sheet>
    );
  }
  const mine = a.id === ME_ID;
  const theirSongs = songs.filter((s) => isSongArtist(s, a.id));
  const plays = theirSongs.reduce((n, s) => n + s.plays, 0);
  const clan = clans.find((c) => c.memberIds.includes(a.id));
  const wins = duelWins(DUELS, new Set(theirSongs.map((s) => s.id)));
  const first = [...theirSongs].sort((x, y) => (x.createdAt ?? 0) - (y.createdAt ?? 0))[0];
  const earned: { id: string; label: string; desc: string; icon: string; tone: Tone }[] = [];
  if (first)
    earned.push({
      id: "first",
      label: "Mi primer tema",
      desc: `«${first.title}» · ${publishedAgo(first.createdAt, Date.now())}`,
      icon: "rocket",
      tone: "sky",
    });
  if (wins.length)
    earned.push({
      id: "duels",
      label: `${wins.length} duelos ganados`,
      desc: wins
        .map((w) => {
          const rival = songs.find((s) => s.id === w.rival);
          return `${rival?.byline?.name ?? artists.find((p) => p.id === rival?.artistId)?.name ?? "Rival"} · ${rival?.title ?? "Tema"} · margen ${w.margin}%`;
        })
        .join("; "),
      icon: "swords",
      tone: "lime",
    });
  if (clan)
    earned.push({
      id: "clan",
      label: "Miembro de clan",
      desc: clan.name,
      icon: "shield",
      tone: "violet",
    });
  if (plays > 0)
    earned.push({
      id: "plays",
      label: `${formatCount(plays)} reproducciones`,
      desc: `${plays.toLocaleString("es")} reproducciones entre todos sus temas.`,
      icon: "headphones",
      tone: "lime",
    });
  const streak = "streak" in a && typeof a.streak === "number" ? a.streak : 0;
  if (streak > 0)
    earned.push({
      id: "streak",
      label: `Racha ${streak} días`,
      desc: `${streak} días seguidos en KRONA.`,
      icon: "flame",
      tone: "hot",
    });
  if (theirSongs.length)
    earned.push({
      id: "top",
      label: "Top 10",
      desc: topSongs(theirSongs)
        .map((s, i) => `${i + 1}. ${s.title} · ${formatCount(s.plays)} reproducciones`)
        .join("; "),
      icon: "trophy",
      tone: "gold",
    });
  const countFollowers = mine
    ? followers.length
    : artists.filter(
        (p) => "following" in p && Array.isArray(p.following) && p.following.includes(a.id),
      ).length;
  const countFollowing = mine
    ? following.size
    : "following" in a && Array.isArray(a.following)
      ? a.following.length
      : 0;
  return (
    <Sheet open onClose={onClose} title="Perfil">
      <div className="space-y-4 pt-1">
        <div className="flex justify-end"><SafetyActions id={a.id} owner={a.id} label={a.name} /></div>
        <div className="flex items-center gap-3">
          <span className="relative shrink-0">
            <KAvatar artist={a} size={64} />
            <OnlineDot online={artistOnline(a)} className="absolute right-0.5 bottom-0.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-bold">{a.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {a.handle} · {a.city}
            </p>
            <div className="mt-1">
              <GenreChip genre={a.genre} />
            </div>
          </div>
        </div>
        {"bio" in a && typeof a.bio === "string" && (
          <p className="text-sm text-muted-foreground">{a.bio}</p>
        )}
        <SocialLinkChips links={artistLinks(a)} ownerId={a.id} />
        <div className="flex justify-around border-y border-border py-3 text-center">
          {[
            { v: theirSongs.length, l: "temas" },
            { v: countFollowing, l: "seguidos" },
            { v: countFollowers, l: "seguidores" },
          ].map((s) => (
            <div key={s.l}>
              <p className="font-display font-bold">{formatCount(s.v)}</p>
              <p className="text-xs text-muted-foreground">{s.l}</p>
            </div>
          ))}
        </div>
        {clan ? (
          <div className="flex items-center gap-2">
            <ClanBadge badge={clan.badge} tone={clan.tone} size={32} />
            <p className="text-sm font-bold">{clan.name}</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Sin clan</p>
        )}
        {!mine && a.id !== user?.uid && (
          <div className="flex flex-wrap gap-2">
            <KButton
              variant={following.has(a.id) ? "outline" : "primary"}
              className="flex-1"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await toggleFollow(a.id);
                setBusy(false);
              }}
            >
              {following.has(a.id) ? (
                <UserCheck className="size-4" />
              ) : (
                <UserPlus className="size-4" />
              )}
              {following.has(a.id) ? "Siguiendo" : "Seguir"}
            </KButton>
            <KButton
              variant="outline"
              className="flex-1"
              onClick={() => {
                const id = openDirectChat(a.id);
                onClose();
                void navigate({ to: "/mensajes/$chatId", params: { chatId: id } });
              }}
            >
              <MessageCircle className="size-4" />
              Mensaje
            </KButton>
          </div>
        )}
        <section>
          <h3 className="font-display text-sm font-bold">Logros</h3>
          {earned.length ? (
            <AchievementRow items={earned} />
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Aún no tiene logros.</p>
          )}
        </section>
        <section>
          <h3 className="font-display text-sm font-bold">Canciones</h3>
          {!theirSongs.length && (
            <p className="mt-2 text-xs text-muted-foreground">Aún no ha publicado canciones.</p>
          )}
          <ul className="mt-2 space-y-2">
            {theirSongs.map((s) => (
              <li key={s.id} className="flex items-center gap-3 border-b border-border py-2">
                <img src={s.cover} alt="" className="size-10 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{s.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatCount(s.likes)} likes · {formatCount(s.plays)} reproducciones
                  </p>
                </div>
                <KButton
                  size="iconSm"
                  variant="soft"
                  aria-label={`Reproducir ${s.title}`}
                  onClick={() => player.play(s.id, "snippet")}
                >
                  {player.songId === s.id && player.playing ? (
                    <Pause className="size-4" />
                  ) : (
                    <Play className="size-4" />
                  )}
                </KButton>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
