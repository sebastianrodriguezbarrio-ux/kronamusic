import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { KButton } from "./ui";
import { cn } from "@/lib/utils";
import { trackClips, clipEnd, type Clip } from "@/lib/studio/clips";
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
  onMove,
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
  /** Long-press drag: a clip dropped at a new start, on its own track or another one. */
  onMove: (fromId: string, clipId: string, toId: string, start: number) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ zoom: 1, from: 0 });
  const visible = duration / viewport.zoom;
  const from = Math.min(viewport.from, duration - visible);
  const viewRef = useRef({ zoom: viewport.zoom, from, duration });
  viewRef.current = { zoom: viewport.zoom, from, duration };
  const rows = useRef(new Map<string, HTMLElement>());
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; trackId: string; clip: Clip; width: number } | null>(null);
  const dragRef = useRef<{ clipId: string; fromId: string; toId: string; start: number; length: number } | null>(null);
  const skipClick = useRef(false);
  const [drag, setDragState] = useState(dragRef.current);
  const setDrag = (value: typeof dragRef.current) => { dragRef.current = value; setDragState(value); };
  const endPress = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };
  useEffect(() => endPress, []);
  const pressDown = (e: ReactPointerEvent<SVGSVGElement>, track: StudioTrack) => {
    if (disabled || !e.isPrimary) return;
    const el = e.currentTarget, bounds = el.getBoundingClientRect(), pointer = e.pointerId;
    const at = from + ((e.clientX - bounds.left) / bounds.width) * visible;
    const clip = trackClips(track).find((c) => at >= c.start && at <= clipEnd(c));
    endPress();
    if (!clip) return;
    press.current = {
      x: e.clientX, y: e.clientY, trackId: track.id, clip, width: bounds.width,
      timer: setTimeout(() => {
        try { el.setPointerCapture(pointer); } catch { /* pointer already gone */ }
        navigator.vibrate?.(15);
        onSelect(track.id);
        setDrag({ clipId: clip.id, fromId: track.id, toId: track.id, start: clip.start, length: clipEnd(clip) - clip.start });
      }, 450),
    };
  };
  const pressMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const p = press.current;
    if (!p) return;
    if (!dragRef.current) { if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) endPress(); return; }
    let toId = dragRef.current.toId;
    for (const [id, row] of rows.current) { const r = row.getBoundingClientRect(); if (e.clientY >= r.top && e.clientY < r.bottom) toId = id; }
    setDrag({ ...dragRef.current, toId, start: Math.max(0, p.clip.start + ((e.clientX - p.x) / p.width) * visible) });
  };
  const pressUp = () => {
    const p = press.current, d = dragRef.current;
    endPress();
    if (!p || !d) return;
    skipClick.current = true;
    setTimeout(() => { skipClick.current = false; }, 400);
    setDrag(null);
    if (d.toId !== d.fromId || Math.abs(d.start - p.clip.start) > 0.01) onMove(d.fromId, d.clipId, d.toId, d.start);
  };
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
    // Once a clip is held, the finger moves the clip instead of scrolling the studio.
    const touch = (event: TouchEvent) => { if (dragRef.current) event.preventDefault(); };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchmove", touch, { passive: false });
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("touchmove", touch); };
  }, []);
  return (
    <section aria-label="Línea de tiempo" className="border-y border-border">
      <div className="flex items-center justify-between bg-card px-3 py-1 text-[10px] text-muted-foreground">
        <span>COMPASES · {viewport.zoom.toFixed(1)}× · mantén presionado un audio para moverlo</span>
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
            ref={(el) => { if (el) rows.current.set(track.id, el); else rows.current.delete(track.id); }}
            className={cn(
              "relative flex min-h-20 items-center overflow-hidden px-1",
              TONES[i],
              track.mute && "opacity-35",
              drag?.toId === track.id && "bg-primary/10",
            )}
          >
            <svg
              aria-label={`${track.name}: ${track.buffer ? `${track.buffer.duration.toFixed(1)} segundos` : "sin audio"}`}
              viewBox="0 0 1000 60"
              preserveAspectRatio="none"
              className="h-16 w-full touch-pan-y select-none"
              onPointerDown={(e) => pressDown(e, track)}
              onPointerMove={pressMove}
              onPointerUp={pressUp}
              onPointerCancel={() => { endPress(); setDrag(null); }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (skipClick.current) { skipClick.current = false; return; }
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
              {trackClips(track).map((c) => <rect key={c.id} x={(c.start - from) / visible * 1000} y="1" width={(clipEnd(c) - c.start) / visible * 1000} height="58" fill="currentColor" fillOpacity={drag?.clipId === c.id && drag.fromId === track.id ? 0.03 : c.mute ? 0.03 : 0.12} stroke="currentColor" strokeWidth="1" />)}
              {drag?.toId === track.id && <rect data-testid="clip-ghost" x={(drag.start - from) / visible * 1000} y="1" width={drag.length / visible * 1000} height="58" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="2" strokeDasharray="8 6" />}
              <Wave track={track} duration={visible} from={from} />
              <line
                data-studio-playhead data-from={from} data-span={visible}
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
