import { createFileRoute } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";
import { useMemo, useState } from "react";

import { InlineAd } from "@/components/krona/premium";
import {
  FilterChips,
  GenreChip,
  KAvatar,
  ScreenTitle,
  Segmented,
  Trend,
  Verified,
} from "@/components/krona/ui";
import { EqBars } from "@/components/krona/Waveform";
import { formatCount, ME_ID } from "@/lib/krona/data";
import { GENRES, interleaveAds } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/rankings")({
  head: () => ({
    meta: [
      { title: "Rankings · KRONA" },
      {
        name: "description",
        content: "Top artistas y top temas urbanos por género: trap, reggaetón, R&B, rap y drill.",
      },
      { property: "og:title", content: "Rankings · KRONA" },
      {
        property: "og:description",
        content: "Quién manda esta semana en la escena urbana emergente.",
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
  const [view, setView] = useState<"artistas" | "temas">("artistas");
  const [filter, setFilter] = useState<Filter>("Todos");
  const { artists, songs, artist, profile, verified } = useKrona();
  const player = usePlayer();

  const topArtists = useMemo(
    () =>
      artists
        .filter((a) => a.role === "Artista")
        .filter((a) => a.id !== ME_ID || profile.prefs.showInRankings)
        .filter((a) => filter === "Todos" || a.genre === filter)
        .sort((a, b) => b.votes - a.votes),
    [artists, filter, profile.prefs.showInRankings],
  );
  const topSongs = useMemo(
    () =>
      songs
        .filter((s) => filter === "Todos" || s.genre === filter)
        .sort((a, b) => b.plays - a.plays),
    [songs, filter],
  );

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pb-6">
      <ScreenTitle>Rankings</ScreenTitle>
      <p className="mt-0.5 text-xs text-muted-foreground">Semana 47 · se reinicia en 2d 14h</p>
      <Segmented
        className="mt-4"
        value={view}
        onChange={setView}
        options={[
          { value: "artistas", label: "Top Artistas" },
          { value: "temas", label: "Top Temas" },
        ]}
      />
      <FilterChips className="mt-3" options={FILTERS} value={filter} onChange={setFilter} />

      <ol key={`${view}-${filter}`} className="animate-screen mt-4 space-y-2">
        {view === "artistas"
          ? interleaveAds(topArtists, verified).map((e) => {
              if (e.kind === "ad")
                return (
                  <li key={`ad-${e.slot}`}>
                    <InlineAd slot={e.slot} />
                  </li>
                );
              const { item: a, index: i } = e;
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
                      <span className="truncate">{a.name}</span>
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
                      {formatCount(a.votes)}
                    </span>
                    <span className="text-[10px] text-muted-foreground">votos</span>
                    <Trend value={a.trend} />
                  </div>
                </li>
              );
            })
          : interleaveAds(topSongs, verified).map((e) => {
              if (e.kind === "ad")
                return (
                  <li key={`ad-${e.slot}`}>
                    <InlineAd slot={e.slot} />
                  </li>
                );
              const { item: s, index: i } = e;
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
                      <img src={s.cover} alt="" className="size-full object-cover" loading="lazy" />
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
                      <Trend value={s.trend} />
                    </div>
                  </button>
                </li>
              );
            })}
        {(view === "artistas" ? topArtists : topSongs).length === 0 && (
          <li className="py-10 text-center text-sm text-muted-foreground">
            Aún no hay nadie en este género.
          </li>
        )}
      </ol>
    </div>
  );
}
