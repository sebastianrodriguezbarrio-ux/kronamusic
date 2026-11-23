import { ArrowRight, Pause, Play, Swords, Trophy } from "lucide-react";
import { useMemo, useState } from "react";

import { DUELS, formatCount } from "@/lib/krona/data";
import { DUEL_VOTE_REWARD, GENRES, SNIPPET_SECONDS } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { Coin, FilterChips, GenreChip, KButton } from "../ui";
import { Waveform } from "../Waveform";

const FILTERS = ["Todos", ...GENRES] as const;
type Filter = (typeof FILTERS)[number];

export function Duels() {
  const { duelVotes, voteDuel } = useKrona();
  const [filter, setFilter] = useState<Filter>("Todos");
  const [index, setIndex] = useState(0);
  const list = useMemo(
    () => DUELS.filter((d) => filter === "Todos" || d.genre === filter),
    [filter],
  );
  const duel = list[index % Math.max(1, list.length)];
  const votedCount = Object.keys(duelVotes).length;

  if (!duel) return null;
  const voted = duelVotes[duel.id];
  const votesA = duel.votesA + (voted === "a" ? 1 : 0);
  const votesB = duel.votesB + (voted === "b" ? 1 : 0);
  const total = votesA + votesB;

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pb-6">
      <FilterChips
        options={FILTERS}
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setIndex(0);
        }}
      />

      <div className="mt-4 flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Duelo {(index % list.length) + 1} de {list.length}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <GenreChip genre={duel.genre} />
            <span className="text-xs text-muted-foreground">{formatCount(total)} votos</span>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
          <Coin /> +{DUEL_VOTE_REWARD} por voto
        </span>
      </div>

      <div key={duel.id} className="animate-screen relative mt-4 space-y-3">
        <Contender
          songId={duel.a}
          side="a"
          voted={voted}
          pct={votesA / total}
          onVote={() => voteDuel(duel.id, "a")}
        />
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-background bg-primary font-display text-sm font-black text-primary-foreground glow">
          VS
        </div>
        <Contender
          songId={duel.b}
          side="b"
          voted={voted}
          pct={votesB / total}
          onVote={() => voteDuel(duel.id, "b")}
        />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <Swords className="size-4 text-primary" />
          {votedCount} {votedCount === 1 ? "voto" : "votos"} hoy ·{" "}
          <span className="font-bold text-primary">+{votedCount * DUEL_VOTE_REWARD} Krones</span>
        </span>
        <KButton
          size="sm"
          variant={voted ? "primary" : "soft"}
          onClick={() => setIndex((i) => i + 1)}
        >
          {voted ? "Siguiente" : "Saltar"} <ArrowRight className="size-3.5" />
        </KButton>
      </div>
    </div>
  );
}

function Contender({
  songId,
  side,
  voted,
  pct,
  onVote,
}: {
  songId: string;
  side: "a" | "b";
  voted?: "a" | "b" | undefined;
  pct: number;
  onVote: () => void;
}) {
  const { song, artist } = useKrona();
  const player = usePlayer();
  const s = song(songId);
  if (!s) return null;
  const a = artist(s.artistId);
  const active = player.songId === s.id && player.mode === "snippet";
  const isPick = voted === side;
  const winning = voted && pct >= 0.5;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border bg-card p-3 transition-colors",
        isPick ? "border-primary" : "border-border",
      )}
    >
      {voted && (
        <div
          className={cn(
            "absolute inset-y-0 left-0 transition-[width] duration-700 ease-out",
            isPick ? "bg-primary/12" : "bg-foreground/5",
          )}
          style={{ width: `${pct * 100}%` }}
        />
      )}
      <div className="relative flex items-center gap-3">
        <button
          type="button"
          onClick={() => player.play(s.id, "snippet")}
          className="pressable relative size-[84px] shrink-0 overflow-hidden rounded-2xl"
          aria-label={active && player.playing ? `Pausar ${s.title}` : `Escuchar ${s.title}`}
        >
          <img src={s.cover} alt="" className="size-full object-cover" />
          <span className="absolute inset-0 flex items-center justify-center bg-scrim/40">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
              {active && player.playing ? (
                <Pause className="size-4 fill-current" />
              ) : (
                <Play className="ml-0.5 size-4 fill-current" />
              )}
            </span>
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Snippet {side.toUpperCase()}
          </p>
          <p className="truncate font-display text-base font-bold">{s.title}</p>
          <p className="truncate text-xs text-muted-foreground">{a.name}</p>
          <Waveform
            seed={s.id}
            bars={32}
            className="mt-1.5 h-6"
            active={active}
            progress={active ? player.position / SNIPPET_SECONDS : 0}
          />
        </div>
      </div>
      <div className="relative mt-3">
        {voted ? (
          <div className="flex h-10 items-center justify-between px-1">
            <span
              className={cn(
                "font-display text-2xl font-black tabular-nums",
                isPick ? "text-primary" : "text-foreground/70",
              )}
            >
              {Math.round(pct * 100)}%
            </span>
            <span className="flex items-center gap-1.5 text-xs font-bold">
              {winning && <Trophy className="size-4 text-gold" />}
              {isPick ? "Tu voto" : winning ? "Va ganando" : ""}
            </span>
          </div>
        ) : (
          <KButton size="lg" className="h-10 w-full" onClick={onVote}>
            Votar por este · <Coin className="bg-primary-foreground text-primary" /> +
            {DUEL_VOTE_REWARD}
          </KButton>
        )}
      </div>
    </div>
  );
}
