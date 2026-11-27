import {
  ExternalLink,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Rocket,
  Send,
  Check,
} from "lucide-react";
import { useState } from "react";
import { useConnection } from "@/lib/krona/connectivity";

import { formatCount, formatTime, ME_ID, type Song } from "@/lib/krona/data";
import { DEMO_SECONDS, EXTERNAL_LISTEN_REWARD } from "@/lib/krona/rules";
import { commentCount } from "@/lib/krona/conversations";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { canContact } from "@/lib/krona/safety";

import { GenreChip, KAvatar, KButton, Verified } from "../ui";
import { ProfileTap } from "../social-ui";
import { TrackCredits } from "../TrackCredits";
import { SafetyActions } from "../SafetyActions";
import { EqBars, Waveform } from "../Waveform";

export function FeedCard({
  song,
  onComments,
  onShare,
}: {
  song: Song;
  onComments: () => void;
  onShare: () => void;
}) {
  const { artist, liked, toggleLike, following, toggleFollow, rewardExternalListen, comments, interactionBlocked, safetyReady, user, requireNetwork } =
    useKrona();
  const player = usePlayer();
  const online = useConnection();
  const a = artist(song.artistId);
  const isLiked = liked.has(song.id);
  const isCurrent = player.songId === song.id;
  const snippetActive = isCurrent && player.mode === "snippet";
  const fullActive = isCurrent && player.mode === "full";
  const isDemo = song.mode === "Demo (Feedback)";
  const playbackMode = isDemo ? "snippet" : "full";
  const active = isDemo ? snippetActive : fullActive;
  const length = isDemo ? Math.min(DEMO_SECONDS, song.duration) : song.duration;
  const progress = active ? player.position / (player.duration || length) : 0;
  const [burst, setBurst] = useState(0);

  const actions = [
    {
      key: "like",
      label: formatCount(song.likes),
      aria: isLiked ? "Quitar voto" : "Votar",
      icon: <Heart className={cn("size-6", isLiked && "fill-primary text-primary")} />,
      onClick: () => {
        toggleLike(song.id);
        setBurst((b) => b + 1);
      },
      animKey: burst,
    },
    {
      key: "comments",
      label: formatCount(commentCount(comments, song.id)),
      aria: "Comentarios",
      icon: <MessageCircle className="size-6" />,
      onClick: onComments,
    },
    {
      key: "share",
      label: formatCount(song.shares),
      aria: "Compartir",
      icon: <Send className="size-6" />,
      onClick: onShare,
    },
  ];

  return (
    <article className="relative h-full overflow-hidden rounded-[28px] border border-border bg-card">
      {song.videoUrl && online ? (
        <video
          src={song.videoUrl}
          poster={song.cover}
          className="absolute inset-0 size-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          aria-label={`Video de ${song.title}`}
        />
      ) : (
        <img
          src={song.cover}
          alt={`Portada de ${song.title}`}
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
        />
      )}
      <div className="bg-top-fade absolute inset-x-0 top-0 h-28" />
      <div className="bg-cover-fade absolute inset-0" />
      <div className="absolute top-3 right-3 z-10"><SafetyActions id={song.id} owner={song.artistId} label={song.title} /></div>

      {/* Top badges */}
      <div className="absolute top-3 left-3 flex gap-1.5">
        {song.mode !== "Lanzamiento" && (
          <span className="glass rounded-full border border-border-strong px-2.5 py-1 text-[11px] font-bold">
            {song.mode === "Demo (Feedback)" ? "Demo · Feedback" : "Reto / Batalla"}
          </span>
        )}
        {song.videoUrl && (
          <span className="glass rounded-full border border-border-strong px-2.5 py-1 text-[11px] font-bold">
            Video
          </span>
        )}
        {song.boostedAt && Date.now() - song.boostedAt < 5 * 60 * 60 * 1000 && (
          <span className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-black text-primary-foreground">
            <Rocket className="size-3" /> Impulsado
          </span>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-4">
        <div className="flex items-end gap-3">
          {/* Info */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <ProfileTap id={a.id} label={a.name}>
                <KAvatar artist={a} size={34} />
                <span className="truncate text-sm font-bold">{a.name}</span>
              </ProfileTap>
              {a.verified && <Verified />}
              {song.artistId !== ME_ID && song.artistId !== user?.uid && safetyReady && canContact(interactionBlocked, a.id) && (
                <KButton
                  type="button"
                  size="sm"
                  variant={following.has(a.id) ? "ghost" : "primary"}
                  onClick={() => toggleFollow(a.id)}
                  className={cn(
                    "pressable flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-bold",
                    following.has(a.id)
                      ? "bg-foreground/15 text-foreground"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  {following.has(a.id) ? (
                    <Check className="size-3" />
                  ) : (
                    <Plus className="size-3" strokeWidth={3} />
                  )}
                  {following.has(a.id) ? "Siguiendo" : "Seguir"}
                </KButton>
              )}
            </div>
            <TrackCredits song={song} />
            <h2 className="font-display text-[26px] leading-[1.05] font-bold tracking-tight">
              {song.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-foreground/70">
              <GenreChip genre={song.genre} />
              <span>{song.bpm} BPM</span>
              <span>·</span>
              <span>{formatCount(song.plays)} reproducciones</span>
            </div>
          </div>

          {/* Action column */}
          <div className="mr-1 flex w-14 shrink-0 flex-col items-center gap-3.5">
            {actions.map((act) => (
              <div key={act.key} className="flex w-full flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={act.onClick}
                  aria-label={act.aria}
                  className="pressable glass flex size-12 items-center justify-center rounded-full border border-border-strong"
                >
                  <span
                    key={act.animKey}
                    className={cn(act.animKey ? "animate-pop" : undefined, "flex")}
                  >
                    {act.icon}
                  </span>
                </button>
                <span className="w-full text-center text-[11px] font-bold tabular-nums">
                  {act.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Snippet waveform */}
        <div className="glass flex items-center gap-3 rounded-2xl border border-border-strong p-2.5 pr-3.5">
          <button
            type="button"
            onClick={() => player.play(song.id, playbackMode)}
            aria-label={
              active && player.playing
                ? "Pausar tema"
                : isDemo
                  ? "Reproducir demo"
                  : "Reproducir tema completo"
            }
            className="pressable flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            {active && player.playing ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="ml-0.5 size-4 fill-current" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <Waveform
              seed={song.id}
              progress={progress}
              active={active}
              className="h-8"
              onSeek={(f) => {
                if (!active) player.play(song.id, playbackMode);
                else player.seek(f);
              }}
            />
          </div>
          <span className="flex w-10 shrink-0 flex-col items-end text-[10px] font-bold text-foreground/70 tabular-nums">
            {active && player.playing ? (
              <EqBars />
            ) : (
              <span className="text-primary">{isDemo ? "30s" : "Completo"}</span>
            )}
            {formatTime(active ? player.position : length)}
          </span>
        </div>

        {song.link ? (
          <KButton
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              if (!requireNetwork()) return;
              window.open(song.link?.url, "_blank", "noopener,noreferrer");
              rewardExternalListen(song.id);
            }}
          >
            <ExternalLink className="size-4" />
            Tema completo en {song.link.platform}
            <span className="text-xs font-bold">+{EXTERNAL_LISTEN_REWARD} Krones</span>
          </KButton>
        ) : null}
      </div>
    </article>
  );
}
