import { useMemo } from "react";

import { waveformFor } from "@/lib/krona/data";
import { cn } from "@/lib/utils";

export function Waveform({
  seed,
  progress = 0,
  bars = 48,
  active,
  className,
  onSeek,
}: {
  seed: string;
  progress?: number;
  bars?: number;
  active?: boolean;
  className?: string;
  onSeek?: (fraction: number) => void;
}) {
  const data = useMemo(() => waveformFor(seed, bars), [seed, bars]);
  return (
    <div
      className={cn(
        "flex h-10 w-full items-center gap-[2px]",
        onSeek && "cursor-pointer",
        className,
      )}
      onClick={(e) => {
        if (!onSeek) return;
        const r = e.currentTarget.getBoundingClientRect();
        onSeek((e.clientX - r.left) / r.width);
      }}
    >
      {data.map((v, i) => {
        const filled = i / bars < progress;
        return (
          <span
            key={i}
            className={cn(
              "flex-1 rounded-full transition-colors duration-200",
              filled ? "bg-primary" : active ? "bg-foreground/45" : "bg-foreground/30",
            )}
            style={{ height: `${v * 100}%` }}
          />
        );
      })}
    </div>
  );
}

export function EqBars({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex h-3 items-end gap-[2px]", className)} aria-hidden>
      {[0, 150, 300].map((d) => (
        <span
          key={d}
          className="animate-eq h-full w-[3px] origin-bottom rounded-full bg-primary"
          style={{ animationDelay: `${d}ms` }}
        />
      ))}
    </span>
  );
}
