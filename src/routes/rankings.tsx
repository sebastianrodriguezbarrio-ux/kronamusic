import { createFileRoute } from "@tanstack/react-router";
import { Heart, Pause, Play } from "lucide-react";
import { useMemo, useState } from "react";

import { ArtistProfileSheet } from "@/components/krona/profiles";
import {
  ClanBadge,
  KButton,
  FilterChips,
  GenreChip,
  KAvatar,
  ScreenTitle,
  Segmented,
  Trend,
  Verified,
} from "@/components/krona/ui";
import { EqBars } from "@/components/krona/Waveform";
import { formatCount, ME_ID, type Artist } from "@/lib/krona/data";
import { clanLikes, GENRES, rankArtists, isSongArtist } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/rankings")({
  head: () => ({
    meta: [
      { title: "Rankings · KRONA" },
      {
        name: "description",
        content:
          "Top artistas, canciones y clanes de KRONA; clanes clasificados por likes de sus miembros.",
      },
      { property: "og:title", content: "Rankings · KRONA" },
      {
        property: "og:description",
        content: "Artistas, temas y clanes destacados en KRONA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Rankings,
});

const FILTERS = ["Todos", ...GENRES] as const;
type Filter = (typeof FILTERS)[number];

const posColor = ["text-gold", "text-silver", "text-bronze"];

function Rankings() {
  const [view, setView] = useState<"artistas" | "temas" | "clanes">("artistas");
  const [filter, setFilter] = useState<Filter>("Todos");
  const { artists, songs, artist, profile, clans, myClanId } = useKrona();
  const [picked, setPicked] = useState<Artist | null>(null);
  const topClans = [...clans]
    .filter((c) => filter === "Todos" || c.focus === filter)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "es"));
  const player = usePlayer();

  const topArtists = useMemo(
    () =>
      rankArtists(
        artists
          .filter((a) => a.role === "Artista")
          .filter((a) => a.id !== ME_ID || profile.prefs.showInRankings)
          .filter((a) => filter === "Todos" || a.genre === filter),
        songs,
      ),
    [artists, songs, filter, profile.prefs.showInRankings],
  );
  const topSongs = useMemo(
    () =>
      songs
        .filter((s) => filter === "Todos" || s.genre === filter)
        .sort((a, b) => b.plays - a.plays),
    [songs, filter],
  );
  const artistLikes = useMemo(
    () => new Map(artists.map((a) => [a.id, clanLikes([a.id], songs)])),
    [artists, songs],
  );

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pb-6 md:px-6">
      <div className="md:mx-auto md:max-w-6xl">
        <ScreenTitle>Rankings</ScreenTitle>
        <ArtistProfileSheet artist={picked} onClose={() => setPicked(null)} />
        <Segmented
          className="mt-4"
          value={view}
          onChange={setView}
          options={[
            { value: "artistas", label: "Top Artistas" },
            { value: "temas", label: "Top Temas" },
            { value: "clanes", label: "Top Clanes" },
          ]}
        />
        <FilterChips className="mt-3" options={FILTERS} value={filter} onChange={setFilter} />

        <ol key={`${view}-${filter}`} className="animate-screen mt-4 space-y-2 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 xl:grid-cols-3">
          {view === "artistas"
            ? topArtists.map((a, i) => {
                return (
                  <li
                    key={a.id}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border bg-card p-3",
                      a.id === ME_ID
                        ? "border-primary/60"
                        : i < 3
                          ? "border-border-strong"
                          : "border-border",
                    )}
                  >
                    <span
                      className={cn(
                        "w-6 text-center font-display text-lg font-black tabular-nums",
                        posColor[i] ?? "text-muted-foreground",
                      )}
                    >
                      {i + 1}
                    </span>
                    <KAvatar artist={a} size={44} className={cn(i === 0 && "ring-2 ring-gold")} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 truncate text-sm font-bold">
                        <KButton
                          variant="ghost"
                          className="h-auto max-w-full p-0 text-sm"
                          onClick={() => setPicked(a)}
                        >
                          <span className="truncate">{a.name}</span>
                        </KButton>
                        {a.verified && <Verified />}
                        {a.id === ME_ID && (
                          <span className="ml-1 rounded-full bg-primary px-1.5 text-[10px] font-black text-primary-foreground">
                            TÚ
                          </span>
                        )}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <GenreChip genre={a.genre} />
                        <span className="truncate text-xs text-muted-foreground">{a.city}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-display text-sm font-bold tabular-nums">
                        {formatCount(artistLikes.get(a.id) ?? 0)}
                      </span>
                      <span className="text-[10px] text-muted-foreground">likes</span>
                      <span className="flex items-center gap-1 text-xs font-semibold tabular-nums text-primary">
                        <Play className="size-3 shrink-0" aria-hidden="true" />
                        {formatCount(
                          songs.filter((s) => isSongArtist(s, a.id)).reduce((n, s) => n + s.plays, 0),
                        )}{" "}
                        reprod.
                      </span>
                      <Trend value={a.trend} />
                    </div>
                  </li>
                );
              })
            : view === "temas"
              ? topSongs.map((s, i) => {
                  const a = artist(s.artistId);
                  const active = player.songId === s.id;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => player.play(s.id, "snippet")}
                        className={cn(
                          "pressable flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left",
                          active
                            ? "border-primary/60"
                            : i < 3
                              ? "border-border-strong"
                              : "border-border",
                        )}
                      >
                        <span
                          className={cn(
                            "w-6 text-center font-display text-lg font-black tabular-nums",
                            posColor[i] ?? "text-muted-foreground",
                          )}
                        >
                          {i + 1}
                        </span>
                        <span className="relative size-12 shrink-0 overflow-hidden rounded-xl">
                          <img
                            src={s.cover}
                            alt=""
                            className="size-full object-cover"
                            loading="lazy"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-scrim/50">
                            {active && player.playing ? (
                              <Pause className="size-4 fill-current" />
                            ) : (
                              <Play className="size-4 fill-current" />
                            )}
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-bold">
                            {active && player.playing && <EqBars />}
                            <span className="truncate">{s.title}</span>
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <GenreChip genre={s.genre} />
                            <span className="truncate text-xs text-muted-foreground">{a.name}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="font-display text-sm font-bold tabular-nums">
                            {formatCount(s.plays)}
                          </span>
                          <span className="text-[10px] text-muted-foreground">reprod.</span>
                          <span className="flex items-center gap-1 text-xs font-semibold tabular-nums text-primary">
                            <Heart className="size-3 shrink-0" aria-hidden="true" />
                            {formatCount(s.likes)} likes
                          </span>
                          <Trend value={s.trend} />
                        </div>
                      </button>
                    </li>
                  );
                })
              : topClans.map((c, i) => (
                  <li
                    key={c.id}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border bg-card p-3",
                      c.id === myClanId ? "border-primary/60" : "border-border",
                    )}
                  >
                    <span
                      className={cn(
                        "w-6 shrink-0 text-center font-display text-lg font-black tabular-nums",
                        posColor[i] ?? "text-muted-foreground",
                      )}
                    >
                      {i + 1}
                    </span>
                    <ClanBadge badge={c.badge} tone={c.tone} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{c.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {c.memberIds.length} miembros · {c.focus}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display font-bold">{formatCount(c.points)}</p>
                      <p className="text-[10px] text-muted-foreground">likes</p>
                    </div>
                  </li>
                ))}
          {(view === "artistas" ? topArtists : view === "temas" ? topSongs : topClans).length ===
            0 && (
            <li className="py-10 text-center text-sm text-muted-foreground md:col-span-full">
              Aún no hay nadie en este género.
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
