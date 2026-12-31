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
import { NativeFeedCard } from "@/components/krona/arena/NativeFeedCard";
import { arenaFeed } from "@/lib/krona/arena";
import { useKrona } from "@/lib/krona/store";
import { useLastVisit } from "@/lib/krona/lastVisit";
import { getSharedSong } from "@/lib/krona/share.functions";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { song?: string } => typeof search["song"] === "string" ? { song: search["song"] } : {},
  loaderDeps: ({ search }) => ({ song: search.song }),
  // A shared link (?song=…) previews that song; anything that fails falls back to the Arena preview.
  loader: async ({ deps }) => (deps.song && /^[A-Za-z0-9._-]{1,64}$/.test(deps.song) ? await getSharedSong({ data: { id: deps.song } }).catch(() => null) : null),
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} · ${loaderData.artist} · KRONA` : "Arena · KRONA";
    const description = loaderData
      ? `Escucha «${loaderData.title}» de ${loaderData.artist} en KRONA.`
      : "Escucha temas completos, demos de 30 segundos y duelos urbanos con votación de 24 horas en KRONA.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: loaderData ? description : "Lanzamientos completos, demos y batallas 1v1 entre artistas urbanos emergentes." },
        { property: "og:type", content: loaderData ? "music.song" : "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData?.cover ? [{ property: "og:image", content: loaderData.cover }, { name: "twitter:image", content: loaderData.cover }] : []),
      ],
    };
  },
  component: Arena,
});

function Arena() {
  const [tab, setTab] = useState<"para-ti" | "demos" | "duelos">("para-ti");
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [shareFor, setShareFor] = useState<string | null>(null);
  const { songs, artist, listeningHistory, verified, user } = useKrona();
  const lastVisit = useLastVisit(user?.uid);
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
  const feed = (tab === "para-ti" ? recommendFeed(candidates, songs, listeningHistory, Date.now(), lastVisit) : sortFeed(candidates, Date.now()))
    .filter((s) => matchesSearch(query, s.title, artist(s.artistId).name, artist(s.artistId).handle));

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pt-1 pb-3 md:mx-auto md:w-full md:max-w-7xl md:px-6 md:pt-4">
        <div className="mb-2 flex items-center gap-2"><h1 className="min-w-0 flex-1 font-display text-lg font-bold md:text-2xl">Arena</h1><KButton variant="ghost" size="iconSm" aria-label="Buscar temas o artistas" onClick={() => setSearching((v) => !v)}><Search className="size-4" /></KButton></div>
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
          <div
            ref={feedRef}
            className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto px-3 md:mx-auto md:grid md:w-full md:max-w-7xl md:snap-none md:auto-rows-[560px] md:grid-cols-2 md:gap-4 md:px-6 md:pb-6 xl:grid-cols-3"
          >
            {!feed.length && (
              <p className="px-3 py-12 text-center text-sm text-muted-foreground md:col-span-full">
                {query ? "No hay resultados" : tab === "demos" ? "Todavía no hay demos" : "Todavía no hay lanzamientos"}
              </p>
            )}
            {interleaveAds(feed, verified).map((entry) => entry.kind === "ad" ? (
              <NativeFeedCard key={`ad-${entry.slot}`} />
            ) : (
              <div key={entry.item.id} data-song-id={entry.item.id} className="h-full snap-start pb-3 md:pb-0">
                <FeedCard
                  song={entry.item}
                  onComments={() => setCommentsFor(entry.item.id)}
                  onShare={() => setShareFor(entry.item.id)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="h-full md:mx-auto md:w-full md:max-w-4xl">
            <Duels />
          </div>
        )}
      </div>
      <CommentsSheet songId={commentsFor} onClose={() => setCommentsFor(null)} />
      <ShareSheet songId={shareFor} onClose={() => setShareFor(null)} />
    </div>
  );
}
