import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { CommentsSheet } from "@/components/krona/arena/CommentsSheet";
import { Duels } from "@/components/krona/arena/Duels";
import { FeedCard } from "@/components/krona/arena/FeedCard";
import { ShareSheet } from "@/components/krona/arena/ShareSheet";
import { FeedAdCard } from "@/components/krona/premium";
import { Segmented } from "@/components/krona/ui";
import { interleaveAds } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Arena · KRONA" },
      {
        name: "description",
        content: "Descubre temas urbanos emergentes, vota en duelos 1v1 y gana Krones en KRONA.",
      },
      { property: "og:title", content: "Arena · KRONA" },
      {
        property: "og:description",
        content: "Feed de trap, reggaetón, R&B, rap y drill emergente con duelos 1v1.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Arena,
});

function Arena() {
  const [tab, setTab] = useState<"para-ti" | "duelos">("para-ti");
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [shareFor, setShareFor] = useState<string | null>(null);
  const { songs, verified } = useKrona();
  const feed = [...songs].sort((a, b) => Number(!!b.boosted) - Number(!!a.boosted));

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 pt-1 pb-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "para-ti", label: "Para Ti" },
            { value: "duelos", label: "Duelos 1v1" },
          ]}
        />
      </div>
      <div key={tab} className="animate-screen min-h-0 flex-1">
        {tab === "para-ti" ? (
          <div className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto px-3">
            {interleaveAds(feed, verified).map((e) =>
              e.kind === "ad" ? (
                <div key={`ad-${e.slot}`} className="h-full snap-start pb-3">
                  <FeedAdCard slot={e.slot} />
                </div>
              ) : (
                <div key={e.item.id} className="h-full snap-start pb-3">
                  <FeedCard
                    song={e.item}
                    onComments={() => setCommentsFor(e.item.id)}
                    onShare={() => setShareFor(e.item.id)}
                  />
                </div>
              ),
            )}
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
