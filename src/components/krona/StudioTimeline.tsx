import { useMemo } from "react";
import { KButton } from "./ui";
import { cn } from "@/lib/utils";
import { waveformPeaks, type StudioTrack } from "@/lib/studio/multitrack";

const TONES = ["text-primary", "text-hot", "text-chart-3", "text-gold"];
function Wave({ track, duration }: { track: StudioTrack; duration: number }) {
  const peaks = useMemo(
    () => (track.buffer ? waveformPeaks(track.buffer.getChannelData(0)) : []),
    [track.buffer],
  );
  const start = (track.offset / duration) * 1000,
    width = ((track.buffer?.duration ?? 0) / duration) * 1000;
  return (
    <g>
      {peaks.map((value, i) => (
        <line
          key={i}
          x1={start + (i / peaks.length) * width}
          x2={start + (i / peaks.length) * width}
          y1={30 - Math.max(1, value * 25)}
          y2={30 + Math.max(1, value * 25)}
          stroke="currentColor"
          strokeWidth="2"
        />
      ))}
    </g>
  );
}
export function StudioTimeline({
  tracks,
  selected,
  cursor,
  duration,
  disabled,
  onSelect,
  onSeek,
  onChange,
}: {
  tracks: StudioTrack[];
  selected: string;
  cursor: number;
  duration: number;
  disabled: boolean;
  onSelect: (id: string) => void;
  onSeek: (seconds: number) => void;
  onChange: (id: string, value: Partial<StudioTrack>) => void;
}) {
  return (
    <section aria-label="Línea de tiempo" className="border-y border-border">
      <div className="grid grid-cols-[88px_minmax(0,1fr)] border-b border-border">
        <span className="p-2 text-[10px] text-muted-foreground">PISTAS</span>
        <div className="flex justify-between px-2 py-2 font-mono text-[10px] text-muted-foreground">
          {[0, 1, 2, 3, 4].map((n) => (
            <span key={n}>{Math.round((duration * n) / 4)}s</span>
          ))}
        </div>
      </div>
      {tracks.map((track, i) => (
        <div
          key={track.id}
          className={cn(
            "grid grid-cols-[88px_minmax(0,1fr)] border-b border-border last:border-b-0",
            selected === track.id ? "bg-elevated" : "bg-background",
          )}
        >
          <div className="flex flex-col justify-center gap-1 border-r border-border px-2 py-2">
            <KButton
              variant="ghost"
              disabled={disabled}
              className={cn("h-6 justify-start rounded-md px-0 text-xs", TONES[i])}
              onClick={() => onSelect(track.id)}
              aria-pressed={selected === track.id}
            >
              {track.name}
            </KButton>
            <div className="flex gap-1">
              <KButton
                title={`Silenciar ${track.name}`}
                aria-label={`Silenciar ${track.name}`}
                aria-pressed={track.mute}
                variant={track.mute ? "danger" : "soft"}
                disabled={disabled}
                className="size-6 rounded-md p-0 text-[10px]"
                onClick={() => onChange(track.id, { mute: !track.mute })}
              >
                M
              </KButton>
              <KButton
                title={`Solo ${track.name}`}
                aria-label={`Solo ${track.name}`}
                aria-pressed={track.solo}
                variant={track.solo ? "primary" : "soft"}
                disabled={disabled}
                className="size-6 rounded-md p-0 text-[10px]"
                onClick={() => onChange(track.id, { solo: !track.solo })}
              >
                S
              </KButton>
            </div>
          </div>
          <div
            className={cn(
              "relative flex min-h-20 items-center overflow-hidden px-1",
              TONES[i],
              track.mute && "opacity-35",
            )}
          >
            <svg
              aria-label={`${track.name}: ${track.buffer ? `${track.buffer.duration.toFixed(1)} segundos` : "sin audio"}`}
              viewBox="0 0 1000 60"
              preserveAspectRatio="none"
              className="h-16 w-full"
              onClick={(e) => {
                if (disabled) return;
                const bounds = e.currentTarget.getBoundingClientRect();
                onSelect(track.id);
                onSeek(
                  Math.max(
                    0,
                    Math.min(duration, ((e.clientX - bounds.left) / bounds.width) * duration),
                  ),
                );
              }}
            >
              {[1, 2, 3].map((n) => (
                <line
                  key={n}
                  x1={n * 250}
                  x2={n * 250}
                  y1="0"
                  y2="60"
                  stroke="currentColor"
                  opacity="0.1"
                />
              ))}
              <Wave track={track} duration={duration} />
              <line
                x1={(cursor / duration) * 1000}
                x2={(cursor / duration) * 1000}
                y1="0"
                y2="60"
                stroke="currentColor"
                strokeWidth="3"
              />
            </svg>
            {!track.buffer && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
                —
              </span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
