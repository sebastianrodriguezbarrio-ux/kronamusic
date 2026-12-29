import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { NOTE_NAMES, type Scale } from "@/lib/studio/autotune";

const ARC = 2 * Math.PI * 42;
/** Rotary control: drag up/right to raise, down/left to lower; arrow keys for fine steps. */
export function Knob({ label, caption, value, min = 0, max = 1, step = 0.01, disabled = false, onChange, size = 68, display, children }: {
  label: string; caption?: string; value: number; min?: number; max?: number; step?: number; disabled?: boolean;
  onChange: (value: number) => void; size?: number; display?: string; children?: ReactNode;
}) {
  const drag = useRef<{ x: number; y: number; value: number } | null>(null);
  const frac = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const set = (next: number) => {
    const v = Number(Math.min(max, Math.max(min, Math.round(next / step) * step)).toFixed(4));
    if (v !== value) onChange(v);
  };
  return <div className={cn("flex flex-col items-center gap-1", disabled && "opacity-40")}>
    <div role="slider" tabIndex={disabled ? -1 : 0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-disabled={disabled}
      style={{ width: size, height: size }} className="relative cursor-grab touch-none select-none rounded-full outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
      onPointerDown={(e) => { if (disabled) return; e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, value }; }}
      onPointerMove={(e) => { const d = drag.current; if (d) set(d.value + ((d.y - e.clientY) + (e.clientX - d.x)) / 150 * (max - min)); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(e) => {
        if (disabled) return;
        const dir = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
        if (dir) { e.preventDefault(); set(value + dir * step); }
      }}>
      <svg viewBox="0 0 100 100" className="size-full" aria-hidden="true">
        <circle cx="50" cy="50" r="33" className="fill-card stroke-border" strokeWidth="1.5" />
        <circle cx="50" cy="50" r="42" fill="none" className="stroke-border" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${ARC * 0.75} ${ARC}`} transform="rotate(135 50 50)" />
        <circle cx="50" cy="50" r="42" fill="none" className="stroke-primary" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${ARC * 0.75 * frac} ${ARC}`} transform="rotate(135 50 50)" />
        <line x1="50" y1="19" x2="50" y2="27" className="stroke-primary" strokeWidth="3" strokeLinecap="round" transform={`rotate(${frac * 270 - 135} 50 50)`} />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">{children ?? <span className="font-mono text-[11px] font-bold text-primary">{display}</span>}</div>
    </div>
    {!children && <span className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{caption ?? label}</span>}
  </div>;
}

const STEPS: Record<Scale, readonly number[]> = { cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10] };
const SHARP = new Set([1, 3, 6, 8, 10]);
/** Twelve keys: scale notes lit, root filled, the note being sung glows. Tapping a key sets the root. */
export function NoteKeys({ root, scale, live, disabled, onRoot }: { root: number; scale: Scale; live: number | null; disabled: boolean; onRoot: (note: number) => void }) {
  return <div className="grid grid-cols-12 gap-0.5" role="group" aria-label="Tonalidad">
    {NOTE_NAMES.map((name, note) => {
      const inScale = STEPS[scale].includes((note - root + 12) % 12);
      return <button key={name} type="button" disabled={disabled} aria-label={`Tonalidad ${name}`} aria-pressed={note === root} onClick={() => onRoot(note)}
        className={cn("flex items-end justify-center rounded-md border pb-1 text-[9px] font-bold transition-shadow disabled:opacity-40", SHARP.has(note) ? "h-10" : "h-14",
          note === root ? "border-primary bg-primary text-primary-foreground" : inScale ? "border-primary/50 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground",
          live === note && "shadow-[0_0_12px_var(--primary)] ring-2 ring-primary")}>{name}</button>;
    })}
  </div>;
}

/** Needle meter of the compressor's real gain reduction. */
export function VuMeter({ reduction }: { reduction: number }) {
  const frac = Math.min(1, Math.max(0, -reduction / 20));
  return <div className="rounded-xl border border-border bg-card p-2">
    <svg viewBox="0 0 200 92" className="mx-auto h-20 w-full max-w-60" role="meter" aria-label="Reducción del compresor" aria-valuemin={-20} aria-valuemax={0} aria-valuenow={Math.round(reduction)}>
      <path d="M 28 78 A 82 82 0 0 1 172 78" fill="none" className="stroke-border" strokeWidth="2" />
      {[0, 5, 10, 15, 20].map((db) => <g key={db} transform={`rotate(${50 - db * 5} 100 132)`}><line x1="100" y1="44" x2="100" y2="52" className={db >= 15 ? "stroke-destructive" : "stroke-primary"} strokeWidth="2" /><text x="100" y="38" textAnchor="middle" className="fill-muted-foreground text-[9px]">{db ? `-${db}` : "0"}</text></g>)}
      <line x1="100" y1="132" x2="100" y2="50" className="stroke-primary" strokeWidth="2.5" strokeLinecap="round" style={{ transformOrigin: "100px 132px", transform: `rotate(${50 - frac * 100}deg)`, transition: "transform 90ms linear" }} />
      <text x="100" y="88" textAnchor="middle" className="fill-muted-foreground text-[8px] tracking-widest">GR · dB</text>
    </svg>
  </div>;
}

export type FxKind = "nvoid" | "gate" | "deess" | "limit" | "saturation" | "doubler" | "phone" | "delayMix" | "reverb" | "eq";
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const line = (fn: (x: number) => number, n = 60) => Array.from({ length: n + 1 }, (_, i) => `${(i / n) * 300},${58 - clamp(fn(i / n)) * 54}`).join(" ");
/** Small display that draws what each processor is doing with its current settings. */
export function FxGraphic({ kind, amount, time = 0.25, feedback = 0.3, low = 0, mid = 0, high = 0 }: { kind: FxKind; amount: number; time?: number; feedback?: number; low?: number; mid?: number; high?: number }) {
  const a = clamp(amount);
  let body: ReactNode;
  if (kind === "nvoid") {
    body = <><polyline points={line((x) => .45 + .25 * Math.sin(x * 35) + .12 * Math.sin(x * 113))} fill="none" className="stroke-muted-foreground" opacity="0.4" /><polyline points={line((x) => .45 + .25 * Math.sin(x * 35) + .12 * (1 - a) * Math.sin(x * 113))} fill="none" className="stroke-primary" strokeWidth="2" /></>;
  } else if (kind === "gate") {
    const threshold = a * 0.7;
    body = <>{Array.from({ length: 30 }, (_, i) => { const h = 0.12 + 0.8 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.31)); return <rect key={i} x={i * 10 + 2} y={58 - h * 54} width="6" height={h * 54} rx="1" className="fill-primary" opacity={h < threshold ? 0.15 : 0.9} />; })}
      <line x1="0" x2="300" y1={58 - threshold * 54} y2={58 - threshold * 54} className="stroke-foreground" strokeDasharray="4 3" /></>;
  } else if (kind === "delayMix") {
    const gap = 16 + time * 110;
    body = <>{Array.from({ length: 8 }, (_, i) => { const h = i === 0 ? 1 : a / 0.8 * feedback ** (i - 1) * 0.85; return i * gap < 290 ? <rect key={i} x={6 + i * gap} y={58 - h * 54} width="7" height={Math.max(1, h * 54)} rx="2" className={i ? "fill-primary" : "fill-foreground"} opacity={i ? 0.9 : 0.7} /> : null; })}</>;
  } else if (kind === "doubler") {
    body = <>{[-1, 1].map((side) => <circle key={side} cx={150 + side * (12 + a * 90)} cy="30" r="22" fill="none" className="stroke-primary" strokeWidth="2" opacity={0.4 + a * 0.6} />)}<circle cx="150" cy="30" r="5" className="fill-foreground" /></>;
  } else {
    const fn = kind === "deess" ? (x: number) => 0.62 - a * 0.5 * Math.exp(-(((x - 0.78) / 0.07) ** 2))
      : kind === "saturation" ? (x: number) => 0.5 + 0.5 * Math.tanh((x * 2 - 1) * (1 + a * 5)) / Math.tanh(1 + a * 5)
      : kind === "phone" ? (x: number) => 0.12 + 0.75 / (1 + (Math.abs(x - 0.5) / (0.5 - 0.33 * a)) ** 8)
      : kind === "reverb" ? (x: number) => (a / 0.8) * Math.exp(-x * (7 - a * 6))
      : kind === "limit" ? (x: number) => 0.5 + Math.min(0.48 - a * 0.3, Math.max(-(0.48 - a * 0.3), 0.55 * Math.sin(x * 22)))
      : (x: number) => 0.5 + (low / (1 + Math.exp((x - 0.25) * 22)) + mid * Math.exp(-(((x - 0.5) / 0.13) ** 2)) + high / (1 + Math.exp(-(x - 0.75) * 22))) / 26;
    body = <><polyline points={`0,58 ${line(fn)} 300,58`} className="fill-primary/15 stroke-none" /><polyline points={line(fn)} fill="none" className="stroke-primary" strokeWidth="2" />
      {kind === "limit" && [1, -1].map((s) => <line key={s} x1="0" x2="300" y1={31 - s * (0.48 - a * 0.3) * 54} y2={31 - s * (0.48 - a * 0.3) * 54} className="stroke-destructive" strokeDasharray="4 3" />)}</>;
  }
  return <div className="overflow-hidden rounded-xl border border-border bg-card p-2"><svg viewBox="0 0 300 60" preserveAspectRatio="none" className="h-16 w-full" aria-hidden="true">
    {[15, 30, 45].map((y) => <line key={y} x1="0" x2="300" y1={y} y2={y} className="stroke-border" strokeWidth="0.5" />)}{body}</svg></div>;
}
