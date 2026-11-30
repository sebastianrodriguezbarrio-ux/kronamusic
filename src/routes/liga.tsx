import { createFileRoute } from "@tanstack/react-router";
import { Disc3, Mic2, Users, X } from "lucide-react";
import { useState } from "react";

import { ScreenTitle } from "@/components/krona/ui";

export const Route = createFileRoute("/liga")({
  head: () => ({
    meta: [
      { title: "Liga · KRONA" },
      { name: "description", content: "Liga de KRONA: Single, Álbum y Featuring." },
      { property: "og:title", content: "Liga · KRONA" },
      { property: "og:description", content: "Liga de KRONA: Single, Álbum y Featuring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Liga,
});

const SECTIONS = [
  { id: "single", label: "Single", icon: Mic2 },
  { id: "album", label: "Álbum", icon: Disc3 },
  { id: "featuring", label: "Featuring", icon: Users },
] as const;

function Liga() {
  const [open, setOpen] = useState<string | null>(null);
  const section = SECTIONS.find((s) => s.id === open);

  if (section) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center bg-background px-8 text-center">
        <button
          type="button"
          onClick={() => setOpen(null)}
          aria-label="Cerrar"
          className="pressable absolute top-3 right-4 flex size-10 items-center justify-center rounded-full bg-card text-foreground"
        >
          <X className="size-5" />
        </button>
        <p className="font-display text-sm font-bold uppercase tracking-widest text-primary">{section.label}</p>
        <h2 className="mt-3 font-display text-2xl font-bold">Estamos trabajando en esta sección, vuelva más tarde</h2>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 pb-8 pt-1">
      <ScreenTitle>Liga</ScreenTitle>
      <div className="mt-6 flex flex-col gap-3">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setOpen(s.id)}
            className="pressable flex items-center gap-4 rounded-2xl border border-border bg-card p-5 text-left"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <s.icon className="size-6" />
            </span>
            <span className="font-display text-lg font-bold">{s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
