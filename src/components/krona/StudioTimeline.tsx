import { useEffect, useMemo, useRef, useState } from "react";
import { KButton } from "./ui";
import { cn } from "@/lib/utils";
import { trackClips, clipEnd } from "@/lib/studio/clips";
import { waveformPeaks, type StudioTrack } from "@/lib/studio/multitrack";

const TONES = ["text-primary", "text-primary", "text-primary", "text-primary", "text-primary"];
function Wave({ track, duration, from }: { track: StudioTrack; duration: number; from: number }) {
  const peaks = useMemo(
    () => (track.buffer ? waveformPeaks(track.buffer.getChannelData(0)) : []),
    [track.buffer],
  );
  const start = ((track.offset - from) / duration) * 1000,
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
  bpm,
  onSelect,
  onSeek,
  onChange,
  onClip,
}: {
  tracks: StudioTrack[];
  selected: string;
  cursor: number;
  duration: number;
  disabled: boolean;
  bpm: number;
  onSelect: (id: string) => void;
  onSeek: (seconds: number) => void;
  onChange: (id: string, value: Partial<StudioTrack>) => void;
  onClip: (track: StudioTrack, at: number) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ zoom: 1, from: 0 });
  const visible = duration / viewport.zoom;
  const from = Math.min(viewport.from, duration - visible);
  const viewRef = useRef({ zoom: viewport.zoom, from, duration });
  viewRef.current = { zoom: viewport.zoom, from, duration };
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const view = viewRef.current;
      const rect = el.getBoundingClientRect();
      const anchor = Math.max(0, Math.min(1, (event.clientX - rect.left - 88) / Math.max(1, rect.width - 88)));
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1);
      if (event.shiftKey) { setViewport({ zoom: view.zoom, from: Math.max(0, Math.min(view.duration - view.duration / view.zoom, view.from + delta / rect.width * view.duration / view.zoom)) }); return; }
      const zoom = Math.max(1, Math.min(8, view.zoom * Math.exp(-delta * 0.0015)));
      const point = view.from + anchor * view.duration / view.zoom;
      setViewport({ zoom, from: Math.max(0, Math.min(view.duration - view.duration / zoom, point - anchor * view.duration / zoom)) });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  return (
    <section aria-label="Línea de tiempo" className="border-y border-border">
      <div className="flex items-center justify-between bg-card px-3 py-1 text-[10px] text-muted-foreground">
        <span>COMPASES · {viewport.zoom.toFixed(1)}×</span>
        <div className="flex items-center gap-2"><button type="button" aria-label="Alejar línea de tiempo" onClick={() => setViewport((v) => ({ zoom: Math.max(1, v.zoom / 1.25), from: v.from }))}>−</button><button type="button" aria-label="Acercar línea de tiempo" onClick={() => setViewport((v) => ({ zoom: Math.min(8, v.zoom * 1.25), from: v.from }))}>+</button><button type="button" onClick={() => setViewport({ zoom: 1, from: 0 })}>Restablecer</button></div>
      </div>
      <div ref={surface}>
      <div className="grid grid-cols-[88px_minmax(0,1fr)] border-b border-border">
        <span className="p-2 text-[10px] text-muted-foreground">PISTAS</span>
        <div className="flex justify-between px-2 py-2 font-mono text-[10px] text-muted-foreground">
          {[0, 1, 2, 3, 4].map((n) => (
            <span key={n}>{1 + Math.floor((from + visible * n / 4) / (240 / bpm))}</span>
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
            <span className="text-[9px] text-muted-foreground">Pista {i + 1}</span>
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
                const at = Math.max(0, Math.min(duration, from + ((e.clientX - bounds.left) / bounds.width) * visible));
                if (track.buffer || track.clips?.length) onClip(track, at);
                onSeek(
                  Math.max(
                    0,
                    Math.min(duration, from + ((e.clientX - bounds.left) / bounds.width) * visible),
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
              {trackClips(track).map((c) => <rect key={c.id} x={(c.start - from) / visible * 1000} y="1" width={(clipEnd(c) - c.start) / visible * 1000} height="58" fill="currentColor" fillOpacity={c.mute ? 0.03 : 0.12} stroke="currentColor" strokeWidth="1" />)}
              <Wave track={track} duration={visible} from={from} />
              <line
                x1={((cursor - from) / visible) * 1000}
                x2={((cursor - from) / visible) * 1000}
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
      </div>
    </section>
  );
}
