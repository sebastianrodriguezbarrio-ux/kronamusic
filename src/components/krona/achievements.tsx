import { Flame, Headphones, Rocket, Shield, Swords, Trophy } from "lucide-react";
import { useState } from "react";

import { ACHIEVEMENTS } from "@/lib/krona/data";
import { cn } from "@/lib/utils";

import { Sheet, toneSoft } from "./ui";

export const achievementIcons = {
  trophy: Trophy,
  swords: Swords,
  rocket: Rocket,
  shield: Shield,
  flame: Flame,
  headphones: Headphones,
};

type Achievement = (typeof ACHIEVEMENTS)[number];

export function AchievementDetail({ a }: { a: Achievement }) {
  const Icon = achievementIcons[a.icon as keyof typeof achievementIcons];
  return (
    <div className="flex flex-col items-center gap-3 pb-2 pt-2 text-center">
      <span
        className={cn(
          "flex size-24 items-center justify-center rounded-3xl border border-border",
          toneSoft[a.tone],
        )}
      >
        <Icon className="size-11" />
      </span>
      <p className="font-display text-xl font-bold">{a.label}</p>
      <p className="text-sm text-muted-foreground">{a.desc}</p>
      <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
        Desbloqueado
      </span>
    </div>
  );
}

/** Tappable row of achievements; tapping one opens its detail. */
export function AchievementRow({ items }: { items: Achievement[] }) {
  const [open, setOpen] = useState<Achievement | null>(null);
  return (
    <>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4">
        {items.map((a) => {
          const Icon = achievementIcons[a.icon as keyof typeof achievementIcons];
          return (
            <button
              type="button"
              key={a.id}
              onClick={() => setOpen(a)}
              className="pressable flex w-20 shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span
                className={cn(
                  "flex size-14 items-center justify-center rounded-2xl border border-border",
                  toneSoft[a.tone],
                )}
              >
                <Icon className="size-6" />
              </span>
              <span className="text-[10px] leading-tight font-semibold">{a.label}</span>
            </button>
          );
        })}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title="Logro">
        {open && <AchievementDetail a={open} />}
      </Sheet>
    </>
  );
}
