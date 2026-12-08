import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

import { CommentsSheet } from "@/components/krona/arena/CommentsSheet";
import { Duels } from "@/components/krona/arena/Duels";
import { FeedCard } from "@/components/krona/arena/FeedCard";
import { ShareSheet } from "@/components/krona/arena/ShareSheet";
import { Segmented, KButton, inputClass } from "@/components/krona/ui";
import { matchesSearch } from "@/lib/krona/discovery";
import { interleaveAds, recommendFeed, sortFeed } from "@/lib/krona/rules";
import { RewardAdCard } from "@/components/krona/premium";
import { arenaFeed } from "@/lib/krona/arena";
import { useKrona } from "@/lib/krona/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Arena · KRONA" },
      {
        name: "description",
        content:
          "Escucha temas completos, demos de 30 segundos y duelos urbanos con votación de 24 horas en KRONA.",
      },
      { property: "og:title", content: "Arena · KRONA" },
      {
        property: "og:description",
        content: "Lanzamientos completos, demos y batallas 1v1 entre artistas urbanos emergentes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Arena,
  validateSearch: (search: Record<string, unknown>): { song?: string } => typeof search["song"] === "string" ? { song: search["song"] } : {},
});

function Arena() {
  const [tab, setTab] = useState<"para-ti" | "demos" | "duelos">("para-ti");
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [shareFor, setShareFor] = useState<string | null>(null);
  const { songs, artist, listeningHistory, verified } = useKrona();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const { song: sharedSong } = Route.useSearch();
  const feedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = songs.find((s) => s.id === sharedSong);
    if (target) { setTab(target.mode === "Demo (Feedback)" ? "demos" : "para-ti"); setQuery(""); }
  }, [sharedSong, songs]);
  useEffect(() => {
    if (!sharedSong) return;
    const target = Array.from(feedRef.current?.children ?? []).find((el) => el.getAttribute("data-song-id") === sharedSong);
    target?.scrollIntoView({ block: "start" });
  }, [tab, sharedSong, songs]);
  const candidates = arenaFeed(songs, tab === "demos");
  const feed = (tab === "para-ti" ? recommendFeed(candidates, songs, listeningHistory, Date.now()) : sortFeed(candidates, Date.now()))
    .filter((s) => matchesSearch(query, s.title, artist(s.artistId).name, artist(s.artistId).handle));

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pt-1 pb-3">
        <div className="mb-2 flex items-center gap-2"><h1 className="min-w-0 flex-1 font-display text-lg font-bold">Arena</h1><KButton variant="ghost" size="iconSm" aria-label="Buscar temas o artistas" onClick={() => setSearching((v) => !v)}><Search className="size-4" /></KButton></div>
        {searching && <div className="mb-2 flex gap-2"><input className={inputClass} aria-label="Buscar temas o artistas" placeholder="Tema, artista o @usuario" value={query} onChange={(e) => setQuery(e.target.value)} /><KButton variant="ghost" size="icon" aria-label="Borrar búsqueda" onClick={() => setQuery("")}><X className="size-4" /></KButton></div>}
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "para-ti", label: "Para Ti" },
            { value: "demos", label: "Demos" },
            { value: "duelos", label: "Duelos 1v1" },
          ]}
        />
      </div>
      <div key={tab} className="animate-screen min-h-0 flex-1">
        {tab !== "duelos" ? (
          <div ref={feedRef} className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto px-3">
            {!feed.length && (
              <p className="px-3 py-12 text-center text-sm text-muted-foreground">
                {query ? "No hay resultados" : tab === "demos" ? "Todavía no hay demos" : "Todavía no hay lanzamientos"}
              </p>
            )}
            {interleaveAds(feed, verified).map((entry) => entry.kind === "ad" ? (
              <div key={`ad-${entry.slot}`} className="snap-start py-3">
                <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Patrocinado</p>
                <RewardAdCard />
              </div>
            ) : (
              <div key={entry.item.id} data-song-id={entry.item.id} className="h-full snap-start pb-3">
                <FeedCard
                  song={entry.item}
                  onComments={() => setCommentsFor(entry.item.id)}
                  onShare={() => setShareFor(entry.item.id)}
                />
              </div>
            ))}
          </div>
        ) : (
          <Duels />
        )}
      </div>
      <CommentsSheet songId={commentsFor} onClose={() => setCommentsFor(null)} />
      <ShareSheet songId={shareFor} onClose={() => setShareFor(null)} />
    </div>
  );
}
